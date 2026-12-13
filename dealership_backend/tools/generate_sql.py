import sys
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from repositories.catalog import CATALOG, FOREIGN_KEYS

DB = ROOT / 'database'
DB.mkdir(exist_ok=True)


def quoted(columns):
    return ', '.join(f'`{c}`' for c in columns.split(','))


sql = ['SET NAMES utf8mb4;', "SET SESSION sql_mode='STRICT_TRANS_TABLES,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';"]
types = dict(id='INT', int0='INT', int1='INT', year='SMALLINT', decimal='DECIMAL(12,2)', positive='DECIMAL(12,2)', bool='TINYINT', date='DATE', time='TIME', datetime='DATETIME', status='VARCHAR(16)', result='VARCHAR(8)')
for table, spec in CATALOG.items():
    defs = []
    for col, kind in spec.columns.items():
        typ = f'VARCHAR({kind[1:]})' if kind.startswith('s') and kind[1:].isdigit() else types[kind]
        definition = f'`{col}` {typ}' + (' NULL' if col in spec.optional else ' NOT NULL')
        if spec.auto and col == spec.keys[0]:
            definition += ' AUTO_INCREMENT'
        if kind == 'status':
            definition += " DEFAULT 'Scheduled'"
        if kind == 'result':
            definition += " DEFAULT 'Pending'"
        defs.append(definition)
        condition = None
        if kind in ('int0', 'decimal'):
            condition = f'`{col}` >= 0'
        elif kind in ('id', 'int1', 'positive'):
            condition = f'`{col}` > 0'
        elif kind == 'year':
            condition = f'`{col}` BETWEEN 1886 AND 2100'
        elif kind == 'bool':
            condition = f'`{col}` IN (0,1)'
        elif kind.startswith('s') and kind[1:].isdigit():
            condition = f'CHAR_LENGTH(TRIM(`{col}`)) > 0'
        elif kind == 'status':
            condition = "BINARY `Status` IN ('Scheduled','CheckedIn','InProgress','Completed','Cancelled')"
        elif kind == 'result':
            condition = "BINARY `DiagnosticResults` IN ('Pending','Passed','Failed')"
        elif kind == 'time':
            condition = f'`{col}` >= \'00:00:00\' AND `{col}` < \'24:00:00\''
        if condition and not (spec.auto and col == spec.keys[0]):
            defs.append(f'CONSTRAINT `ck_{table}_{col}` CHECK ({condition})')
    defs.append('PRIMARY KEY (' + ', '.join(f'`{k}`' for k in spec.keys) + ')')
    for i, (cols, target, refs) in enumerate(FOREIGN_KEYS.get(table, []), 1):
        defs.append(f'CONSTRAINT `fk_{table}_{i}` FOREIGN KEY ({quoted(cols)}) REFERENCES `{target}` ({quoted(refs)}) ON DELETE RESTRICT ON UPDATE RESTRICT')
    if table == 'SERVICE_APPOINTMENT':
        defs.append('CONSTRAINT ck_pickup_order CHECK (PickUpTime IS NULL OR (DropOffTime IS NOT NULL AND PickUpTime >= DropOffTime))')
        defs.append('INDEX ix_appointment_vehicle_status (VID, Status, SlotID)')
        defs.append('INDEX ix_appointment_slot_status (SlotID, Status)')
    if table == 'TIME_SLOT':
        defs.append('INDEX ix_slot_start (`Date`, ScheduledTime)')
    sql.append(f'CREATE TABLE `{table}` (\n    ' + ',\n    '.join(defs) + '\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;')
(DB / 'schema.sql').write_text('\n\n'.join(sql) + '\n', encoding='utf8')

triggers, reference = [], []


def signal(message):
    return f"SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='{message}';"


def guard(condition, message):
    return f'IF {condition} THEN {signal(message)} END IF;'


def trigger(name, table, event, body, rule, example):
    triggers.append(f'CREATE TRIGGER `{name}` BEFORE {event} ON `{table}` FOR EACH ROW\nBEGIN\n{body}\nEND$$')
    errors = '; '.join(re.findall(r"MESSAGE_TEXT='([^']+)'", body))
    reference.append(f'| {name} | {table} | BEFORE {event} | {rule} | {errors} | {example} |')


