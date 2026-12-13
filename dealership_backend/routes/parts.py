from flask import Blueprint
from routes import crud
from db import transaction

bp = Blueprint('parts', __name__, url_prefix='/api')
crud(bp, '/parts', 'PART')
crud(bp, '/part-compatibility', 'USED_IN')


@bp.get('/parts/<int:pid>/compatible-vehicles')
def compatible(pid):
    with transaction() as repo:
        repo.get('PART', {'PartID': pid})
        return {'data': repo.query('SELECT t.* FROM USED_IN u JOIN VEHICLE_TYPE t ON t.TypeID=u.TypeID WHERE u.PartID=%s', (pid,))}


@bp.get('/vehicle-types/<int:tid>/compatible-parts')
def compatible_parts(tid):
    with transaction() as repo:
        repo.get('VEHICLE_TYPE', {'TypeID': tid})
        return {'data': repo.query('SELECT p.* FROM USED_IN u JOIN PART p ON p.PartID=u.PartID WHERE u.TypeID=%s', (tid,))}
