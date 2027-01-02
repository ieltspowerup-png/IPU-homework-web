// Phần riêng của Giáo viên: trang chủ GV (hàng chờ chấm), màn hình Chấm bài, trình chấm Writing/Speaking/tài liệu/slides,
// comment và lưu nháp feedback, danh sách học viên và đăng ký nghỉ phép.
//
// Tách nguyên văn khỏi prototype.js để HV, Tư vấn và Team học thuật không phải tải; startup.js chỉ import file này khi
// tài khoản có vai trò teacher (hoặc khi chạy demo). Cách hoạt động giống advisor-crm.js và academic.js:
// - Biến dùng chung của prototype.js đọc qua `app.<tên>` (getter trong `sharedScope`).
// - Mỗi hàm install… chạy đúng vị trí cũ của đoạn code trong prototype.js, nên thứ tự bọc render/bind/marking và gắn sự kiện giữ nguyên.
// - queue, students, studentDetail, marking, speakingMarking, leave được render() chung gọi qua hàm chuyển tiếp cùng tên.
//
// Vẫn ở prototype.js vì vai trò khác cũng dùng: quy tắc bài nào cần chấm (needsTeacherMarking, markingStatusFor), màn hình
// xem feedback của HV, bấm comment để tìm đoạn được đánh dấu, form tạo/sửa bài, tiến độ lớp.

// Đặt bởi các hàm install…; mọi hàm trong file dùng app.state, app.database, …
let app;
let teacherVisibleStudents, teacherMarkingClasses, markableTasksForClass, classHasPendingMarking, markingTargetButton, compactMarkingLabel, markingSessionProgress, markingSessionProgressRing, rememberTeacherClassToggleLens, syncTeacherClassToggleLens, markingTaskTile, teacherMarkingWithSessionProgress, renderWithTeacherMarking, titleForRouteWithTeacherMarking, jumpToMarkingSession, bindWithMarkingTools, markingWithWritingDuration, bindWithEmojiTools, renderWithSpeakingFeedbackOnly, bindWithAdvancedMarking, bindWithTableTools, markingWithDocumentAssignment, markingWithLiveSubmission, lockSubmissionForMarking, pronunciationToolMarkup, teacherFeedbackStyle, teacherEssaySelection, rememberTeacherEssaySelection, restoreTeacherEssaySelection, applyTeacherFeedbackTypingStyle, teacherReplacementInputTypes, teacherAuthoredSelector, teacherEssayUndoStack, teacherEssayRedoStack, teacherEssayPendingInputSnapshot, teacherEssayComposition, teacherEssayNodePath, teacherEssaySnapshot, recordTeacherEssayUndo, teacherEssayNodeAtPath, restoreTeacherEssaySnapshot, undoTeacherEssayChange, redoTeacherEssayChange, teacherEssayClipboardFragment, pasteTeacherEssayContent, markTeacherAuthoredInput, insertTeacherAuthoredText, markingToolbarMarkup, bindWithThreeRowMarkingToolbar, minimalMarkingToolbarMarkup, markingPaletteMarkup, bindWithMinimalMarkingToolbar, isTeacherSpeakingMarking, selectedPronunciationError, formatPronunciationError, feedbackDraftForVersion, openMarkingVersionPicker, markingWithVersionSelection, teacherFeedbackDraftTimer, teacherFeedbackDraftQueue, teacherFeedbackDraftRevision, teacherFeedbackDraftObserver, teacherFeedbackDraftObservedList, teacherFeedbackDraftContext, captureTeacherFeedbackDraft, saveTeacherFeedbackDraftNow, observeTeacherFeedbackDraftComments, speakingMarkingWithFeedbackDraft, inlineTeacherMarkingForTask, markingViewTransitionTimer, markingWithSlideCompletion;

  function studentDirectoryRows(people){return people.length?people.map(student=>`<article class="teacher-student-card" data-student-row data-student-class="${app.escape(student.classId||'')}" data-student-status="${app.escape(student.status)}" data-student-search="${app.escape(`${student.name} ${student.id} ${student.className} ${student.status}`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('vi'))}"><button class="teacher-student-card__name" data-action="student-detail" data-id="${app.escape(student.id)}">${app.escape(student.name)}</button><span class="teacher-student-card__context">${app.escape(student.id)} · ${app.escape(student.className)} · Buổi ${student.currentSession}/${student.sessionTotal}</span><span class="teacher-student-card__stats"><i class="is-on-time"><i class=ic-check></i> ${student.onTime}</i><i class="is-late"><i class=ic-clock></i> ${student.late}</i><i class="is-missing">! ${student.missing}</i><b>${student.completed}/${student.total} bài</b></span><span class="chip ${student.status==='Cần liên hệ'?'warn':''}">${app.escape(student.status)}</span></article>`).join(''):'<section class="card"><p class="muted">Chưa có học viên nào được phân vào các lớp bạn đang dạy.</p></section>';}

export function students(){const people=teacherVisibleStudents(),classes=[...new Map(people.filter(student=>student.classId).map(student=>[student.classId,student.className]))],statuses=[...new Set([...people.map(student=>student.status),'Đang học','Cần liên hệ','Bảo lưu','Hoàn thành'])].filter(Boolean),classOptions=[['','Tất cả lớp'],...classes];return `<div class="heading"><div><p class="eyebrow">GIÁO VIÊN / HỌC VIÊN</p><h1>Học viên</h1><p>Tìm theo tên hoặc mã, rồi lọc theo lớp và trạng thái. Chọn tên để xem tiến độ từng buổi.</p></div></div><div class="teacher-student-filters"><input class="search" id="student-search" type="search" placeholder="Tên hoặc mã học viên" aria-label="Tìm học viên"/><div class="teacher-student-class-filter"><button type="button" class="teacher-student-class-filter__trigger" data-action="toggle-student-class-filter" aria-label="Lọc theo lớp" aria-haspopup="listbox" aria-expanded="false" aria-controls="student-class-filter-menu"><span data-student-class-current>Tất cả lớp</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7.5 5 5 5-5"/></svg></button><div class="teacher-student-class-filter__menu" id="student-class-filter-menu" role="listbox" aria-label="Lọc theo lớp" hidden>${classOptions.map(([id,name],index)=>`<button type="button" role="option" class="teacher-student-class-filter__option ${index===0?'is-selected':''}" data-student-class-option data-class-id="${app.escape(id)}" aria-selected="${index===0}"><span>${app.escape(name)}</span>${index===0?'<i aria-hidden="true"><i class=ic-check></i></i>':''}</button>`).join('')}</div><select id="student-class-filter" class="teacher-student-class-filter__native" aria-hidden="true" tabindex="-1">${classOptions.map(([id,name])=>`<option value="${app.escape(id)}">${app.escape(name)}</option>`).join('')}</select></div><select id="student-status-filter" aria-label="Lọc theo trạng thái"><option value="">Tất cả trạng thái</option>${statuses.map(value=>`<option>${app.escape(value)}</option>`).join('')}</select></div><div class="teacher-student-directory" id="student-results">${studentDirectoryRows(people)}<p class="teacher-student-empty" data-student-filter-empty hidden>Không tìm thấy học viên phù hợp.</p></div>`;}

export function studentDetail(){const people=teacherVisibleStudents(),s=people.find(item=>item.id===app.state.params.id);if(!s)return `<section class="card"><h2>Chưa tìm thấy học viên</h2><p class="muted">Học viên này không thuộc lớp bạn đang dạy hoặc chưa có dữ liệu trên IPU.</p></section>`;const classId=s.classId,classRecord=app.database.classes.find(item=>item.id===classId),tasks=app.classCurriculumTasks(classId).filter(task=>!task.pathwayOnly||app.enrollmentCategory(s.id,classId)==='learning_path').sort((a,b)=>a.session-b.session||a.title.localeCompare(b.title)),sessions=[...new Set(tasks.map(task=>Number(task.session)))],openSessions=app.state.studentProgressOpenSessions||(app.state.studentProgressOpenSessions=[s.currentSession||sessions.at(-1)]);const statusInfo=(task)=>{const status=app.submissionStatusFor(s.id,task,classId),marked=app.markingStatusFor(s.id,task.id,classId),published=Boolean(marked?.publishedAt||app.feedbackFor(s.id,task.id,classId));return {status,label:status==='submitted'?'Đã nộp đúng hạn':status==='late'?'Đã nộp trễ':status==='not_applicable'?'Không áp dụng':'Chưa nộp',marking:app.needsTeacherMarking(task)?published?'Đã có nhận xét':status==='submitted'||status==='late'?'Chờ chấm':'Chưa nộp':'Không cần chấm'};};return `<div class="heading"><div><p class="eyebrow">HỌC VIÊN / TIẾN ĐỘ THEO BUỔI</p><h1>${app.escape(s.name)}</h1><p>${app.escape(s.id)} · ${app.escape(s.className)} · Buổi ${s.currentSession}/${s.sessionTotal}</p></div>${app.button('Về danh sách học viên','nav','outline','data-route="students"')}</div><div class="metrics teacher-student-progress-metrics"><div><b>${s.completed}/${s.total}</b><span>Đã nộp</span></div><div><b>${s.onTime}</b><span>Đúng hạn</span></div><div><b>${s.late}</b><span>Nộp trễ</span></div><div><b>${s.missing}</b><span>Chưa nộp</span></div></div><div class="teacher-student-session-list">${sessions.map(session=>{const sessionTasks=tasks.filter(task=>Number(task.session)===session),open=openSessions.includes(session);return `<section class="teacher-student-session ${open?'is-open':''}"><button class="teacher-student-session__head" data-action="toggle-student-progress-session" data-session="${session}" aria-expanded="${open}"><span><b>Buổi ${session} · ${app.escape(app.sessionName(session))}</b><small>${sessionTasks.length} bài</small></span><i>${open?'−':'＋'}</i></button>${open?`<div class="teacher-student-session__tasks">${sessionTasks.map(task=>{const info=statusInfo(task),due=app.dueFor(task,classId);return `<article class="teacher-student-task"><div><b>${app.escape(app.compactProgressTaskName(task))}</b><small>${app.escape(task.title)}${due?` · Hạn ${app.escape(app.date(due))}`:''}</small></div><span class="cell-status ${info.status==='submitted'?'on':info.status==='late'?'late':info.status==='missing'?'missing':''}">${info.label}</span><small class="teacher-student-task__marking">${info.marking}</small></article>`;}).join('')}</div>`:''}</section>`;}).join('')||'<section class="card"><p>Chưa có task trong giáo án lớp này.</p></section>'}</div>`;}

export function marking(task){ const type=task.type==='speaking'?'speaking':task.type,student=app.roster.find(item=>item.id===app.state.params.studentId)||app.roster[0],marked=Boolean(app.markingStatusFor(student.id,task.id)); return `<div class="heading"><div><p class="eyebrow">CHẤM ${app.skill[type].label.toUpperCase()} / WS K12</p><h1>${student.name}</h1><p>${app.statusLabel(task.status)} · ${marked?'Đã chấm':'Chưa chấm'} · Hạn chấm: hôm nay</p></div>${app.button('Xuất bản feedback','publish-feedback')}</div><div class="marking-grid"><aside class="mark-context">${app.badge(type)}<h3>${task.title}</h3>${type!=='speaking'?'<button class="prompt-image mini" data-action="zoom-prompt"><span>ĐỀ TASK 1</span><i></i><i></i><i></i><i></i></button>':'<div class="video-placeholder">Video Speaking</div>'}<p>Word count: 186</p><hr><b>Tiêu chí cần tập trung</b><small>Chọn tối đa 2 tiêu chí</small><div class="criteria">${app.criteria[type].map(c=>`<button class="${app.state.selectedCriteria.includes(c)?'selected':''}" data-action="criterion" data-criterion="${app.escape(c)}">${c}</button>`).join('')}</div></aside><section class="teacher-editor"><div class="toolbar"><button data-teacher-format="bold"><b>B</b></button><button data-teacher-format="italic"><i>I</i></button><button data-teacher-format="underline"><u>U</u></button><button data-teacher-format="insertUnorderedList">• List</button><button data-action="add-comment"><i class=ic-comment></i> Comment</button><span>Bản bài nộp gốc · Nội dung giáo viên thêm vào có màu navy</span></div><article id="teacher-essay" contenteditable="true">The bar chart illustrates the percentage of residents who used four different kinds of transport in a city from 2000 to 2020.<br><br>Overall, car usage declined substantially, while the proportion of people <mark>travelling by bicycle</mark> rose steadily. Bus and train use experienced smaller changes over the period.</article></section><aside class="comments"><h3>Comments</h3><div id="comment-list"><article><b>Cô Lan</b><p>Hãy nêu số liệu cụ thể hơn ở đoạn Overview.</p></article><article><b>Cô Lan</b><p>“accounting for” phù hợp hơn ở đây.</p></article></div></aside></div>`;}

  function teacherMarking(){
    const requestedView=window.location.hash.includes('marking-view=by-student')?'by-student':window.location.hash.includes('marking-view=by-submission')?'by-submission':window.location.hash.includes('marking-view=by-task')?'by-task':'';
    const view=['by-task','by-student','by-submission'].includes(requestedView)?requestedView:(app.state.teacherMarkingView||'by-submission'),classes=teacherMarkingClasses();
    app.state.teacherMarkingView=view;
    if(app.state.route==='teacher-marking'&&app.state.params.id&&app.state.params.studentId&&app.state.params.classId){
      const classId=app.state.params.classId,record=classes.find(item=>item.id===classId);
      const directTask=record&&markableTasksForClass(classId).find(task=>task.id===app.state.params.id);
      if(directTask){
        const group=`class:${view}:${classId}`;
        // A direct submission link must select exactly one class workspace.
        // Merging with previously persisted open groups can render two
        // independent session sidebars at once.
        app.state.openTeacherMarkingGroups=[group];
        app.state.selectedTeacherMarkingSession||={};app.state.selectedTeacherMarkingSession[classId]=Number(directTask.session);
      }
    }
    // Use native controls for the view switch. Each button owns its route,
    // so the choice keeps working even when legacy click delegates are busy.
    const activeIndex=view==='by-submission'?0:view==='by-task'?1:2;
    const toggle=`<div class="marking-view-toggle" data-active-index="${activeIndex}" role="group" aria-label="Cách hiển thị bài chấm"><button type="button" class="${view==='by-submission'?'active':''}" data-view="by-submission" aria-pressed="${view==='by-submission'}">Theo thời gian nộp</button><button type="button" class="${view==='by-task'?'active':''}" data-view="by-task" aria-pressed="${view==='by-task'}">Theo bài tập</button><button type="button" class="${view==='by-student'?'active':''}" data-view="by-student" aria-pressed="${view==='by-student'}">Theo học viên</button></div>`;
    const validClassGroups=new Set(classes.map(record=>`class:${view}:${record.id}`));
    let openGroups=(app.state.openTeacherMarkingGroups||[]).filter(group=>validClassGroups.has(group));
    if(openGroups.length>1){
      const routeGroup=app.state.params.classId?`class:${view}:${app.state.params.classId}`:'';
      const keep=routeGroup&&openGroups.includes(routeGroup)?routeGroup:openGroups.at(-1);
      openGroups=[keep];
      app.state.openTeacherMarkingGroups= openGroups;
    }
    const classToggle=`<div class="teacher-class-switcher" role="group" aria-label="Chọn lớp">${classes.map(record=>{const group=`class:${view}:${record.id}`,active=openGroups.includes(group);return `<button type="button" class="teacher-class-switcher__option${active?' active':''}" data-action="toggle-teacher-marking-group" data-group="${group}" aria-pressed="${active}"><i aria-hidden="true">${active?'<i class=ic-down></i>':'›'}</i><span><b>${app.escape(record.name)}</b><small>${app.rosterForClass(record.id).length} học viên${{completed:' · đã kết thúc',paused:' · tạm dừng'}[app.classLifecycle(record)]||''}</small></span></button>`;}).join('')}</div>`;
    const content=classes.map(record=>{
      const tasks=markableTasksForClass(record.id),students=app.rosterForClass(record.id),classGroup=`class:${view}:${record.id}`,classOpen=(app.state.openTeacherMarkingGroups||[]).includes(classGroup);
      if(view==='by-submission'){
        const submittedEntries=tasks.flatMap(task=>students.filter(student=>task.source!=='student_extra'||student.id===task.ownerStudentId).map(student=>{
          const status=app.submissionStatusFor(student.id,task,record.id);
          if(!['submitted','late'].includes(status))return null;
          const latest=app.submissionVersionsFor(student.id,task,record.id)[0];
          if(!latest?.submittedAt)return null;
          return {task,student,status,latest,marked:Boolean(app.markingStatusFor(student.id,task.id,record.id))};
        }).filter(Boolean)).sort((left,right)=>{
          const completedOrder=Number(left.marked)-Number(right.marked);
          return completedOrder||String(left.latest.submittedAt).localeCompare(String(right.latest.submittedAt));
        });
        const active=app.state.inlineTeacherMarking;
        const selectedTask=active?.classId===record.id?tasks.find(task=>task.id===active.taskId||task.classTaskId===active.taskId):null;
        const entryCard=item=>{const tone=item.marked?'marked':item.status==='late'?'late':'pending',specialAttention=Boolean(app.studentProfile(item.student.id).needsSpecialAttention),label=item.marked?'Đã chấm':item.status==='late'?'Nộp muộn':'Chờ chấm',sessionLabel=item.task.source==='student_extra'?'Bài nộp thêm':`B${item.task.session}`;return `<button class="marking-submission-tile ${tone}${specialAttention?' special-attention':''}" data-action="open-marking-submission" data-id="${item.task.id}" data-student-id="${item.student.id}" data-class-id="${record.id}" title="${specialAttention?'Học viên cần lưu ý đặc biệt · ':''}${app.escape(item.student.name)} · ${app.escape(item.task.title)}"><b>${app.escape(compactMarkingLabel(item.task))}</b><span>${app.escape(item.student.name)}</span><small>${sessionLabel} · ${label} · ${app.escape(app.versionDate(item.latest.submittedAt))}</small></button>`;};
        return `<article class="session teacher-marking-class ${classOpen?'open':''}"><button class="session-head" data-action="toggle-teacher-marking-group" data-group="${classGroup}"><b>${classOpen?'<i class=ic-down></i>':'›'}</b><span><strong>${app.escape(record.name)}</strong><small>${students.length} học viên</small></span></button>${classOpen?`<div class="session-body marking-session-browser marking-submission-browser marking-submission-browser--all"><section class="marking-session-detail has-selection"><div class="marking-submission-workspace"><section class="marking-submission-list-column"><header><b>Bài đã nộp · xếp theo thời gian</b><small>${submittedEntries.length} bài · bài chưa chấm ở trên, đã chấm ở cuối</small></header><div class="marking-submission-list">${submittedEntries.length?submittedEntries.map(entryCard).join(''):'<p class="marking-submission-empty">Chưa có học viên nộp bài để chấm.</p>'}</div></section><section class="marking-submission-editor-column">${selectedTask&&active?.studentId?inlineTeacherMarkingForTask(record.id,selectedTask):'<div class="marking-session-empty"><div><b>Chọn bài đã nộp để chấm</b><p>Mở một bài trong danh sách để chọn Version và bắt đầu chấm.</p></div></div>'}</section></div></section></div>`:''}</article>`;
      }
      if(view==='by-task'){
        // Supabase does not guarantee the order of class-task rows.  The
        // marking navigator must always follow the numeric session sequence
        // (B5, B6, B7 … B15), rather than the arrival order of those rows.
        const sessions=[...new Set(tasks.map(task=>Number(task.session)).filter(Number.isFinite))].sort((a,b)=>a-b);
        const selectedSession=app.state.selectedTeacherMarkingSession?.[record.id]||null;
        const selectedTasks=selectedSession?tasks.filter(task=>Number(task.session)===Number(selectedSession)):[];
        return `<article class="session teacher-marking-class ${classOpen?'open':''}"><button class="session-head" data-action="toggle-teacher-marking-group" data-group="${classGroup}"><b>${classOpen?'<i class=ic-down></i>':'›'}</b><span><strong>${app.escape(record.name)}</strong><small>${students.length} học viên</small></span></button>${classOpen?`<div class="session-body marking-session-browser"><aside class="marking-session-sidebar marking-session-sidebar--rings"><div class="marking-session-sidebar-title"><b>Buổi học</b><small>${sessions.length} buổi có bài</small><div class="marking-session-jump"><label><span>Đi tới buổi</span><input type="number" min="1" inputmode="numeric" placeholder="VD: 25" data-marking-session-jump data-class-id="${record.id}" aria-label="Đi tới Buổi"></label><button type="button" class="plain" data-action="jump-to-marking-session" data-class-id="${record.id}" aria-label="Đi tới Buổi">→</button></div></div><div class="marking-session-picker marking-session-picker--rings">${sessions.map(session=>{const active=Number(selectedSession)===session,items=markingSessionProgress(record.id,tasks,students,session),markedCount=items.filter(item=>item.status==='marked').length,pendingCount=items.filter(item=>item.status==='pending').length,sessionNameLabel=session===999?'Extra':`B${session}`,title=`${session===999?'Bài nộp thêm':`Buổi ${session}`} · ${items.length} bài đã nộp · ${markedCount} đã chấm · ${pendingCount} đang chấm · ${items.length-markedCount-pendingCount} chưa chấm`;return `<button type="button" class="marking-session-option marking-session-ring-option${active?' active':''}" data-action="select-teacher-marking-session" data-class-id="${record.id}" data-session="${session}" title="${app.escape(title)}" aria-label="${app.escape(title)}" aria-pressed="${active}">${markingSessionProgressRing(items)}<span>${session===999?'Ex':app.escape(sessionNameLabel)}</span></button>`;}).join('')}</div></aside><section class="marking-session-detail ${selectedSession?'has-selection':''}">${selectedSession?`<div class="marking-task-list">${selectedTasks.map(task=>`<section class="marking-task-group"><div class="marking-task-group__head"><b>${app.escape(app.compactProgressTaskName(task))}</b><strong>${task.source==='student_extra'?'Không có hạn chấm':`Hạn chấm: ${app.date(app.markingDueFor(task))}`}</strong></div><div class="marking-target-grid">${students.filter(student=>task.source!=='student_extra'||student.id===task.ownerStudentId).map(student=>markingTargetButton(record.id,task,student)).join('')}</div>${inlineTeacherMarkingForTask(record.id,task)}</section>`).join('')}</div>`:`<div class="marking-session-empty"><span>←</span><div><b>Chọn một Buổi để chấm bài</b><p>Danh sách Buổi luôn giữ nguyên vị trí ở bên trái.</p></div></div>`}</section></div>`:''}</article>`;
      }
      const selectedStudentId=app.state.selectedTeacherMarkingStudent?.[record.id]||null;
      const selectedStudent=students.find(student=>student.id===selectedStudentId);
      const selectedInline=app.state.inlineTeacherMarking;
      const selectedTask=selectedStudent&&selectedInline?.classId===record.id&&selectedInline?.studentId===selectedStudent.id?tasks.find(task=>task.id===selectedInline.taskId):null;
      return `<article class="session teacher-marking-class ${classOpen?'open':''}"><button class="session-head" data-action="toggle-teacher-marking-group" data-group="${classGroup}"><b>${classOpen?'<i class=ic-down></i>':'›'}</b><span><strong>${app.escape(record.name)}</strong><small>${students.length} học viên</small></span></button>${classOpen?`<div class="session-body marking-session-browser marking-student-browser"><aside class="marking-session-sidebar"><div class="marking-session-sidebar-title"><b>Học viên</b><small>${students.length} học viên trong lớp</small></div><div class="marking-session-picker">${students.map(student=>{const active=selectedStudentId===student.id,shortName=String(student.name||student.id||'').trim().split(/\s+/).slice(-2).join(' '),specialAttention=Boolean(app.studentProfile(student.id).needsSpecialAttention);return `<button class="marking-session-option marking-student-option ${active?'active':''}${specialAttention?' special-attention':''}" data-action="select-teacher-marking-student" data-class-id="${record.id}" data-student-id="${student.id}" title="${specialAttention?'Cần lưu ý đặc biệt · ':''}${app.escape(student.name||student.id)}"><span><b>${app.escape(shortName)}</b></span></button>`;}).join('')}</div></aside><section class="marking-session-detail ${selectedStudent?'has-selection':''}">${selectedStudent?`<div class="marking-student-workspace"><section class="marking-student-task-column"><div class="marking-student-task-column__head ${app.studentProfile(selectedStudent.id).needsSpecialAttention?'special-attention-name':''}"><b>${app.escape(selectedStudent.name)}</b><small>${tasks.length} bài theo dõi</small></div><div class="marking-student-task-grid" style="--marking-task-count:${tasks.length}">${tasks.map(task=>markingTaskTile(record.id,task,selectedStudent)).join('')}</div></section><section class="marking-student-editor-column">${selectedTask?inlineTeacherMarkingForTask(record.id,selectedTask):'<div class="marking-session-empty"><div><b>Chọn một task đã nộp để chấm</b><p>Task chưa nộp vẫn được giữ ở cột bên trái để theo dõi tiến độ.</p></div></div>'}</section></div>`:`<div class="marking-session-empty"><span>←</span><div><b>Chọn một học viên để chấm bài</b><p>Danh sách học viên luôn giữ nguyên vị trí ở bên trái.</p></div></div>`}</section></div>`:''}</article>`;
    }).join('')||'<section class="card"><p>Chưa có lớp đang dạy để hiển thị bài chấm.</p></section>';
    // Class headers and the view toggle share a compact horizontal rail.  The
    // expanded browser is still rendered as the next, full-width row so the
    // marking surface never inherits the narrow width of its class tab.
    requestAnimationFrame(syncTeacherClassToggleLens);
    return `<div class="teacher-marking-hub">${classToggle}${content}${toggle}</div>`;
  }