for table, spec in CATALOG.items():
    trigger('bu_' + table.lower() + '_key', table, 'UPDATE', guard(' OR '.join(f'NOT (NEW.`{k}` <=> OLD.`{k}`)' for k in spec.keys), 'Primary keys are immutable'), 'Entity/relationship identity; rejects any changed PK with Primary keys are immutable', 'UPDATE a primary key')

for table, other in [('INVENTORY', 'CUSTOMER_OWNED'), ('CUSTOMER_OWNED', 'INVENTORY')]:
    trigger('bi_' + table.lower() + '_disjoint', table, 'INSERT',
        'DECLARE locked_id INT;\nSELECT VID INTO locked_id FROM VEHICLE WHERE VID=NEW.VID FOR UPDATE;\n' + guard(f'EXISTS (SELECT 1 FROM `{other}` WHERE VID=NEW.VID)', 'Vehicle subtypes are disjoint'), 'BR11: locks VEHICLE then checks opposite subtype; error Vehicle subtypes are disjoint', f'INSERT {table} for VID in {other}')

for table, parent, relation in [('OWNS', 'VEHICLE', 'VID=OLD.VID'), ('MAKES', 'PURCHASE', 'VID=OLD.VID AND PurchaseID=OLD.PurchaseID')]:
    message = 'Cannot remove the last owner' if table == 'OWNS' else 'Cannot remove the last buyer'
    trigger('bd_' + table.lower() + '_last', table, 'DELETE',
        f'DECLARE locked_id INT;\nSELECT VID INTO locked_id FROM `{parent}` WHERE {relation} FOR UPDATE;\n' + guard(f'(SELECT COUNT(*) FROM `{table}` WHERE {relation}) <= 1', message) + ('\n' + signal('Purchase buyer history is immutable') if table == 'MAKES' else ''),
        f'BR25/BR32: serialize on parent and count children; error {message}', f'DELETE final {table} row')

for event in ('UPDATE', 'DELETE'):
    trigger('b' + event[0].lower() + '_purchase_history', 'PURCHASE', event, signal('Purchase history is immutable'), 'BR44 historical sale protection; rejects all changes', f'{event} PURCHASE')
trigger('bu_makes_history', 'MAKES', 'UPDATE', signal('Purchase buyer history is immutable'), 'BR44 preserve original buyers', 'UPDATE MAKES')
trigger('bd_customer_owned_history', 'CUSTOMER_OWNED', 'DELETE', signal('Customer-owned membership is retained; buybacks are unsupported'), 'BR19/BR44: no orphaning or historical subtype removal', 'DELETE CUSTOMER_OWNED')
trigger('bu_vehicle_type_history', 'VEHICLE', 'UPDATE', guard('NEW.TypeID <> OLD.TypeID AND EXISTS (SELECT 1 FROM SERVICE_APPOINTMENT WHERE VID=OLD.VID)', 'Serviced vehicle type is immutable'), 'BR98/137: preserve compatibility interpretation once booked', 'UPDATE VEHICLE.TypeID after an appointment exists')

