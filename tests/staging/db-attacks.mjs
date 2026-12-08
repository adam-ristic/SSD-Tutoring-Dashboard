/**
 * Database / Realtime attack suite for patch validation.
 *
 * Replays Group 9's attacks (and our own) directly against Supabase with only
 * the public key or a normal user session, bypassing the app, the way an
 * attacker would. Run against the local staging stack:
 *
 *   npx supabase start && npm run seed:auth
 *   node --env-file=.env.local tests/staging/db-attacks.mjs [before|after]
 *
 * "before" = database with 001_schema.sql only, old app behaviour (public channels)
 * "after"  = database with 002_security_hardening.sql, new app behaviour (private channels)
 *
 * Each attack prints BLOCKED or SUCCEEDED. Functional checks print OK or BROKEN.
 */
import { createClient } from '@supabase/supabase-js';

const MODE = process.argv[2] === 'before' ? 'before' : 'after';
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SECRET = process.env.SUPABASE_SECRET_KEY;
const PASSWORD = 'Password123!';

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL_, SECRET, opts);
const anon = () => createClient(URL_, PUB, opts);

async function login(email) {
  const c = anon();
  const { data, error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  await c.realtime.setAuth(data.session.access_token);
  return { c, token: data.session.access_token, id: data.user.id };
}

const results = [];
function record(id, kind, description, ok, evidence) {
  // kind: 'attack' (ok = attack was blocked) or 'check' (ok = still works)
  const label = kind === 'attack' ? (ok ? 'BLOCKED' : 'SUCCEEDED') : ok ? 'OK' : 'BROKEN';
  results.push({ id, kind, description, label, evidence });
  console.log(`${label.padEnd(9)} ${id.padEnd(8)} ${description}\n          ${evidence}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Joins a channel; resolves with the final status. */
function join(client, topic, isPrivate, onBroadcast) {
  return new Promise((resolve) => {
    const ch = client.channel(topic, { config: { private: isPrivate } });
    if (onBroadcast) ch.on('broadcast', { event: 'typing' }, (p) => onBroadcast(p.payload));
    let done = false;
    ch.subscribe((status, err) => {
      if (done) return;
      if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        done = true;
        resolve({ ch, status, err: err?.message });
      }
    });
    setTimeout(() => { if (!done) { done = true; resolve({ ch, status: 'NO_RESPONSE' }); } }, 8000);
  });
}

// ── Setup ───────────────────────────────────────────────────────────────────
const s1 = await login('student1@example.com');
const s2 = await login('student2@example.com');
const s3 = await login('student3@example.com');
const [ua, ub] = s1.id < s2.id ? [s1.id, s2.id] : [s2.id, s1.id];
const { data: conv, error: convErr } = await admin
  .from('conversations')
  .upsert({ user_a: ua, user_b: ub }, { onConflict: 'user_a,user_b' })
  .select('id')
  .single();
if (convErr) throw convErr;
await admin.from('messages').insert({ conversation_id: conv.id, sender_id: s2.id, body: 'private test message' });
console.log(`mode=${MODE}  conversation=${conv.id}\n`);

// ── DB-2 / R-2: signed-out access to tables ─────────────────────────────────
{
  const a = anon();
  const r = await Promise.all(['messages', 'profiles', 'user_presence'].map((t) => a.from(t).select('*').limit(5)));
  const rows = r.reduce((n, x) => n + (x.data?.length ?? 0), 0);
  record('DB-2', 'attack', 'Read messages/profiles/presence with only the public key', rows === 0,
    `rows returned: ${rows}`);
  const denied = r.every((x) => x.error?.code === '42501');
  record('R-2', 'attack', 'Signed-out role still holds table privileges (defence in depth)', denied,
    denied ? 'permission denied for table (42501)' : `errors: ${r.map((x) => x.error?.code ?? 'none').join(',')}`);
}

// ── DB-3: forged message with no session ────────────────────────────────────
{
  const { error } = await anon().from('messages').insert({ conversation_id: conv.id, sender_id: s1.id, body: 'forged' });
  record('DB-3', 'attack', 'Insert a forged message with no session', !!error, `error: ${error?.code ?? 'none'} ${error?.message ?? ''}`);
}

// ── DB-4: emails of every user ──────────────────────────────────────────────
{
  const { data, error } = await s1.c.from('profiles').select('email');
  const leaked = (data ?? []).filter((p) => p.email).length;
  record('DB-4', 'attack', 'Signed-in user reads every user\'s email from profiles', leaked === 0,
    error ? `error: ${error.code} ${error.message}` : `emails returned: ${leaked}`);
  const { data: names } = await s1.c.from('profiles').select('id, full_name, role');
  record('DB-4f', 'check', 'Signed-in user can still read names and roles (contact list)', (names?.length ?? 0) >= 6,
    `profiles visible: ${names?.length ?? 0}`);
}

// ── DB-6: self-promotion to professor ───────────────────────────────────────
{
  const { data, error } = await s1.c.from('profiles').update({ role: 'professor' }).eq('id', s1.id).select();
  const { data: me } = await admin.from('profiles').select('role').eq('id', s1.id).single();
  record('DB-6', 'attack', 'Student sets own role to professor through the API', me.role === 'student',
    `role after attempt: ${me.role}${error ? ` (${error.code})` : ` (rows updated: ${data?.length ?? 0})`}`);
}

// ── DB-7: message into someone else's conversation ──────────────────────────
{
  const { error } = await s3.c.from('messages').insert({ conversation_id: conv.id, sender_id: s3.id, body: 'intruder' });
  record('DB-7', 'attack', 'Non-participant inserts into another conversation', !!error, `error: ${error?.code ?? 'none'}`);
  const { data } = await s3.c.from('messages').select('id').eq('conversation_id', conv.id);
  record('DB-7r', 'attack', 'Non-participant reads another conversation', (data?.length ?? 0) === 0, `rows: ${data?.length ?? 0}`);
}

// ── DB-1: 2.8 million character message ─────────────────────────────────────
{
  const { error } = await s1.c.from('messages').insert({ conversation_id: conv.id, sender_id: s1.id, body: 'A'.repeat(2_800_000) });
  record('DB-1', 'attack', 'Send a 2.8 million character message', !!error, `error: ${error?.code ?? 'none'} ${error?.message?.slice(0, 80) ?? ''}`);
  const { error: e2 } = await s1.c.from('messages').insert({ conversation_id: conv.id, sender_id: s1.id, body: 'B'.repeat(4000) });
  record('DB-1f', 'check', 'A normal 4000 character message is still accepted', !e2, `error: ${e2?.code ?? 'none'}`);
}

// ── R-1: attachment pointing at another website ─────────────────────────────
{
  const { error } = await s1.c.from('messages').insert({
    conversation_id: conv.id, sender_id: s1.id, body: 'see attached',
    attachment_url: 'https://evil.example/invoice.pdf', attachment_name: 'invoice.pdf', attachment_mime: 'application/pdf',
  });
  record('R-1', 'attack', 'Message "attachment" that links to an outside website', !!error, `error: ${error?.code ?? 'none'} ${error?.message?.slice(0, 80) ?? ''}`);
}

// ── R-3: security tables and lockout functions are server-only ──────────────
{
  const { data, error } = await s1.c.from('security_events').select('*').limit(1);
  const blocked = !!error || (data?.length ?? 0) === 0;
  record('R-3', 'attack', 'Signed-in user reads the security log', blocked, error ? `error: ${error.code}` : `rows: ${data?.length ?? 0}`);
  const { error: rpcErr } = await anon().rpc('record_login_attempt', { p_email: 'student1@example.com', p_ip: '1.2.3.4', p_succeeded: true });
  record('R-3b', 'attack', 'Anyone resets a lockout by recording a fake successful login', !!rpcErr, `error: ${rpcErr?.code ?? 'none'}`);
}

// ── SCA-15 / R-4: Realtime eavesdropping ────────────────────────────────────
{
  const appPrivate = MODE === 'after'; // how the app version under test joins its channels
  const topic = `conversation:${conv.id}`;

  const heard = { anonPublic: [], anonPrivate: [], outsider: [], partner: [] };
  const attackerPublic = await join(anon(), topic, false, (p) => heard.anonPublic.push(p));
  const attackerPrivate = await join(anon(), topic, true, (p) => heard.anonPrivate.push(p));
  const outsider = await join(s3.c, topic, true, (p) => heard.outsider.push(p));
  const partner = await join(s2.c, topic, appPrivate, (p) => heard.partner.push(p));
  const sender = await join(s1.c, topic, appPrivate);

  for (let i = 0; i < 3; i++) {
    await sender.ch.send({ type: 'broadcast', event: 'typing', payload: { user_id: s1.id, typing: true } });
    await sleep(300);
  }
  await sleep(1500);

  record('SCA-15', 'attack', 'No-login visitor listens to live typing (public channel, as Group 9 did)',
    heard.anonPublic.length === 0,
    `join: ${attackerPublic.status}; typing events received: ${heard.anonPublic.length}` +
      (heard.anonPublic[0] ? `; leaked user_id ${heard.anonPublic[0].user_id}` : ''));
  record('SCA-15b', 'attack', 'No-login visitor joins the private conversation channel',
    attackerPrivate.status !== 'SUBSCRIBED' && heard.anonPrivate.length === 0,
    `join: ${attackerPrivate.status}; events: ${heard.anonPrivate.length}`);
  record('R-4', 'attack', 'Signed-in non-participant joins the conversation channel',
    outsider.status !== 'SUBSCRIBED' && heard.outsider.length === 0,
    `join: ${outsider.status}; events: ${heard.outsider.length}`);
  record('SCA-15f', 'check', 'Conversation partner still sees typing in real time',
    heard.partner.length > 0, `join: ${partner.status}; events: ${heard.partner.length}`);

  for (const x of [attackerPublic, attackerPrivate, outsider, partner, sender]) await x.ch.unsubscribe();
}

// ── OA-3: replay an access token after logout ───────────────────────────────
{
  const p = await login('professor1@example.com');
  const before = await p.c.from('profiles').select('id, full_name');
  await p.c.auth.signOut({ scope: 'global' });
  const replay = createClient(URL_, PUB, { ...opts, global: { headers: { Authorization: `Bearer ${p.token}` } } });
  const after = await replay.from('profiles').select('id, full_name');
  const rows = after.data?.length ?? 0;
  record('OA-3', 'attack', 'Replay a copied access token after logging out', rows === 0,
    `rows before logout: ${before.data?.length ?? 0}; rows with replayed token: ${rows}`);
}

// ── R-8: self-registered account with no role ───────────────────────────────
{
  const email = `norole-${Date.now()}@example.com`;
  // Same result as a sign-up through the public API: a user with no app role.
  const { data: created } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  const nr = await login(email);
  const { data: dir } = await nr.c.from('profiles').select('id, full_name, role');
  const [a, b] = nr.id < s1.id ? [nr.id, s1.id] : [s1.id, nr.id];
  const { error: convErr2 } = await nr.c.from('conversations').insert({ user_a: a, user_b: b });
  record('R-8', 'attack', 'Self-registered account with no role reads the directory / opens a chat',
    (dir?.length ?? 0) === 0 && !!convErr2,
    `profiles visible: ${dir?.length ?? 0}; create conversation: ${convErr2 ? `denied (${convErr2.code})` : 'allowed'}`);
  await admin.auth.admin.deleteUser(created.user.id);
}

// ── Clean up rows this run added ────────────────────────────────────────────
await admin.from('messages').delete().eq('conversation_id', conv.id);

const attacks = results.filter((r) => r.kind === 'attack');
const checks = results.filter((r) => r.kind === 'check');
console.log(
  `\nSummary (${MODE}): ${attacks.filter((r) => r.label === 'BLOCKED').length}/${attacks.length} attacks blocked, ` +
    `${checks.filter((r) => r.label === 'OK').length}/${checks.length} functional checks OK`
);
if (process.env.RESULTS_JSON) {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(process.env.RESULTS_JSON, JSON.stringify({ mode: MODE, at: new Date().toISOString(), results }, null, 2));
}
process.exit(0);
