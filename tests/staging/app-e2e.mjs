/**
 * End-to-end patch validation through the real app in a real browser.
 *
 *   npm i --no-save playwright-core
 *   node --env-file=.env.local tests/staging/app-e2e.mjs
 *
 * Needs the app running at BASE_URL (default http://localhost:3123) against the
 * local staging Supabase stack, and Google Chrome installed (CHROME_PATH).
 * Optional: SHOTS_DIR=<folder> saves screenshots, RESULTS_JSON=<file> saves results.
 */
import { chromium } from 'playwright-core';
import { createClient } from '@supabase/supabase-js';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.env.BASE_URL ?? 'http://localhost:3123';
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SHOTS = process.env.SHOTS_DIR;
const PASSWORD = 'Password123!';

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

const results = [];
function record(id, description, pass, evidence) {
  results.push({ id, description, result: pass ? 'PASS' : 'FAIL', evidence });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${id.padEnd(8)} ${description}\n      ${evidence}`);
}
async function step(id, description, fn) {
  try {
    await fn();
  } catch (err) {
    record(id, description, false, `error: ${String(err?.message ?? err).split('\n')[0]}`);
  }
}
const shot = async (page, name) => SHOTS && page.screenshot({ path: join(SHOTS, `${name}.png`) });
const clearLockouts = () => admin.from('login_attempts').delete().gte('id', 0);

const cspViolations = [];
const browser = await chromium.launch({ executablePath: CHROME, headless: true });

async function newPage() {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (/content security policy|refused to (load|execute|connect|apply)/i.test(m.text())) {
      cspViolations.push(`${page.url()} :: ${m.text().slice(0, 200)}`);
    }
  });
  return { ctx, page };
}

async function submitLogin(page, email, password) {
  await page.fill('#email', email);
  await page.fill('#password', password);
  // Wait for the server action's response so attempts never overlap.
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/login', { timeout: 20000 }),
    page.click('button[type=submit]'),
  ]);
}

async function signIn(email, next = '') {
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/login${next}`);
  await submitLogin(page, email, PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
  return { ctx, page };
}

await clearLockouts();
await admin.from('security_events').delete().gte('id', 0);

