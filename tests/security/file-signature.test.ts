// Patch validation for SCA-7 (uploads trusted the file extension).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLOWED_TYPES, detectMimeType, extensionOf } from '../../src/lib/security/file-signature.ts';

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? Array.from(p, (c) => c.charCodeAt(0)) : p)));

test('recognises real files by signature', () => {
  assert.equal(detectMimeType(bytes([0xff, 0xd8, 0xff, 0xe0], 'JFIF')), 'image/jpeg');
  assert.equal(detectMimeType(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'image/png');
  assert.equal(detectMimeType(bytes('GIF89a....')), 'image/gif');
  assert.equal(detectMimeType(bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8 ')), 'image/webp');
  assert.equal(detectMimeType(bytes('%PDF-1.7\n')), 'application/pdf');
  assert.equal(
    detectMimeType(bytes([0x50, 0x4b, 0x03, 0x04], '....[Content_Types].xml....word/document.xml')),
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  assert.equal(
    detectMimeType(bytes([0x50, 0x4b, 0x03, 0x04], '....xl/workbook.xml')),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  assert.equal(detectMimeType(new TextEncoder().encode('Plain lecture notes, café ✓\n')), 'text/plain');
});

test('JavaScript renamed to script.jpg is not an image (Group 9 test)', () => {
  const js = bytes('alert(document.cookie);\n');
  const detected = detectMimeType(js);
  assert.notEqual(detected, 'image/jpeg');
  // It sniffs as text, and .jpg is not a valid extension for text, so the
  // upload route refuses it with "extension does not match its contents".
  assert.equal(detected, 'text/plain');
  assert.ok(!ALLOWED_TYPES[detected!].includes(extensionOf('script.jpg')));
});

test('rejects binaries and unknown formats', () => {
  assert.equal(detectMimeType(bytes('MZ', [0x90, 0x00, 0x03, 0x00])), null); // Windows .exe
  assert.equal(detectMimeType(bytes([0x7f], 'ELF', [0x02, 0x01])), null);     // Linux binary
  assert.equal(detectMimeType(bytes([0x50, 0x4b, 0x03, 0x04], 'evil.js')), null); // plain zip
  assert.equal(detectMimeType(bytes([0x00, 0x01, 0x02])), null);
});

test('extensionOf', () => {
  assert.equal(extensionOf('Notes.Final.PDF'), 'pdf');
  assert.equal(extensionOf('README'), '');
});
