// Phần riêng của Team học thuật: danh sách và trình soạn giáo án, version giáo án, áp dụng giáo án cho lớp,
// xem trước như học viên, nhập/xuất Excel giáo án, thư viện tài liệu và thống kê điểm.
//
// Tách nguyên văn khỏi prototype.js để HV, GV và Tư vấn không phải tải; startup.js chỉ import file này khi tài
// khoản có vai trò academic (hoặc khi chạy demo). Cách hoạt động giống advisor-crm.js:
// - Biến dùng chung của prototype.js đọc qua `app.<tên>` (getter trong `sharedScope`).
// - Mỗi hàm install… chạy đúng vị trí cũ của đoạn code trong prototype.js, nên thứ tự bọc render và gắn sự kiện giữ nguyên.
// - curricula, curriculumEdit, academicStats, academicResourceLibrary được render() chung gọi qua hàm chuyển tiếp cùng tên.
//
// Form tạo/sửa bài (taskBuilderModal) và phần lưu bài dùng chung với Giáo viên nên vẫn ở prototype.js.

// Đặt bởi các hàm install…; mọi hàm trong file dùng app.state, app.database, …
let app;
let curriculumEditWithRollout, academicMetricLabels, academicSkillLabels, levelCatalog, academicAvailableClasses, academicClasses, scoreForAcademicMetric, bandLabel, academicChart, curriculaWithTaskBuilder, curriculaWithImageCleanup, curriculumEditWithTaskBuilder, academicStudentPreview, academicTaskPreview, curriculumSheetColumns, curriculumTaskColumns, curriculumRuleColumns, truthy, taskKindFromExcel, ruleValue, exportCurriculumWorkbook, downloadCurriculumWorkbook, xmlRows, parseCurriculumWorkbook, pendingCurriculumImport, renderWithAcademicStudentPreview, renderWithAcademicTaskPreview, persistAcademicTaskData, rolloutChoiceGroupChanges, openCurriculumTaskRollout, curriculumEditWithCommitmentSetup, commitmentTaskGroup, commitmentTaskGroupLabel, curriculumTaskExternalLinks, inlineAcademicName, draggedAcademicTask, openRevisionManager, jumpToAcademicCurriculumSession;

export function curricula(){const isGrid=app.state.curriculumView==='grid',items=Object.values(app.database.curricula);return `<div class="heading"><div><p class="eyebrow">TEAM HỌC THUẬT</p><h1>Giáo án</h1><p>Giáo án hiện hành của IPU. Có thể đổi giữa lưới và danh sách.</p></div></div><div class="class-toolbar"><div class="tabs"><button class="${isGrid?'active':''}" data-action="curriculum-view" data-view="grid">Lưới</button><button class="${!isGrid?'active':''}" data-action="curriculum-view" data-view="list">Danh sách</button></div>${app.button('↑ Import Excel','choose-import','outline')}</div><div class="curricula ${isGrid?'class-grid':''}" ${isGrid?'style="--class-columns:3"':''}>${items.map(curriculum=>{const logo=app.curriculumLevelLogo(curriculum);return `<article class="card curriculum-card"><b class="book curriculum-card__logo ${logo.length>3?'curriculum-card__logo--wide':''}" aria-label="${app.escape(logo)}">${app.escape(logo)}</b><div class="curriculum-card__identity"><h2>${app.escape(curriculum.name)}</h2><p><strong>${curriculum.sessions||42} buổi</strong><span>${curriculum.id==='write-speak-60'?'Giáo án hiện hành':'Bản sao đang chỉnh sửa'}</span></p><small class="curriculum-card__source">${curriculum.id==='write-speak-60'?'Workbook nguồn':'Được sao chép từ giáo án IPU'}</small></div><div class="card-actions curriculum-card__actions">${app.button('Mở giáo án','curriculum-edit','outline',`data-curriculum-id="${curriculum.id}"`)}${app.button('Duplicate giáo án','duplicate-curriculum','outline',`data-curriculum-id="${curriculum.id}"`)}${app.button('Xóa giáo án · giữ 1 giây','confirm-delete-curriculum','outline',`data-curriculum-id="${curriculum.id}"`)}</div></article>`;}).join('')}</div>`;}

export function academicResourceLibrary(){
    const rows=Object.values(app.database.curricula).flatMap(curriculum=>(curriculum.tasks||[]).flatMap(task=>{
      const assets=[];
      if(task.resource?.url)assets.push({label:task.resource.label||'Tài nguyên bài học',url:task.resource.url,kind:/quizlet/i.test(task.resource.url)?'QUIZLET':'LINK'});
      if(task.video)assets.push({label:'Video câu hỏi',url:task.video,kind:'VIDEO'});
      if(typeof task.promptImage==='string'&&task.promptImage&&!task.promptImage.startsWith('data:'))assets.push({label:'Ảnh đề bài',url:task.promptImage,kind:'ẢNH'});
      return assets.map(asset=>({curriculum,task,...asset}));
    })).sort((a,b)=>a.curriculum.name.localeCompare(b.curriculum.name)||a.task.session-b.task.session||a.label.localeCompare(b.label));
    const curriculumCount=new Set(rows.map(row=>row.curriculum.id)).size;
    return `<div class="heading"><div><p class="eyebrow">TEAM HỌC THUẬT / THƯ VIỆN TÀI NGUYÊN</p><h1>Tài liệu học thuật</h1><p>Tập hợp link, video và ảnh đề đang được gắn trong các task của giáo án. Mở tài nguyên hoặc vào đúng giáo án để cập nhật.</p></div>${app.button('Mở giáo án','nav','primary','data-route="curricula"')}</div><section class="academic-resource-summary"><article><b>${rows.length}</b><span>Tài nguyên trong giáo án</span></article><article><b>${curriculumCount}</b><span>Giáo án có tài nguyên</span></article><article><b>${new Set(rows.map(row=>`${row.curriculum.id}:${row.task.session}`)).size}</b><span>Buổi có tài nguyên</span></article></section><section class="academic-resource-library card"><div class="academic-resource-toolbar"><div><h2>Kho tài nguyên theo giáo án</h2><p>Danh sách được tổng hợp trực tiếp từ nội dung giáo án hiện có.</p></div><label class="academic-resource-search"><span aria-hidden="true"><i class=ic-search></i></span><input id="academic-resource-search" type="search" placeholder="Tìm tài liệu, task, buổi hoặc giáo án" aria-label="Tìm tài nguyên học thuật"></label></div><div class="academic-resource-list">${rows.map(row=>`<article class="academic-resource-row" data-academic-resource data-search-text="${app.escape(`${row.curriculum.name} ${row.task.title} buổi ${row.task.session} ${row.label} ${row.kind}`).toLowerCase()}"><span class="academic-resource-kind">${app.escape(row.kind)}</span><div class="academic-resource-copy"><b>${app.escape(row.label)} · ${app.escape(row.task.title)}</b><small>${app.escape(row.curriculum.name)} · Buổi ${row.task.session} · ${app.escape(row.curriculum.sessionNames?.[row.task.session]||app.sessionNames[row.task.session]||'')}</small></div><div class="academic-resource-actions"><a class="btn outline" href="${app.escape(row.url)}" target="_blank" rel="noopener noreferrer">Mở tài nguyên <i class=ic-ext></i></a>${app.button('Mở giáo án','curriculum-edit','outline',`data-curriculum-id="${app.escape(row.curriculum.id)}"`)}</div></article>`).join('')||`<div class="academic-resource-empty"><span aria-hidden="true"><i class=ic-doc></i></span><b>Chưa có tài nguyên gắn trong giáo án</b><p>Thêm link, video hoặc ảnh đề ở task trong mục Giáo án; tài nguyên sẽ tự xuất hiện tại đây.</p>${app.button('Đi tới Giáo án','nav','outline','data-route="curricula"')}</div>`}<p class="academic-resource-no-results" hidden>Không tìm thấy tài nguyên phù hợp.</p></div></section>`;
  }

export function academicStats(){const scoreRows=app.roster.map(student=>{const points=app.studentScores(student.id),overall=app.writingOverall(student.id);return `<tr><td>${student.name}</td><td>${student.id}</td><td>${points.L1??'—'}</td><td>${points.R1??'—'}</td><td>${points.W31??'—'}</td><td>${points.S2??'—'}</td><td>${points.S3??'—'}</td><td>${overall?.toFixed(1)??'—'}</td><td>${points.L4??'—'}</td><td>${points.R4??'—'}</td><td>${points.W4??'—'}</td><td>${points.S4??'—'}</td></tr>`}).join('');return `<div class="heading"><div><p class="eyebrow">TEAM HỌC THUẬT / THỐNG KÊ</p><h1>Tiến độ và điểm số</h1><p>Điểm trống là kỹ năng/mốc chưa có dữ liệu; không được tính là 0.</p></div></div>${app.completionStats()}<section class="card"><h2>Điểm theo học viên · Write–Speak K12</h2><div class="sheet-wrap"><table class="sheet"><thead><tr><th rowspan="2">Học viên</th><th rowspan="2">Mã HV</th><th colspan="2">Đầu vào (1)</th><th colspan="2">Giữa kỳ / Cuối khoá Write–Speak</th><th colspan="2">Cuối khoá (3)</th><th colspan="4">Thi thật (4)</th></tr><tr><th>L1</th><th>R1</th><th>W1</th><th>S2</th><th>S3</th><th>Overall W3</th><th>L4</th><th>R4</th><th>W4</th><th>S4</th></tr></thead><tbody>${scoreRows}</tbody></table></div></section>`;}

export function curriculumEdit(){const curriculum=app.currentCurriculum(),list=(curriculum.tasks||[]).filter(task=>!task.archived);return `<div class="heading"><div><p class="eyebrow">TEAM HỌC THUẬT / GIÁO ÁN</p><h1>${app.escape(curriculum.name)}</h1><p>${curriculum.sessions||42} Buổi · ${curriculum.id==='write-speak-60'?'Giáo án hiện hành của IPU.':'Bản sao độc lập — các thay đổi không ảnh hưởng Write Speak 6.0.'}</p></div>${app.button('Duplicate giáo án','duplicate-curriculum','outline',`data-curriculum-id="${curriculum.id}"`)}</div><div class="session-list academic-session-grid">${Array.from({length:curriculum.sessions||42},(_,index)=>index+1).map(session=>{const sessionTasks=list.filter(task=>task.session===session),open=app.state.openSessions.includes(session);return `<article class="session ${open?'open':''}"><div class="session-title-row"><button class="session-head" data-action="toggle-session" data-session="${session}"><b>${open?'<i class=ic-down></i>':'›'}</b><span><strong>Buổi ${session} · ${app.sessionName(session)}</strong><small>${sessionTasks.length} task</small></span></button>${app.button('+ Thêm task','add-duplicate-task','outline',`data-session="${session}"`)}</div>${open?`<div class="session-body">${sessionTasks.map(task=>`<div class="task-row"><div><b>${app.escape(task.title)}</b><small>${task.type==='speaking'?'Video câu hỏi / câu hỏi trực tiếp':task.type==='quizlet'?'Link Quizlet':'Ảnh đề / đề bài / gợi ý'}</small></div><div class="task-actions task-actions-optimised"><div class="task-toggles">${app.commitmentToggle(task)}</div><div class="task-action-buttons">${app.button('Chỉnh sửa','edit-live-master-task','outline',`data-id="${task.id}"`)}${app.button('Xem','preview-student-task','outline',`data-id="${task.id}"`)}${app.button('<i class=ic-trash></i>','delete-master-task','outline icon-button danger-action',`data-id="${task.id}" title="Xóa task" aria-label="Xóa task"`)}</div></div></div>`).join('')||'<p class="empty">Chưa có task cho Buổi này.</p>'}</div>`:''}</article>`}).join('')}</div>`;}

export function installResourceLibraryFilter(scope) {
  app = scope;
  document.addEventListener('input',event=>{if(event.target.id!=='academic-resource-search')return;const query=event.target.value.trim().toLowerCase();let visible=0;document.querySelectorAll('[data-academic-resource]').forEach(row=>{const show=!query||row.dataset.searchText.includes(query);row.hidden=!show;if(show)visible++;});const empty=document.querySelector('.academic-resource-no-results');if(empty)empty.hidden=visible>0;},true);
}

export function installCurriculumDuplicate(scope) {
  app = scope;
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action]');if(!trigger)return;const action=trigger.dataset.action;if(!['curriculum-edit','duplicate-curriculum','confirm-duplicate-curriculum','add-duplicate-task','save-duplicate-task','edit-duplicate-task','save-duplicate-task-edit'].includes(action))return;event.stopImmediatePropagation();const curriculumId=trigger.dataset.curriculumId||app.state.params.curriculumId||'write-speak-60',curriculum=app.database.curricula[curriculumId];if(action==='curriculum-edit'){app.go('curriculum-edit',{curriculumId:trigger.dataset.curriculumId});return;}if(action==='duplicate-curriculum'){app.modal(`<h2>Duplicate giáo án</h2><p>Tạo một bản sao độc lập để chỉnh sửa Version 2 mà không ảnh hưởng giáo án hiện tại.</p><label>Tên giáo án mới<input id="duplicate-curriculum-name" value="${app.escape(curriculum.name)} – Version 2"/></label>${app.button('Tạo bản sao','confirm-duplicate-curriculum','primary',`data-curriculum-id="${curriculumId}"`)}`);return;}if(action==='confirm-duplicate-curriculum'){const name=document.querySelector('#duplicate-curriculum-name').value.trim();if(!name){app.notify('Hãy nhập tên giáo án mới.');return;}const newId=`curriculum-${Date.now()}`;app.database.curricula[newId]=JSON.parse(JSON.stringify({...curriculum,id:newId,name}));app.save();document.querySelector('#modal-root').innerHTML='';app.go('curriculum-edit',{curriculumId:newId});app.notify('Đã tạo bản sao giáo án.');return;}if(action==='add-duplicate-task'){app.modal(`<h2>Thêm task · Buổi ${trigger.dataset.session}</h2><label>Tên task<input id="duplicate-task-title" placeholder="Ví dụ: Luyện Overview"/></label><label>Loại task<select id="duplicate-task-type"><option value="speaking">Speaking</option><option value="wt1">Writing Task 1</option><option value="wt2">Writing Task 2</option><option value="quizlet">Quizlet</option></select></label>${app.button('Thêm task','save-duplicate-task','primary',`data-session="${trigger.dataset.session}"`)}`);return;}if(action==='save-duplicate-task'){const title=document.querySelector('#duplicate-task-title').value.trim(),type=document.querySelector('#duplicate-task-type').value;if(!title){app.notify('Hãy nhập tên task.');return;}app.currentCurriculum().tasks.push({id:`${app.currentCurriculum().id}-task-${Date.now()}`,session:Number(trigger.dataset.session),type,title,instructions:'Hướng dẫn từ Team học thuật.',status:'missing',commitmentEligible:true});app.save();document.querySelector('#modal-root').innerHTML='';app.render();app.notify('Đã thêm task vào giáo án này.');return;}if(action==='edit-duplicate-task'){const task=app.currentCurriculum().tasks.find(item=>item.id===trigger.dataset.id);if(!task)return;app.modal(`<h2>Chỉnh sửa task</h2><label>Tên task<input id="duplicate-edit-title" value="${app.escape(task.title)}"/></label><label>Hướng dẫn / đề bài<textarea id="duplicate-edit-instructions">${app.escape(task.instructions||'')}</textarea></label>${app.button('Lưu thay đổi','save-duplicate-task-edit','primary',`data-id="${task.id}"`)}`);return;}if(action==='save-duplicate-task-edit'){const task=app.currentCurriculum().tasks.find(item=>item.id===trigger.dataset.id);task.title=document.querySelector('#duplicate-edit-title').value.trim()||task.title;task.instructions=document.querySelector('#duplicate-edit-instructions').value.trim()||task.instructions;app.save();document.querySelector('#modal-root').innerHTML='';app.render();app.notify('Đã lưu task trong giáo án này.');}},true);
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action]');if(!trigger||!['delete-duplicate-task','confirm-delete-duplicate-task'].includes(trigger.dataset.action))return;event.stopImmediatePropagation();const task=app.currentCurriculum().tasks.find(item=>item.id===trigger.dataset.id);if(!task)return;if(trigger.dataset.action==='delete-duplicate-task'){app.modal(`<h2>Xóa task?</h2><p><b>${app.escape(task.title)}</b> sẽ bị xóa khỏi giáo án này.</p><div class="modal-actions">${app.button('Giữ lại','close-modal','outline')}${app.button('Xóa task','confirm-delete-duplicate-task','primary',`data-id="${task.id}"`)}</div>`);return;}app.currentCurriculum().tasks=app.currentCurriculum().tasks.filter(item=>item.id!==task.id);app.save();document.querySelector('#modal-root').innerHTML='';app.render();app.notify('Đã xóa task khỏi giáo án.');},true);
}

export function installCurriculumRolloutView(scope) {
  app = scope;
  curriculumEditWithRollout = curriculumEdit;
}

