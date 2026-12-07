// Patch validation for SCA-11 (filter-string injection) and R-1 (attachment paths).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAttachmentPathFor, isUuid } from '../../src/lib/security/validate.ts';

const conv = '0b9f2a4e-6c1d-4f7a-9d2e-3a5b7c9d1e2f';

test('isUuid accepts only canonical UUIDs', () => {
  assert.ok(isUuid(conv));
  for (const bad of [
    `${conv},user_b.neq.x`,     // PostgREST filter injection attempt
    `${conv})`,
    'not-a-uuid',
    '',
    null,
    42,
  ]) {
    assert.equal(isUuid(bad), false, String(bad));
  }
});

test('attachment paths must belong to the conversation', () => {
  assert.ok(isAttachmentPathFor(conv, `${conv}/1f0c7a2e-3b4d-4e5f-8a9b-0c1d2e3f4a5b-notes.pdf`));
  assert.equal(isAttachmentPathFor(conv, 'https://evil.example/phish.pdf'), false);
  assert.equal(
    isAttachmentPathFor(conv, '11111111-2222-4333-8444-555555555555/1f0c7a2e-3b4d-4e5f-8a9b-0c1d2e3f4a5b-x.pdf'),
    false
  );
  assert.equal(isAttachmentPathFor(conv, `${conv}/../other/file.pdf`), false);
});
