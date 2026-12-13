from dataclasses import dataclass

from utils import validators as v
from utils.exceptions import APIError


@dataclass(frozen=True)
class Entity:
    columns: dict
    keys: tuple
    auto: bool = False
    optional: tuple = ()


def entity(columns, keys, auto=False, optional=()):
    return Entity(dict(item.split(':') for item in columns.split()), tuple(keys.split()), auto, optional)


CATALOG = {
    'CUSTOMER': entity('CustomerID:id FirstName:s80 LastName:s80 Address:s255 Phone:s32 Email:s254', 'CustomerID', True),
    'VEHICLE_TYPE': entity('TypeID:id Brand:s80 Model:s80 ModelYear:year TireType:s80 EngineType:s80', 'TypeID', True),
    'VEHICLE': entity('VID:id Color:s80 Mileage:int0 Interior:s120 TypeID:id', 'VID', True),
    'CUSTOMER_OWNED': entity('VID:id LicensePlate:s32 State:s80', 'VID'),
    'INVENTORY': entity('VID:id Cost:decimal', 'VID'),
    'OWNS': entity('VID:id CustomerID:id StartDate:date', 'VID CustomerID'),
    'PURCHASE': entity('VID:id PurchaseID:id SaleDate:date SoldPrice:decimal DealerCost:decimal', 'VID PurchaseID'),
    'MAKES': entity('CustomerID:id VID:id PurchaseID:id', 'CustomerID VID PurchaseID'),
    'SERVICE_PACKAGE': entity('PackageID:id PackageName:s120 ServiceYear:int0 Description:s2000', 'PackageID', True, ('Description',)),
    'TIME_SLOT': entity('SlotID:id Date:date ScheduledTime:time EstimatedHours:positive', 'SlotID', True),
    'SERVICE_APPOINTMENT': entity('AppointmentID:id BookingDate:date DropOffTime:datetime PickUpTime:datetime Status:status CustomerID:id VID:id SlotID:id PackageID:id', 'AppointmentID', True, ('DropOffTime', 'PickUpTime')),
    'GIVEN_SERVICE': entity('AppointmentID:id ServiceNotes:s2000', 'AppointmentID', False, ('ServiceNotes',)),
    'TEST': entity('TestID:id TestName:s120 LaborHours:decimal LaborRate:decimal', 'TestID', True),
    'PART_REPLACEMENT': entity('ReplacementID:id ReplacementName:s120 LaborTime:decimal LaborRate:decimal', 'ReplacementID', True),
    'PART': entity('PartID:id PartName:s120 UnitPrice:decimal ReplacementID:id Quantity:int1 PriceCharged:decimal', 'PartID', True),
    'CONTAINS': entity('PackageID:id TestID:id IsMandatory:bool', 'PackageID TestID'),
    'REQUIRES': entity('PackageID:id ReplacementID:id LaborHours:decimal LaborRate:decimal IsMandatory:bool', 'PackageID ReplacementID'),
    'PERFORMS_TEST': entity('AppointmentID:id TestID:id ActualLaborHours:decimal ActualLaborRate:decimal DiagnosticResults:result Notes:s2000 IsAdditional:bool', 'AppointmentID TestID', False, ('Notes',)),
    'PERFORMS_REPLACEMENT': entity('AppointmentID:id ReplacementID:id ActualLaborHours:decimal ActualLaborRate:decimal IsAdditional:bool', 'AppointmentID ReplacementID'),
    'FAILURE_REQUIRES': entity('TestID:id ReplacementID:id', 'TestID ReplacementID'),
    'ADDITIONALLY_SCHEDULED_TEST': entity('AppointmentID:id TestID:id', 'AppointmentID TestID'),
    'ADDITIONALLY_SCHEDULED_REPLACEMENT': entity('AppointmentID:id ReplacementID:id', 'AppointmentID ReplacementID'),
    'USED_IN': entity('PartID:id TypeID:id', 'PartID TypeID'),
}

