from flask import Blueprint, request
from repositories.catalog import CATALOG
from services import catalog_service
from utils.exceptions import NotFound, APIError
from utils.validators import integer

bp = Blueprint('records', __name__, url_prefix='/api')


@bp.get('/records')
def entities():
    return {'data': {name: {'keys': spec.keys, 'columns': list(spec.columns)} for name, spec in CATALOG.items()}}


@bp.get('/records/<table>')
def records(table):
    table = table.upper()
    if table not in CATALOG:
        raise NotFound('Unknown table')
    return catalog_service.listing(table, request.args)


@bp.get('/records/<table>/<path:identifiers>')
def record(table, identifiers):
    table = table.upper()
    if table not in CATALOG:
        raise NotFound('Unknown table')
    values = identifiers.split('/')
    keys = CATALOG[table].keys
    if len(values) != len(keys):
        raise APIError('Incorrect number of key components')
    return {'data': catalog_service.get(table, {key: integer(value, key) for key, value in zip(keys, values)})}
