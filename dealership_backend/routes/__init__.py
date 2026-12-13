from flask import request

from repositories.catalog import CATALOG
from services import catalog_service
from utils.validators import body, integer


def crud(bp, path, table, writes=('POST', 'PUT', 'DELETE')):
    spec = CATALOG[table]
    suffix = ''.join('/<int:' + key + '>' for key in spec.keys)

    def collection():
        if request.method == 'POST':
            return {'data': catalog_service.create(table, body())}, 201
        return catalog_service.listing(table, request.args)

    def item(**keys):
        keys = {k: integer(v, k) for k, v in keys.items()}
        if request.method == 'PUT':
            return {'data': catalog_service.update(table, keys, body())}
        if request.method == 'DELETE':
            catalog_service.delete(table, keys)
            return '', 204
        return {'data': catalog_service.get(table, keys)}

    bp.add_url_rule(path, table + '_collection', collection, methods=['GET', 'POST'] if 'POST' in writes else ['GET'])
    bp.add_url_rule(path + suffix, table + '_item', item, methods=['GET'] + [method for method in writes if method != 'POST'])


def related_list(table, parent_table, parent_keys):
    return catalog_service.listing(table, request.args, parent=(parent_table, parent_keys), scope=parent_keys)
