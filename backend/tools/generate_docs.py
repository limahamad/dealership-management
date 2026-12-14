import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app import create_app
from repositories.catalog import CATALOG
from repositories.pagination import CATALOG_DATES


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n', encoding='utf8')


def column_schema(kind, nullable=False):
    if kind.startswith('s') and kind[1:].isdigit():
        result = {'type': 'string', 'minLength': 1, 'maxLength': int(kind[1:])}
    elif kind in ('id', 'int0', 'int1', 'year'):
        result = {'type': 'integer', 'minimum': 0 if kind == 'int0' else 1}
        if kind == 'year':
            result.update(minimum=1886, maximum=2100)
    elif kind in ('decimal', 'positive'):
        result = {'oneOf': [{'type': 'string', 'pattern': r'^\d+(\.\d{1,2})?$'}, {'type': 'number', 'minimum': 0, 'multipleOf': 0.01}], 'description': 'Exact decimal with at most two places; positive for EstimatedHours. Responses use strings.'}
    elif kind == 'bool':
        result = {'oneOf': [{'type':'boolean'}, {'type':'integer','enum':[0,1]}]}
    elif kind in ('date', 'time', 'datetime'):
        result = {'type': 'string', 'format': 'date' if kind == 'date' else 'time' if kind == 'time' else 'local-date-time'}
        if kind == 'datetime':
            result['description'] = 'Local ISO datetime without UTC offset, e.g. 2026-12-09T09:00:00'
    else:
        result = {'type': 'string', 'enum': ['Scheduled','CheckedIn','InProgress','Completed','Cancelled'] if kind == 'status' else ['Pending','Passed','Failed']}
    return {'anyOf': [result, {'type':'null'}]} if nullable else result


schemas = {}
for name, spec in CATALOG.items():
    props = {col: column_schema(kind, col in spec.optional) for col, kind in spec.columns.items()}
    required = list(set(spec.columns) - set(spec.optional) - ({spec.keys[0]} if spec.auto else set()))
    schemas[name] = {'type':'object', 'additionalProperties':False, 'properties':props, 'required':sorted(required)}


def shape(properties, required=()):
    return {'type':'object', 'additionalProperties':False, 'properties':properties, 'required':list(required)}


def subset(table, cols, required=()):
    return shape({k: schemas[table]['properties'][k] for k in cols}, required)


id_array = {'type':'array','items':{'type':'integer','minimum':1},'uniqueItems':True}
nonempty_ids = dict(id_array, minItems=1)
sale = subset('PURCHASE', ['VID','SaleDate','SoldPrice'], ['VID','SaleDate','SoldPrice','Buyers','LicensePlate','State'])
sale['properties'].update(Buyers=nonempty_ids, LicensePlate={'type':'string','minLength':1,'maxLength':32}, State={'type':'string','minLength':1,'maxLength':80})
inventory = subset('VEHICLE', list(CATALOG['VEHICLE'].columns), ['Color','Mileage','Interior','Cost'])
inventory['properties']['Cost'] = column_schema('decimal')
type_details = ['Brand', 'Model', 'ModelYear', 'EngineType', 'TireType']
inventory['properties']['VehicleType'] = subset('VEHICLE_TYPE', type_details, type_details)
inventory['oneOf'] = [{'required': ['TypeID']}, {'required': ['VehicleType']}]
owned = subset('VEHICLE', list(CATALOG['VEHICLE'].columns), ['Color','Mileage','Interior','TypeID','LicensePlate','State','Owners','StartDate'])
owned['properties'].update(LicensePlate=column_schema('s32'), State=column_schema('s80'), Owners=nonempty_ids, StartDate=column_schema('date'))
package = subset('SERVICE_PACKAGE', list(CATALOG['SERVICE_PACKAGE'].columns), ['PackageName','ServiceYear'])
package['properties'].update(Tests={'type':'array','items':subset('CONTAINS',['TestID','IsMandatory'],['TestID','IsMandatory'])}, Replacements={'type':'array','items':subset('REQUIRES',['ReplacementID','LaborHours','LaborRate','IsMandatory'],['ReplacementID','LaborHours','LaborRate','IsMandatory'])})
package['description'] = 'At least one Tests or Replacements entry is required.'
part_fields = ['PartName', 'Quantity', 'UnitPrice', 'PriceCharged']
replacement_bundle = subset('PART_REPLACEMENT', list(CATALOG['PART_REPLACEMENT'].columns),
                            ['ReplacementName', 'LaborTime', 'LaborRate', 'Parts', 'CompatibleTypeIDs'])
