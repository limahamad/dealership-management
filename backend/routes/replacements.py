from flask import Blueprint
from routes import crud
from services.replacement_service import create
from utils.validators import body

bp = Blueprint('replacements', __name__, url_prefix='/api')
crud(bp, '/replacements', 'PART_REPLACEMENT', writes=('PUT', 'DELETE'))


@bp.post('/replacements')
def create_replacement():
    return {'data': create(body())}, 201
