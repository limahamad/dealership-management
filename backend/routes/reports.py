from flask import Blueprint, request
from services import report_service

bp = Blueprint('reports', __name__, url_prefix='/api')


@bp.get('/reports/<name>')
def report(name):
    return report_service.report(name, request.args)


@bp.get('/reports/slot-availability')
def availability():
    return report_service.availability(request.args)


@bp.get('/reports/upcoming-appointments')
def upcoming():
    return report_service.upcoming(request.args)
