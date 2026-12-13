from flask import Blueprint, request
from routes import related_list
from services import maintenance_service as service
from services.catalog_service import update
from utils.validators import body

bp = Blueprint('services', __name__, url_prefix='/api')


@bp.get('/services/<int:aid>')
def details(aid):
    return {'data': service.details(aid)}


@bp.put('/services/<int:aid>')
def notes(aid):
    return {'data': update('GIVEN_SERVICE', {'AppointmentID': aid}, body())}


@bp.post('/services/<int:aid>/start')
def start(aid):
    return {'data': service.start(aid, body())}, 201


@bp.post('/services/<int:aid>/<any(tests,replacements):kind>')
def perform(aid, kind):
    return {'data': service.record(aid, kind, body())}, 201


@bp.get('/services/<int:aid>/<any(tests,replacements):kind>')
def performed_tasks(aid, kind):
    table, *_ = service.PERFORMED_TASKS[kind]
    return related_list(table, 'SERVICE_APPOINTMENT', {'AppointmentID': aid})


@bp.route('/services/<int:aid>/<any(tests,replacements):kind>/<int:task_id>', methods=['PUT', 'DELETE'])
def edit_task(aid, kind, task_id):
    if request.method == 'DELETE':
        service.delete_task(aid, kind, task_id)
        return '', 204
    return {'data': service.record(aid, kind, body(), task_id=task_id)}


@bp.post('/services/<int:aid>/complete')
def complete(aid):
    return {'data': service.complete(aid, body())}
