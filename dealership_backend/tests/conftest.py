import os
import sys
from pathlib import Path

import mysql.connector
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app import create_app
from repositories.base import Repository
from tools.database import initialize


def quoted_identifier(name):
    return '`' + name.replace('`', '``') + '`'


@pytest.fixture(scope='session')
def db_options():
    name = os.getenv('TEST_DB_NAME')
    if not name:
        pytest.skip('Set TEST_DB_NAME to a disposable MySQL database ending in _test')
    if not name.endswith('_test') or not name.replace('_', '').isalnum():
        pytest.fail('TEST_DB_NAME must be an alphanumeric disposable database ending in _test')
    return dict(host=os.getenv('TEST_DB_HOST', '127.0.0.1'), port=int(os.getenv('TEST_DB_PORT', '3306')),
                user=os.getenv('TEST_DB_USER', 'dealership_test'), password=os.getenv('TEST_DB_PASSWORD', ''), database=name)


@pytest.fixture(scope='session')
def app(db_options):
    return create_app(dict(TESTING=True, DB_HOST=db_options['host'], DB_PORT=db_options['port'],
                           DB_USER=db_options['user'], DB_PASSWORD=db_options['password'],
                           DB_NAME=db_options['database'], DB_POOL_SIZE=8, API_KEY='integration-test-key'))


@pytest.fixture(autouse=True)
def fresh_database(db_options, app):
    connection = mysql.connector.connect(**db_options)
    cursor = connection.cursor()
    try:
        cursor.execute('SHOW TRIGGERS')
        for row in cursor.fetchall():
            cursor.execute(f'DROP TRIGGER {quoted_identifier(row[0])}')
        cursor.execute('SHOW FULL TABLES')
        tables = cursor.fetchall()
        for name, kind in tables:
            if kind == 'VIEW':
                cursor.execute(f'DROP VIEW {quoted_identifier(name)}')
        cursor.execute('SET FOREIGN_KEY_CHECKS=0')
        for name, kind in reversed(tables):
            if kind == 'BASE TABLE':
                cursor.execute(f'DROP TABLE {quoted_identifier(name)}')
        cursor.execute('SET FOREIGN_KEY_CHECKS=1')
        cursor.execute('DROP PROCEDURE IF EXISTS assert_integrity')
        cursor.execute('DROP PROCEDURE IF EXISTS required_replacements')
        connection.commit()
        initialize(connection, seed=True)
        yield
    finally:
        cursor.close()
        connection.close()


@pytest.fixture
def client(app):
    return authenticated_client(app)


def authenticated_client(app):
    client = app.test_client()
    client.environ_base['HTTP_X_API_KEY'] = app.config['API_KEY']
    return client


@pytest.fixture
def sql(db_options):
    def execute(statement, params=()):
        connection = mysql.connector.connect(**db_options)
        cursor = connection.cursor(dictionary=True, buffered=True)
        try:
            result = Repository(cursor).call(statement, params)
            connection.commit()
            return result
        except BaseException:
            connection.rollback()
            raise
        finally:
            cursor.close()
            connection.close()
    return execute


def data(response):
    assert response.status_code < 300, response.get_json()
    return response.get_json()['data']


def book(client, **changes):
    payload = dict(CustomerID=1, VID=1, SlotID=2, PackageID=1)
    payload.update(changes)
    return client.post('/api/appointments', json=payload)


def start(client, **changes):
    aid = data(book(client, **changes))['AppointmentID']
    data(client.post(f'/api/appointments/{aid}/check-in', json={'DropOffTime': '2025-03-11T09:00:00'}))
    data(client.post(f'/api/services/{aid}/start', json={}))
    return aid


def perform_test(client, aid, tid=1, result='Passed', **changes):
    payload = dict(TestID=tid, ActualLaborHours='0.50', ActualLaborRate='40.00', DiagnosticResults=result)
    payload.update(changes)
    return client.post(f'/api/services/{aid}/tests', json=payload)


def perform_replacement(client, aid, rid=1, **changes):
    payload = dict(ReplacementID=rid, ActualLaborHours='0.50', ActualLaborRate='40.00')
    payload.update(changes)
    return client.post(f'/api/services/{aid}/replacements', json=payload)


def complete(client, aid):
    return client.post(f'/api/services/{aid}/complete', json={'PickUpTime': '2025-03-11T12:00:00'})