export function installCurriculumRollout(scope) {
  app = scope;
  curriculumEdit = function(){
    const curriculum=app.currentCurriculum();
    const active=app.database.classes.filter(item=>app.classUsesCurriculum(item,curriculum.id)&&app.isCurriculumDeployment(item));
    const rollout=`<section class="card curriculum-rollout"><div><p class="eyebrow">MÃ GIÁO ÁN: ${app.escape(curriculum.id)}</p></div></section>`;
    return curriculumEditWithRollout().replace('<div class="session-list academic-session-grid">',rollout+'<div class="session-list academic-session-grid">');
  };
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action]');
    if(!trigger||!['open-curriculum-rollout','apply-curriculum-rollout','open-curriculum-save-as','confirm-curriculum-save-as'].includes(trigger.dataset.action))return;
    event.stopImmediatePropagation();
    const curriculumId=trigger.dataset.curriculumId||app.state.params.curriculumId||'write-speak-60';
    const curriculum=app.database.curricula[curriculumId];
    if(!curriculum)return;
    const active=app.database.classes.filter(item=>app.classUsesCurriculum(item,curriculumId)&&app.isCurrentClass(item));
    if(trigger.dataset.action==='open-curriculum-rollout'){
      const totalSessions=Number(curriculum.sessions)||42;
      const classRow=item=>{
        const cur=Math.max(0,Number(app.classProgressSession(item))||0);
        const nothingLeft=cur>=totalSessions;
        const same=item.revisionId&&item.revisionId===curriculum.revisionId;
        const note=nothingLeft?'Đã học hết các Buổi, không còn gì để đổi':same?'Đã dùng Version này':`Đổi từ Buổi ${cur+1}; Buổi 1–${cur} giữ nguyên`;
        return `<label class="rollout-class-option ${nothingLeft||same?'is-disabled':''}"><span><b>${app.escape(item.name||item.id)}</b><small> · Buổi ${cur}/${totalSessions} · đang dùng ${app.escape(app.revisionLabelForClass(item))}</small><small class="rollout-from">${app.escape(note)}</small></span><input type="checkbox" name="rollout-class" value="${app.escape(item.id)}" ${nothingLeft||same?'disabled':'checked'}/></label>`;
      };
      app.modal(`<h2>Áp dụng Version cho lớp</h2><p><b>${app.escape(curriculum.name)}</b> · Version <b>${app.escape(curriculum.version||'mới nhất')}</b>. Buổi đã học không bao giờ bị đổi; lớp chỉ nhận nội dung từ buổi tiếp theo.</p><div class="rollout-scope-options"><label class="rollout-choice"><input type="radio" name="rollout-scope" value="local" checked/> <span><b>Chỉ các lớp tôi chọn bên dưới</b><small>Lớp không chọn giữ Version cũ. Lớp mở sau dùng Version này.</small></span></label><label class="rollout-choice"><input type="radio" name="rollout-scope" value="comprehensive"/> <span><b>Tất cả ${active.length} lớp đang học</b><small>Các lớp đang học đều nhận Version này; lớp mở sau cũng dùng Version này.</small></span></label></div><label>Ghi chú thay đổi<input id="curriculum-update-note" placeholder="Ví dụ: Sửa đề Writing Buổi 25"/></label><div class="rollout-class-list">${active.length?active.map(classRow).join(''):'<p class="muted">Chưa có lớp nào đang học theo giáo án này.</p>'}</div><div class="modal-actions">${app.button('Áp dụng','apply-curriculum-rollout','primary',`data-curriculum-id="${curriculumId}"`)}${app.button('Lưu thành giáo án mới','open-curriculum-save-as','outline',`data-curriculum-id="${curriculumId}"`)}${app.button('Hủy','close-modal','outline')}</div>`);
      return;
    }
    if(trigger.dataset.action==='open-curriculum-save-as'){
      app.modal(`<h2>Lưu thành giáo án mới</h2><p>Giáo án mới hoàn toàn độc lập với <b>${app.escape(curriculum.name)}</b>. Lớp đang học và các Version cũ không bị thay đổi.</p><label>Tên giáo án mới<input id="save-as-curriculum-name" placeholder="Ví dụ: Write-Speak 6.1"/></label><label>Mã giáo án mới<input id="save-as-curriculum-id" placeholder="Ví dụ: write-speak-61"/></label><label>Tên level (không bắt buộc)<input id="save-as-level-name" placeholder="Ví dụ: Write-Speak"/></label><div class="modal-actions">${app.button('Lưu giáo án mới','confirm-curriculum-save-as','primary',`data-curriculum-id="${curriculumId}"`)}${app.button('Hủy','close-modal','outline')}</div>`);return;
    }
    if(trigger.dataset.action==='confirm-curriculum-save-as'){
      const newName=document.querySelector('#save-as-curriculum-name')?.value.trim();
      const newId=document.querySelector('#save-as-curriculum-id')?.value.trim().toLowerCase();
      const levelName=document.querySelector('#save-as-level-name')?.value.trim()||'';
      if(!newName||!newId){app.notify('Hãy nhập tên và mã giáo án mới.');return;}
      if(!app.state.authenticated||!app.authBridge?.enabled||!curriculum.revisionId){app.notify('Hãy đăng nhập Team học thuật và chọn Version hợp lệ.');return;}
      try{await app.authBridge.saveCurriculumAs({sourceCurriculumId:curriculum.id,sourceRevisionId:curriculum.revisionId,curriculumId:newId,name:newName,levelName});document.querySelector('#modal-root').innerHTML='';await app.refreshLiveDomain();app.go('curriculum-edit',{curriculumId:newId});app.notify('Đã lưu thành giáo án mới độc lập.');}catch(error){app.notify(error instanceof Error?error.message:'Không thể lưu thành giáo án mới.');}return;
    }
    const scope=document.querySelector('input[name="rollout-scope"]:checked')?.value||'comprehensive';
    const selectedActiveIds=[...document.querySelectorAll('input[name="rollout-class"]:checked')].map(input=>input.value);
    if(scope==='local'&&!selectedActiveIds.length){app.notify('Hãy chọn ít nhất một lớp đang học để phát hành cục bộ.');return;}
    const note=document.querySelector('#curriculum-update-note')?.value.trim()||'Cập nhật giáo án';
    if(!app.state.authenticated||!app.authBridge?.enabled){app.notify('Hãy đăng nhập để áp dụng giáo án trực tiếp trên IPU.');return;}
    // The rollout only distributes a revision that has already been saved by
    // the task editor.  It must never fabricate an empty revision here, as
    // that could replace a class's usable curriculum with an incomplete one.
    if(!curriculum.revisionId){app.notify('Chưa có thay đổi giáo án nào được lưu trên IPU. Hãy mở task cần sửa và bấm “Lưu thay đổi” trước, rồi quay lại chọn phạm vi cập nhật.');return;}
    try{
      const appliedCount=await app.authBridge.publishCurriculumVersion({curriculumId,revisionId:curriculum.revisionId,mode:scope,selectedClassIds:selectedActiveIds,note});
      // Re-read the class copies that the rollout RPC just materialised.  This
      // is the same data a learner receives after a fresh login, and avoids a
      // misleading browser-only view after Academic applies an update.
      await app.refreshLiveDomain();
    }catch(error){app.notify(error instanceof Error?error.message:'Không thể áp dụng giáo án cho các lớp đã chọn.');return;}
    const classIds=scope==='comprehensive'?active.map(item=>item.id):selectedActiveIds;
    classIds.forEach(classId=>{
      const copy=app.classCurriculum(classId);
      copy.baseTasks=JSON.parse(JSON.stringify(curriculum.tasks||[]));
      copy.baseRevisionId=curriculum.revisionId;
      const record=app.database.classes.find(item=>item.id===classId);
      if(record){record.curriculumRevisionId=curriculum.revisionId;record.revisionId=curriculum.revisionId;}
    });
    app.database.curriculumUpdates.push({id:curriculum.revisionId,curriculumId,note,scope,appliedClassIds:classIds,updatedAt:new Date().toISOString(),updatedBy:app.state.accountId});
    document.querySelector('#modal-root').innerHTML='';
    app.render();
    const message=scope==='local'
      ?`Đã phát hành Version mới cho ${classIds.length} lớp được chọn; lớp khai giảng sau cũng dùng Version này.`
      :`Đã phát hành toàn diện: ${classIds.length} lớp đang học và các lớp khai giảng sau dùng Version mới.`;
    app.notify(message);
  },true);
}

export function installAcademicStats(scope) {
  app = scope;
  app.state.academicStatMetrics ||= ['entry','final','improvement'];
  app.state.academicStatLevel ||= '*';
  app.state.academicStatFrom ||= '2026-01-01';
  app.state.academicStatTo ||= '2026-12-31';
  academicMetricLabels={entry:'Điểm đầu khóa',mid:'Điểm giữa kỳ',final:'Điểm cuối khóa',real:'Điểm thi thật',improvement:'Cải thiện sau khóa'};
  academicSkillLabels={L:'Listening',R:'Reading',S:'Speaking',W1:'Writing Task 1',W2:'Writing Task 2',WO:'Overall Writing'};
  levelCatalog=[
    ['pre-reading-listening','Pre Reading Listening'],['pre-writing-speaking','Pre Writing Speaking'],
    ['read-lis-60','Read-Lis 6.0'],['write-speak-60','Write-Speak 6.0'],['advanced','Advanced']
  ];
  academicAvailableClasses=()=>app.database.classes.filter(record=>{
    const started=String(record.startDate||'');
    return (app.state.academicStatLevel==='*'||record.curriculumId===app.state.academicStatLevel)&&started>=app.state.academicStatFrom&&started<=app.state.academicStatTo;
  });
  academicClasses=()=>{const available=academicAvailableClasses(),selection=app.state.academicStatClassSelection;return Array.isArray(selection)?available.filter(record=>selection.includes(record.id)):available;};
  scoreForAcademicMetric=(studentId,skill,metric)=>{
    const point=app.studentScores(studentId),latest=app.latestRealExam(studentId);
    const writingAt=(taskOne,taskTwo)=>{
      if(!Number.isFinite(point[taskOne])||!Number.isFinite(point[taskTwo]))return null;
      return app.roundWriting((Number(point[taskOne])+Number(point[taskTwo])*2)/3);
    };
    const values={
      entry:{L:point.L1,R:point.R1,S:point.S1,W1:point.W11,W2:point.W12,WO:writingAt('W11','W12')},
      mid:{S:point.S2},
      final:{L:point.L3,R:point.R3,S:point.S3,W1:point.W31,W2:point.W32,WO:app.writingOverall(studentId)},
      real:{L:latest?.scores?.L,R:latest?.scores?.R,S:latest?.scores?.S,WO:latest?.scores?.W},
    };
    if(metric==='improvement'){
      const end=scoreForAcademicMetric(studentId,skill,'final');
      const start=scoreForAcademicMetric(studentId,skill,'entry');
      return Number.isFinite(end)&&Number.isFinite(start)?Number((end-start).toFixed(1)):null;
    }
    return values[metric]?.[skill] ?? null;
  };
  bandLabel=value=>`${Number(value)>0?'+':''}${Number(value).toFixed(1)}`;
  academicChart=(metric,skill,students)=>{
    const values=students.map(student=>scoreForAcademicMetric(student.id,skill,metric)).filter(Number.isFinite);
    if(!values.length)return `<article class="academic-chart academic-chart-empty"><h3>${academicSkillLabels[skill]}</h3><p>Chưa có dữ liệu ${academicMetricLabels[metric].toLowerCase()} cho kỹ năng này.</p></article>`;
    const bins=new Map();
    values.forEach(value=>{const band=Math.round(value*2)/2;bins.set(band,(bins.get(band)||0)+1);});
    const ordered=[...bins.entries()].sort((a,b)=>a[0]-b[0]);
    const maximum=Math.max(...ordered.map(([,count])=>count));
    return `<article class="academic-chart"><div class="academic-chart-title"><h3>${academicSkillLabels[skill]}</h3><span>${values.length} học viên có điểm</span></div><div class="band-chart" aria-label="Phân bố ${academicSkillLabels[skill]} ${academicMetricLabels[metric]}">${ordered.map(([band,count])=>`<div class="band-column"><b>${count}</b><i style="height:${Math.max(14,Math.round(count/maximum*118))}px"></i><small>${bandLabel(band)}</small></div>`).join('')}</div></article>`;
  };
  academicStats = function(){
    const availableClasses=academicAvailableClasses(),classList=academicClasses(),selection=app.state.academicStatClassSelection,selectedIds=new Set(Array.isArray(selection)?selection:availableClasses.map(record=>record.id));
    const learners=classList.flatMap(record=>app.rosterForClass(record.id));
    const metrics=app.state.academicStatMetrics;
    return `<div class="heading"><div><p class="eyebrow">TEAM HỌC THUẬT / THỐNG KÊ</p><h1>Phân bố điểm theo level</h1><p>Mỗi cột là số học viên tại một band điểm. Dữ liệu lấy trực tiếp từ điểm từng học viên của các lớp được chọn; không có điểm trung bình.</p></div></div>
      <section class="academic-stat-controls card"><div class="academic-filter-main-row"><div class="academic-filter-row"><label>Từ ngày khai giảng<input type="date" value="${app.state.academicStatFrom}" data-action="academic-stat-date" data-date-key="from"/></label><label>Đến ngày khai giảng<input type="date" value="${app.state.academicStatTo}" data-action="academic-stat-date" data-date-key="to"/></label></div><div class="academic-level-toggles"><b>Level lớp</b><div><button class="academic-filter-chip ${app.state.academicStatLevel==='*'?'active':''}" data-action="select-academic-stat-level" data-level="*" aria-pressed="${app.state.academicStatLevel==='*'}">Mọi level</button>${levelCatalog.map(([id,label])=>`<button class="academic-filter-chip ${id===app.state.academicStatLevel?'active':''}" data-action="select-academic-stat-level" data-level="${id}" aria-pressed="${id===app.state.academicStatLevel}">${label}</button>`).join('')}</div></div></div><div class="academic-metric-toggles"><b>Hiển thị loại điểm</b>${Object.entries(academicMetricLabels).map(([id,label])=>`<button class="metric-toggle ${metrics.includes(id)?'active':''}" data-action="toggle-academic-metric" data-metric="${id}" aria-pressed="${metrics.includes(id)}">${label}</button>`).join('')}</div><div class="academic-class-picker"><div class="academic-section-heading"><h2>Chọn lớp được thống kê</h2><span>${classList.length}/${availableClasses.length} lớp đang chọn</span></div><div class="academic-class-buttons"><button class="academic-class-chip ${Array.isArray(selection)?'':'active'}" data-action="toggle-academic-stat-classes-all" aria-pressed="${!Array.isArray(selection)}">Mọi lớp</button>${availableClasses.map(record=>`<button class="academic-class-chip ${selectedIds.has(record.id)?'active':''}" data-action="toggle-academic-stat-class" data-class-id="${app.escape(record.id)}" aria-pressed="${selectedIds.has(record.id)}">${app.escape(record.name)} · ${app.escape(record.teacherName||'Chưa gán GV')}</button>`).join('')||'<span class="muted">Không có lớp nào trong bộ lọc hiện tại.</span>'}</div></div></section>
      <section class="academic-stat-summary"><b>${learners.length} học viên</b><span>${classList.length} lớp được chọn trong vùng thời gian</span></section>
      ${metrics.length?metrics.map(metric=>`<section class="academic-metric-section"><div class="academic-section-heading"><h2>${academicMetricLabels[metric]}</h2><span>${metric==='improvement'?'Điểm cuối khóa trừ điểm đầu khóa':'Phân bố band theo dữ liệu đã nhập'}</span></div><div class="academic-chart-grid">${['L','R','S','W1','W2','WO'].map(skill=>academicChart(metric,skill,learners)).join('')}</div></section>`).join(''):'<section class="card"><p>Chọn ít nhất một loại điểm để xem biểu đồ.</p></section>'}
      `;
  };
  document.addEventListener('click',event=>{
    const level=event.target.closest('[data-action="select-academic-stat-level"]');
    const all=event.target.closest('[data-action="toggle-academic-stat-classes-all"]');
    const classButton=event.target.closest('[data-action="toggle-academic-stat-class"]');
    if(!level&&!all&&!classButton)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(level){app.state.academicStatLevel=level.dataset.level;app.state.academicStatClassSelection=null;}
    else if(all)app.state.academicStatClassSelection=null;
    else{
      const candidates=academicAvailableClasses(),currentSelection=Array.isArray(app.state.academicStatClassSelection)?app.state.academicStatClassSelection:candidates.map(record=>record.id),classId=classButton.dataset.classId;
      app.state.academicStatClassSelection=currentSelection.includes(classId)?currentSelection.filter(id=>id!==classId):[...currentSelection,classId];
    }
    app.save();app.render();
  },true);
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="toggle-academic-metric"]');
    if(!trigger)return;
    event.stopImmediatePropagation();
    const metric=trigger.dataset.metric;
    app.state.academicStatMetrics=app.state.academicStatMetrics.includes(metric)?app.state.academicStatMetrics.filter(item=>item!==metric):[...app.state.academicStatMetrics,metric];
    app.save();app.render();
  },true);
  document.addEventListener('change',event=>{
    const input=event.target.closest('[data-action]');
    if(!input)return;
    if(input.dataset.action==='academic-stat-date'){
      app.state[input.dataset.dateKey==='from'?'academicStatFrom':'academicStatTo']=input.value;app.save();app.render();
    }
  },true);
}

