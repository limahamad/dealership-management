from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from conftest import authenticated_client, book, data


def test_date_filters_sorting_and_pagination(client):
    first = client.get('/api/customers?sort_by=LastName&order=desc&limit=2')
    assert [row['LastName'] for row in data(first)] == ['Wilson', 'Parker']
    assert first.json['pagination'] == {'limit': 2, 'offset': 0, 'has_more': True}
    last = client.get('/api/customers?sort_by=LastName&order=desc&limit=2&offset=2')
    assert [row['LastName'] for row in data(last)] == ['Bennett']
    assert last.json['pagination']['has_more'] is False
    sale = data(client.get('/api/sales?date_from=2025-01-10&date_to=2025-01-10'))
    assert [row['VID'] for row in sale] == [1]
    assert data(client.get('/api/customers/3/purchases?date_to=2025-01-31')) == []
    assert data(client.get('/api/reports/dealership-profit?date_to=2025-01-31')) == [{'SalesCount': 1, 'TotalProfit': '4000.00'}]
    durations = data(client.get('/api/reports/appointment-durations?date_from=2025-03-10&date_to=2025-03-10'))
    assert [row['AppointmentID'] for row in durations] == [1]
    slots = data(client.get('/api/reports/slot-availability?limit=1&sort_by=SlotID&order=desc'))
    assert [row['SlotID'] for row in slots] == [4]
    assert client.get('/api/sales?date_from=2025-03-01&date_to=2025-01-01').status_code == 400
    assert client.get('/api/sales?date_from=invalid').status_code == 400
    assert client.get('/api/sales?sort_by=UnknownColumn').status_code == 400
    assert client.get('/api/sales?order=sideways').status_code == 400


def test_booking_extra_tasks_and_rollback(client, sql):
    aid = data(book(client, AdditionalTests=[2], AdditionalReplacements=[2]))['AppointmentID']
    assert len(sql('SELECT * FROM ADDITIONALLY_SCHEDULED_TEST WHERE AppointmentID=%s', (aid,))) == 1
    assert sql('SELECT * FROM PERFORMS_TEST WHERE AppointmentID=%s', (aid,)) == []
    assert client.post(f'/api/appointments/{aid}/additional-tests', json={'TestID':1}).status_code == 409
    assert client.delete(f'/api/appointments/{aid}/additional-tests/2').status_code == 204
    assert client.post(f'/api/appointments/{aid}/cancel').status_code == 200
    before = sql('SELECT COUNT(*) AS n FROM SERVICE_APPOINTMENT')[0]['n']
    assert book(client, AdditionalTests=[999]).status_code == 409
    assert sql('SELECT COUNT(*) AS n FROM SERVICE_APPOINTMENT')[0]['n'] == before


def test_overlap_reschedule_and_cancellation(client):
    aid = data(book(client))['AppointmentID']
    assert book(client, SlotID=3).status_code == 409
    assert client.put(f'/api/appointments/{aid}', json={'SlotID':4}).status_code == 200
    assert book(client, SlotID=3).status_code == 201
    assert client.put(f'/api/appointments/{aid}', json={'Status':'Completed'}).status_code == 400
    assert client.post(f'/api/appointments/{aid}/cancel').status_code == 200
    assert client.put(f'/api/appointments/{aid}', json={'SlotID':2}).status_code == 409


def test_past_booking_and_date_order(client):
    assert book(client, SlotID=1).status_code == 400
    assert book(client, BookingDate='2099-01-01').status_code == 400
    assert book(client, BookingDate='2025-02-30').status_code == 400


def test_capacity_is_configurable_and_slot_not_unique(client, app):
    aid = data(book(client))['AppointmentID']
    assert data(client.get('/api/reports/slot-availability'))[0]['ActiveBookings'] == 2
    data(client.post(f'/api/appointments/{aid}/cancel'))
    app.config['SLOT_CAPACITY'] = 1
    try:
        assert book(client).status_code == 409
    finally:
        app.config['SLOT_CAPACITY'] = 0


def test_owner_policy(client, app):
    app.config['BOOKING_REQUIRES_OWNER'] = True
    try:
        assert book(client, CustomerID=3).status_code == 409
        assert book(client, CustomerID=2).status_code == 201
    finally:
        app.config['BOOKING_REQUIRES_OWNER'] = False


def test_completed_scheduling_is_frozen(client):
    assert client.put('/api/appointments/1', json={'SlotID':4}).status_code == 409
    assert client.post('/api/appointments/1/cancel').status_code == 409


def test_concurrent_overlap(app, sql):
    barrier = Barrier(2)
    def attempt(slot):
        with authenticated_client(app) as client:
            barrier.wait(timeout=10)
            return book(client, SlotID=slot).status_code
    with ThreadPoolExecutor(max_workers=2) as executor:
        codes = list(executor.map(attempt, [2,3]))
    assert sorted(codes) == [201,409]
    assert sql("SELECT COUNT(*) AS n FROM SERVICE_APPOINTMENT WHERE VID=1 AND Status='Scheduled'")[0]['n'] == 1


def test_status_flow_and_booking_package_conflict(client):
    aid = data(book(client, AdditionalTests=[2]))['AppointmentID']
    assert client.put(f'/api/appointments/{aid}', json={'PackageID':2}).status_code == 409
    assert client.post(f'/api/services/{aid}/start', json={}).status_code == 409
    data(client.post(f'/api/appointments/{aid}/check-in', json={}))
    assert client.post(f'/api/appointments/{aid}/cancel').status_code == 409
