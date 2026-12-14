import pytest
import mysql.connector

from conftest import data

VEHICLE = dict(Color='Red', Mileage=1000, Interior='Cloth', TypeID=1)


def test_register_subtypes_and_partial_specialization(client):
    inv = data(client.post('/api/vehicles/inventory', json=dict(VEHICLE, Cost='10000')))
    owned = data(client.post('/api/vehicles/customer-owned', json=dict(VEHICLE, Owners=[1,2], StartDate='2025-01-01', LicensePlate='NEW', State='NJ')))
    plain = data(client.post('/api/vehicles', json=VEHICLE))
    assert inv['VID'] != owned['VID'] != plain['VID']
    assert len(data(client.get(f"/api/ownership?VID={owned['VID']}"))) == 2
    assert data(client.get('/api/vehicles/inventory'))
    assert data(client.get('/api/vehicles/customer-owned'))
    assert data(client.get('/api/vehicles/1/service-history'))[0]['Status'] == 'Completed'


def test_register_inventory_with_typed_vehicle_details(client, sql):
    existing = dict(Brand=' toyota ', Model='corolla', ModelYear=2024, EngineType='Hybrid', TireType='205/55 R16')
    payload = dict(Color='Red', Mileage=125, Interior='Cloth', Cost='15000.50', VehicleType=existing)
    assert data(client.post('/api/vehicles/inventory', json=payload))['TypeID'] == 1

    new_type = dict(Brand='Honda', Model='Civic', ModelYear=2026, EngineType='Hybrid', TireType='215/50 R17')
    payload['VehicleType'] = new_type
    first = data(client.post('/api/vehicles/inventory', json=payload))
    second = data(client.post('/api/vehicles/inventory', json=payload))
    assert first['VID'] != second['VID'] and first['TypeID'] == second['TypeID']
    assert data(client.get(f"/api/vehicle-types/{first['TypeID']}")) == dict(new_type, TypeID=first['TypeID'])
    assert data(client.get(f"/api/vehicles/inventory/{first['VID']}"))['Cost'] == '15000.50'
    assert sql('SELECT COUNT(*) AS n FROM VEHICLE_TYPE WHERE Brand=%s', ('Honda',))[0]['n'] == 1
    assert client.post('/api/vehicles/inventory', json=dict(payload, TypeID=1)).status_code == 400


def test_invalid_inventory_cost_rolls_back_typed_vehicle_and_type(client, sql):
    type_data = dict(Brand='Mazda', Model='CX-30', ModelYear=2026, EngineType='Gasoline', TireType='215/55 R18')
    response = client.post('/api/vehicles/inventory', json={
        'Color': 'Copper', 'Mileage': 125, 'Interior': 'Cloth', 'Cost': '-1', 'VehicleType': type_data,
    })
    assert response.status_code == 400
    assert not sql('SELECT TypeID FROM VEHICLE_TYPE WHERE Brand=%s', ('Mazda',))
    assert not sql('SELECT VID FROM VEHICLE WHERE Color=%s', ('Copper',))


def test_owner_registration_atomic_and_last_owner(client, sql):
    before = sql('SELECT COUNT(*) AS n FROM VEHICLE')[0]['n']
    for owners in ([], [1,999], [1,1]):
        response = client.post('/api/vehicles/customer-owned', json=dict(VEHICLE, Owners=owners, StartDate='2025-01-01', LicensePlate='NEW', State='NJ'))
        assert response.status_code in (400,404)
        assert sql('SELECT COUNT(*) AS n FROM VEHICLE')[0]['n'] == before
    assert client.delete('/api/ownership/2/3').status_code == 409
    rows = data(client.post('/api/ownership/transfer', json={'VID':2,'Owners':[1,2],'StartDate':'2025-06-01'}))
    assert {r['CustomerID'] for r in rows} == {1,2}
    assert client.delete('/api/ownership/2/1').status_code == 204
    assert client.delete('/api/ownership/2/2').status_code == 409


@pytest.mark.parametrize('change', [dict(Mileage=-1),dict(Cost=-1),dict(TypeID=999),dict(Mileage=1.5)])
def test_invalid_inventory(client, change):
    assert client.post('/api/vehicles/inventory', json=dict(VEHICLE, Cost=1000) | change).status_code in (400,409)


def test_disjoint_subtypes_on_mysql(sql):
    with pytest.raises(mysql.connector.Error, match='disjoint'):
        sql('INSERT INTO CUSTOMER_OWNED (VID,LicensePlate,State) VALUES (3,%s,%s)', ('P','NJ'))
    with pytest.raises(mysql.connector.Error, match='disjoint'):
        sql('INSERT INTO INVENTORY (VID,Cost) VALUES (1,1000)')


def test_vehicle_type_domain_and_compatibility(client):
    payload = dict(Brand='Toyota', Model='Yaris', ModelYear=1500, TireType='Standard', EngineType='Hybrid')
    assert client.post('/api/vehicle-types', json=payload).status_code == 400
    assert len(data(client.get('/api/parts/1/compatible-vehicles'))) == 2
    assert {p['PartID'] for p in data(client.get('/api/vehicle-types/2/compatible-parts'))} == {1}
