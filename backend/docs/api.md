# REST API reference

The local base URL is `http://127.0.0.1:5000/api`. Send `Content-Type: application/json` for writes. Every API request requires the configured `X-API-Key`. For a browser frontend, call a server that authenticates the employee and adds the key before forwarding the request. Keep the key in server-side configuration. Names are case-sensitive and match the relational attributes. Decimal amounts are returned as strings. ISO dates and local datetimes use the configured business timezone.

Successful calls return `{"data": ...}`. Create calls return 201, ordinary reads and updates return 200, and deletes return 204. Errors return, for example, `{"error":{"code":"integrity_conflict","message":"Missing mandatory package tests"}}`. Codes include 400 for malformed input, 401 for missing or invalid credentials, 404 for missing records, 409 for data or workflow conflicts, 413 for oversized bodies, and 503 if the API key or database is unavailable. A `transaction_conflict` 409 is retryable. Unknown fields and primary-key updates are rejected.

See [openapi.json](openapi.json) for the complete machine-readable route inventory, entity schemas and workflow request bodies. [api.http](../api.http) contains requests runnable by an HTTP client; replace identifiers with returned IDs for a fresh database.

## Catalog CRUD

The following support GET/POST on the collection and GET/PUT/DELETE on the item, subject to foreign keys and historical guards:

| Collection | Item key path | Entity |
|---|---|---|
| /customers | /{CustomerID} | CUSTOMER |
| /vehicle-types | /{TypeID} | VEHICLE_TYPE |
| /vehicles | /{VID} | VEHICLE (plain rows allowed; specialization unconfirmed) |
| /time-slots | /{SlotID} | TIME_SLOT |
| /tests | /{TestID} | TEST |
| /replacements | /{ReplacementID} | PART_REPLACEMENT |
| /parts | /{PartID} | PART |
| /failure-requirements | /{TestID}/{ReplacementID} | FAILURE_REQUIRES |
| /part-compatibility | /{PartID}/{TypeID} | USED_IN |

Auto-increment entity IDs may be omitted. Relationship IDs are required. PUT is a partial update of non-key attributes. Deleting a referenced catalog is rejected. Vehicles with subtypes/history cannot be deleted. Vehicle TypeID is frozen after an appointment exists.

Collection queries accept exact attribute filters (`?TypeID=1`), a parameterized substring `search`, `limit` (1–500, default 100), and `offset` (default 0). Stable ordering uses the primary key. `/records` returns column/key metadata. `/records/{TABLE}` and `/records/{TABLE}/{key1}/{key2}/...` expose read access to all 23 tables, including every relationship; composite key order is the supplied schema's order. Both uppercase and lowercase table names are accepted for platform portability.

Use `sort_by` with a supported result field and `order=asc` or `order=desc`. The default is ascending. The record key breaks ties, so rows with the same sort value stay in a predictable order. List responses include `pagination` alongside `data`. A response with `"pagination":{"limit":25,"offset":0,"has_more":true}` has another page at `offset=25`. Reset the offset when the user changes filters or sorting. The API checks for one extra row to compute `has_more` without a separate count query.

`date_from` and `date_to` accept inclusive `YYYY-MM-DD` bounds. Either bound may be omitted. A reversed range or unsupported date parameter returns `400`.

| Endpoints | Date used |
|---|---|
| `/sales`, `/customers/{id}/purchases`, `/reports/sale-profits`, `/reports/dealership-profit`, `/records/PURCHASE` | SaleDate |
| `/appointments`, `/customers/{id}/appointments`, `/vehicles/{id}/service-history`, `/reports/service-costs`, `/reports/failed-tests`, `/records/SERVICE_APPOINTMENT` | BookingDate |
| `/time-slots`, `/reports/slot-availability`, `/reports/upcoming-appointments`, `/records/TIME_SLOT` | Scheduled slot date |
| `/ownership`, `/vehicles/{id}/owners`, `/customers/{id}/vehicles`, `/records/OWNS` | Ownership StartDate |
| `/reports/appointment-durations` | DropOffTime, including the full final date |

