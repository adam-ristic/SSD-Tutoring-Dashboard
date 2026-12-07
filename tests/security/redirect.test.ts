// Patch validation for SCA-2 / SCA-14 (open redirect on /login?next=).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeNextPath } from '../../src/lib/security/redirect.ts';

test('accepts normal in-app paths', () => {
  assert.equal(safeNextPath('/messages'), '/messages');
  assert.equal(safeNextPath('/messages?with=abc'), '/messages?with=abc');
  assert.equal(safeNextPath('/account#password'), '/account#password');
});

const attacks = [
  '/\evil.com',            // the payload Group 9 confirmed (/\evil.com)
  '/\/evil.com',
  '//evil.com',
  '///evil.com',
  '/\t/evil.com',
  '/%5Cevil.com/../',       // encoded backslash must stay a path, see below
  'https://evil.com',
  'http:/evil.com',
  'javascript:alert(1)',
  '\\evil.com',
  ' /messages',
  '/messages\nSet-Cookie:x=1',
  '/login?next=//evil.com',
  '/api/messages/upload',
  '',
];

for (const raw of attacks) {
  test(`rejects or neutralises ${JSON.stringify(raw)}`, () => {
    const result = safeNextPath(raw);
    if (result === null) return;
    // Anything accepted must resolve to our own origin.
    assert.equal(new URL(result, 'https://dashboard.example').origin, 'https://dashboard.example');
    assert.ok(result.startsWith('/') && !result.startsWith('//'));
  });
}

test('rejects non-strings and very long values', () => {
  assert.equal(safeNextPath(null), null);
  assert.equal(safeNextPath(42), null);
  assert.equal(safeNextPath('/' + 'a'.repeat(600)), null);
});