replacement_bundle['properties'].update(
    Parts={'type': 'array', 'minItems': 1, 'items': subset('PART', part_fields, part_fields)},
    CompatibleTypeIDs=nonempty_ids,
)
replacement_bundle['description'] = 'The selected vehicle types must fit all parts in the replacement job.'
booking = subset('SERVICE_APPOINTMENT', ['CustomerID','VID','SlotID','PackageID','BookingDate'], ['CustomerID','VID','SlotID','PackageID'])
booking['properties'].update(AdditionalTests=id_array,AdditionalReplacements=id_array)

workflows = {
    'vehicles.inventory': inventory,
    'vehicles.customer_owned': owned,
    'sales.create_sale': sale,
    'ownership.transfer': shape({'VID':column_schema('id'),'Owners':nonempty_ids,'StartDate':column_schema('date')},['VID','Owners','StartDate']),
    'packages.create': package,
    'replacements.create_replacement': {'oneOf': [{'$ref': '#/components/schemas/PART_REPLACEMENT'}, replacement_bundle]},
    'appointments.book': booking,
    'appointments.update': subset('SERVICE_APPOINTMENT',['CustomerID','VID','SlotID','PackageID','BookingDate']),
    'appointments.check_in': subset('SERVICE_APPOINTMENT',['DropOffTime']),
    'services.start': subset('GIVEN_SERVICE',['ServiceNotes']),
    'services.notes': subset('GIVEN_SERVICE',['ServiceNotes']),
    'services.complete': shape({'PickUpTime':column_schema('datetime'),'ServiceNotes':column_schema('s2000',True)}),
}

relationship_collections = {
    'vehicles.owners': ('OWNS',),
    'sales.buyers': ('MAKES',),
    'packages.list_tasks': ('CONTAINS', 'REQUIRES'),
    'appointments.list_additional': ('ADDITIONALLY_SCHEDULED_TEST', 'ADDITIONALLY_SCHEDULED_REPLACEMENT'),
    'services.performed_tasks': ('PERFORMS_TEST', 'PERFORMS_REPLACEMENT'),
    'records.records': (),
}


def date_parameters():
    return [{'name': name, 'in': 'query', 'schema': {'type': 'string', 'format': 'date'},
             'description': f'Inclusive {bound} date in YYYY-MM-DD format. See api.md for the date column used by each endpoint.'}
            for name, bound in (('date_from', 'start'), ('date_to', 'end'))]


def collection_parameters(tables=(), *, dates=False, search=False):
    columns = sorted({column for table in tables for column in CATALOG[table].columns})
    filters = [{'name': name, 'in': 'query', 'schema': {'type': 'string'},
                'description': 'Exact filter for a column on the selected record type'} for name in columns]
    if dates or any(table in CATALOG_DATES for table in tables):
        filters.extend(date_parameters())
    if search or tables:
        filters.append({'name': 'search', 'in': 'query', 'schema': {'type': 'string'}})
    return filters + [
        {'name': 'sort_by', 'in': 'query', 'schema': {'type': 'string'},
         'description': 'A supported result column. The primary key breaks ties.'},
        {'name': 'order', 'in': 'query', 'schema': {'type': 'string', 'enum': ['asc', 'desc'], 'default': 'asc'}},
        {'name': 'limit', 'in': 'query', 'schema': {'type': 'integer', 'minimum': 1, 'maximum': 500, 'default': 100}},
        {'name': 'offset', 'in': 'query', 'schema': {'type': 'integer', 'minimum': 0, 'default': 0}},
    ]


