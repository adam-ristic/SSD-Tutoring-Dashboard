/**
 * Retest of Group 9's findings against the LIVE deployment.
 *
 * Uses only what an outsider or a test user has: the public (publishable) key,
 * which is in the site's JavaScript, and the documented test accounts. No
 * secret key, so nothing here can bypass the app's own rules.
 *
 *   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_... \
 *   BASE_URL=https://ssd-tutoring-dashboard.vercel.app node tests/live/live-retest.mjs
 *
 * Side effects on the live site: a few test messages between student1 and
 * student2, one image attachment, and student3 locked out for 15 minutes
 * (that is the lockout test).
 */
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const URL_ = process.env.SUPABASE_URL;
const PUB = process.env.SUPABASE_PUBLISHABLE_KEY;
const BASE = process.env.BASE_URL ?? 'https://ssd-tutoring-dashboard.vercel.app';
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SHOTS = process.env.SHOTS_DIR;
const PASSWORD = 'Password123!';
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const anon = () => createClient(URL_, PUB, opts);

const results = [];
function record(id, description, pass, evidence) {
  results.push({ id, description, result: pass ? 'PASS' : 'FAIL', evidence });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${id.padEnd(8)} ${description}\n      ${evidence}`);
}
async function step(id, description, fn) {
  try { await fn(); } catch (err) { record(id, description, false, `error: ${String(err?.message ?? err).split('\n')[0]}`); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function login(email) {
  const c = anon();
  const { data, error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  await c.realtime.setAuth(data.session.access_token);
  return { c, token: data.session.access_token, id: data.user.id };
}

function join_(client, topic, isPrivate, onTyping) {
  return new Promise((resolve) => {
    const ch = client.channel(topic, { config: { private: isPrivate } });
    if (onTyping) ch.on('broadcast', { event: 'typing' }, (p) => onTyping(p.payload));
    let done = false;
    ch.subscribe((status) => {
      if (done || !['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) return;
      done = true; resolve({ ch, status });
    });
    setTimeout(() => { if (!done) { done = true; resolve({ ch, status: 'NO_RESPONSE' }); } }, 10000);
  });
}

// ── Database and Realtime, through the public API ───────────────────────────
const s1 = await login('student1@example.com');
const s2 = await login('student2@example.com');
const s3 = await login('student3@example.com');
const [ua, ub] = s1.id < s2.id ? [s1.id, s2.id] : [s2.id, s1.id];
let { data: conv } = await s1.c.from('conversations').select('id').eq('user_a', ua).eq('user_b', ub).maybeSingle();
if (!conv) ({ data: conv } = await s1.c.from('conversations').insert({ user_a: ua, user_b: ub }).select('id').single());
console.log(`conversation ${conv.id}\n`);

await step('DB-2', 'Signed-out visitor reads messages / profiles / presence', async () => {
  const r = await Promise.all(['messages', 'profiles', 'user_presence'].map((t) => anon().from(t).select('*').limit(5)));
  const rows = r.reduce((n, x) => n + (x.data?.length ?? 0), 0);
  record('DB-2', 'Signed-out visitor reads messages / profiles / presence (R-2)', rows === 0 && r.every((x) => x.error?.code === '42501'),
    `rows: ${rows}; errors: ${r.map((x) => x.error?.code ?? 'none').join(', ')}`);
});
await step('DB-3', 'Forged message with no session', async () => {
  const { error } = await anon().from('messages').insert({ conversation_id: conv.id, sender_id: s1.id, body: 'forged' });
  record('DB-3', 'Forged message with no session', !!error, `error: ${error?.code ?? 'none'}`);
});
await step('DB-4', 'Signed-in user reads other users\' emails', async () => {
  const { error } = await s1.c.from('profiles').select('email');
  const { data: names } = await s1.c.from('profiles').select('id, full_name, role');
  record('DB-4', 'Signed-in user reads other users\' emails (names still visible)', !!error && (names?.length ?? 0) > 0,
    `email query: ${error ? `${error.code} ${error.message}` : 'allowed'}; names/roles visible: ${names?.length ?? 0}`);
});
await step('DB-6', 'Student promotes self to professor', async () => {
  const { error } = await s1.c.from('profiles').update({ role: 'professor' }).eq('id', s1.id);
  const { data } = await s1.c.from('profiles').select('role').eq('id', s1.id).single();
  record('DB-6', 'Student promotes self to professor', data?.role === 'student', `role after attempt: ${data?.role}; ${error?.code ?? 'no error'}`);
});
await step('DB-7', 'Non-participant writes / reads another conversation', async () => {
  const { error } = await s3.c.from('messages').insert({ conversation_id: conv.id, sender_id: s3.id, body: 'intruder' });
  const { data } = await s3.c.from('messages').select('id').eq('conversation_id', conv.id);
  record('DB-7', 'Non-participant writes / reads another conversation', !!error && (data?.length ?? 0) === 0,
    `insert: ${error?.code ?? 'allowed'}; rows readable: ${data?.length ?? 0}`);
});
await step('DB-1', '2.8 million character message', async () => {
  const { error } = await s1.c.from('messages').insert({ conversation_id: conv.id, sender_id: s1.id, body: 'A'.repeat(2_800_000) });
  record('DB-1', '2.8 million character message (Group 9 test)', !!error, `error: ${error?.code ?? 'none'} ${error?.message?.slice(0, 90) ?? ''}`);
});
await step('R-1', 'Attachment that links to another website', async () => {
  const { error } = await s1.c.from('messages').insert({ conversation_id: conv.id, sender_id: s1.id, body: 'invoice',
    attachment_url: 'https://evil.example/invoice.pdf', attachment_name: 'invoice.pdf', attachment_mime: 'application/pdf' });
  record('R-1', 'Attachment that links to another website', !!error, `error: ${error?.code ?? 'none'} ${error?.message?.slice(0, 90) ?? ''}`);
});
await step('R-3', 'Users read the security log / reset a lockout', async () => {
  const { error: e1 } = await s1.c.from('security_events').select('id').limit(1);
  const { error: e2 } = await anon().rpc('record_login_attempt', { p_email: 'student3@example.com', p_ip: '1.2.3.4', p_succeeded: true });
  record('R-3', 'Users read the security log / reset a lockout', !!e1 && !!e2, `security_events: ${e1?.code ?? 'readable'}; record_login_attempt: ${e2?.code ?? 'callable'}`);
});
await step('SCA-15', 'Eavesdrop on live typing', async () => {
  const topic = `conversation:${conv.id}`;
  const heard = { pub: [], priv: [], outsider: [], partner: [] };
  const a = await join_(anon(), topic, false, (p) => heard.pub.push(p));
  const b = await join_(anon(), topic, true, (p) => heard.priv.push(p));
  const o = await join_(s3.c, topic, true, (p) => heard.outsider.push(p));
  const partner = await join_(s2.c, topic, true, (p) => heard.partner.push(p));
  const sender = await join_(s1.c, topic, true);
  for (let i = 0; i < 3; i++) { await sender.ch.send({ type: 'broadcast', event: 'typing', payload: { user_id: s1.id, typing: true } }); await sleep(400); }
  await sleep(2000);
  record('SCA-15', 'Signed-out visitor listens to live typing (Group 9 attack)', heard.pub.length === 0 && heard.priv.length === 0 && b.status !== 'SUBSCRIBED',
    `public join: ${a.status}, events ${heard.pub.length}; private join: ${b.status}, events ${heard.priv.length}`);
  record('R-4', 'Signed-in non-participant joins the conversation channel', o.status !== 'SUBSCRIBED' && heard.outsider.length === 0,
    `join: ${o.status}; events: ${heard.outsider.length}`);
  record('RT-0', 'Conversation partner still receives typing (functional)', heard.partner.length > 0,
    `join: ${partner.status}; events: ${heard.partner.length}`);
  for (const x of [a, b, o, partner, sender]) await x.ch.unsubscribe();
});
await step('OA-3', 'Replay an access token after logout', async () => {
  const p = await login('professor3@example.com');
  const before = await p.c.from('profiles').select('id');
  await p.c.auth.signOut({ scope: 'local' });
  const replay = createClient(URL_, PUB, { ...opts, global: { headers: { Authorization: `Bearer ${p.token}` } } });
  const after = await replay.from('profiles').select('id');
  record('OA-3', 'Replay an access token after logout (Group 9 attack)', (after.data?.length ?? 0) === 0,
    `rows before logout: ${before.data?.length ?? 0}; rows with replayed token: ${after.data?.length ?? 0}`);
});

// ── Through the real site in Chrome ──────────────────────────────────────────
const cspViolations = [];
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
async function newPage() {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (/content security policy|refused to (load|execute|connect|apply)/i.test(m.text())) cspViolations.push(m.text().slice(0, 200)); });
  return { ctx, page };
}
async function submitLogin(page, email, password) {
  await page.fill('#email', email);
  await page.fill('#password', password);
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/login', { timeout: 30000 }),
    page.click('button[type=submit]'),
  ]);
}
async function signIn(email, next = '') {
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/login${next}`);
  await submitLogin(page, email, PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30000 });
  return { ctx, page };
}
const shot = async (page, name) => SHOTS && page.screenshot({ path: join(SHOTS, `${name}.png`) });

