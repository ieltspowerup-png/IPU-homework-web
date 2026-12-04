import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const projectRoot = new URL("../", import.meta.url);
const builtAppRoot = new URL("../dist/client/app/", import.meta.url);

test("build emits the IPU application shell and all referenced assets", async () => {
  const html = await readFile(new URL("index.html", builtAppRoot), "utf8");

  assert.match(html, /<html lang="vi">/i);
  assert.match(html, /<title>IPU — IELTS Power Up<\/title>/i);
  assert.match(html, /<div id="app" aria-busy="true">/i);
  assert.match(html, /<div id="modal-root"><\/div>/i);
  assert.match(html, /<div id="toast" role="status" aria-live="polite"><\/div>/i);
  assert.match(html, /\.\/src\/startup\.js\?v=/i);
  assert.doesNotMatch(html, /Your site is taking shape|react-loading-skeleton/i);

  const assetPaths = [...html.matchAll(/(?:href|src)="\.\/([^"?#]+)/g)]
    .map((match) => match[1]);
  assert.ok(assetPaths.length > 10, "the app shell should include its styles and entry script");
  await Promise.all(assetPaths.map((asset) => access(new URL(asset, builtAppRoot))));
});

test("framework home route redirects to the static IPU app", async () => {
  const page = await readFile(new URL("app/page.tsx", projectRoot), "utf8");
  const layout = await readFile(new URL("app/layout.tsx", projectRoot), "utf8");
  const manifest = await readFile(new URL(".openai/hosting.json", projectRoot), "utf8");
  const hosting = JSON.parse(manifest);
  await access(new URL("dist/server/index.js", projectRoot));

  assert.match(page, /import\s*\{\s*redirect\s*\}\s*from\s*["']next\/navigation["']/);
  assert.match(page, /redirect\(["']\/app\/["']\)/);
  assert.match(layout, /<html lang="vi">/);
  assert.equal(hosting.project_id, "appgprj_6a6e1c392ff48191b4b9ec29060cb276");
  assert.equal(hosting.static, undefined, "the Site is deployed as a Vinext Worker");
});

test("student extra inbox counts submitted work by skill and colors each type", async () => {
  const appRoot = new URL("../public/app/", import.meta.url);
  const [prototype, styles] = await Promise.all([
    readFile(new URL("src/prototype.js", appRoot), "utf8"),
    readFile(new URL("extra-inbox.css", appRoot), "utf8"),
  ]);

  assert.match(prototype, /studentExtraSubmittedCounts/);
  assert.match(prototype, /<b>Nộp bài thêm<\/b>/);
  assert.match(prototype, /Speak <b>\$\{counts\.speaking\}/);
  assert.match(prototype, /Task 1 <b>\$\{counts\.wt1\}/);
  assert.match(prototype, /Task 2 <b>\$\{counts\.wt2\}/);
  assert.match(styles, /\.notebook-extra-counts \.is-speaking/);
  assert.match(styles, /\.notebook-extra-counts \.is-wt1/);
  assert.match(styles, /\.notebook-extra-counts \.is-wt2/);
  assert.match(styles, /\.notebook-course-actions \.notebook-bookmark--extra\{[^}]*flex-direction:row/);
  assert.match(styles, /\.notebook-extra-counts\{[^}]*flex-wrap:nowrap/);
  assert.match(styles, /\.notebook-bookmark--extra>\.notebook-extra-counts\{[\s\S]*?height:auto!important;[\s\S]*?overflow:visible!important/);
  assert.match(styles, /\.notebook-bookmark--extra>\.notebook-extra-counts>span\{flex:0 0 auto\}/);
  assert.match(styles, /\.notebook-course-actions \.notebook-bookmark--extra,\s*\.notebook-course-actions \.notebook-bookmark--extra\.active\{[^}]*width:max-content!important/s);
  assert.match(styles, /\.notebook-course-actions \.notebook-bookmark--extra>b\{font-size:16px/);
  assert.match(styles, /\.notebook-course-actions \.notebook-resource-button \.class-resource-folder\{[^}]*height:56px/);
  const html = await readFile(new URL("index.html", appRoot), "utf8");
  assert.match(await readFile(new URL("../public/app/css-order.txt", import.meta.url), "utf8"), /^extra-inbox\.css$/m);
});

test("student submission history uses inline hold-to-confirm without a confirmation popup", async () => {
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");
  const styles = await readFile(new URL("../public/app/operations.css", import.meta.url), "utf8");
  const results = prototype.slice(prototype.indexOf("results = function()"));
  const submissionsSection = results.slice(results.indexOf("const submissionsSection="), results.indexOf("return `<div class=\"student-result-columns\">"));

  assert.match(submissionsSection, /button\('Xóa version','confirm-delete-submission-version'/);
  assert.doesNotMatch(submissionsSection, /request-delete-submission-version/);
  assert.match(styles, /\.student-submission-version>\.hold-ring/);
  assert.match(prototype, /const trigger=event\.target\.closest\('\[data-action="request-delete-submission-version"\],\[data-action="confirm-delete-submission-version"\]'\)/);
});

test("teacher version picker deletes directly with hold-to-confirm", async () => {
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");
  const picker = prototype.slice(prototype.indexOf("const openMarkingVersionPicker ="), prototype.indexOf("document.addEventListener('click',async event=>", prototype.indexOf("const openMarkingVersionPicker =")));

  assert.match(picker, /button\('Xóa version','confirm-delete-submission-version'/);
  assert.doesNotMatch(picker, /request-delete-submission-version/);
});

test("teacher submission-time view shows one cross-session queue with earliest pending work first", async () => {
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");
  const viewStart = prototype.indexOf("if(view==='by-submission'){");
  const view = prototype.slice(viewStart, prototype.indexOf("if(view==='by-task')", viewStart));

  assert.match(view, /const submittedEntries=tasks\.flatMap/);
  assert.doesNotMatch(view, /selectedSession|marking-session-sidebar|select-teacher-marking-session/);
  assert.match(view, /const completedOrder=Number\(left\.marked\)-Number\(right\.marked\)/);
  assert.match(view, /String\(left\.latest\.submittedAt\)\.localeCompare\(String\(right\.latest\.submittedAt\)\)/);
  assert.match(view, /bài chưa chấm ở trên, đã chấm ở cuối/);
});

test("teacher class information omits the curriculum summary banner", async () => {
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");
  const wrapperStart = prototype.indexOf("const teacherClassDetailWithCurriculumPointer =");
  const wrapper = prototype.slice(wrapperStart, prototype.indexOf("const advisorClassDetailWithCurriculumPointer =", wrapperStart));

  assert.match(wrapper, /if\(state\.route==='classes'\|\|state\.role==='teacher'\)return html/);
  assert.match(wrapper, /class-curriculum-banner/);
});

test("student feedback overview keeps counts without the redundant version note", async () => {
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");

  assert.match(prototype, /<h1>Kết quả & feedback<\/h1><p>\$\{courseEntries\.length\} feedback bài theo khóa học · \$\{extraEntries\.length\} feedback bài nộp thêm\.<\/p>/);
  assert.doesNotMatch(prototype, /Mỗi feedback gắn đúng Version bạn đã nộp/);
});

test("Task 2 title, prompt, and essay share the writing editor surface", async () => {
  const appRoot = new URL("../public/app/", import.meta.url);
  const [prototype, styles] = await Promise.all([
    readFile(new URL("src/prototype.js", appRoot), "utf8"),
    readFile(new URL("extra-inbox.css", appRoot), "utf8"),
  ]);

  assert.match(prototype, /student-extra-writing-editor--task2[^\"]*" aria-label="Bài viết của bạn">\$\{taskTitle\}/);
  assert.match(prototype, /const standaloneTitle=draft\.type==='wt2'\?''/);
  assert.match(styles, /\.student-extra-task-title\{[^}]*border-bottom:1px solid/);
  assert.match(styles, /\.student-extra-task-prompt\{[^}]*border-bottom:1px solid/);
  assert.match(styles, /\.student-extra-writing-editor--task2 \.student-extra-task-prompt textarea/);
});

test("slide completion keeps the teacher prompt locked and grades the learner answer in the Writing workspace", async () => {
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");

  assert.ok(prototype.includes('class="slide-answer-prompt" contenteditable="false"'));
  assert.ok(prototype.includes('id="slide-answer" lang="en" spellcheck="true"'));
  assert.ok(prototype.includes("task.taskKind==='slides'?document.querySelector('#slide-answer')"));
  assert.ok(prototype.includes("markingWithSlideCompletion({...task,type:'wt2'})"));
  assert.ok(prototype.includes('mark-context-slide-prompt'));
  assert.ok(prototype.includes("gallery.className='slide-answer-prompt-gallery'"));
  assert.ok(prototype.includes("promptImages.forEach(image=>gallery.append(image))"));
  assert.match(prototype, /\.slide-answer-prompt-gallery\{display:flex;flex-direction:row/);
});

test("student home shows the last class session that has already happened and opens that notebook session", async () => {
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");
  const styles = await readFile(new URL("../public/app/role-theme.css", import.meta.url), "utf8");

  assert.match(prototype, /scheduledDates=hasClass\?sessionDates\(classId\):\[\]/);
  assert.match(prototype, /notebookDateFormatter\.format\(sessionDate\)<today\?index\+1:latest/);
  assert.match(prototype, /HÔM NAY ĐANG LÀ/);
  assert.match(prototype, /Đi tới buổi/);
  assert.match(prototype, /<div class="welcome-heading-row"><div class="welcome-title"><p>Chào mừng trở lại lớp<\/p><h1>\$\{escape\(name\)\}<\/h1><\/div>\$\{studyProgress\}<\/div>/);
  assert.match(prototype, /<div class="welcome-hero-bottom"><div class="welcome-hero-skills">[\s\S]*?class="commitment-banner \$\{tone\}"/);
  assert.match(prototype, /data-action="open-held-notebook-session" data-session="\$\{lastHeldSession\}"/);
  assert.match(prototype, /aria-label="Mở Sổ tay học tập tại Buổi \$\{lastHeldSession\}"/);
  assert.match(prototype, /state\.studentExtraInbox=false;state\.studentExtraCompose=false;state\.studentExtraViewing='';state\.notebookTaskId='';[\s\S]*?rememberNotebookPage\(studentId,classId,session\);go\('course'\)/);
  assert.match(styles, /button\.welcome-study-progress\s*\{/);
  assert.match(styles, /\.welcome-heading-row\s*\{/);
  assert.match(styles, /\.welcome-hero-bottom\s*\{/);
  assert.match(styles, /linear-gradient\(110deg,#0b4f9b,#064383\)/);
  const html = await readFile(new URL("../public/app/index.html", import.meta.url), "utf8");
  const startup = await readFile(new URL("../public/app/src/startup.js", import.meta.url), "utf8");
  assert.match(await readFile(new URL("../public/app/css-order.txt", import.meta.url), "utf8"), /^role-theme\.css$/m);
  assert.match(html, /startup\.js\?v=49/);
  assert.match(startup, /prototype\.js\?v=190/);
});

test("student notebook sessions use per-task segmented rings based on the learner's submissions", async () => {
  const appRoot = new URL("../public/app/", import.meta.url);
  const [prototype, styles, sharedStyles] = await Promise.all([
    readFile(new URL("src/prototype.js", appRoot), "utf8"),
    readFile(new URL("operations.css", appRoot), "utf8"),
    readFile(new URL("session-glass.css", appRoot), "utf8"),
  ]);

  assert.match(prototype, /completed=list\.filter\(task=>\['submitted','late'\]\.includes\(submissionStatusFor\(studentId,task,classId\)\)\)\.length/);
  assert.match(prototype, /tone:completed===list\.length&&list\.length\?'done':completed\?'started':'todo'/);
  assert.match(prototype, /aria-label="Buổi \$\{item\.session\}: \$\{item\.completed\} trên \$\{item\.list\.length\} bài đã hoàn thành"/);
  assert.match(prototype, /const learnerSessionProgressRing = \(tasks,studentId,classId\)/);
  assert.match(prototype, /const arcs=tasks\.length===1\?`<circle/);
  assert.match(prototype, /strokeWidth=count>=12\?3\.2:4\.2,step=circumference\/count,gap=Math\.min\(7\.2,Math\.max\(5\.6,step\*\.19\)\),dash=Math\.max\(\.7,step-gap\)/);
  assert.match(prototype, /stroke="\$\{submitted\?'#20a45b':'#c8d3dd'\}"/);
  assert.match(prototype, /student-notebook-ring-list/);
  assert.match(prototype, /class="notebook-bookmark student-notebook-ring-option[\s\S]*?\$\{learnerSessionProgressRing\(item\.list,studentId,classId\)\}/);
  assert.match(prototype, /task\.pathwayOnly\|\|pathway/);
  assert.match(styles, /\.learning-notebook__bookmarks\.student-notebook-ring-list \.student-notebook-ring-option/);
  assert.match(styles, /\.notebook-session-ring\{position:absolute;inset:0/);
  assert.match(sharedStyles, /\.learning-notebook:not\(\.learning-notebook--task\) \{ grid-template-columns:82px minmax\(0,1fr\)!important; \}/);
  assert.match(sharedStyles, /\.learning-notebook__bookmarks\.student-notebook-ring-list \.notebook-bookmark\.student-notebook-ring-option\.active/);
  assert.match(sharedStyles, /\.notebook-session-ring \{\s*inset:0!important; display:block!important; width:54px!important; height:54px!important/);
  assert.match(sharedStyles, /\.student-notebook-ring-center \{\s*inset:auto!important; display:grid!important; place-items:center!important; width:36px!important; height:36px!important/);
  assert.match(sharedStyles, /active \.student-notebook-ring-center \{ background:#0759a2!important; color:#fff!important/);
  assert.match(sharedStyles, /\.learning-notebook__bookmark-rail \.notebook-session-jump input \{[^}]*height:34px!important/);
  assert.match(sharedStyles, /\.learning-notebook__bookmark-rail \.notebook-session-jump label \{[^}]*white-space:nowrap!important/);
});

test("teacher session rings separate multi-submission ticks and make the selected session obvious", async () => {
  const appRoot = new URL("../public/app/", import.meta.url);
  const [prototype, styles] = await Promise.all([
    readFile(new URL("src/prototype.js", appRoot), "utf8"),
    readFile(new URL("session-glass.css", appRoot), "utf8"),
  ]);

  assert.match(prototype, /const markingSessionProgressRing = items => \{[\s\S]*?items\.length===1\?`<circle/);
  assert.match(prototype, /strokeWidth=count>=12\?3\.2:4\.2,step=circumference\/count,gap=Math\.min\(7\.2,Math\.max\(5\.6,step\*\.19\)\)/);
  assert.match(styles, /\.marking-session-picker--rings \.marking-session-ring-option\.active>span \{ background:#0759a2!important; color:#fff!important/);
});

test("student extra submission button precedes class resources in the notebook header", async () => {
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");

  assert.match(prototype, /actions\.append\(extraButton\);if\(resourceButton\)actions\.append\(resourceButton\)/);
});

test("Product Guide follows the active role and tab with a feature spotlight", async () => {
  const [prototype, styles, html] = await Promise.all([
    readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8"),
    readFile(new URL("../public/app/product-tour.css", import.meta.url), "utf8"),
    readFile(new URL("../public/app/index.html", import.meta.url), "utf8"),
  ]);

  assert.match(prototype, /state\.productTour=\{role:state\.role,route:state\.route,step:0\}/);
  assert.match(prototype, /productGuideTargets\[state\.route\]/);
  assert.match(prototype, /certificate:\['\.certificate-form','\.certificate-preview','\.certificate-pages'\]/);
  assert.match(prototype, /results:\['\.student-feedback-column','\.student-feedback-column-body','\.student-submission-management'/);
  assert.match(prototype, /main \.page article,main \.page section,main \.page \.card/);
  assert.match(prototype, /productGuideTarget\(\)/);
  assert.match(prototype, /ipu-guide-shade--top/);
  assert.match(prototype, /setTimeout\(syncProductGuideSpotlight,0\)/);
  assert.match(prototype, /queue:\['\.teacher-home-panel--priority','\.teacher-home-panel--new','\.teacher-home-panel--mark-due'\]/);
  assert.match(prototype, /product-tour-next/);
  assert.match(prototype, /data-action="nav"\]\[data-route\]/);
  assert.doesNotMatch(prototype, /ipu-guide__roles|ipu-guide__index/);
  assert.match(styles, /\.ipu-guide-shade\{[^}]*rgb\(8 20 38 \/ 76%\)/);
  assert.match(styles, /\.ipu-guide-spotlight\{/);
  assert.match(await readFile(new URL("../public/app/css-order.txt", import.meta.url), "utf8"), /^product-tour\.css$/m);
});

test("application uses a viewport frame with independent feedback and history scrollers", async () => {
  const appRoot = new URL("../public/app/", import.meta.url);
  const [styles, html] = await Promise.all([
    readFile(new URL("mobile-responsive.css", appRoot), "utf8"),
    readFile(new URL("index.html", appRoot), "utf8"),
  ]);

  assert.match(styles, /body,\s*#app\s*\{\s*height:\s*100%;\s*overflow:\s*hidden/);
  assert.match(styles, /\.student-feedback-column-body\s*\{[\s\S]*?overflow-y:\s*auto/);
  assert.match(styles, /\.student-submission-list\s*\{[\s\S]*?overflow-y:\s*auto/);
  assert.match(styles, /\.table-wrap\s*\{[\s\S]*?max-height:/);
  assert.match(await readFile(new URL("../public/app/css-order.txt", import.meta.url), "utf8"), /^mobile-responsive\.css$/m);
});

test("certificate page keeps its form fixed while only the PDF preview scrolls", async () => {
  const styles = await readFile(new URL("../public/app/mobile-responsive.css", import.meta.url), "utf8");
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");

  assert.match(prototype, /class="certificate-workspace"[\s\S]*?class="certificate-form card"[\s\S]*?class="certificate-preview card"/);
  assert.match(styles, /\.page:has\(\.certificate-workspace\)\s*\{[^}]*overflow:\s*hidden/);
  assert.match(styles, /\.certificate-pages\s*\{[^}]*overflow-y:\s*auto/);
  assert.match(styles, /\.certificate-form\s*\{[^}]*align-self:\s*start/);
});

test("student feedback columns reserve a clipped list viewport without clipping each session", async () => {
  const styles = await readFile(new URL("../public/app/mobile-responsive.css", import.meta.url), "utf8");

  assert.match(styles, /\.student-feedback-column > header\s*\{[^}]*flex:\s*0 0 auto/);
  assert.match(styles, /\.student-feedback-column-body\s*\{[^}]*flex:\s*1 1 0%;[\s\S]*?overflow-y:\s*auto/);
  assert.match(styles, /\.student-feedback-session-group\s*\{[^}]*min-height:\s*max-content;[\s\S]*?overflow:\s*visible/);
});

test("student dashboard keeps the page fixed and scrolls large boxes independently", async () => {
  const styles = await readFile(new URL("../public/app/mobile-responsive.css", import.meta.url), "utf8");

  assert.match(styles, /\.page:has\(\.welcome-journey\)\s*\{[^}]*overflow:\s*hidden/);
  assert.match(styles, /\.page:has\(\.welcome-journey\)\s*>\s*\.two\s*>\s*\.card,[\s\S]*?\{[^}]*overflow-y:\s*auto/);
  assert.match(styles, /\.page:has\(\.welcome-journey\)\s*>\s*\.welcome-journey\s*\{[^}]*overflow:\s*hidden/);
  assert.doesNotMatch(styles, /\.page:has\(\.welcome-journey\)\s*>\s*\.welcome-journey\s*\{[^}]*overflow-y:\s*auto/);
});

test("teacher student directory keeps search filters fixed and scrolls only results", async () => {
  const appRoot = new URL("../public/app/", import.meta.url);
  const [styles, html, prototype] = await Promise.all([
    readFile(new URL("mobile-responsive.css", appRoot), "utf8"),
    readFile(new URL("index.html", appRoot), "utf8"),
    readFile(new URL("src/prototype.js", appRoot), "utf8"),
  ]);

  assert.match(prototype, /class="teacher-student-filters"[\s\S]*?class="teacher-student-directory" id="student-results"/);
  assert.match(styles, /\.shell:has\(\.teacher-student-filters\)\s*\{[^}]*height:\s*100dvh;[^}]*overflow:\s*hidden/);
  assert.match(styles, /\.page:has\(\.teacher-student-filters\)\s*\{[^}]*display:\s*flex;[^}]*overflow:\s*hidden/);
  assert.match(styles, /\.teacher-student-directory\s*\{[^}]*flex:\s*1 1 0%;[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto/);
  assert.match(await readFile(new URL("../public/app/css-order.txt", import.meta.url), "utf8"), /^mobile-responsive\.css$/m);
});

test("teacher marking page uses the viewport without scrolling the whole page", async () => {
  const styles = await readFile(new URL("../public/app/mobile-responsive.css", import.meta.url), "utf8");

  assert.match(styles, /\.shell:has\(\.teacher-marking-hub\)\s*\{[^}]*height:\s*100dvh;[^}]*overflow:\s*hidden/);
  assert.match(styles, /\.page:has\(\.teacher-marking-hub\)\s*\{[^}]*height:\s*100%;[^}]*overflow:\s*hidden/);
  assert.match(styles, /\.teacher-marking-hub\s*\{[^}]*grid-template-rows:\s*auto minmax\(0, 1fr\);[^}]*min-height:\s*0;[^}]*overflow:\s*hidden/);
  assert.match(styles, /\.teacher-marking-class\.open > \.session-body\.marking-session-browser\s*\{[^}]*height:\s*auto !important/);
  assert.match(styles, /\.teacher-marking-class\.open > \.session-body\.marking-session-browser \.marking-session-detail\s*\{[^}]*overflow-x:\s*hidden/);
});

test("teacher feedback deletion uses normal delete and preserves the distinct red teacher font", async () => {
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");
  const styles = await readFile(new URL("../public/app/operations.css", import.meta.url), "utf8");

  assert.doesNotMatch(prototype, /markTeacherEssayRangeDeleted|teacherEssayDeletionRange|teacherDeletionInputTypes|data-teacher-deletion/);
  assert.match(prototype, /teacherFeedbackStyle=\{font:'Arial',color:'#c62828'\}/);
  assert.match(prototype, /authored\.style\.fontFamily=teacherFeedbackStyle\.font;authored\.style\.color=teacherFeedbackStyle\.color/);
  assert.match(prototype, /if\(!insertionRange\.collapsed\)\{insertionRange\.deleteContents\(\);insertionRange\.collapse\(true\);\}/);
  assert.match(prototype, /contentHtml:editedHtml/);
  assert.match(prototype, /const reviewed=feedback\.editedHtml\|\|original/);
  assert.match(styles, /\.teacher-editor #teacher-essay \{ font-family:Georgia,"Times New Roman",serif; \}/);
  assert.doesNotMatch(styles, /#teacher-essay del,[^\{]*\{[^}]*text-decoration:line-through/);
});

test("typing over selected student text replaces it with teacher-authored feedback", async () => {
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");

  assert.match(prototype, /teacherReplacementInputTypes=new Set\(\['insertText','insertReplacementText'\]\)/);
  assert.match(prototype, /teacherReplacementInputTypes\.has\(event\.inputType\)[\s\S]*?insertionRange\.deleteContents\(\)[\s\S]*?insertTeacherAuthoredText\(editor,event\.data,insertionRange\)/);
  assert.doesNotMatch(prototype, /markTeacherEssayRangeDeleted|teacherEssayCrossedTextSelector/);
});

test("teacher typing and IME input are tagged with teacher feedback styling", async () => {
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");

  assert.match(prototype, /markTeacherAuthoredInput=\(editor,event\)=>\{[\s\S]*?authored\.dataset\.teacherAuthored='true'[\s\S]*?insertBefore\(authored,inserted\)/);
  assert.match(prototype, /insertTeacherAuthoredText=\(editor,text,range\)=>\{[\s\S]*?authored\.dataset\.teacherAuthored='true'[\s\S]*?range\.insertNode\(authored\)/);
  assert.match(prototype, /event\.preventDefault\(\);[\s\S]*?insertTeacherAuthoredText\(editor,event\.data,insertionRange\)/);
  assert.match(prototype, /compositionstart',event=>\{[\s\S]*?if\(!editor\|\|!selection\?\.rangeCount\)return;[\s\S]*?if\(!range\.collapsed\)\{range\.deleteContents\(\);range\.collapse\(true\);\}[\s\S]*?authored\.dataset\.teacherAuthored='true'[\s\S]*?teacherEssayComposition=\{editor,authored,beforeSnapshot\}/);
  assert.match(prototype, /compositionend',event=>\{[\s\S]*?recordTeacherEssayUndo\(composition\.beforeSnapshot\)[\s\S]*?scheduleTeacherFeedbackDraftSave\(\)/);
  assert.doesNotMatch(prototype, /markTeacherEssayRangeDeleted|teacherEssayRangeHasStudentText|moveTeacherEssayCaretOutsideCrossedText/);
  assert.doesNotMatch(prototype, /markExistingTeacherAuthoredText|font\[color\],\[style\*="color:"\]/);
  assert.match(prototype, /if\(essay\)\{if\(teacherEssayComposition\?\.editor===essay\|\|event\.isComposing\)return;const beforeSnapshot=teacherEssayPendingInputSnapshot;teacherEssayPendingInputSnapshot=null;markTeacherAuthoredInput\(essay,event\);recordTeacherEssayUndo\(beforeSnapshot\);scheduleTeacherFeedbackDraftSave\(\);return/);
});

test("teacher feedback undo and redo restore normal editor changes", async () => {
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");

  assert.match(prototype, /teacherEssayUndoStack=\[\],teacherEssayRedoStack=\[\]/);
  assert.match(prototype, /recordTeacherEssayUndo\(beforeSnapshot\)/);
  assert.match(prototype, /keydown',event=>\{[\s\S]*?const handled=event\.shiftKey\?redoTeacherEssayChange\(editor\):undoTeacherEssayChange\(editor\);if\(!handled\)return/);
  assert.doesNotMatch(prototype, /Drafts saved before custom undo existed|data-teacher-deletion/);
  assert.match(prototype, /tool\.dataset\.teacherFormat==='undo'[\s\S]*?undoTeacherEssayChange\(editor\)/);
  assert.match(prototype, /document\.addEventListener\('paste',event=>\{[\s\S]*?pasteTeacherEssayContent\(editor,event\.clipboardData\)/);
  assert.match(prototype, /teacherEssayClipboardFragment=\(editor,clipboard\)=>\{[\s\S]*?authored\.dataset\.teacherAuthored='true'/);
  assert.match(prototype, /if\(!insertionRange\.collapsed\)\{insertionRange\.deleteContents\(\);insertionRange\.collapse\(true\);\}/);
});

test("deleting a comment clears every highlighted fragment linked to that comment", async () => {
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");

  assert.match(prototype, /const wrapRange=\(range\)=>\{[\s\S]*?marker\.dataset\.commentId=id[\s\S]*?rangesToWrap=\[\.\.\.ranges\]\.sort\(compareFeedbackRanges\)\.reverse\(\);rangesToWrap\.forEach\(wrapRange\)/);
  assert.match(prototype, /if\(action\?\.dataset\.action==='delete-comment'\)[\s\S]*?querySelectorAll\(`#teacher-essay \[data-comment-id="\$\{id\}"\]`\)/);
});

test("comment feedback visually links the selected passage and its matching card", async () => {
  const styles = await readFile(new URL("../public/app/comment-link-visual.css", import.meta.url), "utf8");
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../public/app/index.html", import.meta.url), "utf8");

  assert.match(await readFile(new URL("../public/app/css-order.txt", import.meta.url), "utf8"), /^comment-link-visual\.css$/m);
  assert.match(prototype, /#teacher-essay \.comment-anchor\[data-comment-id\]/);
  assert.match(prototype, /#comment-list article\[data-comment-id\]/);
  assert.match(prototype, /document\.addEventListener\('pointerover'/);
  assert.match(prototype, /document\.addEventListener\('focusin'/);
  assert.match(prototype, /svg\.id='ipu-comment-link-overlay'/);
  assert.match(styles, /#ipu-comment-link-overlay\s*\{[^}]*position:\s*fixed/);
  assert.match(styles, /@media\s*\(max-width:\s*1100px\)/);
  assert.match(styles, /prefers-reduced-motion:\s*reduce/);
});

test("feedback PDF preserves highlight colors and keeps comment numbers legible in print", async () => {
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");

  assert.match(prototype, /anchor\.style\.setProperty\('--pdf-comment-color',color\)/);
  assert.match(prototype, /html,body,\.pdf-comment-anchor,\.pdf-feedback-comment-marker\{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important/);
  assert.match(prototype, /\.pdf-comment-anchor\{background-color:#fff3a8!important;border-bottom:1\.5px solid #947000/);
  assert.match(prototype, /\.pdf-feedback-comment-marker\{display:inline-grid;place-items:center;min-width:5mm;height:5mm;padding:0 1mm;border:1\.2px solid #0759a2/);
});

test("teacher leave class picker is a popover anchored beside the selected calendar day", async () => {
  const styles = await readFile(new URL("../public/app/leave-calendar.css", import.meta.url), "utf8");
  const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");

  assert.match(styles, /\.leave-calendar-picker\s*\{[^}]*position:\s*relative/);
  assert.match(styles, /\.leave-day-class-picker\s*\{[^}]*position:\s*absolute/);
  assert.match(prototype, /function positionTeacherLeavePopover\(host,dateValue\)/);
  assert.match(prototype, /positionTeacherLeavePopover\(nextHost,state\.activeTeacherLeaveDate\)/);
  assert.match(prototype, /state\.route==='leave'&&state\.activeTeacherLeaveDate\)positionTeacherLeavePopover/);
  assert.match(prototype, /positionTeacherLeavePopover\(document\.querySelector\('\[data-calendar-key="teacher-leave"\]'\),dateValue\)/);
});
