// advisor-crm.js (Tư vấn viên), academic.js (Team học thuật) và teacher.js (Giáo viên) được tách khỏi prototype.js và chỉ
// tải cho tài khoản có vai trò đó. Các file này đọc biến dùng chung qua `app.<tên>` = getter trong
// `sharedScope` của prototype.js. Nếu ai đổi tên/xoá một biến trong prototype.js mà quên sharedScope,
// lỗi chỉ hiện ra với vai trò đó trên web thật — test này bắt lỗi đó ngay ở CI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(`../public/app/src/${name}`, import.meta.url), 'utf8');
const prototype = read('prototype.js');
const startup = read('startup.js');
const sorted = list => [...list].sort();

const scopeStart = prototype.indexOf('const sharedScope = {');
const scopeBlock = prototype.slice(scopeStart, prototype.indexOf('\n  };', scopeStart));
const getters = [...scopeBlock.matchAll(/get (\w+)\(\)/g)].map(match => match[1]);
const provided = new Set(getters);
const writable = new Set([...scopeBlock.matchAll(/set (\w+)\(/g)].map(match => match[1]));

test('sharedScope exists and exposes shared names once each', () => {
  assert.ok(scopeStart > 0, 'prototype.js must define sharedScope');
  assert.ok(provided.size > 10);
  assert.equal(provided.size, getters.length);
});

const modules = [
  { file: 'advisor-crm.js', role: 'advisor', variable: 'advisorModule', flag: 'needsAdvisor' },
  { file: 'academic.js', role: 'academic', variable: 'academicModule', flag: 'needsAcademic' },
  { file: 'teacher.js', role: 'teacher', variable: 'teacherModule', flag: 'needsTeacher' },
];

for (const { file, role, variable, flag } of modules) {
  const source = read(file);

  test(`every app.<name> used by ${file} is provided by sharedScope`, () => {
    const used = new Set([...source.matchAll(/\bapp\.(\w+)/g)].map(match => match[1]));
    const missing = [...used].filter(name => !provided.has(name));
    assert.deepEqual(missing, [], `sharedScope thiếu: ${missing.join(', ')}`);
  });

  test(`${file} only assigns shared names that sharedScope lets it write`, () => {
    const assigned = new Set([...source.matchAll(/\bapp\.(\w+)\s*=(?!=)/g)].map(match => match[1]));
    const readOnly = [...assigned].filter(name => !writable.has(name));
    assert.deepEqual(readOnly, [], `sharedScope chưa có setter cho: ${readOnly.join(', ')}`);
  });

  test(`every install hook of ${file} is called from prototype.js exactly once, and only those`, () => {
    const exported = [...source.matchAll(/export function (install\w+)\(/g)].map(match => match[1]);
    const called = [...prototype.matchAll(new RegExp(`${variable}\\?\\.(install\\w+)\\(sharedScope\\)`, 'g'))].map(match => match[1]);
    assert.ok(exported.length > 0);
    assert.deepEqual(sorted(called), sorted(exported));
  });

  test(`forwarding functions in prototype.js match the screens exported by ${file}`, () => {
    const exported = [...source.matchAll(/export function (?!install)(\w+)\(/g)].map(match => match[1]);
    const forwarded = [...prototype.matchAll(new RegExp(`function (\\w+)\\(\\.\\.\\.args\\)\\{return ${variable}\\.(\\w+)\\(\\.\\.\\.args\\);\\}`, 'g'))];
    forwarded.forEach(match => assert.equal(match[1], match[2]));
    assert.deepEqual(sorted(forwarded.map(match => match[1])), sorted(exported));
  });

  test(`startup.js loads ${file} only for the ${role} role or the offline demo`, () => {
    assert.match(startup, new RegExp(`${flag}\\s*=\\s*!authBridge\\?\\.enabled\\s*\\|\\|\\s*accountRoles\\.includes\\('${role}'\\)`));
    assert.match(startup, new RegExp(`${flag} \\? import\\('\\./${file.replace('.', '\\.')}\\?v=\\d+'\\) : null`));
    assert.match(startup, new RegExp(`\\b${role}: ${variable}\\b`));
  });
}
