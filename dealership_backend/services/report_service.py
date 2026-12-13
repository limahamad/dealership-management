from flask import current_app
from db import transaction
from repositories.catalog import CATALOG
from repositories.pagination import DATE_PARAMS, date_range, page
from utils.validators import now
from utils.exceptions import APIError, NotFound

QUERIES = {
    'customer-spending': ('SELECT * FROM customer_spending', ('CustomerID',),
                          ('FirstName', 'LastName', 'PurchaseSpending', 'ServiceSpending', 'TotalSpending'), None),
    'sale-profits': ('SELECT * FROM sale_profit', ('VID', 'PurchaseID'),
                     ('SaleDate', 'SoldPrice', 'DealerCost', 'Profit'), 'SaleDate'),
    'service-costs': ('SELECT c.*,a.BookingDate FROM service_costs c JOIN SERVICE_APPOINTMENT a USING (AppointmentID)',
                      ('AppointmentID',), ('BookingDate', 'TestLaborCost', 'ReplacementLaborCost', 'PartsCost', 'LaborCost', 'TotalServiceCost'), 'BookingDate'),
    'appointment-durations': ('SELECT * FROM appointment_durations', ('AppointmentID',),
                              ('DropOffTime', 'PickUpTime', 'DurationMinutes'), 'DropOffTime'),
    'failed-tests': ('SELECT f.*,a.BookingDate FROM failed_test_replacements f JOIN SERVICE_APPOINTMENT a USING (AppointmentID)',
                     ('AppointmentID', 'TestID', 'ReplacementID'), ('DiagnosticResults', 'IsPerformed', 'BookingDate'), 'BookingDate'),
    'vehicle-counts': ('SELECT * FROM customer_vehicle_counts', ('CustomerID',), ('FirstName', 'LastName', 'VehicleCount'), None),
    'inventory': ('SELECT v.*,i.Cost,t.Brand,t.Model,t.ModelYear FROM INVENTORY i JOIN VEHICLE v ON v.VID=i.VID JOIN VEHICLE_TYPE t ON t.TypeID=v.TypeID',
                  ('VID',), ('Color', 'Mileage', 'Interior', 'TypeID', 'Cost', 'Brand', 'Model', 'ModelYear'), None),
}


def report(name, args):
    if name == 'dealership-profit':
        if set(args) - DATE_PARAMS:
            raise APIError('Unknown query parameter')
        conditions, params = date_range(args, 'SaleDate')
        query = 'SELECT COALESCE(SUM(Profit),0) AS TotalProfit,COUNT(*) AS SalesCount FROM sale_profit'
        if conditions:
            query += ' WHERE ' + ' AND '.join(conditions)
        with transaction() as repo:
            return {'data': repo.query(query, params)}
    if name not in QUERIES:
        raise NotFound('Unknown report')
    query, keys, columns, date_column = QUERIES[name]
    with transaction() as repo:
        return page(repo, query, args, keys + columns, keys, date_column=date_column,
                    includes_time=date_column == 'DropOffTime')


def availability(args):
    query = "SELECT s.*,COUNT(a.AppointmentID) AS ActiveBookings FROM TIME_SLOT s LEFT JOIN SERVICE_APPOINTMENT a ON a.SlotID=s.SlotID AND a.Status IN ('Scheduled','CheckedIn','InProgress') WHERE TIMESTAMP(s.`Date`,s.ScheduledTime)>=%s GROUP BY s.SlotID"
    keys = ('Date', 'ScheduledTime', 'SlotID')
    columns = (*CATALOG['TIME_SLOT'].columns, 'ActiveBookings')
    with transaction() as repo:
        result = page(repo, query, args, columns, keys, params=(now(),), date_column='Date')
    cap = current_app.config['SLOT_CAPACITY']
    for row in result['data']:
        row['Capacity'] = cap or None
        row['RemainingCapacity'] = max(0, cap - row['ActiveBookings']) if cap else None
    return result


def upcoming(args):
    query = "SELECT a.*,s.`Date`,s.ScheduledTime,s.EstimatedHours FROM SERVICE_APPOINTMENT a JOIN TIME_SLOT s ON s.SlotID=a.SlotID WHERE a.Status IN ('Scheduled','CheckedIn','InProgress') AND TIMESTAMP(s.`Date`,s.ScheduledTime)>=%s"
    keys = ('Date', 'ScheduledTime', 'AppointmentID')
    columns = (*CATALOG['SERVICE_APPOINTMENT'].columns, 'Date', 'ScheduledTime', 'EstimatedHours')
    with transaction() as repo:
        return page(repo, query, args, columns, keys, params=(now(),), date_column='Date')