export function installCurriculumListAndPreview(scope) {
  app = scope;
  curriculaWithTaskBuilder=curricula;
  curricula=function(){
    const items=Object.values(app.database.curricula||{});
    const base=curriculaWithTaskBuilder().replace('</div></div><div class="class-toolbar">','</div>'+app.button('+ Tạo giáo án','create-curriculum','outline')+'</div><div class="class-toolbar">');
    return items.length?base:base.replace('<div class="curricula', '<section class="card empty-live-dashboard"><h2>Chưa tải được danh sách giáo án</h2><p>Kiểm tra kết nối dữ liệu IPU rồi thử tải lại. Khi dữ liệu chưa sẵn sàng, trang sẽ không tự thay bằng giáo án mẫu.</p>'+app.button('Tải lại dữ liệu','reload-academic-curriculum','outline')+'</section><div class="curricula');
  };
  // Nút dọn ảnh base64 còn sót trong đề cũ (Thầy duyệt 2026-12-05).
  curriculaWithImageCleanup=curricula;
  curricula=function(){const html=curriculaWithImageCleanup(),count=app.state.authenticated&&app.authBridge?.enabled&&typeof app.authBridge.countInlineTaskImages==='function'?app.authBridge.countInlineTaskImages():0;if(!count)return html;const banner=`<section class="card inline-image-cleanup" role="status"><div><b>${count} đề còn ảnh dán thẳng trong nội dung</b><p>Các ảnh này làm mỗi lần HV mở web phải tải nặng hơn. Bấm “Dọn ảnh” để chuyển ảnh ra kho tệp, nội dung đề giữ nguyên.</p></div><button type="button" class="btn" data-action="clean-inline-task-images">Dọn ảnh</button></section>`;return html.includes('<div class="class-toolbar">')?html.replace('<div class="class-toolbar">',banner+'<div class="class-toolbar">'):banner+html;};
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action="clean-inline-task-images"]');if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(!app.state.authenticated||!app.authBridge?.moveInlineTaskImagesToStorage){app.notify('Đăng nhập Team Học thuật để dọn ảnh.');return;}
    trigger.disabled=true;
    try{
      const result=await app.authBridge.moveInlineTaskImagesToStorage((done,total)=>{trigger.textContent=`Đang dọn ${done}/${total}…`;});
      await window.ipuReloadLiveData?.({renderView:false});app.render();
      app.notify(result.failed.length?`Đã dọn ${result.tasks} đề (${result.images} ảnh). Chưa dọn được ${result.failed.length} đề: ${result.failed.join('; ')}`:`Đã dọn ${result.tasks} đề, chuyển ${result.images} ảnh ra kho tệp.`);
    }catch(error){trigger.disabled=false;trigger.textContent='Dọn ảnh';app.notify(error instanceof Error?error.message:'Không thể dọn ảnh.');}
  },true);

  curriculumEditWithTaskBuilder=curriculumEdit;
  curriculumEdit=function(){
    const base=curriculumEditWithTaskBuilder();
    const curriculum=app.currentCurriculum();
    return base.replace('<div class="session-list',`${app.button('↓ Xuất Excel','export-curriculum-excel','outline',`data-curriculum-id="${curriculum.id}"`)}${app.button('Set deadline','configure-deadlines','outline')}<div class="session-list`)
      .replace(/data-action="add-duplicate-task"/g,'data-action="open-configured-academic-task"');
  };
  // The Academic preview reuses the learner course layout but never creates a
  // draft, submission or local learner state. It is purely a read-only check
  // of the currently selected master-curriculum revision.
  academicStudentPreview=()=>{
    const curriculum=app.currentCurriculum(), sessions=Array.from({length:curriculum?.sessions||0},(_,index)=>index+1);
    const visibleTasks=(curriculum?.tasks||[]).filter(task=>!task.archived);
    const taskCard=task=>`<article class="student-task-card student-preview-task"><div><b title="${app.escape(task.title)}">${app.escape(app.shortTaskTitle(task))}</b><small>${task.requiresTeacherMarking?'Giáo viên sẽ chấm':'Học viên tự đánh dấu hoàn thành'}</small></div><span class="compact-deadline">Deadline <strong>Theo lịch lớp</strong></span>${app.button('Xem trước','preview-student-task','outline',`data-id="${task.id}"`)}</article>`;
    return `<div class="heading course-heading academic-student-preview-heading"><div><p class="eyebrow">TEAM HỌC THUẬT / XEM NHƯ HỌC VIÊN</p><h1>${app.escape(curriculum?.name||'Giáo án')}</h1><p>Đây là giao diện học viên sẽ thấy sau khi lớp được áp dụng giáo án này. Chế độ xem trước chỉ đọc, không tạo bài nộp hay thay đổi dữ liệu.</p></div>${app.button('← Quay lại giáo án','nav','outline','data-route="curriculum-edit"')}</div><section class="card preview-notice"><i class=ic-eye></i> Đang xem giao diện Học viên · Nội dung hiển thị theo giáo án hiện hành</section><div class="session-list course-session-grid compact-course-grid">${sessions.map(session=>{const list=visibleTasks.filter(task=>task.session===session),open=app.state.openSessions.includes(session);return `<article class="session student-session session-status-upcoming ${open?'open':''}"><button class="session-head" data-action="toggle-session" data-session="${session}"><b>${open?'<i class=ic-down></i>':'›'}</b><span><strong>Buổi ${session} · ${app.escape(curriculum.sessionNames?.[session]||`Buổi ${session}`)}</strong><small>${list.length?`${list.length} task được giao`:'Chưa cập nhật nội dung'}</small></span></button>${open?`<div class="session-body compact-task-grid">${list.length?list.map(taskCard).join(''):'<p class="empty">Nội dung đang được Team học thuật cập nhật.</p>'}</div>`:''}</article>`;}).join('')}</div>`;
  };
  // Aca checks each task on the same full-page surface a learner receives.
  // It intentionally has no submission or persistence actions.
  academicTaskPreview=task=>{
    const curriculum=app.currentCurriculum();
    if(!task)return `<section class="card"><h2>Không tìm thấy bài tập</h2>${app.button('← Quay lại giáo án','nav','outline','data-route="curriculum-edit"')}</section>`;
    const mode=app.submissionModeFor(task);
    const authored=task.templateHtml||task.promptHtml||task.questionHtml||app.escape(task.instructions||'Nội dung đang được cập nhật.');
    const kind=app.taskKinds[task.taskKind]?.label||app.skill[task.type]?.label||'Bài tập';
    const writing=mode==='writing_task_1'||mode==='writing_task_2'||['wt1','wt2','writingPractice','finalWriting'].includes(task.type)||['wt1','wt2','writingPractice','finalWriting'].includes(task.taskKind);
    const sourceVideo=task.video
      ? `<div class="source-video academic-source-video">${app.taskSourceVideoEmbed(task.video,'Video câu hỏi')}</div>`
      : '<div class="academic-preview-empty">Chưa có video câu hỏi.</div>';
    let workspace='';
    if(mode==='document'){
      workspace=task.taskKind==='slides'
        ? `<section class="academic-task-preview-document academic-task-preview-document--slide"><div class="slide-answer-prompt" aria-readonly="true"><small>ĐỀ BÀI · DO GIÁO VIÊN SOẠN · CHỈ XEM</small><div>${authored}</div></div><section class="academic-preview-editor">Học viên sẽ nhập câu trả lời ngay bên dưới đề bài…</section></section>`
        : `<div class="academic-task-preview-document"><section class="document-template"><small>TEMPLATE / HƯỚNG DẪN TỪ GIÁO VIÊN</small><div>${authored}</div></section><section class="academic-preview-editor" aria-readonly="true">Học viên sẽ soạn bài trực tiếp trên mẫu này…</section></div>`;
    }else if(mode==='speaking_video'){
      workspace=`<div class="academic-task-preview-workspace speaking"><section class="academic-preview-panel"><h3>Video câu hỏi</h3>${sourceVideo}</section><section class="academic-preview-panel"><h3>Bài nộp của học viên</h3><p class="muted">${app.escape(task.instructions||'Học viên xem video rồi dán link YouTube unlisted của mình.')}</p><label>Link video YouTube<input disabled placeholder="Học viên sẽ dán link video tại đây"></label><button class="btn primary" disabled>Nộp bài</button></section></div>`;
    }else if(mode==='folder_link'){
      workspace=`<section class="academic-preview-form"><div class="preview-task-instructions">${authored}</div><label>Link folder Google Drive<input disabled placeholder="Học viên sẽ dán link folder tại đây"></label><button class="btn primary" disabled>Nộp link folder</button></section>`;
    }else if(mode==='quizlet_completion'){
      workspace=`<section class="academic-preview-form"><div class="preview-task-instructions">${authored}</div>${task.resource?`<a class="btn outline" href="${app.escape(task.resource)}" target="_blank" rel="noreferrer">Mở Quizlet <i class=ic-ext></i></a>`:'<button class="btn outline" disabled>Mở Quizlet</button>'}<button class="btn primary" disabled>Đánh dấu hoàn thành</button></section>`;
    }else if(mode==='self_completion'){
      workspace=`<section class="academic-preview-form"><div class="preview-task-instructions">${authored}</div><button class="btn primary" disabled>Đánh dấu là đã hoàn thành</button></section>`;
    }else if(mode==='rl_score'){
      workspace=`<section class="academic-preview-form"><div class="preview-task-instructions">${authored}</div><div class="rl-score-fields"><label>Reading · số câu đúng<input disabled type="number" min="0" max="40" placeholder="0–40"></label><label>Listening · số câu đúng<input disabled type="number" min="0" max="40" placeholder="0–40"></label></div><p class="muted">Học viên có thể nhập từng điểm riêng; cần đủ cả hai để task được tính hoàn thành.</p><button class="btn primary" disabled>Lưu điểm</button></section>`;
    }else if(writing){
      const prompt=mode==='writing_task_1'||task.type==='wt1'
        ? `${task.promptImage?`<img class="academic-preview-prompt-image" src="${app.escape(task.promptImage)}" alt="Ảnh đề Task 1">`:'<div class="academic-preview-empty">Ảnh đề Task 1 sẽ hiển thị ở đây.</div>'}<div class="preview-task-instructions">${authored}</div>`
        : `<div class="preview-task-instructions"><h3>Writing prompt</h3>${authored}</div>`;
      workspace=`<div class="academic-task-preview-workspace writing"><section class="academic-preview-panel academic-preview-prompt">${prompt}</section><section class="academic-preview-panel academic-preview-writing"><div class="academic-preview-editor" aria-readonly="true">Bài làm của học viên sẽ hiển thị và được soạn tại đây…</div><div class="academic-preview-writing-meta"><span>${task.minWords?`Tối thiểu ${task.minWords} từ`:'Yêu cầu số từ theo Task'}</span><button class="btn primary" disabled>Nộp bài</button></div></section></div>`;
    }else{
      workspace=`<section class="academic-preview-form"><div class="preview-task-instructions">${authored}</div><button class="btn primary" disabled>Đánh dấu hoàn thành</button></section>`;
    }
    return `<div class="heading academic-task-preview-heading"><div><p class="eyebrow">TEAM HỌC THUẬT / XEM GIAO DIỆN HỌC VIÊN</p><h1>${app.escape(task.title)}</h1><p>Buổi ${task.session} · ${app.escape(kind)}</p></div>${app.button('← Quay lại giáo án','nav','outline','data-route="curriculum-edit"')}</div><section class="academic-task-preview-notice"><i class=ic-eye></i> Chế độ xem trước: đây là giao diện làm bài của học viên. Toàn bộ thao tác trong trang này chỉ để xem, không tạo bài nộp.</section><main class="academic-task-preview-surface">${workspace}</main>`;
  };
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action]');
    if(!trigger)return;
    if(trigger.dataset.action==='preview-student-curriculum'){
      event.preventDefault();event.stopImmediatePropagation();
      app.go('academic-student-preview',{curriculumId:trigger.dataset.curriculumId||app.currentCurriculum()?.id});
    }
    if(trigger.dataset.action==='preview-student-task'){
      event.preventDefault();event.stopImmediatePropagation();
      const task=app.currentCurriculum()?.tasks?.find(item=>item.id===trigger.dataset.id);
      if(task)app.go('academic-task-preview',{curriculumId:app.currentCurriculum()?.id,id:task.id});
    }
  },true);
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action]');if(!trigger)return;
    const action=trigger.dataset.action;
    if(!['open-next-curriculum-revision','confirm-next-curriculum-revision'].includes(action))return;
    event.preventDefault();event.stopImmediatePropagation();
    const curriculum=app.database.curricula[trigger.dataset.curriculumId||app.state.params.curriculumId];
    if(!curriculum)return;
    if(action==='open-next-curriculum-revision'){
      app.modal(`<h2>Tạo Version mới</h2><p>Version mới sẽ sao chép toàn bộ nội dung của <b>${app.escape(curriculum.name)}</b>. Các lớp đang học vẫn giữ Version cũ cho đến khi bạn chọn áp dụng cập nhật.</p><label>Ghi chú Version<textarea id="revision-change-note" placeholder="Ví dụ: Bổ sung đề Speaking Buổi 13"></textarea></label><div class="modal-actions">${app.button('Tạo Version mới','confirm-next-curriculum-revision','primary',`data-curriculum-id="${curriculum.id}"`)}${app.button('Hủy','close-modal','outline')}</div>`);return;
    }
    if(!app.state.authenticated||!app.authBridge?.enabled||!curriculum.revisionId){app.notify('Hãy đăng nhập và mở giáo án có Version hợp lệ trên IPU.');return;}
    const note=document.querySelector('#revision-change-note')?.value.trim()||'Cập nhật giáo án';
    try{
      await app.authBridge.createNextCurriculumRevision({curriculumId:curriculum.id,sourceRevisionId:curriculum.revisionId,changeNote:note});
      app.hydrateLiveDomain(await app.authBridge.getDomainSnapshot());
      document.querySelector('#modal-root').innerHTML='';app.render();app.notify('Đã tạo Version mới trên Supabase. Bạn đang chỉnh sửa bản cập nhật; các lớp cũ chưa bị thay đổi.');
    }catch(error){app.notify(error instanceof Error?error.message:'Không thể tạo Version mới.');}
  },true);
}

export function installCurriculumExcelColumns(scope) {
  app = scope;
  curriculumSheetColumns=['Mã giáo án','Tên giáo án','Số buổi','Phiên bản','Ngày xuất'];
  curriculumTaskColumns=['Mã giáo án','Tên giáo án','Buổi','Tên buổi học','Mã task','Loại task','Tên task','Tên ngắn hiển thị','Nội dung / hướng dẫn','Gợi ý GV','Link tài nguyên','Link video','Link ảnh Task 1','Nội dung tài liệu (HTML)','Prompt Writing (HTML)','Câu hỏi Speaking (HTML)','GV chấm','Tính cam kết'];
  curriculumRuleColumns=['Mã giáo án','Loại task','Deadline nộp sau ngày giao','Deadline chấm sau ngày giao'];
  truthy=value=>['true','1','yes','có','x'].includes(String(value||'').trim().toLowerCase());
}

export function installCurriculumExcelValues(scope) {
  app = scope;
  taskKindFromExcel=value=>{
    const key=app.normalized(value);
    const direct=Object.keys(app.taskKinds).find(id=>app.normalized(id)===key||app.normalized(app.taskKinds[id].label)===key);
    if(direct)return direct;
    return ({taofolder:'folder',folder:'folder',quizlet:'quizlet',personalportrait:'personal',ksmm:'ksmm',khacsaumaimai:'ksmm',slide:'slides',baitaptrongslide:'slides',speaking:'speaking',quayvideospeaking:'speaking',writingtask1:'wt1',task1:'wt1',wt1:'wt1',writingtask2:'wt2',task2:'wt2',wt2:'wt2',readinglistening:'rl',readlis:'rl',rl:'rl',thicuoikhoawriting:'finalWriting',thicuoikhoaspeaking:'finalSpeaking'})[key]||'';
  };
  ruleValue=value=>String(value||'').trim().toLowerCase().replaceAll(' ','')==='course_end'?'course_end':Math.max(0,Number(value)||0);
}

export function installCurriculumExcelExport(scope) {
  app = scope;
  exportCurriculumWorkbook=curriculum=>{
    const info=[{'Mã giáo án':curriculum.id,'Tên giáo án':curriculum.name,'Số buổi':curriculum.sessions||42,'Phiên bản':curriculum.version||'1.0','Ngày xuất':new Date().toISOString().slice(0,10)}];
    const taskRows=(curriculum.tasks||[]).map(task=>({'Mã giáo án':curriculum.id,'Tên giáo án':curriculum.name,'Buổi':task.session,'Tên buổi học':curriculum.sessionNames?.[task.session]||app.sessionNames[task.session]||`Buổi ${task.session}`,'Mã task':task.id,'Loại task':task.taskKind||task.type,'Tên task':task.title,'Tên ngắn hiển thị':task.shortTitle||'','Nội dung / hướng dẫn':task.instructions||'','Gợi ý GV':task.hints||'','Link tài nguyên':task.resource?.url||'','Link video':task.video||'','Link ảnh Task 1':typeof task.promptImage==='string'&&!task.promptImage.startsWith('data:')?task.promptImage:'','Nội dung tài liệu (HTML)':task.templateHtml||'','Prompt Writing (HTML)':task.promptHtml||'','Câu hỏi Speaking (HTML)':task.questionHtml||'','GV chấm':task.requiresTeacherMarking?'Có':'Không','Tính cam kết':task.commitmentEligible===false?'Không':'Có'}));
    const rules=app.database.curriculumDeadlineRules[curriculum.id]||{};
    const ruleRows=Object.keys(app.taskKinds).map(kind=>({'Mã giáo án':curriculum.id,'Loại task':kind,'Deadline nộp sau ngày giao':rules[kind]?.submitDays??4,'Deadline chấm sau ngày giao':rules[kind]?.markDays??11}));
    const guide=[
      {'Sheet':'Thông tin giáo án','Mục đích':'Một dòng mô tả giáo án. Giữ Mã giáo án để cập nhật giáo án cũ; để trống mã để tạo giáo án mới.'},
      {'Sheet':'Bài tập','Mục đích':'Mỗi dòng là một task. Bắt buộc: Buổi, Loại task, Tên task. Dùng mã loại: folder, quizlet, selfStudy, personal, ksmm, slides, speaking, wt1, wt2, rl, finalWriting, finalSpeaking.'},
      {'Sheet':'Quy tắc deadline','Mục đích':'Nhập số ngày sau ngày giao hoặc course_end để tính đến cuối khóa.'}
    ];
    return [{name:'Thông tin giáo án',rows:info,headers:curriculumSheetColumns},{name:'Bài tập',rows:taskRows,headers:curriculumTaskColumns},{name:'Quy tắc deadline',rows:ruleRows,headers:curriculumRuleColumns},{name:'Hướng dẫn',rows:guide,headers:['Sheet','Mục đích']}];
  };
  downloadCurriculumWorkbook=curriculum=>{
    const url=URL.createObjectURL(app.buildWorkbookBlob(exportCurriculumWorkbook(curriculum))),link=document.createElement('a');link.href=url;link.download=`IPU_${curriculum.id||'curriculum'}_curriculum-template.xlsx`;link.click();setTimeout(()=>URL.revokeObjectURL(url),500);
  };
}

