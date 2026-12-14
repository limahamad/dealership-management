import pytest

from conftest import data

PERSON = dict(FirstName='Mia', LastName='Reed', Address='404 Demo Lane, Newark, NJ 07102',
              Phone='973-555-0104', Email='mia.reed@example.com')


def test_customer_crud_search_and_relationships(client):
    created = data(client.post('/api/customers', json=PERSON))
    cid = created['CustomerID']
    assert data(client.put(f'/api/customers/{cid}', json={'FirstName': 'Maya'}))['FirstName'] == 'Maya'
    assert len(data(client.get('/api/customers?search=Maya'))) == 1
    assert len(data(client.get('/api/customers/1/vehicles'))) == 1
    assert len(data(client.get('/api/customers/1/purchases'))) == 1
    assert len(data(client.get('/api/customers/1/appointments'))) == 1
    assert client.delete(f'/api/customers/{cid}').status_code == 204


@pytest.mark.parametrize('field,value', [('FirstName',' '),('Email','not-an-email'),('Phone','bad'),('CustomerID',0),('Address',None),('Extra','field')])
def test_customer_validation(client, field, value):
    payload = dict(PERSON, **{field: value})
    assert client.post('/api/customers', json=payload).status_code == 400


def test_contacts_are_not_unique_and_history_blocks_deletion(client):
    data(client.post('/api/customers', json=PERSON))
    data(client.post('/api/customers', json=PERSON))
    assert client.delete('/api/customers/1').status_code == 409
    assert client.get('/api/customers/999').status_code == 404


def test_parameterized_search_and_identifier_allowlist(client):
    assert data(client.get('/api/customers?search=%27%20OR%201%3D1%20--')) == []
    assert client.get('/api/records/CUSTOMER%3BDROP').status_code == 404
    assert client.get('/api/customers?unexpected=1').status_code == 400
    assert client.get('/api/customers?limit=501').status_code == 400
    assert client.put('/api/customers/1', json={'CustomerID': 2}).status_code == 400


def test_quoted_values_round_trip_through_write_and_filter(client):
    customer = data(client.post('/api/customers', json=dict(PERSON, LastName="O'Connor")))
    assert data(client.get('/api/customers', query_string={'LastName': "O'Connor"})) == [customer]
    assert client.post('/api/customers', json=dict(PERSON, **{'LastName`': 'wrong field'})).status_code == 400


def test_frontend_relationship_lists_are_scoped_and_paginated(client):
    assert len(data(client.get('/api/vehicles/1/owners?limit=1'))) == 1
    assert len(data(client.get('/api/sales/1/1/buyers'))) == 2
    assert {row['TestID'] for row in data(client.get('/api/packages/1/tests'))} == {1, 3}
    assert data(client.get('/api/packages/1/tests?PackageID=2')) == []
    assert data(client.get('/api/appointments/2/additional-replacements'))[0]['ReplacementID'] == 1
    assert len(data(client.get('/api/services/1/tests'))) == 2
    assert client.get('/api/services/999/replacements').status_code == 404


def test_api_requires_credentials(client, app, monkeypatch):
    assert client.post('/api/customers', json=[]).status_code == 400
    assert client.post('/api/customers', data='{').status_code == 400
    anonymous = app.test_client()
    for route in ('/api/customers', '/api/records/CUSTOMER', '/api/reports/customer-spending'):
        assert anonymous.get(route).status_code == 401
    assert anonymous.post('/api/customers', json=PERSON).status_code == 401
    assert anonymous.get('/api/customers', headers={'X-API-Key': 'wrong'}).status_code == 401
    assert anonymous.get('/health').json == {'data': {'status': 'ok'}}
    authorized = client.get('/api/customers')
    assert authorized.status_code == 200
    assert authorized.headers['Cache-Control'] == 'no-store'
    monkeypatch.setitem(app.config, 'API_KEY', '')
    blocked = client.get('/api/customers')
    assert blocked.status_code == 503
    assert blocked.json['error']['code'] == 'authentication_unavailable'
