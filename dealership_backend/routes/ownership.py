from flask import Blueprint
from routes import crud
from services import ownership_service
from utils.validators import body

bp = Blueprint('ownership', __name__, url_prefix='/api')
crud(bp, '/ownership', 'OWNS', writes=())


@bp.post('/ownership/transfer')
def transfer():
    return {'data': ownership_service.transfer(body())}


@bp.delete('/ownership/<int:vid>/<int:customer>')
def remove(vid, customer):
    ownership_service.remove(vid, customer)
    return '', 204
