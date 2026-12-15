// advisor-crm.js (CRM của Tư vấn viên) được tách khỏi prototype.js và chỉ tải cho tài khoản
// Tư vấn. File đó đọc biến dùng chung qua `app.<tên>` = getter trong `advisorScope` của
// prototype.js. Nếu ai đổi tên/xoá một biến trong prototype.js mà quên advisorScope, lỗi chỉ
// hiện ra với Tư vấn viên trên web thật — test này bắt lỗi đó ngay ở CI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const prototype = readFileSync(new URL('../public/app/src/prototype.js', import.meta.url), 'utf8');
const advisor = readFileSync(new URL('../public/app/src/advisor-crm.js', import.meta.url), 'utf8');
const startup = readFileSync(new URL('../public/app/src/startup.js', import.meta.url), 'utf8');

const scopeStart = prototype.indexOf('const advisorScope = {');
const scopeBlock = prototype.slice(scopeStart, prototype.indexOf('\n  };', scopeStart));
const provided = new Set([...scopeBlock.matchAll(/get (\w+)\(\)/g)].map(match => match[1]));
const writable = new Set([...scopeBlock.matchAll(/set (\w+)\(/g)].map(match => match[1]));

test('advisorScope exists and exposes shared names', () => {
  assert.ok(scopeStart > 0, 'prototype.js must define advisorScope');
  assert.ok(provided.size > 10);
});

test('every app.<name> used by advisor-crm.js is provided by advisorScope', () => {
  const used = new Set([...advisor.matchAll(/\bapp\.(\w+)/g)].map(match => match[1]));
  const missing = [...used].filter(name => !provided.has(name));
  assert.deepEqual(missing, [], `advisorScope thiếu: ${missing.join(', ')}`);
});

test('advisor-crm.js only assigns shared names that advisorScope lets it write', () => {
  const assigned = new Set([...advisor.matchAll(/\bapp\.(\w+)\s*=(?!=)/g)].map(match => match[1]));
  const readOnly = [...assigned].filter(name => !writable.has(name));
  assert.deepEqual(readOnly, [], `advisorScope chưa có setter cho: ${readOnly.join(', ')}`);
});

test('every install hook is called from prototype.js exactly once, and only those', () => {
  const exported = [...advisor.matchAll(/export function (install\w+)\(/g)].map(match => match[1]);
  const called = [...prototype.matchAll(/advisorModule\?\.(install\w+)\(advisorScope\)/g)].map(match => match[1]);
  assert.ok(exported.length > 0);
  assert.deepEqual([...called].sort(), [...exported].sort());
  assert.equal(new Set(called).size, called.length);
});

test('startup.js loads advisor-crm.js only for advisors or the offline demo', () => {
  assert.match(startup, /needsAdvisor\s*=\s*!authBridge\?\.enabled\s*\|\|\s*accountRoles\.includes\('advisor'\)/);
  assert.match(startup, /needsAdvisor \? import\('\.\/advisor-crm\.js\?v=\d+'\) : null/);
  assert.match(startup, /\{ advisor: advisorModule \}/);
});
