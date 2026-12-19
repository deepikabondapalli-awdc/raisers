# PhishDesk – Aditya Campus Shield Setup Guide

Multi-campus phishing reporting, preliminary URL/message inspection, threat review, and verified scam alert platform built for participating **Aditya Degree Colleges across Andhra Pradesh and Telangana**.

## 1. Prerequisites
- **Node.js 22.14+** (uses built-in `node:sqlite` for zero-dependency relational persistence).
- Optional: PostgreSQL if migrating using `database/schema.sql`.

## 2. Install & Run
```bash
npm install
npm run dev
```
The full-stack Express + Vite server listens on `http://localhost:3000`.

For production builds:
```bash
npm run build
npm start
```

## 3. Environment Variables
Copy `.env.example` to `.env` if you want to override defaults:
- `PHISHDESK_DB_PATH` — path to the SQLite database file (default: `./data/phishdesk.sqlite`).
- `PHISHDESK_UPLOAD_DIR` — private directory outside web root for evidence files (default: `./data/uploads`).
- `ADMIN_BOOTSTRAP_EMAIL` — optional initial administrator email.
- `ADMIN_BOOTSTRAP_PASSWORD` — optional initial administrator password (min 10 chars).
- `ADMIN_BOOTSTRAP_NAME` — optional initial administrator display name.

## 4. First-Run Administrator Setup
No campus names, branch lists, alerts, or admin passwords are pre-invented or hardcoded.
1. Open the app for the first time.
2. If `ADMIN_BOOTSTRAP_PASSWORD` is unset, use the one-time **Set up administrator account** form on the login screen to claim the initial Admin account. Once claimed, that setup form locks permanently.
3. Sign in as Admin and open the **Admin Console** to configure:
   - **Campuses**: Add participating Aditya Degree College campuses under **Andhra Pradesh** or **Telangana**.
   - **Branches**: Add your official degree branches and durations.
   - **Access & Verification**: Add approved college email domains and/or upload approved Student IDs, and select verification mode (`email_domain`, `student_id`, or `either`).
   - **Accounts**: Provision authorised **Reviewer** and additional **Admin** accounts.

## 5. Key Security Protections
- **Password Storage**: Per-user random 16-byte salt with `crypto.scrypt` and constant-time `timingSafeEqual` verification.
- **Sessions**: Opaque 256-bit random tokens stored hashed (`SHA-256`) in SQLite and held strictly in client memory via `Authorization: Bearer` headers (never saved to `localStorage`).
- **Role-Based Access Control**: Enforced server-side across `student`, `reviewer`, and `admin` endpoints.
- **Privacy by Design**: Community URL clusters aggregate counts only and never expose student names, emails, or student IDs.
- **No Unverified Alerts**: Only authorised reviewers/admins can publish to the Campus Alert Board, and only after marking a report `Confirmed Scam`.
- **Safe Link Handling**: The Smart Phishing Scanner performs local pattern and URL-structure analysis only. It never fetches, opens, or renders submitted links as clickable anchors.
- **Safe Evidence Uploads**: Validates PNG, JPEG, WEBP, PDF, and plain-text files using magic bytes (max 2 MB), saves outside the web root with random UUID filenames, and serves downloads exclusively to authorised users with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
- **Audit Trail**: Sensitive configuration changes, account management, report submissions, reviewer decisions, alert publications, and evidence downloads are recorded in the immutable `audit_logs` table.
