# GlobeX money-transfer tracking prototype

This version uses PostgreSQL for transfer records, administrator accounts, and session storage.

## Run locally

1. Install Node.js 20 or newer.
2. Create a PostgreSQL database.
3. Copy `.env.example` to `.env` and set `DATABASE_URL`, `SESSION_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`.
4. Run `npm install` and `npm start`.
5. Open `http://localhost:3000` for customer tracking and `http://localhost:3000/admin` for the administrator portal.

The server creates the required tables on first startup and safely adds sender/receiver country columns to an existing GlobeX database. The admin form requires both Sender Country and Receiver Country, and the customer result displays both countries. The receiver country is also used as the destination country for older tracking views. The initial administrator account is created from `ADMIN_EMAIL` and `ADMIN_PASSWORD` only if that email does not already exist. Changing those environment values later does not reset an existing account's password.

## Deploy on Render

- Runtime: Node
- Build command: `npm install`
- Start command: `npm start`
- Add `DATABASE_URL` using the PostgreSQL database's **internal** connection URL in the same Render region.
- Add `SESSION_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` as private environment variables in the web service.
- Set `NODE_ENV` to `production`.

Do not commit `.env` or paste database credentials into chat. Use Render's private environment-variable fields. A free Render PostgreSQL database has an expiry/retention limit; check the plan details and arrange a paid database and backups before depending on it.

## Important limitations

This is a classroom/demo prototype, not a licensed remittance service. It is not connected to banks, payment rails, identity verification, or real money-transfer networks. Use fictional data only. Before any real deployment, obtain legal/compliance review and implement a security review, CSRF protection, MFA, password reset/account lifecycle controls, audit logging, privacy/retention controls, monitoring, and operational backups. Customer lookup based only on MTCN and sender first name may expose private transfer information and should not be used for real customers without stronger verification.

The receipt generator is clearly marked as a sample and not valid for payment. Do not present it as proof of a real transfer unless it reflects a genuine, completed transaction and has been reviewed for applicable requirements.