export function refreshTeacherMarkingBrowser({preserveClassSwitcher=false}={}){
    // Keep each nested work area exactly where the teacher left it.  In the
    // learner view this includes the student rail, the vertical task rail and
    // the editor.  Replacing the hub is enough even after a version is chosen.
    const scrollableSelectors='.marking-session-picker,.marking-student-task-column,.marking-session-detail,.marking-student-editor-column';
    const currentHub=document.querySelector('.teacher-marking-hub');
    const scrollPositions=[...(currentHub?.querySelectorAll(scrollableSelectors)||[])].map(node=>({
      selector:[...node.classList].sort().join('.'),top:node.scrollTop,left:node.scrollLeft
    }));
    const pageTop=window.scrollY;
    const template=document.createElement('template');template.innerHTML=teacherMarking();
    const nextHub=template.content.querySelector('.teacher-marking-hub');
    if(!nextHub||!currentHub){app.render();return;}
    if(preserveClassSwitcher){
      const currentSwitcher=currentHub.querySelector('.teacher-class-switcher');
      const nextSwitcher=nextHub.querySelector('.teacher-class-switcher');
      if(currentSwitcher&&nextSwitcher){
        nextSwitcher.replaceWith(currentSwitcher);
        const activeGroup=(app.state.openTeacherMarkingGroups||[])[0];
        currentSwitcher.querySelectorAll('.teacher-class-switcher__option').forEach(option=>{
          const active=option.dataset.group===activeGroup;
          option.classList.toggle('active',active);
          option.setAttribute('aria-pressed',String(active));
          const indicator=option.querySelector('i');
          if(indicator)indicator.innerHTML=active?'<i class=ic-down></i>':'›';
        });
      }
    }
    currentHub.replaceWith(nextHub);app.bind();
    requestAnimationFrame(()=>{
      const restored=new Map();
      document.querySelectorAll(`.teacher-marking-hub ${scrollableSelectors}`).forEach(node=>{
        const key=[...node.classList].sort().join('.'),index=restored.get(key)||0;
        const saved=scrollPositions.filter(item=>item.selector===key)[index];
        if(saved){node.scrollTop=saved.top;node.scrollLeft=saved.left;}
        restored.set(key,index+1);
      });
      window.scrollTo({top:pageTop,left:0,behavior:'auto'});
    });
  }

  function scheduleTeacherFeedbackDraftSave(){
    if(!captureTeacherFeedbackDraft())return;
    teacherFeedbackDraftRevision++;clearTimeout(teacherFeedbackDraftTimer);
    const status=document.querySelector('[data-feedback-draft-status]');if(status)status.textContent='Có thay đổi · đang chờ lưu…';
    teacherFeedbackDraftTimer=setTimeout(()=>saveTeacherFeedbackDraftNow(),700);
  }

