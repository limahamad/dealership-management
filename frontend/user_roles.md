# Who uses the app, and what they need

There are four kinds of users. Nobody logs in: you pick your job on the home page (or in the sidebar) and the
menu changes to match. It only tidies the menu. It isn't security, so any page still opens from its link.

The codes in brackets point to the full requirements in [requirements.md](requirements.md).

## Sales

Sells cars and looks after buyers.

**Needs to:**
- Find a customer, or add a new one (S2)
- See which cars are on the lot
- Record a sale with the price and date, including a co-buyer if there is one (S1, S3)
- Print a bill for the customer (S4)

**Views:** Inventory, New sale, Sale bill, Sales history, Customers

## Service desk

The front counter. Deals with the customer before and after the repair.

**Needs to:**
- Book a car in for a date and time, even if we didn't sell it (V1, V2)
- Tell the customer roughly how long it will take (V3)
- Suggest the right maintenance package for the car's age (V4)
- Check the car in at drop-off and out at pick-up (V7)
- Print a detailed bill (V9)

**Views:** Appointments, Book appointment, Appointment details, Service bill, Customers

## Technician

Works on the car and writes down what was done.

**Needs to:**
- See which cars are in the shop
- See the tests, parts and labor time in the car's package (V5)
- Record each test as Pass, Pending or Fail
- Add extra work when a test fails (V6)
- Record the parts and hours used, so the bill is right (V8)

**Views:** Work orders, Work order, Service packages

## Manager

Wants to know how the business is doing. Can also see everything the other three can.

**Needs to:**
- See cars sold and profit for each make, model and year between two dates (T1, T2)
- See who bought, how recently, how much they spent, and how to contact them (A1 to A5, A7)
- See how long each service visit took (A6)

**Views:** Sales statistics, Customer report, Service durations

## How it fits together

**Selling a car:** Sales picks the buyer, picks the car, enters the price, and prints the bill.

**Servicing a car:** the service desk books it and checks it in, the technician does the work, then the service desk
checks it out and prints the bill.

The manager's reports are built from those sales and service visits, so there is nothing extra to type in.