paths = {}
path_by_shape = {}
for rule in sorted(create_app().url_map.iter_rules(), key=lambda r: r.rule):
    if rule.endpoint == 'static':
        continue
    path = re.sub(r'<(?:[^:<>]+:)?([^<>]+)>', r'{\1}', rule.rule)
    path = path_by_shape.setdefault(re.sub(r'\{[^}]+\}', '{}', path), path)
    for method in sorted(rule.methods - {'HEAD','OPTIONS'}):
        parameters = []
        for key, converter in zip(re.findall(r'\{([^}]+)\}', path), rule._converters.values()):
            schema = {'type':'integer','minimum':1} if converter.__class__.__name__ == 'IntegerConverter' else {'type':'string'}
            if hasattr(converter, 'items'):
                schema['enum'] = sorted(converter.items)
            parameters.append({'name':key,'in':'path','required':True,'schema':schema})
        operation = {'operationId':rule.endpoint.replace('.','_') + '_' + method.lower(), 'tags':[rule.endpoint.split('.')[0]], 'parameters':parameters,
                     'responses':{'200':{'description':'JSON data envelope'},'400':{'description':'Invalid input'},'401':{'description':'Invalid API key'},'404':{'description':'Record not found'},'409':{'description':'Integrity/workflow conflict'},'503':{'description':'Database unavailable'}}}
        if method == 'DELETE':
            operation['responses'].pop('200')
            operation['responses']['204'] = {'description':'Deleted; empty body'}
        body_schema = workflows.get(rule.endpoint)
        prefix, _, handler = rule.endpoint.partition('.')
        if handler.endswith('_collection'):
            table = handler.removesuffix('_collection')
            if table in CATALOG:
                if method == 'POST':
                    body_schema = {'$ref':'#/components/schemas/' + table}
                elif method == 'GET':
                    parameters.extend(collection_parameters((table,)))
        elif method == 'GET' and rule.endpoint in relationship_collections:
            parameters.extend(collection_parameters(relationship_collections[rule.endpoint],
                                                    dates=rule.endpoint == 'records.records', search=True))
        elif method == 'GET' and prefix in ('reports', 'customers', 'vehicles') and handler in (
            'report', 'availability', 'upcoming', 'customer_related', 'service_history'
        ):
            parameters.extend(collection_parameters(dates=True))
        elif handler.endswith('_item') and method == 'PUT':
            table = handler.removesuffix('_item')
            body_schema = subset(table, sorted(CATALOG[table].columns.keys() - set(CATALOG[table].keys)))
        if rule.endpoint in ('services.perform','services.edit_task') and method in ('POST','PUT'):
            variants = []
            for table in ('PERFORMS_TEST','PERFORMS_REPLACEMENT'):
                keys = set(CATALOG[table].columns) - {'AppointmentID','IsAdditional'}
                if method == 'PUT':
                    keys -= set(CATALOG[table].keys)
                variants.append(subset(table, sorted(keys), sorted(keys-set(CATALOG[table].optional)) if method == 'POST' else ()))
            body_schema = {'anyOf':variants,'description':'Use the schema matching the tests or replacements path kind.'}
        if rule.endpoint in ('appointments.additional','packages.add_task','packages.change_task') and method in ('POST','PUT'):
            variants = []
            tables = ('ADDITIONALLY_SCHEDULED_TEST','ADDITIONALLY_SCHEDULED_REPLACEMENT') if prefix == 'appointments' else ('CONTAINS','REQUIRES')
            for table in tables:
                cols = set(CATALOG[table].columns) - {'AppointmentID','PackageID'}
                if method == 'PUT':
                    cols -= set(CATALOG[table].keys)
                variants.append(subset(table, sorted(cols), sorted(cols) if method == 'POST' else ()))
            body_schema = {'anyOf':variants}
        if method in ('POST','PUT') and body_schema:
            operation['requestBody'] = {'required':True,'content':{'application/json':{'schema':body_schema}}}
        if method == 'POST' and rule.endpoint not in ('ownership.transfer','appointments.cancel','appointments.check_in','services.complete'):
            operation['responses']['201'] = operation['responses'].pop('200')
            operation['responses']['201']['description'] = 'Created; JSON data envelope'
        if rule.endpoint == 'health':
            operation['security'] = []
        if any(parameter['name'] == 'limit' for parameter in parameters):
            operation['responses']['200']['description'] = 'JSON data array with pagination (limit, offset, has_more). The dealership-profit aggregate returns data only.' if rule.endpoint == 'reports.report' else 'JSON data array with pagination (limit, offset, has_more).'
        paths.setdefault(path, {})[method.lower()] = operation

