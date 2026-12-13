from db import transaction
from repositories.base import columns_for
from repositories.catalog import CATALOG, clean
from repositories.pagination import CATALOG_DATES, page
from utils.validators import integer


def listing(table, args, *, parent=None, scope=None):
    spec = CATALOG[table]
    scope = scope or {}
    conditions = [f'{column}=%s' for column in columns_for(table, scope)]
    params = list(scope.values())
    for col in spec.columns:
        if col in args:
            val = integer(args[col], col) if col in spec.keys else args[col]
            conditions.append(f'`{col}`=%s')
            params.append(val)
    if args.get('search'):
        conditions.append('(' + ' OR '.join(f'CAST(`{col}` AS CHAR) LIKE %s' for col in spec.columns) + ')')
        params.extend(['%' + args['search'] + '%'] * len(spec.columns))
    sql = f'SELECT * FROM `{table}`' + (' WHERE ' + ' AND '.join(conditions) if conditions else '')
    options = {name: args[name] for name in args if name not in spec.columns and name != 'search'}
    with transaction() as repo:
        if parent:
            repo.get(*parent)
        return page(repo, sql, options, spec.columns, spec.keys, params=params, date_column=CATALOG_DATES.get(table))


def get(table, keys):
    with transaction() as repo:
        return repo.get(table, keys)


def create(table, data):
    data = clean(table, data)
    with transaction(write=True) as repo:
        lock_definition(repo, table, data)
        new_id = repo.insert(table, data)
        spec = CATALOG[table]
        if spec.auto:
            data.setdefault(spec.keys[0], new_id)
        return repo.get(table, {k: data[k] for k in spec.keys})


def lock_definition(repo, table, data):
    if table == 'PART':
        repo.get('PART_REPLACEMENT', {'ReplacementID': data['ReplacementID']}, lock=True)
    elif table == 'USED_IN':
        part = repo.get('PART', {'PartID': data['PartID']})
        repo.get('PART_REPLACEMENT', {'ReplacementID': part['ReplacementID']}, lock=True)
    elif table == 'FAILURE_REQUIRES':
        repo.get('TEST', {'TestID': data['TestID']}, lock=True)


def update(table, keys, data):
    data = clean(table, data, update=True)
    with transaction(write=True) as repo:
        old = repo.get(table, keys, lock=True)
        lock_definition(repo, table, old)
        if table == 'PART' and 'ReplacementID' in data and data['ReplacementID'] != old['ReplacementID']:
            lock_definition(repo, table, data)
        repo.update(table, keys, data)
        return repo.get(table, keys)


def delete(table, keys):
    with transaction(write=True) as repo:
        old = repo.get(table, keys, lock=True)
        lock_definition(repo, table, old)
        repo.delete(table, keys)
