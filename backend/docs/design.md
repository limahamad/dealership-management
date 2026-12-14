# Design analysis and implementation plan

The supplied relational schema specifies 23 tables and 30 foreign keys. The implementation follows that schema.

## Entities, keys, and participation

CUSTOMER, VEHICLE_TYPE, VEHICLE, SERVICE_PACKAGE, TIME_SLOT, TEST, PART_REPLACEMENT and PART are independent entity definitions. CUSTOMER_OWNED and INVENTORY are disjoint VEHICLE subtypes sharing its VID key. GIVEN_SERVICE is a weak, optional 1:1 extension of SERVICE_APPOINTMENT, sharing AppointmentID. PURCHASE is identified within a vehicle by (VID, PurchaseID); IDs are allocated under a vehicle row lock. OWNS, MAKES, CONTAINS, REQUIRES, PERFORMS_TEST, PERFORMS_REPLACEMENT, FAILURE_REQUIRES, ADDITIONALLY_SCHEDULED_TEST, ADDITIONALLY_SCHEDULED_REPLACEMENT and USED_IN use the specified composite keys.

Each FK has a many-to-one cardinality, except shared-key subtype/service links which are at most one-to-one. All specified FK fields are required. A customer-owned vehicle requires owners; a purchase requires buyers; a package requires at least one task; completed services require performed work. These minimum cardinalities are checked at the end of controlled transactions because MySQL cannot defer constraints. Row checks and immediate triggers must allow intermediate creation states.

## Explicit requirements versus operational assumptions

* Disjoint subtypes are required. Total specialization is unconfirmed: plain VEHICLE rows are allowed. Changing a vehicle subtype is a workflow, not a generic update.
* PackageID is required for bookings as an adopted operational policy. Changing this requires making its existing column nullable, not adding a table.
* Slot capacity defaults to unlimited (`SLOT_CAPACITY=0`); any positive configured value permits that many active appointments. There is no unique SlotID constraint. All bookings lock time-slot rows in ascending order, followed by the vehicle, to serialize overlap and capacity checks. This deliberately favors correctness over scheduling throughput.
* Booking-owner membership defaults off (`BOOKING_REQUIRES_OWNER=false`). ModelYear is 1886–2100. ServiceYear means vehicle age in years and is nonnegative. Registration strings are required; plate/state uniqueness is unconfirmed and not imposed. Mileage corrections may decrease mileage; no authorization system was specified.
* Dates use the configured business timezone. It defaults to America/New_York. DropOffTime and PickUpTime are DATETIME to support overnight work. New booking in the past is rejected, and a separate configuration enables historical imports. Status flow is Scheduled -> CheckedIn -> InProgress -> Completed, or Scheduled -> Cancelled. Cancellation after check-in is not enabled.
* DiagnosticResults is the exact token Pending, Passed or Failed; narrative belongs in Notes. Pending prevents completion. All scheduled additional work must be performed or removed. An unplanned task requires server-side `ALLOW_UNPLANNED_TASKS=true`; request JSON cannot grant that authority.
* Every performed replacement must have physical parts and every associated part must explicitly support the vehicle TypeID. This is a conservative operational compatibility policy; whether every unused replacement definition requires parts remains unconfirmed.
* Package definitions are frozen after booking; referenced test/replacement definitions, failure mappings and consumed part definitions/compatibilities are frozen to preserve interpretation of records. Historical correction needs a separately designed administrative audit policy and is not exposed.

## Schema limitations (no silent redesign)

OWNS records current membership and one StartDate; without EndDate it cannot represent full ownership periods or repeated ownership by the same customer. Transfer replaces current memberships without deleting purchase history. PURCHASE points to CUSTOMER_OWNED: a previously sold vehicle cannot re-enter INVENTORY without violating either its history FK or subtype disjointness. Buybacks are explicitly rejected; an approved redesign could link purchase history to VEHICLE and add ownership-period and inventory-acquisition tables.

PART stores Quantity and PriceCharged on definitions. PriceCharged is per unit. There is no per-service part usage or invoice snapshot. This implementation freezes parts once their replacement has been performed, preserving costs at the expense of catalog flexibility. An approved service-part usage table would allow independent historical quantities and prices. Reports split a joint purchase price equally among buyers as an explicit reporting convention, not evidence of payments; aggregate sale profit counts each PURCHASE once.

## Normalization

All fields are atomic (1NF). Entity nonkeys depend on their IDs; PURCHASE values depend on the whole (VID, PurchaseID); relationship attributes depend on their whole composite keys (2NF). REQUIRES labor fields are package-specific overrides, not copies determined by ReplacementID, so no transitive dependency is assumed. PART.ReplacementID does not determine its quantities or prices. No nonkey determines another nonkey under these assumptions (3NF). If package rates are defined to equal replacement defaults, REQUIRES would contain redundant dependencies; that interpretation is not adopted. Financial totals and profit remain views, never stored columns.

## Enforcement and trust boundary

Stage 1 creates exactly the specified tables, keys, domains and restrictive historical FKs. Stage 2 adds trigger guards and a read-only assertion procedure callable before COMMIT. Stages 3–5 add pooled MySQL access, parameterized repositories, transactional services and Flask blueprints. Stage 6 adds separately aggregated financial views and reports. Stages 7–8 add complete seed scenarios, real-MySQL integration/concurrency tests, API examples, trigger reference and BR01–BR152 matrix.

API clients cannot execute SQL; unsafe generic writes are not exposed. Ordinary database users receive SELECT only; the backend's dedicated DML account is trusted to call controlled Python transactions and must never be distributed to clients. No MySQL trigger can enforce a deferred at-least-one child assertion for arbitrary raw SQL. An administrator or a holder of backend database credentials could bypass end-of-transaction assertions. This limitation is explicit; stronger hostile-DB-client protection would require EXECUTE-only write procedures for every operation or a schema redesign. Runtime initialization does not use root or automatically create tables.
