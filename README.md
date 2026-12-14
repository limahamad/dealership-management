# Dealership project

See the [AutoCare User Manual](USER_MANUAL.md) for sales, bookings, work orders, billing, and reports.

| Folder | What |
|---|---|
| [backend](backend/README.md) | Flask API and MySQL database: customers, inventory, sales, service appointments |
| [frontend](frontend/README.md) | React screens for sales, the service desk, technicians and the manager |

## Run it on your computer

You need Python 3.10+, Node 22+ and MySQL 8.0.16+.

**1. Backend, first time only.** Follow [backend/README.md](backend/README.md) to create the `dealership` database, then in `backend/.env` set the database password, an `API_KEY` of your choice, and these values:

```
DB_POOL_SIZE=20
BUSINESS_TIMEZONE=America/New_York
SLOT_CAPACITY=1
```

`DB_POOL_SIZE` matters because a page loads several lists at once. `SLOT_CAPACITY=1` means one car per time slot. Set it back to 0 when running the backend tests, which expect the default.

**2. Start the backend** (port 5001, because macOS uses 5000 for AirPlay):

```bash
cd backend
python -m flask --app app run --port 5001
```

**3. Start the frontend** in a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the address it prints. The frontend reads `API_KEY` from `backend/.env` and adds it on the server side, so there is nothing else to set. Restart it after changing that file.

## Login (optional)

The app opens without a login by default. To ask for one, set both of these in `backend/.env` and restart the frontend:

```
DEALERSHIP_WEB_USERNAME=
DEALERSHIP_WEB_PASSWORD=
SECRET_KEY=
```

`SECRET_KEY` can be any long random text. It keeps people signed in when the frontend restarts. Leave the username and password empty to turn the login off.

This is one shared account. The "Working as" menu still chooses the role, and it does not limit what someone can open.