export function installCurriculumExcelParser(scope) {
  app = scope;
  xmlRows=xml=>{const documentXml=new DOMParser().parseFromString(xml||'','application/xml'),rows=[...documentXml.querySelectorAll('row')];if(!rows.length)return [];const values=rows.map(row=>[...row.querySelectorAll('c')].map(cell=>cell.querySelector('t')?.textContent||''));const headers=values.shift()||[];return values.map(values=>Object.fromEntries(headers.map((header,index)=>[header,values[index]||''])));};
  parseCurriculumWorkbook=async file=>{
    const files=await app.unzipStore(file),info=xmlRows(files['xl/worksheets/sheet1.xml'])[0]||{},rows=xmlRows(files['xl/worksheets/sheet2.xml']),rules=xmlRows(files['xl/worksheets/sheet3.xml']);
    const missing=curriculumTaskColumns.filter(column=>['Buổi','Loại task','Tên task'].includes(column)&&!Object.prototype.hasOwnProperty.call(rows[0]||{},column));
    if(!rows.length||missing.length)throw new Error(`Thiếu sheet Bài tập hoặc cột bắt buộc: ${missing.join(', ')||'Buổi, Loại task, Tên task'}.`);
    const importedId=String(info['Mã giáo án']||rows[0]['Mã giáo án']||'').trim().toLowerCase().replace(/[^a-z0-9-]/g,'-');
    const id=importedId||`curriculum-${Date.now()}`;
    const name=String(info['Tên giáo án']||rows[0]['Tên giáo án']||'Giáo án mới').trim();
    const sessionNames={};
    const tasks=rows.map((row,index)=>{
      const kind=taskKindFromExcel(row['Loại task']);
      if(!kind)throw new Error(`Dòng ${index+2}: Loại task “${row['Loại task']}” chưa hợp lệ.`);
      const session=Number(row['Buổi']);
      if(!session||session<1)throw new Error(`Dòng ${index+2}: Buổi phải là số lớn hơn 0.`);
      if(row['Tên buổi học'])sessionNames[session]=String(row['Tên buổi học']).trim();
      const meta=app.taskKinds[kind];
      return {id:String(row['Mã task']||`${id}-s${session}-${index+1}`),session,taskKind:kind,type:meta.type,title:String(row['Tên task']||'').trim(),shortTitle:String(row['Tên ngắn hiển thị']||'').trim(),instructions:String(row['Nội dung / hướng dẫn']||''),hints:String(row['Gợi ý GV']||''),resource:row['Link tài nguyên']?{label:'Mở tài nguyên',url:String(row['Link tài nguyên'])}:undefined,video:String(row['Link video']||''),promptImage:String(row['Link ảnh Task 1']||''),templateHtml:String(row['Nội dung tài liệu (HTML)']||''),promptHtml:String(row['Prompt Writing (HTML)']||''),questionHtml:String(row['Câu hỏi Speaking (HTML)']||''),requiresTeacherMarking:truthy(row['GV chấm']),commitmentEligible:!['không','no','false','0'].includes(String(row['Tính cam kết']||'Có').trim().toLowerCase()),status:'missing',source:'master'};
    });
    const deadlineRules={};rules.forEach(row=>{const kind=taskKindFromExcel(row['Loại task']);if(kind)deadlineRules[kind]={submitDays:ruleValue(row['Deadline nộp sau ngày giao']),markDays:ruleValue(row['Deadline chấm sau ngày giao'])};});
    return {id,name,sessions:Number(info['Số buổi'])||Math.max(...tasks.map(task=>task.session)),version:String(info['Phiên bản']||'1.0'),tasks,sessionNames,deadlineRules};
  };
}

export function installCurriculumExcelImport(scope) {
  app = scope;
  pendingCurriculumImport=null;
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action]');if(!trigger)return;
    const action=trigger.dataset.action;
    if(action==='choose-import'){event.stopImmediatePropagation();app.modal(`<h2>Import giáo án từ Excel</h2><p>Chọn file <b>.xlsx</b> được xuất từ IPU. Hệ thống sẽ kiểm tra trước khi tạo mới hoặc cập nhật giáo án theo Mã giáo án.</p><label>File giáo án<input id="curriculum-import-file" type="file" accept=".xlsx,.xls"/></label><p class="muted">Bắt buộc trong sheet Bài tập: Buổi, Loại task, Tên task.</p><div class="modal-actions">${app.button('↓ Tải template trống','download-curriculum-template','outline')}${app.button('Kiểm tra file','preview-curriculum-import','primary')}</div>`);return;}
    if(action==='download-curriculum-template'){event.stopImmediatePropagation();await downloadCurriculumWorkbook({id:'',name:'Giáo án mới',sessions:42,version:'1.0',tasks:[],sessionNames:{}});app.notify('Đã tải template Excel chuẩn của IPU.');return;}
    if(action==='export-curriculum-excel'){event.stopImmediatePropagation();const curriculum=app.database.curricula[trigger.dataset.curriculumId]||app.currentCurriculum();await downloadCurriculumWorkbook(curriculum);app.notify('Đã xuất file Excel backup và template giáo án.');return;}
    if(action==='preview-curriculum-import'){event.stopImmediatePropagation();const file=document.querySelector('#curriculum-import-file')?.files?.[0];if(!file){app.notify('Hãy chọn file Excel trước.');return;}try{pendingCurriculumImport=await parseCurriculumWorkbook(file);const exists=Boolean(app.database.curricula[pendingCurriculumImport.id]);app.modal(`<h2>${exists?'Cập nhật giáo án':'Tạo giáo án mới'}?</h2><p><b>${app.escape(pendingCurriculumImport.name)}</b> · ${pendingCurriculumImport.sessions} buổi · ${pendingCurriculumImport.tasks.length} task</p><p>${exists?`Mã <b>${app.escape(pendingCurriculumImport.id)}</b> đã tồn tại. Import sẽ thay nội dung giáo án gốc và deadline theo file này; các lớp chỉ nhận thay đổi khi Team Aca chọn rollout.`:'Mã giáo án mới sẽ được tạo từ file.'}</p><div class="modal-actions">${app.button('Hủy','close-modal','outline')}${app.button(exists?'Cập nhật giáo án':'Tạo giáo án','confirm-curriculum-import','primary')}</div>`);}catch(error){app.notify(error.message||'Không thể đọc file Excel.');}return;}
    if(action==='confirm-curriculum-import'){event.stopImmediatePropagation();if(!pendingCurriculumImport)return;const imported=pendingCurriculumImport;app.database.curricula[imported.id]={...(app.database.curricula[imported.id]||{}),id:imported.id,name:imported.name,sessions:imported.sessions,version:imported.version,tasks:imported.tasks,sessionNames:imported.sessionNames};app.database.curriculumDeadlineRules[imported.id]={...JSON.parse(JSON.stringify(app.database.curriculumDeadlineRules['write-speak-60']||{})),...imported.deadlineRules};pendingCurriculumImport=null;app.save();document.querySelector('#modal-root').innerHTML='';app.go('curriculum-edit',{curriculumId:imported.id});app.notify('Đã import giáo án. Bạn có thể tiếp tục chỉnh trực tiếp trên web.');return;}
  },true);
}

export function installStudentPreviewBase(scope) {
  app = scope;
  renderWithAcademicStudentPreview=app.render;
}

export function installPreviewRoutes(scope) {
  app = scope;
  app.render=function(){
    if(app.state.route==='academic-student-preview'){
      app.root.innerHTML=app.shell(academicStudentPreview());
      app.bind();
      return;
    }
    renderWithAcademicStudentPreview();
  };
  renderWithAcademicTaskPreview=app.render;
  app.render=function(){
    if(app.state.route==='academic-task-preview'){
      const task=app.currentCurriculum()?.tasks?.find(item=>item.id===app.state.params.id);
      app.root.innerHTML=app.shell(academicTaskPreview(task));
      app.bind();
      return;
    }
    renderWithAcademicTaskPreview();
  };
}

export function installLiveTaskEdit(scope) {
  app = scope;
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="edit-live-master-task"]');
    if(!trigger)return;
    event.stopImmediatePropagation();
    const task=app.currentCurriculum().tasks.find(item=>item.id===trigger.dataset.id);
    if(!task)return;
    app.state.academicSelectedSession=Number(trigger.dataset.session||task.session)||app.state.academicSelectedSession||1;
    app.taskBuilderModal('academic',task.session,'',task);
  },true);
}

export function installTaskRollout(scope) {
  app = scope;
  persistAcademicTaskData = async (task,taskData) => {
    const curriculum=app.currentCurriculum();
    const saved=await app.authBridge.saveMasterTask({
      curriculumId:curriculum.id,revisionId:curriculum.revisionId,taskCode:task.id,
      session:task.session,taskKind:task.taskKind||task.type||'resource',title:task.title,
      shortTitle:task.shortTitle||task.title,instructionsHtml:task.instructions||'',
      resourceUrl:task.resource?.url||null,promptImagePath:task.promptImagePath||task.promptImage||null,
      minimumWords:task.minWords??null,requiresTeacherMarking:Boolean(task.requiresTeacherMarking),
      commitmentEligible:task.commitmentEligible!==false,submitDeadlineDays:task.submitDeadlineDays??null,
      markDeadlineDays:task.markDeadlineDays??null,submitDueAtCourseEnd:Boolean(task.submitDueAtCourseEnd),
      markDueAtCourseEnd:Boolean(task.markDueAtCourseEnd),isExam:Boolean(task.exam),
      archivedAt:task.archivedAt||null,taskData
    });
    task.taskData=taskData;task.remoteTaskId=saved.id;
    return saved;
  };
  rolloutChoiceGroupChanges = async (tasks,note) => {
    const curriculum=app.currentCurriculum();
    const activeClasses=app.database.classes.filter(item=>item.curriculumId===curriculum.id&&!['completed','cancelled','Đã hoàn thành','Đã hủy'].includes(item.learningStatus||item.status));
    if(!activeClasses.length)return {classCount:0,updates:0};
    if(tasks.some(task=>!task.remoteTaskId))throw new Error('Một task chưa được đồng bộ lên IPU nên chưa thể cập nhật các lớp.');
    const effectiveAt=new Date().toISOString();
    const results=await Promise.all(tasks.map(task=>app.authBridge.createCurriculumTaskUpdate({
      curriculumId:curriculum.id,curriculumTaskId:task.remoteTaskId,taskCode:task.id,
      payload:app.taskRolloutPayload(task),scope:'all_active',classIds:[],includePastSessions:true,
      effectiveAt,note
    })));
    await app.authBridge.applyDueCurriculumTaskUpdates();
    const perTask=results.map(result=>Number(result?.affected_classes)||0);
    return {classCount:perTask.length?Math.min(...perTask):0,updates:results.length};
  };
  openCurriculumTaskRollout = task => {
    const curriculum=app.currentCurriculum(); if(!task||!curriculum)return;
    const classes=app.database.classes.filter(item=>item.curriculumId===curriculum.id&&!['completed','cancelled','Đã hoàn thành','Đã hủy'].includes(item.learningStatus||item.status));
    const classChoices=classes.length?classes.map(record=>`<label class="task-rollout-class"><input type="checkbox" data-rollout-class="${app.escape(record.id)}"><span><b>${app.escape(record.name)}</b><small>Đang ở Buổi ${app.classProgressSession(record)}${app.classProgressSession(record)>=Number(task.session)?' · đã/đang qua Buổi này':''}</small></span></label>`).join(''):'<p class="muted">Chưa có lớp đang học sử dụng giáo án này.</p>';
    const localNow=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
    app.modal(`<section class="task-rollout-modal"><p class="eyebrow">CẬP NHẬT GIÁO ÁN</p><h2>Áp dụng thay đổi cho lớp</h2><p><b>${app.escape(task.title)}</b> đã được lưu vào giáo án gốc. Chọn lớp nào sẽ nhận nội dung mới; các bài đã nộp vẫn giữ nguyên mã bài, version và feedback.</p><div class="task-rollout-summary"><span>Buổi ${task.session}</span><span>${app.escape(app.taskKinds[task.taskKind||task.type]?.label||task.taskKind||task.type)}</span></div><label>Phạm vi áp dụng<select id="task-rollout-scope"><option value="eligible">Các lớp chưa học tới Buổi này</option><option value="all_active">Tất cả lớp đang học, kể cả Buổi đã qua</option><option value="selected">Chọn từng lớp</option></select></label><div class="task-rollout-selected" hidden><b>Chọn lớp</b><div>${classChoices}</div></div><label class="task-rollout-past"><input id="task-rollout-include-past" type="checkbox"> Với lớp được chọn, vẫn áp dụng nếu đã học qua Buổi ${task.session}</label><label>Thời điểm áp dụng<input id="task-rollout-at" type="datetime-local" value="${localNow}"></label><label>Ghi chú nội bộ (không bắt buộc)<textarea id="task-rollout-note" placeholder="Ví dụ: sửa đề gấp theo tài liệu Cambridge mới"></textarea></label><p class="muted">“Áp dụng ngay” khi chọn thời điểm hiện tại hoặc quá khứ. Thời điểm tương lai được lưu thành lịch cập nhật.</p><div class="modal-actions">${app.button('Lưu & áp dụng','save-task-rollout','primary',`data-id="${task.id}"`)}${app.button('Hủy','close-modal','outline')}</div></section>`);
    document.querySelector('#task-rollout-scope')?.addEventListener('change',event=>{const panel=document.querySelector('.task-rollout-selected');if(panel)panel.hidden=event.target.value!=='selected';});
  };
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action="open-task-rollout"],[data-action="save-task-rollout"]');
    if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    const task=app.currentCurriculum()?.tasks?.find(item=>item.id===trigger.dataset.id);
    if(!task)return;
    if(trigger.dataset.action==='open-task-rollout'){openCurriculumTaskRollout(task);return;}
    if(!app.state.authenticated||!app.authBridge?.enabled){app.notify('Hãy đăng nhập Team học thuật để áp dụng cập nhật giáo án.');return;}
    if(!task.remoteTaskId){app.notify('Task này chưa có mã trên IPU. Hãy lưu task trước khi áp dụng cho lớp.');return;}
    const scope=document.querySelector('#task-rollout-scope')?.value||'eligible';
    const selectedClassIds=[...document.querySelectorAll('[data-rollout-class]:checked')].map(input=>input.dataset.rolloutClass);
    if(scope==='selected'&&!selectedClassIds.length){app.notify('Hãy chọn ít nhất một lớp.');return;}
    const datetime=document.querySelector('#task-rollout-at')?.value;
    if(!datetime){app.notify('Hãy chọn thời điểm áp dụng.');return;}
    trigger.disabled=true;
    try{
      const effectiveAt=new Date(datetime).toISOString();
      const result=await app.authBridge.createCurriculumTaskUpdate({curriculumId:app.currentCurriculum().id,curriculumTaskId:task.remoteTaskId,taskCode:task.id,payload:app.taskRolloutPayload(task),scope,classIds:selectedClassIds,includePastSessions:Boolean(document.querySelector('#task-rollout-include-past')?.checked),effectiveAt,note:document.querySelector('#task-rollout-note')?.value.trim()||''});
      await app.authBridge.applyDueCurriculumTaskUpdates();
      document.querySelector('#modal-root').innerHTML='';await app.refreshLiveDomain();app.render();
      app.notify(new Date(effectiveAt)<=new Date()?`Đã áp dụng cập nhật cho ${Number(result?.affected_classes||0)} lớp, không thay mã bài.`:'Đã lưu lịch cập nhật giáo án.');
    }catch(error){app.notify(error instanceof Error?error.message:'Không thể lưu cập nhật giáo án.');}
    finally{trigger.disabled=false;}
  },true);
}

