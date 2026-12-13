from datetime import datetime, time

from utils.exceptions import APIError
from utils.validators import integer, temporal

PAGE_PARAMS = {'limit', 'offset', 'sort_by', 'order'}
DATE_PARAMS = {'date_from', 'date_to'}
CATALOG_DATES = {
    'OWNS': 'StartDate',
    'PURCHASE': 'SaleDate',
    'TIME_SLOT': 'Date',
    'SERVICE_APPOINTMENT': 'BookingDate',
}


def date_range(args, column, *, includes_time=False):
    start = temporal(args['date_from'], 'date_from', 'date') if 'date_from' in args else None
    end = temporal(args['date_to'], 'date_to', 'date') if 'date_to' in args else None
    if start and end and start > end:
        raise APIError('date_from must be on or before date_to')
    if includes_time:
        start = datetime.combine(start, time.min) if start else None
        end = datetime.combine(end, time.max) if end else None
    conditions, values = [], []
    for operator, value in (('>=', start), ('<=', end)):
        if value is not None:
            conditions.append(f'`{column}` {operator} %s')
            values.append(value)
    return conditions, values


def page(repo, query, args, columns, keys, *, params=(), date_column=None, includes_time=False):
    allowed = PAGE_PARAMS | (DATE_PARAMS if date_column else set())
    if set(args) - allowed:
        raise APIError('Unknown query parameter')
    limit = integer(args.get('limit', '100'), 'limit')
    offset = integer(args.get('offset', '0'), 'offset', 0)
    if limit > 500:
        raise APIError('limit cannot exceed 500')
    sort_by = args.get('sort_by')
    if sort_by is not None and sort_by not in columns:
        raise APIError('sort_by must be a supported column')
    order = args.get('order', 'asc').lower()
    if order not in ('asc', 'desc'):
        raise APIError('order must be asc or desc')
    sort_columns = tuple(dict.fromkeys((sort_by, *keys))) if sort_by else keys
    ordering = ', '.join(f'`{column}` {order.upper()}' for column in sort_columns)
    conditions, dates = date_range(args, date_column, includes_time=includes_time) if date_column else ([], [])
    where = ' WHERE ' + ' AND '.join(conditions) if conditions else ''
    rows = repo.query(f'SELECT * FROM ({query}) AS page_rows{where} ORDER BY {ordering} LIMIT %s OFFSET %s',
                      (*params, *dates, limit + 1, offset))
    return {'data': rows[:limit], 'pagination': {'limit': limit, 'offset': offset, 'has_more': len(rows) > limit}}
