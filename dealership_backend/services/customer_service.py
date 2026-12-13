from db import transaction
from repositories.catalog import CATALOG
from repositories.pagination import page
from services.catalog_service import listing


def related(customer_id, kind, args):
    customer = {'CustomerID': customer_id}
    if kind == 'appointments':
        return listing('SERVICE_APPOINTMENT', args, parent=('CUSTOMER', customer), scope=customer)
    if kind == 'vehicles':
        query = 'SELECT v.*,o.StartDate,c.LicensePlate,c.State FROM OWNS o JOIN VEHICLE v ON v.VID=o.VID JOIN CUSTOMER_OWNED c ON c.VID=v.VID WHERE o.CustomerID=%s'
        columns = (*CATALOG['VEHICLE'].columns, 'StartDate', 'LicensePlate', 'State')
        keys, date_column = ('VID',), 'StartDate'
    else:
        query = 'SELECT p.*,p.SoldPrice-p.DealerCost AS Profit FROM MAKES m JOIN PURCHASE p ON p.VID=m.VID AND p.PurchaseID=m.PurchaseID WHERE m.CustomerID=%s'
        columns = (*CATALOG['PURCHASE'].columns, 'Profit')
        keys, date_column = ('VID', 'PurchaseID'), 'SaleDate'
    with transaction() as repo:
        repo.get('CUSTOMER', customer)
        return page(repo, query, args, columns, keys, params=(customer_id,), date_column=date_column)
