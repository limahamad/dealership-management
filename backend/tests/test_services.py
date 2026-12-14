import pytest

from conftest import data, book, start, perform_test, perform_replacement, complete


def test_create_replacement_job_with_parts_and_compatibility(client):
    job = data(client.post('/api/replacements', json={
        'ReplacementName': 'Cabin filter change', 'LaborTime': '0.50', 'LaborRate': '40.00',
        'CompatibleTypeIDs': [1, 2],
        'Parts': [
            {'PartName': 'Cabin filter', 'Quantity': 1, 'UnitPrice': '12.00', 'PriceCharged': '20.00'},
            {'PartName': 'Clips', 'Quantity': 2, 'UnitPrice': '1.00', 'PriceCharged': '2.00'},
        ],
    }))
    replacement_id = job['ReplacementID']
    parts = data(client.get(f'/api/parts?ReplacementID={replacement_id}'))
    assert [part['PartName'] for part in parts] == ['Cabin filter', 'Clips']
    for part in parts:
        fits = data(client.get(f"/api/parts/{part['PartID']}/compatible-vehicles"))
        assert {vehicle['TypeID'] for vehicle in fits} == {1, 2}
    aid = start(client, AdditionalReplacements=[replacement_id])
    assert perform_replacement(client, aid, rid=replacement_id).status_code == 201
    bill = data(client.get(f'/api/services/{aid}'))
    assert bill['Costs']['PartsCost'] == '24.00'


def test_invalid_replacement_part_rolls_back_the_catalog_entry(client, sql):
    response = client.post('/api/replacements', json={
        'ReplacementName': 'Invalid catalog bundle', 'LaborTime': '0.50', 'LaborRate': '40.00',
        'CompatibleTypeIDs': [1],
        'Parts': [
            {'PartName': 'Temporary filter', 'Quantity': 1, 'UnitPrice': '12.00', 'PriceCharged': '20.00'},
            {'PartName': 'Invalid clip', 'Quantity': 0, 'UnitPrice': '1.00', 'PriceCharged': '2.00'},
        ],
    })
    assert response.status_code == 400
    assert not sql('SELECT ReplacementID FROM PART_REPLACEMENT WHERE ReplacementName=%s', ('Invalid catalog bundle',))
    assert not sql('SELECT PartID FROM PART WHERE PartName=%s', ('Temporary filter',))


def test_complete_service_with_mandatory_tasks(client):
    aid = start(client)
    assert perform_test(client, aid).status_code == 201
    assert perform_replacement(client, aid).status_code == 201
    cost = data(complete(client, aid))
    assert cost['TotalServiceCost'] == '88.0000'
    assert data(client.get(f'/api/services/{aid}'))['Appointment']['Status'] == 'Completed'
    assert client.put(f'/api/services/{aid}', json={'ServiceNotes':'change'}).status_code == 409
    assert client.put(f'/api/services/{aid}/tests/1', json={'Notes':'change'}).status_code == 409
    assert client.delete(f'/api/services/{aid}/replacements/1').status_code == 409


@pytest.mark.parametrize('performed,expected', [('none','performed tasks'),('test','mandatory package replacements'),('replacement','mandatory package tests')])
def test_completion_missing_tasks_rolls_back(client, performed, expected, sql):
    aid = start(client)
    if performed == 'test':
        data(perform_test(client, aid))
    if performed == 'replacement':
        data(perform_replacement(client, aid))
    response = complete(client, aid)
    assert response.status_code == 409
    assert expected in response.get_json()['error']['message']
    row = sql('SELECT Status,PickUpTime FROM SERVICE_APPOINTMENT WHERE AppointmentID=%s', (aid,))[0]
    assert row == {'Status':'InProgress','PickUpTime':None}


def test_failed_test_schedules_requirements_and_blocks_completion(client, sql):
    aid = start(client)
    result = data(perform_test(client, aid, result='Failed'))
    assert result['RequiredReplacements'][0]['ReplacementID'] == 2
    assert len(sql('SELECT * FROM ADDITIONALLY_SCHEDULED_REPLACEMENT WHERE AppointmentID=%s AND ReplacementID=2', (aid,))) == 1
    data(perform_replacement(client, aid))
    assert complete(client, aid).status_code == 409
    assert client.delete(f'/api/appointments/{aid}/additional-replacements/2').status_code == 204
    response = complete(client, aid)
    assert 'Failed tests require' in response.get_json()['error']['message']
    data(perform_replacement(client, aid, rid=2))
    assert complete(client, aid).status_code == 200


def test_passed_tests_do_not_trigger_failure_replacements(client, sql):
    aid = start(client)
    assert data(perform_test(client, aid))['RequiredReplacements'] == []
    assert sql('SELECT * FROM ADDITIONALLY_SCHEDULED_REPLACEMENT WHERE AppointmentID=%s', (aid,)) == []