Example request: `GET /api/reports/upcoming-appointments?date_from=2027-01-01&date_to=2027-01-31&limit=25&offset=0`. For completed or cancelled appointments, use `/appointments?Status=Completed` or `/appointments?Status=Cancelled`. The dealership profit aggregate applies the date range before summing and returns a single row without pagination.

## Frontend page requirements

Paths below are relative to `/api`. Use the catalog list endpoints to populate form selectors and submit the IDs of the selected records. The server validates ownership, compatibility, scheduling, and completion when it processes each write. Refresh the affected lists and detail records after a successful write to reflect the committed state.

| Page | Reads and form data | Actions and prerequisites |
|---|---|---|
| Customers | `/customers`, `/customers/{id}`, and the customer's `/vehicles`, `/purchases` and `/appointments` | Create with name, address, phone and email. Edit contact data. Delete unused customers. |
| Vehicle inventory and registration | `/vehicles`, `/vehicle-types`, `/reports/inventory`, `/vehicles/customer-owned`, `/vehicles/{vid}/owners` and `/service-history` | Select a vehicle type. Inventory registration requires acquisition cost. Customer-owned registration requires plate, state, start date and at least one customer. |
| Sales and ownership | `/sales`, `/sales/{vid}/{purchase_id}`, `/sales/{vid}/{purchase_id}/buyers`, `/ownership`, `/reports/inventory`, `/customers` | To sell, choose an inventory vehicle, at least one distinct buyer, a sale date, a price and registration details. To transfer ownership, submit the complete resulting owner list. |
| Service packages | `/packages`, `/packages/{id}`, `/packages/{id}/tasks`, `/packages/{id}/tests`, `/packages/{id}/replacements`, `/tests`, `/replacements` | Create a package with at least one task. Set each task's mandatory flag and enter package labor estimates for replacements. Edit or remove tasks before the package is booked, keeping at least one. |
| Appointments | `/appointments`, `/appointments/{id}`, `/reports/slot-availability`, `/customers`, `/vehicles/customer-owned`, `/packages`, and the appointment's `/additional-tests` and `/additional-replacements` | Choose a customer-owned vehicle, a customer, a package and an available slot. Reschedule or cancel while Scheduled, or check in to begin service. |
| Service work | `/services/{id}`, `/services/{id}/tests`, `/services/{id}/replacements`, `/packages/{id}/tasks`, `/vehicle-types/{id}/compatible-parts` | Check in, then start. Record actual labor and diagnostic results. Use the service detail's `RequiredReplacements` and the package's mandatory flags to show outstanding work before completion. |
| Test, replacement and part catalogs | `/tests`, `/replacements`, `/parts`, `/failure-requirements`, `/part-compatibility`, `/parts/{id}/compatible-vehicles` | Maintain catalog definitions, failure requirements, and compatibility links before they are used in service. |
| Reports | `/reports/{name}` | Display the report fields listed in the [report mapping](reports.md). Preserve exact decimal strings for monetary calculations. |

The scoped relationship lists accept `search`, `sort_by`, `order`, `limit`, `offset` and exact column filters. They return an empty `data` array for an existing parent with no matching records and `404` if the parent is missing. Use the list endpoints for paginated detail tabs and the combined `/packages/{id}/tasks` or `/services/{id}` endpoint when a page needs several related sections at once. The API retains packages and completed service history.

## Customers, vehicles, sales and ownership

| Method | Path | Purpose |
|---|---|---|
| GET | /customers/{id}/vehicles | Current owners and registration |
| GET | /customers/{id}/purchases | Purchases without join duplication |
| GET | /customers/{id}/appointments | Appointment history |
| GET, POST | /vehicles/inventory | Read inventory / register a new inventory vehicle |
| GET, PUT | /vehicles/inventory/{VID} | Read / update unsold acquisition cost |
| GET, POST | /vehicles/customer-owned | Read / register a new vehicle and initial owners atomically |
| GET, PUT | /vehicles/customer-owned/{VID} | Read / update registration |
| GET | /vehicles/{VID}/service-history | Complete appointment/service history |
| GET | /vehicles/{VID}/owners | Current owner relationships for a vehicle |
| GET, POST | /sales | Purchase history / atomic sale |
| GET | /sales/{VID}/{PurchaseID} | One composite-key purchase |
| GET | /sales/{VID}/{PurchaseID}/buyers | Buyers of one purchase |
| GET | /ownership | Current ownership relationships |
| GET, DELETE | /ownership/{VID}/{CustomerID} | Read / remove a nonfinal owner |
| POST | /ownership/transfer | Replace current owner set; retained owners keep their StartDate |