export function installCurriculumEditor(scope) {
  app = scope;
  curriculumEditWithCommitmentSetup=curriculumEdit;
  curriculumEdit=function(){
    const view=curriculumEditWithCommitmentSetup();
    return view.replace('<div class="session-list academic-session-grid">',`<div class="curriculum-bulk-tools">${app.button('Thiết lập cam kết','open-curriculum-commitment-setup','outline small-action')}</div><div class="session-list academic-session-grid">`);
  };
  commitmentTaskGroup=task=>task.taskKind||task.type||'other';
  commitmentTaskGroupLabel=group=>({folder:'Tạo folder',quizlet:'Quizlet',personal:'Personal Portrait',ksmm:'Khắc sâu mãi mãi',slides:'Hoàn thành bài trong slide',speaking:'Speaking',finalSpeaking:'Thi Speaking',wt1:'Writing Task 1',wt2:'Writing Task 2',writingPractice:'Writing',finalWriting:'Thi Writing',rl:'Reading – Listening',resource:'Tài nguyên'}[group]||group);
  curriculumTaskExternalLinks=task=>{
    const links=[];
    const resourceUrl=String(task.resource?.url||'').trim();
    const videoUrl=String(task.video||task.taskData?.video||'').trim();
    if(resourceUrl)links.push({field:'resource',url:resourceUrl,label:task.type==='quizlet'?'Quizlet':'Tài nguyên'});
    if(videoUrl&&videoUrl!==resourceUrl)links.push({field:'video',url:videoUrl,label:'Video'});
    return links;
  };
  inlineAcademicName=(type,key,value,tag='h2')=>{
    const edit=app.state.academicInlineEdit;
    const isEditing=edit?.type===type&&String(edit.key)===String(key);
    if(isEditing)return `<div class="academic-inline-editor"><input data-academic-inline-input data-edit-type="${type}" data-edit-key="${app.escape(key)}" value="${app.escape(value)}" aria-label="Tên mới" maxlength="160">${app.button('<i class=ic-check></i>','save-academic-inline-name','primary small-action',`data-edit-type="${type}" data-edit-key="${app.escape(key)}" title="Lưu tên" aria-label="Lưu tên"`)}${app.button('×','cancel-academic-inline-name','outline small-action',`title="Hủy chỉnh sửa" aria-label="Hủy chỉnh sửa"`)}</div>`;
    return `<div class="academic-inline-title"><${tag}>${app.escape(value)}</${tag}>${app.button('<i class=ic-pen></i>','begin-academic-inline-name','plain academic-inline-pen',`data-edit-type="${type}" data-edit-key="${app.escape(key)}" title="Đổi tên tại chỗ" aria-label="Đổi tên tại chỗ"`)}</div>`;
  };
  app.root.addEventListener('keydown',event=>{
    if(!event.target.matches('[data-academic-inline-input]'))return;
    if(event.key==='Enter'){event.preventDefault();app.root.querySelector('[data-action="save-academic-inline-name"]')?.click();}
    if(event.key==='Escape'){event.preventDefault();app.root.querySelector('[data-action="cancel-academic-inline-name"]')?.click();}
  });
  draggedAcademicTask=null;
  app.root.addEventListener('dragstart',event=>{
    const row=event.target.closest('[data-academic-task-row]');
    if(!row)return;
    draggedAcademicTask=row;
    row.classList.add('is-dragging');
    event.dataTransfer.effectAllowed='move';
    event.dataTransfer.setData('text/plain',row.dataset.taskId||'');
  });
  app.root.addEventListener('dragend',()=>{
    app.root.querySelectorAll('.academic-task-row.is-dragging').forEach(row=>row.classList.remove('is-dragging'));
    draggedAcademicTask=null;
  });
  app.root.addEventListener('dragover',event=>{
    const target=event.target.closest('[data-academic-task-row]');
    if(!draggedAcademicTask||!target||target===draggedAcademicTask||target.parentElement!==draggedAcademicTask.parentElement||target.dataset.session!==draggedAcademicTask.dataset.session)return;
    event.preventDefault();
    const after=event.clientY>target.getBoundingClientRect().top+target.getBoundingClientRect().height/2;
    target.parentElement.insertBefore(draggedAcademicTask,after?target.nextSibling:target);
  });
  app.root.addEventListener('drop',async event=>{
    const list=event.target.closest('.academic-task-list');
    if(!draggedAcademicTask||!list||!list.contains(draggedAcademicTask))return;
    event.preventDefault();
    const curriculum=app.currentCurriculum();
    const ordered=[...list.querySelectorAll('[data-academic-task-row]')].map(row=>curriculum?.tasks?.find(task=>task.id===row.dataset.taskId)).filter(Boolean);
    if(!ordered.length)return;
    if(!app.state.authenticated||!app.authBridge.enabled){app.notify('Hãy đăng nhập Team Học thuật để lưu thứ tự task.');app.render();return;}
    try{
      for(const [academicOrder,task] of ordered.entries()){
        const taskData={...(task.taskData||{}),academicOrder,video:task.video||task.taskData?.video||null,hints:task.hints||task.taskData?.hints||'',templateHtml:task.templateHtml||task.taskData?.templateHtml||'',promptHtml:task.promptHtml||task.taskData?.promptHtml||'',questionHtml:task.questionHtml||task.taskData?.questionHtml||'',pathwayOnly:Boolean(task.pathwayOnly),examCodes:task.examCodes||task.taskData?.examCodes||null};
        const saved=await app.authBridge.saveMasterTask({curriculumId:curriculum.id,revisionId:curriculum.revisionId,taskCode:task.id,session:task.session,taskKind:task.taskKind||task.type||'resource',title:task.title,shortTitle:task.shortTitle||task.title,instructionsHtml:task.instructions||'',resourceUrl:task.resource?.url||null,promptImagePath:task.promptImagePath||task.promptImage||null,minimumWords:task.minWords??null,requiresTeacherMarking:Boolean(task.requiresTeacherMarking),commitmentEligible:task.commitmentEligible!==false,submitDeadlineDays:task.submitDeadlineDays??null,markDeadlineDays:task.markDeadlineDays??null,submitDueAtCourseEnd:Boolean(task.submitDueAtCourseEnd),markDueAtCourseEnd:Boolean(task.markDueAtCourseEnd),isExam:Boolean(task.exam),archivedAt:task.archivedAt||null,taskData});
        task.remoteTaskId=saved.id;
        task.taskData=taskData;
      }
      app.notify('Đã lưu thứ tự task mới vào giáo án.');
      app.render();
    }catch(error){app.notify(error instanceof Error?error.message:'Không thể lưu thứ tự task.');app.render();}
  });
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action]');
    if(!trigger)return;
    if(trigger.dataset.action==='open-curriculum-links'){
      event.preventDefault();event.stopImmediatePropagation();
      const curriculum=app.currentCurriculum();
      const linkedTasks=(curriculum?.tasks||[]).filter(task=>!task.archived).flatMap(task=>curriculumTaskExternalLinks(task).map(link=>({task,link})));
      const sessions=[...new Set(linkedTasks.map(({task})=>Number(task.session)))].sort((a,b)=>a-b);
      const rows=sessions.map(session=>{
        const sessionLinks=linkedTasks.filter(({task})=>Number(task.session)===session);
        return sessionLinks.map(({task,link},index)=>`<tr>${index===0?`<th class="curriculum-link-session" scope="rowgroup" rowspan="${sessionLinks.length}"><b>Buổi ${session}</b></th>`:''}<td class="curriculum-link-task" title="${app.escape(task.title)}"><b>${app.escape(task.title)}</b></td><td class="curriculum-link-type"><span class="curriculum-link-kind">${app.escape(link.label)}</span></td><td><div class="curriculum-link-editor"><input type="url" inputmode="url" autocomplete="url" data-curriculum-link data-task-id="${app.escape(task.id)}" data-link-field="${link.field}" value="${app.escape(link.url)}" aria-label="Link ${app.escape(link.label)} của ${app.escape(task.title)}"><a class="curriculum-link-open" href="${app.escape(link.url)}" target="_blank" rel="noopener" aria-label="Mở link hiện tại của ${app.escape(task.title)}" title="Mở link hiện tại"><i class=ic-ext></i> Mở</a></div></td></tr>`).join('');
      }).join('');
      app.modal(`<section class="curriculum-commitment-modal curriculum-links-modal"><p class="eyebrow">THIẾT LẬP NHANH</p><h2>Chỉnh sửa link giáo án</h2><p>Sửa link truy cập ngoài ngay tại đây; nội dung khác của task được giữ nguyên.</p><div class="curriculum-commitment-options curriculum-links-scroll">${rows?`<table class="curriculum-commitment-table curriculum-links-table"><colgroup><col><col><col><col></colgroup><thead><tr><th>Buổi</th><th>Tên task</th><th>Loại link</th><th>Link và thao tác</th></tr></thead><tbody>${rows}</tbody></table>`:'<p class="muted curriculum-links-empty">Giáo án chưa có task nào gắn link truy cập ngoài.</p>'}</div><div class="modal-actions">${app.button('Lưu link','save-curriculum-links','primary')}${app.button('Đóng','close-modal','outline')}</div></section>`);
      return;
    }
    if(trigger.dataset.action==='save-curriculum-links'){
      event.preventDefault();event.stopImmediatePropagation();
      const curriculum=app.currentCurriculum();
      if(!app.state.authenticated||!app.authBridge?.enabled){app.notify('Hãy đăng nhập Team Học thuật để lưu link lên IPU.');return;}
      const changes=new Map();
      for(const input of document.querySelectorAll('[data-curriculum-link]')){
        const task=curriculum?.tasks?.find(item=>item.id===input.dataset.taskId);
        if(!task)continue;
        let url=input.value.trim();
        if(url&&!/^https?:\/\//i.test(url))url=`https://${url}`;
        if(url){try{const parsed=new URL(url);if(!['http:','https:'].includes(parsed.protocol))throw new Error();}catch{app.notify(`Link của “${task.title}” chưa hợp lệ.`);input.focus();return;}}
        const oldUrl=input.dataset.linkField==='video'?String(task.video||task.taskData?.video||'').trim():String(task.resource?.url||'').trim();
        if(url===oldUrl)continue;
        const change=changes.get(task.id)||{task,resourceUrl:task.resource?.url||null,videoUrl:task.video||task.taskData?.video||null};
        if(input.dataset.linkField==='video')change.videoUrl=url||null;else change.resourceUrl=url||null;
        changes.set(task.id,change);
      }
      if(!changes.size){app.notify('Không có link nào thay đổi.');return;}
      trigger.disabled=true;
      try{
        for(const {task,resourceUrl,videoUrl} of changes.values()){
          const taskData={...(task.taskData||{}),video:videoUrl,hints:task.hints||task.taskData?.hints||'',templateHtml:task.templateHtml||task.taskData?.templateHtml||'',promptHtml:task.promptHtml||task.taskData?.promptHtml||'',questionHtml:task.questionHtml||task.taskData?.questionHtml||'',pathwayOnly:Boolean(task.pathwayOnly),examCodes:task.examCodes||task.taskData?.examCodes||null};
          const saved=await app.authBridge.saveMasterTask({curriculumId:curriculum.id,revisionId:curriculum.revisionId,taskCode:task.id,session:task.session,taskKind:task.taskKind||task.type||'resource',title:task.title,shortTitle:task.shortTitle||task.title,instructionsHtml:task.instructions||'',resourceUrl,promptImagePath:task.promptImagePath||task.promptImage||null,minimumWords:task.minWords??null,requiresTeacherMarking:Boolean(task.requiresTeacherMarking),commitmentEligible:task.commitmentEligible!==false,submitDeadlineDays:task.submitDeadlineDays??null,markDeadlineDays:task.markDeadlineDays??null,submitDueAtCourseEnd:Boolean(task.submitDueAtCourseEnd),markDueAtCourseEnd:Boolean(task.markDueAtCourseEnd),isExam:Boolean(task.exam),archivedAt:task.archivedAt||null,taskData});
          task.resource=resourceUrl?{...(task.resource||{}),label:task.resource?.label||'Mở tài liệu',url:resourceUrl}:null;
          task.video=videoUrl;task.taskData=taskData;task.remoteTaskId=saved.id;task.updatedAt=saved.updated_at||new Date().toISOString();
        }
        document.querySelector('#modal-root').innerHTML='';app.render();app.notify(`Đã lưu ${changes.size} task có link vào giáo án IPU.`);
      }catch(error){app.notify(error instanceof Error?error.message:'Không thể lưu link giáo án. Vui lòng kiểm tra lại.');trigger.disabled=false;}
      return;
    }
    if(trigger.dataset.action==='begin-academic-inline-name'){
      event.preventDefault();event.stopImmediatePropagation();
      app.state.academicInlineEdit={type:trigger.dataset.editType,key:trigger.dataset.editKey};
      app.render();
      requestAnimationFrame(()=>{const input=app.root.querySelector('[data-academic-inline-input]');input?.focus();input?.select();});
      return;
    }
    if(trigger.dataset.action==='cancel-academic-inline-name'){
      event.preventDefault();event.stopImmediatePropagation();app.state.academicInlineEdit=null;app.render();return;
    }
    if(trigger.dataset.action==='save-academic-inline-name'){
      event.preventDefault();event.stopImmediatePropagation();
      const edit=app.state.academicInlineEdit,input=app.root.querySelector('[data-academic-inline-input]'),name=input?.value.trim()||'';
      if(!edit||!name){app.notify('Tên không được để trống.');input?.focus();return;}
      if(!app.state.authenticated||!app.authBridge.enabled){app.notify('Hãy đăng nhập Team Học thuật để lưu thay đổi.');return;}
      const curriculum=app.currentCurriculum();trigger.disabled=true;
      try{
        if(edit.type==='curriculum'){
          await app.authBridge.updateMasterCurriculumName({curriculumId:curriculum.id,name});
          curriculum.name=name;
        }else if(edit.type==='session'){
          await app.authBridge.saveMasterSessionTitle({revisionId:curriculum.revisionId,session:Number(edit.key),title:name});
          curriculum.sessionNames={...(curriculum.sessionNames||{}),[Number(edit.key)]:name};
        }else if(edit.type==='task'){
          const task=curriculum.tasks.find(item=>item.id===edit.key);
          if(!task)throw new Error('Không tìm thấy task để đổi tên.');
          const saved=await app.authBridge.saveMasterTask({curriculumId:curriculum.id,revisionId:curriculum.revisionId,taskCode:task.id,session:task.session,taskKind:task.taskKind||task.type||'resource',title:name,shortTitle:task.shortTitle||name,instructionsHtml:task.instructions||'',resourceUrl:task.resource?.url||null,promptImagePath:task.promptImagePath||task.promptImage||null,minimumWords:task.minWords??null,requiresTeacherMarking:Boolean(task.requiresTeacherMarking),commitmentEligible:task.commitmentEligible!==false,submitDeadlineDays:task.submitDeadlineDays??null,markDeadlineDays:task.markDeadlineDays??null,submitDueAtCourseEnd:Boolean(task.submitDueAtCourseEnd),markDueAtCourseEnd:Boolean(task.markDueAtCourseEnd),isExam:Boolean(task.exam),archivedAt:task.archivedAt||null,taskData:task.taskData||{}});
          task.title=name;task.remoteTaskId=saved.id;
        }
        app.state.academicInlineEdit=null;app.render();app.notify('Đã lưu tên mới vào giáo án.');
      }catch(error){app.notify(error instanceof Error?error.message:'Không thể lưu tên mới.');trigger.disabled=false;}
      return;
    }
    if(trigger.dataset.action==='open-curriculum-commitment-setup'||trigger.dataset.action==='configure-deadlines'){
      event.preventDefault();event.stopImmediatePropagation();
      const curriculum=app.currentCurriculum();
      const groups=[...new Set((curriculum?.tasks||[]).filter(task=>!task.archived).map(commitmentTaskGroup))].sort((left,right)=>{
        const tasksForGroup=group=>(curriculum?.tasks||[]).filter(task=>!task.archived&&commitmentTaskGroup(task)===group);
        const priority=group=>{const items=tasksForGroup(group);return items.every(task=>task.commitmentEligible!==false)?0:items.some(task=>task.commitmentEligible!==false)?1:2;};
        return priority(left)-priority(right)||commitmentTaskGroupLabel(left).localeCompare(commitmentTaskGroupLabel(right),'vi',{sensitivity:'base'});
      });
      const lines=groups.map(group=>{
        const groupTasks=curriculum.tasks.filter(task=>!task.archived&&commitmentTaskGroup(task)===group);
        const allOn=groupTasks.every(task=>task.commitmentEligible!==false);
        const someOn=groupTasks.some(task=>task.commitmentEligible!==false);
        const allMarked=groupTasks.every(task=>Boolean(task.requiresTeacherMarking));
        const someMarked=groupTasks.some(task=>Boolean(task.requiresTeacherMarking));
        const rule=app.database.curriculumDeadlineRules?.[curriculum.id]?.[group]||{submitDays:4,markDays:11};
        const submitEnd=rule.submitDays==='course_end',markEnd=rule.markDays==='course_end';
        const daysField=(kind,value,isEnd)=>`<span class="curriculum-deadline-cell"><input aria-label="${kind==='submit'?'Hạn nộp':'Hạn chấm'} sau ngày giao cho ${app.escape(commitmentTaskGroupLabel(group))}" type="number" min="0" step="1" data-rule-${kind}="${app.escape(group)}" value="${isEnd?'':Number(value??(kind==='submit'?4:11))}" ${isEnd?'disabled':''}><label><input type="checkbox" data-rule-end="${kind}:${app.escape(group)}" ${isEnd?'checked':''}> Cuối khóa</label></span>`;
        return `<tr><th scope="row"><b>${app.escape(commitmentTaskGroupLabel(group))}</b></th><td>${groupTasks.length} task</td><td><label class="curriculum-commitment-switch" aria-label="Tính cam kết cho ${app.escape(commitmentTaskGroupLabel(group))}"><input type="checkbox" data-commitment-type="${app.escape(group)}" ${allOn?'checked':''} ${!allOn&&someOn?'data-mixed="true"':''}/><span class="curriculum-commitment-switch-track" aria-hidden="true"></span></label></td><td><label class="curriculum-commitment-switch" aria-label="Giáo viên chấm ${app.escape(commitmentTaskGroupLabel(group))}"><input type="checkbox" data-marking-type="${app.escape(group)}" ${allMarked?'checked':''} ${!allMarked&&someMarked?'data-mixed="true"':''}/><span class="curriculum-commitment-switch-track" aria-hidden="true"></span></label></td><td>${daysField('submit',rule.submitDays,submitEnd)}</td><td>${daysField('mark',rule.markDays,markEnd)}</td></tr>`;
      }).join('');
      app.modal(`<section class="curriculum-commitment-modal"><p class="eyebrow">THIẾT LẬP NHANH</p><h2>Thiết lập dạng bài</h2><div class="curriculum-commitment-options">${lines?`<table class="curriculum-commitment-table"><thead><tr><th>Dạng bài</th><th>Số lượng</th><th>Cam kết</th><th>GV chấm</th><th>Hạn nộp · ngày</th><th>Hạn chấm · ngày</th></tr></thead><tbody>${lines}</tbody></table>`:'<p class="muted">Giáo án chưa có task.</p>'}</div><div class="modal-actions">${app.button('Lưu thiết lập','save-curriculum-commitment-setup','primary')}${app.button('Hủy','close-modal','outline')}</div></section>`);
      document.querySelectorAll('[data-mixed="true"]').forEach(input=>input.indeterminate=true);
      document.querySelectorAll('[data-rule-end]').forEach(input=>input.addEventListener('change',()=>{const [kind,group]=input.dataset.ruleEnd.split(':');const days=document.querySelector(`[data-rule-${kind}="${CSS.escape(group)}"]`);if(days)days.disabled=input.checked;}));
      return;
    }
    if(trigger.dataset.action!=='save-curriculum-commitment-setup')return;
    event.preventDefault();event.stopImmediatePropagation();
    const curriculum=app.currentCurriculum();
    if(!app.state.authenticated||!app.authBridge.enabled){app.notify('Hãy đăng nhập để lưu thiết lập cam kết trên IPU.');return;}
    const desiredCommitment=Object.fromEntries([...document.querySelectorAll('[data-commitment-type]')].filter(input=>!input.indeterminate).map(input=>[input.dataset.commitmentType,input.checked]));
    const desiredMarking=Object.fromEntries([...document.querySelectorAll('[data-marking-type]')].filter(input=>!input.indeterminate).map(input=>[input.dataset.markingType,input.checked]));
    const desiredRules=[...document.querySelectorAll('[data-rule-submit]')].map(input=>{
      const taskKind=input.dataset.ruleSubmit;
      const submitDays=document.querySelector(`[data-rule-end="submit:${CSS.escape(taskKind)}"]`)?.checked?'course_end':Math.max(0,Number(input.value)||0);
      const markInput=document.querySelector(`[data-rule-mark="${CSS.escape(taskKind)}"]`);
      const markDays=document.querySelector(`[data-rule-end="mark:${CSS.escape(taskKind)}"]`)?.checked?'course_end':Math.max(0,Number(markInput?.value)||0);
      return {taskKind,submitDays,markDays};
    });
    const selected=(curriculum?.tasks||[]).filter(task=>!task.archived&&(
      (Object.hasOwn(desiredCommitment,commitmentTaskGroup(task))&&Boolean(task.commitmentEligible!==false)!==desiredCommitment[commitmentTaskGroup(task)])||
      (Object.hasOwn(desiredMarking,commitmentTaskGroup(task))&&Boolean(task.requiresTeacherMarking)!==desiredMarking[commitmentTaskGroup(task)])
    ));
    trigger.disabled=true;
    try{
      const rules=app.database.curriculumDeadlineRules[curriculum.id] ||= {};
      for(const rule of desiredRules){
        await app.authBridge.saveCurriculumDeadlineRule({curriculumId:curriculum.id,...rule});
        rules[rule.taskKind]={submitDays:rule.submitDays,markDays:rule.markDays};
      }
      for(const task of selected){
        const group=commitmentTaskGroup(task);
        const commitmentEligible=Object.hasOwn(desiredCommitment,group)?desiredCommitment[group]:Boolean(task.commitmentEligible!==false);
        const requiresTeacherMarking=Object.hasOwn(desiredMarking,group)?desiredMarking[group]:Boolean(task.requiresTeacherMarking);
        const saved=await app.authBridge.saveMasterTask({curriculumId:curriculum.id,revisionId:curriculum.revisionId,taskCode:task.id,session:task.session,taskKind:task.taskKind||task.type||'resource',title:task.title,shortTitle:task.shortTitle||task.title,instructionsHtml:task.instructions||'',resourceUrl:task.resource?.url||null,promptImagePath:task.promptImagePath||task.promptImage||null,minimumWords:task.minWords??null,requiresTeacherMarking,commitmentEligible,submitDeadlineDays:task.submitDeadlineDays??null,markDeadlineDays:task.markDeadlineDays??null,submitDueAtCourseEnd:Boolean(task.submitDueAtCourseEnd),markDueAtCourseEnd:Boolean(task.markDueAtCourseEnd),isExam:Boolean(task.exam),archivedAt:task.archivedAt||null,taskData:{...(task.taskData||{}),video:task.video||null,hints:task.hints||'',templateHtml:task.templateHtml||'',promptHtml:task.promptHtml||'',questionHtml:task.questionHtml||'',pathwayOnly:Boolean(task.pathwayOnly),examCodes:task.examCodes||null}});
        task.remoteTaskId=saved.id;
        await app.authBridge.setMasterTaskLifecycle({masterTaskId:task.remoteTaskId,archivedAt:task.archivedAt||null,commitmentEligible,submitDueAt:task.manualSubmitDeadline||null,markDueAt:task.manualMarkDeadline||null});
        task.commitmentEligible=commitmentEligible;
        task.requiresTeacherMarking=requiresTeacherMarking;
      }
      document.querySelector('#modal-root').innerHTML='';app.render();app.notify('Đã lưu cam kết, GV chấm và deadline cho giáo án.');
    }catch(error){app.notify(error instanceof Error?error.message:'Không thể lưu thiết lập bài tập.');}
    finally{trigger.disabled=false;}
  },true);
}