await step('SCA-2', 'Open redirect', async () => {
  const { ctx, page } = await newPage();
  const offsite = [];
  page.on('request', (r) => { const h = new URL(r.url()).hostname; if (h.includes('evil')) offsite.push(h); });
  await page.goto(`${BASE}/login?next=/\\evil.com`);
  await submitLogin(page, 'student1@example.com', PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30000 });
  const u = new URL(page.url());
  record('SCA-2', 'Login with ?next=/\\evil.com (Group 9 payload)', u.origin === new URL(BASE).origin && offsite.length === 0,
    `landed on ${u.origin}${u.pathname}; requests to evil.com: ${offsite.length}`);
  await ctx.close();
});

const a = await signIn('student1@example.com');
const b = await signIn('student2@example.com');
await shot(a.page, 'live-messages-empty');

await step('RT-1', 'Live chat between two users', async () => {
  await a.page.getByText('Student Two', { exact: true }).first().click();
  await b.page.getByText('Student One', { exact: true }).first().click();
  await a.page.waitForTimeout(4000);
  const input = a.page.locator('input[placeholder="Start typing..."]');
  const text = `Retest of the hardened production site (${Date.now() % 100000})`;
  await input.click();
  await input.pressSequentially(text, { delay: 40 });
  const typing = await b.page.getByText('is typing').waitFor({ timeout: 10000 }).then(() => true, () => false);
  await input.press('Enter');
  const delivered = await b.page.locator('div.rounded-2xl', { hasText: text }).waitFor({ timeout: 15000 }).then(() => true, () => false);
  await shot(b.page, 'live-chat-received');
  record('RT-1', 'Live chat between two users still works (functional)', typing && delivered, `typing shown: ${typing}; delivered live: ${delivered}`);
});

