# Verification record

The mandatory authentication change passed **71 tests on MySQL 8.0.46** in 124.99 seconds. Additional smoke checks verified that anonymous API requests stop before opening a database connection, authenticated reads work, and the public health probe returns status only. The prototype smoke test used a temporary SQLite database to verify browser sign-in, rejection of form submissions without a valid token, and authenticated reads and writes.

The frontend API and cleanup changes passed **71 tests on MySQL 8.0.46** in 124.11 seconds. The added tests cover scoped relationship reads, quoted input, sorting and pagination, inclusive date filters, and profit aggregation over a date range. Separate smoke checks covered all nine paginated reports, the SQLite prototype using a temporary database, and the generated OpenAPI inventory. All existing route and method pairs were preserved.

Executed on 2026-12-09 with Python 3.10.0, Flask 3.1.3, mysql-connector-python 9.7.0, pytest 8.4.2 and **MySQL Community Server 8.0.46** on Windows. MySQL ran in a separate local data directory on port 33308; the installed MySQL service and existing project database were not modified.

* Integration suite: **68 passed in 109.05 seconds**, no skips. Tests used real InnoDB tables, triggers, stored procedures and views; no SQLite or database mocks.
* Schema/seed checks: exactly 23 base tables, all populated; exactly 30 foreign keys; assertion procedure passed.
* Concurrency: independent connections competed to sell the same inventory vehicle and to book overlapping slots for the same vehicle. Each scenario committed once and rejected the competing request.
* Rollback: injected a MySQL trigger failure after inventory deletion during sale; inventory was restored and no subtype/purchase partial state remained. Ownerless registrations and buyerless purchases rolled back at commit validation.
* Service workflows: mandatory tasks, additional tasks, failed-test replacements, pending diagnostics, cancellation guards, history freezes, compatibility checks and valid completion were exercised.
* Financial fixture: test labor 30.0000 + replacement labor 60.0000 + parts 118.00 = 208.0000; sale profit 7000.00; joint-buyer purchase spending aggregates to 48000.00 without multiplication by buyer count.
* Runtime permissions smoke: a temporary dedicated account with SELECT/INSERT/UPDATE/DELETE and EXECUTE on the two application procedures read all 23 entity collections and 10 reports, registered a customer and sold an inventory vehicle. It had no DDL privileges; CREATE TABLE was rejected. The temporary account was removed afterward.
* Shared API-key enforcement and database health succeeded. Generated OpenAPI contains 94 unique operations and 23 entity schemas. The matrix contains all 152 source business rules. Python compilation succeeded.
* The documented `python -m flask --app app init-db --seed` command succeeded against a fresh database. The disposable MySQL instance was shut down after verification; runtime `.env` credentials were not created or changed. Automatic approval review blocked deletion of `.mysql-test/`, so this ignored temporary data directory remains.

These results validate the supplied sample scenarios and implemented operational policies. They do not resolve the missing ER diagram, historical ownership/invoice limitations, external authentication integration, or production load/capacity planning. See design.md and security.md for those explicit boundaries.