export function installCurriculumTable(scope) {
  app = scope;
  curriculumEdit = function(){
    const curriculum=app.currentCurriculum();
    if(!curriculum)return `<section class="card empty-live-dashboard"><p class="eyebrow">TEAM HỌC THUẬT / GIÁO ÁN</p><h2>Không mở được giáo án</h2><p>Giáo án chưa có trong dữ liệu đã tải hoặc kết nối dữ liệu đang gián đoạn. Nội dung không bị thay thế bằng dữ liệu mẫu.</p>${app.button('Thử tải lại dữ liệu','reload-academic-curriculum','outline')} ${app.button('Về danh sách giáo án','nav','outline','data-route="curricula"')}</section>`;
    if(app.state.academicChoiceCurriculumId!==curriculum.id){app.state.academicChoiceCurriculumId=curriculum.id;app.state.academicChoiceSelectMode=false;app.state.academicChoiceSelection=[];}
    const allTasks=(curriculum.tasks||[]);
    const activeTasks=allTasks.filter(task=>!task.archived);
    // A class is attached by its stable curriculum ID, regardless of the
    // human-readable lifecycle label stored on older records.  Its exact
    // revision is shown separately in the rollout/class views.
    const activeClasses=app.database.classes.filter(item=>app.classUsesCurriculum(item,curriculum.id)&&app.isCurriculumDeployment(item));
    const revisionLabel=curriculum.version||'Chưa có Version';
    const latestPersistedTaskUpdate=activeTasks
      .map(task=>task.updatedAt)
      .filter(Boolean)
      .sort((left,right)=>String(right).localeCompare(String(left)))[0]||null;
    const revisionRecord=(app.database.curriculumRevisions||[]).find(item=>item.id===curriculum.revisionId);
    const saveTimestamp=latestPersistedTaskUpdate||revisionRecord?.publishedAt||revisionRecord?.createdAt||null;
    const sessionTotal=Number(curriculum.sessions)||42;
    const requestedSession=Number(app.state.academicSelectedSession)||1;
    const selectedSession=requestedSession>=1&&requestedSession<=sessionTotal?requestedSession:1;
    const selectedTasks=activeTasks.filter(task=>Number(task.session)===selectedSession).sort((left,right)=>{
      const leftOrder=Number(left.taskData?.academicOrder),rightOrder=Number(right.taskData?.academicOrder);
      const leftHasOrder=Number.isFinite(leftOrder),rightHasOrder=Number.isFinite(rightOrder);
      if(leftHasOrder&&rightHasOrder)return leftOrder-rightOrder;
      if(leftHasOrder!==rightHasOrder)return leftHasOrder?-1:1;
      return 0;
    });
    const archived=allTasks.filter(task=>task.archived);
    const taskMeta=task=>app.taskKinds[app.normalizeTaskKind(task.taskKind||task.type,task)]||app.taskKinds.resource;
    const taskDescription=task=>{
      const kind=app.normalizeTaskKind(task.taskKind||task.type,task);
      if(kind==='speaking'||kind==='finalSpeaking')return 'Video câu hỏi / câu hỏi trực tiếp';
      if(kind==='quizlet')return 'Link Quizlet';
      if(['wt1','wt2','finalWriting','writingPractice'].includes(kind))return 'Đề bài / ảnh / gợi ý';
      if(['personal','ksmm','slides'].includes(kind))return 'Nội dung tài liệu học viên sẽ làm trực tiếp';
      return 'Nội dung và cài đặt bài tập';
    };
    const editableSessionTitle=session=>{
      const name=curriculum.sessionNames?.[session]||app.sessionName(session),edit=app.state.academicInlineEdit;
      if(edit?.type==='session'&&String(edit.key)===String(session))return inlineAcademicName('session',session,name,'b');
      return `<button type="button" class="plain academic-list-session-edit" data-action="begin-academic-inline-name" data-edit-type="session" data-edit-key="${session}" title="Bấm để sửa tên buổi">${app.escape(name)} <span aria-hidden="true"><i class=ic-pen></i></span></button>`;
    };
    const taskContentSummary=task=>{
      const candidates=[task.instructions,task.taskData?.instructions,task.taskData?.promptHtml,task.promptHtml,task.taskData?.questionHtml,task.questionHtml,task.taskData?.templateHtml,task.templateHtml,task.hints];
      const raw=candidates.find(value=>typeof value==='string'&&value.trim())||'';
      const plain=String(raw).replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/\s+/g,' ').trim();
      return plain?`${plain.slice(0,190)}${plain.length>190?'…':''}`:'Chưa có nội dung tóm tắt';
    };
    const choiceGroupSize=task=>activeTasks.filter(item=>app.choiceGroupIdFor(item)===app.choiceGroupIdFor(task)&&Number(item.session)===Number(task.session)).length;
    const choiceSelection=Array.isArray(app.state.academicChoiceSelection)?app.state.academicChoiceSelection:[];
    const choiceSelectControl=task=>{
      if(!app.state.academicChoiceSelectMode)return '';
      const first=activeTasks.find(item=>choiceSelection.includes(item.id));
      const locked=Boolean(app.choiceGroupIdFor(task))||Boolean(first&&(Number(first.session)!==Number(task.session)||first.type!==task.type||first.taskKind!==task.taskKind||Boolean(first.requiresTeacherMarking)!==Boolean(task.requiresTeacherMarking)));
      return `<label class="academic-choice-select ${locked?'is-locked':''}"><input type="checkbox" data-choice-task-select="${app.escape(task.id)}" ${choiceSelection.includes(task.id)?'checked':''} ${locked?'disabled':''}><span>Chọn</span></label>`;
    };
    const choiceGroupBadge=task=>app.choiceGroupIdFor(task)&&choiceGroupSize(task)>1
      ? `<span class="academic-choice-group-badge">Chọn 1 trong ${choiceGroupSize(task)}${task.taskData?.choiceGroupLabel?` · ${app.escape(task.taskData.choiceGroupLabel)}`:''}</span>${app.button('Tách nhóm','open-dissolve-choice-group','outline small-action',`data-id="${app.escape(task.id)}"`)}`
      : '';
    const choiceGroupToolbar=app.state.academicChoiceSelectMode
      ? `<div class="academic-choice-toolbar"><div><b>Chọn các task cùng Buổi, cùng dạng bài và cùng hình thức chấm.</b><small>Đã chọn ${choiceSelection.length}. Học viên chỉ cần hoàn thành một task trong nhóm.</small></div><label>Tên nhóm (không bắt buộc)<input id="academic-choice-group-label" maxlength="80" placeholder="Ví dụ: Chọn 1 đề Writing"></label>${app.button('Tạo nhóm chọn 1','create-choice-group','primary',choiceSelection.length<2?'disabled':'')}${app.button('Hủy','cancel-choice-group-selection','outline')}</div>`
      : app.button('Gộp task · Học viên chọn 1','start-choice-group-selection','outline');
    const taskRow=task=>{
      const meta=taskMeta(task);
      return `<article class="academic-task-row ${app.choiceGroupIdFor(task)?'has-choice-group':''}" draggable="true" data-academic-task-row data-task-id="${app.escape(task.id)}" data-session="${Number(task.session)}">${choiceSelectControl(task)}<span class="academic-task-drag-handle" aria-label="Kéo để sắp xếp task" title="Kéo để sắp xếp task">⠿</span><div class="academic-task-copy"><span class="academic-task-kind">${app.escape(meta.label||task.taskKind||task.type)}</span>${choiceGroupBadge(task)}${inlineAcademicName('task',task.id,task.title,'b')}<small>${app.escape(taskDescription(task))}</small></div><div class="academic-task-actions"><div class="task-toggles">${app.commitmentToggle(task)}</div><div class="task-action-buttons">${app.button('Chỉnh sửa','edit-live-master-task','outline',`data-id="${task.id}" data-session="${Number(task.session)}"`)}${app.button('Xem','preview-student-task','outline',`data-id="${task.id}" data-session="${Number(task.session)}"`)}${app.button('<i class=ic-trash></i>','delete-master-task','outline icon-button danger-action',`data-id="${task.id}" data-session="${Number(task.session)}" title="Xóa task" aria-label="Xóa task"`)}</div></div></article>`;
    };
    const syncStatus=app.state.authenticated&&app.authBridge?.enabled&&curriculum.revisionId
      ? `<span class="curriculum-sync-state saved">● Đã đồng bộ IPU${saveTimestamp?` · cập nhật nội dung: ${app.escape(app.date(saveTimestamp))}`:''}</span>`
      : `<span class="curriculum-sync-state pending">● Chưa có xác nhận đồng bộ IPU</span>`;
    const versionUsers=app.database.classes.filter(item=>item.revisionId===curriculum.revisionId&&app.classUsesCurriculum(item,curriculum.id)&&app.isCurrentClass(item));
    const versionStatus=revisionRecord?.status||'draft';
    const versionChip=versionStatus==='published'
      ? `<span class="avb-chip live"><i class=ic-check></i> Version ${app.escape(revisionLabel)} · đang phát hành</span>`
      : versionStatus==='archived'
        ? `<span class="avb-chip old"><i class=ic-lock></i> Version ${app.escape(revisionLabel)} · đã lưu trữ</span>`
        : `<span class="avb-chip draft"><i class=ic-pen></i> ${curriculum.revisionId?`Đang sửa Version ${app.escape(revisionLabel)} · bản nháp`:'Chưa có Version nào'}</span>`;
    const versionUsage=versionUsers.length
      ? `${versionUsers.length} lớp đang dùng Version này: ${app.escape(versionUsers.map(item=>item.name||item.id).join(', '))}`
      : 'Chưa có lớp nào đang dùng Version này';
    const versionActions=`${app.button('Các Version','open-revision-manager','outline',`data-curriculum-id="${app.escape(curriculum.id)}"`)}${versionStatus==='published'||!curriculum.revisionId?'':app.button('Đặt làm mặc định','set-default-curriculum-revision','outline',`data-curriculum-id="${app.escape(curriculum.id)}" data-revision-id="${app.escape(curriculum.revisionId)}"`)}${app.button('Áp dụng cho lớp…','open-curriculum-rollout','primary',`data-curriculum-id="${app.escape(curriculum.id)}"`)}`;
    const rollout=`<section class="card curriculum-rollout academic-version-bar"><div class="avb-info"><p class="eyebrow">MÃ GIÁO ÁN: ${app.escape(curriculum.id)}</p><div class="avb-line">${versionChip}<span class="avb-usage">${versionUsage}</span>${syncStatus}</div></div><div class="avb-actions">${versionActions}</div></section>`;
    const topActions=`<div class="academic-curriculum-actions">${app.button('Thiết lập nhanh','open-curriculum-commitment-setup','outline')}${app.button('Chỉnh sửa link','open-curriculum-links','outline')}${app.button('↑ Import Excel','choose-import','outline')}${app.button('↓ Xuất Excel','export-curriculum-excel','outline',`data-curriculum-id="${curriculum.id}"`)}</div>`;
    const sessionCards=Array.from({length:sessionTotal},(_,index)=>index+1).map(session=>{
      const active=selectedSession===session;
      return `<button class="academic-curriculum-session ${active?'active':''}" data-action="select-academic-curriculum-session" data-session="${session}"><span><b>Buổi ${session}</b></span></button>`;
    }).join('');
    const selectedTasksHtml=selectedTasks.length
      ? selectedTasks.map(taskRow).join('')
      : '<div class="academic-session-empty"><b>Buổi này chưa có task</b><p>Chọn “Thêm task” để tạo nội dung cho học viên.</p></div>';
    const addTaskButton=app.button('+ Thêm task','open-configured-academic-task','primary',`data-session="${selectedSession}"`);
    const listRows=Array.from({length:sessionTotal},(_,index)=>index+1).map(session=>{
      const tasks=activeTasks.filter(task=>Number(task.session)===session).sort((left,right)=>{
        const leftOrder=Number(left.taskData?.academicOrder),rightOrder=Number(right.taskData?.academicOrder);
        const leftHasOrder=Number.isFinite(leftOrder),rightHasOrder=Number.isFinite(rightOrder);
        if(leftHasOrder&&rightHasOrder)return leftOrder-rightOrder;
        if(leftHasOrder!==rightHasOrder)return leftHasOrder?-1:1;
        return 0;
      });
      if(!tasks.length)return `<tr class="academic-list-empty-row ${session>1?'academic-session-start':''}"><th scope="row" class="academic-list-session-cell"><span class="academic-list-session">Buổi ${session}</span><div class="academic-list-session-title">${editableSessionTitle(session)}</div><button type="button" class="plain academic-list-add" data-action="open-configured-academic-task" data-session="${session}" aria-label="Thêm task cho Buổi ${session}">＋ Thêm task</button></th><td colspan="5"><span class="academic-list-empty">Chưa có task</span></td></tr>`;
      return tasks.map((task,index)=>{
        const meta=taskMeta(task),resource=task.resource?.url||task.video||task.taskData?.video||'';
        const commitmentClass=task.source!=='teacher_extra'&&task.commitmentEligible!==false?'academic-task-commitment':'';
        const sessionCell=index===0?`<th scope="rowgroup" rowspan="${tasks.length}" class="academic-list-session-cell"><span class="academic-list-session">Buổi ${session}</span><div class="academic-list-session-title">${editableSessionTitle(session)}</div><button type="button" class="plain academic-list-add" data-action="open-configured-academic-task" data-session="${session}" aria-label="Thêm task cho Buổi ${session}">＋ Thêm task</button></th>`:'';
        const toggles=app.commitmentToggle(task).replace('>Tính cam kết</span>','>Cam kết</span>');
        return `<tr class="${[session>1&&index===0?'academic-session-start':'',commitmentClass,app.choiceGroupIdFor(task)?'has-choice-group':''].filter(Boolean).join(' ')}" data-academic-table-task="${app.escape(task.id)}">${sessionCell}<td class="academic-list-task-cell">${choiceSelectControl(task)}${choiceGroupBadge(task)}${app.button(app.escape(task.title),'edit-live-master-task','plain academic-list-task-title',`data-id="${app.escape(task.id)}" data-session="${session}" title="Mở popup chỉnh sửa task"`)}</td><td><span class="academic-list-kind" data-kind="${app.escape(app.normalizeTaskKind(task.taskKind||task.type,task))}">${app.escape(meta.label||task.taskKind||task.type)}</span></td><td class="academic-list-content">${app.escape(taskContentSummary(task))}</td><td class="academic-list-resource">${resource?`<a href="${app.escape(resource)}" target="_blank" rel="noopener noreferrer">Mở tài liệu <i class=ic-ext></i></a>`:'—'}</td><td class="academic-list-actions"><details class="academic-row-menu"><summary aria-label="Mở thao tác cho ${app.escape(task.title)}" title="Thao tác">⋮</summary><div class="academic-row-menu__panel"><div class="academic-list-toggle-row">${toggles}</div><div class="academic-row-menu__buttons">${app.button('Chỉnh sửa','edit-live-master-task','outline small-action',`data-id="${app.escape(task.id)}" data-session="${session}"`)}${app.button('Xem','preview-student-task','outline small-action',`data-id="${app.escape(task.id)}" data-session="${session}"`)}${app.button('Xóa task','delete-master-task','outline small-action danger-action',`data-id="${app.escape(task.id)}" data-session="${session}" title="Xóa task"`)}</div></div></details></td></tr>`;
      }).join('');
    }).join('');
    const isListView=app.state.academicCurriculumView==='list';
    const viewSwitch=`<div class="academic-curriculum-view-switch" role="group" aria-label="Chế độ xem giáo án">${app.button('Sổ tay','set-academic-curriculum-view',isListView?'outline':'primary',`data-view="notebook" aria-pressed="${!isListView}"`)}${app.button('Danh sách','set-academic-curriculum-view',isListView?'primary':'outline',`data-view="list" aria-pressed="${isListView}"`)}</div>`;
    const listView=`<section class="academic-curriculum-table-view"><div class="academic-curriculum-table-wrap"><table class="academic-curriculum-table"><colgroup><col class="academic-list-col-session"><col class="academic-list-col-task"><col class="academic-list-col-kind"><col class="academic-list-col-content"><col class="academic-list-col-resource"><col class="academic-list-col-actions"></colgroup><thead><tr><th>Buổi</th><th>Task</th><th>Dạng bài</th><th>Nội dung / hướng dẫn</th><th>Tài liệu</th><th>Thao tác</th></tr></thead><tbody>${listRows}</tbody></table></div></section>`;
    const notebookView=`<div class="academic-curriculum-browser"><aside class="academic-curriculum-sidebar"><div class="academic-curriculum-sidebar-title"><div class="session-jump-control"><label><span>Đi tới buổi</span><input type="number" min="1" inputmode="numeric" placeholder="VD: 25" data-academic-curriculum-jump aria-label="Đi tới Buổi"></label><button type="button" class="plain" data-action="jump-to-academic-curriculum-session" aria-label="Đi tới Buổi">→</button></div></div><div class="academic-curriculum-picker">${sessionCards}</div></aside><section class="academic-curriculum-detail"><header><div class="academic-session-heading"><span class="academic-session-number">BUỔI ${selectedSession}</span>${inlineAcademicName('session',selectedSession,curriculum.sessionNames?.[selectedSession]||app.sessionName(selectedSession),'h2')}</div>${addTaskButton}</header><div class="academic-choice-toolbar-wrap">${choiceGroupToolbar}</div><div class="academic-task-list">${selectedTasksHtml}</div></section></div>`;
    return `<section class="academic-curriculum-page"><div class="academic-curriculum-heading"><div><p class="eyebrow">TEAM HỌC THUẬT / GIÁO ÁN</p>${inlineAcademicName('curriculum',curriculum.id,curriculum.name,'h1')}</div>${topActions}</div>${rollout}<div class="academic-curriculum-view-toolbar">${viewSwitch}<span>${isListView?'Toàn bộ task được xếp theo Buổi; chọn tên task để chỉnh sửa trong popup.':'Chọn Buổi để xem và quản lý task trong sổ tay.'}</span><div class="academic-choice-toolbar-wrap">${choiceGroupToolbar}</div></div>${isListView?listView:notebookView}</section>`;
  };
  document.head.insertAdjacentHTML('beforeend','<style id="academic-curriculum-table-style">.academic-curriculum-view-toolbar{display:flex;align-items:center;gap:14px;margin:14px 0;color:#71849b;font-size:13px}.academic-curriculum-view-switch{display:flex;gap:6px;padding:4px;border:1px solid #d6e4f2;border-radius:12px;background:#f5f9fe}.academic-curriculum-view-switch .btn{min-height:34px;padding:7px 13px}.academic-curriculum-table-view{overflow:hidden;border:1px solid #d9e6f3;border-radius:16px;background:#fff}.academic-curriculum-table-wrap{overflow:auto;max-height:calc(100vh - 300px)}.academic-curriculum-table{width:100%;min-width:980px;border-collapse:separate;border-spacing:0;font-size:13px}.academic-curriculum-table thead{position:sticky;top:0;z-index:2;background:#eaf4ff}.academic-curriculum-table th,.academic-curriculum-table td{padding:12px 13px;border-bottom:1px solid #e3ebf4;text-align:left;vertical-align:top}.academic-curriculum-table thead th{color:#385879;font-size:12px;letter-spacing:.03em;white-space:nowrap}.academic-curriculum-table tbody tr:hover td,.academic-curriculum-table tbody tr:hover th{background:#f8fbff}.academic-curriculum-table tbody tr:last-child td,.academic-curriculum-table tbody tr:last-child th{border-bottom:0}.academic-list-session-cell{width:132px;min-width:132px;background:#f1f7fe}.academic-list-session-cell[rowspan]{border-right:1px solid #e3ebf4}.academic-list-session-cell small,.academic-list-task-cell small{display:block;margin-top:5px;color:#7588a0;font-weight:500}.academic-list-session{display:block;color:#174c83;font-size:15px;font-weight:850;white-space:nowrap}.academic-list-add{display:inline-flex;margin-top:14px;padding:3px 0;color:#1257a5;font-size:12px;font-weight:750}.academic-list-task-cell{min-width:175px}.academic-list-task-title{display:block;max-width:320px;padding:0;color:#193b64;font-size:14px;font-weight:800;text-align:left;white-space:normal}.academic-list-task-title:hover{color:#0966bf;text-decoration:underline}.academic-list-kind{display:inline-flex;padding:5px 8px;border-radius:999px;background:#edf5ff;color:#2262a4;font-size:12px;font-weight:750;white-space:nowrap}.academic-list-content{min-width:230px;max-width:480px;color:#536b86;line-height:1.55}.academic-list-resource{min-width:90px;white-space:nowrap}.academic-list-resource a{color:#1261ae;font-weight:700}.academic-list-actions{min-width:145px}.academic-list-actions .task-toggles{margin-bottom:8px}.academic-list-actions .task-action-buttons{display:flex;gap:5px;flex-wrap:wrap}.academic-list-empty-row>th{background:#f1f7fe}.academic-list-empty{display:inline-block;margin-right:12px;color:#8090a3}.academic-list-empty-row td .btn{min-height:30px;padding:5px 9px}.academic-curriculum-table-view .academic-curriculum-table tr:last-child td{border-bottom:0}@media(max-width:760px){.academic-curriculum-view-toolbar{align-items:flex-start;flex-direction:column}.academic-curriculum-table-wrap{max-height:calc(100vh - 270px)}.academic-curriculum-table{min-width:900px}}</style>');
  document.head.insertAdjacentHTML('beforeend','<style id="academic-curriculum-table-refinement">.academic-curriculum-table{table-layout:fixed;min-width:1160px}.academic-list-col-session{width:10%}.academic-list-col-task{width:19%}.academic-list-col-kind{width:14%}.academic-list-col-content{width:27%}.academic-list-col-resource{width:11%}.academic-list-col-actions{width:19%}.academic-curriculum-table th,.academic-curriculum-table td{padding:10px 11px}.academic-list-session-cell{min-width:0}.academic-list-session-cell small{font-size:12px;line-height:1.35}.academic-list-session-title{margin-top:4px}.academic-list-session-title .academic-inline-title{display:flex;align-items:center;gap:3px}.academic-list-session-title .academic-inline-title>b{margin:0;color:#f4511e;font-size:12px;line-height:1.35}.academic-list-session-title .academic-inline-pen.btn{margin:0;padding:1px 3px;border:0;background:transparent;color:#71849b;font-size:12px;box-shadow:none}.academic-list-session-title .academic-inline-editor{display:flex;align-items:center;gap:3px}.academic-list-session-title input{width:100%;min-width:55px;padding:5px;border:1px solid #bbd5ed;border-radius:6px;font:inherit;font-size:12px}.academic-list-session-title .academic-inline-editor .btn{margin:0;padding:3px 6px}.academic-list-add{margin-top:10px}.academic-list-task-cell{min-width:0}.academic-list-task-title.btn{display:block;width:100%;max-width:none;margin:0;padding:2px 0;border:0;border-radius:0;background:transparent!important;box-shadow:none;color:#f4511e;font-size:13px;font-weight:800;line-height:1.4;text-align:left;white-space:normal}.academic-list-task-title.btn:hover{background:transparent!important;color:#d83b13;text-decoration:underline}.academic-list-task-title.btn:focus-visible{outline:2px solid #f8a17f;outline-offset:2px}.academic-list-kind{max-width:100%;white-space:normal;line-height:1.25;padding:7px 10px;font-size:16px;font-weight:800;background:#e8f2ff;color:#14539a}.academic-list-kind[data-kind="quizlet"],.academic-list-kind[data-kind="resource"]{background:#e9f3ff;color:#1459a5}.academic-list-kind[data-kind="folder"]{background:#f0ebff;color:#6941a5}.academic-list-kind[data-kind="personal"]{background:#e4f8f5;color:#087f72}.academic-list-kind[data-kind="ksmm"]{background:#eaf6e8;color:#3c7b35}.academic-list-kind[data-kind="slides"]{background:#fff3df;color:#a76508}.academic-list-kind[data-kind="speaking"],.academic-list-kind[data-kind="finalSpeaking"]{background:#f3eaff;color:#7443a6}.academic-list-kind[data-kind="wt1"],.academic-list-kind[data-kind="wt2"],.academic-list-kind[data-kind="writingPractice"],.academic-list-kind[data-kind="finalWriting"]{background:#fff0e8;color:#c84a18}.academic-list-content{min-width:0;max-width:none;overflow-wrap:anywhere;font-size:12px;line-height:1.5}.academic-list-resource{min-width:0;white-space:normal;font-size:12px}.academic-list-actions{min-width:0}.academic-list-action-stack{display:grid;justify-items:start;gap:7px}.academic-list-toggle-row{display:grid;grid-template-columns:repeat(2,max-content);justify-content:start;align-items:start;gap:5px 9px}.academic-list-toggle-row .commitment-control{display:flex;width:auto;min-width:0;align-items:center;justify-content:flex-start;gap:5px;margin:0;white-space:nowrap}.academic-list-toggle-row .commitment-control>span:first-child{font-size:12px}.academic-list-toggle-row .commitment-switch{flex:0 0 auto}.academic-list-actions .task-action-buttons{display:flex;justify-content:flex-start;gap:6px;flex-wrap:wrap;margin:0}.academic-list-actions .task-action-buttons .btn{margin:0;min-height:29px;padding:5px 9px}.academic-list-empty-row .academic-list-session-cell{vertical-align:top}.academic-list-empty-row .academic-list-session-title .academic-inline-title>b{color:#f4511e}</style>');
  document.head.insertAdjacentHTML('beforeend','<style id="academic-curriculum-table-finishing">.academic-list-session-edit{display:block;width:100%;margin:0;padding:0;background:transparent;color:#f4511e;font-size:12px;font-weight:800;line-height:1.4;text-align:left}.academic-list-session-edit:hover{color:#d83b13;text-decoration:underline}.academic-list-session-edit span{margin-left:3px;color:#8294a9;font-size:12px}.academic-list-session-edit:focus-visible{outline:2px solid #f8a17f;outline-offset:2px}.academic-list-session-title .academic-inline-title>b{color:#f4511e}.academic-list-session-title .academic-inline-editor input{min-width:0}.academic-list-actions .academic-list-toggle-row .commitment-control{gap:4px}.academic-list-actions .academic-list-toggle-row .commitment-control>span:first-child{font-size:12px;letter-spacing:-.02em}.academic-list-actions .academic-list-toggle-row .commitment-switch{transform:scale(.88);transform-origin:left center;margin-right:-4px}.academic-list-actions .task-action-buttons .btn{border-color:#d2dfed!important;background:#fff!important;box-shadow:none!important;color:#14539a!important}.academic-list-actions .task-action-buttons .btn:hover{background:#eff6ff!important}</style>');
  document.head.insertAdjacentHTML('beforeend','<style id="academic-curriculum-table-focus-refinement">.academic-list-session-cell{vertical-align:middle!important;text-align:center!important}.academic-list-session{font-size:20px!important;line-height:1.2;letter-spacing:-.02em;color:#e85d04!important}.academic-list-session-title,.academic-list-session-title .academic-list-session-edit,.academic-list-session-title .academic-inline-title,.academic-list-session-title .academic-inline-title>b{text-align:center!important}.academic-list-session-edit,.academic-list-session-title .academic-inline-title>b{color:#315a83!important;font-size:13px!important}.academic-list-session-title .academic-inline-title{justify-content:center}.academic-list-task-title.btn{color:#173b67!important;font-size:15px!important;font-weight:800;line-height:1.42}.academic-list-task-title.btn:hover{color:#0c5a9e!important}.academic-list-task-title.btn:focus-visible{outline-color:#8fb8df}.academic-row-menu{position:relative;display:flex;justify-content:center}.academic-row-menu>summary{display:grid;place-items:center;width:34px;height:34px;border:1px solid #d3e0ed;border-radius:10px;background:#fff;color:#244b77;font-size:23px;font-weight:800;line-height:1;cursor:pointer;list-style:none;user-select:none}.academic-row-menu>summary::-webkit-details-marker{display:none}.academic-row-menu>summary:hover,.academic-row-menu[open]>summary{border-color:#8eb6dc;background:#f2f7fd}.academic-row-menu__panel{position:absolute;z-index:8;top:calc(100% + 5px);right:0;display:grid;gap:10px;min-width:190px;padding:12px;border:1px solid #d3e0ed;border-radius:12px;background:#fff;box-shadow:0 10px 26px #193d671f}.academic-row-menu__panel .academic-list-toggle-row{display:grid;grid-template-columns:1fr;gap:7px;padding-bottom:9px;border-bottom:1px solid #e8eef5}.academic-row-menu__panel .academic-list-toggle-row .commitment-control{justify-content:space-between;width:100%;font-size:12px}.academic-row-menu__buttons{display:grid;gap:6px}.academic-row-menu__buttons .btn{justify-content:flex-start;width:100%;min-height:32px;padding:6px 9px;border-color:#d9e4ef!important;background:#fff!important;color:#214c79!important;box-shadow:none!important}.academic-row-menu__buttons .btn.danger-action{color:#b33e39!important}.academic-row-menu__buttons .btn:hover{background:#f3f7fc!important}@media(max-width:760px){.academic-list-session{font-size:18px!important}.academic-row-menu__panel{right:0}}</style>');
  document.head.insertAdjacentHTML('beforeend','<style id="academic-curriculum-actions-right-align">.academic-curriculum-table thead th:last-child{text-align:right!important;padding-right:18px!important}.academic-curriculum-table td.academic-list-actions{text-align:right!important;padding-right:18px!important}.academic-list-actions .academic-row-menu{justify-content:flex-end;margin-left:auto}.academic-row-menu>summary{margin-left:auto}</style>');
  document.head.insertAdjacentHTML('beforeend','<style id="academic-curriculum-session-divider">.academic-curriculum-table tbody tr.academic-session-start>th,.academic-curriculum-table tbody tr.academic-session-start>td{border-top:2px solid #8ba6c2!important}.academic-curriculum-table tbody tr.academic-session-start .academic-list-session-cell{border-top:2px solid #8ba6c2!important}</style>');
  document.head.insertAdjacentHTML('beforeend','<style id="academic-curriculum-commitment-highlight">.academic-curriculum-table tbody tr.academic-task-commitment>td{background:#fff5e9!important}.academic-curriculum-table tbody tr.academic-task-commitment:hover>td{background:#ffecda!important}.academic-curriculum-table tbody tr.academic-task-commitment>td.academic-list-task-cell{box-shadow:inset 4px 0 #f4a261;padding-left:14px}</style>');
  document.addEventListener('click',event=>{document.querySelectorAll('.academic-row-menu[open]').forEach(menu=>{if(!menu.contains(event.target))menu.open=false;});},true);
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="set-academic-curriculum-view"]');
    if(!trigger||app.state.route!=='curriculum-edit')return;
    event.preventDefault();event.stopImmediatePropagation();
    app.state.academicCurriculumView=trigger.dataset.view==='list'?'list':'notebook';
    app.render();
  },true);
  document.addEventListener('change',event=>{
    const input=event.target.closest('[data-choice-task-select]');
    if(!input||app.state.route!=='curriculum-edit')return;
    event.stopImmediatePropagation();
    const id=input.dataset.choiceTaskSelect,selected=new Set(app.state.academicChoiceSelection||[]);
    if(input.checked)selected.add(id);else selected.delete(id);
    app.state.academicChoiceSelection=[...selected];app.render();
  },true);
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action]');
    if(!trigger||app.state.route!=='curriculum-edit')return;
    const action=trigger.dataset.action;
    if(!['start-choice-group-selection','cancel-choice-group-selection','create-choice-group','open-dissolve-choice-group','apply-dissolve-choice-group'].includes(action))return;
    event.preventDefault();event.stopImmediatePropagation();
    const curriculum=app.currentCurriculum();
    if(action==='start-choice-group-selection'){
      app.state.academicChoiceSelectMode=true;app.state.academicChoiceSelection=[];app.render();return;
    }
    if(action==='cancel-choice-group-selection'){
      app.state.academicChoiceSelectMode=false;app.state.academicChoiceSelection=[];app.render();return;
    }
    if(action==='open-dissolve-choice-group'){
      const task=curriculum?.tasks?.find(item=>item.id===trigger.dataset.id),groupId=app.choiceGroupIdFor(task);
      const group=(curriculum?.tasks||[]).filter(item=>app.choiceGroupIdFor(item)===groupId);
      if(group.length<2)return;
      app.modal(`<h2>Tách nhóm lựa chọn?</h2><p>${app.escape(group.map(item=>item.title).join(' · '))} sẽ trở lại thành các bài riêng. Các bài nộp và feedback hiện có vẫn được giữ nguyên.</p><div class="modal-actions">${app.button('Giữ nhóm','close-modal','outline')}${app.button('Tách nhóm','apply-dissolve-choice-group','primary',`data-group-id="${app.escape(groupId)}"`)}</div>`);return;
    }
    if(!app.state.authenticated||!app.authBridge?.enabled){app.notify('Hãy đăng nhập Team học thuật để cập nhật nhóm lựa chọn.');return;}
    trigger.disabled=true;
    try{
      if(action==='create-choice-group'){
        const selected=(app.state.academicChoiceSelection||[]).map(id=>curriculum?.tasks?.find(task=>task.id===id)).filter(Boolean);
        if(selected.length<2)throw new Error('Chọn ít nhất hai task.');
        const first=selected[0];
        const compatible=selected.every(task=>Number(task.session)===Number(first.session)&&task.type===first.type&&task.taskKind===first.taskKind&&Boolean(task.requiresTeacherMarking)===Boolean(first.requiresTeacherMarking)&&!app.choiceGroupIdFor(task)&&!task.archived);
        if(!compatible)throw new Error('Chỉ gộp task cùng Buổi, cùng dạng bài và cùng hình thức chấm.');
        const kindLabel=app.taskKinds[first.taskKind||first.type]?.label||first.taskKind||first.type;
        const groupLabel=document.querySelector('#academic-choice-group-label')?.value.trim()||`Chọn 1 đề ${kindLabel}`;
        const groupId=globalThis.crypto?.randomUUID?.()||`choice-${Date.now()}-${Math.random().toString(36).slice(2,9)}`;
        for(const task of selected){
          const taskData={...(task.taskData||{}),choiceGroupId:groupId,choiceGroupLabel:groupLabel};
          await persistAcademicTaskData(task,taskData);
        }
        const rollout=await rolloutChoiceGroupChanges(selected,`Thiết lập nhóm học viên chọn 1: ${groupLabel}`);
        app.state.academicChoiceSelectMode=false;app.state.academicChoiceSelection=[];
        await app.refreshLiveDomain();app.render();
        app.notify(rollout.classCount?`Đã tạo nhóm ${selected.length} lựa chọn và cập nhật ${rollout.classCount} lớp đang học.`:`Đã tạo nhóm ${selected.length} lựa chọn trong giáo án. Chưa có lớp đang học nhận bản cập nhật.`);
        return;
      }
      const groupId=trigger.dataset.groupId,group=(curriculum?.tasks||[]).filter(task=>app.choiceGroupIdFor(task)===groupId);
      if(group.length<2)throw new Error('Không tìm thấy đủ task trong nhóm này.');
      for(const task of group){
        const taskData={...(task.taskData||{})};delete taskData.choiceGroupId;delete taskData.choiceGroupLabel;
        await persistAcademicTaskData(task,taskData);
      }
      const rollout=await rolloutChoiceGroupChanges(group,'Tách nhóm học viên chọn 1 khỏi các task.');
      document.querySelector('#modal-root').innerHTML='';await app.refreshLiveDomain();app.render();
      app.notify(rollout.classCount?`Đã tách nhóm và cập nhật ${rollout.classCount} lớp đang học.`:'Đã tách nhóm trong giáo án.');
    }catch(error){app.notify(error instanceof Error?error.message:'Không thể cập nhật nhóm lựa chọn.');}
    finally{trigger.disabled=false;}
  },true);
  document.head.insertAdjacentHTML('beforeend','<style id="academic-choice-groups">.academic-choice-toolbar-wrap{display:flex;align-items:center;justify-content:flex-end}.academic-choice-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;border:1px solid #d8e6f4;border-radius:12px;background:#f4f8fd}.academic-choice-toolbar>div{display:grid;gap:2px;margin-right:auto;color:#24476d;font-size:12px}.academic-choice-toolbar>div small{color:#6d829a}.academic-choice-toolbar label{display:grid;gap:3px;color:#647c96;font-size:12px}.academic-choice-toolbar input{min-width:170px;padding:7px 9px;border:1px solid #d1dfec;border-radius:8px;font:inherit}.academic-choice-select{display:inline-flex;align-items:center;gap:4px;margin-right:8px;color:#56708d;font-size:12px;white-space:nowrap}.academic-choice-select input{accent-color:#155bb0}.academic-choice-select.is-locked{opacity:.45}.academic-choice-group-badge{display:inline-flex;margin:0 6px 3px 0;padding:3px 8px;border-radius:999px;background:#fff2df;color:#a65b10;font-size:12px;font-weight:800;vertical-align:middle}.academic-task-row.has-choice-group{border-left:3px solid #f3a64a}.academic-list-task-cell .academic-choice-select{display:inline-flex}.academic-row-menu__buttons .btn.danger-action{color:#b33e39!important}@media(max-width:760px){.academic-choice-toolbar{align-items:stretch}.academic-choice-toolbar>div{width:100%}.academic-choice-toolbar label{width:100%}.academic-choice-toolbar input{width:100%}}</style>');
}

