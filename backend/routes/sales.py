from flask import Blueprint
from routes import crud, related_list
from services.sales_service import sell
from utils.validators import body

bp = Blueprint('sales', __name__, url_prefix='/api')
crud(bp, '/sales', 'PURCHASE', writes=())


@bp.post('/sales')
def create_sale():
    return {'data': sell(body())}, 201


@bp.get('/sales/<int:vid>/<int:purchase_id>/buyers')
def buyers(vid, purchase_id):
    return related_list('MAKES', 'PURCHASE', {'VID': vid, 'PurchaseID': purchase_id})
