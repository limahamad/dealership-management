from flask import Blueprint
from routes import crud

bp = Blueprint('replacements', __name__, url_prefix='/api')
crud(bp, '/replacements', 'PART_REPLACEMENT')
