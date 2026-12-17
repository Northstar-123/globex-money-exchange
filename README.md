# GlobeX money-transfer tracking demo

This assignment/demo starter has two portals:
- Customer tracking: `http://localhost:3000/`
- Admin portal: `http://localhost:3000/admin`

Admin API routes require a server-side authenticated session. The customer page cannot access admin management endpoints.

## Run locally
1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env`.
3. Set a long random `SESSION_SECRET`, plus a private `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
4. Run `npm install`, then `npm start`.
5. Open the customer or admin URL above.

The first startup creates the admin account from the environment variables. Changing `.env` later does not automatically change an already-created admin password. For this demo, deleting `globex.sqlite` and restarting recreates the initial admin account, but also deletes all transfer data.

## Create a transfer and print a receipt
Sign in to `/admin`. The transfer form collects the MTCN, date/time, sender and receiver details, transfer amount, fee, currencies, and exchange rate. Agent ID, payout option, payout location, test question, and answer are fixed to the requested GlobeX assignment values.

Total is calculated as amount sent + transfer fee. Receiver amount is calculated as amount sent × exchange rate. After saving, a GlobeX-branded sample receipt preview opens. Use **Print / Save PDF** and choose **Save as PDF** in the browser's print dialog. Previously saved receipts can be reopened using **View slip** in the transfers table.

The receipt is deliberately GlobeX-branded and visibly marked **SAMPLE · NOT VALID FOR PAYMENT**. It does not copy Western Union's identity and is not a payment instrument or proof of a real transfer.

## Important
This is a classroom prototype, not a licensed remittance service. It is not connected to banks, payment rails, identity verification, or real money-transfer networks. Use fictional sample data only. Before any real deployment, obtain legal/compliance review and add HTTPS, a managed persistent database and backups, CSRF protection, MFA, password reset/account lifecycle controls, audit logging, privacy/retention controls, monitoring, and deployment hardening. Review carefully whether customer lookup should reveal any transfer information based only on MTCN and sender first name.
