from repositories.catalog import CATALOG
from utils.exceptions import NotFound


def columns_for(table, fields, *, primary_key=False):
    spec = CATALOG[table]
    if set(fields) - spec.columns.keys() or (primary_key and set(fields) != set(spec.keys)):
        raise ValueError('Invalid columns for ' + table)
    return [f'`{column}`' for column in fields]


def key_condition(table, keys):
    return ' AND '.join(f'{column}=%s' for column in columns_for(table, keys, primary_key=True))


class Repository:
    def __init__(self, cursor):
        self.cursor = cursor

    def query(self, sql, params=()):
        self.cursor.execute(sql, params)
        return self.cursor.fetchall() if self.cursor.with_rows else []

    def call(self, sql, params=()):
        rows = self.query(sql, params)
        while self.cursor.nextset():
            if self.cursor.with_rows:
                self.cursor.fetchall()
        return rows

    def one(self, sql, params=(), required=True):
        rows = self.query(sql, params)
        if not rows and required:
            raise NotFound()
        return rows[0] if rows else None

    def get(self, table, keys, lock=False, required=True):
        where = key_condition(table, keys)
        locking = ' FOR UPDATE' if lock else ''
        return self.one(f'SELECT * FROM `{table}` WHERE {where}{locking}', tuple(keys.values()), required=required)

    def insert(self, table, data):
        columns = ', '.join(columns_for(table, data))
        placeholders = ', '.join(['%s'] * len(data))
        self.query(f'INSERT INTO `{table}` ({columns}) VALUES ({placeholders})', tuple(data.values()))
        return self.cursor.lastrowid

    def update(self, table, keys, data):
        if data:
            assignments = ', '.join(f'{column}=%s' for column in columns_for(table, data))
            where = key_condition(table, keys)
            self.query(f'UPDATE `{table}` SET {assignments} WHERE {where}', (*data.values(), *keys.values()))

    def delete(self, table, keys):
        where = key_condition(table, keys)
        self.query(f'DELETE FROM `{table}` WHERE {where}', tuple(keys.values()))
        if not self.cursor.rowcount:
            raise NotFound()
