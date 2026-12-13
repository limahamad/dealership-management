from flask import Blueprint
from routes import crud, related_list
from services import appointment_service as service
from utils.validators import body

bp = Blueprint('appointments', __name__, url_prefix='/api')
crud(bp, '/appointments', 'SERVICE_APPOINTMENT', writes=())
crud(bp, '/time-slots', 'TIME_SLOT')


@bp.post('/appointments')
def book():
    return {'data': service.book(body())}, 201


@bp.put('/appointments/<int:aid>')
def update(aid):
    return {'data': service.update(aid, body())}


@bp.post('/appointments/<int:aid>/cancel')
def cancel(aid):
    return {'data': service.cancel(aid)}


@bp.post('/appointments/<int:aid>/check-in')
def check_in(aid):
    return {'data': service.check_in(aid, body())}


@bp.post('/appointments/<int:aid>/additional-<any(tests,replacements):kind>')
def additional(aid, kind):
    return {'data': service.change_additional(aid, kind, body())}, 201


@bp.get('/appointments/<int:aid>/additional-<any(tests,replacements):kind>')
def list_additional(aid, kind):
    return related_list(service.ADDITIONAL_TASKS[kind], 'SERVICE_APPOINTMENT', {'AppointmentID': aid})


@bp.delete('/appointments/<int:aid>/additional-<any(tests,replacements):kind>/<int:task_id>')
def remove_additional(aid, kind, task_id):
    service.change_additional(aid, kind, task_id=task_id, deleting=True)
    return '', 204
