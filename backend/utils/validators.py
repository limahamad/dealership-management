import re
from datetime import date, datetime, time
from decimal import Decimal, InvalidOperation
from zoneinfo import ZoneInfo

from flask import current_app, request
from utils.exceptions import APIError


def now():
    return datetime.now(ZoneInfo(current_app.config['BUSINESS_TIMEZONE'])).replace(tzinfo=None)


def body():
    value = request.get_json(silent=True)
    if not isinstance(value, dict):
        raise APIError('A JSON object is required')
    return value


def fields(data, allowed, required=()):
    unknown = set(data) - set(allowed)
    if unknown:
        raise APIError('Unknown fields: ' + ', '.join(sorted(unknown)))
    missing = set(required) - set(data)
    if missing:
        raise APIError('Missing fields: ' + ', '.join(sorted(missing)))


def integer(value, name, minimum=1):
    if isinstance(value, bool) or not isinstance(value, (int, str)):
        raise APIError(f'{name} must be an integer')
    try:
        result = int(value)
    except (ValueError, TypeError):
        raise APIError(f'{name} must be an integer') from None
    if str(result) != str(value) or result < minimum or result > 2147483647:
        raise APIError(f'{name} must be an integer between {minimum} and 2147483647')
    return result


def ids(value, name, nonempty=True):
    if not isinstance(value, list) or (nonempty and not value):
        raise APIError(f'{name} must be a nonempty array' if nonempty else f'{name} must be an array')
    result = [integer(v, name) for v in value]
    if len(result) != len(set(result)):
        raise APIError(f'{name} contains duplicate identifiers')
    return result


def text_value(value, name, limit=255):
    if not isinstance(value, str) or not value.strip() or len(value) > limit:
        raise APIError(f'{name} must be a nonempty string of at most {limit} characters')
    return value.strip()


def decimal_value(value, name, positive=False):
    try:
        if isinstance(value, bool):
            raise InvalidOperation
        result = Decimal(str(value))
        if not result.is_finite() or result < 0 or (positive and result == 0):
            raise InvalidOperation
        if result > Decimal('9999999999.99') or result != result.quantize(Decimal('.01')):
            raise InvalidOperation
        return result
    except (InvalidOperation, ValueError, TypeError):
        raise APIError(f'{name} must be a {"positive" if positive else "nonnegative"} decimal with at most 2 decimal places') from None


def temporal(value, name, kind):
    try:
        if not isinstance(value, str):
            raise ValueError
        result = {'date': date.fromisoformat, 'datetime': datetime.fromisoformat, 'time': time.fromisoformat}[kind](value)
        if getattr(result, 'tzinfo', None) is not None:
            raise ValueError
        if kind == 'time' and result.microsecond:
            raise ValueError
        return result
    except (ValueError, TypeError):
        raise APIError(f'{name} must be an ISO {kind} without a timezone offset') from None


def boolean(value, name):
    if type(value) is bool:
        return int(value)
    if type(value) is int and value in (0, 1):
        return value
    raise APIError(f'{name} must be Boolean')


def contact(data):
    if 'Email' in data and not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', data['Email']):
        raise APIError('Email has an invalid format')
    if 'Phone' in data and not re.fullmatch(r'\+?[0-9][0-9 ()-]{5,30}', data['Phone']):
        raise APIError('Phone has an invalid format')
