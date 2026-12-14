# Car Dealership Management Backend

This JSON REST backend uses Python 3.10+, Flask and **MySQL 8.0.16+** (InnoDB).

The implementation preserves the supplied 23 tables, column names, composite keys and 30 foreign keys. Read [the design analysis](docs/design.md) for assumptions and schema limitations before adapting operational policies. No ER image was provided; total subtype participation was not assumed.

## Install and initialize

From this directory, in PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Create an **empty** database with a MySQL administrator:

```sql
CREATE DATABASE dealership CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
```

Edit `.env` with the database administrator/migration account temporarily, then install the schema:

```powershell
python -m flask --app app init-db --seed
```

Initialization refuses a nonempty database and never drops existing data. MySQL DDL is not transactional: if installation fails, inspect the error and use a new empty database or explicitly clean up the failed installation. Run schema installation with a migration account, then change `.env` to a dedicated runtime account. The server does not run DDL at startup.

To install with the MySQL command-line client's `SOURCE` command, select the target database and run `schema.sql`, `procedures.sql`, `triggers.sql`, `views.sql`, and optionally `seed.sql` in that order. `schema.sql` includes the row checks. All scripts are in `database/`. Source `permissions.sql` separately as an administrator to create the roles described in [database access](docs/security.md).

Set a private `API_KEY` in `.env` before starting `python app.py`. The development server listens on loopback. From a local API client, send that key as the `X-API-Key` header. In a PowerShell session where `API_KEY` is set in the environment, run:

```powershell
Invoke-RestMethod http://127.0.0.1:5000/health
Invoke-RestMethod http://127.0.0.1:5000/api/customers -Headers @{'X-API-Key' = $env:API_KEY}
```

For network deployment, use a production WSGI server and TLS. A browser frontend should use an authenticated application server that forwards permitted requests and adds the API key server-side. The shared key grants the same access to every holder. Individual users and roles belong in the application server or identity gateway.

## Configuration

| Setting | Default | Meaning |
|---|---|---|
| DB_HOST / DB_PORT | 127.0.0.1 / 3306 | MySQL address |
| DB_NAME / DB_USER / DB_PASSWORD | dealership / dealership_app / empty | Set credentials in `.env` |
| DB_POOL_SIZE | 5 | Per-process connection pool |
| BUSINESS_TIMEZONE | America/New_York | Local scheduling dates and timestamps |
| SLOT_CAPACITY | 0 | 0 = unlimited; positive value = active bookings per slot |
| BOOKING_REQUIRES_OWNER | false | Require the booking customer to be a current owner |
| ALLOW_HISTORICAL_BOOKINGS | false | Permit new bookings in past slots for controlled imports |
| ALLOW_UNPLANNED_TASKS | false | Permit performed tasks outside package, schedule or failed-test requirements |
| API_KEY | empty | Required shared backend access key. An empty setting blocks protected requests. |

Prices and fractional hours use DECIMAL(12,2). JSON decimals are **strings** so clients can retain exact decimal values. Dates use ISO `YYYY-MM-DD`, times use `HH:MM:SS`, and drop-off and pick-up use local ISO DATETIME without offsets. Catalog lists support exact column filters and `search`. Collection and report lists support sorting and pagination with a default of 100 and maximum of 500 rows per page. See the [API reference](docs/api.md) for date filters and page metadata.

## Workflows and documentation

* [API reference and example requests](docs/api.md), [OpenAPI 3.1](docs/openapi.json), and [executable HTTP examples](api.http).
* [Design, participation, policy assumptions and normalization](docs/design.md).
* [BR01–BR152 enforcement matrix](docs/business_rules.md).
* [All trigger conditions, messages and examples](docs/triggers.md).
* [All 30 FK actions and justifications](docs/foreign_keys.md).
* [All 22 required reports mapped to endpoints](docs/reports.md).
* [Permissions, transaction boundaries and limitations](docs/security.md).

Sales lock the vehicle and inventory, validate buyers, capture acquisition cost, switch subtype, and create purchase, buyer and owner records in one transaction. Ownership transfer adds replacement owners before removing old ones. Bookings lock scheduling rows before checking same-vehicle interval overlaps and configured slot capacity. Completion is guarded by MySQL triggers, including required package tasks, unresolved failed-test replacements and pending diagnostics.

SQL assertions run before committing every application write. A package is created with tasks in one call; a customer-owned vehicle is created with owners in one call. Generic read access covers every table at `/api/records/{TABLE}`. Generic writes are exposed only for appropriate catalogs; purchases, services and other dependent records use dedicated workflows. No arbitrary SQL endpoint is provided.

## Test against real MySQL

Create a **dedicated disposable database** ending in `_test`. Grant its test user DDL, DML, TRIGGER, routine and view privileges on that database only. Tests reset its tables for each case. Do not point tests at a database you want to keep.

After creating the dedicated account with your own password, grant it access to the test database.

```sql
CREATE DATABASE dealership_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
GRANT ALL PRIVILEGES ON dealership_test.* TO 'dealership_test'@'localhost';
```

```powershell
$env:TEST_DB_NAME='dealership_test'
$env:TEST_DB_HOST='127.0.0.1'
$env:TEST_DB_PORT='3306'
$env:TEST_DB_USER='dealership_test'
$env:TEST_DB_PASSWORD='your-local-test-password'
python -m pytest -q
```

If TEST_DB_NAME is absent, integration tests are explicitly skipped. When configured, connection or initialization failures fail the tests. There is no substitution of SQLite or mocks. Concurrent transaction tests use independent Flask clients and separate pooled MySQL connections. See [verification](docs/verification.md) for the actual recorded run, separate from these instructions.

`tools/generate_sql.py` reproduces the schema, triggers and their references from the static catalog. The repository binds values as SQL parameters and validates table names, columns and composite keys against that catalog.