export function queue(){
    const teacherClasses=teacherMarkingClasses(),nowAt=new Date(),missingItems=[],pendingEntries=[];
    teacherClasses.forEach(classRecord=>{
      const classId=classRecord.id,students=app.rosterForClass(classId),tasks=app.classCurriculumTasks(classId).filter(task=>!task.pathwayOnly||students.some(student=>app.enrollmentCategory(student.id,classId)==='learning_path'));
      markableTasksForClass(classId).forEach(task=>students.forEach(student=>{
        if(task.source==='student_extra'&&student.id!==task.ownerStudentId)return;
        const status=app.submissionStatusFor(student.id,task,classId);if(!['submitted','late'].includes(status)||app.markingStatusFor(student.id,task.id,classId))return;
        const latest=app.submissionVersionsFor(student.id,task,classId)[0],specialAttention=Boolean(app.studentProfile(student.id).needsSpecialAttention),markDue=task.markDueAt?new Date(task.markDueAt):app.markingDueFor(task,classId);
        const item={task,student,classRecord,classId,status,latest,latestSubmittedAt:latest?.submittedAt||'',markDue,specialAttention};pendingEntries.push(item);
      }));
    });
    const markingSoon=pendingEntries.filter(item=>item.markDue&&Number.isFinite(item.markDue.getTime())&&item.markDue>=nowAt&&item.markDue-nowAt<=48*60*60*1000).sort((a,b)=>a.markDue-b.markDue);
    const unmarkedSubmissionItems=pendingEntries.filter(item=>!item.specialAttention&&Number.isFinite(Date.parse(item.latestSubmittedAt))).sort((a,b)=>Date.parse(a.latestSubmittedAt)-Date.parse(b.latestSubmittedAt));
    const priorityItems=pendingEntries.filter(item=>item.specialAttention).sort((a,b)=>String(a.latestSubmittedAt).localeCompare(String(b.latestSubmittedAt)));
    const taskLabel=item=>item.task.source==='student_extra'?'Bài thêm':item.task.source==='teacher_extra'?'Bài GV giao thêm':`Buổi ${item.task.session}`;
    const shortStudentName=name=>String(name||'').trim().split(/\s+/).filter(Boolean).slice(-2).join(' ')||'Học viên';
    const submittedLabel=item=>{if(!item.latestSubmittedAt)return 'Chưa có thời điểm';const submittedAt=new Date(item.latestSubmittedAt);return Number.isFinite(submittedAt.getTime())?submittedAt.toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'}):'Chưa có thời điểm';};
    const submissionContext=item=>`<span class="teacher-home-item__context"><strong>${app.escape(item.classRecord.name)}</strong><span class="teacher-home-item__session${item.task.source==='student_extra'?' is-extra':''}">${app.escape(taskLabel(item))}</span></span>`;
    const submissionRow=item=>`<button class="teacher-home-item" data-action="open-marking-submission" data-id="${app.escape(item.task.id)}" data-student-id="${app.escape(item.student.id)}" data-class-id="${app.escape(item.classId)}"><span class="teacher-home-item__main"><b title="${app.escape(item.student.name||item.student.id)}">${app.escape(shortStudentName(item.student.name||item.student.id))}</b>${submissionContext(item)}</span><span class="teacher-home-item__meta"><strong class="teacher-home-status teacher-home-status--${item.status==='late'?'late':'submitted'}">${item.status==='late'?'<i class=ic-clock></i> Nộp trễ':'<i class=ic-check></i> Đúng hạn'}</strong><time aria-label="Thời gian nộp">${app.escape(submittedLabel(item))}</time></span></button>`;
    const markDueRow=item=>`<button class="teacher-home-item" data-action="open-marking-submission" data-id="${app.escape(item.task.id)}" data-student-id="${app.escape(item.student.id)}" data-class-id="${app.escape(item.classId)}"><span class="teacher-home-item__main"><b title="${app.escape(item.student.name||item.student.id)}">${app.escape(shortStudentName(item.student.name||item.student.id))}</b>${submissionContext(item)}</span><span class="teacher-home-item__meta"><strong class="teacher-home-status teacher-home-status--due"><i class=ic-clock></i> Hạn chấm</strong><time>${app.escape(app.date(item.markDue))}</time></span></button>`;
    const groupMissingByStudent=items=>{const grouped=new Map();items.forEach(item=>{const list=grouped.get(item.student.id)||[];list.push(item);grouped.set(item.student.id,list);});return [...grouped.values()].map(items=>({student:items[0].student,items:items.sort((a,b)=>a.due-b.due)}));};
    const missingRow=item=>{const overdue=item.items.every(task=>task.overdue),nearest=item.items[0],studentName=shortStudentName(item.student.name||item.student.id),className=nearest.classRecord.name,taskTitle=nearest.task.title||app.compactProgressTaskName(nearest.task);return `<button class="teacher-home-item teacher-home-missing-group" data-action="student-detail" data-id="${app.escape(item.student.id)}" aria-label="Mở tiến độ ${app.escape(item.student.name||item.student.id)}: ${item.items.length} bài ${overdue?'quá hạn':'sắp đến hạn'} chưa nộp"><span class="teacher-home-item__main"><b title="${app.escape(item.student.name||item.student.id)} · ${app.escape(className)}">${app.escape(studentName)} <span class="teacher-home-missing-class">- ${app.escape(className)}</span></b><small class="teacher-home-missing-context"><span class="teacher-home-missing-task" title="${app.escape(taskTitle)}">${app.escape(taskTitle)}</span><span class="teacher-home-missing-deadline">Deadline: ${app.escape(app.dateOnly(nearest.due))}</span></small></span><span class="teacher-home-item__meta"><strong class="teacher-home-status ${overdue?'teacher-home-status--late':'teacher-home-status--due'}">${item.items.length} bài ${overdue?'quá hạn':'trong 24 giờ'}</strong><time>${overdue?'Cần xử lý':'Sắp đến hạn'}</time></span></button>`;};
    const riskRow=item=>`<button class="teacher-home-item" data-action="student-detail" data-id="${app.escape(item.student.id)}"><span class="teacher-home-item__main"><b title="${app.escape(item.student.name||item.student.id)}">${app.escape(shortStudentName(item.student.name||item.student.id))}</b><small><strong>${app.escape(item.classRecord.name)}</strong><span>Thiếu ${item.progress.missing}/${item.progress.eligible} bài cam kết</span></small></span><span class="teacher-home-item__meta"><strong class="teacher-home-status teacher-home-status--late">${item.progress.cancelled?'Đã vượt ngưỡng thiếu bài':`Còn ${item.progress.remaining} bài được phép thiếu`}</strong><time>Xem hồ sơ ›</time></span></button>`;
    const panel=(title,list,tone,row,empty,unit='mục')=>`<section class="teacher-home-panel teacher-home-panel--${tone}" aria-label="${title}"><header><div><p class="eyebrow">${title}</p><h2>${list.length}<span>${unit} cần xem</span></h2></div></header><div class="teacher-home-panel__list" tabindex="0" aria-label="Danh sách ${title.toLowerCase()}">${list.length?list.map(row).join(''):`<p class="teacher-home-panel__empty">${empty}</p>`}</div></section>`;
    // Trang chủ GV (Thầy chốt 2026-12-05): chỉ trả lời "mình đang có bài gì cần chấm".
    // 1 Ưu tiên chấm (HV được gắn cờ) · 2 Bài chờ chấm (tổng mọi bài) · 3 Sắp tới hạn chấm (quá hạn + 48 giờ).
    // Tình hình nộp bài theo lớp xem ở "Lớp của tôi".
    const allPending=pendingEntries.slice().sort((a,b)=>String(a.latestSubmittedAt).localeCompare(String(b.latestSubmittedAt)));
    const dueSoon=pendingEntries.filter(item=>item.markDue&&Number.isFinite(item.markDue.getTime())&&item.markDue-nowAt<=48*60*60*1000).sort((a,b)=>a.markDue-b.markDue);
    const taskName=item=>item.task.title||app.compactProgressTaskName(item.task);
    // Dòng bài 2 dòng (lab B, Thầy chốt 2026-12-05): tên HV · buổi trước, tên bài dưới; bên phải hạn chấm + Mở Docs + nút ✓.
    const docsActions=item=>{const v=item.latest;if(v?.metadata?.submissionMethod!=='google_docs'||!v.submittedLinkUrl)return '';return `<span class="teacher-home-item__actions"><a class="btn outline" href="${app.escape(v.submittedLinkUrl)}" target="_blank" rel="noopener">Mở Docs <i class=ic-ext></i></a><button type="button" class="btn teacher-home-grade-row__done" data-action="toggle-external-review" data-version-id="${app.escape(v.id)}" aria-label="Đánh dấu đã chấm: ${app.escape(taskName(item))}" title="Đánh dấu đã chấm">✓</button></span>`;};
    const dueText=item=>{if(!item.markDue||!Number.isFinite(item.markDue.getTime()))return '';const d=item.markDue,late=d<nowAt,today=!late&&d.toDateString()===new Date(nowAt).toDateString();return `<span class="ipu-st ${late?'ipu-st--late':today?'ipu-st--today':'ipu-st--due'}">${late?'Quá hạn chấm':today?'Hạn chấm hôm nay':'Hạn chấm '+String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')}</span>`;};
    const gradeRow=item=>`<div class="teacher-home-item teacher-home-grade-row"${item.latest?.id?` data-review-row="${app.escape(item.latest.id)}"`:''}><button type="button" class="teacher-home-grade-row__open" data-action="open-marking-submission" data-id="${app.escape(item.task.id)}" data-student-id="${app.escape(item.student.id)}" data-class-id="${app.escape(item.classId)}" title="${app.escape(item.student.name||item.student.id)} · ${app.escape(item.classRecord.name)} · nộp ${app.escape(submittedLabel(item))}"><span class="teacher-home-grade-row__who"><b>${app.escape(shortStudentName(item.student.name||item.student.id))}</b> · ${app.escape(taskLabel(item))}${item.status==='late'?' <em class="teacher-home-grade-row__late">· nộp trễ</em>':''}</span><span class="teacher-home-grade-row__task">${app.escape(taskName(item))}</span></button><span class="teacher-home-grade-row__side">${dueText(item)}${docsActions(item)}</span></div>`;
    const gradePanel=(title,hint,list,tone,opts,empty)=>`<section class="teacher-home-panel teacher-home-panel--${tone}" aria-label="${title}"><header><div><p class="eyebrow">${title}</p><h2>${list.length}<span>bài</span></h2><p class="teacher-home-panel__hint">${hint}</p></div></header><div class="teacher-home-panel__list" tabindex="0" aria-label="Danh sách ${title.toLowerCase()}">${list.length?list.map(item=>gradeRow(item,opts)).join(''):`<p class="teacher-home-panel__empty">${empty}</p>`}</div></section>`;
    return `<div class="heading teacher-home-heading"><div><p class="eyebrow">GIÁO VIÊN / TRANG CHỦ</p><h1>Bài cần chấm</h1><p>${allPending.length} bài chờ chấm · ${priorityItems.length} bài ưu tiên · ${dueSoon.length} bài sắp tới hạn chấm. Tình hình nộp bài từng lớp xem ở <a href="#" data-action="nav" data-route="classes">Lớp của tôi</a>.</p></div></div><div class="teacher-home-panels teacher-home-panels--grading">${gradePanel('Ưu tiên chấm','HV được gắn cờ cần chú ý',priorityItems,'priority',{},'Không có bài nào của HV ưu tiên đang chờ chấm.')}${gradePanel('Bài chờ chấm','Tất cả bài cần chấm, nộp trước ở trên',allPending,'new',{},'Không còn bài nào chờ chấm.')}${gradePanel('Sắp tới hạn chấm','Quá hạn chấm và hạn trong 48 giờ',dueSoon,'mark-due',{showDue:true},'Không có bài nào sắp tới hạn chấm.')}</div>`;
  }

export function speakingMarking(task){
    const classId=app.state.params.classId||app.defaultClassId,studentId=app.state.params.studentId||app.currentStudentId();
    const className=app.database.classes.find(item=>item.id===classId)?.name||classId||'Lớp chưa xác định';
    const student=app.database.students?.[studentId]||(!app.supabaseOnly&&app.allDemoStudents.find(item=>item.id===studentId))||app.roster.find(item=>item.id===studentId)||app.roster[0]||{name:'Học viên'};
    // A marker always works against one immutable submission Version. The
    // newest Version is merely the initial choice when the route has not yet
    // been given a version ID by the picker.
    const versions=app.submissionVersionsFor(studentId,task,classId);
    const selectedVersion=versions.find(version=>version.id===app.state.params.submissionVersionId)||versions[0]||null;
    const videoUrl=selectedVersion?.submittedVideoUrl||'',status=app.submissionStatusFor(studentId,task,classId);
    const submissionLabel=status==='late'?'Nộp muộn':status==='submitted'?'Đã nộp':'Chưa nộp';
    if(!document.querySelector('#ipu-speaking-marking-layout')){
      const style=document.createElement('style');
      style.id='ipu-speaking-marking-layout';
      style.textContent='.speaking-marking.speaking-feedback-only{grid-template-columns:minmax(260px,1fr) minmax(0,2fr);align-items:start;gap:20px}.speaking-video-panel,.teacher-speaking-workspace{background:#fff;border:1px solid var(--line);border-radius:16px;box-shadow:0 8px 22px rgba(21,36,61,.05)}.speaking-video-panel{overflow:hidden;padding:0}.speaking-video-panel__head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--line);color:var(--navy)}.speaking-video-panel__head b{font-size:14px}.speaking-video-panel__head span,.speaking-feedback-heading__hint{border-radius:20px;background:#edf5ff;color:#0754a5;padding:4px 8px;font-size:12px;font-weight:800}.speaking-video-panel .student-video{aspect-ratio:16/10;border-radius:0}.speaking-video-unavailable{height:100%;min-height:210px;display:grid;place-content:center;gap:6px;padding:24px;text-align:center;background:#f7fbff;color:var(--muted);font-size:13px}.speaking-video-unavailable b{color:var(--navy);font-size:14px}.speaking-video-panel>p{margin:0;padding:12px 16px 14px;color:var(--muted);font-size:12px;line-height:1.45}.teacher-speaking-workspace{min-width:0}.speaking-feedback-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:18px 20px 3px}.teacher-speaking-workspace h3{padding:0;margin:0;color:var(--navy);font-size:18px}.speaking-feedback-heading p{margin:5px 0 0;font-size:12px}.speaking-feedback-heading__hint{white-space:nowrap;margin-top:1px}.teacher-speaking-workspace .speaking-toolbar{margin:13px 20px 0}.teacher-speaking-workspace article{min-height:330px;padding:22px 24px}.teacher-speaking-workspace .speaking-publish-bar{padding:15px 20px}@media(max-width:1050px){.speaking-marking.speaking-feedback-only{grid-template-columns:1fr}.speaking-video-panel .student-video{max-height:390px}.teacher-speaking-workspace article{min-height:260px}}@media(max-width:760px){.speaking-feedback-heading{padding:15px 16px 2px}.speaking-feedback-heading__hint{display:none}.teacher-speaking-workspace .speaking-toolbar{margin-inline:16px}.teacher-speaking-workspace article{padding:18px;min-height:230px}.teacher-speaking-workspace .speaking-publish-bar{padding:14px 16px}}';
      document.head.append(style);
    }
    return `<div class="heading"><div><p class="eyebrow">CHẤM SPEAKING / ${app.escape(className)}</p><h1>${app.escape(student.name)} · ${app.escape(task.title)}</h1><p>${selectedVersion?`Version ${selectedVersion.version} · ${submissionLabel}`:'Chưa có Version để chấm'}</p></div></div><div class="speaking-marking speaking-feedback-only"><aside class="speaking-video-panel"><div class="speaking-video-panel__head"><b>Video của học viên</b><span>${selectedVersion?`Version ${selectedVersion.version}`:'Chưa có video'}</span></div><div class="student-video">${app.speakingVideoEmbed(videoUrl,`Video Speaking Version ${selectedVersion?.version||''} của ${student.name}`)}</div><p>${selectedVersion&&videoUrl?`Đang hiển thị đúng video của Version ${selectedVersion.version}.`:'Không hiển thị video mẫu. Hãy chọn Version có link video hợp lệ.'}</p></aside><section class="teacher-speaking-workspace"><div class="speaking-feedback-heading"><div><h3>Đánh giá và phản hồi</h3><p class="muted">Dùng định dạng, màu chữ, highlight hoặc emoji khi cần.</p></div><span class="speaking-feedback-heading__hint">Vùng đánh giá</span></div><div class="toolbar speaking-toolbar"><button data-teacher-format="bold"><b>B</b></button><button data-teacher-format="italic"><i>I</i></button><button data-teacher-format="underline"><u>U</u></button><button data-teacher-format="insertUnorderedList">• List</button></div><article id="teacher-essay" contenteditable="true" data-placeholder="Gõ nhận xét tổng quan về phần Speaking..."></article><div class="speaking-publish-bar">${app.button('Xuất bản feedback','publish-feedback')}</div></section></div>`;
  }

export function leave(){
    // The leave-history panel belongs to the signed-in teacher. The domain
    // snapshot can contain entries for several teachers, so showing the whole
    // array here makes identical generic leave labels look like duplicates.
    const allEntries=app.database.teacherLeaveEntries||[],entries=app.database.liveMode
      ?allEntries.filter(entry=>entry.teacherId===app.state.accountId)
      :allEntries.filter(entry=>!entry.teacherId||entry.teacherId===app.state.accountId||entry.teacherId==='user-teacher'),classes=app.teacherLeaveClasses(),mode=app.state.teacherLeaveMode||'range',grouped=new Map();
    entries.forEach(entry=>{const key=JSON.stringify([entry.teacherId,entry.start,entry.end,entry.note]);const group=grouped.get(key)||{...entry,classIds:[]};(entry.classIds||[]).forEach(id=>{if(!group.classIds.includes(id))group.classIds.push(id);});grouped.set(key,group);});
    const history=[...grouped.values()],selection=app.state.leaveCalendarSelections?.['teacher-leave'],pickedCount=Object.values(selection?.classIdsByDate||{}).reduce((total,ids)=>total+ids.length,0),historyRow=entry=>{const classNames=entry.classIds.length?entry.classIds.map(id=>{const record=app.database.classes.find(item=>item.id===id);return record?`${record.classShift?`Ca ${record.classShift} · `:''}${record.name}`:id;}).join(' · '):'Tất cả lớp được phân công (đợt nghỉ cũ)';return `<div><b>${app.escape(entry.note||'Nghỉ phép Giáo viên')}</b><span>${app.leaveDateLabel(entry.start)}${entry.end&&entry.end!==entry.start?` – ${app.leaveDateLabel(entry.end)}`:''} · ${app.escape(classNames)}</span></div>`;};
    return `<div class="heading"><div><p class="eyebrow">GIÁO VIÊN / LỊCH LÀM VIỆC</p><h1>Nghỉ phép</h1><p>Chọn ngày, sau đó tick ca và lớp bạn cần nghỉ. Nếu chọn theo khoảng, bấm từng ngày trong khoảng để chọn lớp tương ứng; lớp không được chọn vẫn học bình thường.</p></div></div><div class="leave-page-grid"><section class="card leave-form"><div class="leave-form-heading"><div><span class="eyebrow">THÔNG BÁO NGHỈ PHÉP</span><h2>Chọn ngày nghỉ</h2></div><span class="leave-role-chip">Giáo viên</span></div><div class="leave-mode-toggle" role="group" aria-label="Cách chọn ngày nghỉ"><button type="button" class="${mode==='range'?'is-active':''}" data-action="teacher-leave-mode" data-mode="range" aria-pressed="${mode==='range'}">Theo khoảng ngày</button><button type="button" class="${mode==='multiple'?'is-active':''}" data-action="teacher-leave-mode" data-mode="multiple" aria-pressed="${mode==='multiple'}">Chọn nhiều ngày riêng lẻ</button></div>${app.leaveCalendar('teacher-leave','teacher-leave-start','teacher-leave-end',mode)}<label class="leave-note-field">Ghi chú<input id="teacher-leave-note" placeholder="Ví dụ: Nghỉ phép cá nhân"/></label><div class="leave-impact"><span class="leave-impact-icon"><i class=ic-bolt></i></span><div><b>Ca/lớp đã chọn</b><p>${pickedCount?`${pickedCount} lựa chọn · sẽ chỉ báo nghỉ cho các lớp đã tick.`:classes.length?`${classes.length} lớp đang được phân công. Bấm ngày trên lịch để xem ca học và chọn lớp.`:'Chưa có lớp đang được phân công cho tài khoản này.'}</p></div></div><div class="leave-form-actions">${app.button('Cập nhật ngày nghỉ','save-teacher-leave','primary')}</div></section><section class="card holiday-history"><div class="leave-form-heading"><div><span class="eyebrow">LỊCH LÀM VIỆC</span><h2>Lịch nghỉ phép đã cập nhật</h2></div><span class="leave-history-count">${history.length} đợt</span></div>${history.length?`<div class="holiday-list">${history.map(historyRow).join('')}</div>`:'<div class="leave-empty-state"><span><i class=ic-grid></i></span><b>Chưa có ngày nghỉ phép nào</b><p>Các ca/lớp đã đăng ký sẽ xuất hiện tại đây để bạn tiện theo dõi.</p></div>'}</section></div>`;
  }

export function installHoldDeleteComment(scope) {
  app = scope;
  window.addEventListener('click',event=>{const trigger=event.target.closest?.('[data-action="delete-comment"]');if(!trigger||trigger.dataset.holdExecuted==='true')return;event.preventDefault();event.stopImmediatePropagation();const id=trigger.dataset.commentId,comment=document.querySelector(`#comment-list [data-comment-id="${CSS.escape(id)}"]`),summary=comment?.querySelector('.inline-comment')?.textContent?.trim();app.openHoldDeleteDialog('Xóa comment?',summary?`Comment “${summary.slice(0,100)}” sẽ bị xóa.`:'Comment này sẽ bị xóa.','Xóa comment','delete-comment',`data-comment-id="${app.escape(id)}"`);},true);
}

export function installStudentDirectory(scope) {
  app = scope;
  teacherVisibleStudents = () => {
    const classIds=(app.database.classes||[])
      .filter(record=>!app.state.authenticated||!app.authenticatedAccount?.id||record.teacherAccountId===app.authenticatedAccount.id)
      .map(record=>record.id);
    const ids=[...new Set((app.database.enrollments||[])
      .filter(entry=>classIds.includes(entry.classId)&&!['removed','transferred'].includes(String(entry.status||'').toLowerCase()))
      .map(entry=>entry.studentId))];
    return ids.map(id=>{
      const student=app.database.students?.[id];
      if(!student) return null;
      const currentClass=classIds.find(classId=>(app.database.enrollments||[]).some(entry=>entry.classId===classId&&entry.studentId===id));
      const summary=currentClass?app.classProgressSummaryForStudent(id,currentClass):{completed:0,onTime:0,late:0,total:0};
      const classRecord=app.database.classes.find(record=>record.id===currentClass);
      return {id,name:student.full_name||id,status:app.studentProfile(id).status||student.profile_status||'Đang học',classId:currentClass,className:classRecord?.name||currentClass||'Chưa xếp lớp',currentSession:app.classProgressSession(classRecord),sessionTotal:Number(app.database.curricula[classRecord?.curriculumId]?.sessions||42),...summary};
    }).filter(Boolean);
  };
  
}

export function installStudentScreens(scope) {
  app = scope;
  
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="toggle-student-class-filter"]'),option=event.target.closest('[data-student-class-option]');
    if(trigger){event.preventDefault();event.stopImmediatePropagation();const wrap=trigger.closest('.teacher-student-class-filter'),menu=wrap?.querySelector('.teacher-student-class-filter__menu'),opening=trigger.getAttribute('aria-expanded')!=='true';document.querySelectorAll('.teacher-student-class-filter.is-open').forEach(item=>{item.classList.remove('is-open');const openMenu=item.querySelector('.teacher-student-class-filter__menu');if(openMenu)openMenu.hidden=true;item.querySelector('.teacher-student-class-filter__trigger')?.setAttribute('aria-expanded','false');});if(opening&&menu){wrap.classList.add('is-open');menu.hidden=false;trigger.setAttribute('aria-expanded','true');}return;}
    if(option){event.preventDefault();event.stopImmediatePropagation();const wrap=option.closest('.teacher-student-class-filter'),menu=wrap?.querySelector('.teacher-student-class-filter__menu'),select=wrap?.querySelector('#student-class-filter'),current=wrap?.querySelector('[data-student-class-current]'),filterTrigger=wrap?.querySelector('[data-action="toggle-student-class-filter"]'),value=option.dataset.classId||'';if(!select||!menu)return;select.value=value;if(current)current.textContent=option.querySelector('span')?.textContent||'';menu.querySelectorAll('[data-student-class-option]').forEach(item=>{const selected=item===option;item.classList.toggle('is-selected',selected);item.setAttribute('aria-selected',String(selected));item.querySelector('i')?.remove();if(selected)item.insertAdjacentHTML('beforeend','<i aria-hidden="true"><i class=ic-check></i></i>');});menu.hidden=true;wrap.classList.remove('is-open');filterTrigger?.setAttribute('aria-expanded','false');select.dispatchEvent(new Event('change',{bubbles:true}));filterTrigger?.focus();return;}
    if(!event.target.closest('.teacher-student-class-filter'))document.querySelectorAll('.teacher-student-class-filter.is-open').forEach(item=>{item.classList.remove('is-open');const menu=item.querySelector('.teacher-student-class-filter__menu');if(menu)menu.hidden=true;item.querySelector('.teacher-student-class-filter__trigger')?.setAttribute('aria-expanded','false');});
  },true);
  document.addEventListener('keydown',event=>{
    const trigger=event.target.closest('[data-action="toggle-student-class-filter"]'),option=event.target.closest('[data-student-class-option]');
    if(trigger&&['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();const wrap=trigger.closest('.teacher-student-class-filter'),menu=wrap?.querySelector('.teacher-student-class-filter__menu');if(!menu)return;menu.hidden=false;wrap.classList.add('is-open');trigger.setAttribute('aria-expanded','true');const selected=menu.querySelector('[aria-selected="true"]');(selected||menu.querySelector('[data-student-class-option]'))?.focus();return;}
    if((trigger||option)&&event.key==='Escape'){event.preventDefault();const wrap=(trigger||option).closest('.teacher-student-class-filter'),menu=wrap?.querySelector('.teacher-student-class-filter__menu');if(menu)menu.hidden=true;wrap?.classList.remove('is-open');wrap?.querySelector('[data-action="toggle-student-class-filter"]')?.setAttribute('aria-expanded','false');wrap?.querySelector('[data-action="toggle-student-class-filter"]')?.focus();return;}
    if(option&&['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();const options=[...option.closest('.teacher-student-class-filter__menu').querySelectorAll('[data-student-class-option]')],index=options.indexOf(option),next=event.key==='Home'?0:event.key==='End'?options.length-1:(index+(event.key==='ArrowDown'?1:-1)+options.length)%options.length;options[next]?.focus();}
  },true);
  
  
}

export function installFeedbackComposer(scope) {
  app = scope;
  app.root.addEventListener('click', event=>{const button=event.target.closest('[data-action]');if(!button)return;if(button.dataset.action==='add-comment'){event.stopImmediatePropagation();const selected=getSelection().toString().trim();if(!selected){app.notify('Hãy bôi chọn đoạn văn trước khi thêm comment.');return;}document.execCommand('hiliteColor',false,'#fff3a8');const id=`comment-${Date.now()}`,list=document.querySelector('#comment-list'),teacherName=app.escape(app.state.accountName||app.current().name||'Giáo viên');list?.insertAdjacentHTML('beforeend',`<article data-comment-id="${id}"><div class="comment-meta"><b>${teacherName}</b><button class="plain delete-comment" data-action="delete-comment" data-comment-id="${id}" aria-label="Xóa comment">×</button></div><div class="inline-comment" contenteditable="true" data-placeholder="Gõ comment tại đây..."></div></article>`);list?.querySelector(`[data-comment-id="${id}"] .inline-comment`)?.focus();}if(button.dataset.action==='delete-comment'&&button.dataset.holdExecuted!=='true'){event.stopImmediatePropagation();const id=button.dataset.commentId,comment=document.querySelector(`#comment-list [data-comment-id="${CSS.escape(id)}"]`),summary=comment?.querySelector('.inline-comment')?.textContent?.trim();app.openHoldDeleteDialog('Xóa comment?',summary?`Comment “${summary.slice(0,100)}” sẽ bị xóa.`:'Comment này sẽ bị xóa.', 'Xóa comment','delete-comment',`data-comment-id="${app.escape(id)}"`);}},true);
}

export function installFeedbackPublish(scope) {
  app = scope;
  document.addEventListener('click',async event=>{const trigger=event.target.closest('[data-action="publish-feedback"]');if(!trigger)return;event.stopImmediatePropagation();/* Trình chấm Speaking không có ô tiêu chí nên không bắt chọn. */if(document.querySelector('[data-action="criterion"]')&&!app.state.selectedCriteria.length){app.notify('Hãy chọn ít nhất một tiêu chí cần tập trung.');return;}const task=app.taskById(app.state.params.id)||app.taskById('wt2-tech'),studentId=app.state.params.studentId||'HV-001',classId=app.state.params.classId||app.defaultClassId,key=app.submissionKeyFor(studentId,classId,task),editedHtml=document.querySelector('#teacher-essay')?.innerHTML||'',submissionVersionId=app.state.params.submissionVersionId||null;try{if(!app.state.authenticated||!app.authBridge.enabled)throw new Error('Hãy đăng nhập để xuất bản feedback trên IPU.');trigger.disabled=true;const comments=[...document.querySelectorAll('#comment-list article')].map(article=>({text:article.querySelector('.published-comment,.inline-comment,p')?.innerText||'',selectedText:article.dataset.selectedText||'',highlightColor:article.dataset.highlightColor||null}));const result=await app.authBridge.publishFeedback({classTaskId:app.classTaskIdFor(classId,task),studentId,submissionVersionId,contentHtml:editedHtml,criteria:[...app.state.selectedCriteria],comments});const record={id:result.feedback.id,comment:'Giáo viên đã xuất bản nhận xét mới cho bài của học viên.',criteria:result.criteria,editedHtml,comments:result.comments,studentId,classId,classTaskId:app.classTaskIdFor(classId,task),versionId:result.version.id,versionNumber:result.version.version_number,submittedAt:null};app.database.markingStatuses[key]={publishedAt:result.feedback.published_at,teacherId:app.state.accountId,studentId,classId,classTaskId:app.classTaskIdFor(classId,task)};app.database.feedbackBySubmission[key]=record;app.database.feedbackByVersion ||= {};app.database.feedbackByVersion[`${key}:${result.version.id}`]=record;app.finishProgressButton(trigger,'done',{at:result.feedback.published_at||window.ipuLastServerMutationAt||null});}catch(error){app.finishProgressButton(trigger,'error',{detail:error});app.notify(error instanceof Error?error.message:'Không thể xuất bản feedback.',{settleProgress:false});}},true);
}

export function installMarkingClasses(scope) {
  app = scope;
  // Teacher marking hub: every button is derived from the shared class task,
  // student submission and feedback records, never from a display-only list.
  teacherMarkingClasses = () => {
    const activeTeacherId=app.state.accountId||'teacher-tri';
    // A class created from CRM begins as `upcoming` until the advisor updates
    // its operational status.  That administrative status must never hide a
    // real learner submission from the teacher who was assigned to the class.
    // The queue below still shows *only* submitted/late work, so including an
    // upcoming class cannot create a false marking item before a learner has
    // actually submitted.
    // A finished or paused class follows the same rule: classes turn
    // `completed` automatically on their last day, usually before the last
    // homework is graded. Keep it here until nothing is waiting, and while the
    // teacher has it open, so it does not vanish right after the last grade.
    return app.database.classes.filter(item=>{
      if(String(item.teacherAccountId||item.teacherId||'')!==String(activeTeacherId)) return false;
      const lifecycle=app.classLifecycle(item);
      if(lifecycle==='cancelled') return false;
      if(!['completed','paused'].includes(lifecycle)) return true;
      return (app.state.openTeacherMarkingGroups||[]).some(group=>String(group).endsWith(`:${item.id}`))||classHasPendingMarking(item.id);
    });
  };
}

export function installMarkingTargets(scope) {
  app = scope;
  markableTasksForClass = classId => {
    // This is deliberately sorted here, at the boundary of the Teacher
    // marking workflow.  It remains correct even if a later source supplies
    // a string session number or returns class_tasks in a different order.
    return [...app.classCurriculumTasks(classId),...(app.database.studentExtraTasks||[]).filter(task=>task.classId===classId)]
      // Learning-path work is graded like any other, but only appears in classes
      // that have learning-path learners.
      .filter(task=>app.needsTeacherMarking(task)&&(!task.pathwayOnly||app.rosterForClass(classId).some(student=>app.enrollmentCategory(student.id,classId)==='learning_path')))
      .sort((left,right)=>Number(left.session)-Number(right.session)||String(left.title||'').localeCompare(String(right.title||'')));
  };
  classHasPendingMarking = classId => {
    const students=app.rosterForClass(classId);
    return markableTasksForClass(classId).some(task=>students.some(student=>
      (task.source!=='student_extra'||student.id===task.ownerStudentId)
      &&['submitted','late'].includes(app.submissionStatusFor(student.id,task,classId))
      &&!app.markingStatusFor(student.id,task.id,classId)));
  };
  markingTargetButton = (classId,task,student) => {
    if(task.pathwayOnly&&app.enrollmentCategory(student.id,classId)!=='learning_path')return '';
    const submission=app.submissionStatusFor(student.id,task,classId),marked=Boolean(app.markingStatusFor(student.id,task.id,classId));
    const stateName=marked?'marked':(['submitted','late'].includes(submission)?'pending':'disabled');
    const specialAttention=Boolean(app.studentProfile(student.id).needsSpecialAttention)&&stateName!=='disabled';
    const label=marked?'Đã chấm':submission==='late'?'Chờ chấm · nộp muộn':submission==='submitted'?'Chờ chấm':'Chưa nộp';
    const attributes=`data-id="${task.id}" data-student-id="${student.id}" data-class-id="${classId}"`;
    const shortName=String(student.name||student.id||'').trim().split(/\s+/).slice(-2).join(' ');
    const name=`<b title="${app.escape(student.name||student.id||'')}">${marked?'<i class="completion-check" aria-hidden="true"><i class=ic-check></i></i>':''}${app.escape(shortName)}</b>`;
    return stateName==='disabled'
      ?`<button class="marking-target ${stateName}" disabled title="Học viên chưa nộp bài">${name}<small>${label}</small></button>`
      :`<button class="marking-target ${stateName}${specialAttention?' special-attention':''}" data-action="open-marking-submission" ${attributes} title="${specialAttention?'Học viên cần lưu ý đặc biệt · ':''}${app.escape(student.name||student.id)}">${name}<small>${label}</small></button>`;
  };
  compactMarkingLabel = task => {
    const title=String(task.title||'').toLowerCase();
    const group=task.source==='student_extra'?'Extra':`B${task.session}`;
    if(task.type==='wt1')return `${group} · Writing Task 1`;
    if(task.type==='wt2')return `${group} · Writing Task 2`;
    if(title.includes('khắc sâu mãi mãi'))return `${group} · KSMM`;
    return `${group} · Speaking`;
  };
  markingSessionProgress = (classId,tasks,students,session) => {
    const sessionTasks=tasks.filter(task=>Number(task.session)===Number(session));
    return sessionTasks.flatMap(task=>students
      .filter(student=>task.source!=='student_extra'||student.id===task.ownerStudentId)
      .map(student=>{
        const submission=app.submissionStatusFor(student.id,task,classId);
        if(!['submitted','late'].includes(submission))return null;
        const marked=app.markingStatusFor(student.id,task.id,classId);
        const versions=app.submissionVersionsFor(student.id,task,classId);
        const hasDraft=versions.some(version=>Boolean(feedbackDraftForVersion(version.id)));
        const isOpen=app.state.inlineTeacherMarking?.classId===classId&&app.state.inlineTeacherMarking?.taskId===task.id&&app.state.inlineTeacherMarking?.studentId===student.id;
        return {task,student,status:marked?'marked':hasDraft||isOpen?'pending':'todo'};
      })
      .filter(Boolean));
  };
}

export function installMarkingSessionRing(scope) {
  app = scope;
  markingSessionProgressRing = items => {
    const colors={marked:'#20a45b',pending:'#e9b426',todo:'#aebdcb'};
    return app.segmentedSessionRing(items.length,index=>colors[items[index]?.status]||colors.todo,'marking-session-ring');
  };
}

export function installMarkingHub(scope) {
  app = scope;
  rememberTeacherClassToggleLens=target=>{
    const track=document.querySelector('.teacher-class-switcher'),active=track?.querySelector('[aria-pressed="true"]'),source=active||target;if(!track||!source)return;
    // offset* is measured in the track's layout coordinate space. Unlike a
    // bounding rect it ignores hover/pressed transforms, so the pill begins
    // exactly at the previous option instead of its animated visual corner.
    app.state.previousTeacherClassToggleLens={x:source.offsetLeft,y:source.offsetTop,width:source.offsetWidth,height:source.offsetHeight};
  };
  syncTeacherClassToggleLens=()=>{
    const track=document.querySelector('.teacher-class-switcher');if(!track)return;
    const active=track.querySelector('[aria-pressed="true"]');
    const previous=app.state.previousTeacherClassToggleLens;app.state.previousTeacherClassToggleLens=null;
    if(previous){
      track.style.setProperty('--class-lens-x',`${previous.x.toFixed(1)}px`);
      track.style.setProperty('--class-lens-y',`${previous.y.toFixed(1)}px`);
      track.style.setProperty('--class-lens-width',`${previous.width.toFixed(1)}px`);
      track.style.setProperty('--class-lens-height',`${previous.height.toFixed(1)}px`);
      track.style.setProperty('--class-lens-opacity','1');
      track.classList.add('teacher-class-switcher--lens-ready');
      void track.offsetWidth;
    }else{
      // Initial page paint (or a resize) positions the lens without animating
      // it in from the top-left corner of the rail.
      track.classList.remove('teacher-class-switcher--lens-ready');
    }
    if(!active){track.style.setProperty('--class-lens-opacity','0');return;}
    track.style.setProperty('--class-lens-x',`${active.offsetLeft}px`);
    track.style.setProperty('--class-lens-y',`${active.offsetTop}px`);
    track.style.setProperty('--class-lens-width',`${active.offsetWidth}px`);
    track.style.setProperty('--class-lens-height',`${active.offsetHeight}px`);
    track.style.setProperty('--class-lens-opacity','1');
  };
  window.addEventListener('resize',()=>requestAnimationFrame(syncTeacherClassToggleLens),{passive:true});
  markingTaskTile = (classId,task,student) => {
    if(task.source==='student_extra'&&task.ownerStudentId!==student.id)return '';
    if(task.pathwayOnly&&app.enrollmentCategory(student.id,classId)!=='learning_path')return '';
    const submission=app.submissionStatusFor(student.id,task,classId),marked=Boolean(app.markingStatusFor(student.id,task.id,classId));
    const stateName=marked?'marked':(['submitted','late'].includes(submission)?'pending':'disabled');
    const specialAttention=Boolean(app.studentProfile(student.id).needsSpecialAttention)&&stateName!=='disabled';
    const label=marked?'Đã chấm':submission==='late'?'Nộp muộn':submission==='submitted'?'Chờ chấm':'Chưa nộp';
    const attributes=`data-id="${task.id}" data-student-id="${student.id}" data-class-id="${classId}"`;
    const title=`<b>${marked?'<i class="completion-check" aria-hidden="true"><i class=ic-check></i></i>':''}${compactMarkingLabel(task)}</b>`;
    return stateName==='disabled'
      ?`<button class="marking-task-tile ${stateName}" disabled title="${app.escape(task.title)} · Học viên chưa nộp bài">${title}<small>${label}</small></button>`
      :`<button class="marking-task-tile ${stateName}${specialAttention?' special-attention':''}" data-action="open-marking-submission" ${attributes} title="${specialAttention?'Học viên cần lưu ý đặc biệt · ':''}${app.escape(task.title)}">${title}<small>${label}</small></button>`;
  };
  
  // Turn every session tab into a compact marking-progress indicator. The
  // status is derived from real submissions, rather than from the number of
  // tasks configured in the curriculum.
  teacherMarkingWithSessionProgress = teacherMarking;
  teacherMarking = function(){
    return teacherMarkingWithSessionProgress().replace(
      /<button class="(marking-session-option(?: active)?)" data-action="select-teacher-marking-session" data-class-id="([^"]+)" data-session="(\d+)">([\s\S]*?)<\/button>/g,
      (buttonHtml, classes, classId, session, content) => {
        const tasks=markableTasksForClass(classId).filter(task=>Number(task.session)===Number(session));
        const submitted=tasks.flatMap(task=>(app.rosterForClass(classId)||[]).map(student=>({task,student,status:app.submissionStatusFor(student.id,task,classId)})))
          .filter(item=>['submitted','late'].includes(item.status));
        const marked=submitted.filter(item=>Boolean(app.markingStatusFor(item.student.id,item.task.id,classId))).length;
        const pending=submitted.length-marked;
        const tone=pending?'pending':marked?'marked':'idle';
        const percent=submitted.length?Math.round(marked/submitted.length*100):0;
        const total=submitted.length||tasks.length,label=`${marked}/${total}`;
        const body=content.replace(/<small>.*?<\/small>/,`<small title="${marked}/${total} bài đã chấm trong Buổi này">${label}</small>`);
        return `<button class="${classes} marking-progress-${tone}" style="--marking-complete:${percent}%" data-action="select-teacher-marking-session" data-class-id="${classId}" data-session="${session}">${body}</button>`;
      }
    );
  };
  window.addEventListener('hashchange',()=>{
    const nextView=window.location.hash.includes('marking-view=by-student')?'by-student':window.location.hash.includes('marking-view=by-submission')?'by-submission':window.location.hash.includes('marking-view=by-task')?'by-task':null;
    if(!nextView||app.state.route!=='teacher-marking')return;
    window.ipuCommitFeedbackDraft?.();
    app.state.teacherMarkingView=nextView;
    app.state.inlineTeacherMarking=null;
    app.render();
  });
  // Picker actions only change the marking browser. Replacing that region
  // preserves the application shell (and any media or unsaved UI elsewhere).
  
}

export function installMarkingHome(scope) {
  app = scope;
  renderWithTeacherMarking = app.render;
  app.render = function(){
    if(app.state.route==='teacher-marking'){
      app.root.innerHTML=app.shell(teacherMarking());
      app.bind();
      return;
    }
    renderWithTeacherMarking();
  };
  titleForRouteWithTeacherMarking = app.titleForRoute;
  app.titleForRoute = function(){return app.state.route==='teacher-marking'?'Chấm bài':app.state.route==='queue'&&app.state.role==='teacher'?'Trang chủ GV':titleForRouteWithTeacherMarking();};
  jumpToMarkingSession = input => {
    const session=Number(input?.value);
    const browser=input?.closest('.marking-session-browser');
    const picker=browser?.querySelector('.marking-session-picker');
    const target=[...(picker?.querySelectorAll('[data-action="select-teacher-marking-session"]')||[])]
      .find(button=>Number(button.dataset.session)===session);
    if(!Number.isInteger(session)||session<1){app.notify('Nhập số Buổi hợp lệ.');return;}
    if(!target){app.notify(`Buổi ${session} hiện không có bài cần chấm.`);return;}
    const classId=input.dataset.classId;
    app.state.teacherMarkingPickerScroll ||= {};
    app.state.teacherMarkingPickerScroll[`session:${classId}`]=picker?.scrollTop||0;
    app.state.selectedTeacherMarkingSession ||= {};
    app.state.selectedTeacherMarkingSession[classId]=session;
    refreshTeacherMarkingBrowser({preserveClassSwitcher:true});
    requestAnimationFrame(()=>{
      const next=[...document.querySelectorAll(`.marking-session-picker [data-action="select-teacher-marking-session"][data-class-id="${classId}"]`)]
        .find(button=>Number(button.dataset.session)===session);
      next?.scrollIntoView({block:'center',behavior:'smooth'});
      next?.focus({preventScroll:true});
    });
  };
  document.addEventListener('keydown',event=>{
    const input=event.target.closest?.('[data-marking-session-jump]');
    if(!input||event.key!=='Enter')return;
    event.preventDefault();
    jumpToMarkingSession(input);
  },true);
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action]');if(!trigger)return;
    if(trigger.dataset.action==='jump-to-marking-session'){
      event.stopImmediatePropagation();
      jumpToMarkingSession(trigger.closest('.marking-session-sidebar')?.querySelector('[data-marking-session-jump]'));
      return;
    }
    if(trigger.dataset.action==='set-teacher-marking-view'){
      event.stopImmediatePropagation();
      rememberTeacherClassToggleLens();
      const nextView=trigger.dataset.view,open=app.state.openTeacherMarkingGroups||[];
      // A class remains open when changing view.  The group key includes the
      // view name, so translate it instead of silently collapsing the panel.
      app.state.openTeacherMarkingGroups=open.map(group=>{
        const match=String(group).match(/^class:[^:]+:(.+)$/);
        return match?`class:${nextView}:${match[1]}`:group;
      });
      window.ipuCommitFeedbackDraft?.();
      app.state.teacherMarkingView=nextView;
      app.state.inlineTeacherMarking=null;
      refreshTeacherMarkingBrowser();return;
    }
    if(trigger.dataset.action==='toggle-teacher-marking-group'){
      event.stopImmediatePropagation();const group=trigger.dataset.group,open=app.state.openTeacherMarkingGroups||[],classSelector=trigger.closest('.teacher-class-switcher');
      if(classSelector)rememberTeacherClassToggleLens(trigger);
      // Only one class expands at a time.  This keeps the active class at the
      // start of the rail and gives its marking browser the whole row below.
      app.state.openTeacherMarkingGroups=open.includes(group)?[]:[group];refreshTeacherMarkingBrowser({preserveClassSwitcher:Boolean(classSelector)});return;
    }
    if(trigger.dataset.action==='select-teacher-marking-session'){
      event.stopImmediatePropagation();const classId=trigger.dataset.classId,session=Number(trigger.dataset.session),picker=trigger.closest('.marking-session-browser')?.querySelector('.marking-session-picker');app.state.teacherMarkingPickerScroll ||= {};app.state.teacherMarkingPickerScroll[`session:${classId}`]=picker?.scrollTop||0;app.state.selectedTeacherMarkingSession ||= {};app.state.selectedTeacherMarkingSession[classId]=Number(app.state.selectedTeacherMarkingSession[classId])===session?null:session;refreshTeacherMarkingBrowser({preserveClassSwitcher:true});requestAnimationFrame(()=>{const next=document.querySelector('.marking-session-picker');if(next)next.scrollTop=app.state.teacherMarkingPickerScroll[`session:${classId}`]||0;});return;
    }
    if(trigger.dataset.action==='select-teacher-marking-student'){
      event.stopImmediatePropagation();const classId=trigger.dataset.classId,studentId=trigger.dataset.studentId,picker=trigger.closest('.marking-session-browser')?.querySelector('.marking-session-picker');app.state.teacherMarkingPickerScroll ||= {};app.state.teacherMarkingPickerScroll[`student:${classId}`]=picker?.scrollTop||0;app.state.selectedTeacherMarkingStudent ||= {};
      const nextStudentId=app.state.selectedTeacherMarkingStudent[classId]===studentId?null:studentId;
      if(nextStudentId!==app.state.selectedTeacherMarkingStudent[classId]){window.ipuCommitFeedbackDraft?.();app.state.inlineTeacherMarking=null;}
      app.state.selectedTeacherMarkingStudent[classId]=nextStudentId;refreshTeacherMarkingBrowser({preserveClassSwitcher:true});requestAnimationFrame(()=>{const next=document.querySelector('.marking-session-picker');if(next)next.scrollTop=app.state.teacherMarkingPickerScroll[`student:${classId}`]||0;});return;
    }
    if(trigger.dataset.action==='open-marking-submission'){
      event.stopImmediatePropagation();openMarkingVersionPicker(trigger.dataset.id,trigger.dataset.studentId,trigger.dataset.classId);
    }
  },true);
  // Shared writing/speaking marking tools. A chosen tool remains visibly active
  // so teachers always know whether they are typing in a text colour or highlight mode.
  bindWithMarkingTools = app.bind;
  app.bind = function(){
    bindWithMarkingTools();
    document.querySelectorAll('[data-action="set-teacher-marking-view"]').forEach(button=>{
      button.onclick=event=>{
        event.preventDefault();event.stopPropagation();
        const nextView=button.dataset.view,open=app.state.openTeacherMarkingGroups||[];
        app.state.openTeacherMarkingGroups=open.map(group=>{
          const match=String(group).match(/^class:[^:]+:(.+)$/);
          return match?`class:${nextView}:${match[1]}`:group;
        });
        app.state.teacherMarkingView=nextView;
        app.state.inlineTeacherMarking=null;
        refreshTeacherMarkingBrowser({preserveClassSwitcher:true});
      };
    });
    document.querySelectorAll('.teacher-editor .toolbar,.speaking-toolbar').forEach(toolbar=>{
      if(!toolbar.querySelector('[data-teacher-format="undo"]')){
        const commentButton=toolbar.querySelector('[data-action="add-comment"]');
        commentButton?.insertAdjacentHTML('beforebegin','<button title="Undo (Ctrl/Cmd + Z)" data-teacher-format="undo"><i class=ic-undo></i></button><button title="Redo (Ctrl/Cmd + Shift + Z)" data-teacher-format="redo"><i class=ic-redo></i></button>');
      }
      toolbar.querySelector('.colour-tools')?.remove();
      toolbar.insertAdjacentHTML('beforeend','<span class="colour-tools editor-tool-group" aria-label="Màu chữ và highlight"><span class="tool-label">Chữ</span><button class="ink-swatch navy" title="Chữ navy" data-colour="#14213d" aria-label="Chữ navy"></button><button class="ink-swatch red" title="Chữ đỏ" data-colour="#dc2626" aria-label="Chữ đỏ"></button><button class="ink-swatch orange" title="Chữ cam" data-colour="#ff4b0b" aria-label="Chữ cam"></button><button class="ink-swatch blue" title="Chữ xanh dương" data-colour="#2563eb" aria-label="Chữ xanh dương"></button><button class="ink-swatch green" title="Chữ xanh lá" data-colour="#16a34a" aria-label="Chữ xanh lá"></button><button class="ink-swatch purple" title="Chữ tím" data-colour="#7c3aed" aria-label="Chữ tím"></button><span class="tool-label">Highlight</span><button class="highlight-choice yellow" title="Highlight vàng — bấm lần nữa để bỏ chọn" data-highlight="#fff3a8">Vàng</button><button class="highlight-choice green" title="Highlight xanh lá — bấm lần nữa để bỏ chọn" data-highlight="#c8f2d5">Lá</button><button class="highlight-choice blue" title="Highlight xanh dương — bấm lần nữa để bỏ chọn" data-highlight="#cfe7ff">Lam</button><button class="highlight-choice pink" title="Highlight hồng — bấm lần nữa để bỏ chọn" data-highlight="#ffd6e3">Hồng</button><button class="highlight-choice gray" title="Highlight xám — bấm lần nữa để bỏ chọn" data-highlight="#d9dee7">Xám</button></span>');
    });
    document.querySelectorAll('#comment-list article').forEach((article,index)=>{
      if(article.dataset.commentId)return;
      const id=`seed-comment-${index}`;article.dataset.commentId=id;
      const author=article.querySelector('b');
      if(author&&!article.querySelector('.delete-comment'))author.insertAdjacentHTML('afterend',`<button class="plain delete-comment" data-action="delete-comment" data-comment-id="${id}" aria-label="Xóa comment" title="Xóa comment"><i class=ic-trash></i></button>`);
    });
    document.querySelectorAll('#comment-list article').forEach(article=>{
      const text=article.querySelector('.inline-comment,.published-comment,p');
      if(!text)return;
      text.contentEditable='true';
      text.classList.remove('published-comment');
      text.classList.add('inline-comment');
      text.setAttribute('aria-label','Comment của giáo viên, có thể sửa trực tiếp');
    });
  };
}

