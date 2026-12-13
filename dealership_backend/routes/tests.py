from flask import Blueprint
from routes import crud

bp = Blueprint('diagnostics', __name__, url_prefix='/api')
crud(bp, '/tests', 'TEST')
crud(bp, '/failure-requirements', 'FAILURE_REQUIRES')