completion = '\n'.join([
    guard('NEW.DropOffTime IS NULL OR NEW.PickUpTime IS NULL', 'Completion requires drop-off and pick-up times'),
    guard('NOT EXISTS (SELECT 1 FROM GIVEN_SERVICE WHERE AppointmentID=NEW.AppointmentID)', 'Completion requires a given service'),
    guard('NOT EXISTS (SELECT 1 FROM PERFORMS_TEST WHERE AppointmentID=NEW.AppointmentID) AND NOT EXISTS (SELECT 1 FROM PERFORMS_REPLACEMENT WHERE AppointmentID=NEW.AppointmentID)', 'Completion requires performed tasks'),
    guard("EXISTS (SELECT 1 FROM PERFORMS_TEST WHERE AppointmentID=NEW.AppointmentID AND DiagnosticResults='Pending')", 'Diagnostic results are pending'),
    guard('EXISTS (SELECT 1 FROM CONTAINS c WHERE c.PackageID=NEW.PackageID AND c.IsMandatory=1 AND NOT EXISTS (SELECT 1 FROM PERFORMS_TEST p WHERE p.AppointmentID=NEW.AppointmentID AND p.TestID=c.TestID))', 'Missing mandatory package tests'),
    guard('EXISTS (SELECT 1 FROM REQUIRES r WHERE r.PackageID=NEW.PackageID AND r.IsMandatory=1 AND NOT EXISTS (SELECT 1 FROM PERFORMS_REPLACEMENT p WHERE p.AppointmentID=NEW.AppointmentID AND p.ReplacementID=r.ReplacementID))', 'Missing mandatory package replacements'),
    guard('EXISTS (SELECT 1 FROM ADDITIONALLY_SCHEDULED_TEST t WHERE t.AppointmentID=NEW.AppointmentID AND NOT EXISTS (SELECT 1 FROM PERFORMS_TEST p WHERE p.AppointmentID=t.AppointmentID AND p.TestID=t.TestID))', 'Scheduled additional tests remain unperformed'),
    guard('EXISTS (SELECT 1 FROM ADDITIONALLY_SCHEDULED_REPLACEMENT r WHERE r.AppointmentID=NEW.AppointmentID AND NOT EXISTS (SELECT 1 FROM PERFORMS_REPLACEMENT p WHERE p.AppointmentID=r.AppointmentID AND p.ReplacementID=r.ReplacementID))', 'Scheduled additional replacements remain unperformed'),
    guard("EXISTS (SELECT 1 FROM PERFORMS_TEST t JOIN FAILURE_REQUIRES f ON f.TestID=t.TestID WHERE t.AppointmentID=NEW.AppointmentID AND t.DiagnosticResults='Failed' AND NOT EXISTS (SELECT 1 FROM PERFORMS_REPLACEMENT p WHERE p.AppointmentID=t.AppointmentID AND p.ReplacementID=f.ReplacementID))", 'Failed tests require replacement tasks'),
])
trigger('bi_appointment_scheduled', 'SERVICE_APPOINTMENT', 'INSERT', guard("NEW.Status <> 'Scheduled'", 'New appointments must be Scheduled') + '\n' + guard('NEW.BookingDate > (SELECT `Date` FROM TIME_SLOT WHERE SlotID=NEW.SlotID)', 'Booking date is after the slot date'), 'BR66/73: initial state and booking/slot ordering', 'INSERT appointment with Completed status')
trigger('bu_appointment_workflow', 'SERVICE_APPOINTMENT', 'UPDATE',
    guard("OLD.Status IN ('Completed','Cancelled')", 'Final appointments are immutable') + '\n' +
    guard("NEW.Status <> OLD.Status AND NOT ((OLD.Status='Scheduled' AND NEW.Status IN ('CheckedIn','Cancelled')) OR (OLD.Status='CheckedIn' AND NEW.Status='InProgress') OR (OLD.Status='InProgress' AND NEW.Status='Completed'))", 'Invalid appointment status transition') + '\n' +
    guard('NEW.BookingDate > (SELECT `Date` FROM TIME_SLOT WHERE SlotID=NEW.SlotID)', 'Booking date is after the slot date') + '\n' +
    guard("OLD.Status <> 'Scheduled' AND (NEW.CustomerID <> OLD.CustomerID OR NEW.VID <> OLD.VID OR NEW.SlotID <> OLD.SlotID OR NEW.PackageID <> OLD.PackageID OR NEW.BookingDate <> OLD.BookingDate)", 'Only Scheduled appointments may be rescheduled') + '\n' +
    "IF NEW.Status='Completed' THEN\n" + completion + '\nEND IF;',
    'BR66/73–77/92–98/107/117: frozen finals, allowed transitions, all completion assertions; SIGNAL messages describe first failing condition', 'UPDATE Scheduled directly to Completed; complete with missing mandatory work')
trigger('bd_appointment_history', 'SERVICE_APPOINTMENT', 'DELETE', signal('Appointments are retained; cancel instead'), 'BR98 preserve appointment history', 'DELETE SERVICE_APPOINTMENT')

for event in ('INSERT', 'UPDATE', 'DELETE'):
    row = 'NEW' if event == 'INSERT' else 'OLD'
    check = f"(SELECT Status FROM SERVICE_APPOINTMENT WHERE AppointmentID={row}.AppointmentID) <> 'InProgress'"
    trigger('b' + event[0].lower() + '_given_service_state', 'GIVEN_SERVICE', event,
        'DECLARE locked_id INT;\n' + f'SELECT AppointmentID INTO locked_id FROM SERVICE_APPOINTMENT WHERE AppointmentID={row}.AppointmentID FOR UPDATE;\n' + guard(check, 'Service records require an InProgress appointment'), 'BR75/88–98: parent lock, only InProgress records may change', f'{event} GIVEN_SERVICE on Completed or Cancelled appointment')