// ── SCA-2: open redirect ────────────────────────────────────────────────────
await step('SCA-2', 'Login with ?next=/\\evil.com stays on the dashboard', async () => {
  const { ctx, page } = await newPage();
  const offsite = [];
  page.on('request', (r) => {
    const host = new URL(r.url()).hostname;
    if (!['localhost', '127.0.0.1', 'use.typekit.net', 'p.typekit.net', 'cdn.shopify.com'].includes(host)) offsite.push(host);
  });
  await page.goto(`${BASE}/login?next=/\\evil.com`);
  await submitLogin(page, 'student1@example.com', PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
  const u = new URL(page.url());
  record('SCA-2', 'Login with ?next=/\\evil.com stays on the dashboard',
    u.origin === BASE && u.pathname === '/messages' && offsite.length === 0,
    `landed on ${u.pathname} at ${u.origin}; off-site requests: ${offsite.length ? offsite.join(',') : 'none'}`);
  await ctx.close();
});

await step('SCA-2f', 'A normal ?next=/account still works', async () => {
  const { ctx, page } = await signIn('student1@example.com', '?next=/account');
  record('SCA-2f', 'A normal ?next=/account still works', new URL(page.url()).pathname === '/account', `landed on ${new URL(page.url()).pathname}`);
  await ctx.close();
});

// ── OA-2: lockout ───────────────────────────────────────────────────────────
await step('OA-2', '5 wrong passwords lock the account, even for the right password', async () => {
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/login`);
  const messages = [];
  for (let i = 1; i <= 5; i++) {
    await submitLogin(page, 'student3@example.com', `WrongGuess${i}!`);
    await page.waitForSelector('form [role=alert]', { timeout: 15000 });
    messages.push(await page.locator('form [role=alert]').innerText());
  }
  await submitLogin(page, 'student3@example.com', PASSWORD);
  await page.waitForFunction(() => /too many/i.test(document.querySelector('form [role=alert]')?.textContent ?? ''), null, { timeout: 15000 });
  const alert = await page.locator('form [role=alert]').innerText();
  await shot(page, 'oa2-lockout');
  record('OA-2', '5 wrong passwords lock the account, even for the right password',
    /too many failed sign-in attempts/i.test(alert) && page.url().includes('/login'),
    `attempt 1-5: "${messages[0]}"; attempt 6 (correct password): "${alert}"`);
  await ctx.close();
  await clearLockouts();
});

// ── Messaging: realtime still works over private channels ───────────────────
const s1 = await signIn('student1@example.com');
const s2 = await signIn('student2@example.com');
const [{ data: p1 }, { data: p2 }] = await Promise.all([
  admin.from('profiles').select('id').eq('email', 'student1@example.com').single(),
  admin.from('profiles').select('id').eq('email', 'student2@example.com').single(),
]);
const [ua, ub] = p1.id < p2.id ? [p1.id, p2.id] : [p2.id, p1.id];
const { data: conv } = await admin.from('conversations').upsert({ user_a: ua, user_b: ub }, { onConflict: 'user_a,user_b' }).select('id').single();

await step('RT-1', 'Live typing indicator and message delivery between two users', async () => {
  await s1.page.getByText('Student Two', { exact: true }).first().click();
  await s2.page.getByText('Student One', { exact: true }).first().click();
  await s1.page.waitForTimeout(3000); // let both join their private channels
  const input = s1.page.locator('input[placeholder="Start typing..."]');
  await input.click();
  const text = `Hello from the hardened staging build (${Date.now() % 100000})`;
  await input.pressSequentially(text, { delay: 40 });
  const typing = await s2.page.getByText('is typing').waitFor({ timeout: 8000 }).then(() => true, () => false);
  await shot(s2.page, 'rt-typing');
  await input.press('Enter');
  const delivered = await s2.page.locator('div.rounded-2xl', { hasText: text }).waitFor({ timeout: 10000 }).then(() => true, () => false);
  await shot(s2.page, 'rt-delivered');
  record('RT-1', 'Live typing indicator and message delivery between two users', typing && delivered,
    `typing indicator shown to receiver: ${typing}; message delivered live: ${delivered}`);
});

// ── SCA-7: uploads ──────────────────────────────────────────────────────────
await step('SCA-7a', 'JavaScript renamed script.jpg is rejected', async () => {
  const res = await s1.page.request.post(`${BASE}/api/messages/upload`, {
    multipart: {
      file: { name: 'script.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('alert(document.cookie);\n') },
      conversation_id: conv.id,
    },
  });
  record('SCA-7a', 'JavaScript renamed script.jpg is rejected (Group 9 test)', res.status() === 415,
    `HTTP ${res.status()} ${await res.text()}`);
});

await step('SCA-7b', 'Windows executable renamed notes.pdf is rejected', async () => {
  const res = await s1.page.request.post(`${BASE}/api/messages/upload`, {
    multipart: {
      file: { name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]) },
      conversation_id: conv.id,
    },
  });
  record('SCA-7b', 'Windows executable renamed notes.pdf is rejected', res.status() === 415, `HTTP ${res.status()} ${await res.text()}`);
});

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
let attachmentMessageId = null;

await step('SCA-7c', 'A real PNG is accepted, stored as a path, and shown to the receiver', async () => {
  await s1.page.setInputFiles('input[type=file]', { name: 'diagram.png', mimeType: 'image/png', buffer: PNG });
  await s1.page.getByText('Ready to send').waitFor({ timeout: 15000 });
  await s1.page.locator('input[placeholder="Start typing..."]').press('Enter');
  await s1.page.waitForTimeout(3000);
  const { data: row } = await admin.from('messages').select('id, attachment_url')
    .eq('conversation_id', conv.id).not('attachment_url', 'is', null)
    .order('created_at', { ascending: false }).limit(1).single();
  attachmentMessageId = row.id;
  const img = s2.page.locator(`img[src="/api/messages/attachments/${row.id}"]`);
  await img.waitFor({ timeout: 10000 });
  const loaded = await img.evaluate((el) => el.complete && el.naturalWidth > 0);
  await shot(s2.page, 'sca7-image-received');
  record('SCA-7c', 'A real PNG is accepted, stored as a path, and shown to the receiver',
    !row.attachment_url.startsWith('http') && loaded,
    `stored attachment_url = "${row.attachment_url.slice(0, 50)}..."; image loaded for receiver: ${loaded}`);
});

await step('SCA-7d', 'Download link expires after 60 seconds', async () => {
  const res = await s1.page.request.get(`${BASE}/api/messages/attachments/${attachmentMessageId}`, { maxRedirects: 0 });
  const loc = res.headers()['location'] ?? '';
  const token = new URL(loc).searchParams.get('token');
  const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
  const ttl = claims.exp - claims.iat;
  record('SCA-7d', 'Download link expires after 60 seconds (was 7 days)', res.status() === 302 && ttl === 60,
    `HTTP ${res.status()}; signed URL lifetime = ${ttl} s (Group 9 measured 604800 s)`);
});

await step('R-5', 'Non-participant cannot fetch the attachment', async () => {
  const s3 = await signIn('student3@example.com');
  const res = await s3.page.request.get(`${BASE}/api/messages/attachments/${attachmentMessageId}`, { maxRedirects: 0 });
  const anon = await fetch(`${BASE}/api/messages/attachments/${attachmentMessageId}`, { redirect: 'manual' });
  record('R-5', 'Non-participant / signed-out user cannot fetch the attachment', res.status() === 404 && anon.status === 401,
    `student3: HTTP ${res.status()}; signed out: HTTP ${anon.status}`);
  await s3.ctx.close();
});

// ── UIA-4: friendly errors ──────────────────────────────────────────────────
await step('UIA-4', 'Password change shows the app\'s own messages, not Supabase\'s', async () => {
  await s1.page.goto(`${BASE}/account`);
  const form = s1.page.locator('form').filter({ hasText: 'Current password' });
  const submit = async (cur, next) => {
    await form.locator('input[name=current_password]').fill(cur);
    await form.locator('input[name=new_password]').fill(next);
    await form.locator('input[name=confirm_password]').fill(next);
    await form.getByRole('button', { name: /change password/i }).click();
    await s1.page.waitForTimeout(2500);
    return form.locator('[role=alert],[role=status]').last().innerText();
  };
  const same = await submit(PASSWORD, PASSWORD);
  await shot(s1.page, 'uia4-friendly-error');
  const wrong = await submit('NotMyPassword1!', 'BrandNewPassw0rd!');
  record('UIA-4', 'Password change shows the app\'s own messages, not Supabase\'s',
    /must be different/i.test(same) && /current password is incorrect/i.test(wrong),
    `same password: "${same}"; wrong current password: "${wrong}"`);
  await clearLockouts();
});

// ── OA-3 / SCA-4: logout and cookie replay ──────────────────────────────────
await step('SCA-4', 'Session cookies carry Secure/SameSite flags', async () => {
  const cookies = (await s2.ctx.cookies()).filter((c) => c.name.startsWith('sb-'));
  const ok = cookies.length > 0 && cookies.every((c) => c.sameSite === 'Lax' && c.secure);
  record('SCA-4', 'Session cookies carry Secure and SameSite=Lax', ok,
    cookies.map((c) => `${c.name.replace(/-[a-z0-9]+-/, '-…-')}: secure=${c.secure}, sameSite=${c.sameSite}, httpOnly=${c.httpOnly}`).join('; '));
});

await step('OA-3', 'Cookies copied before logout are useless afterwards', async () => {
  const saved = await s2.ctx.cookies();
  await s2.page.locator('button[aria-haspopup=menu]').click();
  await s2.page.getByRole('menuitem', { name: /sign out/i }).click();
  await s2.page.waitForURL((u) => u.pathname.startsWith('/login'), { timeout: 15000 });

  const { ctx, page } = await newPage();
  await ctx.addCookies(saved);
  await page.goto(`${BASE}/messages`);
  const landed = new URL(page.url()).pathname;
  const api = await page.request.post(`${BASE}/api/messages/upload`, { multipart: { conversation_id: conv.id } });
  record('OA-3', 'Cookies copied before logout are useless afterwards', landed === '/login' && api.status() === 401,
    `replayed cookies -> /messages redirected to ${landed}; upload API HTTP ${api.status()}`);
  await ctx.close();
});

// ── SCA-12: logging ─────────────────────────────────────────────────────────
await step('SCA-12', 'Security events were written to the server-side log', async () => {
  const { data } = await admin.from('security_events').select('event');
  const counts = {};
  for (const r of data ?? []) counts[r.event] = (counts[r.event] ?? 0) + 1;
  const needed = ['auth.login.success', 'auth.login.failure', 'auth.login.locked', 'upload.rejected', 'upload.accepted', 'auth.logout', 'auth.password.change_failed'];
  const missing = needed.filter((e) => !counts[e]);
  record('SCA-12', 'Security events were written to the server-side log', missing.length === 0,
    Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(', ') + (missing.length ? `; missing: ${missing}` : ''));
});

// ── SCA-3: CSP did not break anything ──────────────────────────────────────
record('SCA-3', 'No Content Security Policy violations on any page visited', cspViolations.length === 0,
  cspViolations.length ? cspViolations.slice(0, 3).join(' | ') : 'violations logged by Chrome: 0');

if (SHOTS) {
  const { ctx, page } = await signIn('student1@example.com');
  await page.getByText('Student Two', { exact: true }).first().click();
  await page.waitForTimeout(2500);
  await shot(page, 'messages-sender');
  await ctx.close();
}

await browser.close();
const passed = results.filter((r) => r.result === 'PASS').length;
console.log(`\nSummary: ${passed}/${results.length} passed`);
if (process.env.RESULTS_JSON) writeFileSync(process.env.RESULTS_JSON, JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
process.exit(0);