Registration creates a new VEHICLE and subtype; explicit IDs are allowed but must be unused. A sale captures DealerCost from inventory and does not accept a client-supplied acquisition cost. Buyers become owners. A sale below cost is permitted. Purchase/buyer history has no ordinary editing/deletion API. Full ownership periods and buybacks cannot be represented by this schema.

To register an inventory car, send either an existing `TypeID` or a `VehicleType` object with the make (`Brand`), model, year, engine, and tire type. AutoCare reuses a matching type or creates it in the same transaction as the car.

```json
{"Color":"White","Mileage":100,"Interior":"Cloth","TypeID":1,"Cost":"15000.00"}
```

```json
{"Color":"White","Mileage":100,"Interior":"Cloth","Cost":"15000.00","VehicleType":{"Brand":"Honda","Model":"Civic","ModelYear":2026,"EngineType":"Hybrid","TireType":"215/50 R17"}}
```

POST `/vehicles/customer-owned` instead uses LicensePlate, State, Owners and StartDate:

```json
{"Color":"Blue","Mileage":2000,"Interior":"Leather","TypeID":1,"LicensePlate":"D04-MDL","State":"NJ","Owners":[1,2],"StartDate":"2026-12-09"}
```

POST `/sales`:

```json
{"VID":3,"Buyers":[1,2],"SaleDate":"2026-12-09","SoldPrice":"20000.00","LicensePlate":"D03-MDL","State":"NJ"}
```

Example response:

```json
{"data":{"VID":3,"PurchaseID":1,"SaleDate":"2026-12-09","SoldPrice":"20000.00","DealerCost":"18000.00"}}
```

POST `/ownership/transfer`:

```json
{"VID":1,"Owners":[2,3],"StartDate":"2026-12-09"}
```

## Packages and scheduling

| Method | Path | Purpose |
|---|---|---|
| GET, POST | /packages | Read / create with tasks atomically |
| GET, PUT | /packages/{PackageID} | Read / update unused definition |
| GET | /packages/{PackageID}/tasks | Tests/replacements, mandatory flags and package labor |
| GET, POST | /packages/{PackageID}/tests | List package tests or add TestID and IsMandatory |
| GET, POST | /packages/{PackageID}/replacements | List replacement tasks or add ReplacementID, LaborHours, LaborRate, IsMandatory |
| PUT, DELETE | /packages/{id}/tests/{TestID} | Modify flags / remove before booking, never final task |
| PUT, DELETE | /packages/{id}/replacements/{ReplacementID} | Modify package labor/flags / remove |
| GET, POST | /appointments | Read / book with additional tasks |
| GET, PUT | /appointments/{AppointmentID} | Read / reschedule while Scheduled |
| POST | /appointments/{id}/check-in | Set DropOffTime and enter CheckedIn |
| POST | /appointments/{id}/cancel | Scheduled -> Cancelled |
| GET, POST | /appointments/{id}/additional-tests | List additional tests or schedule TestID |
| GET, POST | /appointments/{id}/additional-replacements | List additional replacements or schedule ReplacementID |
| DELETE | /appointments/{id}/additional-tests/{TestID} | Remove unperformed task while active |
| DELETE | /appointments/{id}/additional-replacements/{ReplacementID} | Remove unperformed task while active |

POST `/packages`:

```json
{"PackageName":"Annual care","ServiceYear":1,"Description":"Inspection and oil change","Tests":[{"TestID":1,"IsMandatory":true}],"Replacements":[{"ReplacementID":1,"LaborHours":"0.50","LaborRate":"40.00","IsMandatory":true}]}
```

POST `/appointments`:

```json
{"CustomerID":1,"VID":1,"SlotID":2,"PackageID":1,"AdditionalTests":[2],"AdditionalReplacements":[2]}
```

