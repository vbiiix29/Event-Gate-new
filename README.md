# Event Gate — Frontend Demo

A clean React + Vite frontend for an event booking website with a customer booking flow, booking status screen, and demo admin dashboard.

## Requirements
- Node.js 20.19+ or 22.12+
- npm

## Run locally
1. Extract the project folder.
2. Open a terminal in the `event-gate` folder.
3. Run `npm install`.
4. Run `npm run dev`.
5. Open the local URL printed by Vite (usually http://localhost:5173).

## Build
Run `npm run build`. The production files will be generated in `dist/`.

## Configure event branding
Edit `src/data/event.js`. Update the brand name, event name, date, time, venue, city, support phone, and ticket packages.

## Demo limitations
- There is no backend, database, authentication, payment gateway, or persistent storage.
- Bookings exist only in React memory and are cleared on page refresh.
- The admin page is intentionally not protected. It is a visual/demo interface, not a real admin system.
- The payment screenshot is only previewed in the browser. It is not uploaded.
- Admin approve/reject actions only change local demo state. They do not verify or move money.
- The UPI QR area is a placeholder. Add a payment QR image only when you are ready to integrate a real payment workflow.

Do not use this frontend-only demo to collect real customer information or payments.
