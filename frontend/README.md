# Dealership front end (React + Tailwind)

Setup is in the [main README](../README.md). The four user roles are in [user_roles.md](user_roles.md).

```bash
npm run dev        # development server
npm run typecheck  # TypeScript check (strict)
npm run build      # typecheck + production build
npm run preview    # serve the production build
```

## How it talks to the backend

Screen → `src/api/index.ts` → `src/api/backend.ts` → `src/api/http.ts` → `/api` → Flask

- `vite.config.ts` forwards `/api` to `http://127.0.0.1:5001` and adds the API key from `backend/.env`. Set `BACKEND_URL` there to use another address.
- `server/login.ts` is the optional login. It runs in the same web server, checks the username and password from `backend/.env`, and refuses `/api` requests until someone signs in.
- `backend.ts` turns what a screen needs into backend requests and joins the rows. If an endpoint changes, this is the only file to update.
- **Ready for pickup** is not a database status. The app shows it when a car is `InProgress` and every rule for completion is met. Checking the car out sends the pick-up time and sets `Completed`.
- **Added work** is `IsAdditional = 1`. If a failed test in the same visit requires the replacement (`FAILURE_REQUIRES`), the app names that test as the reason.

## Layout

| Path | What |
|---|---|
| `src/api/` | Connection to the backend and the types the screens use |
| `src/components/ui.tsx` | Component kit: Container, Table, Button, FormField, Modal, StatusIndicator… |
| `src/components/Plate.tsx` | The licence plate shown wherever a car is named |
| `src/components/Layout.tsx` | Masthead with role switcher and navigation, flash messages |
| `src/tokens.css`, `src/base.css` | Colors, fonts, sizes and base element styles |
| `src/pages/` | One file per screen |
