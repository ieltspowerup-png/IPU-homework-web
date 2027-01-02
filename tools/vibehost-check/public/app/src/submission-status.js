// IPU — homework status rules (single source of truth).
//
// Pure functions only: no DOM, no global state, no Supabase. prototype.js
// gathers the data for one learner and one task, and these functions decide
// the status. Every screen (learner notebook, teacher home, advisor class
// progress) goes through prototype.js's submissionStatusFor /
// commitmentUnitStatusFor, which delegate here, so all roles see the same
// answer. Tested in tests/submission-status.test.mjs.
//
// Statuses:
//   'submitted'      handed in on time
//   'late'           handed in after the deadline
//   'missing'        not handed in (yet)
//   'not_applicable' the learner does not have to do this task
// A progress override written by staff may also return its own stored value.

export const DONE_STATUSES = Object.freeze(['submitted', 'late']);

export const isDone = status => DONE_STATUSES.includes(status);

// A task joins a "choose 1 of N" group through taskData.choiceGroupId.
export const choiceGroupIdOf = task => String(task?.taskData?.choiceGroupId || '').trim();

const valueOf = value => (typeof value === 'function' ? value() : value);

/**
 * Status of one task for one learner, before choice groups and deletions.
 * Checked in this order, first match wins:
 *   1. pathway-only task and the learner is not on the learning path → not_applicable
 *   2. a staff progress override                                     → its value
 *   3. the status stored on the submission row                       → that value
 *   4. the latest submitted version: on/before the due date → submitted, else late
 *   5. a submitted video link                                         → submitted
 *   6. otherwise                                                      → missing
 * `dueAt` may be a Date, null, or a function returning one (called only when needed).
 * Note: with no due date (null) a dated version counts as late — this keeps the
 * behaviour the app had before this module existed.
 */
export function ownSubmissionStatus({
  pathwayOnly = false,
  enrollmentCategory = 'single_course',
  overrideStatus = null,
  explicitStatus = null,
  latestSubmittedAt = null,
  dueAt = null,
  hasVideo = false,
} = {}) {
  if (pathwayOnly && enrollmentCategory !== 'learning_path') return 'not_applicable';
  if (overrideStatus) return overrideStatus;
  if (explicitStatus) return explicitStatus;
  if (latestSubmittedAt) return new Date(latestSubmittedAt) <= valueOf(dueAt) ? 'submitted' : 'late';
  if (hasVideo) return 'submitted';
  return 'missing';
}

/**
 * Final status of one task, applying curriculum deletion and choice groups.
 *   - A task deleted from the curriculum stays visible only if it was done;
 *     otherwise it no longer applies.
 *   - In a "choose 1 of N" group, once another option is done this one no
 *     longer applies.
 * `otherChoiceDone` may be a boolean or a function (called only when needed).
 */
export function taskStatus({ own, deletedFromCurriculum = false, inChoiceGroup = false, otherChoiceDone = false }) {
  if (deletedFromCurriculum && !isDone(own)) return 'not_applicable';
  if (!inChoiceGroup || isDone(own) || own === 'not_applicable') return own;
  return valueOf(otherChoiceDone) ? 'not_applicable' : own;
}

/**
 * Group tasks into commitment units: every task is its own unit, except that
 * all options of one choice group in one session form a single unit.
 * Order follows the first appearance of each unit.
 */
export function groupCommitmentUnits(tasks, groupIdOf = choiceGroupIdOf) {
  const units = [];
  const byKey = new Map();
  for (const task of tasks) {
    const groupId = groupIdOf(task);
    const key = groupId ? `${Number(task.session)}:${groupId}` : `task:${task.classId || ''}:${task.id}`;
    if (!byKey.has(key)) {
      const unit = { id: key, groupId, tasks: [] };
      byKey.set(key, unit);
      units.push(unit);
    }
    byKey.get(key).tasks.push(task);
  }
  return units;
}

/**
 * Status of a commitment unit from the statuses of its tasks:
 * any submitted → submitted; else any late → late;
 * all not_applicable → not_applicable; otherwise missing.
 */
export function commitmentUnitStatus(statuses) {
  if (statuses.includes('submitted')) return 'submitted';
  if (statuses.includes('late')) return 'late';
  return statuses.every(status => status === 'not_applicable') ? 'not_applicable' : 'missing';
}

/**
 * True when a learner handed in a new version after the teacher graded an
 * earlier one: some version has feedback, but the latest does not.
 */
export function awaitingRegrade({ latestVersionId, gradedVersionIds = [] }) {
  return Boolean(latestVersionId) && gradedVersionIds.length > 0 && !gradedVersionIds.includes(latestVersionId);
}