export function installEssayHighlighting(scope) {
  app = scope;
  app.root.addEventListener('click',event=>{
    const tool=event.target.closest('[data-colour],[data-highlight]');if(!tool)return;
    const wasActive=tool.classList.contains('is-active');
    document.querySelectorAll('.colour-tools button').forEach(button=>button.classList.remove('is-active'));
    if(!wasActive)tool.classList.add('is-active');
    app.state.activeHighlight=wasActive?null:(tool.dataset.highlight||null);
    app.state.activeTextColour=wasActive?null:(tool.dataset.colour||null);
  },true);
  document.addEventListener('mouseup',event=>{
    const editor=event.target.closest('#teacher-essay');
    if(!editor||(!app.state.activeHighlight&&!app.state.activeTextColour))return;
    const selection=window.getSelection();
    if(!selection?.rangeCount||selection.isCollapsed||!editor.contains(selection.anchorNode)||!editor.contains(selection.focusNode))return;
    if(app.state.activeHighlight)document.execCommand('hiliteColor',false,app.state.activeHighlight);
    if(app.state.activeTextColour)document.execCommand('foreColor',false,app.state.activeTextColour);
  },true);
  document.addEventListener('keydown',event=>{
    const editor=event.target.closest('#teacher-essay');
    if(!editor||!(event.metaKey||event.ctrlKey)||event.altKey)return;
    const key=event.key.toLowerCase();
    if(key==='z'){
      event.preventDefault();document.execCommand(event.shiftKey?'redo':'undo');return;
    }
    if(key==='y'){
      event.preventDefault();document.execCommand('redo');
    }
  },true);
}