for table, task_col, package_table in [('PERFORMS_TEST', 'TestID', 'CONTAINS'), ('PERFORMS_REPLACEMENT', 'ReplacementID', 'REQUIRES')]:
    for event in ('INSERT', 'UPDATE', 'DELETE'):
        row = 'NEW' if event == 'INSERT' else 'OLD'
        body = 'DECLARE locked_id INT;\n' + f'SELECT AppointmentID INTO locked_id FROM SERVICE_APPOINTMENT WHERE AppointmentID={row}.AppointmentID FOR UPDATE;\n'
        body += guard(f"(SELECT Status FROM SERVICE_APPOINTMENT WHERE AppointmentID={row}.AppointmentID) <> 'InProgress'", 'Performed tasks require an InProgress appointment')
        if event != 'DELETE':
            body += '\n' + guard(f'NEW.IsAdditional <> (NOT EXISTS (SELECT 1 FROM `{package_table}` c JOIN SERVICE_APPOINTMENT a ON a.PackageID=c.PackageID WHERE a.AppointmentID=NEW.AppointmentID AND c.{task_col}=NEW.{task_col}))', 'IsAdditional does not match package membership')
            if table == 'PERFORMS_REPLACEMENT':
                body += '\n' + guard('NOT EXISTS (SELECT 1 FROM PART WHERE ReplacementID=NEW.ReplacementID)', 'Replacement requires physical parts')
                body += '\n' + guard('EXISTS (SELECT 1 FROM PART p WHERE p.ReplacementID=NEW.ReplacementID AND NOT EXISTS (SELECT 1 FROM USED_IN u JOIN VEHICLE v ON v.TypeID=u.TypeID JOIN SERVICE_APPOINTMENT a ON a.VID=v.VID WHERE a.AppointmentID=NEW.AppointmentID AND u.PartID=p.PartID))', 'Replacement parts are incompatible with vehicle type')
        trigger('b' + event[0].lower() + '_' + table.lower() + '_guard', table, event, body, 'BR75/98/109/126/137: active parent, truthful additional flag, compatible parts; errors name condition', f'{event} performed work on Completed/Cancelled appointment or insert incompatible parts')

for table, task, packaged, performed in [('ADDITIONALLY_SCHEDULED_TEST', 'TestID', 'CONTAINS', 'PERFORMS_TEST'), ('ADDITIONALLY_SCHEDULED_REPLACEMENT', 'ReplacementID', 'REQUIRES', 'PERFORMS_REPLACEMENT')]:
    for event in ('INSERT', 'UPDATE', 'DELETE'):
        row = 'NEW' if event == 'INSERT' else 'OLD'
        b = 'DECLARE locked_id INT;\n' + f'SELECT AppointmentID INTO locked_id FROM SERVICE_APPOINTMENT WHERE AppointmentID={row}.AppointmentID FOR UPDATE;\n'
        b += guard(f"(SELECT Status FROM SERVICE_APPOINTMENT WHERE AppointmentID={row}.AppointmentID) IN ('Completed','Cancelled')", 'Additional tasks require an active appointment')
        if event != 'DELETE':
            b += '\n' + guard(f'EXISTS (SELECT 1 FROM `{packaged}` c JOIN SERVICE_APPOINTMENT a ON a.PackageID=c.PackageID WHERE a.AppointmentID=NEW.AppointmentID AND c.{task}=NEW.{task})', 'Additional task already belongs to package')
        else:
            b += '\n' + guard(f'EXISTS (SELECT 1 FROM `{performed}` WHERE AppointmentID=OLD.AppointmentID AND {task}=OLD.{task})', 'Performed additional tasks cannot be unscheduled')
        trigger('b' + event[0].lower() + '_' + table.lower() + '_guard', table, event, b, 'BR83–87: parent lock, active state, package deduplication and no unscheduling performed work', f'{event} additional task on final appointment')

