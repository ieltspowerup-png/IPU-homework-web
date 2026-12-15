import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  choiceGroupIdOf,
  commitmentUnitStatus,
  groupCommitmentUnits,
  isDone,
  ownSubmissionStatus,
  taskStatus,
} from "../public/app/src/submission-status.js";

const due = new Date("2026-12-10T23:59:00+07:00");
const before = "2026-12-10T20:00:00+07:00";
const after = "2026-12-11T08:00:00+07:00";

test("own status: pathway-only tasks do not apply to single-course learners", () => {
  assert.equal(ownSubmissionStatus({ pathwayOnly: true, enrollmentCategory: "single_course", latestSubmittedAt: before, dueAt: due }), "not_applicable");
  assert.equal(ownSubmissionStatus({ pathwayOnly: true, enrollmentCategory: "learning_path", latestSubmittedAt: before, dueAt: due }), "submitted");
});

test("own status: a staff override wins over everything except pathway rules", () => {
  assert.equal(ownSubmissionStatus({ overrideStatus: "submitted", explicitStatus: "missing", latestSubmittedAt: after, dueAt: due }), "submitted");
  assert.equal(ownSubmissionStatus({ pathwayOnly: true, enrollmentCategory: "single_course", overrideStatus: "submitted" }), "not_applicable");
});

test("own status: the status stored on the submission wins over version dates", () => {
  assert.equal(ownSubmissionStatus({ explicitStatus: "late", latestSubmittedAt: before, dueAt: due }), "late");
});

test("own status: version date decides on time versus late", () => {
  assert.equal(ownSubmissionStatus({ latestSubmittedAt: before, dueAt: due }), "submitted");
  assert.equal(ownSubmissionStatus({ latestSubmittedAt: due.toISOString(), dueAt: due }), "submitted", "exactly at the deadline is on time");
  assert.equal(ownSubmissionStatus({ latestSubmittedAt: after, dueAt: due }), "late");
});

test("own status: without a due date a dated version counts as late (existing behaviour)", () => {
  assert.equal(ownSubmissionStatus({ latestSubmittedAt: before, dueAt: null }), "late");
});

test("own status: a video link alone counts as submitted; nothing is missing", () => {
  assert.equal(ownSubmissionStatus({ hasVideo: true }), "submitted");
  assert.equal(ownSubmissionStatus({}), "missing");
  assert.equal(ownSubmissionStatus(), "missing");
});

test("own status: the due date is only computed when a version needs it", () => {
  let calls = 0;
  const dueAt = () => { calls += 1; return due; };
  ownSubmissionStatus({ explicitStatus: "submitted", dueAt });
  ownSubmissionStatus({ hasVideo: true, dueAt });
  assert.equal(calls, 0);
  assert.equal(ownSubmissionStatus({ latestSubmittedAt: before, dueAt }), "submitted");
  assert.equal(calls, 1);
});

test("task status: a task deleted from the curriculum only stays if it was done", () => {
  assert.equal(taskStatus({ own: "missing", deletedFromCurriculum: true }), "not_applicable");
  assert.equal(taskStatus({ own: "submitted", deletedFromCurriculum: true }), "submitted");
  assert.equal(taskStatus({ own: "late", deletedFromCurriculum: true }), "late");
});

test("task status: in a choose-1 group, another done option makes this one not applicable", () => {
  assert.equal(taskStatus({ own: "missing", inChoiceGroup: true, otherChoiceDone: true }), "not_applicable");
  assert.equal(taskStatus({ own: "missing", inChoiceGroup: true, otherChoiceDone: false }), "missing");
  assert.equal(taskStatus({ own: "submitted", inChoiceGroup: true, otherChoiceDone: true }), "submitted");
  assert.equal(taskStatus({ own: "missing", inChoiceGroup: false, otherChoiceDone: true }), "missing");
});

test("task status: sibling options are only checked when needed", () => {
  let calls = 0;
  const otherChoiceDone = () => { calls += 1; return true; };
  taskStatus({ own: "submitted", inChoiceGroup: true, otherChoiceDone });
  taskStatus({ own: "not_applicable", inChoiceGroup: true, otherChoiceDone });
  taskStatus({ own: "missing", inChoiceGroup: false, otherChoiceDone });
  assert.equal(calls, 0);
  assert.equal(taskStatus({ own: "missing", inChoiceGroup: true, otherChoiceDone }), "not_applicable");
  assert.equal(calls, 1);
});

test("commitment units: one unit per task, one per choice group within a session", () => {
  const group = id => ({ choiceGroupId: id });
  const tasks = [
    { id: "a", session: 1, classId: "K1" },
    { id: "b1", session: 2, classId: "K1", taskData: group("g") },
    { id: "c", session: 2, classId: "K1" },
    { id: "b2", session: 2, classId: "K1", taskData: group("g") },
    { id: "d1", session: 3, classId: "K1", taskData: group("g") },
  ];
  const units = groupCommitmentUnits(tasks);
  assert.deepEqual(units.map(unit => unit.tasks.map(task => task.id)), [["a"], ["b1", "b2"], ["c"], ["d1"]]);
  assert.deepEqual(units.map(unit => unit.groupId), ["", "g", "", "g"]);
});

test("commitment unit status: submitted beats late beats missing", () => {
  assert.equal(commitmentUnitStatus(["missing", "late", "submitted"]), "submitted");
  assert.equal(commitmentUnitStatus(["missing", "late"]), "late");
  assert.equal(commitmentUnitStatus(["missing", "not_applicable"]), "missing");
  assert.equal(commitmentUnitStatus(["not_applicable", "not_applicable"]), "not_applicable");
  assert.equal(commitmentUnitStatus([]), "not_applicable");
});

test("helpers: done statuses and choice group ids", () => {
  assert.equal(isDone("submitted"), true);
  assert.equal(isDone("late"), true);
  assert.equal(isDone("missing"), false);
  assert.equal(choiceGroupIdOf({ taskData: { choiceGroupId: "  g1 " } }), "g1");
  assert.equal(choiceGroupIdOf(null), "");
});

test("prototype.js delegates every status decision to submission-status.js", async () => {
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");
  assert.match(prototype, /^import \{[^}]*ownSubmissionStatus[^}]*\} from '\.\/submission-status\.js\?v=\d+';/);
  assert.match(prototype, /const rawSubmissionStatusFor = [^\n]*\n[\s\S]{0,400}return ownSubmissionStatus\(\{/);
  assert.match(prototype, /return taskStatus\(\{/);
  assert.match(prototype, /const commitmentTaskUnits = taskList => groupCommitmentUnits\(/);
  assert.match(prototype, /const commitmentUnitStatusFor = [^\n]*commitmentUnitStatus\(/);
  // The rules themselves must not be duplicated back into prototype.js.
  assert.doesNotMatch(prototype, /anotherDone\?'not_applicable':own/);
  assert.doesNotMatch(prototype, /new Date\(latest\.submittedAt\)<=dueFor/);
});

test('a new version after feedback waits for grading again', async () => {
  const { awaitingRegrade } = await import('../public/app/src/submission-status.js');
  assert.equal(awaitingRegrade({ latestVersionId: 'v2', gradedVersionIds: ['v1'] }), true);
  assert.equal(awaitingRegrade({ latestVersionId: 'v2', gradedVersionIds: ['v1', 'v2'] }), false);
  assert.equal(awaitingRegrade({ latestVersionId: 'v1', gradedVersionIds: [] }), false);
  assert.equal(awaitingRegrade({ latestVersionId: undefined, gradedVersionIds: ['v1'] }), false);
});
