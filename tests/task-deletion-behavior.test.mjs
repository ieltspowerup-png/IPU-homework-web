import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// The curriculum screens live in academic.js (split from prototype.js).
const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8")
  + await readFile(new URL("../public/app/src/academic.js", import.meta.url), "utf8");
const authBridge = await readFile(new URL("../public/app/src/supabase-auth.js", import.meta.url), "utf8");

test("Academic task management exposes one delete action, not archive and restore", () => {
  assert.match(prototype, /button\('Xóa task','delete-master-task'/);
  assert.doesNotMatch(prototype, /archive-master-task|restore-master-task|confirm-archive-master-task/);
  assert.doesNotMatch(prototype, /'Ẩn task'|'Xóa hẳn'/);
});

test("ACA curriculum trash deletes immediately without a confirmation modal", () => {
  const start = prototype.indexOf("// The ACA curriculum trash action intentionally deletes immediately");
  const end = prototype.indexOf("document.addEventListener('click', async event =>", start);
  const handler = prototype.slice(start, end);

  assert.notEqual(start, -1);
  assert.match(handler, /data-action="request-delete-curriculum"/);
  assert.match(handler, /await authBridge\.deleteCurriculum\(\{curriculumId\}\)/);
  assert.match(handler, /if\(used\.length\)/);
  assert.doesNotMatch(handler, /modal\(/);
});

test("deleting a curriculum task removes it from assignments but retains linked submissions", () => {
  assert.match(prototype, /setMasterTaskLifecycle\(\{masterTaskId:task\.remoteTaskId,archivedAt,commitmentEligible:false\}\)/);
  assert.match(prototype, /const deletedFromCurriculum = Boolean\(localizedTask\.archivedAt \|\| masterTask\?\.archivedAt\)/);
  assert.match(prototype, /rawSubmissionStatusFor\(currentStudentId\(\),task,classId\)/);
  assert.match(prototype, /rosterForClass\(classId\)\.some\(student=>\['submitted','late'\]\.includes\(rawSubmissionStatusFor\(student\.id,task,classId\)\)\)/);
  // The rule itself is tested in submission-status.test.mjs.
  assert.match(prototype, /deletedFromCurriculum:Boolean\(task\.deletedFromCurriculum\)/);
  assert.match(prototype, /Học viên đã nộp vẫn xem được bài và feedback/);
  assert.match(authBridge, /async setMasterTaskLifecycle/);
  assert.doesNotMatch(authBridge, /async deleteMasterTask/);
});

// Decided 2026-12-10: per-session progress in the learner notebook (and its
// bookmarks) ignores tasks with commitmentEligible === false, matching the
// overall commitment progress.
test("deleted historical tasks no longer count toward homework commitment progress", () => {
  assert.match(prototype, /task\.commitmentEligible!==false&&\(!task\.pathwayOnly\|\|enrollmentCategory\(studentId,classId\)==='learning_path'\)/);
  assert.match(prototype, /commitmentTaskUnits\(list\.filter\(task=>task\.commitmentEligible!==false\)\)/);
});
