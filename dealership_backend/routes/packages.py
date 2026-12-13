from flask import Blueprint, request
from routes import crud, related_list
from services import package_service
from utils.validators import body

bp = Blueprint('packages', __name__, url_prefix='/api')
crud(bp, '/packages', 'SERVICE_PACKAGE', writes=('PUT',))


@bp.post('/packages')
def create():
    return {'data': package_service.create(body())}, 201


@bp.get('/packages/<int:pid>/tasks')
def tasks(pid):
    return {'data': package_service.tasks(pid)}


@bp.get('/packages/<int:pid>/<any(tests,replacements):kind>')
def list_tasks(pid, kind):
    return related_list(package_service.PACKAGE_TASKS[kind], 'SERVICE_PACKAGE', {'PackageID': pid})


@bp.post('/packages/<int:pid>/<any(tests,replacements):kind>')
def add_task(pid, kind):
    return {'data': package_service.task_change(pid, kind, body())}, 201


@bp.route('/packages/<int:pid>/<any(tests,replacements):kind>/<int:task_id>', methods=['PUT', 'DELETE'])
def change_task(pid, kind, task_id):
    result = package_service.task_change(pid, kind, body() if request.method == 'PUT' else None, task_id, request.method)
    return ('', 204) if request.method == 'DELETE' else {'data': result}
