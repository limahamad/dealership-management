from db import transaction
from utils.validators import fields, integer, ids, temporal, decimal_value, text_value, now
from utils.exceptions import APIError, Conflict


def sell(data):
    required = {'VID', 'Buyers', 'SaleDate', 'SoldPrice', 'LicensePlate', 'State'}
    fields(data, required, required)
    vid = integer(data['VID'], 'VID')
    buyers = sorted(ids(data['Buyers'], 'Buyers'))
    sale_date = temporal(data['SaleDate'], 'SaleDate', 'date')
    if sale_date > now().date():
        raise APIError('SaleDate cannot be in the future')
    price = decimal_value(data['SoldPrice'], 'SoldPrice')
    plate, state = text_value(data['LicensePlate'], 'LicensePlate', 32), text_value(data['State'], 'State', 80)
    with transaction(write=True) as repo:
        repo.get('VEHICLE', {'VID': vid}, lock=True)
        inventory = repo.get('INVENTORY', {'VID': vid}, lock=True, required=False)
        if not inventory:
            raise Conflict('Vehicle is not available in inventory; buybacks are unsupported')
        for buyer in buyers:
            repo.get('CUSTOMER', {'CustomerID': buyer})
        cost = inventory['Cost']
        repo.delete('INVENTORY', {'VID': vid})
        repo.insert('CUSTOMER_OWNED', {'VID': vid, 'LicensePlate': plate, 'State': state})
        pid = repo.one('SELECT COALESCE(MAX(PurchaseID),0)+1 AS NextID FROM PURCHASE WHERE VID=%s', (vid,))['NextID']
        repo.insert('PURCHASE', {'VID': vid, 'PurchaseID': pid, 'SaleDate': sale_date, 'SoldPrice': price, 'DealerCost': cost})
        for buyer in buyers:
            repo.insert('MAKES', {'CustomerID': buyer, 'VID': vid, 'PurchaseID': pid})
            repo.insert('OWNS', {'VID': vid, 'CustomerID': buyer, 'StartDate': sale_date})
        return repo.get('PURCHASE', {'VID': vid, 'PurchaseID': pid})
