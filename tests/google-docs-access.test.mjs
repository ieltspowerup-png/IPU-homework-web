import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { docsAccessDialogHtml, ensureGoogleDocShared } from '../public/app/src/google-docs-access.js';
import { checkGoogleDocAccess, classifyDocResponse, googleDocIdOf, handleRequest } from '../supabase/functions/ipu-docs-access/index.ts';

const DOC = 'https://docs.google.com/document/d/1BuLRk1Uroy2URFZ5HvGwy5hsZhnoeeERAMrqt51o4pA/edit?usp=sharing';

// ---- Edge Function --------------------------------------------------------------

test('only Google Docs document links are checked', () => {
  assert.equal(googleDocIdOf(DOC), '1BuLRk1Uroy2URFZ5HvGwy5hsZhnoeeERAMrqt51o4pA');
  assert.equal(googleDocIdOf('  https://docs.google.com/document/d/abcdefghij_-12 '), 'abcdefghij_-12');
  for (const bad of ['http://docs.google.com/document/d/abcdefghijk', 'https://docs.google.com.evil.com/document/d/abcdefghijk',
    'https://drive.google.com/file/d/abcdefghijk', 'https://docs.google.com/spreadsheets/d/abcdefghijk', '', null]) {
    assert.equal(googleDocIdOf(bad), null, String(bad));
  }
});

test("Google's anonymous answers map to a sharing status", () => {
  // Observed 2026-12-10: shared docs redirect to the export host, unknown ids give 404,
  // a doc left on "Restricted" answers 401.
  assert.equal(classifyDocResponse(307, 'https://doc-0c-0k-docstext.googleusercontent.com/export/x'), 'open');
  assert.equal(classifyDocResponse(200, null), 'open');
  assert.equal(classifyDocResponse(404, null), 'not_found');
  assert.equal(classifyDocResponse(302, 'https://accounts.google.com/ServiceLogin?continue=x'), 'restricted');
  assert.equal(classifyDocResponse(401, null), 'restricted');
  assert.equal(classifyDocResponse(403, null), 'restricted');
  assert.equal(classifyDocResponse(302, 'https://www.google.com/sorry/index'), 'unknown');
  assert.equal(classifyDocResponse(500, null), 'unknown');
  assert.equal(classifyDocResponse(302, null), 'unknown');
});

test('the check never follows redirects or reads the document', async () => {
  let seen;
  let cancelled = false;
  const fakeFetch = async (url, init) => {
    seen = { url, init };
    return { status: 307, headers: new Headers({ Location: 'https://doc-1.googleusercontent.com/export/a' }), body: { cancel: async () => { cancelled = true; } } };
  };
  assert.equal(await checkGoogleDocAccess('abcdefghijk', fakeFetch), 'open');
  assert.equal(seen.url, 'https://docs.google.com/document/d/abcdefghijk/export?format=txt');
  assert.equal(seen.init.redirect, 'manual');
  assert.equal(cancelled, true);
  assert.equal(await checkGoogleDocAccess('abcdefghijk', async () => { throw new Error('offline'); }), 'unknown');
});

test('the endpoint refuses visitors who are not signed in', async () => {
  const response = await handleRequest(new Request('https://x.supabase.co/functions/v1/ipu-docs-access', {
    method: 'POST', headers: { Origin: 'https://ieltspowerup-png.github.io' }, body: JSON.stringify({ url: DOC }),
  }));
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://ieltspowerup-png.github.io');
  const foreign = await handleRequest(new Request('https://x.supabase.co/functions/v1/ipu-docs-access', {
    method: 'OPTIONS', headers: { Origin: 'https://evil.example.com' },
  }));
  assert.equal(foreign.headers.get('Access-Control-Allow-Origin'), null);
});

// ---- Web flow --------------------------------------------------------------------

const run = async (statuses, choices) => {
  const asked = [];
  const result = await ensureGoogleDocShared({
    url: DOC,
    check: async () => statuses.shift(),
    ask: async (html, status) => { asked.push(status); return choices.shift(); },
  });
  return { result, asked };
};

test('a shared link, or an unknown answer, submits without asking', async () => {
  for (const status of ['open', 'unknown', null, undefined]) {
    assert.deepEqual(await run([status], []), { result: true, asked: [] });
  }
  const failing = await ensureGoogleDocShared({ url: DOC, check: async () => { throw new Error('x'); }, ask: async () => 'cancel' });
  assert.equal(failing, true, 'the check fails open');
});

test('a restricted link asks; fixing the sharing then rechecking submits', async () => {
  assert.deepEqual(await run(['restricted', 'open'], ['recheck']), { result: true, asked: ['restricted'] });
  assert.deepEqual(await run(['restricted', 'restricted'], ['recheck', 'cancel']), { result: false, asked: ['restricted', 'restricted'] });
});

test('a restricted link may still be submitted on purpose (shared to the teacher by email)', async () => {
  assert.deepEqual(await run(['restricted'], ['anyway']), { result: true, asked: ['restricted'] });
  assert.deepEqual(await run(['restricted'], ['cancel']), { result: false, asked: ['restricted'] });
});

test('a link that does not exist cannot be submitted anyway', async () => {
  assert.deepEqual(await run(['not_found'], ['anyway']), { result: false, asked: ['not_found'] });
  assert.doesNotMatch(docsAccessDialogHtml('not_found', DOC), /data-docs-access="anyway"/);
  assert.match(docsAccessDialogHtml('restricted', DOC), /Bất kỳ ai có đường liên kết/);
  assert.match(docsAccessDialogHtml('restricted', DOC), /Người nhận xét/);
  assert.doesNotMatch(docsAccessDialogHtml('restricted', '"><script>'), /<script>/);
});

test('both Google Docs submit flows check sharing before saving', async () => {
  const prototype = await readFile(new URL('../public/app/src/prototype.js', import.meta.url), 'utf8');
  const writing = prototype.slice(prototype.indexOf("if(action==='submit-writing')"));
  assert.ok(writing.indexOf('confirmGoogleDocShared(linkUrl,trigger)') > -1);
  assert.ok(writing.indexOf('confirmGoogleDocShared(linkUrl,trigger)') < writing.indexOf("persistStudentWork(task,{mode:'submit',contentHtml:null,linkUrl"));
  const extra = prototype.slice(prototype.indexOf("if(trigger.dataset.action==='submit-student-extra')"));
  assert.ok(extra.indexOf('confirmGoogleDocShared(docsUrl,button)') > -1);
  assert.ok(extra.indexOf('confirmGoogleDocShared(docsUrl,button)') < extra.indexOf('authBridge.submitStudentExtraWork'));
});