export function installWritingDurationMarking(scope) {
  app = scope;
  markingWithWritingDuration = marking;
  marking = function(task){
    const view=markingWithWritingDuration(task);
    if(!['wt1','wt2'].includes(task.type))return view;
    const studentId=app.state.params.studentId||'HV-001',classId=app.state.params.classId||app.defaultClassId;
    const duration=app.formatWritingDuration(app.writingDurationFor(studentId,task,classId));
    return view.replace('Word count: 186</p>',`Word count: 186</p><p><b>Thời gian viết:</b> ${duration}</p>`);
  };
}

export function installSpeakingMarking(scope) {
  app = scope;
}

export function installSpeakingMarkingRoute(scope) {
  app = scope;
  bindWithEmojiTools = app.bind;
  app.bind = function(){
    bindWithEmojiTools();
    document.querySelectorAll('.teacher-editor .toolbar,.speaking-toolbar').forEach(toolbar=>{
      
    });
  };
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action]');if(!trigger)return;
    if(trigger.dataset.action==='toggle-emoji-picker'){
      event.stopImmediatePropagation();
      document.querySelector('.emoji-picker')?.remove();
      trigger.insertAdjacentHTML('afterend',`<div class="emoji-picker" role="dialog" aria-label="Chọn emoji">${app.emojiChoices.map(emoji=>`<button type="button" data-action="insert-feedback-emoji" data-emoji="${emoji}" aria-label="${emoji}">${emoji}</button>`).join('')}</div>`);
      return;
    }
    if(trigger.dataset.action==='insert-feedback-emoji'){
      event.stopImmediatePropagation();
      const editor=document.querySelector('#teacher-essay');
      editor?.focus();document.execCommand('insertText',false,trigger.dataset.emoji);
      document.querySelector('.emoji-picker')?.remove();
    }
  },true);
  renderWithSpeakingFeedbackOnly = app.render;
  app.render = function(){
    const task=app.taskById(app.state.params.id);
    if(app.state.route==='marking'&&task?.type==='speaking'){
      app.root.innerHTML=app.shell(speakingMarking(task));app.bind();return;
    }
    renderWithSpeakingFeedbackOnly();
  };
}

export function installMarkingToolbarBase(scope) {
  app = scope;
  bindWithAdvancedMarking=app.bind;
  app.bind=function(){bindWithAdvancedMarking();document.querySelectorAll('.teacher-editor .toolbar,.speaking-toolbar').forEach(toolbar=>{if(toolbar.querySelector('.advanced-marking-tools'))return;toolbar.insertAdjacentHTML('beforeend','<span class="advanced-marking-tools editor-tool-group" aria-label="Công cụ bố cục"><button data-teacher-format="insertOrderedList" title="Danh sách đánh số" aria-label="Danh sách đánh số">1.</button><span class="tool-divider"></span><button data-teacher-format="justifyLeft" title="Căn trái" aria-label="Căn trái"><i class=ic-alignl></i></button><button data-teacher-format="justifyCenter" title="Căn giữa" aria-label="Căn giữa">≡</button><button data-teacher-format="justifyRight" title="Căn phải" aria-label="Căn phải"><i class=ic-alignr></i></button><button data-teacher-format="justifyFull" title="Căn đều hai bên" aria-label="Căn đều hai bên"><i class=ic-list></i></button><span class="tool-divider"></span><select data-marking-font aria-label="Font chữ"><option value="">Font</option><option>Arial</option><option>Calibri</option><option>Georgia</option><option>Garamond</option><option>Poppins</option><option>Nunito</option></select><select data-marking-size aria-label="Cỡ chữ"><option value="">Cỡ</option><option value="3">14</option><option value="4">16</option><option value="5">18</option><option value="6">22</option></select></span>');});};
  document.addEventListener('change',event=>{const input=event.target.closest('[data-marking-size],[data-marking-font]');if(!input)return;event.preventDefault();event.stopImmediatePropagation();const editor=app.editorForRichTextTool(input),property=input.matches('[data-marking-font]')?'fontFamily':'fontSize';if(!app.applyToTeacherFeedbackRanges(editor,()=>app.applyRichTextInlineStyle(editor,property,input.value)))app.applyRichTextInlineStyle(editor,property,input.value);},true);
  bindWithTableTools=app.bind;
  app.bind=function(){bindWithTableTools();document.querySelectorAll('.teacher-editor .toolbar,.speaking-toolbar').forEach(toolbar=>{if(toolbar.querySelector('[data-table-action]'))return;toolbar.insertAdjacentHTML('beforeend','<span class="editor-tool-group table-tools" aria-label="Công cụ bảng"><span class="tool-label">Bảng</span><button data-table-action="insert" title="Chèn bảng 3 × 3" aria-label="Chèn bảng"><i class=ic-grid></i></button><button data-table-action="add-row" title="Thêm hàng" aria-label="Thêm hàng">+H</button><button data-table-action="delete-row" title="Xóa hàng" aria-label="Xóa hàng">−H</button><button data-table-action="add-column" title="Thêm cột" aria-label="Thêm cột">+C</button><button data-table-action="delete-column" title="Xóa cột" aria-label="Xóa cột">−C</button></span>');});};
}

export function installDocumentMarking(scope) {
  app = scope;
  markingWithDocumentAssignment = marking;
  marking = function(task){
    if(task?.type!=='document')return markingWithDocumentAssignment(task);
    const studentId=app.state.params.studentId||'HV-001',classId=app.state.params.classId||app.defaultClassId;
    const student=app.allDemoStudents.find(item=>item.id===studentId)||app.roster[0];
    const answer=app.database.submissions?.[studentId]?.documents?.[app.classTaskIdFor(classId,task)]||app.database.submissions?.[studentId]?.documents?.[task.id]||'<p>Học viên chưa có nội dung bài làm.</p>';
    const marked=Boolean(app.markingStatusFor(studentId,task.id,classId));
    return `<div class="heading"><div><p class="eyebrow">CHẤM BÀI TẬP TÀI LIỆU / ${app.escape(app.database.classes.find(item=>item.id===classId)?.name||'Lớp')}</p><h1>${app.escape(student.name)} · ${app.escape(task.title)}</h1><p>${marked?'Đã chấm':'Chưa chấm'} · Bài làm được liên kết theo ${studentId} và ${app.classTaskIdFor(classId,task)}</p></div>${app.button('Xuất bản feedback','publish-feedback')}</div><div class="marking-grid"><aside class="mark-context"><span class="skill blue">Bài tập tài liệu</span><h3>${app.escape(task.title)}</h3><p><b>Template của GV/Aca</b></p><p>${app.escape(task.instructions||'Template đã được soạn trong giáo án.').slice(0,280)}</p><hr><b>Tiêu chí cần tập trung</b><small>Chọn tối đa 2 tiêu chí</small><div class="criteria">${(app.criteria.wt2||[]).map(c=>`<button class="${app.state.selectedCriteria.includes(c)?'selected':''}" data-action="criterion" data-criterion="${app.escape(c)}">${c}</button>`).join('')}</div></aside><section class="teacher-editor"><div class="toolbar"><button data-teacher-format="bold"><b>B</b></button><button data-teacher-format="italic"><i>I</i></button><button data-teacher-format="underline"><u>U</u></button><button data-teacher-format="insertUnorderedList">• List</button><button data-action="add-comment"><i class=ic-comment></i> Comment</button><span>Bài làm của học viên</span></div><article id="teacher-essay" contenteditable="true">${answer}</article></section><aside class="comments"><h3>Comments</h3><div id="comment-list"></div></aside></div>`;
  };
  // The teacher must always grade the exact submission selected in the class
  // navigator.  Replace the old prototype text with the latest version saved
  // for this student + class task pair; this also gives a clear state instead
  // of a broken screen if somebody reaches marking before a submission exists.
  markingWithLiveSubmission = marking;
  marking = function(task){
    const studentId=app.state.params.studentId||'';
    const classId=app.state.params.classId||task?.classId||app.defaultClassId;
    const key=task ? app.classTaskIdFor(classId,task) : '';
    const student=app.rosterForClass(classId).find(item=>item.id===studentId)
      || app.database.students.find(item=>item.id===studentId);
    const submission=app.database.submissions?.[studentId]||{};
    const status=task ? app.submissionStatusFor(studentId,task,classId) : 'missing';
    if(!task || !student || !['submitted','late'].includes(status)){
      return `<section class="card"><h2>Chưa có bài nộp để chấm</h2><p class="muted">Bài này chưa có bản nộp hợp lệ của học viên được chọn. Hãy quay lại danh sách và chọn đúng bài đã nộp.</p></section>`;
    }
    const latest=(submission.versions?.[key]||submission.versions?.[task.id]||[]).at(-1);
    const savedHtml=latest?.text||submission.documents?.[key]||submission.documents?.[task.id]||submission.drafts?.[key]||submission.drafts?.[task.id]||'';
    const view=markingWithLiveSubmission(task);
    if(!['wt1','wt2','writing'].includes(task.type))return view;
    const safeAnswer=savedHtml||'<p>Học viên đã nộp bài nhưng chưa có nội dung văn bản để hiển thị.</p>';
    return view
      .replace(/<h1>[^<]*<\/h1>/,`<h1>${app.escape(student.name)}</h1>`)
      .replace(/<article id="teacher-essay" contenteditable="true">[\s\S]*?<\/article>/,`<article id="teacher-essay" contenteditable="true">${safeAnswer}</article>`);
  };
}

export function installMarkingLock(scope) {
  app = scope;
  lockSubmissionForMarking = async () => {
    if(app.state.role!=='teacher'||!['marking','speaking-marking'].includes(app.state.route))return;
    const task=app.taskById(app.state.params.id),studentId=app.state.params.studentId||'HV-001',classId=app.state.params.classId||app.defaultClassId;
    if(!task)return;
    const key=app.submissionKeyFor(studentId,classId,task);
    if(app.database.markingLocks[key])return;
    try{
      if(!app.state.authenticated||!app.authBridge.enabled)throw new Error('Hãy đăng nhập để bắt đầu chấm bài trên IPU.');
      await app.authBridge.lockSubmissionForMarking({classTaskId:app.classTaskIdFor(classId,task),studentId});
      app.database.markingLocks[key]={startedAt:new Date().toISOString(),teacherId:app.state.accountId,studentId,classId,classTaskId:app.classTaskIdFor(classId,task)};
    }catch(error){app.notify(error instanceof Error?error.message:'Không thể mở Version bài nộp.');}
  };
  document.addEventListener('input',event=>{
    if(event.target.closest('#teacher-essay,.inline-comment'))lockSubmissionForMarking();
  },true);
  document.addEventListener('click',event=>{
    if(event.target.closest('[data-action="add-comment"]'))lockSubmissionForMarking();
  },true);
}

