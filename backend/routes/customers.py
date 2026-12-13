from flask import Blueprint, request
from routes import crud
from services.customer_service import related

bp = Blueprint('customers', __name__, url_prefix='/api')
crud(bp, '/customers', 'CUSTOMER')


@bp.get('/customers/<int:customer_id>/<any(vehicles,purchases,appointments):kind>')
def customer_related(customer_id, kind):
    return related(customer_id, kind, request.args)