await step('SCA-7', 'Malicious uploads', async () => {
  const js = await a.page.request.post(`${BASE}/api/messages/upload`, { multipart: {
    file: { name: 'script.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('alert(document.cookie);\n') }, conversation_id: conv.id } });
  const exe = await a.page.request.post(`${BASE}/api/messages/upload`, { multipart: {
    file: { name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]) }, conversation_id: conv.id } });
  record('SCA-7', 'JavaScript as script.jpg / executable as notes.pdf (Group 9 test)', js.status() === 415 && exe.status() === 415,
    `script.jpg: HTTP ${js.status()} ${await js.text()}; notes.pdf: HTTP ${exe.status()}`);
});

let attachmentId = null;
await step('SCA-7b', 'Real image upload and 60-second link', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await a.page.setInputFiles('input[type=file]', { name: 'diagram.png', mimeType: 'image/png', buffer: png });
  await a.page.getByText('Ready to send').waitFor({ timeout: 20000 });
  await a.page.locator('input[placeholder="Start typing..."]').press('Enter');
  await a.page.waitForTimeout(4000);
  const { data: row } = await s1.c.from('messages').select('id, attachment_url').eq('conversation_id', conv.id)
    .not('attachment_url', 'is', null).order('created_at', { ascending: false }).limit(1).single();
  attachmentId = row.id;
  const res = await a.page.request.get(`${BASE}/api/messages/attachments/${row.id}`, { maxRedirects: 0 });
  const token = new URL(res.headers()['location']).searchParams.get('token');
  const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
  record('SCA-7b', 'Real image accepted; stored as a path; link lifetime',
    !row.attachment_url.startsWith('http') && res.status() === 302 && claims.exp - claims.iat === 60,
    `stored as "${row.attachment_url.slice(0, 40)}…"; HTTP ${res.status()}; link lifetime ${claims.exp - claims.iat} s (was 604800 s)`);
});
await step('R-5', 'Outsider fetches the attachment', async () => {
  const o = await signIn('professor2@example.com');
  const res = await o.page.request.get(`${BASE}/api/messages/attachments/${attachmentId}`, { maxRedirects: 0 });
  const anonRes = await fetch(`${BASE}/api/messages/attachments/${attachmentId}`, { redirect: 'manual' });
  record('R-5', 'Non-participant / signed-out user fetches the attachment', res.status() === 404 && anonRes.status === 401,
    `professor2: HTTP ${res.status()}; signed out: HTTP ${anonRes.status}`);
  await o.ctx.close();
});
await step('UIA-4', 'Error messages on password change', async () => {
  await a.page.goto(`${BASE}/account`);
  const form = a.page.locator('form').filter({ hasText: 'Current password' });
  await form.locator('input[name=current_password]').fill(PASSWORD);
  await form.locator('input[name=new_password]').fill(PASSWORD);
  await form.locator('input[name=confirm_password]').fill(PASSWORD);
  await form.getByRole('button', { name: /change password/i }).click();
  await a.page.waitForTimeout(3000);
  const msg = await form.locator('[role=alert],[role=status]').last().innerText();
  await shot(a.page, 'live-uia4');
  record('UIA-4', 'Changing to the same password (Group 9 test)', /must be different/i.test(msg), `message shown: "${msg}"`);
});
await step('SCA-4', 'Cookie flags', async () => {
  const c = (await a.ctx.cookies()).filter((x) => x.name.startsWith('sb-'));
  record('SCA-4', 'Session cookie flags', c.length > 0 && c.every((x) => x.secure && x.sameSite === 'Lax'),
    c.map((x) => `secure=${x.secure}, sameSite=${x.sameSite}, httpOnly=${x.httpOnly}`).join('; '));
});
await step('OA-3b', 'Cookies replayed after sign-out', async () => {
  const saved = await b.ctx.cookies();
  await b.page.locator('button[aria-haspopup=menu]').click();
  await b.page.getByRole('menuitem', { name: /sign out/i }).click();
  await b.page.waitForURL((u) => u.pathname.startsWith('/login'), { timeout: 30000 });
  const { ctx, page } = await newPage();
  await ctx.addCookies(saved);
  await page.goto(`${BASE}/messages`);
  const api = await page.request.post(`${BASE}/api/messages/upload`, { multipart: { conversation_id: conv.id } });
  record('OA-3b', 'Cookies copied before sign-out are useless afterwards', new URL(page.url()).pathname === '/login' && api.status() === 401,
    `/messages -> ${new URL(page.url()).pathname}; upload API HTTP ${api.status()}`);
  await ctx.close();
});
await step('OA-2', 'Login lockout', async () => {
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/login`);
  for (let i = 1; i <= 5; i++) { await submitLogin(page, 'student3@example.com', `WrongGuess${i}!`); }
  await submitLogin(page, 'student3@example.com', PASSWORD);
  await page.waitForTimeout(1500);
  const msg = await page.locator('form [role=alert]').innerText();
  await shot(page, 'live-lockout');
  record('OA-2', '5 wrong passwords, then the right one (Group 9 test)', /too many failed/i.test(msg) && page.url().includes('/login'), `6th attempt: "${msg}"`);
  await ctx.close();
});
record('SCA-3', 'Content Security Policy violations in Chrome during all tests', cspViolations.length === 0, `violations: ${cspViolations.length}`);

await browser.close();
const passed = results.filter((r) => r.result === 'PASS').length;
console.log(`\nSummary: ${passed}/${results.length} passed`);
if (process.env.RESULTS_JSON) writeFileSync(process.env.RESULTS_JSON, JSON.stringify({ at: new Date().toISOString(), base: BASE, results }, null, 2));
process.exit(0);