export function installEssayEditor(scope) {
  app = scope;
  pronunciationToolMarkup = () => `<button class="ipu-pronunciation-tool" data-action="format-pronunciation" title="Đánh dấu lỗi phát âm (Ctrl/Cmd + Shift + P)" aria-label="Đánh dấu lỗi phát âm"><span aria-hidden="true"><i class=ic-volume></i>×</span><b>Lỗi phát âm</b></button>`;
  teacherFeedbackStyle={font:'Arial',color:'#c62828'};
  teacherEssaySelection=null;
  rememberTeacherEssaySelection=()=>{
    const editor=document.querySelector('#teacher-essay'),selection=window.getSelection();
    if(editor&&selection?.rangeCount&&editor.contains(selection.anchorNode)&&editor.contains(selection.focusNode)) teacherEssaySelection=selection.getRangeAt(0).cloneRange();
  };
  restoreTeacherEssaySelection=editor=>{
    editor?.focus({preventScroll:true});
    if(!editor||!teacherEssaySelection||!editor.contains(teacherEssaySelection.startContainer)||!editor.contains(teacherEssaySelection.endContainer))return;
    const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(teacherEssaySelection);
  };
  applyTeacherFeedbackTypingStyle=editor=>{
    const selection=window.getSelection();
    if(!editor||!selection?.isCollapsed||!editor.contains(selection.anchorNode))return;
    document.execCommand('styleWithCSS',false,true);
    document.execCommand('fontName',false,teacherFeedbackStyle.font);
    document.execCommand('foreColor',false,teacherFeedbackStyle.color);
    rememberTeacherEssaySelection();
  };
  teacherReplacementInputTypes=new Set(['insertText','insertReplacementText']);
  teacherAuthoredSelector='[data-teacher-authored],[data-teacher-replacement]';
  teacherEssayUndoStack=[],teacherEssayRedoStack=[];
  teacherEssayPendingInputSnapshot=null;
  teacherEssayComposition=null;
  teacherEssayNodePath=(root,node)=>{
    const path=[];for(let current=node;current&&current!==root;current=current.parentNode){const parent=current.parentNode;if(!parent)return null;path.unshift([...parent.childNodes].indexOf(current));}return node===root||path.length?path:null;
  };
  teacherEssaySnapshot=editor=>{
    const selection=window.getSelection(),anchor=selection?.anchorNode,focus=selection?.focusNode;
    return {html:editor.innerHTML,versionId:editor.dataset.feedbackVersionId||'',anchorPath:anchor&&editor.contains(anchor)?teacherEssayNodePath(editor,anchor):null,anchorOffset:selection?.anchorOffset||0,focusPath:focus&&editor.contains(focus)?teacherEssayNodePath(editor,focus):null,focusOffset:selection?.focusOffset||0};
  };
  recordTeacherEssayUndo=snapshot=>{
    if(!snapshot)return;teacherEssayUndoStack.push(snapshot);if(teacherEssayUndoStack.length>120)teacherEssayUndoStack.shift();teacherEssayRedoStack.length=0;
  };
  teacherEssayNodeAtPath=(root,path)=>{
    if(!Array.isArray(path))return null;let node=root;for(const index of path){node=node?.childNodes?.[index];if(!node)return null;}return node;
  };
  restoreTeacherEssaySnapshot=(editor,snapshot)=>{
    editor.innerHTML=snapshot.html;editor.focus({preventScroll:true});
    const anchor=teacherEssayNodeAtPath(editor,snapshot.anchorPath),focus=teacherEssayNodeAtPath(editor,snapshot.focusPath),selection=window.getSelection();
    if(anchor&&focus&&selection){try{selection.removeAllRanges();if(selection.setBaseAndExtent)selection.setBaseAndExtent(anchor,Math.min(snapshot.anchorOffset,anchor.nodeType===Node.TEXT_NODE?anchor.length:anchor.childNodes.length),focus,Math.min(snapshot.focusOffset,focus.nodeType===Node.TEXT_NODE?focus.length:focus.childNodes.length));else{const range=document.createRange();range.setStart(anchor,Math.min(snapshot.anchorOffset,anchor.nodeType===Node.TEXT_NODE?anchor.length:anchor.childNodes.length));range.collapse(true);selection.addRange(range);}}catch{selection.removeAllRanges();}}
    rememberTeacherEssaySelection();scheduleTeacherFeedbackDraftSave();
  };
  undoTeacherEssayChange=editor=>{
    if(!editor)return false;
    const versionId=editor.dataset.feedbackVersionId||'',snapshotIndex=teacherEssayUndoStack.findLastIndex(item=>item.versionId===versionId);
    const snapshot=snapshotIndex>=0?teacherEssayUndoStack.splice(snapshotIndex,1)[0]:null;
    if(snapshot){teacherEssayRedoStack.push(teacherEssaySnapshot(editor));restoreTeacherEssaySnapshot(editor,snapshot);return true;}
    return false;
  };
  redoTeacherEssayChange=editor=>{
    if(!editor)return false;
    const versionId=editor.dataset.feedbackVersionId||'',snapshotIndex=teacherEssayRedoStack.findLastIndex(item=>item.versionId===versionId);if(snapshotIndex<0)return false;
    const snapshot=teacherEssayRedoStack.splice(snapshotIndex,1)[0];
    teacherEssayUndoStack.push(teacherEssaySnapshot(editor));restoreTeacherEssaySnapshot(editor,snapshot);return true;
  };
  teacherEssayClipboardFragment=(editor,clipboard)=>{
    const html=clipboard?.getData('text/html')||'',plain=clipboard?.getData('text/plain')||'';
    let fragment;
    if(html){const template=document.createElement('template');template.innerHTML=html;template.content.querySelectorAll('script,style,meta,link,iframe,object,embed').forEach(node=>node.remove());template.content.querySelectorAll('*').forEach(node=>[...node.attributes].forEach(attribute=>{if(/^on/i.test(attribute.name)||attribute.name==='contenteditable')node.removeAttribute(attribute.name);}));fragment=template.content;}
    else fragment=document.createTextNode(plain);
    const walker=document.createTreeWalker(fragment,NodeFilter.SHOW_TEXT),nodes=[];while(walker.nextNode())if(walker.currentNode.nodeValue)nodes.push(walker.currentNode);
    for(const node of nodes){const authored=document.createElement('span');authored.dataset.teacherAuthored='true';authored.style.fontFamily=teacherFeedbackStyle.font;authored.style.color=teacherFeedbackStyle.color;authored.style.whiteSpace='break-spaces';node.parentNode.insertBefore(authored,node);authored.append(node);}
    return fragment;
  };
  pasteTeacherEssayContent=(editor,clipboard)=>{
    const selection=window.getSelection();if(!editor||!selection?.rangeCount)return false;
    const before=teacherEssaySnapshot(editor),insertionRange=selection.getRangeAt(0).cloneRange();
    if(!insertionRange.collapsed){insertionRange.deleteContents();insertionRange.collapse(true);}
    const fragment=teacherEssayClipboardFragment(editor,clipboard);if(!fragment.childNodes.length)return false;
    const last=fragment.lastChild;insertionRange.insertNode(fragment);
    const caret=document.createRange();if(last?.parentNode)caret.setStartAfter(last);else caret.selectNodeContents(editor);caret.collapse(true);selection.removeAllRanges();selection.addRange(caret);
    rememberTeacherEssaySelection();recordTeacherEssayUndo(before);teacherEssayPendingInputSnapshot=null;scheduleTeacherFeedbackDraftSave();return true;
  };
  markTeacherAuthoredInput=(editor,event)=>{
    if(!teacherReplacementInputTypes.has(event.inputType)||typeof event.data!=='string'||!event.data.length||event.isComposing)return;
    const selection=window.getSelection(),node=selection?.anchorNode,offset=selection?.anchorOffset;
    if(!selection?.isCollapsed||node?.nodeType!==Node.TEXT_NODE||!editor.contains(node)||offset<event.data.length)return;
    const start=offset-event.data.length;
    if(node.nodeValue.slice(start,offset)!==event.data)return;
    const inserted=node.splitText(start);inserted.splitText(event.data.length);
    const authored=document.createElement('span');authored.dataset.teacherAuthored='true';authored.style.fontFamily=teacherFeedbackStyle.font;authored.style.color=teacherFeedbackStyle.color;authored.style.whiteSpace='break-spaces';
    inserted.parentNode.insertBefore(authored,inserted);authored.append(inserted);
    const caret=document.createRange();caret.setStartAfter(authored);caret.collapse(true);selection.removeAllRanges();selection.addRange(caret);
  };
  insertTeacherAuthoredText=(editor,text,range)=>{
    if(!editor||!text||!range?.collapsed)return false;
    const authored=document.createElement('span');authored.dataset.teacherAuthored='true';
    authored.style.fontFamily=teacherFeedbackStyle.font;authored.style.color=teacherFeedbackStyle.color;authored.style.whiteSpace='break-spaces';
    authored.textContent=text;range.insertNode(authored);
    const selection=window.getSelection(),caret=document.createRange();caret.setStartAfter(authored);caret.collapse(true);
    selection?.removeAllRanges();selection?.addRange(caret);
    return true;
  };
  document.addEventListener('beforeinput',event=>{
    const editor=event.target.closest?.('#teacher-essay[contenteditable="true"]');
    if(!editor)return;
    const beforeSnapshot=teacherEssaySnapshot(editor);
    const selection=window.getSelection();
    if(teacherReplacementInputTypes.has(event.inputType)&&typeof event.data==='string'&&event.data.length&&!event.isComposing&&event.cancelable&&selection?.rangeCount){
      const insertionRange=selection.getRangeAt(0).cloneRange();
      if(!editor.contains(insertionRange.commonAncestorContainer))return;
      event.preventDefault();
      if(!insertionRange.collapsed){insertionRange.deleteContents();insertionRange.collapse(true);}
      if(insertTeacherAuthoredText(editor,event.data,insertionRange)){
        rememberTeacherEssaySelection();recordTeacherEssayUndo(beforeSnapshot);teacherEssayPendingInputSnapshot=null;scheduleTeacherFeedbackDraftSave();
      }
      return;
    }
  },true);
  document.addEventListener('compositionstart',event=>{
    const editor=event.target.closest?.('#teacher-essay[contenteditable="true"]'),selection=window.getSelection();
    if(!editor||!selection?.rangeCount)return;
    const beforeSnapshot=teacherEssaySnapshot(editor),range=selection.getRangeAt(0).cloneRange();
    if(!editor.contains(range.commonAncestorContainer))return;
    if(!range.collapsed){range.deleteContents();range.collapse(true);}
    const authored=document.createElement('span');authored.dataset.teacherAuthored='true';
    authored.style.fontFamily=teacherFeedbackStyle.font;authored.style.color=teacherFeedbackStyle.color;authored.style.whiteSpace='break-spaces';
    const composingText=document.createTextNode('');authored.append(composingText);range.insertNode(authored);
    const caret=document.createRange();caret.setStart(composingText,0);caret.collapse(true);selection.removeAllRanges();selection.addRange(caret);
    teacherEssayComposition={editor,authored,beforeSnapshot};teacherEssayPendingInputSnapshot=null;
  },true);
  document.addEventListener('compositionend',event=>{
    const editor=event.target.closest?.('#teacher-essay[contenteditable="true"]'),composition=teacherEssayComposition;
    if(!editor||composition?.editor!==editor)return;
    if(composition.authored.isConnected&&!composition.authored.textContent)composition.authored.remove();
    rememberTeacherEssaySelection();recordTeacherEssayUndo(composition.beforeSnapshot);teacherEssayPendingInputSnapshot=null;
    teacherEssayComposition=null;scheduleTeacherFeedbackDraftSave();
  },true);
  document.addEventListener('paste',event=>{
    const editor=event.target.closest?.('#teacher-essay[contenteditable="true"]');if(!editor)return;
    event.preventDefault();event.stopImmediatePropagation();pasteTeacherEssayContent(editor,event.clipboardData);
  },true);
  document.addEventListener('beforeinput',event=>{
    const editor=event.target.closest?.('#teacher-essay[contenteditable="true"]');
    if(editor&&!event.defaultPrevented&&!event.isComposing&&event.inputType!=='insertCompositionText')teacherEssayPendingInputSnapshot=teacherEssaySnapshot(editor);
  },true);
  document.addEventListener('keydown',event=>{
    const editor=event.target.closest?.('#teacher-essay[contenteditable="true"]')||document.activeElement?.closest?.('#teacher-essay[contenteditable="true"]');
    if(!editor||!(event.metaKey||event.ctrlKey)||event.key.toLowerCase()!=='z')return;
    const handled=event.shiftKey?redoTeacherEssayChange(editor):undoTeacherEssayChange(editor);if(!handled)return;
    event.preventDefault();event.stopImmediatePropagation();
  },true);
  document.addEventListener('selectionchange',rememberTeacherEssaySelection,true);
  document.addEventListener('pointerup',event=>{
    const editor=event.target.closest?.('#teacher-essay');if(!editor)return;
    requestAnimationFrame(()=>applyTeacherFeedbackTypingStyle(editor));
  },true);
  document.addEventListener('keyup',event=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    const editor=event.target.closest?.('#teacher-essay');if(editor)applyTeacherFeedbackTypingStyle(editor);
  },true);
  document.addEventListener('click',event=>{
    const tool=event.target.closest('.teacher-editor .ipu-marking-toolbar [data-teacher-format],.teacher-editor .ipu-marking-toolbar [data-colour],.teacher-editor .ipu-marking-toolbar [data-highlight]');
    if(!tool)return;
    event.preventDefault();event.stopImmediatePropagation();
    const editor=document.querySelector('#teacher-essay');restoreTeacherEssaySelection(editor);
    if(tool.dataset.teacherFormat==='undo'){if(!undoTeacherEssayChange(editor))document.execCommand('undo',false);return;}
    if(tool.dataset.teacherFormat==='redo'){if(!redoTeacherEssayChange(editor))document.execCommand('redo',false);return;}
    const beforeSnapshot=teacherEssaySnapshot(editor),multiRanges=app.teacherFeedbackRangesFor(editor);
    if(tool.dataset.highlight){const wasActive=tool.classList.contains('is-active');document.querySelectorAll('.colour-tools button').forEach(button=>button.classList.remove('is-active'));if(!wasActive)tool.classList.add('is-active');app.state.activeHighlight=wasActive?null:tool.dataset.highlight;}
    if(tool.dataset.colour)app.state.activeTextColour=tool.dataset.colour;
    if(multiRanges.length){
      if(tool.dataset.colour){teacherFeedbackStyle.color=tool.dataset.colour;document.querySelectorAll('.teacher-editor .ipu-marking-toolbar [data-colour]').forEach(swatch=>swatch.classList.toggle('is-active',swatch===tool));}
      app.applyToTeacherFeedbackRanges(editor,()=>{
        if(tool.dataset.teacherFormat)document.execCommand(tool.dataset.teacherFormat,false);
        else document.execCommand(tool.dataset.colour?'foreColor':'hiliteColor',false,tool.dataset.colour||tool.dataset.highlight);
      });
    }else if(tool.dataset.teacherFormat)document.execCommand(tool.dataset.teacherFormat,false);
    else if(tool.dataset.colour){
      teacherFeedbackStyle.color=tool.dataset.colour;
      document.querySelectorAll('.teacher-editor .ipu-marking-toolbar [data-colour]').forEach(swatch=>swatch.classList.toggle('is-active',swatch===tool));
      document.execCommand('styleWithCSS',false,true);document.execCommand('foreColor',false,teacherFeedbackStyle.color);
    }else document.execCommand('hiliteColor',false,tool.dataset.highlight);
    rememberTeacherEssaySelection();
    if(editor.innerHTML!==beforeSnapshot.html)recordTeacherEssayUndo(beforeSnapshot);
  },true);
  markingToolbarMarkup = (includePronunciation=false) => `<div class="ipu-marking-toolbar" aria-label="Thanh công cụ soạn feedback">
    <div class="ipu-marking-toolbar__row" aria-label="Định dạng cơ bản">
      <select data-marking-font aria-label="Font chữ"><option value="Georgia" selected>Georgia · feedback</option><option>Arial</option><option>Calibri</option><option>Garamond</option><option>Poppins</option><option>Nunito</option></select>
      <select data-marking-size aria-label="Cỡ chữ"><option value="">Cỡ chữ</option><option value="3">14</option><option value="4">16</option><option value="5">18</option><option value="6">22</option></select>
      <span class="ipu-toolbar-divider" aria-hidden="true"></span>
      <button data-teacher-format="bold" title="In đậm (Ctrl/Cmd + B)" aria-label="In đậm"><b>B</b></button>
      <button data-teacher-format="italic" title="In nghiêng (Ctrl/Cmd + I)" aria-label="In nghiêng"><i>I</i></button>
      <button data-teacher-format="underline" title="Gạch chân (Ctrl/Cmd + U)" aria-label="Gạch chân"><u>U</u></button>
      <span class="ipu-toolbar-divider" aria-hidden="true"></span>
      <button data-teacher-format="undo" title="Hoàn tác (Ctrl/Cmd + Z)" aria-label="Hoàn tác"><i class="ipu-history-icon undo"><i class=ic-undo></i></i></button>
      <button data-teacher-format="redo" title="Làm lại (Ctrl/Cmd + Shift + Z)" aria-label="Làm lại"><i class="ipu-history-icon redo"><i class=ic-redo></i></i></button>
    </div>
    <div class="ipu-marking-toolbar__row" aria-label="Danh sách và bố cục">
      <button data-teacher-format="insertOrderedList" title="Danh sách đánh số (Ctrl/Cmd + Shift + 7)" aria-label="Danh sách đánh số"><i class="ipu-list-icon numbered"></i></button>
      <button data-teacher-format="insertUnorderedList" title="Danh sách dấu đầu dòng (Ctrl/Cmd + Shift + 8)" aria-label="Danh sách dấu đầu dòng"><i class="ipu-list-icon bulleted"></i></button>
      <span class="ipu-toolbar-divider" aria-hidden="true"></span>
      <button data-teacher-format="justifyLeft" title="Căn trái (Ctrl/Cmd + Shift + L)" aria-label="Căn trái"><i class="ipu-align-icon left"></i></button>
      <button data-teacher-format="justifyCenter" title="Căn giữa (Ctrl/Cmd + Shift + E)" aria-label="Căn giữa"><i class="ipu-align-icon center"></i></button>
      <button data-teacher-format="justifyRight" title="Căn phải (Ctrl/Cmd + Shift + R)" aria-label="Căn phải"><i class="ipu-align-icon right"></i></button>
      <button data-teacher-format="justifyFull" title="Căn đều hai bên (Ctrl/Cmd + Shift + J)" aria-label="Căn đều hai bên"><i class="ipu-align-icon full"></i></button>
      <span class="ipu-toolbar-divider" aria-hidden="true"></span>
      <span class="ipu-table-tools" aria-label="Công cụ bảng"><button class="ipu-table-insert" data-table-action="insert" title="Chèn bảng" aria-label="Chèn bảng"><i class=ic-grid></i> Bảng</button></span>
    </div>
    <div class="ipu-marking-toolbar__row ipu-marking-toolbar__feedback-row" aria-label="Màu sắc và phản hồi">
      <span class="ipu-toolbar-label ipu-colour-label" aria-label="Màu chữ">Aa</span>
      <span class="colour-tools ipu-ink-tools" aria-label="Chọn màu chữ"><button class="ink-swatch navy" data-colour="#14213d" title="Chữ navy" aria-label="Chữ navy"></button><button class="ink-swatch red is-active" data-colour="#c62828" title="Chữ đỏ · mặc định feedback" aria-label="Chữ đỏ, mặc định feedback"></button><button class="ink-swatch orange" data-colour="#ff4b0b" title="Chữ cam" aria-label="Chữ cam"></button><button class="ink-swatch blue" data-colour="#2563eb" title="Chữ xanh dương" aria-label="Chữ xanh dương"></button><button class="ink-swatch green" data-colour="#16a34a" title="Chữ xanh lá" aria-label="Chữ xanh lá"></button><button class="ink-swatch purple" data-colour="#7c3aed" title="Chữ tím" aria-label="Chữ tím"></button></span>
      <span class="ipu-toolbar-divider" aria-hidden="true"></span>
      <span class="ipu-toolbar-label ipu-highlight-label" aria-label="Highlight"><i class=ic-highlight></i></span>
      <span class="colour-tools ipu-highlight-tools" aria-label="Chọn màu highlight"><button class="highlight-choice yellow" data-highlight="#fff3a8" title="Highlight vàng" aria-label="Highlight vàng">Vàng</button><button class="highlight-choice green" data-highlight="#c8f2d5" title="Highlight xanh lá" aria-label="Highlight xanh lá">Lá</button><button class="highlight-choice blue" data-highlight="#cfe7ff" title="Highlight xanh dương" aria-label="Highlight xanh dương">Lam</button><button class="highlight-choice pink" data-highlight="#ffd6e3" title="Highlight hồng" aria-label="Highlight hồng">Hồng</button><button class="highlight-choice gray" data-highlight="#d9dee7" title="Highlight xám" aria-label="Highlight xám">Xám</button></span>
      <span class="ipu-toolbar-divider" aria-hidden="true"></span>
      <span class="ipu-feedback-actions" aria-label="Công cụ phản hồi">
        ${includePronunciation?pronunciationToolMarkup():''}
        <button class="ipu-comment-tool" data-action="add-comment" title="Thêm comment (Ctrl/Cmd + Shift + M)"><i class=ic-comment></i> Comment</button>
        <button class="ipu-sample-tool" data-action="format-sample" title="Đoạn mẫu · bật/tắt định dạng (Ctrl/Cmd + Alt + Shift + M)" aria-label="Đoạn mẫu"><i class=ic-sparkle></i> Đoạn mẫu</button>
        <button class="ipu-dropdown-tool ipu-dropdown-tool--icon" data-action="insert-rich-dropdown" title="Chèn dropdown" aria-label="Chèn dropdown"><i class=ic-down></i></button>
      </span>
    </div>
  </div>`;
  bindWithThreeRowMarkingToolbar=app.bind;
  app.bind=function(){
    bindWithThreeRowMarkingToolbar();
    document.querySelectorAll('.teacher-editor .toolbar,.speaking-toolbar').forEach(toolbar=>{
      if(toolbar.closest('.readonly-editor'))return;
      const task=app.taskById(app.state.params.id);
      const includePronunciation=app.state.role==='teacher'&&app.state.route==='marking'&&task?.type==='speaking'&&toolbar.classList.contains('speaking-toolbar');
      toolbar.innerHTML=markingToolbarMarkup(includePronunciation);
      toolbar.classList.add('ipu-three-row-toolbar');
    });
  };
}

export function installMarkingToolbar(scope) {
  app = scope;
  minimalMarkingToolbarMarkup = () => `<div class="ipu-minimal-rail" aria-label="Thanh công cụ feedback">
    <button class="ipu-comment-tool" data-action="add-comment" title="Thêm comment" aria-label="Thêm comment"><i class=ic-comment></i></button>
    <span class="ipu-rail-divider" aria-hidden="true"></span>
    <button data-teacher-format="bold" title="In đậm" aria-label="In đậm"><b>B</b></button>
    <button data-teacher-format="italic" title="In nghiêng" aria-label="In nghiêng"><i>I</i></button>
    <button data-teacher-format="underline" title="Gạch chân" aria-label="Gạch chân"><u>U</u></button>
    <button data-teacher-format="insertUnorderedList" title="Danh sách" aria-label="Danh sách">•</button>
    <button data-teacher-format="justifyLeft" title="Căn trái" aria-label="Căn trái">≡</button>
    <button data-table-action="insert" title="Chèn bảng" aria-label="Chèn bảng"><i class=ic-grid></i></button>
    <span class="ipu-rail-spacer"></span>
    <button data-teacher-format="undo" title="Hoàn tác" aria-label="Hoàn tác"><i class=ic-undo></i></button>
    <button data-teacher-format="redo" title="Làm lại" aria-label="Làm lại"><i class=ic-redo></i></button>
    <button class="ipu-more-trigger" data-action="toggle-marking-more" title="Thêm công cụ" aria-label="Thêm công cụ" aria-expanded="false">•••</button>
    <div class="ipu-marking-more" aria-label="Công cụ bổ sung">
      <label>Font<select data-marking-font aria-label="Font chữ"><option value="">Mặc định</option><option>Arial</option><option>Calibri</option><option>Georgia</option><option>Garamond</option><option>Poppins</option><option>Nunito</option></select></label>
      <label>Cỡ chữ<select data-marking-size aria-label="Cỡ chữ"><option value="">Mặc định</option><option value="3">14</option><option value="4">16</option><option value="5">18</option><option value="6">22</option></select></label>
      <div class="ipu-more-actions"><button data-teacher-format="insertOrderedList" title="Danh sách đánh số">1.</button><button data-teacher-format="justifyCenter" title="Căn giữa">≡</button><button data-teacher-format="justifyRight" title="Căn phải"><i class=ic-alignr></i></button><button data-teacher-format="justifyFull" title="Căn đều hai bên"><i class=ic-list></i></button><button data-table-action="add-row" title="Thêm hàng">+H</button><button data-table-action="delete-row" title="Xóa hàng">−H</button><button data-table-action="add-column" title="Thêm cột">+C</button><button data-table-action="delete-column" title="Xóa cột">−C</button><button class="ipu-sample-tool" data-action="format-sample" title="Đoạn mẫu"><i class=ic-sparkle></i></button></div>
    </div>
  </div>`;
  markingPaletteMarkup = () => `<div class="ipu-marking-palette" aria-label="Màu chữ và highlight">
    <div><span class="ipu-toolbar-label">A Màu chữ</span><span class="colour-tools ipu-ink-tools"><button class="ink-swatch navy" data-colour="#14213d" title="Chữ navy"></button><button class="ink-swatch red" data-colour="#dc2626" title="Chữ đỏ"></button><button class="ink-swatch orange" data-colour="#ff4b0b" title="Chữ cam"></button><button class="ink-swatch blue" data-colour="#2563eb" title="Chữ xanh dương"></button><button class="ink-swatch green" data-colour="#16a34a" title="Chữ xanh lá"></button><button class="ink-swatch purple" data-colour="#7c3aed" title="Chữ tím"></button></span></div>
    <span class="ipu-palette-divider" aria-hidden="true"></span>
    <div><span class="ipu-toolbar-label"><i class=ic-folder></i> Highlight</span><span class="colour-tools ipu-highlight-tools"><button class="highlight-choice yellow" data-highlight="#fff3a8" title="Highlight vàng">Vàng</button><button class="highlight-choice green" data-highlight="#c8f2d5" title="Highlight xanh lá">Lá</button><button class="highlight-choice blue" data-highlight="#cfe7ff" title="Highlight xanh dương">Lam</button><button class="highlight-choice pink" data-highlight="#ffd6e3" title="Highlight hồng">Hồng</button><button class="highlight-choice gray" data-highlight="#d9dee7" title="Highlight xám">Xám</button></span></div>
  </div>`;
  bindWithMinimalMarkingToolbar=app.bind;
  app.bind=function(){
    bindWithMinimalMarkingToolbar();
    document.querySelectorAll('.teacher-editor .toolbar').forEach(toolbar=>{
      if(toolbar.closest('.readonly-editor'))return;
      toolbar.className='toolbar ipu-three-row-toolbar';
      toolbar.innerHTML=markingToolbarMarkup(false);
      toolbar.parentElement?.querySelector(':scope > .ipu-marking-palette')?.remove();
      toolbar.querySelectorAll('button[title]').forEach(button=>{
        const label=button.getAttribute('title');
        if(!label)return;
        button.dataset.tooltip=label;
        button.removeAttribute('title');
      });
    });
  };
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="toggle-marking-more"]');
    if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    const rail=trigger.closest('.ipu-minimal-rail'),open=rail?.classList.toggle('is-more-open');
    trigger.setAttribute('aria-expanded',String(Boolean(open)));
  },true);
}

