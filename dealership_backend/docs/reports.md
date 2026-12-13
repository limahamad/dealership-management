# Required SQL reports

All endpoints are prefixed `/api`. Monetary totals are decimal strings. Independent M:N branches aggregate separately before joining. `customer-spending` includes completed services only and uses equal joint-buyer shares; it does not measure actual individual payments. In-progress service costs are available in `service-costs` as estimates based on recorded work.

| # | Requirement | Endpoint | SQL location |
|---|---|---|---|
| 1 | Vehicles owned by customer | GET /customers/{id}/vehicles | services/customer_service.py |
| 2 | Purchases by customer | GET /customers/{id}/purchases | services/customer_service.py |
| 3 | Customer spending | GET /reports/customer-spending | database/views.sql: customer_spending |
| 4 | Profit per sale | GET /reports/sale-profits | database/views.sql: sale_profit |
| 5 | Total sale profit | GET /reports/dealership-profit | services/report_service.py |
| 6 | Current inventory | GET /reports/inventory | services/report_service.py |
| 7 | Vehicle service history | GET /vehicles/{vid}/service-history | services/vehicle_service.py |
| 8 | Customer appointment history | GET /customers/{id}/appointments | services/customer_service.py |
| 9 | Appointment duration | GET /reports/appointment-durations | database/views.sql: appointment_durations |
| 10 | Performed tests | GET /services/{id} (Tests) | services/maintenance_service.py |
| 11 | Performed replacements | GET /services/{id} (Replacements) | services/maintenance_service.py |
| 12 | Associated parts | GET /services/{id} (Parts) | services/maintenance_service.py |
| 13 | Labor cost | GET /reports/service-costs (LaborCost) | database/views.sql: service_costs |
| 14 | Parts cost | GET /reports/service-costs (PartsCost) | database/views.sql: service_costs |
| 15 | Total service cost | GET /reports/service-costs (TotalServiceCost) | database/views.sql: service_costs |
| 16 | Package tasks | GET /packages/{id}/tasks | services/package_service.py |
| 17 | Mandatory/optional tasks | GET /packages/{id}/tasks (IsMandatory) | services/package_service.py |
| 18 | Failed tests and required replacements | GET /reports/failed-tests; GET /services/{id} (RequiredReplacements) | views.sql; procedures.sql |
| 19 | Compatible parts | GET /vehicle-types/{id}/compatible-parts | routes/parts.py |
| 20 | Upcoming/availability | GET /reports/upcoming-appointments; GET /reports/slot-availability | services/report_service.py |
| 21 | Additional scheduled/performed work | GET /services/{id}; GET /records/PERFORMS_TEST?IsAdditional=1 | maintenance_service.py; catalog_service.py |
| 22 | Vehicles per customer | GET /reports/vehicle-counts | database/views.sql: customer_vehicle_counts |

Collection reports support `limit`, `offset`, `sort_by` and `order`. The API reference lists which reports support inclusive date ranges and which date each one uses. The dealership profit summary aggregates every matching sale independently of pagination. Use `/records/{TABLE}?Column=value` for exact relationship filtering. Service costs appear once a GIVEN_SERVICE record exists, and appointment duration is NULL until both timestamps are available. Failed-test report rows preserve the originating TestID. The service's RequiredReplacements list deduplicates replacements across failed tests.
