# Supabase Setup Guide

Follow these steps in order. Most steps are just copy-paste into the Supabase dashboard.

---

## Security Disclaimer

> **The current security configuration is temporary and not production-ready.**
>
> RLS (Row Level Security) is disabled on all three message tables, and the anon (public) API key has unrestricted read/write access to all data. This is intentional for now — proper row-level security requires integrating with the WordPress authentication backend so that Supabase can verify who each user is before granting access. That integration is planned but not yet implemented.
>
> Until that work is done, this setup should only be used in a trusted, internal environment. Do not expose this project publicly.

---

## Step 1 — Create a Supabase project

1. Go to [supabase.com](https://supabase.com) and sign in (or create a free account).
2. Click **New project**.
3. Give it a name, set a database password, pick a region, click **Create new project**.
4. Wait about a minute for it to finish setting up.

---

## Step 2 — Add credentials to your `.env.local` file

In your project folder, copy `.env.example` to a new file called `.env.local`. Then fill in these four lines using the values from your Supabase dashboard:

| Line in `.env.local`                   | Where to find it in Supabase                        |
| -------------------------------------- | --------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Project Settings → Data API → **API URL**           |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Project Settings → API Keys → **Publishable Key**   |
| `SUPABASE_SECRET_KEY`                  | Project Settings → API Keys → **Secret Keys**       |
| `SUPABASE_JWT_SECRET`                  | Project Settings → JWT Keys → **Legacy JWT Secret** |

> Do not share `.env.local` or commit it to GitHub. The Secret Key gives full access to your database.

---

## Step 3 — Create the database tables

1. In your Supabase project, click **SQL Editor** in the left sidebar.
2. Click **New query**.
3. Copy and paste the entire block below, then click **Run**.

```sql
-- Table: conversations
create table public.conversations (
  id            uuid primary key default gen_random_uuid(),
  student_wp_id integer not null,
  tutor_wp_id   integer not null,
  created_at    timestamptz not null default now(),
  unique (student_wp_id, tutor_wp_id)
);

-- Table: messages
create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_wp_id    integer not null,
  sender_role     text not null check (sender_role in ('student', 'tutor')),
  body            text not null default '',
  attachment_url  text,
  attachment_name text,
  attachment_mime text,
  created_at      timestamptz not null default now()
);

create index on public.messages (conversation_id, created_at desc);

-- Table: message_reads
create table public.message_reads (
  message_id   uuid not null references public.messages(id) on delete cascade,
  reader_wp_id integer not null,
  read_at      timestamptz not null default now(),
  primary key (message_id, reader_wp_id)
);
```

You should see "Success. No rows returned" — that means it worked.

---

## Step 3b — Add the user presence table

Still in the **SQL Editor**, create a new query, paste the block below, and click **Run**.

```sql
-- Table: user_presence
create table public.user_presence (
  wp_id        integer primary key,
  last_seen_at timestamptz not null default now()
);

alter table public.user_presence enable row level security;

create policy "anyone can read presence"
  on public.user_presence for select
  using (true);

create policy "users can upsert own presence"
  on public.user_presence for insert
  with check (wp_id = current_wp_id());

create policy "users can update own presence"
  on public.user_presence for update
  using (wp_id = current_wp_id());
```

This table stores the last time each user was active in the messages page. It is used to display accurate "Last seen X ago" timestamps.

---

## Step 4 — Set up table access policies

Still in the **SQL Editor**, create a new query, paste the block below, and click **Run**.

```sql
-- conversations
alter table public.conversations disable row level security;

create policy "anon full access conversations"
  on public.conversations for all to public
  using (true) with check (true);

-- messages
alter table public.messages disable row level security;

create policy "anon full access messages"
  on public.messages for all to public
  using (true) with check (true);

-- message_reads
alter table public.message_reads disable row level security;

create policy "anon full access message_reads"
  on public.message_reads for all to public
  using (true) with check (true);
```

---

## Step 5 — Create the `current_wp_id` database function

Still in the **SQL Editor**, create a new query, paste the block below, and click **Run**.

```sql
create or replace function public.current_wp_id()
returns integer
language sql
stable
as $$
  select coalesce(
    (auth.jwt()->>'wp_id')::integer,
    (current_setting('request.jwt.claims', true)::json->>'wp_id')::integer
  );
$$;
```

This function reads the WordPress user ID from the login token. It's needed for future security improvements.

---

## Step 6 — Create the file upload bucket

1. Click **Storage** in the left sidebar.
2. Click **New bucket**.
3. Set the name to exactly: `chat-attachments`
4. Keep it set to **Private**.
5. Set **File size limit** to `25`.
6. In the **Allowed MIME types** field, paste:
   ```
   image/jpeg, image/png, image/gif, image/webp, application/pdf, text/plain, application/msword, application/vnd.openxmlformats-officedocument.wordprocessingml.document, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
   ```
7. Click **Save**.

### Add storage policies

Go to **SQL Editor**, create a new query, paste the block below, and click **Run**.

```sql
create policy "auth users can read"
  on storage.objects for select to public
  using (bucket_id = 'chat-attachments');

create policy "auth users can upload"
  on storage.objects for insert to public
  with check (bucket_id = 'chat-attachments');
```

---

## Step 7 — Enable realtime (live chat updates)

Go to **SQL Editor**, create a new query, paste the block below, and click **Run**.

```sql
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.message_reads;
alter publication supabase_realtime add table public.conversations;
```

This allows the chat to update instantly without refreshing the page.

---

## Checklist

- [ ] Supabase project created
- [ ] `.env.local` file filled in with all four values
- [ ] Step 3 SQL ran successfully (3 tables created)
- [ ] Step 3b SQL ran successfully (`user_presence` table created)
- [ ] Step 4 SQL ran successfully (access policies set)
- [ ] Step 5 SQL ran successfully (`current_wp_id` function created)
- [ ] `chat-attachments` storage bucket created
- [ ] Step 6 storage policy SQL ran successfully
- [ ] Step 7 realtime SQL ran successfully