booked_package = 'EXISTS (SELECT 1 FROM SERVICE_APPOINTMENT WHERE PackageID={r}.PackageID)'
performed_test = 'EXISTS (SELECT 1 FROM PERFORMS_TEST WHERE TestID={r}.TestID)'
performed_replacement = 'EXISTS (SELECT 1 FROM PERFORMS_REPLACEMENT WHERE ReplacementID={r}.ReplacementID)'
freeze = {
    'SERVICE_PACKAGE': booked_package,
    'CONTAINS': booked_package,
    'REQUIRES': booked_package,
    'TIME_SLOT': 'EXISTS (SELECT 1 FROM SERVICE_APPOINTMENT WHERE SlotID={r}.SlotID)',
    'TEST': performed_test,
    'PART_REPLACEMENT': performed_replacement,
    'PART': performed_replacement,
    'USED_IN': 'EXISTS (SELECT 1 FROM PERFORMS_REPLACEMENT pr JOIN PART p ON p.ReplacementID=pr.ReplacementID WHERE p.PartID={r}.PartID)',
    'FAILURE_REQUIRES': performed_test,
}
for table, condition in freeze.items():
    events = ('UPDATE', 'DELETE') if table in ('SERVICE_PACKAGE', 'TIME_SLOT', 'TEST', 'PART_REPLACEMENT') else ('INSERT', 'UPDATE', 'DELETE')
    for event in events:
        row = 'NEW' if event == 'INSERT' else 'OLD'
        body = guard(condition.format(r=row), 'Referenced definitions are immutable')
        if table == 'PART' and event == 'UPDATE':
            body += '\n' + guard(condition.format(r='NEW'), 'Referenced definitions are immutable')
        if table in ('CONTAINS', 'REQUIRES') and event == 'DELETE':
            body += '\n' + guard('(SELECT COUNT(*) FROM CONTAINS WHERE PackageID=OLD.PackageID) + (SELECT COUNT(*) FROM REQUIRES WHERE PackageID=OLD.PackageID) <= 1', 'Cannot remove the final package task')
        trigger('b' + event[0].lower() + '_' + table.lower() + '_freeze', table, event, body, 'BR55/98/139/152: definitions referenced by work or booking frozen; final package task retained', f'{event} definition referenced by service or final package task')

(DB / 'triggers.sql').write_text('DELIMITER $$\n\n' + '\n\n'.join(triggers) + '\n\nDELIMITER ;\n', encoding='utf8')
(ROOT / 'docs' / 'triggers.md').write_text('# Trigger reference\n\nEvery guard raises SQLSTATE 45000 with the exact messages below. Guards use EXISTS/count comparisons; trigger bodies in [database/triggers.sql](../database/triggers.sql) contain the full conditions. Triggers never modify their activating table. Primary-key update guards close UPDATE loopholes. Ordinary writes also acquire parent locks in Python; deadlocks are rolled back and reported as retryable conflicts.\n\n| Trigger | Table | Event | Rule and checked condition | Exact error messages | Rejected example |\n|---|---|---|---|---|---|\n' + '\n'.join(reference) + '\n', encoding='utf8')

fkdoc = ['# Referential actions', '', 'All 30 relationships use ON DELETE RESTRICT and ON UPDATE RESTRICT. Keys are immutable API identities, so updates must never silently move history. Associations can be explicitly removed only through permitted workflows; no implicit cascading deletion is safe for historical data.', '', '| Foreign key | Referenced key | Delete justification | Update justification |', '|---|---|---|---|']
for table, refs in FOREIGN_KEYS.items():
    for cols, target, target_cols in refs:
        reason = 'Retain historical participation and prevent orphan records' if table in ('OWNS','PURCHASE','MAKES','SERVICE_APPOINTMENT','GIVEN_SERVICE','PERFORMS_TEST','PERFORMS_REPLACEMENT') else 'Require explicit dependent cleanup and retain referenced definitions'
        fkdoc.append(f'| {table}.{cols} | {target}.{target_cols} | {reason} | IDs remain immutable |')
(ROOT / 'docs' / 'foreign_keys.md').write_text('\n'.join(fkdoc) + '\n', encoding='utf8')
print(f'Generated {len(CATALOG)} tables, {sum(map(len, FOREIGN_KEYS.values()))} foreign keys and {len(triggers)} triggers')
