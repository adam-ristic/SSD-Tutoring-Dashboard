# Supabase Setup Guide

The dashboard uses Supabase for everything: sign-in (Supabase Auth), user profiles, messaging (Postgres + Realtime) and file attachments (Storage). Follow these steps in order.

---

## Step 1 — Create a Supabase project

1. Go to [supabase.com](https://supabase.com) and sign in (or create a free account).
2. Click **New project**.
3. Give it a name, set a database password, pick a region, click **Create new project**.
4. Wait about a minute for it to finish setting up.

---

## Step 2 — Add credentials to `.env.local`

Copy `.env.example` to a new file called `.env.local`, then fill in these three lines:

| Line in `.env.local`                   | Where to find it in Supabase                      |
| -------------------------------------- | ------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Project Settings → Data API → **API URL**         |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Project Settings → API Keys → **Publishable Key** |
| `SUPABASE_SECRET_KEY`                  | Project Settings → API Keys → **Secret Keys**     |

> Do not share `.env.local` or commit it. The Secret Key bypasses all security rules.

---

## Step 3 — Create the database

1. In your Supabase project, click **SQL Editor** in the left sidebar.
2. Click **New query**.
3. Paste the entire contents of [`migrations/001_schema.sql`](migrations/001_schema.sql) and click **Run**.

This creates:

| Object | Purpose |
|--------|---------|
| `profiles` | One row per user (name, email, role). Filled automatically from Supabase Auth by a trigger. |
| `conversations` | One row per pair of users who have opened a chat. |
| `messages` | Chat messages, including attachment links. |
| `message_reads` | Read receipts (powers "seen" and unread counts). |
| `user_presence` | Last time each user was active ("Last seen…"). |
| `chat-attachments` bucket | Private storage for files sent in chat (25 MB limit). |

It also turns on Row Level Security: users can only read conversations they are part of, can only send messages as themselves, and can see every other user's name and role so they can start a chat. Realtime is enabled on `messages` and `message_reads` so chats update live.

The script is safe to run again.

---

## Step 4 — Enable email sign-in

Click **Authentication** → **Sign In / Providers** and make sure **Email** is enabled.

---

## Step 5 — Create the test accounts

In the project folder, run:

```bash
npm run seed:auth
```

This creates (or resets) the accounts below. It uses `SUPABASE_SECRET_KEY` from `.env.local`.

| Email | Role | Password |
|-------|------|----------|
| `professor1@example.com` | Professor | `Password123!` |
| `professor2@example.com` | Professor | `Password123!` |
| `professor3@example.com` | Professor | `Password123!` |
| `student1@example.com` | Student | `Password123!` |
| `student2@example.com` | Student | `Password123!` |
| `student3@example.com` | Student | `Password123!` |

The account list lives in `src/lib/auth/test-accounts.json`. In development, the login page's **Test accounts** panel fills in these credentials for you.

To try chat, sign in as one user in a normal window and as another in a private window.

---

## Adding real users

Create the user under **Authentication** → **Users**, then give them a role in the SQL Editor:

```sql
update auth.users
set raw_app_meta_data = raw_app_meta_data || '{"role": "student"}'::jsonb,
    raw_user_meta_data = raw_user_meta_data || '{"full_name": "Jane Doe"}'::jsonb
where email = 'jane@example.com';
```

Use `"professor"` for professors. Accounts without a role cannot sign in to the dashboard.

---

## Checklist

- [ ] Supabase project created
- [ ] `.env.local` filled in with all three values
- [ ] `001_schema.sql` ran successfully
- [ ] Email sign-in enabled
- [ ] `npm run seed:auth` created the test accounts