export function installSampleAndPronunciation(scope) {
  app = scope;
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="format-sample"]');
    if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    const editor=document.querySelector('#teacher-essay'),selection=window.getSelection();
    const focusedBlock=(selection?.anchorNode?.nodeType===1?selection.anchorNode:selection?.anchorNode?.parentElement)?.closest('blockquote');
    if(editor&&focusedBlock?.classList.contains('teacher-sample-block')&&editor.contains(focusedBlock)){
      const paragraph=document.createElement('p');
      focusedBlock.querySelector('.teacher-sample-note')?.remove();
      while(focusedBlock.firstChild)paragraph.append(focusedBlock.firstChild);
      focusedBlock.replaceWith(paragraph);
      app.notify('Đã bỏ định dạng đoạn mẫu.');
      return;
    }
    if(!editor||!selection?.rangeCount||selection.isCollapsed||!selection.toString().trim()||!editor.contains(selection.anchorNode)||!editor.contains(selection.focusNode)){
      app.notify('Hãy bôi chọn đoạn mẫu trong phần bài làm trước.');return;
    }
    document.execCommand('styleWithCSS',false,true);
    document.execCommand('fontName',false,teacherFeedbackStyle.font);
    document.execCommand('foreColor',false,teacherFeedbackStyle.color);
    document.execCommand('formatBlock',false,'blockquote');
    const sampleBlock=(selection.anchorNode?.nodeType===1?selection.anchorNode:selection.anchorNode?.parentElement)?.closest('blockquote');
    const target=sampleBlock||editor.querySelector('blockquote:last-of-type');
    if(target){
      target.classList.add('teacher-sample-block');
      const teacherName=String(app.state.accountName||app.current().name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
      const honorific=/^co(?:\s|$)/.test(teacherName)?'Cô':/^thay(?:\s|$)/.test(teacherName)?'Thầy':'Giáo viên';
      const note=document.createElement('p');note.className='teacher-sample-note';note.contentEditable='false';note.textContent=`${honorific} viết lại đoạn trên của em cho ý mượt hơn nhé`;
      target.insertBefore(note,target.firstChild);
    }
    app.notify('Đã định dạng đoạn mẫu của giáo viên.');
  },true);
  isTeacherSpeakingMarking=()=>app.state.role==='teacher'&&app.state.route==='marking'&&app.taskById(app.state.params.id)?.type==='speaking';
  selectedPronunciationError=selection=>{
    const node=selection?.anchorNode?.nodeType===1?selection.anchorNode:selection?.anchorNode?.parentElement;
    const end=selection?.focusNode?.nodeType===1?selection.focusNode:selection?.focusNode?.parentElement;
    const error=node?.closest?.('.ipu-pronunciation-error');
    return error&&error===end?.closest?.('.ipu-pronunciation-error')?error:null;
  };
  formatPronunciationError=()=>{
    if(!isTeacherSpeakingMarking())return;
    const editor=document.querySelector('.speaking-marking #teacher-essay'),selection=window.getSelection();
    if(!editor||!selection?.rangeCount||selection.isCollapsed||!selection.toString().trim()||!editor.contains(selection.anchorNode)||!editor.contains(selection.focusNode)){
      app.notify('Hãy bôi chọn từ học viên phát âm sai trước.');return;
    }
    const existing=selectedPronunciationError(selection);
    if(existing){
      const marker=existing.nextElementSibling?.classList.contains('ipu-pronunciation-marker')?existing.nextElementSibling:null;
      const fragment=document.createDocumentFragment();while(existing.firstChild)fragment.append(existing.firstChild);existing.replaceWith(fragment);marker?.remove();
      app.notify('Đã bỏ đánh dấu lỗi phát âm.');return;
    }
    const range=selection.getRangeAt(0),contents=range.extractContents();
    const error=document.createElement('span');error.className='ipu-pronunciation-error';error.setAttribute('data-feedback-format','pronunciation-error');error.setAttribute('title','Lỗi phát âm');error.append(contents);
    const marker=document.createElement('sup');marker.className='ipu-pronunciation-marker';marker.contentEditable='false';marker.setAttribute('aria-label','Lỗi phát âm');marker.setAttribute('title','Lỗi phát âm');marker.innerHTML='<i class=ic-volume></i>×';
    range.insertNode(marker);range.insertNode(error);
    const next=document.createRange();next.setStartAfter(marker);next.collapse(true);selection.removeAllRanges();selection.addRange(next);
    app.notify('Đã đánh dấu lỗi phát âm.');
  };
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="format-pronunciation"]');
    if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();formatPronunciationError();
  },true);
  document.addEventListener('keydown',event=>{
    const editor=event.target.closest('#teacher-essay');
    if(!editor||(event.altKey&&!event.ctrlKey&&!event.metaKey)||!(event.ctrlKey||event.metaKey))return;
    const key=event.key.toLowerCase(),shift=event.shiftKey;
    const formatMap={b:'bold',i:'italic',u:'underline'};
    if(formatMap[key]&&!shift){event.preventDefault();document.execCommand(formatMap[key]);return;}
    if(shift&&key==='7'){event.preventDefault();document.execCommand('insertOrderedList');return;}
    if(shift&&key==='8'){event.preventDefault();document.execCommand('insertUnorderedList');return;}
    if(shift&&{l:'justifyLeft',e:'justifyCenter',r:'justifyRight',j:'justifyFull'}[key]){event.preventDefault();document.execCommand({l:'justifyLeft',e:'justifyCenter',r:'justifyRight',j:'justifyFull'}[key]);return;}
    if(shift&&key==='p'&&isTeacherSpeakingMarking()){event.preventDefault();formatPronunciationError();return;}
    if(shift&&event.altKey&&key==='m'){event.preventDefault();document.querySelector('[data-action="format-sample"]')?.click();return;}
    if(shift&&key==='m'){event.preventDefault();document.querySelector('[data-action="add-comment"]')?.click();}
  },true);
}

export function installFeedbackDraftLookup(scope) {
  app = scope;
  feedbackDraftForVersion = versionId => app.database.feedbackDrafts?.[`${app.state.accountId}:${versionId}`]||null;
}

export function installMarkingVersionPicker(scope) {
  app = scope;
  openMarkingVersionPicker = (taskId,studentId,classId) => {
    // Finish the old editor draft before the picker can change the active task.
    // The draft capture is synchronous, so its version ID remains the one shown
    // in the editor even while its network save continues in the background.
    window.ipuCommitFeedbackDraft?.();
    // Student-created work is intentionally stored separately from the
    // teacher's class-task list. Resolve it with the selected class before
    // falling back to the current route's task lookup (which may lack a class).
    const task=[...app.classCurriculumTasks(classId),...(app.database.studentExtraTasks||[]).filter(item=>item.classId===classId)]
      .find(item=>item.id===taskId)||app.taskById(taskId);
    const student=app.rosterForClass(classId).find(item=>item.id===studentId)||app.database.students?.[studentId]||{name:studentId};
    const versions=app.submissionVersionsFor(studentId,task,classId);
    if(!task||!versions.length){app.notify('Học viên chưa có Version bài nộp để chấm.');return;}
    app.modal(`<section class="version-picker"><p class="eyebrow">CHẤM BÀI / CHỌN VERSION</p><h2>${app.escape(student.name)} · ${app.escape(task.title)}</h2><p class="muted">Chọn đúng bản nộp cần chấm. Với link Google Docs, mở link để sửa bài rồi bấm “Đánh dấu đã chấm” tại version tương ứng.</p><div class="version-picker-list">${versions.map((version,index)=>{const feedback=app.feedbackForVersion(studentId,task,classId,version.id),link=version.submittedLinkUrl||'',isLink=Boolean(link)||version.metadata?.submissionMethod==='google_docs',review=app.database.externalSubmissionReviews?.[version.id];return `<div class="version-picker-row ${isLink&&link?'version-picker-row--link':''}">${isLink&&link?`<a class="version-picker-link" href="${app.escape(link)}" target="_blank" rel="noopener"><span><b>Version ${version.version}${index===0?' · Mới nhất':''} <i>LINK</i></b><small>Nộp lúc ${app.escape(app.versionDate(version.submittedAt))}</small></span><em>Mở link trực tiếp <i class=ic-ext></i></em></a>`:`<button data-action="grade-submission-version" data-id="${app.escape(task.id)}" data-student-id="${app.escape(studentId)}" data-class-id="${app.escape(classId)}" data-version-id="${app.escape(version.id)}"><span><b>Version ${version.version}${index===0?' · Mới nhất':''}</b><small>Nộp lúc ${app.escape(app.versionDate(version.submittedAt))}</small></span><em>${feedback?'Đã có feedback':'Chấm version này'} ›</em></button>`}${isLink&&link?`<div class="version-picker-actions"><button type="button" class="version-picker-review ${review?'is-reviewed':''}" data-action="toggle-external-review" data-version-id="${app.escape(version.id)}" data-task-id="${app.escape(task.id)}" data-student-id="${app.escape(studentId)}" data-class-id="${app.escape(classId)}" aria-pressed="${Boolean(review)}">${review?'<i class=ic-check></i> Đã chấm trên Docs':'Đánh dấu đã chấm'}</button>${!feedback&&app.authBridge?.enabled?app.button('Xóa version','confirm-delete-submission-version','outline',`data-version-id="${app.escape(version.id)}" data-owner-role="teacher"`):`<span class="version-delete-guard">${feedback?'Đã có feedback':''}</span>`}</div>`:!feedback&&app.authBridge?.enabled?app.button('Xóa version','confirm-delete-submission-version','outline',`data-version-id="${app.escape(version.id)}" data-owner-role="teacher"`):`<span class="version-delete-guard">${feedback?'Đã có feedback':''}</span>`}</div>`;}).join('')}</div></section>`);
  };
}

