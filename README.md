# Tutoring Dashboard

A tutoring dashboard where students and professors sign in and message each other in real time. Built with Next.js and Supabase (Auth, Postgres, Realtime, Storage).

## Features

- **Email + password sign-in** with Supabase Auth. Each account is a student or a professor.
- **Messaging with any other user:** live delivery, typing indicators, read receipts, online status, unread badges and notifications.
- **Attachments:** images, PDFs and documents up to 25 MB.
- **My Account:** change your display name and password.

## Getting started

1. Set up Supabase by following [supabase/SUPABASE_SETUP.md](supabase/SUPABASE_SETUP.md). This covers the `.env.local` values, the database schema and the test accounts.
2. Install dependencies and start the dev server:

   ```bash
   npm install
   ```

   ```bash
   npm run dev
   ```

3. Open [http://localhost:3000](http://localhost:3000) and sign in with a test account (for example `student1@example.com` / `Password123!`).

## Scripts

| Command | What it does |
|---------|--------------|
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run lint` | Run ESLint |
| `npm run seed:auth` | Create or reset the test accounts in Supabase |

## Project layout

| Path | Contents |
|------|----------|
| `src/app/login` | Sign-in page |
| `src/app/messages` | Chat UI and its server actions |
| `src/app/account` | Account settings |
| `src/app/api/messages/upload` | Attachment upload endpoint (checks file signatures) |
| `src/app/api/messages/attachments/[id]` | Issues short-lived download links to conversation members |
| `src/lib/security` | Redirect and input validation, login lockout, security logging |
| `src/lib/supabase` | Supabase clients, auth helpers, messaging queries |
| `src/lib/auth` | Signed-in identity and client-side auth context |
| `src/proxy.ts` | Route protection (signed-out users are sent to `/login`) |
| `supabase/migrations` | Database schema and security policies |

## Security

The app was hardened after an external ethical hack (December 2026). In short:

- Every page and API route requires sign-in (`src/proxy.ts`), and the database enforces the same rules with Row Level Security.
- Realtime channels are private: only the two people in a conversation can receive its messages and typing events.
- Sign-in locks an account for 15 minutes after 5 failed attempts. Security events are logged to the server logs and to the `security_events` table.
- Uploads are checked by their real file signature. Download links are issued per request and expire after one minute.
- A Content Security Policy and other security headers are sent on every response.

Database changes live in `supabase/migrations` and must be run in order. `npm audit` runs on every push (`.github/workflows/security.yml`).
