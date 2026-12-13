from flask import Blueprint, request
from routes import crud, related_list
from services import vehicle_service
from utils.validators import body

bp = Blueprint('vehicles', __name__, url_prefix='/api')
crud(bp, '/vehicle-types', 'VEHICLE_TYPE')
crud(bp, '/vehicles', 'VEHICLE')
crud(bp, '/vehicles/inventory', 'INVENTORY', writes=('PUT',))
crud(bp, '/vehicles/customer-owned', 'CUSTOMER_OWNED', writes=('PUT',))


@bp.post('/vehicles/inventory')
def inventory():
    return {'data': vehicle_service.register(body(), 'INVENTORY')}, 201


@bp.post('/vehicles/customer-owned')
def customer_owned():
    return {'data': vehicle_service.register(body(), 'CUSTOMER_OWNED')}, 201


@bp.get('/vehicles/<int:vid>/service-history')
def service_history(vid):
    return vehicle_service.history(vid, request.args)


@bp.get('/vehicles/<int:vid>/owners')
def owners(vid):
    return related_list('OWNS', 'VEHICLE', {'VID': vid})
