from datetime import datetime, timedelta
from decimal import Decimal

from flask import current_app

from db import transaction
from repositories.catalog import CATALOG, clean
from utils.validators import fields, ids, temporal, now
from utils.exceptions import APIError, Conflict

ADDITIONAL_TASKS = {'tests': 'ADDITIONALLY_SCHEDULED_TEST', 'replacements': 'ADDITIONALLY_SCHEDULED_REPLACEMENT'}

def lock_slots(repo):
    repo.query('SELECT SlotID FROM TIME_SLOT ORDER BY SlotID FOR UPDATE')


def validate_schedule(repo, values, excluding=0):
    slot = repo.get('TIME_SLOT', {'SlotID': values['SlotID']})
    repo.get('CUSTOMER', {'CustomerID': values['CustomerID']})
    repo.get('CUSTOMER_OWNED', {'VID': values['VID']})
    repo.get('SERVICE_PACKAGE', {'PackageID': values['PackageID']}, lock=True)
    start = datetime.combine(slot['Date'], datetime.min.time()) + slot['ScheduledTime']
    end = start + timedelta(seconds=float(slot['EstimatedHours'] * Decimal(3600)))
    if values['BookingDate'] > slot['Date'] or values['BookingDate'] > now().date():
        raise APIError('BookingDate must be on or before today and the slot date')
    if not current_app.config['ALLOW_HISTORICAL_BOOKINGS'] and start < now():
        raise APIError('Cannot book appointments in the past')
    if current_app.config['BOOKING_REQUIRES_OWNER']:
        if not repo.get('OWNS', {'VID': values['VID'], 'CustomerID': values['CustomerID']}, required=False):
            raise Conflict('Booking customer must own the vehicle')
    overlap = repo.one("SELECT a.AppointmentID FROM SERVICE_APPOINTMENT a JOIN TIME_SLOT s ON s.SlotID=a.SlotID WHERE a.VID=%s AND a.AppointmentID<>%s AND a.Status IN ('Scheduled','CheckedIn','InProgress') AND TIMESTAMP(s.`Date`,s.ScheduledTime) < %s AND TIMESTAMPADD(SECOND,CAST(s.EstimatedHours*3600 AS SIGNED),TIMESTAMP(s.`Date`,s.ScheduledTime)) > %s LIMIT 1", (values['VID'], excluding, end, start), required=False)
    if overlap:
        raise Conflict('Vehicle already has an overlapping active appointment')
    capacity = current_app.config['SLOT_CAPACITY']
    if capacity:
        count = repo.one("SELECT COUNT(*) AS n FROM SERVICE_APPOINTMENT WHERE SlotID=%s AND AppointmentID<>%s AND Status IN ('Scheduled','CheckedIn','InProgress')", (values['SlotID'], excluding))['n']
        if count >= capacity:
            raise Conflict('Time slot capacity has been reached')


def additional(repo, appointment, tests, replacements):
    for kind, items in (('tests', tests), ('replacements', replacements)):
        table = ADDITIONAL_TASKS[kind]
        _, col = CATALOG[table].keys
        for task_id in items:
            repo.insert(table, {'AppointmentID': appointment, col: task_id})


def book(data):
    required = {'CustomerID', 'VID', 'SlotID', 'PackageID'}
    fields(data, required | {'BookingDate', 'AdditionalTests', 'AdditionalReplacements'}, required)
    tests = ids(data.get('AdditionalTests', []), 'AdditionalTests', False)
    replacements = ids(data.get('AdditionalReplacements', []), 'AdditionalReplacements', False)
    raw = {k: v for k, v in data.items() if k not in ('AdditionalTests', 'AdditionalReplacements')}
    raw.setdefault('BookingDate', now().date().isoformat())
    raw['Status'] = 'Scheduled'
    values = clean('SERVICE_APPOINTMENT', raw)
    with transaction(write=True) as repo:
        lock_slots(repo)
        repo.get('VEHICLE', {'VID': values['VID']}, lock=True)
        validate_schedule(repo, values)
        aid = repo.insert('SERVICE_APPOINTMENT', values)
        additional(repo, aid, tests, replacements)
        return repo.get('SERVICE_APPOINTMENT', {'AppointmentID': aid})


def update(aid, data):
    fields(data, {'CustomerID', 'VID', 'SlotID', 'PackageID', 'BookingDate'})
    if not data:
        raise APIError('At least one scheduling field is required')
    changes = clean('SERVICE_APPOINTMENT', data, update=True)
    with transaction(write=True) as repo:
        lock_slots(repo)
        old = repo.get('SERVICE_APPOINTMENT', {'AppointmentID': aid}, lock=True)
        if old['Status'] != 'Scheduled':
            raise Conflict('Only Scheduled appointments may be rescheduled')
        merged = dict(old, **changes)
        repo.get('VEHICLE', {'VID': merged['VID']}, lock=True)
        validate_schedule(repo, merged, aid)
        if merged['PackageID'] != old['PackageID']:
            conflict = repo.one('SELECT t.TestID FROM ADDITIONALLY_SCHEDULED_TEST t JOIN CONTAINS c ON c.TestID=t.TestID WHERE t.AppointmentID=%s AND c.PackageID=%s UNION ALL SELECT r.ReplacementID FROM ADDITIONALLY_SCHEDULED_REPLACEMENT r JOIN REQUIRES p ON p.ReplacementID=r.ReplacementID WHERE r.AppointmentID=%s AND p.PackageID=%s', (aid, merged['PackageID'], aid, merged['PackageID']), required=False)
            if conflict:
                raise Conflict('New package duplicates scheduled additional tasks')
        repo.update('SERVICE_APPOINTMENT', {'AppointmentID': aid}, changes)
        return repo.get('SERVICE_APPOINTMENT', {'AppointmentID': aid})


def cancel(aid):
    with transaction(write=True) as repo:
        repo.get('SERVICE_APPOINTMENT', {'AppointmentID': aid}, lock=True)
        repo.update('SERVICE_APPOINTMENT', {'AppointmentID': aid}, {'Status': 'Cancelled'})
        return repo.get('SERVICE_APPOINTMENT', {'AppointmentID': aid})


def check_in(aid, data):
    fields(data, {'DropOffTime'})
    stamp = temporal(data['DropOffTime'], 'DropOffTime', 'datetime') if 'DropOffTime' in data else now().replace(microsecond=0)
    with transaction(write=True) as repo:
        repo.get('SERVICE_APPOINTMENT', {'AppointmentID': aid}, lock=True)
        repo.update('SERVICE_APPOINTMENT', {'AppointmentID': aid}, {'DropOffTime': stamp, 'Status': 'CheckedIn'})
        return repo.get('SERVICE_APPOINTMENT', {'AppointmentID': aid})


def change_additional(aid, kind, data=None, task_id=None, deleting=False):
    table = ADDITIONAL_TASKS[kind]
    _, col = CATALOG[table].keys
    with transaction(write=True) as repo:
        repo.get('SERVICE_APPOINTMENT', {'AppointmentID': aid}, lock=True)
        if deleting:
            repo.delete(table, {'AppointmentID': aid, col: task_id})
            return None
        fields(data, {col}, {col})
        values = clean(table, dict(data, AppointmentID=aid))
        repo.insert(table, values)
        return values