def test_shared_failed_requirement_is_deduplicated(client, sql):
    aid = start(client)
    data(perform_test(client, aid, result='Failed'))
    data(perform_test(client, aid, tid=3, result='Failed'))
    assert len(sql('SELECT * FROM ADDITIONALLY_SCHEDULED_REPLACEMENT WHERE AppointmentID=%s AND ReplacementID=2', (aid,))) == 1
    data(perform_replacement(client, aid, rid=2))
    assert perform_replacement(client, aid, rid=2).status_code == 409


def test_reject_incompatible_parts(client):
    aid = start(client, CustomerID=3, VID=2, SlotID=4, PackageID=2, AdditionalReplacements=[2])
    assert perform_replacement(client, aid, rid=2).status_code == 409


def test_additional_work_pending_results_and_unscheduling(client):
    aid = start(client, AdditionalTests=[2])
    data(perform_test(client, aid, result='Pending'))
    data(perform_replacement(client, aid))
    assert 'pending' in complete(client, aid).get_json()['error']['message']
    data(client.put(f'/api/services/{aid}/tests/1', json={'DiagnosticResults':'Passed'}))
    assert 'additional tests' in complete(client, aid).get_json()['error']['message']
    data(perform_test(client, aid, tid=2))
    assert client.delete(f'/api/appointments/{aid}/additional-tests/2').status_code == 409
    assert complete(client, aid).status_code == 200


def test_invalid_task_values_and_unplanned_authorization(client, app):
    aid = start(client)
    assert perform_test(client, aid, ActualLaborRate='-1').status_code == 400
    assert perform_test(client, aid, result='something arbitrary').status_code == 400
    assert perform_test(client, aid, tid=2).status_code == 409
    assert perform_test(client, aid, IsAdditional=True).status_code == 400
    app.config['ALLOW_UNPLANNED_TASKS'] = True
    try:
        assert data(perform_test(client, aid, tid=2))['Performed']['IsAdditional'] == 1
    finally:
        app.config['ALLOW_UNPLANNED_TASKS'] = False


def test_cancelled_cannot_receive_work(client):
    aid = data(book(client))['AppointmentID']
    data(client.post(f'/api/appointments/{aid}/cancel'))
    assert client.post(f'/api/services/{aid}/start', json={}).status_code == 409
    assert perform_test(client, aid).status_code == 409
    assert client.post(f'/api/appointments/{aid}/additional-tests', json={'TestID':2}).status_code == 409


def test_completion_time_order(client):
    aid = start(client)
    data(perform_test(client, aid))
    data(perform_replacement(client, aid))
    response = client.post(f'/api/services/{aid}/complete', json={'PickUpTime':'2025-03-10T12:00:00'})
    assert response.status_code == 400


def test_freeze_parts_and_package_catalog_history(client):
    assert client.put('/api/parts/1', json={'PriceCharged':'99'}).status_code == 409
    assert client.delete('/api/parts/1').status_code == 409
    assert client.post('/api/parts', json={'ReplacementID':1,'PartName':'Another oil','Quantity':1,'UnitPrice':1,'PriceCharged':2}).status_code == 409
    assert client.delete('/api/part-compatibility/1/1').status_code == 409
    assert client.post('/api/packages/1/tests', json={'TestID':2,'IsMandatory':False}).status_code == 409
    assert client.delete('/api/failure-requirements/1/2').status_code == 409


def test_package_creation_and_final_task_guard(client, sql):
    before = sql('SELECT COUNT(*) AS n FROM SERVICE_PACKAGE')[0]['n']
    assert client.post('/api/packages', json={'PackageName':'Empty','ServiceYear':0}).status_code == 400
    assert sql('SELECT COUNT(*) AS n FROM SERVICE_PACKAGE')[0]['n'] == before
    pid = data(client.post('/api/packages', json={'PackageName':'Simple','ServiceYear':0,'Tests':[{'TestID':1,'IsMandatory':True}]}))['PackageID']
    assert client.delete(f'/api/packages/{pid}/tests/1').status_code == 409
    data(client.post(f'/api/packages/{pid}/replacements', json={'ReplacementID':1,'LaborHours':'0.25','LaborRate':'30','IsMandatory':False}))
    assert client.delete(f'/api/packages/{pid}/tests/1').status_code == 204
    assert len(data(client.get(f'/api/packages/{pid}/tasks'))['Replacements']) == 1


def test_financial_reports_no_join_fanout(client):
    costs = data(client.get('/api/reports/service-costs'))[0]
    assert costs['TestLaborCost'] == '30.0000'
    assert costs['ReplacementLaborCost'] == '60.0000'
    assert costs['PartsCost'] == '118.00'
    assert costs['TotalServiceCost'] == '208.0000'
    profit = data(client.get('/api/reports/dealership-profit'))[0]
    assert profit['TotalProfit'] == '7000.00'
    spending = data(client.get('/api/reports/customer-spending'))
    assert float(spending[0]['TotalSpending']) == 11208
    assert float(spending[1]['TotalSpending']) == 11000
    assert sum(float(s['PurchaseSpending']) for s in spending) == 48000
    detail = data(client.get('/api/services/1'))
    assert len(detail['Parts']) == 3
    assert detail['Duration']['DurationMinutes'] == 130