FOREIGN_KEYS = {
    'VEHICLE': [('TypeID', 'VEHICLE_TYPE', 'TypeID')],
    'CUSTOMER_OWNED': [('VID', 'VEHICLE', 'VID')],
    'INVENTORY': [('VID', 'VEHICLE', 'VID')],
    'OWNS': [('VID', 'CUSTOMER_OWNED', 'VID'), ('CustomerID', 'CUSTOMER', 'CustomerID')],
    'PURCHASE': [('VID', 'CUSTOMER_OWNED', 'VID')],
    'MAKES': [('CustomerID', 'CUSTOMER', 'CustomerID'), ('VID,PurchaseID', 'PURCHASE', 'VID,PurchaseID')],
    'SERVICE_APPOINTMENT': [('CustomerID', 'CUSTOMER', 'CustomerID'), ('VID', 'CUSTOMER_OWNED', 'VID'), ('SlotID', 'TIME_SLOT', 'SlotID'), ('PackageID', 'SERVICE_PACKAGE', 'PackageID')],
    'GIVEN_SERVICE': [('AppointmentID', 'SERVICE_APPOINTMENT', 'AppointmentID')],
    'PART': [('ReplacementID', 'PART_REPLACEMENT', 'ReplacementID')],
    'CONTAINS': [('PackageID', 'SERVICE_PACKAGE', 'PackageID'), ('TestID', 'TEST', 'TestID')],
    'REQUIRES': [('PackageID', 'SERVICE_PACKAGE', 'PackageID'), ('ReplacementID', 'PART_REPLACEMENT', 'ReplacementID')],
    'PERFORMS_TEST': [('AppointmentID', 'GIVEN_SERVICE', 'AppointmentID'), ('TestID', 'TEST', 'TestID')],
    'PERFORMS_REPLACEMENT': [('AppointmentID', 'GIVEN_SERVICE', 'AppointmentID'), ('ReplacementID', 'PART_REPLACEMENT', 'ReplacementID')],
    'FAILURE_REQUIRES': [('TestID', 'TEST', 'TestID'), ('ReplacementID', 'PART_REPLACEMENT', 'ReplacementID')],
    'ADDITIONALLY_SCHEDULED_TEST': [('AppointmentID', 'SERVICE_APPOINTMENT', 'AppointmentID'), ('TestID', 'TEST', 'TestID')],
    'ADDITIONALLY_SCHEDULED_REPLACEMENT': [('AppointmentID', 'SERVICE_APPOINTMENT', 'AppointmentID'), ('ReplacementID', 'PART_REPLACEMENT', 'ReplacementID')],
    'USED_IN': [('PartID', 'PART', 'PartID'), ('TypeID', 'VEHICLE_TYPE', 'TypeID')],
}


def clean(table, data, update=False):
    spec = CATALOG[table]
    allowed = set(spec.columns) - (set(spec.keys) if update else set())
    required = () if update else set(spec.columns) - set(spec.optional) - ({spec.keys[0]} if spec.auto else set())
    v.fields(data, allowed, required)
    if update and not data:
        raise APIError('At least one field is required')
    result = {}
    for name, value in data.items():
        kind = spec.columns[name]
        if value is None and name in spec.optional:
            result[name] = None
        elif kind.startswith('s') and kind[1:].isdigit():
            result[name] = v.text_value(value, name, int(kind[1:]))
        elif kind in ('id', 'int0', 'int1', 'year'):
            result[name] = v.integer(value, name, 0 if kind == 'int0' else 1)
            if kind == 'year' and not 1886 <= result[name] <= 2100:
                raise APIError('ModelYear must be between 1886 and 2100')
        elif kind in ('decimal', 'positive'):
            result[name] = v.decimal_value(value, name, kind == 'positive')
        elif kind == 'bool':
            result[name] = v.boolean(value, name)
        elif kind in ('date', 'time', 'datetime'):
            result[name] = v.temporal(value, name, kind)
        elif kind in ('status', 'result'):
            options = ('Scheduled', 'CheckedIn', 'InProgress', 'Completed', 'Cancelled') if kind == 'status' else ('Pending', 'Passed', 'Failed')
            if value not in options:
                raise APIError(f'{name} must be one of: ' + ', '.join(options))
            result[name] = value
    if table == 'CUSTOMER':
        v.contact(result)
    return result