export function installVersionMarkingAndDrafts(scope) {
  app = scope;
  markingWithVersionSelection = marking;
  marking = function(task){
    const teacherName=app.escape(app.state.accountName||app.current().name||'Giáo viên');
    const studentId=app.state.params.studentId||'',classId=app.state.params.classId||task?.classId||app.defaultClassId;
    const versions=app.submissionVersionsFor(studentId,task,classId);
    const selected=versions.find(item=>item.id===app.state.params.submissionVersionId)||versions[0];
    const selectedFeedback=selected&&task?app.feedbackForVersion(studentId,task,classId,selected.id):null;
    const selectedDraft=selected?app.database.feedbackDrafts?.[`${app.state.accountId}:${selected.id}`]||null:null;
    const workingDraft=selectedDraft&&(!selectedFeedback||new Date(selectedDraft.updatedAt||0)>new Date(selectedFeedback.publishedAt||0))?selectedDraft:null;
    // Restore the published feedback only when switching to a different
    // submission Version. This keeps an in-progress edit intact on the
    // current Version while making every saved feedback editable on return.
    const feedbackWorkspaceKey=`${studentId}:${classId}:${task?.id||''}:${selected?.id||''}`;
    if(app.state.markingFeedbackWorkspaceKey!==feedbackWorkspaceKey){
      app.state.markingFeedbackWorkspaceKey=feedbackWorkspaceKey;
      app.state.selectedCriteria=[...(workingDraft?.criteria||selectedFeedback?.criteria||[])];
    }
    const className=app.database.classes.find(item=>item.id===classId)?.name||classId;
    let view=markingWithVersionSelection(task).replace(/<b>Cô Lan<\/b>/g,`<b>${teacherName}</b>`).replace(' / WS K12',` / ${app.escape(className)}`);
    if(!selected||!task)return view;
    if(selected.metadata?.submissionMethod==='google_docs'){
      const review=app.database.externalSubmissionReviews?.[selected.id],link=selected.submittedLinkUrl||'';
      return `<section class="external-docs-marking"><p class="eyebrow">CHẤM WRITING / ${app.escape(className)}</p><h1>${app.escape(task.title)}</h1><p><b>${app.escape(app.database.students?.[studentId]?.name||studentId)}</b> · ${studentId}</p><div class="external-docs-marking__version"><b>Version ${app.escape(String(selected.version))} · Nộp ${app.escape(app.versionDate(selected.submittedAt))}</b><span class="chip">Học viên nộp link Google Docs</span></div>${versions.length>1?`<nav class="external-docs-marking__versions" aria-label="Chọn version">${versions.map(version=>app.button(`Version ${version.version}${version.id===selected.id?' · Đang xem':''}`,'grade-submission-version','outline',`data-id="${app.escape(task.id)}" data-student-id="${app.escape(studentId)}" data-class-id="${app.escape(classId)}" data-version-id="${app.escape(version.id)}"`)).join('')}</nav>`:''}${link?`<a class="btn primary external-docs-marking__open" href="${app.escape(link)}" target="_blank" rel="noopener">Mở bài trên Google Docs <i class=ic-ext></i></a>`:'<p class="error">Version này chưa có link Google Docs hợp lệ.</p>'}<p>Phần chấm chữa diễn ra trong Google Docs, không xuất bản feedback trên IPU. Sau khi chấm xong, hãy cập nhật trạng thái dưới đây để học viên và thống kê biết bài đã được chấm.</p><button class="btn ${review?'outline':'primary'}" data-action="toggle-external-review" data-version-id="${app.escape(selected.id)}" data-task-id="${app.escape(task.id)}" data-student-id="${app.escape(studentId)}" data-class-id="${app.escape(classId)}">${review?'<i class=ic-check></i> Đã chấm trên Google Docs · Bỏ đánh dấu':'Đánh dấu đã chấm'}</button></section>`;
    }
    if(selectedFeedback)view=view.replace('>Xuất bản feedback<','>Cập nhật feedback<');
    const versionInfo=`<div class="writing-marking-version"><b>Đang chấm Version ${selected.version}</b><span>Nộp ${app.escape(app.versionDate(selected.submittedAt))}</span></div>`;
    const publishLabel=selectedFeedback?'Cập nhật feedback':'Xuất bản feedback';
    // Comments are persisted independently from the rich-text document. On
    // reopening a saved feedback, reconnect their durable IDs to the marks in
    // that document so both click-to-flash and delete keep working.
    const reviewedDocument=document.createElement('div');
    reviewedDocument.innerHTML=workingDraft?.contentHtml||selectedFeedback?.editedHtml||selectedFeedback?.comment||selected.text||'<p>Version này không có nội dung văn bản.</p>';
    const savedComments=workingDraft?.comments||selectedFeedback?.comments||[];
    const anchors=[...reviewedDocument.querySelectorAll('.comment-anchor,[data-comment-id]')];
    savedComments.forEach((comment,index)=>{
      const selectedTexts=app.feedbackSelectedTexts(comment.selectedTexts||comment.selected_text||comment.selectedText);
      const anchorId=comment.anchorId||comment.anchor_id;
      const linked=anchorId?anchors.filter(node=>node.dataset.commentId===anchorId):app.feedbackAnchorsForTexts(anchors,selectedTexts);
      const matched=linked.length?linked:(anchors[index]?[anchors[index]]:[]);
      const commentId=`teacher-feedback-${comment.id||index}`;
      comment._teacherAnchorId=commentId;
      matched.forEach(anchor=>{const color=comment.highlight_color||comment.highlightColor||'#fff3a8';anchor.dataset.commentId=commentId;anchor.dataset.highlightColor=color;anchor.style.backgroundColor=color;anchor.classList.add('comment-anchor');});
    });
    const safeAnswer=reviewedDocument.innerHTML;
    const words=(selected.text||'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').match(/\S+/g)?.length||0;
    const duration=Number(selected.durationSeconds)>0?app.formatWritingDuration(selected.durationSeconds):'Chưa ghi nhận';
    const due=task.markDueAt?new Date(task.markDueAt):app.markingDueFor(task,classId);
    const dueCopy=due?`Hạn chấm: ${app.date(due)}`:task.source==='student_extra'?'Bài nộp thêm · không deadline':'Chưa đặt hạn chấm';
    const submissionState=selected.submittedAt&&task.deadline&&new Date(selected.submittedAt)>new Date(task.deadline)?'Nộp muộn':'Đã nộp';
    const comments=savedComments.map((comment,index)=>{const selectedTexts=app.feedbackSelectedTexts(comment.selectedTexts||comment.selected_text||comment.selectedText),selectedTextValue=selectedTexts.length>1?JSON.stringify(selectedTexts):selectedTexts[0]||'';return `<article data-comment-id="${app.escape(comment._teacherAnchorId||`teacher-feedback-${comment.id||index}`)}" data-anchor-id="${app.escape(comment.anchorId||comment.anchor_id||'')}" data-selected-text="${app.escape(selectedTextValue)}" data-highlight-color="${app.escape(comment.highlight_color||comment.highlightColor||'#fff3a8')}"><div class="comment-meta"><b>${teacherName}</b><button class="plain delete-comment" data-action="delete-comment" data-comment-id="${app.escape(comment._teacherAnchorId||`teacher-feedback-${comment.id||index}`)}" aria-label="Xóa comment" title="Xóa comment"><i class=ic-trash></i></button></div><div class="inline-comment" contenteditable="true" role="textbox" aria-label="Comment của giáo viên, có thể sửa trực tiếp">${app.escape(comment.comment_text||comment.text||'').replace(/\n/g,'<br>')}</div></article>`;}).join('')||'<p class="muted">Chưa có comment cho Version này.</p>';
    const promptText=task.promptHtml || app.escape(task.instructions||'Đề bài đang được cập nhật.').replace(/\n/g,'<br>');
    const promptAsset=task.promptImage
      ?`<button class="teacher-marking-prompt-zoom" data-action="zoom-prompt" aria-label="Phóng to ảnh đề"><img class="teacher-marking-prompt-image" src="${app.escape(task.promptImage)}" alt="Ảnh đề ${app.escape(task.title)}"></button>`
      :'<div class="teacher-marking-prompt-empty">Chưa có ảnh đề cho task này.</div>';
    const prompt=`<section class="teacher-marking-prompt"><b>Đề bài</b>${promptAsset}<div class="teacher-marking-prompt-copy">${promptText}</div></section>`;
    view=view.replace(/<p class="eyebrow">CHẤM[^<]*<\/p>/,`<p class="eyebrow">CHẤM ${app.escape(app.skill[task.type]?.label?.toUpperCase()||task.type)} / ${app.escape(className)}</p>`)
      .replace(/(<h1>[\s\S]*?<\/h1>)<p>[\s\S]*?<\/p>/,`$1<p>${submissionState} · ${selectedFeedback?'Đã chấm':'Chưa chấm'} · ${app.escape(dueCopy)}</p>`)
      .replace(/<p>Word count: 186<\/p>(?:<p><b>Thời gian viết:<\/b>[\s\S]*?<\/p>)?/,`<p><b>Word count:</b> ${words} từ</p><p><b>Thời gian viết:</b> ${app.escape(duration)}</p>`)
      .replace(/<div id="comment-list">[\s\S]*?<\/aside>/,`<div id="comment-list">${comments}</div></aside>`);
    // Writing is graded inside the class workspace, so a separate top header
    // only consumes vertical space.  Keep its useful Version and publish
    // controls with the task context instead.
    return view
      .replace(/^<div class="heading">[\s\S]*?<\/button><\/div>(?=<div class="marking-grid">)/,'')
      .replace('<aside class="mark-context">',`<aside class="mark-context">${versionInfo}`)
      .replace(/<button class="prompt-image mini" data-action="zoom-prompt">[\s\S]*?<\/button>/,prompt)
      .replace(/(<div class="criteria">[\s\S]*?<\/div>)(<\/aside><section class="teacher-editor">)/,`$1<div class="writing-marking-publish">${app.button(publishLabel,'publish-feedback')}</div>$2`)
      .replace(/<article id="teacher-essay" contenteditable="true">[\s\S]*?<\/article>/,`<article id="teacher-essay" contenteditable="true" data-feedback-version-id="${app.escape(selected.id)}" data-feedback-task-id="${app.escape(task.id)}" data-feedback-student-id="${app.escape(studentId)}" data-feedback-class-id="${app.escape(classId)}">${safeAnswer}</article><small class="teacher-feedback-draft-status" data-feedback-draft-status>${workingDraft?`Đã khôi phục nháp · lưu ${app.escape(app.versionDate(workingDraft.updatedAt))}`:'Nháp feedback sẽ tự lưu khi bạn chỉnh sửa.'}</small>`);
  };
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action="toggle-external-review"]');if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(app.state.role!=='teacher'||!app.state.authenticated||!app.authBridge?.enabled){app.notify('Đăng nhập bằng tài khoản Giáo viên để cập nhật trạng thái chấm.');return;}
    const versionId=trigger.dataset.versionId;trigger.disabled=true;
    try{
      if(app.database.externalSubmissionReviews?.[versionId]){await app.authBridge.clearExternalSubmissionReview({submissionVersionId:versionId});delete app.database.externalSubmissionReviews[versionId];app.notify('Đã bỏ đánh dấu chấm trên Google Docs.');}
      else{
        // Trang chủ GV: cho GV thấy web đang ghi rồi đã ghi xong (Thầy, 2026-12-05).
        const rows=[...document.querySelectorAll(`.teacher-home-grade-row[data-review-row="${CSS.escape(versionId)}"]`)];
        rows.forEach(row=>{row.classList.add('is-saving');row.querySelector('.teacher-home-grade-row__done')?.setAttribute('aria-busy','true');});
        let review;
        try{review=await app.authBridge.markExternalSubmissionReviewed({submissionVersionId:versionId});}
        catch(error){rows.forEach(row=>{row.classList.remove('is-saving');row.classList.add('is-error');row.querySelector('.teacher-home-grade-row__done')?.removeAttribute('aria-busy');window.setTimeout(()=>row.classList.remove('is-error'),450);});throw error;}
        app.database.externalSubmissionReviews ||= {};app.database.externalSubmissionReviews[versionId]=review;
        if(rows.length){
          const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
          rows.forEach(row=>{row.classList.remove('is-saving');row.classList.add('is-done');const done=row.querySelector('.teacher-home-grade-row__done');done?.removeAttribute('aria-busy');if(done){done.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';done.setAttribute('aria-label','Đã ghi nhận đã chấm');}const side=row.querySelector('.teacher-home-grade-row__side .ipu-st');if(side){side.className='ipu-st ipu-st--graded';side.textContent='Đã ghi nhận';}});
          app.notify('Đã ghi nhận: bài đã chấm.');
          await new Promise(done=>window.setTimeout(done,reduce?500:900));
          if(!reduce){rows.forEach(row=>{row.style.height=row.offsetHeight+'px';row.offsetHeight;row.classList.add('is-leaving');});await new Promise(done=>window.setTimeout(done,320));}
          app.render();return;
        }
        app.notify('Đã đánh dấu đã chấm trên Google Docs.');
      }
      if(document.querySelector('.version-picker')){const reviewed=Boolean(app.database.externalSubmissionReviews?.[versionId]);trigger.disabled=false;trigger.classList.toggle('is-reviewed',reviewed);trigger.setAttribute('aria-pressed',String(reviewed));trigger.innerHTML=reviewed?'<i class=ic-check></i> Đã chấm trên Docs':'Đánh dấu đã chấm';}else app.render();
    }catch(error){trigger.disabled=false;app.notify(error instanceof Error?error.message:'Không thể cập nhật trạng thái chấm.');}
  },true);
  teacherFeedbackDraftTimer=null,teacherFeedbackDraftQueue=Promise.resolve(),teacherFeedbackDraftRevision=0,teacherFeedbackDraftObserver=null,teacherFeedbackDraftObservedList=null;
  teacherFeedbackDraftContext=()=>{
    if(app.state.role!=='teacher'||!['marking','teacher-marking'].includes(app.state.route))return null;
    const active=app.state.inlineTeacherMarking,taskId=active?.taskId||app.state.params.id,task=app.taskById(taskId);
    const versionId=active?.versionId||app.state.params.submissionVersionId||document.querySelector('#teacher-essay')?.dataset.feedbackVersionId;
    if(!task||!versionId||!app.state.accountId)return null;
    return {task,versionId,studentId:active?.studentId||app.state.params.studentId||'',classId:active?.classId||app.state.params.classId||app.defaultClassId};
  };
  captureTeacherFeedbackDraft=()=>{
    const editor=document.querySelector('#teacher-essay'),context=teacherFeedbackDraftContext();
    if(!editor||!context)return null;
    // A navigation race must never save the previous task's editor under the
    // newly selected Version. The editor's immutable Version/task context is
    // the final authority; discard rather than mis-link if it disagrees.
    if(editor.dataset.feedbackVersionId!==context.versionId
      ||(editor.dataset.feedbackTaskId&&editor.dataset.feedbackTaskId!==context.task.id)
      ||(editor.dataset.feedbackStudentId&&editor.dataset.feedbackStudentId!==context.studentId)
      ||(editor.dataset.feedbackClassId&&editor.dataset.feedbackClassId!==context.classId))return null;
    return {context,contentHtml:editor.innerHTML,criteria:[...(app.state.selectedCriteria||[])],comments:[...document.querySelectorAll('#comment-list article[data-comment-id]')].map(article=>({
      id:article.dataset.commentId,anchorId:article.dataset.anchorId||'',selectedTexts:app.feedbackSelectedTexts(article.dataset.selectedText),
      text:article.querySelector('.inline-comment,.published-comment,p')?.innerText||'',
      selectedText:article.dataset.selectedText||'',highlightColor:article.dataset.highlightColor||null,
    }))};
  };
  saveTeacherFeedbackDraftNow=()=>{
    const draft=captureTeacherFeedbackDraft();if(!draft||!app.authBridge?.enabled||!app.state.authenticated)return Promise.resolve(false);
    const revision=teacherFeedbackDraftRevision,status=document.querySelector('[data-feedback-draft-status]');
    if(status)status.textContent='Đang lưu nháp…';
    teacherFeedbackDraftQueue=teacherFeedbackDraftQueue.catch(()=>{}).then(async()=>{
      const saved=await app.authBridge.saveTeacherFeedbackDraft({submissionVersionId:draft.context.versionId,contentHtml:draft.contentHtml,criteria:draft.criteria,comments:draft.comments});
      const local={contentHtml:draft.contentHtml,criteria:draft.criteria,comments:draft.comments,updatedAt:saved.updated_at||new Date().toISOString()};
      app.database.feedbackDrafts[`${app.state.accountId}:${draft.context.versionId}`]=local;
      if(revision===teacherFeedbackDraftRevision){const currentStatus=document.querySelector('[data-feedback-draft-status]');if(currentStatus)currentStatus.textContent=`Đã lưu nháp · ${new Date(local.updatedAt).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})}`;}
      else scheduleTeacherFeedbackDraftSave();
      return true;
    }).catch(error=>{
      const currentStatus=document.querySelector('[data-feedback-draft-status]');if(currentStatus)currentStatus.textContent='Chưa lưu được · kiểm tra kết nối rồi thử lại';
      console.warn('Không thể lưu nháp feedback:',error);
      return false;
    });
    return teacherFeedbackDraftQueue;
  };
  window.ipuCommitFeedbackDraft=()=>{clearTimeout(teacherFeedbackDraftTimer);teacherFeedbackDraftTimer=null;return saveTeacherFeedbackDraftNow();};
  
  observeTeacherFeedbackDraftComments=()=>{
    const list=document.querySelector('#comment-list');if(!list||list===teacherFeedbackDraftObservedList)return;
    teacherFeedbackDraftObserver?.disconnect();teacherFeedbackDraftObservedList=list;
    teacherFeedbackDraftObserver=new MutationObserver(()=>scheduleTeacherFeedbackDraftSave());
    teacherFeedbackDraftObserver.observe(list,{subtree:true,childList:true,characterData:true});
  };
  document.addEventListener('input',event=>{
    const essay=event.target.closest?.('#teacher-essay[contenteditable="true"]');
    if(essay){if(teacherEssayComposition?.editor===essay||event.isComposing)return;const beforeSnapshot=teacherEssayPendingInputSnapshot;teacherEssayPendingInputSnapshot=null;markTeacherAuthoredInput(essay,event);recordTeacherEssayUndo(beforeSnapshot);scheduleTeacherFeedbackDraftSave();return;}
    if(event.target.closest?.('#teacher-essay,.teacher-speaking-workspace #teacher-essay,.inline-comment')){
      observeTeacherFeedbackDraftComments();scheduleTeacherFeedbackDraftSave();
    }
  },true);
  document.addEventListener('focusin',event=>{if(event.target.closest?.('#teacher-essay'))observeTeacherFeedbackDraftComments();},true);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&teacherFeedbackDraftTimer){clearTimeout(teacherFeedbackDraftTimer);teacherFeedbackDraftTimer=null;saveTeacherFeedbackDraftNow();}},true);
  speakingMarkingWithFeedbackDraft=speakingMarking;
  speakingMarking=function(task){
    let view=speakingMarkingWithFeedbackDraft(task);
    const studentId=app.state.inlineTeacherMarking?.studentId||app.state.params.studentId||app.currentStudentId(),classId=app.state.inlineTeacherMarking?.classId||app.state.params.classId||app.defaultClassId;
    const selected=app.submissionVersionsFor(studentId,task,classId).find(item=>item.id===(app.state.inlineTeacherMarking?.versionId||app.state.params.submissionVersionId))||app.submissionVersionsFor(studentId,task,classId)[0];
    if(!selected)return view;
    const feedback=app.feedbackForVersion(studentId,task,classId,selected.id),draft=feedbackDraftForVersion(selected.id);
    const workingDraft=draft&&(!feedback||new Date(draft.updatedAt||0)>new Date(feedback.publishedAt||0))?draft:null;
    const workspaceKey=`${studentId}:${classId}:${task?.id||''}:${selected.id}`;
    if(app.state.markingFeedbackWorkspaceKey!==workspaceKey){app.state.markingFeedbackWorkspaceKey=workspaceKey;app.state.selectedCriteria=[...(workingDraft?.criteria||feedback?.criteria||[])];}
    const content=workingDraft?.contentHtml||feedback?.editedHtml||feedback?.comment||'';
    view=view.replace(/<article id="teacher-essay" contenteditable="true"([^>]*)>[\s\S]*?<\/article>/,`<article id="teacher-essay" contenteditable="true" data-feedback-version-id="${app.escape(selected.id)}" data-feedback-task-id="${app.escape(task.id)}" data-feedback-student-id="${app.escape(studentId)}" data-feedback-class-id="${app.escape(classId)}"$1>${content||''}</article><small class="teacher-feedback-draft-status" data-feedback-draft-status>${workingDraft?`Đã khôi phục nháp · lưu ${app.escape(app.versionDate(workingDraft.updatedAt))}`:'Nháp feedback sẽ tự lưu khi bạn chỉnh sửa.'}</small>`);
    return view;
  };
}

export function installFocusCriteria(scope) {
  app = scope;
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="criterion"]');
    if(!trigger||!['marking','teacher-marking'].includes(app.state.route))return;
    event.preventDefault();event.stopImmediatePropagation();
    const criterion=trigger.dataset.criterion;
    const selected=app.state.selectedCriteria||[];
    if(!selected.includes(criterion)&&selected.length>=2){app.notify('Chỉ chọn tối đa 2 tiêu chí cần tập trung.');return;}
    app.state.selectedCriteria=selected.includes(criterion)?selected.filter(item=>item!==criterion):[...selected,criterion];
    trigger.classList.toggle('selected',app.state.selectedCriteria.includes(criterion));
    scheduleTeacherFeedbackDraftSave();
  },true);
}

export function installInlineMarking(scope) {
  app = scope;
  inlineTeacherMarkingForTask=(classId,task)=>{
    const active=app.state.inlineTeacherMarking;
    if(app.state.route!=='teacher-marking'||!active||active.classId!==classId||active.taskId!==task.id)return '';
    const workspace=task.type==='speaking'?speakingMarking(task):marking(task);
    const version=app.submissionVersionsFor(active.studentId,task,classId).find(item=>item.id===active.versionId)||app.submissionVersionsFor(active.studentId,task,classId)[0];
    const prompt=version?.promptText?`<article class="student-extra-marking-prompt"><b>${task.type==='wt2'?'Đề Writing Task 2':'Câu hỏi Speaking'}</b><p>${app.escape(version.promptText)}</p></article>`:'';
    const images=task.type==='wt1'&&version?.signedExtraImages?.length?`<section class="student-extra-marking-images"><b>Ảnh bài làm của học viên</b><div>${version.signedExtraImages.map((item,index)=>item.url?`<a href="${app.escape(item.url)}" target="_blank" rel="noopener"><img src="${app.escape(item.url)}" alt="Ảnh bài làm ${index+1}"></a>`:'').join('')}</div></section>`:'';
    return `<section class="teacher-marking-inline-workspace ${task.type==='speaking'?'teacher-marking-inline-workspace--speaking':''}" aria-label="Khu vực chấm bài đang mở">${prompt}${images}${workspace}</section>`;
  };
}

export function installMarkingViewSwitch(scope) {
  app = scope;
  document.head.insertAdjacentHTML('beforeend','<style id="marking-by-student-layout">.marking-student-browser{grid-template-columns:clamp(82px,8.5vw,115px) minmax(0,1fr)!important}.marking-student-browser .marking-session-sidebar-title{display:block;padding:10px 9px}.marking-student-browser .marking-session-sidebar-title small{display:none}.marking-student-browser .marking-session-picker{padding:6px}.marking-student-browser .marking-student-option{min-height:48px;padding:8px}.marking-student-browser .marking-student-option b{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.marking-student-browser .marking-student-option small{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.marking-student-workspace{display:grid;grid-template-columns:clamp(96px,10vw,130px) minmax(0,1fr);min-height:100%;height:100%}.marking-student-task-column{min-width:0;border-right:1px solid #dce8f2;background:#f8fbff;overflow-y:auto}.marking-student-task-column__head{display:grid;gap:3px;padding:10px 9px;border-bottom:1px solid #dce8f2}.marking-student-task-column__head b{font-size:12px;color:#173c69;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.marking-student-task-column__head small{font-size:12px;color:#72849a}.marking-student-task-grid{display:grid!important;grid-template-columns:1fr!important;gap:6px;padding:7px!important;background:transparent!important}.marking-student-task-grid .marking-task-tile{min-height:46px;padding:7px}.marking-student-task-grid .marking-task-tile b{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.marking-student-task-grid .marking-task-tile small{font-size:12px}.marking-student-editor-column{min-width:0;overflow-y:auto;background:#fbfdff}.marking-student-editor-column>.teacher-marking-inline-workspace{margin:0;padding:14px;border:0;border-radius:0;box-shadow:none;min-height:100%}.marking-student-editor-column .marking-session-empty{height:100%}@media(max-width:960px){.marking-student-browser{grid-template-columns:82px minmax(0,1fr)!important}.marking-student-workspace{grid-template-columns:96px minmax(0,1fr)}}@media(max-width:700px){.marking-student-browser{grid-template-columns:1fr!important}.marking-student-workspace{grid-template-columns:1fr}.marking-student-task-column{border-right:0;border-bottom:1px solid #dce8f2;max-height:265px}.marking-student-editor-column{min-height:480px}}</style>');
  // This handler lives on the application root itself. It is deliberately
  // registered in capture phase, ahead of the legacy generic click router.
  app.root.addEventListener('click',event=>{
    const trigger=event.target.closest?.('[data-action="set-teacher-marking-view"]');
    if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    const nextView=trigger.dataset.view,open=app.state.openTeacherMarkingGroups||[];
    window.ipuCommitFeedbackDraft?.();
    app.state.openTeacherMarkingGroups=open.map(group=>{
      const match=String(group).match(/^class:[^:]+:(.+)$/);
      return match?`class:${nextView}:${match[1]}`:group;
    });
    app.state.teacherMarkingView=nextView;
    app.state.inlineTeacherMarking=null;
    refreshTeacherMarkingBrowser();
  },true);
  // The legacy document router can stop click propagation before it reaches
  // the app root. Catch this one control at window capture phase instead.
  markingViewTransitionTimer=0;
  window.addEventListener('click',event=>{
    const trigger=event.target.closest?.('.marking-view-toggle button');
    if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    const nextView=trigger.dataset.view;
    if(!['by-task','by-student','by-submission'].includes(nextView)||nextView===app.state.teacherMarkingView)return;
    window.ipuCommitFeedbackDraft?.();
    const track=trigger.closest('.marking-view-toggle'),nextIndex=nextView==='by-submission'?0:nextView==='by-task'?1:2;
    track.dataset.activeIndex=String(nextIndex);
    track.querySelectorAll('button').forEach((button,index)=>{
      const active=index===nextIndex;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    });
    app.state.teacherMarkingView=nextView;
    history.pushState(history.state,'',`${location.pathname}${location.search}#marking-view=${nextView}`);
    window.clearTimeout(markingViewTransitionTimer);
    const finishViewChange=()=>{app.state.inlineTeacherMarking=null;app.render();};
    markingViewTransitionTimer=window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ?window.setTimeout(finishViewChange,0)
      :window.setTimeout(finishViewChange,460);
  },true);
}

export function installSlideMarking(scope) {
  app = scope;
  markingWithSlideCompletion=marking;
  marking=function(task){
    if(task?.taskKind!=='slides')return markingWithSlideCompletion(task);
    const writingView=markingWithSlideCompletion({...task,type:'wt2'});
    if(!writingView.includes('teacher-essay'))return writingView;
    const classId=app.state.params.classId||task.classId||app.defaultClassId;
    const prompt=task.templateHtml||task.instructions||'Đề bài do Giáo viên soạn.';
    const asideContent=(writingView.match(/<aside class="mark-context">([\s\S]*?)<\/aside>/)||[])[1]||'';
    const versionInfo=asideContent.match(/<div class="writing-marking-version">[\s\S]*?<\/div>/)?.[0]||'';
    const feedbackControls=asideContent.match(/<hr><b>Tiêu chí cần tập trung<\/b>[\s\S]*?<div class="writing-marking-publish">[\s\S]*?<\/div>/)?.[0]||'';
    const promptContext=`<aside class="mark-context mark-context--slide">${versionInfo}<span class="skill blue">Hoàn thành bài trên slide</span><h3>${app.escape(task.title)}</h3><hr><b>Đề bài · chỉ xem</b><div class="mark-context-slide-prompt">${prompt}</div>${feedbackControls}</aside>`;
    return writingView
      .replace(/<p class="eyebrow">CHẤM WRITING TASK 2[^<]*<\/p>/,`<p class="eyebrow">CHẤM BÀI TẬP TRÊN SLIDE / ${app.escape(app.database.classes.find(item=>item.id===classId)?.name||'Lớp')}</p>`)
      .replace(/<aside class="mark-context">[\s\S]*?<\/aside>/,promptContext);
  };
}
