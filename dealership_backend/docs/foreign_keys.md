# Referential actions

All 30 relationships use ON DELETE RESTRICT and ON UPDATE RESTRICT. Keys are immutable API identities, so updates must never silently move history. Associations can be explicitly removed only through permitted workflows; no implicit cascading deletion is safe for historical data.

| Foreign key | Referenced key | Delete justification | Update justification |
|---|---|---|---|
| VEHICLE.TypeID | VEHICLE_TYPE.TypeID | Require explicit dependent cleanup and retain referenced definitions | IDs remain immutable |
| CUSTOMER_OWNED.VID | VEHICLE.VID | Require explicit dependent cleanup and retain referenced definitions | IDs remain immutable |
| INVENTORY.VID | VEHICLE.VID | Require explicit dependent cleanup and retain referenced definitions | IDs remain immutable |
| OWNS.VID | CUSTOMER_OWNED.VID | Retain historical participation and prevent orphan records | IDs remain immutable |
| OWNS.CustomerID | CUSTOMER.CustomerID | Retain historical participation and prevent orphan records | IDs remain immutable |
| PURCHASE.VID | CUSTOMER_OWNED.VID | Retain historical participation and prevent orphan records | IDs remain immutable |
| MAKES.CustomerID | CUSTOMER.CustomerID | Retain historical participation and prevent orphan records | IDs remain immutable |
| MAKES.VID,PurchaseID | PURCHASE.VID,PurchaseID | Retain historical participation and prevent orphan records | IDs remain immutable |
| SERVICE_APPOINTMENT.CustomerID | CUSTOMER.CustomerID | Retain historical participation and prevent orphan records | IDs remain immutable |
| SERVICE_APPOINTMENT.VID | CUSTOMER_OWNED.VID | Retain historical participation and prevent orphan records | IDs remain immutable |
| SERVICE_APPOINTMENT.SlotID | TIME_SLOT.SlotID | Retain historical participation and prevent orphan records | IDs remain immutable |
| SERVICE_APPOINTMENT.PackageID | SERVICE_PACKAGE.PackageID | Retain historical participation and prevent orphan records | IDs remain immutable |
| GIVEN_SERVICE.AppointmentID | SERVICE_APPOINTMENT.AppointmentID | Retain historical participation and prevent orphan records | IDs remain immutable |
| PART.ReplacementID | PART_REPLACEMENT.ReplacementID | Require explicit dependent cleanup and retain referenced definitions | IDs remain immutable |
| CONTAINS.PackageID | SERVICE_PACKAGE.PackageID | Require explicit dependent cleanup and retain referenced definitions | IDs remain immutable |
| CONTAINS.TestID | TEST.TestID | Require explicit dependent cleanup and retain referenced definitions | IDs remain immutable |
| REQUIRES.PackageID | SERVICE_PACKAGE.PackageID | Require explicit dependent cleanup and retain referenced definitions | IDs remain immutable |
| REQUIRES.ReplacementID | PART_REPLACEMENT.ReplacementID | Require explicit dependent cleanup and retain referenced definitions | IDs remain immutable |
| PERFORMS_TEST.AppointmentID | GIVEN_SERVICE.AppointmentID | Retain historical participation and prevent orphan records | IDs remain immutable |
| PERFORMS_TEST.TestID | TEST.TestID | Retain historical participation and prevent orphan records | IDs remain immutable |
| PERFORMS_REPLACEMENT.AppointmentID | GIVEN_SERVICE.AppointmentID | Retain historical participation and prevent orphan records | IDs remain immutable |
| PERFORMS_REPLACEMENT.ReplacementID | PART_REPLACEMENT.ReplacementID | Retain historical participation and prevent orphan records | IDs remain immutable |
| FAILURE_REQUIRES.TestID | TEST.TestID | Require explicit dependent cleanup and retain referenced definitions | IDs remain immutable |
| FAILURE_REQUIRES.ReplacementID | PART_REPLACEMENT.ReplacementID | Require explicit dependent cleanup and retain referenced definitions | IDs remain immutable |
| ADDITIONALLY_SCHEDULED_TEST.AppointmentID | SERVICE_APPOINTMENT.AppointmentID | Require explicit dependent cleanup and retain referenced definitions | IDs remain immutable |
| ADDITIONALLY_SCHEDULED_TEST.TestID | TEST.TestID | Require explicit dependent cleanup and retain referenced definitions | IDs remain immutable |
| ADDITIONALLY_SCHEDULED_REPLACEMENT.AppointmentID | SERVICE_APPOINTMENT.AppointmentID | Require explicit dependent cleanup and retain referenced definitions | IDs remain immutable |
| ADDITIONALLY_SCHEDULED_REPLACEMENT.ReplacementID | PART_REPLACEMENT.ReplacementID | Require explicit dependent cleanup and retain referenced definitions | IDs remain immutable |
| USED_IN.PartID | PART.PartID | Require explicit dependent cleanup and retain referenced definitions | IDs remain immutable |
| USED_IN.TypeID | VEHICLE_TYPE.TypeID | Require explicit dependent cleanup and retain referenced definitions | IDs remain immutable |
