from db import transaction
from utils.validators import fields, integer, ids, temporal, now
from utils.exceptions import APIError


def transfer(data):
    fields(data, {'VID', 'Owners', 'StartDate'}, {'VID', 'Owners', 'StartDate'})
    vid = integer(data['VID'], 'VID')
    owners = sorted(ids(data['Owners'], 'Owners'))
    start = temporal(data['StartDate'], 'StartDate', 'date')
    if start > now().date():
        raise APIError('StartDate cannot be in the future')
    with transaction(write=True) as repo:
        repo.get('VEHICLE', {'VID': vid}, lock=True)
        repo.get('CUSTOMER_OWNED', {'VID': vid})
        old = repo.query('SELECT CustomerID,StartDate FROM OWNS WHERE VID=%s', (vid,))
        if old and start < max(o['StartDate'] for o in old):
            raise APIError('Transfer date cannot precede existing ownership start dates')
        existing = {o['CustomerID'] for o in old}
        for owner in owners:
            repo.get('CUSTOMER', {'CustomerID': owner})
            if owner not in existing:
                repo.insert('OWNS', {'VID': vid, 'CustomerID': owner, 'StartDate': start})
        for owner in sorted(existing - set(owners)):
            repo.delete('OWNS', {'VID': vid, 'CustomerID': owner})
        return repo.query('SELECT * FROM OWNS WHERE VID=%s ORDER BY CustomerID', (vid,))


def remove(vid, customer):
    with transaction(write=True) as repo:
        repo.get('VEHICLE', {'VID': vid}, lock=True)
        repo.delete('OWNS', {'VID': vid, 'CustomerID': customer})
