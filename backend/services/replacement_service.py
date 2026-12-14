from db import transaction
from repositories.catalog import CATALOG, clean
from services.catalog_service import create as create_catalog_entry
from utils.exceptions import APIError
from utils.validators import fields, ids


def create(data):
    bundle_fields = {'Parts', 'CompatibleTypeIDs'}
    if not bundle_fields.intersection(data):
        return create_catalog_entry('PART_REPLACEMENT', data)

    fields(data, CATALOG['PART_REPLACEMENT'].columns.keys() | bundle_fields, bundle_fields)
    job = clean('PART_REPLACEMENT', {key: value for key, value in data.items() if key not in bundle_fields})
    type_ids = ids(data['CompatibleTypeIDs'], 'CompatibleTypeIDs')
    parts = data['Parts']
    if not isinstance(parts, list) or not parts:
        raise APIError('Parts must be a nonempty array')
    for part in parts:
        if not isinstance(part, dict):
            raise APIError('Parts must contain JSON objects')
        fields(part, CATALOG['PART'].columns.keys() - {'PartID', 'ReplacementID'})

    with transaction(write=True) as repo:
        for type_id in sorted(type_ids):
            repo.get('VEHICLE_TYPE', {'TypeID': type_id})
        new_id = repo.insert('PART_REPLACEMENT', job)
        replacement_id = job.get('ReplacementID', new_id)
        for part in parts:
            part_id = repo.insert('PART', clean('PART', dict(part, ReplacementID=replacement_id)))
            for type_id in type_ids:
                repo.insert('USED_IN', {'PartID': part_id, 'TypeID': type_id})
        return repo.get('PART_REPLACEMENT', {'ReplacementID': replacement_id})
