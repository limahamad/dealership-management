from datetime import date, datetime, time, timedelta
from decimal import Decimal
from hmac import compare_digest
from importlib import import_module
from threading import Lock

from flask import Flask, request
from flask.json.provider import DefaultJSONProvider
import mysql.connector
from werkzeug.exceptions import HTTPException

from config import Config
from utils.exceptions import APIError


class JSONProvider(DefaultJSONProvider):
    @staticmethod
    def default(obj):
        if isinstance(obj, Decimal):
            return format(obj, 'f')
        if isinstance(obj, (date, datetime, time)):
            return obj.isoformat()
        if isinstance(obj, timedelta):
            seconds = int(obj.total_seconds())
            return f'{seconds // 3600:02}:{seconds // 60 % 60:02}:{seconds % 60:02}'
        return DefaultJSONProvider.default(obj)


def create_app(config=None):
    app = Flask(__name__)
    app.config.from_object(Config)
    if config:
        app.config.update(config)
    if app.config['SLOT_CAPACITY'] < 0:
        raise ValueError('SLOT_CAPACITY cannot be negative')
    app.json = JSONProvider(app)
    app.extensions['db_lock'] = Lock()
    for name in ('customers', 'vehicles', 'sales', 'ownership', 'packages', 'appointments', 'tests', 'replacements', 'parts', 'services', 'reports', 'records'):
        app.register_blueprint(import_module('routes.' + name).bp)

    @app.before_request
    def api_key():
        if request.endpoint == 'health':
            return
        expected = app.config['API_KEY']
        if not expected or not expected.strip():
            raise APIError('Access is unavailable until authentication is configured', 503, 'authentication_unavailable')
        supplied = request.headers.get('X-API-Key', '')
        if not compare_digest(supplied.encode(), expected.encode()):
            raise APIError('A valid X-API-Key is required', 401, 'unauthorized')

    @app.after_request
    def prevent_caching(response):
        response.headers['Cache-Control'] = 'no-store'
        return response

    @app.get('/health')
    def health():
        from db import transaction
        with transaction() as repo:
            repo.one('SELECT 1 AS ok')
        return {'data': {'status': 'ok'}}

    @app.errorhandler(APIError)
    def api_error(error):
        return {'error': {'code': error.code, 'message': error.message}}, error.status

    @app.errorhandler(mysql.connector.Error)
    def database_error(error):
        number = error.errno
        if number == 1644:
            message, status, code = error.msg, 409, 'integrity_conflict'
        elif number == 1062:
            message, status, code = 'A record with this key already exists', 409, 'duplicate_key'
        elif number in (1451, 1452):
            message, status, code = 'A referenced record is missing or still in use', 409, 'foreign_key_violation'
        elif number in (3819, 1048, 1264, 1292, 1366, 1406):
            message, status, code = 'A value violates database constraints', 400, 'constraint_violation'
        elif number in (1205, 1213):
            message, status, code = 'Transaction conflicted; retry the request', 409, 'transaction_conflict'
        else:
            app.logger.error('Database operation failed (errno=%s)', number)
            message, status, code = 'Database is unavailable or not initialized', 503, 'database_unavailable'
        return {'error': {'code': code, 'message': message}}, status

    @app.errorhandler(HTTPException)
    def http_error(error):
        return {'error': {'code': error.name.lower().replace(' ', '_'), 'message': error.description}}, error.code

    @app.errorhandler(Exception)
    def unexpected(error):
        app.logger.exception('Unexpected backend error')
        return {'error': {'code': 'internal_error', 'message': 'An unexpected error occurred'}}, 500

    from tools.database import register_cli
    register_cli(app)
    return app


app = create_app()

if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=False)
