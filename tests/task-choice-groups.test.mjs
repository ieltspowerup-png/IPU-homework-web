import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// The curriculum screens live in academic.js (split from prototype.js).
const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8")
  + await readFile(new URL("../public/app/src/academic.js", import.meta.url), "utf8");

test("Academic team can create and dissolve persisted one-of-N groups", () => {
  assert.match(prototype, /Gộp task · Học viên chọn 1/);
  assert.match(prototype, /Tạo nhóm chọn 1/);
  assert.match(prototype, /choiceGroupId:groupId,choiceGroupLabel:groupLabel/);
  assert.match(prototype, /Tách nhóm lựa chọn\?/);
  assert.match(prototype, /delete taskData\.choiceGroupId;delete taskData\.choiceGroupLabel/);
});

test("choice groups stay within one session, task kind, and marking mode", () => {
  assert.match(prototype, /Number\(task\.session\)===Number\(first\.session\)&&task\.type===first\.type&&task\.taskKind===first\.taskKind&&Boolean\(task\.requiresTeacherMarking\)===Boolean\(first\.requiresTeacherMarking\)/);
  assert.match(prototype, /scope:'all_active',classIds:\[\],includePastSessions:true/);
});

test("a submitted choice makes the other options not applicable and counts once", () => {
  // The rule itself is tested in submission-status.test.mjs.
  assert.match(prototype, /otherChoiceDone:\(\)=>choiceGroupTasksFor\(task,classId\)/);
  assert.match(prototype, /const commitmentTaskUnits = taskList =>/);
  assert.match(prototype, /commitmentUnitStatusFor\(studentId,unit,classId\)/);
  assert.match(prototype, /Không cần làm · đã hoàn thành một đề/);
  assert.match(prototype, /Bạn đã hoàn thành một đề trong nhóm này; các đề còn lại không cần nộp/);
});
