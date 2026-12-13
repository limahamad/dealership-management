from pathlib import Path

import click
from flask.cli import with_appcontext
from db import pool

DATABASE = Path(__file__).resolve().parents[1] / 'database'
SCRIPTS = ('schema.sql', 'procedures.sql', 'triggers.sql', 'views.sql')


def statements(script):
    delimiter, pending = ';', []
    for line in script.splitlines():
        if line.strip().upper().startswith('DELIMITER '):
            delimiter = line.strip().split(None, 1)[1]
            continue
        if line.lstrip().startswith('--') or not line.strip():
            continue
        pending.append(line)
        if line.rstrip().endswith(delimiter):
            yield '\n'.join(pending).rstrip()[:-len(delimiter)]
            pending = []
    if pending:
        raise ValueError('Unterminated SQL statement')


def run_script(connection, filename):
    cursor = connection.cursor()
    try:
        for sql in statements((DATABASE / filename).read_text(encoding='utf8')):
            cursor.execute(sql)
            if cursor.with_rows:
                cursor.fetchall()
        connection.commit()
    except BaseException:
        connection.rollback()
        raise
    finally:
        cursor.close()


def initialize(connection, seed=False):
    cursor = connection.cursor()
    try:
        cursor.execute('SHOW TABLES')
        if cursor.fetchall():
            raise ValueError('Initialization requires an empty database; no existing tables will be overwritten')
        cursor.execute('SELECT VERSION()')
        version = cursor.fetchone()[0]
        parts = tuple(int(x) for x in version.split('-')[0].split('.')[:3])
        if 'MariaDB' in version or parts < (8, 0, 16):
            raise ValueError('MySQL 8.0.16 or later is required')
    finally:
        cursor.close()
    for filename in SCRIPTS:
        run_script(connection, filename)
    if seed:
        run_script(connection, 'seed.sql')


@click.command('init-db')
@click.option('--seed', is_flag=True, help='Load sample data after installing the schema.')
@with_appcontext
def init_db(seed):
    connection = pool().get_connection()
    try:
        initialize(connection, seed)
    finally:
        connection.close()
    click.echo('Database initialized' + (' with sample data.' if seed else '.'))


def register_cli(app):
    app.cli.add_command(init_db)
