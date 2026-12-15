import { ownSubmissionStatus, taskStatus, groupCommitmentUnits, commitmentUnitStatus, choiceGroupIdOf, awaitingRegrade } from './submission-status.js?v=2';
import { ensureGoogleDocShared } from './google-docs-access.js?v=1';
const now = new Date('2026-07-28T09:00:00+07:00');
const roleMeta = {
  student: { label: 'Học viên', name: 'Minh Anh', initials: 'MA', home: 'dashboard', nav: [['dashboard','Trang chủ','home'],['course','Sổ tay học tập','book'],['results','Kết quả','comment'],['certificate','Chứng chỉ','award'],['profile','Hồ sơ','user']] },
  teacher: { label: 'Giáo viên', name: 'Thầy Trí', initials: 'TT', home: 'queue', nav: [['queue','Trang chủ GV','home'],['teacher-marking','Chấm bài','pen'],['classes','Lớp của tôi','school'],['teacher-documents','Tài liệu của tôi','folder'],['students','Học viên','users'],['leave','Nghỉ phép','calendar']] },
  academic: { label: 'Team học thuật', name: 'Thuỳ Dương', initials: 'TD', home: 'curricula', nav: [['curricula','Giáo án','folder'],['academic-classes','Các lớp đang học','school'],['academic-progress','Thống kê','chart'],['resources','Tài liệu','book']] },
  advisor: { label: 'Tư vấn viên', name: 'Mai Phương', initials: 'MP', home: 'advisor-dashboard', nav: [['advisor-dashboard','Tổng quan','home'],['advisor-crm','CRM học viên','briefcase'],['advisor-classes','Quản lý lớp','school'],['advisor-certificate-templates','Template chứng chỉ','award'],['advisor-calendar','Cập nhật ngày nghỉ','calendar']] },
  superintendent: { label: 'Tổng tài', name: 'Quản trị IPU', initials: 'QT', home: 'executive-staff', nav: [['executive-staff','Nhân viên','users']] },
};
const navIcon = name => { const paths={home:'M3 10.5 12 3l9 7.5V21H4v-10.5ZM9 21v-6h6v6',book:'M4 5.5c3-1.2 5.7-.9 8 1v13c-2.3-1.9-5-2.2-8-1V5.5Zm16 0c-3-1.2-5.7-.9-8 1v13c2.3-1.9 5-2.2 8-1V5.5Z',comment:'M4 5h16v12H9l-5 4V5Z',award:'m12 3 2.2 4.4 4.8.7-3.5 3.4.8 4.8-4.3-2.3-4.3 2.3.8-4.8-3.5-3.4 4.8-.7L12 3ZM8 15l-1 6 5-2 5 2-1-6',user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c.8-4 3.5-6 8-6s7.2 2 8 6',pen:'m5 19 1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L9 18l-4 1Z',school:'M3 9 12 4l9 5-9 5-9-5Zm4 3v5c2.8 2 7.2 2 10 0v-5M21 9v6',folder:'M3 7h7l2 2h9v10.5H3V7Z',users:'M16 20c0-3-1.8-5-4-5s-4 2-4 5M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm5-5a3 3 0 0 1 0 6m3 8c0-2.5-1-4-3-4.8',calendar:'M5 5h14v15H5V5Zm0 5h14M8 3v4m8-4v4',chart:'M5 20V11m7 9V5m7 15v-7',briefcase:'M4 8h16v12H4V8Zm5 0V5h6v3m-11 5h16',import:'M12 3v12m-4-4 4 4 4-4M4 19v2h16v-2'};return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]||paths.home}"/></svg>`; };
Object.values(roleMeta).forEach(meta=>{meta.nav=meta.nav.map(([route,label,icon])=>[route,label,navIcon(icon)]);});
const skill = { wt1:{label:'Writing Task 1', short:'WT1', icon:'<i class=ic-doc></i>', color:'orange', min:150}, wt2:{label:'Writing Task 2',short:'WT2', icon:'<i class=ic-doc></i>',color:'green',min:250}, writing:{label:'Writing luyện tập',short:'Writing',icon:'<i class=ic-doc></i>',color:'orange',min:120}, speaking:{label:'Speaking',short:'Speaking',icon:'<i class=ic-mic></i>',color:'blue'}, quizlet:{label:'Từ vựng Quizlet',short:'Quizlet',icon:'<i class=ic-grid></i>',color:'green'}, resource:{label:'Tài liệu tự học',short:'Tài liệu',icon:'<i class=ic-book></i>',color:'blue',min:0}, rl:{label:'Reading – Listening',short:'RL',icon:'<i class=ic-columns></i>',color:'blue',min:0} };
const criteria = { wt1:['Task Achievement','Coherence & Cohesion','Lexical Resource','Grammar Range & Accuracy'], wt2:['Task Response','Coherence & Cohesion','Lexical Resource','Grammar Range & Accuracy'], writing:['Task Response','Coherence & Cohesion','Lexical Resource','Grammar Range & Accuracy'], speaking:['Fluency & Coherence','Lexical Resource','Grammatical Range & Accuracy','Pronunciation'] };
const drive = id => `https://drive.google.com/file/d/${id}/preview`;
const seedTasks = [
  {id:'s1-folder',session:1,type:'speaking',title:'Tạo folder keep track BTVN trên Google Docs',deadline:'2026-07-10T23:59:00+07:00',instructions:'Tạo một folder Google Docs để lưu và theo dõi bài tập về nhà.',status:'marked'},
  {id:'s2-portrait',session:2,type:'speaking',title:'Personal Portrait: soạn 10 câu đầu',deadline:'2026-07-14T23:59:00+07:00',instructions:'Soạn 10 câu giới thiệu bản thân và luyện nói.',status:'marked'},
  {id:'s3-portrait',session:3,type:'speaking',title:'Hoàn thành Personal Portrait: 10 câu sau',deadline:'2026-07-18T23:59:00+07:00',instructions:'Hoàn thiện 10 câu còn lại trong Personal Portrait.',status:'submitted'},
  {id:'s3-quizlet',session:3,type:'speaking',title:'Quizlet: Work',deadline:'2026-07-18T23:59:00+07:00',instructions:'Học và ôn tập từ vựng chủ đề Work.',resource:{label:'Mở Quizlet Work',url:'https://quizlet.com/vn/897871637/study-work-flash-cards/?i=523vfq&x=1jqt'},status:'submitted'},
  {id:'s4-video1',session:4,type:'speaking',title:'Quay video với các câu hỏi · Video 1',deadline:'2026-07-21T23:59:00+07:00',instructions:'Quay video trả lời câu hỏi, đăng YouTube ở chế độ Unlisted.',video:drive('1qt2ECQ3Hlj-Menpjskvoge1c0H25BFHh'),status:'missing'},
  {id:'s4-video2',session:4,type:'speaking',title:'Quay video với các câu hỏi · Video 2',deadline:'2026-07-21T23:59:00+07:00',instructions:'Quay video trả lời câu hỏi, đăng YouTube ở chế độ Unlisted.',video:drive('1m2M5duX93r2-JC0gfpPyiNKKmpDkJm5'),status:'missing'},
  {id:'s5-video3',session:5,type:'speaking',title:'Quay video với các câu hỏi · Video 3',deadline:'2026-07-24T23:59:00+07:00',instructions:'Quay video trả lời câu hỏi, đăng YouTube ở chế độ Unlisted.',video:drive('19Kya2C-BKAGQsQuzU0ieqAcvFPnRwN1X'),status:'late_available'},
  {id:'s6-review',session:6,type:'speaking',title:'Ôn tập các câu hỏi đã thực hành trong lớp',deadline:'2026-07-26T23:59:00+07:00',instructions:'Soạn lại và ôn tập các câu hỏi đã thực hành.',status:'submitted'},
  {id:'s7-video4',session:7,type:'speaking',title:'Quay video với các câu hỏi · Video 4',deadline:'2026-07-30T23:59:00+07:00',instructions:'Quay video trả lời các câu hỏi trong video nguồn.',video:drive('1oANY6FSfUI0_TpH9h1A2-kdFb2tK1riT'),status:'missing'},
  {id:'s8-speaking',session:8,type:'speaking',title:'Speaking Part 1 · Câu trả lời mở rộng',deadline:'2026-08-01T23:59:00+07:00',instructions:'Luyện trả lời bằng ví dụ và lý do cụ thể.',status:'missing'},
  {id:'s9-speaking',session:9,type:'speaking',title:'Speaking Part 1 · Topic practice',deadline:'2026-08-04T23:59:00+07:00',instructions:'Ghi âm hoặc quay video luyện các topic đã học.',status:'missing'},
  {id:'s10-speaking',session:10,type:'speaking',title:'Speaking Part 2 · Storytelling',deadline:'2026-08-06T23:59:00+07:00',instructions:'Chuẩn bị một câu trả lời Speaking Part 2 hoàn chỉnh.',status:'missing'},
  {id:'s11-speaking',session:11,type:'speaking',title:'Speaking Part 2 · Từ vựng và phát âm',deadline:'2026-08-08T23:59:00+07:00',instructions:'Nộp video luyện nói với cụm từ đã học.',status:'missing'},
  {id:'wt1-city',session:13,type:'wt1',title:'Bar chart: Transport in a city',deadline:'2026-07-28T23:59:00+07:00',instructions:'The chart below shows the percentage of people who used different forms of transport in a city between 2000 and 2020.',hints:'Chọn 2–3 đặc điểm nổi bật nhất trước khi viết Overview.',vocab:['accounted for','experienced a gradual rise','remained stable'],status:'draft'},
  {id:'wt2-tech',session:12,type:'wt2',title:'Technology and education',deadline:'2026-07-25T23:59:00+07:00',instructions:'Some people believe technology has made education more effective. To what extent do you agree or disagree?',status:'marked'},
];
// Source: Write Speak 6.0 workbook. These records complete the 42-session course; detailed links remain editable by Academic Team.
const writeSpeak60Tasks = [
  [14,'speaking','Luyện tập Part 2'],[15,'speaking','Speaking Part 2 (Heavy linking)'],[16,'speaking','Ôn tập Speaking Part 1 và 2'],[17,'speaking','Speaking Part 3: Dạng Types of'],[18,'speaking','Speaking Part 3: Dạng Advantage / Disadvantage'],[19,'speaking','Ôn tập Speaking Part 3'],[20,'speaking','Ôn tập Speaking'],[21,'speaking','Ôn tập Speaking (tiếp tục)'],[22,'wt1','Writing căn bản 1'],[23,'wt1','Writing căn bản 2'],[24,'wt1','Writing Task 1 bài 1A'],[25,'wt1','Writing Task 1 bài 1A - Mở rộng'],[26,'wt1','Writing Task 1 bài 1A - Mở rộng (tiếp tục)'],[27,'wt1','Writing Task 1 Biểu đồ phối trộn'],[28,'wt1','Writing căn bản 3'],[29,'wt1','Writing Task 1 Dạng lưu đồ và chu kì'],[30,'wt1','Writing Task 1 Dạng bản đồ'],[31,'wt1','Luyện tập Task 1'],[32,'wt1','Luyện tập Task 1 (tiếp tục)'],[33,'wt2','Writing căn bản 4'],[34,'wt2','Writing căn bản 5'],[35,'wt2','Writing Task 2 - Double question'],[36,'wt2','Writing Task 2 - Agree / Disagree'],[37,'wt2','Writing Task 2 - Advantage / Disadvantage'],[38,'wt2','Writing Task 2 - Discuss both views'],[39,'wt2','Ôn tập Task 2'],[40,'wt2','Ôn tập tổng hợp'],[41,'wt2','Thi cuối khoá Writing'],[42,'speaking','Thi cuối khoá Speaking']
].map(([session,type,title])=>({id:`ws60-${session}`,session,type,title,deadline:'2026-12-31T23:59:00+07:00',instructions:type==='speaking'?'Nộp video YouTube ở chế độ Unlisted.':'Hoàn thành bài tập theo hướng dẫn của giáo viên.',status:'missing',exam:session===41}));
const readingListeningTasks = [
  {id:'rl-mid-course',session:21,type:'rl',title:'Làm đề Reading – Listening giữa khóa',instructions:'Hoàn thành một đề Reading – Listening theo lộ trình cá nhân.',status:'missing',pathwayOnly:true},
  {id:'rl-final',session:40,type:'rl',title:'Làm đề Reading – Listening cuối khóa',instructions:'Hoàn thành đề Reading – Listening cuối khóa.',status:'missing',pathwayOnly:true}
];
const examPapers = {
  '01': {title:'Mã đề 01 · Urban transport', prompt:'The chart below shows changes in the use of transport in a city between 2000 and 2020.'},
  '02': {title:'Mã đề 02 · Household spending', prompt:'The chart below compares household expenditure in a country in 2000 and 2020.'},
  '03': {title:'Mã đề 03 · International students', prompt:'The chart below shows the number of international students in three countries.'}
};
const sessionNames = {
  1:'Orientation',2:'Personal Portrait buổi 1',3:'Personal Portrait buổi 2',4:'Speaking Part 1: Dạng Like / Dislike',5:'Speaking Part 1: Dạng WH-question',6:'Ôn tập Like / Dislike và WH-question',7:'Speaking Part 1: Dạng Would',8:'Speaking Part 1: Dạng Tell me about',9:'Speaking Part 1: Dạng Yes / No',10:'Ôn tập Would, Tell me about, Yes / No',11:'Ôn tập Speaking Part 1',12:'Speaking Part 2',13:'Speaking Part 2 (mô hình STAR)',14:'Luyện tập Part 2',15:'Speaking Part 2 (Heavy linking)',16:'Ôn tập Speaking Part 1 và 2',17:'Speaking Part 3: Dạng Types of',18:'Speaking Part 3: Dạng Advantage / Disadvantage',19:'Ôn tập Speaking Part 3',20:'Ôn tập Speaking',21:'Ôn tập Speaking (tiếp tục)',22:'Writing căn bản 1',23:'Writing căn bản 2',24:'Writing Task 1 bài 1A',25:'Writing Task 1 bài 1A - Mở rộng',26:'Writing Task 1 bài 1A - Mở rộng (tiếp tục)',27:'Writing Task 1 Biểu đồ phối trộn',28:'Writing căn bản 3',29:'Writing Task 1 Dạng lưu đồ tẻ nhanh và chu kì',30:'Writing Task 1 Dạng bản đồ và bản đồ thay đổi diện tích',31:'Luyện tập Task 1',32:'Luyện tập Task 1 (tiếp tục)',33:'Writing căn bản 4',34:'Writing căn bản 5',35:'Writing Task 2 - Double question',36:'Writing Task 2 - Agree / Disagree',37:'Writing Task 2 - Advantage / Disadvantage',38:'Writing Task 2 - Discuss both view',39:'Ôn tập Task 2',40:'Ôn tập tổng hợp',41:'Thi Writing',42:'Thi Speaking'
};
// Exact task rows imported from the Write Speak 6.0 workbook.
const workbookTasks = [
  {id:"ws-1-1",session:1,type:"speaking",title:"Tạo folder keep track BTVN trên Google Docs",instructions:"Tạo folder keep track BTVN trên Google Docs",status:"missing"},
  {id:"ws-2-2",session:2,type:"speaking",title:"Tạo Personal Portrait trên Google Docs (soạn 10 câu đầu - học để bữa sau trả bài)",instructions:"Tạo Personal Portrait trên Google Docs (soạn 10 câu đầu - học để bữa sau trả bài)",status:"missing"},
  {id:"ws-3-3",session:3,type:"speaking",title:"Hoàn thành Personal Portrait (soạn tiếp 10 câu sau - học để bữa sau trả bài)",instructions:"Hoàn thành Personal Portrait (soạn tiếp 10 câu sau - học để bữa sau trả bài)",status:"missing"},
  {id:"ws-3-4",session:3,type:"quizlet",title:"Học Quizlet từ vựng chủ đề",instructions:"Học Quizlet từ vựng chủ đề https://quizlet.com/vn/897871637/study-work-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/897871637/study-work-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-4-5",session:4,type:"speaking",title:"Hoàn thành BT Khắc Sâu mãi mãi",instructions:"Hoàn thành BT Khắc Sâu mãi mãi",status:"missing"},
  {id:"s4-video1",session:4,type:"speaking",title:"Quay video với các câu hỏi",instructions:"Quay video với các câu hỏi https://drive.google.com/file/d/1qt2ECQ3Hlj-Menpjskvoge1c0H25BFHh/view?usp=drive_link",status:"missing",video:drive('1qt2ECQ3Hlj-Menpjskvoge1c0H25BFHh')},
  {id:"s4-video2",session:4,type:"speaking",title:"Quay video với các câu hỏi",instructions:"Quay video với các câu hỏi https://drive.google.com/file/d/1m2M5duX93r2-JC0gfpPyiNKKmpDkJmP5/view?usp=sharing",status:"missing",video:drive('1m2M5duX93r2-JC0gfpPyiNKKmpDkJmP5')},
  {id:"ws-4-8",session:4,type:"quizlet",title:"Học Quizlet từ vựng chủ đề",instructions:"Học Quizlet từ vựng chủ đề https://quizlet.com/vn/897877464/leisure-clothes-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/897877464/leisure-clothes-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-5-9",session:5,type:"speaking",title:"Hoàn thành BT Khắc Sâu mãi mãi",instructions:"Hoàn thành BT Khắc Sâu mãi mãi",status:"missing"},
  {id:"ws-5-10",session:5,type:"speaking",title:"Quay video với các câu hỏi",instructions:"Quay video với các câu hỏi https://drive.google.com/file/d/19Kya2C-BKAGQsQuzU0ieqAcvFPnRwN1X/view?usp=drive_link",status:"missing",video:drive('19Kya2C-BKAGQsQuzU0ieqAcvFPnRwN1X')},
  {id:"ws-6-11",session:6,type:"speaking",title:"Soạn lại và ôn tập lại với các câu hỏi đã được thực hành trong lớp",instructions:"Soạn lại và ôn tập lại với các câu hỏi đã được thực hành trong lớp",status:"missing"},
  {id:"ws-6-12",session:6,type:"speaking",title:"Quay video với các câu hỏi",instructions:"Quay video với các câu hỏi https://quizlet.com/vn/897881492/cookingfood-friends-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/897881492/cookingfood-friends-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-7-13",session:7,type:"speaking",title:"Hoàn thành BT Khắc Sâu mãi mãi",instructions:"Hoàn thành BT Khắc Sâu mãi mãi",status:"missing"},
  {id:"s7-video4",session:7,type:"speaking",title:"Quay video với AI chủ đề: - Would - Food",instructions:"Quay video với AI chủ đề: - Would - Food: https://drive.google.com/file/d/1oANY6FSfUI0_TpH9h1A2-kdFb2tK1riT/view?usp=drive_link",status:"missing",video:drive('1oANY6FSfUI0_TpH9h1A2-kdFb2tK1riT')},
  {id:"ws-7-15",session:7,type:"quizlet",title:"Học Quizlet từ vựng chủ đề",instructions:"Học Quizlet từ vựng chủ đề https://quizlet.com/vn/897885103/hometown-routine-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/897885103/hometown-routine-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-8-16",session:8,type:"speaking",title:"Hoàn thành BT Khắc Sâu mãi mãi",instructions:"Hoàn thành BT Khắc Sâu mãi mãi",status:"missing"},
  {id:"ws-8-17",session:8,type:"speaking",title:"Quay video với AI chủ đề: - Tell me about - Hometown",instructions:"Quay video với AI chủ đề: - Tell me about - Hometown: https://drive.google.com/file/d/1hLkyamRwT9ktx5ooYuYuH7maOPnNJF_o/view?usp=drive_link",status:"missing",video:drive('1hLkyamRwT9ktx5ooYuYuH7maOPnNJF_o')},
  {id:"ws-8-18",session:8,type:"quizlet",title:"Quizlet Entertainment & Computer",instructions:"Quizlet Entertainment & Computer: https://quizlet.com/vn/897887808/entertainment-computer-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/897887808/entertainment-computer-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-9-19",session:9,type:"speaking",title:"Hoàn thành BT Khắc Sâu mãi mãi",instructions:"Hoàn thành BT Khắc Sâu mãi mãi",status:"missing"},
  {id:"ws-9-20",session:9,type:"speaking",title:"Quay video với các câu hỏi Part 1",instructions:"Quay video với các câu hỏi Part 1: https://drive.google.com/file/d/1ENNdhi1x8F76sOF-tDjZD4i_uNNbGA_A/view?usp=drive_link",status:"missing",video:drive('1ENNdhi1x8F76sOF-tDjZD4i_uNNbGA_A')},
  {id:"ws-10-21",session:10,type:"speaking",title:"Quay video với AI chủ đề: - Composite - Computers",instructions:"Quay video với AI chủ đề: - Composite - Computers: https://drive.google.com/file/d/167pY85kvTbDnMR_lIMN4T3wRCYm-N06f/view?usp=drive_link",status:"missing",video:drive('167pY85kvTbDnMR_lIMN4T3wRCYm-N06f')},
  {id:"ws-11-22",session:11,type:"quizlet",title:"Học Quizlet từ vựng",instructions:"Học Quizlet từ vựng https://quizlet.com/vn/898237667/famous-person-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/898237667/famous-person-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-12-23",session:12,type:"speaking",title:"Quay video với câu hỏi Part 2",instructions:"Quay video với câu hỏi Part 2 : https://drive.google.com/file/d/13mnmBRZ6ljuXsh1bJa6n2V0RjNBS8SBo/view?usp=drive_link",status:"missing",video:drive('13mnmBRZ6ljuXsh1bJa6n2V0RjNBS8SBo')},
  {id:"ws-13-24",session:13,type:"speaking",title:"Quay video với các câu hỏi Part 2",instructions:"Quay video với các câu hỏi Part 2: https://drive.google.com/file/d/1wcogBiEmG9gd8mb3BGHraMPmiFqojxK4/view?usp=sharing",status:"missing",video:drive('1wcogBiEmG9gd8mb3BGHraMPmiFqojxK4')},
  {id:"ws-13-25",session:13,type:"speaking",title:"Quay video với các câu hỏi Part 1",instructions:"Quay video với các câu hỏi Part 1: https://drive.google.com/file/d/1TwyoNv6nMnRL7Zo691ataWGxBle_ie6L/view?usp=drive_link",status:"missing",video:drive('1TwyoNv6nMnRL7Zo691ataWGxBle_ie6L')},
  {id:"ws-14-26",session:14,type:"quizlet",title:"Học Quizlet từ vựng",instructions:"Học Quizlet từ vựng https://quizlet.com/vn/898239827/leadership-work-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/898239827/leadership-work-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-15-27",session:15,type:"speaking",title:"Hoàn thành BT Khắc Sâu mãi mãi",instructions:"Hoàn thành BT Khắc Sâu mãi mãi",status:"missing"},
  {id:"ws-15-28",session:15,type:"speaking",title:"Quay video với các câu hỏi Part 2",instructions:"Quay video với các câu hỏi Part 2: https://drive.google.com/file/d/1k3JZ-H3CF9JHtJ_qgS6njaLDx89YwXKk/view?usp=drive_link",status:"missing",video:drive('1k3JZ-H3CF9JHtJ_qgS6njaLDx89YwXKk')},
  {id:"ws-16-29",session:16,type:"speaking",title:"Quay video với các câu hỏi Part 2",instructions:"Quay video với các câu hỏi Part 2: https://drive.google.com/file/d/16qEciTnye2ebPyONXVQvSQXvv5v8AGVg/view?usp=drive_link",status:"missing",video:drive('16qEciTnye2ebPyONXVQvSQXvv5v8AGVg')},
  {id:"ws-16-30",session:16,type:"speaking",title:"Quay video với các câu hỏi Part 1",instructions:"Quay video với các câu hỏi Part 1: https://drive.google.com/file/d/1Cqmcu_vav3yRGlH8us2_wfNWaTdO3d7h/view?usp=drive_link",status:"missing",video:drive('1Cqmcu_vav3yRGlH8us2_wfNWaTdO3d7h')},
  {id:"ws-16-31",session:16,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/898256922/reading-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/898256922/reading-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-17-32",session:17,type:"speaking",title:"Quay video với các câu hỏi Part 3",instructions:"Quay video với các câu hỏi Part 3: https://drive.google.com/file/d/1BA3LCoZoAje4oBOOiHN9WSC8l0Zjw6JZ/view?usp=sharing",status:"missing",video:drive('1BA3LCoZoAje4oBOOiHN9WSC8l0Zjw6JZ')},
  {id:"ws-17-33",session:17,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/898259345/health-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/898259345/health-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-18-34",session:18,type:"speaking",title:"Hoàn thành BT Khắc Sâu mãi mãi",instructions:"Hoàn thành BT Khắc Sâu mãi mãi",status:"missing"},
  {id:"ws-18-35",session:18,type:"speaking",title:"Quay video với các câu hỏi Part 3",instructions:"Quay video với các câu hỏi Part 3: https://drive.google.com/file/d/1HY9CKs9VdIKG8Fc4hoRQ_nwZglLCcmHh/view?usp=drive_link",status:"missing",video:drive('1HY9CKs9VdIKG8Fc4hoRQ_nwZglLCcmHh')},
  {id:"ws-19-36",session:19,type:"speaking",title:"Quay video với các câu hỏi Part 3",instructions:"Quay video với các câu hỏi Part 3: https://drive.google.com/file/d/1oky4IA0klCPaAt2JPgA_2z5BA7Ln2DSW/view?usp=sharing",status:"missing",video:drive('1oky4IA0klCPaAt2JPgA_2z5BA7Ln2DSW')},
  {id:"ws-19-37",session:19,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/840233614/extra-scripts-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/840233614/extra-scripts-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-20-38",session:20,type:"speaking",title:"Xem lại 6 set câu hỏi đã thực hành trong lớp",instructions:"Xem lại 6 set câu hỏi đã thực hành trong lớp",status:"missing"},
  {id:"ws-21-39",session:21,type:"speaking",title:"Quay video với các câu hỏi",instructions:"Quay video với các câu hỏi: https://drive.google.com/file/d/1mfsH_lafYaFgk5n4RmYrhqehNlrwH5V4/view?usp=drive_link",status:"missing",video:drive('1mfsH_lafYaFgk5n4RmYrhqehNlrwH5V4')},
  {id:"ws-21-40",session:21,type:"speaking",title:"Quay video với các câu hỏi",instructions:"Quay video với các câu hỏi: https://drive.google.com/file/d/1tyLEYwl3sssj5V2KfZNC-PBtxIXWkHrS/view?usp=drive_link",status:"missing",video:drive('1tyLEYwl3sssj5V2KfZNC-PBtxIXWkHrS')},
  {id:"ws-22-41",session:22,type:"wt1",title:"Hoàn thành bài tập viết câu mô tả số liệu ở slide Bài tập",instructions:"Hoàn thành bài tập viết câu mô tả số liệu ở slide Bài tập",status:"missing"},
  {id:"ws-23-42",session:23,type:"wt1",title:"Hoàn thành bài tập viết câu mô tả số liệu ở slide Bài tập",instructions:"Hoàn thành bài tập viết câu mô tả số liệu ở slide Bài tập",status:"missing"},
  {id:"ws-23-43",session:23,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123956180/w11a-ngon-ngu-chung-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123956180/w11a-ngon-ngu-chung-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-23-44",session:23,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123956378/w11b-fast-food-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123956378/w11b-fast-food-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"wt1-city",session:24,type:"wt1",title:"Viết hoàn chỉnh bài Fast food",instructions:"Viết hoàn chỉnh bài Fast food",status:"missing"},
  {id:"ws-24-46",session:24,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123956832/w11a-ngon-ngu-mieu-ta-xu-huong-min-max-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123956832/w11a-ngon-ngu-mieu-ta-xu-huong-min-max-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-24-47",session:24,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123957417/w12b-crime-rate-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123957417/w12b-crime-rate-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-25-48",session:25,type:"wt1",title:"Viết hoàn chỉnh bài Crime rate",instructions:"Viết hoàn chỉnh bài Crime rate",status:"missing"},
  {id:"ws-25-49",session:25,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123957673/w13a-ngon-ngu-so-sanh-so-lieu-bi-vuot-qua-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123957673/w13a-ngon-ngu-so-sanh-so-lieu-bi-vuot-qua-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-25-50",session:25,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123957728/w13b-bakery-sales-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123957728/w13b-bakery-sales-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-25-51",session:25,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123957796/w13b-canadian-workforce-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123957796/w13b-canadian-workforce-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-26-52",session:26,type:"wt1",title:"Viết hoàn chỉnh bài Bakery sales",instructions:"Viết hoàn chỉnh bài Bakery sales",status:"missing"},
  {id:"ws-26-53",session:26,type:"wt1",title:"Viết hoàn chỉnh bài Candian workforce",instructions:"Viết hoàn chỉnh bài Candian workforce",status:"missing"},
  {id:"ws-26-54",session:26,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123958233/w14b-export-values-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123958233/w14b-export-values-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-27-55",session:27,type:"wt1",title:"Viết hoàn chỉnh bài Writing Task 1 - Test 2 - Cam 14",instructions:"Viết hoàn chỉnh bài Writing Task 1 - Test 2 - Cam 14",status:"missing"},
  {id:"ws-27-56",session:27,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123958535/w15a-luu-do-ngon-ngu-mieu-ta-hanh-dong-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123958535/w15a-luu-do-ngon-ngu-mieu-ta-hanh-dong-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-27-57",session:27,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123958535/w15a-luu-do-ngon-ngu-mieu-ta-hanh-dong-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123958535/w15a-luu-do-ngon-ngu-mieu-ta-hanh-dong-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-27-58",session:27,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123958583/w15b-recycling-aluminium-cans-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123958583/w15b-recycling-aluminium-cans-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-28-59",session:28,type:"wt1",title:"Viết hoàn chỉnh bài Instant noodles",instructions:"Viết hoàn chỉnh bài Instant noodles",status:"missing"},
  {id:"ws-28-60",session:28,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123959138/w15b-frozen-fish-pies-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123959138/w15b-frozen-fish-pies-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-29-61",session:29,type:"wt1",title:"Viết hoàn chỉnh bài Fish pie",instructions:"Viết hoàn chỉnh bài Fish pie",status:"missing"},
  {id:"ws-29-62",session:29,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123959930/w16a-ban-do-ngon-ngu-chung-mieu-ta-su-thay-doi-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123959930/w16a-ban-do-ngon-ngu-chung-mieu-ta-su-thay-doi-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-29-63",session:29,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123959971/w16a-ban-do-ngon-ngu-mieu-ta-vi-tri-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123959971/w16a-ban-do-ngon-ngu-mieu-ta-vi-tri-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-29-64",session:29,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123960042/w16b-city-changes-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123960042/w16b-city-changes-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-30-65",session:30,type:"wt1",title:"Viết hoàn chỉnh bài City changes",instructions:"Viết hoàn chỉnh bài City changes",status:"missing"},
  {id:"ws-30-66",session:30,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123961370/w17b-entertainment-venues-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123961370/w17b-entertainment-venues-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-31-67",session:31,type:"wt1",title:"Hoàn thành bài viết (nếu chưa xong)",instructions:"Hoàn thành bài viết (nếu chưa xong)",status:"missing"},
  {id:"ws-31-68",session:31,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123961520/w18b-theater-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123961520/w18b-theater-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-32-69",session:32,type:"wt1",title:"Hoàn thành bài viết Theater (nếu chưa xong)",instructions:"Hoàn thành bài viết Theater (nếu chưa xong)",status:"missing"},
  {id:"ws-33-70",session:33,type:"wt2",title:"Hoàn thành bài tập còn lại ở slide Bài tập",instructions:"Hoàn thành bài tập còn lại ở slide Bài tập",status:"missing"},
  {id:"ws-34-71",session:34,type:"wt2",title:"Hoàn thành bài tập còn lại ở slide Bài tập",instructions:"Hoàn thành bài tập còn lại ở slide Bài tập",status:"missing"},
  {id:"ws-34-72",session:34,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123962291/w29a-double-question-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123962291/w29a-double-question-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-34-73",session:34,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123962631/w29b-self-employment-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123962631/w29b-self-employment-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"wt2-tech",session:35,type:"wt2",title:"Viết hoàn chỉnh bài Self employment",instructions:"Viết hoàn chỉnh bài Self employment",status:"missing"},
  {id:"ws-35-75",session:35,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123965231/w210a-agreedisagree-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123965231/w210a-agreedisagree-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-35-76",session:35,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123965272/w210b-reading-traditional-online-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123965272/w210b-reading-traditional-online-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-36-77",session:36,type:"wt2",title:"Viết hoàn chỉnh bài Cam 15 Test 2",instructions:"Viết hoàn chỉnh bài Cam 15 Test 2",status:"missing"},
  {id:"ws-36-78",session:36,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123969264/w211a-advantagesdisadvantages-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123969264/w211a-advantagesdisadvantages-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-36-79",session:36,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123969336/w211b-driverless-cars-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123969336/w211b-driverless-cars-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-37-80",session:37,type:"wt2",title:"Viết hoàn chỉnh bài Cam 16 Test 4",instructions:"Viết hoàn chỉnh bài Cam 16 Test 4",status:"missing"},
  {id:"ws-37-81",session:37,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123970908/w212a-discuss-both-views-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123970908/w212a-discuss-both-views-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-37-82",session:37,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123970935/w212b-advertising-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123970935/w212b-advertising-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-38-83",session:38,type:"wt2",title:"Viết hoàn chỉnh bài Cam 15 Test 3",instructions:"Viết hoàn chỉnh bài Cam 15 Test 3",status:"missing"},
  {id:"ws-38-84",session:38,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123976590/w113b-household-spending-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123976590/w113b-household-spending-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-38-85",session:38,type:"quizlet",title:"Học từ vựng Quizlet",instructions:"Học từ vựng Quizlet: https://quizlet.com/vn/1123976623/w213b-land-shortage-flash-cards/?i=523vfq&x=1jqt",status:"missing",resource:{label:"Mở Quizlet",url:"https://quizlet.com/vn/1123976623/w213b-land-shortage-flash-cards/?i=523vfq&x=1jqt"}},
  {id:"ws-39-86",session:39,type:"wt2",title:"Viết hoàn chỉnh bài Task 2 (nếu chưa xong)",instructions:"Viết hoàn chỉnh bài Task 2 (nếu chưa xong)",status:"missing"},
  {id:"ws-39-87",session:39,type:"wt2",title:"Viết hoàn chỉnh bài Task 1",instructions:"Viết hoàn chỉnh bài Task 1",status:"missing"},
  {id:"ws-40-88",session:40,type:"wt2",title:"Viết hoàn chỉnh bài Task 2 (nếu chưa xong)",instructions:"Viết hoàn chỉnh bài Task 2 (nếu chưa xong)",status:"missing"},
  {id:"ws-41-89",session:41,type:"wt2",title:"Thi cuối khoá Writing",instructions:"Thi cuối khoá Writing",status:"missing",exam:true},
  {id:"ws-42-90",session:42,type:"speaking",title:"Thi cuối khoá Speaking",instructions:"Thi cuối khoá Speaking",status:"missing"}
];
// Pre Write–Speak 5.0 is deliberately a separate master curriculum. The
// workbook is preserved as task data, while lesson titles/content can be
// refined by Team Aca directly in the demo before the future Supabase import.
const preWriteSpeak50Tasks = [
  [1,'folder','Tạo folder và upload link','Tạo folder và upload link'],
  [2,'quizlet','Học Quizlet','Học Quizlet','https://quizlet.com/vn/1117570769/kien-thuc-can-ban-bai-2-flash-cards/?i=523vfq&x=1jqt'],
  [3,'writingPractice','Hoàn thành bài viết','Hoàn thành bài viết'],[3,'quizlet','Học Quizlet','Học Quizlet','https://quizlet.com/vn/1117571045/kien-thuc-can-ban-bai-3-flash-cards/?i=523vfq&x=1jqt'],
  [4,'writingPractice','Hoàn thành bài viết','Hoàn thành bài viết'],[4,'quizlet','Học Quizlet','Học Quizlet','https://quizlet.com/vn/1117571250/kien-thuc-can-ban-bai-4-flash-cards/?i=523vfq&x=1jqt'],
  [5,'writingPractice','Hoàn thành bài viết','Hoàn thành bài viết'],[5,'quizlet','Học Quizlet','Học Quizlet','https://quizlet.com/vn/1117571489/kien-thuc-can-ban-bai-5-flash-cards/?i=523vfq&x=1jqt'],
  [6,'writingPractice','Hoàn thành bài viết','Hoàn thành bài viết'],[6,'quizlet','Học Quizlet','Học Quizlet','https://quizlet.com/vn/1117571794/speaking-can-ban-1-sports-flash-cards/?i=523vfq&x=1jqt'],
  [7,'speaking','Quay video','Quay video','https://drive.google.com/file/d/1kr5G6-xxXO-0dSjCodQwpQNr3hrO6QEp/preview'],[7,'quizlet','Học Quizlet','Học Quizlet','https://quizlet.com/vn/1117572926/speaking-can-ban-2-childhood-flash-cards/?i=523vfq&x=1jqt'],
  [8,'speaking','Quay video','Quay video','https://drive.google.com/file/d/1b7HIH8XgnICfSTFB6Cbbt0eps4Q-zdjL/preview'],[8,'quizlet','Học Quizlet','Học Quizlet','https://quizlet.com/vn/1117573094/speaking-can-ban-3-hobbies-flash-cards/?i=523vfq&x=1jqt'],
  [9,'speaking','Quay video','Quay video','https://drive.google.com/file/d/11n0NCj_2NzGXVjExqY2v4Tf-u74_riLN/preview'],
  [10,'quizlet','Học Quizlet','Học Quizlet','https://quizlet.com/vn/1117573296/speaking-can-ban-4-friends-flash-cards/?i=523vfq&x=1jqt'],
  [11,'speaking','Quay video','Quay video','https://drive.google.com/file/d/1Qzq_CvrWw_bTUelHr4oE-1XbZqQ6ujiv/preview'],[11,'quizlet','Học Quizlet','Học Quizlet','https://quizlet.com/vn/1117573582/speaking-can-ban-5-teachers-flash-cards/?i=523vfq&x=1jqt'],
  [12,'speaking','Quay video','Quay video','https://drive.google.com/file/d/1p9FAVhQE3lytBq5t2TemlRsHBW5KB5ez/preview'],[12,'quizlet','Học Quizlet','Học Quizlet','https://quizlet.com/vn/1117573777/speaking-can-ban-6-places-flash-cards/?i=523vfq&x=1jqt'],
  [13,'speaking','Quay video','Quay video','https://drive.google.com/file/d/1oBczdCKMicB3306EL2THaIjWMAcFDCBu/preview'],
  [15,'quizlet','Học Quizlet','Học Quizlet','https://quizlet.com/vn/1117574280/writing-can-ban-1-parents-flash-cards/?i=523vfq&x=1jqt'],[15,'resource','Đọc trước bài viết ở nhà','Đọc trước bài viết','https://docs.google.com/document/d/1BuLRk1Uroy2URFZ5HvGwy5hsZhnoeeERAMrqt51o4pA/edit?usp=sharing'],
  [16,'resource','Xem trước phần còn lại của slide','Xem trước slide','https://docs.google.com/presentation/d/1z5-PNnMzGtXdVOdB9-OvQoN42ixqGbHf5KRaSciC3-s/edit?usp=sharing'],
  [17,'quizlet','Học Quizlet','Học Quizlet','https://quizlet.com/vn/1117574557/writing-can-ban-2-smartphones-flash-cards/?i=523vfq&x=1jqt'],[17,'resource','Đọc trước bài viết ở nhà','Đọc trước bài viết','https://docs.google.com/document/d/1CYmRyRqh4GUOXcJcVm8Zq8gQd44gcHkABXxlK5Netjc/edit?usp=sharing'],
  [18,'writingPractice','Hoàn thành bài viết: Children are spending more time on smartphones. What are the effects?','Hoàn thành bài viết'],[18,'quizlet','Học Quizlet','Học Quizlet','https://quizlet.com/vn/1117574880/writing-can-ban-3-working-from-home-flash-cards/?i=523vfq&x=1jqt'],[18,'resource','Đọc trước bài viết ở nhà','Đọc trước bài viết','https://docs.google.com/document/d/1ZUEsuO0YafQTK1sHJsP_z3lnQ0U1C3Bx68jFhduAgnE/edit?usp=drive_link'],
  [19,'writingPractice','Hoàn thành bài viết: Many people prefer working from home. What are the advantages?','Hoàn thành bài viết'],[19,'quizlet','Học Quizlet','Học Quizlet','https://quizlet.com/vn/1117575476/writing-can-ban-4-gap-year-flash-cards/?i=523vfq&x=1jqt'],[19,'resource','Đọc trước bài viết ở nhà','Đọc trước bài viết','https://docs.google.com/document/d/1UJr8SqdoZVRY2Q3ZMwBmuINHlPDBcSxcqZ3T_r_-xLE/edit?usp=drive_link'],
  [20,'writingPractice','Hoàn thành bài viết: Some students take a gap year after graduating high school to work or travel. What are the disadvantages?','Hoàn thành bài viết'],[20,'quizlet','Học Quizlet','Học Quizlet','https://quizlet.com/vn/1117575774/writing-can-ban-5-regular-excercises-flash-cards/?i=523vfq&x=1jqt'],[20,'resource','Đọc trước bài viết ở nhà','Đọc trước bài viết','https://docs.google.com/document/d/1i0vmTGTHIGmCt74Q2RutpKIYpyIigGbkX0X37rjQUuo/edit?usp=drive_link'],
  [21,'writingPractice','Hoàn thành bài viết: People should do exercise every day. Do you agree or disagree?','Hoàn thành bài viết'],
  [24,'finalWriting','Thi Writing','Thi Writing'],[25,'finalSpeaking','Thi Speaking','Thi Speaking']
].map(([session,taskKind,title,shortTitle,url],index)=>{const type={folder:'folder',quizlet:'quizlet',writingPractice:'writing',speaking:'speaking',resource:'resource',finalWriting:'writing',finalSpeaking:'speaking'}[taskKind];const task={id:`pws50-${session}-${index+1}`,session,taskKind,type,title,shortTitle,instructions:title,requiresTeacherMarking:['writingPractice','speaking','finalWriting','finalSpeaking'].includes(taskKind),commitmentEligible:true,status:'missing',source:'master'};if(taskKind==='writingPractice')task.minWords=session<=6?200:120;if(taskKind==='quizlet'||taskKind==='resource')task.resource={label:taskKind==='quizlet'?'Mở Quizlet':'Mở tài liệu',url};if(taskKind==='speaking')task.video=url;if(taskKind==='finalWriting')task.examCodes=['01','02','03'];return task;});
let roster = [{id:'HV-001',name:'Minh Anh',status:'Ổn định',submitted:24,onTime:22,late:1},{id:'HV-002',name:'Quốc Bình',status:'Ổn định',submitted:21,onTime:19,late:2},{id:'HV-003',name:'Thu Hà',status:'Cần liên hệ',submitted:18,onTime:15,late:3},{id:'HV-004',name:'Đức Anh',status:'Cần liên hệ',submitted:16,onTime:13,late:2},{id:'HV-005',name:'Hồng Ngọc',status:'Ổn định',submitted:20,onTime:18,late:2},{id:'HV-006',name:'Gia Hân',status:'Cần liên hệ',submitted:14,onTime:11,late:2},{id:'HV-007',name:'Khánh Linh',status:'Ổn định',submitted:23,onTime:22,late:1},{id:'HV-008',name:'Nhật Minh',status:'Ổn định',submitted:19,onTime:17,late:2},{id:'HV-009',name:'Bảo Trâm',status:'Cần liên hệ',submitted:15,onTime:12,late:2},{id:'HV-010',name:'Phương Anh',status:'Ổn định',submitted:22,onTime:20,late:2}];
const demoClassRosters = {
  'class-ws-k12': roster,
  'class-ws-k13': [{id:'HV-011',name:'Ngọc Mai',status:'Ổn định',submitted:20,onTime:19,late:1},{id:'HV-012',name:'Hoàng Nam',status:'Ổn định',submitted:18,onTime:16,late:2},{id:'HV-013',name:'Kim Chi',status:'Cần liên hệ',submitted:14,onTime:12,late:2},{id:'HV-014',name:'Tuấn Kiệt',status:'Ổn định',submitted:21,onTime:20,late:1},{id:'HV-015',name:'Thanh Trúc',status:'Ổn định',submitted:19,onTime:18,late:1},{id:'HV-016',name:'Bảo Long',status:'Cần liên hệ',submitted:13,onTime:10,late:2},{id:'HV-017',name:'Diễm My',status:'Ổn định',submitted:22,onTime:21,late:1},{id:'HV-018',name:'Đình Phúc',status:'Ổn định',submitted:17,onTime:15,late:2}],
  'class-ws-k14': [{id:'HV-019',name:'Thảo Vy',status:'Ổn định',submitted:17,onTime:16,late:1},{id:'HV-020',name:'Anh Khoa',status:'Cần liên hệ',submitted:12,onTime:10,late:2},{id:'HV-021',name:'Mỹ Duyên',status:'Ổn định',submitted:19,onTime:18,late:1},{id:'HV-022',name:'Gia Bảo',status:'Ổn định',submitted:16,onTime:14,late:2},{id:'HV-023',name:'Quỳnh Nhi',status:'Ổn định',submitted:18,onTime:17,late:1},{id:'HV-024',name:'Minh Quân',status:'Cần liên hệ',submitted:11,onTime:9,late:2},{id:'HV-025',name:'Hải Yến',status:'Ổn định',submitted:20,onTime:19,late:1},{id:'HV-026',name:'Khôi Nguyên',status:'Ổn định',submitted:15,onTime:14,late:1},{id:'HV-027',name:'Khả Hân',status:'Ổn định',submitted:16,onTime:15,late:1}],
  'class-ws-k15': [{id:'HV-028',name:'Phúc An',status:'Ổn định',submitted:10,onTime:9,late:1},{id:'HV-029',name:'Tú Uyên',status:'Ổn định',submitted:9,onTime:8,late:1},{id:'HV-030',name:'Thành Đạt',status:'Cần liên hệ',submitted:6,onTime:5,late:1},{id:'HV-031',name:'Hà Linh',status:'Ổn định',submitted:11,onTime:10,late:1},{id:'HV-032',name:'Như Quỳnh',status:'Ổn định',submitted:8,onTime:7,late:1},{id:'HV-033',name:'Thiên Ân',status:'Ổn định',submitted:9,onTime:9,late:0},{id:'HV-034',name:'Trọng Nhân',status:'Cần liên hệ',submitted:5,onTime:4,late:1}]
};
const allDemoStudents = Object.values(demoClassRosters).flat();
const demoTeachers = [
  {id:'teacher-tri',name:'Thầy Trí',classId:'class-ws-k12'},
  {id:'teacher-ngan',name:'Cô Ngân',classId:'class-ws-k13'},
  {id:'teacher-cuong',name:'Thầy Cường',classId:'class-ws-k14'},
  {id:'teacher-thanh',name:'Thầy Thành',classId:'class-ws-k15'}
];

const escape = text => String(text ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m]));
const IPU_LOGO_SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 553.50 285.25\" role=\"img\"><title>IPU IELTS Power Up</title><path fill=\"#003E8B\" fill-rule=\"evenodd\" d=\"M37.38 37.25L15.85 74.38C15.96 74.40 16.02 74.51 16.12 74.54C16.81 74.72 20.63 74.54 21.62 74.54C25.21 74.54 28.79 74.54 32.38 74.54C43.96 74.56 55.54 74.58 67.12 74.54C69.62 74.53 72.12 74.54 74.62 74.54C80.19 74.54 82.82 74.85 87.62 77.68C88.80 78.37 89.97 79.36 90.88 80.39C96.46 86.79 96.01 91.05 96.01 99.12C96.01 103.29 96.01 107.46 96.01 111.62C96.01 135.79 96.01 159.96 96.01 184.12C96.01 191.71 96.01 199.29 96.01 206.88C96.01 208.02 96.11 209.23 95.97 210.38C95.70 212.51 93.96 214.64 91.88 215.23C88.55 216.18 84.85 214.39 84.05 210.88C83.63 209.04 83.90 204.94 83.90 202.88C83.90 197.71 83.90 192.54 83.90 187.38C83.90 164.12 83.90 140.88 83.90 117.62C83.90 112.62 83.90 107.62 83.90 102.62C83.90 98.01 84.23 94.34 81.01 90.62C79.27 88.62 76.75 87.20 74.12 86.80C72.73 86.59 71.28 86.69 69.88 86.69C67.71 86.68 65.54 86.69 63.38 86.69C49.38 86.69 35.38 86.69 21.38 86.69C18.38 86.69 15.38 86.69 12.38 86.69C10.44 86.69 8.26 86.95 6.38 86.43C3.72 85.69 1.55 83.54 0.81 80.88C-0.16 77.35 1.40 75.48 2.94 72.62C4.76 69.24 6.87 66.00 8.71 62.62C11.14 58.15 13.98 53.89 16.33 49.38C17.17 47.75 18.22 46.24 19.07 44.62C20.23 42.41 21.65 40.34 22.82 38.12C24.53 34.89 26.63 31.87 28.31 28.62C30.08 25.21 32.33 22.05 34.08 18.62C34.47 17.85 35.03 17.15 35.42 16.38C36.33 14.57 37.51 12.90 38.46 11.12C39.32 9.51 40.29 7.96 41.19 6.38C42.75 3.63 43.75 1.38 47.12 0.69C47.71 0.57 48.28 0.50 48.88 0.56C52.59 0.90 54.28 4.17 55.81 7.12C56.61 8.67 57.67 10.08 58.45 11.62C58.98 12.65 59.65 13.60 60.18 14.62C62.00 18.11 64.22 21.40 66.06 24.88C66.55 25.81 67.24 26.66 67.68 27.62C68.83 30.09 68.52 32.70 66.88 34.85C64.75 37.62 61.23 37.23 58.12 37.23C51.21 37.23 44.29 37.16 37.38 37.25ZM7.88 215.41C4.89 216.19 1.83 214.13 0.85 211.38C0.21 209.57 0.53 202.24 0.53 199.88C0.53 181.04 0.53 162.21 0.53 143.38C0.53 135.46 0.53 127.54 0.53 119.62C0.53 116.53 -0.14 112.38 2.38 110.05C5.65 107.02 11.12 108.24 12.44 112.62C13.01 114.53 12.69 119.63 12.69 121.88C12.69 128.13 12.69 134.38 12.69 140.62C12.69 159.62 12.69 178.62 12.69 197.62C12.69 198.96 12.69 200.29 12.69 201.62C12.69 203.91 12.99 209.19 12.46 211.12C11.90 213.15 10.01 215.09 7.88 215.41ZM49.12 259.17C46.02 259.82 43.01 257.27 42.33 254.38C41.99 252.91 42.23 249.99 42.23 248.38C42.23 244.38 42.23 240.38 42.23 236.38C42.23 210.12 42.23 183.88 42.23 157.62C42.23 145.12 42.23 132.62 42.23 120.12C42.23 118.20 42.00 115.17 42.30 113.38C42.78 110.49 45.28 108.52 48.12 108.31C49.26 108.23 50.41 108.67 51.38 109.20C55.02 111.18 54.32 115.39 54.32 118.88C54.32 131.12 54.32 143.38 54.32 155.62C54.32 182.04 54.32 208.46 54.32 234.88C54.32 239.29 54.32 243.71 54.32 248.12C54.32 249.74 54.56 253.22 54.19 254.62C53.61 256.88 51.52 258.95 49.12 259.17Z\"/><path fill=\"#FD3F00\" fill-rule=\"evenodd\" d=\"M176.62 215.52C165.79 215.48 154.96 215.51 144.12 215.51C140.38 215.51 136.62 215.51 132.88 215.51C132.04 215.51 128.40 215.68 127.88 215.51C127.81 215.48 127.79 215.39 127.72 215.38C127.61 209.13 127.69 202.87 127.71 196.62C127.72 185.96 127.69 175.29 127.71 164.62C127.76 133.04 127.70 101.46 127.70 69.88C127.70 54.21 127.68 38.54 127.68 22.88C127.68 17.96 127.68 13.04 127.68 8.12C127.68 6.51 127.49 2.17 127.67 0.88C128.05 -1.87 127.50 2.09 127.88 0.54L176.89 0.54C176.84 11.24 176.89 21.93 176.89 32.62C176.89 37.20 177.00 41.80 176.89 46.38C176.78 50.70 176.84 55.04 176.84 59.38C176.84 66.71 176.84 74.04 176.84 81.38C176.84 103.62 176.84 125.88 176.84 148.12C176.84 163.38 176.84 178.62 176.84 193.88C176.84 198.62 176.84 203.38 176.84 208.12C176.84 209.88 176.84 211.62 176.84 213.38C176.84 213.72 176.96 215.15 176.84 215.38C176.80 215.45 176.65 215.43 176.62 215.52ZM256.38 215.52C245.54 215.46 234.71 215.51 223.88 215.51C220.12 215.51 216.38 215.51 212.62 215.51C211.78 215.51 208.16 215.67 207.62 215.51C207.55 215.49 207.51 215.39 207.43 215.38C207.33 209.71 207.42 204.04 207.42 198.38C207.42 187.62 207.42 176.88 207.42 166.12C207.42 133.96 207.42 101.79 207.42 69.62C207.42 53.96 207.42 38.29 207.42 22.62C207.42 17.79 207.42 12.96 207.42 8.12C207.42 6.39 207.22 2.35 207.43 0.88C207.77 -1.66 207.24 2.07 207.62 0.54C214.62 0.62 221.63 0.55 228.62 0.55C241.96 0.55 255.29 0.55 268.62 0.55C273.21 0.55 277.79 0.55 282.38 0.55C289.79 0.55 296.27 0.58 303.62 1.79C309.61 2.78 315.32 4.73 320.88 7.07C322.42 7.72 323.87 8.58 325.38 9.32C326.33 9.78 327.19 10.43 328.12 10.93C332.87 13.50 337.15 17.34 341.12 20.97C344.12 23.71 346.91 26.86 349.31 30.12C352.15 33.99 354.96 38.00 356.94 42.38C358.58 45.98 360.00 49.59 361.18 53.38C362.22 56.70 362.81 60.18 363.31 63.62C365.07 75.99 363.69 88.69 359.44 100.38C355.94 110.02 350.22 117.89 343.30 125.38C339.98 128.96 333.81 134.29 329.62 136.70C327.07 138.17 324.58 139.79 321.88 140.98C311.81 145.42 302.96 147.50 291.88 147.95C289.13 148.06 286.37 147.97 283.62 147.97C278.21 147.97 272.79 147.97 267.38 147.97C264.87 147.97 262.38 147.97 259.88 147.97C258.90 147.97 257.84 147.85 256.88 147.96C253.06 148.42 258.37 147.78 256.55 148.12C256.67 163.12 256.55 178.13 256.55 193.12C256.55 197.96 256.55 202.79 256.55 207.62C256.55 209.46 256.55 211.29 256.55 213.12C256.55 213.58 256.71 215.02 256.55 215.38C256.52 215.44 256.39 215.44 256.38 215.52ZM387.12 0.59L436.16 0.62C436.43 4.92 436.22 9.31 436.22 13.62C436.22 21.88 436.22 30.12 436.22 38.38C436.22 62.96 436.22 87.54 436.22 112.12C436.22 119.96 436.22 127.79 436.22 135.62C436.22 145.07 435.87 152.46 441.33 160.62C445.70 167.16 453.90 170.34 461.38 171.30C477.02 173.32 497.11 170.82 502.21 153.12C504.09 146.61 503.71 139.85 503.72 133.12C503.74 123.88 503.72 114.62 503.72 105.38C503.72 82.29 503.73 59.21 503.73 36.12C503.73 28.21 503.71 20.29 503.73 12.38C503.73 8.47 503.57 4.52 503.78 0.62L552.79 0.62C553.13 3.41 552.89 9.94 552.89 13.12C552.89 21.21 552.89 29.29 552.89 37.38C552.89 62.04 552.89 86.71 552.89 111.38C552.89 120.88 552.89 130.38 552.89 139.88C552.89 147.52 552.95 156.18 551.17 163.62C549.08 172.40 547.53 176.28 543.18 184.12C538.53 192.50 527.51 202.74 519.12 207.29C517.62 208.11 516.19 209.08 514.62 209.80C512.95 210.56 511.36 211.54 509.62 212.22C503.92 214.45 499.41 216.06 493.38 217.43C479.22 220.66 460.77 220.71 446.62 217.45C441.84 216.35 437.22 214.90 432.62 213.19C428.70 211.74 425.08 209.59 421.38 207.69C420.24 207.10 419.24 206.28 418.12 205.66C417.07 205.06 416.13 204.23 415.12 203.56C407.84 198.69 399.59 189.91 395.56 182.12C392.54 176.30 390.68 171.50 389.07 165.12C386.96 156.81 387.03 148.15 387.03 139.62C387.03 130.29 387.03 120.96 387.03 111.62C387.03 86.96 387.03 62.29 387.03 37.62C387.03 29.54 387.03 21.46 387.03 13.38C387.03 10.71 387.03 8.04 387.03 5.38C387.03 3.79 386.94 2.14 387.12 0.59ZM256.62 46.75L256.62 101.77C258.54 102.05 260.65 101.88 262.62 101.88C266.29 101.88 269.96 101.88 273.62 101.88C277.37 101.88 281.13 101.88 284.88 101.88C292.68 101.88 296.35 101.78 303.12 97.70C304.75 96.72 306.23 95.26 307.52 93.88C317.67 82.95 317.36 64.17 306.62 53.73C304.86 52.02 302.84 50.42 300.62 49.35C293.39 45.84 286.70 46.67 278.88 46.67C274.12 46.67 269.38 46.67 264.62 46.67C261.97 46.67 259.24 46.52 256.62 46.75Z\"/><path fill=\"#000000\" fill-rule=\"evenodd\" d=\"M223.07 274.88C223.14 274.81 223.14 274.69 223.21 274.62C223.63 274.20 226.96 272.47 227.62 272.19C228.07 273.19 228.49 274.18 229.06 275.12C231.14 278.55 235.44 279.41 239.12 279.29C242.50 279.17 246.52 277.54 246.71 273.62C246.93 268.99 242.50 267.62 238.88 266.44C232.05 264.23 224.39 262.54 224.77 253.62C225.13 245.07 234.85 241.39 242.12 243.84C246.47 245.30 248.75 247.97 250.91 251.86L246.38 254.36C244.93 251.52 243.14 249.29 239.88 248.55C235.38 247.52 229.59 249.32 230.11 254.88C230.48 258.76 235.52 260.10 238.62 261.05C242.49 262.24 247.11 263.70 249.80 266.88C250.47 267.66 251.10 268.39 251.44 269.38C251.97 270.88 252.05 272.54 251.96 274.12C251.62 280.37 245.90 284.08 240.12 284.47C232.28 285.02 226.17 282.30 223.07 274.88ZM327.38 284.40C325.42 284.72 323.32 284.57 321.38 284.30C310.33 282.79 302.66 272.10 304.17 261.12C304.47 258.98 304.92 256.81 305.94 254.88C306.62 253.32 307.61 251.95 308.67 250.62C313.98 244.00 323.08 241.57 331.12 244.05C335.12 245.28 338.50 247.95 341.12 251.18C350.84 263.66 343.13 282.58 327.38 284.40ZM132.88 283.79C132.12 283.79 128.29 283.94 127.88 283.76C127.82 283.73 127.83 283.64 127.77 283.62L127.77 243.86L133.13 243.85C133.03 252.86 133.12 261.87 133.12 270.88C133.12 273.96 133.12 277.04 133.12 280.12C133.12 280.55 133.22 283.46 133.12 283.62C133.07 283.71 132.90 283.69 132.88 283.79ZM165.38 283.76C160.38 283.87 155.37 283.79 150.38 283.79C148.38 283.79 146.38 283.79 144.38 283.79C143.85 283.79 142.29 283.93 141.88 283.79C141.79 283.76 141.74 283.64 141.65 283.62C141.67 274.88 141.65 266.12 141.65 257.38C141.65 254.29 141.65 251.21 141.65 248.12C141.65 247.43 141.49 244.58 141.65 244.12C141.69 244.03 141.82 243.98 141.83 243.88L165.12 243.92L165.12 248.89C161.14 249.05 157.12 248.93 153.12 248.93C151.71 248.93 150.29 248.93 148.88 248.93C148.55 248.93 147.36 248.81 147.12 248.92C147.05 248.96 147.05 249.11 146.97 249.12L147.07 261.12L163.62 261.17C163.64 261.25 163.75 261.29 163.77 261.38C163.91 261.80 163.78 265.40 163.78 266.14L147.12 266.13C147.11 266.22 147.00 266.28 146.97 266.38C146.79 266.93 146.97 269.38 146.97 270.12C146.97 273.00 146.97 275.88 146.96 278.76L165.38 278.78L165.38 283.76ZM194.38 283.69C190.71 284.03 184.56 283.79 180.62 283.79C179.28 283.79 172.90 283.96 172.12 283.79C172.02 283.76 171.94 283.65 171.84 283.62C171.84 274.54 171.84 265.46 171.84 256.38C171.84 253.46 171.84 250.54 171.84 247.62C171.84 246.48 171.71 245.26 171.83 244.12C171.85 243.96 172.01 244.07 172.07 243.88L177.21 243.85L177.22 278.62C177.29 278.64 177.31 278.74 177.38 278.76C177.83 278.91 181.82 278.76 182.62 278.76C186.56 278.76 190.50 278.77 194.43 278.75L194.38 283.69ZM204.13 283.62L204.14 249.12C204.03 249.10 203.98 248.96 203.88 248.92C203.47 248.78 200.99 248.93 200.38 248.93C197.70 248.93 195.02 248.92 192.34 248.93C192.37 247.33 192.32 245.73 192.36 244.12C192.36 244.00 192.58 243.94 192.62 243.85L221.22 243.86L221.11 248.88C218.39 249.02 215.61 248.93 212.88 248.93C212.38 248.93 209.91 248.81 209.62 248.92C209.52 248.96 209.48 249.10 209.38 249.12L209.38 283.80C208.63 283.79 204.79 283.92 204.38 283.79C204.28 283.76 204.23 283.64 204.13 283.62ZM272.62 283.79C272.61 283.72 272.50 283.69 272.48 283.62C272.31 283.14 272.48 279.20 272.48 278.38C272.48 274.12 272.48 269.88 272.48 265.62C272.48 260.96 272.48 256.29 272.48 251.62C272.48 250.47 272.31 244.78 272.48 244.12C272.50 244.03 272.60 243.97 272.61 243.88C276.19 243.83 279.79 243.86 283.38 243.86C285.40 243.86 287.64 243.62 289.62 244.08C291.05 244.40 292.33 244.90 293.62 245.56C294.94 246.24 296.21 247.46 297.11 248.62C301.05 253.76 300.76 260.48 296.60 265.38C295.87 266.24 294.88 267.15 293.88 267.70C292.75 268.32 291.62 268.85 290.38 269.18C287.27 269.99 281.38 269.39 277.88 269.60L277.80 283.62C277.72 283.64 277.70 283.76 277.62 283.79C277.26 283.93 273.34 283.79 272.62 283.79ZM391.62 283.68C390.76 283.77 386.29 283.97 385.62 283.79C385.52 283.76 385.46 283.65 385.36 283.62C383.30 276.53 381.02 269.50 379.04 262.38C378.41 260.12 377.67 257.89 377.04 255.62C376.89 255.10 376.33 252.77 376.12 252.47C376.07 252.38 375.93 252.38 375.88 252.30L366.55 283.62C366.47 283.64 366.45 283.76 366.38 283.79C365.92 283.96 361.19 283.78 360.38 283.75C359.36 281.06 358.76 278.15 357.93 275.38C356.29 269.90 354.81 264.36 353.19 258.88C352.26 255.71 351.34 252.55 350.46 249.38C350.26 248.66 348.89 244.49 348.94 244.12C348.96 244.03 349.08 243.97 349.08 243.88C350.41 243.86 351.78 243.86 353.12 243.86C353.28 243.86 354.31 243.82 354.38 243.88C354.45 243.95 354.45 244.09 354.54 244.12L363.62 276.41L373.38 243.89L378.66 243.85L388.38 276.41C389.19 273.84 389.82 271.21 390.55 268.62C391.94 263.71 393.30 258.79 394.68 253.88C395.36 251.46 396.03 249.04 396.70 246.62C396.93 245.80 397.09 244.94 397.38 244.13C397.42 244.00 397.56 243.95 397.62 243.86L402.90 243.88C402.89 243.97 403.00 244.03 403.01 244.12C403.03 244.41 401.99 247.61 401.83 248.12C400.93 251.02 400.18 253.97 399.32 256.88C396.69 265.79 394.32 274.80 391.62 283.68ZM432.38 283.79C427.21 283.78 422.04 283.79 416.88 283.79C414.96 283.79 413.04 283.79 411.12 283.79C410.63 283.79 409.28 283.95 408.88 283.78C408.81 283.75 408.80 283.64 408.73 283.62C408.74 274.96 408.74 266.29 408.74 257.62C408.74 254.54 408.74 251.46 408.74 248.38C408.74 247.53 408.56 244.74 408.73 244.12C408.76 244.03 408.86 243.97 408.88 243.88L432.15 243.88C432.17 243.97 432.26 244.03 432.29 244.12C432.40 244.54 432.37 248.13 432.29 248.62C430.85 257.19 432.79 245.68 432.12 248.94C428.21 248.90 424.29 248.93 420.38 248.93C418.94 248.93 415.59 248.74 414.38 248.92C411.35 249.37 415.66 248.74 414.05 249.12L414.12 261.06L430.91 261.15L430.92 266.15L414.12 266.23L414.05 278.77L432.38 278.75C432.39 278.83 432.54 278.81 432.58 278.88C432.62 278.94 432.64 283.55 432.60 283.62C432.56 283.71 432.40 283.70 432.38 283.79ZM468.38 283.73L462.62 283.75C461.15 281.45 459.71 279.04 458.42 276.62C457.79 275.43 456.99 274.31 456.35 273.12C455.53 271.63 454.69 270.02 453.71 268.62C453.54 268.38 453.72 268.78 453.38 268.52L444.30 268.62L444.27 283.62C444.20 283.64 444.19 283.76 444.12 283.78C444.00 283.83 439.26 283.84 439.12 283.79C439.05 283.76 439.03 283.64 438.95 283.62C438.96 274.71 438.96 265.79 438.96 256.88C438.96 253.96 438.96 251.04 438.96 248.12C438.96 247.39 438.80 244.64 438.95 244.12C438.98 244.02 439.10 243.96 439.12 243.86C443.12 243.88 447.13 243.86 451.12 243.86C454.40 243.86 457.33 243.69 460.38 245.06C461.58 245.60 462.70 246.50 463.62 247.43C467.60 251.41 468.45 256.82 465.98 261.88C465.07 263.73 462.99 266.02 461.12 266.94C460.49 267.26 459.83 267.55 459.21 267.88L468.38 283.73ZM487.62 243.92L492.84 243.85C492.82 250.53 492.84 257.20 492.84 263.88C492.84 267.32 492.34 271.43 493.78 274.62C496.56 280.81 508.27 281.03 511.19 274.88C512.59 271.92 512.21 268.56 512.21 265.38C512.21 260.71 512.21 256.04 512.21 251.38C512.21 250.31 512.05 244.68 512.21 244.12C512.24 244.03 512.35 243.96 512.38 243.86L517.38 243.90C517.38 243.99 517.47 244.04 517.49 244.12C517.65 244.81 517.49 249.99 517.49 251.12C517.49 255.29 517.49 259.46 517.49 263.62C517.49 268.65 518.08 273.31 515.65 277.88C510.80 286.98 493.54 286.76 489.08 277.38C487.02 273.02 487.53 268.33 487.53 263.62C487.53 259.38 487.53 255.12 487.53 250.88C487.53 248.57 487.40 246.18 487.62 243.92ZM525.62 283.74L525.62 243.93C528.57 243.67 531.65 243.86 534.62 243.86C539.44 243.86 542.79 243.37 547.12 245.83C548.02 246.34 548.83 247.13 549.54 247.88C554.55 253.14 554.00 262.40 548.12 266.84C547.49 267.31 546.85 267.84 546.12 268.18C541.22 270.47 536.12 269.14 530.96 269.62L530.90 283.62C530.80 283.65 530.73 283.76 530.62 283.79C529.93 283.96 526.54 283.78 525.62 283.74ZM327.33 279.12C335.90 277.78 341.23 269.55 339.81 261.12C339.39 258.58 338.45 256.13 336.78 254.12C329.57 245.08 315.22 246.71 310.54 257.38C306.33 267.43 312.76 278.86 323.88 279.29C325.01 279.33 326.21 279.35 327.33 279.12ZM277.88 248.92L277.88 264.49C279.72 264.60 287.15 264.77 288.62 264.43C289.32 264.27 289.99 264.03 290.62 263.72C295.74 261.27 295.87 253.06 291.12 250.02C290.45 249.58 289.65 249.25 288.88 249.06C287.14 248.63 279.76 248.70 277.88 248.92ZM444.37 248.88L444.38 263.68C447.03 263.77 449.71 263.71 452.38 263.71C454.14 263.71 455.95 263.87 457.62 263.19C463.00 261.03 463.68 252.81 458.38 249.76C456.52 248.70 454.45 248.83 452.38 248.83C449.72 248.83 447.02 248.73 444.37 248.88ZM531.03 248.88C531.02 248.97 530.92 249.03 530.89 249.12C530.73 249.74 530.90 252.99 530.90 253.88C530.90 257.37 530.92 260.88 530.89 264.38C530.99 264.39 531.03 264.52 531.12 264.55C531.58 264.71 533.52 264.55 534.12 264.55C536.02 264.55 539.96 264.79 541.62 264.45C542.75 264.22 543.67 263.73 544.62 263.13C545.20 262.76 545.70 262.17 546.09 261.62C548.28 258.54 548.29 253.91 545.53 251.12C545.05 250.64 544.49 250.11 543.88 249.81C543.24 249.50 542.57 249.20 541.88 249.05C539.81 248.59 533.35 248.76 531.03 248.88Z\"/></svg>"
const ipuLogo = (className, alt = 'IPU IELTS Power Up') => { const homeButton=className==='ipu-brand-logo'; return IPU_LOGO_SVG.replace(' role="img"','').replace('<svg ', `<svg class="${className}" role="${homeButton?'button':'img'}" ${homeButton?'tabindex="0" data-action="role-home" title="Về trang chủ"':''} aria-label="${alt}${homeButton?' · Về trang chủ':''}" `); };
const date = value => { if(!value) return '—'; const parsed=new Date(value); return Number.isNaN(parsed.getTime())?'—':new Intl.DateTimeFormat('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(parsed); };
const dateOnly = value => { if(!value) return '—'; const parsed=new Date(value); return Number.isNaN(parsed.getTime())?'—':new Intl.DateTimeFormat('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric'}).format(parsed); };
const statusLabel = value => ({draft:'Bản nháp',submitted:'Đã nộp',marked:'Đã chấm',missing:'Cần làm',late_available:'Có thể nộp muộn'}[value] || value);
const holdConfirmButton = (label, action, extra='') => `<button type="button" class="hold-ring" data-action="${action}" aria-label="${escape(label)} — giữ 1 giây để xác nhận" ${extra}><span class="hold-ring__visual" aria-hidden="true"><svg class="hold-ring__svg" viewBox="0 0 48 48"><circle class="hold-ring__track" cx="24" cy="24" r="21"/><circle class="hold-ring__progress" cx="24" cy="24" r="21"/></svg><span class="hold-ring__disc"><svg class="hold-ring__trash" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></svg><svg class="hold-ring__check" viewBox="0 0 24 24"><path d="m5 12 4.5 4.5L19 7"/></svg></span></span><span class="hold-ring__text"><b class="hold-ring__label">${escape(label)}</b><b class="hold-ring__label-done">Đã xác nhận</b><span class="hold-ring__hint"><small class="hold-ring__hint-start">giữ 1 giây</small><small class="hold-ring__hint-holding">giữ tiếp…</small><small class="hold-ring__hint-done">Thao tác đang chạy</small></span></span></button>`;
const button = (label, action, kind='primary', extra='') => {if(action.startsWith('confirm-delete-')||action.startsWith('confirm-archive-')||/\bdata-confirmed="true"/.test(extra))return holdConfirmButton(label,action,extra);const isTaskDelete=label==='Xóa'&&action.includes('delete');return `<button class="btn ${kind}${isTaskDelete?' icon-button danger-action':''}" data-action="${action}" ${isTaskDelete?'aria-label="Xóa task" title="Xóa task"':''} ${extra}>${isTaskDelete?'<i class=ic-trash></i>':label}</button>`;};
// Task types can be extended by a curriculum or loaded from persisted data.
// Keep a missing presentation profile from crashing the whole app at startup.
const badge = type => { const meta=skill[type]||{}; return `<span class="skill ${meta.color||'blue'}"><b>${meta.icon||'<i class=ic-columns></i>'}</b>${meta.label||String(type||'Bài tập')}</span>`; };

export function createPrototype(root, certificateTools = {}, authBridge = { enabled: false }, authenticatedAccount = null, liveDomainData = null, roleModules = {}) {
  // Code riêng của Tư vấn viên nằm ở advisor-crm.js, của Team học thuật ở academic.js, của Giáo viên ở teacher.js;
  // chỉ được tải khi cần (xem startup.js). sharedScope cho các file đó đọc/ghi các biến dùng chung bên dưới (getter luôn trả giá trị mới nhất).
  const advisorModule = roleModules.advisor || null;
  const academicModule = roleModules.academic || null;
  const teacherModule = roleModules.teacher || null;
  const sharedScope = {
    get render() { return render; }, set render(value) { render = value; },
    get database() { return database; },
    get openHoldDeleteDialog() { return openHoldDeleteDialog; },
    get escape() { return escape; },
    get state() { return state; },
    get authBridge() { return authBridge; },
    get notify() { return notify; },
    get money() { return money; },
    get rosterForClass() { return rosterForClass; },
    get modal() { return modal; },
    get button() { return button; },
    get parseMoney() { return parseMoney; },
    get hydrateLiveDomain() { return hydrateLiveDomain; },
    get classById() { return classById; },
    get normalized() { return normalized; },
    get unzipStore() { return unzipStore; },
    get buildWorkbookBlob() { return buildWorkbookBlob; },
    get columnLetter() { return columnLetter; },
    get crmPeople() { return crmPeople; },
    get demoClassRosters() { return demoClassRosters; },
    get allDemoStudents() { return allDemoStudents; },
    get highlightedStudentName() { return highlightedStudentName; },
    get root() { return root; },
    get shell() { return shell; },
    get bind() { return bind; }, set bind(value) { bind = value; },
    get go() { return go; },
    get save() { return save; },
    get now() { return now; },
    get classCardStatusKey() { return classCardStatusKey; },
    get staffAdminStyle() { return staffAdminStyle; },
    get current() { return current; },
    get advisorClasses() { return advisorClasses; }, set advisorClasses(value) { advisorClasses = value; },
    get classCurriculumTasks() { return classCurriculumTasks; },
    get dueFor() { return dueFor; },
    get submissionStatusFor() { return submissionStatusFor; },
    get needsTeacherMarking() { return needsTeacherMarking; },
    get markingStatusFor() { return markingStatusFor; },
    get classProgressSession() { return classProgressSession; },
    get sessionDates() { return sessionDates; },
    get leaveCalendar() { return leaveCalendar; },
    get classDeliveryMode() { return classDeliveryMode; },
    get classCardPeople() { return classCardPeople; },
    get classCardProgressPercent() { return classCardProgressPercent; },
    get classCardStatus() { return classCardStatus; },
    get classDeliveryModeBadge() { return classDeliveryModeBadge; },
    get classCardDate() { return classCardDate; },
    get classCardSchedule() { return classCardSchedule; },
    get classCardCurriculumIdentity() { return classCardCurriculumIdentity; },
    get classSortSelect() { return classSortSelect; },
    get supabaseOnly() { return supabaseOnly; },
    get curriculumLevelLogo() { return curriculumLevelLogo; },
    get sessionNames() { return sessionNames; },
    get roster() { return roster; },
    get completionStats() { return completionStats; },
    get studentScores() { return studentScores; },
    get writingOverall() { return writingOverall; },
    get currentCurriculum() { return currentCurriculum; },
    get sessionName() { return sessionName; },
    get commitmentToggle() { return commitmentToggle; },
    get classUsesCurriculum() { return classUsesCurriculum; },
    get isCurriculumDeployment() { return isCurriculumDeployment; },
    get isCurrentClass() { return isCurrentClass; },
    get revisionLabelForClass() { return revisionLabelForClass; },
    get refreshLiveDomain() { return refreshLiveDomain; },
    get classCurriculum() { return classCurriculum; },
    get latestRealExam() { return latestRealExam; },
    get roundWriting() { return roundWriting; },
    get shortTaskTitle() { return shortTaskTitle; },
    get submissionModeFor() { return submissionModeFor; },
    get taskKinds() { return taskKinds; },
    get skill() { return skill; },
    get taskSourceVideoEmbed() { return taskSourceVideoEmbed; },
    get taskBuilderModal() { return taskBuilderModal; },
    get taskRolloutPayload() { return taskRolloutPayload; },
    get date() { return date; },
    get normalizeTaskKind() { return normalizeTaskKind; },
    get choiceGroupIdFor() { return choiceGroupIdFor; },
    get enrollmentCategory() { return enrollmentCategory; },
    get feedbackFor() { return feedbackFor; },
    get compactProgressTaskName() { return compactProgressTaskName; },
    get statusLabel() { return statusLabel; },
    get badge() { return badge; },
    get criteria() { return criteria; },
    get teacherLibrary() { return teacherLibrary; },
    get folderFiles() { return folderFiles; },
    get classLifecycle() { return classLifecycle; },
    get submissionVersionsFor() { return submissionVersionsFor; },
    get studentProfile() { return studentProfile; },
    get versionDate() { return versionDate; },
    get markingDueFor() { return markingDueFor; },
    get tasks() { return tasks; },
    get staffAlerts() { return staffAlerts; },
    get teacherLeaveClasses() { return teacherLeaveClasses; },
    get leaveDateLabel() { return leaveDateLabel; },
    get closeModalWithMotion() { return closeModalWithMotion; },
    get authenticatedAccount() { return authenticatedAccount; },
    get classProgressSummaryForStudent() { return classProgressSummaryForStudent; },
    get taskById() { return taskById; },
    get defaultClassId() { return defaultClassId; },
    get submissionKeyFor() { return submissionKeyFor; },
    get classTaskIdFor() { return classTaskIdFor; },
    get finishProgressButton() { return finishProgressButton; },
    get openTeacherDriveShareModal() { return openTeacherDriveShareModal; },
    get segmentedSessionRing() { return segmentedSessionRing; },
    get dateOnly() { return dateOnly; },
    get titleForRoute() { return titleForRoute; }, set titleForRoute(value) { titleForRoute = value; },
    get formatWritingDuration() { return formatWritingDuration; },
    get writingDurationFor() { return writingDurationFor; },
    get currentStudentId() { return currentStudentId; },
    get speakingVideoEmbed() { return speakingVideoEmbed; },
    get emojiChoices() { return emojiChoices; },
    get editorForRichTextTool() { return editorForRichTextTool; },
    get applyToTeacherFeedbackRanges() { return applyToTeacherFeedbackRanges; },
    get applyRichTextInlineStyle() { return applyRichTextInlineStyle; },
    get teacherFeedbackRangesFor() { return teacherFeedbackRangesFor; },
    get feedbackForVersion() { return feedbackForVersion; },
    get feedbackSelectedTexts() { return feedbackSelectedTexts; },
    get feedbackAnchorsForTexts() { return feedbackAnchorsForTexts; },
    get wt2StatusChip() { return wt2StatusChip; },
    get normalizeRichTextControls() { return normalizeRichTextControls; },
    get ensureRichDropdownToolbarButton() { return ensureRichDropdownToolbarButton; },
    get ensureRichDropdownEditControl() { return ensureRichDropdownEditControl; },
    get restoreRichTextSelection() { return restoreRichTextSelection; },
  };
  const persisted = JSON.parse(localStorage.getItem('ipu-v3-state') || '{}');
  // Production IPU is deliberately server-first.  Bundled sample records may
  // still exist in this source as a development reference, but they must never
  // be available to a real browser session.  An empty Supabase result is shown
  // as empty content, never replaced by a sample task, learner or class.
  const supabaseOnly = Boolean(authBridge?.enabled);
  // Assigned by the role-specific class progress renderers below. Keep this
  // binding in module scope so strict ES modules do not throw on assignment.
  let classProgressBySession;
  // Dangerous actions use one shared hold-to-confirm control. The hold state
  // stays on the DOM node so progress animation never rerenders the app.
  const holdStates=new WeakMap(),activeHoldButtons=new Set(),holdDuration=1000;
  const reducedMotion=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
  const updateHoldProgress=(button,value)=>button.style.setProperty('--hold',String(Math.max(0,Math.min(1,value))));
  const finishHold=button=>{
    const hold=holdStates.get(button);if(!hold||hold.done)return;
    hold.holding=false;hold.done=true;activeHoldButtons.delete(button);if(hold.frame)cancelAnimationFrame(hold.frame);
    button.classList.remove('is-holding','is-resetting');button.classList.add('is-done');updateHoldProgress(button,1);button.setAttribute('aria-label','Đã xác nhận');
    window.setTimeout(()=>{if(!button.isConnected)return;button.dataset.holdExecuted='true';button.dataset.holdDispatch='true';button.click();},reducedMotion()?0:260);
  };
  const cancelHold=(button,animate=true)=>{
    const hold=holdStates.get(button);if(!hold||!hold.holding)return;
    hold.holding=false;activeHoldButtons.delete(button);if(hold.frame)cancelAnimationFrame(hold.frame);
    button.classList.remove('is-holding');if(animate){button.classList.add('is-resetting');updateHoldProgress(button,0);window.setTimeout(()=>button.classList.remove('is-resetting'),230);}else updateHoldProgress(button,0);
  };
  const startHold=(button,source)=>{
    let hold=holdStates.get(button);if(button.disabled||hold?.done||hold?.holding)return;
    hold={holding:true,done:false,source,startedAt:performance.now(),frame:0};holdStates.set(button,hold);activeHoldButtons.add(button);
    button.classList.remove('is-resetting','is-done');button.classList.add('is-holding');button.setAttribute('aria-label','Đang giữ để xác nhận xoá');updateHoldProgress(button,0);
    const tick=now=>{if(!hold.holding||!button.isConnected)return;const progress=Math.min(1,(now-hold.startedAt)/holdDuration);updateHoldProgress(button,progress);if(progress>=1){finishHold(button);return;}hold.frame=requestAnimationFrame(tick);};
    hold.frame=requestAnimationFrame(tick);
  };
  window.addEventListener('pointerdown',event=>{const button=event.target.closest?.('.hold-ring');if(!button)return;event.preventDefault();startHold(button,`pointer:${event.pointerId}`);},true);
  window.addEventListener('pointerup',event=>{const button=event.target.closest?.('.hold-ring');if(!button)return;const hold=holdStates.get(button);if(!hold?.holding||!hold.source.startsWith('pointer:'))return;event.preventDefault();if(performance.now()-hold.startedAt>=holdDuration)finishHold(button);else cancelHold(button);},true);
  window.addEventListener('pointercancel',event=>{const button=event.target.closest?.('.hold-ring');if(button)cancelHold(button);},true);
  window.addEventListener('pointerleave',event=>{const button=event.target.closest?.('.hold-ring'),hold=button&&holdStates.get(button);if(button&&event.target===button&&!button.contains(event.relatedTarget)&&hold?.holding&&hold.source.startsWith('pointer:'))cancelHold(button);},true);
  window.addEventListener('keydown',event=>{const button=event.target.closest?.('.hold-ring');if(!button||!['Enter',' '].includes(event.key))return;event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)startHold(button,`key:${event.key}`);},true);
  window.addEventListener('keyup',event=>{const button=event.target.closest?.('.hold-ring'),hold=button&&holdStates.get(button);if(!button||!hold?.holding||hold.source!==`key:${event.key}`)return;event.preventDefault();event.stopImmediatePropagation();if(performance.now()-hold.startedAt>=holdDuration)finishHold(button);else cancelHold(button);},true);
  window.addEventListener('click',event=>{const button=event.target.closest?.('.hold-ring');if(!button)return;if(button.dataset.holdDispatch==='true'){delete button.dataset.holdDispatch;return;}event.preventDefault();event.stopImmediatePropagation();},true);
  window.addEventListener('contextmenu',event=>{if(event.target.closest?.('.hold-ring')){event.preventDefault();event.stopImmediatePropagation();}},true);
  window.addEventListener('dragstart',event=>{if(event.target.closest?.('.hold-ring'))event.preventDefault();},true);
  window.addEventListener('blur',()=>{for(const button of activeHoldButtons)cancelHold(button);});
  const openHoldDeleteDialog=(title,description,label,action,extra='')=>modal(`<section class="hold-delete-dialog"><p class="eyebrow">XÁC NHẬN XÓA</p><h2>${escape(title)}</h2><p>${escape(description)}</p><div class="modal-actions"><button type="button" class="btn outline" data-action="close-modal">Quay lại</button>${holdConfirmButton(label,action,extra)}</div></section>`);
  teacherModule?.installHoldDeleteComment(sharedScope);
  advisorModule?.installCrmTaskDeleteGuard(sharedScope);
  teacherModule?.installHoldDeleteTemplate(sharedScope);
  window.addEventListener('click',async event=>{const trigger=event.target.closest?.('[data-action="mark-class-cared"]');if(!trigger)return;event.preventDefault();event.stopImmediatePropagation();if(trigger.disabled)return;const record=database.classes.find(item=>item.id===trigger.dataset.classId);if(!record)return;if(!state.authenticated||!authBridge?.enabled){notify('Hãy đăng nhập để ghi nhận trạng thái chăm sóc trên IPU.');return;}trigger.disabled=true;try{const at=new Date().toISOString();await authBridge.updateClass({classId:record.id,upsellCaredAt:at,upsellCaredBy:state.accountId||null});record.upsellCaredAt=at;record.upsellCaredBy=state.accountId||null;render();notify(`Đã ghi nhận chăm sóc lớp ${record.name}; lớp này sẽ không còn hiện trong nhắc kết khóa.`);}catch(error){trigger.disabled=false;notify(error.message||'Không thể ghi nhận chăm sóc lớp. Nếu Supabase báo thiếu cột, hãy chạy SQL migration được cung cấp.');}},true);
  // Signed-in accounts must start from shared Supabase rows, never another
  // browser's stale local demo database. UI-only preferences remain local.
  // Business data never comes from, or is written to, this browser.  The
  // bundled records below are visual seed data only; authenticated users are
  // hydrated from Supabase.
  const storedDatabase = {};
  const database = {
    users: [...Object.entries(roleMeta).map(([role,user])=>({id:`user-${role}`,role,name:user.name,email:`${role}@ipu.local`})),...demoTeachers.map(teacher=>({id:teacher.id,role:'teacher',name:teacher.name,email:`${teacher.id}@ipu.local`}))],
    curricula: {
      'write-speak-60': {id:'write-speak-60',name:'Write Speak 6.0',sessions:42,tasks:workbookTasks},
      'pre-write-speak-50': {id:'pre-write-speak-50',name:'Pre Write–Speak 5.0',sessions:25,version:'1.0',tasks:preWriteSpeak50Tasks,sessionNames:{}}
    },
    classes: [{id:'class-ws-k12',name:'Write–Speak K12',curriculumId:'write-speak-60',schedule:[1,3,5],calendar:{holidays:[],teacherLeave:[]}}],
    globalCalendarEntries: [],
    teacherLeaveEntries: [],
    classHolidayEntries: [],
    enrollments: roster.map(student=>({classId:'class-ws-k12',studentId:student.id,category:'single_course'})),
    classTasks: [{id:'teacher-extra-overview',classId:'class-ws-k12',classTaskId:'class-ws-k12::teacher-extra-overview',session:13,type:'wt1',title:'Luyện Overview bổ sung · bài giao thêm lớp K12',instructions:'Viết một đoạn Overview cho biểu đồ đã học trên lớp.',status:'marked',source:'teacher_extra'},{id:'teacher-extra-speaking',classId:'class-ws-k12',classTaskId:'class-ws-k12::teacher-extra-speaking',session:13,type:'speaking',title:'Video Speaking Part 2 · bài giao thêm lớp K12',instructions:'Nộp video Speaking bổ sung theo hướng dẫn của Giáo viên.',status:'marked',source:'teacher_extra'}], studentExtraTasks: [], taskEdits: {},
    submissions: { 'HV-001': {drafts:{'wt1-city':''},videos:{},versions:{}} },
    feedback: {'wt2-tech':{score:'6.0',comment:'Bài viết có cấu trúc rõ ràng. Hãy chú ý đa dạng cấu trúc câu ở Body 2.',criteria:['Grammar Range & Accuracy','Coherence & Cohesion']}},
    markingStatuses: {'HV-001:wt2-tech':{publishedAt:'2026-07-26T10:00:00+07:00',teacherId:'user-teacher'},'HV-001:teacher-extra-overview':{publishedAt:'2026-07-27T10:00:00+07:00',teacherId:'user-teacher'},'HV-001:teacher-extra-speaking':{publishedAt:'2026-07-27T10:00:00+07:00',teacherId:'user-teacher'}},
    certificates: {'HV-001': {name:''}},
    studentProfiles: Object.fromEntries(roster.map((student,index)=>[student.id,{studentCode:student.id,email:`${student.id.toLowerCase()}@ipu.vn`,phone:`09${index+1}2345678`,status:'Đang học',note:index===2?'Cần được nhắc bài sớm; đang cân đối lịch làm việc.':index===3?'Đã hẹn trao đổi riêng về tiến độ và cam kết.':'',needsSpecialAttention:false,plannedExam:index===0?'2026-08-18':index===2?'2026-08-26':''}])),
    assessments: {
      'HV-001': {S2:6.0,S3:6.5,W31:6.0,W32:6.5,L1:6.0,R1:6.5},
      'HV-002': {S2:5.5,S3:6.0,W31:5.5,W32:6.0},
      'HV-003': {S2:5.0,S3:5.5,W31:5.0,W32:5.5,L1:5.5,R1:5.5},
      'HV-004': {S2:5.5,S3:5.5,W31:5.0,W32:5.0}
    },
    ...storedDatabase
  };
  if(supabaseOnly){
    // Clear every bundled record before the first render.  Hydration below is
    // the only path that may populate these business collections.
    database.users=[];
    database.curricula={};
    database.classes=[];
    database.enrollments=[];
    database.classTasks=[];
    database.submissions={};
    database.feedback={};
    database.markingStatuses={};
    database.feedbackBySubmission={};
    database.certificates={};
    database.certificateTemplates={};
    database.studentProfiles={};
    database.assessments={};
    database.realExamHistory=[];
    database.examAssignments={};
    database.classMembershipHistory=[];
    database.teacherClassHistory=[];
    database.classResources={};
    database.teacherDocuments={};
    database.classResourceFolderLinks={};
    database.curriculumDeadlineRules={};
    // CRM is business data as well.  Do not let the admission/payment sample
    // rows survive while the rest of the live domain waits for Supabase.
    database.crm={people:{}};
    Object.keys(examPapers).forEach(key=>delete examPapers[key]);
    // Do not merely hide the sample people: remove every runtime fallback so
    // no legacy view can accidentally render a learner, class roster or staff
    // record that did not come from Supabase.
    roster=[];
    allDemoStudents.splice(0);
    demoTeachers.splice(0);
    Object.keys(demoClassRosters).forEach(id=>delete demoClassRosters[id]);
  }
  // Older demo sessions can contain partial records from earlier structures.
  // Normalise them before any view reads the shared data pool, rather than
  // allowing one stale field to stop the entire app from rendering.
  database.users = Array.isArray(database.users) ? database.users : [];
  database.classes = Array.isArray(database.classes) ? database.classes : [];
  database.enrollments = Array.isArray(database.enrollments) ? database.enrollments : [];
  database.classTasks = Array.isArray(database.classTasks) ? database.classTasks : [];
  database.studentExtraTasks = Array.isArray(database.studentExtraTasks) ? database.studentExtraTasks : [];
  database.globalCalendarEntries = Array.isArray(database.globalCalendarEntries) ? database.globalCalendarEntries : [];
  database.teacherLeaveEntries = Array.isArray(database.teacherLeaveEntries) ? database.teacherLeaveEntries : [];
  database.classHolidayEntries = Array.isArray(database.classHolidayEntries) ? database.classHolidayEntries : [];
  database.curricula = database.curricula && typeof database.curricula === 'object' ? database.curricula : {};
  // Keep newly shipped master curricula available even for browsers that still
  // hold an older local demo database.
  if(!supabaseOnly) database.curricula['pre-write-speak-50'] ||= {id:'pre-write-speak-50',name:'Pre Write–Speak 5.0',sessions:25,version:'1.0',tasks:JSON.parse(JSON.stringify(preWriteSpeak50Tasks)),sessionNames:{}};
  database.submissions = database.submissions && typeof database.submissions === 'object' ? database.submissions : {};
  database.feedback = database.feedback && typeof database.feedback === 'object' ? database.feedback : {};
  database.feedbackDrafts = database.feedbackDrafts && typeof database.feedbackDrafts === 'object' ? database.feedbackDrafts : {};
  database.markingStatuses = database.markingStatuses && typeof database.markingStatuses === 'object' ? database.markingStatuses : {};
  database.certificates = database.certificates && typeof database.certificates === 'object' ? database.certificates : {};
  database.studentProfiles = database.studentProfiles && typeof database.studentProfiles === 'object' ? database.studentProfiles : {};
  database.assessments = database.assessments && typeof database.assessments === 'object' ? database.assessments : {};
  database.rosters = database.rosters && typeof database.rosters === 'object' ? database.rosters : {};
  const learnerSubmission = database.submissions['HV-001'] ||= {drafts:{},videos:{},versions:{}};
  if(!supabaseOnly) Object.values(database.curricula).forEach(curriculum=>{const task=curriculum.tasks?.find(item=>item.id==='ws-6-12');if(task)task.type='speaking';});
  const demoSubmissionStatuses={
    'HV-001':{'s4-video1':'submitted','wt2-tech':'late','teacher-extra-overview':'submitted','teacher-extra-speaking':'submitted'},
    'HV-002':{'s4-video1':'late','wt1-city':'submitted','teacher-extra-speaking':'late'},
    'HV-003':{'wt2-tech':'submitted','wt1-city':'late','teacher-extra-overview':'submitted'},
    'HV-004':{'s4-video1':'submitted','wt2-tech':'late'},
    'HV-005':{'s4-video1':'submitted','wt1-city':'submitted'},
    'HV-006':{'s4-video1':'late','wt2-tech':'late'},
    'HV-007':{'s4-video1':'submitted','wt1-city':'submitted','wt2-tech':'submitted'},
    'HV-008':{'s4-video1':'submitted','teacher-extra-speaking':'late'},
    'HV-009':{'wt1-city':'late','teacher-extra-overview':'submitted'},
    'HV-010':{'s4-video1':'submitted','wt2-tech':'submitted'}
  };
  database.enrollments ||= [];
  if(!supabaseOnly) Object.entries(demoClassRosters).forEach(([classId,classStudents])=>classStudents.forEach((student,index)=>{if(!database.enrollments.some(item=>item.classId===classId&&item.studentId===student.id))database.enrollments.push({classId,studentId:student.id,category:index%4===0?'learning_path':'single_course'});const submission=database.submissions[student.id] ||= {drafts:{},videos:{},versions:{},statuses:{}};submission.statuses ||= {};Object.entries(demoSubmissionStatuses[student.id]||{}).forEach(([taskId,status])=>submission.statuses[taskId] ||= status);}));
  database.certificates ||= {};
  if(!supabaseOnly) database.certificates['HV-001'] ||= {name:''};
  database.certificateTemplates ||= {};
  if(!supabaseOnly) database.certificateTemplates['certificate-write-speak-60'] ||= {
    id:'certificate-write-speak-60',
    curriculumId:'write-speak-60',
    name:'Chứng chỉ Write Speak 6.0',
    fileName:'CERTIFICATE IPU - LỚP R&L QUÀ TẶNG CUỐI KHOÁ.pdf',
    frontPreview:'./assets/certificate-template.png?v=3',
    backPreview:'./assets/certificate-template-page2.png?v=1',
    fields:{name:{font:'Cormorant Garamond',style:'italic',size:74},completionDate:{font:'Arapey',size:88}}
  };
  if(!supabaseOnly) Object.values(database.curricula).forEach(curriculum=>{
    if(curriculum.id==='write-speak-60')curriculum.certificateTemplateId ||= 'certificate-write-speak-60';
  });
  database.studentProfiles ||= {};
  if(!supabaseOnly) allDemoStudents.forEach((student,index)=>{database.studentProfiles[student.id] ||= {studentCode:student.id,email:`${student.id.toLowerCase()}@ipu.vn`,phone:`09${String(index+1).padStart(2,'0')}345678`,status:'Đang học',note:'',commitmentText:'',needsSpecialAttention:false,plannedExam:'',plannedExamUpdatedBy:''};database.studentProfiles[student.id].needsSpecialAttention ||= false;database.studentProfiles[student.id].commitmentText ||= index===0?'Cam kết đạt IELTS 5.0 khi kết thúc khóa.':'';if(database.studentProfiles[student.id].plannedExam&&!database.studentProfiles[student.id].plannedExamUpdatedBy)database.studentProfiles[student.id].plannedExamUpdatedBy='Tư vấn';});
  database.assessments ||= {};
  if(!supabaseOnly) allDemoStudents.forEach(student=>database.assessments[student.id] ||= {});
  database.realExamHistory = Array.isArray(database.realExamHistory) ? database.realExamHistory : [];
  // A real exam is an event, so it is never overwritten. Course assessments
  // stay in `assessments` and can be corrected freely.
  if(!supabaseOnly&&!database.realExamHistory.some(item=>item.studentId==='HV-001')) database.realExamHistory.push({
    id:'real-exam-seed-1',studentId:'HV-001',examDate:'2026-05-24',scores:{L:6.0,R:6.5,W:6.0,S:6.0},createdBy:'Tư vấn'
  });
  if(!supabaseOnly) Object.values(database.curricula).forEach(curriculum=>{
    (curriculum.tasks||[]).forEach(task=>{
      if(typeof task.requiresTeacherMarking!=='boolean'){
        const title=String(task.title||'').toLowerCase();
        // The curriculum owns this decision. Speaking is the only current
        // default that must always be marked; every other task can be changed
        // explicitly by Team Aca in the task editor.
        task.requiresTeacherMarking=task.type==='speaking';
      }
    });
  });
  if(!supabaseOnly){
    if(!database.classTasks.some(task=>task.id==='teacher-extra-overview'))database.classTasks.push({id:'teacher-extra-overview',session:13,type:'wt1',title:'Luyện Overview bổ sung · bài giao thêm lớp K12',instructions:'Viết một đoạn Overview cho biểu đồ đã học trên lớp.',status:'marked',source:'teacher_extra'});
    if(!database.classTasks.some(task=>task.id==='teacher-extra-speaking'))database.classTasks.push({id:'teacher-extra-speaking',session:13,type:'speaking',title:'Video Speaking Part 2 · bài giao thêm lớp K12',instructions:'Nộp video Speaking bổ sung theo hướng dẫn của Giáo viên.',status:'marked',source:'teacher_extra'});
    database.feedback['teacher-extra-overview'] ||= {score:'6.5',comment:'Overview đã nêu được xu hướng chính. Hãy bổ sung một phép so sánh nổi bật.',criteria:['Task Achievement','Coherence & Cohesion']};
    database.feedback['teacher-extra-speaking'] ||= {score:'6.0',comment:'Ý tưởng rõ ràng. Hãy nối ý mượt hơn và chú ý phát âm âm cuối.',criteria:['Fluency & Coherence','Pronunciation']};
  }
  database.markingStatuses ||= {};
  database.feedbackBySubmission ||= {};
  Object.keys(database.markingStatuses).forEach(key=>{const taskId=key.slice(key.indexOf(':')+1);database.feedbackBySubmission[key] ||= database.feedback[taskId] || {score:'—',comment:'Giáo viên đã hoàn tất nhận xét.',criteria:[]};});
  const classRecord = database.classes.find(item=>item.id==='class-ws-k12') || {calendar:{holidays:[],teacherLeave:[]}};
  const liveTaskType = task => {
    const kind = String(task.task_kind || task.taskKind || '').toLowerCase().trim().replace(/[\s-]+/g,'_');
    const data = task.task_data || {};
    // The catalog kind is authoritative. task_data.type is legacy, duplicated
    // metadata and can disagree with the task kind saved by Academic.
    const catalogKind=normalizeTaskKind(task.task_kind||task.taskKind||data.taskKind||'',task);
    const catalogType=taskKinds[catalogKind]?.type;
    if(catalogType)return catalogType;
    if (data.type) return data.type;
    // class_tasks stores the compact kinds `wt1` / `wt2`, while curriculum
    // authoring can store the longer names. Both must open the Writing
    // marking surface, rather than falling through to a generic resource.
    if (['wt1','writing_task_1','writingtask1','task_1'].includes(kind) || kind.includes('writing_task_1')) return 'wt1';
    if (['wt2','writing_task_2','writingtask2','task_2','finalwriting','final_writing'].includes(kind) || kind.includes('writing_task_2')) return 'wt2';
    if (['finalspeaking','final_speaking'].includes(kind)) return 'speaking';
    if (['ksmm','personal','slides'].includes(kind)) return 'document';
    if (kind.includes('cambridge') || /giải đề/i.test(task.title||'')) return 'rl';
    if (kind.includes('reading')) return 'rl';
    if (kind.includes('quizlet')) return 'quizlet';
    if (kind.includes('speaking')) return 'speaking';
    if (kind.includes('document') || kind.includes('writing')) return 'writing';
    return 'resource';
  };
  const hydrateLiveDomain = snapshot => {
    // Learners are intentionally allowed to read only the curriculum copy
    // assigned to their own class.  They may therefore receive no master
    // curriculum/revision rows at all under RLS.  Do not abort hydration in
    // that case: `class_tasks` is the learner's authoritative course content
    // and must replace the browser demo fallback on every login.
    if (!snapshot) return;
    // The Academic-managed catalog is the single source of task labels and
    // interaction templates. Register it before mapping any task row so a
    // newly-created type is immediately usable across all roles.
    (snapshot.taskTypes || []).filter(item=>item.active !== false).forEach(registerTaskType);
    const taskFor = task => ({
      // `id` stays as the human-readable task code for routes and labels.
      // `remoteTaskId` is the immutable Supabase class_tasks UUID used for
      // submissions, versions and feedback. Never use a display code as a
      // persistence key: the same task can appear in many different classes.
      // PostgreSQL rows can arrive with session_number represented as a
      // string.  Keep this as a number in the UI domain so B2 is always
      // ordered before B15 in every class, role and marking view.
      id: task.task_code, remoteTaskId: task.id || null, session: task.source === 'student_extra' ? 999 : Number(task.session_number), type: liveTaskType({...task, task_kind:normalizeTaskKind(task.task_data?.taskKind || task.task_kind,task)}), taskKind: normalizeTaskKind(task.task_data?.taskKind || task.task_kind,task), taskData: task.task_data || {}, title: task.title,
      shortTitle: task.short_title || task.title, instructions: task.task_data?.instructions || task.instructions_html || '',
      resource: task.resource_url ? { label: 'Mở tài liệu', url: task.resource_url } : null,
      video: task.task_data?.video || null,
      // The path is persisted; the signed URL is display-only. Separating
      // them prevents a later edit from saving an expired viewing URL.
      promptImagePath: task.prompt_image_path || task.task_data?.promptImagePath || '',
      promptImage: task.prompt_image_signed_url || task.prompt_image_path || task.task_data?.promptImage || '', minWords: task.minimum_words,
      hints: task.task_data?.hints || '', templateHtml: task.task_data?.templateHtml || '',
      promptHtml: task.task_data?.promptHtml || '', questionHtml: task.task_data?.questionHtml || '',
      requiresTeacherMarking: task.requires_teacher_marking, commitmentEligible: task.commitment_eligible,
      pathwayOnly: Boolean(task.task_data?.pathwayOnly), exam: task.is_exam,
      examCodes: task.task_data?.examCodes || null, deadline: task.submit_due_at || null, markDueAt: task.mark_due_at || null,
      archived: Boolean(task.archived_at), archivedAt: task.archived_at || null,
      // This timestamp comes from the persisted curriculum_tasks row.  It is
      // used in the Academic UI as proof of the last server-confirmed save,
      // rather than relying on a revision's creation label.
      updatedAt: task.updated_at || task.created_at || null, createdAt: task.created_at || null,
      source: task.source === 'teacher_extra' ? 'teacher_extra' : task.source === 'student_extra' ? 'student_extra' : 'master', ownerStudentId: task.owner_student_id || null, classId: task.class_id,
    });
    const sessionTitles = Object.fromEntries((snapshot.sessions || []).map(item => [`${item.revision_id}:${item.session_number}`, item.title]));
    // Keep the complete revision ledger in memory for the Academic workspace.
    // This is rendered directly from the current Supabase snapshot, never
    // inferred from bundled sample data or a browser cache.
    database.curriculumRevisions = (snapshot.revisions || []).map(item => ({
      id: item.id,
      curriculumId: item.curriculum_id,
      label: item.version_label,
      status: item.status,
      note: item.change_note || '',
      createdAt: item.created_at,
      publishedAt: item.published_at || null,
    }));
    const masterByRevision = {};
    (snapshot.curriculumTasks || []).forEach(task => (masterByRevision[task.revision_id] ||= []).push(taskFor(task)));
    (snapshot.curricula || []).forEach(curriculum => {
      // Team Aca must reopen the newest working revision, including a draft
      // created for an upcoming update.  Classes never infer this value:
      // each class explicitly stores curriculum_revision_id, so choosing the
      // authoring revision here cannot change any learner's assigned content.
      // Other roles only use their class copy below and keep the published
      // revision as the catalog default.
      const revision = (snapshot.revisions || [])
        .filter(item => item.curriculum_id === curriculum.curriculum_id)
        .sort((left, right) => {
          const priority = value => value.status === 'archived' ? 1 : 0;
          return priority(left) - priority(right) || String(right.created_at || '').localeCompare(String(left.created_at || ''));
        })[0];
      if (!revision) return;
      // Supabase is authoritative.  Never merge a missing row with a bundled
      // task: a missing record must remain visibly empty until Team Aca adds it.
      const demoCurriculum = supabaseOnly ? null : database.curricula[curriculum.curriculum_id];
      const realTasks = masterByRevision[revision.id] || [];
      const realTasksByCode = new Map(realTasks.filter(task => task.id).map(task => [task.id, task]));
      const demoTasks = demoCurriculum?.tasks || [];
      const mergedTasks = supabaseOnly ? realTasks : [
        ...demoTasks.map(task => {
          const liveTask = realTasksByCode.get(task.id);
          if (!liveTask) return task;
          realTasksByCode.delete(task.id);
          return { ...task, ...liveTask, taskData: { ...(task.taskData || {}), ...(liveTask.taskData || {}) } };
        }),
        ...realTasksByCode.values(),
      ];
      const liveSessionNames = Object.fromEntries(Array.from({ length: curriculum.session_count }, (_, index) => [
        index + 1,
        sessionTitles[`${revision.id}:${index + 1}`] || `Buổi ${index + 1}`,
      ]));
      database.curricula[curriculum.curriculum_id] = {
        ...(demoCurriculum || {}), id: curriculum.curriculum_id, name: curriculum.name,
        levelName: curriculum.level_name || demoCurriculum?.levelName || '', sessions: curriculum.session_count,
        version: revision.version_label, revisionId: revision.id, tasks: mergedTasks,
        sessionNames: { ...(demoCurriculum?.sessionNames || {}), ...liveSessionNames },
      };
    });
    if (snapshot.classes?.length) {
      database.classes = snapshot.classes.map(item => ({
        id: item.class_id, name: item.name, curriculumId: item.curriculum_id, revisionId: item.curriculum_revision_id,
        importDraft:Boolean(item.is_draft), deliveryMode:item.delivery_mode||'', classShift:item.class_shift||null,
        schedule: item.schedule_days, startDate: item.starts_on, endDate: item.ends_on, status: item.status,
        teacherAccountId: item.teacher_account_id, advisorAccountId: item.primary_advisor_account_id,
        // Compatibility aliases keep existing role-aware views tied to the
        // immutable Supabase account UUID, never to a display name.
        teacherId: item.teacher_account_id, advisorId: item.primary_advisor_account_id,
        learningStatus: ['completed','cancelled'].includes(item.status) ? item.status : item.learning_status, currentSession: item.current_session || 0, createdAt: item.created_at || null, teacherName: item.teacher_name_snapshot || 'Chưa phân công',
        upsellCaredAt: item.upsell_cared_at || null, upsellCaredBy: item.upsell_cared_by || null,
        advisorName: item.advisor_name_snapshot || 'Chưa phân công', calendar: { holidays: [], teacherLeave: [] },
      }));
      database.globalCalendarEntries = (snapshot.calendar || []).filter(item => item.scope === 'global').map(item => ({ id: item.id, label: item.title, start: item.starts_on, end: item.ends_on, exceptClassIds: item.exception_class_ids || [] }));
      database.teacherLeaveEntries = (snapshot.calendar || []).filter(item => item.scope === 'teacher_leave').map(item => ({ id: item.id, teacherId: item.teacher_account_id, classIds: item.class_id ? [item.class_id] : [], start: item.starts_on, end: item.ends_on, note: item.title }));
      (snapshot.calendar || []).filter(item => item.scope === 'class' && item.class_id).forEach(item => {
        const record=database.classes.find(row => row.id === item.class_id); if (!record) return;
        const blocked=[],cursor=new Date(`${item.starts_on}T12:00:00Z`),end=new Date(`${item.ends_on}T12:00:00Z`);
        while(cursor<=end){blocked.push(cursor.toISOString().slice(0,10));cursor.setUTCDate(cursor.getUTCDate()+1);}
        record.calendar.holidays.push(...blocked);
      });
      (snapshot.calendar || []).filter(item => item.scope === 'teacher_leave').forEach(item => {
        const blocked=[],cursor=new Date(`${item.starts_on}T12:00:00Z`),end=new Date(`${item.ends_on}T12:00:00Z`);
        while(cursor<=end){blocked.push(cursor.toISOString().slice(0,10));cursor.setUTCDate(cursor.getUTCDate()+1);}
        database.classes.filter(record => record.teacherAccountId === item.teacher_account_id&&(!item.class_id||record.id===item.class_id)).forEach(record => record.calendar.teacherLeave.push(...blocked));
      });
    }
    const students = Object.fromEntries((snapshot.students || []).map(item => [item.student_id, item]));
    // The live identity directory replaces the bundled learner list.
    database.students = students;
    database.enrollments = (snapshot.enrollments || []).map(item => ({ classId: item.class_id, studentId: item.student_id, category: item.category, status: item.status, joinedAt: item.joined_at || null }));
    database.rosters = {};
    database.enrollments.forEach(entry => {
      const student = students[entry.studentId];
      if (!student) return;
      (database.rosters[entry.classId] ||= []).push({ id: entry.studentId, name: student.full_name, status: student.profile_status || 'Đang học', joinedAt:entry.joinedAt, submitted: 0, onTime: 0, late: 0 });
    });
    // Compatibility for a few older presentation components.  The array is
    // rebuilt exclusively from the current Supabase snapshot; it can never
    // retain a bundled demo learner after login, refresh or sign-out.
    roster=Object.values(students).map(student=>({id:student.student_id,name:student.full_name||student.student_id,status:student.profile_status||'Đang học',submitted:0,onTime:0,late:0}));
    const examPlansByStudent = Object.fromEntries((snapshot.examPlans || []).map(item => [item.student_id, item]));
    Object.values(students).forEach(student => {
      const examPlan = examPlansByStudent[student.student_id];
      database.studentProfiles[student.student_id] = { studentCode: student.student_id, accountId: student.account_id || null, email: student.email || '', phone: student.phone || '', status: student.profile_status, note: student.notable_information || '', commitmentText: student.commitment_text || '', needsSpecialAttention: Boolean(student.needs_special_attention), plannedExam: examPlan?.planned_exam_on || '', plannedExamUpdatedBy: examPlan?.updated_by ? 'Đã cập nhật trên IPU' : '' };
    });
    database.classTasks = (snapshot.classTasks || []).filter(item => item.source === 'teacher_extra').map(taskFor);
    database.studentExtraTasks = (snapshot.classTasks || []).filter(item => item.source === 'student_extra').map(taskFor);
    // Rebuild localized curricula from the server on every refresh. Keeping a
    // prior browser copy here could otherwise display a class edit that was
    // already changed or removed on another device. A class is pinned to its
    // own `curriculum_revision_id`: it must never inherit the newest Academic
    // authoring version merely because its local class copy is incomplete.
    database.classCurricula = {};
    (snapshot.classes || []).forEach(classRow => {
      // A class reads its localized task records first.  Older localized
      // records can legitimately be missing an optional field introduced
      // later (notably prompt_image_path).  In that case inherit the field
      // from the exact master revision assigned to the class, rather than
      // falling back to a demo visual or leaving the student prompt blank.
      // A non-empty class value always wins, so a future class-specific edit
      // remains intact.
      const masterTasksForClassRevision = masterByRevision[classRow.curriculum_revision_id] || [];
      const localized = (snapshot.classTasks || [])
        .filter(task => task.class_id === classRow.class_id && task.source === 'master')
        .map(task => {
          const localizedTask = taskFor(task);
          const masterTask = masterTasksForClassRevision.find(item => item.id === localizedTask.id);
          const deletedFromCurriculum = Boolean(localizedTask.archivedAt || masterTask?.archivedAt);
          if (!masterTask) return deletedFromCurriculum ? { ...localizedTask, archived:false, deletedFromCurriculum:true, commitmentEligible:false } : localizedTask;
          return {
            ...localizedTask,
            promptImagePath: localizedTask.promptImagePath || masterTask.promptImagePath || '',
            promptImage: localizedTask.promptImage || masterTask.promptImage || '',
            taskData: { ...(masterTask.taskData || {}), ...(localizedTask.taskData || {}) },
            archived: deletedFromCurriculum ? false : localizedTask.archived,
            deletedFromCurriculum,
            commitmentEligible: deletedFromCurriculum ? false : localizedTask.commitmentEligible,
          };
        });
      database.classCurricula[classRow.class_id] = {
        taskEdits: {},
        addedTasks: [],
        hiddenTaskIds: [],
        hiddenTasks: {},
        // An empty list is meaningful in the live domain. Do not replace it
        // with whichever master version happens to be open in the browser.
        baseTasks: localized,
        baseRevisionId: classRow.curriculum_revision_id,
      };
    });
    database.submissions = {};
    const classTaskById = Object.fromEntries((snapshot.classTasks || []).map(item => [item.id, item]));
    const submissionById = Object.fromEntries((snapshot.submissions || []).map(item => [item.id, item]));
    (snapshot.submissions || []).forEach(submission => {
      const task = classTaskById[submission.class_task_id]; if (!task) return;
      const classTaskId = task.id;
      const record = database.submissions[submission.student_id] ||= { drafts: {}, videos: {}, versions: {}, statuses: {}, draftDurations: {} };
      record.lockedAt = submission.locked_at || null;
      record.statuses[classTaskId] = submission.status === 'late' ? 'late' : submission.status === 'submitted' ? 'submitted' : submission.status === 'draft' ? 'missing' : submission.status;
      record.drafts[classTaskId] = submission.draft_content_html || '';
      record.rlScores ||= {};
      const savedCambridgeScores=submission.draft_metadata?.cambridgeScores;
      if(savedCambridgeScores&&typeof savedCambridgeScores==='object')record.rlScores[classTaskId]={reading:savedCambridgeScores.reading??null,listening:savedCambridgeScores.listening??null};
      record.draftDurations[classTaskId] = Number(submission.draft_elapsed_seconds || 0);
      const versions=(snapshot.versions || []).filter(version => version.submission_id === submission.id).sort((a,b) => a.version_number - b.version_number).map(version => ({ id: version.id, version: version.version_number, text: version.content_html || '', submittedAt: version.submitted_at, durationSeconds: version.elapsed_seconds ?? version.duration_seconds ?? null, submittedVideoUrl: version.submitted_video_url, submittedLinkUrl: version.submitted_link_url, metadata:version.metadata||{}, promptText:version.metadata?.promptText||'', signedExtraImages:version.signed_extra_images||[] }));
      record.versions[classTaskId] = versions;
      // The submission row intentionally stores only current status/content.
      // For Speaking, the latest immutable version is therefore the source of
      // truth for the preview a learner sees after a refresh or a new login.
      const latestVideo=[...versions].reverse().find(version=>version.submittedVideoUrl)?.submittedVideoUrl;
      if(latestVideo) record.videos[classTaskId]=latestVideo;
    });
    database.externalSubmissionReviews = Object.fromEntries((snapshot.externalSubmissionReviews || []).map(item => [item.submission_version_id, item]));
    database.classTaskProgressOverrides = Object.fromEntries((snapshot.classTaskProgressOverrides || []).map(item => [`${item.student_id}:${item.class_task_id}`, item]));
    database.markingStatuses = {};
    database.feedbackBySubmission = {};
    database.feedbackByVersion = {};
    database.feedbackDrafts = {};
    (snapshot.feedback || []).forEach(item => {
      const submission = submissionById[item.submission_id], task = submission && classTaskById[submission.class_task_id];
      if (!submission || !task) return;
      const key = `${submission.student_id}:${task.id}`;
      const version = (snapshot.versions || []).find(row => row.id === item.submission_version_id)
        || (snapshot.versions || []).filter(row => row.submission_id === submission.id).sort((a,b) => b.version_number - a.version_number)[0]
        || null;
      const versionKey = `${key}:${version?.id || item.submission_version_id || item.id}`;
      const feedbackCriteria = (snapshot.focusCriteria || []).filter(row => row.feedback_id === item.id).map(row => row.criterion);
      database.markingStatuses[key] = { publishedAt: item.published_at, teacherId: item.teacher_account_id };
      const feedbackAudio=(snapshot.speakingFeedbackAudio||[]).find(row=>row.feedback_id===item.id);
      const feedbackRecord = { id:item.id, comment:item.content_html, editedHtml:item.content_html, audioUrl:feedbackAudio?.signed_url||null, audioDurationSeconds:feedbackAudio?.duration_seconds||null, criteria:feedbackCriteria, comments:(snapshot.feedbackComments || []).filter(row => row.feedback_id === item.id), versionId:version?.id || item.submission_version_id || null, versionNumber:version?.version_number || null, submittedAt:version?.submitted_at || null, originalHtml:version?.content_html || '' };
      database.feedbackByVersion[versionKey] = feedbackRecord;
      const current = database.feedbackBySubmission[key];
      if (!current || String(feedbackRecord.submittedAt || '').localeCompare(String(current.submittedAt || '')) >= 0) database.feedbackBySubmission[key] = feedbackRecord;
    });
    (snapshot.feedbackDrafts || []).forEach(item => {
      database.feedbackDrafts[`${item.teacher_account_id}:${item.submission_version_id}`] = {
        contentHtml:item.content_html||'', criteria:item.criteria||[], comments:Array.isArray(item.comments)?item.comments:[], updatedAt:item.updated_at||null,
      };
    });
    database.assessments = {};
    (snapshot.scores || []).forEach(score => ((database.assessments[score.student_id] ||= {})[score.score_key] = Number(score.score)));
    database.realExamHistory = (snapshot.realExams || []).map(item => ({ studentId: item.student_id, examDate: item.exam_date, scores: { L: Number(item.listening), R: Number(item.reading), W: Number(item.writing), S: Number(item.speaking) } }));
    database.crm = { people: {} };
    // Archived CRM records are retained in Supabase for audit/history, but
    // must not return to the advisor's active CRM list after a refresh.
    (snapshot.crm || []).filter(item => !item.archived_at).forEach(item => {
      const student=students[item.student_id]; if(!student) return;
      const enrollment=(snapshot.enrollments || []).find(row => row.student_id===item.student_id && !['removed','transferred'].includes(row.status));
      database.crm.people[item.student_id] = {
        studentId:item.student_id, name:student.full_name, phone:student.phone||'', email:student.email||'',
        source:item.source||'', status:item.status||'Đang tư vấn', enrollment:item.enrollment_intent||'lead',
        classId:enrollment?.class_id||'', advisor:item.advisor_account_id||'', advisorAccountId:item.advisor_account_id||null,
        feeTotal:Number(item.fee_total||0), feePaid:Number(item.fee_paid||0),
        nextReminder:item.next_fee_reminder_on||'', upsellDueOn:item.upsell_due_on||'', notes:item.notes||'',
        archivedAt:item.archived_at||null, paymentPlans:[],
      };
    });
    database.curriculumDeadlineRules = (snapshot.deadlineRules || []).reduce((all, item) => {
      (all[item.curriculum_id] ||= {})[item.task_kind] = {
        submitDays: item.submit_due_at_course_end ? 'course_end' : item.submit_deadline_days,
        markDays: item.mark_due_at_course_end ? 'course_end' : item.mark_deadline_days,
      };
      return all;
    }, {});
    database.teacherHandoverNotes = Object.fromEntries((snapshot.handoverNotes || []).map(item => [`${item.class_id}:${item.student_id}`, item.note]));
    database.teacherDocuments = {};
    (snapshot.folders || []).forEach(folder => {
      const library=database.teacherDocuments[folder.teacher_account_id] ||= { folders: [], files: [] };
      library.folders.push({ id:folder.id, name:folder.name, parentId:folder.parent_id || null, createdAt:folder.created_at });
    });
    (snapshot.documents || []).forEach(document => {
      const folder=(snapshot.folders || []).find(item => item.id === document.folder_id);
      if(!folder) return;
      const library=database.teacherDocuments[folder.teacher_account_id] ||= { folders: [], files: [] };
      library.files.push({ id:document.id, folderId:document.folder_id, name:document.name, kind:document.source_kind === 'external_link' ? 'LINK' : (document.mime_type || 'FILE').split('/').pop().toUpperCase(), mimeType:document.mime_type || null, url:document.external_url || document.signed_url || '', storagePath:document.storage_path || null, storage:document.source_kind, updatedAt:document.updated_at });
    });
    database.feedbackTemplates = (snapshot.feedbackTemplates || []).map(template => ({
      id:template.id, teacherId:template.teacher_account_id, name:template.name,
      category:template.category || 'general', contentHtml:template.content_html || '', updatedAt:template.updated_at || template.created_at
    }));
    database.classResourceFolderLinks = {};
    (snapshot.shares || []).forEach(share => {
      database.classResourceFolderLinks[share.class_id] ||= { teacherId:(snapshot.folders || []).find(folder => folder.id === share.folder_id)?.teacher_account_id || null, folderId:share.folder_id };
    });
    database.certificateTemplates = {};
    (snapshot.certificates || []).forEach(template => {
      database.certificateTemplates[template.id] = { id:template.id, curriculumId:template.curriculum_id, name:template.name, fileName:template.name, frontPreview:template.front_signed_url || '', backPreview:template.back_signed_url || '', frontStoragePath:template.front_storage_path, backStoragePath:template.back_storage_path, nameField:template.name_field || {}, completionDateField:template.completion_date_field || {} };
      const curriculum=database.curricula[template.curriculum_id]; if(curriculum) curriculum.certificateTemplateId=template.id;
    });
    database.classMembershipHistory=(snapshot.studentClassHistory||[]).map(item=>({studentId:item.student_id,classId:item.class_id,curriculumId:item.curriculum_id,status:item.status,startedAt:item.started_on,completedAt:item.ended_on,teacherSummary:item.teacher_summary||''}));
    database.teacherClassHistory=(snapshot.teacherClassHistory||[]).map(item=>({teacherId:item.teacher_account_id,classId:item.class_id,curriculumId:item.curriculum_id,status:item.status,startedAt:item.started_on,completedAt:item.ended_on,teacherName:item.teacher_name_snapshot}));
    const examClassTaskById=Object.fromEntries((snapshot.classTasks||[]).map(item=>[item.id,item]));
    const paperById=Object.fromEntries((snapshot.examPapers||[]).map(item=>[item.id,item]));
    if(supabaseOnly){
      Object.keys(examPapers).forEach(key=>delete examPapers[key]);
      (snapshot.examPapers||[]).forEach(item=>{
        examPapers[item.paper_code]={title:item.title||`Mã đề ${item.paper_code}`,prompt:item.task_1_prompt_html||item.prompt_html||item.task_2_prompt_html||''};
      });
      // Compatibility only: legacy filters use this map as an ID allow-list.
      // Its values are intentionally empty and never displayed as data.
      database.classes.forEach(record=>{demoClassRosters[record.id] ||= [];});
    }
    database.examAssignments=Object.fromEntries((snapshot.examAssignments||[]).map(item=>{const task=examClassTaskById[item.class_task_id],paper=paperById[item.exam_paper_id];return task&&paper?[`${item.student_id}:${task.class_id}:${task.task_code}`,paper.paper_code]:null;}).filter(Boolean));
    database.certificatePreferences=Object.fromEntries((snapshot.certificatePreferences||[]).map(item=>[`${item.student_id}:${item.curriculum_id}`,{name:item.displayed_name||'',completionDate:item.completion_date||'',nameSize:Number(item.name_size||74)}]));
    database.liveMode = true;
  };
  // Hydration needs the task-kind catalogue declared further below. Keep the
  // snapshot intact now, then hydrate after that catalogue is ready.
  const initialLiveDomainData = liveDomainData;
  // Realtime changes hydrate the permission-scoped data pool in the
  // background. Rendering is opt-in: a server update must not make a user
  // lose their place, flash the screen, or overwrite an in-progress form.
  window.ipuRefreshLiveData = (snapshot, { renderView = false } = {}) => {
    hydrateLiveDomain(snapshot);
    if (supabaseOnly && typeof state !== 'undefined') {
      const liveSubmission = database.submissions[activeStudentId] || { drafts:{}, videos:{} };
      state.drafts = liveSubmission.drafts || {};
      state.videos = liveSubmission.videos || {};
    }
    if (renderView) render();
  };
  window.ipuReloadLiveData = async ({ renderView = false } = {}) => {
    if (!supabaseOnly || !authBridge?.getDomainSnapshot) return null;
    const snapshot = await authBridge.getDomainSnapshot();
    // Re-check after the network round-trip: the teacher may have opened the
    // feedback editor while this snapshot was loading.
    const safeToRender = renderView && Boolean(window.ipuShouldRenderRealtime?.());
    window.ipuRefreshLiveData(snapshot, { renderView:safeToRender });
    return snapshot;
  };
  // Refresh read-focused screens for every role, but never replace an editor,
  // active form, or dialog that could contain unsaved work.
  const realtimeReadableRoutes = {
    student:['dashboard','results'],
    teacher:['queue','teacher-marking','classes','students','student-detail'],
    academic:['curricula','academic-classes','academic-progress','resources'],
    advisor:['advisor-dashboard','advisor-classes','advisor-progress','advisor-stats'],
    superintendent:['executive-staff'],
  };
  const hasUnsavedFormEdits = () => [...document.querySelectorAll('input,textarea,select')].some(control => {
    if (control.type === 'checkbox' || control.type === 'radio') return control.checked !== control.defaultChecked;
    if (control.tagName === 'SELECT') return [...control.options].some(option => option.selected !== option.defaultSelected);
    return control.value !== control.defaultValue;
  });
  window.ipuShouldRenderRealtime = () => (realtimeReadableRoutes[state.role]||[]).includes(state.route)
    && !document.querySelector('.teacher-marking-inline-workspace,[contenteditable="true"],[role="dialog"],.modal-overlay,.modal-backdrop,input:focus,textarea:focus,select:focus')
    && !(document.querySelector('#modal-root')?.childElementCount)
    && !hasUnsavedFormEdits();
  // Each successful business mutation refreshes the shared data pool without
  // repainting the active screen. The initiating UI already reflects its own
  // result; later navigation reads this server-confirmed snapshot.
  if (supabaseOnly && authBridge) {
    let reloadTimer = null;
    // While this reload is pending or running, the Realtime echo of the same
    // write is redundant (startup.js skips it): one write = one full read, not two.
    const scheduleLiveReload = () => {
      window.clearTimeout(reloadTimer);
      window.ipuMutationReloadPending = true;
      reloadTimer = window.setTimeout(() => {
        Promise.resolve(window.ipuReloadLiveData?.({ renderView:false })).catch(() => {})
          .finally(() => { window.setTimeout(() => { window.ipuMutationReloadPending = false; }, 1500); });
      }, 80);
    };
    [
      'saveStudentWorkspace','lockSubmissionForMarking','publishFeedback',
      'deleteSubmissionVersion',
      'updateStudentProfile','updateEnrollment','updateClass','createClass','createImportClassDraft','completeImportClassDraft',
      'applyCurriculumRevisionToClass','createNextCurriculumRevision','saveCourseScores',
      'saveCrmRecord','createCrmStudent','createStudentLogin','resetStudentLoginPassword',
      'assignCrmStudentToClass','recordFeePayment','createTeacherFolder','updateTeacherFolder',
      'deleteTeacherFolder','saveTeacherDocument','renameTeacherDocument','copyTeacherDocument','deleteTeacherDocument',
      'uploadTeacherDocument','shareTeacherFolder','uploadCertificateTemplate','saveCalendarEntry',
      'saveStudentExamPlan','saveCurriculumDeadlineRule','saveClassTask','uploadClassTaskImage',
      'recordRealExamAttempt','saveCertificatePreference','createCurriculum','saveMasterTask',
      'setMasterTaskLifecycle','uploadCurriculumImage','createStaff','updateStaff',
      'resetStaffPassword','deleteStaff','updateOwnPassword'
    ].forEach(method => {
      const original = authBridge[method];
      if (typeof original !== 'function' || original.__ipuLiveWrapped) return;
      const wrapped = async (...args) => {
        const result = await original.apply(authBridge, args);
        const serverTime=serverMutationTimeFrom(result);
        if(serverTime)window.ipuLastServerMutationAt=serverTime;
        // A learner's draft autosave (every 15 s while writing) already updates
        // local state from the returned row. Reloading every table after each
        // autosave made one writing learner trigger ~4 full reads per minute.
        if(method==='saveStudentWorkspace'&&result?.status==='draft')return result;
        scheduleLiveReload();
        return result;
      };
      wrapped.__ipuLiveWrapped = true;
      authBridge[method] = wrapped;
    });
  }
  const defaultClassId = database.classes.some(item => item.id === 'class-ws-k12') ? 'class-ws-k12' : database.classes[0]?.id || '';
  const activeStudentId = authenticatedAccount?.role === 'student'
    ? ((liveDomainData?.students || []).find(student => student.account_id === authenticatedAccount.id)?.student_id || '')
    : (supabaseOnly ? '' : 'HV-001');
  // Live classes must never fall back to the preview roster. An empty roster is
  // safer than showing another class's learners to a signed-in user.
  const rosterForClass = classId => database.rosters?.[classId] || (database.liveMode ? [] : (demoClassRosters[classId] || roster));
  database.teacherLeaveEntries ||= [];
  database.classHolidayEntries ||= [];
  // Seed records are strictly for Master Builder preview.  An authenticated
  // session must never mix them into a real Supabase class roster.
  if(!database.liveMode){
  const demoClassNames=['Write–Speak K12','Write–Speak K13','Write–Speak K14','Write–Speak K15'];
  demoClassNames.forEach((name,index)=>{const id=`class-ws-k${12+index}`;if(!database.classes.some(item=>item.id===id))database.classes.push({id,name,curriculumId:'write-speak-60',schedule:index%2?[2,4,6]:[1,3,5],calendar:{holidays:[],teacherLeave:[]}});});
  demoTeachers.forEach(teacher=>{const record=database.classes.find(item=>item.id===teacher.classId);if(record){record.teacherId=teacher.id;record.teacherName=teacher.name;record.advisorId='user-advisor';record.academicTeamId='user-academic';}});
  const classStudySeeds={
    'class-ws-k12':{learningStatus:'in_progress',currentSession:13},
    'class-ws-k13':{learningStatus:'in_progress',currentSession:11},
    'class-ws-k14':{learningStatus:'in_progress',currentSession:9},
    'class-ws-k15':{learningStatus:'upcoming',currentSession:0}
  };
  database.classes.forEach(record=>{
    const seed=classStudySeeds[record.id]||{learningStatus:'upcoming',currentSession:0};
    record.learningStatus ||= seed.learningStatus;
    record.currentSession ??= seed.currentSession;
    record.curriculumRevisionId ||= 'revision-initial';
    // A timetable belongs to the class, not to a generic curriculum. This is
    // the source used for every lesson date and deadline shown to that class.
    record.startDate ||= ({'class-ws-k12':'2026-07-06','class-ws-k13':'2026-07-07','class-ws-k14':'2026-07-08','class-ws-k15':'2026-08-03'})[record.id] || '2026-07-06';
  });
  // Completed classes remain in the common pool for both learning and teaching history.
  if(!database.classes.some(item=>item.id==='class-ws-k10'))database.classes.push({
    id:'class-ws-k10',name:'Write–Speak K10',curriculumId:'write-speak-60',
    teacherId:'teacher-tri',teacherName:'Thầy Trí',advisorId:'user-advisor',academicTeamId:'user-academic',
    learningStatus:'completed',currentSession:42,completedAt:'2026-05-30',studentCount:11,
    schedule:[1,3,5],calendar:{holidays:[],teacherLeave:[]},curriculumRevisionId:'revision-2026-03'
  });
  database.classMembershipHistory ||= [];
  if(!database.classMembershipHistory.some(item=>item.studentId==='HV-001'&&item.classId==='class-ws-k10'))database.classMembershipHistory.push({
    studentId:'HV-001',classId:'class-ws-k10',curriculumId:'write-speak-60',status:'completed',
    startedAt:'2026-02-16',completedAt:'2026-05-30'
  });
  database.teacherClassHistory ||= [];
  if(!database.teacherClassHistory.some(item=>item.teacherId==='teacher-tri'&&item.classId==='class-ws-k10'))database.teacherClassHistory.push({
    teacherId:'teacher-tri',classId:'class-ws-k10',curriculumId:'write-speak-60',status:'completed',
    startedAt:'2026-02-16',completedAt:'2026-05-30'
  });
  database.curriculumUpdates ||= [];
  // Exam paper assignment is scoped to learner + class + exam task. Codes may
  // be shared by multiple learners, but a learner cannot open a different one.
  database.examAssignments ||= {
    'HV-001:class-ws-k12:ws-41-89':'01',
    'HV-002:class-ws-k12:ws-41-89':'01',
    'HV-003:class-ws-k12:ws-41-89':'02',
    'HV-004:class-ws-k12:ws-41-89':'03'
  };
  }
  const classTaskIdFor = (classId,taskOrId) => {
    if(typeof taskOrId==='object') return taskOrId.classTaskId || taskOrId.remoteTaskId || `${classId}::${taskOrId.id}`;
    return `${classId}::${taskOrId}`;
  };
  const submissionKeyFor = (studentId,classId,taskOrId) => `${studentId}:${classTaskIdFor(classId,taskOrId)}`;
  database.classTasks.forEach(task=>{task.classId ||= defaultClassId;task.classTaskId ||= classTaskIdFor(task.classId,task);});
  roster.forEach(student=>{const submission=database.submissions[student.id]||{};['statuses','versions','videos','drafts'].forEach(collection=>{const values=submission[collection];if(!values)return;Object.entries(values).forEach(([legacyTaskId,value])=>{if(!legacyTaskId.includes('::'))values[classTaskIdFor(defaultClassId,legacyTaskId)] ||= value;});});});
  Object.entries(database.markingStatuses||{}).forEach(([legacyKey,value])=>{const [studentId,...taskParts]=legacyKey.split(':');const taskId=taskParts.join(':');if(!taskId.includes('::'))database.markingStatuses[submissionKeyFor(studentId,defaultClassId,taskId)] ||= value;});
  Object.entries(database.feedbackBySubmission||{}).forEach(([legacyKey,value])=>{const [studentId,...taskParts]=legacyKey.split(':');const taskId=taskParts.join(':');if(!taskId.includes('::'))database.feedbackBySubmission[submissionKeyFor(studentId,defaultClassId,taskId)] ||= value;});
  const currentCurriculum = () => {
    const requested=state.params.curriculumId;
    return (requested&&database.curricula[requested]) || database.curricula[database.classes.find(item=>item.id===state.params.classId)?.curriculumId] || Object.values(database.curricula)[0] || null;
  };
  database.classCurricula ||= {};
  database.curriculumUpdates ||= [];
  database.classResources ||= {};
  database.teacherDocuments ||= {};
  database.feedbackTemplates ||= [];
  database.classResourceFolderLinks ||= {};
  // Resources here belong to a class, never to the master curriculum.
  if(!database.liveMode){
  database.classResources ||= {};
  database.classResources['class-ws-k12'] ||= [
    {id:'resource-k12-1',title:'Folder tài liệu bổ trợ của lớp',url:'https://drive.google.com/'},
    {id:'resource-k12-2',title:'Bộ câu mẫu Speaking tuần này',url:'https://docs.google.com/'}
  ];
  // Private Drive-like library per teacher. A class shares only a chosen folder.
  database.teacherDocuments ||= {};
  database.teacherDocuments['teacher-tri'] ||= {
    folders:[
      {id:'doc-folder-writing',name:'Writing templates',parentId:null,createdAt:'2026-07-01'},
      {id:'doc-folder-k12-extra',name:'Tài nguyên lớp Write–Speak K12',parentId:null,createdAt:'2026-07-03'}
    ],
    files:[
      {id:'doc-file-k12-1',folderId:'doc-folder-k12-extra',name:'Bộ câu mẫu Speaking.pdf',kind:'PDF',url:'https://drive.google.com/',updatedAt:'2026-07-20'},
      {id:'doc-file-k12-2',folderId:'doc-folder-k12-extra',name:'Writing Task 1 checklist.docx',kind:'DOCX',url:'https://docs.google.com/',updatedAt:'2026-07-21'},
      {id:'doc-file-writing-1',folderId:'doc-folder-writing',name:'Khung mở bài Task 2.docx',kind:'DOCX',url:'https://docs.google.com/',updatedAt:'2026-07-16'}
    ]
  };
  database.classResourceFolderLinks ||= {};
  database.classResourceFolderLinks['class-ws-k12'] ||= {teacherId:'teacher-tri',folderId:'doc-folder-k12-extra'};
  }
  const classCurriculum = classId => database.classCurricula[classId] ||= { taskEdits:{}, addedTasks:[], hiddenTaskIds:[], hiddenTasks:{}, baseTasks:null, baseRevisionId:'revision-initial' };
  // A class keeps the master-curriculum version that was explicitly applied to it.
  // This lets Team Aca prepare non-urgent changes for future classes only.
  database.classes.forEach(record=>{
    const copy=classCurriculum(record.id),base=database.curricula[record.curriculumId];
    copy.hiddenTasks ||= {};
    // Browser samples may keep a local class copy for preview. In production,
    // only Supabase's class_tasks may supply a class curriculum.
    if(!Array.isArray(copy.baseTasks) && !supabaseOnly) copy.baseTasks=JSON.parse(JSON.stringify(base?.tasks||[]));
  });
  const classCurriculumTasks = classId => {
    const copy=classCurriculum(classId),record=database.classes.find(item=>item.id===classId),base=database.curricula[record?.curriculumId],baseTasks=Array.isArray(copy.baseTasks)?copy.baseTasks:(supabaseOnly?[]:(base?.tasks||[])),extras=database.classTasks.filter(task=>(task.classId||defaultClassId)===classId);
    const injectedReadingListening=supabaseOnly?[]:(baseTasks.some(task=>task.type==='rl')?[]:readingListeningTasks);
    return [...baseTasks,...injectedReadingListening,...extras,...copy.addedTasks]
      .filter(task=>!copy.hiddenTaskIds.includes(task.id))
      .map(task=>({ ...task,...(copy.taskEdits[task.id]||{}),classId,classTaskId:classTaskIdFor(classId,task) }))
      .filter(task=>{
        if(!task.deletedFromCurriculum)return true;
        if(state.role==='student')return ['submitted','late'].includes(rawSubmissionStatusFor(currentStudentId(),task,classId));
        return rosterForClass(classId).some(student=>['submitted','late'].includes(rawSubmissionStatusFor(student.id,task,classId)));
      });
  };
  const urlState = new URLSearchParams(window.location.search);
  const savedAccountRole = authenticatedAccount?.id ? sessionStorage.getItem(`ipu-active-role:${authenticatedAccount.id}`) : '';
  const allowedAccountRoles = authenticatedAccount?.roles?.length ? authenticatedAccount.roles : (authenticatedAccount?.role ? [authenticatedAccount.role] : []);
  const state = { role:urlState.get('role')||'student', route:urlState.get('screen')||(urlState.get('role')?'dashboard':'login'), params:{}, history:[], sidebar:false, accountMenu:false, notificationOpen:false, notificationRead:[], openSessions:[13], classMode:'assignment', advisorMode:'assignment', curriculumView:'grid', selectedCriteria:[], drafts:learnerSubmission.drafts, videos:learnerSubmission.videos, feedback:database.feedback, customTasks:database.classTasks, taskEdits:database.taskEdits, hiddenTaskIds:database.hiddenTaskIds||[], classHolidays:classRecord.calendar.holidays, teacherLeave:classRecord.calendar.teacherLeave, authenticated:Boolean(authenticatedAccount), accountName:authenticatedAccount?.name||'', accountId:authenticatedAccount?.id||'', allowedRoles:allowedAccountRoles, liveStaff:null, liveStaffLoading:false, ...persisted };
  try {
    const sortPreferences=JSON.parse(localStorage.getItem('ipu-class-sort-preferences-v1')||'{}');
    state.classRosterSortByRole ||= sortPreferences.roster||{};
    state.classIndexSortByRole ||= sortPreferences.classes||{};
  } catch { state.classRosterSortByRole ||= {}; state.classIndexSortByRole ||= {}; }
  if(supabaseOnly && activeStudentId){
    const liveSubmission=database.submissions[activeStudentId]||{drafts:{},videos:{}};
    state.drafts=liveSubmission.drafts||{};
    state.videos=liveSubmission.videos||{};
  }
  if(urlState.get('role')) state.role=urlState.get('role');
  if(urlState.get('screen')) state.route=urlState.get('screen');
  if(!urlState.get('role')&&!urlState.get('screen')){state.role='student';state.route='login';state.params={};}
  if(authenticatedAccount){
    const activeRole=allowedAccountRoles.includes(savedAccountRole)?savedAccountRole:authenticatedAccount.role;
    const requestedRole=urlState.get('role');
    const requestedRoute=urlState.get('screen');
    const restoredRoute=activeRole==='teacher'&&requestedRoute==='marking'?'teacher-marking':requestedRoute;
    const roleRoutes=(roleMeta[activeRole]?.nav||[]).map(([route])=>route);
    // A teacher can open a grading workspace directly from a submission link.
    // Keep that deep link after auth hydration instead of silently sending the
    // teacher back to the queue while leaving the old URL and IDs in place.
    const teacherWorkspaceRoutes=activeRole==='teacher'?['marking','speaking-marking','feedback-view','student-detail','class-detail','class-info','class-progress','teacher-class-grid','teacher-class-curriculum','scores']:[];
    const canRestoreRequestedRoute=(!requestedRole||requestedRole===activeRole)
      &&Boolean(restoredRoute)
      &&(roleRoutes.includes(restoredRoute)||teacherWorkspaceRoutes.includes(restoredRoute));
    state.role=activeRole;
    state.route=canRestoreRequestedRoute?restoredRoute:(roleMeta[activeRole]?.home||'login');
    // Authenticated startup must rebuild params only from this URL. Persisted
    // params can belong to another screen and otherwise contaminate a new link.
    state.params={};
    state.authenticated=true;state.accountName=authenticatedAccount.name;state.accountId=authenticatedAccount.id;state.allowedRoles=allowedAccountRoles;
  }
  ['classId','id','studentId','curriculumId','examCode','submissionVersionId'].forEach(key=>{if(urlState.get(key))state.params[key]=urlState.get(key);});
  // Resolve identity once from the authenticated Supabase account. Preview
  // keeps HV-001, while real student sessions never silently read demo data.
  // Resolve from the current hydrated directory every time. `activeStudentId`
  // is only an initial snapshot; a real session may hydrate a moment later.
  // Looking up the authenticated account here prevents a newly-created learner
  // from ever inheriting another learner's content while the page is loading.
  const resolvedActiveStudentId = () => {
    if (!authenticatedAccount || authenticatedAccount.role !== 'student') return '';
    return Object.values(database.students || {}).find(student => student.account_id === authenticatedAccount.id)?.student_id
      || activeStudentId
      || '';
  };
  const currentStudentId = () => state.authenticated && state.role === 'student' ? resolvedActiveStudentId() : (supabaseOnly ? '' : 'HV-001');
  const currentStudentClassId = () => {
    const studentId=currentStudentId();
    return database.enrollments.find(item=>item.studentId===studentId && ['official','trial','active'].includes(item.status||'official'))?.classId
      || database.enrollments.find(item=>item.studentId===studentId)?.classId
      || (supabaseOnly ? '' : defaultClassId);
  };
  const tasks = () => (state.role==='student'
    ? classCurriculumTasks(currentStudentClassId())
    : [...(currentCurriculum()?.tasks||[]), ...(!supabaseOnly&&currentCurriculum()?.id==='write-speak-60'?readingListeningTasks:[]), ...database.classTasks]
  ).filter(task => !state.hiddenTaskIds.includes(task.id)).filter(task => state.role !== 'student' || !task.pathwayOnly || enrollmentCategory(currentStudentId(),currentStudentClassId()) === 'learning_path').map(task => ({...task,...(database.taskEdits[task.id]||{})}));
  const current = () => ({...roleMeta[state.role],role:state.role});
  // Local storage is deliberately restricted to harmless UI preferences.
  // Every business mutation must go through authBridge and Supabase.
  const save = () => { localStorage.setItem('ipu-v3-state',JSON.stringify({role:state.role,route:state.route,params:state.params,history:state.history,sidebar:state.sidebar,curriculumView:state.curriculumView})); localStorage.setItem('ipu-class-sort-preferences-v1',JSON.stringify({roster:state.classRosterSortByRole||{},classes:state.classIndexSortByRole||{}})); };
  const routeUrl = (route,params={}) => {const query=new URLSearchParams({role:state.role,screen:route,...Object.fromEntries(Object.entries(params).filter(([,value])=>value!=null&&value!==''))});return `${window.location.pathname}?${query}`;};
  const go = (route, params={}, options={}) => { const mobileNavLeft=document.querySelector('.shell .sidebar nav')?.scrollLeft||0;window.ipuCommitWritingTimer?.();window.ipuCommitFeedbackDraft?.(); const destination=allowed(route)?route:current().home;if(options.push!==false&&state.route!==destination){state.history=[...state.history,{route:state.route,params:{...state.params}}].slice(-30);history.pushState({role:state.role,route:destination,params},'',routeUrl(destination,params));}state.route=destination;state.params={...params};save();render();if(state.route==='certificate')setTimeout(initCertificate,0);requestAnimationFrame(()=>{const nav=document.querySelector('.shell .sidebar nav');if(nav&&window.matchMedia('(max-width: 760px)').matches)nav.scrollLeft=mobileNavLeft;});window.scrollTo({top:0,behavior:'smooth'}); };
  document.addEventListener('click',event=>{const logo=event.target.closest('.sidebar .brand [data-action="role-home"]');if(!logo)return;event.preventDefault();event.stopImmediatePropagation();go(roleMeta[state.role]?.home||'login');},true);
  document.addEventListener('keydown',event=>{const logo=event.target.closest('.sidebar .brand [data-action="role-home"]');if(!logo||!['Enter',' '].includes(event.key))return;event.preventDefault();event.stopImmediatePropagation();go(roleMeta[state.role]?.home||'login');},true);
  const goBack = () => { if(history.state?.route){history.back();return;} const previous=state.history.pop();if(previous){state.route=previous.route;state.params={...previous.params};save();render();return;}go(current().home,{}, {push:false}); };
  // Màn hình nằm trong file riêng của một vai trò: khi file đó không được tải (tài khoản không có vai trò ấy, ví dụ bấm Back
  // về lịch sử của tài khoản trước trên máy dùng chung) thì go()/popstate đưa về trang chủ thay vì lỗi trắng màn hình.
  const roleModuleRoutes = [
    [teacherModule, ['queue','teacher-marking','marking','speaking-marking','students','student-detail','teacher-documents','leave']],
    [academicModule, ['curricula','resources','curriculum-edit','academic-progress','academic-student-preview','academic-task-preview']],
    [advisorModule, ['advisor-dashboard','advisor-crm','advisor-calendar','advisor-fee-reminders','advisor-kpi','advisor-student-logins']],
  ];
  const missingRoleModule = route => roleModuleRoutes.some(([module,routes]) => !module && routes.includes(route));
  const allowed = route => !missingRoleModule(route) && (Object.values(roleMeta).some(r => r.nav.some(n=>n[0]===route)) || ['login','writing','speaking','marking','student-detail','curriculum-edit','class-detail','class-info','class-progress','submission','forgot','advisor-progress','exam-code','speaking-marking','teacher-class-grid','teacher-class-curriculum','scores','folder-submission','document-submission','rl-submission','feedback-view','advisor-fee-reminders','advisor-kpi','advisor-student-logins','academic-student-preview','academic-task-preview','slide-viewer'].includes(route));
  const progressButtonStates=new WeakMap(), activeProgressButtons=new Set();
  const progressKindFor=(action,role)=>{
    if(action==='publish-feedback')return 'publish';
    if(['submit-writing','submit-document','save-video','save-folder-link','complete-self-task'].includes(action))return 'submit';
    if(action==='save-draft'||action==='save-document')return 'save';
    if(role==='student'&&/^submit-/.test(action))return 'submit';
    return 'save';
  };
  const isProgressAction=action=>action!=='submit-login'&&!/^request-save-/.test(action)&&(/^(submit|publish|update|complete)-/.test(action)||/(^|-)save($|-)/.test(action));
  const progressLabels=(kind,role)=>{
    if(kind==='submit')return {running:p=>`Đang nộp… ${p}%`,done:'Đã nộp',error:'Chưa nộp được · thử lại',toast:'Bài của bạn đã được nộp'};
    if(kind==='publish')return {running:p=>`Đang xuất bản… ${p}%`,done:'Đã xuất bản',error:'Chưa xuất bản được · thử lại',toast:'Học viên đã nhận feedback'};
    return {running:p=>`Đang lưu… ${p}%`,done:'Đã lưu',error:'Chưa lưu được · thử lại',toast:'Thay đổi đã được lưu'};
  };
  const progressRoleColors={student:['#ff4b0b','#ff8a5b'],teacher:['#2563eb','#60a5fa'],academic:['#0d9488','#2dd4bf'],advisor:['#c2415b','#fb7185'],superintendent:['#0891b2','#67e8f9']};
  const formatServerClock=value=>{
    if(!value)return '';
    const dateValue=new Date(value);
    return Number.isNaN(dateValue.getTime())?'':new Intl.DateTimeFormat('vi-VN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Ho_Chi_Minh'}).format(dateValue);
  };
  const serverMutationTimeFrom=value=>{
    if(!value||typeof value!=='object')return null;
    const keys=['published_at','submitted_at','updated_at','created_at','publishedAt','submittedAt','updatedAt','createdAt'];
    for(const key of keys)if(value[key]&&Number.isFinite(Date.parse(value[key])))return value[key];
    for(const key of ['feedback','version','submission','data','result']){const found=serverMutationTimeFrom(value[key]);if(found)return found;}
    return null;
  };
  const finishProgressButton=(button,outcome,{at=null,detail=''}={})=>{
    const progress=progressButtonStates.get(button);if(!progress||progress.settled)return;
    progress.settled=true;clearInterval(progress.timer);clearTimeout(progress.resetTimer);activeProgressButtons.delete(progress);
    const success=outcome==='done',labels=progressLabels(progress.kind,progress.role);
    button.dataset.progressState=success?'done':'error';button.classList.toggle('is-progress-done',success);button.classList.toggle('is-progress-error',!success);
    button.style.setProperty('--ipu-progress',success?'1':String(progress.value/100));
    progress.label.textContent=success?labels.done:labels.error;
    button.setAttribute('aria-label',success?labels.done:labels.error);button.setAttribute('aria-busy','false');
    button.disabled=success;
    if(success&&progress.kind!=='publish'){
      const card=document.createElement('div');card.className='ipu-submit-confirmation';card.setAttribute('role','status');card.setAttribute('aria-live','polite');
      const clock=formatServerClock(at);
      card.innerHTML=`<span class="ipu-submit-confirmation__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4.2 4.2L19 6.5"/></svg></span><span class="ipu-submit-confirmation__copy"><b>${labels.toast}</b><small>${clock?`Lúc ${clock}`:'Đã xác nhận trên IPU'}</small></span>`;
      const rect=progress.rect,cardWidth=Math.min(320,window.innerWidth-32),left=Math.max(cardWidth/2+16,Math.min(window.innerWidth-cardWidth/2-16,rect.left+rect.width/2)),above=rect.top>110;
      card.style.left=`${left}px`;card.style.top=`${above?rect.top-10:rect.bottom+10}px`;card.classList.toggle('is-below',!above);document.body.append(card);
      requestAnimationFrame(()=>card.classList.add('is-visible'));
      progress.card=card;
    }else{
      if(detail)console.error('[IPU save/submit failed]',detail);
    }
    progress.resetTimer=setTimeout(()=>{
      if(progress.card?.isConnected){progress.card.classList.remove('is-visible');setTimeout(()=>progress.card?.remove(),350);}
      if(button.isConnected){button.innerHTML=progress.originalHtml;button.disabled=false;button.removeAttribute('aria-busy');button.removeAttribute('aria-label');button.removeAttribute('data-progress-state');button.classList.remove('ipu-progress-button','is-progress-done','is-progress-error');button.style.removeProperty('--ipu-progress');button.style.removeProperty('--ipu-progress-accent');button.style.removeProperty('--ipu-progress-glow');}
      progressButtonStates.delete(button);
    },success?3600:3200);
  };
  const settleLatestProgress=(message,serverTime=null)=>{
    const progress=[...activeProgressButtons].at(-1);if(!progress)return;
    const successful=/(^|\s)(đã|hoàn tất|thành công|được lưu|được cập nhật|đã tạo|đã thêm|đã xuất bản|đã nộp|đã đánh dấu)/i.test(message);
    finishProgressButton(progress.button,successful?'done':'error',{at:serverTime,detail:successful?'':message});
  };
  // Lab vòng 2 · 12C: a large tick for ~1 s after a successful submission.
  const celebrateSubmit = message => {
    if(!/^Đã nộp/i.test(String(message||'')))return;
    document.querySelector('#ipu-done')?.remove();
    const node=document.createElement('div');node.id='ipu-done';node.setAttribute('aria-hidden','true');
    node.innerHTML=`<div class="ipu-done__card"><svg width="64" height="64" viewBox="0 0 56 56"><circle cx="28" cy="28" r="26" fill="#166534"/><path d="M17 29l7 7 15-16" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><b>${escape(String(message).replace(/\.$/,''))}</b></div>`;
    document.body.append(node);setTimeout(()=>node.classList.add('is-leaving'),1100);setTimeout(()=>node.remove(),1500);
  };
  const notify = (message,{settleProgress=true}={}) => { celebrateSubmit(message); const node=document.querySelector('#toast'); node.textContent=message; node.classList.add('show'); setTimeout(()=>node.classList.remove('show'),2600); if(settleProgress&&!/^đang\s/i.test(String(message||'')))settleLatestProgress(String(message||''),window.ipuLastServerMutationAt||null); };
  const beginProgressButton=button=>{
    const action=button.dataset.action||'';
    if(!isProgressAction(action)||button.classList.contains('hold-ring')||progressButtonStates.has(button))return;
    if(button.disabled)return;
    const role=state.role,kind=progressKindFor(action,role),rect=button.getBoundingClientRect();
    const [accent,glow]=progressRoleColors[role]||progressRoleColors.student;
    const label=document.createElement('span');label.className='ipu-progress-button__label';label.innerHTML=button.innerHTML;
    const fill=document.createElement('span');fill.className='ipu-progress-button__fill';fill.setAttribute('aria-hidden','true');
    button.replaceChildren(label,fill);button.classList.add('ipu-progress-button');button.dataset.progressState='running';button.style.setProperty('--ipu-progress','0');button.style.setProperty('--ipu-progress-accent',accent);button.style.setProperty('--ipu-progress-glow',glow);button.setAttribute('aria-busy','true');
    const progress={button,label,fill,role,kind,rect,originalHtml:label.innerHTML,value:0,announced:0,settled:false,timer:null,resetTimer:null,card:null,realUploadActive:false,finalizingAt:0};
    progressButtonStates.set(button,progress);activeProgressButtons.add(progress);
    window.ipuLastServerMutationAt=null;
    const startedAt=performance.now();progress.timer=setInterval(()=>{
      if(progress.settled)return;
      // Database-only operations have no byte-level progress. Use a restrained
      // estimate that waits at 90% until the real server response arrives.
      const elapsed=(performance.now()-startedAt)/1000;
      if(progress.realUploadActive)return;
      progress.value=progress.finalizingAt
        ? Math.min(90,Math.round(progress.finalizingFrom+(90-progress.finalizingFrom)*(1-Math.exp(-(performance.now()-progress.finalizingAt)/900))))
        : Math.min(90,Math.round(90*(1-Math.exp(-elapsed/1.25))));
      button.style.setProperty('--ipu-progress',String(progress.value/100));
      const labels=progressLabels(kind,role);label.textContent=labels.running(progress.value);
      if(progress.value-progress.announced>=10){progress.announced=progress.value;button.setAttribute('aria-label',labels.running(progress.value));}
    },100);
  };
  window.ipuUpdateProgress=progress=>{
    const active=[...activeProgressButtons].at(-1);if(!active||active.settled||!Number.isFinite(progress))return;
    active.realUploadActive=true;
    active.value=Math.max(active.value,Math.min(90,Math.round(progress*100)));
    active.button.style.setProperty('--ipu-progress',String(active.value/100));
    active.label.textContent=progressLabels(active.kind,active.role).running(active.value);
  };
  window.ipuBeginFinalizingProgress=()=>{
    const active=[...activeProgressButtons].at(-1);if(!active||active.settled)return;
    active.finalizingAt=performance.now();active.finalizingFrom=active.value;active.realUploadActive=false;
  };
  window.ipuFinishProgressButton=(button,outcome,options={})=>finishProgressButton(button,outcome,options);
  window.addEventListener('click',event=>{
    const button=event.target.closest?.('[data-action]');if(!button)return;
    if(button.dataset.progressState==='error'){
      const previous=progressButtonStates.get(button);if(previous){clearTimeout(previous.resetTimer);progressButtonStates.delete(button);}
      button.innerHTML=previous?.originalHtml||button.innerHTML;button.removeAttribute('data-progress-state');button.classList.remove('ipu-progress-button','is-progress-error');button.removeAttribute('aria-label');button.style.removeProperty('--ipu-progress');button.style.removeProperty('--ipu-progress-accent');button.style.removeProperty('--ipu-progress-glow');
    }
    if(button.dataset.progressState==='running'||button.dataset.progressState==='done'){event.preventDefault();event.stopImmediatePropagation();return;}
    beginProgressButton(button);
  },true);
  // A task code (for example `ws-25-48`) is readable by people, but it is not
  // the persistence key.  When a route carries a class ID, always resolve the
  // task from that class's localized curriculum first.  This preserves the
  // matching `class_tasks.id` UUID used by submissions, versions and feedback;
  // resolving the same code from the master curriculum would point marking at
  // a different UUID and make a real learner submission appear missing.
  const taskById = id => {
    const classId = state?.params?.classId || (state?.role === 'student' ? currentStudentClassId() : '');
    const classTask = classId ? [...classCurriculumTasks(classId),...(database.studentExtraTasks||[])].find(task => task.id === id && task.classId===classId) : null;
    return classTask || tasks().find(task => task.id === id);
  };
  const studentProfile = id => database.studentProfiles[id] || {};
  const studentScores = id => database.assessments[id] || {};
  const roundWriting = value => { const lower=Math.floor(value*2)/2; return Number((value-lower).toFixed(2))>=.26?lower+.5:lower; };
  const writingOverall = id => { const points=studentScores(id); return points.W31==null||points.W32==null?null:roundWriting((Number(points.W31)+Number(points.W32)*2)/3); };
  const roundOverall = value => Math.round((Number(value)+Number.EPSILON)*2)/2;
  const realExamAttempts = id => database.realExamHistory.filter(item=>item.studentId===id).sort((a,b)=>String(b.examDate).localeCompare(String(a.examDate)));
  const latestRealExam = id => realExamAttempts(id)[0] || null;
  const realExamOverall = id => { const attempt=latestRealExam(id);if(!attempt)return null;const points=attempt.scores,keys=['L','R','W','S'];return keys.some(key=>points[key]==null)?null:roundOverall(keys.reduce((total,key)=>total+Number(points[key]),0)/keys.length); };
  const commitment = id => {
    if(supabaseOnly) return {required:0,qualified:0,missing:0,allowance:0,remaining:0,status:'Chưa thiết lập'};
    const student=allDemoStudents.find(item=>item.id===id)||roster[0]; const required=30, qualified=Math.max(0,student.onTime-2), missing=Math.max(0,required-qualified), allowance=4, remaining=Math.max(0,allowance-missing); return {required,qualified,missing,allowance,remaining,status:missing>allowance?'Nguy cơ mất cam kết':missing>=allowance-1?'Cần lưu ý':'An toàn'};
  };
  const sessionName = session => { const curriculum=currentCurriculum(); return curriculum?.sessionNames?.[session] || (!supabaseOnly&&curriculum?.id==='write-speak-60'?sessionNames[session]:null) || 'Chưa đặt tên buổi'; };
  const enrollmentCategory = (studentId,classId=state.params.classId||defaultClassId) => database.enrollments.find(item=>item.classId===classId&&item.studentId===studentId)?.category || 'single_course';
  const setEnrollmentCategory = async (studentId, value,classId=state.params.classId||defaultClassId) => {
    if(!state.authenticated||!authBridge.enabled) throw new Error('Hãy đăng nhập để cập nhật category trên IPU.');
    const saved=await authBridge.updateEnrollment({classId,studentId,category:value});
    const enrollment=database.enrollments.find(item=>item.classId===classId&&item.studentId===studentId);if(enrollment)enrollment.category=saved.category;
    return saved;
  };
  const daysInRange = (start,end) => {const days=[];let cursor=new Date(`${start}T12:00:00+07:00`),last=new Date(`${end}T12:00:00+07:00`);while(cursor<=last){days.push(cursor.toISOString().slice(0,10));cursor.setDate(cursor.getDate()+1);}return days;};
  const globalHolidaysFor = classId => (database.globalCalendarEntries||[]).filter(entry=>!(entry.exceptClassIds||[]).includes(classId)).flatMap(entry=>daysInRange(entry.start,entry.end));
  const sessionDates = (classId=defaultClassId) => { const record=database.classes.find(item=>item.id===classId)||(supabaseOnly?null:classRecord);if(!record||record.importDraft||!record.startDate||!record.schedule?.length)return [];const dates=[],blocked=new Set([...globalHolidaysFor(classId),...(record.calendar?.holidays||[]),...(record.calendar?.teacherLeave||[])]),schedule=record.schedule,sessionCount=database.curricula[record.curriculumId]?.sessions||42; let cursor=new Date(`${record.startDate}T12:00:00+07:00`); while(dates.length<sessionCount){const day=cursor.getDay(), key=cursor.toISOString().slice(0,10);if(schedule.includes(day)&&!blocked.has(key))dates.push(new Date(cursor));cursor.setDate(cursor.getDate()+1);}return dates; };
  const classProgressSession = record => {
    if(!record)return 0;
    const total=Number(database.curricula[record.curriculumId]?.sessions||42),stored=Math.max(0,Number(record.currentSession)||0);
    const lifecycle=String(record.status||record.learningStatus||'').trim().toLowerCase();
    if(['paused','tạm dừng','tam dung','cancelled','canceled','đã huỷ','đã hủy','completed','đã kết thúc'].includes(lifecycle))return Math.min(total,stored);
    const start=String(record.startDate||'').slice(0,10);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(start))return Math.min(total,stored);
    const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'});
    if(start>today)return Math.min(total,stored);
    const schedule=Array.isArray(record.schedule)?record.schedule:String(record.schedule||'1,3,5').split(',').map(Number);
    const blocked=new Set([...globalHolidaysFor(record.id),...(record.calendar?.holidays||[]),...(record.calendar?.teacherLeave||[])]);
    const cursor=new Date(`${start}T12:00:00Z`),last=new Date(`${today}T12:00:00Z`);let elapsed=0;
    while(cursor<=last&&elapsed<total){const dayKey=cursor.toISOString().slice(0,10);if(schedule.includes(cursor.getUTCDay())&&!blocked.has(dayKey))elapsed++;cursor.setUTCDate(cursor.getUTCDate()+1);}
    return Math.min(total,Math.max(stored,elapsed));
  };
  let dueFor = (task,classId=task.classId||state.params.classId||defaultClassId) => {
    if(task.manualSubmitDeadline) return new Date(task.manualSubmitDeadline);
    if(task.deadline) return new Date(task.deadline);
    const record=database.classes.find(item=>item.id===classId);
    const rule=database.curriculumDeadlineRules?.[record?.curriculumId||'']?.[task.taskKind||task.type];
    if(!rule) return supabaseOnly ? null : (() => { const lesson=sessionDates(classId)[task.session-1] || new Date(); const due=new Date(lesson); if(task.type==='rl'){const end=sessionDates(classId)[41];return new Date(end.setHours(23,59,0,0));}due.setDate(due.getDate()+4);due.setHours(23,59,0,0);return due; })();
    if(rule.submitDays==='course_end') { const end=sessionDates(classId).at(-1); return end ? new Date(end.setHours(23,59,0,0)) : null; }
    const lesson=sessionDates(classId)[task.session-1]; if(!lesson) return null;
    const due=new Date(lesson); due.setDate(due.getDate()+Number(rule.submitDays||0)); due.setHours(23,59,0,0); return due;
  };
  const persistStudentWork = async (task, { mode='draft', contentHtml=null, videoUrl=null, linkUrl=null, elapsedSeconds=null, metadata={} }={}) => {
    if(!state.authenticated || !authBridge.enabled) throw new Error('Hãy đăng nhập để lưu bài làm trên IPU.');
    const classId=task.classId||state.params.classId||(state.role==='student'?currentStudentClassId():defaultClassId);
    const dueAt=dueFor(task,classId);
    const result=await authBridge.saveStudentWorkspace({classTaskId:classTaskIdFor(classId,task),mode,contentHtml,videoUrl,linkUrl,elapsedSeconds,metadata,dueAt:dueAt instanceof Date && !Number.isNaN(dueAt.getTime())?dueAt.toISOString():null});
    const record=database.submissions[result.studentId] ||= {drafts:{},videos:{},versions:{},statuses:{},documents:{},folderLinks:{},rlScores:{},draftDurations:{}};
    // Older snapshots may already have a per-student submission object but
    // lack some of the newer client-side indexes. Ensure every map before
    // writing so saving a link cannot fail after Supabase accepted it.
    record.drafts ||= {}; record.videos ||= {}; record.versions ||= {}; record.statuses ||= {};
    record.documents ||= {}; record.folderLinks ||= {}; record.rlScores ||= {}; record.draftDurations ||= {};
    const key=classTaskIdFor(classId,task);
    // Saving the next draft after a submission must not make an already
    // submitted task look missing in the learner/teacher queues.
    record.statuses[key]=result.status==='draft'
      ?(['submitted','late'].includes(record.statuses[key])?record.statuses[key]:'missing')
      :result.status;
    if(Number.isFinite(elapsedSeconds)){record.draftDurations ||= {};record.draftDurations[key]=Math.floor(elapsedSeconds);}
    if(contentHtml!=null){record.drafts[key]=contentHtml; if(task.type==='document'||task.type==='writing')record.documents[key]=contentHtml;}
    if(videoUrl){record.videos[key]=videoUrl;state.videos[key]=videoUrl;}
    if(linkUrl) record.folderLinks[key]=linkUrl;
    if(metadata?.cambridgeScores)record.rlScores[key]={reading:metadata.cambridgeScores.reading??null,listening:metadata.cambridgeScores.listening??null};
    if(result.version){(record.versions[key] ||= []).push({id:result.version.id,version:result.version.version_number,text:contentHtml||'',submittedAt:result.version.submitted_at,durationSeconds:elapsedSeconds,submittedVideoUrl:videoUrl,submittedLinkUrl:linkUrl,metadata:metadata||{}});}
    return result;
  };
  const choiceGroupIdFor = choiceGroupIdOf;
  // Status rules live in submission-status.js; this only gathers the data.
  const rawSubmissionStatusFor = (studentId,task,classId=task.classId||state.params.classId||defaultClassId) => {
    const classTaskId=classTaskIdFor(classId,task),submission=database.submissions[studentId]||{};
    const versions=submission.versions?.[classTaskId]||submission.versions?.[task.id]||[];
    return ownSubmissionStatus({
      pathwayOnly:Boolean(task.pathwayOnly),
      enrollmentCategory:task.pathwayOnly?enrollmentCategory(studentId,classId):undefined,
      overrideStatus:database.classTaskProgressOverrides?.[`${studentId}:${classTaskId}`]?.submission_status||null,
      explicitStatus:submission.statuses?.[classTaskId]||submission.statuses?.[task.id]||null,
      latestSubmittedAt:versions.at(-1)?.submittedAt||null,
      dueAt:()=>dueFor(task,classId),
      hasVideo:Boolean(submission.videos?.[classTaskId]||submission.videos?.[task.id]),
    });
  };
  const choiceGroupTasksFor = (task,classId=task.classId||state.params.classId||defaultClassId) => {
    const groupId=choiceGroupIdFor(task);
    if(!groupId)return [task];
    return classCurriculumTasks(classId).filter(item=>choiceGroupIdFor(item)===groupId&&Number(item.session)===Number(task.session));
  };
  const choiceGroupMetaFor = (task,classId=task.classId||state.params.classId||defaultClassId) => {
    const groupId=choiceGroupIdFor(task),items=choiceGroupTasksFor(task,classId);
    return groupId&&items.length>1?{id:groupId,label:String(task.taskData?.choiceGroupLabel||'').trim()||'Chọn 1 đề',tasks:items}:null;
  };
  const choiceGroupStatusFor = (studentId,task,classId=task.classId||state.params.classId||defaultClassId) => {
    const group=choiceGroupTasksFor(task,classId);
    const statuses=group.map(item=>({task:item,status:rawSubmissionStatusFor(studentId,item,classId)}));
    const submitted=statuses.filter(item=>['submitted','late'].includes(item.status));
    if(!submitted.length)return 'missing';
    return submitted.some(item=>item.status==='submitted')?'submitted':'late';
  };
  const submissionStatusFor = (studentId,task,classId=task.classId||state.params.classId||defaultClassId) => {
    return taskStatus({
      own:rawSubmissionStatusFor(studentId,task,classId),
      deletedFromCurriculum:Boolean(task.deletedFromCurriculum),
      inChoiceGroup:Boolean(choiceGroupIdFor(task)),
      otherChoiceDone:()=>choiceGroupTasksFor(task,classId).some(item=>item.id!==task.id&&['submitted','late'].includes(rawSubmissionStatusFor(studentId,item,classId))),
    });
  };
  const commitmentTaskUnits = taskList => groupCommitmentUnits(taskList,choiceGroupIdFor);
  const commitmentUnitStatusFor = (studentId,unit,classId) => commitmentUnitStatus(unit.tasks.map(task=>submissionStatusFor(studentId,task,classId)));
  // Speaking has a distinct immutable submission URL per Version. Always
  // resolve it through the class task ID first, then choose the most recent
  // submitted Version. This prevents a teacher from seeing a demo or another
  // learner's video when task codes are shared between classes.
  const latestSubmittedVideoFor = (studentId,task,classId=task.classId||state.params.classId||defaultClassId) => {
    const submission=database.submissions?.[studentId]||{},key=classTaskIdFor(classId,task);
    const versions=submission.versions?.[key]||submission.versions?.[task.id]||[];
    return [...versions].reverse().find(version=>version.submittedVideoUrl)?.submittedVideoUrl
      || submission.videos?.[key]
      || submission.videos?.[task.id]
      || '';
  };
  // A marking status belongs to the learner's task, rather than to only the
  // newest Version.  Resolve a human task code back to its local class task
  // first: live feedback is keyed by the immutable class_tasks UUID, while
  // the UI deliberately uses the shorter human-readable task code.
  const taskForMarkingStatus = (classId,taskOrId) => {
    if(typeof taskOrId==='object') return taskOrId;
    return [...classCurriculumTasks(classId),...(database.studentExtraTasks||[])].find(task=>task.classId===classId&&(task.id===taskOrId||task.remoteTaskId===taskOrId||task.classTaskId===taskOrId)) || taskOrId;
  };
  // `anyVersion` answers "has the teacher ever published feedback here?", so a
  // learner keeps seeing earlier feedback while a new version waits for grading.
  const markingStatusFor = (studentId,taskId,classId=state.params.classId||defaultClassId,{anyVersion=false}={}) => {
    const task=taskForMarkingStatus(classId,taskId);
    const taskRecord=database.submissions?.[studentId]||{},taskKey=typeof task==='object'?classTaskIdFor(classId,task):task;
    const progressOverride=database.classTaskProgressOverrides?.[`${studentId}:${taskKey}`];
    if(progressOverride?.marking_status==='pending')return false;
    if(progressOverride?.marking_status==='marked')return {publishedAt:progressOverride.marked_at||progressOverride.updated_at||'',teacherId:progressOverride.teacher_account_id||null,manual:true};
    const latestVersion=(taskRecord.versions?.[taskKey]||taskRecord.versions?.[typeof task==='object'?task.id:task]||[]).slice().sort((a,b)=>Number(b.version)-Number(a.version))[0];
    if(latestVersion?.metadata?.submissionMethod==='google_docs'){
      const review=database.externalSubmissionReviews?.[latestVersion.id];
      return review?{publishedAt:review.reviewed_at,teacherId:review.teacher_account_id,external:true,versionId:latestVersion.id}:null;
    }
    const key=submissionKeyFor(studentId,classId,task);
    // A new Speaking video handed in after feedback goes back to the queue,
    // the same way a new Google Docs version does above.
    if(!anyVersion&&task?.type==='speaking'){
      const gradedVersionIds=Object.keys(database.feedbackByVersion||{}).filter(item=>item.startsWith(`${key}:`)).map(item=>item.slice(key.length+1));
      if(awaitingRegrade({latestVersionId:latestVersion?.id,gradedVersionIds}))return null;
    }
    const saved=database.markingStatuses?.[key] || database.markingStatuses?.[`${studentId}:${typeof taskId==='object'?taskId.id:taskId}`];
    if(saved) return saved;
    // The version-level feedback store is the source of truth.  This fallback
    // makes a task green as soon as *any* of its submitted Versions has
    // published feedback, even when the overview is rendered before a legacy
    // marking-status cache has been rebuilt.
    const feedbackEntries=Object.entries(database.feedbackByVersion||{})
      .filter(([versionKey])=>versionKey.startsWith(`${key}:`))
      .map(([,feedback])=>feedback)
      .sort((left,right)=>String(right.publishedAt||right.submittedAt||'').localeCompare(String(left.publishedAt||left.submittedAt||'')));
    return feedbackEntries[0] ? {publishedAt:feedbackEntries[0].publishedAt||feedbackEntries[0].submittedAt||'',teacherId:feedbackEntries[0].teacherId||null} : null;
  };
  // Feedback is stored against the immutable class-task ID.  Screens often
  // pass the short task code, so resolve it first just as markingStatusFor
  // does; otherwise the learner dashboard incorrectly falls back to "no
  // feedback" even after a teacher has published one.
  const feedbackFor = (studentId,taskId,classId=state.params.classId||defaultClassId) => {
    const task=taskForMarkingStatus(classId,taskId);
    const resolvedId=typeof task==='object'?task.id:task;
    return database.feedbackBySubmission?.[submissionKeyFor(studentId,classId,task)]
      || database.feedbackBySubmission?.[`${studentId}:${resolvedId}`]
      || database.feedbackBySubmission?.[`${studentId}:${typeof taskId==='object'?taskId.id:taskId}`]
      || null;
  };
  const studentSessionTone = list => {if(!list.length)return 'upcoming';const completed=list.filter(task=>['submitted','marked'].includes(task.status)).length;if(list.some(task=>task.status==='late_available'||(!['submitted','marked','draft'].includes(task.status)&&dueFor(task)<now)))return 'overdue';if(list.some(task=>task.status==='draft')||(completed>0&&completed<list.length))return 'in-progress';if(completed===list.length)return 'completed';return 'upcoming';};
  const markingDueFor = (task,classId=task.classId||state.params.classId||defaultClassId) => { if(task.source==='student_extra')return null;const lesson=sessionDates(classId)[task.session-1] || new Date(); const due=new Date(lesson); due.setDate(due.getDate()+11);due.setHours(23,59,0,0);return due; };

  const normalizeIeltsScoreValue=(value,commit=false)=>{
    let raw=String(value??'').trim().replace(',','.');
    if(!raw)return {valid:true,value:''};
    if(/^\d{2}$/.test(raw)){
      if(!/^[0-9][05]$/.test(raw)||Number(raw)>90)return {valid:false,value:raw};
      raw=`${raw[0]}.${raw[1]}`;
    }
    if(!commit&&/^\d\.$/.test(raw))return {valid:true,value:raw,intermediate:true};
    if(!/^\d(?:\.\d)?$/.test(raw))return {valid:false,value:raw};
    const score=Number(raw);
    if(score>9||Math.round(score*2)!==score*2)return {valid:false,value:raw};
    return {valid:true,value:commit?score.toFixed(1):raw};
  };
  const prepareIeltsScoreInputs=()=>{
    let firstInvalid=null;
    document.querySelectorAll('[data-score]').forEach(input=>{
      const normalized=normalizeIeltsScoreValue(input.value,true);
      input.classList.toggle('is-invalid-score',!normalized.valid);
      input.setAttribute('aria-invalid',String(!normalized.valid));
      if(normalized.valid)input.value=normalized.value;
      else firstInvalid ||= input;
    });
    if(firstInvalid){firstInvalid.focus();return false;}
    return true;
  };
  const configureIeltsScoreInputs=()=>document.querySelectorAll('[data-score]').forEach(input=>{
    if(input.type==='number')input.type='text';
    input.inputMode='decimal';input.autocomplete='off';input.maxLength=3;input.placeholder='0.0';
    const normalized=normalizeIeltsScoreValue(input.value,true);
    if(normalized.valid)input.value=normalized.value;
  });
  configureIeltsScoreInputs();
  new MutationObserver(configureIeltsScoreInputs).observe(document.body,{childList:true,subtree:true});
  document.addEventListener('input',event=>{
    const input=event.target.closest('[data-score]');if(!input)return;
    const normalized=normalizeIeltsScoreValue(input.value,false);
    if(normalized.valid){input.value=normalized.value;input.classList.remove('is-invalid-score');input.setAttribute('aria-invalid','false');}
    else{input.classList.add('is-invalid-score');input.setAttribute('aria-invalid','true');}
  },true);

  // Operations that change a shared student record are intercepted before
  // legacy demo handlers. Supabase confirms each save before the UI reports
  // success; no profile, category, exam plan or score is persisted locally.
  const pendingStudentWorkActions = new Set();
  // The ACA curriculum trash action intentionally deletes immediately; keep the existing class-use safeguard, but do not open a confirmation modal.
  window.addEventListener('click',async event=>{
    const trigger=event.target.closest?.('[data-action="request-delete-curriculum"]');
    if(!trigger||state.role!=='academic')return;
    event.preventDefault();event.stopImmediatePropagation();
    if(!state.authenticated||!authBridge?.enabled){notify('Hãy đăng nhập Team học thuật để cập nhật giáo án trên IPU.');return;}
    const curriculumId=trigger.dataset.curriculumId;
    const used=database.classes.filter(item=>item.curriculumId===curriculumId);
    if(used.length){notify(`Giáo án này đã có ${used.length} lớp sử dụng. Bạn chỉ có thể lưu trữ để giữ lịch sử.`);return;}
    trigger.disabled=true;
    try{await authBridge.deleteCurriculum({curriculumId});document.querySelector('#modal-root').innerHTML='';await refreshLiveDomain();go('curricula');notify('Đã xóa giáo án chưa từng được sử dụng.');}
    catch(error){notify(error.message||'Không thể xóa giáo án.');}
    finally{trigger.disabled=false;}
  },true);
  document.addEventListener('click', async event => {
    const trigger=event.target.closest('[data-action]'); if(!trigger) return;
    const action=trigger.dataset.action;
    if(!['save-scores','request-save-student-profiles','request-save-exam-plans','confirm-profile-save','save-student-profile','save-student-note'].includes(action)) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if(!state.authenticated||!authBridge.enabled){notify('Hãy đăng nhập để lưu dữ liệu trên IPU.');return;}
    try{
      if(action==='save-scores'){
        if(!prepareIeltsScoreInputs()){notify('Điểm IELTS chỉ nhận từ 0.0 đến 9.0, theo bước 0.5. Nhập 65 để thành 6.5.');return;}
        const classId=state.params.classId||defaultClassId,byStudent={};
        document.querySelectorAll('[data-score]').forEach(input=>{const [studentId,key]=input.dataset.score.split(':');(byStudent[studentId] ||= {})[key]=input.value===''?null:Number(input.value);});
        for(const [studentId,values] of Object.entries(byStudent)){
          const realKeys=['L4','R4','W4','S4'],course=Object.fromEntries(Object.entries(values).filter(([key])=>!realKeys.includes(key)));
          if(state.role!=='advisor'&&Object.keys(course).length) await authBridge.saveCourseScores({classId,studentId,scores:course});
          const real=Object.fromEntries(Object.entries(values).filter(([key])=>realKeys.includes(key)&&key in values));
          if(Object.values(real).some(value=>value!=null)) await authBridge.recordRealExamAttempt({studentId,examDate:new Date().toISOString().slice(0,10),listening:real.L4??null,reading:real.R4??null,writing:real.W4??null,speaking:real.S4??null});
          database.assessments[studentId] ||= {};Object.assign(database.assessments[studentId],values);
        }
        render();notify('Đã lưu bảng điểm trên IPU. Điểm thi thật được thêm vào lịch sử thi.');return;
      }
      if(['request-save-student-profiles','request-save-exam-plans','confirm-profile-save'].includes(action)){
        const full = action==='request-save-student-profiles' || (action==='confirm-profile-save' && state.pendingProfileSave==='full');
        if(action==='confirm-profile-save'){
          state.pendingProfileSave='';
          document.querySelector('#modal-root').innerHTML='';
        } else {
          const classId=state.params.classId||defaultClassId;
          const changed=rosterForClass(classId).filter(student=>{
            const input=document.querySelector(`[data-exam="${student.id}"]`);
            return input&&input.value!==studentProfile(student.id).plannedExam;
          });
          const other=changed.find(student=>{
            const source=studentProfile(student.id).plannedExamUpdatedBy;
            return source&&source!==current().label;
          });
          if(other){
            state.pendingProfileSave=full?'full':'exam';
            modal(`<h2>Xác nhận cập nhật dự tính thi</h2><p><b>${other.name}</b> đã được ${studentProfile(other.id).plannedExamUpdatedBy} cập nhật dự tính thi. Bạn đã confirm với ${studentProfile(other.id).plannedExamUpdatedBy==='Giáo viên'?'giáo viên':'tư vấn'} chưa?</p>${button('Đã confirm, lưu thay đổi','confirm-profile-save')}${button('Quay lại kiểm tra','close-modal','outline')}`);
            return;
          }
        }
        for(const student of rosterForClass(state.params.classId||defaultClassId)){
          const profile=studentProfile(student.id),category=document.querySelector(`[data-category="${student.id}"]`)?.value,exam=document.querySelector(`[data-exam="${student.id}"]`)?.value,commitment=document.querySelector(`[data-commitment="${student.id}"]`)?.value,note=document.querySelector(`[data-note="${student.id}"]`)?.value,status=document.querySelector(`[data-student-status="${student.id}"]`)?.value,needsSpecialAttention=document.querySelector(`[data-special-attention="${student.id}"]`)?.checked;
          if(full) await authBridge.updateStudentProfile({studentId:student.id,profileStatus:status,notableInformation:note,commitmentText:commitment,needsSpecialAttention});
          else if(needsSpecialAttention!==undefined&&needsSpecialAttention!==Boolean(profile.needsSpecialAttention)) await authBridge.updateStudentProfile({studentId:student.id,needsSpecialAttention});
          if(category&&full) await authBridge.updateEnrollment({classId:state.params.classId||defaultClassId,studentId:student.id,category});
          if(exam!==undefined) await authBridge.saveStudentExamPlan({studentId:student.id,plannedExamOn:exam});
          if(full) Object.assign(profile,{status:status||profile.status,note:note??profile.note,commitmentText:commitment??profile.commitmentText,needsSpecialAttention:needsSpecialAttention??profile.needsSpecialAttention});
          else if(needsSpecialAttention!==undefined) profile.needsSpecialAttention=needsSpecialAttention;
          Object.assign(profile,{plannedExam:exam??profile.plannedExam});
          const enrollment=database.enrollments.find(row=>row.classId===(state.params.classId||defaultClassId)&&row.studentId===student.id);if(enrollment&&category)enrollment.category=category;
        }
        render();notify(full?'Đã lưu hồ sơ, category, cam kết và dự tính thi trên IPU.':'Đã lưu dự tính thi trên IPU.');return;
      }
      if(action==='save-student-note'){
        const studentId=trigger.dataset.studentId;
        const note=document.querySelector('#student-note-editor')?.value.trim()||'';
        await authBridge.updateStudentProfile({studentId,notableInformation:note});
        const profile=studentProfile(studentId); if(profile) profile.note=note;
        document.querySelector('#modal-root').innerHTML=''; render();
        notify('Đã lưu thông tin đáng chú ý trên IPU.'); return;
      }
      const studentId=trigger.dataset.studentId,profile=studentProfile(studentId),classId=state.params.classId||defaultClassId;
      const email=document.querySelector('#profile-email')?.value.trim(),phone=document.querySelector('#profile-phone')?.value.trim(),status=document.querySelector('#profile-status')?.value,note=document.querySelector('#profile-note')?.value.trim(),commitment=document.querySelector('#profile-commitment')?.value.trim(),category=document.querySelector('#profile-category')?.value,exam=document.querySelector('#profile-exam')?.value;
      await authBridge.updateStudentProfile({studentId,email,phone,profileStatus:status,notableInformation:note,commitmentText:commitment});
      await authBridge.updateEnrollment({classId,studentId,category});
      await authBridge.saveStudentExamPlan({studentId,plannedExamOn:exam});
      Object.assign(profile,{email,phone,status,note,commitmentText:commitment,plannedExam:exam});
      const enrollment=database.enrollments.find(row=>row.classId===classId&&row.studentId===studentId);if(enrollment)enrollment.category=category;
      document.querySelector('#modal-root').innerHTML='';render();notify('Đã lưu hồ sơ học viên trên IPU.');
    }catch(error){notify(error instanceof Error?error.message:'Không thể cập nhật dữ liệu trên IPU.');}
  },true);
  // Class cards and class-information pages show the exact curriculum pointer
  // so Academic and Advisor never have to infer a class's version from its
  // name. Only Academic receives the change action.
  const sharedClassGridWithCurriculumPointer = sharedClassGrid;
  sharedClassGrid = function(canEditCategory){
    const html=sharedClassGridWithCurriculumPointer(canEditCategory);
    return html.replace(/(<p>Giáo viên phụ trách: <b>[^<]*<\/b><\/p>)/g,(match,teacher)=>{
      const card=match; return `${card}`;
    }).replace(/(<article class="card" data-class="[\s\S]*?<h2>)([^<]+)(<\/h2>)/g,(match,start,name,end)=>{
      const record=database.classes.find(item=>item.name===name); if(!record)return match;
      const pointer=curriculumAssignmentSummary(record);
      const change=state.role==='academic'?button('Đổi giáo án','open-class-curriculum-assignment','outline',`data-class-id="${record.id}"`):'';
      return `${start}${name}${end}${pointer}${change}`;
    });
  };
  const advisorClassesWithCurriculumPointer = advisorClasses;
  advisorClasses = function(){
    const html=advisorClassesWithCurriculumPointer();
    return html.replace(/(<article class="card" data-class="[\s\S]*?<h2>)([^<]+)(<\/h2>)/g,(match,start,name,end)=>{
      const record=database.classes.find(item=>item.name===name);return record?`${start}${name}${end}${curriculumAssignmentSummary(record)}`:match;
    });
  };
  const teacherClassDetailWithCurriculumPointer = teacherClassDetail;
  teacherClassDetail = function(){
    const html=teacherClassDetailWithCurriculumPointer();
    if(state.route==='classes'||state.role==='teacher')return html;
    const record=database.classes.find(item=>item.id===(state.params.classId||defaultClassId));
    if(!record)return html;
    const change=state.role==='academic'?button('Đổi giáo án / revision','open-class-curriculum-assignment','outline',`data-class-id="${record.id}"`):'';
    return `<section class="class-curriculum-banner">${curriculumAssignmentSummary(record)}${change}</section>${html}`;
  };
  const advisorClassDetailWithCurriculumPointer = advisorClassDetail;
  advisorClassDetail = function(){
    const html=advisorClassDetailWithCurriculumPointer();
    const record=database.classes.find(item=>item.id===(state.params.classId||defaultClassId));
    return record?`<section class="class-curriculum-banner">${curriculumAssignmentSummary(record)}</section>${html}`:html;
  };
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action]');if(!trigger)return;const action=trigger.dataset.action;
    if(!['save-global-holiday','save-class-holiday','save-teacher-leave','confirm-teacher-leave-after-advisor'].includes(action))return;
    event.preventDefault();event.stopImmediatePropagation();if(!state.authenticated||!authBridge.enabled){notify('Hãy đăng nhập để cập nhật ngày nghỉ trên IPU.');return;}
    try{
      if(action==='confirm-teacher-leave-after-advisor'){
        const pending=state.pendingTeacherLeave;if(!pending?.plans?.length)throw new Error('Không tìm thấy các ca nghỉ đang chờ xác nhận.');
        const saved=await Promise.all(pending.plans.map(async plan=>{const existing=(database.teacherLeaveEntries||[]).find(entry=>entry.teacherId===state.accountId&&entry.start===plan.day&&entry.end===plan.day&&entry.classIds?.includes(plan.classId));const data=await authBridge.saveCalendarEntry({id:existing?.id,scope:'teacher_leave',classId:plan.classId,teacherAccountId:state.accountId,startsOn:plan.day,endsOn:plan.day,title:pending.title});return {data,plan};}));
        saved.forEach(({data,plan})=>{const prior=(database.teacherLeaveEntries||[]).find(entry=>entry.id===data.id);if(prior){prior.start=data.starts_on||plan.day;prior.end=data.ends_on||plan.day;prior.note=data.title;prior.classIds=[plan.classId];}else database.teacherLeaveEntries.push({id:data.id,teacherId:state.accountId,classIds:[plan.classId],start:data.starts_on||plan.day,end:data.ends_on||plan.day,note:data.title});});
        state.pendingTeacherLeave=null;state.activeTeacherLeaveDate='';state.leaveCalendarSelections['teacher-leave']={start:'',end:'',days:[],classIdsByDate:{}};document.querySelector('#modal-root').innerHTML='';hydrateLiveDomain(await authBridge.getDomainSnapshot());render();notify(`Đã cập nhật nghỉ cho ${saved.length} ca/lớp.`);return;
      }
      if(action==='save-global-holiday'){
        const title=document.querySelector('#global-holiday-label')?.value.trim()||'Ngày nghỉ chung',startsOn=document.querySelector('#global-holiday-start')?.value,endsOn=document.querySelector('#global-holiday-end')?.value;if(!startsOn||!endsOn||startsOn>endsOn)throw new Error('Hãy chọn khoảng ngày nghỉ hợp lệ.');
        const data=await authBridge.saveCalendarEntry({scope:'global',startsOn,endsOn,title,exceptionClassIds:state.holidayExceptionIds||[]});database.globalCalendarEntries.push({id:data.id,label:data.title,start:data.starts_on,end:data.ends_on,exceptClassIds:data.exception_class_ids||[]});state.holidayExceptionIds=[];render();notify('Đã cập nhật ngày nghỉ chung trên IPU.');return;
      }
      if(action==='save-class-holiday'){
        const query=document.querySelector('#class-holiday-search')?.value.trim().toLowerCase(),day=document.querySelector('#class-holiday-date')?.value,record=database.classes.find(item=>item.id.toLowerCase()===query||item.id.toLowerCase().endsWith(`-${query}`));if(!day||!record)throw new Error('Hãy chọn lớp trong danh sách và chọn ngày nghỉ.');
        const data=await authBridge.saveCalendarEntry({scope:'class',classId:record.id,startsOn:day,endsOn:day,title:'Ngày nghỉ lớp'});record.calendar.holidays.push(day);database.classHolidayEntries.push({id:data.id,classId:record.id,day,updatedBy:'advisor'});render();notify(`Đã thêm ngày nghỉ cho ${record.name} trên IPU.`);return;
      }
      const mode=state.teacherLeaveMode||'range',selection=state.leaveCalendarSelections?.['teacher-leave']||{},title=document.querySelector('#teacher-leave-note')?.value.trim()||'Nghỉ phép Giáo viên',start=mode==='multiple'?'':document.querySelector('#teacher-leave-start')?.value,end=mode==='multiple'?'':document.querySelector('#teacher-leave-end')?.value;
      if(mode==='multiple'&&!(selection.days||[]).length)throw new Error('Hãy chọn ít nhất một ngày nghỉ trên lịch.');if(mode!=='multiple'&&(!start||!end||start>end))throw new Error('Hãy chọn khoảng ngày nghỉ hợp lệ.');
      const days=mode==='multiple'?[...(selection.days||[])]:leaveDateRange(start,end),assigned=teacherLeaveClasses(),plans=days.flatMap(day=>(selection.classIdsByDate?.[day]||[]).filter(classId=>teacherLeaveClassesOn(day,assigned).some(item=>item.id===classId)).map(classId=>({day,classId})));
      if(!plans.length)throw new Error('Hãy chọn ít nhất một ca/lớp trong ngày nghỉ. Bấm vào từng ngày để tick lớp cần nghỉ.');
      const conflict=plans.find(plan=>(database.classHolidayEntries||[]).some(entry=>entry.classId===plan.classId&&entry.day===plan.day)||assigned.some(item=>item.id===plan.classId&&(item.calendar?.holidays||[]).includes(plan.day)));
      if(conflict){state.pendingTeacherLeave={plans,title};const className=assigned.find(item=>item.id===conflict.classId)?.name||conflict.classId;modal(`<h2>Ngày này đã được Tư vấn đánh dấu nghỉ cho lớp</h2><p>Ngày <b>${leaveDateLabel(conflict.day)}</b> · <b>${escape(className)}</b> đã nằm trong lịch nghỉ lớp. Bạn đã xác nhận với Tư vấn rằng vẫn cần đăng ký nghỉ ca này chưa?</p><div class="modal-actions">${button('Đã xác nhận, vẫn lưu','confirm-teacher-leave-after-advisor','primary')}${button('Quay lại','close-modal','outline')}</div>`);return;}
      const saved=await Promise.all(plans.map(async plan=>{const existing=(database.teacherLeaveEntries||[]).find(entry=>entry.teacherId===state.accountId&&entry.start===plan.day&&entry.end===plan.day&&entry.classIds?.includes(plan.classId));const data=await authBridge.saveCalendarEntry({id:existing?.id,scope:'teacher_leave',classId:plan.classId,teacherAccountId:state.accountId,startsOn:plan.day,endsOn:plan.day,title});return {data,plan};}));
      saved.forEach(({data,plan})=>{const prior=(database.teacherLeaveEntries||[]).find(entry=>entry.id===data.id);if(prior){prior.start=data.starts_on||plan.day;prior.end=data.ends_on||plan.day;prior.note=data.title;prior.classIds=[plan.classId];}else database.teacherLeaveEntries.push({id:data.id,teacherId:state.accountId,classIds:[plan.classId],start:data.starts_on||plan.day,end:data.ends_on||plan.day,note:data.title});});state.activeTeacherLeaveDate='';state.leaveCalendarSelections['teacher-leave']={start:'',end:'',days:[],classIdsByDate:{}};hydrateLiveDomain(await authBridge.getDomainSnapshot());render();notify(`Đã cập nhật nghỉ cho ${saved.length} ca/lớp.`);
    }catch(error){notify(error instanceof Error?error.message:'Không thể cập nhật ngày nghỉ.');}
  },true);
  // Deadline rules are shared curriculum data.  Saving them here prevents the
  // legacy prototype handler from keeping a browser-only copy.
  document.addEventListener('click', async event => {
    const trigger=event.target.closest('[data-action="save-deadline-rules"]');
    if(!trigger) return;
    event.preventDefault();event.stopImmediatePropagation();
    if(!state.authenticated||!authBridge.enabled){notify('Hãy đăng nhập để lưu deadline trên IPU.');return;}
    trigger.disabled=true;
    notify('Đang lưu quy tắc deadline trên IPU…');
    try {
      const curriculum=currentCurriculum();
      if(!curriculum?.id) throw new Error('Không xác định được giáo án cần cập nhật.');
      const rules=database.curriculumDeadlineRules[curriculum.id] ||= {};
      const rows=[...document.querySelectorAll('[data-rule-submit]')].map(input=>{
        const taskKind=input.dataset.ruleSubmit;
        const submitDays=document.querySelector(`[data-rule-end="submit:${taskKind}"]`)?.checked?'course_end':Math.max(0,Number(input.value)||0);
        const markInput=document.querySelector(`[data-rule-mark="${taskKind}"]`);
        const markDays=document.querySelector(`[data-rule-end="mark:${taskKind}"]`)?.checked?'course_end':Math.max(0,Number(markInput?.value)||0);
        return {taskKind,submitDays,markDays};
      });
      for(const row of rows){
        await authBridge.saveCurriculumDeadlineRule({curriculumId:curriculum.id,...row});
        rules[row.taskKind]={submitDays:row.submitDays,markDays:row.markDays};
      }
      document.querySelector('#modal-root').innerHTML='';render();notify('Đã lưu quy tắc deadline của giáo án trên IPU.');
    } catch(error) { notify(`Không thể lưu quy tắc deadline: ${error instanceof Error?error.message:'Lỗi không xác định.'}`); }
    finally { trigger.disabled=false; }
  },true);
  // Creating or duplicating a curriculum is real authoring work.  Intercept
  // the former prototype buttons before their browser-only handlers so the
  // new curriculum, its revision and every session exist in Supabase first.
  document.addEventListener('click', async event => {
    const trigger=event.target.closest('[data-action]');if(!trigger)return;
    const action=trigger.dataset.action;
    if(!['save-new-curriculum','confirm-duplicate-curriculum'].includes(action))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(!state.authenticated||!authBridge?.enabled){notify('Hãy đăng nhập để tạo giáo án trực tiếp trên IPU.');return;}
    try{
      if(action==='save-new-curriculum'){
        const levelSelect=document.querySelector('#new-curriculum-level');
        const levelName=levelSelect?.selectedOptions?.[0]?.dataset.levelName || '';
        const idPrefix=levelSelect?.value || '';
        const name=levelName;
        const id=idPrefix ? `${idPrefix}-${crypto.randomUUID()}` : '';
        const sessions=Number(document.querySelector('#new-curriculum-sessions')?.value);
        if(!name||!id||sessions<1||sessions>100)throw new Error('Hãy chọn loại giáo án và nhập số buổi hợp lệ.');
        const saved=await authBridge.createCurriculum({curriculumId:id,name,levelName,sessionCount:sessions});
        database.curricula[id]={id,name,levelName,sessions,version:saved.revision.version_label,revisionId:saved.revision.id,tasks:[],sessionNames:Object.fromEntries((saved.sessions||[]).map(row=>[row.session_number,row.title]))};
        database.curriculumDeadlineRules[id]={};
        document.querySelector('#modal-root').innerHTML='';go('curriculum-edit',{curriculumId:id});notify('Đã tạo giáo án mới trên Supabase.');return;
      }
      const sourceId=trigger.dataset.curriculumId||state.params.curriculumId;
      const source=database.curricula[sourceId];
      const name=document.querySelector('#duplicate-curriculum-name')?.value.trim();
      if(!source||!name)throw new Error('Hãy nhập tên giáo án mới.');
      const baseId=`${source.id}-v2`.replace(/[^a-z0-9-]/gi,'-').toLowerCase();
      let id=baseId,serial=2;while(database.curricula[id]){id=`${baseId}-${serial++}`;}
      const saved=await authBridge.createCurriculum({curriculumId:id,name,sessionCount:source.sessions||42,versionLabel:'1.0'});
      const clonedTasks=[];
      for(const sourceTask of source.tasks||[]){
          const code=sourceTask.id;
          const row=await authBridge.saveMasterTask({
          curriculumId:saved.curriculum.curriculum_id,revisionId:saved.revision.id,taskCode:code,session:sourceTask.session,taskKind:sourceTask.taskKind||sourceTask.type,
          title:sourceTask.title,shortTitle:sourceTask.shortTitle||sourceTask.title,instructionsHtml:sourceTask.instructions||'',
          resourceUrl:sourceTask.resource?.url||null,promptImagePath:sourceTask.promptImagePath||sourceTask.promptImage||null,minimumWords:sourceTask.minWords??null,
          requiresTeacherMarking:Boolean(sourceTask.requiresTeacherMarking),commitmentEligible:Boolean(sourceTask.commitmentEligible),
          isExam:Boolean(sourceTask.exam),archivedAt:sourceTask.archivedAt||null,
          taskData:{...(sourceTask.taskData||{}),instructions:sourceTask.instructions||'',hints:sourceTask.hints||'',video:sourceTask.video||'',templateHtml:sourceTask.templateHtml||'',promptHtml:sourceTask.promptHtml||'',questionHtml:sourceTask.questionHtml||'',taskKind:sourceTask.taskKind||sourceTask.type},
        });
        clonedTasks.push({...JSON.parse(JSON.stringify(sourceTask)),remoteTaskId:row.id});
      }
      const rules=database.curriculumDeadlineRules[source.id]||{};
      for(const [taskKind,rule] of Object.entries(rules))await authBridge.saveCurriculumDeadlineRule({curriculumId:id,taskKind,submitDays:rule.submitDays,markDays:rule.markDays});
      database.curricula[id]={...JSON.parse(JSON.stringify(source)),id,name,version:saved.revision.version_label,revisionId:saved.revision.id,tasks:clonedTasks,sessionNames:Object.fromEntries((saved.sessions||[]).map(row=>[row.session_number,row.title]))};
      database.curriculumDeadlineRules[id]=JSON.parse(JSON.stringify(rules));
      document.querySelector('#modal-root').innerHTML='';go('curriculum-edit',{curriculumId:id});notify('Đã tạo bản sao giáo án trên Supabase.');
    }catch(error){notify(error instanceof Error?error.message:'Không thể lưu giáo án trên Supabase.');}
  },true);
  // CRM writes are also intercepted before the former demo-only handlers.
  // A browser refresh therefore never loses a created learner, a fee update or
  // an archived CRM record.
  advisorModule?.installCrmPersonActions(sharedScope);
  // CRM money fields accept plain digits but always present VND in the familiar
  // Vietnamese thousands format while the advisor types.
  document.addEventListener('input', event => {
    const input=event.target.closest('[data-money-input]');
    if(!input) return;
    const digits=String(input.value||'').replace(/\D/g,'');
    input.value=digits?Number(digits).toLocaleString('vi-VN'):'';
  },true);
  advisorModule?.installAdvisorSearchAndCrmFields(sharedScope);
  // Teacher documents, shared resource folders and certificate PDFs are all
  // stored remotely.  These intercept the earlier prototype handlers.
  teacherModule?.installDocumentLibraryActions(sharedScope);
  document.addEventListener('dragover',event=>{
    const zone=event.target.closest('[data-certificate-dropzone]');if(!zone)return;
    event.preventDefault();if(event.dataTransfer)event.dataTransfer.dropEffect='copy';zone.classList.add('is-dragging');
  },true);
  document.addEventListener('dragleave',event=>{
    const zone=event.target.closest('[data-certificate-dropzone]');if(!zone)return;
    if(!event.relatedTarget||!zone.contains(event.relatedTarget))zone.classList.remove('is-dragging');
  },true);
  document.addEventListener('drop',event=>{
    const zone=event.target.closest('[data-certificate-dropzone]');if(!zone)return;
    event.preventDefault();event.stopImmediatePropagation();zone.classList.remove('is-dragging');
    const files=[...(event.dataTransfer?.files||[])],file=files[0],input=zone.closest('.certificate-template-controls')?.querySelector('[data-action="upload-certificate-template"]');
    if(files.length!==1){notify('Hãy thả một file PDF template mỗi lần.');return;}
    if(!file||(!/\.pdf$/i.test(file.name||'')&&file.type!=='application/pdf')){notify('Chỉ nhận file PDF chứng chỉ.');return;}
    if(!input){notify('Không tìm thấy ô tải PDF của giáo án này.');return;}
    try{const transfer=new DataTransfer();transfer.items.add(file);input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));}
    catch{notify('Trình duyệt chưa hỗ trợ kéo-thả file. Hãy dùng nút Chọn PDF.');}
  },true);
  document.addEventListener('change', async event => {
    const input=event.target.closest('[data-action="upload-certificate-template"]');if(!input) return;
    event.stopImmediatePropagation();
    if(!state.authenticated||!authBridge?.enabled){notify('Hãy đăng nhập để tải template chứng chỉ lên IPU.');return;}
    const file=input.files?.[0],curriculumId=input.dataset.curriculumId||Object.values(database.curricula).find(item=>item.certificateTemplateId===input.dataset.templateId)?.id;if(!file||!curriculumId) return;
    const fileLabel=input.closest('.certificate-template-controls')?.querySelector('[data-certificate-file-name]');if(fileLabel)fileLabel.textContent=file.name;
    if(!/\.pdf$/i.test(file.name||'')&&file.type!=='application/pdf'){notify('Chỉ nhận file PDF chứng chỉ.');input.value='';return;}
    try {const template=await authBridge.uploadCertificateTemplate({curriculumId,file,name:file.name});database.certificateTemplates[template.id]={id:template.id,curriculumId,name:template.name,fileName:template.name,frontPreview:template.front_signed_url||'',backPreview:template.back_signed_url||'',frontStoragePath:template.front_storage_path,backStoragePath:template.back_storage_path,nameField:template.name_field||{},completionDateField:template.completion_date_field||{}};database.curricula[curriculumId].certificateTemplateId=template.id;render();notify('Đã cập nhật template chứng chỉ trên IPU.');}catch(error){notify(error instanceof Error?error.message:'Không thể tải template chứng chỉ lên IPU.');}
  },true);
  // Teacher-local curriculum actions must never fall back to an in-memory
  // class copy.  The database row is the authority and is restricted by IPU 12.
  document.addEventListener('click', async event => {
    const trigger=event.target.closest('[data-action]'); if(!trigger) return;
    const action=trigger.dataset.action;
    if(!['save-class-curriculum-edit','confirm-delete-class-curriculum-task'].includes(action)) return;
    event.preventDefault();event.stopImmediatePropagation();
    if(!state.authenticated||!authBridge?.enabled){notify('Hãy đăng nhập để cập nhật giáo án lớp trên IPU.');return;}
    const classId=trigger.dataset.classId||state.params.classId||defaultClassId;
    const task=classCurriculumTasks(classId).find(item=>item.id===trigger.dataset.id);
    if(!task){notify('Không tìm thấy task của lớp.');return;}
    if(task.source!=='teacher_extra') { notify('Task gốc chỉ Team Học thuật có thể chỉnh sửa hoặc ẩn.');return; }
    try {
      const isArchive=action==='confirm-delete-class-curriculum-task';
      const title=isArchive?task.title:(document.querySelector('#class-edit-title')?.value.trim()||task.title);
      const instructions=isArchive?task.instructions:(document.querySelector('#class-edit-instructions')?.value.trim()||task.instructions||'');
      const resource=isArchive?(task.resource?.url||task.video||null):(document.querySelector('#class-edit-resource')?.value.trim()||null);
      const saved=await authBridge.saveClassTask({
        id:task.remoteTaskId||task.classTaskId||null, classId, taskCode:task.id, session:task.session,
        title, taskKind:task.taskKind||task.type, instructionsHtml:instructions,
        resourceUrl:resource, promptImagePath:task.promptImagePath||task.promptImage||null, minimumWords:task.minWords??null,
        requiresTeacherMarking:Boolean(task.requiresTeacherMarking), submitDueAt:task.manualSubmitDeadline||task.submitDueAt||null,
        markDueAt:task.manualMarkDeadline||task.markDueAt||null, archivedAt:isArchive?new Date().toISOString():null,
        taskData:{...(task.taskData||{}),instructions,hints:task.hints||'',video:task.type==='speaking'?resource:(task.video||''),taskKind:task.taskKind||task.type},
      });
      const index=database.classTasks.findIndex(item=>item.remoteTaskId===saved.id||item.id===task.id);
      if(isArchive){if(index>=0) database.classTasks.splice(index,1);} else {
        const next={...task,title,instructions,remoteTaskId:saved.id,classTaskId:saved.id,video:task.type==='speaking'?resource:task.video,resource:task.type==='speaking'?task.resource:(resource?{label:'Mở tài liệu',url:resource}:task.resource)};
        if(index>=0) database.classTasks[index]=next; else database.classTasks.push(next);
      }
      document.querySelector('#modal-root').innerHTML='';render();notify(isArchive?'Đã ẩn task giao thêm khỏi lớp trên IPU.':'Đã lưu giáo án riêng của lớp trên IPU.');
    } catch(error) { notify(error instanceof Error?error.message:'Không thể cập nhật task riêng của lớp.'); }
  },true);
  const accountInitials=name=>String(name||'').trim().split(/\s+/).filter(Boolean).map(part=>part[0]).slice(0,2).join('').toUpperCase();
  const notificationDateText=value=>{const dateValue=value?new Date(value):null;if(!dateValue||Number.isNaN(dateValue))return 'Vừa cập nhật';const minutes=Math.max(0,Math.round((Date.now()-dateValue)/60000));return minutes<60?'Vừa cập nhật':minutes<1440?`${Math.floor(minutes/60)} giờ trước`:dateValue.toLocaleDateString('vi-VN');};
  const notificationTaskId=(classId,studentId,taskId,group)=>`${group}:${classId}:${studentId}:${taskId}`;
  const notificationItems=()=>{
    if(state.role==='teacher'){
      const classList=database.classes.filter(item=>item.teacherId===state.accountId||(!state.accountId&&item.id===defaultClassId));
      const records=[];
      (classList.length?classList:[database.classes.find(item=>item.id===defaultClassId)]).filter(Boolean).forEach(classRecord=>{
        classCurriculumTasks(classRecord.id).filter(task=>task.requiresTeacherMarking||['wt1','wt2','speaking'].includes(task.type)).forEach(task=>{
          rosterForClass(classRecord.id).forEach(student=>{
            const status=submissionStatusFor(student.id,task,classRecord.id);if(!['submitted','late'].includes(status)||markingStatusFor(student.id,task.id,classRecord.id))return;
            const submission=database.submissions[student.id]||{},versions=submission.versions?.[classTaskIdFor(classRecord.id,task)]||submission.versions?.[task.id]||[],latest=versions.at(-1),dueAt=markingDueFor(task),hours=(new Date(dueAt)-Date.now())/36e5,tone=hours<=0?'critical':hours<=24?'urgent':'attention',versionCount=versions.length||1;
            records.push({id:notificationTaskId(classRecord.id,student.id,task.id,'teacher'),group:hours<=24?'priority':'new',tone,icon:hours<=24?'!':'↑',title:hours<=24?`${student.name} · cần chấm ${task.title}`:`${student.name} vừa nộp ${task.title}`,detail:hours<=24?`Hạn chấm ${date(dueAt)}`:`${classRecord.name} · ${versionCount} version để chọn`,time:latest?.submittedAt||dueAt,action:'open-class-submission',classId:classRecord.id,studentId:student.id,taskId:task.id});
          });
        });
      });
      return records.sort((left,right)=>left.group.localeCompare(right.group)||String(right.time).localeCompare(String(left.time)));
    }
    if(state.role==='student'){
      const studentId=currentStudentId(),classId=currentStudentClassId(),allTasks=classCurriculumTasks(classId).filter(task=>!task.pathwayOnly||enrollmentCategory(studentId,classId)==='learning_path'),items=[];
      allTasks.forEach(task=>{
        const status=submissionStatusFor(studentId,task,classId),dueAt=dueFor(task,classId),hours=(new Date(dueAt)-Date.now())/36e5;
        if(status==='missing'&&hours>0&&hours<=48)items.push({id:notificationTaskId(classId,studentId,task.id,'due'),group:'deadline',tone:'urgent',icon:'<i class=ic-clock></i>',title:`Sắp đến hạn · ${task.title}`,detail:`Còn ${hours<=24?'chưa đầy 24 giờ':'48 giờ'} để nộp`,time:dueAt,action:'open-task',taskId:task.id});
        if(status==='missing'&&hours<=0)items.push({id:notificationTaskId(classId,studentId,task.id,'overdue'),group:'overdue',tone:'critical',icon:'!',title:`Đã quá hạn · ${task.title}`,detail:'Bạn vẫn có thể mở bài để xem yêu cầu.',time:dueAt,action:'open-task',taskId:task.id,once:true});
        const marked=markingStatusFor(studentId,task.id,classId,{anyVersion:true});if(marked?.publishedAt)items.push(marked.external?{id:notificationTaskId(classId,studentId,task.id,'external-review'),group:'feedback',tone:'positive',icon:'<i class=ic-check></i>',title:`Đã chấm trên Google Docs · ${task.title}`,detail:'Giáo viên đã cập nhật trạng thái chấm bài.',time:marked.publishedAt,action:'open-task',taskId:task.id,classId}:{id:notificationTaskId(classId,studentId,task.id,'feedback'),group:'feedback',tone:'positive',icon:'<i class=ic-check></i>',title:`Feedback đã sẵn sàng · ${task.title}`,detail:'Giáo viên đã phát hành nhận xét cho bạn.',time:marked.publishedAt,action:'open-feedback',taskId:task.id,classId});
      });
      return items.sort((left,right)=>String(right.time).localeCompare(String(left.time)));
    }
    return [];
  };
  const notificationPanel=()=>{const items=notificationItems(),actionable=items.filter(item=>item.group==='priority'||item.group==='deadline'||item.group==='overdue').length,seen=new Set(state.notificationRead||[]),visible=items.filter(item=>!item.once||!seen.has(item.id)),groups=state.role==='teacher'?[['priority','Cần ưu tiên chấm'],['new','Bài mới nộp']]:[['deadline','Sắp đến hạn'],['overdue','Đã quá hạn'],['feedback','Feedback đã sẵn sàng']];return {actionable,html:`<div class="notification-shell"><button class="notification-bell" data-action="toggle-notifications" aria-expanded="${state.notificationOpen}" aria-label="Thông báo" title="Thông báo"><i class=ic-bell></i>${actionable?`<b>${actionable>9?'9+':actionable}</b>`:''}</button>${state.notificationOpen?`<section class="notification-panel" aria-label="Danh sách thông báo"><header><div><b>Thông báo</b><small>${actionable?`${actionable} việc cần xử lý`:'Bạn đã xử lý hết việc cần thiết'}</small></div><button class="plain" data-action="mark-all-notifications-read">Đánh dấu đã đọc</button></header><div class="notification-list">${groups.map(([group,label])=>{const list=visible.filter(item=>item.group===group);return list.length?`<section><h3>${label}</h3>${list.map(item=>`<button class="notification-item is-${item.tone}" data-action="${item.action}" data-id="${item.taskId}" data-class-id="${item.classId||''}" data-student-id="${item.studentId||''}" data-notification-id="${item.id}"><i>${item.icon}</i><span><b>${escape(item.title)}</b><small>${escape(item.detail)} · ${notificationDateText(item.time)}</small></span></button>`).join('')}</section>`:'';}).join('')||'<p class="notification-empty">Chưa có thông báo mới.</p>'}</div></section>`:''}</div>`};};
  const productGuideCommon={route:'__common',label:'Công cụ dùng chung',summary:'Các thao tác điều hướng và tài khoản xuất hiện xuyên suốt ứng dụng.',steps:['Chọn mục trên thanh bên để mở tab; dùng nút thu gọn/mở rộng để có thêm không gian.','Bấm biểu tượng chuông (nếu role có thông báo) để xem việc mới, mở thông báo để đi thẳng tới bài/lớp liên quan hoặc chọn “Đánh dấu đã đọc”.','Bấm khu vực tài khoản ở cuối thanh bên để mở hồ sơ, chuyển sang role khác nếu tài khoản đã được cấp role đó, xem trợ giúp hoặc đăng xuất.','Mở “Hướng dẫn sử dụng” bất cứ lúc nào; chọn role và tab ở cột trái để tra cứu, không làm thay đổi dữ liệu.'],tips:['Màn hình hoặc nút có thể khác nhau theo quyền được cấp, lớp được phân công và cấu hình của tài khoản.']};
  const productGuideCatalog={
    student:{label:'Học viên',screens:[
      {route:'dashboard',label:'Trang chủ',summary:'Tổng hợp tiến độ, cam kết học tập, bài cần ưu tiên và feedback mới.',steps:['Xem thẻ “Việc quan trọng nhất hôm nay”; bấm “Làm bài ngay” để vào thẳng bài, hoặc mở Sổ tay học tập để xem theo Buổi.','Đọc các thẻ tiến độ Writing Task 1, Task 2 và Speaking; thanh tiến độ cho biết số bài đã hoàn thành so với mục tiêu.','Xem thẻ feedback mới để mở nhận xét gần nhất; các thông báo sắp đến hạn/quá hạn cũng nằm ở chuông thông báo.'],tips:['Bài giao thêm có thể xuất hiện ở Extra và không thuộc Buổi học.']},
      {route:'course',label:'Sổ tay học tập',summary:'Tìm bài theo Buổi, mở bài Writing/Speaking, hoàn thành task và gửi bài.',steps:['Chọn lớp nếu tài khoản có nhiều lớp; chọn Buổi ở dải bên trái hoặc nhập số vào ô “Đi tới buổi”. Trạng thái cho biết số task đã hoàn thành.','Mở task để xem đề, hướng dẫn, hạn nộp và gợi ý. Với Task 2, nhập/dán đề vào ô “Đề Task 2 (phải điền đề)” trước khi viết.','Trong Writing, soạn bài ở vùng bài làm; B/I/U và Danh sách áp dụng cho phần đang chọn. Bài tự lưu nháp; dùng “Lưu ngay” nếu muốn lưu thủ công, rồi “Nộp bài” để gửi cho giáo viên.','Không cần đạt số từ tối thiểu mới gửi bài; bộ đếm từ chỉ để tham khảo. Kiểm tra thông báo xác nhận sau khi nộp.','Với Speaking, mở câu hỏi/video, đăng video YouTube ở chế độ Unlisted, dán link rồi bấm “Kiểm tra & lưu link”; xem trước để xác nhận link đúng.','Bấm Extra bên cạnh Tài nguyên lớp để xem/tạo bài nộp thêm; chọn dạng bài, điền nội dung và gửi để giáo viên chấm.'],tips:['Nếu bài đã gửi nhiều lần, kiểm tra phiên bản trong màn hình bài/feedback trước khi thao tác xóa.']},
      {route:'results',label:'Kết quả & feedback',summary:'Theo dõi bài Writing/Speaking đã nộp và phản hồi giáo viên đã phát hành.',steps:['Mở từng Buổi để xem bài nào đã được chấm và bài nào còn đang chờ.','Bấm “Xem feedback” để đọc điểm, tiêu chí, nhận xét tổng quan và nhận xét trực tiếp trên bài.','Dùng nút tải PDF cho Writing; với Speaking có thể tải audio hoặc phần nhận xét nếu các tệp đã được giáo viên phát hành.','Mở danh sách phiên bản của bài để chọn đúng lần nộp; nếu cần xóa, chọn đúng version và đọc tên học viên/bài trong hộp xác nhận trước khi xác nhận xóa.'],tips:['Chỉ feedback đã phát hành mới hiện cho học viên; nháp của giáo viên không phải kết quả cuối.']},
      {route:'certificate',label:'Chứng chỉ',summary:'Điền thông tin hiển thị và tải chứng chỉ khi hồ sơ đủ điều kiện.',steps:['Nhập/kiểm tra tên sẽ in trên chứng chỉ và ngày kết khóa theo hướng dẫn của màn hình.','Dùng “Xem trước” để kiểm tra chính tả, bố cục và thông tin lớp trước khi tải.','Chọn “Tải chứng chỉ” khi hệ thống cho phép; nếu nút chưa khả dụng, kiểm tra điều kiện hoàn thành hoặc liên hệ giáo viên/tư vấn viên.']},
      {route:'profile',label:'Hồ sơ',summary:'Kiểm tra thông tin cá nhân và thông tin liên hệ gắn với tài khoản học viên.',steps:['Đối chiếu họ tên, mã học viên, số điện thoại, email và lớp đang học.','Nếu có trường chỉnh sửa, cập nhật rồi lưu; nếu thông tin bị khóa/không chính xác, báo giáo viên hoặc tư vấn viên để đồng bộ hồ sơ.','Không chia sẻ mật khẩu; nếu không đăng nhập được, dùng luồng hỗ trợ/đặt lại mật khẩu của IPU.']}
    ],workflows:[]},
    teacher:{label:'Giáo viên',screens:[
      {route:'queue',label:'Trang chủ GV / Hàng chờ',summary:'Ưu tiên bài mới nộp và hạn chấm gần nhất.',steps:['Xem nhóm Writing/Speaking và các cảnh báo; thời hạn gần hoặc quá hạn được đưa lên trước.','Bấm vào bài/học viên để mở đúng lớp, task và phiên bản cần chấm; dùng bộ lọc lớp nếu màn hình hiển thị.','Sau khi phát hành feedback, quay lại hàng chờ để xác nhận bài đã rời nhóm cần xử lý.'],tips:['Tên người nộp, lớp, Buổi/bài thêm và thời gian nộp giúp phân biệt các bài trùng tên.']},
      {route:'teacher-marking',label:'Chấm bài',summary:'Duyệt bài nộp theo học viên, bài tập hoặc phiên bản; nhận xét và phát hành feedback.',steps:['Chọn cách xem phù hợp: theo học viên, theo bài nộp hoặc theo task; mở lớp/Buổi để thu hẹp danh sách.','Mở bài và chọn đúng version cần chấm; đối chiếu tên học viên, lớp, Buổi hoặc nhãn “Bài thêm” trước khi nhập điểm.','Nhập điểm và đánh giá tiêu chí; thêm comment bằng cách chọn đoạn văn bản rồi nhập/ghi tiếp nhận xét. Có thể dùng đoạn mẫu và sửa nội dung ngay tại vùng comment.','Dùng lưu nháp khi chưa hoàn tất; chọn phát hành/gửi feedback khi đã rà soát xong để học viên nhìn thấy kết quả.','Từ danh sách phiên bản, có thể chọn version cần xóa; hộp xác nhận hiển thị học viên và bài để giáo viên kiểm tra lại trước khi xóa.'],tips:['Không đóng trang khi đang lưu; chờ thông báo lưu thành công. Feedback nháp không thay thế feedback đã phát hành.']},
      {route:'classes',label:'Lớp của tôi',summary:'Mở lớp được phân công để xem sĩ số, giáo án, bài nộp và tiến độ.',steps:['Tìm lớp bằng tên/mã hoặc chọn lớp trong danh sách.','Mở chi tiết lớp để xem danh sách học viên, giáo án đang áp dụng, tài nguyên lớp và thông tin vận hành.','Chuyển sang tiến độ lớp để xem theo Buổi/task; chọn một học viên hoặc task để đi tới bài nộp/feedback liên quan.','Dùng menu thao tác của lớp/học viên để mở chức năng chi tiết; chỉ các thao tác được cấp quyền mới xuất hiện.'],tips:['Khi đóng cửa sổ chỉnh sửa hoặc bật/tắt cam kết, trang giữ vị trí cuộn để bạn tiếp tục tại chỗ.']},
      {route:'teacher-documents',label:'Tài liệu của tôi',summary:'Tổ chức tài liệu/mẫu để tái sử dụng khi giao bài và chấm bài.',steps:['Chọn thư mục hoặc tạo thư mục mới để phân loại tài liệu.','Tải lên/tạo tài liệu hoặc dán liên kết; mở tài liệu để kiểm tra quyền truy cập trước khi chia sẻ.','Dùng nút ba chấm trên tài liệu để đổi tên, di chuyển hoặc xóa; xác nhận kỹ nếu thao tác không thể hoàn tác.','Khi soạn nội dung, chọn đoạn rồi dùng thanh định dạng; lưu thay đổi trước khi rời trang.'],tips:['Tệp Google Drive cần được chia sẻ đúng quyền để học viên có thể mở.']},
      {route:'students',label:'Học viên',summary:'Tìm và lọc học viên của lớp được phân công.',steps:['Nhập tên hoặc mã học viên vào ô tìm kiếm.','Lọc theo lớp và trạng thái; chọn “Tất cả” để xóa bộ lọc.','Bấm tên học viên để xem hồ sơ, tiến độ theo Buổi, các task đã nộp và feedback liên quan.','Từ chi tiết học viên, mở bài nộp đúng task/version để chấm hoặc phản hồi.']},
      {route:'leave',label:'Nghỉ phép',summary:'Gửi ngày nghỉ và chọn lớp/ca bị ảnh hưởng để lịch học được cập nhật đúng.',steps:['Chọn chế độ theo khoảng ngày hoặc nhiều ngày riêng lẻ; chuyển tháng bằng mũi tên và bấm ngày trên lịch.','Với ngày nghỉ lớp, chọn các lớp/ca tương ứng trong menu hiện ra; dữ liệu ca được lấy từ lớp đang được phân công.','Kiểm tra chú thích, ngày bắt đầu/kết thúc và danh sách lớp liên quan; điền ghi chú nếu cần.','Bấm “Cập nhật ngày nghỉ” và kiểm tra thẻ ngày nghỉ vừa lưu ở danh sách.'],tips:['Ngày nghỉ cá nhân và nghỉ một số lớp là hai phạm vi khác nhau; rà đúng phạm vi trước khi lưu.']}
    ],workflows:[
      {label:'Mở bài nộp / phiên bản',summary:'Luồng mở từ hàng chờ, lớp hoặc học viên.',steps:['Chọn học viên và task; kiểm tra nhãn Buổi/Bài thêm và thời điểm nộp.','Chuyển giữa các version để so sánh bài; chỉ xóa version sau khi xác nhận đúng người và đúng lần nộp.','Mở chấm bài, lưu nháp hoặc phát hành feedback; quay lại danh sách bằng nút trở về.']},
      {label:'Tiến độ lớp',summary:'Màn hình phụ mở từ chi tiết lớp.',steps:['Chọn dạng bảng/tổng quan nếu có; lọc Buổi hoặc task để tập trung vào nhóm cần theo dõi.','Đọc trạng thái đã nộp, đúng hạn, trễ hạn, chưa nộp và cam kết của từng task.','Bấm task/học viên để mở chi tiết; sau chỉnh sửa, vị trí cuộn được giữ để tiếp tục rà soát.']}
    ]},
    academic:{label:'Team học thuật',screens:[
      {route:'curricula',label:'Giáo án',summary:'Tạo, sao chép, nhập và mở giáo án.',steps:['Chuyển giữa chế độ Lưới và Danh sách để tìm giáo án.','Bấm “Mở giáo án” để chỉnh nội dung; “Duplicate giáo án” tạo bản sao độc lập để chỉnh sửa.','Dùng “Import Excel” để chọn workbook; kiểm tra dữ liệu sau khi nhập trước khi áp dụng.','Dùng nút ba chấm/thao tác xóa với giáo án thừa và xác nhận kỹ trước khi xóa.']},
      {route:'academic-classes',label:'Các lớp đang học',summary:'Xem lớp và giáo án bản lớp đang sử dụng.',steps:['Chọn lớp cần kiểm tra và mở giáo án đang áp dụng.','Chọn Buổi ở cột bên; xem/đổi nội dung task hoặc tài nguyên theo quyền được cấp.','Mở chi tiết lớp để xem roster, bài tập và tiến độ; chỉnh sửa lớp không làm thay đổi giáo án gốc nếu lớp dùng bản sao.']},
      {route:'academic-progress',label:'Thống kê',summary:'Theo dõi mức độ triển khai và tiến độ học tập của các lớp.',steps:['Chọn lớp, giáo án hoặc khoảng thời gian nếu bộ lọc có sẵn.','Đọc bảng/biểu đồ theo Buổi và task; so sánh số học viên hoàn thành, còn thiếu và bài cần xử lý.','Bấm dòng dữ liệu để mở lớp hoặc task nguồn; dùng xuất/tải nếu màn hình cung cấp.']},
      {route:'resources',label:'Tài liệu',summary:'Quản lý tài nguyên dùng trong giáo án và lớp học.',steps:['Tìm theo tên hoặc mở thư mục phù hợp; kiểm tra loại tệp và liên kết.','Tải lên tài liệu, tạo thư mục hoặc dán URL theo các nút trên màn hình.','Mở thử liên kết/tài liệu để xác nhận nội dung và quyền truy cập; sau đó gắn vào task/Buổi phù hợp.','Dùng menu thao tác để đổi tên, di chuyển hoặc xóa tài nguyên; xác nhận trước khi xóa.']}
    ],workflows:[
      {label:'Chỉnh sửa giáo án / task',summary:'Màn hình mở từ danh sách giáo án hoặc Buổi.',steps:['Mở đúng giáo án, chọn Buổi; dùng “Thêm task” để tạo bài và chọn dạng bài.','Nhập tên task, hướng dẫn, hạn, tài nguyên và tùy chọn cam kết; lưu để áp dụng vào bản giáo án đang chỉnh.','Trong vùng rich text, đặt con trỏ/chọn đoạn rồi dùng B/I/U, danh sách, căn lề, màu và bảng; kiểm tra lại nội dung sau khi bấm lưu.','Dùng menu thao tác của task để chỉnh sửa, sắp xếp/nhân bản hoặc xóa; xác nhận đúng Buổi và task.'],tips:['Font và cỡ chữ được cố định theo thiết kế hiện tại; phần định dạng còn lại tác động lên đoạn đang chọn.']},
      {label:'Xem trước cho học viên',summary:'Luồng xem thử giáo án/task trước khi triển khai.',steps:['Chọn “Xem trước” ở giáo án hoặc task để mở góc nhìn học viên.','Kiểm tra đề, nội dung, tài liệu, hạn và phần bắt buộc; quay lại chỉnh sửa nếu còn thiếu.','Đóng xem trước để trở về đúng Buổi/task đang làm.']}
    ]},
    advisor:{label:'Tư vấn viên',screens:[
      {route:'advisor-dashboard',label:'Tổng quan',summary:'Tóm tắt học viên cần chăm sóc, lớp và công việc CRM sắp đến hạn.',steps:['Đọc các chỉ số và danh sách việc cần làm; ưu tiên follow-up quá hạn hoặc học viên có rủi ro.','Bấm thẻ/học viên để mở hồ sơ CRM; xử lý việc tại hồ sơ thay vì ghi chú rời.','Dùng lối tắt tới lớp, nhắc phí, KPI hoặc lịch nghỉ để tiếp tục quy trình.']},
      {route:'advisor-crm',label:'CRM học viên',summary:'Quản lý lead, học viên, lịch sử chăm sóc, học phí và việc follow-up.',steps:['Tìm học viên theo tên/mã/điện thoại; lọc trạng thái, lớp, người phụ trách hoặc nguồn nếu có.','Mở hồ sơ để xem thông tin liên hệ, tình trạng tuyển sinh, lớp, học phí và lịch sử chăm sóc.','Thêm học viên mới bằng biểu mẫu hoặc Import; tải mẫu, điền cột bắt buộc, kiểm tra lỗi trùng/sai rồi mới xác nhận nhập.','Ghi nhận lần gọi/tin nhắn, kết quả chăm sóc và ngày follow-up tiếp theo; tạo việc cần làm để không bỏ quên.','Cập nhật trạng thái lead/học thử/đang học, người phụ trách và thông tin lớp; lưu rồi kiểm tra lại hồ sơ.'],tips:['Dữ liệu CRM và dữ liệu bài học là các phần liên quan nhưng không đồng nhất; chỉnh thông tin tuyển sinh không tự chấm hoặc nộp bài.']},
      {route:'advisor-classes',label:'Quản lý lớp',summary:'Tạo/xem lớp, sắp xếp học viên và theo dõi vận hành.',steps:['Tìm lớp theo tên, giáo viên hoặc trạng thái; mở lớp để xem danh sách và thông tin lớp.','Tạo lớp mới bằng cách chọn giáo án, lịch/khóa học và giáo viên; lưu rồi rà lại thông tin.','Thêm/chuyển học viên vào lớp, kiểm tra không trùng và xác nhận lớp đúng trước khi lưu.','Mở tiến độ lớp hoặc chi tiết học viên để theo dõi bài nộp, cam kết và ngày nghỉ.']},
      {route:'advisor-certificate-templates',label:'Template chứng chỉ',summary:'Tạo và duy trì mẫu chứng chỉ theo cấp độ/giáo án.',steps:['Chọn template để xem trước hoặc tạo mẫu mới.','Cập nhật tên mẫu, level, hình nền/logo và các trường sẽ in; giữ nguyên placeholder hệ thống.','Xem trước với dữ liệu mẫu để kiểm tra tràn dòng, font và vị trí; lưu sau khi xác nhận.','Dùng menu thao tác để nhân bản hoặc xóa mẫu không còn dùng.']},
      {route:'advisor-calendar',label:'Cập nhật ngày nghỉ',summary:'Ghi ngày nghỉ chung, nghỉ riêng lớp hoặc nghỉ giáo viên.',steps:['Chọn lịch và chế độ theo khoảng ngày/nhiều ngày; bấm ngày để xem hoặc thêm mục nghỉ.','Chọn đúng loại nghỉ; nếu nghỉ lớp, chọn lớp/ca bị ảnh hưởng thay vì đánh dấu nghỉ chung.','Đọc danh sách ngày nghỉ đã ghi để phát hiện mục trùng; chỉnh/xóa bản ghi cũ nếu chọn nhầm.','Lưu thay đổi rồi kiểm tra lại lịch tháng và lớp liên quan.']}
    ],workflows:[
      {route:'advisor-fee-reminders',label:'Nhắc thu phí',summary:'Theo dõi công nợ và ghi nhận liên hệ/thu tiền.',steps:['Xem số còn phải thu và ngày nhắc kế tiếp; lọc hoặc mở đúng học viên.','Bấm “Đã nhắc” để ghi nhận lần nhắc; dùng “Ghi nhận thu” khi đã nhận tiền.','Nhập số tiền/ngày/hình thức theo biểu mẫu rồi xác nhận; kiểm tra số dư mới cập nhật.']},
      {route:'advisor-kpi',label:'KPI thu phí & tuyển sinh',summary:'Theo dõi số liệu tổng hợp theo tư vấn viên.',steps:['Đọc thực thu, khoản còn phải thu, số học thử và lead.','So sánh số học viên phụ trách giữa các thành viên; mở CRM để kiểm tra hồ sơ gốc nếu số liệu cần xác minh.','Lưu ý kỳ thống kê hiển thị trên màn hình trước khi so sánh các báo cáo.']},
      {route:'advisor-student-logins',label:'Thông tin đăng nhập học viên',summary:'Tạo tài khoản hoặc hỗ trợ đặt lại mật khẩu học viên.',steps:['Tìm đúng học viên và xác nhận mã HV, số điện thoại, lớp trước khi thao tác.','Bấm “Tạo đăng nhập” cho học viên chưa có tài khoản hoặc “Reset mật khẩu” theo quy trình xác minh danh tính.','Gửi thông tin mới qua kênh riêng an toàn; không ghi mật khẩu vào ghi chú CRM.']},
      {route:'import',label:'Import học viên',summary:'Nhập danh sách học viên từ Excel/CSV.',steps:['Tải mẫu Excel/CSV để giữ đúng tên và thứ tự cột bắt buộc.','Chọn file; đọc màn hình kiểm tra, sửa email/mã lớp trùng hoặc ô thiếu.','Chỉ xác nhận khi số dòng hợp lệ và lớp đích đã đúng; sau nhập tìm lại vài hồ sơ để đối soát.']},
      {route:'advisor-progress',label:'Tiến độ lớp',summary:'Theo dõi việc hoàn thành theo lớp/Buổi/task.',steps:['Chọn lớp và chế độ xem; dùng bộ lọc Buổi/task để xác định nhóm cần hỗ trợ.','Đọc trạng thái nộp, deadline và cam kết; mở học viên/task để xem nguồn dữ liệu.','Ghi follow-up trong CRM sau khi liên hệ, rồi kiểm tra bảng tiến độ đã đồng bộ.']}
    ]},
    superintendent:{label:'Tổng tài',screens:[
      {route:'executive-staff',label:'Nhân viên',summary:'Quản lý tài khoản nhân viên, email, role và hỗ trợ đặt lại mật khẩu.',steps:['Tìm nhân viên trong bảng; xác nhận đúng tài khoản trước khi sửa.','Bấm “Thêm nhân viên” để tạo tài khoản, điền tên/email và chọn role được phép.','Có thể cập nhật tên, email hoặc role trên dòng nhân viên; lưu theo hướng dẫn trên màn hình và kiểm tra role sau khi cập nhật.','Dùng “Reset mật khẩu” khi cần cấp lại quyền truy cập; thông báo mật khẩu mới bằng kênh riêng.','Rà cột cập nhật gần nhất để xác nhận thay đổi đã ghi nhận.'],tips:['Không chia sẻ mật khẩu qua chat chung; ở hệ thống thật, chỉ nên đặt lại chứ không xem mật khẩu hiện tại.']}
    ],workflows:[]}
  };
  Object.values(productGuideCatalog).forEach(group=>group.common=productGuideCommon);
  const productGuideTargets={
    dashboard:['.priority','.progress-card','.feedback'],course:['.session-list','.student-session','.task-row','.editor','.toolbar','.notebook-course-actions'],results:['.results-grid','.feedback','[data-action*="download"]','.submission-history'],
    certificate:['.certificate-form','.certificate-preview','.certificate-pages'],profile:['.profile-card','.card'],
    results:['.student-feedback-column','.student-feedback-column-body','.student-submission-management','.student-submission-management'],
    queue:['.teacher-home-panel--priority','.teacher-home-panel--new','.teacher-home-panel--mark-due'], 'teacher-marking':['.heading','.marking-toolbar','.marking-layout','.marking-target','[data-action="publish-feedback"]'],classes:['.heading','.class-grid','.class-history-section'],
    'teacher-documents':['.heading','.document-search','.drive-grid','.drive-item'],students:['.heading','#student-search','.student-list','.student-row'],leave:['.heading','.leave-calendar','.calendar-grid','.leave-form'],
    curricula:['.heading','.curriculum-grid','.curriculum-card'], 'academic-classes':['.heading','.class-grid','.card'],'academic-progress':['.heading','.academic-stats','.card'],resources:['.heading','.resource-search','.drive-grid','.drive-item'],
    'advisor-dashboard':['.heading','.advisor-home-section','.card'],'advisor-crm':['.heading','.crm-toolbar','.crm-table','.crm-person-row'], 'advisor-classes':['.heading','.class-toolbar','.class-grid','.card'],
    'advisor-certificate-templates':['.heading','.certificate-template-controls','.certificate-template-list','.card'],'advisor-calendar':['.heading','.calendar-toolbar','.calendar-grid','.leave-list'],
    'executive-staff':['.heading','.staff-toolbar','.staff-table','.staff-row'],marking:['.heading','.marking-layout','.submission-content','.feedback-editor'],writing:['.heading','.prompt','.editor','.toolbar'],speaking:['.heading','.speaking-prompt','.speaking-submit','.card'],
    'advisor-fee-reminders':['.heading','.fee-toolbar','.fee-table','.fee-row'],'advisor-kpi':['.heading','.kpi-grid','.card'],'advisor-student-logins':['.heading','.login-search','.login-table','.login-row'],import:['.heading','.import-upload','.import-preview','.card'],'advisor-progress':['.heading','.progress-toolbar','.progress-table','.progress-row']
  };
  const productGuideVisible=element=>{if(!element||!element.getClientRects().length)return false;const rect=element.getBoundingClientRect();return rect.width>0&&rect.height>0;};
  const productGuideTarget=()=>{
    if(!state.productTour||state.productTour.role!==state.role)return null;
    const selectors=productGuideTargets[state.route]||[],selector=selectors[Math.min(state.productTour.step||0,selectors.length-1)],target=selector?document.querySelector(selector.startsWith('>')?`main .page ${selector}`:`main .page ${selector}`):null;
    if(productGuideVisible(target))return target;
    const fallback=[...document.querySelectorAll('main .page article,main .page section,main .page .card,main .page .feedback-overview')].filter(element=>{if(!productGuideVisible(element))return false;const rect=element.getBoundingClientRect(),area=rect.width*rect.height;return rect.width>=100&&rect.height>=45&&area<innerWidth*innerHeight*.82;});
    return fallback[Math.min(state.productTour.step||0,Math.max(0,fallback.length-1))]||document.querySelector('main .page .heading')||document.querySelector('main .page');
  };
  const productTourOverlay=()=>{
    if(!state.productTour)return '';
    const role=state.role,group=productGuideCatalog[role],entry=[...group.screens,...group.workflows].find(item=>item.route===state.route)||{label:titleForRoute(),summary:'Hướng dẫn sử dụng các chức năng đang có trên màn hình này.',steps:['Quan sát các khu vực được làm nổi bật; mỗi bước tập trung vào một nhóm chức năng trên tab hiện tại.','Thực hiện thao tác trực tiếp trên màn hình sau khi đóng hướng dẫn. Dữ liệu chỉ thay đổi khi bạn chủ động bấm nút lưu/gửi tương ứng.']},step=Math.max(0,Math.min(state.productTour.step||0,entry.steps.length-1)),target=productGuideTarget();
    setTimeout(syncProductGuideSpotlight,0);
    return `<div class="ipu-tour-overlay" data-guide-role="${escape(role)}" data-guide-route="${escape(state.route)}" data-guide-step="${step}"><div class="ipu-guide-shade ipu-guide-shade--top"></div><div class="ipu-guide-shade ipu-guide-shade--bottom"></div><div class="ipu-guide-shade ipu-guide-shade--left"></div><div class="ipu-guide-shade ipu-guide-shade--right"></div><div class="ipu-guide-spotlight" aria-hidden="true"></div><section class="ipu-tour-card ipu-guide" role="dialog" aria-modal="false" aria-labelledby="ipu-tour-title" aria-describedby="ipu-tour-body"><header class="ipu-tour-card__top"><div><span class="ipu-tour-card__eyebrow">${escape(roleMeta[role]?.label||group.label)} · ${escape(entry.label)}</span><span class="ipu-tour-card__counter">BƯỚC ${step+1} / ${entry.steps.length}</span></div><button type="button" class="ipu-tour-card__close" data-action="product-tour-close" aria-label="Đóng hướng dẫn">×</button></header><h2 id="ipu-tour-title"><span class="ipu-step-num${step%2?' ipu-step-num--alt':''}" aria-hidden="true">${String(step+1).padStart(2,'0')}</span>${escape(entry.label)}</h2><p class="ipu-tour-card__body" id="ipu-tour-body">${escape(entry.steps[step])}</p><footer class="ipu-guide__footer"><button type="button" data-action="product-tour-prev" ${step===0?'disabled':''}>← Trước</button><span>Hướng dẫn theo tab hiện tại</span><button type="button" class="ipu-tour-next" data-action="product-tour-next">${step===entry.steps.length-1?'Xong':'Tiếp →'}</button></footer></section></div>`;
  };
  const syncProductGuideSpotlight=()=>{
    const overlay=document.querySelector('.ipu-tour-overlay');if(!overlay)return;
    const target=productGuideTarget();if(!target)return;
    const before=target.getBoundingClientRect();if(before.bottom<12||before.top>innerHeight-12||before.right<12||before.left>innerWidth-12){target.scrollIntoView({block:'center',inline:'nearest',behavior:'smooth'});setTimeout(syncProductGuideSpotlight,220);return;}
    const rect=target.getBoundingClientRect(),pad=7,left=Math.max(5,rect.left-pad),top=Math.max(5,rect.top-pad),right=Math.min(innerWidth-5,rect.right+pad),bottom=Math.min(innerHeight-5,rect.bottom+pad),width=Math.max(1,right-left),height=Math.max(1,bottom-top);
    overlay.querySelector('.ipu-guide-shade--top').style.cssText=`left:0;top:0;width:100%;height:${top}px`;
    overlay.querySelector('.ipu-guide-shade--bottom').style.cssText=`left:0;top:${bottom}px;width:100%;height:${Math.max(0,innerHeight-bottom)}px`;
    overlay.querySelector('.ipu-guide-shade--left').style.cssText=`left:0;top:${top}px;width:${left}px;height:${height}px`;
    overlay.querySelector('.ipu-guide-shade--right').style.cssText=`left:${right}px;top:${top}px;width:${Math.max(0,innerWidth-right)}px;height:${height}px`;
    overlay.querySelector('.ipu-guide-spotlight').style.cssText=`left:${left}px;top:${top}px;width:${width}px;height:${height}px`;
    const card=overlay.querySelector('.ipu-tour-card'),cardRect=card.getBoundingClientRect(),cardWidth=cardRect.width||420,cardHeight=cardRect.height||190,x=Math.min(Math.max(16,rect.left+(rect.width-cardWidth)/2),innerWidth-cardWidth-16),y=top>innerHeight*.57?16:Math.min(innerHeight-cardHeight-16,bottom+14);
    card.style.left=`${Math.max(16,x)}px`;card.style.top=`${Math.max(16,y)}px`;card.style.right='auto';card.style.bottom='auto';
  };
  const productGuideObserver=new MutationObserver(()=>requestAnimationFrame(syncProductGuideSpotlight));
  productGuideObserver.observe(root,{childList:true,subtree:true});
  window.addEventListener('resize',syncProductGuideSpotlight,{passive:true});window.addEventListener('scroll',syncProductGuideSpotlight,{passive:true,capture:true});
  document.addEventListener('click',event=>{const nav=event.target.closest('[data-action="nav"][data-route]');if(nav&&state.productTour){state.productTour={role:state.role,route:nav.dataset.route,step:0};return;}const switchRole=event.target.closest('[data-action="switch-account-role"]');if(switchRole&&state.productTour)state.productTour=null;},true);
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-action^="product-tour-"]');if(!button)return;
    event.preventDefault();event.stopImmediatePropagation();const action=button.dataset.action;
    if(action==='product-tour-open')state.productTour={role:state.role,route:state.route,step:0};
    else if(action==='product-tour-next'){const group=productGuideCatalog[state.role],entry=[...group.screens,...group.workflows].find(item=>item.route===state.route),last=(entry?.steps.length||2)-1;if((state.productTour.step||0)>=last)state.productTour=null;else state.productTour={...state.productTour,step:(state.productTour.step||0)+1};}
    else if(action==='product-tour-prev')state.productTour={...state.productTour,step:Math.max(0,(state.productTour.step||0)-1)};
    else if(action==='nav'&&state.productTour){state.productTour={role:state.role,route:button.dataset.route,step:0};}
    else state.productTour=null;
    render();
  },true);
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&state.productTour){event.preventDefault();state.productTour=null;render();}},true);
  const stripRedundantPageContext=view=>view.replace(/<p class="eyebrow">(?:HỌC VIÊN|GIÁO VIÊN|TEAM HỌC THUẬT|TƯ VẤN VIÊN|TỔNG TÀI)[^<]*<\/p>/,'');
  function shell(view) { const meta=current(), accountName=state.authenticated&&state.accountName?state.accountName:meta.name,avatarInitials=accountInitials(accountName)||meta.initials,roles=(state.allowedRoles||[]).filter(role=>roleMeta[role]),roleSwitch=roles.length>1?`<div class="account-role-switch"><span>Chuyển giao diện</span>${roles.map(role=>`<button class="${role===state.role?'is-current':''}" data-action="switch-account-role" data-role="${role}" role="menuitem">${escape(roleMeta[role].label)}${role===state.role?' <i class=ic-check></i>':''}</button>`).join('')}</div>`:'',profileItem=state.role!=='student'?'<button data-action="open-account-profile" role="menuitem"><i class=ic-user></i> Hồ sơ của tôi</button>':'',accountMenu=state.authenticated&&state.accountMenu?`<div class="account-menu" role="menu">${roleSwitch}${profileItem}<button data-action="product-tour-open" role="menuitem">? Hướng dẫn sử dụng</button><button data-action="account-help" role="menuitem">Hỗ trợ</button><button data-action="sign-out" role="menuitem"><i class=ic-logout></i> Đăng xuất</button></div>`:'',notifications=['teacher','academic','superintendent'].includes(state.role)?{html:''}:notificationPanel(),pageView=stripRedundantPageContext(view),sidebarUtilities=state.authenticated?`<div class="sidebar-utilities">${notifications.html}<div class="account-shell sidebar-account-shell">${accountMenu}<button class="account sidebar-account" data-action="toggle-account-menu" aria-expanded="${state.accountMenu}" aria-label="Mở menu tài khoản" title="Tài khoản và chuyển giao diện"><b>${escape(avatarInitials)}</b><div class="account-meta"><strong>${escape(accountName)}</strong><small>${meta.label}</small></div><span class="account-caret"><i class=ic-up></i></span></button></div></div>`:''; return `<div class="shell ${state.sidebar?'is-collapsed':''} ${state.productTour?'has-product-tour':''}"><aside class="sidebar"><div class="brand">${ipuLogo('ipu-brand-logo','IPU')}</div><button class="collapse" data-action="toggle-sidebar" aria-label="Thu gọn thanh điều hướng">${state.sidebar?'»':'«'}</button><nav>${meta.nav.map(([route,label,icon])=>`<button class="nav-item ${state.route===route?'active':''}" data-action="nav" data-route="${route}" title="${escape(label)}" aria-label="${escape(label)}"><i>${icon}</i><span>${label}</span></button>`).join('')}${state.authenticated?'':`<button type="button" class="nav-item sidebar-help" data-action="product-tour-open" title="Hướng dẫn sử dụng" aria-label="Hướng dẫn sử dụng"><i aria-hidden="true">?</i><span>Hướng dẫn sử dụng</span></button>`}</nav>${state.authenticated?'':`<div class="builder"><span>MASTER BUILDER</span><select data-action="switch-role" aria-label="Chuyển chế độ xem">${Object.entries(roleMeta).map(([id,r])=>`<option value="${id}" ${id===state.role?'selected':''}>${r.label}</option>`).join('')}<option value="login">Giao diện đăng nhập</option></select>`}${sidebarUtilities}</aside><main><section class="page">${pageView}</section></main>${productTourOverlay()}</div>`; }
  function titleForRoute(){ return ({dashboard:'Trang chủ',course:'Khóa học',results:'Kết quả',queue:'Hàng chờ chấm',classes:'Lớp tôi dạy',students:'Học viên',leave:'Nghỉ phép',curricula:'Giáo án',resources:'Tài liệu học thuật','academic-progress':'Theo dõi lớp','advisor-dashboard':'Tổng quan','advisor-crm':'CRM học viên','advisor-fee-reminders':'Nhắc thu phí','advisor-kpi':'Thống kê KPI','advisor-classes':'Quản lý lớp','advisor-certificate-templates':'Template chứng chỉ','advisor-calendar':'Cập nhật ngày nghỉ','advisor-progress':'Tiến độ lớp',import:'Import học viên',writing:'Làm bài Writing',speaking:'Nộp Speaking',marking:'Chấm bài','curriculum-edit':'Chỉnh sửa giáo án'}[state.route]||'Hồ sơ'); }
  function welcome(){const focus=[['speaking',['Fluency & Coherence','Pronunciation']],['wt1',['Task Achievement','Grammar Range & Accuracy']],['wt2',['Task Response','Lexical Resource']]],commit=commitment('HV-001');return `<section class="welcome"><div class="welcome-copy"><p class="eyebrow">HỌC VIÊN / HÀNH TRÌNH CỦA BẠN</p><h1>Chào mừng Minh Anh trở lại lớp!</h1><p>Bạn cần lưu ý các tiêu chí này cho từng kỹ năng nhé.</p><div class="commitment-banner ${commit.status==='Nguy cơ mất cam kết'?'risk':''}"><b>Cam kết học tập</b><span>Bạn còn thiếu <strong>${commit.missing}</strong> bài đạt điều kiện. Còn <strong>${commit.remaining}</strong> bài trước khi mất cam kết.</span></div><div class="skill-focus">${focus.map(([type,items])=>`<article>${badge(type)}<div class="focus-criteria"><span>${items[0]}</span><span>${items[1]}</span></div></article>`).join('')}</div></div><div class="scene"><i class="sun"></i><i class="cloud c1"></i><i class="cloud c2"></i><i class="mountain m1"></i><i class="mountain m2"></i><i class="flag"><i class=ic-flag></i></i><i class="climber" aria-label="Người đang leo núi">●</i></div></section>`}
  function dashboard(){ const urgent=taskById('wt1-city'); return `${welcome()}<section><h2>Thế mạnh của bạn</h2><div class="three">${['wt1','wt2','speaking'].map((t,i)=>`<article class="strength"><div>${badge(t)}</div><b>${i===0?'Coherence & Cohesion':i===1?'Hãy nộp thêm bài để khám phá thế mạnh của bạn nhé!':'Hãy nộp thêm bài để khám phá thế mạnh của bạn nhé!'}</b><p>${i===0?'Bạn đang tổ chức ý và kết nối các đoạn khá tốt.':'Chúng mình sẽ nhận ra điểm mạnh của bạn sau 5 bài đã chấm.'}</p></article>`).join('')}</div></section><section><h2>Tiến độ của bạn</h2><div class="three">${[['wt1',12,20],['wt2',8,15],['speaking',6,10]].map(([t,done,total])=>`<article class="progress-card"><div>${badge(t)}<strong>${done} / ${total} bài</strong></div><div class="progress"><i class="${skill[t].color}" style="width:${done/total*100}%"></i></div></article>`).join('')}</div></section><div class="two"><article class="card priority"><span class="eyebrow">VIỆC QUAN TRỌNG NHẤT HÔM NAY</span>${badge(urgent.type)}<h3>${urgent.title}</h3><p>Hạn nộp: <b>${date(urgent.deadline)}</b></p>${button('Làm bài ngay','open-task','primary','data-id="wt1-city"')}<button class="text-button" data-action="nav" data-route="course">Xem bài tập trong khóa học →</button></article><article class="card feedback"><span class="eyebrow">GIÁO VIÊN VỪA NHẮN BẠN</span><h3><b class="score">6.0</b> Writing Task 2</h3><p>“Bài viết có cấu trúc rõ ràng. Hãy chú ý đa dạng cấu trúc câu nhé.”</p><div>${state.feedback['wt2-tech'].criteria.map(c=>`<span class="chip">${c}</span>`).join('')}</div><button class="text-button" data-action="open-result">Xem toàn bộ nhận xét →</button></article></div>`; }
  function course(){const classId=defaultClassId,record=database.classes.find(item=>item.id===classId),sessions=Array.from({length:42},(_,index)=>index+1),classTasks=classCurriculumTasks(classId).filter(task=>!task.pathwayOnly||enrollmentCategory('HV-001',classId)==='learning_path');return `<div class="heading"><div><p class="eyebrow">HỌC VIÊN / KHÓA HỌC</p><h1>${escape(database.curricula[record?.curriculumId]?.name||'Write Speak 6.0')}</h1><p>${record?.name||'Lớp của bạn'} · 42 buổi · Ngày khai giảng ${date(record?.startDate).slice(0,10)} · Nội dung và deadline hiển thị theo đúng giáo án lớp.</p></div></div><div class="session-list course-session-grid">${sessions.map(session=>{const list=classTasks.filter(task=>task.session===session),open=state.openSessions.includes(session),completed=list.filter(task=>['submitted','late'].includes(submissionStatusFor('HV-001',task,classId))).length,tone=list.some(task=>submissionStatusFor('HV-001',task,classId)==='late')?'overdue':completed===list.length&&list.length?'completed':completed?'in-progress':'upcoming';return `<article class="session student-session session-status-${tone} ${open?'open':''}"><button class="session-head" data-action="toggle-session" data-session="${session}"><b>${open?'<i class=ic-down></i>':'›'}</b><span><strong>Buổi ${session} · ${sessionName(session)}</strong><small>${list.length?`${completed}/${list.length} task hoàn thành`:'Chưa cập nhật nội dung'}</small></span></button>${open?`<div class="session-body">${list.length?list.map(task=>{const due=date(dueFor(task,classId)).replace(',',''),status=submissionStatusFor('HV-001',task,classId),isSelfComplete=task.type==='quizlet'||(!task.requiresTeacherMarking&&task.type==='resource');return `<div class="task-row student-task"><div class="task-content"><b>${task.title}</b><small>${task.source==='teacher_extra'?'Bài giao thêm của Giáo viên · ':''}${status==='submitted'?'Đã hoàn thành':status==='late'?'Nộp muộn':status==='not_applicable'?'Không áp dụng':'Chưa hoàn thành'}</small></div><div class="deadline"><span>HẠN NỘP</span><b>${due.slice(0,10)}</b><small>${due.slice(-5)}</small></div>${isSelfComplete?button(['submitted','late'].includes(status)?'<i class=ic-check></i> Đã hoàn thành':'Đánh dấu là đã hoàn thành','complete-self-task',['submitted','late'].includes(status)?'outline':'primary',`data-id="${task.id}" data-class-id="${classId}" ${['submitted','late'].includes(status)?'disabled aria-pressed="true"':'aria-pressed="false"'}`):button(task.type==='quizlet'?'Mở Quizlet':task.type==='speaking'?'Mở bài':'Làm bài','open-task','outline',`data-id="${task.id}"`)}</div>`}).join(''):'<p class="empty">Nội dung của Buổi này đang được Team học thuật cập nhật.</p>'}</div>`:''}</article>`}).join('')}</div>`; }
  function writing(task){ const text=state.drafts[task.id]||''; const paper=task.exam?examPapers[state.params.examCode]||examPapers['01']:null; const prompt=paper?.prompt||task.instructions; return `<div class="heading task-title"><div><p class="eyebrow">BUỔI ${task.session} / ${skill[task.type].label.toUpperCase()}</p><h1>${paper?.title||task.title}</h1><p>Hạn nộp: ${date(dueFor(task))}${paper?` · ${paper.title}`:''}</p></div><span class="timer" id="timer"><i class=ic-clock></i> 00:00</span></div><div class="work-grid"><aside class="prompt"><b>Đề bài</b><button class="prompt-image" data-action="zoom-prompt" aria-label="Phóng to đề bài"><span>${paper?'WRITING EXAM':'TRANSPORT USE'}</span><i></i><i></i><i></i><i></i><small>Bấm để phóng to</small></button><p>${escape(prompt)}</p><hr><h3>Gợi ý từ giáo viên</h3><p>${escape(task.hints||'Đọc kỹ yêu cầu và lập dàn ý trước khi viết.')}</p><h3>Từ vựng gợi ý</h3><ul>${(task.vocab||['relevant examples','clear overview']).map(v=>`<li>${v}</li>`).join('')}</ul></aside><section class="editor"><div class="toolbar"><button data-format="bold"><b>B</b></button><button data-format="italic"><i>I</i></button><button data-format="underline"><u>U</u></button><button data-format="insertUnorderedList">• Danh sách</button><button data-format="undo"><i class=ic-undo></i></button><button data-format="redo"><i class=ic-redo></i></button><span>Bài viết của bạn</span></div><div contenteditable="true" id="essay" class="essay" data-placeholder="Bắt đầu bài viết của bạn tại đây...">${escape(text)}</div><footer><span id="saved">● Đã tự lưu</span><div><b id="word-count">0 / tối thiểu ${skill[task.type].min} từ</b><small id="word-hint"></small></div>${button('Lưu ngay','save-draft','outline',`data-id="${task.id}"`)}${button('Nộp bài','submit-writing','primary',`data-id="${task.id}"`)}</footer></section></div>`; }
  function speaking(task){ const saved=state.videos[task.id]; return `<div class="heading"><div><p class="eyebrow">BUỔI ${task.session} / SPEAKING</p><h1>${task.title}</h1><p>Hạn nộp: ${date(task.deadline)} · ${statusLabel(task.status)}</p></div></div><section class="speaking"><div class="source-video">${task.video?`<iframe src="${task.video}" title="Video câu hỏi" allow="autoplay; fullscreen" allowfullscreen></iframe>`:'<div><i class=ic-play></i><br><small>Video câu hỏi chưa được cập nhật</small></div>'}</div><h2>Nộp link video YouTube</h2><p>Đăng video ở chế độ <b>Unlisted</b>, sau đó dán link tại đây để giáo viên có thể xem trực tiếp.</p><div class="link-form"><input id="youtube-link" value="${escape(saved||'')}" placeholder="https://www.youtube.com/watch?v=..." />${button('Kiểm tra & lưu link','save-video')}</div><div id="video-preview">${saved?youtubePreview(saved):''}</div>${task.status==='late_available'?'<p class="notice">Bạn có thể nộp muộn đúng một lần. Sau khi nộp, bài sẽ được khóa để chờ giáo viên chấm.</p>':''}</section>`; }
  const youtubePreview = url => { const id=youtubeId(url); return id?`<div class="preview"><b><i class=ic-check></i> Link hợp lệ · Video sẽ hiển thị cho giáo viên</b><iframe src="https://www.youtube-nocookie.com/embed/${id}" title="Xem trước video YouTube" allowfullscreen></iframe></div>`:'<p class="error">Không nhận diện được link YouTube. Vui lòng kiểm tra lại.</p>'; };
  const youtubeId = url => { try { const u=new URL(url); if(u.hostname.includes('youtu.be')) return u.pathname.slice(1); if(u.hostname.includes('youtube.com')) return u.searchParams.get('v') || u.pathname.split('/').pop(); }catch{} return ''; };
  const drivePreviewUrlForVideo = raw => {
    try {
      const url=new URL(String(raw||'').trim()),host=url.hostname.toLowerCase();
      if(!['drive.google.com','www.drive.google.com'].includes(host))return '';
      const fileId=url.pathname.match(/^\/file\/d\/([^/?#]+)/)?.[1]||url.searchParams.get('id');
      return fileId?`https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`:'';
    } catch { return ''; }
  };
  const taskSourceVideoEmbed = (raw,title='Video câu hỏi') => {
    const url=String(raw||'').trim();
    if(!url)return '<div><i class=ic-play></i><br><small>Video câu hỏi chưa được cập nhật</small></div>';
    const youtube=youtubeId(url),drivePreview=drivePreviewUrlForVideo(url);
    let embedUrl=drivePreview;
    if(youtube)embedUrl=`https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtube)}`;
    else if(!embedUrl){try{const parsed=new URL(url);if(['http:','https:'].includes(parsed.protocol))embedUrl=parsed.href;}catch{}}
    return embedUrl?`<iframe src="${escape(embedUrl)}" title="${escape(title)}" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe>`:'<div class="speaking-video-unavailable"><b>Link video chưa hợp lệ</b><span>Hãy kiểm tra lại link video trong giáo án.</span></div>';
  };
  const speakingVideoEmbed = (url,title) => {
    const id=youtubeId(url);
    const drivePreview=drivePreviewUrlForVideo(url);
    return id
      ? `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}" title="${escape(title)}" allow="autoplay; fullscreen" allowfullscreen></iframe>`
      : drivePreview
        ? `<iframe src="${escape(drivePreview)}" title="${escape(title)}" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe>`
        : '<div class="speaking-video-unavailable"><b>Chưa có video hợp lệ</b><span>Học viên chưa nộp hoặc link video không còn khả dụng.</span></div>';
  };
  function results(){const studentId='HV-001',classId=defaultClassId,isSubmitted=task=>['submitted','late'].includes(submissionStatusFor(studentId,task,classId)),feedbackTasks=tasks().filter(task=>['wt1','wt2','speaking'].includes(task.type)&&isSubmitted(task)),sessions=[...new Set(feedbackTasks.map(task=>task.session))],isMarked=task=>Boolean(markingStatusFor(studentId,task.id,classId));return `<div class="heading"><div><p class="eyebrow">HỌC VIÊN / KẾT QUẢ & FEEDBACK</p><h1>Kết quả & feedback</h1><p>Chỉ hiển thị bài Writing và Speaking mà bạn đã nộp, gồm cả bài giao thêm của lớp. Bài đã chấm có thể xem và tải feedback.</p></div></div><div class="session-list results-sessions">${sessions.map(session=>{const list=feedbackTasks.filter(task=>task.session===session),open=state.openSessions.includes(session),markedCount=list.filter(isMarked).length,tone=markedCount===list.length?'completed':'upcoming';return `<article class="session student-session feedback-session session-status-${tone} ${open?'open':''}"><button class="session-head" data-action="toggle-session" data-session="${session}"><b>${open?'<i class=ic-down></i>':'›'}</b><span><strong>Buổi ${session} · ${sessionName(session)}</strong><small>${markedCount}/${list.length} bài đã được chấm</small></span></button>${open?`<div class="session-body">${list.map(task=>{const marked=isMarked(task),feedback=feedbackFor(studentId,task.id,classId);return `<div class="task-row feedback-task"><div class="task-content"><b>${task.title}</b><small>${marked?`${task.source==='teacher_extra'?'Bài giao thêm của Giáo viên · ':''}Điểm ${feedback?.score||'—'} · Đã có feedback`:'Chưa được giáo viên chấm'}</small>${marked?`<div>${(feedback?.criteria||[]).map(item=>`<span class="chip">${item}</span>`).join('')}</div>`:''}</div>${marked?`${button('Xem feedback','open-feedback','outline',`data-id="${task.id}" data-class-id="${classId}"`)}${task.type==='speaking'?`<button class="text-button download" data-action="download-speaking-audio" data-id="${task.id}" data-class-id="${classId}">↓ Audio</button><button class="text-button download" data-action="download-speaking-text" data-id="${task.id}" data-class-id="${classId}">↓ Nhận xét</button>`:'<button class="text-button download" data-action="download-feedback" data-id="${task.id}" data-class-id="${classId}">↓ Tải PDF</button>'}`:'<span class="muted">Đang chờ chấm</span>'}</div>`}).join('')}</div>`:''}</article>`}).join('')||'<section class="card"><p>Bạn chưa nộp bài Writing hoặc Speaking nào.</p></section>'}</div>`;}
  function queue(...args){return teacherModule.queue(...args);}
  teacherModule?.installStudentDirectory(sharedScope);
  const applyTeacherStudentFilters=()=>{const query=(document.querySelector('#student-search')?.value||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('vi'),classId=document.querySelector('#student-class-filter')?.value||'',status=document.querySelector('#student-status-filter')?.value||'';let visible=0;document.querySelectorAll('[data-student-row]').forEach(row=>{const matches=(!query||row.dataset.studentSearch.includes(query))&&(!classId||row.dataset.studentClass===classId)&&(!status||row.dataset.studentStatus===status);row.hidden=!matches;if(matches)visible++;});const empty=document.querySelector('[data-student-filter-empty]');if(empty)empty.hidden=visible>0;};
  function students(...args){return teacherModule.students(...args);}
  function studentDetail(...args){return teacherModule.studentDetail(...args);}
  function marking(...args){return teacherModule.marking(...args);}
  teacherModule?.installStudentScreens(sharedScope);
  function curriculumLevelLogo(curriculum){const key=`${curriculum?.id||''} ${curriculum?.name||''}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[–—]/g,'-');if(/pre[\s_-]*read[\s_-]*(lis|listening)/.test(key))return 'Pre A';if(/pre[\s_-]*write[\s_-]*speak/.test(key))return 'Pre B';if(/advanced|(^|[^a-z])ad([^a-z]|$)/.test(key))return 'AD';if(/pre[\s_-]*a([^a-z]|$)/.test(key))return 'Pre A';if(/pre[\s_-]*b([^a-z]|$)/.test(key))return 'Pre B';if(/read[\s_-]*(lis|listening)|(^|[^a-z])rl([^a-z]|$)/.test(key))return 'RL';if(/write[\s_-]*speak|(^|[^a-z])ws([^a-z]|$)/.test(key))return 'WS';const words=String(curriculum?.name||'').trim().split(/\s+/).filter(Boolean);return words.slice(0,2).map(word=>word[0]).join('').toUpperCase()||'?';}
  function curricula(...args){return academicModule.curricula(...args);}
  function academicResourceLibrary(...args){return academicModule.academicResourceLibrary(...args);}
  academicModule?.installResourceLibraryFilter(sharedScope);
  function advisorDashboard(...args){return advisorModule.advisorDashboard(...args);}
  const leaveTodayISO=()=>{const now=new Date();return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;};
  const leaveDateLabel=value=>value?new Intl.DateTimeFormat('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(`${value}T12:00:00`)):'Chưa chọn';
  const teacherLeaveClasses=()=>database.classes.filter(item=>(item.teacherAccountId||item.teacherId)===state.accountId&&!['completed','cancelled','paused'].includes(classLifecycle(item)));
  const teacherLeaveClassesOn=(dateValue,classes=teacherLeaveClasses())=>{const weekday=new Date(`${dateValue}T12:00:00`).getDay();return classes.filter(item=>(Array.isArray(item.schedule)?item.schedule:String(item.schedule||'').split(',').map(Number)).includes(weekday)).sort((a,b)=>(Number(a.classShift)||99)-(Number(b.classShift)||99)||String(a.name).localeCompare(String(b.name)));};
  const leaveDateRange=(start,end)=>{if(!start||!end||start>end)return [];const result=[],cursor=new Date(`${start}T12:00:00Z`),last=new Date(`${end}T12:00:00Z`);while(cursor<=last){result.push(cursor.toISOString().slice(0,10));cursor.setUTCDate(cursor.getUTCDate()+1);}return result;};
  function leaveCalendar(key,startId,endId,mode='range',classId=''){
    const today=leaveTodayISO(), selections=state.leaveCalendarSelections||(state.leaveCalendarSelections={}), selected=selections[key]||(selections[key]={start:'',end:''}), months=state.leaveCalendarMonths||(state.leaveCalendarMonths={}), month=months[key]||(months[key]=today.slice(0,7));
    const [year,monthNumber]=month.split('-').map(Number),first=new Date(year,monthNumber-1,1),days=new Date(year,monthNumber,0).getDate(),offset=(first.getDay()+6)%7,monthName=new Intl.DateTimeFormat('vi-VN',{month:'long',year:'numeric'}).format(first),start=selected.start,end=mode==='single'?selected.start:selected.end,multiDays=selected.days||[];
    const relevantClasses=classId?database.classes.filter(item=>item.id===classId):key==='teacher-leave'?teacherLeaveClasses():database.classes;
    const dateKinds=dateValue=>{const global=(database.globalCalendarEntries||[]).some(entry=>dateValue>=entry.start&&dateValue<=entry.end&&(!classId||!(entry.exceptClassIds||[]).includes(classId)));const classDay=relevantClasses.some(item=>(item.calendar?.holidays||[]).includes(dateValue)||(database.classHolidayEntries||[]).some(entry=>entry.classId===item.id&&entry.day===dateValue));const teacherLeave=(database.teacherLeaveEntries||[]).some(entry=>dateValue>=entry.start&&dateValue<=entry.end&&(!classId?(entry.teacherId===state.accountId||entry.classIds?.some(id=>relevantClasses.some(item=>item.id===id))):entry.classIds?.includes(classId)));return {global,classDay,teacherLeave};};
    const classSelections=selected.classIdsByDate||(selected.classIdsByDate={}),activeDate=key==='teacher-leave'?state.activeTeacherLeaveDate||'':'',selectedDates=mode==='multiple'?multiDays:mode==='single'?(start?[start]:[]):leaveDateRange(start,end||start),activeDateClasses=activeDate&&selectedDates.includes(activeDate)?teacherLeaveClassesOn(activeDate,relevantClasses):[],activeClassIds=classSelections[activeDate]||[];
    const cells=Array.from({length:Math.ceil((offset+days)/7)*7},(_,index)=>{const day=index-offset+1;if(day<1||day>days)return '<span class="leave-calendar-empty" aria-hidden="true"></span>';const dateValue=`${year}-${String(monthNumber).padStart(2,'0')}-${String(day).padStart(2,'0')}`,classes=['leave-calendar-day'],kinds=dateKinds(dateValue),kindLabels=[];if(dateValue===today)classes.push('is-today');if(kinds.global){classes.push('is-global-holiday');kindLabels.push('Nghỉ chung');}if(kinds.classDay){classes.push('is-class-holiday');kindLabels.push('Nghỉ riêng lớp');}if(kinds.teacherLeave){classes.push('is-teacher-leave');kindLabels.push('Giáo viên nghỉ');}if(mode==='multiple'&&multiDays.includes(dateValue))classes.push('is-selected');else if(mode!=='multiple'){if(dateValue===start)classes.push('is-range-start','is-selected');if(dateValue===end)classes.push('is-range-end','is-selected');if(start&&end&&dateValue>start&&dateValue<end)classes.push('is-in-range');}if(dateValue===activeDate)classes.push('is-active-date');const picked=(classSelections[dateValue]||[]).length;if(key==='teacher-leave'&&selectedDates.includes(dateValue)&&picked)kindLabels.push(`${picked} ca/lớp đã chọn`);return `<button type="button" class="${classes.join(' ')}" data-action="leave-calendar-day" data-calendar-key="${key}" data-date="${dateValue}" title="${kindLabels.join(' · ')}" aria-label="${leaveDateLabel(dateValue)}${kindLabels.length?` · ${kindLabels.join(', ')}`:''}" aria-pressed="${classes.includes('is-selected')}">${day}${key==='teacher-leave'&&selectedDates.includes(dateValue)&&picked?'<i aria-hidden="true">•</i>':''}</button>`;}).join('');
    const summary=mode==='multiple'?(multiDays.length?`<b>${multiDays.length} ngày</b> đã chọn${multiDays.length<=3?` · ${multiDays.map(leaveDateLabel).join(', ')}`:''}`:'Chọn hoặc bỏ chọn từng ngày trên lịch'):mode==='single'?(start?`Ngày nghỉ · <b>${leaveDateLabel(start)}</b>`:'Chọn ngày nghỉ trên lịch'):(start&&end?`Từ <b>${leaveDateLabel(start)}</b> đến <b>${leaveDateLabel(end)}</b>`:start?`Bắt đầu · <b>${leaveDateLabel(start)}</b> — chọn ngày kết thúc`:'Chọn ngày bắt đầu, sau đó chọn ngày kết thúc');
    const classPicker=key==='teacher-leave'&&activeDate&&selectedDates.includes(activeDate)?`<section class="leave-day-class-picker" aria-label="Chọn lớp nghỉ ngày ${leaveDateLabel(activeDate)}"><header><div><b>Chọn ca nghỉ</b><small>${leaveDateLabel(activeDate)} · chỉ hiện lớp có lịch học ngày này</small></div><button type="button" data-action="leave-calendar-close-classes" aria-label="Đóng danh sách lớp">×</button></header>${activeDateClasses.length?`<div class="leave-day-class-list">${[...new Set(activeDateClasses.map(item=>item.classShift||0))].map(shift=>`<div class="leave-day-class-group"><b>${shift?`Ca ${shift}`:'Chưa xác định ca'}</b>${activeDateClasses.filter(item=>(item.classShift||0)===shift).map(item=>`<label><input type="checkbox" data-teacher-leave-class data-date="${activeDate}" value="${escape(item.id)}" ${activeClassIds.includes(item.id)?'checked':''}><span>${escape(item.name)}</span></label>`).join('')}</div>`).join('')}</div><footer><span>${activeClassIds.length} lớp đã chọn</span>${mode==='multiple'?'<button type="button" data-action="leave-calendar-remove-date">Bỏ ngày này</button>':''}</footer>`:'<p class="leave-day-class-empty">Không có lớp được phân công có lịch học vào ngày này.</p>'}</section>`:'';
    return `<div class="leave-calendar-picker" data-calendar-key="${key}" data-start-input="${startId}" data-end-input="${endId||''}" data-calendar-mode="${mode}" data-class-id="${classId}"><div class="leave-calendar-summary"><div><span class="leave-calendar-caption">${mode==='multiple'?'CÁC NGÀY ĐƯỢC CHỌN':mode==='single'?'NGÀY ĐƯỢC CHỌN':'KHOẢNG NGHỈ'}</span><p>${summary}</p></div></div><div class="leave-calendar-head"><button type="button" class="leave-month-arrow" data-action="leave-calendar-shift" data-calendar-key="${key}" data-shift="-1" aria-label="Tháng trước">‹</button><h3>${monthName}</h3><button type="button" class="leave-month-arrow" data-action="leave-calendar-shift" data-shift="1" aria-label="Tháng sau">›</button></div><div class="leave-weekdays" aria-hidden="true">${['T2','T3','T4','T5','T6','T7','CN'].map(day=>`<span>${day}</span>`).join('')}</div><div class="leave-calendar-days">${cells}</div>${classPicker}<div class="leave-calendar-legend"><span><i class="today-dot"></i>Hôm nay</span><span><i class="global-holiday-dot"></i>Nghỉ chung</span><span><i class="class-holiday-dot"></i>Nghỉ riêng lớp</span><span><i class="teacher-leave-dot"></i>Giáo viên nghỉ</span>${mode==='range'?'<span><i class="range-dot"></i>Khoảng đang chọn</span>':''}${mode==='multiple'?'<span><i class="range-dot"></i>Ngày nghỉ đã chọn</span>':''}</div><input class="leave-calendar-native" type="date" id="${startId}" value="${mode==='multiple'?'':start}" aria-hidden="true" tabindex="-1"/>${mode==='range'?`<input class="leave-calendar-native" type="date" id="${endId}" value="${end}" aria-hidden="true" tabindex="-1"/>`:''}</div>`;
  }
  function positionTeacherLeavePopover(host,dateValue){
    const anchor=host?.querySelector(`.leave-calendar-day[data-date="${dateValue}"]`),popover=host?.querySelector('.leave-day-class-picker');
    if(!anchor||!popover)return;
    const hostRect=host.getBoundingClientRect(),anchorRect=anchor.getBoundingClientRect(),popoverRect=popover.getBoundingClientRect(),inset=8;
    const left=Math.max(inset,Math.min(anchorRect.left-hostRect.left,host.clientWidth-popoverRect.width-inset));
    let top=anchorRect.bottom-hostRect.top+inset;
    if(anchorRect.bottom+popoverRect.height+inset>window.innerHeight&&anchorRect.top>popoverRect.height+inset)top=anchorRect.top-hostRect.top-popoverRect.height-inset;
    popover.style.left=`${left}px`;popover.style.top=`${Math.max(inset,top)}px`;
  }
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action^="leave-calendar-"]');if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();const host=trigger.closest('.leave-calendar-picker');if(!host)return;
    const key=host.dataset.calendarKey,startId=host.dataset.startInput,endId=host.dataset.endInput||null,mode=host.dataset.calendarMode||'range',selections=state.leaveCalendarSelections||(state.leaveCalendarSelections={}),months=state.leaveCalendarMonths||(state.leaveCalendarMonths={}),today=leaveTodayISO();
    const action=trigger.dataset.action;
    if(trigger.dataset.action==='leave-calendar-day'){
      const dateValue=trigger.dataset.date,selection=selections[key]||(selections[key]={start:'',end:''});
      if(mode==='multiple'){selection.days=selection.days||[];if(!selection.days.includes(dateValue))selection.days=[...selection.days,dateValue].sort();selection.classIdsByDate||={};selection.classIdsByDate[dateValue]||=[];state.activeTeacherLeaveDate=dateValue;}else if(mode==='single'){selection.start=dateValue;selection.end=dateValue;}else{const insideCompletedRange=selection.start&&selection.end&&dateValue>=selection.start&&dateValue<=selection.end;if(!insideCompletedRange){if(!selection.start||selection.end){selection.start=dateValue;selection.end='';selection.classIdsByDate={};}else if(dateValue<selection.start){selection.start=dateValue;selection.end='';selection.classIdsByDate={};}else{selection.end=dateValue;selection.classIdsByDate||={};leaveDateRange(selection.start,selection.end).forEach(day=>{selection.classIdsByDate[day]||=[];});}}state.activeTeacherLeaveDate=dateValue;}
      const startInput=document.getElementById(startId);if(startInput)startInput.value=selection.start;const endInput=document.getElementById(endId);if(endInput)endInput.value=mode==='single'?selection.start:selection.end;
    }else if(trigger.dataset.action==='leave-calendar-close-classes')state.activeTeacherLeaveDate='';
    else if(trigger.dataset.action==='leave-calendar-remove-date'){const dateValue=state.activeTeacherLeaveDate,selection=selections[key];if(selection){selection.days=(selection.days||[]).filter(day=>day!==dateValue);delete selection.classIdsByDate?.[dateValue];}state.activeTeacherLeaveDate='';}
    else if(trigger.dataset.action==='leave-calendar-today'){months[key]=today.slice(0,7);state.activeTeacherLeaveDate='';}
    else if(trigger.dataset.action==='leave-calendar-shift'){const current=months[key]||(months[key]=today.slice(0,7)),[year,month]=current.split('-').map(Number),shifted=new Date(year,month-1+Number(trigger.dataset.shift||0),1);months[key]=`${shifted.getFullYear()}-${String(shifted.getMonth()+1).padStart(2,'0')}`;state.activeTeacherLeaveDate='';}
    host.outerHTML=leaveCalendar(key,startId,endId,mode,host.dataset.classId||'');
    if(key==='teacher-leave'&&action==='leave-calendar-day'&&state.activeTeacherLeaveDate){const nextHost=document.querySelector('[data-calendar-key="teacher-leave"]');positionTeacherLeavePopover(nextHost,state.activeTeacherLeaveDate);}
  },true);
  document.addEventListener('change',event=>{const input=event.target.closest('[data-teacher-leave-class]');if(!input)return;event.stopImmediatePropagation();const host=input.closest('.leave-calendar-picker'),dateValue=input.dataset.date,selection=state.leaveCalendarSelections?.['teacher-leave'];if(!host||!selection||!dateValue)return;selection.classIdsByDate||={};const selected=new Set(selection.classIdsByDate[dateValue]||[]);if(input.checked)selected.add(input.value);else selected.delete(input.value);selection.classIdsByDate[dateValue]=[...selected];host.outerHTML=leaveCalendar('teacher-leave','teacher-leave-start','teacher-leave-end',state.teacherLeaveMode||'range');positionTeacherLeavePopover(document.querySelector('[data-calendar-key="teacher-leave"]'),dateValue);},true);
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action="teacher-leave-mode"]');if(!trigger)return;event.preventDefault();event.stopImmediatePropagation();state.teacherLeaveMode=trigger.dataset.mode==='multiple'?'multiple':'range';state.activeTeacherLeaveDate='';document.querySelectorAll('[data-action="teacher-leave-mode"]').forEach(button=>{const active=button.dataset.mode===state.teacherLeaveMode;button.classList.toggle('is-active',active);button.setAttribute('aria-pressed',String(active));});const host=document.querySelector('[data-calendar-key="teacher-leave"]');if(host)host.outerHTML=leaveCalendar('teacher-leave','teacher-leave-start','teacher-leave-end',state.teacherLeaveMode);},true);
  function advisorCalendar(...args){return advisorModule.advisorCalendar(...args);}
  function advisorClasses(){const list=database.classes.filter(item=>demoClassRosters[item.id]).map((item,index)=>[item.name,rosterForClass(item.id).length,13-index*2,item.id]);return `<div class="heading"><div><p class="eyebrow">TƯ VẤN VIÊN / QUẢN LÝ LỚP</p><h1>Danh sách lớp</h1><p>Mỗi lớp có phần thông tin riêng, tiến độ bài tập và bảng cập nhật điểm thi thật.</p></div>${button('+ Tạo lớp','new-class')}</div><div class="class-toolbar"><input class="search" id="class-search" placeholder="Tên lớp, tên học viên hoặc mã học viên"/><select id="class-sort"><option value="new">Mới nhất</option><option value="old">Cũ nhất</option></select><select id="class-grid"><option value="3">Lưới 3 cột</option><option value="4">Lưới 4 cột</option></select></div><div class="class-grid" id="class-grid-list" style="--class-columns:3">${list.map(([name,count,session,classId])=>`<article class="card" data-class="${name} ${rosterForClass(classId).map(student=>`${student.name} ${student.id}`).join(' ')}"><h2>${name}</h2><p>${count} học viên · Giáo án Write Speak 6.0</p><p>Buổi hiện tại: ${session}/42</p><div class="card-actions">${button('Thông tin lớp','open-class-info','outline',`data-class-id="${classId}"`)}${button('Tiến độ bài tập','open-class-progress','outline',`data-class-id="${classId}"`)}${button('Cập nhật điểm','open-score-class','outline',`data-class-id="${classId}"`)}</div></article>`).join('')}</div>`;}
  function advisorStudentProgress(){return `<div class="timeline-list">${roster.map((student,index)=>`<article><b class="avatar">${student.name.split(' ').map(x=>x[0]).join('').slice(0,2)}</b><div><strong>${student.name}</strong><p>${student.id} · ${student.submitted}/30 task · Đúng hạn ${student.onTime} · Muộn ${student.late}</p><div class="progress-summary"><span>Speaking <b>${8-index}/10</b></span><span>Writing <b>${12-index}/20</b></span><span>Reading–Listening <b>${index===0?2:0}/5</b></span></div></div><label class="student-category"><input type="checkbox" data-learning-path="${student.id}" ${index===0?'checked':''}/> Học theo lộ trình</label></article>`).join('')}</div>`;}
  const highlightedStudentName=name=>{const words=String(name||'').trim().split(/\s+/).filter(Boolean);if(!words.length)return '';const accent=words.slice(-2).join(' '),prefix=words.slice(0,-2).join(' ');return `${prefix?`${escape(prefix)} `:''}<span class="student-name-accent">${escape(accent)}</span>`;};
  const studentProgressDisplayName=name=>{const words=String(name||'').trim().split(/\s+/).filter(Boolean);if(!words.length)return '';const givenNames=words.slice(-2).join(' ');return `<span class="student-name-accent">${escape(givenNames)}</span>`;};
  function studentHeader(student){const category=enrollmentCategory(student.id),editable=state.role==='advisor',label=category==='learning_path'?'Theo lộ trình':'Khóa lẻ',commit=commitment(student.id);return `<th class="student-progress-head"><div class="student-head-name"><b>${studentProgressDisplayName(student.name)}</b><small>${student.id}</small></div>${editable?`<select data-learning-category="${student.id}"><option value="single_course" ${category==='single_course'?'selected':''}>Khóa lẻ</option><option value="learning_path" ${category==='learning_path'?'selected':''}>Theo lộ trình</option></select>`:`<em class="pathway-label ${category==='learning_path'?'learning-path':'single-course'}">${label}</em>`}<span class="progress-commitment ${commit.status==='Nguy cơ mất cam kết'?'risk':''}">Cam kết · thiếu ${commit.missing}</span></th>`;}
  function compactProgressTaskName(task){if(task.type==='wt1')return 'Writing T1';if(task.type==='wt2')return 'Writing T2';if(task.type==='rl')return 'Đề R–L';let title=task.title.replace(/^Quay video với các câu hỏi(?:\s*·\s*)?/i,'Video Speaking · ').replace(/^Học Quizlet từ vựng chủ đề/i,'Quizlet').replace(/^Hoàn thành BT Khắc Sâu mãi mãi/i,'Luyện tập').replace(/\s+·\s+bài giao thêm lớp.*$/i,'');return title.length>30?`${title.slice(0,29).trim()}…`:title;}
  function classOverviewTaskTypeLabel(task){const kind=normalizeTaskKind(task.taskKind||task.type,task),shortLabels={folder:'Nộp link',quizlet:'Quizlet',selfStudy:'Tự ôn tập',personal:'Personal Portrait',ksmm:'Khắc sâu',slides:'Bài trên slide',speaking:'Speaking',writingPractice:'Writing',resource:'Tài liệu',wt1:'Writing T1',wt2:'Writing T2',rl:'Reading / Listening',readingExercise:'Reading',cambridgeExam:'Đề Cambridge',translation:'Đọc dịch',dictation:'Chép chính tả',trueGrammar:'TRUE GRAMMAR',storyReadListen:'Đọc + nghe truyện',preAReadingTranslation:'Đọc dịch',finalWriting:'Thi cuối khóa · Writing',finalSpeaking:'Thi cuối khóa · Speaking',teacherExtra:'Task thêm'};return shortLabels[kind]||taskKinds[kind]?.label||skill[task.type]?.label||'Bài tập';}
  function classProgressTaskTable(){
    const classId=state.params.classId||defaultClassId,classStudents=rosterForClass(classId),rows=classCurriculumTasks(classId).filter(task=>!task.archived).sort((a,b)=>a.session-b.session||a.title.localeCompare(b.title)),labels={submitted:'Đúng hạn',late:'Nộp muộn',missing:'Chưa nộp',not_applicable:'Không áp dụng'};
    return `<h2>Chi tiết bài tập theo buổi</h2><p class="muted">Mỗi trạng thái lấy từ dữ liệu nộp bài và feedback theo mã học viên, mã task của lớp này. Với nhóm lựa chọn, học viên chỉ cần nộp một đề.</p><p class="progress-resize-tip">Kéo cạnh dưới của bảng để điều chỉnh số buổi muốn xem.</p><div class="table-wrap progress-table-panel"><table class="class-progress-table" style="--student-count:${classStudents.length}"><thead><tr><th>Bài tập / deadline</th>${classStudents.map(studentHeader).join('')}</tr></thead><tbody>${rows.map(task=>{const choice=choiceGroupMetaFor(task,classId);return `<tr><td title="${escape(task.title)}"><b>B${task.session} · ${escape(compactProgressTaskName(task))}</b>${choice?`<small>Chọn 1 trong ${choice.tasks.length} · ${escape(choice.label)}</small>`:''}<small>HN: ${task.deadline?date(task.deadline).slice(0,10):task.pathwayOnly?'Cuối khóa':'Theo lịch lớp'}</small>${task.source==='teacher_extra'?'<small>Bài GV giao thêm</small>':''}</td>${classStudents.map(student=>{const value=submissionStatusFor(student.id,task,classId),feedbackEligible=['speaking','wt1','wt2'].includes(task.type),marked=feedbackEligible&&Boolean(markingStatusFor(student.id,task.id,classId)),canMark=state.role==='teacher'&&feedbackEligible;return `<td><div class="progress-cell"><div class="progress-status-pair"><span class="cell-status ${value==='submitted'?'on':value==='late'?'late':'missing'}">${labels[value]}</span>${feedbackEligible?`<small class="marking-state ${marked?'marked':'pending'}">${marked?'Đã chấm':'Chưa chấm'}</small>`:''}</div>${canMark?button('Chấm bài','open-class-submission','outline',`data-id="${task.id}" data-student-id="${student.id}" data-class-id="${classId}"`):''}</div></td>`}).join('')}</tr>`}).join('')}</tbody></table></div>`;
  }
  function classProgressSummary(){const types=[['Writing','12','1'],['Speaking','8','2'],['Reading–Listening','2','1']];return `<h2>Tổng hợp theo dạng bài</h2><div class="table-wrap"><table><thead><tr><th>Loại bài tập</th>${roster.map(student=>`<th>${student.name}</th>`).join('')}</tr></thead><tbody>${types.map(([type,done,late])=>`<tr><td><b>${type}</b></td>${roster.map((student,index)=>{const category=enrollmentCategory(student.id);if(type==='Reading–Listening'&&category!=='learning_path')return '<td><span class="cell-status">Không áp dụng</span></td>';return `<td><b>${Math.max(0,Number(done)-index)} bài hoàn thành</b><br><small>${Math.max(0,Number(late)-(index%2))} nộp muộn</small></td>`}).join('')}</tr>`).join('')}</tbody></table></div>`;}
  function advisorProgress(){return `<div class="heading"><div><p class="eyebrow">TƯ VẤN VIÊN / QUẢN LÝ LỚP</p><h1>Tiến độ · Write–Speak K12</h1><p>Đổi category ngay dưới tên học viên. Reading–Listening chỉ được giao cho học viên Theo lộ trình.</p></div></div>${classProgressBySession()}${classProgressSummary()}`;}
  function progressTable(summary){return `${summary?'<div class="metrics compact"><div><b>32</b><span>Đã nộp</span></div><div><b>27</b><span>Đúng hạn</span></div><div><b>5</b><span>Nộp muộn</span></div><div><b>8</b><span>Chưa nộp</span></div></div>':''}<div class="table-wrap"><table><thead><tr><th>Bài tập</th><th>Deadline</th>${roster.map(s=>`<th>${s.name}</th>`).join('')}</tr></thead><tbody>${tasks().filter(t=>[3,4,7,12,13].includes(t.session)).map((t,i)=>`<tr><td>${badge(t.type)}<br><b>${t.title}</b></td><td>${date(t.deadline).slice(0,10)}</td>${roster.map((_,j)=>`<td><span class="cell-status ${['on','late','missing'][(i+j)%3]}">${['Đúng hạn','Nộp muộn','Chưa nộp'][(i+j)%3]}</span></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;}
  function importView(){return `<div class="heading"><div><p class="eyebrow">TƯ VẤN VIÊN / IMPORT</p><h1>Thêm học viên từ file</h1><p>Tải mẫu, điền dữ liệu rồi kiểm tra trước khi thêm vào lớp.</p></div></div><div class="two"><section class="card"><span class="eyebrow">BƯỚC 1 · TẢI FILE MẪU</span><h2>Mẫu Excel / CSV</h2><p>Các cột bắt buộc: Họ tên, email, mã học viên, mã lớp.</p>${button('↓ Tải mẫu Excel','download-template')}${button('↓ Tải mẫu CSV','download-template','outline')}</section><section class="card"><span class="eyebrow">BƯỚC 2 · IMPORT</span><div class="dropzone"><b>↑ Kéo thả file tại đây</b><p>hoặc</p>${button('Chọn file','choose-import','outline')}<small>Hỗ trợ .xlsx, .csv</small></div></section></div><section class="card instructions"><h2>Lưu ý trước khi import</h2><ol><li>Mỗi email chỉ thuộc về một hồ sơ học viên.</li><li>Không tạo hồ sơ trùng khi học viên quay lại học.</li><li>Dòng có lỗi sẽ được hiển thị để bạn sửa trước khi xác nhận.</li></ol></section>`;}
  function speakingMarking(...args){return teacherModule.speakingMarking(...args);}
  function sharedClassGrid(canEditCategory){const label=canEditCategory?'Bạn có thể mở tiến độ và chỉnh category học viên trong lớp.':'Bạn có thể xem tiến độ lớp; category học viên do Tư vấn quản lý.',classList=database.classes.filter(item=>demoClassRosters[item.id]);return `<div class="heading"><div><p class="eyebrow">${current().label.toUpperCase()} / QUẢN LÝ LỚP</p><h1>${current().role==='teacher'?'Lớp tôi đang dạy':'Các lớp đang triển khai'}</h1><p>${label}</p></div></div><div class="class-toolbar"><input class="search" id="class-search" placeholder="Tên lớp, tên học viên hoặc mã học viên"/><select id="class-sort"><option value="new">Mới nhất</option><option value="old">Cũ nhất</option></select><select id="class-grid"><option value="3">Lưới 3 cột</option><option value="4">Lưới 4 cột</option></select></div><div class="class-grid" id="class-grid-list" style="--class-columns:3">${classList.map((item,index)=>{const classId=item.id;return `<article class="card" data-class="${item.name} ${rosterForClass(classId).map(student=>`${student.name} ${student.id}`).join(' ')}"><h2>${item.name}</h2><p>${rosterForClass(classId).length} học viên · Buổi ${13-index*2}/42</p><p>${current().label}</p><div class="card-actions">${button('Thông tin lớp','open-class-info','outline',`data-class-id="${classId}"`)}${button('Tiến độ bài tập','open-class-progress','outline',`data-class-id="${classId}"`)}${current().role==='teacher'?`${button('Giáo án lớp','open-class-curriculum','outline',`data-class-id="${classId}"`)}${button('Nhập điểm','open-score-class','outline',`data-class-id="${classId}"`)}`:''}</div></article>`}).join('')}</div>`;}
  function staffAlerts(){const risk=roster.filter(student=>commitment(student.id).status==='Nguy cơ mất cam kết'),exams=roster.filter(student=>studentProfile(student.id).plannedExam).sort((a,b)=>studentProfile(a.id).plannedExam.localeCompare(studentProfile(b.id).plannedExam));return `<section class="staff-alerts"><div><b><i class=ic-alert></i> ${risk.length} học viên nguy cơ mất cam kết</b><span>${risk.map(student=>`${student.name} · ${student.id}`).join(' · ')||'Chưa có cảnh báo'}</span></div><div><b><i class=ic-clock></i> ${exams.length} học viên dự tính thi</b><span>${exams.map(student=>`${student.name} · ${studentProfile(student.id).plannedExam.split('-').reverse().join('/')}`).join(' · ')||'Chưa có lịch thi'}</span></div></section>`;}
  function classRosterTable(editable=false,classId=state.params.classId||defaultClassId){const classRoster=rosterForClass(classId);return `<div class="sheet-wrap"><table class="sheet roster-sheet ${editable?'roster-editable':''}"><thead><tr><th>Học viên</th><th>Mã HV</th><th>Category</th><th>Cam kết</th><th>Thi dự tính</th>${editable?'<th>Thông tin đáng chú ý</th>':''}<th>Trạng thái</th></tr></thead><tbody>${classRoster.map(student=>{const profile=studentProfile(student.id),category=enrollmentCategory(student.id,classId),commitmentText=profile.commitmentText||'',canEditExam=editable||state.role==='teacher',examEditor=canEditExam?`<input type="date" data-exam="${student.id}" value="${profile.plannedExam||''}"/><small class="exam-source">${profile.plannedExamUpdatedBy?`Cập nhật bởi ${profile.plannedExamUpdatedBy}`:'Chưa có dự tính'}</small>`:(profile.plannedExam?profile.plannedExam.split('-').reverse().join('/'):'—');return `<tr><td><button type="button" class="student-name ${profile.note?'has-note':''}" data-action="open-student-profile" data-student-id="${student.id}">${student.name}${profile.note?`<span class="student-note"><b>Thông tin đáng chú ý</b>${escape(profile.note)}</span>`:''}</button></td><td>${student.id}</td><td>${editable?`<select data-category="${student.id}"><option value="single_course" ${category==='single_course'?'selected':''}>Khoá lẻ</option><option value="learning_path" ${category==='learning_path'?'selected':''}>Theo lộ trình</option></select>`:(category==='learning_path'?'Theo lộ trình':'Khoá lẻ')}</td><td>${editable?`<textarea class="roster-commitment" data-commitment="${student.id}" placeholder="Ví dụ: Cam kết đạt IELTS 5.0 khi kết thúc khóa">${escape(commitmentText)}</textarea>`:`<span class="commitment-scope">${commitmentText?escape(commitmentText):'<small>Chưa cập nhật nội dung cam kết</small>'}</span>`}</td><td>${examEditor}</td>${editable?`<td><textarea class="roster-note" data-note="${student.id}" placeholder="Ghi chú nội bộ cho GV và Team Aca">${escape(profile.note||'')}</textarea></td>`:''}<td>${editable?`<select data-student-status="${student.id}"><option ${profile.status==='Đang học'?'selected':''}>Đang học</option><option ${profile.status==='Bảo lưu'?'selected':''}>Bảo lưu</option><option ${profile.status==='Hoàn thành'?'selected':''}>Hoàn thành</option></select>`:profile.status}</td></tr>`}).join('')||`<tr><td colspan="${editable?7:6}"><span class="muted">Lớp này chưa có học viên.</span></td></tr>`}</tbody></table></div>${editable?`<div class="sheet-actions">${button('Lưu thông tin học viên','request-save-student-profiles')}</div>`:state.role==='teacher'?`<div class="sheet-actions">${button('Lưu dự tính thi','request-save-exam-plans')}</div>`:''}`;}
  // Teachers and advisors can set one shared priority flag without exposing
  // advisor-only profile fields to teachers.
  const classRosterSortOptions=[['advisor-entered','Thứ tự Tư vấn nhập'],['name-asc','Tên gọi A–Z'],['name-desc','Tên gọi Z–A'],['id-asc','Mã HV tăng dần'],['joined-newest','Mới vào lớp gần đây']];
  const classRosterSortForRole=(role=state.role)=>state.classRosterSortByRole?.[role]||(role==='advisor'?'advisor-entered':'name-asc');
  const compareRosterNames=(left,right,direction=1)=>{
    const givenName=name=>String(name||'').trim().split(/\s+/).filter(Boolean).at(-1)||'';
    const byGivenName=givenName(left).localeCompare(givenName(right),'vi',{sensitivity:'base',ignorePunctuation:true});
    return direction*byGivenName||direction*String(left||'').localeCompare(String(right||''),'vi',{sensitivity:'base',ignorePunctuation:true});
  };
  function sortClassRosterRows(value=classRosterSortForRole()){
    const body=document.querySelector('.roster-sheet tbody');if(!body)return;
    [...body.querySelectorAll('tr[data-student-id]')].sort((a,b)=>{
      const left=a.dataset,right=b.dataset;
      if(value==='name-asc')return compareRosterNames(left.studentName,right.studentName);
      if(value==='name-desc')return compareRosterNames(left.studentName,right.studentName,-1);
      if(value==='id-asc')return left.studentId.localeCompare(right.studentId,'vi',{numeric:true});
      if(value==='joined-newest')return String(right.joinedAt||'').localeCompare(String(left.joinedAt||''))||Number(left.originalOrder||0)-Number(right.originalOrder||0);
      const leftDate=Date.parse(left.joinedAt||''),rightDate=Date.parse(right.joinedAt||'');
      if(Number.isFinite(leftDate)&&Number.isFinite(rightDate)&&leftDate!==rightDate)return leftDate-rightDate;
      return Number(left.originalOrder||0)-Number(right.originalOrder||0);
    }).forEach(row=>body.append(row));
  }
  function classRosterTable(editable=false,classId=state.params.classId||defaultClassId){
    const classRoster=rosterForClass(classId),canFlagAttention=editable||state.role==='teacher';
    const headers=['Học viên','Category','Cam kết','Thi dự tính'];
    if(editable) headers.push('Thông tin đáng chú ý');
    headers.push('Trạng thái');
    const rows=classRoster.map((student,originalOrder)=>{
      const profile=studentProfile(student.id),category=enrollmentCategory(student.id,classId),commitmentText=profile.commitmentText||'';
      const canEditExam=editable||state.role==='teacher';
      const exam=canEditExam?`<input type="date" data-exam="${student.id}" value="${profile.plannedExam||''}"/><small class="exam-source">${profile.plannedExamUpdatedBy?`Cập nhật bởi ${profile.plannedExamUpdatedBy}`:'Chưa có dự tính'}</small>`:(profile.plannedExam?profile.plannedExam.split('-').reverse().join('/'):'—');
      const attention=canFlagAttention?`<label class="special-attention-toggle"><input type="checkbox" data-special-attention="${student.id}" ${profile.needsSpecialAttention?'checked':''}/><span>Ưu tiên</span></label>`:'';
      return `<tr data-student-id="${escape(student.id)}" data-student-name="${escape(student.name||'')}" data-joined-at="${escape(student.joinedAt||'')}" data-original-order="${originalOrder}"><td><div class="student-roster-identity"><button type="button" class="student-name ${profile.note?'has-note':''} ${profile.needsSpecialAttention?'special-attention-name':''}" data-action="open-student-profile" data-student-id="${student.id}">${highlightedStudentName(student.name)}${profile.note?`<span class="student-note"><b>Thông tin đáng chú ý</b>${escape(profile.note)}</span>`:''}</button><span class="student-roster-code">${student.id}</span>${attention}</div></td><td>${editable?`<select data-category="${student.id}"><option value="single_course" ${category==='single_course'?'selected':''}>Khoá lẻ</option><option value="learning_path" ${category==='learning_path'?'selected':''}>Theo lộ trình</option></select>`:(category==='learning_path'?'Theo lộ trình':'Khoá lẻ')}</td><td>${editable?`<textarea class="roster-commitment" data-commitment="${student.id}" placeholder="Ví dụ: Cam kết đạt IELTS 5.0 khi kết thúc khóa">${escape(commitmentText)}</textarea>`:`<span class="commitment-scope">${commitmentText?escape(commitmentText):'<small>Chưa cập nhật nội dung cam kết</small>'}</span>`}</td><td>${exam}</td>${editable?`<td><textarea class="roster-note" data-note="${student.id}" placeholder="Ghi chú nội bộ cho GV và Team Aca">${escape(profile.note||'')}</textarea></td>`:''}<td>${editable?`<select data-student-status="${student.id}"><option ${profile.status==='Đang học'?'selected':''}>Đang học</option><option ${profile.status==='Bảo lưu'?'selected':''}>Bảo lưu</option><option ${profile.status==='Hoàn thành'?'selected':''}>Hoàn thành</option></select>`:profile.status}</td></tr>`;
    }).join('')||`<tr><td colspan="${headers.length}"><span class="muted">Lớp này chưa có học viên.</span></td></tr>`;
    const action=editable?button('Lưu thông tin học viên','request-save-student-profiles'):state.role==='teacher'?button('Lưu dự tính thi và lưu ý','request-save-exam-plans'):'';
    const rosterSort=classRosterSortForRole();
    return `<div class="roster-toolbar"><span><b>${classRoster.length}</b> học viên</span><label><span>Sắp xếp</span><select id="class-roster-sort" aria-label="Sắp xếp danh sách học viên">${classRosterSortOptions.map(([value,label])=>`<option value="${value}" ${rosterSort===value?'selected':''}>${label}</option>`).join('')}</select></label></div><div class="sheet-wrap"><table class="sheet roster-sheet ${editable?'roster-editable':''}"><thead><tr>${headers.map(header=>`<th>${header}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>${action?`<div class="sheet-actions">${action}</div>`:''}`;
  }
  function teacherClassDetail(){const academic=state.role==='academic',classId=state.params.classId||defaultClassId,record=database.classes.find(item=>item.id===classId),className=record?.name||classId||'Lớp học';return `<div class="heading"><div><p class="eyebrow">${academic?'TEAM HỌC THUẬT / CÁC LỚP ĐANG HỌC':'GIÁO VIÊN / LỚP TÔI DẠY'}</p><h1>${escape(className)}</h1><p>Danh sách học viên của lớp đang mở · Rê chuột lên tên để xem thông tin đáng chú ý do Tư vấn cập nhật.</p></div></div>${classRosterTable(false,classId)}${academic?'':`<div class="tabs"><button class="active">Theo học viên</button>${button('Nhập điểm lớp','open-score-class','outline',`data-class-id="${classId}"`)}</div>`}`;}
  function advisorClassDetail(){const classId=state.params.classId||defaultClassId,record=database.classes.find(item=>item.id===classId),className=record?.name||classId||'Lớp học';return `<div class="heading"><div><p class="eyebrow">TƯ VẤN VIÊN / QUẢN LÝ LỚP</p><h1>${escape(className)}</h1><p>Chỉnh trực tiếp hồ sơ của học viên thuộc lớp đang mở. Ghi chú nội bộ hiển thị cho Giáo viên và Team Aca.</p></div></div>${classRosterTable(true,classId)}`;}
  function classProgressView(){const roleLabel=state.role==='advisor'?'TƯ VẤN VIÊN':state.role==='academic'?'TEAM HỌC THUẬT':'GIÁO VIÊN';return `<div class="heading"><div><p class="eyebrow">${roleLabel} / TIẾN ĐỘ BÀI TẬP</p><h1>Write–Speak K12</h1><p>Bảng Excel theo Buổi và task. Category chỉ được Tư vấn chỉnh ngay dưới tên học viên.</p></div></div>${staffAlerts()}${classProgressBySession()}${classProgressSummary()}`;}
  function scoreClassGrid(){return `<div class="heading"><div><p class="eyebrow">GIÁO VIÊN / NHẬP ĐIỂM</p><h1>Chọn lớp để nhập điểm</h1><p>Điểm được gắn theo mã học viên và dùng chung cho các phần thống kê.</p></div></div><div class="class-grid" style="--class-columns:3">${['Write–Speak K12','Write–Speak K13','Write–Speak K14','Write–Speak K15','Write–Speak K16','Write–Speak K17'].map((name,index)=>`<article class="card"><h2>${name}</h2><p>${10+index} học viên · Buổi ${13-index}/42</p>${button('Nhập điểm','open-score-class','outline',`data-class-id="class-ws-k${12+index}"`)}</article>`).join('')}</div>`;}
  function scores(){if(!state.params.classId)return scoreClassGrid();const classId=state.params.classId,className=database.classes.find(item=>item.id===classId)?.name||classId.replace('class-ws-','Write–Speak ').toUpperCase(),advisor=state.role==='advisor',canEditCourse=!advisor,scoreInput=(student,key,editable)=>`<input ${editable?`data-score="${student.id}:${key}"`: 'readonly'} type="number" min="0" max="9" step="0.5" value="${studentScores(student.id)[key]??''}"/>`;return `<div class="heading"><div><p class="eyebrow">${advisor?'TƯ VẤN VIÊN / CẬP NHẬT ĐIỂM':'GIÁO VIÊN / NHẬP ĐIỂM'}</p><h1>Bảng điểm · ${className}</h1><p>${advisor?'Bạn chỉ được cập nhật điểm thi thật 4 kỹ năng.':'Bạn có thể nhập điểm giữa kỳ, cuối khoá và điểm thi thật.'} Overall Writing = (Task 1 + 2 × Task 2) / 3; Overall thi thật là trung bình 4 kỹ năng, làm tròn theo quy tắc toán học đến band .0/.5.</p></div></div><div class="sheet-wrap"><table class="sheet score-sheet"><thead><tr><th rowspan="2" class="score-student-column">Học viên</th><th rowspan="2">Mã HV</th><th colspan="1">Giữa kỳ</th><th colspan="4">Cuối khoá Write–Speak</th><th colspan="5">Điểm thi thật (4)</th></tr><tr><th>Speaking</th><th>Speaking</th><th>Writing Task 1</th><th>Writing Task 2</th><th>Overall Writing</th><th>Listening</th><th>Reading</th><th>Writing</th><th>Speaking</th><th>Overall</th></tr></thead><tbody>${roster.map(student=>{const overall=writingOverall(student.id),realOverall=realExamOverall(student.id);return `<tr><td class="score-student-column score-student-name">${student.name}</td><td>${student.id}</td><td>${scoreInput(student,'S2',canEditCourse)}</td><td>${scoreInput(student,'S3',canEditCourse)}</td><td>${scoreInput(student,'W31',canEditCourse)}</td><td>${scoreInput(student,'W32',canEditCourse)}</td><td><b class="calculated-score">${overall==null?'—':overall.toFixed(1)}</b></td><td>${scoreInput(student,'L4',true)}</td><td>${scoreInput(student,'R4',true)}</td><td>${scoreInput(student,'W4',true)}</td><td>${scoreInput(student,'S4',true)}</td><td><b class="calculated-score">${realOverall==null?'—':realOverall.toFixed(1)}</b></td></tr>`}).join('')}</tbody></table></div><div class="sheet-actions">${button(advisor?'Lưu điểm thi thật':'Lưu bảng điểm','save-scores')}</div>`;}
  function completionStats(){const applicable=tasks().filter(task=>task.session<=13&&!task.pathwayOnly),byType=['speaking','wt1','wt2','rl'].map(type=>{const list=applicable.filter(task=>task.type===type),total=list.length*roster.length,complete=Math.round(total*(type==='speaking'?.72:type==='wt1'||type==='wt2'?.66:.5));return `<tr><td>${skill[type].label}</td><td>${list.length}</td><td>${complete} / ${total}</td><td><b>${total?Math.round(complete/total*100):0}%</b></td></tr>`}).join('');return `<section class="card"><h2>Hoàn thành bài tập đến Buổi 13</h2><p class="muted">Tính trên các task giáo án đã giao tới thời điểm hiện tại; không tính bài Giáo viên giao thêm.</p><div class="sheet-wrap"><table class="sheet"><thead><tr><th>Dạng bài</th><th>Task đã giao</th><th>Lượng hoàn thành</th><th>Tỷ lệ</th></tr></thead><tbody>${byType}</tbody></table></div></section>`;}
  function advisorStats(){return `<div class="heading"><div><p class="eyebrow">TƯ VẤN VIÊN / THỐNG KÊ</p><h1>Hoàn thành bài tập</h1><p>So sánh lượng và tỷ lệ hoàn thành theo lớp, theo task và dạng bài tập.</p></div></div>${completionStats()}${staffAlerts()}`;}
  function academicStats(...args){return academicModule.academicStats(...args);}
  function certificate(){const studentId=currentStudentId(),curriculumId=database.classes.find(item=>item.id===currentStudentClassId())?.curriculumId||currentCurriculum()?.id||'write-speak-60',certificate=database.liveMode?(database.certificatePreferences?.[`${studentId}:${curriculumId}`]||{}):(database.certificates[studentId]||{}),nameSize=certificate.nameSize||74;return `<div class="heading"><div><p class="eyebrow">HỌC VIÊN / CHỨNG CHỈ</p><h1>Xuất chứng chỉ của bạn</h1><p>Điền họ tên và ngày kết khoá ở mặt 1. Bạn có thể xem trước và tải đầy đủ chứng chỉ 2 mặt.</p></div></div><section class="certificate-workspace"><div class="certificate-form card"><h2>Thông tin trên chứng chỉ</h2><label>Họ tên hiển thị<input id="certificate-name" value="${escape(certificate.name||'')}" placeholder="Ví dụ: Nguyễn Minh Anh" autocomplete="name"/></label><label>Ngày kết khoá<input id="certificate-completion-date" type="date" value="${escape(certificate.completionDate||'')}"/></label><label class="certificate-size-label">Cỡ chữ tên<span><input id="certificate-name-size" type="range" min="54" max="200" step="1" value="${nameSize}"/><output id="certificate-name-size-value">${nameSize}</output></span></label><p class="muted">Tên: Cormorant Garamond, italic, không in đậm. Ngày kết khoá: Arapey. Mặt 2 giữ nguyên theo template.</p>${button('↓ Tải chứng chỉ PDF 2 mặt','download-certificate')}</div><div class="certificate-preview card"><div class="certificate-preview-heading"><h2>Xem trước</h2><small>2 mặt chứng chỉ IPU</small></div><div class="certificate-pages"><figure><figcaption>Mặt 1 · Thông tin của bạn</figcaption><canvas id="certificate-canvas" aria-label="Xem trước mặt 1 chứng chỉ"></canvas></figure><figure><figcaption>Mặt 2 · Template gốc</figcaption><canvas id="certificate-canvas-page2" aria-label="Xem trước mặt 2 chứng chỉ"></canvas></figure></div></div></section>`;}
  function profile(){if(state.route==='certificate')return certificate();if(state.route==='speaking-marking')return speakingMarking(taskById(state.params.id)||taskById('s7-video4'));if(state.route==='exam-code')return `<div class="heading"><div><p class="eyebrow">BUỔI 41 / THI CUỐI KHÓA WRITING</p><h1>Nhập mã đề</h1><p>Nhập mã đề giáo viên đã phát để nhận đúng đề thi của bạn.</p></div></div><section class="card exam-code"><label>Mã đề<input id="exam-code" placeholder="Ví dụ: 01" maxlength="2"/></label><p>Hệ thống hiện có 3 mã đề: 01, 02 và 03.</p>${button('Nhận đề thi','start-exam')}</section>`;if(state.route==='teacher-class-grid')return sharedClassGrid(false);if(state.route==='academic-classes')return sharedClassGrid(false);return `<div class="heading"><div><p class="eyebrow">TÀI KHOẢN</p><h1>${current().name}</h1><p>${current().label} · Chế độ Master Builder (prototype local)</p></div></div><section class="card"><h2>Thông tin tài khoản</h2><p>Trong phiên bản triển khai chính thức, mỗi người dùng sẽ đăng nhập bằng email và mật khẩu theo vai trò của mình.</p>${button('Đổi chế độ xem','switch-role')}</section>`;}
  function teacherClassCurriculum(){const classId=state.params.classId||'class-ws-k12',className=`Write–Speak K${classId.slice(-2)}`,list=classCurriculumTasks(classId),copy=classCurriculum(classId);return `<div class="heading"><div><p class="eyebrow">GIÁO VIÊN / GIÁO ÁN LỚP</p><h1>${className}</h1><p>Bản sao giáo án riêng của lớp. Các thay đổi tại đây không ảnh hưởng giáo án gốc, lớp khác hoặc quy tắc cam kết.</p></div></div><div class="session-list academic-session-grid teacher-class-curriculum">${Array.from({length:42},(_,index)=>index+1).map(session=>{const sessionTasks=list.filter(task=>task.session===session&&!task.pathwayOnly),open=state.openSessions.includes(session);return `<article class="session ${open?'open':''}"><div class="session-title-row"><button class="session-head" data-action="toggle-session" data-session="${session}"><b>${open?'<i class=ic-down></i>':'›'}</b><span><strong>Buổi ${session} · ${sessionName(session)}</strong><small>${sessionTasks.length} task</small></span></button>${button('+ Thêm task','add-class-curriculum-task','outline',`data-session="${session}" data-class-id="${classId}"`)}</div>${open?`<div class="session-body">${sessionTasks.map(task=>`<div class="task-row"><div><b>${task.title}</b><small>${task.type==='speaking'?'Video câu hỏi / câu hỏi trực tiếp':task.type==='quizlet'?'Link Quizlet':'Ảnh đề / đề bài / gợi ý'}</small></div><div class="task-actions">${button('Chỉnh sửa','edit-class-curriculum-task','outline',`data-id="${task.id}" data-class-id="${classId}"`)}${(task.source==='teacher_extra'||copy.addedTasks.some(item=>item.id===task.id))?button('Xóa','delete-class-curriculum-task','outline',`data-id="${task.id}" data-class-id="${classId}"`):''}</div></div>`).join('')||'<p class="empty">Chưa có task cho Buổi này.</p>'}</div>`:''}</article>`}).join('')}</div>`;}
  function leave(...args){return teacherModule.leave(...args);}
  function advisorCertificateTemplates(){
    const curricula=Object.values(database.curricula);
    return `<div class="heading"><div><p class="eyebrow">TƯ VẤN VIÊN / TEMPLATE CHỨNG CHỈ</p><h1>Quản lý template chứng chỉ</h1><p>Template gắn với tên level; mã giáo án được hiển thị nhỏ bên dưới để tra cứu.</p></div></div><div class="certificate-template-list">${curricula.map(curriculum=>{
      const templateId=curriculum.certificateTemplateId,template=database.certificateTemplates[templateId],previewUrl=state.templatePreviewUrls?.[templateId];
      return `<article class="card certificate-template-card"><div class="certificate-template-controls"><h2 class="certificate-level-name">${escape(curriculum.name)}</h2><p class="certificate-curriculum-id">Mã giáo án: <code>${escape(curriculum.id)}</code></p><p><b>Template đang áp dụng:</b> ${escape(template?.name||'Chưa gán template')}</p><div class="template-upload-dropzone"><label class="template-upload-option template-upload-option--choose" tabindex="0"><input class="template-upload-input" type="file" accept="application/pdf,.pdf" data-action="upload-certificate-template" data-template-id="${escape(templateId||'')}" aria-label="Chọn PDF template"/><span class="template-upload-dropzone__icon" aria-hidden="true">＋</span><b>Chọn file PDF</b><small>Chọn từ thiết bị</small></label><span class="template-upload-dropzone__divider" aria-hidden="true"></span><div class="template-upload-option template-upload-option--drop" data-certificate-dropzone tabindex="0"><span class="template-upload-dropzone__icon" aria-hidden="true"><i class=ic-upload></i></span><b>Kéo thả PDF vào đây</b><small data-certificate-file-name>${escape(template?.fileName||'Chỉ nhận một file PDF')}</small></div></div><small>PDF được lưu vào Storage và gắn với giáo án sau khi tải lên thành công.</small></div><div class="certificate-template-preview"><div><b>Preview 2 mặt</b><span>${escape(template?.fileName||'Chưa có file')}</span></div>${previewUrl?`<iframe src="${previewUrl}" title="Preview ${escape(curriculum.name)}"></iframe>`:`<div class="template-page-thumbs"><img src="${template?.frontPreview||''}" alt="Mặt 1 template ${escape(curriculum.name)}"/><img src="${template?.backPreview||''}" alt="Mặt 2 template ${escape(curriculum.name)}"/></div>`}</div></article>`;
    }).join('')}</div>`;
  }
  function render(){let view; const task=taskById(state.params.id); if(state.route==='dashboard') view=dashboard(); else if(state.route==='course') view=course(); else if(state.route==='writing') view=writing(task||taskById('wt1-city')); else if(state.route==='speaking') view=speaking(task||taskById('s7-video4')); else if(state.route==='results') view=results(); else if(state.route==='queue') view=queue(); else if(state.route==='classes') view=teacherClassDetail(); else if(state.route==='teacher-documents') view=teacherDocuments(); else if(state.route==='scores') view=scores(); else if(state.route==='students') view=students(); else if(state.route==='student-detail') view=studentDetail(); else if(state.route==='marking'){const markingTask=task||taskById('wt1-city');view=markingTask?marking(markingTask):`<section class="card"><p class="eyebrow">CHẤM BÀI</p><h2>Bài nộp này không còn khả dụng</h2><p>Đường dẫn đang trỏ tới một bài hoặc lớp đã không còn trong dữ liệu hiện tại. Hãy quay lại danh sách chấm bài để chọn bài nộp đang chờ.</p>${button('Về hàng chờ chấm','nav','primary','data-route="queue"')}</section>`;} else if(state.route==='leave') view=leave(); else if(state.route==='curricula') view=curricula(); else if(state.route==='resources') view=academicResourceLibrary(); else if(state.route==='curriculum-edit') view=curriculumEdit(); else if(state.route==='teacher-class-curriculum') view=teacherClassCurriculum(); else if(state.route==='academic-progress') view=academicStats(); else if(state.route==='advisor-dashboard') view=advisorDashboard(); else if(state.route==='advisor-classes') view=advisorClasses(); else if(state.route==='advisor-certificate-templates') view=advisorCertificateTemplates(); else if(state.route==='advisor-calendar') view=advisorCalendar(); else if(state.route==='advisor-progress'||state.route==='class-info') view=state.role==='advisor'?advisorClassDetail():teacherClassDetail(); else if(state.route==='class-progress') view=classProgressView(); else if(state.route==='advisor-stats') view=advisorStats(); else if(state.route==='class-detail') view=teacherClassDetail(); else if(state.route==='import') view=importView(); else view=profile(); root.innerHTML=shell(view); bind(); if(state.route==='leave'&&state.activeTeacherLeaveDate)positionTeacherLeavePopover(document.querySelector('[data-calendar-key="teacher-leave"]'),state.activeTeacherLeaveDate); if(document.querySelector('.roster-sheet'))sortClassRosterRows(); if(state.route==='writing') initWriting(task||taskById('wt1-city')); if(state.route==='certificate')setTimeout(initCertificate,0); }
  function initWriting(task){const essay=document.querySelector('#essay'), count=()=>{const n=(essay.innerText.match(/\S+/g)||[]).length; document.querySelector('#word-count').textContent=`${n} từ`; document.querySelector('#word-hint').textContent='';}; count(); essay.addEventListener('paste',async event=>{const images=[...(event.clipboardData?.items||[])].filter(item=>item.kind==='file'&&item.type.startsWith('image/'));if(!images.length)return;event.preventDefault();if(!state.authenticated||!authBridge?.enabled){notify('Hãy đăng nhập để dán và lưu ảnh bài viết trên IPU.');return;}const selection=window.getSelection(),range=selection?.rangeCount?selection.getRangeAt(0).cloneRange():null;try{let inserted=0;for(const item of images){const file=item.getAsFile();if(!file)continue;if(!/^image\/(png|jpeg|webp)$/.test(file.type)){notify('Chỉ hỗ trợ ảnh PNG, JPG hoặc WebP.');continue;}if(file.size>12*1024*1024){notify('Mỗi ảnh cần nhỏ hơn 12 MB.');continue;}const path=await authBridge.uploadStudentExtraImage({file,classId:currentStudentClassId(),studentId:currentStudentId()}),url=await authBridge.createSignedStudentExtraImageUrl({path});if(!essay.isConnected)throw new Error('Khung bài viết đã đóng trước khi ảnh tải xong. Hãy mở lại bài và thử dán lại.');const image=document.createElement('img');image.src=url;image.alt='Ảnh trong bài viết';image.dataset.ipuStoragePath=path;image.className='essay-inline-image';image.loading='lazy';const liveSelection=window.getSelection();if(range){liveSelection?.removeAllRanges();liveSelection?.addRange(range);range.deleteContents();range.insertNode(image);range.setStartAfter(image);range.collapse(true);}else essay.append(image);inserted++;}if(inserted){essay.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertFromPaste'}));notify('Đã chèn ảnh vào bài viết; ảnh sẽ được lưu cùng bài.');}}catch(error){notify(error instanceof Error?error.message:'Không thể chèn ảnh vào bài viết.');}});essay.addEventListener('input',()=>{count(); document.querySelector('#saved').textContent='● Đang tự lưu…'; clearTimeout(window.ipuSave); window.ipuSave=setTimeout(async()=>{try{await persistStudentWork(task,{contentHtml:essay.innerHTML,mode:'draft',elapsedSeconds:window.ipuWritingSeconds||0});document.querySelector('#saved').textContent='● Đã lưu trên IPU';}catch(error){document.querySelector('#saved').textContent='● Chưa thể lưu';notify(error.message);}},700);}); let seconds=0; clearInterval(window.ipuTimer); window.ipuTimer=setInterval(()=>{seconds++;window.ipuWritingSeconds=seconds;const el=document.querySelector('#timer');if(el)el.innerHTML=`<i class=ic-clock></i> ${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`},1000);}
  function modal(html){const modalRoot=document.querySelector('#modal-root');modalRoot.removeAttribute('aria-hidden');modalRoot.innerHTML=`<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true"><button type="button" class="modal-close" data-action="close-modal" aria-label="Đóng cửa sổ"><svg class="ipu-modal-close-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button>${html}</div></div>`;const items=Array.from(modalRoot.querySelectorAll('.modal h2,.modal p,.modal label,.modal .modal-actions,.modal table')).filter(item=>!item.closest('table')||item.matches('table')).slice(0,12);items.forEach((item,index)=>{item.classList.add('ipu-modal-item');item.style.setProperty('--ipu-modal-index',String(index));});}
  // Shows the Google Docs sharing guide and resolves with the learner's choice
  // ('recheck' | 'anyway' | 'cancel'). Closing the dialog counts as 'cancel'.
  function askGoogleDocsAccess(html){return new Promise(resolve=>{modal(html);const modalRoot=document.querySelector('#modal-root'),dialog=modalRoot.querySelector('.modal');let done=false;const finish=choice=>{if(done)return;done=true;observer.disconnect();modalRoot.removeEventListener('click',onClick,true);if(dialog.isConnected){modalRoot.innerHTML='';modalRoot.setAttribute('aria-hidden','true');}resolve(choice);};const onClick=event=>{const choice=event.target.closest?.('[data-docs-access]')?.dataset.docsAccess;if(!choice)return;event.preventDefault();event.stopPropagation();finish(choice);};
    // Any other way of closing the dialog (×, Esc, backdrop) removes it: treat as 'cancel'.
    const observer=new MutationObserver(()=>{if(!dialog.isConnected)finish('cancel');});observer.observe(modalRoot,{childList:true,subtree:true});modalRoot.addEventListener('click',onClick,true);});}
  // Before a Google Docs link is submitted, check that the teacher can open it.
  const confirmGoogleDocShared=async(url,button)=>{const label=button?.textContent,wasDisabled=Boolean(button?.disabled);if(button){button.disabled=true;button.textContent='Đang kiểm tra link…';}try{return await ensureGoogleDocShared({url,check:value=>authBridge?.checkGoogleDocAccess?.(value)??null,ask:askGoogleDocsAccess});}finally{if(button){button.disabled=wasDisabled;button.textContent=label;}}};
  const modalWithProgressReceipt=modal;
  modal=function(html){
    if(/<h2>Đã nộp bản\b/.test(html)){
      const active=[...activeProgressButtons].at(-1);
      if(active)finishProgressButton(active.button,'done',{at:window.ipuLastServerMutationAt||null});
    }
    return modalWithProgressReceipt(html);
  };
  const modalBeforeCrmCreate=modal;
  modal=function(html){modalBeforeCrmCreate(html);const card=document.querySelector('.crm-create-student-modal');if(!card)return;card.querySelector('header')?.insertAdjacentHTML('afterend','<div class="crm-create-mode-tabs" role="tablist"><button type="button" class="is-active" data-action="set-crm-create-mode" data-mode="single" role="tab" aria-selected="true">Nhập từng học viên</button><button type="button" data-action="set-crm-create-mode" data-mode="bulk" role="tab" aria-selected="false">Import Excel hàng loạt</button></div>');card.querySelector('.crm-create-student-body')?.insertAdjacentHTML('afterend','<section class="crm-bulk-import-panel" hidden><div class="crm-bulk-upload"><input id="crm-import-file" type="file" accept=".xlsx,.csv,text/csv" hidden><div><b>Thêm danh sách bằng Excel</b><p>Tải mẫu có danh mục dropdown của IPU hoặc chọn file .xlsx / .csv. Sau khi đọc file, bảng học viên sẽ mở ngay để bạn kiểm tra và chỉnh từng ô.</p></div><div class="crm-bulk-upload-actions"><button type="button" class="btn outline" data-action="download-crm-import-template">↓ Tải file mẫu</button><button type="button" class="btn primary" data-action="trigger-crm-import-file">Chọn file Excel</button></div></div><p class="crm-bulk-hint">Bắt buộc: họ tên, số điện thoại và email. Lớp có thể để trống; nếu có tên lớp mới, IPU sẽ tạo lớp nháp. Mã HV và mã lớp có thể để trống để IPU tự cấp. Sheet Danh mục chứa các lựa chọn cố định.</p><div id="crm-import-preview" class="crm-import-preview" hidden></div></section>');card.querySelector('.crm-create-student-modal>.modal-actions')?.insertAdjacentHTML('afterend','<footer class="modal-actions crm-create-bulk-actions" hidden><button class="btn outline" data-action="close-modal">Hủy</button><button class="btn primary" data-action="confirm-crm-import" disabled>Xác nhận thêm học viên</button></footer>');};
  function closeModalWithMotion(){const modalRoot=document.querySelector('#modal-root'),backdrop=modalRoot?.querySelector('.modal-backdrop');if(!backdrop||backdrop.classList.contains('ipu-modal-closing'))return;backdrop.classList.add('ipu-modal-closing');modalRoot.setAttribute('aria-hidden','true');window.setTimeout(()=>{if(backdrop.isConnected){modalRoot.innerHTML='';modalRoot.removeAttribute('aria-hidden');}},200);}
  // Always open CRM creation with its single-student form visible. The import
  // tab keeps an explicit empty preview target so users can see where uploaded
  // spreadsheet rows will appear before selecting a file.
  const modalWithCrmImportDefaults=modal;
  modal=function(html){
    modalWithCrmImportDefaults(html);
    const card=document.querySelector('.crm-create-student-modal');if(!card)return;
    card.dataset.createMode='single';
    const studentBody=card.querySelector('.crm-create-student-body');if(studentBody)studentBody.hidden=false;
    const singleActions=card.querySelector('.crm-create-student-modal>.modal-actions');if(singleActions)singleActions.hidden=false;
    const bulkPanel=card.querySelector('.crm-bulk-import-panel');if(bulkPanel)bulkPanel.hidden=true;
    const preview=card.querySelector('#crm-import-preview');if(preview){preview.hidden=false;preview.innerHTML='<div class="crm-import-empty"><b>Bảng xem trước sẽ hiện ở đây</b><span>Chọn file Excel để xem và chỉnh sửa từng học viên trước khi xác nhận.</span></div>';}
    const bulkActions=card.querySelector('.crm-create-bulk-actions');if(bulkActions)bulkActions.hidden=true;
  };
  // Escape consistently closes whichever IPU modal is open, for every role.
  // It is deliberately scoped to an actual modal so Esc remains available in
  // normal editors and other non-popup interactions.
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    const modalRoot=document.querySelector('#modal-root');
    if(!modalRoot?.querySelector('.modal-backdrop'))return;
    event.preventDefault();event.stopImmediatePropagation();
    closeModalWithMotion();
  },true);
  function bind(){root.onclick=onClick; root.onchange=onChange; root.oninput=onInput; document.querySelector('#modal-root').onclick=onClick;const toolbar=document.querySelector('.teacher-editor .toolbar');if(toolbar&&!toolbar.querySelector('.colour-tools'))toolbar.insertAdjacentHTML('beforeend','<span class="colour-tools"><button title="Chữ navy" data-colour="#14213d"></button><button title="Chữ cam" data-colour="#ff4b0b"></button><button title="Chữ xanh" data-colour="#2563eb"></button><button title="Chữ xanh lá" data-colour="#16a34a"></button><button title="Highlight vàng" data-highlight="#fff3a8">HL</button></span>');const writing=document.querySelector('.teacher-editor');if(writing){const note=writing.querySelector('.toolbar span');if(note)note.textContent=`Word count: ${(document.querySelector('#teacher-essay')?.innerText.match(/\S+/g)||[]).length} từ`;}const record=document.querySelector('#record-audio'),pause=document.querySelector('#pause-audio'),stop=document.querySelector('#stop-audio');if(record){window.ipuAudioCapture ||= {recorder:null,stream:null,chunks:[],blob:null,objectUrl:null,activeMs:0,segmentStartedAt:0,pausedAt:0,finishPromise:null,finishResolve:null};const capture=window.ipuAudioCapture;const status=document.querySelector('#audio-status'),preview=document.querySelector('#audio-preview');const refresh=()=>{const active=Boolean(capture.recorder&&capture.recorder.state!=='inactive');record.disabled=active;record.innerHTML=capture.blob?'<i class=ic-refresh></i> Ghi âm lại':'● Bắt đầu ghi âm';if(pause){pause.disabled=!active;pause.innerHTML=capture.recorder?.state==='paused'?'<i class=ic-play></i> Ghi tiếp':'Ⅱ Tạm dừng';}if(stop)stop.disabled=!active;};const finish=()=>{if(!capture.recorder||capture.recorder.state==='inactive')return Promise.resolve(capture.blob);if(capture.recorder.state==='recording')capture.activeMs+=Date.now()-capture.segmentStartedAt;capture.finishPromise=new Promise(resolve=>capture.finishResolve=resolve);capture.recorder.stop();return capture.finishPromise;};record.onclick=async()=>{try{if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw new Error('Trình duyệt này chưa hỗ trợ ghi âm.');capture.stream=await navigator.mediaDevices.getUserMedia({audio:true});capture.chunks=[];capture.activeMs=0;capture.segmentStartedAt=Date.now();capture.pausedAt=0;capture.blob=null;capture.taskKey=`${state.params.classId||defaultClassId}:${state.params.studentId||'HV-001'}:${state.params.id}:${state.params.submissionVersionId||''}`;const mimeType=MediaRecorder.isTypeSupported('audio/webm;codecs=opus')?'audio/webm;codecs=opus':'audio/webm';capture.recorder=new MediaRecorder(capture.stream,{mimeType});capture.recorder.ondataavailable=event=>{if(event.data?.size)capture.chunks.push(event.data);};capture.recorder.onstop=()=>{capture.blob=new Blob(capture.chunks,{type:'audio/webm'});capture.stream?.getTracks().forEach(track=>track.stop());capture.stream=null;capture.recorder=null;if(capture.objectUrl)URL.revokeObjectURL(capture.objectUrl);capture.objectUrl=URL.createObjectURL(capture.blob);const currentPreview=document.querySelector('#audio-preview'),currentStatus=document.querySelector('#audio-status');if(currentPreview){currentPreview.src=capture.objectUrl;currentPreview.hidden=false;}if(currentStatus)currentStatus.textContent=`Đã ghi ${(capture.activeMs/1000).toFixed(0)} giây · nghe lại trước khi xuất bản`;capture.finishResolve?.(capture.blob);capture.finishResolve=null;refresh();};capture.recorder.start(1000);status.textContent='Đang ghi âm...';refresh();}catch(error){notify(error instanceof Error?error.message:'Cần cho phép microphone để ghi âm feedback.');}};if(pause)pause.onclick=()=>{if(capture.recorder?.state==='recording'){capture.activeMs+=Date.now()-capture.segmentStartedAt;capture.recorder.pause();status.textContent='Đang tạm dừng · bấm “Ghi tiếp” để tiếp tục.';pause.innerHTML='<i class=ic-play></i> Ghi tiếp';}else if(capture.recorder?.state==='paused'){capture.segmentStartedAt=Date.now();capture.recorder.resume();status.textContent='Đang ghi âm...';pause.textContent='Ⅱ Tạm dừng';}};if(stop)stop.onclick=async()=>{await finish();};refresh();}}
  function onChange(e){if(e.target.dataset.action==='switch-role'){if(e.target.value==='login'){go('login',{}, {push:false});return;}state.role=e.target.value;state.route=current().home;state.params={};save();render();}if(e.target.id==='student-class-filter'||e.target.id==='student-status-filter')applyTeacherStudentFilters();if(e.target.dataset.learningCategory){setEnrollmentCategory(e.target.dataset.learningCategory,e.target.value).then(()=>{render();notify('Đã cập nhật category của học viên trong lớp trên IPU.');}).catch(error=>notify(error.message));}if(e.target.dataset.commitmentTask){const taskId=e.target.dataset.commitmentTask;state.taskEdits[taskId]={...(state.taskEdits[taskId]||{}),commitmentEligible:e.target.checked};save();notify(e.target.checked?'Task đã được tính vào cam kết.':'Task không còn tính vào cam kết.');}if(e.target.id==='class-grid')document.querySelector('#class-grid-list')?.style.setProperty('--class-columns',e.target.value);if(e.target.id==='class-sort'){state.classIndexSortByRole||={};state.classIndexSortByRole[state.role]=e.target.value;save();sortClassGrid(e.target.value);}if(e.target.id==='class-roster-sort'){state.classRosterSortByRole||={};state.classRosterSortByRole[state.role]=e.target.value;save();sortClassRosterRows(e.target.value);}}
  function applyAdvisorClassFilters(){const query=(document.querySelector('#class-search')?.value||'').trim().toLocaleLowerCase('vi'),teacher=document.querySelector('#advisor-class-teacher-filter')?.value||'',delivery=document.querySelector('#advisor-class-delivery-filter')?.value||'',level=document.querySelector('#advisor-class-level-filter')?.value||'',status=document.querySelector('#advisor-class-status-filter')?.value||'';document.querySelectorAll('#class-grid-list article').forEach(card=>{const record=database.classes.find(item=>item.id===card.dataset.classId),curriculum=database.curricula?.[record?.curriculumId]||{},cardDelivery=card.querySelector('.class-delivery-mode-badge')?.dataset.mode||classDeliveryMode(record||{}).key,cardLevel=curriculumLevelLogo(curriculum).toLowerCase().replace(/\s+/g,'-'),cardTeacher=record?.teacherAccountId||record?.teacherId||record?.teacherName||'unassigned',matchesText=!query||String(card.dataset.class||'').toLocaleLowerCase('vi').includes(query),matchesTeacher=!teacher||cardTeacher===teacher,matchesDelivery=!delivery||cardDelivery===delivery,matchesLevel=!level||cardLevel===level,matchesStatus=!status||card.dataset.status===status;card.hidden=!(matchesText&&matchesTeacher&&matchesDelivery&&matchesLevel&&matchesStatus);});}
  function onInput(e){if(e.target.id==='student-search')applyTeacherStudentFilters();if(e.target.id==='class-search'){if(document.querySelector('#advisor-class-delivery-filter')||state.role==='advisor'&&state.route==='advisor-classes')applyAdvisorClassFilters();else{const q=e.target.value.trim().toLowerCase();document.querySelectorAll('#class-grid-list article').forEach(row=>row.hidden=!row.dataset.class.toLowerCase().includes(q));}}}
  document.addEventListener('change',event=>{if(['advisor-class-teacher-filter','advisor-class-delivery-filter','advisor-class-level-filter','advisor-class-status-filter'].includes(event.target.id)&&document.querySelector('#class-grid-list'))applyAdvisorClassFilters();},true);
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action="toggle-student-progress-session"]');if(!trigger)return;event.preventDefault();event.stopImmediatePropagation();const session=Number(trigger.dataset.session),open=state.studentProgressOpenSessions||[];state.studentProgressOpenSessions=open.includes(session)?open.filter(item=>item!==session):[...open,session];render();},true);
  function onClick(e){const el=e.target.closest('[data-action]'); if(!el)return; const a=el.dataset.action, id=el.dataset.id; if(a==='close-modal'&&e.target!==el&&!el.classList.contains('modal-close'))return; if(a==='nav')go(el.dataset.route); else if(a==='toggle-sidebar'){state.sidebar=!state.sidebar;save();render()} else if(a==='switch-role'){notify('Chọn vai trò trong menu Master Builder.')} else if(a==='back'){go(current().home)} else if(a==='toggle-session'){const n=Number(el.dataset.session);state.openSessions=state.openSessions.includes(n)?state.openSessions.filter(x=>x!==n):[...state.openSessions,n];render()} else if(a==='open-task'){const t=taskById(id);go(t.type==='speaking'?'speaking':'writing',{id})} else if(a==='open-result'){go('results')} else if(a==='save-draft'){state.drafts[id]=document.querySelector('#essay').innerText;save();notify('Đã lưu bản nháp.')} else if(a==='submit-writing'){const t=taskById(id), n=(document.querySelector('#essay').innerText.match(/\S+/g)||[]).length,classId=state.params.classId||defaultClassId,studentId='HV-001',key=submissionKeyFor(studentId,classId,t);if(n<skill[t.type].min){notify(`Bài viết cần tối thiểu ${skill[t.type].min} từ trước khi nộp.`);return;}if(database.markingLocks?.[key]){notify('Giáo viên đã bắt đầu chấm bài này; bạn không thể nộp thêm phiên bản mới.');return;}const submission=database.submissions[studentId] ||= {drafts:{},videos:{},versions:{},statuses:{}};submission.versions ||= {};submission.statuses ||= {};const versions=submission.versions[classTaskIdFor(classId,t)] ||= [];const submittedAt=new Date().toISOString(),late=new Date(submittedAt)>dueFor(t,classId);versions.push({id:`version-${Date.now()}`,version:versions.length+1,text:document.querySelector('#essay').innerText,submittedAt,status:late?'late':'submitted',studentId,classId,classTaskId:classTaskIdFor(classId,t)});submission.statuses[classTaskIdFor(classId,t)]=late?'late':'submitted';save();modal(`<h2>Đã nộp bản #${versions.length}</h2><p>${late?'Bài được ghi nhận là nộp muộn. Giáo viên có thể chấm hoặc không chấm.':'Bài được ghi nhận đúng hạn.'} Bạn vẫn có thể nộp phiên bản mới cho đến khi Giáo viên bắt đầu chỉnh bài hoặc thêm comment.</p>${button('Đóng','close-modal')}`)} else if(a==='save-video'){const v=document.querySelector('#youtube-link').value.trim(); if(!youtubeId(v)){document.querySelector('#video-preview').innerHTML='<p class="error">Vui lòng dán một link YouTube hợp lệ.</p>';return;}state.videos[state.params.id]=v;save();document.querySelector('#video-preview').innerHTML=youtubePreview(v);notify('Đã lưu link video.')} else if(a==='mark-task'){go('marking',{id})} else if(a==='class-mode'){state.classMode=el.dataset.mode;render()} else if(a==='advisor-mode'){state.advisorMode=el.dataset.mode;render()} else if(a==='student-detail'){go('student-detail',{id})} else if(a==='criterion'){const c=el.dataset.criterion;if(!state.selectedCriteria.includes(c)&&state.selectedCriteria.length>=2){notify('Chỉ chọn tối đa 2 tiêu chí.');return;}state.selectedCriteria=state.selectedCriteria.includes(c)?state.selectedCriteria.filter(x=>x!==c):[...state.selectedCriteria,c];render()} else if(a==='add-comment'){const s=getSelection().toString();if(!s){notify('Hãy bôi chọn đoạn văn trước khi thêm comment.');return;} document.execCommand('hiliteColor',false,'#fff3a8'); const text=prompt('Nhập comment cho đoạn đã chọn:');if(text)document.querySelector('#comment-list').insertAdjacentHTML('beforeend',`<article><b>Cô Lan</b><p>${escape(text)}</p></article>`)} else if(a==='publish-feedback'){if(!state.selectedCriteria.length){notify('Hãy chọn ít nhất một tiêu chí cần tập trung.');return;}state.feedback['wt2-tech']={score:'6.0',comment:'Giáo viên đã xuất bản nhận xét mới cho bài của bạn.',criteria:state.selectedCriteria};save();modal(`<h2>Đã xuất bản feedback</h2><p>Học viên sẽ thấy tối đa hai tiêu chí bạn đã chọn ở trang kết quả và trang chủ.</p>${button('Hoàn tất','close-modal')}`)} else if(a==='scan'){modal(`<h2>Quét sơ bộ</h2><p class="muted">Checklist hỗ trợ giáo viên, không phải chatbot chấm bài.</p><div class="scan"><b>Cấu trúc câu</b><p><strong>8</strong> câu ghép/phức · <strong>2</strong> câu đơn</p><b>Từ/cụm từ lặp</b><p>“the number of people” — 2 lần</p><b>Ngữ pháp cần kiểm tra</b><p>Subject–verb agreement: “the number of people were...”</p></div>${button('Đóng','close-modal')}`)} else if(a==='zoom-prompt'){modal(`<h2>Đề IELTS Writing Task 1</h2><div class="large-chart"><span>TRANSPORT USE</span><i></i><i></i><i></i><i></i></div><p>Biểu đồ so sánh tỷ lệ người sử dụng các phương tiện giao thông từ năm 2000 đến 2020.</p>`)} else if(a==='new-extra'){modal(`<h2>Giao bài thêm cho Write–Speak K12</h2><label>Tên bài<input id="extra-title" placeholder="Ví dụ: Luyện Overview bổ sung"/></label><label>Loại bài<select id="extra-type"><option value="wt1">Writing Task 1</option><option value="wt2">Writing Task 2</option><option value="speaking">Speaking</option></select></label>${button('Tạo bài giao thêm','create-extra')}`)} else if(a==='create-extra'){const title=document.querySelector('#extra-title').value.trim(),type=document.querySelector('#extra-type').value;if(!title){notify('Hãy nhập tên bài tập.');return;}state.customTasks.push({id:`extra-${Date.now()}`,session:13,type,title,deadline:'2026-08-04T23:59:00+07:00',instructions:'Bài tập thêm do giáo viên giao riêng cho lớp.',status:'missing'});save();document.querySelector('#modal-root').innerHTML='';go('classes');notify('Đã tạo bài giao thêm cho lớp K12.')} else if(a==='academic-add-task'){modal(`<h2>Thêm task vào giáo án gốc</h2><p>Prototype sẽ mở biểu mẫu chi tiết ở bước triển khai tiếp theo. Bài học hiện có vẫn được giữ nguyên.</p>${button('Đóng','close-modal')}`)} else if(a==='edit-task'){modal(`<h2>Chỉnh sửa task</h2><p>Bạn có thể cập nhật đề bài, ảnh Task 1, gợi ý từ giáo viên, từ vựng, deadline mặc định, Quizlet và video nguồn trong phiên bản hoàn chỉnh.</p>${button('Đóng','close-modal')}`)} else if(a==='new-class'){modal(`<h2>Tạo lớp mới</h2><p>Tạo lớp từ giáo án có sẵn để không thay đổi chương trình gốc.</p><label>Tên lớp<input placeholder="Ví dụ: Write–Speak K15"/></label><label>Sao chép giáo án<select><option>Write–Speak Foundation</option></select></label>${button('Tạo lớp','close-modal')}`)} else if(a==='download-template'){const csv='Họ tên,Email,Mã học viên,Mã lớp\nNguyễn Văn A,nguyenvana@example.com,HV-005,WS-K12\n';const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));const link=document.createElement('a');link.href=url;link.download='IPU-import-template.csv';link.click();URL.revokeObjectURL(url);notify('Đã tải file mẫu CSV.')} else if(a==='choose-import'){modal(`<h2>Kiểm tra file import</h2><p>Prototype chưa lưu file lên máy chủ. Khi triển khai, file sẽ được kiểm tra các cột bắt buộc, email trùng và mã lớp trước khi xác nhận.</p>${button('Đóng','close-modal')}`)} else if(a==='help'){modal(`<h2>Trợ giúp IPU</h2><p>Dùng Master Builder ở cuối sidebar để chuyển vai trò xem demo. Mọi dữ liệu trong phiên bản này chỉ lưu cục bộ trên trình duyệt.</p>${button('Đóng','close-modal')}`)} else if(a==='close-modal'){document.querySelector('#modal-root').innerHTML='';}}
  // Capture learner write actions before old prototype handlers can mutate
  // browser-only state. A successful action updates the UI cache only after
  // Supabase confirms that it has been saved.
  document.addEventListener('click', async event => {
    const trigger=event.target.closest('[data-action]'); if(!trigger) return;
    const action=trigger.dataset.action;
    if(!['save-draft','submit-writing','save-video','save-folder-link','save-document','submit-document','complete-self-task','save-rl-score'].includes(action)) return;
    event.preventDefault(); event.stopImmediatePropagation();
    const task=taskById(trigger.dataset.id||state.params.id); if(!task){notify('Không tìm thấy task cần lưu.');return;}
    const actionKey=`${action}:${classTaskIdFor(currentStudentClassId(),task)}`;
    if(pendingStudentWorkActions.has(actionKey))return;
    pendingStudentWorkActions.add(actionKey);
    trigger.disabled=true;
    try{
      if(action==='save-draft'){
        await persistStudentWork(task,{mode:'draft',contentHtml:document.querySelector('#essay')?.innerHTML||'',elapsedSeconds:window.ipuWritingSeconds||0});
        window.ipuUpdateStudentSubmissionStatus?.(task);
        const draftStatus=document.querySelector('[data-student-draft-status]');if(draftStatus)draftStatus.textContent='Nháp đã lưu trên IPU';
        notify('Đã lưu bản nháp trên IPU.'); return;
      }
      if(action==='submit-writing'){
        const editor=document.querySelector('#essay');
        const writingMethod=document.querySelector('[data-writing-submission-method]:checked')?.value||'ipu_editor';
        if(writingMethod==='google_docs'&&['wt1','wt2','writing'].includes(task.type)){
          const linkUrl=document.querySelector('#writing-docs-link')?.value.trim()||'';
          try{const parsed=new URL(linkUrl);if(parsed.protocol!=='https:'||parsed.hostname!=='docs.google.com'||!/^\/document\/d\/[A-Za-z0-9_-]+(?:\/|$)/.test(parsed.pathname))throw new Error();}
          catch{notify('Hãy dán link Google Docs hợp lệ dạng docs.google.com/document/d/…/edit.');document.querySelector('#writing-docs-link')?.focus();return;}
          if(!await confirmGoogleDocShared(linkUrl,trigger))return;
          window.ipuCommitWritingTimer?.();window.clearInterval(window.ipuWritingDurationSaveInterval);
          const result=await persistStudentWork(task,{mode:'submit',contentHtml:null,linkUrl,elapsedSeconds:Math.floor(Number(window.ipuWritingSeconds)||0),metadata:{submissionMethod:'google_docs'}});
          window.ipuUpdateStudentSubmissionStatus?.(task,result.status);
          const copy=result.status==='late'?'Link được ghi nhận là đã nộp trễ.':'Link Google Docs đã được ghi nhận.';
          modal(`<h2>Đã nộp link Google Docs</h2><p>${copy} Giáo viên sẽ mở link để chấm trực tiếp trên Google Docs; IPU chỉ dùng để theo dõi trạng thái đã chấm.</p><p><a href="${escape(linkUrl)}" target="_blank" rel="noopener">Mở bài đã nộp <i class=ic-ext></i></a></p>${button('Đóng','close-modal')}`);return;
        }
        // Commit the current running second before creating the immutable
        // Version. Previously this ran too late, so a submission could save 0.
        window.ipuCommitWritingTimer?.();
        const fallbackDuration=Number(database.submissions?.[currentStudentId()]?.draftDurations?.[classTaskIdFor(currentStudentClassId(),task)]||0);
        const result=await persistStudentWork(task,{mode:'submit',contentHtml:editor?.innerHTML||'',elapsedSeconds:Math.floor(Number(window.ipuWritingSeconds)||fallbackDuration||0),metadata:['wt1','wt2'].includes(task.type)?{submissionMethod:'ipu_editor'}:{}});
        window.ipuUpdateStudentSubmissionStatus?.(task,result.status);
        // A submitted version is final. The learner may keep working on the
        // same task, but that next version needs a fresh duration counter.
        const classId=currentStudentClassId(),studentId=currentStudentId(),key=classTaskIdFor(classId,task);
        const submission=database.submissions[studentId] ||= {};
        submission.draftDurations ||= {}; submission.writingDurations ||= {};
        submission.draftDurations[key]=0;
        submission.writingDurations[key]={elapsedSeconds:0,activeAt:Date.now()};
        window.ipuWritingSeconds=0;
        const timer=document.querySelector('#timer');if(timer)timer.innerHTML=`<i class=ic-clock></i> ${formatWritingDuration(0)}`;
        modal(`<h2>Đã nộp bản #${result.version.version_number}</h2><p>${result.status==='late'?'Bài được ghi nhận là nộp muộn. Giáo viên có thể chấm hoặc không chấm.':'Bài được ghi nhận đúng hạn.'}</p>${button('Đóng','close-modal')}`);return;
      }
      if(action==='save-video'){
        const value=document.querySelector('#youtube-link')?.value.trim()||''; if(!youtubeId(value)){document.querySelector('#video-preview').innerHTML='<p class="error">Vui lòng dán một link YouTube hợp lệ.</p>';return;}
        await persistStudentWork(task,{mode:'submit',videoUrl:value});document.querySelector('#video-preview').innerHTML=youtubePreview(value);notify('Đã nộp link video trên IPU.');return;
      }
      if(action==='save-folder-link'){
        const value=document.querySelector('#folder-link')?.value.trim()||''; try{const url=new URL(value);if(!/^https?:$/.test(url.protocol))throw new Error();}catch{notify('Vui lòng nhập link Google Drive hoặc Google Docs hợp lệ.');return;}
        await persistStudentWork(task,{mode:'submit',linkUrl:value});notify('Đã nộp link folder BTVN trên IPU.');return;
      }
      if(action==='save-document'||action==='submit-document'){
        const slideAnswer=task.taskKind==='slides'?document.querySelector('#slide-answer')?.innerHTML.trim():null;
        const result=await persistStudentWork(task,{mode:action==='submit-document'?'submit':'draft',contentHtml:slideAnswer??(document.querySelector('#document-editor')?.innerHTML.trim()||'')});
        window.ipuUpdateStudentSubmissionStatus?.(task,action==='submit-document'?result.status:undefined);
        const draftStatus=document.querySelector('[data-student-draft-status]');if(draftStatus)draftStatus.textContent=action==='submit-document'?'Bản nộp đã gửi':'Nháp đã lưu trên IPU';
        notify(action==='submit-document'?'Đã nộp bài trên IPU để Giáo viên chấm.':'Đã lưu bản nháp trên IPU.');return;
      }
      if(action==='complete-self-task'){
        if(submissionStatusFor(currentStudentId(),task,currentStudentClassId())==='submitted'){notify('Bài này đã được đánh dấu hoàn thành.');return;}
        await persistStudentWork(task,{mode:'self-complete'});render();notify('Đã đánh dấu hoàn thành trên IPU.');return;
      }
      if(action==='save-rl-score'){
        const readingRaw=document.querySelector('#rl-reading-correct')?.value.trim()||'',listeningRaw=document.querySelector('#rl-listening-correct')?.value.trim()||'';
        if(!readingRaw&&!listeningRaw){notify('Nhập điểm Reading hoặc Listening trước khi lưu.');return;}
        const reading=readingRaw?Number(readingRaw):null,listening=listeningRaw?Number(listeningRaw):null;
        if((reading!==null&&(!Number.isInteger(reading)||reading<0||reading>40))||(listening!==null&&(!Number.isInteger(listening)||listening<0||listening>40))){notify('Mỗi điểm cần là số câu đúng từ 0 đến 40.');return;}
        const classId=task.classId||state.params.classId||currentStudentClassId();
        const scores={reading,listening},complete=reading!==null&&listening!==null;
        await persistStudentWork(task,{mode:complete?'self-complete':'draft',metadata:{cambridgeScores:scores}});
        const student=database.submissions[currentStudentId()] ||= {};(student.rlScores ||= {})[classTaskIdFor(classId,task)]=scores;
        render();notify(complete?'Đã lưu đủ điểm Reading và Listening, bài đã hoàn thành.':'Đã lưu điểm tạm; nhập cả Reading và Listening để hoàn thành task.');return;
      }
    }catch(error){notify(error instanceof Error?error.message:'Không thể lưu dữ liệu trên IPU.');}
    finally{pendingStudentWorkActions.delete(actionKey);trigger.disabled=false;}
  },true);
  const richTextSelections=new WeakMap();
  let teacherFeedbackMultiSelection={editor:null,ranges:[]};
  const feedbackSelectedTexts=value=>{
    if(Array.isArray(value))return value.map(item=>String(item||'').trim()).filter(Boolean);
    const text=String(value||'').trim();if(!text)return [];
    try{const parsed=JSON.parse(text);if(Array.isArray(parsed))return parsed.map(item=>String(item||'').trim()).filter(Boolean);}catch{}
    return [text];
  };
  const feedbackAnchorsForTexts=(anchors,texts)=>{
    const groups=new Map();
    anchors.forEach((anchor,index)=>{const key=anchor.dataset.commentId||`unlinked-${index}`;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(anchor);});
    const matched=[];
    texts.forEach(text=>{
      const group=[...groups.values()].find(nodes=>nodes.map(node=>node.textContent).join('').trim()===text);
      if(group)matched.push(...group);
      else{const exact=anchors.find(node=>node.textContent.trim()===text&&!matched.includes(node));if(exact)matched.push(exact);}
    });
    return [...new Set(matched)];
  };
  const clearTeacherFeedbackMultiSelection=({keepNative=true}={})=>{
    const editor=teacherFeedbackMultiSelection.editor;
    teacherFeedbackMultiSelection={editor:null,ranges:[]};
    if(window.CSS?.highlights)window.CSS.highlights.delete('ipu-teacher-multi-selection');
    document.querySelector('.ipu-multi-selection-status')?.remove();
    if(keepNative&&editor?.isConnected)rememberRichTextSelection(editor);
  };
  const updateTeacherFeedbackMultiSelection=()=>{
    const {editor,ranges}=teacherFeedbackMultiSelection;
    if(!editor?.isConnected||!ranges.length){clearTeacherFeedbackMultiSelection({keepNative:false});return;}
    if(window.Highlight&&window.CSS?.highlights){
      try{window.CSS.highlights.set('ipu-teacher-multi-selection',new Highlight(...ranges));}catch{}
    }
    let status=editor.closest('.teacher-editor,.teacher-speaking-workspace')?.querySelector('.ipu-multi-selection-status');
    const toolbar=editor.closest('.teacher-editor,.teacher-speaking-workspace')?.querySelector('.ipu-marking-toolbar,.toolbar,.speaking-toolbar');
    if(!status&&toolbar){status=document.createElement('span');status.className='ipu-multi-selection-status';status.innerHTML='<span></span><button type="button" aria-label="Bỏ chọn nhiều vùng" title="Bỏ chọn nhiều vùng">×</button>';toolbar.append(status);}
    if(status){status.querySelector('span').textContent=ranges.length===1?'1 vùng chọn · giữ Ctrl/Cmd để thêm vùng':'nhiều vùng chọn · định dạng/comment áp dụng cho tất cả';status.querySelector('button').onclick=()=>clearTeacherFeedbackMultiSelection();}
  };
  const teacherFeedbackRangesFor=editor=>teacherFeedbackMultiSelection.editor===editor?teacherFeedbackMultiSelection.ranges.filter(range=>editor.contains(range.commonAncestorContainer)):[];
  const compareFeedbackRanges=(a,b)=>a.compareBoundaryPoints(Range.START_TO_START,b);
  const applyToTeacherFeedbackRanges=(editor,action)=>{
    const ranges=teacherFeedbackRangesFor(editor);if(!ranges.length)return false;
    const activeRange=ranges.at(-1).cloneRange(),ordered=[...ranges].sort(compareFeedbackRanges).reverse();
    for(const range of ordered){
      const selection=window.getSelection();editor.focus({preventScroll:true});selection?.removeAllRanges();selection?.addRange(range);
      action(range);
    }
    clearTeacherFeedbackMultiSelection({keepNative:false});
    if(activeRange&&editor.contains(activeRange.commonAncestorContainer)){const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(activeRange);rememberRichTextSelection(editor);}
    return true;
  };
  document.addEventListener('mouseup',event=>{
    const editor=event.target.closest?.('#teacher-essay');if(!editor)return;
    const selection=window.getSelection(),range=selection?.rangeCount?selection.getRangeAt(0):null;
    if(!range||range.collapsed||!editor.contains(range.commonAncestorContainer))return;
    if(event.ctrlKey||event.metaKey){
      if(teacherFeedbackMultiSelection.editor!==editor)teacherFeedbackMultiSelection={editor,ranges:[]};
      const text=range.toString().trim();
      if(text&&!teacherFeedbackMultiSelection.ranges.some(saved=>saved.toString().trim()===text&&saved.compareBoundaryPoints(Range.START_TO_START,range)===0&&saved.compareBoundaryPoints(Range.END_TO_END,range)===0))teacherFeedbackMultiSelection.ranges.push(range.cloneRange());
      updateTeacherFeedbackMultiSelection();
    }else if(teacherFeedbackMultiSelection.editor===editor)clearTeacherFeedbackMultiSelection();
  },true);
  document.addEventListener('keydown',event=>{
    const editor=event.target.closest?.('#teacher-essay');if(!editor||teacherFeedbackMultiSelection.editor!==editor)return;
    if(event.ctrlKey||event.metaKey){if(['z','y'].includes(event.key.toLowerCase()))return;}
    if(event.key.length===1||['Backspace','Delete','Enter'].includes(event.key))clearTeacherFeedbackMultiSelection();
  },true);
  document.addEventListener('click',event=>{
    const editor=teacherFeedbackMultiSelection.editor;if(!editor)return;
    const toolbar=editor.closest('.teacher-editor,.teacher-speaking-workspace')?.querySelector('.ipu-marking-toolbar,.toolbar,.speaking-toolbar');
    if(!editor.contains(event.target)&&!toolbar?.contains(event.target))clearTeacherFeedbackMultiSelection({keepNative:false});
  },true);
  if(!document.querySelector('#ipu-multi-selection-highlight-style')){const style=document.createElement('style');style.id='ipu-multi-selection-highlight-style';style.textContent='::highlight(ipu-teacher-multi-selection){background-color:rgba(99,102,241,.24);text-decoration:underline 2px dashed #6366f1;text-underline-offset:2px}.ipu-multi-selection-status{display:inline-flex;align-items:center;gap:7px;margin:4px 6px;padding:5px 9px;border-radius:999px;background:#eef2ff;color:#4338ca;font-family:inherit;font-size:12px;font-weight:600;line-height:1.2}.ipu-multi-selection-status button{border:0;background:transparent;color:inherit;font-size:16px;cursor:pointer}';document.head.append(style);}
  const normalizeRichTextControls=()=>{
    document.querySelectorAll('[data-author-font],[data-marking-font],[data-document-font],[data-author-size],[data-marking-size],[data-document-size]').forEach(control=>{
      const previous=control.previousElementSibling;
      const next=control.nextElementSibling;
      const label=control.closest('label');
      control.remove();
      if(previous?.matches('.ipu-toolbar-divider,.tool-divider'))previous.remove();
      else if(next?.matches('.ipu-toolbar-divider,.tool-divider'))next.remove();
      if(label&&!label.querySelector('input,select,textarea,button'))label.remove();
    });
  };
  function rememberRichTextSelection(editor){if(!editor)return;const selection=window.getSelection();if(!selection?.rangeCount)return;const range=selection.getRangeAt(0);if(editor.contains(range.commonAncestorContainer))richTextSelections.set(editor,range.cloneRange());}
  function restoreRichTextSelection(editor){if(!editor?.isConnected)return false;const range=richTextSelections.get(editor);editor.focus({preventScroll:true});if(!range||!editor.contains(range.commonAncestorContainer))return false;const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);return true;}
  function applyRichTextInlineStyle(editor,property,value){
    if(!editor||!value)return false;
    const selection=window.getSelection();
    if(!selection?.rangeCount||!editor.contains(selection.getRangeAt(0).commonAncestorContainer))restoreRichTextSelection(editor);
    const activeSelection=window.getSelection();
    if(!activeSelection?.rangeCount||!editor.contains(activeSelection.getRangeAt(0).commonAncestorContainer))return false;
    const range=activeSelection.getRangeAt(0);
    if(range.collapsed){
      notify('Hãy bôi đen đoạn chữ cần đổi font hoặc cỡ chữ trước nhé.');
      return false;
    }
    const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT),segments=[];
    while(walker.nextNode()){
      const node=walker.currentNode;
      if(!range.intersectsNode(node)||node.parentElement?.closest('[contenteditable="false"]'))continue;
      const start=node===range.startContainer?range.startOffset:0,end=node===range.endContainer?range.endOffset:node.length;
      if(end>start)segments.push({node,start,end});
    }
    if(!segments.length)return false;
    const wrappers=new Array(segments.length);
    for(let index=segments.length-1;index>=0;index--){
      const {node,start,end}=segments[index];
      const selectedText=start?node.splitText(start):node;
      if(end-start<selectedText.length)selectedText.splitText(end-start);
      const wrapper=document.createElement('span');wrapper.style[property]=value;selectedText.replaceWith(wrapper);wrapper.append(selectedText);wrappers[index]=wrapper;
    }
    const next=document.createRange();next.setStartBefore(wrappers[0]);next.setEndAfter(wrappers.at(-1));activeSelection.removeAllRanges();activeSelection.addRange(next);
    rememberRichTextSelection(editor);
    editor.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'format'}));
    return true;
  }
  function editorForRichTextTool(tool){if(!tool)return null;if(tool.matches('[data-format]'))return document.querySelector('#essay');if(tool.matches('[data-compose-format]'))return document.querySelector('#task-instructions');if(tool.matches('[data-author-font],[data-author-size],[data-author-colour],[data-author-highlight]'))return tool.closest('.author-editor')?.querySelector('.rich-author-content')||null;if(tool.closest('.feedback-template-toolbar'))return document.querySelector('#feedback-template-editor');if(tool.closest('.document-editor'))return document.querySelector('#slide-answer')||document.querySelector('#document-editor');if(tool.closest('.teacher-editor,.speaking-toolbar,.ipu-marking-toolbar'))return document.querySelector('#teacher-essay');if(tool.matches('[data-document-format],[data-document-font],[data-document-size],[data-document-colour],[data-document-highlight]'))return document.querySelector('#slide-answer')||document.querySelector('#document-editor');if(tool.matches('[data-marking-font],[data-marking-size],[data-teacher-format],[data-colour],[data-highlight]'))return document.querySelector('#teacher-essay');return null;}
  document.addEventListener('pointerdown',event=>{const tool=event.target.closest('[data-format],[data-compose-format],[data-teacher-format],[data-colour],[data-highlight],[data-document-format],[data-document-font],[data-document-size],[data-document-colour],[data-document-highlight],[data-marking-font],[data-marking-size],[data-author-font],[data-author-size],[data-author-colour],[data-author-highlight]');if(tool)rememberRichTextSelection(editorForRichTextTool(tool));},true);
  document.addEventListener('selectionchange',()=>{const active=document.activeElement?.closest?.('[contenteditable="true"]');if(active)rememberRichTextSelection(active);});
  root.addEventListener('click', event => { const format=event.target.closest('[data-format]'); const teacherFormat=event.target.closest('[data-teacher-format]'); const colour=event.target.closest('[data-colour]'); const highlight=event.target.closest('[data-highlight]'); const download=event.target.closest('[data-action="download-feedback"]'); if(format){event.stopPropagation();restoreRichTextSelection(editorForRichTextTool(format));document.execCommand(format.dataset.format,false);return;} if(teacherFormat||colour||highlight){event.stopPropagation();const tool=teacherFormat||colour||highlight;restoreRichTextSelection(editorForRichTextTool(tool));document.execCommand(teacherFormat?teacherFormat.dataset.teacherFormat:colour?'foreColor':'hiliteColor',false,teacherFormat?undefined:(colour||highlight).dataset[colour?'colour':'highlight']);return;} if(download){event.stopPropagation();const task=taskById(download.dataset.id),studentId=download.dataset.studentId||state.params.studentId||currentStudentId(),classId=download.dataset.classId||currentStudentClassId(),feedback=task?feedbackFor(studentId,task.id,classId):null;const file=new Blob([`IPU IELTS Power Up\n\nBản feedback Writing\n\nHọc viên: ${studentId}\nBài tập: ${task?.title||'—'}\nĐiểm: ${feedback?.score||'—'}\n\n${feedback?.comment||''}\n\nTiêu chí: ${(feedback?.criteria||[]).join(', ')}`],{type:'application/pdf'});const link=document.createElement('a');link.href=URL.createObjectURL(file);link.download=`IPU-feedback-writing-${studentId||'student'}.pdf`;link.click();URL.revokeObjectURL(link.href);notify('Đã chuẩn bị bản PDF feedback.');}}, true);
  root.addEventListener('click', event => {const target=event.target.closest('[data-action]');if(!target)return;const id=target.dataset.id;if(target.dataset.action==='open-task'&&taskById(id)?.exam){event.stopImmediatePropagation();state.route='exam-code';state.params={id};render();}if(target.dataset.action==='start-exam'){event.stopImmediatePropagation();const code=document.querySelector('#exam-code')?.value.trim();if(!['01','02','03'].includes(code)){notify('Vui lòng nhập mã đề 01, 02 hoặc 03.');return;}state.route='writing';state.params={id:'ws60-41',examCode:code};render();}if(target.dataset.action==='mark-task'&&taskById(id)?.type==='speaking'){event.stopImmediatePropagation();state.route='speaking-marking';state.params={id};render();}if(target.dataset.action==='nav'&&target.dataset.route==='classes'&&state.role==='teacher'){event.stopImmediatePropagation();state.route='teacher-class-grid';render();}if(target.dataset.action==='open-role-class'){event.stopImmediatePropagation();state.route='advisor-progress';render();}},true);
  root.addEventListener('click', event => {const el=event.target.closest('[data-action]');if(!el)return;const a=el.dataset.action,id=el.dataset.id;if(a==='curriculum-view'){event.stopImmediatePropagation();state.curriculumView=el.dataset.view;save();render();}if(a==='academic-add-task'){event.stopImmediatePropagation();modal(`<h2>Thêm task vào giáo án gốc</h2><label>Buổi<input id="new-task-session" type="number" min="1" max="42" value="1"/></label><label>Tên task<input id="new-task-title" placeholder="Ví dụ: Luyện Overview"/></label><label>Loại bài<select id="new-task-type"><option value="speaking">Speaking</option><option value="wt1">Writing Task 1</option><option value="wt2">Writing Task 2</option></select></label>${button('Thêm vào giáo án','save-new-task')}`)}if(a==='save-new-task'){event.stopImmediatePropagation();const session=Number(document.querySelector('#new-task-session').value),title=document.querySelector('#new-task-title').value.trim(),type=document.querySelector('#new-task-type').value;if(!title||session<1||session>42){notify('Hãy nhập đúng buổi và tên task.');return;}state.customTasks.push({id:`curriculum-${Date.now()}`,session,type,title,instructions:'Hướng dẫn mới từ Team học thuật.',status:'missing'});save();document.querySelector('#modal-root').innerHTML='';render();notify('Đã thêm task vào giáo án Write Speak 6.0.')}if(a==='edit-task'){event.stopImmediatePropagation();const task=taskById(id);modal(`<h2>Chỉnh sửa task</h2><label>Tên task<input id="edit-title" value="${escape(task.title)}"/></label><label>Hướng dẫn / đề bài<textarea id="edit-instructions">${escape(task.instructions||'')}</textarea></label><label>Link tài liệu hoặc video nguồn<input id="edit-resource" value="${escape(task.resource?.url||task.video||'')}" placeholder="https://..."/></label>${button('Lưu thay đổi','save-task-edit','primary',`data-id="${task.id}"`)}`)}if(a==='save-task-edit'){event.stopImmediatePropagation();const task=taskById(id),url=document.querySelector('#edit-resource').value.trim();state.taskEdits[task.id]={title:document.querySelector('#edit-title').value.trim()||task.title,instructions:document.querySelector('#edit-instructions').value.trim()||task.instructions,...(url?(task.type==='speaking'?{video:url}:{resource:{label:'Mở tài liệu',url}}):{})};save();document.querySelector('#modal-root').innerHTML='';render();notify('Đã lưu nội dung hiển thị cho học viên.')}if(a==='edit-exam-paper'){event.stopImmediatePropagation();const paper=examPapers[el.dataset.code];modal(`<h2>Chỉnh sửa ${paper.title}</h2><label>Tên đề<input id="exam-paper-title" value="${escape(paper.title)}"/></label><label>Đề bài<textarea id="exam-paper-prompt">${escape(paper.prompt)}</textarea></label>${button('Lưu mã đề','save-exam-paper','primary',`data-code="${el.dataset.code}"`)}`)}if(a==='save-exam-paper'){event.stopImmediatePropagation();const code=el.dataset.code;examPapers[code].title=document.querySelector('#exam-paper-title').value.trim()||examPapers[code].title;examPapers[code].prompt=document.querySelector('#exam-paper-prompt').value.trim()||examPapers[code].prompt;document.querySelector('#modal-root').innerHTML='';render();notify(`Đã lưu mã đề ${code}.`)}} ,true);
  root.addEventListener('click', event => {const el=event.target.closest('[data-action]');if(!el)return;if(el.dataset.action==='curriculum-edit'){event.stopImmediatePropagation();go('curriculum-edit');}},true);
  function taskFields(type){if(type==='speaking')return `<label>Link video câu hỏi (Google Drive / YouTube)<input id="task-video" placeholder="https://..."/></label><label>Câu hỏi hiển thị cho học viên</label><div id="task-instructions" class="rich-compose" contenteditable="true" data-placeholder="Nhập câu hỏi hoặc hướng dẫn Speaking..."></div>`;if(type==='quizlet')return `<label>Link Quizlet<input id="task-quizlet" type="url" placeholder="https://quizlet.com/..." required/></label><label>Hướng dẫn học</label><div id="task-instructions" class="rich-compose" contenteditable="true" data-placeholder="Ví dụ: Hoàn thành học phần và kiểm tra lại từ vựng."></div>`;return `<label>Ảnh đề Writing<input id="task-image" type="file" accept="image/*"/></label><label>Đề bài / hướng dẫn</label><div id="task-instructions" class="rich-compose" contenteditable="true" data-placeholder="Nhập đề bài, hướng dẫn và lưu ý cho học viên..."></div><label>Gợi ý từ giáo viên<input id="task-hints" placeholder="Gợi ý sẽ hiện ở cột bên trái của học viên"/></label>`;}
  function openSessionTaskModal(session){modal(`<h2>Thêm task · Buổi ${session}</h2><label>Loại task<select id="task-kind"><option value="speaking">Speaking</option><option value="quizlet">Học từ vựng Quizlet</option><option value="wt1">Writing Task 1</option><option value="wt2">Writing Task 2</option></select></label><label>Tên task<input id="task-title" placeholder="Ví dụ: Video Speaking Part 2"/></label><div id="task-type-fields">${taskFields('speaking')}</div><div class="modal-actions">${button('Thêm task','save-session-task','primary',`data-session="${session}"`)}</div>`);const modalRoot=document.querySelector('#modal-root');modalRoot.onchange=e=>{if(e.target.id==='task-kind')document.querySelector('#task-type-fields').innerHTML=taskFields(e.target.value)};modalRoot.onclick=async e=>{const el=e.target.closest('[data-action]');if(!el)return;if(el.dataset.action==='close-modal'&&(e.target===el||el.classList.contains('modal-close'))){modalRoot.innerHTML='';return;}if(el.dataset.action!=='save-session-task')return;const type=document.querySelector('#task-kind').value,title=document.querySelector('#task-title').value.trim(),instructions=document.querySelector('#task-instructions')?.innerText.trim()||'';if(!title){notify('Hãy nhập tên task.');return;}if(type==='quizlet'&&!document.querySelector('#task-quizlet').value.trim()){notify('Quizlet cần có link tương ứng.');return;}const image=document.querySelector('#task-image')?.files?.[0];const imageData=image?await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(image)}):'';state.customTasks.push({id:`curriculum-${Date.now()}`,session:Number(el.dataset.session),type,title,instructions:instructions||'Hướng dẫn từ Team học thuật.',hints:document.querySelector('#task-hints')?.value.trim()||'',video:document.querySelector('#task-video')?.value.trim()||'',resource:type==='quizlet'?{label:'Mở Quizlet',url:document.querySelector('#task-quizlet').value.trim()}:undefined,promptImage:imageData,status:'missing'});save();modalRoot.innerHTML='';render();notify(`Đã thêm ${skill[type].label} vào Buổi ${el.dataset.session}.`);};}
  function openClassCurriculumTaskModal(session,classId){modal(`<h2>Thêm task · Buổi ${session}</h2><p class="muted">Task này chỉ được giao cho lớp đang chọn.</p><label>Loại task<select id="class-task-kind"><option value="speaking">Speaking</option><option value="quizlet">Học từ vựng Quizlet</option><option value="wt1">Writing Task 1</option><option value="wt2">Writing Task 2</option></select></label><label>Tên task<input id="class-task-title" placeholder="Ví dụ: Video Speaking Part 2"/></label><div id="class-task-type-fields">${taskFields('speaking')}</div><div class="modal-actions">${button('Thêm task','save-class-curriculum-task','primary',`data-session="${session}" data-class-id="${classId}"`)}</div>`);const modalRoot=document.querySelector('#modal-root');modalRoot.onchange=e=>{if(e.target.id==='class-task-kind')document.querySelector('#class-task-type-fields').innerHTML=taskFields(e.target.value)};modalRoot.onclick=async e=>{const trigger=e.target.closest('[data-action]');if(!trigger)return;if(trigger.dataset.action==='close-modal'&&(e.target===trigger||trigger.classList.contains('modal-close'))){modalRoot.innerHTML='';return;}if(trigger.dataset.action!=='save-class-curriculum-task')return;const type=document.querySelector('#class-task-kind').value,title=document.querySelector('#class-task-title').value.trim(),instructions=document.querySelector('#task-instructions')?.innerText.trim()||'';if(!title){notify('Hãy nhập tên task.');return;}if(type==='quizlet'&&!document.querySelector('#task-quizlet').value.trim()){notify('Quizlet cần có link tương ứng.');return;}const image=document.querySelector('#task-image')?.files?.[0];const imageData=image?await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(image)}):'';classCurriculum(trigger.dataset.classId).addedTasks.push({id:`class-${trigger.dataset.classId}-${Date.now()}`,session:Number(trigger.dataset.session),type,title,instructions:instructions||'Hướng dẫn riêng của Giáo viên.',hints:document.querySelector('#task-hints')?.value.trim()||'',video:document.querySelector('#task-video')?.value.trim()||'',resource:type==='quizlet'?{label:'Mở Quizlet',url:document.querySelector('#task-quizlet').value.trim()}:undefined,promptImage:imageData,status:'missing',source:'teacher_extra'});save();modalRoot.innerHTML='';render();notify(`Đã thêm task riêng cho lớp vào Buổi ${trigger.dataset.session}.`);};}
  root.addEventListener('click',event=>{const trigger=event.target.closest('[data-action]');if(!trigger)return;const action=trigger.dataset.action,classId=trigger.dataset.classId||state.params.classId||'class-ws-k12',taskId=trigger.dataset.id;if(action==='open-class-curriculum'){event.stopImmediatePropagation();go('teacher-class-curriculum',{classId});return;}if(action==='add-class-curriculum-task'){event.stopImmediatePropagation();openClassCurriculumTaskModal(Number(trigger.dataset.session),classId);return;}if(action==='edit-class-curriculum-task'){event.stopImmediatePropagation();const task=classCurriculumTasks(classId).find(item=>item.id===taskId);if(!task)return;modal(`<h2>Chỉnh sửa task của lớp</h2><label>Tên task<input id="class-edit-title" value="${escape(task.title)}"/></label><label>Hướng dẫn / đề bài<textarea id="class-edit-instructions">${escape(task.instructions||'')}</textarea></label><label>Link tài liệu hoặc video nguồn<input id="class-edit-resource" value="${escape(task.resource?.url||task.video||'')}" placeholder="https://..."/></label>${button('Lưu thay đổi','save-class-curriculum-edit','primary',`data-id="${taskId}" data-class-id="${classId}"`)}`);return;}if(action==='save-class-curriculum-edit'){event.stopImmediatePropagation();const task=classCurriculumTasks(classId).find(item=>item.id===taskId),url=document.querySelector('#class-edit-resource').value.trim(),copy=classCurriculum(classId);copy.taskEdits[taskId]={title:document.querySelector('#class-edit-title').value.trim()||task.title,instructions:document.querySelector('#class-edit-instructions').value.trim()||task.instructions,...(url?(task.type==='speaking'?{video:url}:{resource:{label:'Mở tài liệu',url}}):{})};save();document.querySelector('#modal-root').innerHTML='';render();notify('Đã lưu giáo án riêng của lớp.');return;}if(action==='delete-class-curriculum-task'){event.stopImmediatePropagation();const task=classCurriculumTasks(classId).find(item=>item.id===taskId);if(!task)return;modal(`<h2>Xóa task khỏi lớp?</h2><p><b>${escape(task.title)}</b> sẽ chỉ bị xóa khỏi giáo án của lớp này.</p><div class="modal-actions">${button('Giữ lại','close-modal','outline')}${button('Xóa task','confirm-delete-class-curriculum-task','primary',`data-id="${taskId}" data-class-id="${classId}"`)}</div>`);return;}if(action==='confirm-delete-class-curriculum-task'){event.stopImmediatePropagation();const copy=classCurriculum(classId),isAdded=copy.addedTasks.some(task=>task.id===taskId);if(isAdded)copy.addedTasks=copy.addedTasks.filter(task=>task.id!==taskId);else copy.hiddenTaskIds=[...new Set([...copy.hiddenTaskIds,taskId])];delete copy.taskEdits[taskId];save();document.querySelector('#modal-root').innerHTML='';render();notify('Đã xóa task khỏi giáo án riêng của lớp.');}},true);
  root.addEventListener('click', event => {const el=event.target.closest('[data-action]');if(!el||el.dataset.action!=='add-session-task')return;event.stopImmediatePropagation();openSessionTaskModal(Number(el.dataset.session));},true);
  function writing(task){const classId=currentStudentClassId(),studentId=currentStudentId(),key=classTaskIdFor(classId,task),text=database.submissions?.[studentId]?.drafts?.[key]||database.submissions?.[studentId]?.drafts?.[task.id]||state.drafts[key]||state.drafts[task.id]||'',paper=task.exam?examPapers[state.params.examCode]||examPapers['01']:null,prompt=paper?.prompt||task.instructions,minimumWords=task.minWords??skill[task.type]?.min??0,visual=task.promptImage?`<button class="prompt-image uploaded" data-action="zoom-prompt" aria-label="Phóng to đề bài"><img src="${task.promptImage}" alt="Ảnh đề Writing"/></button>`:`<button class="prompt-image" data-action="zoom-prompt" aria-label="Phóng to đề bài"><span>${paper?'WRITING EXAM':'WRITING'}</span><i></i><i></i><i></i><i></i><small>Bấm để phóng to</small></button>`;return `<div class="heading task-title"><div><p class="eyebrow">BUỔI ${task.session} / ${(skill[task.type]?.label||'Writing').toUpperCase()}</p><h1>${paper?.title||task.title}</h1><p>Hạn nộp: ${date(dueFor(task,classId))}</p></div><span class="timer" id="timer"><i class=ic-clock></i> 00:00</span></div><div class="work-grid"><aside class="prompt"><b>Đề bài</b>${visual}<p>${escape(prompt)}</p><hr><h3>Gợi ý từ giáo viên</h3><p>${escape(task.hints||'Đọc kỹ yêu cầu và lập dàn ý trước khi viết.')}</p></aside><section class="editor"><div class="toolbar"><button data-format="bold"><b>B</b></button><button data-format="italic"><i>I</i></button><button data-format="underline"><u>U</u></button><button data-format="insertUnorderedList">• Danh sách</button><button data-format="undo"><i class=ic-undo></i></button><button data-format="redo"><i class=ic-redo></i></button><span>Bài viết của bạn</span></div><div contenteditable="true" id="essay" class="essay" lang="en" spellcheck="true" data-placeholder="Bắt đầu bài viết của bạn tại đây...">${text}</div><footer><span id="saved">● Đã tự lưu</span><div><b id="word-count">0 / tối thiểu ${minimumWords} từ</b><small id="word-hint"></small></div>${button('Lưu ngay','save-draft','outline',`data-id="${task.id}"`)}${button('Nộp bài','submit-writing','primary',`data-id="${task.id}"`)}</footer></section></div>`;}
  function taskFields(type){const editor=placeholder=>`<div class="compose-toolbar"><button type="button" data-compose-format="bold"><b>B</b></button><button type="button" data-compose-format="italic"><i>I</i></button><button type="button" data-compose-format="underline"><u>U</u></button><button type="button" data-compose-format="insertUnorderedList">• List</button></div><div id="task-instructions" class="rich-compose" contenteditable="true" data-placeholder="${placeholder}"></div>`;if(type==='speaking')return `<label>Link video câu hỏi (Google Drive / YouTube)<input id="task-video" placeholder="https://..."/></label><label>Câu hỏi hiển thị cho học viên</label>${editor('Nhập câu hỏi hoặc hướng dẫn Speaking...')}`;if(type==='quizlet')return `<label>Link Quizlet<input id="task-quizlet" type="url" placeholder="https://quizlet.com/..." required/></label><label>Hướng dẫn học</label>${editor('Ví dụ: Hoàn thành học phần và kiểm tra lại từ vựng.')}`;return `<label>Ảnh đề Writing<input id="task-image" type="file" accept="image/*"/></label><label>Đề bài / hướng dẫn</label>${editor('Nhập đề bài, hướng dẫn và lưu ý cho học viên...')}<label>Gợi ý từ giáo viên<input id="task-hints" placeholder="Gợi ý sẽ hiện ở cột bên trái của học viên"/></label>`;}
  document.addEventListener('click', event=>{const button=event.target.closest('[data-compose-format]');if(!button)return;event.preventDefault();restoreRichTextSelection(editorForRichTextTool(button));document.execCommand(button.dataset.composeFormat,false);});
  root.addEventListener('click', event=>{const button=event.target.closest('[data-action="open-task"]'),task=button&&taskById(button.dataset.id);if(!task||task.type!=='quizlet')return;event.stopImmediatePropagation();window.open(task.resource?.url,'_blank','noopener');notify('Đang mở Quizlet trong tab mới.');},true);
  // Submission versions are recorded by the shared submit handler above. Keep
  // this listener intentionally empty so a click can never create two versions.
  root.addEventListener('click', event=>{if(event.target.closest('[data-action="submit-writing"]'))return;},true);
  document.addEventListener('click', event=>{const button=event.target.closest('[data-action="open-role-class"]');if(!button||state.role!=='teacher')return;event.stopImmediatePropagation();go('classes');},true);
  function commitmentToggle(task){const eligible=task.source!=='teacher_extra',checked=eligible&&task.commitmentEligible!==false,label=eligible?'Tính cam kết':'Không tính cam kết',marking=Boolean(task.requiresTeacherMarking);return `<label class="commitment-control ${eligible?'':'is-locked'}" title="${eligible?'Bật để tính task này vào cam kết học tập.':'Bài Giáo viên giao thêm không tính vào cam kết học tập.'}"><span>${label}</span><span class="commitment-switch"><input type="checkbox" data-commitment-task="${task.id}" ${checked?'checked':''} ${eligible?'':'disabled'} aria-label="${label}: ${task.title}"><span class="commitment-track" aria-hidden="true"></span></span></label><label class="commitment-control teacher-marking-control" title="Bật để task này xuất hiện trong luồng Chấm bài của Giáo viên."><span>GV chấm</span><span class="commitment-switch"><input type="checkbox" data-teacher-marking-task="${task.id}" ${marking?'checked':''} aria-label="Giáo viên chấm: ${task.title}"><span class="commitment-track" aria-hidden="true"></span></span></label>`;}
  root.addEventListener('click',event=>{const trigger=event.target.closest('[data-action]');if(!trigger||!['delete-task','confirm-delete-task'].includes(trigger.dataset.action))return;event.stopImmediatePropagation();const taskId=trigger.dataset.id;if(trigger.dataset.action==='delete-task'){const task=taskById(taskId);if(!task)return;modal(`<h2>Xóa task?</h2><p>Task <b>${escape(task.title)}</b> sẽ không còn hiển thị cho học viên trong giáo án này.</p><p class="muted">Bạn có thể khôi phục từ dữ liệu nguồn khi triển khai hệ thống chính thức.</p><div class="modal-actions">${button('Giữ lại','close-modal','outline')}${button('Xóa task','confirm-delete-task','primary',`data-id="${taskId}"`)}</div>`);return;}const isMasterTask=(currentCurriculum()?.tasks||[]).some(task=>task.id===taskId);if(isMasterTask)state.hiddenTaskIds=[...new Set([...state.hiddenTaskIds,taskId])];else state.customTasks=state.customTasks.filter(task=>task.id!==taskId);delete state.taskEdits[taskId];save();document.querySelector('#modal-root').innerHTML='';render();notify('Đã xóa task khỏi giáo án.');},true);
  function dashboard(){const urgent=taskById('wt1-city')||tasks().find(task=>task.type==='wt1')||tasks()[0],feedback=feedbackFor('HV-001','wt2-tech')||{score:'—',criteria:[]};return `${welcome()}<section><h2>Tiến độ của bạn</h2><div class="three">${[['wt1',12,20],['wt2',8,15],['speaking',6,10]].map(([type,done,total])=>`<article class="progress-card"><div>${badge(type)}<strong>${done} / ${total} bài</strong></div><div class="progress"><i class="${skill[type].color}" style="width:${done/total*100}%"></i></div></article>`).join('')}</div></section><div class="two"><article class="card priority"><span class="eyebrow">VIỆC QUAN TRỌNG NHẤT HÔM NAY</span>${badge(urgent.type)}<h3>${urgent.title}</h3><p>Hạn nộp: <b>${date(dueFor(urgent))}</b></p>${button(urgent.type==='quizlet'?'Mở Quizlet':'Làm bài ngay','open-task','primary',`data-id="${urgent.id}"`)}</article><article class="card feedback"><span class="eyebrow">GIÁO VIÊN VỪA NHẮN BẠN</span><h3><b class="score">${feedback.score}</b> Writing Task 2</h3><p>${feedback.comment||'Chưa có feedback mới.'}</p><div>${feedback.criteria.map(item=>`<span class="chip">${item}</span>`).join('')}</div>${button('Xem toàn bộ nhận xét','open-result','outline')}</article></div>`;}
  function speaking(task){const classId=currentStudentClassId(),studentId=currentStudentId(),key=classTaskIdFor(classId,task),saved=database.submissions?.[studentId]?.videos?.[key]||database.submissions?.[studentId]?.videos?.[task.id]||state.videos[key]||state.videos[task.id];return `<div class="heading"><div><p class="eyebrow">BUỔI ${task.session} / SPEAKING</p><h1>${task.title}</h1><p>Hạn nộp: ${date(dueFor(task,classId))}</p></div></div><section class="speaking"><div class="source-video">${taskSourceVideoEmbed(task.video,'Video câu hỏi')}</div><h2>Nộp link video YouTube</h2><p>Đăng video ở chế độ <b>Unlisted</b>, sau đó dán link tại đây để giáo viên có thể xem trực tiếp.</p><div class="link-form"><input id="youtube-link" value="${escape(saved||'')}" placeholder="https://www.youtube.com/watch?v=..." />${button('Kiểm tra & lưu link','save-video')}</div><div id="video-preview">${saved?youtubePreview(saved):''}</div></section>`;}
  document.addEventListener('click', event=>{const button=event.target.closest('[data-action]');if(!button)return;const action=button.dataset.action,id=button.dataset.id;if(action==='back'){event.stopImmediatePropagation();goBack();return;}if(action==='open-task'&&taskById(id)?.exam){event.stopImmediatePropagation();go('exam-code',{id});return;}if(action==='start-exam'){event.stopImmediatePropagation();const code=document.querySelector('#exam-code')?.value.trim(),taskId=state.params.id||'ws-41-89',expected=database.examAssignments?.[`HV-001:${defaultClassId}:${taskId}`];if(!expected||code!==expected){notify('Mã đề không đúng với đề đã được Team học thuật phân cho bạn.');return;}go('writing',{id:taskId,examCode:code});return;}if(action==='mark-task'&&taskById(id)?.type==='speaking'){event.stopImmediatePropagation();go('speaking-marking',{id});return;}if(action==='nav'&&button.dataset.route==='classes'&&state.role==='teacher'){event.stopImmediatePropagation();go('teacher-class-grid');return;}if(action==='open-role-class'&&state.role!=='teacher'){event.stopImmediatePropagation();go(state.role==='academic'?'class-detail':'advisor-progress');}},true);
  teacherModule?.installFeedbackComposer(sharedScope);
  const applyProfileChanges = (full=false) => {roster.forEach(student=>{const profile=studentProfile(student.id),category=document.querySelector(`[data-category="${student.id}"]`),exam=document.querySelector(`[data-exam="${student.id}"]`),commitment=document.querySelector(`[data-commitment="${student.id}"]`),note=document.querySelector(`[data-note="${student.id}"]`),status=document.querySelector(`[data-student-status="${student.id}"]`);if(category&&full)setEnrollmentCategory(student.id,category.value);if(exam&&exam.value!==profile.plannedExam){profile.plannedExam=exam.value;profile.plannedExamUpdatedBy=current().label;}if(commitment&&full)profile.commitmentText=commitment.value.trim();if(note&&full)profile.note=note.value.trim();if(status&&full)profile.status=status.value;});save();render();notify(full?'Đã lưu hồ sơ, nội dung cam kết, dự tính thi và ghi chú nội bộ.':'Đã lưu dự tính thi.');};
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action]');if(!trigger)return;const action=trigger.dataset.action;if(!['request-save-student-profiles','request-save-exam-plans','confirm-profile-save'].includes(action))return;event.stopImmediatePropagation();if(action==='confirm-profile-save'){const full=state.pendingProfileSave==='full';state.pendingProfileSave='';document.querySelector('#modal-root').innerHTML='';applyProfileChanges(full);return;}const full=action==='request-save-student-profiles',changed=roster.filter(student=>{const input=document.querySelector(`[data-exam="${student.id}"]`);return input&&input.value!==studentProfile(student.id).plannedExam;});const other=changed.find(student=>{const source=studentProfile(student.id).plannedExamUpdatedBy;return source&&source!==current().label;});if(other){state.pendingProfileSave=full?'full':'exam';modal(`<h2>Xác nhận cập nhật dự tính thi</h2><p><b>${other.name}</b> đã được ${studentProfile(other.id).plannedExamUpdatedBy} cập nhật dự tính thi. Bạn đã confirm với ${studentProfile(other.id).plannedExamUpdatedBy==='Giáo viên'?'giáo viên':'tư vấn'} chưa?</p>${button('Đã confirm, lưu thay đổi','confirm-profile-save')}${button('Quay lại kiểm tra','close-modal','outline')}`);return;}applyProfileChanges(full);},true);
  document.addEventListener('click',event=>{const button=event.target.closest('[data-action]');if(!button)return;const action=button.dataset.action;if(action==='open-score-class'){event.stopImmediatePropagation();go('scores',{classId:button.dataset.classId||'class-ws-k12'});return;}if(action==='save-scores'){event.stopImmediatePropagation();document.querySelectorAll('[data-score]').forEach(input=>{const [studentId,key]=input.dataset.score.split(':');database.assessments[studentId][key]=input.value===''?null:Number(input.value);});save();render();notify(state.role==='advisor'?'Đã lưu điểm thi thật. Overall 4 kỹ năng đã được tính lại.':'Đã lưu bảng điểm. Overall Writing và Overall thi thật đã được tính lại.');return;}if(action==='save-student-profiles'){event.stopImmediatePropagation();roster.forEach(student=>{const profile=studentProfile(student.id),category=document.querySelector(`[data-category="${student.id}"]`),exam=document.querySelector(`[data-exam="${student.id}"]`),commitment=document.querySelector(`[data-commitment="${student.id}"]`),note=document.querySelector(`[data-note="${student.id}"]`),status=document.querySelector(`[data-student-status="${student.id}"]`);if(category)setEnrollmentCategory(student.id,category.value);if(exam)profile.plannedExam=exam.value;if(commitment)profile.commitmentText=commitment.value.trim();if(note)profile.note=note.value.trim();if(status)profile.status=status.value;});save();render();notify('Đã lưu thông tin học viên, nội dung cam kết và ghi chú nội bộ.');return;}},true);
  function initCertificate(){const canvas=document.querySelector('#certificate-canvas'),page2=document.querySelector('#certificate-canvas-page2'),name=document.querySelector('#certificate-name'),completionDate=document.querySelector('#certificate-completion-date'),nameSize=document.querySelector('#certificate-name-size'),nameSizeValue=document.querySelector('#certificate-name-size-value');if(!canvas||!page2||!name||!completionDate||!nameSize||!certificateTools.drawCertificate)return;const update=()=>{const certificate=database.certificates['HV-001']||={};certificate.name=name.value;certificate.completionDate=completionDate.value;certificate.nameSize=Number(nameSize.value);if(nameSizeValue)nameSizeValue.textContent=nameSize.value;save();const details={name:certificate.name.trim(),completionDate:certificate.completionDate,nameSize:certificate.nameSize};Promise.all([certificateTools.drawCertificate(canvas,details,1),certificateTools.drawCertificate(page2,details,2)]).catch(()=>notify('Không thể tải phần xem trước chứng chỉ.'));};update();name.oninput=update;completionDate.oninput=update;nameSize.oninput=update;}
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action="open-advisor-student-progress"]');if(!trigger)return;event.preventDefault();event.stopImmediatePropagation();state.advisorProgressStudentId=trigger.dataset.studentId;go('class-progress',{classId:trigger.dataset.classId||defaultClassId,studentId:trigger.dataset.studentId});},true);
  document.addEventListener('click',async event=>{const target=event.target.closest('[data-action]');if(!target)return;const action=target.dataset.action,id=target.dataset.id;if(action==='open-class-info'){event.stopImmediatePropagation();go('class-info');return;}if(action==='open-class-progress'){event.stopImmediatePropagation();go('class-progress');return;}if(action==='open-feedback'){event.stopImmediatePropagation();const task=taskById(id),feedback=feedbackFor('HV-001',id);modal(`<h2>${task.title}</h2><p><b>Điểm ${feedback?.score||'—'}</b> · Đã chấm bởi Cô Lan</p><p>${feedback?.comment||'Giáo viên đã hoàn tất nhận xét.'}</p><div>${(feedback?.criteria||[]).map(item=>`<span class="chip">${item}</span>`).join('')}</div>${task.type==='speaking'?'<p class="muted">Bạn có thể nghe audio feedback và tải xuống từ danh sách bài đã chấm.</p>':'<p class="muted">Bản PDF tải xuống bao gồm phần Giáo viên chỉnh sửa và comments.</p>'}`);return;}if(action==='download-speaking-text'||action==='download-speaking-audio'){event.stopImmediatePropagation();const task=taskById(id),feedback=feedbackFor('HV-001',id),audio=action==='download-speaking-audio';if(audio){if(!feedback?.audioUrl){notify('Bài này chưa có audio feedback được lưu.');return;}try{const response=await fetch(feedback.audioUrl);if(!response.ok)throw new Error();const file=await response.blob(),link=document.createElement('a');link.href=URL.createObjectURL(file);link.download=`IPU-speaking-feedback-${id}.webm`;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);notify('Đã tải audio feedback.');}catch{notify('Không thể tải audio feedback. Vui lòng thử lại.');}return;}const file=new Blob([`IPU IELTS Power Up\n\nFeedback Speaking\n\n${task?.title||'—'}\n\n${feedback?.comment||''}`],{type:'text/plain;charset=utf-8'}),link=document.createElement('a');link.href=URL.createObjectURL(file);link.download='IPU-speaking-feedback.txt';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);notify('Đã tải nhận xét Speaking.');return;}},true);
  document.addEventListener('click',async event=>{const button=event.target.closest('[data-action="download-certificate"]');if(!button)return;event.stopImmediatePropagation();const name=document.querySelector('#certificate-name')?.value.trim(),completionDate=document.querySelector('#certificate-completion-date')?.value,nameSize=Number(document.querySelector('#certificate-name-size')?.value||74);if(!name||!completionDate){notify('Hãy nhập họ tên và ngày kết khoá trước khi tải chứng chỉ.');(!name?document.querySelector('#certificate-name'):document.querySelector('#certificate-completion-date'))?.focus();return;}const studentId=currentStudentId(),curriculumId=database.classes.find(item=>item.id===currentStudentClassId())?.curriculumId||currentCurriculum()?.id||'write-speak-60';try{if(state.authenticated&&database.liveMode&&authBridge?.enabled){const saved=await authBridge.saveCertificatePreference({studentId,curriculumId,displayedName:name,completionDate,nameSize});database.certificatePreferences ||= {};database.certificatePreferences[`${studentId}:${curriculumId}`]={name:saved.displayed_name,completionDate:saved.completion_date||'',nameSize:Number(saved.name_size)};}else{database.certificates[studentId]={...(database.certificates[studentId]||{}),name,completionDate,nameSize};save();}await certificateTools.downloadCertificate?.({name,completionDate,nameSize});notify('Đã tạo chứng chỉ PDF. File đang được tải xuống.');}catch(error){notify(error instanceof Error?error.message:'Không thể tạo file chứng chỉ. Vui lòng thử lại.');}},true);
  // Certificate text is learner data. Keep the preview responsive, then write
  // the chosen name/date/size to Supabase without storing it as a demo draft.
  initCertificate=function(){
    const canvas=document.querySelector('#certificate-canvas'),page2=document.querySelector('#certificate-canvas-page2'),name=document.querySelector('#certificate-name'),completionDate=document.querySelector('#certificate-completion-date'),nameSize=document.querySelector('#certificate-name-size'),nameSizeValue=document.querySelector('#certificate-name-size-value');
    if(!canvas||!page2||!name||!completionDate||!nameSize||!certificateTools.drawCertificate)return;
    const classRecord=database.classes.find(item=>item.id===currentStudentClassId()),curriculumId=classRecord?.curriculumId||currentCurriculum()?.id;
    const studentId=currentStudentId();
    const stored=database.certificatePreferences?.[`${studentId}:${curriculumId}`];
    if(stored){name.value=stored.name||name.value;completionDate.value=stored.completionDate||completionDate.value;nameSize.value=stored.nameSize||nameSize.value;}
    let timer;
    const update=()=>{
      const details={name:name.value.trim(),completionDate:completionDate.value,nameSize:Number(nameSize.value)};
      if(nameSizeValue)nameSizeValue.textContent=String(details.nameSize);
      Promise.all([certificateTools.drawCertificate(canvas,details,1),certificateTools.drawCertificate(page2,details,2)]).catch(()=>notify('Không thể tải phần xem trước chứng chỉ.'));
      clearTimeout(timer);timer=setTimeout(async()=>{
        if(!state.authenticated||!authBridge?.enabled||state.role!=='student'||!curriculumId)return;
        try{const saved=await authBridge.saveCertificatePreference({studentId,curriculumId,displayedName:details.name,completionDate:details.completionDate,nameSize:details.nameSize});database.certificatePreferences ||= {};database.certificatePreferences[`${studentId}:${curriculumId}`]={name:saved.displayed_name,completionDate:saved.completion_date||'',nameSize:Number(saved.name_size)};}catch(error){notify(error instanceof Error?error.message:'Không thể lưu thông tin chứng chỉ.');}
      },500);
    };
    update();name.oninput=update;completionDate.oninput=update;nameSize.oninput=update;
  };
  root.addEventListener('click',event=>{
    const button=event.target.closest('[data-action="download-certificate"]');if(!button)return;
    event.preventDefault();event.stopImmediatePropagation();
    const name=document.querySelector('#certificate-name')?.value.trim(),completionDate=document.querySelector('#certificate-completion-date')?.value,nameSize=Number(document.querySelector('#certificate-name-size')?.value||74);
    if(!name||!completionDate){notify('Hãy nhập họ tên và ngày kết khoá trước khi tải chứng chỉ.');return;}
    certificateTools.downloadCertificate?.({name,completionDate,nameSize}).then(()=>notify('Đã tạo chứng chỉ PDF. File đang được tải xuống.')).catch(()=>notify('Không thể tạo file chứng chỉ. Vui lòng thử lại.'));
  },true);
  function curriculumEdit(...args){return academicModule.curriculumEdit(...args);}
  academicModule?.installCurriculumDuplicate(sharedScope);
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action="confirm-delete-class-curriculum-task"]');if(!trigger)return;event.stopImmediatePropagation();const classId=trigger.dataset.classId||state.params.classId||'class-ws-k12',taskId=trigger.dataset.id,copy=classCurriculum(classId),isAdded=copy.addedTasks.some(task=>task.id===taskId);if(isAdded)copy.addedTasks=copy.addedTasks.filter(task=>task.id!==taskId);else if(database.classTasks.some(task=>task.id===taskId)){state.customTasks=state.customTasks.filter(task=>task.id!==taskId);database.classTasks=state.customTasks;}else copy.hiddenTaskIds=[...new Set([...copy.hiddenTaskIds,taskId])];delete copy.taskEdits[taskId];save();document.querySelector('#modal-root').innerHTML='';render();notify('Đã xóa task khỏi giáo án riêng của lớp.');},true);
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action="open-class-submission"]');if(!trigger)return;event.stopImmediatePropagation();const task=taskById(trigger.dataset.id);if(!task)return;go(task.type==='speaking'?'speaking-marking':'marking',{id:task.id,studentId:trigger.dataset.studentId,classId:trigger.dataset.classId||defaultClassId});},true);
  if(authBridge?.publishFeedback){const publishFeedback=authBridge.publishFeedback.bind(authBridge);authBridge.publishFeedback=async options=>{await window.ipuCommitFeedbackDraft?.();const result=await publishFeedback(options);if(result?.version?.id)delete database.feedbackDrafts[`${state.accountId}:${result.version.id}`];return result;};}
  teacherModule?.installFeedbackPublish(sharedScope);
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action]');if(!trigger)return;if(trigger.dataset.action==='edit-student-note'){event.stopImmediatePropagation();const student=roster.find(item=>item.id===trigger.dataset.studentId),profile=studentProfile(student.id);modal(`<h2>Thông tin đáng chú ý · ${student.name}</h2><p class="muted">Ghi chú nội bộ này sẽ hiện khi Giáo viên, Team Aca hoặc Tư vấn rê chuột lên tên học viên.</p><label>Ghi chú<textarea id="student-note-editor" placeholder="Nhập thông tin cần lưu ý">${escape(profile.note||'')}</textarea></label><div class="modal-actions">${button('Lưu ghi chú','save-student-note','primary',`data-student-id="${student.id}"`)}${button('Hủy','close-modal','outline')}</div>`);return;}if(trigger.dataset.action==='save-student-note'){event.stopImmediatePropagation();const profile=studentProfile(trigger.dataset.studentId);profile.note=document.querySelector('#student-note-editor')?.value.trim()||'';save();document.querySelector('#modal-root').innerHTML='';render();notify('Đã lưu thông tin đáng chú ý.');}},true);
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action]');if(!trigger)return;const action=trigger.dataset.action;if(!['open-student-profile','save-student-profile'].includes(action))return;event.stopImmediatePropagation();const student=roster.find(item=>item.id===trigger.dataset.studentId);if(!student)return;const profile=studentProfile(student.id),canEdit=state.role==='advisor',category=enrollmentCategory(student.id),readOnly=canEdit?'':'readonly',disabled=canEdit?'':'disabled';if(action==='open-student-profile'){modal(`<section class="student-profile-modal"><p class="eyebrow">HỒ SƠ HỌC VIÊN ${canEdit?'· CÓ THỂ CHỈNH SỬA':'· CHỈ XEM'}</p><h2>${student.name}</h2><p class="muted">Mã học viên: <b>${student.id}</b> · Thông tin dùng chung cho lớp, Giáo viên và Team học thuật.</p><div class="student-profile-grid"><label>Email<input id="profile-email" value="${escape(profile.email||'')}" ${readOnly}/></label><label>Số điện thoại<input id="profile-phone" value="${escape(profile.phone||'')}" ${readOnly}/></label><label>Category<select id="profile-category" ${disabled}><option value="single_course" ${category==='single_course'?'selected':''}>Khoá lẻ</option><option value="learning_path" ${category==='learning_path'?'selected':''}>Theo lộ trình</option></select></label><label>Trạng thái<select id="profile-status" ${disabled}><option ${profile.status==='Đang học'?'selected':''}>Đang học</option><option ${profile.status==='Bảo lưu'?'selected':''}>Bảo lưu</option><option ${profile.status==='Hoàn thành'?'selected':''}>Hoàn thành</option></select></label><label>Thi dự tính<input id="profile-exam" type="date" value="${profile.plannedExam||''}" ${readOnly}/>${profile.plannedExamUpdatedBy?`<small class="exam-source">Cập nhật bởi ${profile.plannedExamUpdatedBy}</small>`:''}</label><label class="profile-wide">Nội dung cam kết<textarea id="profile-commitment" placeholder="Ví dụ: Cam kết đạt IELTS 5.0 khi kết thúc khóa" ${readOnly}>${escape(profile.commitmentText||'')}</textarea></label><label class="profile-wide">Thông tin đáng chú ý<textarea id="profile-note" placeholder="Ghi chú nội bộ cho Giáo viên và Team Aca" ${readOnly}>${escape(profile.note||'')}</textarea></label></div><div class="modal-actions">${canEdit?button('Lưu hồ sơ','save-student-profile','primary',`data-student-id="${student.id}"`):''}${button(canEdit?'Hủy':'Đóng','close-modal','outline')}</div></section>`);return;}profile.email=document.querySelector('#profile-email')?.value.trim()||profile.email;profile.phone=document.querySelector('#profile-phone')?.value.trim()||profile.phone;profile.status=document.querySelector('#profile-status')?.value||profile.status;const exam=document.querySelector('#profile-exam')?.value||'';if(exam!==profile.plannedExam){profile.plannedExam=exam;profile.plannedExamUpdatedBy=current().label;}profile.commitmentText=document.querySelector('#profile-commitment')?.value.trim()||'';profile.note=document.querySelector('#profile-note')?.value.trim()||'';setEnrollmentCategory(student.id,document.querySelector('#profile-category')?.value||category);save();document.querySelector('#modal-root').innerHTML='';render();notify(`Đã lưu hồ sơ của ${student.name}.`);},true);
  const persistClassHoliday = (classId,day) => {const record=database.classes.find(item=>item.id===classId);record.calendar ||= {holidays:[],teacherLeave:[]};record.calendar.holidays ||= [];if(!record.calendar.holidays.includes(day))record.calendar.holidays.push(day);database.classHolidayEntries.push({id:`advisor-holiday-${Date.now()}`,classId,day,updatedBy:'advisor',updatedAt:new Date().toISOString()});save();render();notify(`Đã thêm ngày nghỉ cho ${record.name}. Lịch và deadline của lớp đã tự dồn.`);};
  const persistTeacherLeave = (start,end,note) => {const classIds=[defaultClassId];classIds.forEach(classId=>{const record=database.classes.find(item=>item.id===classId);record.calendar ||= {holidays:[],teacherLeave:[]};record.calendar.teacherLeave ||= [];daysInRange(start,end).forEach(day=>{if(!record.calendar.teacherLeave.includes(day))record.calendar.teacherLeave.push(day);});});database.teacherLeaveEntries.push({id:`teacher-leave-${Date.now()}`,teacherId:'user-teacher',classIds,start,end,note,updatedBy:'teacher',updatedAt:new Date().toISOString()});save();render();notify('Đã cập nhật ngày nghỉ phép. Lịch lớp và deadline đã tự dồn.');};
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action]');if(!trigger)return;const action=trigger.dataset.action;if(action==='save-class-holiday'){event.stopImmediatePropagation();const query=document.querySelector('#class-holiday-search')?.value.trim().toLowerCase(),day=document.querySelector('#class-holiday-date')?.value,record=database.classes.find(item=>item.id.toLowerCase()===query||item.id.toLowerCase().endsWith(`-${query}`));if(!day||!record){notify('Không tìm thấy lớp. Hãy nhập mã lớp như K12 hoặc class-ws-k12.');return;}const teacherEntry=database.teacherLeaveEntries.find(entry=>entry.classIds.includes(record.id)&&daysInRange(entry.start,entry.end).includes(day));if(teacherEntry){state.pendingCalendarWrite={classId:record.id,day};modal(`<h2>Ngày nghỉ của Giáo viên đã được cập nhật</h2><p>Cô Lan đã cập nhật nghỉ phép ngày <b>${day.split('-').reverse().join('/')}</b> cho <b>${record.name}</b>. Bạn đã confirm lại với Giáo viên chưa?</p><div class="modal-actions">${button('Đã confirm, vẫn lưu','confirm-class-holiday-after-teacher','primary')}${button('Quay lại kiểm tra','close-modal','outline')}</div>`);return;}persistClassHoliday(record.id,day);return;}if(action==='confirm-class-holiday-after-teacher'){event.stopImmediatePropagation();const pending=state.pendingCalendarWrite;state.pendingCalendarWrite=null;document.querySelector('#modal-root').innerHTML='';if(pending)persistClassHoliday(pending.classId,pending.day);return;}if(action==='save-teacher-leave'){event.stopImmediatePropagation();const start=document.querySelector('#teacher-leave-start')?.value,end=document.querySelector('#teacher-leave-end')?.value,note=document.querySelector('#teacher-leave-note')?.value.trim();if(!start||!end||start>end){notify('Hãy chọn khoảng ngày nghỉ hợp lệ.');return;}const advisorEntry=database.classHolidayEntries.find(entry=>entry.classId===defaultClassId&&daysInRange(start,end).includes(entry.day));if(advisorEntry){state.pendingTeacherLeave={start,end,note};modal(`<h2>Ngày nghỉ của lớp đã được Tư vấn cập nhật</h2><p>Tư vấn đã cập nhật nghỉ ngày <b>${advisorEntry.day.split('-').reverse().join('/')}</b> cho Write–Speak K12. Bạn đã confirm lại với Tư vấn chưa?</p><div class="modal-actions">${button('Đã confirm, vẫn lưu','confirm-teacher-leave-after-advisor','primary')}${button('Quay lại kiểm tra','close-modal','outline')}</div>`);return;}persistTeacherLeave(start,end,note);return;}if(action==='confirm-teacher-leave-after-advisor'){event.stopImmediatePropagation();const pending=state.pendingTeacherLeave;state.pendingTeacherLeave=null;document.querySelector('#modal-root').innerHTML='';if(pending)persistTeacherLeave(pending.start,pending.end,pending.note);}},true);
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action]');if(!trigger)return;if(trigger.dataset.action==='toggle-holiday-exception'){event.stopImmediatePropagation();const id=trigger.dataset.classId;state.holidayExceptionIds=(state.holidayExceptionIds||[]).includes(id)?state.holidayExceptionIds.filter(item=>item!==id):[...(state.holidayExceptionIds||[]),id];render();return;}if(trigger.dataset.action==='save-global-holiday'){event.stopImmediatePropagation();const label=document.querySelector('#global-holiday-label')?.value.trim(),start=document.querySelector('#global-holiday-start')?.value,end=document.querySelector('#global-holiday-end')?.value,exceptClassIds=state.holidayExceptionIds||[];if(!start||!end||start>end){notify('Hãy chọn khoảng ngày nghỉ hợp lệ.');return;}database.globalCalendarEntries ||= [];database.globalCalendarEntries.push({id:`global-holiday-${Date.now()}`,label:start===end?(label||'Ngày nghỉ chung'):(label||'Đợt nghỉ chung'),start,end,exceptClassIds});state.holidayExceptionIds=[];save();render();notify('Đã cập nhật ngày nghỉ chung và lịch lớp sẽ tự dồn.');return;}if(trigger.dataset.action==='save-class-holiday'){event.stopImmediatePropagation();const query=document.querySelector('#class-holiday-search')?.value.trim().toLowerCase(),day=document.querySelector('#class-holiday-date')?.value,record=database.classes.find(item=>item.id.toLowerCase()===query||item.id.toLowerCase().endsWith(`-${query}`));if(!day||!record){notify('Không tìm thấy lớp. Hãy nhập mã lớp như K12 hoặc class-ws-k12.');return;}record.calendar ||= {holidays:[],teacherLeave:[]};record.calendar.holidays ||= [];if(!record.calendar.holidays.includes(day))record.calendar.holidays.push(day);save();render();notify(`Đã thêm ngày nghỉ cho ${record.name}. Lịch và deadline của lớp đã tự dồn.`);}},true);
  document.addEventListener('input',event=>{if(event.target.id!=='holiday-exception-search')return;const query=event.target.value.trim().toLowerCase();document.querySelectorAll('[data-holiday-class-option]').forEach(option=>{const match=Boolean(query)&&option.textContent.toLowerCase().includes(query);option.hidden=!match;option.style.display=match?'block':'none';});});
  document.addEventListener('input',event=>{if(event.target.id!=='class-holiday-search')return;const query=event.target.value.trim().toLowerCase();state.holidayClassQuery=query;const teacher=state.holidayTeacherFilter||'';let visible=0;document.querySelectorAll('#class-holiday-results .holiday-class-option').forEach(option=>{const matchesTeacher=!teacher||option.dataset.teacherId===teacher,matchesQuery=!query||option.textContent.toLowerCase().includes(query),show=matchesTeacher&&matchesQuery;option.hidden=!show;option.style.display=show?'':'none';if(show)visible++;});let empty=document.querySelector('#class-holiday-results .class-holiday-empty');if(!empty){empty=document.createElement('span');empty.className='class-holiday-empty';empty.textContent='Không tìm thấy lớp phù hợp.';document.querySelector('#class-holiday-results')?.append(empty);}if(empty)empty.hidden=visible>0;});
  document.addEventListener('change',event=>{if(event.target.id!=='class-holiday-teacher')return;state.holidayTeacherFilter=event.target.value;const search=document.querySelector('#class-holiday-search'),teacher=state.holidayTeacherFilter;const selected=database.classes.find(item=>item.id===state.holidayClassId);if(selected&&teacher&&(selected.teacherAccountId||selected.teacherId)!==teacher){state.holidayClassId='';state.holidayClassQuery='';if(search)search.value='';document.querySelectorAll('#class-holiday-results .holiday-class-option').forEach(option=>option.classList.remove('is-selected'));const label=document.querySelector('.selected-class-holiday');if(label){label.textContent='Chọn một lớp bên trên';label.classList.add('is-empty');}const calendar=document.querySelector('[data-calendar-key="advisor-class"]');if(calendar)calendar.outerHTML=leaveCalendar('advisor-class','class-holiday-date',null,'single','');}const query=search?.value.trim().toLowerCase()||'';let visible=0;document.querySelectorAll('#class-holiday-results .holiday-class-option').forEach(option=>{const matchesTeacher=!teacher||option.dataset.teacherId===teacher,matchesQuery=!query||option.textContent.toLowerCase().includes(query),show=matchesTeacher&&matchesQuery;option.hidden=!show;option.style.display=show?'':'none';if(show)visible++;});const empty=document.querySelector('#class-holiday-results .class-holiday-empty');if(empty)empty.hidden=visible>0;});
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action="select-class-holiday"]');if(!trigger)return;event.preventDefault();event.stopImmediatePropagation();const classId=trigger.dataset.classId,record=database.classes.find(item=>item.id===classId);if(!record)return;state.holidayClassId=classId;state.holidayClassQuery=classId;const search=document.querySelector('#class-holiday-search');if(search)search.value=classId;let visible=0;document.querySelectorAll('#class-holiday-results .holiday-class-option').forEach(option=>{const selected=option.dataset.classId===classId;option.classList.toggle('is-selected',selected);option.setAttribute('aria-pressed',String(selected));const show=selected;option.hidden=!show;option.style.display=show?'':'none';if(show)visible++;});const empty=document.querySelector('#class-holiday-results .class-holiday-empty');if(empty)empty.hidden=visible>0;const selectedLabel=document.querySelector('.selected-class-holiday');if(selectedLabel){selectedLabel.textContent=`Đang chọn · ${record.name}`;selectedLabel.classList.remove('is-empty');}const calendar=document.querySelector('[data-calendar-key="advisor-class"]');if(calendar)calendar.outerHTML=leaveCalendar('advisor-class','class-holiday-date',null,'single',classId);});
  sharedClassGrid = function(canEditCategory){const label=canEditCategory?'Bạn có thể mở tiến độ và chỉnh category học viên trong lớp.':'Bạn có thể xem tiến độ lớp; category học viên do Tư vấn quản lý.',activeTeacherId=state.accountId||'teacher-tri',classList=database.classes.filter(item=>(database.liveMode||demoClassRosters[item.id])&&(state.role!=='teacher'||item.teacherId===activeTeacherId));return `<div class="heading"><div><p class="eyebrow">${current().label.toUpperCase()} / QUẢN LÝ LỚP</p><h1>${current().role==='teacher'?'Lớp tôi đang dạy':'Các lớp đang triển khai'}</h1><p>${label}</p></div></div><div class="class-toolbar"><input class="search" id="class-search" placeholder="Tên lớp, tên học viên hoặc mã học viên"/><select id="class-sort"><option value="new">Mới nhất</option><option value="old">Cũ nhất</option></select><select id="class-grid"><option value="3">Lưới 3 cột</option><option value="4">Lưới 4 cột</option></select></div><div class="class-grid" id="class-grid-list" style="--class-columns:3">${classList.map((item,index)=>`<article class="card" data-class="${item.name} ${rosterForClass(item.id).map(student=>`${student.name} ${student.id}`).join(' ')}"><h2>${item.name}</h2><p>${rosterForClass(item.id).length} học viên · Buổi ${classProgressSession(item)}/${database.curricula[item.curriculumId]?.sessions||42}</p><p>Giáo viên phụ trách: <b>${item.teacherName}</b></p><div class="card-actions">${button('Thông tin lớp','open-class-info','outline',`data-class-id="${item.id}"`)}${button('Tiến độ bài tập','open-class-progress','outline',`data-class-id="${item.id}"`)}${state.role==='teacher'?`${button('Giáo án lớp','open-class-curriculum','outline',`data-class-id="${item.id}"`)}${button('Nhập điểm','open-score-class','outline',`data-class-id="${item.id}"`)}`:''}</div></article>`).join('')}</div>`;};
  advisorClasses = function(){const classList=database.classes.filter(item=>supabaseOnly||demoClassRosters[item.id]);return `<div class="heading"><div><p class="eyebrow">TƯ VẤN VIÊN / QUẢN LÝ LỚP</p><h1>Danh sách lớp</h1><p>Hiển thị toàn bộ lớp mà Tư vấn phụ trách, cùng Giáo viên phụ trách từng lớp.</p></div>${button('+ Tạo lớp','new-class')}</div><div class="class-toolbar"><input class="search" id="class-search" placeholder="Tên lớp, tên học viên hoặc mã học viên"/><select id="class-sort"><option value="new">Mới nhất</option><option value="old">Cũ nhất</option></select><select id="class-grid"><option value="3">Lưới 3 cột</option><option value="4">Lưới 4 cột</option></select></div><div class="class-grid" id="class-grid-list" style="--class-columns:3">${classList.map((item,index)=>`<article class="card" data-class="${item.name} ${rosterForClass(item.id).map(student=>`${student.name} ${student.id}`).join(' ')}"><h2>${item.name}</h2><p>${rosterForClass(item.id).length} học viên · Buổi ${classProgressSession(item)}/${database.curricula[item.curriculumId]?.sessions||0}</p><p>Giáo viên phụ trách: <b>${item.teacherName}</b></p><div class="card-actions">${button('Thông tin lớp','open-class-info','outline',`data-class-id="${item.id}"`)}${button('Tiến độ bài tập','open-class-progress','outline',`data-class-id="${item.id}"`)}${button('Cập nhật điểm','open-score-class','outline',`data-class-id="${item.id}"`)}</div></article>`).join('')}</div>`;};
  scores = function(){if(!state.params.classId)return scoreClassGrid();const classId=state.params.classId,className=database.classes.find(item=>item.id===classId)?.name||classId,advisor=state.role==='advisor',canEditCourse=!advisor,classStudents=rosterForClass(classId),scoreInput=(student,key,editable)=>`<input ${editable?`data-score="${student.id}:${key}"`:'readonly'} type="number" min="0" max="9" step="0.5" value="${studentScores(student.id)[key]??''}"/>`;return `<div class="heading"><div><p class="eyebrow">${advisor?'TƯ VẤN VIÊN / CẬP NHẬT ĐIỂM':'GIÁO VIÊN / NHẬP ĐIỂM'}</p><h1>Bảng điểm · ${className}</h1><p>${advisor?'Bạn chỉ được cập nhật điểm thi thật 4 kỹ năng.':'Bạn có thể nhập điểm giữa kỳ, cuối khoá và điểm thi thật.'} Overall thi thật là trung bình 4 kỹ năng, làm tròn theo quy tắc toán học đến band .0/.5.</p></div></div><div class="sheet-wrap"><table class="sheet score-sheet"><thead><tr><th rowspan="2" class="score-student-column">Học viên</th><th rowspan="2">Mã HV</th><th colspan="1">Giữa kỳ</th><th colspan="4">Cuối khoá Write–Speak</th><th colspan="5">Điểm thi thật (4)</th></tr><tr><th>Speaking</th><th>Speaking</th><th>Writing Task 1</th><th>Writing Task 2</th><th>Overall Writing</th><th>Listening</th><th>Reading</th><th>Writing</th><th>Speaking</th><th>Overall</th></tr></thead><tbody>${classStudents.map(student=>{const overall=writingOverall(student.id),realOverall=realExamOverall(student.id);return `<tr><td class="score-student-column score-student-name">${highlightedStudentName(student.name)}</td><td>${student.id}</td><td>${scoreInput(student,'S2',canEditCourse)}</td><td>${scoreInput(student,'S3',canEditCourse)}</td><td>${scoreInput(student,'W31',canEditCourse)}</td><td>${scoreInput(student,'W32',canEditCourse)}</td><td><b class="calculated-score">${overall==null?'—':overall.toFixed(1)}</b></td><td>${scoreInput(student,'L4',true)}</td><td>${scoreInput(student,'R4',true)}</td><td>${scoreInput(student,'W4',true)}</td><td>${scoreInput(student,'S4',true)}</td><td><b class="calculated-score">${realOverall==null?'—':realOverall.toFixed(1)}</b></td></tr>`}).join('')}</tbody></table></div><div class="sheet-actions">${button(advisor?'Lưu điểm thi thật':'Lưu bảng điểm','save-scores')}</div>`;};
  sharedClassGrid = function(canEditCategory){const label=canEditCategory?'Bạn có thể mở tiến độ và chỉnh category học viên trong lớp.':'Bạn có thể xem tiến độ lớp; category học viên do Tư vấn quản lý.',activeTeacherId='teacher-tri',classList=database.classes.filter(item=>demoClassRosters[item.id]&&(state.role!=='teacher'||item.teacherId===activeTeacherId));return `<div class="heading"><div><p class="eyebrow">${current().label.toUpperCase()} / QUẢN LÝ LỚP</p><h1>${current().role==='teacher'?'Lớp tôi đang dạy':'Các lớp đang triển khai'}</h1><p>${label}</p></div></div><div class="class-toolbar"><input class="search" id="class-search" placeholder="Tên lớp, tên học viên hoặc mã học viên"/><select id="class-sort"><option value="new">Mới nhất</option><option value="old">Cũ nhất</option></select><select id="class-grid"><option value="3">Lưới 3 cột</option><option value="4">Lưới 4 cột</option></select></div><div class="class-grid" id="class-grid-list" style="--class-columns:3">${classList.map((item,index)=>`<article class="card" data-class="${item.name} ${rosterForClass(item.id).map(student=>`${student.name} ${student.id}`).join(' ')}"><h2>${item.name}</h2><p>${rosterForClass(item.id).length} học viên · Buổi ${13-index*2}/42</p><p>Giáo viên phụ trách: <b>${item.teacherName}</b></p><div class="card-actions">${button('Thông tin lớp','open-class-info','outline',`data-class-id="${item.id}"`)}${button('Tiến độ bài tập','open-class-progress','outline',`data-class-id="${item.id}"`)}${state.role==='teacher'?`${button('Giáo án lớp','open-class-curriculum','outline',`data-class-id="${item.id}"`)}${button('Nhập điểm','open-score-class','outline',`data-class-id="${item.id}"`)}`:state.role==='academic'?button('Xem điểm','open-score-class','outline',`data-class-id="${item.id}"`):''}</div></article>`).join('')}</div>`;};
  scores = function(){if(!state.params.classId)return scoreClassGrid();const classId=state.params.classId,className=database.classes.find(item=>item.id===classId)?.name||classId,advisor=state.role==='advisor',academic=state.role==='academic',canEditCourse=state.role==='teacher',canEditReal=state.role==='teacher'||advisor,classStudents=rosterForClass(classId),scoreInput=(student,key,editable)=>`<input ${editable?`data-score="${student.id}:${key}"`:'readonly'} type="number" min="0" max="9" step="0.5" value="${studentScores(student.id)[key]??''}"/>`;return `<div class="heading"><div><p class="eyebrow">${advisor?'TƯ VẤN VIÊN / CẬP NHẬT ĐIỂM':academic?'TEAM HỌC THUẬT / XEM ĐIỂM':'GIÁO VIÊN / NHẬP ĐIỂM'}</p><h1>Bảng điểm · ${className}</h1><p>${advisor?'Bạn chỉ được cập nhật điểm thi thật 4 kỹ năng.':academic?'Bảng điểm dùng chung của lớp; Team học thuật chỉ có quyền xem.':'Bạn có thể nhập điểm giữa kỳ, cuối khoá và điểm thi thật.'} Overall thi thật là trung bình 4 kỹ năng, làm tròn theo quy tắc toán học đến band .0/.5.</p></div></div><div class="sheet-wrap"><table class="sheet score-sheet"><thead><tr><th rowspan="2" class="score-student-column">Học viên</th><th rowspan="2">Mã HV</th><th colspan="1">Giữa kỳ</th><th colspan="4">Cuối khoá Write–Speak</th><th colspan="5">Điểm thi thật (4)</th></tr><tr><th>Speaking</th><th>Speaking</th><th>Writing Task 1</th><th>Writing Task 2</th><th>Overall Writing</th><th>Listening</th><th>Reading</th><th>Writing</th><th>Speaking</th><th>Overall</th></tr></thead><tbody>${classStudents.map(student=>{const overall=writingOverall(student.id),realOverall=realExamOverall(student.id);return `<tr><td class="score-student-column score-student-name">${student.name}</td><td>${student.id}</td><td>${scoreInput(student,'S2',canEditCourse)}</td><td>${scoreInput(student,'S3',canEditCourse)}</td><td>${scoreInput(student,'W31',canEditCourse)}</td><td>${scoreInput(student,'W32',canEditCourse)}</td><td><b class="calculated-score">${overall==null?'—':overall.toFixed(1)}</b></td><td>${scoreInput(student,'L4',canEditReal)}</td><td>${scoreInput(student,'R4',canEditReal)}</td><td>${scoreInput(student,'W4',canEditReal)}</td><td>${scoreInput(student,'S4',canEditReal)}</td><td><b class="calculated-score">${realOverall==null?'—':realOverall.toFixed(1)}</b></td></tr>`}).join('')}</tbody></table></div>${academic?'':`<div class="sheet-actions">${button(advisor?'Lưu điểm thi thật':'Lưu bảng điểm','save-scores')}</div>`}`;};
  const editableTeacherClassCurriculum = teacherClassCurriculum;
  teacherClassCurriculum = function(){
    if(state.role==='teacher') return editableTeacherClassCurriculum();
    const classId=state.params.classId||defaultClassId;
    const record=database.classes.find(item=>item.id===classId);
    const curriculum=database.curricula[record?.curriculumId||'write-speak-60'];
    const list=classCurriculumTasks(classId);
    const sessions=Array.from({length:42},(_,index)=>index+1).map(session=>{
      const sessionTasks=list.filter(task=>task.session===session&&!task.pathwayOnly);
      const open=state.openSessions.includes(session);
      return '<article class="session '+(open?'open':'')+'">'
        +'<div class="session-title-row"><button class="session-head" data-action="toggle-session" data-session="'+session+'"><b>'+(open?'<i class=ic-down></i>':'›')+'</b><span><strong>Buổi '+session+' · '+escape(sessionName(session))+'</strong><small>'+sessionTasks.length+' task</small></span></button></div>'
        +(open?'<div class="session-body">'+(sessionTasks.map(task=>{
          const source=task.source==='teacher_extra'?'Bài Giáo viên giao thêm · ':'';
          const type=task.type==='speaking'?'Video câu hỏi / câu hỏi trực tiếp':task.type==='quizlet'?'Link Quizlet':'Ảnh đề / đề bài / gợi ý';
          return '<div class="task-row"><div><b>'+escape(task.title)+'</b><small>'+source+type+'</small></div></div>';
        }).join('')||'<p class="empty">Chưa có task cho Buổi này.</p>')+'</div>':'')
        +'</article>';
    }).join('');
    return '<div class="heading"><div><p class="eyebrow">TEAM HỌC THUẬT / GIÁO ÁN LỚP</p><h1>'+escape(record?.name||classId)+'</h1><p>Đang học theo giáo án <b>'+escape(curriculum.name)+'</b>. Bản xem chỉ đọc bao gồm cả task Giáo viên giao thêm.</p></div></div><div class="session-list academic-session-grid teacher-class-curriculum readonly-class-curriculum">'+sessions+'</div>';
  };
  sharedClassGrid = function(canEditCategory){const label=canEditCategory?'Bạn có thể mở tiến độ và chỉnh category học viên trong lớp.':'Bạn có thể xem tiến độ lớp; category học viên do Tư vấn quản lý.',activeTeacherId=state.accountId||'',classList=database.classes.filter(item=>(supabaseOnly||demoClassRosters[item.id])&&(state.role!=='teacher'||item.teacherId===activeTeacherId));return `<div class="heading"><div><p class="eyebrow">${current().label.toUpperCase()} / QUẢN LÝ LỚP</p><h1>${current().role==='teacher'?'Lớp tôi đang dạy':'Các lớp đang triển khai'}</h1><p>${label}</p></div></div><div class="class-toolbar"><input class="search" id="class-search" placeholder="Tên lớp, tên học viên hoặc mã học viên"/><select id="class-sort"><option value="new">Mới nhất</option><option value="old">Cũ nhất</option></select><select id="class-grid"><option value="3">Lưới 3 cột</option><option value="4">Lưới 4 cột</option></select></div><div class="class-grid" id="class-grid-list" style="--class-columns:3">${classList.map(item=>`<article class="card" data-class="${item.name} ${rosterForClass(item.id).map(student=>`${student.name} ${student.id}`).join(' ')}"><h2>${item.name}</h2><p>${rosterForClass(item.id).length} học viên · Buổi ${classProgressSession(item)}/${database.curricula[item.curriculumId]?.sessions||0}</p><p>Giáo viên phụ trách: <b>${item.teacherName||'Chưa phân công'}</b></p><div class="card-actions">${button('Thông tin lớp','open-class-info','outline',`data-class-id="${item.id}"`)}${button('Tiến độ bài tập','open-class-progress','outline',`data-class-id="${item.id}"`)}${state.role==='teacher'?`${button('Giáo án lớp','open-class-curriculum','outline',`data-class-id="${item.id}"`)}${button('Nhập điểm','open-score-class','outline',`data-class-id="${item.id}"`)}`:state.role==='academic'?`${button('Giáo án lớp','open-class-curriculum','outline',`data-class-id="${item.id}"`)}${button('Xem điểm','open-score-class','outline',`data-class-id="${item.id}"`)}`:''}</div></article>`).join('')}</div>`;};
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action="open-class-curriculum"]');if(!trigger||state.role!=='academic')return;event.stopImmediatePropagation();go('teacher-class-curriculum',{classId:trigger.dataset.classId||defaultClassId});},true);
  // Team học thuật uses the same class-curriculum screen in read-only mode.
  // Give its button a dedicated action so it cannot be swallowed by the Teacher-only handlers above.
  const baseRenderForAcademicCurriculum = render;
  render = function(){
    baseRenderForAcademicCurriculum();
    if(state.role==='academic' && ['academic-classes','teacher-class-grid'].includes(state.route)){
      document.querySelectorAll('[data-action="open-class-curriculum"]').forEach(button=>{
        button.dataset.action='nav';
        button.dataset.route='teacher-class-curriculum';
      });
    }
  };
  const baseClickForAcademicCurriculum = onClick;
  onClick = function(event){
    const trigger=event.target.closest('[data-action="nav"][data-route="teacher-class-curriculum"]');
    if(trigger && state.role==='academic'){
      go('teacher-class-curriculum',{classId:trigger.dataset.classId||defaultClassId});
      return;
    }
    baseClickForAcademicCurriculum(event);
  };
  // Central class-card navigation for every operational role.
  // This keeps all card actions on one stable route map, even after the grid is re-rendered.
  window.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action]');
    if(!trigger)return;
    const action=trigger.dataset.action;
    const classId=trigger.dataset.classId||defaultClassId;
    const classRecord=database.classes.find(item=>item.id===classId);
    if(action==='open-class-info'&&classRecord?.importDraft){
      event.preventDefault();
      event.stopImmediatePropagation();
      openImportClassDraft(classRecord);
      return;
    }
    const routes={
      'open-class-info':'class-info',
      'open-class-progress':'class-progress',
      'open-score-class':'scores',
      'open-class-curriculum':'teacher-class-curriculum'
    };
    const route=routes[action] || (action==='nav'&&trigger.dataset.route==='teacher-class-curriculum'?'teacher-class-curriculum':null);
    if(!route)return;
    if(action==='open-class-progress')state.classProgressMode='commitment';
    event.preventDefault();
    event.stopImmediatePropagation();
    go(route,{classId});
  },true);
  // Advisor-only local preview for a replacement certificate PDF. The template record
  // remains the shared source of truth; a real deployment stores this file in Storage.
  document.addEventListener('change',event=>{
    const input=event.target.closest('[data-action="upload-certificate-template"]');
    if(!input||state.role!=='advisor')return;
    const file=input.files?.[0];
    const templateId=input.dataset.templateId;
    const template=database.certificateTemplates?.[templateId];
    if(!file||!template)return;
    state.templatePreviewUrls ||= {};
    const previous=state.templatePreviewUrls[templateId];
    if(previous)URL.revokeObjectURL(previous);
    state.templatePreviewUrls[templateId]=URL.createObjectURL(file);
    template.fileName=file.name;
    save();
    render();
    notify('Đã cập nhật preview template cho phiên demo này.');
  },true);
  document.addEventListener('input',event=>{
    if(state.route!=='course'||!state.studentExtraCompose)return;
    const draft=state.studentExtraDraft;if(!draft)return;
    if(event.target.matches('[data-extra-title]')){draft.title=event.target.value;draft.titleTouched=true;return;}
    if(event.target.matches('[data-extra-prompt]')){draft.prompt=event.target.value;if(!draft.titleTouched){draft.title=extraTitleSuggestion(draft.type,draft.prompt);const title=document.querySelector('[data-extra-title]');if(title)title.value=draft.title;}return;}
    if(event.target.matches('[data-extra-answer]'))draft.answer=event.target.value;
    if(event.target.matches('[data-extra-video]'))draft.videoUrl=event.target.value;
  },true);
  // Student banner: all information is derived from the shared submission and feedback records.
  const bannerFocusFor = (studentId,classId,type) => {
    const studentExtras=(database.studentExtraTasks||[]).filter(task=>task.classId===classId&&task.ownerStudentId===studentId);
    const candidates=[...classCurriculumTasks(classId),...studentExtras]
      .filter(task=>task.type===type&&!task.archived)
      .map(task=>{
        const marking=markingStatusFor(studentId,task,classId,{anyVersion:true});
        return {task,feedback:marking?feedbackFor(studentId,task,classId):null,publishedAt:marking?.publishedAt||''};
      })
      .filter(item=>item.feedback?.criteria?.length)
      .sort((a,b)=>String(b.publishedAt).localeCompare(String(a.publishedAt)));
    return candidates[0]?.feedback.criteria.slice(0,2)||['Chưa có feedback để xác định tiêu chí'];
  };
  const bannerCommitmentFor = (studentId,classId) => {
    const policy=database.commitmentPolicy ||= {allowedMissingTasks:4};
    const eligible=classCurriculumTasks(classId).filter(task=>
      task.source!=='teacher_extra'
      &&task.commitmentEligible!==false
      &&(!task.pathwayOnly||enrollmentCategory(studentId,classId)==='learning_path')
      &&Number.isFinite(new Date(dueFor(task,classId)||NaN).getTime())
      // Deadlines come from the class schedule (dueFor); compare with the real current time,
      // not the module-level demo date `now`.
      &&new Date(dueFor(task,classId))<=new Date()
    );
    const qualified=eligible.filter(task=>submissionStatusFor(studentId,task,classId)==='submitted').length;
    const missing=Math.max(0,eligible.length-qualified);
    const remaining=Math.max(0,Number(policy.allowedMissingTasks)-missing);
    const cancelled=missing>Number(policy.allowedMissingTasks);
    return {eligible:eligible.length,qualified,missing,remaining,cancelled,risk:!cancelled&&missing>=Math.max(1,Number(policy.allowedMissingTasks)-1)};
  };
  const dailyPepTalk = () => {
    const messages=[
      'Mỗi bài hoàn thành là một bước chắc hơn trên hành trình tới aim của bạn.',
      'Không cần hoàn hảo ngay hôm nay — chỉ cần tiến thêm một bước nhỏ.',
      'Bạn không leo một mình: IPU và thầy cô luôn đồng hành cùng bạn.',
      'Một lần ngồi xuống làm bài hôm nay có thể tạo ra khác biệt lớn cho ngày mai.',
      'Aim không ở quá xa khi bạn vẫn tiếp tục bước về phía trước.'
    ];
    return messages[now.getDate()%messages.length];
  };
  welcome = function(){
    const studentId='HV-001',classId=defaultClassId,commit=bannerCommitmentFor(studentId,classId);
    const focus=[
      ['speaking','Speaking',bannerFocusFor(studentId,classId,'speaking')],
      ['wt1','Writing Task 1',bannerFocusFor(studentId,classId,'wt1')],
      ['wt2','Writing Task 2',bannerFocusFor(studentId,classId,'wt2')]
    ];
    const commitmentMessage=commit.cancelled
      ?'Cam kết học tập hiện đã tạm dừng. Nhưng hành trình của bạn không dừng lại — IPU và thầy cô vẫn luôn ở đây để cùng bạn chinh phục aim.'
      :commit.risk
        ?'Bạn đang thiếu '+commit.missing+' bài đạt điều kiện. Còn '+commit.remaining+' bài trước khi cam kết bị huỷ — mình cùng hoàn thành bài gần nhất nhé.'
        :'Bạn đang giữ nhịp học tốt. Hãy tiếp tục hoàn thành các bài thuộc cam kết đúng hạn nhé.';
    const stateClass=commit.cancelled?'cancelled':commit.risk?'risk':'safe';
    return '<section class="welcome welcome-journey">'
      +'<div class="welcome-copy"><p class="eyebrow">HỌC VIÊN / HÀNH TRÌNH CỦA BẠN</p><h1>Chào mừng Minh Anh trở lại lớp!</h1>'
      +'<p class="pep-talk">“'+dailyPepTalk()+'”</p>'
      +'<div class="commitment-banner '+stateClass+'"><b>'+ (commit.cancelled?'Hành trình vẫn tiếp tục':'Cam kết học tập') +'</b><span>'+commitmentMessage+'</span></div>'
      +'<p class="focus-intro">Bạn cần lưu ý các tiêu chí này cho từng kỹ năng nhé.</p>'
      +'<div class="skill-focus">'+focus.map(([type,label,criteria])=>'<article class="focus-card '+type+'">'+badge(type)+'<div class="focus-criteria">'+criteria.map(item=>'<span>'+escape(item)+'</span>').join('')+'</div></article>').join('')+'</div>'
      +'</div><div class="scene journey-scene" aria-hidden="true"></div>'
      +'</section>';
  };
  // Team Aca controls the rollout scope after editing the master curriculum.
  // Existing classes do not receive a master change until selected here.
  academicModule?.installCurriculumRolloutView(sharedScope);
  const studyStatusLabel = status => ({in_progress:'Đang học',upcoming:'Sắp khai giảng',completed:'Đã hoàn thành',cancelled:'Đã hủy'}[status]||'Chưa xác định');
  // `classes.status` is the canonical lifecycle enum stored by Supabase.
  // `learningStatus` is a human-readable compatibility label which may be
  // "Đang học" on older rows.  Never use that label alone to decide whether a
  // class is attached to a curriculum; doing so hid valid classes such as
  // WS-ONL 124 from Academic rollout.
  // IDs arrive from Supabase, imports, and the CRM form.  Normalising here
  // makes the relationship resilient to an accidental case/space difference
  // without ever using a display name as a key.
  const curriculumKey = value => String(value || '').trim().toLowerCase();
  const classUsesCurriculum = (record, curriculumId) =>
    curriculumKey(record?.curriculumId || record?.curriculum_id) === curriculumKey(curriculumId);
  const isCurrentClass = record => ['in_progress', 'đang học', 'dang hoc', 'active'].includes(classLifecycle(record));
  const isUpcomingClass = record => ['upcoming', 'sắp khai giảng', 'sap khai giang'].includes(classLifecycle(record));
  const isCurriculumDeployment = record => Boolean(record?.curriculumId) && !['completed', 'cancelled', 'đã kết thúc', 'da ket thuc', 'đã hủy', 'da huy'].includes(classLifecycle(record));
  academicModule?.installCurriculumRollout(sharedScope);
  // One shared relationship pool supplies the visible history for both learners
  // and teachers. A completed class is never deleted from that history.
  // `learning_status` existed before the English lifecycle values were
  // standardised.  Treat both legacy Vietnamese labels and the current values
  // consistently, so a newly assigned class is never hidden from its teacher.
  const classLifecycle = record => {
    const classStatus=String(record?.status||'').trim().toLowerCase();
    // A newly created class can still carry the legacy default
    // `learning_status = Đang học`.  Its explicit class status is authoritative:
    // do not let that legacy value hide the fact that the class is upcoming.
    if(['upcoming','sắp khai giảng','sap khai giang'].includes(classStatus)) return 'upcoming';
    const value=String(record?.learningStatus||classStatus||'').trim().toLowerCase();
    if(['in_progress','active','ongoing','đang học','dang hoc'].includes(value)) return 'in_progress';
    if(['upcoming','sắp khai giảng','sap khai giang'].includes(value)) return 'upcoming';
    if(['completed','đã kết thúc','da ket thuc'].includes(value)) return 'completed';
    if(['paused','tạm dừng','tam dung'].includes(value)) return 'paused';
    if(['cancelled','đã huỷ','đã hủy','da huy'].includes(value)) return 'cancelled';
    return value || 'upcoming';
  };
  const teacherClassDetailWithHistory = teacherClassDetail;
  teacherClassDetail = function(){
    if(state.route!=='classes')return teacherClassDetailWithHistory();
    // The class relationship is stored as the immutable Supabase account UUID.
    // Never compare it with a former demo identifier such as `teacher-tri`.
    const teacherId=state.accountId||authenticatedAccount?.id||'';
    const active=database.classes.filter(item=>String(item.teacherAccountId||item.teacherId||'')===String(teacherId)&&['in_progress','upcoming'].includes(classLifecycle(item)));
    const completed=database.teacherClassHistory
      .filter(item=>item.teacherId===teacherId&&item.status==='completed')
      .map(item=>({history:item,record:database.classes.find(classItem=>classItem.id===item.classId)}))
      .filter(item=>item.record);
    const activeCards=active.map(record=>{const lifecycle=classLifecycle(record),isUpcoming=lifecycle==='upcoming',totalSessions=database.curricula[record.curriculumId]?.sessions||42;return `<article class="card"><span class="study-status ${isUpcoming?'upcoming':'in-progress'}">${isUpcoming?'Sắp khai giảng':`Đang dạy · Buổi ${classProgressSession(record)}/${totalSessions}`}</span><h2>${escape(record.name)}</h2><p>${rosterForClass(record.id).length} học viên · ${escape(database.curricula[record.curriculumId]?.name||record.curriculumId)}</p><div class="card-actions">${button('Thông tin lớp','open-class-info','outline',`data-class-id="${record.id}"`)}${button('Tiến độ bài tập','open-class-progress','outline',`data-class-id="${record.id}"`)}${button('Giáo án lớp','open-class-curriculum','outline',`data-class-id="${record.id}"`)}</div></article>`;}).join('')||'<p class="muted">Chưa có lớp nào được phân công cho tài khoản Giáo viên này.</p>';
    const historyCards=completed.map(({history,record})=>`<article class="card history-class-card"><span class="study-status completed">Đã dạy xong</span><h2>${escape(record.name)}</h2><p>${record.studentCount||'—'} học viên · ${escape(database.curricula[record.curriculumId]?.name||record.curriculumId)}</p><small>Kết thúc: ${history.completedAt.split('-').reverse().join('/')}</small></article>`).join('')||'<p class="muted">Chưa có lớp đã dạy nào được lưu.</p>';
    return `<div class="heading"><div><p class="eyebrow">GIÁO VIÊN / LỚP CỦA TÔI</p><h1>Lớp của tôi</h1><p>Lớp đang dạy và sắp khai giảng được hiển thị trước; lịch sử lớp đã dạy được giữ lại theo tài khoản Giáo viên.</p></div></div><section class="class-history-section"><h2>Đang dạy & sắp dạy</h2><div class="class-grid" style="--class-columns:3">${activeCards}</div></section><section class="class-history-section"><h2>Lớp đã dạy</h2><div class="class-grid" style="--class-columns:3">${historyCards}</div></section>`;
  };
  const profileWithLearningHistory = profile;
  profile = function(){
    if(state.role!=='student'||state.route!=='profile')return profileWithLearningHistory();
    const currentClass=database.classes.find(item=>item.id===defaultClassId);
    const history=database.classMembershipHistory
      .filter(item=>item.studentId==='HV-001')
      .map(item=>({membership:item,record:database.classes.find(classItem=>classItem.id===item.classId)}))
      .filter(item=>item.record);
    return `<div class="heading"><div><p class="eyebrow">HỌC VIÊN / HỒ SƠ</p><h1>Hành trình học của Minh Anh</h1><p>Lịch sử lớp học được gắn với mã học viên HV-001 và được giữ lại khi bạn học lên level tiếp theo.</p></div></div><section class="card"><h2>Lớp hiện tại</h2><p><b>${escape(currentClass?.name||'—')}</b> · ${escape(database.curricula[currentClass?.curriculumId]?.name||'—')}</p><span class="study-status in-progress">Đang học · Buổi ${currentClass?.currentSession||0}/42</span></section><section class="class-history-section"><h2>Lớp đã học</h2><div class="class-grid" style="--class-columns:3">${history.map(({membership,record})=>`<article class="card history-class-card"><span class="study-status completed">Đã hoàn thành</span><h2>${escape(record.name)}</h2><p>${escape(database.curricula[membership.curriculumId]?.name||membership.curriculumId)}</p><small>Kết thúc: ${membership.completedAt.split('-').reverse().join('/')}</small></article>`).join('')||'<p class="muted">Chưa có lịch sử lớp học.</p>'}</div></section>`;
  };
  const resourcesForClass = classId => database.classResources[classId] ||= [];
  const classResourceFolder = (classId,canManage=false) => {
    const resources=resourcesForClass(classId);
    return `<div class="sticky-resource-row"><aside class="class-resource-folder"><span class="resource-folder-icon"><i class=ic-folder></i></span><span><strong>Tài nguyên lớp</strong><small>${resources.length} tài nguyên bổ trợ riêng</small></span>${button(canManage?'Cập nhật':'Mở folder','open-class-resources','outline',`data-class-id="${classId}" data-can-manage="${canManage}"`)}</aside></div>`;
  };
  const courseWithClassResources = course;
  course = function(){
    return courseWithClassResources().replace('<div class="session-list course-session-grid">',classResourceFolder(defaultClassId,false)+'<div class="session-list course-session-grid">');
  };
  const classCurriculumWithResources = teacherClassCurriculum;
  teacherClassCurriculum = function(){
    const classId=state.params.classId||defaultClassId;
    const view=classCurriculumWithResources();
    if(state.role!=='teacher')return view;
    return view.replace('<div class="session-list academic-session-grid teacher-class-curriculum">',classResourceFolder(classId,true)+'<div class="session-list academic-session-grid teacher-class-curriculum">');
  };
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action]');
    if(!trigger||!['save-class-resource','delete-class-resource'].includes(trigger.dataset.action))return;
    event.stopImmediatePropagation();
    const classId=trigger.dataset.classId||defaultClassId;
    const resources=resourcesForClass(classId);
    const canManage=state.role==='teacher'&&trigger.dataset.canManage==='true';
    if(trigger.dataset.action==='open-class-resources'){
      modal(`<h2>Tài nguyên lớp</h2><p class="muted">Tài nguyên do Giáo viên cập nhật riêng cho lớp này; không thuộc giáo án gốc.</p><div class="resource-manager-list">${resources.length?resources.map(item=>`<div class="resource-manager-item"><a href="${escape(item.url)}" target="_blank" rel="noopener">${escape(item.title)}</a>${canManage?button('<i class=ic-trash></i>','delete-class-resource','outline',`data-class-id="${classId}" data-id="${item.id}" data-can-manage="true"`):''}</div>`).join(''):'<p class="muted">Chưa có tài nguyên bổ trợ.</p>'}</div>${canManage?`<hr><label>Tên tài nguyên<input id="class-resource-title" placeholder="Ví dụ: File mẫu Writing tuần 4"/></label><label>Link tài nguyên<input id="class-resource-url" placeholder="https://drive.google.com/..."/></label>${button('Thêm vào folder','save-class-resource','primary',`data-class-id="${classId}" data-can-manage="true"`)}`:''}<div class="modal-actions">${button('Đóng','close-modal','outline')}</div>`);
      return;
    }
    if(!canManage)return;
    if(trigger.dataset.action==='save-class-resource'){
      const title=document.querySelector('#class-resource-title')?.value.trim();
      const url=document.querySelector('#class-resource-url')?.value.trim();
      if(!title||!/^https?:\/\//i.test(url||'')){notify('Hãy nhập tên và link http(s) hợp lệ.');return;}
      resources.push({id:`class-resource-${Date.now()}`,title,url});
      save();document.querySelector('#modal-root').innerHTML='';render();notify('Đã thêm tài nguyên vào folder riêng của lớp.');return;
    }
    if(trigger.dataset.action==='delete-class-resource'){
      if(trigger.dataset.holdExecuted!=='true'){const resource=resources.find(item=>item.id===trigger.dataset.id);openHoldDeleteDialog('Xóa tài nguyên lớp? ',`“${resource?.title||'Tài nguyên này'}” sẽ bị gỡ khỏi folder của lớp.`, 'Xóa tài nguyên','delete-class-resource',`data-class-id="${escape(classId)}" data-id="${escape(trigger.dataset.id)}" data-can-manage="true"`);return;}
      database.classResources[classId]=resources.filter(item=>item.id!==trigger.dataset.id);
      save();document.querySelector('#modal-root').innerHTML='';render();notify('Đã xóa tài nguyên khỏi folder lớp.');
    }
  },true);
  const teacherLibrary = () => database.teacherDocuments[state.accountId || 'teacher-tri'] ||= {folders:[],files:[]};
  const linkedClassFolder = classId => {
    const link=database.classResourceFolderLinks[classId];
    const library=database.teacherDocuments[link?.teacherId||'teacher-tri']||teacherLibrary();
    return {link,library,folder:library.folders.find(item=>item.id===link?.folderId)};
  };
  const folderFiles = (library,folderId) => library.files.filter(item=>item.folderId===folderId);
  function teacherDocuments(...args){return teacherModule.teacherDocuments(...args);}
  teacherModule?.installTeacherDrive(sharedScope);
  const openTeacherDriveShareModal=folderId=>{
    const folder=teacherLibrary().folders.find(item=>item.id===folderId),classes=database.classes.filter(item=>String(item.teacherAccountId||item.teacherId||'')===String(state.accountId||'teacher-tri'));
    modal(`<h2>Chia sẻ ${escape(folder?.name||'folder')} cho lớp</h2><p class="muted">IPU hiện cấp quyền tài nguyên theo folder; học viên sẽ thấy các mục bên trong folder đã chia sẻ.</p><div class="resource-manager-list">${classes.map(item=>{const selected=database.classResourceFolderLinks[item.id]?.folderId===folderId;return `<div class="resource-manager-item"><span><i class=ic-move></i></span><div><b>${escape(item.name)}</b><small>${escape(item.id)} · ${escape(item.teacherName||'')}</small></div>${button(selected?'Đang chia sẻ':'Chia sẻ','link-doc-folder-to-class',selected?'primary':'outline',`data-folder-id="${folderId}" data-class-id="${item.id}"`)}</div>`;}).join('')||'<p class="muted">Chưa có lớp đang dạy để chia sẻ.</p>'}</div>${button('Đóng','close-modal','outline')}`);
  };
  const classResourceFolderFromLibrary = (classId,canManage=false) => {
    const {folder,library}=linkedClassFolder(classId),count=folder?folderFiles(library,folder.id).length:0;
    return `<div class="sticky-resource-row"><aside class="class-resource-folder"><span class="resource-folder-icon"><i class=ic-folder></i></span><span><strong>${folder?escape(folder.name):'Tài nguyên lớp'}</strong><small>${count} file được chia sẻ cho lớp</small></span>${button(canManage?'Chọn folder':'Mở folder','open-class-resources','outline',`data-class-id="${classId}" data-can-manage="${canManage}"`)}</aside></div>`;
  };
  // Render the class resource folder from the teacher library as a stable part of
  // the course header, rather than replacing a previously rendered resource block.
  course = function(){const classId=currentStudentClassId();return courseWithClassResources().replace('<div class="session-list course-session-grid">',classResourceFolderFromLibrary(classId,false)+'<div class="session-list course-session-grid">');};
  teacherClassCurriculum = function(){const classId=state.params.classId||defaultClassId,view=classCurriculumWithResources();if(state.role!=='teacher')return view;return view.replace('<div class="session-list academic-session-grid teacher-class-curriculum">',classResourceFolderFromLibrary(classId,true)+'<div class="session-list academic-session-grid teacher-class-curriculum">');};
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action]');if(!trigger)return;
    const action=trigger.dataset.action,library=teacherLibrary();
    if(action==='open-class-resources'){
      event.stopImmediatePropagation();const classId=trigger.dataset.classId||defaultClassId,canManage=state.role==='teacher'&&trigger.dataset.canManage==='true',{folder}=linkedClassFolder(classId),files=folder?folderFiles(library,folder.id):[];
      modal(`<h2>${folder?escape(folder.name):'Tài nguyên lớp'}</h2><p class="muted">Folder được chia sẻ riêng cho lớp này từ kho Tài liệu của Giáo viên.</p><div class="resource-manager-list">${files.length?files.map(item=>`<div class="resource-manager-item"><a href="${escape(item.url)}" target="_blank" rel="noopener">${escape(item.name)}</a><small>${escape(item.kind||'FILE')}</small></div>`).join(''):'<p class="muted">Chưa có folder tài nguyên được chia sẻ.</p>'}</div>${canManage?`<div class="modal-actions">${button('Chọn folder từ Tài liệu của tôi','choose-class-resource-folder','primary',`data-class-id="${classId}"`)}${button('Đóng','close-modal','outline')}</div>`:button('Đóng','close-modal','outline')}`);return;
    }
    if(action==='choose-class-resource-folder'){
      event.stopImmediatePropagation();const classId=trigger.dataset.classId;modal(`<h2>Chọn folder chia sẻ cho lớp</h2><p class="muted">Học viên chỉ thấy file trong folder bạn chọn; giáo án gốc không bị thay đổi.</p><div class="resource-manager-list">${library.folders.map(item=>`<div class="resource-manager-item"><span><i class=ic-folder></i></span><b>${escape(item.name)}</b>${button('Chọn','link-class-resource-folder','outline',`data-class-id="${classId}" data-folder-id="${item.id}"`)}</div>`).join('')||'<p class="muted">Hãy tạo folder trong Tài liệu của tôi trước.</p>'}</div>${button('Đóng','close-modal','outline')}`);return;
    }
    if(action==='link-class-resource-folder'){
      event.stopImmediatePropagation();database.classResourceFolderLinks[trigger.dataset.classId]={teacherId:'teacher-tri',folderId:trigger.dataset.folderId};save();document.querySelector('#modal-root').innerHTML='';render();notify('Đã liên kết folder tài nguyên với lớp.');return;
    }
    if(action==='share-doc-folder'){
      event.stopImmediatePropagation();openTeacherDriveShareModal(trigger.dataset.folderId);return;
    }
    if(action==='link-doc-folder-to-class'){
      event.stopImmediatePropagation();database.classResourceFolderLinks[trigger.dataset.classId]={teacherId:'teacher-tri',folderId:trigger.dataset.folderId};save();document.querySelector('#modal-root').innerHTML='';render();notify('Đã chia sẻ folder tài nguyên cho lớp.');return;
    }
    if(action==='open-doc-folder'){
      event.stopImmediatePropagation();go('teacher-documents',{folderId:trigger.dataset.folderId||undefined});return;
    }
    if(action==='new-doc-folder'){
      event.stopImmediatePropagation();modal(`<form class="teacher-drive-create-folder-form"><h2>Tạo folder</h2><label>Tên folder<input id="new-doc-folder-name" placeholder="Ví dụ: Tài nguyên lớp K13" autocomplete="off"/></label>${button('Tạo folder','save-doc-folder','primary',`data-parent-id="${trigger.dataset.parentId||''}"`)}</form>`);return;
    }
    if(action==='new-doc-link'){
      event.stopImmediatePropagation();modal(`<h2>Lưu đường link vào folder</h2><label>Tên tài liệu<input id="new-doc-link-name" placeholder="Ví dụ: Bộ câu mẫu Speaking tuần 4"/></label><label>Đường link<input id="new-doc-link-url" type="url" placeholder="https://drive.google.com/..."/></label><p class="muted">Link có thể là Google Drive, Google Docs, YouTube hoặc nền tảng ngoài khác.</p>${button('Lưu đường link','save-doc-link','primary',`data-folder-id="${trigger.dataset.folderId}"`)}`);return;
    }
    if(action==='save-doc-link'){
      event.stopImmediatePropagation();const name=document.querySelector('#new-doc-link-name')?.value.trim(),url=document.querySelector('#new-doc-link-url')?.value.trim();if(!name||!/^https?:\/\//i.test(url||'')){notify('Hãy nhập tên và đường link http(s) hợp lệ.');return;}const kind=/drive\.google\.com/i.test(url)?'GOOGLE DRIVE':/docs\.google\.com/i.test(url)?'GOOGLE DOCS':/youtube\.com|youtu\.be/i.test(url)?'YOUTUBE':'LINK';library.files.push({id:`doc-link-${Date.now()}`,folderId:trigger.dataset.folderId,name,kind,url,updatedAt:new Date().toISOString().slice(0,10),storage:'external_link'});save();document.querySelector('#modal-root').innerHTML='';render();notify('Đã lưu đường link vào folder.');return;
    }
    if(action==='save-doc-folder'){
      event.stopImmediatePropagation();const name=document.querySelector('#new-doc-folder-name')?.value.trim();if(!name){notify('Hãy nhập tên folder.');return;}library.folders.push({id:`doc-folder-${Date.now()}`,name,parentId:trigger.dataset.parentId||null,createdAt:new Date().toISOString().slice(0,10)});save();document.querySelector('#modal-root').innerHTML='';render();notify('Đã tạo folder mới.');return;
    }
    const documentItem=action.includes('folder')?library.folders.find(item=>item.id===trigger.dataset.folderId):library.files.find(item=>item.id===trigger.dataset.fileId);
    if(['rename-doc-folder','rename-doc-file'].includes(action)&&documentItem){event.stopImmediatePropagation();modal(`<h2>Đổi tên</h2><label>Tên mới<input id="rename-document-value" value="${escape(documentItem.name)}"/></label>${button('Lưu','save-document-rename','primary',action.includes('folder')?`data-folder-id="${documentItem.id}"`:`data-file-id="${documentItem.id}"`)}`);return;}
    if(action==='save-document-rename'){event.stopImmediatePropagation();const item=trigger.dataset.folderId?library.folders.find(entry=>entry.id===trigger.dataset.folderId):library.files.find(entry=>entry.id===trigger.dataset.fileId),name=document.querySelector('#rename-document-value')?.value.trim();if(item&&name){item.name=name;save();}document.querySelector('#modal-root').innerHTML='';render();notify('Đã đổi tên tài liệu.');return;}
    if(['delete-doc-folder','delete-doc-file'].includes(action)&&documentItem){event.stopImmediatePropagation();const folder=action.includes('folder');if(folder){const deletedFolderIds=new Set([documentItem.id]);let changed=true;while(changed){changed=false;library.folders.forEach(item=>{if(deletedFolderIds.has(item.parentId)&&!deletedFolderIds.has(item.id)){deletedFolderIds.add(item.id);changed=true;}});}library.files=library.files.filter(item=>!deletedFolderIds.has(item.folderId));library.folders=library.folders.filter(item=>!deletedFolderIds.has(item.id));Object.keys(database.classResourceFolderLinks).forEach(classId=>{if(deletedFolderIds.has(database.classResourceFolderLinks[classId].folderId))delete database.classResourceFolderLinks[classId];});}else library.files=library.files.filter(item=>item.id!==documentItem.id);save();render();notify(folder?'Đã xóa folder và toàn bộ nội dung bên trong.':'Đã xóa file.');}
  },true);
  teacherModule?.installDocumentSearchAndMarkingClasses(sharedScope);
  // All tasks keep a submission status. Only these three task groups enter the
  // teacher marking workflow for Write–Speak 6.0.
  const needsTeacherMarking = task => {
    if(typeof task.requiresTeacherMarking==='boolean') return task.requiresTeacherMarking;
    const title=String(task.title||'').toLowerCase();
    return task.type==='wt1'||task.type==='wt2'||title.includes('quay video')||title.includes('khắc sâu mãi mãi');
  };
  teacherModule?.installMarkingTargets(sharedScope);
  // Render each task as an explicit arc. Gaps are centered on one fixed
  // angular origin (12 o'clock), then repeated evenly by task count. This
  // avoids dashoffset/round-cap overlap shifting or swallowing gaps on dense
  // rings, and keeps the geometry identical for learner and teacher views.
  const segmentedSessionRing = (count,colorForTask,className) => {
    const radius=19,strokeWidth=count>=12?3.2:4.2,spacing=360/count,spacingPx=2*Math.PI*radius/count,gapPx=Math.min(7.2,spacingPx*.28),gapAngle=gapPx/radius*180/Math.PI;
    const empty=`<circle cx="24" cy="24" r="${radius}" fill="none" stroke="#c8d3dd" stroke-width="3" stroke-dasharray="2 4" stroke-linecap="round" transform="rotate(-90 24 24)"/>`;
    if(!count)return `<svg class="${className}" viewBox="0 0 48 48" aria-hidden="true">${empty}</svg>`;
    if(count===1)return `<svg class="${className}" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="${radius}" fill="none" stroke="${colorForTask(0)}" stroke-width="${strokeWidth}"/></svg>`;
    const capAngle=strokeWidth/radius*180/Math.PI,roundCaps=spacing>gapAngle+capAngle;
    const edgeGap=gapAngle+(roundCaps?capAngle:0),linecap=roundCaps?'round':'butt';
    const point=angle=>{const radians=angle*Math.PI/180;return {x:(24+radius*Math.sin(radians)).toFixed(3),y:(24-radius*Math.cos(radians)).toFixed(3)};};
    const arcs=Array.from({length:count},(_,index)=>{
      const start=index*spacing+edgeGap/2,end=(index+1)*spacing-edgeGap/2,from=point(start),to=point(end),largeArc=end-start>180?1:0;
      return `<path d="M ${from.x} ${from.y} A ${radius} ${radius} 0 ${largeArc} 1 ${to.x} ${to.y}" fill="none" stroke="${colorForTask(index)}" stroke-width="${strokeWidth}" stroke-linecap="${linecap}"/>`;
    }).join('');
    return `<svg class="${className}" viewBox="0 0 48 48" aria-hidden="true">${arcs}</svg>`;
  };
  teacherModule?.installMarkingSessionRing(sharedScope);
  const learnerSessionProgressRing = (tasks,studentId,classId) => {
    const units=tasks.length&&Array.isArray(tasks[0]?.tasks)?tasks:commitmentTaskUnits(tasks);
    const colors={submitted:'#20a45b',late:'#ef7a55',missing:'#aebdcb',not_applicable:'#aebdcb'};
    return segmentedSessionRing(units.length,index=>colors[commitmentUnitStatusFor(studentId,units[index],classId)]||colors.missing,'notebook-session-ring');
  };
  const learnerSessionDots = (units,studentId,classId) => `<span class="tile-dots" aria-hidden="true">${units.map(unit=>{const status=commitmentUnitStatusFor(studentId,unit,classId);return `<i class=${status==='submitted'?'ok':status==='late'?'late':'todo'}></i>`;}).join('')}</span>`;
  function refreshTeacherMarkingBrowser(...args){return teacherModule.refreshTeacherMarkingBrowser(...args);}
  teacherModule?.installMarkingHub(sharedScope);
  classProgressBySession = function(){const classId=state.params.classId||defaultClassId,classStudents=rosterForClass(classId),rows=classCurriculumTasks(classId).sort((a,b)=>a.session-b.session||a.title.localeCompare(b.title)),labels={submitted:'Đúng hạn',late:'Nộp muộn',missing:'Chưa nộp',not_applicable:'Không áp dụng'};return `<h2>Chi tiết bài tập theo buổi</h2><p class="muted">Mọi task đều hiển thị trạng thái nộp bài. Trạng thái chấm chỉ xuất hiện tại các task cần Giáo viên chấm.</p><p class="progress-resize-tip">Kéo cạnh dưới của bảng để điều chỉnh số buổi muốn xem.</p><div class="table-wrap progress-table-panel"><table class="class-progress-table" style="--student-count:${classStudents.length}"><thead><tr><th>Bài tập / deadline</th>${classStudents.map(studentHeader).join('')}</tr></thead><tbody>${rows.map(task=>`<tr><td title="${escape(task.title)}"><b>B${task.session} · ${escape(compactProgressTaskName(task))}</b><small>HN: ${task.deadline?date(task.deadline).slice(0,10):task.pathwayOnly?'Cuối khóa':'Theo lịch lớp'}</small>${task.source==='teacher_extra'?'<small>Bài GV giao thêm</small>':''}</td>${classStudents.map(student=>{const value=submissionStatusFor(student.id,task,classId),feedbackEligible=needsTeacherMarking(task),marked=feedbackEligible&&Boolean(markingStatusFor(student.id,task.id,classId)),canMark=state.role==='teacher'&&feedbackEligible&&['submitted','late'].includes(value);return `<td><div class="progress-cell"><div class="progress-status-pair"><span class="cell-status ${value==='submitted'?'on':value==='late'?'late':'missing'}">${labels[value]}</span>${feedbackEligible?`<small class="marking-state ${marked?'marked':'pending'}">${marked?'Đã chấm':'Chưa chấm'}</small>`:''}</div>${canMark?button('Chấm bài','open-class-submission','outline',`data-id="${task.id}" data-student-id="${student.id}" data-class-id="${classId}"`):''}</div></td>`}).join('')}</tr>`).join('')}</tbody></table></div>`;};
  // The home queue is deliberately built from live submissions, never from
  // the curriculum's task list. A task cannot enter the teacher queue until
  // its learner has actually submitted it and it still needs feedback.
  teacherModule?.installMarkingHome(sharedScope);
  let activeCommentLinkPair=null,commentLinkClearTimer=null,commentLinkResizeObserver=null;
  const commentLinkSelectors={anchor:'#teacher-essay .comment-anchor[data-comment-id],#teacher-essay [data-comment-id]',card:'#comment-list article[data-comment-id],.readonly-comments article[data-comment-id]'};
  const resolveCommentLinkPair=node=>{
    const anchor=node?.closest?.(commentLinkSelectors.anchor),card=node?.closest?.(commentLinkSelectors.card),id=anchor?.dataset.commentId||card?.dataset.commentId;
    if(!id)return null;
    const linkedAnchor=anchor||[...document.querySelectorAll(commentLinkSelectors.anchor)].find(item=>item.dataset.commentId===id);
    const linkedCard=card||[...document.querySelectorAll(commentLinkSelectors.card)].find(item=>item.dataset.commentId===id);
    return linkedAnchor&&linkedCard?{anchor:linkedAnchor,card:linkedCard,id}:null;
  };
  const commentLinkColor=(anchor,card)=>{
    const candidate=card?.dataset.highlightColor||anchor?.dataset.highlightColor||anchor?.style.backgroundColor||'#fff3a8';
    return typeof CSS!=='undefined'&&CSS.supports('color',candidate)?candidate:'#fff3a8';
  };
  const clearCommentLink=()=>{
    activeCommentLinkPair?.anchor.classList.remove('comment-link-hover');
    activeCommentLinkPair?.card.classList.remove('comment-link-hover');
    activeCommentLinkPair?.anchor.style.removeProperty('--comment-highlight');
    activeCommentLinkPair?.card.style.removeProperty('--comment-highlight');
    commentLinkResizeObserver?.disconnect();commentLinkResizeObserver=null;
    document.querySelector('#ipu-comment-link-overlay')?.remove();activeCommentLinkPair=null;
  };
  const drawCommentLink=()=>{
    const pair=activeCommentLinkPair;
    if(!pair||!pair.anchor.isConnected||!pair.card.isConnected||!window.matchMedia('(min-width:1101px)').matches){
      document.querySelector('#ipu-comment-link-overlay')?.remove();return;
    }
    const anchorRect=[...pair.anchor.getClientRects()].find(rect=>rect.width>0&&rect.height>0),cardRect=pair.card.getBoundingClientRect();
    if(!anchorRect||cardRect.width<=0||cardRect.height<=0||cardRect.bottom<0||cardRect.top>innerHeight){document.querySelector('#ipu-comment-link-overlay')?.remove();return;}
    const editor=pair.anchor.closest('#teacher-essay'),toolbar=editor?.closest('.teacher-editor,.teacher-speaking-workspace')?.querySelector('.toolbar,.speaking-toolbar'),toolbarBottom=toolbar?.getBoundingClientRect().bottom||0;
    if(anchorRect.bottom<=toolbarBottom||anchorRect.top>=innerHeight||anchorRect.bottom<=0){document.querySelector('#ipu-comment-link-overlay')?.remove();return;}
    const cardOnRight=cardRect.left>=anchorRect.right;
    const x1=cardOnRight?anchorRect.right-1:anchorRect.left+1,y1=anchorRect.bottom-1;
    const x2=cardOnRight?cardRect.left-5:cardRect.right+5,y2=cardRect.top+Math.min(22,cardRect.height/2);
    if(Math.abs(x2-x1)<12){document.querySelector('#ipu-comment-link-overlay')?.remove();return;}
    let svg=document.querySelector('#ipu-comment-link-overlay');
    if(!svg){
      svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.id='ipu-comment-link-overlay';svg.setAttribute('aria-hidden','true');svg.setAttribute('preserveAspectRatio','none');
      const halo=document.createElementNS(svg.namespaceURI,'path'),core=document.createElementNS(svg.namespaceURI,'path');halo.classList.add('comment-link__halo');core.classList.add('comment-link__core');svg.append(halo,core);document.body.append(svg);
    }
    svg.setAttribute('viewBox',`0 0 ${innerWidth} ${innerHeight}`);svg.style.clipPath=`inset(${Math.max(0,toolbarBottom)}px 0 0 0)`;
    svg.style.setProperty('--comment-highlight',commentLinkColor(pair.anchor,pair.card));
    const bend=Math.max(18,Math.min(96,Math.abs(x2-x1)*.42)),direction=x2>=x1?1:-1;
    const path=`M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1+direction*bend).toFixed(1)} ${y1.toFixed(1)}, ${(x2-direction*bend).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    svg.querySelectorAll('path').forEach(node=>{node.setAttribute('d',path);node.style.strokeDashoffset='0';});
    const core=svg.querySelector('.comment-link__core');core.style.strokeDasharray='2 7';
    svg.classList.remove('is-drawing');void svg.getBoundingClientRect();svg.classList.add('is-drawing');
  };
  const activateCommentLink=node=>{
    clearTimeout(commentLinkClearTimer);commentLinkClearTimer=null;
    const pair=resolveCommentLinkPair(node);if(!pair)return;
    if(activeCommentLinkPair?.anchor===pair.anchor&&activeCommentLinkPair?.card===pair.card){drawCommentLink();return;}
    clearCommentLink();activeCommentLinkPair=pair;const color=commentLinkColor(pair.anchor,pair.card);pair.anchor.style.setProperty('--comment-highlight',color);pair.card.style.setProperty('--comment-highlight',color);pair.anchor.classList.add('comment-link-hover');pair.card.classList.add('comment-link-hover');
    commentLinkResizeObserver=typeof ResizeObserver==='function'?new ResizeObserver(drawCommentLink):null;
    commentLinkResizeObserver?.observe(pair.anchor);commentLinkResizeObserver?.observe(pair.card);
    const editor=pair.anchor.closest('#teacher-essay');if(editor)commentLinkResizeObserver?.observe(editor);
    drawCommentLink();
  };
  const deferCommentLinkClear=()=>{clearTimeout(commentLinkClearTimer);commentLinkClearTimer=setTimeout(clearCommentLink,160);};
  document.addEventListener('pointerover',event=>{if(event.target.closest?.(commentLinkSelectors.anchor)||event.target.closest?.(commentLinkSelectors.card))activateCommentLink(event.target);},true);
  document.addEventListener('pointerout',event=>{
    const pair=activeCommentLinkPair;if(!pair)return;
    const related=event.relatedTarget;
    if(related&&(pair.anchor.contains(related)||pair.card.contains(related)))return;
    if(event.target===pair.anchor||event.target===pair.card||pair.anchor.contains(event.target)||pair.card.contains(event.target))deferCommentLinkClear();
  },true);
  document.addEventListener('focusin',event=>{if(event.target.closest?.(commentLinkSelectors.anchor)||event.target.closest?.(commentLinkSelectors.card))activateCommentLink(event.target);},true);
  document.addEventListener('focusout',event=>{if(activeCommentLinkPair&&(activeCommentLinkPair.anchor.contains(event.target)||activeCommentLinkPair.card.contains(event.target)))deferCommentLinkClear();},true);
  document.addEventListener('scroll',()=>{if(activeCommentLinkPair)requestAnimationFrame(drawCommentLink);},true);
  window.addEventListener('resize',()=>{if(activeCommentLinkPair)requestAnimationFrame(drawCommentLink);});
  document.addEventListener('click',event=>{
    const focusFeedbackComment=comment=>{
      if(!comment)return;
      document.querySelectorAll('.readonly-comments article.comment-focus').forEach(article=>article.classList.remove('comment-focus'));
      comment.classList.add('comment-focus');
      const pane=comment.closest('.readonly-comments');
      if(pane){
        const paneRect=pane.getBoundingClientRect(),commentRect=comment.getBoundingClientRect();
        const top=pane.scrollTop+commentRect.top-paneRect.top-(pane.clientHeight-commentRect.height)/2;
        pane.scrollTo({top:Math.max(0,top),behavior:'smooth'});
      }else comment.scrollIntoView({block:'center',behavior:'smooth'});
      setTimeout(()=>comment.classList.remove('comment-focus'),2400);
    };
    const action=event.target.closest('[data-action]');
    if(action?.dataset.action==='add-comment'){
      const selection=window.getSelection(),editor=document.querySelector('#teacher-essay');
      const selectedRanges=teacherFeedbackRangesFor(editor),ranges=selectedRanges.length?selectedRanges:(selection?.rangeCount?[selection.getRangeAt(0).cloneRange()]:[]),selectedTexts=ranges.map(range=>range.toString().trim()).filter(Boolean);
      if(!editor||!ranges.length||!selectedTexts.length){event.stopImmediatePropagation();notify('Hãy bôi chọn đoạn văn trước khi thêm comment.');return;}
      event.stopImmediatePropagation();
      const id=`comment-${Date.now()}`,highlightColor=state.activeHighlight||'#fff3a8';
      const wrapRange=(range)=>{
        const walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT),segments=[];
        while(walker.nextNode()){
          const node=walker.currentNode;if(!range.intersectsNode(node)||node.parentElement?.closest('[contenteditable="false"]'))continue;
          const start=node===range.startContainer?range.startOffset:0,end=node===range.endContainer?range.endOffset:node.length;
          if(end>start)segments.push({node,start,end});
        }
        for(let index=segments.length-1;index>=0;index--){
          const {node,start,end}=segments[index],selected=start?node.splitText(start):node;
          if(end-start<selected.length)selected.splitText(end-start);
          const marker=document.createElement('mark');marker.dataset.commentId=id;marker.dataset.highlightColor=highlightColor;marker.style.backgroundColor=highlightColor;marker.className='comment-anchor';selected.replaceWith(marker);marker.append(selected);
        }
      };
      const rangesToWrap=[...ranges].sort(compareFeedbackRanges).reverse();rangesToWrap.forEach(wrapRange);
      clearTeacherFeedbackMultiSelection({keepNative:false});
      const list=document.querySelector('#comment-list'),teacherName=escape(state.accountName||current().name||'Giáo viên');
      // The empty-state copy is rendered only for an empty saved list. Once
      // the teacher starts a new comment, remove it immediately.
      list?.querySelector('.muted')?.remove();
      const selectedTextValue=selectedTexts.length>1?JSON.stringify(selectedTexts):selectedTexts[0];
      list?.insertAdjacentHTML('beforeend',`<article data-comment-id="${id}" data-anchor-id="${id}" data-selected-text="${escape(selectedTextValue)}" data-highlight-color="${escape(highlightColor)}" class="comment-draft"><div class="comment-meta"><b>${teacherName}</b><button class="plain delete-comment" data-action="delete-comment" data-comment-id="${id}" aria-label="Xóa comment" title="Xóa comment"><i class=ic-trash></i></button></div><div class="inline-comment" contenteditable="true" role="textbox" aria-label="Comment của giáo viên, có thể sửa trực tiếp" data-placeholder="Nhập comment. Bạn có thể chọn comment cũ và sửa trực tiếp."></div></article>`);
      list?.querySelector(`[data-comment-id="${id}"] .inline-comment`)?.focus();
      return;
    }
    if(action?.dataset.action==='delete-comment'){
      event.stopImmediatePropagation();const id=action.dataset.commentId;
      document.querySelector(`#comment-list [data-comment-id="${id}"]`)?.remove();
      document.querySelectorAll(`#teacher-essay [data-comment-id="${id}"]`).forEach(node=>{
        // New comments are wrapped in <mark>. Unwrap it completely so a
        // deleted comment cannot leave its yellow highlight behind. Older
        // records may use a span/font fallback, where removing its visual
        // styling is the safe equivalent.
        if(node.tagName==='MARK'){
          node.replaceWith(...node.childNodes);
          return;
        }
        node.classList.remove('comment-anchor','comment-focus');
        delete node.dataset.commentId;
        node.style.removeProperty('background-color');
        node.style.removeProperty('background');
      });
      return;
    }
    // Learner feedback uses a read-only comments sidebar rather than the
    // teacher's #comment-list editor. Both must activate the matching mark.
    const comment=event.target.closest('#comment-list article[data-comment-id], .readonly-comments article[data-comment-id]');
    if(comment&&!event.target.closest('[contenteditable="true"]')){
      const anchor=document.querySelector(`#teacher-essay [data-comment-id="${comment.dataset.commentId}"]`);
      if(anchor){document.querySelectorAll('#teacher-essay .comment-focus').forEach(node=>node.classList.remove('comment-focus'));anchor.classList.add('comment-focus');anchor.scrollIntoView({block:'center',behavior:'smooth'});setTimeout(()=>anchor.classList.remove('comment-focus'),2400);}
    }
    // The relationship works both ways. Clicking the marked passage now
    // brings its matching feedback into the middle of the comments column,
    // which is especially useful when an essay has several annotations.
    const marker=event.target.closest('#teacher-essay .feedback-comment-marker');
    const anchor=event.target.closest('#teacher-essay .comment-anchor[data-comment-id]')||(marker?.previousElementSibling?.matches('.comment-anchor[data-comment-id]')?marker.previousElementSibling:null);
    if(anchor){
      const commentId=anchor.dataset.commentId;
      const linkedComment=[...document.querySelectorAll('#comment-list article[data-comment-id],.readonly-comments article[data-comment-id]')]
        .find(article=>article.dataset.commentId===commentId);
      focusFeedbackComment(linkedComment);
    }
  },true);
  teacherModule?.installEssayHighlighting(sharedScope);
  // Student task modes are explicit. The visual workflow is no longer inferred
  // from the broad Speaking/Writing label alone.
  let submissionModeFor = task => {
    if(task.submissionMode)return task.submissionMode;
    if(task.id==='ws-1-1')return 'folder_link';
    if(['ws-2-2','ws-3-3'].includes(task.id))return 'document';
    if(task.type==='quizlet')return 'quizlet_completion';
    if(task.type==='wt1')return 'writing_task_1';
    if(task.type==='wt2')return 'writing_task_2';
    return 'speaking_video';
  };
  const shortTaskTitle = task => {
    const mode=submissionModeFor(task),title=String(task.title||'');
    if(mode==='folder_link')return 'Tạo folder BTVN';
    if(task.id==='ws-2-2')return 'Personal Portrait · 10 câu đầu';
    if(task.id==='ws-3-3')return 'Personal Portrait · 10 câu sau';
    if(mode==='quizlet_completion')return title.includes('Entertainment')?'Quizlet · Entertainment':'Học Quizlet';
    if(title.includes('Khắc Sâu'))return 'Khắc Sâu Mãi Mãi';
    if(title.includes('Quay video'))return title.includes('Part 3')?'Video · Part 3':title.includes('Part 2')?'Video · Part 2':title.includes('AI')?'Video AI':'Quay video';
    if(mode==='writing_task_1')return title.replace('Viết hoàn chỉnh bài ','').replace('Hoàn thành bài tập viết ','Luyện ');
    if(mode==='writing_task_2')return title.replace('Viết hoàn chỉnh bài ','').replace('Hoàn thành bài tập ','');
    return title.length>32?`${title.slice(0,30)}…`:title;
  };
  const courseWithCompactTasks = course;
  course = function(){
    const classId=currentStudentClassId(),studentId=currentStudentId(),record=database.classes.find(item=>item.id===classId),sessions=Array.from({length:record?.sessionCount||42},(_,index)=>index+1),classTasks=classCurriculumTasks(classId).filter(task=>!task.pathwayOnly||enrollmentCategory(studentId,classId)==='learning_path');
    const taskCard=task=>{const status=submissionStatusFor(studentId,task,classId),completed=status==='submitted',mode=submissionModeFor(task),due=date(dueFor(task,classId)).slice(0,10),selfComplete=['quizlet_completion','resource_completion','self_completion'].includes(mode),isSlideResource=mode==='resource_completion'&&Boolean(slidePreviewUrl(task.resource?.url)),openLabel=mode==='quizlet_completion'?'Mở Quizlet':isSlideResource?'Mở slide':'Mở tài liệu',selfAction=mode==='self_completion'?button(completed?'<i class=ic-check></i> Đã hoàn thành':'Đánh dấu là đã hoàn thành','complete-self-task',completed?'outline':'primary',`data-id="${task.id}" data-class-id="${classId}" ${completed?'disabled aria-pressed="true"':'aria-pressed="false"'}`):`${button(openLabel,'open-task','outline',`data-id="${task.id}"`)}${button(completed?'Đã hoàn thành':'Đánh dấu hoàn thành','complete-self-task','outline',`data-id="${task.id}" data-class-id="${classId}"`)}`,action=selfComplete?`<div class="student-task-actions">${selfAction}</div>`:button(mode==='folder_link'?'Nộp link':mode==='document'?'Mở tài liệu':mode==='speaking_video'?'Mở bài':'Làm bài','open-task','outline',`data-id="${task.id}"`);return `<article class="student-task-card ${completed?'is-complete':''}"><div><b title="${escape(task.title)}">${completed?'<i class="completion-check" aria-hidden="true"><i class=ic-check></i></i>':''}<span class="task-name-text">${escape(shortTaskTitle(task))}</span></b><small>${completed?'Đã hoàn thành':status==='late'?'Nộp muộn':'Chưa hoàn thành'}</small></div><span class="compact-deadline">Hạn nộp <strong>${due}</strong></span>${action}</article>`;};
    const progress=(label,matcher,tone)=>{const list=classTasks.filter(matcher),done=list.filter(task=>['submitted','late'].includes(submissionStatusFor(studentId,task,classId))).length,pct=list.length?Math.round(done/list.length*100):0;return `<div class="course-skill-progress ${tone}"><div><b>${label}</b><span>${done}/${list.length}</span></div><i><em style="width:${pct}%"></em></i></div>`;};
    const resourceMarkup=classResourceFolderFromLibrary(classId,false).replace('sticky-resource-row','course-resource-inline');
    const sessionData=sessions.map(session=>{const list=classTasks.filter(task=>task.session===session),completed=list.filter(task=>['submitted','late'].includes(submissionStatusFor(studentId,task,classId))).length,tone=list.some(task=>submissionStatusFor(studentId,task,classId)==='late')?'overdue':completed===list.length&&list.length?'completed':completed?'in-progress':'upcoming';return {session,list,completed,tone};});
    const selectedSession=Number(state.selectedStudentCourseSession)||null;
    const selected=sessionData.find(item=>item.session===selectedSession);
    return `<section class="course-overview"><div class="course-overview-copy"><p class="eyebrow">HỌC VIÊN / KHÓA HỌC</p><h1>${escape(database.curricula[record?.curriculumId]?.name||'Khóa học')}</h1><p>${escape(record?.name||'Lớp của bạn')} · ${sessions.length} buổi</p><div class="course-progress-row">${progress('Speaking',task=>task.type==='speaking','speaking')}${progress('Writing Task 1',task=>task.type==='wt1','task-one')}${progress('Writing Task 2',task=>task.type==='wt2','task-two')}</div></div>${resourceMarkup}</section><div class="student-course-browser"><aside class="student-course-sidebar"><div class="student-course-sidebar-title"><b>Buổi học</b><small>${sessions.length} buổi · Chọn Buổi để xem bài tập</small><div class="session-jump-control"><label><span>Đi tới buổi</span><input type="number" min="1" inputmode="numeric" placeholder="VD: 25" data-student-course-jump aria-label="Đi tới Buổi"></label><button type="button" class="plain" data-action="jump-to-student-course-session" aria-label="Đi tới Buổi">→</button></div></div><div class="student-course-picker">${sessionData.map(item=>`<button class="student-course-option session-status-${item.tone} ${selectedSession===item.session?'active':''}" data-action="select-student-course-session" data-session="${item.session}"><span><b>Buổi ${item.session}</b><small>${escape(sessionName(item.session))}</small></span><em>${item.list.length?`${item.completed}/${item.list.length}`:'—'}</em></button>`).join('')}</div></aside><section class="student-course-detail ${selected?'has-selection':''}">${selected?`<header class="session-status-${selected.tone}"><div><p class="eyebrow">BUỔI ${selected.session}</p><h2>${escape(sessionName(selected.session))}</h2><span>${selected.list.length?`${selected.completed}/${selected.list.length} task hoàn thành`:'Chưa cập nhật nội dung'}</span></div><button class="plain student-course-close" data-action="select-student-course-session" data-session="${selected.session}" aria-label="Đóng Buổi" title="Đóng Buổi">×</button></header><div class="student-course-task-list">${selected.list.length?selected.list.map(taskCard).join(''):'<p class="empty">Nội dung của Buổi này đang được Team học thuật cập nhật.</p>'}</div>`:`<div class="student-course-empty"><span>←</span><div><b>Chọn một Buổi để xem bài tập</b><p>Tiến độ màu của từng Buổi vẫn hiển thị trong danh sách bên trái.</p></div></div>`}</section></div>`;
  };
  // The learner course is intentionally a study notebook, not a dashboard.
  // The default notebook page follows the next scheduled class meeting. A
  // manual choice is kept only for this open app session; a fresh login/load
  // recalculates it from the class calendar.
  const notebookDateFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh'});
  const notebookDayKey = () => notebookDateFormatter.format(new Date());
  const nextScheduledNotebookSession = (classId,fallbackSession) => {
    const today=notebookDayKey(),dates=sessionDates(classId),nextIndex=dates.findIndex(sessionDate=>notebookDateFormatter.format(sessionDate)>=today);
    return nextIndex>=0?nextIndex+1:fallbackSession;
  };
  const notebookPageFor = (studentId,classId,latestSession) => {
    const memoryKey=`${studentId}:${classId}`;
    if(state.notebookMemoryKey!==memoryKey){
      state.notebookMemoryKey=memoryKey;
      state.notebookSession=latestSession;
    }
    return state.notebookSession||latestSession;
  };
  const rememberNotebookPage = (studentId,classId,session) => {
    state.notebookSession=session;
  };
  const studentExtraTypeOptions=[['wt1','Writing Task 1','Dán link Google Docs · ảnh đề không bắt buộc'],['wt2','Writing Task 2','Nhập đề và dán link Google Docs'],['speaking','Speaking · Video','Nhập câu hỏi và dán link video của bạn']];
  const extraTitleSuggestion=(type,prompt='')=>{
    const excerpt=String(prompt||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,48);
    if(type==='wt1')return `Writing Task 1 · Bài ${new Intl.DateTimeFormat('vi-VN',{day:'2-digit',month:'2-digit'}).format(new Date())}`;
    return `${type==='wt2'?'Writing Task 2':'Speaking'}${excerpt?` · ${excerpt}${prompt.length>48?'…':''}`:''}`;
  };
  const studentExtraDraftKey=type=>`ipu-student-extra-draft:${currentStudentId()}:${currentStudentClassId()}:${type}`;
  const loadStudentExtraDraft=type=>{
    try{
      const saved=JSON.parse(localStorage.getItem(studentExtraDraftKey(type))||'null');
      if(saved&&saved.type===type)return {...saved,files:[]};
    }catch{}
    return {type,title:extraTitleSuggestion(type),files:[],prompt:'',answer:'',videoUrl:'',elapsedSeconds:0};
  };
  const saveStudentExtraDraftLocally=(draft=state.studentExtraDraft)=>{
    if(!draft||!['wt1','wt2','speaking'].includes(draft.type))return;
    try{
      localStorage.setItem(studentExtraDraftKey(draft.type),JSON.stringify({type:draft.type,title:draft.title||'',prompt:draft.prompt||'',answer:draft.answer||'',videoUrl:draft.videoUrl||'',elapsedSeconds:Math.max(0,Math.floor(Number(draft.elapsedSeconds)||0)),updatedAt:new Date().toISOString()}));
    }catch{}
  };
  const studentExtraWritingEditor=draft=>{
    const wordGuidance='Không yêu cầu số từ tối thiểu';
    const wordCounter='0 từ';
    const taskPrompt=draft.type==='wt2'?`<label class="student-extra-task-prompt"><span>Đề bài Task 2 <small>(phải điền đề)</small></span><textarea data-extra-prompt required rows="4" placeholder="Nhập hoặc dán đề bài Task 2…">${escape(draft.prompt||'')}</textarea></label>`:'';
    const taskTitle=draft.type==='wt2'?`<label class="student-extra-field student-extra-task-title"><span>Tên bài <small>· bạn có thể sửa</small></span><input data-extra-title maxlength="160" value="${escape(draft.title||'')}" placeholder="Đặt tên để dễ tìm lại"></label>`:'';
    return `<section class="editor student-extra-writing-editor ${draft.type==='wt2'?'student-extra-writing-editor--task2':''}" aria-label="Bài viết của bạn">${taskTitle}<div class="student-extra-writing-head"><div><b>${draft.type==='wt1'?'Bài viết Task 1':'Bài viết Task 2'}</b><small>Nháp tự lưu trên thiết bị · ${wordGuidance}</small></div><span class="timer" data-extra-writing-timer><i class=ic-clock></i> 00:00</span></div>${taskPrompt}<div class="toolbar" role="toolbar" aria-label="Định dạng bài viết"><button type="button" data-format="bold" aria-label="In đậm"><b>B</b></button><button type="button" data-format="italic" aria-label="In nghiêng"><i>I</i></button><button type="button" data-format="underline" aria-label="Gạch chân"><u>U</u></button><button type="button" data-format="insertUnorderedList">• Danh sách</button><button type="button" data-format="undo" aria-label="Hoàn tác"><i class=ic-undo></i></button><button type="button" data-format="redo" aria-label="Làm lại"><i class=ic-redo></i></button><span>Bài viết của bạn</span></div><div contenteditable="true" id="essay" class="essay" lang="en" spellcheck="true" data-extra-answer data-placeholder="Bắt đầu viết bài của bạn tại đây…">${draft.answer||''}</div><footer><span data-extra-save-status>● Nháp được lưu trên thiết bị</span><div><b data-extra-word-count>${wordCounter}</b><small data-extra-word-hint></small></div><button type="button" class="btn outline" data-action="save-student-extra-draft">Lưu nháp</button></footer></section>`;
  };
  const initStudentExtraWriting=()=>{
    const editor=document.querySelector('[data-extra-answer]'),draft=state.studentExtraDraft;
    if(!editor||!draft||!['wt1','wt2'].includes(draft.type))return;
    clearInterval(window.ipuExtraWritingTimer);
    clearInterval(window.ipuTimer);
    clearInterval(window.ipuWritingDurationInterval);
    clearInterval(window.ipuWritingDurationSaveInterval);
    const refreshCount=()=>{
      const count=(editor.innerText.match(/\S+/g)||[]).length;
      const indicator=document.querySelector('[data-extra-word-count]');
      if(indicator)indicator.textContent=`${count} từ`;
      return count;
    };
    const refreshTimer=()=>{
      const timer=document.querySelector('[data-extra-writing-timer]');
      if(timer)timer.innerHTML=`<i class=ic-clock></i> ${formatWritingDuration(draft.elapsedSeconds||0)}`;
    };
    refreshCount();refreshTimer();
    window.ipuExtraWritingTimer=window.setInterval(()=>{
      if(state.route!=='course'||!state.studentExtraInbox||!state.studentExtraCompose||!document.querySelector('[data-extra-answer]')){
        saveStudentExtraDraftLocally(draft);
        clearInterval(window.ipuExtraWritingTimer);
        return;
      }
      if(document.visibilityState==='hidden')return;
      draft.elapsedSeconds=(Number(draft.elapsedSeconds)||0)+1;
      refreshTimer();
      if(draft.elapsedSeconds%10===0)saveStudentExtraDraftLocally(draft);
    },1000);
  };
  const studentExtraComposer=()=>{
    const draft=state.studentExtraDraft||loadStudentExtraDraft('wt1');
    const options=studentExtraTypeOptions.map(([type,label,help])=>`<button type="button" class="student-extra-type ${draft.type===type?'is-active':''}" data-action="choose-student-extra-type" data-type="${type}"><b>${escape(label)}</b><small>${escape(help)}</small></button>`).join('');
    const docsField=`${draft.type==='wt2'?`<label class="student-extra-field student-extra-task-title"><span>Tên bài <small>· bạn có thể sửa</small></span><input data-extra-title maxlength="160" value="${escape(draft.title||'')}" placeholder="Đặt tên để dễ tìm lại"></label><label class="student-extra-task-prompt"><span>Đề bài Task 2 <small>(phải điền đề)</small></span><textarea data-extra-prompt required rows="4" placeholder="Nhập hoặc dán đề bài Task 2…">${escape(draft.prompt||'')}</textarea></label>`:''}<label class="writing-docs-url-field student-extra-docs">Link Google Docs của bài viết<input data-extra-docs-link type="url" inputmode="url" value="${escape(draft.docsUrl||'')}" placeholder="https://docs.google.com/document/d/.../edit"><small>Viết bài trên Google Docs, bật chia sẻ "Bất kỳ ai có đường liên kết" với quyền Người nhận xét, rồi dán link vào đây.</small></label>`;
    const work=draft.type==='wt1'?`<label class="student-extra-upload" data-student-extra-drop><input type="file" accept="image/png,image/jpeg,image/webp" multiple data-student-extra-files><span class="student-extra-upload__icon">＋</span><b>Kéo ảnh vào đây hoặc bấm để chọn ảnh</b><small>Không bắt buộc · PNG, JPG hoặc WebP · tối đa 12 MB mỗi ảnh</small></label><div class="student-extra-previews">${draft.files.map((file,index)=>`<button type="button" data-action="zoom-student-extra-image" data-index="${index}" title="Xem ảnh lớn"><img src="${file.preview}" alt="Ảnh bài làm ${index+1}"><span>Ảnh ${index+1} · bấm để phóng to</span><i data-action="remove-student-extra-image" data-index="${index}" aria-label="Xóa ảnh">×</i></button>`).join('')}</div>${docsField}`:draft.type==='wt2'?docsField:`<label class="student-extra-field"><span>Câu hỏi Speaking</span><textarea data-extra-prompt rows="4" placeholder="Nhập câu hỏi / cue card…">${escape(draft.prompt)}</textarea></label><label class="student-extra-field"><span>Link video của bạn</span><input data-extra-video type="url" value="${escape(draft.videoUrl)}" placeholder="Dán link video YouTube / Google Drive"></label>`;
    const standaloneTitle=draft.type==='wt2'?'':`<label class="student-extra-field"><span>Tên bài <small>· bạn có thể sửa</small></span><input data-extra-title maxlength="160" value="${escape(draft.title||'')}" placeholder="Đặt tên để dễ tìm lại"></label>`;
    return `<section class="student-extra-compose"><header><div><span class="eyebrow">BÀI NỘP THÊM</span><h2>Tạo bài để Giáo viên chấm</h2></div><button type="button" class="plain" data-action="close-student-extra-compose" aria-label="Đóng">×</button></header><div class="student-extra-type-grid">${options}</div>${standaloneTitle}<div class="student-extra-work ${draft.type==='wt2'?'is-task2':''}">${work}</div><footer><button type="button" class="btn outline" data-action="close-student-extra-compose">Hủy</button><button type="button" class="btn primary" data-action="submit-student-extra">Gửi Giáo viên chấm</button></footer></section>`;
  };
  const studentExtraSubmittedCounts=(studentId,classId)=>{
    const counts={speaking:0,wt1:0,wt2:0};
    (database.studentExtraTasks||[]).filter(task=>task.classId===classId&&task.ownerStudentId===studentId&&Object.hasOwn(counts,task.type)).forEach(task=>{
      if(submissionVersionsFor(studentId,task,classId).length)counts[task.type]+=1;
    });
    return counts;
  };
  const studentExtraCountPills=(studentId,classId)=>{
    const counts=studentExtraSubmittedCounts(studentId,classId);
    return `<span class="notebook-extra-counts" aria-label="Bài đã nộp thêm"><span class="is-speaking" aria-label="Speaking">Speak <b>${counts.speaking}</b></span><span class="is-wt1" aria-label="Writing Task 1">Task 1 <b>${counts.wt1}</b></span><span class="is-wt2" aria-label="Writing Task 2">Task 2 <b>${counts.wt2}</b></span></span>`;
  };
  const studentExtraButton=(studentId,classId,active=false)=>`<button type="button" class="notebook-bookmark notebook-bookmark--extra ${active?'active':''}" data-action="open-student-extra-inbox" aria-current="${active?'page':'false'}"><b>Nộp bài thêm</b>${studentExtraCountPills(studentId,classId)}</button>`;
  const studentExtraInboxPage=(studentId,classId)=>{
    const mine=(database.studentExtraTasks||[]).filter(task=>task.classId===classId&&task.ownerStudentId===studentId).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
    if(state.studentExtraViewing){const task=mine.find(item=>item.id===state.studentExtraViewing),versions=task?submissionVersionsFor(studentId,task,classId):[],version=versions[0];if(task&&version)return `<section class="student-extra-detail"><button class="plain" data-action="back-student-extra-inbox">← Hòm thư bài nộp thêm</button><p class="eyebrow">${escape(skill[task.type]?.label||'BÀI NỘP THÊM')}</p><h2>${escape(task.title)}</h2>${version.promptText?`<article><b>${task.type==='wt2'?'Đề bài':task.type==='speaking'?'Câu hỏi Speaking':'Ghi chú'}</b><p>${escape(version.promptText)}</p></article>`:''}${task.type==='wt1'?`<div class="student-extra-detail-images">${version.signedExtraImages.map((item,index)=>item.url?`<button data-action="zoom-student-extra-url" data-url="${escape(item.url)}"><img src="${escape(item.url)}" alt="Ảnh bài nộp ${index+1}"></button>`:'').join('')}</div>`:''}${version.text?`<article class="student-extra-answer"><b>Bài viết</b><div>${version.text}</div></article>`:''}${version.submittedLinkUrl?`<a class="btn outline" href="${escape(version.submittedLinkUrl)}" target="_blank" rel="noopener">Mở bài trên Google Docs <i class=ic-ext></i></a><p class="student-extra-sent">Giáo viên sửa bài và nhận xét ngay trong Google Docs này.</p>`:''}${version.submittedVideoUrl?`<a class="btn outline" href="${escape(version.submittedVideoUrl)}" target="_blank" rel="noopener">Mở video đã gửi <i class=ic-ext></i></a>`:''}<p class="student-extra-sent">Đã gửi ${escape(versionDate(version.submittedAt))} · Không thể sửa phiên bản đã gửi; bạn có thể tạo bài mới nếu cần bổ sung.</p></section>`;}
    return `<section class="student-extra-inbox"><header><div><span class="eyebrow">KHÔNG GẮN VỚI BUỔI HỌC</span><h2>Hòm thư nộp bài thêm</h2>${studentExtraCountPills(studentId,classId)}</div><button type="button" class="btn primary" data-action="new-student-extra">＋ Tạo bài nộp</button></header>${state.studentExtraCompose?studentExtraComposer():`<div class="student-extra-list">${mine.map(task=>{const status=submissionStatusFor(studentId,task,classId),latest=submissionVersionsFor(studentId,task,classId)[0],marked=Boolean(markingStatusFor(studentId,task.id,classId));return `<article class="student-extra-item--${escape(task.type)}"><span class="student-extra-kind is-${escape(task.type)}">${escape(skill[task.type]?.label||task.type)}</span><b>${escape(task.title)}</b><small>${latest?`Đã gửi ${escape(versionDate(latest.submittedAt))}`:'Chưa gửi'}${marked?' · Đã có feedback':''}</small><button class="plain" data-action="view-student-extra" data-id="${escape(task.id)}">${status==='submitted'?'Xem bài đã gửi':'Mở bài'} →</button></article>`;}).join('')||`<div class="student-extra-empty"><span><i class=ic-sparkle></i></span><b>Chưa có bài nộp thêm</b><p>Bắt đầu bằng cách tạo Writing hoặc Speaking để Giáo viên chấm riêng.</p><button class="btn outline" data-action="new-student-extra">Tạo bài đầu tiên</button></div>`}</div>`}</section>`;
  };
  const nbCheckSvg='<svg class="nb-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  // Sổ tay chỉ để nộp bài: hạn nộp là chip có chữ ("Còn 2 ngày", "Trễ 3 ngày"), không dựa vào màu.
  const notebookDueInfo=(dueTimestamp,done)=>{
    const due=dueTimestamp?new Date(dueTimestamp):null;if(!due||!Number.isFinite(due.getTime()))return null;
    const text=new Intl.DateTimeFormat('vi-VN',{day:'2-digit',month:'2-digit',timeZone:'Asia/Ho_Chi_Minh'}).format(due),diff=due.getTime()-Date.now(),day=864e5;
    if(done)return {tone:'plain',label:`Hạn ${text}`};
    if(diff<0)return {tone:'late',label:`Trễ ${Math.max(1,Math.ceil(-diff/day))} ngày`,title:`Hạn nộp ${text}`};
    if(diff<day)return {tone:'soon',label:`Hạn ${text} · Hết hạn hôm nay`};
    const days=Math.ceil(diff/day);return {tone:days<=3?'soon':'ok',label:`Hạn ${text} · Còn ${days} ngày`};
  };
  const notebookTaskChips=(task,status,done,dueTimestamp)=>{
    if(status==='not_applicable')return '<small>Không cần làm · đã hoàn thành một đề</small>';
    const info=notebookDueInfo(dueTimestamp,done);
    const stateChip=done?`<span class="nb-chip nb-chip--done">${nbCheckSvg}${status==='late'?'Nộp muộn':'Đã nộp'}</span>`:'<span class="nb-chip nb-chip--none"><span aria-hidden="true">○</span> Chưa nộp</span>';
    return `<div class="nb-chips">${info?`<span class="nb-chip nb-chip--${info.tone}"${info.title?` title="${escape(info.title)}"`:''}>${info.tone==='late'?'<span aria-hidden="true">! </span>':''}${escape(info.label)}</span>`:''}${stateChip}</div>`;
  };
  const notebookSessionChips=(selected,studentId,classId)=>{
    if(!selected.units.length)return '<p>Nội dung đang được cập nhật</p>';
    let done=0,pending=0,overdue=0;
    selected.units.forEach(unit=>{
      const status=commitmentUnitStatusFor(studentId,unit,classId);
      if(status==='not_applicable')return;
      if(['submitted','late'].includes(status)){done++;return;}
      const dues=unit.tasks.map(task=>dueFor(task,classId)).filter(due=>due&&Number.isFinite(new Date(due).getTime())).map(due=>new Date(due).getTime());
      if(dues.length&&Math.min(...dues)<Date.now())overdue++;else pending++;
    });
    return `<div class="nb-chips nb-chips--head" aria-label="Tiến độ buổi này"><span class="nb-chip nb-chip--done">${nbCheckSvg}Đã nộp ${done}</span><span class="nb-chip nb-chip--none"><span aria-hidden="true">○</span> Chưa nộp ${pending}</span>${overdue?`<span class="nb-chip nb-chip--late"><span aria-hidden="true">! </span>Quá hạn ${overdue}</span>`:''}</div>`;
  };
  // L2-A: dải "Việc cần nộp" gom bài chưa nộp của mọi buổi, xếp theo hạn. Chỉ dùng dữ liệu đã có trong bộ nhớ, không gọi thêm máy chủ.
  const notebookNeedPanel=(sessionData,studentId,classId)=>{
    const submitMode=task=>task.type!=='quizlet'&&task.type!=='resource'&&!['self_completion','resource_completion'].includes(submissionModeFor(task));
    const rows=[];
    sessionData.forEach(item=>item.units.forEach(unit=>{
      const tasks=unit.tasks.filter(submitMode);if(!tasks.length)return;
      if(commitmentUnitStatusFor(studentId,unit,classId)!=='missing')return;
      const times=tasks.map(task=>dueFor(task,classId)).filter(due=>due&&Number.isFinite(new Date(due).getTime())).map(due=>new Date(due).getTime());
      if(!times.length)return;
      const group=choiceGroupMetaFor(tasks[0],classId);
      rows.push({session:item.session,at:Math.min(...times),title:group?group.label:shortTaskTitle(tasks[0])});
    }));
    if(!rows.length)return '';
    rows.sort((a,b)=>a.at-b.at);
    const shown=rows.slice(0,4),rest=rows.length-shown.length;
    return `<section class="nb-need" aria-label="Việc cần nộp"><h3>Việc cần nộp · ${rows.length}</h3>${shown.map(row=>{const info=notebookDueInfo(new Date(row.at).toISOString(),false);return `<button type="button" class="nb-need__row" data-action="select-notebook-session" data-session="${row.session}"><b>${escape(row.title)}</b><small>Buổi ${row.session}</small>${info?`<span class="nb-chips"><span class="nb-chip nb-chip--${info.tone}"${info.title?` title="${escape(info.title)}"`:''}>${info.tone==='late'?'<span aria-hidden="true">! </span>':''}${escape(info.label)}</span></span>`:''}</button>`;}).join('')}${rest>0?`<p class="nb-need__more">Còn ${rest} bài khác cần nộp</p>`:''}</section>`;
  };
  course = function(){
    const classId=currentStudentClassId(),studentId=currentStudentId(),record=database.classes.find(item=>item.id===classId),sessionCount=record?.sessionCount||database.curricula[record?.curriculumId]?.sessions||42;
    const sessions=Array.from({length:sessionCount},(_,index)=>index+1),tasksForClass=classCurriculumTasks(classId).filter(task=>!task.pathwayOnly||enrollmentCategory(studentId,classId)==='learning_path');
    const scheduledSession=nextScheduledNotebookSession(classId,record?.currentSession||sessionCount);
    const selectedSession=Math.min(sessionCount,Math.max(1,notebookPageFor(studentId,classId,scheduledSession)));
    const sessionData=sessions.map(session=>{const list=tasksForClass.filter(task=>task.session===session),units=commitmentTaskUnits(list.filter(task=>task.commitmentEligible!==false)),completed=units.filter(unit=>['submitted','late'].includes(commitmentUnitStatusFor(studentId,unit,classId))).length;return {session,list,units,completed,ratio:units.length?completed/units.length:0,tone:completed===units.length&&units.length?'done':completed?'started':'todo'};});
    const selected=sessionData.find(item=>item.session===selectedSession)||sessionData[0],taskStatus=task=>submissionStatusFor(studentId,task,classId),isComplete=task=>['submitted','late'].includes(taskStatus(task));
    const taskButton=task=>{
      const mode=submissionModeFor(task),completed=isComplete(task),notNeeded=taskStatus(task)==='not_applicable'&&Boolean(choiceGroupMetaFor(task,classId)),resourceUrl=task.resource?.url||'';
      if(notNeeded)return '<span class="notebook-task-link is-unavailable" aria-disabled="true">Không cần làm · đã hoàn thành một đề</span>';
      if(task.type==='resource'&&slidePreviewUrl(resourceUrl))return `<button class="notebook-task-link" data-action="open-notebook-task" data-id="${escape(task.id)}">Xem slide</button>`;
      if(task.type==='quizlet')return `<div class="notebook-quizlet-actions">${resourceUrl?`<a class="notebook-task-link" href="${escape(resourceUrl)}" target="_blank" rel="noopener">Mở Quizlet <i class=ic-ext></i></a>`:'<span class="notebook-task-link is-unavailable" aria-disabled="true">Chưa có link Quizlet</span>'}${button(completed?'<i class=ic-check></i> Đã hoàn thành':'Đã học xong','complete-self-task',completed?'outline':'primary',`data-id="${escape(task.id)}" data-class-id="${escape(classId)}" ${completed?'disabled aria-pressed="true"':'aria-pressed="false"'}`)}</div>`;
      if(mode==='self_completion')return button(completed?'<i class=ic-check></i> Đã hoàn thành':'Đánh dấu là đã hoàn thành','complete-self-task',completed?'outline':'primary',`data-id="${escape(task.id)}" data-class-id="${escape(classId)}" ${completed?'disabled aria-pressed="true"':'aria-pressed="false"'}`);
      if(!task.requiresTeacherMarking&&['resource_completion'].includes(mode))return `${button(completed?'Đã hoàn thành':'Đánh dấu hoàn thành','complete-self-task','outline',`data-id="${task.id}" data-class-id="${classId}"`)}`;
      {const verb=completed?'Xem lại':mode==='folder_link'?'Nộp link':mode==='document'?'Mở tài liệu':mode==='rl_score'?'Nhập điểm Read–Lis':task.type==='speaking'?'Mở bài Speaking':'Làm bài Writing',label=`${verb}: ${shortTaskTitle(task)}`;return `<button class="notebook-task-link notebook-task-link--round" data-action="open-notebook-task" data-id="${escape(task.id)}" aria-label="${escape(label)}" title="${escape(verb)}"><span aria-hidden="true">${completed?'↺':'▶'}</span></button>`;}
    };
    const doneMemo=window.ipuNbDoneMemo||={},justDone=window.ipuNbJustDone||={},memoKey=`${studentId}:${classId}:${selected.session}`,doneNow=selected.list.filter(isComplete).map(task=>task.id);
    if(doneMemo[memoKey])doneNow.forEach(id=>{if(!doneMemo[memoKey].includes(id))justDone[id]=Date.now();});
    doneMemo[memoKey]=doneNow;
    const taskStrip=selected.list.map(task=>{
      const status=taskStatus(task),mode=submissionModeFor(task),group=choiceGroupMetaFor(task,classId),due=dueFor(task,classId);
      const dueTimestamp=due&&Number.isFinite(new Date(due).getTime())?new Date(due).toISOString():'';
      const dueDate=dueTimestamp?new Intl.DateTimeFormat('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(dueTimestamp)):'';
      const taskKind=normalizeTaskKind(task.taskKind||task.type,task);
      const actionHtml=taskButton(task),isRound=actionHtml.includes('notebook-task-link--round'),isJustDone=Date.now()-(justDone[task.id]||0)<1500;
      return `<article data-task-id="${escape(task.id)}" class="notebook-assignment ${isRound?'has-round':''} ${isJustDone?'is-just-done':''} ${task.type==='quizlet'?'is-quizlet':''} ${mode==='self_completion'?'is-self-study':''} ${group?'is-choice-option':''} ${isComplete(task)?'is-done':status==='late'?'is-late':status==='not_applicable'?'is-not-needed':''}" data-task-kind="${escape(taskKind)}"><div class="notebook-assignment__top"><div class="notebook-assignment__info">${group?`<span class="notebook-choice-label">${escape(group.label)} · Chọn 1 trong ${group.tasks.length}</span>`:`<span>${mode==='self_completion'?'Tự ôn':escape(classOverviewTaskTypeLabel(task))}</span>`}<b>${escape(shortTaskTitle(task))}</b>${notebookTaskChips(task,status,isComplete(task),dueTimestamp)}</div></div><div class="notebook-assignment__actions">${actionHtml}</div></article>`;
    }).join('')||'<p class="notebook-empty-strip">Buổi này chưa có bài tập cần thực hiện.</p>';
    const resourceButton=classResourceFolderFromLibrary(classId,false).replace('sticky-resource-row','notebook-resource-button');
    const isExtra=state.studentExtraInbox===true;
    let markup=`<section class="notebook-course-heading"><div><p class="eyebrow">HỌC VIÊN / SỔ TAY HỌC TẬP</p><div class="notebook-course-heading__title-row"><h1>Sổ tay học tập</h1><p class="notebook-course-class-code">${escape(record?.name||'Lớp của bạn')}</p></div></div>${resourceButton}</section><section class="learning-notebook" aria-label="Sổ tay học tập"><main class="learning-notebook__page">${isExtra?studentExtraInboxPage(studentId,classId):`${notebookNeedPanel(sessionData,studentId,classId)}<header class="notebook-page-head"><div><span>BUỔI ${selected.session}</span><h2>${escape(sessionName(selected.session))}</h2></div>${notebookSessionChips(selected,studentId,classId)}</header><div class="notebook-assignment-grid">${taskStrip}</div>`}</main><aside class="learning-notebook__bookmark-rail"><form class="notebook-session-jump" data-notebook-session-jump><label for="notebook-session-input">Đi tới buổi</label><input id="notebook-session-input" type="text" inputmode="numeric" pattern="[0-9]*" placeholder="Nhập số" aria-label="Nhập số buổi"></form>${studentExtraButton(studentId,classId,isExtra)}<nav class="learning-notebook__bookmarks student-notebook-ring-list" aria-label="Chọn buổi học">${sessionData.map(item=>`<button type="button" class="notebook-bookmark student-notebook-ring-option student-notebook-tile is-${item.tone} ${!isExtra&&item.session===selected.session?'active':''}" data-action="select-notebook-session" data-session="${item.session}" aria-current="${!isExtra&&item.session===selected.session?'page':'false'}" aria-label="Buổi ${item.session}: ${item.completed} trên ${item.units.length} bài đã hoàn thành"><span class="student-notebook-ring-center">B${item.session}</span>${learnerSessionDots(item.units,studentId,classId)}</button>`).join('')}</nav></aside></section>`;
    return markup;
  };
  document.head.insertAdjacentHTML('beforeend','<style id="student-choice-groups">.notebook-assignment.is-choice-option{border-color:#f0d5ad;background:linear-gradient(135deg,#fffaf1,#fff)}.notebook-choice-label{display:inline-flex!important;width:max-content;margin-bottom:4px;padding:3px 8px;border-radius:999px;background:#fff0d7;color:#9b5a10!important;font-size:12px!important;font-weight:850}.notebook-assignment.is-not-needed{opacity:.66}.notebook-assignment.is-not-needed .notebook-task-link{color:#72839a;background:#f1f4f7;cursor:default}.notebook-assignment.is-not-needed .notebook-task-link:hover{transform:none}</style>');
  const refreshLearningNotebook = (arrive=false) => {
    clearInterval(window.ipuExtraWritingTimer);
    const template=document.createElement('template');template.innerHTML=stripRedundantPageContext(course());
    const nextPage=template.content.querySelector('.learning-notebook__page'),currentNotebook=document.querySelector('.learning-notebook'),currentPage=currentNotebook?.querySelector('.learning-notebook__page');
    if(!nextPage||!currentNotebook||!currentPage){render();return;}
    currentNotebook.classList.remove('is-turning','is-arriving');
    currentPage.replaceWith(nextPage);
    if(arrive){void nextPage.offsetWidth;currentNotebook.classList.add('is-arriving');}
    currentNotebook.querySelectorAll('.notebook-bookmark:not(.notebook-bookmark--extra)').forEach(bookmark=>{const active=!state.studentExtraInbox&&Number(bookmark.dataset.session)===Number(state.notebookSession);bookmark.classList.toggle('active',active);bookmark.setAttribute('aria-current',active?'page':'false');});
    const extraButton=document.querySelector('.notebook-bookmark--extra');extraButton?.classList.toggle('active',Boolean(state.studentExtraInbox));extraButton?.setAttribute('aria-current',state.studentExtraInbox?'page':'false');
    bind();
    const activeTask=taskById(state.notebookTaskId);
    // Only the Writing workspace owns #essay. Initializing it for a slide
    // document (which uses #slide-answer) throws before the learner toolbar
    // and submit panel can be rearranged below.
    if(activeTask&&activeTask.type!=='speaking'&&nextPage.querySelector('#essay'))initWriting(activeTask);
    if(state.studentExtraInbox&&state.studentExtraCompose)initStudentExtraWriting();
    applyStudentWritingLayout();applyStudentDocumentLayout();applyStudentExtraWritingLayout();
  };
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action]');if(!trigger||state.route!=='course')return;
    if(trigger.dataset.action==='open-student-extra-inbox'){
      event.preventDefault();event.stopImmediatePropagation();state.studentExtraInbox=true;state.studentExtraCompose=false;state.studentExtraViewing='';state.notebookTaskId='';refreshLearningNotebook(true);return;
    }
    if(trigger.dataset.action==='new-student-extra'){
      event.preventDefault();event.stopImmediatePropagation();const type=state.studentExtraDraft?.type||'wt1';state.studentExtraCompose=true;state.studentExtraViewing='';state.studentExtraDraft=state.studentExtraDraft||loadStudentExtraDraft(type);refreshLearningNotebook(true);return;
    }
    if(trigger.dataset.action==='choose-student-extra-type'){
      event.preventDefault();event.stopImmediatePropagation();const type=trigger.dataset.type;if(!['wt1','wt2','speaking'].includes(type))return;saveStudentExtraDraftLocally();state.studentExtraDraft=loadStudentExtraDraft(type);state.studentExtraCompose=true;refreshLearningNotebook(true);return;
    }
    if(trigger.dataset.action==='close-student-extra-compose'||trigger.dataset.action==='back-student-extra-inbox'){
      event.preventDefault();event.stopImmediatePropagation();saveStudentExtraDraftLocally();state.studentExtraCompose=false;state.studentExtraViewing='';refreshLearningNotebook(true);return;
    }
    if(trigger.dataset.action==='remove-student-extra-image'){
      event.preventDefault();event.stopImmediatePropagation();event.stopPropagation();const index=Number(trigger.dataset.index),draft=state.studentExtraDraft;if(draft?.files?.[index])URL.revokeObjectURL(draft.files[index].preview);draft?.files?.splice(index,1);refreshLearningNotebook();return;
    }
    if(trigger.dataset.action==='zoom-student-extra-image'){
      event.preventDefault();event.stopImmediatePropagation();const image=state.studentExtraDraft?.files?.[Number(trigger.dataset.index)];if(image)modal(`<div class="student-extra-lightbox" data-action="close-student-extra-lightbox"><button type="button" aria-label="Đóng">×</button><img src="${image.preview}" alt="Xem ảnh bài làm lớn"></div>`);return;
    }
    if(trigger.dataset.action==='zoom-student-extra-url'){
      event.preventDefault();event.stopImmediatePropagation();modal(`<div class="student-extra-lightbox" data-action="close-student-extra-lightbox"><button type="button" aria-label="Đóng">×</button><img src="${escape(trigger.dataset.url)}" alt="Xem ảnh bài nộp lớn"></div>`);return;
    }
    if(trigger.dataset.action==='close-student-extra-lightbox'){
      event.preventDefault();event.stopImmediatePropagation();document.querySelector('#modal-root').innerHTML='';return;
    }
    if(trigger.dataset.action==='view-student-extra'){
      event.preventDefault();event.stopImmediatePropagation();state.studentExtraViewing=trigger.dataset.id;state.studentExtraCompose=false;refreshLearningNotebook(true);return;
    }
    if(trigger.dataset.action==='save-student-extra-draft'){
      event.preventDefault();event.stopImmediatePropagation();const draft=state.studentExtraDraft;if(!draft)return;
      draft.title=document.querySelector('[data-extra-title]')?.value.trim()||draft.title||'';
      draft.prompt=document.querySelector('[data-extra-prompt]')?.value.trim()||'';
      draft.answer=document.querySelector('[data-extra-answer]')?.innerHTML||draft.answer||'';
      draft.videoUrl=document.querySelector('[data-extra-video]')?.value.trim()||'';
      saveStudentExtraDraftLocally(draft);
      const status=document.querySelector('[data-extra-save-status]');if(status)status.textContent='● Đã lưu nháp trên thiết bị';
      notify('Đã lưu nháp bài nộp thêm trên thiết bị này.');return;
    }
    if(trigger.dataset.action==='submit-student-extra'){
      event.preventDefault();event.stopImmediatePropagation();const button=trigger,studentId=currentStudentId(),classId=currentStudentClassId(),draft=state.studentExtraDraft||{type:'wt1',files:[]},title=document.querySelector('[data-extra-title]')?.value.trim()||'',prompt=document.querySelector('[data-extra-prompt]')?.value.trim()||'',answerEditor=document.querySelector('[data-extra-answer]'),answerHtml=answerEditor?.innerHTML.trim()||'',answer=answerEditor?.innerText.trim()||'',videoUrl=document.querySelector('[data-extra-video]')?.value.trim()||'',docsUrl=document.querySelector('[data-extra-docs-link]')?.value.trim()||'';
      draft.docsUrl=docsUrl;draft.title=title;draft.prompt=prompt;draft.answer=answer;draft.videoUrl=videoUrl;
      if(!title){notify('Hãy đặt tên cho bài nộp.');return;}
      if(draft.type==='wt2'&&!prompt){notify('Hãy nhập đề bài Task 2.');document.querySelector('[data-extra-prompt]')?.focus();return;}
      if(['wt1','wt2'].includes(draft.type)&&!isGoogleDocsUrl(docsUrl)){notify('Hãy dán link Google Docs hợp lệ dạng docs.google.com/document/d/…/edit.');document.querySelector('[data-extra-docs-link]')?.focus();return;}
      if(draft.type==='speaking'&&(!prompt||!videoUrl)){notify('Hãy nhập câu hỏi Speaking và link video của bạn.');return;}
      if(draft.type==='speaking'){try{if(new URL(videoUrl).protocol!=='https:')throw new Error();}catch{notify('Link video cần là địa chỉ HTTPS hợp lệ.');return;}}
      if(!state.authenticated||!authBridge?.enabled||!classId||!studentId){notify('Bạn cần đăng nhập bằng tài khoản Học viên đã được gắn với lớp để gửi bài.');return;}
      if(['wt1','wt2'].includes(draft.type)&&!await confirmGoogleDocShared(docsUrl,button))return;
      draft.answer=answerHtml;draft.elapsedSeconds=Math.floor(Number(draft.elapsedSeconds)||0);saveStudentExtraDraftLocally(draft);
      button.disabled=true;button.textContent='Đang gửi bài…';
      try{
        const imagePaths=[];for(const file of draft.files||[])imagePaths.push(await authBridge.uploadStudentExtraImage({file,classId,studentId}));
        const isWriting=['wt1','wt2'].includes(draft.type),linkUrl=isWriting?docsUrl:null,submittedVideoUrl=draft.type==='speaking'?videoUrl:null;
        const metadata={extraSubmission:true,taskType:draft.type,promptText:prompt,imagePaths,...(isWriting?{submissionMethod:'google_docs'}:{})};
        // One database transaction (IPU 56): task, submission and version are saved together or not at all.
        const submitted=await authBridge.submitStudentExtraWork?.({classId,taskType:draft.type,title,linkUrl,videoUrl:submittedVideoUrl,metadata});
        if(!submitted){
          // Database without IPU 56 yet: older two-step flow (create the task, then submit to it).
          const createdRaw=await authBridge.createStudentExtraTask({classId,taskType:draft.type,title});const created=Array.isArray(createdRaw)?createdRaw[0]:createdRaw;
          if(!created?.id||!created?.task_code)throw new Error('Bài chưa được tạo trên Supabase. Hãy chạy migration SQL rồi thử lại.');
          const task={id:created.task_code,remoteTaskId:created.id,classId,session:999,type:draft.type,taskKind:draft.type,title:created.title||title,shortTitle:created.short_title||title,instructions:'',source:'student_extra',ownerStudentId:studentId,requiresTeacherMarking:true,deadline:null,markDueAt:null,createdAt:created.created_at};
          await persistStudentWork(task,{mode:'submit',contentHtml:null,linkUrl,elapsedSeconds:0,videoUrl:submittedVideoUrl,metadata});
        }
        (draft.files||[]).forEach(file=>URL.revokeObjectURL(file.preview));
        try{localStorage.removeItem(studentExtraDraftKey(draft.type));}catch{}
        const snapshot=await authBridge.loadDomainData();hydrateLiveDomain(snapshot);
        state.studentExtraCompose=false;state.studentExtraViewing='';state.studentExtraInbox=true;state.studentExtraDraft=null;refreshLearningNotebook(true);notify('Đã gửi bài cho Giáo viên chấm.');
      }catch(error){button.disabled=false;button.textContent='Gửi Giáo viên chấm';notify(error.message||'Không gửi được bài.');}
      return;
    }
    if(trigger.dataset.action==='select-notebook-session'){
      event.preventDefault();event.stopImmediatePropagation();
      const classId=currentStudentClassId(),studentId=currentStudentId(),session=Number(trigger.dataset.session);
      state.studentExtraInbox=false;state.studentExtraCompose=false;state.studentExtraViewing='';state.notebookTaskId='';
      document.querySelector('.learning-notebook')?.style.setProperty('--nb-dir',session>=(Number(state.notebookSession)||session)?'1':'-1');
      rememberNotebookPage(studentId,classId,session);
      refreshLearningNotebook(true);
      return;
    }
    if(trigger.dataset.action==='open-notebook-task'){
      event.preventDefault();event.stopImmediatePropagation();
      const task=taskById(trigger.dataset.id);if(!task)return;
      state.notebookTaskId=task.id;
      refreshLearningNotebook();
    }
  },true);
  document.addEventListener('input',event=>{
    if(state.route!=='course'||!state.studentExtraCompose)return;
    const field=event.target.closest('[data-extra-title],[data-extra-prompt],[data-extra-answer],[data-extra-video]');if(!field)return;
    const draft=state.studentExtraDraft;if(!draft)return;
    if(field.matches('[data-extra-title]'))draft.title=field.value;
    if(field.matches('[data-extra-prompt]'))draft.prompt=field.value;
    if(field.matches('[data-extra-answer]')){
      draft.answer=field.innerHTML;
      const count=(field.innerText.match(/\S+/g)||[]).length,indicator=document.querySelector('[data-extra-word-count]');
      if(indicator)indicator.textContent=`${count} từ`;
    }
    if(field.matches('[data-extra-video]'))draft.videoUrl=field.value;
    const status=document.querySelector('[data-extra-save-status]');if(status)status.textContent='● Đang tự lưu…';
    clearTimeout(window.ipuExtraDraftSave);
    window.ipuExtraDraftSave=window.setTimeout(()=>{saveStudentExtraDraftLocally(draft);const current=document.querySelector('[data-extra-save-status]');if(current)current.textContent='● Đã tự lưu nháp trên thiết bị';},650);
  },true);
  document.addEventListener('change',event=>{
    const input=event.target.closest('[data-student-extra-files]');if(!input||state.route!=='course')return;
    const draft=state.studentExtraDraft||{type:'wt1',files:[]};draft.files||=[];
    [...(input.files||[])].forEach(file=>{if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>12*1024*1024)return;draft.files.push({file,preview:URL.createObjectURL(file)});});
    state.studentExtraDraft=draft;refreshLearningNotebook();
  },true);
  document.addEventListener('dragover',event=>{const drop=event.target.closest('[data-student-extra-drop]');if(drop){event.preventDefault();drop.classList.add('is-dragging');}},true);
  document.addEventListener('dragleave',event=>{const drop=event.target.closest('[data-student-extra-drop]');if(drop&&!drop.contains(event.relatedTarget))drop.classList.remove('is-dragging');},true);
  document.addEventListener('drop',event=>{const drop=event.target.closest('[data-student-extra-drop]');if(!drop)return;event.preventDefault();drop.classList.remove('is-dragging');const draft=state.studentExtraDraft||{type:'wt1',files:[]};draft.files||=[];[...(event.dataTransfer?.files||[])].filter(file=>/^image\/(png|jpeg|webp)$/.test(file.type)&&file.size<=12*1024*1024).forEach(file=>draft.files.push({file,preview:URL.createObjectURL(file)}));state.studentExtraDraft=draft;refreshLearningNotebook();},true);
  document.addEventListener('submit',event=>{
    const form=event.target.closest('[data-notebook-session-jump]');if(!form||state.route!=='course')return;
    event.preventDefault();event.stopImmediatePropagation();
    const classId=currentStudentClassId(),studentId=currentStudentId(),maximum=database.classes.find(item=>item.id===classId)?.sessionCount||database.curricula[database.classes.find(item=>item.id===classId)?.curriculumId]?.sessions||42;
    const session=Number(form.querySelector('input')?.value);
    if(!Number.isInteger(session)||session<1||session>maximum){form.querySelector('input')?.focus();return;}
    state.notebookTaskId='';document.querySelector('.learning-notebook')?.style.setProperty('--nb-dir',session>=(Number(state.notebookSession)||session)?'1':'-1');rememberNotebookPage(studentId,classId,session);refreshLearningNotebook(true);
    requestAnimationFrame(()=>document.querySelector(`.notebook-bookmark[data-session="${session}"]`)?.scrollIntoView({block:'center',behavior:'smooth'}));
  },true);
  const refreshStudentCourseBrowser=()=>{
    const template=document.createElement('template');template.innerHTML=stripRedundantPageContext(course());
    const next=template.content.querySelector('.student-course-browser'),current=document.querySelector('.student-course-browser');
    if(!next||!current){render();return;}current.replaceWith(next);bind();
  };
  // On the learner's Course screen, keep the session grid stable: only one
  // dropdown is open at a time and it closes before another one opens.
  document.addEventListener('click', event => {
    const trigger=event.target.closest('[data-action="toggle-session"]');
    if(!trigger||state.route!=='course')return;
    event.stopImmediatePropagation();
    const session=Number(trigger.dataset.session);
    state.openSessions=state.openSessions.includes(session)?[]:[session];
    refreshStudentCourseBrowser();
  },true);
  document.addEventListener('click', event => {
    const trigger=event.target.closest('[data-action="select-student-course-session"]');
    if(!trigger||state.route!=='course')return;
    event.stopImmediatePropagation();
    const session=Number(trigger.dataset.session);
    state.studentCoursePickerScroll=trigger.closest('.student-course-browser')?.querySelector('.student-course-picker')?.scrollTop||0;
    state.selectedStudentCourseSession=Number(state.selectedStudentCourseSession)===session?null:session;
    refreshStudentCourseBrowser();
    requestAnimationFrame(()=>{const picker=document.querySelector('.student-course-picker');if(picker)picker.scrollTop=state.studentCoursePickerScroll||0;});
  },true);
  const jumpToStudentCourseSession = input => {
    const session=Number(input?.value),browser=input?.closest('.student-course-browser'),picker=browser?.querySelector('.student-course-picker');
    const target=[...(picker?.querySelectorAll('[data-action="select-student-course-session"]')||[])].find(button=>Number(button.dataset.session)===session);
    if(!Number.isInteger(session)||session<1){notify('Nhập số Buổi hợp lệ.');return;}
    if(!target){notify(`Buổi ${session} không có trong giáo trình hiện tại.`);return;}
    state.studentCoursePickerScroll=picker?.scrollTop||0;
    state.selectedStudentCourseSession=session;
    refreshStudentCourseBrowser();
    requestAnimationFrame(()=>{
      const next=[...document.querySelectorAll('.student-course-picker [data-action="select-student-course-session"]')].find(button=>Number(button.dataset.session)===session);
      next?.scrollIntoView({block:'center',behavior:'smooth'});
      next?.focus({preventScroll:true});
    });
  };
  document.addEventListener('keydown',event=>{
    const input=event.target.closest?.('[data-student-course-jump]');
    if(!input||event.key!=='Enter')return;
    event.preventDefault();jumpToStudentCourseSession(input);
  },true);
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="jump-to-student-course-session"]');
    if(!trigger)return;
    event.stopImmediatePropagation();
    jumpToStudentCourseSession(trigger.closest('.student-course-sidebar')?.querySelector('[data-student-course-jump]'));
  },true);
  const writingWithTask2Prompt = writing;
  writing = function(task){
    if(submissionModeFor(task)!=='writing_task_2')return writingWithTask2Prompt(task);
    const classId=currentStudentClassId(),studentId=currentStudentId(),key=classTaskIdFor(classId,task);
    const text=database.submissions?.[studentId]?.drafts?.[key]||database.submissions?.[studentId]?.drafts?.[task.id]||state.drafts[key]||state.drafts[task.id]||'';
    return `<div class="heading task-title"><div><p class="eyebrow">BUỔI ${task.session} / WRITING TASK 2</p><h1>${escape(task.title)}</h1><p>Hạn nộp: ${date(dueFor(task))}</p></div><span class="timer" id="timer"><i class=ic-clock></i> 00:00</span></div><div class="work-grid"><aside class="prompt task2-prompt"><b>Writing prompt</b><p>${escape(task.instructions||'Đọc kỹ đề bài và viết bài luận theo yêu cầu.')}</p><hr><h3>Gợi ý từ giáo viên</h3><p>${escape(task.hints||'Lập luận rõ quan điểm, sau đó phát triển từng đoạn bằng ví dụ phù hợp.')}</p></aside><section class="editor"><div class="toolbar"><button data-format="bold"><b>B</b></button><button data-format="italic"><i>I</i></button><button data-format="underline"><u>U</u></button><button data-format="insertUnorderedList">• Danh sách</button><button data-format="undo"><i class=ic-undo></i></button><button data-format="redo"><i class=ic-redo></i></button><span>Bài viết của bạn</span></div><div contenteditable="true" id="essay" class="essay" lang="en" spellcheck="true" data-placeholder="Bắt đầu bài viết của bạn tại đây...">${escape(text)}</div><footer><span id="saved">● Đã tự lưu</span><div><b id="word-count">0 / tối thiểu 250 từ</b><small id="word-hint"></small></div>${button('Lưu ngay','save-draft','outline',`data-id="${task.id}"`)}${button('Nộp bài','submit-writing','primary',`data-id="${task.id}"`)}</footer></section></div>`;
  };
  const renderWithStudentTaskModes = render;
  const folderSubmission = task => {const classId=currentStudentClassId(),studentId=currentStudentId(),key=classTaskIdFor(classId,task),saved=database.submissions?.[studentId]?.folderLinks?.[key]||'';return `<div class="heading"><div><p class="eyebrow">BUỔI ${task.session} / NỘP LINK</p><h1>${escape(task.title)}</h1><p>Hạn nộp: ${date(dueFor(task,classId))}</p></div></div><section class="speaking link-submission"><h2>Nộp link folder BTVN</h2><p>Dán link Google Drive hoặc Google Docs nơi bạn theo dõi bài tập. Giáo viên sẽ mở đúng link này để kiểm tra.</p><div class="link-form"><input id="folder-link" value="${escape(saved)}" placeholder="https://drive.google.com/..."/>${button('Kiểm tra & lưu link','save-folder-link')}</div></section>`;};
  const slidePreviewUrl = rawUrl => {
    try {
      const url=new URL(rawUrl),host=url.hostname.toLowerCase(),presentationId=url.pathname.match(/^\/presentation\/d\/([^/?#]+)/)?.[1],driveFileId=url.pathname.match(/^\/file\/d\/([^/?#]+)/)?.[1];
      if(host==='docs.google.com'&&presentationId)return `https://docs.google.com/presentation/d/${encodeURIComponent(presentationId)}/embed?start=false&loop=false&delayms=3000`;
      if((host==='drive.google.com'||host==='www.drive.google.com')&&driveFileId)return `https://drive.google.com/file/d/${encodeURIComponent(driveFileId)}/preview`;
    } catch {}
    return '';
  };
  const slideViewer = task => {
    const previewUrl=slidePreviewUrl(task?.resource?.url);
    if(!task||!previewUrl)return `<section class="slide-viewer-empty"><h1>Không thể mở slide</h1><p>Link tài liệu này không phải Google Slides hoặc file PowerPoint trên Google Drive.</p>${button('Quay lại khóa học','nav','outline','data-route="course"')}</section>`;
    return `<section class="slide-viewer"><header class="slide-viewer__heading"><div><p class="eyebrow">BUỔI ${task.session} / TÀI LIỆU</p><h1>${escape(task.title)}</h1><p>${escape(task.instructions||'Xem slide được Giáo viên giao trực tiếp trên IPU.')}</p></div><div class="slide-viewer__actions">${button('← Khóa học','nav','outline','data-route="course"')}<a class="btn outline" href="${escape(task.resource.url)}" target="_blank" rel="noopener">Mở Google Drive <i class=ic-ext></i></a></div></header><div class="slide-viewer__frame"><iframe src="${escape(previewUrl)}" title="${escape(task.title)}" allow="autoplay" allowfullscreen loading="lazy"></iframe></div><p class="slide-viewer__notice">Nếu slide không tải, Giáo viên cần bật quyền xem cho người có link hoặc tài khoản học viên.</p></section>`;
  };
  // From 2026-12-04 learners do not type answers on IPU: every typed task is
  // submitted as a Google Docs link (Thầy's decision). A draft already typed on
  // IPU and not yet submitted can still be submitted one last time.
  const docsPlain=html=>String(html||'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
  const isGoogleDocsUrl=value=>{try{const url=new URL(String(value||'').trim());return url.protocol==='https:'&&url.hostname==='docs.google.com'&&/^\/document\/d\/[A-Za-z0-9_-]+(?:\/|$)/.test(url.pathname);}catch{return false;}};
  const learnerDocsState=task=>{
    const studentId=currentStudentId(),classId=currentStudentClassId(),key=classTaskIdFor(classId,task),record=database.submissions?.[studentId]||{};
    const versions=(record.versions?.[key]||[]).slice().sort((a,b)=>Number(b.version)-Number(a.version)),latest=versions[0];
    const draftText=docsPlain(record.drafts?.[key])||docsPlain(record.documents?.[key]);
    const unfinished=Boolean(draftText)&&(!latest||(latest.metadata?.submissionMethod!=='google_docs'&&docsPlain(latest.text)!==draftText));
    return {studentId,classId,key,latest,unfinished,link:latest?.metadata?.submissionMethod==='google_docs'?(latest.submittedLinkUrl||''):''};
  };
  const learnerDocsLinkSurface=task=>{
    const {classId,latest,link}=learnerDocsState(task),status=submissionStatusFor(currentStudentId(),task,classId);
    const prompt=task.templateHtml||task.promptHtml||task.questionHtml||'';
    const promptImage=task.promptImage?`<button class="prompt-image uploaded" data-action="zoom-prompt" aria-label="Phóng to đề bài"><img src="${escape(task.promptImage)}" alt="Ảnh đề bài"/></button>`:'';
    const done=['submitted','late'].includes(status);
    return `<section class="docs-link-task"><header class="docs-link-task__head"><p class="eyebrow">BUỔI ${task.session} / NỘP LINK GOOGLE DOCS</p><h1>${escape(task.title)}</h1><p>Hạn nộp: ${date(dueFor(task,classId))}</p></header><div class="docs-link-task__grid"><article class="docs-link-task__prompt"><b>Đề bài</b>${promptImage}${prompt?`<div class="docs-link-task__prompt-html">${prompt}</div>`:''}${task.instructions&&!prompt?`<p>${escape(task.instructions)}</p>`:''}</article><section class="docs-link-task__submit"><b>${done?'Đã nộp · có thể nộp lại link mới':'Nộp bài'}</b><label class="writing-docs-url-field">Link Google Docs của bài làm<input id="docs-task-link" type="url" inputmode="url" autocomplete="url" value="${escape(link)}" placeholder="https://docs.google.com/document/d/.../edit"><small>Làm bài trên Google Docs, bật chia sẻ "Bất kỳ ai có đường liên kết" với quyền Người nhận xét, rồi dán link vào đây. Giáo viên sửa bài và nhận xét ngay trong file này.</small></label>${latest&&link?`<p class="docs-link-task__last">Lần nộp gần nhất: <a href="${escape(link)}" target="_blank" rel="noopener">Mở bài đã nộp <i class=ic-ext></i></a></p>`:''}<button type="button" class="btn primary" data-action="submit-docs-link" data-id="${escape(task.id)}">${done?'Nộp lại link':'Nộp bài'}</button></section></div></section>`;
  };
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action="submit-docs-link"]');if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    const task=taskById(trigger.dataset.id);if(!task){notify('Không tìm thấy bài cần nộp.');return;}
    const linkUrl=document.querySelector('#docs-task-link')?.value.trim()||'';
    if(!isGoogleDocsUrl(linkUrl)){notify('Hãy dán link Google Docs hợp lệ dạng docs.google.com/document/d/…/edit.');document.querySelector('#docs-task-link')?.focus();return;}
    trigger.disabled=true;
    try{
      const result=await persistStudentWork(task,{mode:'submit',contentHtml:null,linkUrl,metadata:{submissionMethod:'google_docs'}});
      window.ipuUpdateStudentSubmissionStatus?.(task,result.status);
      notify(result.status==='late'?'Đã nộp link (trễ hạn).':'Đã nộp link Google Docs.');
      render();
    }catch(error){notify(error.message||'Không nộp được link.');}
    finally{trigger.disabled=false;}
  },true);
  const documentSubmission = task => {
    if(state.role==='student'&&task&&!learnerDocsState(task).unfinished)return learnerDocsLinkSurface(task);
    const key=classTaskIdFor(currentStudentClassId(),task);
    const answer=database.submissions[currentStudentId()]?.documents?.[key]||'';
    const taskLabel=task.taskKind==='ksmm'?'KHẮC SÂU MÃI MÃI':task.taskKind==='slides'?'BÀI TẬP TRONG SLIDE':'PERSONAL PORTRAIT';
    const template=task.templateHtml||task.instructions||'Nội dung và câu hỏi do Giáo viên/Team học thuật soạn sẽ hiển thị tại đây.';
    const isSlideTask=task.taskKind==='slides';
    const promptTemplate=document.createElement('template');promptTemplate.innerHTML=template;
    const promptImages=[...promptTemplate.content.querySelectorAll('img')];
    promptImages.forEach((image,index)=>{image.tabIndex=0;image.setAttribute('role','button');image.setAttribute('aria-label',`Phóng to ảnh đề bài ${index+1}`);image.title='Bấm để phóng to ảnh đề bài';});
    if(promptImages.length){
      const gallery=document.createElement('div');gallery.className='slide-answer-prompt-gallery';gallery.setAttribute('aria-label','Hình ảnh đề bài');
      promptImages.forEach(image=>gallery.append(image));
      promptTemplate.content.querySelectorAll('p,div,figure,li').forEach(wrapper=>{if(!wrapper.textContent.trim()&&!wrapper.querySelector('img,video,iframe,table'))wrapper.remove();});
      promptTemplate.content.append(gallery);
    }
    const renderedTemplate=promptTemplate.innerHTML;
    const responseSurface=isSlideTask
      ? `<div class="slide-answer-composer"><div class="slide-answer-prompt" contenteditable="false" aria-readonly="true"><small>ĐỀ BÀI · DO GIÁO VIÊN SOẠN · CHỈ XEM</small><div>${renderedTemplate}</div></div><div class="slide-answer-editor essay" contenteditable="true" id="slide-answer" lang="en" spellcheck="true" data-placeholder="Nhập câu trả lời tại đây…">${answer}</div></div>`
      : `<div contenteditable="true" id="document-editor" class="essay" lang="en" spellcheck="true" data-placeholder="Viết câu trả lời của bạn tại đây...">${answer}</div>`;
    return `<div class="heading"><div><p class="eyebrow">BUỔI ${task.session} / ${taskLabel}</p><h1>${escape(task.title)}</h1><p>${isSlideTask?'Đề bài được khóa để tránh chỉnh sửa nhầm; câu trả lời của bạn được lưu riêng theo mã HV, mã lớp và mã task.':'Đề bài và template giữ nguyên; phần trả lời của bạn được lưu riêng theo mã HV, mã lớp và mã task.'}</p></div></div><section class="editor document-editor ${isSlideTask?'document-editor--slide-completion':''}">${isSlideTask?'':`<div class="document-template"><small>TEMPLATE / HƯỚNG DẪN TỪ GIÁO VIÊN</small><div>${template}</div></div>`}<div class="toolbar"><button data-document-format="bold"><b>B</b></button><button data-document-format="italic"><i>I</i></button><button data-document-format="underline"><u>U</u></button><button data-document-format="insertUnorderedList">• Danh sách</button><button data-document-format="undo"><i class=ic-undo></i></button><button data-document-format="redo"><i class=ic-redo></i></button><span>Bài làm của bạn</span></div>${responseSurface}<footer><span id="document-saved">● Đã tự lưu</span>${button('Lưu nháp','save-document','outline',`data-id="${task.id}"`)}${button('Nộp bài','submit-document','primary',`data-id="${task.id}"`)}</footer></section>`;
  };
  render = function(){const task=taskById(state.params.id);if(state.route==='folder-submission'){root.innerHTML=shell(folderSubmission(task||taskById('ws-1-1')));bind();return;}if(state.route==='document-submission'){root.innerHTML=shell(documentSubmission(task||taskById('ws-2-2')));bind();return;}if(state.route==='slide-viewer'){root.innerHTML=shell(slideViewer(task));bind();return;}renderWithStudentTaskModes();};
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action]');if(!trigger)return;
    const task=taskById(trigger.dataset.id),mode=task&&submissionModeFor(task);
    if(trigger.dataset.action==='open-task'&&mode==='folder_link'){event.stopImmediatePropagation();go('folder-submission',{id:task.id});return;}
    if(trigger.dataset.action==='open-task'&&mode==='document'){event.stopImmediatePropagation();go('document-submission',{id:task.id});return;}
    if(trigger.dataset.action==='open-task'&&mode==='resource_completion'&&slidePreviewUrl(task.resource?.url)){event.stopImmediatePropagation();go('slide-viewer',{id:task.id});return;}
    if(trigger.dataset.action==='save-folder-link'){event.stopImmediatePropagation();const value=document.querySelector('#folder-link')?.value.trim();try{const url=new URL(value);if(!/^https?:$/.test(url.protocol))throw new Error();const currentTask=taskById(state.params.id),key=classTaskIdFor(defaultClassId,currentTask),submission=database.submissions['HV-001'] ||= {};submission.folderLinks ||= {};submission.statuses ||= {};submission.folderLinks[key]=value;submission.statuses[key]='submitted';save();notify('Đã nộp link folder BTVN.');}catch{notify('Vui lòng nhập link Google Drive hoặc Google Docs hợp lệ.');}return;}
    if(['save-document','submit-document'].includes(trigger.dataset.action)){event.stopImmediatePropagation();const currentTask=taskById(trigger.dataset.id),key=classTaskIdFor(defaultClassId,currentTask),html=document.querySelector('#document-editor')?.innerHTML.trim()||'',submission=database.submissions['HV-001'] ||= {};submission.documents ||= {};submission.statuses ||= {};submission.documents[key]=html;if(trigger.dataset.action==='submit-document')submission.statuses[key]='submitted';save();notify(trigger.dataset.action==='submit-document'?'Đã nộp bài để Giáo viên chấm.':'Đã lưu bản nháp.');return;}
  },true);
  root.addEventListener('click',event=>{const format=event.target.closest('[data-document-format]');if(!format)return;event.stopPropagation();restoreRichTextSelection(editorForRichTextTool(format));document.execCommand(format.dataset.documentFormat,false);},true);
  // Writing duration belongs to the submission record and is accumulated across
  // visits to the same task. It is therefore available to both the learner and
  // the teacher, not merely a temporary stopwatch on one screen.
  const formatWritingDuration = seconds => {
    const total=Math.max(0,Math.floor(Number(seconds)||0)),hours=Math.floor(total/3600),minutes=Math.floor(total%3600/60),rest=total%60;
    return hours?`${hours} giờ ${String(minutes).padStart(2,'0')} phút`:`${minutes} phút ${String(rest).padStart(2,'0')} giây`;
  };
  const writingDurationFor = (studentId,task,classId=defaultClassId) => {
    const record=database.submissions?.[studentId]?.writingDurations?.[classTaskIdFor(classId,task)];
    return Number(record?.elapsedSeconds||0)+(record?.activeAt?Math.max(0,(Date.now()-Number(record.activeAt))/1000):0);
  };
  const initWritingWithDuration = initWriting;
  initWriting = function(task){
    initWritingWithDuration(task);
    clearInterval(window.ipuTimer);
    const studentId=currentStudentId(),classId=currentStudentClassId();
    const submission=database.submissions[studentId] ||= {},key=classTaskIdFor(classId,task);
    submission.draftDurations ||= {};
    submission.writingDurations ||= {};
    const savedDraftSeconds=Number(submission.draftDurations[key]||0);
    const timerRecord=submission.writingDurations[key] ||= {elapsedSeconds:savedDraftSeconds,activeAt:Date.now()};
    if(Number(timerRecord.elapsedSeconds||0)<savedDraftSeconds)timerRecord.elapsedSeconds=savedDraftSeconds;
    if(!timerRecord.activeAt)timerRecord.activeAt=Date.now();
    const timer=document.querySelector('#timer');
    const refresh=()=>{const seconds=Math.floor(writingDurationFor(studentId,task,classId));window.ipuWritingSeconds=seconds;if(timer)timer.innerHTML=`<i class=ic-clock></i> ${formatWritingDuration(seconds)}`;};
    const commit=()=>{if(!timerRecord.activeAt)return;timerRecord.elapsedSeconds=Number(timerRecord.elapsedSeconds||0)+Math.max(0,(Date.now()-Number(timerRecord.activeAt))/1000);timerRecord.activeAt=Date.now();submission.draftDurations[key]=Math.floor(timerRecord.elapsedSeconds);window.ipuWritingSeconds=submission.draftDurations[key];save();refresh();};
    clearInterval(window.ipuWritingDurationInterval);
    window.ipuCommitWritingTimer=commit;
    refresh();
    window.ipuWritingDurationInterval=setInterval(refresh,1000);
    window.ipuWritingDurationSaveInterval=setInterval(()=>{
      commit();
      // A duration checkpoint must reach IPU, not only local browser storage.
      // This makes the next learner session and the teacher's selected Version
      // agree even after refresh, navigation, or a brief connection drop.
      // Google Docs submissions have nothing to autosave on IPU.
      if(document.querySelector('[data-writing-submission-method]:checked')?.value==='google_docs')return;
      persistStudentWork(task,{mode:'draft',contentHtml:document.querySelector('#essay')?.innerHTML||'',elapsedSeconds:Math.floor(Number(record.elapsedSeconds)||0)}).catch(()=>{});
    },15000);
  };
  window.addEventListener('pagehide',()=>window.ipuCommitWritingTimer?.());
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState!=='hidden'||state.route!=='writing')return;
    window.ipuCommitWritingTimer?.();
    const task=taskById(state.params.id);if(!task)return;
    const studentId=currentStudentId(),classId=currentStudentClassId(),key=classTaskIdFor(classId,task);
    const seconds=Math.floor(Number(database.submissions?.[studentId]?.draftDurations?.[key]||window.ipuWritingSeconds||0));
    persistStudentWork(task,{mode:'draft',contentHtml:document.querySelector('#essay')?.innerHTML||'',elapsedSeconds:seconds}).catch(()=>{});
  });
  document.addEventListener('click',event=>{
    if(event.target.closest('[data-action="submit-writing"]')) window.ipuCommitWritingTimer?.();
  },true);
  teacherModule?.installWritingDurationMarking(sharedScope);
  // Both switches are persisted immediately.  They must never merely change
  // the in-memory card: a refresh or another role must read the same task
  // settings from Supabase.
  document.addEventListener('change',async event=>{
    const control=event.target.closest('[data-teacher-marking-task],[data-commitment-task]');
    if(!control)return;
    const isMarking=Boolean(control.dataset.teacherMarkingTask);
    const taskId=isMarking?control.dataset.teacherMarkingTask:control.dataset.commitmentTask;
    const curriculum=currentCurriculum();
    const masterTask=curriculum?.tasks?.find(task=>task.id===taskId);
    const classId=state.params.classId||defaultClassId;
    const classTask=classCurriculumTasks(classId).find(task=>task.id===taskId&&task.source==='teacher_extra');
    const task=masterTask||classTask;
    if(!task)return;
    const curriculumScroll=state.route==='curriculum-edit'?{
      windowX:window.scrollX,windowY:window.scrollY,
      tableTop:document.querySelector('.academic-curriculum-table-wrap')?.scrollTop,
      tableLeft:document.querySelector('.academic-curriculum-table-wrap')?.scrollLeft,
    }:null;
    if(!state.authenticated||!authBridge?.enabled){
      control.checked=isMarking?Boolean(task.requiresTeacherMarking):task.commitmentEligible!==false;
      notify('Hãy đăng nhập để lưu thiết lập task trên IPU.');
      return;
    }
    if(!isMarking&&task.source==='teacher_extra'){
      control.checked=false;
      notify('Bài Giáo viên giao thêm không tính vào cam kết.');
      return;
    }
    control.disabled=true;
    const prior={
      requiresTeacherMarking:Boolean(task.requiresTeacherMarking),
      commitmentEligible:task.commitmentEligible!==false,
    };
    try{
      const next={
        requiresTeacherMarking:isMarking?control.checked:prior.requiresTeacherMarking,
        commitmentEligible:isMarking?prior.commitmentEligible:control.checked,
      };
      if(task.source==='teacher_extra'){
        await authBridge.saveClassTask({
          id:task.remoteTaskId||task.classTaskId||null, classId, taskCode:task.id,
          session:task.session, title:task.title, shortTitle:task.shortTitle||task.title,
          taskKind:task.taskKind||task.type, instructionsHtml:task.instructions||'',
          resourceUrl:task.resource?.url||null, promptImagePath:task.promptImagePath||task.promptImage||null,
          minimumWords:task.minWords??null, requiresTeacherMarking:next.requiresTeacherMarking,
          submitDueAt:task.manualSubmitDeadline||task.submitDueAt||null,
          markDueAt:task.manualMarkDeadline||task.markDueAt||null, archivedAt:task.archivedAt||null,
          taskData:{...(task.taskData||{}),video:task.video||null,hints:task.hints||'',templateHtml:task.templateHtml||'',promptHtml:task.promptHtml||'',questionHtml:task.questionHtml||''},
        });
      }else{
        await authBridge.saveMasterTask({
          curriculumId:curriculum.id, revisionId:curriculum.revisionId,
          taskCode:task.id, session:task.session, taskKind:task.taskKind||task.type||'resource',
          title:task.title, shortTitle:task.shortTitle||task.title, instructionsHtml:task.instructions||'',
          resourceUrl:task.resource?.url||null, promptImagePath:task.promptImagePath||task.promptImage||null,
          minimumWords:task.minWords??null, requiresTeacherMarking:next.requiresTeacherMarking,
          commitmentEligible:next.commitmentEligible, submitDeadlineDays:task.submitDeadlineDays??null,
          markDeadlineDays:task.markDeadlineDays??null, submitDueAtCourseEnd:Boolean(task.submitDueAtCourseEnd),
          markDueAtCourseEnd:Boolean(task.markDueAtCourseEnd), isExam:Boolean(task.exam), archivedAt:task.archivedAt||null,
          taskData:{...(task.taskData||{}),video:task.video||null,hints:task.hints||'',templateHtml:task.templateHtml||'',promptHtml:task.promptHtml||'',questionHtml:task.questionHtml||'',pathwayOnly:Boolean(task.pathwayOnly),examCodes:task.examCodes||null},
        });
      }
      task.requiresTeacherMarking=next.requiresTeacherMarking;
      task.commitmentEligible=next.commitmentEligible;
      await refreshLiveDomain();
      render();
      if(curriculumScroll)requestAnimationFrame(()=>{
        window.scrollTo(curriculumScroll.windowX,curriculumScroll.windowY);
        const table=document.querySelector('.academic-curriculum-table-wrap');
        if(table){table.scrollTop=curriculumScroll.tableTop||0;table.scrollLeft=curriculumScroll.tableLeft||0;}
      });
      notify(isMarking
        ? (next.requiresTeacherMarking?'Đã lưu: Giáo viên sẽ chấm task này.':'Đã lưu: Học viên tự xác nhận hoàn thành task này.')
        : (next.commitmentEligible?'Đã lưu: task được tính cam kết.':'Đã lưu: task không tính cam kết.'));
    }catch(error){
      control.checked=isMarking?prior.requiresTeacherMarking:prior.commitmentEligible;
      notify(error instanceof Error?error.message:'Không thể lưu thiết lập task trên IPU.');
    }finally{control.disabled=false;}
  },true);
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action]');
    if(!trigger||!['open-task','open-notebook-task','submit-writing','submit-document','save-video','save-folder-link','complete-self-task'].includes(trigger.dataset.action))return;
    const classId=trigger.dataset.classId||currentStudentClassId()||defaultClassId,studentId=currentStudentId(),task=classCurriculumTasks(classId).find(item=>item.id===trigger.dataset.id);
    if(!task||!choiceGroupIdFor(task)||submissionStatusFor(studentId,task,classId)!=='not_applicable')return;
    event.preventDefault();event.stopImmediatePropagation();notify('Bạn đã hoàn thành một đề trong nhóm này; các đề còn lại không cần nộp.');
  },true);
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action="complete-self-task"]');
    if(!trigger)return;
    event.stopImmediatePropagation();
    if(trigger.disabled||trigger.getAttribute('aria-pressed')==='true')return;
    const classId=trigger.dataset.classId||currentStudentClassId()||defaultClassId,studentId=currentStudentId(),task=classCurriculumTasks(classId).find(item=>item.id===trigger.dataset.id);
    if(!task||!studentId)return;
    trigger.disabled=true;
    try{
      if(state.authenticated&&authBridge?.enabled){
        await persistStudentWork(task,{mode:'self-complete'});
      }else if(!supabaseOnly){
        const submission=database.submissions[studentId] ||= {drafts:{},videos:{},versions:{},statuses:{}};
        submission.statuses ||= {};
        submission.statuses[classTaskIdFor(classId,task)]='submitted';
        save();
      }else throw new Error('Hãy đăng nhập lại để lưu trạng thái hoàn thành.');
      render();notify('Đã ghi nhận task hoàn thành.');
    }catch(error){trigger.disabled=false;notify(error instanceof Error?error.message:'Không thể lưu trạng thái hoàn thành.');}
  },true);
  // A learner's profile is a history of enrolments, not merely the class that
  // happens to be open today. Each detail popup is scoped to student + class.
  const classProgressSummaryForStudent = (studentId,classId) => {
    const list=classCurriculumTasks(classId).filter(task=>task.commitmentEligible!==false&&(!task.pathwayOnly||enrollmentCategory(studentId,classId)==='learning_path'));
    const units=commitmentTaskUnits(list);
    const counts=units.reduce((result,unit)=>{
      const value=commitmentUnitStatusFor(studentId,unit,classId);
      if(value==='submitted')result.onTime+=1;
      else if(value==='late')result.late+=1;
      else result.missing+=1;
      return result;
    },{onTime:0,late:0,missing:0});
    return {...counts,total:units.length,completed:counts.onTime+counts.late};
  };
  const classScoreSummaryForStudent = studentId => {
    const score=database.assessments?.[studentId]||{};
    const writing=[score.W31,score.W32].every(Number.isFinite)?Math.floor(((score.W31+score.W32*2)/3)*2)/2:null;
    return [
      ['Giữa kỳ Speaking',score.S2],['Cuối kỳ Speaking',score.S3],
      ['Writing Task 1',score.W31],['Writing Task 2',score.W32],['Overall Writing',writing]
    ].filter(([,value])=>Number.isFinite(value));
  };
  const studentClassSummaryModal = (studentId,classId) => {
    const record=database.classes.find(item=>item.id===classId),student=database.students?.[studentId]||(!supabaseOnly&&allDemoStudents.find(item=>item.id===studentId))||roster.find(item=>item.id===studentId),profile=studentProfile(studentId),summary=classProgressSummaryForStudent(studentId,classId),scores=classScoreSummaryForStudent(studentId),isCurrent=record?.learningStatus==='in_progress';
    if(!record||!student)return;
    modal(`<section class="student-class-summary"><p class="eyebrow">HỒ SƠ HỌC VIÊN / CHI TIẾT KHÓA</p><h2>${escape(record.name)}</h2><p class="muted"><b>${escape(student.name)}</b> · ${studentId} · ${escape(database.curricula[record.curriculumId]?.name||record.curriculumId)}</p><div class="student-class-summary-grid"><article><small>TIẾN ĐỘ BÀI TẬP</small><b>${summary.completed}/${summary.total} bài hoàn thành</b><p><span class="progress-on-time">Đúng hạn ${summary.onTime}</span> · <span class="progress-late">Trễ hạn ${summary.late}</span> · <span class="progress-missing">Chưa hoàn thành ${summary.missing}</span></p></article><article><small>CAM KẾT CỦA KHÓA</small><b>${profile.commitmentText?escape(profile.commitmentText):'Chưa có nội dung cam kết'}</b><p><span class="commitment-status ${isCurrent?'tracking':'closed'}">${isCurrent?'Đang theo dõi theo tiến độ bài tập':'Đã kết thúc khóa'}</span></p></article></div><section class="class-score-summary"><h3>Điểm số</h3>${scores.length?`<div>${scores.map(([label,value])=>`<span><small>${label}</small><b>${Number(value).toFixed(1)}</b></span>`).join('')}</div>`:'<p class="muted">Chưa có điểm được lưu cho khóa này.</p>'}</section><div class="modal-actions">${button('Đóng','close-modal','outline')}</div></section>`);
  };
  const profileWithClassSummaries = profile;
  profile = function(){
    if(state.role!=='student'||state.route!=='profile')return profileWithClassSummaries();
    const studentId=currentStudentId(),student=database.students?.[studentId]||(!supabaseOnly&&allDemoStudents.find(item=>item.id===studentId))||{name:'Học viên'};
    const currentClass=database.classes.find(item=>item.id===currentStudentClassId());
    const history=database.classMembershipHistory.filter(item=>item.studentId===studentId).map(item=>({membership:item,record:database.classes.find(classItem=>classItem.id===item.classId)})).filter(item=>item.record);
    const classCard=(record,membership,isCurrent=false)=>`<button class="card history-class-card profile-class-card" data-action="open-student-class-summary" data-student-id="${studentId}" data-class-id="${record.id}"><span class="study-status ${isCurrent?'in-progress':'completed'}">${isCurrent?`Đang học · Buổi ${classProgressSession(record)}/42`:'Đã hoàn thành'}</span><h2>${escape(record.name)}</h2><p>${escape(database.curricula[record.curriculumId]?.name||record.curriculumId)}</p><small>${isCurrent?'Xem điểm, tiến độ và cam kết của khóa →':`Kết thúc: ${membership?.completedAt?.split('-').reverse().join('/')||'—'} · Xem chi tiết →`}</small></button>`;
    return `<div class="heading"><div><p class="eyebrow">HỌC VIÊN / HỒ SƠ</p><h1>Hành trình học của ${escape(student.name)}</h1><p>Mỗi lớp được gắn với mã ${escape(studentId)}. Bấm vào một lớp để xem điểm số, tiến độ bài tập và cam kết của chính khóa đó.</p></div></div><section class="class-history-section"><h2>Lớp đang học</h2><div class="class-grid" style="--class-columns:3">${currentClass?classCard(currentClass,null,true):'<p class="muted">Chưa có lớp đang học.</p>'}</div></section><section class="class-history-section"><h2>Lớp đã học</h2><div class="class-grid" style="--class-columns:3">${history.map(({membership,record})=>classCard(record,membership)).join('')||'<p class="muted">Chưa có lịch sử lớp học.</p>'}</div></section>`;
  };
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="open-student-class-summary"]');
    if(!trigger)return;
    event.stopImmediatePropagation();
    studentClassSummaryModal(trigger.dataset.studentId,trigger.dataset.classId);
  },true);
  // Speaking feedback is deliberately one workspace below the student's video.
  // It does not use the writing-comment sidebar because no text is being annotated.
  teacherModule?.installSpeakingMarking(sharedScope);
  // Emoji insertion follows the current caret in either writing feedback or the
  // unified Speaking feedback editor.
  const emojiChoices=[];
  teacherModule?.installSpeakingMarkingRoute(sharedScope);
  // Results use the same keys as the teacher marking record. The learner never
  // reads a broad task-level feedback entry: it must match their student ID,
  // their enrolled class, and that class's localized task ID.
  const feedbackTasksForStudent = (studentId,classId) => classCurriculumTasks(classId)
    .filter(task=>needsTeacherMarking(task))
    .filter(task=>['submitted','late'].includes(submissionStatusFor(studentId,task,classId)));
  let feedbackReadonlyView = task => {
    const studentId=state.params.studentId||currentStudentId(),classId=state.params.classId||currentStudentClassId(),student=database.students?.[studentId]||(!supabaseOnly&&allDemoStudents.find(item=>item.id===studentId))||{name:'Học viên'},feedback=feedbackFor(studentId,task.id,classId),marked=markingStatusFor(studentId,task.id,classId,{anyVersion:true}),isSpeaking=task.type==='speaking';
    const latestSubmission=(database.submissions?.[studentId]?.versions?.[classTaskIdFor(classId,task)]||[]).slice().sort((a,b)=>Number(b.version)-Number(a.version))[0];
    if(latestSubmission?.metadata?.submissionMethod==='google_docs')return `<section class="external-docs-marking"><p class="eyebrow">KẾT QUẢ / WRITING</p><h1>${escape(task.title)}</h1><p>${marked?.external?'Giáo viên đã đánh dấu bài được chấm trên Google Docs.':'Bài được nộp bằng link Google Docs.'} IPU không lưu feedback cho hình thức nộp này.</p>${latestSubmission.submittedLinkUrl?`<a class="btn primary" href="${escape(latestSubmission.submittedLinkUrl)}" target="_blank" rel="noopener">Mở bài trên Google Docs <i class=ic-ext></i></a>`:''}</section>`;
    if(!feedback||!marked)return `<section class="card"><h2>Feedback chưa sẵn sàng</h2><p>Giáo viên chưa xuất bản feedback cho bài này.</p></section>`;
    const context=`<aside class="mark-context feedback-readonly-context"><span class="chip">Chỉ xem</span><h3>${escape(task.title)}</h3><p><b>${escape(student.name)}</b> · ${studentId}</p><p>Điểm: <b class="score">${escape(String(feedback.score||'—'))}</b></p><hr><b>Tiêu chí cần tập trung</b><div class="criteria readonly-criteria">${(feedback.criteria||[]).map(item=>`<span>${escape(item)}</span>`).join('')}</div></aside>`;
    if(isSpeaking){const videoUrl=latestSubmittedVideoFor(studentId,task,classId);return `<div class="heading"><div><p class="eyebrow">KẾT QUẢ & FEEDBACK / SPEAKING</p><h1>${escape(task.title)}</h1><p>Feedback đã xuất bản · chỉ xem</p></div><div>${feedback.audioUrl?button('↓ Audio feedback','download-speaking-audio','outline',`data-id="${task.id}" data-class-id="${classId}"`):''}${button('↓ Nhận xét','download-speaking-text','outline',`data-id="${task.id}" data-class-id="${classId}"`)}</div></div><div class="speaking-marking speaking-feedback-only feedback-readonly"><section class="teacher-speaking-workspace"><div class="student-video">${speakingVideoEmbed(videoUrl,`Video Speaking của ${student.name}`)}</div><h3>Đánh giá của giáo viên</h3><article class="readonly-feedback-text">${escape(feedback.comment||'Giáo viên đã hoàn tất feedback.').replace(/\n/g,'<br>')}</article><div class="audio-feedback">${feedback.audioUrl?`<audio controls preload="none" src="${escape(feedback.audioUrl)}"></audio><span>Audio feedback phát âm</span>`:'<span>Feedback này không kèm audio.</span>'}</div></section>${context}</div>`;}
    const original=task.type==='document'
      ?(database.submissions?.[studentId]?.documents?.[classTaskIdFor(classId,task)]||database.submissions?.[studentId]?.documents?.[task.id]||'Bài làm gốc của học viên được giữ nguyên.')
      :(database.submissions?.[studentId]?.drafts?.[classTaskIdFor(classId,task)]||database.submissions?.[studentId]?.drafts?.[task.id]||'Bài làm gốc của học viên được giữ nguyên. Giáo viên đã phản hồi ở cột bên phải.');
    const reviewed=feedback.editedHtml||original;
    return `<div class="heading"><div><p class="eyebrow">KẾT QUẢ & FEEDBACK / ${task.type==='document'?'BÀI TẬP TÀI LIỆU':'WRITING'}</p><h1>${escape(task.title)}</h1><p>Feedback đã xuất bản · chỉ xem</p></div><div>${button('↓ Tải bài gốc','download-feedback','outline',`data-id="${task.id}" data-class-id="${classId}"`)}${button('↓ Tải PDF feedback','download-feedback','primary',`data-id="${task.id}" data-class-id="${classId}"`)}</div></div><div class="marking-grid feedback-readonly">${context}<section class="teacher-editor readonly-editor"><div class="toolbar"><span>${feedback.editedHtml?'Bản Giáo viên đã chữa · chỉ xem':'Bài làm gốc của học viên · chỉ xem'}</span></div><article id="teacher-essay" class="readonly-essay">${task.type==='document'||feedback.editedHtml?reviewed:escape(reviewed).replace(/\n/g,'<br>')}</article></section><aside class="comments readonly-comments"><h3>Feedback của giáo viên</h3><article><b>Giáo viên</b><p>${escape(feedback.comment||'Giáo viên đã hoàn tất feedback.').replace(/\n/g,'<br>')}</p></article></aside></div>`;
  };
  results = function(){
    const studentId=currentStudentId(),classId=currentStudentClassId(),feedbackTasks=feedbackTasksForStudent(studentId,classId),sessions=[...new Set(feedbackTasks.map(task=>task.session))].sort((a,b)=>a-b);
    const sessionData=sessions.map(session=>{
      const list=feedbackTasks.filter(task=>task.session===session);
      const markedCount=list.filter(task=>Boolean(markingStatusFor(studentId,task.id,classId))).length;
      return {session,list,markedCount,tone:markedCount===list.length?'completed':'upcoming'};
    });
    const selectedSession=Number(state.selectedStudentFeedbackSession)||null;
    const selected=sessionData.find(item=>item.session===selectedSession);
    const taskCard=task=>{
      const mark=markingStatusFor(studentId,task.id,classId),marked=Boolean(mark),latest=(database.submissions?.[studentId]?.versions?.[classTaskIdFor(classId,task)]||[]).slice().sort((a,b)=>Number(b.version)-Number(a.version))[0],external=Boolean(mark?.external);
      const action=external&&latest?.submittedLinkUrl?`<a class="btn outline" href="${escape(latest.submittedLinkUrl)}" target="_blank" rel="noopener">Mở Google Docs <i class=ic-ext></i></a>`:marked?button('Xem feedback','open-feedback','outline',`data-id="${task.id}" data-class-id="${classId}" data-student-id="${studentId}"`):'<span class="feedback-wait">Đang chờ chấm</span>';
      return `<article class="student-task-card feedback-card ${marked?'is-complete is-marked':'is-pending'}"><div><b title="${escape(task.title)}">${marked?'<i class="completion-check" aria-hidden="true"><i class=ic-check></i></i>':''}<span class="task-name-text">${escape(shortTaskTitle(task))}</span></b><small>${external?'Đã chấm trên Google Docs':marked?'Giáo viên đã chấm':'Đã nộp · Đang chờ giáo viên chấm'}</small></div>${action}</article>`;
    };
    if(!sessionData.length)return `<section class="course-overview feedback-overview"><div class="course-overview-copy"><p class="eyebrow">HỌC VIÊN / KẾT QUẢ & FEEDBACK</p><h1>Kết quả & feedback</h1><p>Bạn chưa nộp bài nào thuộc nhóm Giáo viên chấm.</p></div></section>`;
    return `<section class="course-overview feedback-overview"><div class="course-overview-copy"><p class="eyebrow">HỌC VIÊN / KẾT QUẢ & FEEDBACK</p><h1>Kết quả & feedback</h1><p>${sessionData.reduce((sum,item)=>sum+item.markedCount,0)}/${feedbackTasks.length} bài đã có feedback</p></div></section><div class="student-course-browser student-feedback-browser"><aside class="student-course-sidebar"><div class="student-course-sidebar-title"><b>Buổi có feedback</b><small>${sessionData.length} Buổi · Chọn Buổi để xem bài</small></div><div class="student-course-picker">${sessionData.map(item=>`<button class="student-course-option session-status-${item.tone} ${selectedSession===item.session?'active':''}" data-action="select-student-feedback-session" data-session="${item.session}"><span><b>Buổi ${item.session}</b><small>${escape(sessionName(item.session))}</small></span><em>${item.markedCount}/${item.list.length}</em></button>`).join('')}</div></aside><section class="student-course-detail ${selected?'has-selection':''}">${selected?`<header class="session-status-${selected.tone}"><div><p class="eyebrow">BUỔI ${selected.session}</p><h2>${escape(sessionName(selected.session))}</h2><span>${selected.markedCount}/${selected.list.length} bài đã được giáo viên chấm</span></div><button class="plain student-course-close" data-action="select-student-feedback-session" data-session="${selected.session}" aria-label="Đóng Buổi" title="Đóng Buổi">×</button></header><div class="student-course-task-list">${selected.list.map(taskCard).join('')}</div>`:`<div class="student-course-empty"><span>←</span><div><b>Chọn một Buổi để xem feedback</b><p>Buổi có tất cả bài đã chấm được hiển thị màu xanh lá.</p></div></div>`}</section></div>`;
  };
  document.addEventListener('click', event => {
    const trigger=event.target.closest('[data-action="select-student-feedback-session"]');
    if(!trigger||state.route!=='results')return;
    event.preventDefault();event.stopImmediatePropagation();
    const session=Number(trigger.dataset.session);
    state.studentFeedbackPickerScroll=trigger.closest('.student-feedback-browser')?.querySelector('.student-course-picker')?.scrollTop||0;
    state.selectedStudentFeedbackSession=Number(state.selectedStudentFeedbackSession)===session?null:session;
    render();
    requestAnimationFrame(()=>{const picker=document.querySelector('.student-feedback-browser .student-course-picker');if(picker)picker.scrollTop=state.studentFeedbackPickerScroll||0;});
  },true);
  window.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="open-feedback"]');
    if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    const classId=trigger.dataset.classId||currentStudentClassId(),studentId=trigger.dataset.studentId||currentStudentId();
    const task=classCurriculumTasks(classId).find(item=>item.id===trigger.dataset.id)||taskById(trigger.dataset.id);
    const latestVersion=task?submissionVersionsFor(studentId,task,classId)[0]:null;
    go('feedback-view',{id:trigger.dataset.id,classId,studentId,submissionVersionId:latestVersion?.id||''});
  },true);
  const renderWithFeedbackReadonly = render;
  render = function(){
    if(state.route==='feedback-view'){
      const task=classCurriculumTasks(state.params.classId||defaultClassId).find(item=>item.id===state.params.id)||taskById(state.params.id);
      root.innerHTML=shell(feedbackReadonlyView(task));bind();return;
    }
    renderWithFeedbackReadonly();
  };
  // Real-exam results are appended as dated attempts; all other course scores
  // remain editable values in the class assessment sheet.
  const scoresWithRealExamHistory = scores;
  scores = function(){
    const base=scoresWithRealExamHistory().replace(/(<td class="score-student-column score-student-name">)([^<]*)(<\/td>)/g,(_match,open,name,close)=>`${open}${highlightedStudentName(name)}${close}`);
    if(!state.params.classId)return base;
    const classStudents=rosterForClass(state.params.classId);
    const history=classStudents.map(student=>{
      const items=realExamAttempts(student.id);
      return `<article class="real-exam-row"><b>${escape(student.name)}</b><span>${items.length?items.map(item=>`${item.examDate.split('-').reverse().join('/')} · L${item.scores.L||'—'} R${item.scores.R||'—'} W${item.scores.W||'—'} S${item.scores.S||'—'} · Overall ${roundOverall((Number(item.scores.L)+Number(item.scores.R)+Number(item.scores.W)+Number(item.scores.S))/4).toFixed(1)}`).join('<br>'):'Chưa có điểm thi thật'}</span>${state.role==='academic'?'':button('+ Thêm lần thi','add-real-exam','outline',`data-student-id="${student.id}"`)}</article>`;
    }).join('');
    return base+`<section class="card real-exam-history"><div class="heading"><div><p class="eyebrow">LỊCH SỬ ĐIỂM THI THẬT</p><h2>Điểm thi thật theo từng lần thi</h2><p>Mỗi lần nhập được lưu kèm ngày thi; không ghi đè lên lần thi trước.</p></div></div>${history}</section>`;
  };
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action]');
    if(!trigger)return;
    if(trigger.dataset.action==='add-real-exam'){
      event.stopImmediatePropagation();
      const student=allDemoStudents.find(item=>item.id===trigger.dataset.studentId);
      modal(`<h2>Thêm điểm thi thật · ${escape(student?.name||trigger.dataset.studentId)}</h2><label>Ngày thi<input id="real-exam-date" type="date" value="${new Date().toISOString().slice(0,10)}"/></label><div class="score-entry-grid"><label>Listening<input id="real-exam-l" type="number" min="0" max="9" step="0.5"/></label><label>Reading<input id="real-exam-r" type="number" min="0" max="9" step="0.5"/></label><label>Writing<input id="real-exam-w" type="number" min="0" max="9" step="0.5"/></label><label>Speaking<input id="real-exam-s" type="number" min="0" max="9" step="0.5"/></label></div>${button('Lưu lần thi','save-real-exam','primary',`data-student-id="${trigger.dataset.studentId}"`)}`);
      return;
    }
    if(trigger.dataset.action==='save-real-exam'){
      event.stopImmediatePropagation();
      const read=id=>Number(document.querySelector(id)?.value);
      const scores={L:read('#real-exam-l'),R:read('#real-exam-r'),W:read('#real-exam-w'),S:read('#real-exam-s')};
      if(!document.querySelector('#real-exam-date')?.value||Object.values(scores).some(value=>!Number.isFinite(value))){notify('Hãy nhập ngày thi và đủ 4 kỹ năng.');return;}
      database.realExamHistory.push({id:`real-exam-${Date.now()}`,studentId:trigger.dataset.studentId,examDate:document.querySelector('#real-exam-date').value,scores,createdBy:current().label,createdAt:new Date().toISOString()});
      save();document.querySelector('#modal-root').innerHTML='';render();notify('Đã lưu một lần thi thật mới vào lịch sử học viên.');
    }
  },true);
  // Keep the app state and the browser's Back/Forward history in sync. Popups
  // intentionally do not create entries because they are not screens.
  window.addEventListener('popstate',event=>{
    const route=event.state?.route||new URLSearchParams(window.location.search).get('screen')||current().home;
    const params=event.state?.params||Object.fromEntries(new URLSearchParams(window.location.search).entries());
    delete params.role;delete params.screen;
    state.route=allowed(route)?route:current().home;
    state.params=params;
    save();render();window.scrollTo({top:0,behavior:'auto'});
  });
  // Academic score distribution is deliberately based on individual records.
  // A chart's height is the number of learners at a band, never an average.
  // Writing stays granular: Task 1, Task 2 and Overall Writing are separate.
  allDemoStudents.forEach((student,index)=>{
    const seeded=database.assessments[student.id] ||= {};
    const entry=4.5+(index%5)*.5;
    const final=Math.min(8.5,entry+.5+(index%3)*.5);
    seeded.L1 ??= entry;
    seeded.R1 ??= Math.min(8.5,entry+.5);
    seeded.S1 ??= entry;
    seeded.W11 ??= entry;
    seeded.W12 ??= Math.min(8.5,entry+.5);
    seeded.S2 ??= Math.min(8.5,entry+.5);
    seeded.S3 ??= final;
    seeded.W31 ??= Math.max(0,final-.5);
    seeded.W32 ??= final;
  });
  academicModule?.installAcademicStats(sharedScope);
  // Task authoring is shared by Team Aca (master curriculum) and Teachers
  // (their class-local copy). The same task type is what drives the learner
  // submission surface and whether that submission enters Teacher marking.
  const taskKinds={
    folder:{label:'Tạo folder / nộp link',type:'folder',marking:false,mode:'folder_link'},
    quizlet:{label:'Học từ vựng Quizlet',type:'quizlet',marking:false,mode:'quizlet_completion'},
    selfStudy:{label:'Tự ôn tập thêm',type:'resource',marking:false,mode:'self_completion',baseKind:'selfStudy'},
    personal:{label:'Personal Portrait',type:'document',marking:true,mode:'document'},
    ksmm:{label:'Khắc Sâu Mãi Mãi',type:'document',marking:true,mode:'document'},
    slides:{label:'Hoàn thành bài trong slide',type:'document',marking:true,mode:'document'},
    speaking:{label:'Quay video Speaking',type:'speaking',marking:true,mode:'speaking_video'},
    writingPractice:{label:'Writing luyện tập',type:'writing',marking:true,mode:'writing_practice'},
    resource:{label:'Đọc / xem tài liệu',type:'resource',marking:false,mode:'resource_completion'},
    wt1:{label:'Writing Task 1',type:'wt1',marking:true,mode:'writing_task_1'},
    wt2:{label:'Writing Task 2',type:'wt2',marking:true,mode:'writing_task_2'},
    rl:{label:'Luyện Reading – Listening',type:'rl',marking:false,mode:'rl_score'},
    readingExercise:{label:'Làm bài Reading · đề trên web',type:'rl',marking:false,mode:'reading_auto_grade',baseKind:'readingExercise'},
    cambridgeExam:{label:'Giải đề IELTS Cambridge · báo điểm',type:'rl',marking:false,mode:'rl_score',baseKind:'cambridgeExam'},
    translation:{label:'Đọc dịch',type:'document',marking:false,mode:'translation_entry',baseKind:'translation'},
    dictation:{label:'Chép chính tả (Dictation / Dictogloss)',type:'document',marking:false,mode:'dictation_audio',baseKind:'dictation'},
    trueGrammar:{label:'Làm bài tập TRUE GRAMMAR',type:'resource',marking:false,mode:'resource_completion',baseKind:'resource'},
    storyReadListen:{label:'Đọc truyện + nghe dò truyện',type:'resource',marking:false,mode:'resource_completion',baseKind:'resource'},
    preAReadingTranslation:{label:'Đọc dịch đề Reading',type:'resource',marking:false,mode:'resource_completion',baseKind:'resource'},
    finalWriting:{label:'Thi cuối khóa Writing',type:'wt2',marking:true,mode:'writing_task_2'},
    finalSpeaking:{label:'Thi cuối khóa Speaking',type:'speaking',marking:true,mode:'speaking_video'},
    teacherExtra:{label:'Task do GV tại lớp giao riêng',type:'document',marking:false,mode:'document',teacherClassOnly:true}
  };
  const taskKindAliases={
    'writing task 1':'wt1',writing_task_1:'wt1',wt1:'wt1',
    'writing task 2':'wt2',writing_task_2:'wt2',wt2:'wt2',
    folder_link:'folder',folder:'folder',quizlet_completion:'quizlet',quizlet:'quizlet',
    self_study:'selfStudy','tự_ôn_tập_thêm':'selfStudy',
    speaking_video:'speaking',speaking:'speaking',reading_listening_score:'rl',
    final_writing:'finalWriting',finalwriting:'finalWriting',final_speaking:'finalSpeaking',finalspeaking:'finalSpeaking',
    writing_practice:'writingPractice',writingpractice:'writingPractice',teacher_extra:'teacherExtra',teacherextra:'teacherExtra'
  };
  const normalizeTaskKind=(raw,task={})=>{
    const key=String(raw||'').trim();
    const normalized=key.toLowerCase().replace(/[\s-]+/g,'_');
    const taskText=`${task.title||''} ${task.instructions_html||task.instructions||''}`.toLowerCase();
    if(/khắc sâu mãi mãi/.test(taskText))return 'ksmm';
    if(/cambridge|giải đề/.test(taskText)&&/(reading|listening|cam\s*\d+)/.test(taskText))return 'cambridgeExam';
    if(/(?:làm bài|bài tập)\s+reading/.test(taskText)&&/web|đề reading/.test(taskText))return 'readingExercise';
    if(taskKinds[key]) return key;
    if(taskKindAliases[normalized]||taskKindAliases[key.toLowerCase()]) return taskKindAliases[normalized]||taskKindAliases[key.toLowerCase()];
    if(normalized==='document'){
      const text=`${task.title||''} ${task.instructions_html||task.instructions||''}`.toLowerCase();
      if(/personal portrait/.test(text))return 'personal';
      if(/khắc sâu/.test(text))return 'ksmm';
      if(/slide/.test(text))return 'slides';
    }
    return key||'resource';
  };
  const registerTaskType=entry=>{
    const code=normalizeTaskKind(entry.task_kind||entry.taskKind||'');
    const base=normalizeTaskKind(entry.base_task_kind||entry.baseTaskKind||'resource');
    if(!code||taskKinds[code])return;
    const baseMeta=taskKinds[base]||taskKinds.resource;
    taskKinds[code]={label:entry.label||code,type:baseMeta.type,marking:Boolean(entry.default_requires_teacher_marking),mode:entry.submission_mode||baseMeta.mode,baseKind:base,teacherClassOnly:Boolean(entry.teacher_class_only),custom:true};
  };
  // `hydrateLiveDomain` normalizes task types, so this must run only after
  // both `normalizeTaskKind` and `registerTaskType` have been initialized.
  hydrateLiveDomain(initialLiveDomainData);
  // The available authoring types belong to a curriculum level, not to one
  // global list. Keep the two level families explicit so each can be refined
  // independently when Team Aca confirms the final task catalog.
  const curriculumTaskKindCommon=['folder','quizlet','selfStudy','slides','resource'];
  const curriculumTaskKindProfiles={
    writeSpeaking:[...curriculumTaskKindCommon,'personal','ksmm','speaking','writingPractice','wt1','wt2','rl','finalWriting','finalSpeaking'],
    readLis60:[...curriculumTaskKindCommon,'readingExercise','cambridgeExam','translation','dictation'],
    preReading:['selfStudy','quizlet','trueGrammar','storyReadListen','readingExercise','preAReadingTranslation','dictation'],
  };
  const curriculumTaskKindAllowlist={
    'write-speak-60':curriculumTaskKindProfiles.writeSpeaking,
    'pre-writing-speaking':curriculumTaskKindProfiles.writeSpeaking,
    'read-lis-60':curriculumTaskKindProfiles.readLis60,
    'pre-reading-listening':curriculumTaskKindProfiles.preReading,
  };
  const curriculumTaskKindProfileFor=curriculum=>{
    const id=String(curriculum?.id||'').toLowerCase(),name=String(curriculum?.name||'').toLowerCase(),level=String(curriculum?.levelName||'').toLowerCase();
    if(['write-speak-60','pre-writing-speaking'].some(prefix=>id===prefix||id.startsWith(`${prefix}-`))||/write[\s-]*speak|pre[\s-]*b/.test(`${name} ${level}`))return 'writeSpeaking';
    if(id==='read-lis-60'||id.startsWith('read-lis-60-')||/read[\s-]*lis/.test(`${name} ${level}`))return 'readLis60';
    if(id==='pre-reading-listening'||id.startsWith('pre-reading-listening-')||/pre[\s-]*a/.test(`${name} ${level}`))return 'preReading';
    return '';
  };
  const taskKindOptionsFor=(scope,curriculum=currentCurriculum(),includeKind='')=>{
    const profile=curriculumTaskKindProfileFor(curriculum);
    const listed=curriculumTaskKindAllowlist[String(curriculum?.id||'').toLowerCase()]|| (profile?curriculumTaskKindProfiles[profile]:null);
    // For other/new curricula, start with the types already used there rather
    // than flooding the selector with every capability in the application.
    const available=new Set(listed||[...new Set((curriculum?.tasks||[]).map(task=>normalizeTaskKind(task.taskKind||task.type,task))) ]);
    if(!listed&&!available.size)available.add('resource');
    const supports=([id,meta])=>scope==='class'||!meta.teacherClassOnly;
    const belongs=([id,meta])=>(scope==='class'&&meta.teacherClassOnly)||available.has(id)||available.has(meta.baseKind||id);
    const options=Object.entries(taskKinds).filter(pair=>supports(pair)&&belongs(pair));
    // This self-check activity is intentionally available in every curriculum,
    // including new and future levels that do not have a task profile yet.
    if(taskKinds.selfStudy&&supports(['selfStudy',taskKinds.selfStudy])&&!options.some(([id])=>id==='selfStudy'))options.push(['selfStudy',taskKinds.selfStudy]);
    if(includeKind&&taskKinds[includeKind]&&supports([includeKind,taskKinds[includeKind]])&&!options.some(([id])=>id===includeKind))options.push([includeKind,taskKinds[includeKind]]);
    return options;
  };
  // The legacy workbook recorded several distinct Write–Speak activities under
  // a broad “speaking” type.  Keep its content, but upgrade the domain type so
  // deadlines and learner/teacher flows follow the new product logic.
  const inferWriteSpeakTaskKind=task=>{
    const text=`${task.title||''} ${task.instructions||''}`.toLowerCase();
    if(/thi.*writing|writing.*cuối khoá/.test(text))return 'finalWriting';
    if(/thi.*speaking|speaking.*cuối khoá/.test(text))return 'finalSpeaking';
    if(/tạo folder|create folder/.test(text))return 'folder';
    if(/quizlet/.test(text)||task.type==='quizlet')return 'quizlet';
    if(/personal portrait/.test(text))return 'personal';
    if(/khắc sâu/.test(text))return 'ksmm';
    if(/trong slide|bài tập.*slide/.test(text))return 'slides';
    if(/reading|listening|read-lis/.test(text)||task.type==='rl')return 'rl';
    if(/quay video|video speaking|video.*câu hỏi/.test(text))return 'speaking';
    if(task.type==='wt1')return 'wt1';
    if(task.type==='wt2')return 'wt2';
    return task.taskKind||'speaking';
  };
  (database.curricula['write-speak-60']?.tasks||[]).forEach(task=>{const taskKind=inferWriteSpeakTaskKind(task);task.taskKind=taskKind;task.type=taskKinds[taskKind]?.type||task.type;});
  let authorToolbar=placeholder=>`<div class="author-editor"><div class="author-toolbar"><button type="button" data-author-format="bold"><b>B</b></button><button type="button" data-author-format="italic"><i>I</i></button><button type="button" data-author-format="underline"><u>U</u></button><button type="button" data-author-format="insertUnorderedList">• List</button><button type="button" data-author-format="insertOrderedList">1. List</button><button type="button" data-author-format="insertTable"><i class=ic-grid></i> Bảng</button><button type="button" data-author-format="justifyLeft">≡</button><button type="button" data-author-format="justifyCenter">≡</button><button type="button" data-author-format="justifyRight">≡</button><select data-author-font><option value="">Font</option><option>Arial</option><option>Calibri</option><option>Georgia</option><option>Garamond</option><option>Poppins</option><option>Nunito</option></select><select data-author-size><option value="">Cỡ chữ</option><option value="3">14</option><option value="4">16</option><option value="5">18</option><option value="6">22</option></select><input type="color" value="#14213d" data-author-colour aria-label="Màu chữ"/></div><div class="rich-compose rich-author-content" contenteditable="true" data-placeholder="${escape(placeholder)}"></div></div>`;
  authorToolbar=(placeholder,allowInlineImage=false)=>{
    if(!document.querySelector('#ipu-author-toolbar-style')){const style=document.createElement('style');style.id='ipu-author-toolbar-style';style.textContent='.task-builder-modal{width:min(1280px,96vw)!important;max-width:1280px!important;max-height:calc(100vh - 28px)!important;overflow:hidden;display:flex!important;flex-direction:column}.author-toolbar{display:flex;align-items:center;gap:4px;flex-wrap:wrap;padding:10px 12px;border:1px solid var(--line);border-radius:11px 11px 0 0;background:linear-gradient(180deg,#fff,#fbfcff)}.author-toolbar button{height:32px;min-width:32px;border:1px solid transparent;border-radius:7px;background:white;color:#233653;font-weight:800}.author-toolbar button:hover{background:#eef5ff;border-color:#c9d8ef}.author-toolbar .editor-tool-group{margin-left:0!important}.author-toolbar .author-swatch{width:20px;min-width:20px;height:20px;border:2px solid white;border-radius:50%;box-shadow:0 0 0 1px #b9c7d7}.author-toolbar .author-highlight{min-width:auto;padding:0 7px;font-size:12px}.author-toolbar select{height:30px;border:1px solid #d5dfed;border-radius:7px;background:white;color:#314561;padding:0 6px;font-size:12px;font-weight:700}.author-editor .rich-author-content{border-radius:0 0 10px 10px;min-height:260px;max-height:48vh;overflow:auto}.ipu-table-resize{width:420px;max-width:100%;min-width:170px;min-height:96px;resize:both;overflow:auto;margin:12px 0;border:1px solid #aebed1;background:white}.ipu-editable-table{border-collapse:collapse;width:100%;margin:0}.ipu-editable-table td{border:1px solid #aebed1;min-width:78px;padding:8px;vertical-align:top}.ipu-editable-table td:focus{outline:2px solid #9dc9f5;outline-offset:-2px}@media(max-width:760px){.task-builder-modal{width:calc(100vw - 22px)!important;max-height:calc(100vh - 22px)}.author-toolbar .tool-label{display:none!important}.author-editor .rich-author-content{min-height:220px;max-height:36vh}}';document.head.append(style);}
    const swatches=[['navy','#14213d'],['red','#dc2626'],['orange','#ff4b0b'],['blue','#2563eb'],['green','#16a34a'],['purple','#7c3aed']].map(([tone,colour])=>`<button type="button" class="ink-swatch ${tone}" data-author-colour="${colour}" title="Màu chữ" aria-label="Màu chữ"></button>`).join('');
    const highlights=[['yellow','#fff3a8','Vàng'],['green','#c8f2d5','Lá'],['blue','#cfe7ff','Lam'],['pink','#ffd6e3','Hồng'],['gray','#d9dee7','Xám']].map(([tone,colour,label])=>`<button type="button" class="highlight-choice ${tone}" data-author-highlight="${colour}" title="Highlight ${label}">${label}</button>`).join('');
    const tables='<span class="ipu-table-tools" aria-label="Công cụ bảng"><b><i class=ic-grid></i> Bảng</b><button type="button" data-table-action="insert" title="Chèn bảng 3 × 3">＋</button><button type="button" data-table-action="add-row" title="Thêm hàng">+H</button><button type="button" data-table-action="delete-row" title="Xóa hàng">−H</button><button type="button" data-table-action="add-column" title="Thêm cột">+C</button><button type="button" data-table-action="delete-column" title="Xóa cột">−C</button></span>';
    const imageTool=allowInlineImage?'<button type="button" data-author-image-trigger title="Chèn ảnh vào nội dung" aria-label="Chèn ảnh"><i class=ic-image></i> Ảnh</button><input type="file" accept="image/png,image/jpeg,image/webp" data-author-image-input hidden>':'';
    return `<div class="author-editor"><div class="author-toolbar ipu-three-row-toolbar"><div class="ipu-marking-toolbar"><div class="ipu-marking-toolbar__row"><select data-author-font aria-label="Font chữ" title="Font chữ"><option value="">Font</option><option>Arial</option><option>Calibri</option><option>Georgia</option><option>Garamond</option><option>Poppins</option><option>Nunito</option></select><select data-author-size aria-label="Cỡ chữ" title="Cỡ chữ"><option value="">Cỡ chữ</option><option value="3">14</option><option value="4">16</option><option value="5">18</option><option value="6">22</option></select><span class="ipu-toolbar-divider"></span><button type="button" data-author-format="bold" title="In đậm (Ctrl/Cmd + B)" aria-label="In đậm"><b>B</b></button><button type="button" data-author-format="italic" title="In nghiêng (Ctrl/Cmd + I)" aria-label="In nghiêng"><i>I</i></button><button type="button" data-author-format="underline" title="Gạch chân (Ctrl/Cmd + U)" aria-label="Gạch chân"><u>U</u></button><span class="ipu-toolbar-divider"></span><button type="button" data-author-format="undo" title="Hoàn tác (Ctrl/Cmd + Z)" aria-label="Hoàn tác"><i class="ipu-history-icon undo"><i class=ic-undo></i></i></button><button type="button" data-author-format="redo" title="Làm lại (Ctrl/Cmd + Shift + Z)" aria-label="Làm lại"><i class="ipu-history-icon redo"><i class=ic-redo></i></i></button>${imageTool}</div><div class="ipu-marking-toolbar__row"><button type="button" data-author-format="insertOrderedList" title="Danh sách đánh số (Ctrl/Cmd + Shift + 7)" aria-label="Danh sách đánh số"><i class="ipu-list-icon numbered"></i></button><button type="button" data-author-format="insertUnorderedList" title="Danh sách dấu đầu dòng (Ctrl/Cmd + Shift + 8)" aria-label="Danh sách dấu đầu dòng"><i class="ipu-list-icon bulleted"></i></button><span class="ipu-toolbar-divider"></span><button type="button" data-author-format="justifyLeft" title="Căn trái (Ctrl/Cmd + Shift + L)" aria-label="Căn trái"><i class="ipu-align-icon left"></i></button><button type="button" data-author-format="justifyCenter" title="Căn giữa (Ctrl/Cmd + Shift + E)" aria-label="Căn giữa"><i class="ipu-align-icon center"></i></button><button type="button" data-author-format="justifyRight" title="Căn phải (Ctrl/Cmd + Shift + R)" aria-label="Căn phải"><i class="ipu-align-icon right"></i></button><button type="button" data-author-format="justifyFull" title="Căn đều hai bên (Ctrl/Cmd + Shift + J)" aria-label="Căn đều hai bên"><i class="ipu-align-icon full"></i></button><span class="ipu-toolbar-divider"></span>${tables}</div><div class="ipu-marking-toolbar__row ipu-marking-toolbar__feedback-row"><span class="ipu-toolbar-label ipu-colour-label" title="Màu chữ" aria-label="Màu chữ">Aa</span><span class="colour-tools ipu-ink-tools">${swatches}</span><span class="ipu-toolbar-divider"></span><span class="ipu-toolbar-label ipu-highlight-label" title="Màu highlight" aria-label="Màu highlight"><i class=ic-highlight></i></span><span class="colour-tools ipu-highlight-tools">${highlights}</span></div></div></div><div class="rich-compose rich-author-content" contenteditable="true" data-placeholder="${escape(placeholder)}"></div></div>`;
  };
  const builderFields=kind=>{
    const baseKind=taskKinds[kind]?.baseKind||kind;
    kind=baseKind;
    if(kind==='folder')return `<p class="task-builder-note">Học viên sẽ dán link Google Drive/Docs của folder. Không cần cấu hình thêm.</p>`;
    if(kind==='quizlet')return `<label>Link Quizlet<input id="builder-quizlet" type="url" placeholder="https://quizlet.com/..." required></label>`;
    if(kind==='selfStudy')return `<p class="task-builder-note">Học viên tự ôn tập nội dung của bài rồi bấm “Đánh dấu là đã hoàn thành”. Task này không cần link và Giáo viên không phải chấm.</p><label>Nội dung / hướng dẫn tự ôn (không bắt buộc)</label>${authorToolbar('Ghi nội dung hoặc hướng dẫn tự ôn cho học viên...')}`;
    if(kind==='slides')return `<label>Nội dung/template hiển thị cho học viên</label>${authorToolbar('Soạn bài tập trên slide; đặt con trỏ rồi bấm “Ảnh” để chèn hình vào nội dung.',true)}<small class="task-builder-note">Ảnh được tải lên IPU và lưu cùng đề bài; không dùng ảnh tạm từ clipboard.</small>`;
    if(['personal','ksmm','teacherExtra'].includes(kind))return `<label>Nội dung/template hiển thị cho học viên</label>${authorToolbar('Soạn template, câu hỏi hoặc hướng dẫn để học viên làm trực tiếp...')}`;
    if(kind==='speaking'||kind==='finalSpeaking')return `<label>Link video câu hỏi (YouTube / Drive)<input id="builder-video" type="url" placeholder="https://..."></label><label>Danh sách câu hỏi / hướng dẫn</label>${authorToolbar('Nhập câu hỏi Speaking hoặc hướng dẫn quay video...')}`;
    if(kind==='writingPractice')return `<label>Đề bài / hướng dẫn Writing</label>${authorToolbar('Nhập đề bài Writing luyện tập...')}<label>Số từ tối thiểu<input id="builder-min-words" type="number" min="0" value="120"></label>`;
    if(kind==='resource')return `<label>Link tài liệu (Google Docs / Slides)<input id="builder-resource" type="url" placeholder="https://..."></label><p class="task-builder-note">Học viên sẽ mở tài liệu và tự đánh dấu hoàn thành.</p>`;
    if(kind==='wt1')return `<label>Ảnh đề Task 1<input id="builder-image" type="file" accept="image/*"></label><label>Đề bài / hướng dẫn</label>${authorToolbar('Nhập prompt Task 1...')}<label>Gợi ý của Giáo viên<input id="builder-hints" placeholder="Gợi ý và từ vựng cho học viên"></label>`;
    if(kind==='wt2'||kind==='finalWriting')return `<label>Writing prompt Task 2</label>${authorToolbar('Nhập đề bài Task 2...')}<label>Gợi ý của Giáo viên<input id="builder-hints" placeholder="Gợi ý và từ vựng cho học viên"></label>`;
    return `<p class="task-builder-note">Học viên sẽ làm đề và nhập số câu đúng. Hạn nộp mặc định là ngày cuối khóa.</p>`;
  };
  const taskBuilderModal=(scope,session,classId='',existingTask=null)=>{
    const isTeacher=scope==='class';
    if(!document.querySelector('#ipu-task-builder-modal-style')){const style=document.createElement('style');style.id='ipu-task-builder-modal-style';style.textContent='.task-builder-modal{width:min(1280px,96vw)!important;max-width:1280px!important;max-height:calc(100vh - 28px)!important;overflow:hidden;display:flex!important;flex-direction:column}.builder-kind-line{display:flex;gap:10px;align-items:end}.builder-kind-line>label{flex:1}.builder-kind-line .btn{margin:0 0 1px;white-space:nowrap}.task-type-builder{display:grid;gap:12px}.task-type-builder small{display:block;margin-top:4px;color:#667a94;font-size:12px}@media(max-width:760px){.task-builder-modal{width:calc(100vw - 22px)!important;max-height:calc(100vh - 22px)}.builder-kind-line{align-items:stretch;flex-direction:column}}';document.head.append(style);}
    const deadlineInputs=isTeacher?`<div class="task-deadline-grid"><label>Deadline nộp<input id="builder-submit-deadline" type="datetime-local" required></label><label>Deadline chấm<input id="builder-mark-deadline" type="datetime-local" required></label></div>`:`<div class="task-builder-deadline-inline"><span>Deadline theo quy tắc giáo án</span>${button('Set deadline','configure-deadlines','plain small-action')}</div>`;
    const existingKind=normalizeTaskKind(existingTask?.taskKind||'folder',existingTask||{});
    const curriculum=isTeacher?(database.curricula[database.classes.find(item=>item.id===classId)?.curriculumId]||currentCurriculum()):currentCurriculum();
    const existingImagePreview=existingTask?.promptImage?`<section id="builder-image-preview" class="builder-current-image"><div><b>Ảnh đề hiện tại</b><small>Chọn ảnh mới để thay thế ảnh này.</small></div><img src="${escape(existingTask.promptImage)}" alt="Ảnh đề Task 1 hiện tại"></section>`:'';
    const kindOptions=taskKindOptionsFor(scope,curriculum,existingTask?existingKind:'').map(([id,item])=>`<option value="${id}" ${id===existingKind?'selected':''}>${escape(item.label)}</option>`).join('');
    const addType=isTeacher?'':button('+ Thêm loại task','open-task-type-builder','outline small-action',`data-scope="${scope}" data-session="${session}"`);
    const classSource=isTeacher?'<p class="task-builder-note"><b>Nguồn:</b> Task do GV tại lớp giao riêng. Team Aca có thể theo dõi task này trong giáo án lớp nhưng không sửa nội dung thay GV.</p>':'';
    const rolloutClasses=!isTeacher?(database.classes||[]).filter(item=>item.curriculumId===curriculum?.id&&!['completed','cancelled','Đã hoàn thành','Đã hủy'].includes(item.learningStatus||item.status)):[];
    const rolloutChoices=rolloutClasses.map(record=>{
      const currentSession=classProgressSession(record),past=currentSession>=Number(session);
      const className=record.name||record.id,showCode=record.id&&record.id!==className;
      return `<label class="task-builder-rollout-class ${past?'is-past':''}" data-builder-class-row data-search-text="${escape(`${className} ${record.id||''}`.toLowerCase())}"><input type="checkbox" data-builder-rollout-class="${escape(record.id)}" ${past?'disabled':''}><span class="task-builder-class-main"><b>${escape(className)}</b>${showCode?`<small>${escape(record.id)}</small>`:''}</span><span class="task-builder-class-status"><em>Buổi ${currentSession}</em><small>${past?'Đã qua Buổi này':'Có thể áp dụng'}</small></span></label>`;
    }).join('')||'<small class="muted">Chưa có lớp đang học dùng giáo án này.</small>';
    const localNow=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
    const rolloutPanel='';
    const mainButton='';
    const saveOnly=button(isTeacher?(existingTask?'Lưu thay đổi':'Lưu task'):'Lưu vào giáo án','save-configured-task','outline',`data-scope="${scope}" data-session="${session}" data-class-id="${classId}" data-edit-id="${existingTask?.id||''}"`);
    modal(`<section class="task-builder-shell"><header class="task-builder-head"><div><p class="eyebrow">${isTeacher?'GIÁO VIÊN / TASK RIÊNG':'TEAM HỌC THUẬT / GIÁO ÁN'}</p><h2>${existingTask?'Chỉnh sửa':'Thêm'} task · Buổi ${session}</h2></div></header>${existingTask?'<p class="task-builder-existing-note">Các nội dung hiện tại đã được nạp vào form. Những gì bạn lưu sẽ thay thế nội dung hiện tại của task.</p>':''}${classSource}<div class="task-builder-layout"><aside class="task-builder-settings"><div class="builder-kind-line"><label>Loại task<select id="builder-kind">${kindOptions}</select></label>${addType}</div><label class="teacher-marking-builder"><span>Giáo viên chấm</span><input id="builder-marking" type="checkbox" ${existingTask?.requiresTeacherMarking ?? taskKinds[existingKind].marking?'checked':''}><i></i></label><label>Tên bài tập<input id="builder-title" value="${escape(existingTask?.title||'')}" placeholder="Nhập tên bài tập" required></label>${deadlineInputs}</aside><main class="task-builder-content"><div id="builder-fields">${builderFields(existingKind)}</div>${existingImagePreview}</main>${rolloutPanel}</div><footer class="task-builder-footer">${isTeacher?'':'<small class="task-builder-footnote">Lưu xong, bấm “Áp dụng cho lớp…” ở trang giáo án để lớp nhận thay đổi.</small>'}<div class="modal-actions">${saveOnly}</div></footer></section>`);
    document.querySelector('#modal-root .modal')?.classList.add('task-builder-modal');
    let builderDraft={
      authoredHtml:existingTask?.templateHtml||existingTask?.promptHtml||existingTask?.questionHtml||existingTask?.instructions||'',
      hints:existingTask?.hints||'',
      url:existingTask?.resource?.url||existingTask?.video||'',
      minWords:existingTask?.minWords||120,
      image:null,
      markingTouched:false,
    };
    document.querySelector('#modal-root')._ipuBuilderDraft=builderDraft;
    const captureBuilderDraft=()=>{
      const editor=document.querySelector('.rich-author-content');
      if(editor)builderDraft.authoredHtml=editor.innerHTML;
      const hints=document.querySelector('#builder-hints');if(hints)builderDraft.hints=hints.value;
      const url=document.querySelector('#builder-quizlet,#builder-resource,#builder-video');if(url)builderDraft.url=url.value;
      const minimum=document.querySelector('#builder-min-words');if(minimum)builderDraft.minWords=minimum.value;
      const image=document.querySelector('#builder-image')?.files?.[0];if(image)builderDraft.image=image;
    };
    const restoreBuilderDraft=()=>{
      const editor=document.querySelector('.rich-author-content');if(editor)editor.innerHTML=builderDraft.authoredHtml;
      const hints=document.querySelector('#builder-hints');if(hints)hints.value=builderDraft.hints;
      ['#builder-quizlet','#builder-resource','#builder-video'].forEach(selector=>{const input=document.querySelector(selector);if(input)input.value=builderDraft.url;});
      const minimum=document.querySelector('#builder-min-words');if(minimum)minimum.value=builderDraft.minWords;
    };
    const refresh=()=>{
      captureBuilderDraft();
      const kind=document.querySelector('#builder-kind').value,meta=taskKinds[kind];
      document.querySelector('#builder-fields').innerHTML=builderFields(kind);
      restoreBuilderDraft();
      const marking=document.querySelector('#builder-marking');
      if(marking&&!builderDraft.markingTouched)marking.checked=meta.marking;
    };
    document.querySelector('#builder-kind')?.addEventListener('change',refresh);
    document.querySelector('#builder-marking')?.addEventListener('change',()=>{builderDraft.markingTouched=true;});
    const updateBuilderSelection=()=>{const checked=[...document.querySelectorAll('[data-builder-rollout-class]:checked')].length,count=document.querySelector('[data-builder-selection-count]');if(count)count.textContent=checked?`${checked} lớp đã chọn`:'Chưa chọn lớp nào';};
    const updatePastClassAvailability=()=>{const allow=document.querySelector('#builder-rollout-include-past')?.checked;document.querySelectorAll('.task-builder-rollout-class.is-past').forEach(row=>{const input=row.querySelector('[data-builder-rollout-class]');if(input)input.disabled=!allow;row.classList.toggle('is-disabled',!allow);});};
    document.querySelector('#builder-rollout-scope')?.addEventListener('change',event=>{const selected=document.querySelector('.task-builder-rollout-selected');if(selected)selected.hidden=event.target.value!=='selected';});
    document.querySelector('#builder-rollout-include-past')?.addEventListener('change',()=>{updatePastClassAvailability();updateBuilderSelection();});
    document.querySelectorAll('[data-builder-rollout-class]').forEach(input=>input.addEventListener('change',updateBuilderSelection));
    document.querySelector('[data-builder-class-search]')?.addEventListener('input',event=>{const query=event.target.value.trim().toLowerCase();document.querySelectorAll('[data-builder-class-row]').forEach(row=>row.hidden=Boolean(query)&&!row.dataset.searchText.includes(query));});
    document.querySelector('[data-builder-select-all]')?.addEventListener('click',()=>{document.querySelectorAll('[data-builder-rollout-class]:not(:disabled)').forEach(input=>{if(!input.closest('[hidden]'))input.checked=true;});updateBuilderSelection();});
    updatePastClassAvailability();updateBuilderSelection();
    if(existingTask){
      const html=existingTask.templateHtml||existingTask.promptHtml||existingTask.questionHtml||existingTask.instructions||'';
      const author=document.querySelector('.rich-author-content'); if(author) author.innerHTML=html;
      const url=existingTask.resource?.url||existingTask.video||'';
      ['#builder-quizlet','#builder-resource','#builder-video'].forEach(selector=>{const input=document.querySelector(selector);if(input)input.value=url;});
      const hints=document.querySelector('#builder-hints');if(hints)hints.value=existingTask.hints||'';
      const minimum=document.querySelector('#builder-min-words');if(minimum)minimum.value=existingTask.minWords||120;
      const submit=document.querySelector('#builder-submit-deadline'),mark=document.querySelector('#builder-mark-deadline');
      if(submit&&existingTask.manualSubmitDeadline)submit.value=new Date(existingTask.manualSubmitDeadline).toISOString().slice(0,16);
      if(mark&&existingTask.manualMarkDeadline)mark.value=new Date(existingTask.manualMarkDeadline).toISOString().slice(0,16);
    }
    document.querySelector('#builder-image')?.addEventListener('change',event=>{
      const file=event.target.files?.[0];if(!file)return;builderDraft.image=file;
      const reader=new FileReader();reader.onload=()=>{
        let preview=document.querySelector('#builder-image-preview');
        if(!preview){preview=document.createElement('section');preview.id='builder-image-preview';preview.className='builder-current-image';document.querySelector('#builder-fields')?.insertAdjacentElement('afterend',preview);}
        preview.innerHTML=`<div><b>Ảnh đề mới</b><small>Ảnh này sẽ thay thế ảnh hiện tại khi bạn lưu thay đổi.</small></div><img src="${reader.result}" alt="Xem trước ảnh đề mới">`;
      };reader.readAsDataURL(file);
    });
  };
  const dueForDefault=dueFor;
  dueFor=(task,classId=task.classId||state.params.classId||defaultClassId)=>{
    if(task.source==='student_extra')return null;
    if(task.manualSubmitDeadline)return new Date(task.manualSubmitDeadline);
    if(task.deadline)return new Date(task.deadline);
    const record=database.classes.find(item=>item.id===classId),rules=database.curriculumDeadlineRules?.[record?.curriculumId||'']||{};
    const kind=task.taskKind||task.type,rule=rules[kind]||rules[task.type];
    if(!rule)return supabaseOnly?null:dueForDefault(task,classId);
    const sessions=sessionDates(classId),lesson=sessions[task.session-1]||new Date();
    if(rule.submitDays==='course_end'){const last=sessions[41]||lesson;return new Date(last.setHours(23,59,0,0));}
    const due=new Date(lesson);due.setDate(due.getDate()+Number(rule.submitDays||4));due.setHours(23,59,0,0);return due;
  };
  database.curriculumDeadlineRules ||= {};
  if(!supabaseOnly){
    database.curriculumDeadlineRules['write-speak-60'] ||= {folder:{submitDays:4,markDays:11},quizlet:{submitDays:4,markDays:11},personal:{submitDays:4,markDays:11},ksmm:{submitDays:4,markDays:11},slides:{submitDays:4,markDays:11},speaking:{submitDays:4,markDays:11},wt1:{submitDays:4,markDays:11},wt2:{submitDays:4,markDays:11},rl:{submitDays:'course_end',markDays:'course_end'},finalWriting:{submitDays:4,markDays:11},finalSpeaking:{submitDays:4,markDays:11}};
    database.curriculumDeadlineRules['pre-write-speak-50'] ||= {folder:{submitDays:4,markDays:11},quizlet:{submitDays:4,markDays:11},writingPractice:{submitDays:4,markDays:11},speaking:{submitDays:4,markDays:11},resource:{submitDays:4,markDays:11},finalWriting:{submitDays:4,markDays:11},finalSpeaking:{submitDays:4,markDays:11}};
  }
  const submissionModeConfigured=submissionModeFor;
  submissionModeFor=task=>{const kind=normalizeTaskKind(task.taskKind||task.type,task);return taskKinds[kind]?.mode||submissionModeConfigured(task);};
  const courseWithConfiguredTasks=course;
  course=function(){
    const html=courseWithConfiguredTasks();
    return html.replace(/data-action="open-task"/g,'data-action="open-configured-task"');
  };
  academicModule?.installCurriculumListAndPreview(sharedScope);
  const teacherCurriculumWithTaskBuilder=teacherClassCurriculum;
  teacherClassCurriculum=function(){return teacherCurriculumWithTaskBuilder().replace(/data-action="add-class-curriculum-task"/g,'data-action="open-configured-class-task"');};
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action]');if(!trigger)return;
    const action=trigger.dataset.action;
    if(action==='add-duplicate-task'||action==='academic-add-task'){
      event.preventDefault();event.stopImmediatePropagation();
      const session=Number(trigger.dataset.session||1);
      taskBuilderModal('academic',session);
      return;
    }
    if(action==='open-task-type-builder'){
      event.stopImmediatePropagation();
      const baseOptions=taskKindOptionsFor('academic',currentCurriculum()).filter(([id,meta])=>!meta.custom&&!meta.teacherClassOnly).map(([id,meta])=>`<option value="${id}">${escape(meta.label)}</option>`).join('');
      modal(`<section class="task-type-builder"><p class="eyebrow">TEAM HỌC THUẬT / DANH MỤC TASK</p><h2>Thêm loại task mới</h2><p class="muted">Tên này sẽ trở thành lựa chọn dùng chung khi tạo hoặc chỉnh sửa task. Chọn mẫu giao diện để IPU biết học viên sẽ nộp bài như thế nào.</p><label>Tên loại task<input id="new-task-type-label" placeholder="Ví dụ: Bài phản xạ nhanh" required></label><label>Mã loại task<input id="new-task-type-code" placeholder="Ví dụ: quick_response" pattern="[a-z][a-z0-9_]*" required><small>Chỉ dùng chữ thường, số và dấu gạch dưới. Mã không đổi sau khi tạo.</small></label><label>Mẫu giao diện / cách nộp bài<select id="new-task-type-base">${baseOptions}</select></label><label class="teacher-marking-builder"><span>Mặc định Giáo viên chấm</span><input id="new-task-type-marking" type="checkbox"><i></i></label><div class="modal-actions">${button('Tạo loại task','save-task-type','primary',`data-scope="${trigger.dataset.scope}" data-session="${trigger.dataset.session}"`)}${button('Hủy','close-modal','outline')}</div></section>`);
      return;
    }
    if(action==='save-task-type'){
      event.stopImmediatePropagation();
      const label=document.querySelector('#new-task-type-label')?.value.trim();
      const code=String(document.querySelector('#new-task-type-code')?.value||'').trim().toLowerCase().replace(/[^a-z0-9_]/g,'_').replace(/_+/g,'_').replace(/^_+|_+$/g,'');
      const base=document.querySelector('#new-task-type-base')?.value;
      const baseMeta=taskKinds[base];
      if(!label||!code||!/^[a-z][a-z0-9_]{1,63}$/.test(code)||!baseMeta){notify('Hãy nhập tên, mã hợp lệ và chọn mẫu giao diện cho loại task mới.');return;}
      if(taskKinds[code]){notify('Mã loại task này đã tồn tại. Hãy dùng mã khác.');return;}
      if(!state.authenticated||!authBridge?.enabled){notify('Hãy đăng nhập Team học thuật để tạo loại task trên IPU.');return;}
      trigger.disabled=true;
      try{
        const saved=await authBridge.saveTaskType({taskKind:code,label,baseTaskKind:base,submissionMode:baseMeta.mode,defaultRequiresTeacherMarking:document.querySelector('#new-task-type-marking')?.checked});
        registerTaskType(saved);
        document.querySelector('#modal-root').innerHTML='';
        taskBuilderModal(trigger.dataset.scope||'academic',Number(trigger.dataset.session)||1);
        notify('Đã tạo loại task mới. Loại này đã sẵn sàng để chọn lại trên IPU.');
      }catch(error){notify(error instanceof Error?error.message:'Không thể tạo loại task mới.');}
      finally{trigger.disabled=false;}
      return;
    }
    if(action==='new-extra'&&state.role==='teacher'){event.stopImmediatePropagation();taskBuilderModal('class',Number(trigger.dataset.session||13),trigger.dataset.classId||state.params.classId||defaultClassId);return;}
    if(action==='open-configured-academic-task'){event.stopImmediatePropagation();taskBuilderModal('academic',Number(trigger.dataset.session));return;}
    if(action==='open-configured-class-task'){event.stopImmediatePropagation();taskBuilderModal('class',Number(trigger.dataset.session),trigger.dataset.classId||state.params.classId||defaultClassId);return;}
    if(action==='create-curriculum'){
      event.stopImmediatePropagation();
      modal(`<h2>Tạo giáo án mới</h2><p class="muted">Chọn level để hệ thống áp dụng đúng nhóm task. Mã nhận diện được tạo tự động.</p><label>Loại giáo án<select id="new-curriculum-level"><option value="write-speak-60" data-level-name="Write-Speak 6.0" data-sessions="42" selected>Write-Speak 6.0</option><option value="pre-writing-speaking" data-level-name="Pre-Write-Speak (Pre B)" data-sessions="25">Pre-Write-Speak (Pre B)</option><option value="read-lis-60" data-level-name="Read-Lis 6.0" data-sessions="30">Read-Lis 6.0</option><option value="pre-reading-listening" data-level-name="Pre Read-Lis (Pre A)" data-sessions="24">Pre Read-Lis (Pre A)</option></select></label><label>Số buổi<input id="new-curriculum-sessions" type="number" min="1" max="100" value="42"></label><p class="muted">Bạn không cần đặt mã giáo án. Có thể đổi số buổi nếu chương trình thực tế khác mặc định.</p>${button('Tạo giáo án','save-new-curriculum','primary')}`);
      const levelSelect=document.querySelector('#new-curriculum-level');
      levelSelect?.addEventListener('change',()=>{const sessions=document.querySelector('#new-curriculum-sessions');if(sessions)sessions.value=levelSelect.selectedOptions[0]?.dataset.sessions||'42';});
      return;
    }
    if(action==='save-new-curriculum'){
      event.stopImmediatePropagation();
      const levelSelect=document.querySelector('#new-curriculum-level'),levelName=levelSelect?.selectedOptions?.[0]?.dataset.levelName||'',idPrefix=levelSelect?.value||'',name=levelName,id=idPrefix?`${idPrefix}-${crypto.randomUUID()}`:'',sessions=Number(document.querySelector('#new-curriculum-sessions').value);
      if(!name||!id||sessions<1||sessions>100){notify('Hãy chọn loại giáo án và nhập số buổi hợp lệ.');return;}
      database.curricula[id]={id,name,levelName,sessions,tasks:[]};database.curriculumDeadlineRules[id]=JSON.parse(JSON.stringify(database.curriculumDeadlineRules['write-speak-60']));save();document.querySelector('#modal-root').innerHTML='';go('curriculum-edit',{curriculumId:id});notify('Đã tạo giáo án nháp mới.');return;
    }
    if(action==='configure-deadlines'){event.stopImmediatePropagation();const curriculum=currentCurriculum(),types=curriculum.id==='write-speak-60'?taskKindOptionsFor('academic').map(([kind])=>kind):[...new Set((curriculum.tasks||[]).map(task=>normalizeTaskKind(task.taskKind||task.type,task)))],rules=database.curriculumDeadlineRules[curriculum.id]||{};modal(`<style>.deadline-config{display:grid;gap:10px;margin:18px 0}.deadline-rule-row{display:grid;grid-template-columns:minmax(140px,1fr) minmax(220px,1.25fr) minmax(220px,1.25fr);gap:12px;align-items:center;padding:13px;border:1px solid #dce7f3;border-radius:12px;background:#fbfdff}.deadline-rule-row>b{color:#064b9b}.deadline-field{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px;align-items:center}.deadline-field>span{display:grid;gap:4px;font-size:12px;font-weight:800;color:#52647d}.deadline-field input[type=number]{width:100%;padding:9px;border:1px solid #cbd9e8;border-radius:8px;font:inherit}.deadline-field input:disabled{background:#f1f4f7;color:#8b98a9}.deadline-end{font-size:12px;font-weight:700;color:#5f7188;white-space:nowrap;display:flex;gap:5px;align-items:center}@media(max-width:720px){.deadline-rule-row{grid-template-columns:1fr}.deadline-field{grid-template-columns:1fr auto}}</style><h2>Set deadline · ${escape(curriculum.name)}</h2><p class="muted">Thiết lập theo <b>loại bài tập</b> và tính từ ngày giao của Buổi học. Task Giáo viên giao riêng vẫn dùng deadline tự đặt.</p><div class="deadline-config">${types.map(type=>{const rule=rules[type]||{submitDays:4,markDays:11},submitEnd=rule.submitDays==='course_end',markEnd=rule.markDays==='course_end';return `<div class="deadline-rule-row"><b>${escape(taskKinds[type]?.label||skill[type]?.label||type)}</b><label class="deadline-field"><span>Deadline nộp sau ngày giao (ngày)<input type="number" min="0" data-rule-submit="${type}" value="${submitEnd?4:rule.submitDays}" ${submitEnd?'disabled':''}></span><span class="deadline-end"><input type="checkbox" data-rule-end="submit:${type}" ${submitEnd?'checked':''}> Đến ngày cuối khoá</span></label><label class="deadline-field"><span>Deadline chấm sau ngày giao (ngày)<input type="number" min="0" data-rule-mark="${type}" value="${markEnd?11:rule.markDays}" ${markEnd?'checked':''}></span><span class="deadline-end"><input type="checkbox" data-rule-end="mark:${type}" ${markEnd?'checked':''}> Đến ngày cuối khoá</span></label></div>`;}).join('')}</div>${button('Lưu quy tắc','save-deadline-rules','primary')}`);return;}
    if(action==='save-deadline-rules'){event.stopImmediatePropagation();const curriculum=currentCurriculum(),rules=database.curriculumDeadlineRules[curriculum.id]||{};document.querySelectorAll('[data-rule-submit]').forEach(input=>{const type=input.dataset.ruleSubmit,end=document.querySelector(`[data-rule-end="submit:${type}"]`)?.checked;rules[type]={...(rules[type]||{}),submitDays:end?'course_end':Math.max(0,Number(input.value)||4)};});document.querySelectorAll('[data-rule-mark]').forEach(input=>{const type=input.dataset.ruleMark,end=document.querySelector(`[data-rule-end="mark:${type}"]`)?.checked;rules[type]={...(rules[type]||{}),markDays:end?'course_end':Math.max(0,Number(input.value)||11)};});database.curriculumDeadlineRules[curriculum.id]=rules;save();document.querySelector('#modal-root').innerHTML='';render();notify('Đã lưu quy tắc deadline của giáo án.');return;}
    if(action==='save-configured-task'){
      event.stopImmediatePropagation();if(trigger.dataset.scope==='academic')state.academicSelectedSession=Number(trigger.dataset.session)||state.academicSelectedSession||1;const academicReturnPosition=trigger.dataset.scope==='academic'?{top:document.querySelector('.academic-curriculum-table-wrap')?.scrollTop||0,left:document.querySelector('.academic-curriculum-table-wrap')?.scrollLeft||0,pageTop:window.scrollY,pageLeft:window.scrollX}:null;const kind=document.querySelector('#builder-kind').value,meta=taskKinds[kind],baseKind=meta?.baseKind||kind,title=document.querySelector('#builder-title').value.trim();
      if(!title){notify('Hãy nhập tên bài tập.');return;}if(kind==='quizlet'&&!document.querySelector('#builder-quizlet')?.value.trim()){notify('Bài Quizlet cần có link tương ứng.');return;}
      const image=document.querySelector('#builder-image')?.files?.[0]||document.querySelector('#modal-root')?._ipuBuilderDraft?.image||null;
      const editId=trigger.dataset.editId||'';
      const existingTask=editId?currentCurriculum().tasks.find(item=>item.id===editId):null;
      let promptImage=existingTask?.promptImage||'';
      let promptImagePath=existingTask?.promptImagePath||existingTask?.promptImage||'';
      if(image){
        try { promptImagePath=authBridge?.enabled&&trigger.dataset.scope==='academic'
          ? await authBridge.uploadCurriculumImage(image,currentCurriculum().id)
          : authBridge?.enabled&&trigger.dataset.scope==='class'
            ? await authBridge.uploadClassTaskImage(image,trigger.dataset.classId)
            : await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(image);});
          promptImage=promptImagePath;
        } catch(error) { notify(error.message||'Không thể tải ảnh đề lên.'); return; }
      }
      // Lưới an toàn: đề cũ còn ảnh base64 sẽ được chuyển vào kho tệp khi lưu lại.
      const movedImages=await moveInlineDataImagesToStorage(document.querySelector('.rich-author-content'));if(movedImages)notify(`Đã chuyển ${movedImages} ảnh trong đề vào kho tệp.`);
      const authoredHtml=document.querySelector('.rich-author-content')?.innerHTML.trim()||'';
      const authoredText=document.querySelector('.rich-author-content')?.innerText.trim()||'';
      const task={id:editId||`${trigger.dataset.scope==='class'?'class':'curriculum'}-${Date.now()}`,session:Number(trigger.dataset.session),type:meta.type,taskKind:kind,title,instructions:authoredText,hints:document.querySelector('#builder-hints')?.value.trim()||'',video:document.querySelector('#builder-video')?.value.trim()||'',resource:baseKind==='quizlet'?{label:'Mở Quizlet',url:document.querySelector('#builder-quizlet')?.value.trim()}:baseKind==='resource'?{label:'Mở tài liệu',url:document.querySelector('#builder-resource')?.value.trim()}:undefined,promptImage,promptImagePath,minWords:baseKind==='writingPractice'?Math.max(0,Number(document.querySelector('#builder-min-words')?.value)||0):undefined,templateHtml:['personal','ksmm','slides','teacherExtra','selfStudy'].includes(baseKind)?authoredHtml:'',promptHtml:['wt1','wt2','finalWriting','writingPractice'].includes(baseKind)?authoredHtml:'',questionHtml:['speaking','finalSpeaking'].includes(baseKind)?authoredHtml:'',requiresTeacherMarking:document.querySelector('#builder-marking').checked,commitmentEligible:existingTask?.commitmentEligible??true,status:'missing',source:trigger.dataset.scope==='class'?'teacher_extra':'master'};
      if(existingTask&&choiceGroupIdFor(existingTask)&&(Number(task.session)!==Number(existingTask.session)||task.type!==existingTask.type||task.taskKind!==existingTask.taskKind||Boolean(task.requiresTeacherMarking)!==Boolean(existingTask.requiresTeacherMarking))){notify('Tách nhóm lựa chọn trước khi đổi Buổi, dạng task hoặc hình thức chấm.');return;}
      let rolloutAffected=null;
      if(trigger.dataset.scope==='class'){
        task.classId=trigger.dataset.classId;
        task.manualSubmitDeadline=document.querySelector('#builder-submit-deadline').value;
        task.manualMarkDeadline=document.querySelector('#builder-mark-deadline').value;
        if(!task.manualSubmitDeadline||!task.manualMarkDeadline){notify('Task Giáo viên giao thêm cần đủ deadline nộp và chấm.');return;}
        if(!state.authenticated||!authBridge?.enabled){notify('Hãy đăng nhập để lưu task riêng của lớp trên IPU.');return;}
        try {
          const saved=await authBridge.saveClassTask({
            classId:task.classId, taskCode:task.id, session:task.session, title:task.title,
            taskKind:task.taskKind, instructionsHtml:authoredHtml||task.instructions,
            resourceUrl:task.resource?.url||task.video||null, promptImagePath:task.promptImagePath||null,
            minimumWords:task.minWords??null, requiresTeacherMarking:task.requiresTeacherMarking,
            submitDueAt:new Date(task.manualSubmitDeadline).toISOString(), markDueAt:new Date(task.manualMarkDeadline).toISOString(),
            taskData:{ instructions:task.instructions,hints:task.hints,video:task.video,templateHtml:task.templateHtml,promptHtml:task.promptHtml,questionHtml:task.questionHtml,taskKind:task.taskKind },
          });
          task.remoteTaskId=saved.id;task.classTaskId=saved.id;
        } catch(error) { notify(error instanceof Error?error.message:'Không thể lưu task riêng của lớp.');return; }
        classCurriculum(task.classId).addedTasks.push(task);
      }
      else {
        const curriculum=currentCurriculum();
        if(authBridge?.enabled){
          try {
            const saved=await authBridge.saveMasterTask({
              curriculumId: curriculum.id, revisionId: curriculum.revisionId, taskCode: task.id, session: task.session, taskKind: task.taskKind,
              title: task.title, shortTitle: task.shortTitle, instructionsHtml: authoredHtml||task.instructions,
              resourceUrl: task.resource?.url||null, promptImagePath: task.promptImagePath||null, minimumWords: task.minWords,
              requiresTeacherMarking: task.requiresTeacherMarking, commitmentEligible: task.commitmentEligible,
              isExam: ['finalWriting','finalSpeaking'].includes(task.taskKind), taskData: task.taskData={...(existingTask?.taskData||{}),
                instructions: task.instructions, hints: task.hints, video: task.video, templateHtml: task.templateHtml,
                promptHtml: task.promptHtml, questionHtml: task.questionHtml, taskKind: task.taskKind,
              },
            });
            task.remoteTaskId=saved.id;
            task.revisionId=saved.revisionId;
            // The server-selected revision is authoritative.  Do not leave a
            // stale browser revision ID in memory after a save.
            curriculum.revisionId=saved.revisionId;
          } catch(error) { notify(error.message||'Không thể lưu thay đổi vào Supabase.'); return; }
        }
        const position=curriculum.tasks.findIndex(item=>item.id===task.id);
        if(position>=0)curriculum.tasks.splice(position,1,task);else curriculum.tasks.push(task);
        if(trigger.dataset.applyRollout==='true'&&authBridge?.enabled&&task.remoteTaskId){
          try {
            const scope=document.querySelector('#builder-rollout-scope')?.value||'eligible';
            const classIds=[...document.querySelectorAll('[data-builder-rollout-class]:checked')].map(input=>input.dataset.builderRolloutClass);
            if(scope==='selected'&&!classIds.length){notify('Hãy chọn ít nhất một lớp để áp dụng.');return;}
            const rawTime=document.querySelector('#builder-rollout-at')?.value;
            if(!rawTime){notify('Hãy chọn thời điểm áp dụng.');return;}
            const result=await authBridge.createCurriculumTaskUpdate({curriculumId:curriculum.id,curriculumTaskId:task.remoteTaskId,taskCode:task.id,payload:taskRolloutPayload(task),scope,classIds,includePastSessions:Boolean(document.querySelector('#builder-rollout-include-past')?.checked),effectiveAt:new Date(rawTime).toISOString(),note:''});
            await authBridge.applyDueCurriculumTaskUpdates();
            rolloutAffected=Number(result?.affected_classes||0);
          } catch(error) { notify(error instanceof Error?error.message:'Đã lưu task nhưng chưa thể áp dụng cho lớp.'); return; }
        }
      }
      // Read the exact task back from Supabase before declaring the save
      // complete.  This prevents a browser-only preview from looking saved
      // when the next login would load a different revision or server value.
      if(trigger.dataset.scope==='academic'&&authBridge?.enabled){
        try {
          // Verify the exact persisted row rather than merely finding a task
          // with the same code in the shared curriculum pool. This makes an
          // image-save failure visible immediately.
          const snapshot=await authBridge.getDomainSnapshot();
          const verified=(snapshot.curriculumTasks||[]).find(row=>
            row.revision_id===task.revisionId && row.task_code===task.id
          );
          if(!verified?.id) throw new Error('Không tìm thấy task vừa lưu trong giáo án chung.');
          if(task.promptImagePath && verified.prompt_image_path!==task.promptImagePath){
            throw new Error('Ảnh đề chưa được liên kết với task của giáo án chung. Thay đổi chưa được xác nhận.');
          }
          hydrateLiveDomain(snapshot);
        }
        catch(error) {
          notify(error instanceof Error ? error.message : 'Không thể tải lại dữ liệu xác nhận từ Supabase.');
          return;
        }
      }
      save();document.querySelector('#modal-root').innerHTML='';render();if(academicReturnPosition)requestAnimationFrame(()=>{const table=document.querySelector('.academic-curriculum-table-wrap');if(table){table.scrollTop=academicReturnPosition.top;table.scrollLeft=academicReturnPosition.left;}window.scrollTo({left:academicReturnPosition.pageLeft,top:academicReturnPosition.pageTop,behavior:'instant'});});
      if(rolloutAffected!==null)notify(`Đã lưu và áp dụng thay đổi cho ${rolloutAffected} lớp; mã bài và lịch sử nộp vẫn giữ nguyên.`);
      else notify(`Đã lưu ${meta.label} vào giáo án trên IPU.`);
      return;
    }
    if(action==='open-task'&&taskById(trigger.dataset.id)&&submissionModeFor(taskById(trigger.dataset.id))==='rl_score'){
      event.stopImmediatePropagation();go('rl-submission',{id:trigger.dataset.id});return;
    }
    if(action==='open-configured-task'){
      event.stopImmediatePropagation();const task=taskById(trigger.dataset.id),mode=task&&submissionModeFor(task);if(!task)return;
      if(mode==='folder_link')go('folder-submission',{id:task.id});else if(mode==='document')go('document-submission',{id:task.id});else if(mode==='rl_score')go('rl-submission',{id:task.id});else if(mode==='resource_completion'&&slidePreviewUrl(task.resource?.url))go('slide-viewer',{id:task.id});else if(mode==='quizlet_completion'||mode==='resource_completion')window.open(task.resource?.url,'_blank','noopener');else go(task.type==='speaking'?'speaking':'writing',{id:task.id});return;
    }
  },true);
  let authorToolbarSelection=null;
  const rememberAuthorEditorSelection=editor=>{const selection=window.getSelection();if(editor&&selection?.rangeCount&&editor.contains(selection.getRangeAt(0).commonAncestorContainer))authorToolbarSelection={editor,range:selection.getRangeAt(0).cloneRange()};};
  document.addEventListener('selectionchange',()=>{const editor=document.activeElement?.closest?.('.author-editor .rich-author-content');if(editor)rememberAuthorEditorSelection(editor);});
  document.addEventListener('pointerdown',event=>{const control=event.target.closest('.author-toolbar [data-author-format],.author-toolbar [data-author-colour],.author-toolbar [data-author-highlight],.author-toolbar [data-author-font],.author-toolbar [data-author-size],.author-toolbar [data-author-image-trigger]');if(!control)return;rememberAuthorEditorSelection(control.closest('.author-editor')?.querySelector('.rich-author-content'));if(control.matches('button'))event.preventDefault();},true);
  document.addEventListener('mousedown',event=>{const control=event.target.closest('.author-toolbar [data-author-format],.author-toolbar [data-author-colour],.author-toolbar [data-author-highlight],.author-toolbar [data-author-font],.author-toolbar [data-author-size],.author-toolbar [data-author-image-trigger]');if(!control)return;rememberAuthorEditorSelection(control.closest('.author-editor')?.querySelector('.rich-author-content'));if(control.matches('button'))event.preventDefault();},true);
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-author-image-trigger]');if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    const editor=trigger.closest('.author-editor')?.querySelector('.rich-author-content');
    rememberAuthorEditorSelection(editor);
    trigger.closest('.author-editor')?.querySelector('[data-author-image-input]')?.click();
  },true);
  // Ảnh dán (Ctrl+V, kéo thả, copy từ Google Docs/Word) từng bị lưu thẳng vào
  // đề dưới dạng base64 (một đề tới 578 KB), làm mọi HV tải lại mỗi lần mở web.
  // Chuyển chúng vào kho tệp giống nút "chèn ảnh" (Thầy duyệt 2026-12-05).
  const authorImageScope=()=>{const saveButton=document.querySelector('.task-builder-modal [data-action="save-configured-task"]');return {scope:saveButton?.dataset.scope||'academic',classId:saveButton?.dataset.classId||state.params.classId||defaultClassId};};
  const uploadAuthorImageFile=async file=>{const {scope,classId}=authorImageScope();const storagePath=scope==='class'?await authBridge.uploadClassTaskImage(file,classId):await authBridge.uploadCurriculumImage(file,currentCurriculum().id);return {storagePath,src:await authBridge.createSignedCurriculumAssetUrl({path:storagePath})};};
  const moveInlineDataImagesToStorage=async editor=>{
    if(!editor||!state.authenticated||!authBridge?.enabled)return 0;
    const images=[...editor.querySelectorAll('img[src^="data:image"]')];let moved=0;
    for(const [index,image] of images.entries()){
      try{
        const blob=await (await fetch(image.getAttribute('src'))).blob();
        const type=/^image\/(png|jpeg|webp)$/.test(blob.type)?blob.type:'image/png';
        const file=new File([blob],`anh-de-${Date.now()}-${index}.${type.split('/')[1].replace('jpeg','jpg')}`,{type});
        const {storagePath,src}=await uploadAuthorImageFile(file);
        image.src=src;image.dataset.ipuStoragePath=storagePath;image.classList.add('ipu-task-template-image');moved++;
      }catch(error){console.warn('[IPU] Không chuyển được ảnh dán vào kho tệp',error);}
    }
    if(moved)editor.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertFromPaste'}));
    return moved;
  };
  document.addEventListener('paste',event=>{
    const editor=event.target.closest?.('.rich-author-content');if(!editor||!state.authenticated||!authBridge?.enabled)return;
    const files=[...(event.clipboardData?.files||[])].filter(file=>/^image\/(png|jpeg|webp)$/.test(file.type));
    const hasHtml=Boolean(event.clipboardData?.getData('text/html'));
    if(files.length&&!hasHtml){
      event.preventDefault();event.stopImmediatePropagation();
      (async()=>{for(const file of files){try{const {storagePath,src}=await uploadAuthorImageFile(file);if(!editor.isConnected)return;editor.focus({preventScroll:true});const image=document.createElement('img');image.src=src;image.alt='Ảnh trong đề bài';image.className='ipu-task-template-image';image.style.cssText='display:block;max-width:100%;height:auto;margin:10px 0;object-fit:contain';image.dataset.ipuStoragePath=storagePath;const selection=window.getSelection();const range=selection?.rangeCount&&editor.contains(selection.getRangeAt(0).commonAncestorContainer)?selection.getRangeAt(0):(()=>{const r=document.createRange();r.selectNodeContents(editor);r.collapse(false);return r;})();range.deleteContents();range.insertNode(image);range.setStartAfter(image);range.collapse(true);selection?.removeAllRanges();selection?.addRange(range);editor.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertFromPaste'}));notify('Đã tải ảnh dán vào kho tệp.');}catch(error){notify(error instanceof Error?error.message:'Không thể tải ảnh đã dán.');}}})();
      return;
    }
    window.setTimeout(()=>moveInlineDataImagesToStorage(editor).then(n=>{if(n)notify(`Đã chuyển ${n} ảnh dán vào kho tệp.`);}),0);
  },true);
  document.addEventListener('drop',event=>{const editor=event.target.closest?.('.rich-author-content');if(editor)window.setTimeout(()=>moveInlineDataImagesToStorage(editor),0);},true);
  document.addEventListener('change',async event=>{
    const input=event.target.closest('[data-author-image-input]');if(!input)return;
    event.stopImmediatePropagation();
    const file=input.files?.[0],editor=input.closest('.author-editor')?.querySelector('.rich-author-content');
    if(!file||!editor)return;
    if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>12*1024*1024){notify('Chọn ảnh PNG, JPG hoặc WebP nhỏ hơn 12 MB.');input.value='';return;}
    try{
      const saveButton=document.querySelector('.task-builder-modal [data-action="save-configured-task"]'),scope=saveButton?.dataset.scope||'academic';
      let src='',storagePath='';
      if(state.authenticated&&authBridge?.enabled){
        storagePath=scope==='class'
          ? await authBridge.uploadClassTaskImage(file,saveButton?.dataset.classId||state.params.classId||defaultClassId)
          : await authBridge.uploadCurriculumImage(file,currentCurriculum().id);
        src=await authBridge.createSignedCurriculumAssetUrl({path:storagePath});
      }else{
        src=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(new Error('Không đọc được ảnh đã chọn.'));reader.readAsDataURL(file);});
      }
      if(!editor.isConnected)throw new Error('Khung soạn đã đóng trước khi ảnh tải xong. Hãy mở lại và chèn ảnh lần nữa.');
      editor.focus({preventScroll:true});
      const selection=window.getSelection(),saved=authorToolbarSelection?.editor===editor&&editor.contains(authorToolbarSelection.range.commonAncestorContainer)?authorToolbarSelection.range:null;
      const range=saved||document.createRange();
      if(!saved){range.selectNodeContents(editor);range.collapse(false);}
      selection?.removeAllRanges();selection?.addRange(range);range.deleteContents();
      const image=document.createElement('img');image.src=src;image.alt=file.name||'Ảnh trong đề bài';image.className='ipu-task-template-image';image.style.cssText='display:block;max-width:100%;height:auto;margin:10px 0;object-fit:contain';image.loading='lazy';
      if(storagePath)image.dataset.ipuStoragePath=storagePath;
      range.insertNode(image);range.setStartAfter(image);range.collapse(true);selection?.removeAllRanges();selection?.addRange(range);
      rememberAuthorEditorSelection(editor);editor.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertFromPaste'}));
      notify('Đã chèn ảnh vào nội dung đề.');
    }catch(error){notify(error instanceof Error?error.message:'Không thể chèn ảnh vào đề bài.');}
    finally{input.value='';}
  },true);
  const focusAuthorEditor=editor=>{if(!editor)return;const saved=authorToolbarSelection?.editor===editor&&editor.contains(authorToolbarSelection.range.commonAncestorContainer)?authorToolbarSelection.range:null;editor.focus({preventScroll:true});if(!saved)return;const selection=window.getSelection();selection?.removeAllRanges();selection?.addRange(saved);};
  const runAuthorEditorCommand=(editor,command,value)=>{
    if(!editor)return false;
    focusAuthorEditor(editor);
    const selection=window.getSelection();
    if(!selection?.rangeCount||!editor.contains(selection.getRangeAt(0).commonAncestorContainer))return false;
    document.execCommand('styleWithCSS',false,true);
    const applied=document.execCommand(command,false,value);
    rememberAuthorEditorSelection(editor);
    editor.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'format'}));
    return applied;
  };
  const applyAuthorInlineStyle=(editor,property,value)=>{
    focusAuthorEditor(editor);
    const applied=applyRichTextInlineStyle(editor,property,value);
    rememberAuthorEditorSelection(editor);
    return applied;
  };
  const applyAuthorListCommand=(editor,command)=>{
    if(!editor)return;
    const tag=command==='insertOrderedList'?'OL':'UL',selection=window.getSelection();
    let range=selection?.rangeCount?selection.getRangeAt(0):null;
    let node=range?(range.startContainer.nodeType===Node.ELEMENT_NODE?range.startContainer:range.startContainer.parentElement):null;
    let currentList=node?.closest('ol,ul');
    if(currentList&&editor.contains(currentList)){
      if(currentList.tagName!==tag){const replacement=document.createElement(tag.toLowerCase());while(currentList.firstChild)replacement.append(currentList.firstChild);currentList.replaceWith(replacement);return;}
      const fragment=document.createDocumentFragment();
      [...currentList.children].forEach(item=>{const paragraph=document.createElement('p');while(item.firstChild)paragraph.append(item.firstChild);if(!paragraph.firstChild)paragraph.append(document.createElement('br'));fragment.append(paragraph);});
      currentList.replaceWith(fragment);return;
    }
    document.execCommand(command,false);
    range=selection?.rangeCount?selection.getRangeAt(0):null;
    node=range?(range.startContainer.nodeType===Node.ELEMENT_NODE?range.startContainer:range.startContainer.parentElement):null;
    currentList=node?.closest('ol,ul');
    if(currentList&&editor.contains(currentList)){
      if(currentList.tagName===tag)return;
      const replacement=document.createElement(tag.toLowerCase());while(currentList.firstChild)replacement.append(currentList.firstChild);currentList.replaceWith(replacement);return;
    }
    if(range&&editor.contains(range.commonAncestorContainer)){
      const block=node?.closest('p,div,blockquote,h1,h2,h3,h4,h5,h6,pre');
      if(block&&block!==editor&&editor.contains(block)){
        const list=document.createElement(tag.toLowerCase()),item=document.createElement('li');
        while(block.firstChild)item.append(block.firstChild);
        list.append(item);block.replaceWith(list);
        const caret=document.createRange();caret.selectNodeContents(item);caret.collapse(false);selection.removeAllRanges();selection.addRange(caret);rememberAuthorEditorSelection(editor);
        return;
      }
    }
    const list=document.createElement(tag.toLowerCase()),item=document.createElement('li');
    while(editor.firstChild)item.append(editor.firstChild);
    list.append(item);editor.append(list);
    const caret=document.createRange();caret.selectNodeContents(item);caret.collapse(false);selection?.removeAllRanges();selection?.addRange(caret);rememberAuthorEditorSelection(editor);
  };
  document.addEventListener('click',event=>{const tool=event.target.closest('[data-author-format]');if(!tool)return;event.preventDefault();const editor=tool.closest('.author-editor')?.querySelector('.rich-author-content');const command=tool.dataset.authorFormat;if(command==='insertTable'){focusAuthorEditor(editor);runAuthorEditorCommand(editor,'insertHTML','<table border="1"><tbody><tr><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table>');}else if(command==='insertOrderedList'||command==='insertUnorderedList'){focusAuthorEditor(editor);applyAuthorListCommand(editor,command);editor?.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'format'}));}else runAuthorEditorCommand(editor,command);rememberAuthorEditorSelection(editor);},true);
  document.addEventListener('click',event=>{const tool=event.target.closest('[data-author-colour],[data-author-highlight]');if(!tool)return;event.preventDefault();const editor=tool.closest('.author-editor')?.querySelector('.rich-author-content');runAuthorEditorCommand(editor,tool.dataset.authorColour?'foreColor':'hiliteColor',tool.dataset.authorColour||tool.dataset.authorHighlight);},true);
  document.addEventListener('change',event=>{const select=event.target.closest('[data-author-size],[data-author-colour]');if(!select)return;const editor=select.closest('.author-editor')?.querySelector('.rich-author-content');if(select.hasAttribute('data-author-size'))applyAuthorInlineStyle(editor,'fontSize',select.value);if(select.dataset.authorColour)applyAuthorInlineStyle(editor,'color',select.value);},true);
  const taskScreenRender=render;
  const rlSubmission=task=>{const key=classTaskIdFor(task.classId||state.params.classId||currentStudentClassId(),task),saved=database.submissions[currentStudentId()]?.rlScores?.[key]||{},reading=saved.reading??'',listening=saved.listening??'';return `<div class="heading"><div><p class="eyebrow">BUỔI ${task.session} / GIẢI ĐỀ CAMBRIDGE</p><h1>${escape(task.title)}</h1><p>Nhập số câu đúng cho từng kỹ năng. Hạn nộp: ${date(dueFor(task))}</p></div></div><section class="card rl-score-entry"><div class="rl-score-fields"><label>Reading<input id="rl-reading-correct" type="number" min="0" max="40" step="1" value="${escape(reading)}" placeholder="Số câu đúng / 40"></label><label>Listening<input id="rl-listening-correct" type="number" min="0" max="40" step="1" value="${escape(listening)}" placeholder="Số câu đúng / 40"></label></div><p class="muted">Có thể lưu từng điểm riêng. Task hoàn thành khi đã nhập đủ cả Reading và Listening.</p>${button('Lưu điểm','save-rl-score','primary',`data-id="${escape(task.id)}"`)}</section>`;};
  render=function(){if(state.route==='rl-submission'){const task=taskById(state.params.id);root.innerHTML=shell(rlSubmission(task));bind();return;}taskScreenRender();};
  teacherModule?.installMarkingToolbarBase(sharedScope);
  const editableTableHtml=(rows,columns)=>`<div class="ipu-table-resize" title="Kéo góc dưới bên phải để đổi kích cỡ bảng"><table class="ipu-editable-table"><tbody>${Array.from({length:rows},()=>`<tr>${Array.from({length:columns},()=>'<td><br></td>').join('')}</tr>`).join('')}</tbody></table></div><p><br></p>`;
  const closeTableSizePicker=()=>document.querySelector('.ipu-table-size-picker')?.remove();
  const openTableSizePicker=(trigger,editor)=>{
    closeTableSizePicker();
    const selection=window.getSelection(),range=selection?.rangeCount&&editor.contains(selection.getRangeAt(0).commonAncestorContainer)?selection.getRangeAt(0).cloneRange():null;
    state.tableInsertContext={editor,range};
    const picker=document.createElement('div');picker.className='ipu-table-size-picker';picker.setAttribute('role','dialog');picker.setAttribute('aria-label','Chọn kích cỡ bảng');
    picker.innerHTML=`<div class="ipu-table-size-picker__grid">${Array.from({length:64},(_,index)=>{const row=Math.floor(index/8)+1,column=index%8+1;return `<button type="button" data-table-action="insert-sized" data-table-rows="${row}" data-table-columns="${column}" aria-label="${row} hàng, ${column} cột"></button>`;}).join('')}</div><b class="ipu-table-size-picker__label">1 × 1</b>`;
    document.body.append(picker);
    const bounds=trigger.getBoundingClientRect(),left=Math.min(Math.max(12,bounds.left),window.innerWidth-236),top=Math.min(bounds.bottom+8,window.innerHeight-250);
    picker.style.left=`${left}px`;picker.style.top=`${top}px`;
    picker.addEventListener('pointermove',event=>{const cell=event.target.closest('[data-table-rows]');if(!cell)return;const rows=Number(cell.dataset.tableRows),columns=Number(cell.dataset.tableColumns);picker.querySelectorAll('[data-table-rows]').forEach(item=>item.classList.toggle('is-selected',Number(item.dataset.tableRows)<=rows&&Number(item.dataset.tableColumns)<=columns));picker.querySelector('.ipu-table-size-picker__label').textContent=`${rows} × ${columns}`;});
  };
  document.addEventListener('pointerdown',event=>{if(!event.target.closest('.ipu-table-size-picker,[data-table-action="insert"]'))closeTableSizePicker();},true);
  document.addEventListener('mousedown',event=>{if(event.target.closest('[data-table-action]'))event.preventDefault();},true);
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-table-action]');if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    const action=trigger.dataset.tableAction;
    if(action==='insert-sized'){
      const context=state.tableInsertContext,editor=context?.editor;if(!editor)return;
      editor.focus();if(context.range){const selection=window.getSelection();selection.removeAllRanges();selection.addRange(context.range);}
      document.execCommand('insertHTML',false,editableTableHtml(Number(trigger.dataset.tableRows),Number(trigger.dataset.tableColumns)));
      state.tableInsertContext=null;closeTableSizePicker();return;
    }
    const toolbar=trigger.closest('.toolbar,.author-toolbar');
    const editor=toolbar?.closest('.author-editor')?.querySelector('.rich-author-content')||document.querySelector('#teacher-essay')||document.querySelector('#feedback-template-editor')||document.querySelector('#document-editor');
    if(!editor)return;
    if(action==='insert'){openTableSizePicker(trigger,editor);return;}
    const selection=window.getSelection();let node=selection?.anchorNode;if(node?.nodeType===3)node=node.parentElement;const cell=node?.closest?.('td,th');const table=cell?.closest('table');
    if(!cell||!table){notify('Đặt con trỏ vào một ô trong bảng trước khi chỉnh sửa.');return;}
    const row=cell.parentElement,index=cell.cellIndex;
    if(action==='add-row'){const next=row.cloneNode(false);Array.from(row.children).forEach(()=>{const newCell=document.createElement('td');newCell.innerHTML='<br>';next.append(newCell);});row.insertAdjacentElement('afterend',next);}
    if(action==='delete-row'){if(table.rows.length<=1){notify('Bảng cần giữ ít nhất một hàng.');return;}row.remove();}
    if(action==='add-column'){Array.from(table.rows).forEach(item=>{const newCell=document.createElement(item.children[index]?.tagName||'TD');newCell.innerHTML='<br>';item.children[index]?.insertAdjacentElement('afterend',newCell);});}
    if(action==='delete-column'){if(row.cells.length<=1){notify('Bảng cần giữ ít nhất một cột.');return;}Array.from(table.rows).forEach(item=>item.children[index]?.remove());}
  },true);
  // Keep typing in an editable table as fluid as a spreadsheet.  Tab moves
  // through cells in reading order; reaching the last cell grows the table by
  // one row so the teacher never has to leave the keyboard to continue.
  const placeTableCaret=cell=>{
    cell?.focus();
    const selection=window.getSelection();if(!selection||!cell)return;
    const range=document.createRange();range.selectNodeContents(cell);range.collapse(false);
    selection.removeAllRanges();selection.addRange(range);
  };
  const appendEditableTableRow=table=>{
    const source=table.rows[table.rows.length-1];if(!source)return null;
    const next=document.createElement('tr');
    Array.from(source.cells).forEach(sourceCell=>{
      const cell=document.createElement(sourceCell.tagName.toLowerCase());
      cell.innerHTML='<br>';next.append(cell);
    });
    source.insertAdjacentElement('afterend',next);
    return next;
  };
  document.addEventListener('keydown',event=>{
    if(event.key!=='Tab'||event.altKey||event.ctrlKey||event.metaKey)return;
    const target=event.target instanceof Element?event.target:null;
    const cell=target?.closest('td,th');
    const editor=cell?.closest('[contenteditable="true"]');
    const table=cell?.closest('table');
    if(!cell||!editor||!table)return;
    const cells=Array.from(table.rows).flatMap(row=>Array.from(row.cells));
    const index=cells.indexOf(cell),direction=event.shiftKey?-1:1;
    if(index<0||(index===0&&direction<0))return;
    event.preventDefault();
    let next=cells[index+direction];
    if(!next&&direction>0){
      const row=appendEditableTableRow(table);next=row?.cells[0]||null;
    }
    placeTableCaret(next);
  },true);
  // Drag a cell's right or bottom edge to size that column or row.  Widths
  // are stored on a colgroup and row styles, so they survive further editing.
  const prepareIndividualTableSizing=table=>{
    if(!table)return;
    const firstRow=table.rows[0];if(!firstRow||Array.from(firstRow.cells).some(cell=>cell.colSpan!==1))return;
    if(table.dataset.ipuIndividualSizing==='ready'){
      const group=table.querySelector('colgroup');
      while(group&&group.children.length<firstRow.cells.length){const col=document.createElement('col');col.style.width=`${Math.max(70,Math.round(firstRow.cells[group.children.length].getBoundingClientRect().width))}px`;group.append(col);}
      return;
    }
    const group=document.createElement('colgroup');
    Array.from(firstRow.cells).forEach(cell=>{const col=document.createElement('col');col.style.width=`${Math.max(70,Math.round(cell.getBoundingClientRect().width))}px`;group.append(col);});
    table.insertBefore(group,table.firstChild);
    table.style.width=`${Math.round(table.getBoundingClientRect().width)}px`;table.style.tableLayout='fixed';table.dataset.ipuIndividualSizing='ready';
    table.title='Kéo viền phải của ô để đổi độ rộng cột; kéo viền dưới để đổi chiều cao hàng.';
  };
  let activeTableResize=null;
  const editableCellAtPointer=event=>{
    const target=event.target instanceof Element?event.target:null,cell=target?.closest('td,th'),table=cell?.closest('table');
    return cell&&table&&cell.closest('[contenteditable="true"]')?{cell,table}:null;
  };
  document.addEventListener('pointerdown',event=>{
    if(event.button!==0)return;
    const hit=editableCellAtPointer(event);if(!hit)return;
    const {cell,table}=hit,rect=cell.getBoundingClientRect(),edge=8;
    const mode=rect.right-event.clientX<=edge?'column':rect.bottom-event.clientY<=edge?'row':null;
    if(!mode)return;
    prepareIndividualTableSizing(table);if(table.dataset.ipuIndividualSizing!=='ready')return;
    const row=cell.parentElement,col=table.querySelector('colgroup')?.children[cell.cellIndex];if(mode==='column'&&!col)return;
    event.preventDefault();
    activeTableResize={mode,table,row,col,startX:event.clientX,startY:event.clientY,startSize:mode==='column'?col.getBoundingClientRect().width:row.getBoundingClientRect().height,startTableWidth:table.getBoundingClientRect().width};
    document.body.classList.add('ipu-table-is-resizing');
  },true);
  document.addEventListener('pointermove',event=>{
    if(activeTableResize){
      const resize=activeTableResize,delta=resize.mode==='column'?event.clientX-resize.startX:event.clientY-resize.startY,next=Math.max(resize.mode==='column'?70:36,Math.round(resize.startSize+delta));
      if(resize.mode==='column'){resize.col.style.width=`${next}px`;resize.table.style.width=`${Math.max(160,Math.round(resize.startTableWidth+delta))}px`;}else resize.row.style.height=`${next}px`;
      return;
    }
    const hit=editableCellAtPointer(event);if(!hit)return;
    const rect=hit.cell.getBoundingClientRect(),nearRight=rect.right-event.clientX<=8,nearBottom=rect.bottom-event.clientY<=8;
    hit.cell.style.cursor=nearRight?'col-resize':nearBottom?'row-resize':'';
  },true);
  document.addEventListener('pointerup',()=>{if(!activeTableResize)return;activeTableResize=null;document.body.classList.remove('ipu-table-is-resizing');},true);
  const bindWithDocumentTools=bind;
  bind=function(){bindWithDocumentTools();document.querySelectorAll('.document-editor .toolbar').forEach(toolbar=>{if(toolbar.querySelector('.advanced-document-tools'))return;toolbar.insertAdjacentHTML('beforeend','<span class="advanced-document-tools"><button data-document-format="insertOrderedList">1. List</button><button data-document-format="justifyLeft">≡</button><button data-document-format="justifyCenter">≡</button><button data-document-format="justifyRight">≡</button><button data-document-format="justifyFull"><i class=ic-alignj></i></button><button data-document-format="insertTable"><i class=ic-grid></i></button><select data-document-font><option value="">Font</option><option>Arial</option><option>Calibri</option><option>Georgia</option><option>Garamond</option><option>Poppins</option><option>Nunito</option></select><select data-document-size><option value="">Cỡ chữ</option><option value="3">14</option><option value="4">16</option><option value="5">18</option><option value="6">22</option></select><input type="color" value="#14213d" data-document-colour aria-label="Màu chữ"></span>');});};
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-document-format="insertTable"]');if(!trigger)return;event.stopImmediatePropagation();restoreRichTextSelection(editorForRichTextTool(trigger));document.execCommand('insertHTML',false,'<table border="1"><tbody><tr><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table>');},true);
  document.addEventListener('change',event=>{const input=event.target.closest('[data-document-size],[data-document-colour]');if(!input)return;event.preventDefault();event.stopImmediatePropagation();const editor=editorForRichTextTool(input);if(input.dataset.documentSize)applyRichTextInlineStyle(editor,'fontSize',input.value);if(input.dataset.documentColour)applyRichTextInlineStyle(editor,'color',input.value);},true);
  // Document-style assignments (Personal Portrait, KSMM and slide work) use the
  // same submission key and feedback lifecycle as Writing, without pretending
  // that they are IELTS Task 1/Task 2.
  teacherModule?.installDocumentMarking(sharedScope);
  // Excel is the shared curriculum contract: exports can be safely backed up,
  // edited, and imported again for a new or an existing curriculum.
  academicModule?.installCurriculumExcelColumns(sharedScope);
  const normalized=value=>String(value||'').trim().toLowerCase().replace(/[đ]/g,'d').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'');
  academicModule?.installCurriculumExcelValues(sharedScope);
  const xmlEscape=value=>String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const columnLetter=index=>{let value=index+1,output='';while(value){const remainder=(value-1)%26;output=String.fromCharCode(65+remainder)+output;value=Math.floor((value-1)/26);}return output;};
  const crc32=value=>{let crc=-1;for(let index=0;index<value.length;index+=1){crc^=value[index];for(let bit=0;bit<8;bit+=1)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^-1)>>>0;};
  const uint16=value=>[value&255,(value>>>8)&255];
  const uint32=value=>[value&255,(value>>>8)&255,(value>>>16)&255,(value>>>24)&255];
  const utf8=value=>new TextEncoder().encode(value);
  const zipStore=entries=>{
    const chunks=[],directory=[],encoder=new TextEncoder();let offset=0;
    entries.forEach(({name,data})=>{const nameBytes=encoder.encode(name),body=typeof data==='string'?encoder.encode(data):data,crc=crc32(body),header=new Uint8Array([...uint32(0x04034b50),...uint16(20),...uint16(0),...uint16(0),...uint16(0),...uint16(0),...uint32(crc),...uint32(body.length),...uint32(body.length),...uint16(nameBytes.length),...uint16(0),...nameBytes]);chunks.push(header,body);directory.push(new Uint8Array([...uint32(0x02014b50),...uint16(20),...uint16(20),...uint16(0),...uint16(0),...uint16(0),...uint16(0),...uint32(crc),...uint32(body.length),...uint32(body.length),...uint16(nameBytes.length),...uint16(0),...uint16(0),...uint16(0),...uint16(0),...uint32(0),...uint32(offset),...nameBytes]));offset+=header.length+body.length;});
    const directorySize=directory.reduce((sum,item)=>sum+item.length,0),footer=new Uint8Array([...uint32(0x06054b50),...uint16(0),...uint16(0),...uint16(entries.length),...uint16(entries.length),...uint32(directorySize),...uint32(offset),...uint16(0)]);return new Blob([...chunks,...directory,footer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  };
  const worksheetXml=(rows,headers,validations=[],blankRows=0,textColumns=[])=>{const dropdownColumns=new Set(validations.map(({range})=>{const letters=(range.match(/^[A-Z]+/)||[''])[0];return [...letters].reduce((value,char)=>value*26+char.charCodeAt(0)-64,0)-1;})),textColumnSet=new Set(textColumns),bodyRows=[headers,...rows.map(row=>headers.map(header=>row[header]??''))],renderRow=(values,rowIndex)=>`<row r="${rowIndex+1}">${values.map((value,columnIndex)=>{const style=rowIndex>0&&textColumnSet.has(columnIndex)?' s="2"':rowIndex>0&&dropdownColumns.has(columnIndex)?' s="1"':'';return `<c r="${columnLetter(columnIndex)}${rowIndex+1}"${style} t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;}).join('')}</row>`;for(let rowIndex=bodyRows.length;rowIndex<=blankRows;rowIndex+=1){const cells=[...new Set([...dropdownColumns,...textColumnSet])].sort((a,b)=>a-b).map(columnIndex=>`<c r="${columnLetter(columnIndex)}${rowIndex+1}" s="${textColumnSet.has(columnIndex)?'2':'1'}"/>`).join('');bodyRows.push(null);bodyRows[bodyRows.length-1]=`<row r="${rowIndex+1}">${cells}</row>`;}const sheetRows=bodyRows.map((values,rowIndex)=>typeof values==='string'?values:renderRow(values,rowIndex)).join('');return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData>${validations.length?`<dataValidations count="${validations.length}">${validations.map(({range,name})=>`<dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="${range}"><formula1>${xmlEscape(name)}</formula1></dataValidation>`).join('')}</dataValidations>`:''}</worksheet>`;};
  const buildWorkbookBlob=sheets=>{
    const contentTypes=`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,index)=>`<Override PartName="/xl/worksheets/sheet${index+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`;
    const definedNames=sheets.flatMap(sheet=>sheet.names||[]);
    const workbook=`<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((sheet,index)=>`<sheet name="${xmlEscape(sheet.name)}" sheetId="${index+1}" r:id="rId${index+1}"/>`).join('')}</sheets>${definedNames.length?`<definedNames>${definedNames.map(({name,ref})=>`<definedName name="${xmlEscape(name)}">${xmlEscape(ref)}</definedName>`).join('')}</definedNames>`:''}</workbook>`;
    const relationships=`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
    const workbookRels=`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,index)=>`<Relationship Id="rId${index+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
    const styles=`<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="@"/></numFmts><fonts count="1"><font><sz val="11"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAF4FF"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border/><border><left style="thin"><color rgb="FF9CC7F5"/></left><right style="thin"><color rgb="FF9CC7F5"/></right><top style="thin"><color rgb="FF9CC7F5"/></top><bottom style="thin"><color rgb="FF9CC7F5"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" fillId="1" borderId="1" applyFill="1" applyBorder="1"/><xf xfId="0" numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>`;
    return zipStore([{name:'[Content_Types].xml',data:contentTypes},{name:'_rels/.rels',data:relationships},{name:'xl/workbook.xml',data:workbook},{name:'xl/_rels/workbook.xml.rels',data:workbookRels},{name:'xl/styles.xml',data:styles},...sheets.map((sheet,index)=>({name:`xl/worksheets/sheet${index+1}.xml`,data:worksheetXml(sheet.rows,sheet.headers,sheet.validations,sheet.blankRows||0,sheet.textColumns||[])}))]);
  };
  academicModule?.installCurriculumExcelExport(sharedScope);
  const unzipStore=async file=>{
    const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer),files={};let end=bytes.length-22;while(end>=Math.max(0,bytes.length-65558)&&view.getUint32(end,true)!==0x06054b50)end-=1;if(end<0||view.getUint32(end,true)!==0x06054b50)throw new Error('Không tìm thấy cấu trúc file Excel hợp lệ.');
    const total=view.getUint16(end+10,true);let offset=view.getUint32(end+16,true);for(let index=0;index<total;index+=1){if(view.getUint32(offset,true)!==0x02014b50)throw new Error('Danh sách file trong Excel không hợp lệ.');const method=view.getUint16(offset+10,true),compressed=view.getUint32(offset+20,true),nameLength=view.getUint16(offset+28,true),extraLength=view.getUint16(offset+30,true),commentLength=view.getUint16(offset+32,true),localOffset=view.getUint32(offset+42,true),name=new TextDecoder().decode(bytes.slice(offset+46,offset+46+nameLength));if(view.getUint32(localOffset,true)!==0x04034b50)throw new Error(`Không thể đọc mục ${name} trong file Excel.`);const localNameLength=view.getUint16(localOffset+26,true),localExtraLength=view.getUint16(localOffset+28,true),start=localOffset+30+localNameLength+localExtraLength,part=bytes.slice(start,start+compressed);if(method===0)files[name]=new TextDecoder().decode(part);else if(method===8)files[name]=await new Response(new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();else files[name]='';offset+=46+nameLength+extraLength+commentLength;}return files;
  };
  academicModule?.installCurriculumExcelParser(sharedScope);
  advisorModule?.installCrmImport(sharedScope);
  academicModule?.installCurriculumExcelImport(sharedScope);
  // CRM is intentionally a separate advisor workspace.  Academic records keep
  // using the learner ID; CRM only adds admission, payment and follow-up data.
  database.crm ||= {people:{}};
  const crmSeed=[
    ['HV-001','Facebook Ads','Đang học','official','class-ws-k12','4.800.000','3.200.000','12/08/2026'],
    ['HV-002','Học viên cũ','Đang học','official','class-ws-k12','4.800.000','4.800.000',''],
    ['HV-003','Giới thiệu','Học thử','trial','class-ws-k12','4.800.000','0','08/08/2026'],
    ['HV-004','Workshop','Đang học','official','class-ws-k12','4.800.000','2.400.000','15/08/2026'],
    ['HV-005','Website','Đang học','official','class-ws-k13','4.800.000','4.800.000',''],
    ['HV-006','Học viên cũ','Đang học','official','class-ws-k13','4.800.000','2.400.000','20/08/2026'],
    ['HV-007','Facebook Ads','Đang học','official','class-ws-k14','4.800.000','1.600.000','11/08/2026'],
    ['HV-008','Giới thiệu','Đang tư vấn','lead','','4.800.000','0','06/08/2026'],
    ['HV-009','Website','Đang học','official','class-ws-k15','4.800.000','4.800.000',''],
    ['HV-010','Workshop','Đang học','official','class-ws-k15','4.800.000','2.400.000','18/08/2026']
  ];
  // Sample CRM rows are strictly for the offline prototype.  In the hosted
  // application Supabase is the only CRM source, including while the initial
  // snapshot is still loading.
  (!supabaseOnly?crmSeed:[]).forEach(([studentId,source,status,enrollment,classId,total,paid,nextReminder])=>{
    if(database.crm.people[studentId])return;
    const student=allDemoStudents.find(item=>item.id===studentId);
    database.crm.people[studentId]={studentId,name:student?.name||studentId,phone:studentProfile(studentId)?.phone||'',email:studentProfile(studentId)?.email||'',source,status,enrollment,classId,advisor:'Mai Phương',feeTotal:Number(total.replaceAll('.','')),feePaid:Number(paid.replaceAll('.','')),nextReminder,notes:'',paymentPlans:[]};
  });
  if(!supabaseOnly) database.crm.people['HV-011'] ||= {studentId:'HV-011',name:'Ngọc Mai',phone:'0909876543',email:'ngocmai@email.com',source:'TikTok',status:'Đang tư vấn',enrollment:'lead',classId:'',advisor:'Mai Phương',feeTotal:4800000,feePaid:0,nextReminder:'07/08/2026',notes:'Đã học thử, cần gọi lại sau buổi 3.',paymentPlans:[]};
  const crmPeople=()=>Object.values(database.crm.people).sort((a,b)=>`${a.classId?'1':'0'}${classById(a.classId)?.name||''}${a.name}`.localeCompare(`${b.classId?'1':'0'}${classById(b.classId)?.name||''}${b.name}`,'vi'));
  const classById=id=>database.classes.find(item=>item.id===id);
  const parseMoney=value=>Number(String(value||'').replace(/[^\d]/g,''))||0;
  const money=value=>`${Number(value||0).toLocaleString('vi-VN')} đồng`;
  advisorModule?.installCrmWorkspace(sharedScope);
  const shellWithVisibleSidebarHandle=shell;
  shell=function(view){const label=state.sidebar?'Mở rộng menu bên trái':'Thu gọn menu bên trái';return shellWithVisibleSidebarHandle(view).replace('aria-label="Thu gọn thanh điều hướng">',`aria-label="${label}" title="${label}">`);};
  advisorModule?.installCrmProfilePanel(sharedScope);
  document.head.insertAdjacentHTML('beforeend','<style id="compact-page-headings-style">.heading:not(.task-title){min-height:0;margin-bottom:12px}.heading:not(.task-title)>div>h1,.heading:not(.task-title)>div>p:not(.eyebrow){display:none}.heading:not(.task-title)>div>.eyebrow,.crm-heading-compact .eyebrow{margin:0}</style>');
  advisorModule?.installCrmTableBehaviour(sharedScope);
  // Tổng tài: a compact local-only staff directory.  The plain password field
  // is deliberately demo-only; production must store password hashes instead.
  database.staffAccounts ||= {};
  const staffDefaults=[
    {id:'teacher-tri',name:'Thầy Trí',role:'teacher',email:'tri@ipu.vn',password:'123456'},
    {id:'teacher-ngan',name:'Cô Ngân',role:'teacher',email:'ngan@ipu.vn',password:'123456'},
    {id:'teacher-cuong',name:'Thầy Cường',role:'teacher',email:'cuong@ipu.vn',password:'123456'},
    {id:'teacher-thanh',name:'Thầy Thành',role:'teacher',email:'thanh@ipu.vn',password:'123456'},
    {id:'user-academic',name:'Thuỳ Dương',role:'academic',email:'academic@ipu.vn',password:'123456'},
    {id:'user-advisor',name:'Mai Phương',role:'advisor',email:'advisor@ipu.vn',password:'123456'}
  ];
  if(!supabaseOnly) staffDefaults.forEach(account=>database.staffAccounts[account.id] ||= {...account});
  const staffRoles={teacher:'Giáo viên',academic:'Team học thuật',advisor:'Tư vấn viên'};
  const staffList=()=>Object.values(database.staffAccounts).sort((a,b)=>a.name.localeCompare(b.name,'vi'));
  const currentStaffAccount=()=>database.staffAccounts[state.role==='teacher'?'teacher-tri':state.role==='academic'?'user-academic':state.role==='advisor'?'user-advisor':'user-executive'];
  function staffAdminStyle(){if(document.querySelector('#staff-admin-style'))return;document.head.insertAdjacentHTML('beforeend',`<style id="staff-admin-style">
    .staff-sheet-wrap{overflow:auto;border:1px solid #d9e5f2;border-radius:18px;background:#fff}.staff-sheet{border-collapse:separate;border-spacing:0;min-width:950px;width:100%}.staff-sheet th{position:sticky;top:0;z-index:1;background:linear-gradient(105deg,#eaf5ff,#c9e7ff);color:#064b9b;text-align:left;padding:13px;border-bottom:1px solid #b5d9f6}.staff-sheet td{padding:10px 12px;border-bottom:1px solid #e8eef5;vertical-align:middle}.staff-sheet tr:last-child td{border-bottom:0}.staff-input,.staff-select{width:100%;border:1px solid transparent;background:transparent;border-radius:8px;padding:8px;font:inherit;color:#25344e}.staff-input:hover,.staff-select:hover,.staff-input:focus,.staff-select:focus{border-color:#9fc9ec;background:#fff;outline:none}.staff-name{font-weight:800;font-size:16px}.staff-password{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.04em}.staff-note{color:#718099;font-size:13px;margin:0 0 16px}.staff-profile-card{max-width:670px}.staff-profile-card label{display:block;margin:13px 0;font-weight:700}.staff-profile-card input{width:100%;margin-top:6px;padding:12px;border:1px solid #cedaec;border-radius:10px;font:inherit}.staff-actions{display:flex;gap:9px;align-items:center;flex-wrap:wrap}.staff-id{color:#718099;font-size:12px}.staff-reset{white-space:nowrap}
  </style>`);}
  function executiveStaff(){staffAdminStyle();return `<div class="heading"><div><p class="eyebrow">TỔNG TÀI / NHÂN SỰ</p><h1>Quản lý tài khoản nhân viên</h1><p>Gán role, email và mật khẩu demo theo từng nhân viên. Các thay đổi được liên kết vào tài khoản nhân sự cục bộ.</p></div>${button('+ Thêm nhân viên','new-staff-account','primary')}</div><p class="staff-note">Prototype: mật khẩu đang hiển thị theo yêu cầu để Tổng tài quản lý. Hệ thống thật phải chỉ cho phép reset, không hiển thị mật khẩu hiện tại.</p><div class="staff-sheet-wrap"><table class="staff-sheet"><thead><tr><th>Nhân viên</th><th>Role</th><th>Email</th><th>Mật khẩu hiện tại</th><th>Cập nhật gần nhất</th><th></th></tr></thead><tbody>${staffList().map(account=>`<tr><td><input class="staff-input staff-name" data-staff-field="name" data-staff-id="${account.id}" value="${escape(account.name)}"><span class="staff-id">${account.id}</span></td><td><select class="staff-select" data-staff-field="role" data-staff-id="${account.id}">${Object.entries(staffRoles).map(([id,label])=>`<option value="${id}" ${id===account.role?'selected':''}>${label}</option>`).join('')}</select></td><td><input class="staff-input" type="email" data-staff-field="email" data-staff-id="${account.id}" value="${escape(account.email)}"></td><td><input class="staff-input staff-password" data-staff-field="password" data-staff-id="${account.id}" value="${escape(account.password)}"><span class="crm-small">Đổi bởi nhân viên sẽ cập nhật tại đây</span></td><td>${escape(account.updatedAt||'Khởi tạo demo')}</td><td><button class="btn outline staff-reset" data-action="reset-staff-password" data-staff-id="${account.id}">Reset mật khẩu</button></td></tr>`).join('')}</tbody></table></div>`;}
  function staffProfile(){staffAdminStyle();const account=state.authenticated?{name:state.accountName,email:'Tài khoản IPU',role:state.role}:currentStaffAccount();if(!account)return `<section class="card"><h2>Hồ sơ tài khoản</h2><p>Tài khoản demo này chưa được gán nhân sự.</p></section>`;return `<div class="heading"><div><p class="eyebrow">${escape(productionRoles?.[account.role]||staffRoles[account.role]||current().label).toUpperCase()} / HỒ SƠ</p><h1>Hồ sơ của tôi</h1><p>Bạn có thể chủ động đổi mật khẩu tài khoản.</p></div></div><section class="card staff-profile-card"><label>Họ và tên<input value="${escape(account.name)}" readonly></label><label>Email<input value="${escape(account.email)}" readonly></label><label>Mật khẩu mới<input id="staff-new-password" type="password" minlength="6" placeholder="Tối thiểu 6 ký tự"></label><label>Xác nhận mật khẩu mới<input id="staff-confirm-password" type="password" minlength="6" placeholder="Nhập lại mật khẩu mới"></label>${button('Lưu mật khẩu mới','save-own-password','primary')}</section>`;}
  const executiveStaffDemo=executiveStaff;
  const productionRoles={teacher:'Giáo viên',academic:'Team học thuật',advisor:'Tư vấn viên',superintendent:'Tổng tài'};
  const selectedLiveRoles=(root)=>[...root.querySelectorAll('[data-live-role]:checked')].map(input=>input.value);
  const roleChecks=(roles,idPrefix)=>Object.entries(productionRoles).map(([role,label])=>`<label class="live-role"><input type="checkbox" data-live-role value="${role}" ${roles.includes(role)?'checked':''}>${label}</label>`).join('');
  const loadLiveStaff=()=>{if(!state.authenticated||state.role!=='superintendent'||state.liveStaffLoading)return;state.liveStaffLoading=true;authBridge.listStaff().then(result=>{state.liveStaff=result.staff||[];}).catch(error=>{state.liveStaffError=error.message;}).finally(()=>{state.liveStaffLoading=false;render();});};
  executiveStaff=function(){if(!state.authenticated||state.role!=='superintendent')return executiveStaffDemo();staffAdminStyle();if(!state.liveStaff&&!state.liveStaffLoading)queueMicrotask(loadLiveStaff);if(state.liveStaffLoading||!state.liveStaff)return `<div class="heading"><div><p class="eyebrow">TỔNG TÀI / NHÂN SỰ</p><h1>Quản lý tài khoản nhân viên</h1><p>Đang tải dữ liệu tài khoản từ IPU.</p></div></div>`;if(state.liveStaffError)return `<section class="card"><h2>Chưa thể tải tài khoản</h2><p>${escape(state.liveStaffError)}</p><p>Hãy kiểm tra phần cấu hình bảo mật cho quản lý tài khoản.</p>${button('Tải lại','reload-live-staff','primary')}</section>`;return `<div class="heading"><div><p class="eyebrow">TỔNG TÀI / NHÂN SỰ</p><h1>Quản lý tài khoản nhân viên</h1><p>Dữ liệu được cập nhật trực tiếp trong hệ thống IPU. Mật khẩu không thể hiển thị lại; Tổng tài chỉ có thể đặt mật khẩu mới.</p></div>${button('+ Thêm nhân viên','new-live-staff','primary')}</div><div class="staff-sheet-wrap"><table class="staff-sheet"><thead><tr><th>Nhân viên</th><th>Role được phép dùng</th><th>Email</th><th>Trạng thái</th><th>Cập nhật</th><th></th></tr></thead><tbody>${state.liveStaff.map(account=>`<tr data-live-staff-row data-live-staff-id="${account.id}"><td><input class="staff-input staff-name" data-live-field="name" value="${escape(account.name||'')}"><span class="staff-id">${escape(account.id)}</span></td><td><div class="live-roles">${roleChecks(account.roles||[],account.id)}</div></td><td><input class="staff-input" type="email" data-live-field="email" value="${escape(account.email||'')}"></td><td><label class="live-active"><input type="checkbox" data-live-field="active" ${account.active?'checked':''}> ${account.active?'Đang hoạt động':'Đã khoá'}</label></td><td>${escape(account.updatedAt?date(account.updatedAt):'—')}</td><td><div class="staff-actions">${button('Lưu','save-live-staff','outline',`data-account-id="${account.id}"`)}${button('Reset mật khẩu','reset-live-staff','outline',`data-account-id="${account.id}"`)}${button('Xóa','delete-live-staff','outline',`data-account-id="${account.id}"`)}</div></td></tr>`).join('')}</tbody></table></div>`;};
  const liveStaffStyles=document.createElement('style');liveStaffStyles.textContent=`.live-roles{display:flex;gap:7px;flex-wrap:wrap;min-width:210px}.live-role,.live-active{font-size:13px;font-weight:700;color:#40516d;white-space:nowrap}.live-role input,.live-active input{accent-color:#064b9b;margin-right:4px}.staff-actions{display:flex;gap:7px;flex-wrap:wrap}.staff-actions .btn{white-space:nowrap}`;document.head.append(liveStaffStyles);
  // The live staff list is intentionally dense: identity and email stay
  // together, permissions become short selectable chips, and rarely used
  // actions only appear after opening the overflow control.
  const compactRoleChecks=roles=>Object.entries(productionRoles).map(([role,label])=>`<label class="staff-role-chip" title="${escape(label)}"><input type="checkbox" data-live-role value="${role}" ${roles.includes(role)?'checked':''}><span>${escape(label)}</span></label>`).join('');
  const compactUpdatedAt=value=>value?date(value):'—';
  const staffRoleGroups=()=>{
    const groups=Object.entries(productionRoles).map(([role,label])=>({role,label,accounts:[]})),multiRole=[],unassigned=[];
    for(const account of state.liveStaff||[]){const roles=(account.roles||[]).filter(role=>productionRoles[role]);if(roles.length===1)groups.find(group=>group.role===roles[0])?.accounts.push(account);else if(roles.length>1)multiRole.push(account);else unassigned.push(account);}
    return {groups,multiRole,unassigned};
  };
  const executiveStaffCard=account=>`<article class="executive-staff-card" data-live-staff-row data-live-staff-id="${escape(account.id)}"><div class="executive-staff-identity"><input class="staff-input staff-name" aria-label="Tên nhân viên" data-live-field="name" value="${escape(account.name||'')}"><input class="staff-input staff-email-input" aria-label="Email" type="email" data-live-field="email" value="${escape(account.email||'')}"></div><div class="staff-role-chips">${compactRoleChecks(account.roles||[])}</div><div class="executive-staff-footer"><label class="staff-status-toggle"><input type="checkbox" data-live-field="active" role="switch" ${account.active?'checked':''}><span></span><b>${account.active?'Hoạt động':'Đã khoá'}</b></label><time class="staff-updated">${escape(compactUpdatedAt(account.updatedAt))}</time></div><div class="executive-staff-actions"><button class="btn outline" data-action="save-live-staff" data-account-id="${escape(account.id)}">Lưu thay đổi</button><details class="staff-overflow"><summary aria-label="Thao tác với ${escape(account.name||'nhân viên')}">⋯</summary><div><button data-action="reset-live-staff" data-account-id="${escape(account.id)}">Reset mật khẩu</button><button class="danger" data-action="delete-live-staff" data-account-id="${escape(account.id)}">Xóa tài khoản</button></div></details></div></article>`;
  executiveStaff=function(){
    if(!state.authenticated||state.role!=='superintendent')return executiveStaffDemo();
    staffAdminStyle();
    // Show a failed load before anything else. Retrying from here would render, fail and
    // retry forever, and the restarted entrance animation keeps the page looking blank.
    if(state.liveStaffError)return `<section class="card"><h2>Chưa thể tải tài khoản</h2><p>${escape(state.liveStaffError)}</p>${button('Tải lại','reload-live-staff','primary')}</section>`;
    if(!state.liveStaff&&!state.liveStaffLoading)queueMicrotask(loadLiveStaff);
    if(state.liveStaffLoading||!state.liveStaff)return `<section class="card" role="status"><h2>Đang tải danh sách nhân viên…</h2><p>Đang lấy dữ liệu tài khoản từ IPU.</p></section>`;
    const {groups,multiRole,unassigned}=staffRoleGroups();
    const visibleGroups=groups.filter(group=>group.accounts.length>0);
    return `<div class="heading"><div><p class="eyebrow">TỔNG TÀI / NHÂN SỰ</p><h1>Quản lý tài khoản nhân viên</h1><p>Danh sách được chia theo từng hàng role để dễ theo dõi; tài khoản nhiều quyền nằm riêng bên dưới.</p></div>${button('+ Thêm nhân viên','new-live-staff','primary')}</div><div class="executive-staff-board">${visibleGroups.map(group=>`<section class="executive-staff-role-row"><header><h2>${escape(group.label)}</h2><span>${group.accounts.length}</span></header><div class="executive-staff-list">${group.accounts.map(executiveStaffCard).join('')}</div></section>`).join('')}</div>${multiRole.length?`<section class="executive-staff-extra"><header><div><h2>Nhiều role</h2><p>Các tài khoản này có từ hai quyền truy cập trở lên.</p></div><span>${multiRole.length}</span></header><div class="executive-staff-extra-grid">${multiRole.map(executiveStaffCard).join('')}</div></section>`:''}${unassigned.length?`<section class="executive-staff-extra"><header><div><h2>Chưa có role</h2><p>Hãy chọn ít nhất một role để tài khoản có quyền truy cập.</p></div><span>${unassigned.length}</span></header><div class="executive-staff-extra-grid">${unassigned.map(executiveStaffCard).join('')}</div></section>`:''}`;
  };
  document.head.insertAdjacentHTML('beforeend',`<style id="staff-compact-style">.staff-sheet-compact{min-width:960px}.staff-sheet-compact th{padding:12px 16px}.staff-sheet-compact td{padding:12px 16px}.staff-sheet-compact th:nth-child(1){width:27%}.staff-sheet-compact th:nth-child(2){width:39%}.staff-sheet-compact th:nth-child(3){width:14%}.staff-person-cell{min-width:250px}.staff-sheet-compact .staff-input{display:block;padding:4px 6px}.staff-sheet-compact .staff-name{font-size:20px;line-height:1.25;font-weight:900}.staff-email-input{color:#637790;font-size:14px}.staff-role-chips{display:flex;gap:6px;flex-wrap:wrap}.staff-role-chip{display:inline-flex;cursor:pointer}.staff-role-chip input{position:absolute;opacity:0}.staff-role-chip span{padding:6px 9px;border:1px solid #d4deeb;border-radius:8px;background:#fff;color:#71829a;font-size:12px;font-weight:850;text-align:center}.staff-role-chip:has(input:checked) span{border-color:#8cc8f2;background:#eaf6ff;color:#0759a2}.staff-status-toggle{display:inline-flex;align-items:center;gap:7px;cursor:pointer;color:#6d7f95;font-size:12px}.staff-status-toggle input{position:absolute;opacity:0}.staff-status-toggle span{position:relative;width:30px;height:17px;border-radius:999px;background:#cad6e5;transition:.18s}.staff-status-toggle span::after{content:"";position:absolute;top:3px;left:3px;width:11px;height:11px;border-radius:50%;background:#fff;transition:.18s}.staff-status-toggle:has(input:checked){color:#167548}.staff-status-toggle:has(input:checked) span{background:#18a75c}.staff-status-toggle:has(input:checked) span::after{transform:translateX(13px)}.staff-status-toggle b{font-size:12px}.staff-updated{color:#72839a;font-size:12px;white-space:nowrap}.staff-overflow-cell{width:54px;text-align:center}.staff-overflow{position:relative;display:inline-block}.staff-overflow summary{display:grid;place-items:center;width:30px;height:30px;border:1px solid #d7e2ee;border-radius:8px;color:#0759a2;font-size:20px;line-height:1;list-style:none;cursor:pointer}.staff-overflow summary::-webkit-details-marker{display:none}.staff-overflow[open] summary{background:#eaf6ff;border-color:#8cc8f2}.staff-overflow>div{position:absolute;z-index:4;top:36px;right:0;display:grid;min-width:160px;padding:5px;border:1px solid #d6e2ef;border-radius:10px;background:#fff;box-shadow:0 12px 26px rgba(19,47,80,.17);text-align:left}.staff-overflow>div button{border:0;border-radius:7px;background:transparent;padding:8px 9px;color:#213b5a;font:inherit;font-size:12px;font-weight:800;text-align:left}.staff-overflow>div button:hover{background:#eef7ff;color:#0759a2}.staff-overflow>div button.danger:hover{background:#fff0f1;color:#c43b4e}@media(max-width:760px){.staff-sheet-compact{min-width:820px}.staff-sheet-compact td,.staff-sheet-compact th{padding-inline:10px}}</style>`);
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action]');if(!trigger||!state.authenticated||state.role!=='superintendent')return;const action=trigger.dataset.action;if(action==='reload-live-staff'){state.liveStaff=null;state.liveStaffError='';loadLiveStaff();return;}if(action==='new-live-staff'){modal(`<h2>Thêm nhân viên vào IPU</h2><label>Họ và tên<input id="live-staff-name" autofocus></label><label>Email<input id="live-staff-email" type="email" placeholder="email@ipu.vn"></label><label>Mật khẩu khởi tạo<input id="live-staff-password" type="password" minlength="6" placeholder="Tối thiểu 6 ký tự"></label><label>Role được phép dùng</label><div class="live-roles">${roleChecks([], 'new')}</div>${button('Tạo tài khoản thật','confirm-new-live-staff','primary')}`);return;}if(action==='confirm-new-live-staff'){const name=document.querySelector('#live-staff-name').value.trim(),email=document.querySelector('#live-staff-email').value.trim(),password=document.querySelector('#live-staff-password').value,roles=selectedLiveRoles(document.querySelector('#modal-root'));if(!name||!email||password.length<6||!roles.length){notify('Hãy nhập đủ tên, email, mật khẩu và role.');return;}trigger.disabled=true;authBridge.createStaff({name,email,password,roles}).then(result=>{state.liveStaff=result.staff;document.querySelector('#modal-root').innerHTML='';render();notify(`Đã tạo tài khoản IPU cho ${name}.`);}).catch(error=>notify(error.message)).finally(()=>{trigger.disabled=false;});return;}if(action==='save-live-staff'){const row=trigger.closest('[data-live-staff-row]'),accountId=trigger.dataset.accountId,name=row.querySelector('[data-live-field="name"]').value.trim(),email=row.querySelector('[data-live-field="email"]').value.trim(),active=row.querySelector('[data-live-field="active"]').checked,roles=selectedLiveRoles(row);if(!name||!email||!roles.length){notify('Mỗi tài khoản cần tên, email và ít nhất một role.');return;}trigger.disabled=true;authBridge.updateStaff({accountId,name,email,active,roles}).then(result=>{state.liveStaff=result.staff;render();notify('Đã cập nhật tài khoản trong IPU.');}).catch(error=>notify(error.message)).finally(()=>{trigger.disabled=false;});return;}if(action==='reset-live-staff'){const accountId=trigger.dataset.accountId,account=state.liveStaff.find(item=>item.id===accountId);modal(`<h2>Reset mật khẩu</h2><p>Đặt mật khẩu mới cho <b>${escape(account?.name||'nhân viên')}</b>.</p><label>Mật khẩu mới<input id="live-reset-password" type="password" minlength="6" placeholder="Tối thiểu 6 ký tự"></label>${button('Xác nhận reset','confirm-reset-live-staff','primary',`data-account-id="${accountId}"`)}`);return;}if(action==='confirm-reset-live-staff'){const password=document.querySelector('#live-reset-password').value;if(password.length<6){notify('Mật khẩu cần tối thiểu 6 ký tự.');return;}trigger.disabled=true;authBridge.resetStaffPassword(trigger.dataset.accountId,password).then(result=>{state.liveStaff=result.staff;document.querySelector('#modal-root').innerHTML='';render();notify('Đã đặt mật khẩu mới cho tài khoản.');}).catch(error=>notify(error.message)).finally(()=>{trigger.disabled=false;});}},true);
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action]');if(!trigger||!state.authenticated||state.role!=='superintendent')return;if(trigger.dataset.action==='delete-live-staff'){const account=state.liveStaff.find(item=>item.id===trigger.dataset.accountId);if(account?.id===state.accountId){notify('Bạn không thể xoá chính tài khoản Tổng tài đang đăng nhập.');return;}modal(`<h2>Xóa tài khoản?</h2><p>Tài khoản <b>${escape(account?.name||'này')}</b> sẽ bị xóa vĩnh viễn khỏi đăng nhập IPU. Nếu nhân viên chỉ nghỉ việc, hãy dùng trạng thái <b>Đã khoá</b> để giữ lịch sử dữ liệu.</p>${button('Hủy','close-modal','outline')}${button('Xóa vĩnh viễn','confirm-delete-live-staff','primary',`data-account-id="${trigger.dataset.accountId}"`)}`);return;}if(trigger.dataset.action==='confirm-delete-live-staff'){trigger.disabled=true;authBridge.deleteStaff(trigger.dataset.accountId).then(result=>{state.liveStaff=result.staff;document.querySelector('#modal-root').innerHTML='';render();notify('Đã xóa tài khoản khỏi IPU.');}).catch(error=>notify(error.message)).finally(()=>{trigger.disabled=false;});}},true);
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action="save-own-password"]');if(!trigger||!state.authenticated)return;event.stopImmediatePropagation();const password=document.querySelector('#staff-new-password')?.value,confirm=document.querySelector('#staff-confirm-password')?.value;if(!password||password.length<6){notify('Mật khẩu mới cần tối thiểu 6 ký tự.');return;}if(password!==confirm){notify('Xác nhận mật khẩu chưa khớp.');return;}trigger.disabled=true;authBridge.updateOwnPassword(password).then(()=>{document.querySelector('#staff-new-password').value='';document.querySelector('#staff-confirm-password').value='';notify('Đã cập nhật mật khẩu tài khoản IPU.');}).catch(error=>notify(error.message)).finally(()=>{trigger.disabled=false;});},true);
  const renderBeforeStaffAdmin=render;
  const refreshTopAccountMenu=()=>{
    const shell=document.querySelector('.sidebar-account-shell,.top-account-shell');if(!shell)return;
    shell.querySelector('.account-menu')?.remove();
    shell.querySelector('[data-action="toggle-account-menu"]')?.setAttribute('aria-expanded',String(Boolean(state.accountMenu)));
    if(!state.authenticated||!state.accountMenu)return;
    const roles=(state.allowedRoles||[]).filter(role=>roleMeta[role]);
    const roleSwitch=roles.length>1?`<div class="account-role-switch"><span>Chuyển giao diện</span>${roles.map(role=>`<button class="${role===state.role?'is-current':''}" data-action="switch-account-role" data-role="${role}" role="menuitem">${escape(roleMeta[role].label)}${role===state.role?' <i class=ic-check></i>':''}</button>`).join('')}</div>`:'';
    const profileItem=state.role!=='student'?'<button data-action="open-account-profile" role="menuitem"><i class=ic-user></i> Hồ sơ của tôi</button>':'';
    shell.insertAdjacentHTML('afterbegin',`<div class="account-menu" role="menu">${roleSwitch}${profileItem}<button data-action="product-tour-open" role="menuitem">? Hướng dẫn sử dụng</button><button data-action="account-help" role="menuitem">Hỗ trợ</button><button data-action="sign-out" role="menuitem"><i class=ic-logout></i> Đăng xuất</button></div>`);
  };
  const refreshTopNotifications=()=>{
    const current=document.querySelector('.notification-shell');if(!current)return;
    const template=document.createElement('template');template.innerHTML=notificationPanel().html;
    const next=template.content.querySelector('.notification-shell');if(next)current.replaceWith(next);
  };
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action]');if(!trigger)return;const action=trigger.dataset.action;if(action==='toggle-notifications'){event.stopImmediatePropagation();if(state.role==='superintendent')return;state.notificationOpen=!state.notificationOpen;state.accountMenu=false;refreshTopAccountMenu();refreshTopNotifications();return;}if(action==='mark-all-notifications-read'){event.stopImmediatePropagation();if(state.role==='superintendent')return;state.notificationRead=[...new Set([...(state.notificationRead||[]),...notificationItems().map(item=>item.id)])];state.notificationOpen=false;save();refreshTopNotifications();return;}if(['open-task','open-feedback','open-class-submission'].includes(action)&&trigger.dataset.notificationId){state.notificationRead=[...new Set([...(state.notificationRead||[]),trigger.dataset.notificationId])];state.notificationOpen=false;save();}if(action==='toggle-account-menu'){event.stopImmediatePropagation();state.accountMenu=!state.accountMenu;state.notificationOpen=false;refreshTopAccountMenu();return;}if(action==='open-account-profile'){event.stopImmediatePropagation();state.accountMenu=false;go('profile');return;}if(action==='switch-account-role'){event.stopImmediatePropagation();const nextRole=trigger.dataset.role;if(!state.authenticated||!(state.allowedRoles||[]).includes(nextRole)||!roleMeta[nextRole])return;state.role=nextRole;state.params={};state.accountMenu=false;if(nextRole==='superintendent')state.notificationOpen=false;sessionStorage.setItem(`ipu-active-role:${state.accountId}`,nextRole);go(roleMeta[nextRole].home);notify(`Đã chuyển sang ${roleMeta[nextRole].label}.`);return;}if(action==='account-help'){event.stopImmediatePropagation();state.accountMenu=false;modal(`<h2>Hỗ trợ IPU</h2><p>Nếu cần hỗ trợ về tài khoản, bài tập hoặc lớp học, vui lòng liên hệ đội IPU hoặc Giáo viên phụ trách lớp.</p>${button('Đóng','close-modal','outline')}`);return;}if(action==='sign-out'){event.stopImmediatePropagation();sessionStorage.removeItem(`ipu-active-role:${state.accountId}`);authBridge.signOut?.().finally(()=>{window.location.href=window.location.pathname;});}},true);
  render=function(){if(state.route==='executive-staff'){root.innerHTML=shell(executiveStaff());bind();return;}renderBeforeStaffAdmin();};
  const profileBeforeStaffAccount=profile;
  profile=function(){if(state.route==='profile'&&['teacher','academic','advisor','superintendent'].includes(state.role))return staffProfile();return profileBeforeStaffAccount();};
  document.addEventListener('change',event=>{const input=event.target.closest('[data-staff-field]');if(!input)return;const account=database.staffAccounts[input.dataset.staffId];if(!account)return;account[input.dataset.staffField]=input.value.trim();account.updatedAt='Vừa cập nhật';save();notify(`Đã cập nhật ${account.name}.`);},true);
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action]');if(!trigger)return;const action=trigger.dataset.action;if(action==='new-staff-account'){modal(`<h2>Thêm nhân viên</h2><label>Họ và tên<input id="staff-create-name" autofocus></label><label>Email<input id="staff-create-email" type="email" placeholder="email@ipu.vn"></label><label>Role<select id="staff-create-role">${Object.entries(staffRoles).map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></label><label>Mật khẩu khởi tạo<input id="staff-create-password" value="123456" minlength="6"></label>${button('Tạo tài khoản','save-staff-account','primary')}`);return;}if(action==='save-staff-account'){const name=document.querySelector('#staff-create-name').value.trim(),email=document.querySelector('#staff-create-email').value.trim(),role=document.querySelector('#staff-create-role').value,password=document.querySelector('#staff-create-password').value;if(!name||!email||password.length<6){notify('Hãy nhập đủ tên, email và mật khẩu tối thiểu 6 ký tự.');return;}if(staffList().some(account=>account.email.toLowerCase()===email.toLowerCase())){notify('Email này đã tồn tại.');return;}const id=`staff-${Date.now()}`;database.staffAccounts[id]={id,name,email,role,password,updatedAt:'Vừa tạo'};save();document.querySelector('#modal-root').innerHTML='';render();notify(`Đã tạo tài khoản cho ${name}.`);return;}if(action==='reset-staff-password'){const account=database.staffAccounts[trigger.dataset.staffId];if(!account)return;modal(`<h2>Reset mật khẩu</h2><p>Đặt lại mật khẩu cho <b>${escape(account.name)}</b>.</p><label>Mật khẩu mới<input id="staff-reset-password" value="123456" minlength="6"></label>${button('Xác nhận reset','confirm-reset-staff-password','primary',`data-staff-id="${account.id}"`)}`);return;}if(action==='confirm-reset-staff-password'){const account=database.staffAccounts[trigger.dataset.staffId],password=document.querySelector('#staff-reset-password').value;if(!password||password.length<6){notify('Mật khẩu cần tối thiểu 6 ký tự.');return;}account.password=password;account.updatedAt='Tổng tài reset mật khẩu';save();document.querySelector('#modal-root').innerHTML='';render();notify(`Đã reset mật khẩu cho ${account.name}.`);return;}if(action==='save-own-password'){const account=currentStaffAccount(),password=document.querySelector('#staff-new-password').value,confirm=document.querySelector('#staff-confirm-password').value;if(!password||password.length<6){notify('Mật khẩu mới cần tối thiểu 6 ký tự.');return;}if(password!==confirm){notify('Xác nhận mật khẩu chưa khớp.');return;}account.password=password;account.updatedAt='Nhân viên tự đổi mật khẩu';save();document.querySelector('#staff-new-password').value='';document.querySelector('#staff-confirm-password').value='';notify('Đã cập nhật mật khẩu. Tổng tài sẽ thấy giá trị mới trong bảng nhân viên demo.');return;}},true);
  advisorModule?.installStudentLogins(sharedScope);
  function loginStyle(){if(document.querySelector('#ipu-login-style'))return;document.head.insertAdjacentHTML('beforeend',`<style id="ipu-login-style">
    .ipu-login{min-height:100vh;display:grid;grid-template-columns:minmax(0,1.05fr) minmax(390px,.95fr);background:#f7f9fc;color:#14213d}.login-story{position:relative;overflow:hidden;padding:clamp(42px,7vw,110px);background:linear-gradient(145deg,#fff8ec 0%,#ffefd5 55%,#e4f3ff 100%)}.login-brand{width:170px;max-width:48%;height:auto}.login-story h1{font-size:clamp(42px,5vw,72px);line-height:1.04;max-width:620px;margin:82px 0 22px}.login-story p{font-size:20px;line-height:1.55;max-width:560px;color:#435774}.login-path{position:absolute;bottom:-10px;left:0;right:0;height:44%;background:linear-gradient(135deg,transparent 0 24%,#9ecae4 24% 48%,transparent 48% 53%,#6da9d2 53% 76%,#0c4f95 76%);opacity:.8;clip-path:polygon(0 100%,0 75%,22% 52%,34% 67%,51% 34%,66% 61%,83% 13%,100% 74%,100% 100%)}.login-sun{position:absolute;top:11%;right:16%;width:78px;height:78px;background:#ffc955;border-radius:50%;box-shadow:0 0 0 16px #ffe7a3aa}.login-cloud{position:absolute;width:135px;height:40px;border-radius:32px;background:#fff;opacity:.88}.login-cloud:before,.login-cloud:after{content:'';position:absolute;border-radius:50%;background:#fff}.login-cloud:before{width:52px;height:52px;left:22px;bottom:0}.login-cloud:after{width:66px;height:66px;right:13px;bottom:0}.login-cloud.one{top:23%;right:35%}.login-cloud.two{top:46%;left:17%;transform:scale(.68)}.login-form-panel{display:flex;justify-content:center;align-items:center;padding:40px;background:#fff}.login-form{width:min(100%,430px)}.login-form h2{font-size:34px;margin:12px 0}.login-form>p{color:#697b95;line-height:1.5;margin-bottom:28px}.login-form label{display:block;font-weight:800;margin:15px 0 7px}.login-form input{width:100%;padding:14px 15px;border:1px solid #cfdaea;border-radius:12px;font:inherit;color:#14213d}.login-form input:focus{outline:3px solid #d4ebff;border-color:#1c76ba}.login-identity-help{display:block;margin-top:7px;color:#72849a;font-size:12px;line-height:1.4}.login-identity-help b{color:#195695}.login-submit{width:100%;margin:24px 0 14px;font-size:17px;padding:14px}.login-links{display:flex;justify-content:space-between;gap:10px;align-items:center}.login-links button{background:none;border:0;color:#0758aa;font:inherit;font-weight:800;cursor:pointer;padding:5px 0}.login-demo{margin-top:34px;padding-top:24px;border-top:1px solid #e6edf5}.login-demo p{font-size:13px;margin:0 0 10px;color:#718099}.demo-role-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:9px;margin-top:14px}.demo-role-grid button{padding:11px;border:1px solid #cddbea;background:#f7fbff;border-radius:11px;font:inherit;font-weight:800;color:#064b9b;cursor:pointer}.demo-role-grid button:hover{background:#eaf5ff}.login-demo-toggle{font-size:14px!important}.login-footer{margin-top:25px;color:#8b98aa;font-size:12px}@media(max-width:850px){.ipu-login{grid-template-columns:1fr}.login-story{min-height:280px;padding:36px}.login-story h1{font-size:40px;margin:36px 0 10px}.login-story p{font-size:16px}.login-form-panel{padding:42px 26px}.login-path{height:32%}}
  </style>`);}
  function loginView(){loginStyle();const showDemo=state.params.demo==='true';return `<div class="ipu-login"><section class="login-story"><img class="login-brand" src="./assets/ipu-logo.webp" alt="IPU – IELTS Power Up"><div class="login-story-copy"><span class="login-quote" aria-hidden="true">“</span><h1>Chúng mình cùng nhắm tới <span class="ipu-title-accent">IELTS 8.0 nhé!</span></h1><p>Hãy cùng nhau chinh phục từng cột mốc trên hành trình IELTS.</p></div><svg class="login-journey-scene" viewBox="0 0 1000 620" role="img" aria-labelledby="login-journey-title login-journey-desc" preserveAspectRatio="xMidYMax slice"><title id="login-journey-title">Hành trình hướng tới IELTS 8.0</title><desc id="login-journey-desc">Những mốc band điểm thật từ 5.5 đến 8.0 trên đường núi mềm mại, cùng mặt trời, mây và cánh chim.</desc><defs><radialGradient id="login-sun-glow"><stop offset="0" stop-color="#ffd770" stop-opacity=".58"/><stop offset="1" stop-color="#ffd770" stop-opacity="0"/></radialGradient><linearGradient id="login-back-mountain" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7eafb"/><stop offset="1" stop-color="#9fc3df"/></linearGradient><linearGradient id="login-main-mountain" x1=".1" y1="1" x2=".9" y2="0"><stop offset="0" stop-color="#8cb5d5"/><stop offset=".48" stop-color="#3d76ac"/><stop offset="1" stop-color="#143d70"/></linearGradient><linearGradient id="login-trail" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ffb54d"/><stop offset="1" stop-color="#ff4b0b"/></linearGradient><clipPath id="login-mountain-clip"><path d="M185 620 C280 584 350 548 408 516 C458 489 494 475 540 460 C593 443 630 414 672 380 C715 344 745 302 781 267 C817 232 846 198 878 163 C902 137 927 111 953 105 C972 101 987 108 1000 117 L1000 620 Z"/></clipPath></defs><circle class="login-sun-halo" cx="725" cy="326" r="154" fill="url(#login-sun-glow)"/><g class="login-sun-rays" stroke="#f7b94e" stroke-width="5" stroke-linecap="round" opacity=".74"><path d="M725 246v-33M725 406v-33M645 326h-34M805 326h-34M668 269l-24-24M782 383l-24-24M782 269l24-24M668 383l24-24"/></g><circle class="login-sun-disc" cx="725" cy="326" r="48" fill="#ffc955"/><g class="login-cloud login-cloud-a" fill="#fff" opacity=".94"><path d="M623 223c-20 0-36-14-36-32 0-17 14-31 32-32 8-22 28-37 52-37 25 0 47 17 54 40 21 0 38 14 38 32 0 17-15 29-34 29z"/></g><g class="login-cloud login-cloud-b" fill="#fff" opacity=".86"><path d="M350 335c-16 0-29-11-29-25 0-13 11-24 26-25 7-17 23-29 42-29 20 0 37 13 42 31 17 0 30 11 30 25 0 13-12 23-27 23z"/></g><g class="login-bird-flight login-bird-one" fill="none" stroke="#536a83" stroke-width="5" stroke-linecap="round"><path class="login-bird-wing" d="M0 12Q13 0 26 12"/><path class="login-bird-wing" d="M26 12Q39 0 52 12"/></g><g class="login-bird-flight login-bird-two" fill="none" stroke="#536a83" stroke-width="4" stroke-linecap="round"><path class="login-bird-wing" d="M0 10Q10 1 20 10"/><path class="login-bird-wing" d="M20 10Q30 1 40 10"/></g><path d="M0 531 C70 472 124 443 184 449 C246 455 279 520 340 514 C407 508 441 418 506 407 C566 397 610 458 669 462 C731 466 775 393 834 400 C899 408 950 466 1000 437 L1000 620H0Z" fill="url(#login-back-mountain)"/><path d="M185 620 C280 584 350 548 408 516 C458 489 494 475 540 460 C593 443 630 414 672 380 C715 344 745 302 781 267 C817 232 846 198 878 163 C902 137 927 111 953 105 C972 101 987 108 1000 117 L1000 620 Z" fill="url(#login-main-mountain)"/><g clip-path="url(#login-mountain-clip)" fill="none" stroke="#d9edff" stroke-opacity=".15" stroke-width="2"><path d="M280 650 815 115M350 660 875 125M430 670 940 120M510 680 1005 130M590 690 1060 150"/></g><path d="M318 572 C392 541 454 507 520 477 C583 448 632 420 680 380 C725 344 753 302 790 267 C830 227 870 186 910 147 C928 130 941 119 956 111" fill="none" stroke="#fff4dc" stroke-width="10" stroke-linecap="round" stroke-opacity=".88"/><path d="M318 572 C392 541 454 507 520 477 C583 448 632 420 680 380 C725 344 753 302 790 267 C830 227 870 186 910 147 C928 130 941 119 956 111" fill="none" stroke="url(#login-trail)" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 13"/><g class="login-score-step" transform="translate(303 555) rotate(-24)"><rect width="76" height="38" rx="15"/><text x="38" y="25" text-anchor="middle">5.5</text></g><g class="login-score-step" transform="translate(425 497) rotate(-24)"><rect width="76" height="38" rx="15"/><text x="38" y="25" text-anchor="middle">6.0</text></g><g class="login-score-step" transform="translate(558 438) rotate(-31)"><rect width="76" height="38" rx="15"/><text x="38" y="25" text-anchor="middle">6.5</text></g><g class="login-score-step" transform="translate(692 350) rotate(-38)"><rect width="76" height="38" rx="15"/><text x="38" y="25" text-anchor="middle">7.0</text></g><g class="login-score-step" transform="translate(815 236) rotate(-43)"><rect width="76" height="38" rx="15"/><text x="38" y="25" text-anchor="middle">7.5</text></g><g class="login-score-step is-goal" transform="translate(902 111) rotate(-16)"><rect width="84" height="42" rx="16"/><text x="42" y="28" text-anchor="middle">8.0</text></g></svg></section><section class="login-form-panel"><form class="login-form" data-login-form><p class="eyebrow">IPU / IELTS POWER UP</p><h2>Chào mừng trở lại</h2><p>Học viên đăng nhập bằng Mã HV hoặc số điện thoại. Nhân viên dùng tài khoản IPU.</p><label for="login-identity">Mã học viên / Số điện thoại / Tài khoản nhân viên</label><input id="login-identity" autocomplete="username" placeholder="Ví dụ: HV-001 hoặc 0901 234 567" required><small class="login-identity-help">Nhân viên có thể nhập phần trước <b>@ipu.vn</b>.</small><label for="login-password">Mật khẩu</label><input id="login-password" type="password" autocomplete="current-password" placeholder="Nhập mật khẩu" required><button type="submit" data-action="submit-login" class="btn primary login-submit">Đăng nhập</button><div class="login-links"><button type="button" data-action="forgot-login-password">Quên mật khẩu?</button><button type="button" class="login-demo-toggle" data-action="toggle-login-demo">Chế độ xem demo</button></div><div class="login-demo" ${showDemo?'':'hidden'}><p>Chỉ dành cho Master Builder · bỏ qua thông tin đăng nhập để duyệt giao diện.</p><div class="demo-role-grid">${Object.entries(roleMeta).map(([role,meta])=>`<button type="button" data-action="login-demo-role" data-role="${role}">${escape(meta.label)}</button>`).join('')}</div></div><div class="login-footer">IPU demo · Dữ liệu được lưu cục bộ trên trình duyệt.</div></form></section></div>`;}
  function forgotPasswordPreview(stage='identify',identity=''){
    const active=stage==='identify'?1:stage==='verify'?2:3;
    const steps=`<div class="forgot-password-steps" aria-label="Tiến trình khôi phục mật khẩu">${['Tài khoản','Xác nhận','Hoàn tất'].map((label,index)=>`<span class="${index+1===active?'active':index+1<active?'done':''}"><i>${index+1<active?'<i class=ic-check></i>':index+1}</i><b>${label}</b></span>`).join('')}</div>`;
    const previewNote='<div class="forgot-password-preview-note" role="note"><b>Bản xem trước giao diện</b><span>Chưa gửi mã xác nhận và chưa thay đổi mật khẩu thật.</span></div>';
    const identityField=`<label for="forgot-login-identity">Mã HV / Số điện thoại / tài khoản nhân viên</label><input id="forgot-login-identity" autocomplete="username" value="${escape(identity)}" placeholder="Ví dụ: HV-001 hoặc 0901 234 567" autofocus>`;
    if(stage==='identify')return `<section class="forgot-password-preview" data-forgot-identity="${escape(identity)}"><p class="eyebrow">IPU / KHÔI PHỤC TÀI KHOẢN</p><h2>Quên mật khẩu?</h2><p class="forgot-password-intro">Nhập thông tin đăng nhập để bắt đầu đặt lại mật khẩu.</p>${steps}${previewNote}<div class="forgot-password-fields">${identityField}</div><div class="modal-actions"><button class="btn outline" data-action="close-modal">Hủy</button><button class="btn primary" data-action="preview-forgot-step">Tiếp tục</button></div></section>`;
    if(stage==='verify')return `<section class="forgot-password-preview" data-forgot-identity="${escape(identity)}"><p class="eyebrow">IPU / KHÔI PHỤC TÀI KHOẢN</p><h2>Xác nhận và đặt mật khẩu mới</h2><p class="forgot-password-intro">Hoàn thành các bước dưới đây để tiếp tục.</p>${steps}${previewNote}<div class="forgot-password-fields"><label for="forgot-login-code">Mã xác nhận <small>6 chữ số</small></label><input id="forgot-login-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="Nhập mã xác nhận"><label for="forgot-login-new-password">Mật khẩu mới</label><input id="forgot-login-new-password" type="password" autocomplete="new-password" minlength="6" placeholder="Tối thiểu 6 ký tự"><label for="forgot-login-confirm-password">Xác nhận mật khẩu mới</label><input id="forgot-login-confirm-password" type="password" autocomplete="new-password" minlength="6" placeholder="Nhập lại mật khẩu mới"></div><div class="forgot-password-actions"><button class="plain" data-action="preview-forgot-back">← Sửa tài khoản</button><div class="modal-actions"><button class="btn outline" data-action="close-modal">Hủy</button><button class="btn primary" data-action="preview-forgot-complete">Xem bước hoàn tất</button></div></div></section>`;
    return `<section class="forgot-password-preview forgot-password-preview--success" data-forgot-identity="${escape(identity)}"><p class="eyebrow">IPU / KHÔI PHỤC TÀI KHOẢN</p><div class="forgot-password-success-icon" aria-hidden="true"><i class=ic-check></i></div><h2>Đổi mật khẩu thành công</h2><p class="forgot-password-intro">Trong luồng thật, học viên sẽ quay lại đăng nhập bằng mật khẩu mới.</p>${steps}${previewNote}<div class="modal-actions"><button class="btn primary" data-action="preview-forgot-finish" data-identity="${escape(identity)}">Quay lại đăng nhập</button></div></section>`;
  }
  const normalizeLoginIdentity=identity=>{const value=String(identity||'').trim();if(!value||value.includes('@')||/^HV-[A-Z0-9-]+$/i.test(value)||/^\+?[\d\s().-]+$/.test(value))return value;return `${value.toLowerCase()}@ipu.vn`;};
  const normalizePhoneForDemo=value=>{let digits=String(value||'').replace(/\D/g,'');if(digits.startsWith('0084'))digits=`0${digits.slice(4)}`;else if(digits.startsWith('84')&&digits.length===11)digits=`0${digits.slice(2)}`;return digits;};
  function accountForLogin(identity){const raw=String(identity||'').trim(),phoneDigits=normalizePhoneForDemo(raw),isPhone=phoneDigits.length>=9&&phoneDigits.length<=12&&/^\+?[\d\s().-]+$/.test(raw),key=normalizeLoginIdentity(identity).toLowerCase(),credentials=database.studentCredentials||{};const phoneStudent=isPhone?crmPeople().find(person=>normalizePhoneForDemo(person.phone)===phoneDigits):null;const student=(phoneStudent?credentials[phoneStudent.studentId]:null)||Object.values(credentials).find(account=>account.username.toLowerCase()===key)||crmPeople().map(person=>({...credentials[person.studentId],email:person.email,role:'student'})).find(account=>account?.email?.toLowerCase()===key);if(student)return {...student,role:'student'};return staffList().find(account=>account.email.toLowerCase()===key||account.id.toLowerCase()===key);}
  const renderBeforeLogin=render;
  render=function(){if(state.route==='login'){root.innerHTML=loginView().replace(/<img class="login-brand"[^>]*>/,ipuLogo('login-brand','IPU – IELTS Power Up'));const submit=root.querySelector('.login-submit');submit?.insertAdjacentHTML('beforebegin','<label class="login-remember" for="login-remember"><input id="login-remember" type="checkbox" autocomplete="off"><span><b>Ghi nhớ đăng nhập</b><small>Bỏ chọn nếu bạn đang dùng thiết bị chung.</small></span></label>');const remember=root.querySelector('#login-remember');if(remember){remember.checked=window.localStorage.getItem('ipu-remember-login')==='true';remember.addEventListener('change',()=>window.localStorage.setItem('ipu-remember-login',remember.checked?'true':'false'));}return;}renderBeforeLogin();};
  document.addEventListener('submit',async event=>{
    if(!event.target.matches('[data-login-form]'))return;
    event.preventDefault();
    const identity=document.querySelector('#login-identity').value,password=document.querySelector('#login-password').value,loginIdentity=String(identity||'').trim();
    if(authBridge.initializationError){notify(authBridge.initializationError.message);return;}
    if(authBridge.enabled){
      const submit=event.target.querySelector('[type="submit"]');if(submit)submit.disabled=true;
      window.ipuShowLoginLoading?.(null);
      try{
        const account=await authBridge.signIn(loginIdentity,password);
        sessionStorage.setItem(`ipu-active-role:${account.id}`,account.role);
        window.ipuShowLoginLoading?.(account.role);
        /* Reboot after sign-in so every role reads its permission-scoped Supabase snapshot. */
        const target=new URL(window.location.href);target.search=`?role=${encodeURIComponent(account.role)}&screen=${encodeURIComponent(roleMeta[account.role].home)}`;window.location.assign(target.toString());return;
      }catch(error){
        window.ipuHideLoginLoading?.();notify(error instanceof Error?error.message:'Không thể đăng nhập vào IPU.');
      }finally{if(submit)submit.disabled=false;}
      return;
    }
    const account=accountForLogin(loginIdentity);if(!account||account.password!==password){notify('Thông tin đăng nhập chưa đúng.');return;}
    state.role=account.role;state.params={};go(roleMeta[account.role].home);notify(`Chào mừng ${account.username||account.name} trở lại IPU.`);
  },true);
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-action]');if(!trigger)return;const action=trigger.dataset.action;if(action==='toggle-login-demo'){state.params={...state.params,demo:state.params.demo==='true'?'false':'true'};render();return;}if(action==='login-demo-role'){state.role=trigger.dataset.role;state.params={};go(current().home);notify(`Đang xem demo: ${current().label}.`);return;}if(action==='forgot-login-password'){modal(forgotPasswordPreview('identify',document.querySelector('#login-identity')?.value||''));return;}if(action==='preview-forgot-step'){const identity=document.querySelector('#forgot-login-identity')?.value.trim()||'';if(!identity){notify('Hãy nhập Mã HV hoặc tài khoản nhân viên.');return;}modal(forgotPasswordPreview('verify',identity));return;}if(action==='preview-forgot-back'){const identity=trigger.closest('[data-forgot-identity]')?.dataset.forgotIdentity||'';modal(forgotPasswordPreview('identify',identity));return;}if(action==='preview-forgot-complete'){const code=document.querySelector('#forgot-login-code')?.value.trim()||'',password=document.querySelector('#forgot-login-new-password')?.value||'',confirm=document.querySelector('#forgot-login-confirm-password')?.value||'',identity=trigger.closest('[data-forgot-identity]')?.dataset.forgotIdentity||'';if(!/^\d{6}$/.test(code)){notify('Mã xác nhận cần gồm 6 chữ số.');return;}if(password.length<6){notify('Mật khẩu mới cần tối thiểu 6 ký tự.');return;}if(password!==confirm){notify('Xác nhận mật khẩu chưa khớp.');return;}modal(forgotPasswordPreview('success',identity));return;}if(action==='preview-forgot-finish'){const identity=trigger.dataset.identity||'';closeModalWithMotion();window.setTimeout(()=>{const input=document.querySelector('#login-identity');if(input){input.value=identity;input.focus();}},210);return;}},true);
  // --- Lifecycle rules agreed for the current prototype ---
  database.markingLocks ||= {};
  database.advisorSupportAssignments ||= [];
  teacherModule?.installMarkingLock(sharedScope);
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action]');if(!trigger)return;
    if(trigger.dataset.action==='delete-master-task'){
      event.stopImmediatePropagation();
      const task=currentCurriculum().tasks.find(item=>item.id===trigger.dataset.id);if(!task)return;
      openHoldDeleteDialog('Xóa task khỏi giáo án?',`“${task.title}” sẽ không còn được giao cho học viên. Học viên đã nộp vẫn xem được bài và feedback; học viên chưa nộp sẽ không còn thấy task này.`,'Giữ để xóa task','confirm-delete-master-task',`data-id="${escape(task.id)}"`);return;
    }
    if(trigger.dataset.action==='confirm-delete-master-task'){
      event.preventDefault();event.stopImmediatePropagation();
      if(trigger.dataset.holdExecuted!=='true')return;
      const curriculum=currentCurriculum(),task=curriculum?.tasks?.find(item=>item.id===trigger.dataset.id);
      if(!task)return;
      if(!state.authenticated||!authBridge?.enabled||!task.remoteTaskId){notify('Hãy đăng nhập để xóa task khỏi giáo án trên IPU.');return;}
      trigger.disabled=true;
      try{
        const archivedAt=new Date().toISOString();
        await authBridge.setMasterTaskLifecycle({masterTaskId:task.remoteTaskId,archivedAt,commitmentEligible:false});
        await refreshLiveDomain();
        document.querySelector('#modal-root').innerHTML='';render();notify('Đã xóa task khỏi giáo án. Bài nộp và feedback cũ vẫn được giữ.');
      }catch(error){trigger.disabled=false;notify(error instanceof Error?error.message:'Không thể xóa task khỏi giáo án.');}
      return;
    }
  },true);
  const bindWithClassStatus=bind;
  bind=function(){
    bindWithClassStatus();
    if(state.role==='advisor'&&state.route==='advisor-classes'){
      const statuses=[['upcoming','Sắp khai giảng'],['in_progress','Đang học'],['paused','Tạm dừng'],['cancelled','Đã huỷ'],['completed','Đã kết thúc']];
      document.querySelectorAll('#class-grid-list article.card').forEach(card=>{
        const record=database.classes.find(item=>item.name===card.querySelector('h2')?.textContent);if(!record)return;card.dataset.teacher=record.teacherAccountId||record.teacherId||record.teacherName||'unassigned';card.dataset.class=`${card.dataset.class||''} ${record.id}`.trim();if(card.querySelector('.class-status-select'))return;
        const selected=classCardStatusKey(record),label=statuses.find(([value])=>value===selected)?.[1]||statuses[0][1],menuId=`class-status-options-${record.id}`;
        card.querySelector('.card-actions')?.insertAdjacentHTML('beforebegin',`<div class="class-status-control"><span>Trạng thái lớp</span><div class="class-status-menu-wrap"><button type="button" class="class-status-select" data-action="class-status-toggle" data-class-status-trigger="${escape(record.id)}" data-current-status="${escape(selected)}" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="${escape(menuId)}"><span data-status-current>${escape(label)}</span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7.5 5 5 5-5"/></svg></button><div class="class-status-menu" id="${escape(menuId)}" role="listbox" aria-label="Trạng thái lớp" hidden>${statuses.map(([value,text])=>`<button type="button" role="option" class="class-status-option ${value===selected?'is-selected':''}" data-action="class-status-option" data-class-status="${escape(record.id)}" data-status-value="${value}" aria-selected="${value===selected}"><span class="class-status-option-dot" aria-hidden="true"></span><span>${text}</span>${value===selected?'<span class="class-status-check" aria-hidden="true"><i class=ic-check></i></span>':''}</button>`).join('')}</div><select class="class-status-native" data-class-status="${escape(record.id)}" tabindex="-1" aria-hidden="true">${statuses.map(([value,text])=>`<option value="${value}" ${value===selected?'selected':''}>${text}</option>`).join('')}</select></div></div>`);
      });
    }
  };
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="class-status-toggle"]');
    const option=event.target.closest('[data-action="class-status-option"]');
    if(trigger){event.preventDefault();event.stopImmediatePropagation();const wrap=trigger.closest('.class-status-menu-wrap'),menu=wrap?.querySelector('.class-status-menu'),open=trigger.getAttribute('aria-expanded')==='true';document.querySelectorAll('.class-status-menu-wrap .class-status-menu:not([hidden])').forEach(item=>{item.hidden=true;item.closest('.class-status-menu-wrap')?.querySelector('[data-action="class-status-toggle"]')?.setAttribute('aria-expanded','false');});if(!open&&menu){menu.hidden=false;trigger.setAttribute('aria-expanded','true');}return;}
    if(option){event.preventDefault();event.stopImmediatePropagation();const wrap=option.closest('.class-status-menu-wrap'),trigger=wrap?.querySelector('[data-action="class-status-toggle"]'),menu=wrap?.querySelector('.class-status-menu'),select=wrap?.querySelector('select[data-class-status]'),value=option.dataset.statusValue;if(!trigger||!menu||!select||!value)return;select.value=value;trigger.dataset.currentStatus=value;const current=trigger.querySelector('[data-status-current]');if(current)current.textContent=option.querySelector('span:nth-child(2)')?.textContent||option.textContent.trim();menu.querySelectorAll('[data-action="class-status-option"]').forEach(item=>{const selected=item===option;item.classList.toggle('is-selected',selected);item.setAttribute('aria-selected',String(selected));item.querySelector('.class-status-check')?.remove();if(selected)item.insertAdjacentHTML('beforeend','<span class="class-status-check" aria-hidden="true"><i class=ic-check></i></span>');});menu.hidden=true;trigger.setAttribute('aria-expanded','false');select.dispatchEvent(new Event('change',{bubbles:true}));trigger.focus();return;}
    if(!event.target.closest('.class-status-menu-wrap'))document.querySelectorAll('.class-status-menu-wrap .class-status-menu:not([hidden])').forEach(menu=>{menu.hidden=true;menu.closest('.class-status-menu-wrap')?.querySelector('[data-action="class-status-toggle"]')?.setAttribute('aria-expanded','false');});
  },true);
  document.addEventListener('keydown',event=>{
    const trigger=event.target.closest('[data-action="class-status-toggle"]'),option=event.target.closest('[data-action="class-status-option"]');
    if(trigger&&['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();const wrap=trigger.closest('.class-status-menu-wrap'),menu=wrap?.querySelector('.class-status-menu');if(menu){menu.hidden=false;trigger.setAttribute('aria-expanded','true');const options=[...menu.querySelectorAll('[data-action="class-status-option"]')],selected=options.find(item=>item.getAttribute('aria-selected')==='true');(selected||options[0])?.focus();}return;}
    if((trigger||option)&&event.key==='Escape'){event.preventDefault();const wrap=(trigger||option).closest('.class-status-menu-wrap'),menu=wrap?.querySelector('.class-status-menu');if(menu)menu.hidden=true;wrap?.querySelector('[data-action="class-status-toggle"]')?.setAttribute('aria-expanded','false');wrap?.querySelector('[data-action="class-status-toggle"]')?.focus();return;}
    if(option&&['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();const options=[...option.closest('.class-status-menu').querySelectorAll('[data-action="class-status-option"]')],index=options.indexOf(option),next=event.key==='Home'?0:event.key==='End'?options.length-1:(index+(event.key==='ArrowDown'?1:-1)+options.length)%options.length;options[next]?.focus();}
  },true);
  document.addEventListener('change',async event=>{
    const select=event.target.closest('[data-class-status]');if(!select)return;
    const record=database.classes.find(item=>item.id===select.dataset.classStatus);if(!record)return;
    if(!state.authenticated||!authBridge.enabled){notify('Hãy đăng nhập để cập nhật trạng thái lớp trên IPU.');render();return;}
    try{
      await authBridge.updateClass({classId:record.id,learningStatus:select.value,...(['upcoming','in_progress','completed','cancelled'].includes(select.value)?{status:select.value}:{})});
      record.learningStatus=select.value;if(['upcoming','in_progress','completed','cancelled'].includes(select.value))record.status=select.value;record.statusUpdatedBy='Tư vấn';record.statusUpdatedAt=new Date().toISOString();render();notify(`Đã cập nhật trạng thái ${record.name} trên Supabase.`);
    }catch(error){notify(error instanceof Error?error.message:'Không thể cập nhật trạng thái lớp.');render();}
  },true);
  // One shared, predictable toolbar for Writing, Speaking and document feedback.
  // Earlier prototypes appended controls independently; rebuilding the toolbar at
  // bind time keeps its layout stable without changing the editor's behaviour.
  teacherModule?.installEssayEditor(sharedScope);
  const documentToolbarMarkup = () => `<div class="ipu-marking-toolbar" aria-label="Thanh công cụ soạn bài">
    <div class="ipu-marking-toolbar__row"><select data-document-font aria-label="Font chữ"><option value="">Font</option><option>Arial</option><option>Calibri</option><option>Georgia</option><option>Garamond</option><option>Poppins</option><option>Nunito</option></select><select data-document-size aria-label="Cỡ chữ"><option value="">Cỡ chữ</option><option value="3">14</option><option value="4">16</option><option value="5">18</option><option value="6">22</option></select><span class="ipu-toolbar-divider"></span><button data-document-format="bold" title="In đậm (Ctrl/Cmd + B)"><b>B</b></button><button data-document-format="italic" title="In nghiêng (Ctrl/Cmd + I)"><i>I</i></button><button data-document-format="underline" title="Gạch chân (Ctrl/Cmd + U)"><u>U</u></button><span class="ipu-toolbar-divider"></span><button data-document-format="undo" title="Hoàn tác (Ctrl/Cmd + Z)"><i class=ic-undo></i></button><button data-document-format="redo" title="Làm lại (Ctrl/Cmd + Shift + Z)"><i class=ic-redo></i></button></div>
    <div class="ipu-marking-toolbar__row"><button data-document-format="insertOrderedList" title="Danh sách đánh số">1.</button><button data-document-format="insertUnorderedList" title="Danh sách dấu đầu dòng">•</button><span class="ipu-toolbar-divider"></span><button data-document-format="justifyLeft" title="Căn trái"><i class=ic-alignl></i></button><button data-document-format="justifyCenter" title="Căn giữa">≡</button><button data-document-format="justifyRight" title="Căn phải"><i class=ic-alignr></i></button><button data-document-format="justifyFull" title="Căn đều hai bên"><i class=ic-list></i></button><span class="ipu-toolbar-divider"></span><span class="ipu-table-tools"><b><i class=ic-grid></i> Bảng</b><button data-table-action="insert" title="Chèn bảng 3 × 3">＋</button><button data-table-action="add-row" title="Thêm hàng">+H</button><button data-table-action="delete-row" title="Xóa hàng">−H</button><button data-table-action="add-column" title="Thêm cột">+C</button><button data-table-action="delete-column" title="Xóa cột">−C</button></span></div>
    <div class="ipu-marking-toolbar__row ipu-marking-toolbar__feedback-row"><span class="ipu-toolbar-label">A Màu chữ</span><span class="colour-tools ipu-ink-tools"><button class="ink-swatch navy" data-document-colour="#14213d" title="Chữ navy"></button><button class="ink-swatch red" data-document-colour="#dc2626" title="Chữ đỏ"></button><button class="ink-swatch orange" data-document-colour="#ff4b0b" title="Chữ cam"></button><button class="ink-swatch blue" data-document-colour="#2563eb" title="Chữ xanh dương"></button><button class="ink-swatch green" data-document-colour="#16a34a" title="Chữ xanh lá"></button><button class="ink-swatch purple" data-document-colour="#7c3aed" title="Chữ tím"></button></span><span class="ipu-toolbar-divider"></span><span class="ipu-toolbar-label"><i class=ic-folder></i> Highlight</span><span class="colour-tools ipu-highlight-tools"><button class="highlight-choice yellow" data-document-highlight="#fff3a8">Vàng</button><button class="highlight-choice green" data-document-highlight="#c8f2d5">Lá</button><button class="highlight-choice blue" data-document-highlight="#cfe7ff">Lam</button><button class="highlight-choice pink" data-document-highlight="#ffd6e3">Hồng</button><button class="highlight-choice gray" data-document-highlight="#d9dee7">Xám</button></span></div>
  </div>`;
  const bindWithUnifiedDocumentToolbar=bind;
  bind=function(){
    bindWithUnifiedDocumentToolbar();
    document.querySelectorAll('.document-editor .toolbar').forEach(toolbar=>{
      toolbar.innerHTML=documentToolbarMarkup();
      toolbar.classList.add('ipu-three-row-toolbar');
    });
  };
  // The writing reviewer needs space for the essay, not a wall of controls.
  // Keep the high-frequency actions in a narrow left rail; typography and
  // table actions remain one click away in its compact “more” tray. Colour
  // and highlight choices intentionally stay fully visible above the essay.
  teacherModule?.installMarkingToolbar(sharedScope);
  document.addEventListener('click',event=>{
    const tool=event.target.closest('.document-editor [data-document-colour],[data-document-highlight]');
    if(!tool)return;
    event.preventDefault();event.stopImmediatePropagation();
    const editor=editorForRichTextTool(tool);restoreRichTextSelection(editor);
    document.execCommand(tool.dataset.documentColour?'foreColor':'hiliteColor',false,tool.dataset.documentColour||tool.dataset.documentHighlight);
  },true);
  document.addEventListener('keydown',event=>{
    const editor=event.target.closest('#document-editor,.rich-author-content');
    if(!editor||!(event.ctrlKey||event.metaKey)||event.altKey)return;
    const key=event.key.toLowerCase(),shift=event.shiftKey;
    const command=(!shift&&{b:'bold',i:'italic',u:'underline'}[key])||(shift&&key==='7'?'insertOrderedList':null)||(shift&&key==='8'?'insertUnorderedList':null)||(shift&&{l:'justifyLeft',e:'justifyCenter',r:'justifyRight',j:'justifyFull'}[key]);
    if(command){event.preventDefault();document.execCommand(command);}
  },true);
  teacherModule?.installSampleAndPronunciation(sharedScope);
  const refreshClassLifecycle = () => {
    // A live class lifecycle is written by the appropriate Supabase workflow,
    // not silently inferred and retained in this browser.
    if (supabaseOnly) return;
    const now=new Date();let changed=false;
    database.classes.forEach(record=>{
      if(['paused','cancelled','completed'].includes(record.learningStatus))return;
      const end=sessionDates(record.id).at(-1);
      if(end){record.endDate=end.toISOString();if(now>=end){record.learningStatus='completed';record.completedAt=end.toISOString().slice(0,10);record.statusUpdatedBy='Hệ thống theo lịch lớp';changed=true;}}
    });
    if(changed)save();
  };
  const renderWithClassLifecycle=render;
  render=function(){refreshClassLifecycle();renderWithClassLifecycle();};
  academicModule?.installStudentPreviewBase(sharedScope);
  // Collapse is a layout transition, so no account popover should survive it.
  // Capture the intent before the normal shell handler redraws the sidebar.
  document.addEventListener('click',event=>{
    if(event.target.closest('[data-action="toggle-sidebar"]')) state.accountMenu=false;
  },true);
  academicModule?.installPreviewRoutes(sharedScope);
  document.addEventListener('change',event=>{const toggle=event.target.closest('[data-rule-end]');if(!toggle)return;const [kind,type]=toggle.dataset.ruleEnd.split(':'),field=document.querySelector(kind==='submit'?`[data-rule-submit="${type}"]`:`[data-rule-mark="${type}"]`);if(field)field.disabled=toggle.checked;},true);
  // This distinct action deliberately bypasses legacy demo-only edit handlers.
  // It opens the same full authoring surface used to create a task, including
  // rich content, video/link fields and a Task 1 image upload.
  academicModule?.installLiveTaskEdit(sharedScope);
  // A curriculum task is saved once, then rolled out to classes explicitly.
  // The rollout RPC updates class_tasks in place, never replacing its UUID.
  const taskRolloutPayload = task => ({
    session_number:Number(task.session), title:task.title, short_title:task.shortTitle||null,
    task_kind:task.taskKind||task.type, instructions_html:task.promptHtml||task.questionHtml||task.templateHtml||task.instructions||'',
    resource_url:task.resource?.url||task.video||null, prompt_image_path:task.promptImagePath||task.promptImage||null,
    minimum_words:task.minWords??null, requires_teacher_marking:Boolean(task.requiresTeacherMarking),
    commitment_eligible:Boolean(task.commitmentEligible), archived_at:task.archivedAt||null,
    task_data:{...(task.taskData||{}),instructions:task.instructions||'',hints:task.hints||'',video:task.video||null,templateHtml:task.templateHtml||'',promptHtml:task.promptHtml||'',questionHtml:task.questionHtml||'',taskKind:task.taskKind||task.type}
  });
  academicModule?.installTaskRollout(sharedScope);
  // Class progress is deliberately student-first: advisors can scan the
  // commitment workload at a glance, then open one learner without losing
  // their place in a very wide spreadsheet.
  classProgressBySession = function(){
    const classId=state.params.classId||defaultClassId;
    const classStudents=rosterForClass(classId);
    const tasksForClass=classCurriculumTasks(classId)
      .filter(task=>!task.archived)
      .filter(task=>task.commitmentEligible!==false)
      .sort((a,b)=>a.session-b.session||a.title.localeCompare(b.title));
    const commitmentUnits=commitmentTaskUnits(tasksForClass);
    const selectedId=state.classProgressStudentId;
    const statusLabel={submitted:'Đã nộp đúng hạn',late:'Nộp trễ',missing:'Chưa nộp',not_applicable:'Không áp dụng'};
    const taskState=(student,task)=>{
      const status=submissionStatusFor(student.id,task,classId);
      if(status==='not_applicable') return {status,tone:'na'};
      if(status==='submitted') return {status,tone:'on-time'};
      if(status==='late'||(status==='missing'&&dueFor(task,classId)<now)) return {status,tone:'late'};
      return {status,tone:'pending'};
    };
    const progressFor=student=>{
      const usable=commitmentUnits.filter(unit=>commitmentUnitStatusFor(student.id,unit,classId)!=='not_applicable');
      const total=usable.length||1;
      const counts=usable.reduce((result,unit)=>{const status=commitmentUnitStatusFor(student.id,unit,classId),tone=status==='submitted'?'on-time':status==='late'||(status==='missing'&&dueFor(unit.tasks[0],classId)<now)?'late':'pending';result[tone]++;return result;},{'on-time':0,pending:0,late:0});
      return {total,counts,onTime:Math.round(counts['on-time']/total*100),pending:Math.round(counts.pending/total*100),late:Math.round(counts.late/total*100)};
    };
    const detailFor=student=>{
      const sessions=[...new Set(tasksForClass.map(task=>Number(task.session)).filter(Number.isFinite))].sort((a,b)=>a-b);
      return `<div class="commitment-detail" aria-label="Chi tiết bài tập của ${escape(student.name)}">${sessions.map(session=>{
        const list=tasksForClass.filter(task=>task.session===session&&taskState(student,task).tone!=='na');
        if(!list.length)return '';
        return `<section class="commitment-session"><header><b>Buổi ${session}</b><span>${escape(sessionName(session))}</span></header>${list.map(task=>{
          const item=taskState(student,task),markable=state.role==='teacher'&&needsTeacherMarking(task)&&['submitted','late'].includes(item.status);
          const marked=needsTeacherMarking(task)&&Boolean(markingStatusFor(student.id,task.id,classId));
          return `<div class="commitment-task commitment-task--${item.tone}"><div><b>${escape(compactProgressTaskName(task))}</b><small>${statusLabel[item.status]}${marked?' · Đã chấm':''}</small></div><span class="commitment-task-deadline">Hạn nộp ${date(dueFor(task,classId)).slice(0,10)}</span>${markable?button('Chấm bài','open-class-submission','outline',`data-id="${task.id}" data-student-id="${student.id}" data-class-id="${classId}"`):''}</div>`;
        }).join('')}</section>`;
      }).join('')}</div>`;
    };
    return `<section class="commitment-progress-view"><div class="commitment-progress-heading"><div><h2>Tiến độ bài tập tính cam kết</h2><p>Chọn tên học viên để xem chi tiết bài tập theo từng Buổi.</p></div><div class="commitment-legend" aria-label="Chú thích"><span class="on-time">Đúng hạn</span><span class="pending">Chưa làm</span><span class="late">Trễ / quá hạn</span></div></div><div class="commitment-student-list">${classStudents.map(student=>{
      const progress=progressFor(student),isOpen=selectedId===student.id;
      return `<article class="commitment-student ${isOpen?'open':''}"><button class="commitment-student-summary" data-action="select-class-progress-student" data-student-id="${student.id}" aria-expanded="${isOpen}"><span class="commitment-student-name"><b>${escape(student.name)}</b><small>${student.id} · ${progress.counts['on-time']}/${progress.total} bài đúng hạn</small></span><span class="commitment-stacked-bar" role="img" aria-label="${progress.counts['on-time']} đúng hạn, ${progress.counts.pending} chưa làm, ${progress.counts.late} trễ hoặc quá hạn"><i class="on-time" style="width:${progress.onTime}%"></i><i class="pending" style="width:${progress.pending}%"></i><i class="late" style="width:${progress.late}%"></i></span><span class="commitment-progress-count"><b>${progress.counts.late}</b><small>cần xử lý</small></span><span class="commitment-open-arrow">${isOpen?'<i class=ic-down></i>':'›'}</span></button>${isOpen?detailFor(student):''}</article>`;
    }).join('')}</div></section>`;
  };
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="select-class-progress-student"]');
    if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    state.classProgressStudentId=state.classProgressStudentId===trigger.dataset.studentId?null:trigger.dataset.studentId;
    render();
  },true);
  // Advisors need a call-ready view rather than a large spreadsheet: the
  // student list stays visible on the left while each learner's sessions are
  // reviewed independently on the right.  The stacked bar only counts tasks
  // that the curriculum says are part of the commitment.
  const classProgressWholeClassView=classId=>{
    const students=rosterForClass(classId).filter(Boolean);
    const tasks=classCurriculumTasks(classId).filter(task=>!task.archived).sort((a,b)=>Number(a.session)-Number(b.session)||String(a.title).localeCompare(String(b.title),'vi'));
    const sessions=[...new Set(tasks.map(task=>Number(task.session)).filter(Number.isFinite))].sort((a,b)=>a-b);
    const classRecord=database.classes.find(item=>item.id===classId),currentSession=classProgressSession(classRecord)||sessions[0]||1;
    if(state.classOverviewFocusClassId!==classId){state.classOverviewFocusClassId=classId;state.classOverviewFocusSession=null;}
    const savedSession=Number(state.classOverviewFocusSession),requestedSession=Number.isInteger(savedSession)&&sessions.includes(savedSession)?savedSession:currentSession;
    const focusSession=sessions.length?sessions.reduce((nearest,session)=>Math.abs(session-requestedSession)<Math.abs(nearest-requestedSession)?session:nearest,sessions[0]):1;
    state.classOverviewFocusSession=focusSession;
    const submissionMeta=status=>({
      submitted:{label:'Đúng hạn',symbol:'<i class=ic-check></i>',tone:'on-time'},
      late:{label:'Nộp trễ',symbol:'<i class=ic-clock></i>',tone:'submitted-late'},
      missing:{label:'Chưa nộp',symbol:'!',tone:'not-submitted'},
      not_applicable:{label:'Không áp dụng',symbol:'—',tone:'not-applicable'}
    }[status]||{label:'Chưa nộp',symbol:'!',tone:'not-submitted'});
    const cellFor=(student,task)=>{
      const status=submissionStatusFor(student.id,task,classId),submission=submissionMeta(status),markable=needsTeacherMarking(task),mark=markable?markingStatusFor(student.id,task.id,classId):null;
      const markDue=task.markDueAt?new Date(task.markDueAt):markingDueFor(task,classId),publishedAt=mark?.publishedAt?new Date(mark.publishedAt):null;
      const markLate=Boolean(publishedAt&&markDue&&publishedAt>markDue),markState=!markable?'':mark?(markLate?'Chấm trễ':'Đã chấm'):'Chưa chấm';
      const overdue=status==='missing'&&dueFor(task,classId)&&dueFor(task,classId)<new Date();
      const clickable=status!=='not_applicable';
      const markSymbol=markLate?'<i class=ic-clock></i>':mark?'<i class=ic-check></i>':'○';
      const cellAction=state.role==='teacher'?'open-class-progress-status':'open-progress-submission';
      return `<div class="class-overview-cell ${submission.tone}" data-overdue="${overdue}" title="${escape(student.name)} · ${escape(task.title)} · ${submission.label}${markState?` · ${markState}`:''}">${clickable?`<button class="class-overview-cell-open" data-action="${cellAction}" data-id="${escape(task.id)}" data-student-id="${escape(student.id)}" data-class-id="${escape(classId)}" aria-label="${escape(student.name)} · ${escape(task.title)} · ${submission.label}${markState?` · ${markState}`:''}"><span class="class-overview-submission-symbol" aria-hidden="true">${submission.symbol}</span>${markState?`<small class="class-overview-mark ${markLate?'is-late':mark?'is-marked':'is-pending'}" title="${markState}" aria-label="${markState}">${markSymbol}</small>`:''}</button>`:`<span class="class-overview-na" title="Không áp dụng" aria-label="Không áp dụng">—</span>`}</div>`;
    };
    const groupedRows=sessions.map(session=>{
      const sessionTasks=tasks.filter(task=>Number(task.session)===session);
      return sessionTasks.map((task,index)=>{const deadline=dueFor(task,classId),taskKind=normalizeTaskKind(task.taskKind||task.type,task),deadlineLabel=task.source==='student_extra'?'Không deadline':task.source==='teacher_extra'&&!deadline?'Không deadline':deadline?`Deadline: ${dateOnly(deadline)}`:'Chưa có deadline';return `<tr>${index===0?`<th class="class-overview-session" scope="rowgroup" rowspan="${sessionTasks.length}" data-session="${session}"><b>Buổi <span class="class-overview-session-number">${session}</span></b></th>`:''}<th class="class-overview-task" scope="row"><b class="class-overview-task-type" data-task-kind="${escape(taskKind)}">${escape(classOverviewTaskTypeLabel(task))}</b><small class="class-overview-deadline">${escape(deadlineLabel)}</small>${task.source==='teacher_extra'?'<small class="class-overview-extra">Bài GV giao thêm</small>':''}</th>${students.map(student=>`<td>${cellFor(student,task)}</td>`).join('')}</tr>`;}).join('');
    }).join('');
    const overviewUnits=commitmentTaskUnits(tasks);
    const studentSubmissionSummary=student=>overviewUnits.reduce((summary,unit)=>{
      const status=commitmentUnitStatusFor(student.id,unit,classId);
      if(status==='submitted')summary.onTime++;
      else if(status==='late')summary.late++;
      else if(status==='missing')summary.missing++;
      return summary;
    },{onTime:0,late:0,missing:0});
    const counts=overviewUnits.reduce((summary,unit)=>{students.forEach(student=>{const status=commitmentUnitStatusFor(student.id,unit,classId);if(status==='submitted')summary.onTime++;else if(status==='late')summary.late++;else if(status==='missing')summary.missing++;const task=unit.tasks.find(item=>['submitted','late'].includes(submissionStatusFor(student.id,item,classId)));if(task&&needsTeacherMarking(task)){const mark=markingStatusFor(student.id,task.id,classId),markDue=task.markDueAt?new Date(task.markDueAt):markingDueFor(task,classId);if(!mark)summary.unmarked++;else if(mark.publishedAt&&markDue&&new Date(mark.publishedAt)>markDue)summary.markedLate++;else summary.marked++;}});return summary;},{onTime:0,late:0,missing:0,unmarked:0,marked:0,markedLate:0});
    const legend=`<div class="class-overview-legend" aria-label="Chú giải trạng thái"><span><i class="on-time"><i class=ic-check></i></i>Nộp đúng hạn <b>${counts.onTime}</b></span><span><i class="submitted-late"><i class=ic-clock></i></i>Nộp trễ <b>${counts.late}</b></span><span><i class="not-submitted">!</i>Chưa nộp <b>${counts.missing}</b></span><span><i class="mark-legend">○</i>Chưa chấm <b>${counts.unmarked}</b></span><span><i class="mark-legend mark-legend--done"><i class=ic-check></i></i>Đã chấm <b>${counts.marked}</b></span><span><i class="mark-legend mark-legend--late"><i class=ic-clock></i></i>Chấm trễ <b>${counts.markedLate}</b></span><span><i class="not-applicable">—</i>Không áp dụng</span></div>`;
    if(!students.length)return `<section class="class-overview-empty">Lớp này chưa có học viên để theo dõi.</section>`;
    if(!tasks.length)return `<section class="class-overview-empty">Lớp này chưa có bài tập được ghi nhận.</section>`;
    return `<section class="class-overview-view"><header class="class-overview-heading"><div><h2>Tổng quan cả lớp</h2><p>${students.length} học viên · ${overviewUnits.length} bài tính tiến độ · bấm vào ô để xem bài nộp</p></div>${legend}</header><div class="class-overview-session-toolbar"><label for="class-overview-session-jump">Tới buổi</label><input id="class-overview-session-jump" type="number" inputmode="numeric" min="${sessions[0]||1}" max="${sessions.at(-1)||1}" step="1" value="${focusSession}" data-action="jump-class-overview-session" aria-label="Nhập số buổi cần xem"><span>Buổi ${focusSession} / ${sessions.at(-1)||1}</span></div><div class="class-overview-scroll"><table class="class-overview-matrix"><thead><tr><th class="class-overview-session-head">Buổi</th><th class="class-overview-task-head">Loại Task</th>${students.map(student=>{const summary=studentSubmissionSummary(student),total=summary.onTime+summary.late+summary.missing||1,onTime=summary.onTime/total*100,late=summary.late/total*100,missing=summary.missing/total*100;return `<th class="class-overview-student-head" title="${escape(student.name)} · ${summary.onTime} đúng hạn · ${summary.late} trễ · ${summary.missing} chưa nộp"><b>${studentProgressDisplayName(student.name)}</b><small>${escape(student.id)}</small><span class="class-overview-student-bar" role="img" aria-label="${summary.onTime} đúng hạn, ${summary.late} nộp trễ, ${summary.missing} chưa nộp"><i class="on-time" style="width:${onTime}%"></i><i class="submitted-late" style="width:${late}%"></i><i class="not-submitted" style="width:${missing}%"></i></span></th>`;}).join('')}</tr></thead><tbody>${groupedRows}</tbody></table></div></section>`;
  };
  classProgressBySession=function(){
    if(state.classProgressMode==='overview')return classProgressWholeClassView(state.params.classId||defaultClassId);
    if(state.classProgressMode==='session')return classProgressTaskTable();
    const classId=state.params.classId||defaultClassId;
    const classStudents=rosterForClass(classId);
    const allTasks=classCurriculumTasks(classId)
      .filter(task=>!task.archived)
      .sort((a,b)=>a.session-b.session||a.title.localeCompare(b.title));
    const commitmentTasks=allTasks.filter(task=>task.commitmentEligible!==false),commitmentUnits=commitmentTaskUnits(commitmentTasks);
    const classRecord=database.classes.find(record=>record.id===classId),currentSession=Math.max(1,Number(classProgressSession(classRecord)||1));
    const typeMeta=[
      {id:'speaking',label:'Video Speaking',className:'speaking'},
      {id:'wt1',label:'Writing Task 1',className:'wt1'},
      {id:'wt2',label:'Writing Task 2',className:'wt2'},
      {id:'rl',label:'Đề Read–Listen',className:'rl'}
    ];
    const taskType=task=>task.type==='speaking'?'speaking':task.type==='wt1'?'wt1':task.type==='wt2'?'wt2':task.type==='rl'?'rl':null;
    const summaryGroups=typeMeta.map(group=>({
      ...group,
      tasks:commitmentUnits.filter(unit=>taskType(unit.tasks[0])===group.id&&Number(unit.tasks[0].session)<=currentSession)
    })).filter(group=>group.tasks.length);
    const countFor=(student,units,status)=>units.reduce((count,unit)=>{
      const taskStatus=commitmentUnitStatusFor(student.id,unit,classId);
      return count+(taskStatus!=='not_applicable'&&(status==='needed'||taskStatus===status)?1:0);
    },0);
    const commitmentSummary=`<section class="commitment-summary-card"><header><div><p class="eyebrow">THEO DÕI CAM KẾT</p><h2>Tổng hợp bài tập đến Buổi ${currentSession||'—'}</h2><p>Chỉ tính các task được đánh dấu tính cam kết và đã xuất hiện trong lộ trình của lớp.</p></div><span>${classStudents.length} học viên</span></header>${summaryGroups.length?`<div class="commitment-summary-scroll"><table class="commitment-summary-table"><thead><tr><th>Loại bài tập</th><th>Trạng thái</th>${classStudents.map(student=>`<th title="${escape(student.name)}"><b>${escape(student.name)}</b><small>${student.id}</small></th>`).join('')}</tr></thead><tbody>${summaryGroups.map(group=>`<tr class="commitment-summary-row--needed"><th rowspan="4" class="commitment-summary-type commitment-summary-type--${group.className}">${group.label}<small>${group.tasks.length} task tới Buổi ${currentSession}</small></th><th class="commitment-summary-status">Cần nộp</th>${classStudents.map(student=>`<td>${countFor(student,group.tasks,'needed')}</td>`).join('')}</tr><tr class="commitment-summary-row--ontime"><th class="commitment-summary-status">Đúng hạn</th>${classStudents.map(student=>`<td>${countFor(student,group.tasks,'submitted')}</td>`).join('')}</tr><tr class="commitment-summary-row--late"><th class="commitment-summary-status">Nộp trễ</th>${classStudents.map(student=>`<td>${countFor(student,group.tasks,'late')}</td>`).join('')}</tr><tr class="commitment-summary-row--missing"><th class="commitment-summary-status">Chưa nộp</th>${classStudents.map(student=>`<td>${countFor(student,group.tasks,'missing')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:`<p class="commitment-summary-empty">Chưa có bài tập tính cam kết nào từ Buổi 1 đến Buổi ${currentSession||'hiện tại'}.</p>`}</section>`;
    return commitmentSummary;
  };
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="select-advisor-progress-student"]');
    if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    state.advisorProgressStudentId=trigger.dataset.studentId;
    render();
  },true);
  document.addEventListener('change',event=>{
    const overviewJump=event.target.closest('[data-action="jump-class-overview-session"]');
    if(overviewJump){const scroller=overviewJump.closest('.class-overview-view')?.querySelector('.class-overview-scroll'),sessions=[...scroller?.querySelectorAll('.class-overview-session[data-session]')||[]].map(cell=>Number(cell.dataset.session)).filter(Number.isFinite),requested=Number(overviewJump.value);if(!Number.isInteger(requested)||!sessions.length)return;const target=sessions.reduce((nearest,session)=>Math.abs(session-requested)<Math.abs(nearest-requested)?session:nearest,sessions[0]);state.classOverviewFocusSession=target;overviewJump.value=String(target);const cell=scroller.querySelector(`.class-overview-session[data-session="${target}"]`);if(cell){const top=cell.getBoundingClientRect().top-scroller.getBoundingClientRect().top+scroller.scrollTop-(scroller.clientHeight-cell.clientHeight)/2;scroller.scrollTo({top:Math.max(0,Math.min(top,scroller.scrollHeight-scroller.clientHeight)),behavior:'smooth'});const status=overviewJump.closest('.class-overview-session-toolbar')?.querySelector('span');if(status)status.textContent=`Buổi ${target} / ${sessions.at(-1)}`;}return;}
    const jump=event.target.closest('[data-action="jump-class-progress-session"]');
    if(jump){const sessions=[...jump.closest('.advisor-progress-detail-body')?.querySelectorAll('[data-session-column]')||[]].map(column=>Number(column.dataset.sessionColumn)).filter(Number.isFinite),requested=Number(jump.value);if(!Number.isInteger(requested)||!sessions.length)return;const target=sessions.reduce((nearest,session)=>Math.abs(session-requested)<Math.abs(nearest-requested)?session:nearest,sessions[0]);state.classProgressFocusSession=target;jump.value=String(target);const scroller=jump.closest('.advisor-progress-detail-body')?.querySelector('.advisor-progress-session-columns'),column=scroller?.querySelector(`[data-session-column="${target}"]`);if(column){const left=column.getBoundingClientRect().left-scroller.getBoundingClientRect().left+scroller.scrollLeft-(scroller.clientWidth-column.clientWidth)/2;scroller.scrollTo({left,behavior:'smooth'});}return;}
    const picker=event.target.closest('[data-action="select-advisor-progress-session"]');
    if(!picker)return;
    state.advisorProgressSession=Number(picker.value)||null;
    render();
  },true);
  const closeClassProgressStatusPopover=()=>document.querySelector('.class-progress-status-popover')?.remove();
  document.addEventListener('keydown',event=>{if(event.key==='Escape')closeClassProgressStatusPopover();},true);
  const showClassProgressStatusPopover=(trigger,task,student,classId)=>{
    closeClassProgressStatusPopover();
    const key=`${student.id}:${classTaskIdFor(classId,task)}`,saved=database.classTaskProgressOverrides?.[key]||{};
    const currentSubmission=submissionStatusFor(student.id,task,classId),currentMark=needsTeacherMarking(task)?markingStatusFor(student.id,task.id,classId):null;
    const selected=(value,active)=>value===active?' is-selected':'';
    const buttonHtml=(label,action,value,active,detail='')=>`<button type="button" class="class-progress-status-option${selected(value,active)}" data-action="${action}" data-value="${value}" aria-pressed="${value===active}"><span>${label}</span>${detail?`<small>${detail}</small>`:''}</button>`;
    const root=document.createElement('div');root.className='class-progress-status-popover';root.dataset.classId=classId;root.dataset.studentId=student.id;root.dataset.taskId=task.id;root.setAttribute('role','dialog');root.setAttribute('aria-label',`Cập nhật ${student.name} · ${task.title}`);
    root.innerHTML=`<header><div><b>${escape(student.name)}</b><small>${escape(task.title)}</small></div><button type="button" class="class-progress-status-close" aria-label="Đóng">×</button></header><section><h3>Tình trạng nộp bài</h3><div class="class-progress-status-options">${buttonHtml('Tự động','set-class-progress-submission-status','auto',saved.submission_status||'auto','Theo dữ liệu bài nộp')}${buttonHtml('Đã nộp đúng hạn','set-class-progress-submission-status','submitted',saved.submission_status||'auto')}${buttonHtml('Đã nộp trễ','set-class-progress-submission-status','late',saved.submission_status||'auto')}${buttonHtml('Chưa nộp','set-class-progress-submission-status','missing',saved.submission_status||'auto')}</div></section>${needsTeacherMarking(task)?`<section><h3>Tình trạng chấm bài</h3><div class="class-progress-status-options">${buttonHtml('Tự động','set-class-progress-marking-status','auto',saved.marking_status||'auto','Theo feedback / link Google Docs')}${buttonHtml('Chưa chấm','set-class-progress-marking-status','pending',saved.marking_status||'auto')}${buttonHtml('Đã chấm','set-class-progress-marking-status','marked',saved.marking_status||'auto')}</div></section>`:''}<footer>${currentSubmission==='not_applicable'?'Task này được đánh dấu theo lộ trình học viên.':'Chọn trạng thái để cập nhật thống kê lớp.'}${currentMark===false&&needsTeacherMarking(task)?'':' '}</footer>`;
    document.body.append(root);
    const rect=trigger.getBoundingClientRect(),width=Math.min(320,window.innerWidth-24),height=Math.min(root.offsetHeight,window.innerHeight-24);
    root.style.width=`${width}px`;root.style.left=`${Math.max(12,Math.min(rect.left,window.innerWidth-width-12))}px`;root.style.top=`${Math.max(12,Math.min(rect.bottom+8,window.innerHeight-height-12))}px`;
  };
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action="open-class-progress-status"]');
    if(trigger){
      event.preventDefault();event.stopImmediatePropagation();
      const classId=trigger.dataset.classId||defaultClassId,studentId=trigger.dataset.studentId;
      const task=classCurriculumTasks(classId).find(item=>item.id===trigger.dataset.id)||taskById(trigger.dataset.id),student=rosterForClass(classId).find(item=>item.id===studentId);
      if(task&&student)showClassProgressStatusPopover(trigger,task,student,classId);
      return;
    }
    const popover=event.target.closest('.class-progress-status-popover');
    if(!popover){closeClassProgressStatusPopover();return;}
    if(event.target.closest('.class-progress-status-close')){closeClassProgressStatusPopover();return;}
    const option=event.target.closest('[data-action="set-class-progress-submission-status"],[data-action="set-class-progress-marking-status"]');
    if(!option)return;
    event.preventDefault();event.stopImmediatePropagation();
    const classId=popover.dataset.classId,studentId=popover.dataset.studentId,taskId=popover.dataset.taskId;
    const task=classCurriculumTasks(classId).find(item=>item.id===taskId)||taskById(taskId),saved={...(database.classTaskProgressOverrides?.[`${studentId}:${task?classTaskIdFor(classId,task):taskId}`]||{})};
    if(!task)return;
    if(option.dataset.action==='set-class-progress-submission-status')saved.submission_status=option.dataset.value==='auto'?null:option.dataset.value;
    else saved.marking_status=option.dataset.value==='auto'?null:option.dataset.value;
    if(!authBridge?.saveClassTaskProgressOverride){notify('Chức năng lưu trạng thái chưa khả dụng.');return;}
    option.disabled=true;
    try{
      const record=await authBridge.saveClassTaskProgressOverride({classTaskId:classTaskIdFor(classId,task),studentId,submissionStatus:saved.submission_status||null,markingStatus:saved.marking_status||null});
      database.classTaskProgressOverrides ||= {};database.classTaskProgressOverrides[`${studentId}:${record.class_task_id}`]=record;
      const scroller=document.querySelector('.class-overview-scroll'),scrollTop=scroller?.scrollTop||0,scrollLeft=scroller?.scrollLeft||0;
      closeClassProgressStatusPopover();render();
      requestAnimationFrame(()=>{const next=document.querySelector('.class-overview-scroll');if(next){next.scrollTop=scrollTop;next.scrollLeft=scrollLeft;}});
      notify('Đã cập nhật tình trạng bài tập.');
    }catch(error){option.disabled=false;notify(error.message||'Không thể cập nhật tình trạng bài tập.');}
  },true);
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="open-progress-submission"]');
    if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    const classId=trigger.dataset.classId||defaultClassId,studentId=trigger.dataset.studentId;
    const task=classCurriculumTasks(classId).find(item=>item.id===trigger.dataset.id)||taskById(trigger.dataset.id),student=rosterForClass(classId).find(item=>item.id===studentId);
    if(!task||!student)return;
    const status=submissionStatusFor(studentId,task,classId),submission=database.submissions?.[studentId]||{},key=classTaskIdFor(classId,task),latest=(submission.versions?.[key]||submission.versions?.[task.id]||[]).at(-1),text=latest?.text||submission.documents?.[key]||submission.documents?.[task.id]||submission.drafts?.[key]||submission.drafts?.[task.id]||'',link=submission.folderLinks?.[key]||submission.folderLinks?.[task.id]||submission.videos?.[key]||submission.videos?.[task.id]||'';
    const statusLabel={submitted:'Đã nộp đúng hạn',late:'Đã nộp muộn',missing:'Chưa nộp',not_applicable:'Không áp dụng'}[status]||status;
    const submitted=['submitted','late'].includes(status);
    const content=submitted?(text?`<div class="progress-submission-content">${escape(String(text)).replace(/\n/g,'<br>')}</div>`:link?`<a class="btn outline" href="${escape(link)}" target="_blank" rel="noopener">Mở bài nộp / tài liệu</a>`:'<p class="muted">Học viên đã được ghi nhận nộp bài, nhưng không có nội dung trực tiếp để xem trên IPU.</p>'):`<p class="muted">${status==='not_applicable'?'Task này không áp dụng cho học viên theo lộ trình hiện tại.':'Học viên chưa có bài nộp cho task này.'}</p>`;
    modal(`<section class="progress-submission-modal"><p class="eyebrow">BUỔI ${task.session} / ${escape(student.id)}</p><h2>${escape(task.title)}</h2><p><b>${escape(student.name)}</b> · ${escape(statusLabel)}</p>${content}<div class="modal-actions">${button('Đóng','close-modal','outline')}</div></section>`);
  },true);
  // A curriculum-level switch is faster than repeating the per-task switch
  // across dozens of sessions.  Individual task switches remain available as
  // the exception mechanism.
  academicModule?.installCurriculumEditor(sharedScope);
  // The learner dashboard must always be scoped to the authenticated student.
  // Older prototype screens were intentionally rich for review, but a real
  // learner with no work yet must never inherit Minh Anh's greeting, progress
  // or feedback from that preview data.
  const liveStudentDisplayName = studentId => {
    const student=database.students?.[studentId];
    return student?.full_name || student?.name || state.accountName || studentId || 'học viên';
  };
  const studentProgressSummary = (studentId,classId,type) => {
    const list=classId ? classCurriculumTasks(classId).filter(task=>task.type===type && !task.archived && task.commitmentEligible!==false && (!task.pathwayOnly||enrollmentCategory(studentId,classId)==='learning_path')) : [];
    const units=commitmentTaskUnits(list),completed=units.filter(unit=>commitmentUnitStatusFor(studentId,unit,classId)==='submitted').length;
    return { total:units.length, completed, percent:units.length?Math.round(completed/units.length*100):0 };
  };
  welcome = function(){
    const studentId=currentStudentId(),classId=currentStudentClassId(),name=liveStudentDisplayName(studentId);
    const hasClass=Boolean(classId);
    const today=notebookDayKey(),scheduledDates=hasClass?sessionDates(classId):[];
    const lastHeldSession=scheduledDates.reduce((latest,sessionDate,index)=>notebookDateFormatter.format(sessionDate)<today?index+1:latest,0);
    const commit=hasClass?bannerCommitmentFor(studentId,classId):null;
    const focus=hasClass
      ? [['speaking','Speaking',bannerFocusFor(studentId,classId,'speaking')],['wt1','Writing Task 1',bannerFocusFor(studentId,classId,'wt1')],['wt2','Writing Task 2',bannerFocusFor(studentId,classId,'wt2')]]
      : [];
    const commitmentMessage=!hasClass
      ? 'Tài khoản của bạn đã sẵn sàng. Trung tâm sẽ cập nhật lớp và bài tập cho bạn tại đây.'
      : commit.cancelled
        ? 'Cam kết học tập hiện đã tạm dừng. Nhưng hành trình của bạn không dừng lại — IPU và thầy cô vẫn luôn ở đây để cùng bạn chinh phục aim.'
        : commit.risk
          ? `Bạn đang thiếu ${commit.missing} bài đạt điều kiện. Còn ${commit.remaining} bài trước khi cam kết bị huỷ — mình cùng hoàn thành bài gần nhất nhé.`
          : 'Bạn đang giữ nhịp học tốt. Hãy tiếp tục hoàn thành các bài thuộc cam kết đúng hạn nhé.';
    const tone=!hasClass?'safe':commit.cancelled?'cancelled':commit.risk?'risk':'safe';
    const studyProgress=hasClass
      ? lastHeldSession
        ? `<button type="button" class="welcome-study-progress" data-action="open-held-notebook-session" data-session="${lastHeldSession}" aria-label="Mở Sổ tay học tập tại Buổi ${lastHeldSession}"><small>HÔM NAY ĐANG LÀ</small><span class="welcome-study-progress__main"><strong>Buổi ${lastHeldSession}</strong><span>Đi tới buổi <i aria-hidden="true">→</i></span></span></button>`
        : '<div class="welcome-study-progress is-empty"><small>HÔM NAY ĐANG LÀ</small><strong>Chưa có buổi đã học</strong></div>'
      : '';
    const learningCards=hasClass
      ? `<div class="welcome-hero-bottom"><div class="welcome-hero-skills"><p class="focus-intro">Bạn cần lưu ý các tiêu chí này cho từng kỹ năng nhé.</p><div class="skill-focus">${focus.map(([type,label,criteria])=>`<article class="focus-card ${type}">${badge(type)}<div class="focus-criteria">${criteria.map(item=>`<span>${escape(item)}</span>`).join('')}</div></article>`).join('')}</div></div><div class="commitment-banner ${tone}"><b>${commit.cancelled?'Hành trình vẫn tiếp tục':'Cam kết học tập'}</b><span>${escape(commitmentMessage)}</span></div></div>`
      : `<div class="commitment-banner ${tone}"><b>Sẵn sàng bắt đầu</b><span>${escape(commitmentMessage)}</span></div>`;
    return `<section class="welcome welcome-journey"><div class="welcome-copy"><div class="welcome-heading-row"><div class="welcome-title"><p>Chào mừng trở lại lớp</p><h1>${escape(name)}</h1></div>${studyProgress}</div><p class="pep-talk">“${dailyPepTalk()}”</p>${learningCards}</div><div class="scene journey-scene" aria-hidden="true"></div></section>`;
  };
  const feedbackPreviewText = feedback => {
    const firstComment=(feedback?.comments||[])[0]||{};
    const source=firstComment.comment_text||firstComment.text||'';
    if(source){
      const fragment=document.createElement('div');
      fragment.innerHTML=String(source);
      const text=(fragment.textContent||'').replace(/\s+/g,' ').trim();
      if(text)return text.length>180?`${text.slice(0,177).trim()}…`:text;
    }
    return feedback?.versionNumber
      ? `Giáo viên đã xuất feedback cho Version ${feedback.versionNumber}.`
      : 'Giáo viên đã xuất feedback mới cho bài này.';
  };
  dashboard = function(){
    const studentId=currentStudentId(),classId=currentStudentClassId();
    const classTasks=classId?classCurriculumTasks(classId).filter(task=>!task.archived):[];
    const summaries=[['speaking','Speaking'],['wt1','Writing Task 1'],['wt2','Writing Task 2']].map(([type,label])=>{
      const summary=studentProgressSummary(studentId,classId,type),tasks=classId?classCurriculumTasks(classId).filter(task=>task.type===type&&!task.archived&&task.commitmentEligible!==false&&(!task.pathwayOnly||enrollmentCategory(studentId,classId)==='learning_path')):[];
      const sessions=[...new Set(tasks.map(task=>Number(task.session)).filter(session=>Number.isInteger(session)&&session>0))].sort((a,b)=>a-b).map(session=>{
        const sessionTasks=tasks.filter(task=>Number(task.session)===session),units=commitmentTaskUnits(sessionTasks),done=units.filter(unit=>commitmentUnitStatusFor(studentId,unit,classId)==='submitted').length,late=units.filter(unit=>commitmentUnitStatusFor(studentId,unit,classId)==='late').length;
        const tone=done===units.length&&units.length?'done':done?'started':late?'late':'todo';
        return {session,done,late,total:units.length,tone};
      });
      return {type,label,...summary,sessions};
    });
    const urgent=classTasks.find(task=>!['submitted','late','not_applicable'].includes(submissionStatusFor(studentId,task,classId)));
    const dashboardFeedbackTasks=[...classTasks,...(database.studentExtraTasks||[]).filter(task=>task.classId===classId&&task.ownerStudentId===studentId)];
    const latestFeedback=dashboardFeedbackTasks.map(task=>({task,feedback:feedbackFor(studentId,task,classId),marked:markingStatusFor(studentId,task,classId,{anyVersion:true})})).filter(item=>item.marked&&item.feedback).sort((a,b)=>String(b.marked.publishedAt||b.feedback.publishedAt||'').localeCompare(String(a.marked.publishedAt||a.feedback.publishedAt||'')))[0];
    const progressCards=`<section class="dashboard-progress-section"><h2>Tiến độ của bạn</h2><p class="dashboard-progress-note">Tiến độ dựa trên loại task Team Aca cấu hình theo dõi; một số dạng bài có điều kiện tính riêng.</p><div class="three">${summaries.map(item=>`<article class="progress-card progress-card--sessions"><aside class="progress-card__summary">${badge(item.type)}<small>SỐ BÀI ĐÚNG HẠN</small><strong><span>${item.completed}</span><i>/ ${item.total} bài</i></strong></aside><span class="progress-card__divider" aria-hidden="true"></span><nav class="progress-card__sessions" aria-label="Chọn buổi ${escape(item.label)}">${item.sessions.length?item.sessions.map(session=>`<button type="button" class="dashboard-session-button is-${session.tone}" data-action="open-dashboard-notebook-session" data-session="${session.session}" title="Buổi ${session.session}: ${session.done}/${session.total} bài nộp đúng hạn${session.late?`, ${session.late} bài nộp muộn`:''}" aria-label="Mở Sổ tay bài tập tại Buổi ${session.session}, đã nộp đúng hạn ${session.done} trên ${session.total} bài${session.late?`, ${session.late} bài nộp muộn`:''}">B${session.session}</button>`).join(''):'<span class="dashboard-session-empty">Chưa có buổi có bài</span>'}</nav></article>`).join('')}</div></section>`;
    const actionCards=!classId
      ? `<section class="card empty-live-dashboard"><h2>Chưa có lớp học</h2><p>Hồ sơ của bạn chưa được xếp vào lớp nào. Khi Tư vấn phân lớp, giáo án và bài tập sẽ tự hiển thị tại đây.</p></section>`
      : `<div class="two"><article class="card priority"><span class="eyebrow">VIỆC TIẾP THEO</span>${urgent?`${badge(urgent.type)}<h3>${escape(urgent.title)}</h3><p>Hạn nộp: <b>${escape(date(dueFor(urgent,classId)))}</b></p>${button(submissionModeFor(urgent)==='rl_score'?'Nhập điểm Read–Lis':urgent.type==='quizlet'?'Mở Quizlet':'Mở bài','open-task','primary',`data-id="${urgent.id}"`)}`:'<h3>Bạn đã hoàn thành tất cả bài tập hiện có.</h3><p>Hãy chờ bài tập tiếp theo từ Giáo viên.</p>'}</article><article class="card feedback"><span class="eyebrow">FEEDBACK MỚI NHẤT</span>${latestFeedback?`<h3>${escape(latestFeedback.task.title)}</h3><p><span class="chip">${latestFeedback.task.source==='student_extra'?'Bài bạn tự nộp':'Bài theo giáo án'}</span></p><p>${escape(feedbackPreviewText(latestFeedback.feedback))}</p>${button('Xem feedback','open-version-feedback','outline',`data-id="${latestFeedback.task.id}" data-class-id="${classId}" data-student-id="${studentId}" data-version-id="${latestFeedback.feedback.versionId||submissionVersionsFor(studentId,latestFeedback.task,classId)[0]?.id||''}"`)}`:'<h3>Chưa có feedback</h3><p>Feedback sẽ xuất hiện ở đây sau khi Giáo viên chấm bài đã nộp, bao gồm cả bài tự nộp.</p>'}</article></div>`;
    return `${welcome()}${progressCards}${actionCards}`;
  };
  // Academic curriculum management uses the same stable two-pane interaction
  // as the learner's Course screen: choose one session on the left, then work
  // with that session's tasks on the right. This avoids a 42-session grid
  // expanding in several places at once while retaining every Aca action.
  academicModule?.installCurriculumTable(sharedScope);
  // Revision lifecycle controls. A revision belongs to one stable curriculum
  // ID; classes hold a pointer to the exact revision they received. Therefore
  // archived revisions are retained for history while unused revisions can be
  // permanently removed without risking a student's past work.
  const revisionLabelForClass = record => {
    const revision = (database.curriculumRevisions || []).find(item => item.id === record?.revisionId);
    return revision?.label || database.curricula?.[record?.curriculumId]?.version || 'Chưa có Version';
  };
  const curriculumAssignmentSummary = record => {
    const curriculum = database.curricula?.[record?.curriculumId];
    return `<div class="class-curriculum-summary"><span>Giáo án</span><b>${escape(curriculum?.name || record?.curriculumId || 'Chưa chọn')}</b><small>${escape(record?.curriculumId || '—')} · ${escape(revisionLabelForClass(record))}</small></div>`;
  };
  const refreshLiveDomain = async () => {
    if (!state.authenticated || !authBridge?.enabled) return;
    hydrateLiveDomain(await authBridge.getDomainSnapshot());
  };
  academicModule?.installCurriculumReload(sharedScope);
  academicModule?.installRevisionManagerAndJump(sharedScope);
  // One shared class-curriculum reader.  Every role reads the exact curriculum
  // revision assigned to the class; permissions only change the actions shown
  // beside each task.  This deliberately mirrors the learner's two-column
  // Course experience so a session never reflows the whole page.
  const classCurriculumKindLabel = task => taskKinds?.[task.taskKind || task.type]?.label
    || ({speaking:'Quay video Speaking',wt1:'Writing Task 1',wt2:'Writing Task 2',quizlet:'Học từ vựng Quizlet',rl:'Luyện Reading – Listening',writing:'Bài viết'}[task.type])
    || 'Bài tập';
  const classCurriculumViewer = () => {
    const classId=state.params.classId||defaultClassId;
    const record=database.classes.find(item=>item.id===classId);
    const curriculum=database.curricula[record?.curriculumId];
    const sessionTotal=record?.sessionCount||curriculum?.sessions||42;
    const allTasks=classCurriculumTasks(classId).filter(task=>!task.pathwayOnly);
    const selectedSession=Number(state.classCurriculumSelectedSession)||1;
    const selectedTasks=allTasks.filter(task=>Number(task.session)===selectedSession);
    const canEdit=state.role==='teacher';
    const canChangeAssignment=state.role==='academic';
    const resource=canEdit?classResourceFolderFromLibrary(classId,true):'';
    const sessions=Array.from({length:sessionTotal},(_,index)=>index+1);
    const picker=sessions.map(session=>{
      const list=allTasks.filter(task=>Number(task.session)===session);
      return `<button class="class-curriculum-session ${selectedSession===session?'active':''}" data-action="select-class-curriculum-session" data-session="${session}"><span><b>Buổi ${session}</b><small>${escape(sessionName(session))}</small></span><em>${list.length}</em></button>`;
    }).join('');
    const taskRows=selectedTasks.length?selectedTasks.map(task=>{
      const isTeacherExtra=task.source==='teacher_extra';
      const actions=canEdit?`<div class="class-curriculum-task-actions">${button('Chỉnh sửa','edit-class-curriculum-task','outline',`data-id="${task.id}" data-class-id="${classId}"`)}${isTeacherExtra?button('<i class=ic-trash></i>','delete-class-curriculum-task','outline icon-button danger-action',`data-id="${task.id}" data-class-id="${classId}" title="Xóa task" aria-label="Xóa task"`):''}</div>`:'';
      return `<article class="class-curriculum-task-row"><div class="class-curriculum-task-copy"><span>${escape(classCurriculumKindLabel(task))}${isTeacherExtra?' · GV giao riêng':''}</span><b>${escape(task.title)}</b><small>${escape(task.instructions||task.resource?.label||task.video||'Chưa có mô tả chi tiết')}</small></div>${actions}</article>`;
    }).join(''):'<div class="class-curriculum-empty"><b>Buổi này chưa có task</b><p>Chưa có nội dung được giao cho lớp ở Buổi này.</p></div>';
    const action=canEdit?button('+ Thêm task','open-configured-class-task','primary',`data-session="${selectedSession}" data-class-id="${classId}"`):canChangeAssignment?button('Đổi giáo án / revision','open-class-curriculum-assignment','outline',`data-class-id="${classId}"`):'';
    const roleLabel=state.role==='teacher'?'GIÁO VIÊN':state.role==='academic'?'TEAM HỌC THUẬT':'TƯ VẤN VIÊN';
    const className=escape(record?.name||classId);
    const assignment=state.role==='academic'
      ? `<div class="class-curriculum-inline-assignment"><span>Giáo án</span><b>${escape(curriculum?.name||record?.curriculumId||'Chưa chọn')}</b><small>${escape(record?.curriculumId||'—')} · ${escape(revisionLabelForClass(record||{}))}</small></div>`
      : curriculumAssignmentSummary(record||{});
    const title=state.role==='academic'
      ? `<div class="class-curriculum-title-row"><h1>${className}</h1>${assignment}</div>`
      : `<h1>${className}</h1>${assignment}`;
    return `<section class="class-curriculum-viewer"><div class="class-curriculum-viewer-heading"><div><p class="eyebrow">${roleLabel} / GIÁO ÁN LỚP</p>${title}</div>${resource}</div><div class="class-curriculum-browser"><aside class="class-curriculum-sidebar"><div class="class-curriculum-sidebar-title"><b>Buổi học</b><small>${sessionTotal} Buổi · Chọn Buổi để xem giáo án lớp</small><div class="session-jump-control"><label><span>Đi tới buổi</span><input type="number" min="1" inputmode="numeric" placeholder="VD: 25" data-class-curriculum-jump aria-label="Đi tới Buổi"></label><button type="button" class="plain" data-action="jump-to-class-curriculum-session" aria-label="Đi tới Buổi">→</button></div></div><div class="class-curriculum-picker">${picker}</div></aside><section class="class-curriculum-detail"><header><div><p class="eyebrow">BUỔI ${selectedSession}</p><h2>${escape(sessionName(selectedSession))}</h2><span>${selectedTasks.length} task trong Buổi này</span></div>${action}</header><div class="class-curriculum-task-list">${taskRows}</div></section></div></section>`;
  };
  teacherClassCurriculum = classCurriculumViewer;
  // Advisor sees the same curriculum browser, but never receives edit or
  // revision-assignment controls.  Add the entrance directly from class cards.
  const advisorClassesWithClassCurriculumViewer = advisorClasses;
  advisorClasses = function(){
    return advisorClassesWithClassCurriculumViewer().replace(/(<article class="card" data-class="[\s\S]*?<h2>)([^<]+)(<\/h2>[\s\S]*?<div class="card-actions">)([\s\S]*?)(<\/div><\/article>)/g,(match,start,name,actionsStart,actions,end)=>{
      const record=database.classes.find(item=>item.name===name);
      if(!record)return match;
      return `${start}${name}${actionsStart}${actions}${button('Giáo án lớp','open-class-curriculum','outline',`data-class-id="${record.id}"`)}${end}`;
    });
  };
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="select-class-curriculum-session"]');
    if(!trigger||state.route!=='teacher-class-curriculum')return;
    event.preventDefault();event.stopImmediatePropagation();
    const picker=trigger.closest('.class-curriculum-browser')?.querySelector('.class-curriculum-picker');
    state.classCurriculumPickerScroll=picker?.scrollTop||0;
    state.classCurriculumSelectedSession=Number(trigger.dataset.session);
    render();
    requestAnimationFrame(()=>{const next=document.querySelector('.class-curriculum-picker');if(next)next.scrollTop=state.classCurriculumPickerScroll||0;});
  },true);
  const jumpToClassCurriculumSession=input=>{
    const session=Number(input?.value),browser=input?.closest('.class-curriculum-browser'),picker=browser?.querySelector('.class-curriculum-picker');
    const target=[...(picker?.querySelectorAll('[data-action="select-class-curriculum-session"]')||[])].find(button=>Number(button.dataset.session)===session);
    if(!Number.isInteger(session)||session<1){notify('Nhập số Buổi hợp lệ.');return;}
    if(!target){notify(`Buổi ${session} không có trong giáo án lớp này.`);return;}
    state.classCurriculumSelectedSession=session;
    render();
    requestAnimationFrame(()=>{
      const next=[...document.querySelectorAll('.class-curriculum-picker [data-action="select-class-curriculum-session"]')].find(button=>Number(button.dataset.session)===session);
      next?.scrollIntoView({block:'center',behavior:'smooth'});
      next?.focus({preventScroll:true});
    });
  };
  document.addEventListener('keydown',event=>{
    const input=event.target.closest?.('[data-class-curriculum-jump]');
    if(!input||event.key!=='Enter')return;
    event.preventDefault();jumpToClassCurriculumSession(input);
  },true);
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="jump-to-class-curriculum-session"]');
    if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    jumpToClassCurriculumSession(trigger.closest('.class-curriculum-sidebar')?.querySelector('[data-class-curriculum-jump]'));
  },true);
  // CRM notes live beside the learner name.  History is stored in the existing
  // CRM notes field as structured JSON, retaining older plain-text notes.
  advisorModule?.installCrmNotesAndTasks(sharedScope);
  // A feedback is tied to an immutable submission version.  This small layer
  // keeps the picker, marking screen and learner view on the same exact row.
  const submissionVersionsFor = (studentId, task, classId=defaultClassId) => {
    if(!task) return [];
    const record=database.submissions?.[studentId]||{};
    const key=classTaskIdFor(classId,task);
    return (record.versions?.[key]||record.versions?.[task.id]||[]).slice().sort((a,b)=>Number(b.version)-Number(a.version));
  };
  const feedbackForVersion = (studentId,task,classId,versionId) => database.feedbackByVersion?.[`${submissionKeyFor(studentId,classId,task)}:${versionId}`]||null;
  teacherModule?.installFeedbackDraftLookup(sharedScope);
  const versionDate = value => value ? new Date(value).toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}) : 'Chưa có thời điểm nộp';
  teacherModule?.installMarkingVersionPicker(sharedScope);
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action="request-delete-submission-version"],[data-action="confirm-delete-submission-version"]');
    if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(trigger.dataset.action==='request-delete-submission-version'){
      const studentName=trigger.dataset.studentName||(trigger.dataset.ownerRole==='student'?(database.students?.[currentStudentId()]?.name||currentStudentId()):'Không xác định');
      modal(`<section class="delete-submission-version-confirm"><p class="eyebrow">XÓA BÀI ĐÃ NỘP</p><h2>Xóa Version ${escape(trigger.dataset.versionNumber)}?</h2><p class="delete-submission-version-student"><b>Học viên:</b> ${escape(studentName)}</p><p>Bạn có chắc muốn xóa Version ${escape(trigger.dataset.versionNumber)} của bài <b>${escape(trigger.dataset.taskTitle)}</b>? Thao tác này không thể hoàn tác.</p><div class="modal-actions"><button class="btn outline" data-action="close-modal">Quay lại</button>${holdConfirmButton('Xác nhận xóa','confirm-delete-submission-version',`data-version-id="${escape(trigger.dataset.versionId)}" data-owner-role="${escape(trigger.dataset.ownerRole)}"`)}</div></section>`);
      return;
    }
    if(!authBridge?.deleteSubmissionVersion){notify('Chức năng xóa Version chưa khả dụng.');return;}
    trigger.disabled=true;
    try{
      await authBridge.deleteSubmissionVersion({versionId:trigger.dataset.versionId});
      hydrateLiveDomain(await authBridge.getDomainSnapshot());
      document.querySelector('#modal-root').innerHTML='';
      render();
      notify('Đã xóa Version bài nộp.');
    }catch(error){
      notify(error.message||'Không thể xóa Version bài nộp.');
      trigger.disabled=false;
    }
  },true);
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="grade-submission-version"],[data-action="open-version-feedback"]');if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(trigger.dataset.action==='grade-submission-version'){
      window.ipuCommitFeedbackDraft?.();
      document.querySelector('#modal-root').innerHTML='';
      if(state.route==='teacher-marking'){
        state.params={...state.params,id:trigger.dataset.id,studentId:trigger.dataset.studentId,classId:trigger.dataset.classId,submissionVersionId:trigger.dataset.versionId};
        state.inlineTeacherMarking={taskId:trigger.dataset.id,studentId:trigger.dataset.studentId,classId:trigger.dataset.classId,versionId:trigger.dataset.versionId};
        refreshTeacherMarkingBrowser();
      }else go('marking',{id:trigger.dataset.id,studentId:trigger.dataset.studentId,classId:trigger.dataset.classId,submissionVersionId:trigger.dataset.versionId});
    }else go('feedback-view',{id:trigger.dataset.id,studentId:trigger.dataset.studentId,classId:trigger.dataset.classId,submissionVersionId:trigger.dataset.versionId});
  },true);
  teacherModule?.installVersionMarkingAndDrafts(sharedScope);
  const feedbackReadonlyViewWithVersions = feedbackReadonlyView;
  const annotateFeedbackComments = (reviewedDocument, feedbackComments, idPrefix) => {
    const anchors=[...reviewedDocument.querySelectorAll('.comment-anchor,[data-comment-id]')];
    let noteNumber=0;
    feedbackComments.forEach((item,index)=>{
      const selectedTexts=feedbackSelectedTexts(item.selectedTexts||item.selected_text||item.selectedText),anchorId=item.anchorId||item.anchor_id;
      const linked=anchorId?anchors.filter(node=>node.dataset.commentId===anchorId):feedbackAnchorsForTexts(anchors,selectedTexts);
      const matched=linked.length?linked:(anchors[index]?[anchors[index]]:[]);
      if(!matched.length)return;
      item._anchorId=`${idPrefix}${item.id||index}`;
      item._noteNumber=++noteNumber;
      matched.forEach(anchor=>{
        anchor.dataset.commentId=item._anchorId;
        const color=item.highlight_color||item.highlightColor||'#fff3a8';anchor.dataset.highlightColor=color;anchor.style.backgroundColor=color;anchor.style.setProperty('--pdf-comment-color',color);
        anchor.dataset.feedbackCommentNumber=String(item._noteNumber);anchor.classList.add('comment-anchor');
        const adjacentMarker=anchor.nextElementSibling;
        if(!adjacentMarker?.matches(`.feedback-comment-marker[data-feedback-comment-number="${item._noteNumber}"]`)){
          const marker=reviewedDocument.ownerDocument.createElement('sup');marker.className='feedback-comment-marker';marker.dataset.feedbackCommentNumber=String(item._noteNumber);marker.setAttribute('aria-label',`Comment ${item._noteNumber}`);marker.textContent=String(item._noteNumber);anchor.after(marker);
        }
      });
    });
  };
  const feedbackTeacherNameForClass = classId => {
    const classRecord=database.classes.find(item=>item.id===classId);
    const teacherName=String(classRecord?.teacherName||'').trim();
    return teacherName&&!/chưa phân công/i.test(teacherName)?teacherName:'Giáo viên đứng lớp';
  };
  feedbackReadonlyView = function(task){
    const studentId=state.params.studentId||currentStudentId(),classId=state.params.classId||currentStudentClassId();
    const feedbackTeacherName=feedbackTeacherNameForClass(classId);
    // Older result links did not include a submissionVersionId.  Resolve the
    // newest submitted version here instead of falling back to the legacy
    // renderer (which treated rich feedback as plain text and made a fake PDF).
    const versions=submissionVersionsFor(studentId,task,classId);
    const versionId=state.params.submissionVersionId||versions[0]?.id;
    const version=versionId&&versions.find(item=>item.id===versionId);
    const feedback=version&&feedbackForVersion(studentId,task,classId,version.id);
    if(!version||!feedback)return feedbackReadonlyViewWithVersions(task);
    const student=database.students?.[studentId]||{full_name:'Học viên'};
    const original=version.text||'<p>Bài nộp không có nội dung văn bản.</p>';
    // editedHtml is trusted teacher-authored rich text already shown in the
    // marking workspace. Render that same document read-only for the learner;
    // escaping it here made tags such as <mark> and <font> appear as text.
    let reviewed=feedback.editedHtml||feedback.comment||original;
    const feedbackComments=feedback.comments||[];
    // Reconnect each stored comment with its mark in the reviewed document.
    // Older comments did not persist the original anchor id, so their order
    // is used as a safe fallback.
    const reviewedDocument=document.createElement('div');
    reviewedDocument.innerHTML=reviewed;
    annotateFeedbackComments(reviewedDocument,feedbackComments,'feedback-comment-');
    reviewed=reviewedDocument.innerHTML;
    const commentText=value=>{const holder=document.createElement('div');holder.innerHTML=String(value||'');return (holder.innerText||holder.textContent||'').trim();};
    const comments=feedbackComments.map(item=>`<article${item._anchorId?` data-comment-id="${escape(item._anchorId)}"`:''} data-highlight-color="${escape(item.highlight_color||item.highlightColor||'#fff3a8')}">${item._noteNumber?`<span class="feedback-comment-number" aria-label="Comment ${item._noteNumber}">${item._noteNumber}</span>`:''}<b>${escape(item.author_name||feedbackTeacherName)}</b><p>${escape(commentText(item.comment_text||item.text)).replace(/\n/g,'<br>')}</p></article>`).join('')||'<p class="muted">Giáo viên đã chỉnh trực tiếp trên bài ở giữa.</p>';
    const taskImage=task.promptImage?`<section class="feedback-task-prompt"><b>Đề bài</b><button class="feedback-task-prompt-image" data-action="zoom-prompt" aria-label="Phóng to ảnh đề"><img src="${escape(task.promptImage)}" alt="Ảnh đề ${escape(task.title)}"></button></section>`:'';
    return `<header class="feedback-readonly-heading"><div><p class="eyebrow">KẾT QUẢ & FEEDBACK</p><h1>${escape(task.title)}</h1><p><b>Version ${version.version}</b> · Nộp ${escape(versionDate(version.submittedAt))}</p></div>${button('↓ Xuất feedback PDF','export-feedback-pdf','primary',`data-id="${task.id}" data-class-id="${classId}" data-student-id="${studentId}" data-version-id="${version.id}"`)}</header><div class="marking-grid feedback-readonly"><aside class="mark-context feedback-readonly-context"><span class="chip">Version ${version.version}</span><h3>${escape(student.full_name||student.name||studentId)}</h3>${taskImage}<p>Feedback dành riêng cho bản nộp này.</p><hr><b>Tiêu chí cần tập trung</b><div class="criteria readonly-criteria">${(feedback.criteria||[]).map(item=>`<span>${escape(item)}</span>`).join('')}</div></aside><section class="teacher-editor readonly-editor"><p class="feedback-readonly-label">Bản Giáo viên đã chỉnh · Version ${version.version}</p><article id="teacher-essay" class="readonly-essay">${reviewed}</article></section><aside class="comments readonly-comments"><h3>Feedback giáo viên</h3>${comments}</aside></div>`;
  };
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="export-feedback-pdf"]');
    if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    const task=taskById(trigger.dataset.id),studentId=trigger.dataset.studentId||currentStudentId(),classId=trigger.dataset.classId||currentStudentClassId(),versionId=trigger.dataset.versionId,feedbackTeacherName=feedbackTeacherNameForClass(classId);
    const version=task&&submissionVersionsFor(studentId,task,classId).find(item=>item.id===versionId),feedback=version&&feedbackForVersion(studentId,task,classId,version.id);
    if(!task||!version||!feedback){notify('Không tìm thấy feedback cần xuất.');return;}
    const student=database.students?.[studentId]||{full_name:'Học viên'};
    const printWindow=window.open('','_blank');
    if(!printWindow){notify('Trình duyệt đang chặn cửa sổ xuất PDF. Hãy cho phép popup và thử lại.');return;}
    const reviewedDocument=document.createElement('div');reviewedDocument.innerHTML=feedback.editedHtml||feedback.comment||version.text||'';
    const hasRubricTable=Boolean(reviewedDocument.querySelector('.ipu-wt2-rubric-table'));
    const feedbackComments=feedback.comments||[];
    // Preserve comment anchors and inline note numbers in the exported PDF,
    // but do not draw connector lines across the learner's writing.
    annotateFeedbackComments(reviewedDocument,feedbackComments,'pdf-feedback-comment-');
    reviewedDocument.querySelectorAll('.comment-anchor').forEach(anchor=>anchor.classList.add('pdf-comment-anchor'));
    reviewedDocument.querySelectorAll('.feedback-comment-marker').forEach(marker=>marker.classList.add('pdf-feedback-comment-marker'));
    const prompt=task.promptImage?`<img class="prompt-image" src="${escape(task.promptImage)}" alt="Ảnh đề ${escape(task.title)}">`:'';
    const commentText=value=>{const holder=document.createElement('div');holder.innerHTML=String(value||'');return (holder.innerText||holder.textContent||'').trim();};
    const commentList=feedbackComments.map(item=>`<article class="comment"${item._anchorId?` data-comment-id="${escape(item._anchorId)}"`:''}>${item._noteNumber?`<span class="comment-number">${item._noteNumber}</span>`:''}<b>${escape(item.author_name||feedbackTeacherName)}</b><p>${escape(commentText(item.comment_text||item.text)).replace(/\n/g,'<br>')}</p></article>`).join('')||'<p class="muted">Giáo viên đã chỉnh trực tiếp trên bài.</p>';
    const className=database.classes.find(item=>item.id===classId)?.name||classId;
    const publishedAt=feedback.publishedAt||markingStatusFor(studentId,task,classId,{anyVersion:true})?.publishedAt||'';
    const exportedAt=new Date().toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
    const logoUrl='data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(IPU_LOGO_SVG);
    printWindow.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>IPU Feedback · ${escape(task.title)} · Version ${version.version}</title><style>@page{size:A4 portrait;margin:14mm 12mm 18mm}*{box-sizing:border-box}body{margin:0;color:#182b49;font:10.5pt/1.58 Arial,sans-serif}.pdf-block{border:1px solid #d6e3ee;border-radius:10px;background:#fff;break-inside:avoid}.document-head{display:grid;grid-template-columns:96px 1fr;gap:16px;align-items:center;padding:15px 17px;margin-bottom:12px;border-top:3px solid #ff4b0b}.logo{display:block;max-width:88px;max-height:44px;object-fit:contain}.eyebrow{margin:0 0 4px;color:#ff4b0b;font-size:8.5pt;font-weight:800;letter-spacing:.08em}.document-head h1{margin:0;font-size:19pt;line-height:1.2}.metadata{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px 14px;margin-top:10px;color:#60738e;font-size:8.5pt}.metadata b{display:block;color:#263e5b;font-size:7.5pt;text-transform:uppercase;letter-spacing:.04em}.task-block{display:grid;grid-template-columns:minmax(0,1fr) 175px;gap:14px;padding:13px;margin-bottom:12px}.block-title{margin:0 0 8px;color:#0759a2;font-size:10pt}.prompt-copy{color:#344b67}.prompt-image{display:block;max-width:100%;max-height:115mm;margin:0 auto 9px;object-fit:contain}.criteria-box{padding:11px;border-radius:8px;background:#f4f9ff}.criteria-box h2{margin:0 0 8px;font-size:10pt}.chips{display:flex;flex-wrap:wrap;gap:5px}.chip{padding:4px 7px;border-radius:999px;background:#e8f3ff;color:#0759a2;font-size:8pt;font-weight:700}.feedback-layout{display:grid;grid-template-columns:minmax(0,69%) minmax(0,31%);gap:12px;align-items:start}.feedback-layout--rubric{grid-template-columns:minmax(0,1fr)}.feedback-layout--rubric .comments{break-before:page}.review,.comments{padding:14px}.review-label{margin:0 0 12px;color:#60738e;font-size:8pt;font-weight:800;letter-spacing:.05em}.review blockquote{margin:12px 0;padding:10px 14px;border-left:4px solid #0759a2;border-radius:0 8px 8px 0;background:#f0f6ff}.review mark{background:#fff3a8}.review .feedback-comment-marker{display:inline-grid;place-items:center;min-width:5mm;height:5mm;margin-left:1mm;border-radius:50%;background:#0759a2;color:#fff;font:800 7pt/1 Arial,sans-serif;text-decoration:none;vertical-align:super;break-inside:avoid}.review table{width:100%!important;max-width:100%!important;min-width:0!important;table-layout:fixed!important;border-collapse:collapse!important;font-size:8pt;line-height:1.38}.review th,.review td{min-width:0!important;border:1.2px solid #58708d!important;padding:5px 6px!important;vertical-align:top!important;overflow-wrap:anywhere!important}.review .ipu-wt2-rubric-axis{width:11%!important;text-align:center!important;font-size:7.5pt!important}.review .ipu-wt2-rubric-table td:nth-child(2){width:59%!important}.review .ipu-wt2-rubric-table td:nth-child(3){width:30%!important}.review .ipu-wt2-rubric-table p{margin:0 0 5px!important}.review .ipu-wt2-rubric-table ul{margin:0 0 6px 12px!important;padding-left:8px!important}.review .ipu-doc-dropdown{display:inline-block;max-width:100%;border-radius:999px;background:#d8f0bc;color:#08754e}.review .ipu-doc-dropdown__select{max-width:100%;border:0;background:transparent;color:inherit;font:700 7.5pt Arial,sans-serif;padding:2px 5px}.review .ipu-doc-dropdown__edit{display:none!important}.marker{margin-left:3px;color:#0759a2;font-size:8pt;font-weight:800}.comments h2{margin:0 0 11px;font-size:12pt}.comment{break-inside:avoid;padding:0 0 10px;margin:0 0 10px;border-bottom:1px solid #d6e3ee}.comment-number{display:inline-grid;place-items:center;min-width:5mm;height:5mm;margin-right:6px;border-radius:50%;background:#0759a2;color:#fff;font:800 7pt/1 Arial,sans-serif;vertical-align:middle}.comment:last-child{border-bottom:0}.comment p{margin:5px 0 0}.muted{color:#71839a}.pdf-footer{margin-top:10mm;padding-top:3mm;border-top:1px solid #d6e3ee;color:#70829a;font-size:8pt;text-align:center;break-inside:avoid}@media print{.task-block{break-inside:avoid}.feedback-layout{gap:10px}}</style></head><body><section class="pdf-block document-head"><img class="logo" src="${escape(logoUrl)}" alt="IPU"><div><p class="eyebrow">IPU IELTS POWER UP · FEEDBACK</p><h1>${escape(task.title)}</h1><div class="metadata"><span><b>Học viên</b>${escape(student.full_name||student.name||studentId)}</span><span><b>Lớp</b>${escape(className)}</span><span><b>Version</b>Version ${version.version}</span><span><b>Nộp bài</b>${escape(versionDate(version.submittedAt))}</span><span><b>GV xuất feedback</b>${escape(publishedAt?versionDate(publishedAt):'Chưa ghi nhận')}</span><span><b>Xuất PDF</b>${escape(exportedAt)}</span></div></div></section><section class="pdf-block task-block"><div><h2 class="block-title">Đề bài</h2>${prompt}<div class="prompt-copy">${task.promptHtml||escape(task.instructions||'')}</div></div><aside class="criteria-box"><h2>Tiêu chí cần lưu ý</h2><div class="chips">${(feedback.criteria||[]).map(item=>`<span class="chip">${escape(item)}</span>`).join('')||'<span class="muted">Chưa chọn tiêu chí</span>'}</div></aside></section><main class="feedback-layout${hasRubricTable?' feedback-layout--rubric':''}"><section class="pdf-block review"><p class="review-label">BÀI VIẾT ĐÃ ĐƯỢC GIÁO VIÊN CHỈNH</p>${reviewedDocument.innerHTML}</section><aside class="pdf-block comments"><h2>Comments</h2>${commentList}</aside></main><footer class="pdf-footer">IPU IELTS Power Up · Version ${version.version}</footer></body></html>`);
    printWindow.document.head.insertAdjacentHTML('beforeend','<style>html,body,.pdf-comment-anchor,.pdf-feedback-comment-marker{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}.pdf-comment-anchor{background-color:#fff3a8!important;border-bottom:1.5px solid #947000;border-radius:2px;box-decoration-break:clone;-webkit-box-decoration-break:clone}.pdf-comment-anchor[style*="background-color"]{background-color:var(--pdf-comment-color,#fff3a8)!important;border-bottom-color:color-mix(in srgb,var(--pdf-comment-color,#fff3a8) 55%,#173d70)}.pdf-feedback-comment-marker{display:inline-grid;place-items:center;min-width:5mm;height:5mm;padding:0 1mm;border:1.2px solid #0759a2;border-radius:50%;background-color:#e8f3ff!important;color:#0759a2!important;font:800 7pt/1 Arial,sans-serif;text-decoration:none;vertical-align:super;box-shadow:0 0 0 1px #fff,0 0 0 2px #0759a2}</style>');
    printWindow.document.close();
    printWindow.focus();
    // The old path saved HTML bytes with a .pdf extension.  This keeps the
    // browser's native PDF generator in the loop, so the downloaded file is
    // a valid PDF and fonts/layout have finished loading before export.
    let printTriggered=false;
    const printPdf=()=>{if(printTriggered)return;printTriggered=true;try{printWindow.print();}catch{}};
    printWindow.onload=printPdf;
    setTimeout(printPdf,900);
  },true);
  // The original prototype always opened its sample "Transport use" chart.
  // Intercept every prompt zoom before that legacy handler so all roles see
  // the actual task image and authored prompt.
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="zoom-prompt"]');
    if(!trigger)return;
    const task=taskById(trigger.dataset.id||state.params.id);
    if(!task)return;
    event.preventDefault();event.stopImmediatePropagation();
    const image=task.promptImage
      ?`<img class="zoomed-task-prompt-image" src="${escape(task.promptImage)}" alt="Ảnh đề ${escape(task.title)}">`
      :'<div class="teacher-marking-prompt-empty">Task này chưa có ảnh đề.</div>';
    const prompt=task.promptHtml||escape(task.instructions||'Chưa có nội dung đề bài.').replace(/\n/g,'<br>');
    modal(`<h2>${escape(task.title)}</h2><section class="zoomed-task-prompt">${image}<div>${prompt}</div></section>`);
  },true);
  results = function(){
    const studentId=currentStudentId(),classId=currentStudentClassId();
    const submittedTasks=[...classCurriculumTasks(classId),...(database.studentExtraTasks||[]).filter(row=>row.classId===classId&&row.ownerStudentId===studentId)]
      .map(task=>({task,versions:submissionVersionsFor(studentId,task,classId)})).filter(item=>item.versions.length)
      .sort((a,b)=>Number(a.task.session||999)-Number(b.task.session||999)||String(a.task.title).localeCompare(String(b.task.title),'vi'));
    const entries=Object.entries(database.feedbackByVersion||{}).map(([key,feedback])=>({key,feedback})).filter(item=>item.key.startsWith(`${studentId}:`)).map(item=>{
      const taskKey=item.key.slice(studentId.length+1,item.key.lastIndexOf(':'));
      const task=[...classCurriculumTasks(classId),...(database.studentExtraTasks||[]).filter(row=>row.classId===classId&&row.ownerStudentId===studentId)].find(row=>classTaskIdFor(classId,row)===taskKey);
      const version=task&&submissionVersionsFor(studentId,task,classId).find(row=>row.id===item.feedback.versionId);
      return task&&version?{task,version,feedback:item.feedback}:null;
    }).filter(Boolean).sort((a,b)=>String(b.version.submittedAt||'').localeCompare(String(a.version.submittedAt||'')));
    const extraEntries=entries.filter(item=>item.task.source==='student_extra');
    const courseEntries=entries.filter(item=>item.task.source!=='student_extra');
    const feedbackCard=({task,version,feedback})=>`<article class="student-task-card feedback-card is-complete is-marked"><div><b title="${escape(task.title)}"><i class="completion-check" aria-hidden="true"><i class=ic-check></i></i><span class="task-name-text">${escape(shortTaskTitle(task))}</span></b><small><strong>Version ${version.version}</strong> · Nộp ${escape(versionDate(version.submittedAt))}</small><span class="feedback-card-criteria">${(feedback.criteria||[]).map(item=>`<i>${escape(item)}</i>`).join('')}</span></div>${button('Xem feedback','open-version-feedback','outline',`data-id="${task.id}" data-class-id="${classId}" data-student-id="${studentId}" data-version-id="${version.id}"`)}</article>`;
    const sessions=[...new Set(courseEntries.map(item=>Number(item.task.session)))].sort((a,b)=>a-b);
    const courseGroups=sessions.map(session=>`<section class="student-feedback-session-group"><h3>Buổi ${session}<small>${escape(sessionName(session))}</small></h3><div class="student-course-task-list">${courseEntries.filter(item=>Number(item.task.session)===session).map(feedbackCard).join('')}</div></section>`).join('');
    const emptyColumn=`<div class="student-feedback-empty"><b>Chưa có feedback</b><p>Khi Giáo viên xuất bản feedback, bài sẽ hiển thị tại đây.</p></div>`;
    const courseColumn=`<section class="student-feedback-column"><header class="student-feedback-column__header"><div><h2>Feedback <span class="student-feedback-column__accent">theo khoá học</span></h2></div><span>${courseEntries.length} feedback</span></header><div class="student-feedback-column-body">${courseGroups||emptyColumn}</div></section>`;
    const extraColumn=`<section class="student-feedback-column"><header class="student-feedback-column__header"><div><h2>Feedback <span class="student-feedback-column__accent">bài HV tự nộp thêm</span></h2></div><span>${extraEntries.length} feedback</span></header><div class="student-feedback-column-body">${extraEntries.length?`<div class="student-course-task-list">${extraEntries.map(feedbackCard).join('')}</div>`:emptyColumn}</div></section>`;
    const submissionsSection=`<section class="student-submission-management"><header><div><p class="eyebrow">LỊCH SỬ BÀI NỘP</p><h2>Version đã nộp</h2><p>Bạn có thể xóa từng Version chưa có feedback. Bài đang được Giáo viên chấm sẽ được khóa.</p></div></header>${submittedTasks.length?`<div class="student-submission-list">${submittedTasks.map(({task,versions})=>`<article class="student-submission-group"><h3>${escape(shortTaskTitle(task))}<small>${task.source==='student_extra'?'Bài nộp thêm':`Buổi ${escape(task.session||'—')}`}</small></h3><div>${versions.map(version=>{const feedback=feedbackForVersion(studentId,task,classId,version.id),locked=Boolean(database.submissions?.[studentId]?.lockedAt);return `<div class="student-submission-version"><span><b>Version ${escape(version.version)}</b><small>Nộp ${escape(versionDate(version.submittedAt))}${feedback?' · Đã có feedback':''}</small></span>${feedback?'<span class="muted">Đã có feedback</span>':locked?'<span class="muted">Đang được GV chấm</span>':authBridge?.enabled?button('Xóa version','confirm-delete-submission-version','outline',`data-version-id="${escape(version.id)}" data-owner-role="student"`):'<span class="muted">Không thể chỉnh sửa ở chế độ xem trước</span>'}</div>`;}).join('')}</div></article>`).join('')}</div>`:'<div class="student-feedback-empty"><b>Chưa có bài nộp</b><p>Các Version bạn đã gửi sẽ xuất hiện tại đây.</p></div>'}</section>`;
    return `<div class="student-result-columns">${courseColumn}${extraColumn}${submissionsSection}</div>`;
  };
  // Toggling a criterion must never redraw the marking workspace: a redraw
  // replaces the contenteditable editor and discards text the teacher has not
  // published yet. Update only the clicked control and the selected state.
  teacherModule?.installFocusCriteria(sharedScope);
  document.head.insertAdjacentHTML('beforeend','<style id="submission-version-feedback-style">.version-picker{width:min(640px,100%)}.version-picker-list{display:grid;gap:9px;margin-top:18px}.version-picker-list button{display:flex;justify-content:space-between;gap:16px;align-items:center;padding:14px;border:1px solid #d6e2ef;border-radius:12px;background:#fff;color:#203c5c;text-align:left;font:inherit;cursor:pointer}.version-picker-list button:hover{border-color:#1160a8;background:#f4f9ff}.version-picker-list span{display:grid;gap:3px}.version-picker-list small{color:#6b7e95;font-size:12px}.version-picker-list em{color:#0759a2;font-size:12px;font-style:normal;font-weight:800;white-space:nowrap}.marking-version-label{display:inline-flex;margin:0 0 9px;padding:5px 9px;border-radius:999px;background:#e8f3ff;color:#0759a2;font-size:12px;font-weight:800}.teacher-marking-prompt{display:grid;gap:9px;margin:12px 0;padding:11px;border:1px solid #d6e4f0;border-radius:11px;background:#f8fbfe}.teacher-marking-prompt-zoom{display:block;padding:0;border:0;border-radius:8px;background:#fff;cursor:zoom-in}.teacher-marking-prompt-image{display:block;width:100%;max-height:260px;object-fit:contain;border:1px solid #d6e3ee;border-radius:8px;background:#fff}.teacher-marking-prompt-copy{color:#344b67;font-size:13px;line-height:1.5}.teacher-marking-prompt-empty{padding:18px 10px;border:1px dashed #b9cbe0;border-radius:8px;color:#71849a;font-size:12px;text-align:center}.feedback-task-prompt{display:grid;gap:8px;margin:18px 0}.feedback-task-prompt-image{display:block;padding:0;overflow:hidden;border:1px solid #d6e3ee;border-radius:9px;background:#fff;cursor:zoom-in}.feedback-task-prompt-image img{display:block;width:100%;max-height:230px;object-fit:contain}.zoomed-task-prompt{display:grid;gap:18px;color:#344b67;line-height:1.6}.zoomed-task-prompt-image{display:block;width:100%;max-height:70vh;object-fit:contain;border:1px solid #d6e3ee;border-radius:10px;background:#fff}.version-feedback-list{display:grid;gap:10px}.version-feedback-list article{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 18px;border:1px solid #d9e5f0;border-radius:14px;background:#fff}.version-feedback-list article>div{display:grid;gap:6px}.version-feedback-list b{color:#223f60}.version-feedback-list small{color:#71839a;font-size:12px}.version-feedback-list .chip{width:max-content}</style>');
  document.head.insertAdjacentHTML('beforeend','<style id="submission-version-delete-style">.version-picker-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center}.version-picker-row>button:first-child{min-width:0}.version-picker-row>button:first-child:hover{border-color:#1160a8;background:#f4f9ff}.version-picker-row>.danger-outline{padding:8px 11px;color:#b42318;border-color:#f1c7c3;font-size:12px;font-weight:800}.version-delete-guard{min-width:64px;color:#71839a;font-size:12px;text-align:center}.student-submission-management{margin-top:22px;padding:22px;border:1px solid #d7e4f1;border-radius:18px;background:#fff}.student-submission-management>header{margin-bottom:16px}.student-submission-management h2{margin:0;color:#203b5d;font-size:20px}.student-submission-management header p:last-child{margin:6px 0 0;color:#71839a;font-size:13px}.student-submission-list{display:grid;gap:10px}.student-submission-group{padding:14px;border:1px solid #e0e9f2;border-radius:12px;background:#fbfdff}.student-submission-group h3{display:flex;justify-content:space-between;gap:12px;margin:0 0 8px;color:#28486a;font-size:14px}.student-submission-group h3 small{color:#77899e;font-size:12px;font-weight:600}.student-submission-version{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:9px 0;border-top:1px solid #e8eef5}.student-submission-version>span:first-child{display:grid;gap:3px}.student-submission-version b{color:#334d6a;font-size:13px}.student-submission-version small{color:#71839a;font-size:12px}.student-submission-version .danger-outline{padding:7px 10px;color:#b42318;border-color:#f1c7c3;font-size:12px;font-weight:800}.danger-button{background:#b42318!important;border-color:#b42318!important}.delete-submission-version-confirm{max-width:440px}.delete-submission-version-confirm p:not(.eyebrow){color:#536b85;line-height:1.6}@media(max-width:640px){.student-submission-management{padding:15px}.student-submission-group h3{align-items:flex-start;flex-direction:column;gap:3px}.version-picker-row{grid-template-columns:minmax(0,1fr) auto}.version-picker-row>button:first-child{padding:10px}.version-picker-row em{white-space:normal}.student-submission-version{align-items:flex-start}.student-submission-version .danger-outline{white-space:nowrap}}</style>');
  // In the real application no bundled demo entry points are exposed.  the
  // login page is therefore an authentication-only surface once Supabase is
  // configured; UI preferences remain the only local browser state.
  if(supabaseOnly) document.head.insertAdjacentHTML('beforeend','<style id="supabase-only-login-style">.login-demo-toggle,.login-demo,.login-footer{display:none!important}</style>');
  // Re-rendering the shell (for example, when the account menu is opened)
  // replaces every inner scrolling element.  Keep their position when the
  // user remains on the same screen, instead of making a long session list
  // jump back to its first item.  Routes themselves still intentionally open
  // at the top through go().
  const preservedScrollSelectors=[
    '.sidebar nav',
    '.student-course-picker','.student-course-detail',
    '.marking-session-picker','.marking-session-detail',
    '.academic-curriculum-picker','.academic-task-list',
    '.class-curriculum-picker','.class-curriculum-task-list',
    '.advisor-progress-student-list','.advisor-progress-detail-body',
    '.progress-table-panel','.sheet-wrap','.table-wrap',
    '.revision-list','.rollout-class-list','.resource-manager-list'
  ];
  const scrollScope=()=>`${state.role}:${state.route}:${JSON.stringify(state.params||{})}`;
  const rememberScrollPositions=()=>{
    const scope=scrollScope();
    if(root.dataset.scrollScope!==scope)return null;
    return {
      scope,
      page:{top:window.scrollY,left:window.scrollX},
      regions:preservedScrollSelectors.flatMap(selector=>[...root.querySelectorAll(selector)].map((node,index)=>({selector,index,top:node.scrollTop,left:node.scrollLeft})))
    };
  };
  const restoreScrollPositions=snapshot=>{
    if(!snapshot||snapshot.scope!==scrollScope())return;
    requestAnimationFrame(()=>{
      if(snapshot.scope!==scrollScope())return;
      snapshot.regions.forEach(({selector,index,top,left})=>{
        const node=root.querySelectorAll(selector)[index];
        if(node){node.scrollTop=top;node.scrollLeft=left;}
      });
      window.scrollTo(snapshot.page.left,snapshot.page.top);
    });
  };
  // Advisor class creation is a launch workspace rather than a small form.
  // It is captured here so the earlier legacy demo handler cannot replace it.
  advisorModule?.installClassBuilderDates(sharedScope);
  const classDeliveryMode=(...values)=>{
    const tokens=values.join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().match(/[A-Z0-9]+/g)||[];
    const online=tokens.some(token=>['ONL','ONLINE'].includes(token));
    const offline=tokens.some(token=>['OFF','OFFLINE'].includes(token));
    if(online===offline)return {key:'unknown',label:online?'Chưa rõ hình thức':'Chưa xác định'};
    return online?{key:'online',label:'Online'}:{key:'offline',label:'Offline'};
  };
  advisorModule?.installClassBuilder(sharedScope);
  // Class cards are intentionally role-specific: advisors need operating
  // signals; teachers need the teaching context without CRM noise.
  const classCardDate=value=>value?new Intl.DateTimeFormat('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(`${value}T12:00:00`)):'Chưa chốt';
  const classCardSchedule=days=>{
    if(!days||Array.isArray(days)&&!days.length)return 'Chưa chốt lịch';
    const values=Array.isArray(days)?days:String(days).split(',').map(Number);
    const map={0:'CN',1:'2',2:'3',3:'4',4:'5',5:'6',6:'7'};
    return values.length?`Ca ${values.map(day=>map[day]||day).join(' · ')}`:'Chưa chốt lịch';
  };
  const classDeliveryModeBadge=item=>{
    const mode=item.deliveryMode?{key:item.deliveryMode,label:item.deliveryMode==='online'?'Online':'Offline'}:classDeliveryMode(item.id||'',item.name||'');
    return `<span class="class-delivery-mode-badge" data-mode="${mode.key}" title="${mode.key==='unknown'?'Chưa suy ra được từ mã hoặc tên lớp':''}">${mode.key==='online'?'<i class=ic-ext></i>':mode.key==='offline'?'<i class=ic-home></i>':'?'} ${mode.label}</span>`;
  };
  const classCardStatusKey=item=>{
    if(item.importDraft)return 'draft';
    const raw=String(item.learningStatus||item.status||'upcoming').trim().toLowerCase();
    const aliases={active:'in_progress',ongoing:'in_progress','đang học':'in_progress','dang hoc':'in_progress',scheduled:'upcoming','sắp khai giảng':'upcoming','tạm dừng':'paused',canceled:'cancelled','đã huỷ':'cancelled','đã hủy':'cancelled','đã kết thúc':'completed','đã hoàn thành':'completed'};
    const status=aliases[raw]||raw;
    const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}),startDate=String(item.startDate||'').slice(0,10);
    return status==='upcoming'&&startDate&&startDate<=today?'in_progress':status;
  };
  const classCardStatus=item=>({draft:'Lớp nháp · Chưa khai giảng',upcoming:'Sắp khai giảng',in_progress:'Đang học',active:'Đang học',paused:'Tạm dừng',cancelled:'Đã huỷ',completed:'Đã kết thúc'}[classCardStatusKey(item)]||'Sắp khai giảng');
  const classCardProgressPercent=item=>{const total=Math.max(1,Number(database.curricula?.[item.curriculumId]?.sessions)||42),current=Math.min(total,Math.max(0,Number(classProgressSession(item))||0));return Math.round(current/total*100);};
  const classCardCurriculum=item=>{
    const curriculum=database.curricula?.[item.curriculumId]||{};
    return `${curriculum.name||'Chưa gán giáo án'} · ${item.curriculumVersion||curriculum.version||'Chưa có version'}`;
  };
  const classLevelLogo=item=>{const curriculum=database.curricula?.[item?.curriculumId]||{},logo=curriculumLevelLogo(curriculum);return `<b class="class-level-logo ${logo.length>3?'is-wide':''}" aria-label="${escape(logo)}">${escape(logo)}</b>`;};
  const classCardCurriculumIdentity=item=>`<span class="class-level-curriculum">${classLevelLogo(item)}<span>${escape(classCardCurriculum(item))}</span></span>`;
  const classCardPeople=item=>Object.values(database.crm?.people||{}).filter(person=>person.classId===item.id);
  advisorModule?.installClassCardAdvisor(sharedScope);
  const classSortSelect=()=>`<label class="class-sort-control"><span>Sắp xếp lớp</span><select id="class-sort" aria-label="Sắp xếp danh sách lớp"><option value="new" ${(state.classIndexSortByRole?.[state.role]||'new')==='new'?'selected':''}>Lớp mới trước</option><option value="old" ${(state.classIndexSortByRole?.[state.role]||'new')==='old'?'selected':''}>Lớp cũ trước</option></select></label>`;
  function sortClassGrid(value=state.classIndexSortByRole?.[state.role]||'new'){
    const grid=document.querySelector('#class-grid-list');if(!grid)return;
    [...grid.children].filter(el=>el.matches('article')).sort((a,b)=>{
      const left=a.dataset,right=b.dataset;
      const direction=value==='old'?1:-1,createdLeft=Date.parse(left.createdAt||''),createdRight=Date.parse(right.createdAt||'');
      if(Number.isFinite(createdLeft)&&Number.isFinite(createdRight)&&createdLeft!==createdRight)return direction*(createdLeft-createdRight);
      return Number(left.originalOrder||0)-Number(right.originalOrder||0);
    }).forEach(card=>grid.append(card));
    groupClassGrid();
  }
  // Nhãn nhóm "OFFLINE · 2 lớp" trên danh sách lớp (giống bảng lịch khai giảng của web IPU).
  // Chỉ xếp lại thứ tự hiển thị: gom thẻ theo hình thức, trong mỗi nhóm giữ thứ tự sắp xếp hiện tại.
  // Không đổi dữ liệu, không đổi bộ lọc; số lớp đếm theo thẻ đang hiện.
  function groupClassGrid(){
    const grid=document.querySelector('#class-grid-list');if(!grid)return;
    grid.querySelectorAll(':scope > .class-group-label').forEach(label=>label.remove());
    const cards=[...grid.children].filter(el=>el.matches('article'));
    const modeOf=card=>card.querySelector('.class-delivery-mode-badge')?.dataset.mode||'unknown';
    if(!cards.length||cards.every(card=>modeOf(card)==='unknown'))return;
    const groups=[['offline','Offline'],['online','Online'],['unknown','Chưa rõ hình thức']];
    groups.forEach(([key,name])=>{
      const members=cards.filter(card=>(['offline','online'].includes(modeOf(card))?modeOf(card):'unknown')===key);if(!members.length)return;
      const visible=members.filter(card=>!card.hidden).length;
      const label=document.createElement('p');label.className='class-group-label';label.dataset.group=key;label.hidden=!visible;
      label.textContent=`${name} · ${visible} lớp`;
      grid.append(label,...members);
    });
  }
  document.addEventListener('input',event=>{if(event.target.id==='class-search')groupClassGrid();});
  document.addEventListener('change',event=>{if(['advisor-class-teacher-filter','advisor-class-delivery-filter','advisor-class-level-filter','advisor-class-status-filter'].includes(event.target.id))groupClassGrid();});
  const bindWithClassGroups=bind;
  bind=function(){bindWithClassGroups();groupClassGrid();};
  const classCardTeacher=(item,canEnterScores=true,originalOrder=0)=>`<article class="card class-management-card teacher-class-management-card" data-class-id="${escape(item.id)}" data-original-order="${originalOrder}" data-created-at="${escape(item.createdAt||'')}" data-start-date="${escape(item.startDate||'')}" data-status="${escape(classCardStatusKey(item))}" data-progress="${classProgressSession(item)}" style="--class-progress:${classCardProgressPercent(item)}%" data-class="${escape(item.name)} ${rosterForClass(item.id).map(student=>`${student.name} ${student.id}`).join(' ')}"><header><div><h2>${escape(item.name)}</h2><span class="class-management-status">${escape(classCardStatus(item))}</span></div><div class="class-management-card-meta">${classDeliveryModeBadge(item)}<small>${classCardDate(item.startDate)} · ${classCardSchedule(item.schedule)}</small></div></header><div class="class-management-facts"><p><b>Giáo án</b>${classCardCurriculumIdentity(item)}</p><p><b>Tiến độ</b><span>Buổi ${classProgressSession(item)}/${database.curricula?.[item.curriculumId]?.sessions||42}</span></p><p><b>Giáo viên phụ trách</b><span>${escape(item.teacherName||'Chưa phân công')}</span></p><p><b>Sĩ số lớp</b><span>${rosterForClass(item.id).length} học viên</span></p></div><div class="card-actions">${button('Thông tin lớp','open-class-info','outline',`data-class-id="${item.id}"`)}${button('Tiến độ bài tập','open-class-progress','outline',`data-class-id="${item.id}"`)}${button('Giáo án lớp','open-class-curriculum','outline',`data-class-id="${item.id}"`)}${button(canEnterScores?'Nhập điểm':'Xem điểm','open-score-class','outline',`data-class-id="${item.id}"`)}</div></article>`;
  advisorModule?.installAdvisorClassList(sharedScope);
  const openAdvisorClassUpdate=async(record,isDraft=Boolean(record.importDraft))=>{
    if(state.role!=='advisor')return;
    const curricula=Object.values(database.curricula||{}).filter(item=>item.revisionId);
    let teachers=[];
    try{teachers=authBridge?.enabled&&authBridge.listAssignableTeachers?await authBridge.listAssignableTeachers():[];}
    catch(error){notify(error.message||'Chưa tải được danh sách giáo viên.');}
    if(!teachers.length)teachers=[...Object.values(database.staffAccounts||{}),...(state.liveStaff||[])].filter(item=>item.role==='teacher'||item.roles?.includes?.('teacher'));
    teachers=[...new Map(teachers.map(item=>[item.id||item.account_id,item])).values()];
    const people=classCardPeople(record),teacherKey=value=>normalized(value).replace(/^(giaovien|gv|thay|co)/,''),currentTeacherId=record.teacherAccountId||record.teacherId||'';
    const currentTeacher=teachers.find(item=>(item.id||item.account_id)===currentTeacherId)||teachers.find(item=>record.teacherName&&teacherKey(item.name||item.display_name)===teacherKey(record.teacherName));
    const selectedTeacherId=currentTeacher?.id||currentTeacher?.account_id||currentTeacherId;
    const teacherLabel=currentTeacher?.name||currentTeacher?.display_name||record.teacherName||'Chưa phân công giáo viên';
    const teacherOptions=`<option value="">Chưa phân công</option>${teachers.map(item=>{const id=item.id||item.account_id;return `<option value="${escape(id)}" ${id===selectedTeacherId?'selected':''}>${escape(item.name||item.display_name)}</option>`;}).join('')}`;
    const curriculumOptions=`<option value="">Chọn giáo án</option>${curricula.map(item=>`<option value="${escape(item.id)}" ${item.id===record.curriculumId?'selected':''}>${escape(item.name||item.id)} · ${escape(item.version||'Bản hiện hành')}</option>`).join('')}`;
    const roster=people.length?people.map(person=>`<div class="class-builder-student"><span><b>${escape(person.name||person.fullName||'Học viên')}</b><small>${escape(person.studentCode||person.studentId||person.id||'')}</small></span></div>`).join(''):'<p class="class-builder-student-empty">Chưa có học viên trong lớp này.</p>';
    const schedule=Array.isArray(record.schedule)?record.schedule.join(','):String(record.schedule||''),teacherInputId=isDraft?'crm-draft-teacher':'advisor-update-teacher';
    const nameField=isDraft?`<label>Tên lớp<input value="${escape(record.name||'')}" readonly></label>`:`<label>Tên lớp<input id="advisor-update-name" value="${escape(record.name||'')}" required></label>`;
    const curriculumField=isDraft?`<label>Giáo án<select id="crm-draft-curriculum">${curriculumOptions}</select></label>`:`<label>Giáo án đang áp dụng<input value="${escape(classCardCurriculum(record))}" readonly></label>`;
    const deliveryField=`<label>Hình thức lớp<select id="${isDraft?'crm-draft-delivery':'advisor-update-delivery'}"><option value="">Chưa chọn</option><option value="online" ${record.deliveryMode==='online'?'selected':''}>Online</option><option value="offline" ${record.deliveryMode==='offline'?'selected':''}>Offline</option></select></label>`;
    const startField=`<label>Ngày khai giảng<input id="${isDraft?'crm-draft-start':'advisor-update-start'}" type="date" value="${escape(record.startDate||'')}" required></label>`;
    const scheduleField=`<label>Lịch học<select id="${isDraft?'crm-draft-schedule':'advisor-update-schedule'}" required><option value="">Chọn lịch học</option><option value="1,3,5" ${schedule==='1,3,5'?'selected':''}>Thứ 2 · 4 · 6</option><option value="2,4,6" ${schedule==='2,4,6'?'selected':''}>Thứ 3 · 5 · 7</option></select></label>`;
    const shiftField=`<label>Ca học<select id="${isDraft?'crm-draft-shift':'advisor-update-shift'}"><option value="">Chưa chọn</option><option value="1" ${Number(record.classShift)===1?'selected':''}>Ca 1 · 06:00–07:30</option><option value="2" ${Number(record.classShift)===2?'selected':''}>Ca 2 · 07:45–09:15</option></select></label>`;
    const teacherField=`<label>Giáo viên phụ trách<select id="${teacherInputId}">${teacherOptions}</select></label>`;
    const footerAction=isDraft?'complete-import-class-draft':'save-advisor-class-update',footerLabel=isDraft?'Lưu và mở lớp':'Lưu thay đổi';
    modal(`<section class="advisor-class-builder"><header class="class-builder-header"><div><p class="eyebrow">TƯ VẤN VIÊN / LỚP HỌC</p><h2>${isDraft?'Hoàn thiện lớp':'Cập nhật thông tin lớp'}</h2><p>${isDraft?'Kiểm tra thông tin vận hành trước khi đưa lớp vào hoạt động.':'Chỉnh thông tin vận hành của lớp sau khi đã mở.'}</p></div><span class="class-builder-status">${escape(classCardStatus(record))}</span></header><p class="class-builder-note">${isDraft?'Mã lớp, tên lớp và học viên đã nhập được giữ nguyên. Bổ sung thông tin còn thiếu để mở lớp.':'Giáo án và danh sách học viên được giữ nguyên. Thay đổi ngày khai giảng hoặc lịch học sẽ ảnh hưởng cách tính Buổi 1.'}</p><div class="class-builder-layout"><section class="class-builder-identity"><p class="class-builder-section-title">NHẬN DIỆN LỚP</p><label>Mã lớp<input value="${escape(record.id)}" readonly></label>${nameField}${curriculumField}${deliveryField}<p class="class-builder-help">${isDraft?'Mã lớp và tên lớp được khóa để không ảnh hưởng học viên đã nhập.':'Mã lớp và giáo án đang áp dụng không thể sửa ở đây.'}</p></section><section class="class-builder-operations"><p class="class-builder-section-title">KHAI GIẢNG & PHÂN CÔNG</p><div class="class-builder-schedule-grid">${startField}${scheduleField}</div><section class="class-builder-preview"><span class="class-builder-preview-kicker">THÔNG TIN LỚP</span><strong>${escape(record.name||record.id)}</strong><p>${people.length} học viên · ${escape(teacherLabel)}</p><small>${isDraft?'Lớp sẽ ở trạng thái “Sắp khai giảng” sau khi hoàn thiện.':'Có thể cập nhật phân công và lịch học trong quá trình vận hành.'}</small></section><div class="class-builder-assignment"><p class="class-builder-section-title">PHÂN CÔNG & CA HỌC</p>${teacherField}${shiftField}</div></section><section class="class-builder-roster"><div class="class-builder-roster-head"><div><p class="class-builder-section-title">HỌC VIÊN ĐÃ XẾP</p><b>${people.length} học viên · danh sách được giữ nguyên</b></div></div><div class="class-builder-student-list">${roster}</div></section></div><footer class="class-builder-footer"><span>${isDraft?'Chọn đủ giáo án, ngày khai giảng và lịch học để mở lớp.':'Bạn đang cập nhật thông tin vận hành; học viên và giáo án không thay đổi.'}</span><div>${button('Hủy','close-modal','outline')}${button(footerLabel,footerAction,'primary',`data-class-id="${escape(record.id)}"`)}</div></footer></section>`);
  };
  const openImportClassDraft=record=>openAdvisorClassUpdate(record,true);
  document.addEventListener('click',async event=>{
    const trigger=event.target.closest('[data-action]');if(!trigger)return;
    const classId=trigger.dataset.classId,record=database.classes.find(item=>item.id===classId),action=trigger.dataset.action;
    if(action==='open-class-info'&&record?.importDraft){event.preventDefault();event.stopImmediatePropagation();openImportClassDraft(record);return;}
    if(action==='edit-advisor-class-info'&&record&&!record.importDraft&&state.role==='advisor'){event.preventDefault();event.stopImmediatePropagation();openAdvisorClassUpdate(record,false);return;}
    if(action==='save-advisor-class-update'){
      event.preventDefault();event.stopImmediatePropagation();
      if(state.role!=='advisor'||!record||record.importDraft)return;
      const name=document.querySelector('#advisor-update-name')?.value.trim()||'',startsOn=document.querySelector('#advisor-update-start')?.value||'',scheduleDays=(document.querySelector('#advisor-update-schedule')?.value||'').split(',').filter(Boolean).map(Number),teacherSelect=document.querySelector('#advisor-update-teacher'),teacherAccountId=teacherSelect?.value||null,teacherNameSnapshot=teacherAccountId?teacherSelect.selectedOptions?.[0]?.textContent?.trim()||'': 'Chưa phân công',deliveryMode=document.querySelector('#advisor-update-delivery')?.value||null,classShift=Number(document.querySelector('#advisor-update-shift')?.value)||null;
      if(!name||!startsOn||!scheduleDays.length){notify('Hãy nhập tên lớp, ngày khai giảng và lịch học.');return;}
      if(!scheduleDays.includes(new Date(`${startsOn}T12:00:00`).getDay())){notify('Ngày khai giảng phải trùng một ngày trong lịch học để được ghi nhận là Buổi 1.');return;}
      trigger.disabled=true;
      try{await authBridge.updateClass({classId:record.id,name,startsOn,scheduleDays,teacherAccountId,teacherNameSnapshot,deliveryMode,classShift});hydrateLiveDomain(await authBridge.getDomainSnapshot());document.querySelector('#modal-root').innerHTML='';render();notify(`Đã cập nhật thông tin lớp ${name}.`);}
      catch(error){notify(error.message||'Không thể cập nhật thông tin lớp.');}
      finally{trigger.disabled=false;}
      return;
    }
    if(action!=='complete-import-class-draft')return;
    event.preventDefault();event.stopImmediatePropagation();
    const curriculumId=document.querySelector('#crm-draft-curriculum')?.value,startsOn=document.querySelector('#crm-draft-start')?.value,scheduleDays=(document.querySelector('#crm-draft-schedule')?.value||'').split(',').filter(Boolean).map(Number),teacherAccountId=document.querySelector('#crm-draft-teacher')?.value||null,deliveryMode=document.querySelector('#crm-draft-delivery')?.value||null,classShift=Number(document.querySelector('#crm-draft-shift')?.value)||null,revisionId=database.curricula[curriculumId]?.revisionId;
    if(!record||!curriculumId||!revisionId||!startsOn||!scheduleDays.length){notify('Hãy chọn đủ giáo án, ngày khai giảng và lịch học.');return;}
    if(!scheduleDays.includes(new Date(`${startsOn}T12:00:00`).getDay())){notify('Ngày khai giảng phải trùng một ngày trong lịch học để được ghi nhận là Buổi 1.');return;}
    trigger.disabled=true;
    try{await authBridge.completeImportClassDraft({classId:record.id,curriculumId,revisionId,startsOn,scheduleDays,teacherAccountId,deliveryMode,classShift});hydrateLiveDomain(await authBridge.getDomainSnapshot());document.querySelector('#modal-root').innerHTML='';render();notify(`Đã hoàn thiện ${record.name}; lớp được mở để theo dõi tiến độ.`);}
    catch(error){notify(error.message||'Không thể hoàn thiện lớp nháp.');}
    finally{trigger.disabled=false;}
  },true);
  sharedClassGrid=function(canEditCategory){const isTeacher=state.role==='teacher',isAcademic=state.role==='academic',activeTeacherId=state.accountId||'',classList=database.classes.filter(item=>(supabaseOnly||demoClassRosters[item.id])&&(!isTeacher||item.teacherId===activeTeacherId));return `<div class="heading"><div><p class="eyebrow">${current().label.toUpperCase()} / QUẢN LÝ LỚP</p><h1>${isTeacher?'Lớp tôi đang dạy':'Các lớp đang triển khai'}</h1><p>${isTeacher?'Theo dõi lịch dạy, giáo án lớp và tiến độ học tập.':'Theo dõi giáo án, tiến độ và phạm vi áp dụng của từng lớp.'}</p></div></div><div class="class-toolbar"><input class="search" id="class-search" placeholder="Tên lớp, tên học viên hoặc mã học viên"/>${classSortSelect()}<select id="class-grid" aria-label="Số cột hiển thị"><option value="3">Lưới 3 cột</option><option value="4">Lưới 4 cột</option></select></div><div class="class-grid class-management-grid ${isAcademic?'academic-class-management-grid':''}" id="class-grid-list" style="--class-columns:3">${classList.map((item,index)=>classCardTeacher(item,isTeacher,index)).join('')}</div>`;};
  const sharedClassGridBeforeFilters=sharedClassGrid;
  const sharedClassFilterToolbar=()=>`<div class="class-list-toolbar"><div class="class-list-filters"><label>Tìm lớp<input class="search" id="class-search" placeholder="Tên lớp, tên học viên hoặc mã học viên" aria-label="Tìm tên lớp, học viên hoặc mã học viên"/></label><label>Hình thức<select id="advisor-class-delivery-filter" aria-label="Lọc theo hình thức"><option value="">Online & Offline</option><option value="online">Online</option><option value="offline">Offline</option></select></label><label>Level<select id="advisor-class-level-filter" aria-label="Lọc theo level"><option value="">Tất cả level</option><option value="ws">WS</option><option value="rl">RL</option><option value="pre-a">Pre A</option><option value="pre-b">Pre B</option><option value="ad">Advanced (AD)</option></select></label><label>Trạng thái<select id="advisor-class-status-filter" aria-label="Lọc theo trạng thái lớp"><option value="">Tất cả trạng thái</option><option value="in_progress">Đang học</option><option value="upcoming">Sắp khai giảng</option><option value="completed">Đã kết thúc</option></select></label></div><div class="advisor-class-view-controls">${classSortSelect()}<select id="class-grid" aria-label="Số cột hiển thị"><option value="3">Lưới 3 cột</option><option value="4">Lưới 4 cột</option></select></div></div>`;
  sharedClassGrid=function(canEditCategory){return sharedClassGridBeforeFilters(canEditCategory).replace(/<div class="class-toolbar">[\s\S]*?(?=<div class="class-grid class-management-grid)/,sharedClassFilterToolbar());};
  const classProgressModeToggle=mode=>`<div class="class-progress-view-toggle" role="group" aria-label="Chế độ xem tiến độ"><button class="${mode==='commitment'?'is-active':''}" data-action="set-class-progress-mode" data-mode="commitment" aria-pressed="${mode==='commitment'}">Theo dõi cam kết</button><button class="${mode==='session'?'is-active':''}" data-action="set-class-progress-mode" data-mode="session" aria-pressed="${mode==='session'}">Tiến độ theo buổi</button><button class="${mode==='overview'?'is-active':''}" data-action="set-class-progress-mode" data-mode="overview" aria-pressed="${mode==='overview'}">Tổng quan cả lớp</button></div>`;
  classProgressView=function(){
    const roleLabel=state.role==='advisor'?'TƯ VẤN VIÊN':state.role==='academic'?'TEAM HỌC THUẬT':'GIÁO VIÊN';
    const classId=state.params.classId||defaultClassId,record=database.classes.find(item=>item.id===classId),mode=['session','overview'].includes(state.classProgressMode)?state.classProgressMode:'commitment';
    state.classProgressMode=mode;
    const description={commitment:'Theo dõi các bài được tính vào cam kết học tập.',session:'Xem tình trạng nộp bài của từng học viên, sắp theo buổi.',overview:'Cột là học viên · dòng là bài tập · Buổi được gom theo nhóm.'}[mode];
    return `<div class="heading class-progress-heading"><div><p class="eyebrow">${roleLabel} / TIẾN ĐỘ BÀI TẬP</p><h1>${escape(record?.name||classId)}</h1><p>${description}</p></div>${classProgressModeToggle(mode)}</div>${mode==='overview'?'':staffAlerts()}${classProgressBySession()}`;
  };
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="set-class-progress-mode"]');
    if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    state.classProgressMode=['commitment','session','overview'].includes(trigger.dataset.mode)?trigger.dataset.mode:'commitment';
    render();
  },true);
  const renderWithScrollRestoration=render;
  // The writing screen is rendered through several role-specific wrappers.
  // Start the clock here, at the final render boundary, so it cannot be lost
  // when one of those wrappers redraws the learner workspace.
  const ensureWritingTimer=()=>{
    clearInterval(window.ipuWritingDurationInterval);
    clearInterval(window.ipuWritingDurationSaveInterval);
    if(state.route!=='writing')return;
    const task=taskById(state.params.id)||taskById('wt1-city'),timer=document.querySelector('#timer');
    if(!task||!timer)return;
    const studentId=currentStudentId(),classId=currentStudentClassId(),key=classTaskIdFor(classId,task);
    const submission=database.submissions[studentId] ||= {};
    submission.draftDurations ||= {};
    submission.writingDurations ||= {};
    const savedSeconds=Number(submission.draftDurations[key]||0);
    const record=submission.writingDurations[key] ||= {elapsedSeconds:savedSeconds,activeAt:Date.now()};
    record.elapsedSeconds=Math.max(Number(record.elapsedSeconds||0),savedSeconds);
    record.activeAt=Number(record.activeAt)||Date.now();
    const refresh=()=>{
      const seconds=Math.floor(Number(record.elapsedSeconds||0)+Math.max(0,(Date.now()-record.activeAt)/1000));
      window.ipuWritingSeconds=seconds;
      timer.innerHTML=`<i class=ic-clock></i> ${formatWritingDuration(seconds)}`;
    };
    const commit=()=>{
      const now=Date.now();
      record.elapsedSeconds=Number(record.elapsedSeconds||0)+Math.max(0,(now-record.activeAt)/1000);
      record.activeAt=now;
      submission.draftDurations[key]=Math.floor(record.elapsedSeconds);
      save();
      refresh();
    };
    window.ipuCommitWritingTimer=commit;
    refresh();
    window.ipuWritingDurationInterval=setInterval(refresh,1000);
    window.ipuWritingDurationSaveInterval=setInterval(commit,15000);
  };
  render=function(){
    const snapshot=rememberScrollPositions();
    renderWithScrollRestoration();
    root.dataset.scrollScope=scrollScope();
    restoreScrollPositions(snapshot);
    requestAnimationFrame(ensureWritingTimer);
  };
  // Personal feedback templates live beside a teacher's own documents, but
  // use the exact same rich-text toolbar as the marking workspace.  A saved
  // template is never attached to a submission version until the teacher
  // explicitly inserts it while grading.
  const wt2StatusChip=(value='Đã làm tốt (với band hiện tại)')=>`<span class="ipu-doc-dropdown ipu-doc-dropdown--green" contenteditable="false"><select class="ipu-doc-dropdown__select" aria-label="Chọn mức độ"><option ${value==='Đã làm tốt (với band hiện tại)'?'selected':''}>Đã làm tốt (với band hiện tại)</option><option ${value==='Cần cải thiện'?'selected':''}>Cần cải thiện</option><option ${value==='Chưa đạt yêu cầu'?'selected':''}>Chưa đạt yêu cầu</option><option ${value==='Không áp dụng'?'selected':''}>Không áp dụng</option></select></span>`;
  teacherModule?.installFeedbackTemplates(sharedScope);
  // Dropdown chips are real form controls embedded in rich text, so their
  // selected value remains usable after a template is inserted into feedback.
  const richEditorForDropdownTool=tool=>tool.closest('.feedback-template-modal')?.querySelector('#feedback-template-editor')||tool.closest('.teacher-editor')?.querySelector('#teacher-essay')||tool.closest('.document-editor')?.querySelector('#document-editor')||tool.closest('.author-editor')?.querySelector('.rich-author-content')||document.querySelector('#teacher-essay');
  const richDropdownMarkup=(config={})=>{const label=config.label||'Đã làm tốt (với band hiện tại)',options=config.options?.length?config.options:['Đã làm tốt (với band hiện tại)','Cần cải thiện','Chưa đạt yêu cầu','Không áp dụng'],colour=config.colour||'green',editing=Boolean(config.editing);return `<section class="rich-dropdown-dialog"><p class="eyebrow">SOẠN VĂN BẢN / DROPDOWN</p><h2>${editing?'Chỉnh sửa dropdown':'Tạo dropdown'}</h2><p class="muted">Mỗi lựa chọn một dòng. Bạn có thể đổi cả nội dung lẫn màu chip.</p><label>Nhãn đang chọn<input id="rich-dropdown-label" maxlength="80" value="${escape(label)}"></label><label>Các lựa chọn<textarea id="rich-dropdown-options" rows="5">${escape(options.join('\n'))}</textarea></label><label>Màu hiển thị<select id="rich-dropdown-colour"><option value="green" ${colour==='green'?'selected':''}>Xanh lá</option><option value="blue" ${colour==='blue'?'selected':''}>Xanh dương</option><option value="yellow" ${colour==='yellow'?'selected':''}>Vàng</option><option value="red" ${colour==='red'?'selected':''}>Đỏ</option></select></label><div class="modal-actions">${button('Hủy','close-modal','outline')}${button(editing?'Lưu dropdown':'Chèn dropdown','confirm-rich-dropdown','primary')}</div></section>`;};
  const createRichDropdown=(label,options,colour)=>{
    const chip=document.createElement('span');chip.className=`ipu-doc-dropdown ipu-doc-dropdown--${colour}`;chip.contentEditable='false';
    const select=document.createElement('select');select.className='ipu-doc-dropdown__select';select.setAttribute('aria-label','Dropdown trong văn bản');
    options.forEach(option=>{const item=document.createElement('option');item.textContent=option;item.selected=option===label;select.append(item);});
    if(select.selectedIndex<0)select.selectedIndex=0;
    const edit=document.createElement('button');edit.type='button';edit.className='ipu-doc-dropdown__edit';edit.dataset.action='edit-rich-dropdown';edit.title='Chỉnh sửa nội dung và màu dropdown';edit.setAttribute('aria-label','Chỉnh sửa dropdown');edit.innerHTML='<i class=ic-pen></i>';
    chip.append(select,edit);return chip;
  };
  const richDropdownConfigFromChip=chip=>{const select=chip?.querySelector('.ipu-doc-dropdown__select');return {label:select?.value||select?.options[0]?.textContent||'',options:Array.from(select?.options||[]).map(option=>option.textContent||''),colour:['green','blue','yellow','red'].find(value=>chip.classList.contains(`ipu-doc-dropdown--${value}`))||'green',editing:true};};
  const ensureRichDropdownEditControl=chip=>{if(!chip||chip.querySelector('.ipu-doc-dropdown__edit'))return;const edit=document.createElement('button');edit.type='button';edit.className='ipu-doc-dropdown__edit';edit.dataset.action='edit-rich-dropdown';edit.title='Chỉnh sửa nội dung và màu dropdown';edit.setAttribute('aria-label','Chỉnh sửa dropdown');edit.innerHTML='<i class=ic-pen></i>';chip.append(edit);};
  const insertRichDropdown=chip=>{
    const editor=state.richDropdownEditor,range=state.richDropdownRange;
    if(editor&&range&&editor.contains(range.commonAncestorContainer)){
      range.deleteContents();range.insertNode(chip);const after=document.createRange();after.setStartAfter(chip);after.collapse(true);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(after);
    }else if(editor){editor.append(chip);}
  };
  document.addEventListener('mousedown',event=>{if(event.target.closest('[data-action="insert-rich-dropdown"],[data-action="edit-rich-dropdown"]'))event.preventDefault();},true);
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action="insert-rich-dropdown"],[data-action="edit-rich-dropdown"],[data-action="confirm-rich-dropdown"]');if(!trigger)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(trigger.dataset.action==='insert-rich-dropdown'){
      const editor=richEditorForDropdownTool(trigger),selection=window.getSelection();
      state.richDropdownEditor=editor;state.richDropdownRange=selection?.rangeCount&&editor?.contains(selection.getRangeAt(0).commonAncestorContainer)?selection.getRangeAt(0).cloneRange():null;
      state.richDropdownChip=null;
      modal(richDropdownMarkup());return;
    }
    if(trigger.dataset.action==='edit-rich-dropdown'){state.richDropdownChip=trigger.closest('.ipu-doc-dropdown');modal(richDropdownMarkup(richDropdownConfigFromChip(state.richDropdownChip)));return;}
    const label=document.querySelector('#rich-dropdown-label')?.value.trim()||'',raw=document.querySelector('#rich-dropdown-options')?.value||'',colour=document.querySelector('#rich-dropdown-colour')?.value||'green';
    const options=[...new Set(raw.split('\n').map(item=>item.trim()).filter(Boolean))].slice(0,12);
    if(!label||!options.length){notify('Hãy nhập nhãn và ít nhất một lựa chọn.');return;}
    if(!options.includes(label))options.unshift(label);
    const safeColour=['green','blue','yellow','red'].includes(colour)?colour:'green',chip=createRichDropdown(label,options,safeColour);
    if(state.richDropdownChip){state.richDropdownChip.replaceWith(chip);state.richDropdownChip=null;notify('Đã cập nhật dropdown.');}else{insertRichDropdown(chip);notify('Đã chèn dropdown vào văn bản.');}
    state.richDropdownEditor=null;state.richDropdownRange=null;document.querySelector('#modal-root').innerHTML='';
  },true);
  document.addEventListener('change',event=>{
    const select=event.target.closest('.ipu-doc-dropdown__select');if(!select)return;
    Array.from(select.options).forEach(option=>option.toggleAttribute('selected',option.selected));
  },true);
  const ensureRichDropdownToolbarButton=toolbar=>{
    if(!toolbar||toolbar.querySelector('[data-action="insert-rich-dropdown"]'))return;
    const button='<button type="button" class="ipu-dropdown-tool" data-action="insert-rich-dropdown" title="Chèn dropdown như Google Docs" aria-label="Chèn dropdown"><i class=ic-down></i> Dropdown</button>';
    const tableTools=toolbar.querySelector('.ipu-table-tools');
    if(tableTools)tableTools.insertAdjacentHTML('afterend',button);else toolbar.insertAdjacentHTML('beforeend',button);
  };
  const bindWithRichDropdownTools=bind;
  bind=function(){
    bindWithRichDropdownTools();
    normalizeRichTextControls();
    document.querySelectorAll('.teacher-editor .toolbar,.speaking-toolbar,.document-editor .toolbar,.author-toolbar,.feedback-template-toolbar').forEach(ensureRichDropdownToolbarButton);
    document.querySelectorAll('.ipu-doc-dropdown').forEach(ensureRichDropdownEditControl);
  };
  // Keep the task list visible while marking: the workspace belongs to the
  // exact task selected by the teacher, so later tasks naturally move below it.
  teacherModule?.installInlineMarking(sharedScope);
  // Writing and Speaking remain their full workspaces, but they now live on a
  // page of the learner's notebook instead of opening as a disconnected screen.
  const learnerNotebookBookmarks = (studentId,classId,currentSession) => {
    const record=database.classes.find(item=>item.id===classId),count=record?.sessionCount||database.curricula[record?.curriculumId]?.sessions||42;
    const pathway=enrollmentCategory(studentId,classId)==='learning_path';
    return Array.from({length:count},(_,index)=>index+1).map(session=>{
      const list=classCurriculumTasks(classId).filter(task=>task.session===session&&(!task.pathwayOnly||pathway)),units=commitmentTaskUnits(list.filter(task=>task.commitmentEligible!==false)),done=units.filter(unit=>['submitted','late'].includes(commitmentUnitStatusFor(studentId,unit,classId))).length,tone=done===units.length&&units.length?'done':done?'started':'todo';
      return `<button type="button" class="notebook-bookmark student-notebook-ring-option student-notebook-tile is-${tone} ${session===currentSession?'active':''}" data-action="select-notebook-task-session" data-session="${session}" aria-current="${session===currentSession?'page':'false'}" aria-label="Buổi ${session}: ${done} trên ${units.length} bài đã hoàn thành"><span class="student-notebook-ring-center">B${session}</span>${learnerSessionDots(units,studentId,classId)}</button>`;
    }).join('');
  };
  const learnerNotebookTaskFrame = (task,workspace) => {
    if(state.role!=='student'||!task)return workspace;
    const studentId=currentStudentId(),classId=currentStudentClassId(),session=task.session;
    return `<section class="notebook-task-surface"><div class="notebook-task-surface__top"><button class="plain" data-action="return-to-notebook" aria-label="Quay lại Sổ tay học tập">← Sổ tay học tập</button><span>BUỔI ${session} · ${escape(sessionName(session))}</span></div><section class="learning-notebook learning-notebook--task" aria-label="Trang bài tập trong Sổ tay học tập"><nav class="learning-notebook__bookmarks" aria-label="Chọn buổi học">${learnerNotebookBookmarks(studentId,classId,session)}</nav><main class="learning-notebook__page"><div class="notebook-task-workspace">${workspace}</div></main></section></section>`;
  };
  const writingWithSubmissionMethodChoice=writing;
  writing=function(task){
    const view=writingWithSubmissionMethodChoice(task);
    if(state.role==='student'&&task?.type==='document'&&!learnerDocsState(task).unfinished)return learnerDocsLinkSurface(task);
    if(state.role!=='student'||!task||!['wt1','wt2','writing'].includes(task.type))return view;
    const studentId=currentStudentId(),classId=currentStudentClassId(),key=classTaskIdFor(classId,task),versions=database.submissions?.[studentId]?.versions?.[key]||[],latest=versions.slice().sort((a,b)=>Number(b.version)-Number(a.version))[0];
    // From 2026-12-04 learners no longer write on IPU: Writing is submitted as a
    // Google Docs link. The only exception is an unfinished draft already
    // written on IPU, which can be submitted one last time.
    const plain=html=>String(html||'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
    const draftText=plain(database.submissions?.[studentId]?.drafts?.[key]);
    const unfinishedWebDraft=Boolean(draftText)&&(!latest||(latest.metadata?.submissionMethod!=='google_docs'&&plain(latest.text)!==draftText));
    const method=unfinishedWebDraft?'ipu_editor':'google_docs',link=latest?.submittedLinkUrl||'';
    const selector=unfinishedWebDraft
      ?`<fieldset class="writing-submission-methods" data-writing-submission-methods><legend>Cách nộp bài</legend><p class="writing-docs-notice">Bạn còn một bài viết dở trên IPU: có thể nộp nốt trên IPU lần này. Từ bài sau, IPU chỉ nhận link Google Docs.</p><label><input type="radio" name="writing-submission-method" data-writing-submission-method value="ipu_editor" checked> Nộp nốt bài viết trên IPU</label><label><input type="radio" name="writing-submission-method" data-writing-submission-method value="google_docs"> Nộp link Google Docs</label></fieldset>`
      :`<fieldset class="writing-submission-methods" data-writing-submission-methods hidden><input type="radio" name="writing-submission-method" data-writing-submission-method value="google_docs" checked></fieldset>`;
    const linkField=`<label class="writing-docs-url-field" data-writing-docs-field ${method==='google_docs'?'':'hidden'}>Link Google Docs của bài viết<input id="writing-docs-link" type="url" inputmode="url" autocomplete="url" value="${escape(link)}" placeholder="https://docs.google.com/document/d/.../edit"><small>Viết bài trên Google Docs, bật chia sẻ "Bất kỳ ai có đường liên kết" với quyền Người nhận xét, rồi dán link vào đây.</small></label>`;
    return view.replace(/<div contenteditable="true" id="essay"/,`${selector}<div ${method==='google_docs'?'hidden ':''}contenteditable="true" id="essay"`).replace('<footer>',`${linkField}<footer>`);
  };
  const writingWithNotebookSurface=writing;
  writing=function(task){return learnerNotebookTaskFrame(task,writingWithNotebookSurface(task));};
  const speakingWithNotebookSurface=speaking;
  speaking=function(task){return learnerNotebookTaskFrame(task,speakingWithNotebookSurface(task));};
  const courseWithInlineTaskWorkspace=course;
  const notebookTaskWorkspace = task => {
    const mode=submissionModeFor(task);
    if(task.type==='speaking')return speakingWithNotebookSurface(task);
    if(mode==='rl_score')return rlSubmission(task);
    if(mode==='document')return documentSubmission(task);
    if(mode==='folder_link')return folderSubmission(task);
    if(mode==='resource_completion'&&slidePreviewUrl(task.resource?.url)){
      const previewUrl=slidePreviewUrl(task.resource.url);
      return `<section class="slide-viewer slide-viewer--inline"><header class="slide-viewer__heading"><div><p class="eyebrow">BUỔI ${task.session} / TÀI LIỆU</p><h2>${escape(task.title)}</h2><p>${escape(task.instructions||'Tài liệu được giao trong buổi học.')}</p></div><div class="slide-viewer__actions"><a class="btn outline" href="${escape(task.resource.url)}" target="_blank" rel="noopener">Mở tài liệu <i class=ic-ext></i></a></div></header><div class="slide-viewer__frame"><iframe src="${escape(previewUrl)}" title="${escape(task.title)}" allow="autoplay" allowfullscreen loading="lazy"></iframe></div></section>`;
    }
    return writingWithNotebookSurface(task);
  };
  course=function(){
    const base=courseWithInlineTaskWorkspace();
    if(state.role!=='student')return base;
    const template=document.createElement('template');template.innerHTML=base;
    const page=template.content.querySelector('.learning-notebook__page'),rail=template.content.querySelector('.learning-notebook__bookmark-rail');
    if(state.studentExtraInbox&&page)page.innerHTML=studentExtraInboxPage(currentStudentId(),currentStudentClassId());
    if(rail&&!rail.querySelector('.notebook-bookmark--extra'))rail.insertAdjacentHTML('afterbegin',studentExtraButton(currentStudentId(),currentStudentClassId(),Boolean(state.studentExtraInbox)));
    const heading=template.content.querySelector('.notebook-course-heading'),extraButton=rail?.querySelector('.notebook-bookmark--extra'),resourceButton=heading?.querySelector('.notebook-resource-button');
    if(heading&&extraButton){let actions=heading.querySelector('.notebook-course-actions');if(!actions){actions=document.createElement('div');actions.className='notebook-course-actions';heading.append(actions);}actions.append(extraButton);if(resourceButton)actions.append(resourceButton);}
    if(!state.studentExtraInbox&&state.notebookTaskId){const task=taskById(state.notebookTaskId);if(task&&page){const workspace=notebookTaskWorkspace(task);page.insertAdjacentHTML('beforeend',`<section class="notebook-inline-task" aria-label="Nội dung bài tập"><div class="notebook-inline-task__workspace">${workspace}</div></section>`);}}
    return template.innerHTML;
  };
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-action]');if(!trigger)return;
    if(trigger.dataset.action==='open-dashboard-notebook-session'){
      event.preventDefault();event.stopImmediatePropagation();
      const classId=currentStudentClassId(),studentId=currentStudentId(),session=Number(trigger.dataset.session);
      if(!classId||!Number.isInteger(session)||session<1)return;
      state.studentExtraInbox=false;state.studentExtraCompose=false;state.studentExtraViewing='';state.notebookTaskId='';
      rememberNotebookPage(studentId,classId,session);go('course');return;
    }
    if(trigger.dataset.action==='open-held-notebook-session'){
      event.preventDefault();event.stopImmediatePropagation();
      const classId=currentStudentClassId(),studentId=currentStudentId(),session=Number(trigger.dataset.session),dates=sessionDates(classId);
      if(!Number.isInteger(session)||session<1||session>dates.length||notebookDateFormatter.format(dates[session-1])>=notebookDayKey())return;
      state.studentExtraInbox=false;state.studentExtraCompose=false;state.studentExtraViewing='';state.notebookTaskId='';
      rememberNotebookPage(studentId,classId,session);go('course');return;
    }
    if(trigger.dataset.action==='return-to-notebook'){
      event.preventDefault();event.stopImmediatePropagation();
      const classId=currentStudentClassId(),studentId=currentStudentId(),task=taskById(state.params.id);if(task)rememberNotebookPage(studentId,classId,task.session);
      go('course');return;
    }
    if(trigger.dataset.action==='select-notebook-task-session'&&['writing','speaking'].includes(state.route)){
      event.preventDefault();event.stopImmediatePropagation();
      const classId=currentStudentClassId(),studentId=currentStudentId(),session=Number(trigger.dataset.session);rememberNotebookPage(studentId,classId,session);go('course');
    }
  },true);
  document.head.insertAdjacentHTML('beforeend','<style id="feedback-template-style">.feedback-template-library{margin-top:28px;padding:22px;border:1px solid #d5e4f5;border-radius:18px;background:#f8fbff}.feedback-template-library>header{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;margin-bottom:14px}.feedback-template-library h2{margin:3px 0;color:#173b69}.feedback-template-library p{margin:0;color:#667d99}.feedback-template-list{display:grid;gap:10px}.feedback-template-card{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 16px;border:1px solid #d9e5f2;border-radius:13px;background:#fff}.feedback-template-card h3{margin:7px 0 3px;color:#1b3559;font-size:16px}.feedback-template-card small{color:#71849b}.feedback-template-card__actions{display:flex;gap:7px;flex-wrap:wrap}.feedback-template-modal{min-width:min(760px,calc(100vw - 56px))}.feedback-template-modal label{display:grid;gap:6px;margin:13px 0;color:#344d6e;font-size:13px;font-weight:800}.feedback-template-modal input,.feedback-template-modal select{width:100%;box-sizing:border-box;padding:11px 12px;border:1px solid #c9dbef;border-radius:10px;font:inherit}.feedback-template-toolbar{margin:17px 0 0;border:1px solid #d6e3f0;border-radius:12px;background:#f8fbff}.feedback-template-editor{min-height:270px;padding:20px;border:1px solid #d6e3f0;border-top:0;border-radius:0 0 12px 12px;background:#fff;color:#1b2e49;font-size:16px;line-height:1.65;outline:0}.feedback-template-editor:empty:before{content:attr(data-placeholder);color:#93a5b8}.feedback-template-picker__list{display:grid;gap:9px;margin:18px 0}.feedback-template-picker__list>button{display:flex;align-items:center;justify-content:space-between;gap:15px;width:100%;padding:14px 15px;border:1px solid #d5e2f0;border-radius:12px;background:#fff;color:#18385e;text-align:left;cursor:pointer}.feedback-template-picker__list>button:hover{border-color:#76b8f2;background:#f2f8ff}.feedback-template-picker__list span{display:grid;gap:4px}.feedback-template-picker__list small{color:#71849b}.feedback-template-picker__list em{color:#0a5ca8;font-style:normal;font-weight:800}.marking-template-action{display:flex;justify-content:flex-end;margin:0 0 18px}@media(max-width:760px){.feedback-template-library>header,.feedback-template-card{align-items:flex-start;flex-direction:column}.feedback-template-modal{min-width:0}.marking-template-action{margin:0 0 14px;justify-content:flex-start}}</style>');
  // Theo học viên: learner list → all tasks → the selected marking workspace.
  // Keep the task list narrow and vertical so it remains useful for a full class.
  teacherModule?.installMarkingViewSwitch(sharedScope);
  const cursorLightQuery=window.matchMedia('(hover: hover) and (pointer: fine)');
  const reducedMotionQuery=window.matchMedia('(prefers-reduced-motion: reduce)');
  if(cursorLightQuery.matches&&!reducedMotionQuery.matches){
    const lightRoot=document.documentElement;
    let targetX=window.innerWidth/2,targetY=window.innerHeight/2,currentX=targetX,currentY=targetY,lightFrame=0;
    const animateCursorLight=()=>{
      lightFrame=0;
      currentX+=(targetX-currentX)*.14;
      currentY+=(targetY-currentY)*.14;
      lightRoot.style.setProperty('--ipu-pointer-x',`${currentX.toFixed(1)}px`);
      lightRoot.style.setProperty('--ipu-pointer-y',`${currentY.toFixed(1)}px`);
      if(Math.abs(targetX-currentX)>.35||Math.abs(targetY-currentY)>.35)lightFrame=requestAnimationFrame(animateCursorLight);
    };
    const hideCursorLight=()=>{
      lightRoot.style.setProperty('--ipu-pointer-opacity','0');
      document.querySelector('.ipu-login .login-form-panel')?.style.setProperty('--ipu-login-pointer-opacity','0');
    };
    document.addEventListener('pointermove',event=>{
      if(event.pointerType==='touch')return;
      targetX=event.clientX;targetY=event.clientY;
      lightRoot.style.setProperty('--ipu-pointer-opacity','1');
      if(!lightFrame)lightFrame=requestAnimationFrame(animateCursorLight);
      const loginPanel=document.querySelector('.ipu-login .login-form-panel');
      if(loginPanel){
        const bounds=loginPanel.getBoundingClientRect();
        const inside=event.clientX>=bounds.left&&event.clientX<=bounds.right&&event.clientY>=bounds.top&&event.clientY<=bounds.bottom;
        loginPanel.style.setProperty('--ipu-login-pointer-opacity',inside?'1':'0');
        if(inside){
          loginPanel.style.setProperty('--ipu-login-pointer-x',`${(event.clientX-bounds.left).toFixed(1)}px`);
          loginPanel.style.setProperty('--ipu-login-pointer-y',`${(event.clientY-bounds.top).toFixed(1)}px`);
        }
      }
    },{passive:true});
    document.addEventListener('pointerleave',hideCursorLight,{passive:true});
    window.addEventListener('blur',hideCursorLight,{passive:true});
    reducedMotionQuery.addEventListener?.('change',event=>{if(event.matches){if(lightFrame)cancelAnimationFrame(lightFrame);lightFrame=0;hideCursorLight();}});
  }

  document.addEventListener('pointerdown', event => {
    if (event.button !== 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const control = event.target.closest?.('.shell .btn.primary, .shell .btn.outline, .shell .icon-button, .shell .notification-bell, .shell .sidebar-account, .shell .notebook-bookmark, .shell .student-course-option, .shell .marking-session-option');
    if (!control || control.disabled || control.getAttribute('aria-disabled') === 'true') return;
    if (control.matches('.notebook-bookmark')) { control.classList.remove('is-pulse'); void control.offsetWidth; control.classList.add('is-pulse'); window.setTimeout(() => control.classList.remove('is-pulse'), 480); return; }
    const bounds = control.getBoundingClientRect();
    const diameter = Math.ceil(Math.max(bounds.width, bounds.height) * 2.4);
    const ripple = document.createElement('span');
    ripple.className = `ipu-ripple${control.matches('.notebook-bookmark, .student-course-option, .marking-session-option')?' ipu-ripple--session':''}`;
    ripple.style.setProperty('--ipu-ripple-size', `${diameter}px`);
    ripple.style.left = `${event.clientX - diameter / 2}px`;
    ripple.style.top = `${event.clientY - diameter / 2}px`;
    document.body.append(ripple);
    window.setTimeout(() => ripple.remove(), 560);
  }, true);

  document.addEventListener('wheel', event => {
    if(!event.shiftKey||event.ctrlKey||event.altKey)return;
    const scroller=event.composedPath().find(node=>node instanceof HTMLElement&&node.scrollWidth>node.clientWidth+1&&['auto','scroll'].includes(getComputedStyle(node).overflowX));
    if(!scroller)return;
    const delta=Math.abs(event.deltaX)>0?event.deltaX:event.deltaY;
    if(!delta)return;
    event.preventDefault();scroller.scrollLeft+=delta;
  },{capture:true,passive:false});

  window.addEventListener('click', event => {
    const trigger=event.target.closest?.('[data-action="close-modal"]');
    if(!trigger||(event.target!==trigger&&!trigger.classList.contains('modal-close')))return;
    if(!document.querySelector('#modal-root .modal-backdrop'))return;
    event.preventDefault();event.stopImmediatePropagation();closeModalWithMotion();
  }, true);

  const pageMotionReduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tabSelectionSignature=()=>Array.from(root.querySelectorAll('.tabs')).map(tabs=>Array.from(tabs.querySelectorAll('button')).map(button=>button.classList.contains('active')||button.getAttribute('aria-selected')==='true'?'1':'0').join('')).join('|');
  const animateKpiCounts=()=>{
    root.querySelectorAll('.page .metrics > div > b').forEach(element=>{
      const original=element.textContent.trim(),match=original.match(/^([^\d-]*)(-?\d[\d.,]*)(.*)$/);
      if(!match)return;
      const [,prefix,token,suffix]=match,lastDot=token.lastIndexOf('.'),lastComma=token.lastIndexOf(','),lastSeparator=Math.max(lastDot,lastComma),tailDigits=lastSeparator<0?0:token.length-lastSeparator-1;
      const decimalMark=tailDigits>0&&tailDigits<=2?(lastDot>lastComma?'.':','):'';
      const groupMark=decimalMark?(decimalMark==='.'?',':'.'):(lastDot>=0?'.':lastComma>=0?',':'');
      const normalized=decimalMark?token.split(groupMark).join('').replace(decimalMark,'.'):token.replace(/[.,]/g,'');
      const target=Number(normalized),decimals=decimalMark?tailDigits:0;
      if(!Number.isFinite(target))return;
      const format=value=>{
        const fixed=decimals?value.toFixed(decimals):String(Math.round(value));
        let [whole,fraction]=fixed.split('.');
        if(groupMark)whole=whole.replace(/\B(?=(\d{3})+(?!\d))/g,groupMark);
        return `${prefix}${whole}${fraction?`${decimalMark}${fraction}`:''}${suffix}`;
      };
      element.textContent=format(0);
      const started=performance.now(),duration=900;
      const tick=now=>{const progress=Math.min(1,(now-started)/duration),eased=1-Math.pow(1-progress,4);element.textContent=format(target*eased);if(progress<1)requestAnimationFrame(tick);else element.textContent=original;};
      requestAnimationFrame(tick);
    });
  };
  const animateProgressBars=()=>root.querySelectorAll('.page .progress > i').forEach(fill=>{
    const target=fill.style.width;
    if(!target||target==='0%')return;
    fill.style.transition='none';fill.style.width='0%';
    requestAnimationFrame(()=>{fill.style.transition='width 1100ms cubic-bezier(.18,.72,.2,1), box-shadow 700ms ease';fill.style.width=target;});
    window.setTimeout(()=>fill.style.removeProperty('transition'),1200);
  });
  const animatePageBlocks=()=>{
    if(pageMotionReduced())return;
    const page=root.querySelector('.shell .page');if(!page)return;
    let blocks=Array.from(page.children).filter(element=>!element.hidden);
    if(blocks.length===1&&blocks[0].children.length>1)blocks=Array.from(blocks[0].children).filter(element=>!element.hidden);
    blocks.slice(0,12).forEach((element,index)=>{element.classList.add('ipu-enter-block');element.style.setProperty('--ipu-enter-index',String(index));});
    const currentBlocks=blocks.slice(0,12);
    window.setTimeout(()=>currentBlocks.forEach(element=>{element.classList.remove('ipu-enter-block');element.style.removeProperty('--ipu-enter-index');}),1500);
  };
  const animateTabPanels=()=>{
    if(pageMotionReduced())return;
    root.querySelectorAll('.tabs').forEach(tabs=>{
      const toolbar=tabs.closest('.class-toolbar'),panel=toolbar?toolbar.nextElementSibling:tabs.nextElementSibling;
      if(!panel||panel.classList.contains('tabs'))return;
      panel.classList.remove('ipu-tab-content-enter');void panel.offsetWidth;panel.classList.add('ipu-tab-content-enter');
      window.setTimeout(()=>panel.classList.remove('ipu-tab-content-enter'),420);
    });
  };
  let lastRenderedRouteKey=null;

  const renderWithRoleTheme = render;
  render = function(...args) {
    const tabBefore=tabSelectionSignature();
    document.documentElement.dataset.ipuRole = state.role || 'student';
    const result=renderWithRoleTheme.apply(this, args);
    const routeKey=`${state.route}|${JSON.stringify(state.params||{})}`,routeChanged=routeKey!==lastRenderedRouteKey,tabChanged=tabBefore!==tabSelectionSignature();
    if(routeChanged){animatePageBlocks();animateKpiCounts();animateProgressBars();}
    else if(tabChanged)animateTabPanels();
    lastRenderedRouteKey=routeKey;
    return result;
  };
  const renderWithProgressSessionFocus=render;
  render=function(...args){
    const result=renderWithProgressSessionFocus.apply(this,args);
    if(state.route==='class-progress'&&state.classProgressMode==='session')requestAnimationFrame(()=>{
      const scroller=root.querySelector('.advisor-progress-session-columns'),session=Number(state.classProgressFocusSession),column=scroller?.querySelector(`[data-session-column="${session}"]`);
      if(!scroller||!column)return;
      const left=column.getBoundingClientRect().left-scroller.getBoundingClientRect().left+scroller.scrollLeft-(scroller.clientWidth-column.clientWidth)/2;
      const previousBehavior=scroller.style.scrollBehavior;scroller.style.scrollBehavior='auto';scroller.scrollLeft=Math.max(0,Math.min(left,scroller.scrollWidth-scroller.clientWidth));scroller.style.scrollBehavior=previousBehavior;
    });
    if(state.route==='class-progress'&&state.classProgressMode==='overview')requestAnimationFrame(()=>{
      const scroller=root.querySelector('.class-overview-scroll'),session=Number(state.classOverviewFocusSession),cell=scroller?.querySelector(`.class-overview-session[data-session="${session}"]`);
      if(!scroller||!cell)return;
      const top=cell.getBoundingClientRect().top-scroller.getBoundingClientRect().top+scroller.scrollTop-(scroller.clientHeight-cell.clientHeight)/2;
      const previousBehavior=scroller.style.scrollBehavior;scroller.style.scrollBehavior='auto';scroller.scrollTop=Math.max(0,Math.min(top,scroller.scrollHeight-scroller.clientHeight));scroller.style.scrollBehavior=previousBehavior;
    });
    return result;
  };
  const renderWithNotebookSessionFocus=render;
  render=function(...args){
    const result=renderWithNotebookSessionFocus.apply(this,args);
    if(state.role==='student'&&state.route==='course'&&!state.studentExtraInbox)requestAnimationFrame(()=>{
      const rail=root.querySelector('.learning-notebook__bookmarks'),active=rail?.querySelector('.notebook-bookmark.active');
      if(!rail||!active)return;
      const railBox=rail.getBoundingClientRect(),activeBox=active.getBoundingClientRect();
      if(rail.scrollHeight>rail.clientHeight+1)rail.scrollTop+=activeBox.top-railBox.top-(rail.clientHeight-activeBox.height)/2;
      else if(rail.scrollWidth>rail.clientWidth+1)rail.scrollLeft+=activeBox.left-railBox.left-(rail.clientWidth-activeBox.width)/2;
    });
    return result;
  };
  // Slide-completion assignments use the Writing marking workspace, while
  // their authored prompt remains task data and is never persisted as learner
  // answer text. This keeps teacher edits scoped to the submitted response.
  teacherModule?.installSlideMarking(sharedScope);
  const studentSubmissionStatusCopy=(task,status)=>{
    if(!task)return {label:'Chưa nộp bài',tone:'idle'};
    const value=status||submissionStatusFor(currentStudentId(),task,currentStudentClassId());
    if(value==='late'){const marked=markingStatusFor(currentStudentId(),task.id,currentStudentClassId());return marked?.external?{label:'Đã chấm trên Docs · nộp trễ',tone:'done'}:{label:'Đã nộp trễ · chờ chấm',tone:'late'};}
    if(value==='submitted'){const marked=markingStatusFor(currentStudentId(),task.id,currentStudentClassId());return marked?.publishedAt
      ?{label:marked.external?'Đã chấm trên Google Docs':'Đã có feedback',tone:'done'}:{label:'Đã nộp · chờ chấm',tone:'submitted'};}
    if(value==='not_applicable')return {label:'Không cần nộp',tone:'idle'};
    return {label:'Chưa nộp bài',tone:'idle'};
  };
  window.ipuUpdateStudentSubmissionStatus=(task,status)=>{
    const target=root.querySelector('[data-student-submission-status]');if(!task||!target)return;
    const view=studentSubmissionStatusCopy(task,status);target.textContent=view.label;target.dataset.status=view.tone;
  };
  const updateStudentSubmitPanel=(panel,task)=>{
    const target=panel.querySelector('[data-student-submission-status]');if(!target)return;
    if(!task){target.textContent='Chưa nộp bài';target.dataset.status='idle';return;}
    const view=studentSubmissionStatusCopy(task);target.textContent=view.label;target.dataset.status=view.tone;
  };
  const actionRow=(button,label)=>{
    if(!button)return null;
    const row=document.createElement('div');row.className='student-workspace-action-row';
    if(label){const caption=document.createElement('small');caption.textContent=label;row.append(caption);}
    row.append(button);return row;
  };
  const makeStudentActionPanel=(task,draftStatus,saveButton,submitButton)=>{
    const panel=document.createElement('aside');panel.className='student-workspace-actions';
    const statusRow=document.createElement('div');statusRow.className='student-workspace-submission-status';
    const label=document.createElement('small');label.textContent='TÌNH TRẠNG NỘP BÀI';
    const value=document.createElement('b');value.dataset.studentSubmissionStatus='';
    const draft=draftStatus||document.createElement('small');draft.classList.add('student-workspace-draft-status');draft.dataset.studentDraftStatus='';
    statusRow.append(label,value,draft);panel.append(statusRow);
    const saveRow=actionRow(saveButton,'LƯU NHÁP');if(saveRow)panel.append(saveRow);
    const submitRow=actionRow(submitButton,'GỬI BÀI');if(submitRow)panel.append(submitRow);
    updateStudentSubmitPanel(panel,task);return panel;
  };
  const applyStudentWritingLayout=()=>{
    if(state.role!=='student'||!(state.route==='writing'||(state.route==='course'&&state.notebookTaskId)))return;
    const editor=root.querySelector('.editor:not(.document-editor):not(.student-extra-writing-editor)'),answer=editor?.querySelector('#essay');
    if(!editor||!answer||editor.dataset.studentWorkspaceReady)return;
    editor.dataset.studentWorkspaceReady='true';answer.setAttribute('contenteditable','plaintext-only');
    const oldToolbar=editor.querySelector(':scope > .toolbar'),footer=editor.querySelector(':scope > footer');
    const saved=footer?.querySelector('#saved'),count=footer?.querySelector('#word-count'),hint=footer?.querySelector('#word-hint');
    const saveButton=footer?.querySelector('[data-action="save-draft"]'),submitButton=footer?.querySelector('[data-action="submit-writing"]');
    const methodChoice=editor.querySelector('[data-writing-submission-methods]'),docsField=editor.querySelector('[data-writing-docs-field]');
    const header=document.createElement('header');header.className='student-workspace-editor-head';
    const title=document.createElement('b');title.textContent='Bài làm của bạn';header.append(title);
    if(count){count.classList.add('student-workspace-word-count');header.append(count);}
    if(hint)header.append(hint);
    const docsSelected=methodChoice?.querySelector('[data-writing-submission-method]:checked')?.value==='google_docs';
    if(docsSelected){answer.hidden=true;if(count)count.hidden=true;if(hint)hint.hidden=true;}
    oldToolbar?.remove();footer?.remove();
    if(saved){saved.dataset.studentDraftStatus='';saved.classList.add('student-workspace-draft-status');saved.textContent=answer.innerText.trim()?'Nháp đã lưu trên IPU':'Chưa có nháp được lưu';}
    const main=document.createElement('section');main.className='student-workspace-main';main.append(header);if(methodChoice)main.append(methodChoice);main.append(answer);if(docsField)main.append(docsField);
    const task=taskById(submitButton?.dataset.id||saveButton?.dataset.id||(state.route==='course'?state.notebookTaskId:state.params.id)),panel=makeStudentActionPanel(task,saved,saveButton,submitButton);
    if(docsSelected&&['wt1','wt2','writing'].includes(task?.type)){const saveRow=panel.querySelector('[data-action="save-draft"]')?.closest('.student-workspace-action-row');if(saveRow)saveRow.hidden=true;}
    const split=document.createElement('div');split.className='student-workspace-split';split.append(main,panel);editor.replaceChildren(split);
  };
  let studentDocumentDraftTimer=0;
  const applyStudentDocumentLayout=()=>{
    if(state.role!=='student'||!(state.route==='document-submission'||(state.route==='course'&&state.notebookTaskId)))return;
    const editor=root.querySelector('.document-editor'),answer=editor?.querySelector('#slide-answer,#document-editor');
    if(!editor||!answer||editor.dataset.studentWorkspaceReady)return;
    editor.dataset.studentWorkspaceReady='true';answer.setAttribute('contenteditable','plaintext-only');
    editor.querySelector(':scope > .toolbar')?.remove();
    if(editor.classList.contains('document-editor--slide-completion'))editor.querySelectorAll('.toolbar,.author-toolbar,.rich-author-toolbar,[data-author-toolbar]').forEach(toolbar=>toolbar.remove());
    const footer=editor.querySelector(':scope > footer'),draftStatus=footer?.querySelector('#document-saved');
    const saveButton=footer?.querySelector('[data-action="save-document"]'),submitButton=footer?.querySelector('[data-action="submit-document"]');footer?.remove();
    if(draftStatus){draftStatus.dataset.studentDraftStatus='';draftStatus.classList.add('student-workspace-draft-status');draftStatus.textContent=answer.innerText.trim()?'Nháp đã lưu trên IPU':'Chưa có nháp được lưu';}
    const main=document.createElement('section');main.className='student-workspace-main';
    const header=document.createElement('header');header.className='student-workspace-editor-head';const title=document.createElement('b');title.textContent='Bài làm của bạn';header.append(title);main.append(header);
    [...editor.children].forEach(child=>main.append(child));
    const task=taskById(submitButton?.dataset.id||saveButton?.dataset.id||(state.route==='course'?state.notebookTaskId:state.params.id)),panel=makeStudentActionPanel(task,draftStatus,saveButton,submitButton);
    const split=document.createElement('div');split.className='student-workspace-split';split.append(main,panel);editor.replaceChildren(split);
    answer.addEventListener('input',()=>{
      clearTimeout(studentDocumentDraftTimer);if(draftStatus)draftStatus.textContent='Có thay đổi · đang lưu…';
      studentDocumentDraftTimer=window.setTimeout(async()=>{
        try{await persistStudentWork(task,{mode:'draft',contentHtml:answer.innerHTML.trim()});if(draftStatus)draftStatus.textContent='Nháp đã lưu trên IPU';}
        catch(error){if(draftStatus)draftStatus.textContent='Chưa lưu được · thử lại';console.warn('Không thể tự lưu bài nháp:',error);}
      },700);
    });
  };
  const applyStudentExtraWritingLayout=()=>{
    if(state.role!=='student'||state.route!=='course'||!state.studentExtraInbox||!state.studentExtraCompose)return;
    const editor=root.querySelector('.student-extra-writing-editor'),answer=editor?.querySelector('#essay');
    if(!editor||!answer||editor.dataset.studentWorkspaceReady)return;
    editor.dataset.studentWorkspaceReady='true';answer.setAttribute('contenteditable','plaintext-only');
    editor.querySelector(':scope > .toolbar')?.remove();
    const footer=editor.querySelector(':scope > footer'),draftStatus=footer?.querySelector('[data-extra-save-status]'),count=footer?.querySelector('[data-extra-word-count]'),saveButton=footer?.querySelector('[data-action="save-student-extra-draft]');footer?.remove();
    const submitButton=root.querySelector('.student-extra-compose > footer [data-action="submit-student-extra"]');
    const cancelButton=root.querySelector('.student-extra-compose > footer [data-action="close-student-extra-compose"]');
    const head=editor.querySelector('.student-extra-writing-head');if(count)head?.append(count);
    const main=document.createElement('section');main.className='student-workspace-main student-extra-writing-main';
    [...editor.children].forEach(child=>main.append(child));main.append(answer);
    const panel=document.createElement('aside');panel.className='student-workspace-actions student-extra-writing-actions';
    const statusRow=document.createElement('div');statusRow.className='student-workspace-submission-status';
    const label=document.createElement('small');label.textContent='TÌNH TRẠNG NỘP BÀI';
    const value=document.createElement('b');value.textContent='Chưa gửi bài thêm';value.dataset.studentSubmissionStatus='';
    const status=draftStatus||document.createElement('small');status.classList.add('student-workspace-draft-status');status.dataset.studentDraftStatus='';
    statusRow.append(label,value,status);panel.append(statusRow);
    const saveRow=actionRow(saveButton,'LƯU NHÁP');if(saveRow)panel.append(saveRow);
    const submitRow=actionRow(submitButton,'GỬI BÀI');if(submitRow)panel.append(submitRow);
    const split=document.createElement('div');split.className='student-workspace-split';split.append(main,panel);editor.replaceChildren(split);
    if(cancelButton)cancelButton.closest('footer')?.replaceChildren(cancelButton);
  };
  document.head.insertAdjacentHTML('beforeend','<style id="student-writing-workspace-style">.student-workspace-split{display:grid;grid-template-columns:minmax(0,1fr) 220px;align-items:stretch;gap:0;min-width:0}.student-workspace-main{display:grid;align-content:start;gap:12px;min-width:0;padding:16px}.student-workspace-editor-head{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:32px;color:#203b5e}.student-workspace-word-count{margin-left:auto;color:#667b96;font-size:12px}.student-workspace-editor-head small{color:#71849b}.student-workspace-main .essay,.student-workspace-main #slide-answer,.student-workspace-main #document-editor{min-width:0;box-sizing:border-box}.student-workspace-actions{display:grid;grid-template-rows:minmax(96px,auto) auto auto;align-content:start;gap:10px;padding:16px;border-left:1px solid #dbe5f1;background:#f7faff}.student-workspace-submission-status{display:grid;align-content:center;gap:6px;min-height:88px;padding:12px;border:1px solid #d8e5f2;border-radius:12px;background:#fff}.student-workspace-submission-status>small:first-child,.student-workspace-action-row>small{color:#71849b;font-size:12px;font-weight:850;letter-spacing:.04em}.student-workspace-submission-status>b{color:#334f70;font-size:14px;line-height:1.35}.student-workspace-submission-status>b[data-status="submitted"]{color:#0b6b3a}.student-workspace-submission-status>b[data-status="late"]{color:#b45309}.student-workspace-submission-status>b[data-status="done"]{color:#0759a2}.student-workspace-draft-status{color:#75869b;font-size:12px;line-height:1.35}.student-workspace-action-row{display:grid;gap:6px}.student-workspace-action-row .btn{width:100%;min-height:42px;justify-content:center;white-space:normal}.student-workspace-action-row [data-action="submit-writing"],.student-workspace-action-row [data-action="submit-document"],.student-workspace-action-row [data-action="submit-student-extra"]{min-height:48px;font-weight:850}.student-workspace-main .toolbar,.student-extra-writing-editor>.toolbar{display:none!important}.document-editor .student-workspace-main{gap:14px}.document-editor .student-workspace-actions{align-self:stretch}.document-editor--slide .student-workspace-main{gap:0}.document-editor--slide .student-workspace-editor-head{padding:12px 16px 0}.slide-answer-composer{border:0;background:transparent}.slide-answer-prompt{border:1px solid #d5e3f3;border-radius:12px}.slide-answer-editor{margin-top:12px;border:1px solid #d5e3f3;border-radius:12px;min-height:360px}.student-extra-writing-editor .student-workspace-main{padding:0}.student-extra-writing-actions{height:max-content;align-self:stretch}.student-extra-writing-actions [data-action="submit-student-extra"]{background:#ff4b0b;border-color:#ff4b0b;color:#fff}.student-extra-writing-actions [data-action="submit-student-extra"]:hover{background:#e9440b;border-color:#e9440b}@media(max-width:760px){.student-workspace-split{grid-template-columns:minmax(0,1fr)}.student-workspace-actions{grid-template-rows:auto auto auto;border-left:0;border-top:1px solid #dbe5f1;padding:12px;gap:8px}.student-workspace-submission-status{min-height:0}.student-workspace-main{padding:12px}.student-workspace-action-row .btn{min-height:44px}.document-editor--slide .student-workspace-editor-head{padding:12px 12px 0}}</style>');
  document.head.insertAdjacentHTML('beforeend','<style id="writing-submission-method-style">.writing-submission-methods{display:flex;flex-wrap:wrap;gap:8px 18px;margin:0;padding:12px;border:1px solid #d5e3f3;border-radius:12px;background:#f8fbff}.writing-submission-methods legend{padding:0 6px;color:#526b87;font-size:12px;font-weight:800}.writing-submission-methods label{display:flex;align-items:center;gap:7px;color:#294767;font-size:13px;font-weight:700;cursor:pointer}.writing-submission-methods input{accent-color:#0b5ca8}.writing-docs-url-field{display:grid;gap:7px;padding:12px;border:1px solid #c9dff5;border-radius:12px;background:#f4f9ff;color:#294767;font-size:13px;font-weight:750}.writing-docs-url-field input{box-sizing:border-box;width:100%;min-height:44px;padding:10px 12px;border:1px solid #cbd9ea;border-radius:9px;font:inherit;font-weight:500}.writing-docs-url-field small{color:#6e829b;font-size:12px;font-weight:500}.student-workspace-main #essay[hidden],.writing-docs-url-field[hidden]{display:none!important}.external-docs-marking{display:grid;gap:16px;max-width:760px;margin:24px auto;padding:28px;border:1px solid #d6e4f2;border-radius:18px;background:#fff;box-shadow:0 12px 32px #193b5b12}.external-docs-marking h1{margin:0;color:#203b5e}.external-docs-marking p{margin:0;line-height:1.6;color:#506984}.external-docs-marking__version,.external-docs-marking__versions{display:flex;flex-wrap:wrap;align-items:center;gap:10px}.external-docs-marking__open{justify-self:start}.external-docs-marking>.btn{justify-self:start}.external-docs-marking .chip{padding:6px 10px;border-radius:999px;background:#eef5ff;color:#285a91;font-size:12px;font-weight:750}@media(max-width:650px){.writing-submission-methods{display:grid}.external-docs-marking{margin:12px;padding:18px}}</style>');
  document.addEventListener('change',event=>{
    if(!event.target.matches('[data-writing-submission-method]'))return;
    const useDocs=event.target.value==='google_docs',essay=document.querySelector('#essay'),docsField=document.querySelector('[data-writing-docs-field]'),wordCount=document.querySelector('.student-workspace-word-count'),hint=document.querySelector('#word-hint');
    if(essay)essay.hidden=useDocs;if(docsField)docsField.hidden=!useDocs;if(wordCount)wordCount.hidden=useDocs;if(hint)hint.hidden=useDocs;const saveRow=document.querySelector('[data-action="save-draft"]')?.closest('.student-workspace-action-row');if(saveRow)saveRow.hidden=useDocs;
  },true);
  const renderWithStudentComposerLayout=render;
  render=function(...args){
    const result=renderWithStudentComposerLayout.apply(this,args);
    applyStudentWritingLayout();applyStudentDocumentLayout();applyStudentExtraWritingLayout();
    return result;
  };
  document.head.insertAdjacentHTML('beforeend','<style id="slide-completion-surface-style">.document-editor--slide-completion{overflow:hidden;border:1px solid #d5e3f3;border-radius:16px;background:#fff}.document-editor--slide-completion .slide-answer-composer{overflow:hidden;border:1px solid #d4e0ef;border-radius:12px;background:#fff}.document-editor--slide-completion .slide-answer-prompt{padding:18px 20px;background:#fff7eb;color:#263b59;line-height:1.65}.document-editor--slide-completion .slide-answer-prompt>small{display:block;margin:0 0 10px;color:#aa4d12;font-size:12px;font-weight:850;letter-spacing:.06em}.document-editor--slide-completion .slide-answer-prompt>div{overflow-wrap:anywhere}.document-editor--slide-completion .slide-answer-prompt img.ipu-task-template-image{max-width:min(100%,200px)!important;max-height:130px;width:auto;height:auto!important;margin:8px 0;padding:4px;border:1px solid #d5e3f3;border-radius:9px;background:#fff;object-fit:contain;cursor:zoom-in;box-shadow:0 2px 7px rgba(24,58,89,.08);transition:transform .16s ease,box-shadow .16s ease}.document-editor--slide-completion .slide-answer-prompt img.ipu-task-template-image:hover,.document-editor--slide-completion .slide-answer-prompt img.ipu-task-template-image:focus-visible{transform:scale(1.025);box-shadow:0 5px 14px rgba(24,58,89,.16);outline:2px solid #78b4e5;outline-offset:2px}.document-editor--slide-completion .slide-answer-editor{min-height:360px;padding:18px 20px;border:0;border-top:1px solid #d7e2f0;border-radius:0;background:#fff;outline:0;line-height:1.7}.document-editor--slide-completion .slide-answer-editor:empty:before{content:attr(data-placeholder);color:#9aa9bd}.mark-context--slide{overflow:auto}.mark-context-slide-prompt{max-height:45vh;overflow:auto;margin-top:10px;padding:12px;border:1px solid #d8e4f2;border-radius:10px;background:#fff;line-height:1.6;overflow-wrap:anywhere}.mark-context-slide-prompt img{max-width:100%;height:auto}@media(max-width:640px){.document-editor--slide-completion .slide-answer-prompt{padding:14px}.document-editor--slide-completion .slide-answer-prompt img.ipu-task-template-image{max-width:min(100%,180px)!important;max-height:118px}}</style>');
  document.head.insertAdjacentHTML('beforeend','<style id="slide-prompt-image-normalize">.document-editor--slide-completion .slide-answer-prompt .slide-answer-prompt-gallery{display:flex;flex-direction:row;flex-wrap:wrap;align-items:flex-start;gap:10px;width:100%;margin-top:8px}.document-editor--slide-completion .slide-answer-prompt .slide-answer-prompt-gallery img{display:block!important;flex:0 1 auto;width:auto!important;height:auto!important;max-width:min(100%,200px)!important;max-height:130px!important;margin:0;padding:4px;border:1px solid #d5e3f3;border-radius:9px;background:#fff;object-fit:contain;cursor:zoom-in;box-shadow:0 2px 7px rgba(24,58,89,.08);transition:transform .16s ease,box-shadow .16s ease}.document-editor--slide-completion .slide-answer-prompt .slide-answer-prompt-gallery img:hover,.document-editor--slide-completion .slide-answer-prompt .slide-answer-prompt-gallery img:focus-visible{transform:scale(1.025);box-shadow:0 5px 14px rgba(24,58,89,.16);outline:2px solid #78b4e5;outline-offset:2px}@media(max-width:640px){.document-editor--slide-completion .slide-answer-prompt .slide-answer-prompt-gallery img{max-width:min(100%,180px)!important;max-height:118px!important}}</style>');
  const openSlidePromptImage=image=>{if(!image)return;const source=image.currentSrc||image.src,alt=image.alt||'Ảnh đề bài';modal(`<h2>${escape(alt)}</h2><img class="zoomed-task-prompt-image" src="${escape(source)}" alt="${escape(alt)}">`);};
  document.addEventListener('click',event=>{const image=event.target.closest?.('.document-editor--slide-completion .slide-answer-prompt img');if(!image||state.role!=='student')return;event.preventDefault();event.stopImmediatePropagation();openSlidePromptImage(image);},true);
  document.addEventListener('keydown',event=>{const image=event.target.closest?.('.document-editor--slide-completion .slide-answer-prompt img');if(!image||state.role!=='student'||!['Enter',' '].includes(event.key))return;event.preventDefault();event.stopImmediatePropagation();openSlidePromptImage(image);},true);
  if(!history.state?.route) history.replaceState({role:state.role,route:state.route,params:state.params},'',routeUrl(state.route,state.params));
  render();
}