write_json(ROOT/'docs'/'openapi.json', {
    'openapi':'3.1.0','info':{'title':'Car Dealership Management Backend','version':'1.0.0','description':'MySQL backend preserving all 23 approved tables. Configure API_KEY on the server and send X-API-Key for protected operations. See docs/api.md for workflow policies and exact envelope examples.'},
    'servers':[{'url':'http://127.0.0.1:5000'}], 'security':[{'ApiKey':[]}],
    'paths':paths,'components':{'securitySchemes':{'ApiKey':{'type':'apiKey','in':'header','name':'X-API-Key'}},'schemas':schemas}})

mapping = {}


def rules(start, end, mechanism, location, test):
    for number in range(start, end+1):
        mapping[number] = (mechanism, location, test)


rules(1,7,'PK/FK, NOT NULL, CHECK; Python contact validation; restricted historical deletes','database/schema.sql; services/customer_service.py; repositories/catalog.py','test_customers.py::test_customer_crud_search_and_relationships; test_contacts_are_not_unique_and_history_blocks_deletion')
rules(8,10,'PK/FK; NOT NULL; Python validation','database/schema.sql; repositories/catalog.py','test_vehicles.py::test_register_subtypes_and_partial_specialization; test_invalid_inventory')
rules(11,15,'PK/FK; subtype INSERT triggers and immutable keys; partial specialization policy','database/triggers.sql; docs/design.md','test_vehicles.py::test_disjoint_subtypes_on_mysql; test_register_subtypes_and_partial_specialization')
rules(16,18,'CHECK and Python domains; required registration; no unique plate/state policy adopted','database/schema.sql; services/vehicle_service.py; docs/design.md','test_integrity.py::test_database_rejects_invalid_writes; test_vehicles.py::test_register_subtypes_and_partial_specialization')
rules(19,27,'PK/FK; last-owner trigger; parent row locks; assertion before COMMIT; atomic owner creation/transfer','services/vehicle_service.py; services/ownership_service.py; database/procedures.sql','test_vehicles.py::test_owner_registration_atomic_and_last_owner; test_integrity.py::test_ownerless_creation_rolls_back_at_commit')
rules(28,28,'Documented schema limitation: current membership and single StartDate, no complete periods','docs/design.md; docs/api.md','test_vehicles.py::test_owner_registration_atomic_and_last_owner (current membership only)')
rules(29,38,'PK/FK/CHECK; vehicle and inventory SELECT FOR UPDATE; validate buyers and capture Cost','services/sales_service.py; database/schema.sql; database/procedures.sql','test_sales.py::test_sale_captures_cost_and_all_buyers; test_concurrent_sale_only_one_commits; test_failed_sale_rolls_back_every_table')
rules(39,40,'Derived SQL view, never stored','database/views.sql: sale_profit','test_services.py::test_financial_reports_no_join_fanout')
rules(41,41,'No minimum-profit constraint; prices must be nonnegative','services/sales_service.py','test_sales.py::test_below_cost_is_allowed')
rules(42,43,'Atomic transaction; SQL parent locks; assertion before COMMIT; exception ROLLBACK','services/sales_service.py; db.py','test_sales.py::test_failed_sale_rolls_back_every_table; test_concurrent_sale_only_one_commits')
rules(44,44,'Immutable purchase triggers; restrictive FKs; no buyback API; limitation documented','database/triggers.sql; docs/design.md','test_sales.py::test_sale_captures_cost_and_all_buyers; test_integrity.py::test_database_rejects_invalid_writes')
rules(45,53,'PK/FK, Boolean CHECK, NOT NULL; composite relationship identity','database/schema.sql; services/package_service.py','test_services.py::test_package_creation_and_final_task_guard; test_integrity.py::test_exact_schema_and_full_seed')
rules(54,55,'Atomic package creation; SQL minimum-task assertion; final-task trigger; freeze booked packages','database/procedures.sql; database/triggers.sql; services/package_service.py','test_services.py::test_package_creation_and_final_task_guard')
rules(56,57,'Nonnegative CHECK; package-specific labor overrides (documented functional dependency)','database/schema.sql; docs/design.md','test_services.py::test_package_creation_and_final_task_guard')
rules(58,65,'PK/FK and required PackageID; multiple references permitted; package policy documented','database/schema.sql; services/appointment_service.py','test_appointments.py::test_capacity_is_configurable_and_slot_not_unique; test_booking_extra_tasks_and_rollback')
rules(66,72,'Python timezone/date checks; slot/vehicle locks; interval overlap and configurable capacity; row CHECK','services/appointment_service.py; database/schema.sql; database/triggers.sql','test_appointments.py::test_past_booking_and_date_order; test_overlap_reschedule_and_cancellation; test_concurrent_overlap; test_services.py::test_completion_time_order')
rules(73,76,'Status CHECK and transition/final-state triggers; no cancelled performed work','database/triggers.sql; services/appointment_service.py','test_appointments.py::test_status_flow_and_booking_package_conflict; test_completed_scheduling_is_frozen; test_services.py::test_cancelled_cannot_receive_work')
rules(77,77,'Booking and additional task insertion share one transaction','services/appointment_service.py; db.py','test_appointments.py::test_booking_extra_tasks_and_rollback')
rules(78,78,'Configurable Python owner-membership policy; default false','config.py; services/appointment_service.py','test_appointments.py::test_owner_policy')
rules(79,87,'PK/FK; active-parent and package-dedup triggers; separate scheduled/performed tables; active removal checks','services/appointment_service.py; database/triggers.sql','test_appointments.py::test_booking_extra_tasks_and_rollback; test_services.py::test_additional_work_pending_results_and_unscheduling')
rules(88,91,'Shared PK/FK weak entity; atomic start workflow; active-parent guard','database/schema.sql; services/maintenance_service.py; database/triggers.sql','test_services.py::test_complete_service_with_mandatory_tasks; test_appointments.py::test_status_flow_and_booking_package_conflict')
rules(92,98,'Completion trigger validates performed/mandatory/additional tasks, diagnostics, timestamps; final-state guards','database/triggers.sql; services/maintenance_service.py','test_services.py::test_completion_missing_tasks_rolls_back; test_additional_work_pending_results_and_unscheduling; test_complete_service_with_mandatory_tasks; test_completion_time_order')
rules(99,106,'PK/FK; nonempty-name and nonnegative labor CHECK; composite performed keys','database/schema.sql; repositories/catalog.py','test_integrity.py::test_database_rejects_invalid_writes; test_services.py::test_invalid_task_values_and_unplanned_authorization')
rules(107,109,'DiagnosticResults domain Pending/Passed/Failed; completion rejects Pending; derived IsAdditional checked by trigger','repositories/catalog.py; services/maintenance_service.py; database/triggers.sql','test_services.py::test_additional_work_pending_results_and_unscheduling; test_invalid_task_values_and_unplanned_authorization')
rules(110,110,'Server-side ALLOW_UNPLANNED_TASKS policy (default false); request cannot grant authority','config.py; services/maintenance_service.py','test_services.py::test_invalid_task_values_and_unplanned_authorization')
rules(111,114,'Composite PK/FKs; predefined mapping only, interpreted on Failed result','database/schema.sql; services/maintenance_service.py','test_services.py::test_passed_tests_do_not_trigger_failure_replacements; test_shared_failed_requirement_is_deduplicated')
rules(115,119,'Derived SQL requirements; idempotent additional scheduling; completion trigger requires replacements; performed composite key','services/maintenance_service.py; database/procedures.sql; database/triggers.sql','test_services.py::test_failed_test_schedules_requirements_and_blocks_completion; test_shared_failed_requirement_is_deduplicated; test_passed_tests_do_not_trigger_failure_replacements')
rules(120,127,'PK/FK; nonempty and nonnegative CHECK; Python task authorization; IsAdditional and compatibility triggers','database/schema.sql; services/maintenance_service.py; database/triggers.sql','test_services.py::test_invalid_task_values_and_unplanned_authorization; test_reject_incompatible_parts; test_complete_service_with_mandatory_tasks')
rules(128,128,'ER total participation unconfirmed; execution requires parts, unused catalog definitions may temporarily have none','docs/design.md; database/triggers.sql','test_services.py::test_reject_incompatible_parts (execution policy); test_integrity.py::test_exact_schema_and_full_seed')
rules(129,136,'PK/FK; positive integer quantity, nonnegative price CHECK; composite compatibility identity','database/schema.sql; repositories/catalog.py','test_integrity.py::test_database_rejects_invalid_writes; test_vehicles.py::test_vehicle_type_domain_and_compatibility')
rules(137,138,'Replacement trigger checks every associated part has matching USED_IN type; parent definition locks','database/triggers.sql; services/maintenance_service.py','test_services.py::test_reject_incompatible_parts')
rules(139,139,'Restrictive FKs; consumed-part/compatibility and definition freeze triggers','database/schema.sql; database/triggers.sql','test_services.py::test_freeze_parts_and_package_catalog_history')
rules(140,141,'Documentary limitation: definition-level quantity/charge; freeze consumed parts; no per-service usage claim','docs/design.md; docs/security.md','test_services.py::test_freeze_parts_and_package_catalog_history; test_financial_reports_no_join_fanout')
rules(142,146,'Derived SQL aggregation/views; independent branches preaggregated; PriceCharged assumed per-unit','database/views.sql; docs/design.md','test_services.py::test_financial_reports_no_join_fanout')
rules(147,149,'SQL spending view; equal buyer shares are an explicit convention, not actual payments','database/views.sql: customer_spending; docs/reports.md','test_services.py::test_financial_reports_no_join_fanout')
rules(150,151,'JOIN/GROUP BY/SUM/subqueries/views; no stored derived attributes','database/views.sql; services/report_service.py','test_services.py::test_financial_reports_no_join_fanout; test_integrity.py::test_exact_schema_and_full_seed')
rules(152,152,'Freeze consumed definitions; document missing historical per-service part snapshots and proposed extension','database/triggers.sql; docs/design.md','test_services.py::test_freeze_parts_and_package_catalog_history; test_financial_reports_no_join_fanout')

source = json.loads((ROOT/'docs'/'rules.json').read_text(encoding='utf8'))
assert len(source) == len(mapping) == 152
rows = []
for number in range(1,153):
    key = f'BR{number:02}'
    mechanism, location, test = mapping[number]
    rows.append('| ' + ' | '.join(item.replace('|','\\|') for item in (key, source[key], mechanism, location, test)) + ' |')
(ROOT/'docs'/'business_rules.md').write_text('# Business-rule enforcement matrix\n\nAll 152 rules from the supplied brief are listed. Documentary limitations and unconfirmed ER participation are explicitly identified rather than reported as implemented capabilities. Test references identify representative executable evidence; they are not claims that every documentary assumption is automatically proven. MySQL cannot defer assertions; backend-controlled writes call assert_integrity before commit. See [security.md](security.md) for the trusted DML-account boundary.\n\n| Rule ID | Business rule | Enforcement mechanism | SQL or Python location | Test case |\n|---|---|---|---|---|\n' + '\n'.join(rows) + '\n',encoding='utf8')
print(f'Generated OpenAPI for {sum(len(x) for x in paths.values())} operations and {len(rows)} business-rule rows')