export function installCurriculumReload(scope) {
  app = scope;
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action="reload-academic-curriculum"]');
    if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(!app.state.authenticated||!app.authBridge?.enabled){app.notify('Hãy đăng nhập Team học thuật để tải dữ liệu giáo án.');return;}
    trigger.disabled=true;
    try{await app.refreshLiveDomain();app.render();if(!app.currentCurriculum())app.notify('Chưa tìm thấy giáo án trong dữ liệu IPU.');}
    catch(error){app.notify(error instanceof Error?error.message:'Không thể tải dữ liệu giáo án.');}
    finally{trigger.disabled=false;}
  },true);
}

export function installRevisionManagerAndJump(scope) {
  app = scope;
  openRevisionManager = curriculumId => {
    const curriculum = app.database.curricula?.[curriculumId];
    if (!curriculum) return;
    const revisions = (app.database.curriculumRevisions || [])
      .filter(item => item.curriculumId === curriculumId)
      .sort((left,right) => String(right.createdAt || '').localeCompare(String(left.createdAt || '')));
    const usage = revisionId => app.database.classes.filter(item => item.revisionId === revisionId);
    app.modal(`<div class="revision-manager"><div class="revision-manager-head"><div><p class="eyebrow">QUẢN LÝ VERSION</p><h2>${app.escape(curriculum.name)}</h2><p>Mã giáo án: <b>${app.escape(curriculumId)}</b>. Phát hành Version luôn thực hiện tại màn hình “Phát hành / Save As”; Version lớp đang dùng chỉ có thể lưu trữ, không xóa vĩnh viễn.</p></div>${app.button('Đóng','close-modal','outline')}</div><div class="revision-list">${revisions.length ? revisions.map(revision => { const classes=usage(revision.id); const isDefault=revision.status==='published'; return `<article class="revision-row ${revision.status}"><div><div class="revision-row-title"><b>Version ${app.escape(revision.label)}</b><span class="revision-status ${app.escape(revision.status)}">${isDefault?'Đang phát hành cho lớp mới':revision.status==='draft'?'Bản nháp':'Đã lưu trữ'}</span></div><small>${app.escape(revision.note || 'Chưa có ghi chú thay đổi')} · ${app.date(revision.createdAt)}</small><em>${classes.length ? `${classes.length} lớp đang dùng: ${app.escape(classes.map(item=>item.name).join(', '))}` : 'Chưa có lớp sử dụng Version này'}</em></div><div class="revision-actions">${revision.status!=='archived'&&!isDefault ? app.button('Đặt làm mặc định','set-default-curriculum-revision','outline',`data-revision-id="${revision.id}" data-curriculum-id="${curriculumId}"`) : ''}${revision.status!=='archived'&&!isDefault ? (classes.length ? `<span class="revision-in-use" title="Còn lớp đang dùng Version này"><i class=ic-lock></i> Đang dùng</span>` : app.button('Lưu trữ','archive-curriculum-revision','outline',`data-revision-id="${revision.id}" data-curriculum-id="${curriculumId}"`)) : ''}${app.button('<i class=ic-trash></i>','request-delete-curriculum-revision','outline icon-button danger-action',`data-revision-id="${revision.id}" data-curriculum-id="${curriculumId}" title="Xóa Version" aria-label="Xóa Version"`)}</div></article>`; }).join('') : '<p class="muted">Giáo án chưa có Version để quản lý.</p>'}</div><hr><div class="revision-manager-curriculum"><div><b>Trạng thái giáo án</b><small>${curriculum.active === false ? 'Đang lưu trữ — không chọn được cho lớp mới.' : 'Đang hoạt động — có thể chọn cho lớp mới.'}</small></div>${curriculum.active === false ? app.button('Khôi phục giáo án','restore-curriculum','outline',`data-curriculum-id="${curriculumId}"`) : app.button('Lưu trữ giáo án','archive-curriculum','outline',`data-curriculum-id="${curriculumId}"`)}${app.button('Xóa giáo án','confirm-delete-curriculum','outline',`data-curriculum-id="${curriculumId}"`)}</div></div>`);
  };
  document.addEventListener('click', async event => {
    const trigger = event.target.closest('[data-action]');
    if (!trigger || !['open-revision-manager','archive-curriculum-revision','set-default-curriculum-revision','request-delete-curriculum-revision','confirm-delete-curriculum-revision','archive-curriculum','restore-curriculum','request-delete-curriculum','confirm-delete-curriculum','open-class-curriculum-assignment','save-class-curriculum-assignment'].includes(trigger.dataset.action)) return;
    event.preventDefault(); event.stopImmediatePropagation();
    const action = trigger.dataset.action;
    if (!app.state.authenticated || !app.authBridge?.enabled) { app.notify('Hãy đăng nhập Team học thuật để cập nhật giáo án trên IPU.'); return; }
    if (action === 'open-revision-manager') { openRevisionManager(trigger.dataset.curriculumId || app.currentCurriculum()?.id); return; }
    if (action === 'archive-curriculum-revision') {
      const used=app.database.classes.filter(item=>item.revisionId===trigger.dataset.revisionId);
      try { await app.authBridge.setCurriculumRevisionStatus({ revisionId:trigger.dataset.revisionId, status:'archived' }); await app.refreshLiveDomain(); openRevisionManager(trigger.dataset.curriculumId); app.notify(used.length ? `Đã lưu trữ revision. ${used.length} lớp đang dùng vẫn giữ nguyên nội dung lịch sử.` : 'Đã lưu trữ revision.'); } catch(error) { app.notify(error.message); } return;
    }
    if (action === 'set-default-curriculum-revision') {
      const curriculumId=trigger.dataset.curriculumId, revisionId=trigger.dataset.revisionId;
      try {
        const revisions=(app.database.curriculumRevisions||[]).filter(item=>item.curriculumId===curriculumId&&item.status==='published'&&item.id!==revisionId);
        for (const item of revisions) await app.authBridge.setCurriculumRevisionStatus({revisionId:item.id,status:'archived'});
        await app.authBridge.setCurriculumRevisionStatus({revisionId,status:'published'});
        await app.refreshLiveDomain(); if(trigger.closest('.academic-version-bar')){app.render();}else{openRevisionManager(curriculumId);} app.notify('Đã đặt Version này làm mặc định cho các lớp tạo sau.');
      } catch(error) { app.notify(error.message); } return;
    }
    if (action === 'request-delete-curriculum-revision') {
      const used=app.database.classes.filter(item=>item.revisionId===trigger.dataset.revisionId);
      if (used.length) { app.notify(`Version này đang được ${used.length} lớp sử dụng. Hãy chọn “Lưu trữ” để giữ lịch sử lớp.`); return; }
      app.modal(`<h2>Xóa Version?</h2><p>Version này chưa được lớp nào sử dụng. Toàn bộ Buổi và task của Version sẽ bị xóa vĩnh viễn.</p><div class="modal-actions">${app.button('Hủy','close-modal','outline')}${app.button('Xóa Version','confirm-delete-curriculum-revision','primary',`data-revision-id="${trigger.dataset.revisionId}" data-curriculum-id="${trigger.dataset.curriculumId}"`)}</div>`); return;
    }
    if (action === 'confirm-delete-curriculum-revision') {
      try { await app.authBridge.deleteCurriculumRevision({revisionId:trigger.dataset.revisionId}); document.querySelector('#modal-root').innerHTML=''; await app.refreshLiveDomain(); openRevisionManager(trigger.dataset.curriculumId); app.notify('Đã xóa revision chưa từng được dùng.'); } catch(error) { app.notify(error.message); } return;
    }
    if (action === 'archive-curriculum' || action === 'restore-curriculum') {
      try { await app.authBridge.setCurriculumActive({curriculumId:trigger.dataset.curriculumId,active:action==='restore-curriculum'}); await app.refreshLiveDomain(); openRevisionManager(trigger.dataset.curriculumId); app.notify(action==='restore-curriculum'?'Đã khôi phục giáo án.':'Đã lưu trữ giáo án; lịch sử lớp vẫn được giữ.'); } catch(error) { app.notify(error.message); } return;
    }
    if (action === 'request-delete-curriculum') {
      const curriculumId=trigger.dataset.curriculumId;
      const used=app.database.classes.filter(item=>item.curriculumId===curriculumId);
      if(used.length){app.notify(`Giáo án này đã có ${used.length} lớp sử dụng. Bạn chỉ có thể lưu trữ để giữ lịch sử.`);return;}
      app.modal(`<h2>Xóa giáo án?</h2><p>Giáo án chưa có lớp nào sử dụng sẽ bị xóa cùng toàn bộ revision, Buổi và task.</p><div class="modal-actions">${app.button('Hủy','close-modal','outline')}${app.button('Xóa giáo án','confirm-delete-curriculum','primary',`data-curriculum-id="${trigger.dataset.curriculumId}"`)}</div>`);return;
    }
    if(action==='confirm-delete-curriculum'){
      const curriculumId=trigger.dataset.curriculumId,used=app.database.classes.filter(item=>item.curriculumId===curriculumId);
      if(used.length){app.notify(`Giáo án này đã có ${used.length} lớp sử dụng. Bạn chỉ có thể lưu trữ để giữ lịch sử.`);return;}
      try { await app.authBridge.deleteCurriculum({curriculumId:trigger.dataset.curriculumId});document.querySelector('#modal-root').innerHTML='';await app.refreshLiveDomain();app.go('curricula');app.notify('Đã xóa giáo án chưa từng được dùng.'); }catch(error){app.notify(error.message);}return;
    }
    if(action==='open-class-curriculum-assignment'){
      const record=app.database.classes.find(item=>item.id===trigger.dataset.classId); if(!record)return;
      const available=Object.values(app.database.curricula).filter(item=>item.active!==false);
      const options=available.map(item=>`<option value="${app.escape(item.id)}" ${item.id===record.curriculumId?'selected':''}>${app.escape(item.name)} · ${app.escape(item.id)}</option>`).join('');
      app.modal(`<h2>Đổi giáo án của lớp</h2><p><b>${app.escape(record.name)}</b> hiện đang dùng <b>${app.escape(app.database.curricula[record.curriculumId]?.name||record.curriculumId)}</b> · ${app.escape(app.revisionLabelForClass(record))}.</p><label>Giáo án<select id="class-curriculum-select">${options}</select></label><label>Revision<select id="class-revision-select"></select></label><label>Ghi chú cập nhật<input id="class-curriculum-note" placeholder="Ví dụ: Chuyển sang revision cập nhật đề Buổi 12"></label><p class="muted">Lớp giữ nguyên mã lớp, học viên và lịch sử nộp bài. Task gốc sẽ được đồng bộ theo revision mới; task Giáo viên giao riêng không bị ảnh hưởng.</p><div class="modal-actions">${app.button('Lưu thay đổi','save-class-curriculum-assignment','primary',`data-class-id="${record.id}"`)}${app.button('Hủy','close-modal','outline')}</div>`);
      const fill=()=>{const id=document.querySelector('#class-curriculum-select')?.value; const revisions=(app.database.curriculumRevisions||[]).filter(item=>item.curriculumId===id&&item.status!=='archived'); const select=document.querySelector('#class-revision-select');if(select)select.innerHTML=revisions.map(item=>`<option value="${item.id}" ${item.status==='published'?'selected':''}>${app.escape(item.label)}${item.status==='published'?' · Mặc định':''}</option>`).join('')||'<option value="">Chưa có revision có thể áp dụng</option>';};
      fill();document.querySelector('#class-curriculum-select')?.addEventListener('change',fill);return;
    }
    if(action==='save-class-curriculum-assignment'){
      const curriculumId=document.querySelector('#class-curriculum-select')?.value, revisionId=document.querySelector('#class-revision-select')?.value, note=document.querySelector('#class-curriculum-note')?.value.trim()||'Đổi giáo án lớp';
      if(!curriculumId||!revisionId){app.notify('Giáo án này chưa có revision có thể áp dụng.');return;}
      try { trigger.disabled=true;await app.authBridge.assignCurriculumRevisionToClass({classId:trigger.dataset.classId,curriculumId,revisionId,note});document.querySelector('#modal-root').innerHTML='';await app.refreshLiveDomain();app.render();app.notify('Đã cập nhật giáo án và revision cho lớp.'); }catch(error){app.notify(error.message);}finally{trigger.disabled=false;}return;
    }
  },true);
  jumpToAcademicCurriculumSession = input => {
    const session=Number(input?.value),browser=input?.closest('.academic-curriculum-browser'),picker=browser?.querySelector('.academic-curriculum-picker');
    const target=[...(picker?.querySelectorAll('[data-action="select-academic-curriculum-session"]')||[])].find(button=>Number(button.dataset.session)===session);
    if(!Number.isInteger(session)||session<1){app.notify('Nhập số Buổi hợp lệ.');return;}
    if(!target){app.notify(`Buổi ${session} không có trong giáo trình này.`);return;}
    app.state.academicCurriculumPickerScroll=picker?.scrollTop||0;
    app.state.academicSelectedSession=session;
    app.render();
    requestAnimationFrame(()=>{
      const next=[...document.querySelectorAll('.academic-curriculum-picker [data-action="select-academic-curriculum-session"]')].find(button=>Number(button.dataset.session)===session);
      next?.scrollIntoView({block:'center',behavior:'smooth'});
      next?.focus({preventScroll:true});
    });
  };
  document.addEventListener('keydown',event=>{
    const input=event.target.closest?.('[data-academic-curriculum-jump]');
    if(!input||event.key!=='Enter')return;
    event.preventDefault();jumpToAcademicCurriculumSession(input);
  },true);
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="jump-to-academic-curriculum-session"]');
    if(!trigger)return;
    event.stopImmediatePropagation();
    jumpToAcademicCurriculumSession(trigger.closest('.academic-curriculum-sidebar')?.querySelector('[data-academic-curriculum-jump]'));
  },true);
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="select-academic-curriculum-session"]');
    if(!trigger||app.state.route!=='curriculum-edit')return;
    event.preventDefault();event.stopImmediatePropagation();
    const picker=trigger.closest('.academic-curriculum-browser')?.querySelector('.academic-curriculum-picker');
    app.state.academicCurriculumPickerScroll=picker?.scrollTop||0;
    app.state.academicSelectedSession=Number(trigger.dataset.session);
    app.render();
    requestAnimationFrame(()=>{const next=document.querySelector('.academic-curriculum-picker');if(next)next.scrollTop=app.state.academicCurriculumPickerScroll||0;});
  },true);
}
