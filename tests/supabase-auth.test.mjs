import assert from 'node:assert/strict';
import test from 'node:test';
import { createSignedUrlMap } from '../public/app/src/supabase-auth.js';

test('bulk signing deduplicates asset paths and preserves their URLs', async () => {
  const calls = [];
  const storage = {
    from(bucket) {
      return {
        async createSignedUrls(paths, expiresIn) {
          calls.push({ bucket, paths, expiresIn });
          return { data: paths.map(path => ({ path, signedUrl: `signed:${bucket}:${path}` })), error: null };
        },
      };
    },
  };

  const urls = await createSignedUrlMap(storage, 'private-assets', ['one.png', 'one.png', '', null, 'two.png']);

  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], { bucket: 'private-assets', paths: ['one.png', 'two.png'], expiresIn: 3600 });
  assert.equal(urls.get('one.png'), 'signed:private-assets:one.png');
  assert.equal(urls.get('two.png'), 'signed:private-assets:two.png');
});

test('bulk signing chunks large lists to bounded requests', async () => {
  const callSizes = [];
  const storage = {
    from() {
      return {
        async createSignedUrls(paths) {
          callSizes.push(paths.length);
          return { data: paths.map(path => ({ path, signedUrl: `signed:${path}` })), error: null };
        },
      };
    },
  };

  const urls = await createSignedUrlMap(storage, 'private-assets', Array.from({ length: 205 }, (_, index) => `file-${index}`));

  assert.deepEqual(callSizes, [100, 100, 5]);
  assert.equal(urls.size, 205);
});

test('bulk signing falls back to individual signing if bulk signing errors', async () => {
  const calls = { batch: 0, single: 0 };
  const storage = {
    from() {
      return {
        async createSignedUrls() {
          calls.batch += 1;
          return { data: null, error: new Error('bulk not supported') };
        },
        async createSignedUrl(path) {
          calls.single += 1;
          return { data: { signedUrl: `single:${path}` }, error: null };
        },
      };
    },
  };

  const urls = await createSignedUrlMap(storage, 'private-assets', ['one.png', 'two.png']);

  assert.deepEqual(calls, { batch: 1, single: 2 });
  assert.equal(urls.get('one.png'), 'single:one.png');
});

test('signed URLs are reused across realtime refresh snapshots until near expiry', async () => {
  let calls = 0;
  const cache = new Map();
  const storage = {
    from() {
      return {
        async createSignedUrls(paths) {
          calls += 1;
          return { data: paths.map(path => ({ path, signedUrl: `signed:${path}` })), error: null };
        },
      };
    },
  };

  const first = await createSignedUrlMap(storage, 'private-assets', ['essay.png'], 3600, cache);
  const second = await createSignedUrlMap(storage, 'private-assets', ['essay.png'], 3600, cache);

  assert.equal(calls, 1);
  assert.equal(first.get('essay.png'), second.get('essay.png'));
});