BookingDate defaults to local today. Supply it explicitly for historical imports. New past slots require server-side ALLOW_HISTORICAL_BOOKINGS. Slot capacity is unlimited unless configured; multiple vehicles may share a slot. Same-vehicle time intervals must not overlap. Additional tasks must not already belong to the package. PackageID is required. PUT accepts CustomerID, VID, SlotID, PackageID and BookingDate; clients change status through workflow endpoints.

## Service execution

1. POST `/appointments/{id}/check-in` with `{}` or `{"DropOffTime":"2026-12-09T09:00:00"}`.
2. POST `/services/{id}/start` with `{}` or `{"ServiceNotes":"Customer reports brake noise"}`.
3. POST `/services/{id}/tests` and `/services/{id}/replacements` with actual work.
4. GET `/services/{id}` to inspect all work, required failure replacements, parts and costs.
5. POST `/services/{id}/complete` with `{}` (current pickup time) or explicit PickUpTime and optional ServiceNotes.

POST `/services/{id}/tests`:

```json
{"TestID":1,"ActualLaborHours":"0.50","ActualLaborRate":"40.00","DiagnosticResults":"Failed","Notes":"Front pads worn"}
```

DiagnosticResults must be Pending, Passed or Failed; Pending blocks completion. The response includes Performed and a deduplicated RequiredReplacements array with IsPerformed. Failed-test requirements outside the package are additionally scheduled automatically, never marked performed. Passed tests do not create requirements. Correcting a failed result does not silently remove scheduled work; remove any no-longer-needed, unperformed additional tasks explicitly.

POST `/services/{id}/replacements`:

```json
{"ReplacementID":2,"ActualLaborHours":"1.00","ActualLaborRate":"40.00"}
```

IsAdditional is derived from package membership and cannot be supplied by the client. Optional package tasks, scheduled tasks and failure-required replacements are authorized. Other unplanned work requires server-side ALLOW_UNPLANNED_TASKS. All required parts must be explicitly compatible with the vehicle type; replacements without parts are rejected.

GET `/services/{id}/tests` and GET `/services/{id}/replacements` list performed work. GET `/services/{id}` includes task names, notes, associated parts, costs, appointment status and outstanding replacement requirements.

PUT `/services/{id}/tests/{TestID}` or `/replacements/{ReplacementID}` edits actual values while InProgress. DELETE removes performed work while InProgress; completion requirements are checked again. PUT `/services/{id}` changes ServiceNotes while InProgress. Completed services cannot be changed. GIVEN_SERVICE has no standalone creation endpoint: starting service creates it with the status transition in one transaction.

Completion requires a given service, at least one performed task, nonpending diagnostics, every mandatory package task, every scheduled additional task, every failed-test replacement, and valid drop-off/pick-up timestamps. Failure rolls back all changes, including optional notes and pickup time.

## Compatibility and reports

GET `/parts/{PartID}/compatible-vehicles` lists compatible VEHICLE_TYPE definitions. GET `/vehicle-types/{TypeID}/compatible-parts` lists compatible parts. POST `/part-compatibility` creates a PartID/TypeID pair; DELETE removes it only before consumption. POST `/failure-requirements` creates TestID/ReplacementID pairs before a test is performed.

To create a replacement job with its parts and vehicle compatibility in one request, send `Parts` and `CompatibleTypeIDs` to `POST /replacements`. Each part lists its name, quantity, unit cost (`UnitPrice`), and customer price per unit (`PriceCharged`). The specified vehicle types apply to every part in the job.

```json
{"ReplacementName":"Cabin filter replacement","LaborTime":"0.50","LaborRate":"40.00","Parts":[{"PartName":"Cabin air filter","Quantity":1,"UnitPrice":"12.00","PriceCharged":"20.00"}],"CompatibleTypeIDs":[1]}
```

The [report mapping](reports.md) lists all 22 required outputs. Report names include customer-spending, sale-profits, dealership-profit, service-costs, appointment-durations, failed-tests, vehicle-counts, inventory, slot-availability and upcoming-appointments. All are GET `/reports/{name}`. The public GET `/health` checks MySQL availability and returns an operational status.
