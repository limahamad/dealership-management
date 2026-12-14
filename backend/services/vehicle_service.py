from db import transaction
from repositories.catalog import CATALOG, clean
from repositories.pagination import page
from utils.validators import fields, ids, temporal, now
from utils.exceptions import APIError


def resolve_vehicle_type(repo, values):
    match = repo.one(
        'SELECT TypeID FROM VEHICLE_TYPE WHERE Brand=%s AND Model=%s AND ModelYear=%s '
        'AND TireType=%s AND EngineType=%s ORDER BY TypeID LIMIT 1 FOR UPDATE',
        (values['Brand'], values['Model'], values['ModelYear'], values['TireType'], values['EngineType']),
        required=False,
    )
    return match['TypeID'] if match else repo.insert('VEHICLE_TYPE', values)


def register(data, subtype):
    inventory = subtype == 'INVENTORY'
    extras = {'Cost'} if inventory else {'LicensePlate', 'State', 'Owners', 'StartDate'}
    allowed = {'VID', 'Color', 'Mileage', 'Interior', 'TypeID'} | extras
    fields(data, allowed | ({'VehicleType'} if inventory else set()), {'Color', 'Mileage', 'Interior'} | extras)
    if ('TypeID' in data) == ('VehicleType' in data):
        raise APIError('Provide either TypeID or VehicleType')
    vehicle_type = None
    if 'VehicleType' in data:
        raw = data['VehicleType']
        if not isinstance(raw, dict):
            raise APIError('VehicleType must be a JSON object')
        fields(raw, CATALOG['VEHICLE_TYPE'].columns.keys() - {'TypeID'})
        vehicle_type = clean('VEHICLE_TYPE', raw)
    vehicle = {k: v for k, v in data.items() if k not in extras and k != 'VehicleType'}
    if not inventory:
        owners = sorted(ids(data['Owners'], 'Owners'))
        start = temporal(data['StartDate'], 'StartDate', 'date')
        if start > now().date():
            raise APIError('Ownership start date cannot be in the future')
    isolation = 'REPEATABLE READ' if vehicle_type else 'READ COMMITTED'
    with transaction(write=True, isolation_level=isolation) as repo:
        if vehicle_type:
            vehicle['TypeID'] = resolve_vehicle_type(repo, vehicle_type)
        vehicle = clean('VEHICLE', vehicle)
        if not inventory:
            for owner in owners:
                repo.get('CUSTOMER', {'CustomerID': owner})
        vid = repo.insert('VEHICLE', vehicle)
        vid = vehicle.get('VID', vid)
        if inventory:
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
