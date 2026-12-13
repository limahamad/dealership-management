from flask import current_app

from db import transaction
from repositories.catalog import CATALOG, clean
from utils.validators import fields, integer, temporal, now
from utils.exceptions import APIError, Conflict

PERFORMED_TASKS = {
    'tests': ('PERFORMS_TEST', 'TestID', 'CONTAINS', 'ADDITIONALLY_SCHEDULED_TEST', 'TEST'),
    'replacements': ('PERFORMS_REPLACEMENT', 'ReplacementID', 'REQUIRES', 'ADDITIONALLY_SCHEDULED_REPLACEMENT', 'PART_REPLACEMENT'),
}


def start(aid, data):
    fields(data, {'ServiceNotes'})
    record = clean('GIVEN_SERVICE', dict(data, AppointmentID=aid))
    with transaction(write=True) as repo:
        appointment = repo.get('SERVICE_APPOINTMENT', {'AppointmentID': aid}, lock=True)
        if appointment['Status'] != 'CheckedIn':
            raise Conflict('Check in the appointment before starting service')
        repo.update('SERVICE_APPOINTMENT', {'AppointmentID': aid}, {'Status': 'InProgress'})
        repo.insert('GIVEN_SERVICE', record)
        return repo.get('GIVEN_SERVICE', {'AppointmentID': aid})


def record(aid, kind, data, task_id=None):
    table, col, package, scheduled, catalog = PERFORMED_TASKS[kind]
    editing = task_id is not None
    allowed = CATALOG[table].columns.keys() - {'AppointmentID', 'IsAdditional'}
    if editing:
        allowed -= {col}
    fields(data, allowed)
    if editing and not data:
        raise APIError('At least one performed-task field is required')
    with transaction(write=True) as repo:
        appointment = repo.get('SERVICE_APPOINTMENT', {'AppointmentID': aid}, lock=True)
        if appointment['Status'] != 'InProgress':
            raise Conflict('Performed tasks require an InProgress appointment')
        repo.get('GIVEN_SERVICE', {'AppointmentID': aid})
        if editing:
            old = repo.get(table, {'AppointmentID': aid, col: task_id}, lock=True)
            merged = dict(old, **data)
        else:
            merged = dict(data, AppointmentID=aid)
            if col not in merged:
                raise APIError(f'{col} is required')
        task = integer(merged[col], col)
        keys = {'AppointmentID': aid, col: task}
        repo.get(catalog, {col: task}, lock=True)
        member = repo.get(package, {'PackageID': appointment['PackageID'], col: task}, required=False)
        scheduled_task = repo.get(scheduled, keys, required=False)
        failure_required = kind == 'replacements' and any(
            row['ReplacementID'] == task for row in repo.call('CALL required_replacements(%s)', (aid,))
        )
        if not (member or scheduled_task or failure_required or current_app.config['ALLOW_UNPLANNED_TASKS']):
            raise Conflict('Unplanned tasks require server-side authorization')
        merged['IsAdditional'] = int(not member)
        values = clean(table, merged)
        if editing:
            repo.update(table, keys, {key: value for key, value in values.items() if key not in keys})
        else:
            repo.insert(table, values)
        requirements = repo.call('CALL required_replacements(%s)', (aid,))
        if kind == 'tests':
            for replacement in requirements:
                rid = replacement['ReplacementID']
                in_package = repo.get('REQUIRES', {'PackageID': appointment['PackageID'], 'ReplacementID': rid}, required=False)
                if not in_package:
                    repo.query('INSERT INTO ADDITIONALLY_SCHEDULED_REPLACEMENT (AppointmentID,ReplacementID) VALUES (%s,%s) ON DUPLICATE KEY UPDATE ReplacementID=VALUES(ReplacementID)', (aid, rid))
        return {'Performed': repo.get(table, keys), 'RequiredReplacements': requirements}


def delete_task(aid, kind, task_id):
    table, col, *_ = PERFORMED_TASKS[kind]
    with transaction(write=True) as repo:
        repo.get('SERVICE_APPOINTMENT', {'AppointmentID': aid}, lock=True)
        repo.delete(table, {'AppointmentID': aid, col: task_id})


def complete(aid, data):
    fields(data, {'PickUpTime', 'ServiceNotes'})
    pickup = temporal(data['PickUpTime'], 'PickUpTime', 'datetime') if 'PickUpTime' in data else now().replace(microsecond=0)
    with transaction(write=True) as repo:
        repo.get('SERVICE_APPOINTMENT', {'AppointmentID': aid}, lock=True)
        if 'ServiceNotes' in data:
            notes = clean('GIVEN_SERVICE', {'ServiceNotes': data['ServiceNotes']}, update=True)
            repo.update('GIVEN_SERVICE', {'AppointmentID': aid}, notes)
        repo.update('SERVICE_APPOINTMENT', {'AppointmentID': aid}, {'PickUpTime': pickup, 'Status': 'Completed'})
        return repo.one('SELECT * FROM service_costs WHERE AppointmentID=%s', (aid,))


def details(aid):
    with transaction() as repo:
        appointment = repo.get('SERVICE_APPOINTMENT', {'AppointmentID': aid})
        return {
            'Appointment': appointment,
            'Service': repo.get('GIVEN_SERVICE', {'AppointmentID': aid}, required=False),
            'Tests': repo.query('SELECT p.*,t.TestName FROM PERFORMS_TEST p JOIN TEST t ON t.TestID=p.TestID WHERE AppointmentID=%s', (aid,)),
            'Replacements': repo.query('SELECT p.*,r.ReplacementName FROM PERFORMS_REPLACEMENT p JOIN PART_REPLACEMENT r ON r.ReplacementID=p.ReplacementID WHERE AppointmentID=%s', (aid,)),
            'Parts': repo.query('SELECT p.*,p.Quantity*p.PriceCharged AS PartsCharge FROM PERFORMS_REPLACEMENT r JOIN PART p ON p.ReplacementID=r.ReplacementID WHERE r.AppointmentID=%s', (aid,)),
            'RequiredReplacements': repo.call('CALL required_replacements(%s)', (aid,)),
            'AdditionalTests': repo.query('SELECT * FROM ADDITIONALLY_SCHEDULED_TEST WHERE AppointmentID=%s', (aid,)),
            'AdditionalReplacements': repo.query('SELECT * FROM ADDITIONALLY_SCHEDULED_REPLACEMENT WHERE AppointmentID=%s', (aid,)),
            'Costs': repo.one('SELECT * FROM service_costs WHERE AppointmentID=%s', (aid,), required=False),
            'Duration': repo.one('SELECT * FROM appointment_durations WHERE AppointmentID=%s', (aid,)),
        }
