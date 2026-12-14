# AutoCare User Manual

AutoCare helps dealership staff find customers, sell vehicles, book service visits, record work, print bills, and review business reports.

## Get started

1. Open the AutoCare address provided by your team. For a local installation, the default address is [http://127.0.0.1:5173](http://127.0.0.1:5173) while the app is running. Follow the [project setup guide](README.md) if you need to start it yourself.
2. If **Sign in** appears, enter the website username and password provided by your administrator. If sign-in is disabled for your local setup, the app opens on the **Dashboard**.
3. Choose your role from **Working as** at the top of the page. On a narrow screen, click **Menu** to see the navigation. Click the **AutoCare** logo to return to the Dashboard.

| Role | Where to go | Common tasks |
|---|---|---|
| Sales | **Customers**, **Inventory**, **New sale**, **Sales history** | Register buyers, check stock, record a sale, and print a bill of sale. |
| Service desk | **Customers**, **Appointments**, **Book appointment** | Register a car, book a visit, check the car in, and print the service summary at pickup. |
| Technician | **Work orders**, **Service packages** | Review planned work, record diagnostics and repairs, and save service notes. |
| Manager | **Sales statistics**, **Customer report**, **Service durations** | Review sales, customer activity, and service times. The Manager menu also includes sales and service screens. |

**Working as** changes the navigation for your job. Everyone who can open the app has the same access, regardless of the selected role. When signed in, use **Sign out** at the bottom of the page to end your session.

## Find or add a customer

1. Open **Customers**. Search by name, phone, or email before creating a new record.
2. Click a customer's name to see their contact details, cars, purchases, and service visits. Open a bill or visit from the corresponding table. **Book service** and **Sell a car** start those workflows with the customer selected.
3. For a new customer, click **New customer**. Enter their first name, last name, phone, email, and address, then click **Save customer**. The same form is available from the customer picker when selling a car or booking service.

## Add a car to inventory

1. Under **Sales** or **Manager**, open **Inventory** and click **Add car**.
2. Type the make, model, and year. AutoCare fills in the engine and tire type when those details identify one known vehicle type. For a new type, enter both details yourself.
3. Enter the color, interior, mileage in miles, and dealer cost in USD. Click **Add car**. The car appears in inventory and is available to select for a sale.

## Sell a vehicle and print the bill of sale

1. Under **Sales** or **Manager**, open **Inventory**. Filter by brand, model, or year. Click **Sell** on a vehicle to start with that car selected, or open **New sale** to choose a car during the sale.
2. On **Buyer**, search for and select the buyer. For a joint purchase, select **Add a co-buyer** and choose a different customer. Both names appear on the bill. Click **Continue**.
3. On **Vehicle**, select the car from inventory and click **Continue**. On **Sale details**, enter the sale date, sold price in USD, license plate, and two-letter registration state such as `NJ`.
4. On **Review and confirm**, check the buyer, vehicle, and sale details. Use **Edit** to correct anything before clicking **Record sale**. The sold car leaves inventory and the bill of sale opens.
5. Click **Print**. Use your browser's print dialog to print a copy or save it as a PDF. To reprint later, open **Sales history** and select the bill number.

## Book a service appointment

Open **Book appointment** under **Service desk** or **Manager**. You can also start from **Book service** on a customer's page. The booking wizard has five steps.

1. **Choose customer.** Find and select the car owner. Use **New customer** if they are new to AutoCare.
2. **Choose vehicle.** Select the car from the customer's list. If it isn't on file, click **Add a car not bought here**. Select its make, model, and year, then enter the plate, two-letter state, color, interior, and mileage. Click **Add car**. A customer can have a vehicle serviced even if they bought it elsewhere.
3. **Pick a time.** Choose a date and an available slot. The slot shows the scheduled drop-off and estimated service time. If that day has no open slots, try another date or choose one of the next available times shown below the date picker.
4. **Choose service.** Select **one** service package. AutoCare may suggest one based on the car's age. Review the included tests and replacement jobs, then use **Extra services** to add any other tests or compatible replacements requested at booking.
5. **Review and book.** Confirm the customer, vehicle, time, package, and extras. Click **Book appointment**. AutoCare opens the new appointment with its appointment number.

To find an appointment later, open **Appointments**, choose **One day** or **All dates**, and use the **Any status** menu to narrow the list. Click the appointment number to open it. A scheduled appointment can be cancelled with **Cancel → Cancel appointment**, which frees the time slot. Cancellation cannot be undone.

## Check the car in

1. Open **Appointments** and find the scheduled visit. Verify the customer and plate before selecting **Check in**.
2. Confirm the actual **Drop-off time**, which defaults to the current time, then click **Check in** in the dialog.
3. The car appears in **Work orders**. The technician can also open it from **Open work order** on the appointment.

## Record diagnostics, parts, and labor

Choose **Technician** in **Working as**, open **Work orders**, and click **Open** next to the car. The work order shows the selected package, car details, planned tests and replacements, and charges recorded so far.

1. In **Step 1: Tests**, choose **Pass**, **Pending**, or **Fail** for each test you perform. Enter the actual **Hours**, **Rate $/h**, and any diagnostic **Notes**, then click **Save**. Use **Update** to correct a saved test. A **Pending** result must be resolved before checkout.
2. A saved **Fail** result can add a required repair to **Step 2: Replacements**. AutoCare identifies the failed test that led to the repair. To add other work, choose a job under **Add other work** and click **Add**. Use **Add another test** the same way in the Tests section.
3. For a replacement, check **Parts for this car** to see the parts and quantities associated with that job. Verify the actual labor hours and rate, then click **Mark done** after completing the work. If the parts are incompatible, AutoCare blocks recording the job. **Undo** removes a recorded replacement while the visit is open. **Remove** takes an unperformed extra off the plan when that option is available.
4. In **Step 3: Service notes**, describe what you found and what you did. Click **Save notes**. These notes appear on the customer's printed summary. Review **Charges so far** to confirm the work you've recorded.

The first save of a test, replacement, or service note starts service after check-in. Adding a job to the plan leaves it outstanding until staff record it as done. AutoCare uses the part quantities and prices defined for the replacement job. Customer approval for repairs is handled outside AutoCare. If a customer declines a repair that the system requires, the unfinished repair still blocks checkout.

## Check the car out and print the service bill

1. Open the appointment from **Appointments**. When it shows **Ready for pickup**, click **Check out**.
2. If **Check out** is missing, open the work order and review **Left to do before pickup**. Record at least one performed test or replacement, resolve pending results, and finish all mandatory, scheduled extra, and failed-test work. Staff can remove an unneeded, unperformed extra when the work order allows it.
3. Confirm the actual **Pick-up time**, then click **Check out and print summary**. AutoCare records pickup and opens **Service summary**.
4. Review the results, labor hours and rates, replacement jobs, part quantities and charges, and **Total due**. The summary lists package work and additional work in separate sections. Click **Print summary** to print or save a PDF through the browser.

Before pickup, the summary opened from a work order is marked **Draft**. To reprint the completed bill, open the **Picked up** appointment and click **Service summary**. Completed visits are locked for editing.

## Review service packages and reports

Open **Service packages** to review maintenance packages by vehicle age, their tests and replacement jobs, and estimated labor. **All tests** and **All replacements and parts** show the catalog definitions used in work orders.

As **Manager**, click **Add test** in **All tests** to enter a test name, estimated labor hours, and labor rate. In **All replacements and parts**, click **Add replacement**. Enter the job name and labor estimates, then add its parts, quantities, unit costs, and customer prices. Select the vehicle types that fit every part in the job and click **Save replacement**. These catalog entries become available when building a service package.

As **Manager**, click **Add package** on the **Service packages** page. Enter the package name and vehicle age in years, plus a description if needed. Select at least one test or replacement job. Uncheck **Required** for optional work and adjust the labor hours and rate for selected replacements. Click **Save package** to make it available when booking service.

Choose **Manager** to see the three reports:

| Report | How to use it |
|---|---|
| **Sales statistics** | Enter **Begin date** and **End date** and click **Run report**. Use **Sales over time** to switch between profit, revenue, and cars sold. Compare gains and losses in **Profit by car type**, then use the table for all vehicle types and their averages. |
| **Customer report** | Search by name, phone, or email. Review contact details, last purchase, vehicles bought, purchase spending, profit, and last appointment booked. Click **Download CSV** to save the report. Joint purchases split spending and profit equally among buyers for reporting. |
| **Service durations** | Review completed visits. Compare the estimated time to the actual duration from drop-off to pickup. Click the appointment number to open its details. |

## Troubleshooting

| What you see | What to do |
|---|---|
| **The site won’t open** | Confirm the frontend and backend are running. For a local setup, use the address printed by the frontend. The GitHub repository contains the project files. |
| **A menu item is missing** | Switch to the matching role in **Working as**. On a narrow screen, open **Menu**. |
| **No cars are listed for a customer** | In **Book appointment → Choose vehicle**, use **Add a car not bought here** to register their car. |
| **An appointment isn’t in Work orders** | Confirm the service desk checked the car in and that it has not already been picked up or cancelled. |
| **A replacement can’t be marked done** | Review **Parts for this car** for a compatibility message. Use a job whose parts fit the selected car. |
| **A bill shows the wrong amount** | Before checkout, review the actual labor hours and rates, then verify which replacements are marked done. The draft summary updates as work is recorded. |
