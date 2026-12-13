import pytest
import mysql.connector

from db import transaction
from conftest import data, quoted_identifier


@pytest.mark.parametrize('statement', [
    'INSERT INTO CUSTOMER SELECT * FROM CUSTOMER WHERE CustomerID=1',
    'INSERT INTO OWNS SELECT * FROM OWNS WHERE VID=1 AND CustomerID=1',
    'INSERT INTO VEHICLE (VID,Color,Mileage,Interior,TypeID) VALUES (99,\'Red\',0,\'Cloth\',999)',
    'UPDATE VEHICLE SET Mileage=-1 WHERE VID=1',
    'UPDATE INVENTORY SET Cost=-1 WHERE VID=3',
    'INSERT INTO TEST (TestName,LaborHours,LaborRate) VALUES (\'Bad\',1,-1)',
    'INSERT INTO PART (PartName,UnitPrice,ReplacementID,Quantity,PriceCharged) VALUES (\'Bad\',1,3,0,2)',
    'INSERT INTO TIME_SLOT (`Date`,ScheduledTime,EstimatedHours) VALUES (\'2030-01-01\',\'10:00:00\',0)',
    'INSERT INTO CONTAINS (PackageID,TestID,IsMandatory) VALUES (2,3,2)',
    'UPDATE SERVICE_APPOINTMENT SET Status=\'Scheduled\' WHERE AppointmentID=1',
    'UPDATE SERVICE_APPOINTMENT SET Status=\'Completed\' WHERE AppointmentID=2',
    'UPDATE PURCHASE SET SoldPrice=0 WHERE VID=1',
    'DELETE FROM MAKES WHERE VID=2',
    'DELETE FROM OWNS WHERE VID=2',
    'UPDATE OWNS SET VID=1 WHERE VID=2',
    'UPDATE SERVICE_APPOINTMENT SET AppointmentID=99 WHERE AppointmentID=1',
    'DELETE FROM GIVEN_SERVICE WHERE AppointmentID=1',
    'DELETE FROM PERFORMS_TEST WHERE AppointmentID=1',
    'UPDATE PERFORMS_REPLACEMENT SET ActualLaborRate=0 WHERE AppointmentID=1',
])
def test_database_rejects_invalid_writes(sql, statement):
    with pytest.raises(mysql.connector.Error):
        sql(statement)


def test_ownerless_creation_rolls_back_at_commit(app, sql):
    with app.app_context(), pytest.raises(mysql.connector.Error, match='owner'):
        with transaction(write=True) as repo:
            repo.delete('INVENTORY', {'VID':3})
            repo.insert('CUSTOMER_OWNED', {'VID':3,'LicensePlate':'ORPHAN','State':'Amman'})
    assert sql('SELECT * FROM CUSTOMER_OWNED WHERE VID=3') == []
    assert len(sql('SELECT * FROM INVENTORY WHERE VID=3')) == 1


def test_buyerless_purchase_rolls_back_at_commit(app, sql):
    with app.app_context(), pytest.raises(mysql.connector.Error, match='buyer'):
        with transaction(write=True) as repo:
            repo.insert('PURCHASE', {'VID':1,'PurchaseID':2,'SaleDate':'2025-06-01','SoldPrice':100,'DealerCost':50})
    assert sql('SELECT * FROM PURCHASE WHERE VID=1 AND PurchaseID=2') == []


def test_exact_schema_and_full_seed(sql, client):
    tables = sql("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'")
    assert len(tables) == 23
    fk = sql("SELECT COUNT(*) AS n FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE()")
    assert fk[0]['n'] == 30
    for row in tables:
        assert sql(f"SELECT COUNT(*) AS n FROM {quoted_identifier(row['TABLE_NAME'])}")[0]['n'] > 0
        assert client.get('/api/records/' + row['TABLE_NAME']).status_code == 200
    assert len(data(client.get('/api/records'))) == 23
    assert sql('CALL assert_integrity()') == []


def test_service_procedure_lists_failed_requirements(db_options):
    connection = mysql.connector.connect(**db_options)
    cursor = connection.cursor(dictionary=True)
    try:
        cursor.execute('CALL required_replacements(1)')
        rows = cursor.fetchall()
        assert rows[0]['ReplacementID'] == 2
        assert rows[0]['IsPerformed'] == 1
        while cursor.nextset():
            pass
    finally:
        cursor.close()
        connection.close()
