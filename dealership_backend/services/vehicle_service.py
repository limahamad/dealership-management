from db import transaction
from repositories.catalog import CATALOG, clean
from repositories.pagination import page
from utils.validators import fields, ids, temporal, now
from utils.exceptions import APIError


def register(data, subtype):
    extras = {'Cost'} if subtype == 'INVENTORY' else {'LicensePlate', 'State', 'Owners', 'StartDate'}
    allowed = {'VID', 'Color', 'Mileage', 'Interior', 'TypeID'} | extras
    fields(data, allowed, {'Color', 'Mileage', 'Interior', 'TypeID'} | extras)
    vehicle = clean('VEHICLE', {k: v for k, v in data.items() if k not in extras})
    if subtype == 'CUSTOMER_OWNED':
        owners = sorted(ids(data['Owners'], 'Owners'))
        start = temporal(data['StartDate'], 'StartDate', 'date')
        if start > now().date():
            raise APIError('Ownership start date cannot be in the future')
    with transaction(write=True) as repo:
        if subtype == 'CUSTOMER_OWNED':
            for owner in owners:
                repo.get('CUSTOMER', {'CustomerID': owner})
        vid = repo.insert('VEHICLE', vehicle)
        vid = vehicle.get('VID', vid)
        if subtype == 'INVENTORY':
            repo.insert(subtype, clean(subtype, {'VID': vid, 'Cost': data['Cost']}))
        else:
            repo.insert(subtype, clean(subtype, {'VID': vid, 'LicensePlate': data['LicensePlate'], 'State': data['State']}))
            for owner in owners:
                repo.insert('OWNS', {'VID': vid, 'CustomerID': owner, 'StartDate': start})
        return repo.get('VEHICLE', {'VID': vid})


def history(vid, args):
    with transaction() as repo:
        repo.get('VEHICLE', {'VID': vid})
        query = 'SELECT a.*,g.ServiceNotes,c.TotalServiceCost FROM SERVICE_APPOINTMENT a LEFT JOIN GIVEN_SERVICE g ON g.AppointmentID=a.AppointmentID LEFT JOIN service_costs c ON c.AppointmentID=a.AppointmentID WHERE a.VID=%s'
        columns = (*CATALOG['SERVICE_APPOINTMENT'].columns, 'ServiceNotes', 'TotalServiceCost')
        return page(repo, query, args, columns, ('AppointmentID',), params=(vid,), date_column='BookingDate')
