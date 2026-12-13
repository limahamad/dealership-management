from db import transaction
from repositories.catalog import CATALOG, clean
from utils.validators import fields
from utils.exceptions import APIError

PACKAGE_TASKS = {'tests': 'CONTAINS', 'replacements': 'REQUIRES'}


def create(data):
    fields(data, {'PackageID', 'PackageName', 'ServiceYear', 'Description', 'Tests', 'Replacements'}, {'PackageName', 'ServiceYear'})
    tests, replacements = data.get('Tests', []), data.get('Replacements', [])
    if not isinstance(tests, list) or not isinstance(replacements, list) or not (tests or replacements):
        raise APIError('A package requires a nonempty Tests or Replacements array')
    package = clean('SERVICE_PACKAGE', {k: v for k, v in data.items() if k not in ('Tests', 'Replacements')})
    with transaction(write=True) as repo:
        pid = repo.insert('SERVICE_PACKAGE', package)
        pid = package.get('PackageID', pid)
        for kind, tasks in (('tests', tests), ('replacements', replacements)):
            table = PACKAGE_TASKS[kind]
            for task in tasks:
                repo.insert(table, package_task(table, pid, task))
        return repo.get('SERVICE_PACKAGE', {'PackageID': pid})


def package_task(table, pid, data):
    if not isinstance(data, dict):
        raise APIError('Package tasks must be JSON objects')
    fields(data, CATALOG[table].columns.keys() - {'PackageID'})
    return clean(table, dict(data, PackageID=pid))


def task_change(pid, kind, data=None, task_id=None, method='POST'):
    table = PACKAGE_TASKS[kind]
    _, column = CATALOG[table].keys
    with transaction(write=True) as repo:
        repo.get('SERVICE_PACKAGE', {'PackageID': pid}, lock=True)
        keys = {'PackageID': pid, column: task_id}
        if method == 'DELETE':
            return repo.delete(table, keys)
        if method == 'PUT':
            repo.update(table, keys, clean(table, data, update=True))
        else:
            values = package_task(table, pid, data)
            repo.insert(table, values)
            keys[column] = values[column]
        return repo.get(table, keys)


def tasks(pid):
    with transaction() as repo:
        repo.get('SERVICE_PACKAGE', {'PackageID': pid})
        return {'Tests': repo.query('SELECT c.*,t.TestName,t.LaborHours,t.LaborRate FROM CONTAINS c JOIN TEST t ON t.TestID=c.TestID WHERE c.PackageID=%s', (pid,)), 'Replacements': repo.query('SELECT r.*,p.ReplacementName FROM REQUIRES r JOIN PART_REPLACEMENT p ON p.ReplacementID=r.ReplacementID WHERE r.PackageID=%s', (pid,))}
