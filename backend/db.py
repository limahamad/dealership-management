from contextlib import contextmanager
from uuid import uuid4

from flask import current_app
from mysql.connector.pooling import MySQLConnectionPool
from repositories.base import Repository


def pool():
    app = current_app._get_current_object()
    with app.extensions['db_lock']:
        if 'db_pool' not in app.extensions:
            c = app.config
            app.extensions['db_pool'] = MySQLConnectionPool(
                pool_name='dealership_' + uuid4().hex[:12], pool_size=c['DB_POOL_SIZE'],
                pool_reset_session=True, host=c['DB_HOST'], port=c['DB_PORT'],
                user=c['DB_USER'], password=c['DB_PASSWORD'], database=c['DB_NAME'],
                autocommit=False, connection_timeout=5, charset='utf8mb4',
                time_zone='+00:00', sql_mode='STRICT_TRANS_TABLES,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION')
        return app.extensions['db_pool']


@contextmanager
def transaction(write=False, *, isolation_level='READ COMMITTED'):
    connection = pool().get_connection()
    cursor = None
    try:
        connection.start_transaction(isolation_level=isolation_level)
        cursor = connection.cursor(dictionary=True, buffered=True)
        repo = Repository(cursor)
        yield repo
        if write:
            repo.call('CALL assert_integrity()')
        connection.commit()
    except BaseException:
        connection.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()
