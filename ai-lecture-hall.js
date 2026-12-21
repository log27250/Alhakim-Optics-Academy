/* HAKIM OPTICS ACADEMY — AI Lecture Hall (additive feature) */
(function(){
  'use strict';
  const CACHE_KEY='hakim_ai_lecture_videos_v1';
  let videoRows=[];
  let selectedDepartment='';
  let selectedLesson='';
  const safe = value => typeof esc==='function' ? esc(String(value??'')) : String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const published = lesson => String(lesson?.status||'').toLowerCase()==='published' && !lesson?.review_required;
  function lessonsFor(dept){
    const topicIds=new Set((dept.curriculum_topics||[]).map(t=>String(t.id)));
    return (DB?.lessons||[]).filter(l=>published(l)&&(String(l.department_code||'')===String(dept.code)||topicIds.has(String(l.topic_id)))).sort((a,b)=>Number(a.display_order||0)-Number(b.display_order||0)||String(a.title_en||'').localeCompare(String(b.title_en||'')));
  }
  function readCache(){
    try{const v=JSON.parse(localStorage.getItem(CACHE_KEY)||'[]');return Array.isArray(v)?v:[]}catch(_){return []}
  }
  async function loadVideos(){
    videoRows=readCache();
    if(!navigator.onLine)return videoRows;
    try{
      const rows=await rest('academy_ai_lecture_videos',isAdmin()?'select=*&order=updated_at.desc':'select=*&status=eq.published');
      videoRows=Array.isArray(rows)?rows:[];
      try{localStorage.setItem(CACHE_KEY,JSON.stringify(videoRows))}catch(_){}
    }catch(error){console.info('AI lecture video catalogue is using its last cached copy:',error.message)}
    return videoRows;
  }
  function videoFor(lessonId){return videoRows.find(v=>String(v.lesson_id)===String(lessonId)&& (isAdmin()||v.status==='published'))||null}
  function departmentCards(){
    const departments=DB?.departments||[];
    return '<div class="ai-hall-departments">'+departments.map(d=>{
      const count=lessonsFor(d).length;
      return '<button class="ai-hall-department" type="button" onclick="window.aiHallOpenDepartment(\''+safe(d.code)+'\')"><span class="ai-hall-dept-icon">◉</span><span class="ai-hall-dept-copy"><b>'+safe(d.name_en||d.code)+'</b><small>'+safe(d.name_ar||'')+'</small><small>'+count+' محاضرة منشورة</small></span><span class="ai-hall-arrow">←</span></button>';
    }).join('')+'</div>';
  }
  function renderLessonList(dept){
    const lessons=lessonsFor(dept);
    return '<div class="ai-hall-lesson-list">'+lessons.map((l,i)=>{
      const v=videoFor(l.id);
      return '<button class="ai-hall-lesson" type="button" onclick="window.aiHallOpenLesson(\''+safe(l.id)+'\')"><span class="ai-hall-lesson-number">'+(i+1)+'</span><span class="ai-hall-lesson-copy"><b>'+safe(l.title_en)+'</b><small>'+safe(l.title_ar||'')+'</small></span><span class="ai-hall-state '+(v?.video_url?'is-ready':'is-pending')+'">'+(v?.video_url?'مشاهدة الدرس':'قيد الإعداد')+'</span></button>';
    }).join('')||'<div class="ai-hall-empty">لا توجد محاضرات منشورة في هذا القسم حالياً.</div>'+'</div>';
  }
  function lessonSlideText(lesson,video){
    const clean=value=>{const box=document.createElement('div');box.innerHTML=String(value||'');return (box.innerText||box.textContent||'').replace(/\s+/g,' ').trim()};
    const slides=[];
    if(video&&(video.narration_script_en||video.narration_script_ar)){
      const sceneParts=(value,pattern,header)=>String(value||'').split(pattern).map(x=>x.trim()).filter(Boolean).map(block=>{
        const lines=block.split(/\r?\n/);
        const title=(lines.shift()||'').replace(header,'').trim();
        return {title,text:lines.join(' ').trim()};
      });
      const en=sceneParts(video.narration_script_en,/\r?\n\s*(?=SCENE\s+\d+\s*[—-])/i,/^SCENE\s+\d+\s*[—-]\s*/i);
      const ar=sceneParts(video.narration_script_ar,/\r?\n\s*(?=المشهد\s+\d+\s*[—-])/i,/^المشهد\s+\d+\s*[—-]\s*/i);
      const count=Math.max(en.length,ar.length);
      const chunks=value=>{
        const t=String(value||'').replace(/\s+/g,' ').trim();
        if(!t)return [''];
        const sentences=t.split(/(?<=[.!?؟])\s+/).filter(Boolean),parts=[];
        let part='';
        const pushWords=sentence=>{
          const words=sentence.split(/\s+/);
          let piece='';
          words.forEach(word=>{
            if(piece&&(piece.length+word.length+1>240||piece.split(/\s+/).length>=38)){parts.push(piece);piece='';}
            piece+=(piece?' ':'')+word;
          });
          if(piece)parts.push(piece);
        };
        sentences.forEach(sentence=>{
          if(sentence.length>240||sentence.split(/\s+/).length>38){
            if(part){parts.push(part);part='';}
            pushWords(sentence);
            return;
          }
          const wordCount=sentence.split(/\s+/).length;
          if(part&&(part.length+sentence.length+1>240||part.split(/\s+/).length+wordCount>38)){parts.push(part);part='';}
          part+=(part?' ':'')+sentence;
        });
        if(part)parts.push(part);
        return parts.length?parts:[t];
      };
      for(let i=0;i<count;i++){
        const enParts=chunks(en[i]?.text||''),arParts=chunks(ar[i]?.text||'');
        const partCount=Math.max(enParts.length,arParts.length,1);
        for(let k=0;k<partCount;k++){
          slides.push({
            title:(partCount>1?(en[i]?.title||ar[i]?.title||'')+' · '+(k+1):(en[i]?.title||ar[i]?.title||'')),
            en:enParts[k]||'',ar:arParts[k]||'',
            visual:video.slide_data?.[i]?.visual||''
          });
        }
      }
      if(slides.length)return slides;
    }
    const split=value=>{
      const box=document.createElement('div');box.innerHTML=String(value||'');
      const blocks=[...box.querySelectorAll('h2,h3,h4,p,li')].map(x=>clean(x.innerHTML)).filter(x=>x.length>20);
      const raw=blocks.length?blocks:[clean(value)];
      return raw.flatMap(x=>x.length>520?x.match(/.{1,480}(?:\s|$)/g)||[x]:[x]).filter(Boolean);
    };
    const en=split(lesson.content_en||''),ar=split(lesson.content_ar||'');
    for(let i=0;i<Math.max(en.length,ar.length,1);i++){
      const english=en[i]||'',arabic=ar[i]||'';
      if(english||arabic)slides.push({en:english,ar:arabic});
    }
    const visuals=Array.isArray(video?.slide_data)?video.slide_data:[];
    slides.forEach((slide,i)=>{
      if(!slide.visual&&visuals[i]?.visual)slide.visual=visuals[i].visual;
      if(!slide.title&&visuals[i]?.title)slide.title=visuals[i].title;
    });
    return slides.length?slides:[{title:clean(lesson.title_en),en:clean(lesson.title_en),ar:clean(lesson.title_ar)}];
  }
  function renderConceptMap(slide){const labels=[...(String(slide.en||'').split(/(?<=[.!?])\s+/)),...(String(slide.ar||'').split(/(?<=[.!?؟])\s+/))].map(x=>x.trim()).filter(Boolean).slice(0,3);const nodes=labels.length?labels:['Core concept','Structure','Function'];return '<div class="ai-concept-map"><div class="ai-concept-core">'+safe(slide.title||'KEY CONCEPT')+'</div><div class="ai-concept-branches">'+nodes.map((x,i)=>'<div class="ai-concept-node"><i>'+(i+1)+'</i><span>'+safe(x.length>72?x.slice(0,69)+'…':x)+'</span></div>').join('')+'</div></div>'}
  function renderNarrationPlayers(video){
    const en=video?.narration_en_url,ar=video?.narration_ar_url;
    if(!en&&!ar)return '<div class="ai-generated-audio"><p>التعليق الصوتي المباشر المجاني يستخدم الأصوات المتاحة على جهازك. لا يرسل نص المحاضرة إلى خدمة مدفوعة ولا ينشئ ملف MP3.</p><small>اضغط تشغيل الشرح الصوتي لقراءة الشرائح بالإنجليزية ثم العربية.</small></div>';
    return '<div class="ai-generated-audio">'+(en?'<label>الشرح باللغة الإنجليزية</label><audio controls preload="none" src="'+safe(en)+'"></audio>':'')+(ar?'<label>الشرح باللغة العربية</label><audio controls preload="none" src="'+safe(ar)+'"></audio>':'')+'</div>';
  }
  function renderPlayer(lesson){
    const video=videoFor(lesson.id);
    if(video?.video_url){
      const url=(String(video.video_url||'').startsWith('https://')||String(video.video_url||'').startsWith('http://'))?video.video_url:'';
      if(!url)return '<div class="notice">رابط الفيديو غير صالح.</div>';
      return '<div class="ai-hall-player-wrap"><video class="ai-hall-player" controls playsinline preload="metadata" src="'+safe(url)+'"></video>'+renderNarrationPlayers(video)+'</div>';
    }
    return '<section class="ai-hall-pending" role="status" aria-live="polite"><span aria-hidden="true">◷</span><h3>هذه المحاضرة قريباً</h3><p>نعمل حالياً على تجهيز الفيديو والشرح المرئي لهذه المحاضرة. لم تُنشر بعد، وستظهر هنا تلقائياً عند اكتمال تجهيزها واعتمادها من إدارة الأكاديمية.</p><p><strong>المحاضرة غير متاحة للمشاهدة في الوقت الحالي.</strong></p><button class="home-return" type="button" onclick="window.aiHallOpenDepartment(\\''+safe(lesson.department_code||selectedDepartment)+'\\')">العودة إلى قائمة المحاضرات</button></section>';
    const points=value=>{const text=String(value||'').replace(/\s+/g,' ').trim();if(!text)return [];const parts=text.split(/(?<=[.!?؟])\s+/).filter(Boolean);return parts.length>1?parts:[text];};
    const list=(value,cls)=>'<ul class="'+cls+'">'+points(value).map(x=>'<li>'+safe(x)+'</li>').join('')+'</ul>';
    const visual=renderConceptMap(first);
    return '<section class="ai-classroom" aria-label="قاعة المحاضرة"><header class="ai-classroom-top"><div class="ai-classroom-brand"><b>أكاديمية الحكيم</b><small>لعلوم البصريات</small></div><h2>'+safe(lesson.title_ar||lesson.title_en||'المحاضرة')+'</h2><span class="ai-classroom-tag">قاعة المحاضرات</span></header><div class="ai-classroom-main"><div class="ai-classroom-screen"><div class="ai-classroom-slide" id="aiClassroomSlide"><div class="ai-slide-heading"><small>HAKIM OPTICS ACADEMY · SLIDE <span id="aiSlideCounter">1 / '+slides.length+'</span></small><h3>'+safe(first.title||lesson.title_en||lesson.title_ar||'')+'</h3></div><div class="ai-slide-body"><div class="ai-slide-points"><section class="ai-slide-language ai-slide-language-en"><b>KEY POINTS · ENGLISH</b>'+list(first.en,'ai-slide-en')+'</section><section class="ai-slide-language ai-slide-language-ar"><b>النقاط الأساسية · العربية</b>'+list(first.ar,'ai-slide-ar')+'</section></div>'+visual+'</div><footer>أكاديمية الحكيم لعلوم البصريات</footer></div></div></div><div class="ai-classroom-bottom"><div class="ai-classroom-nav"><button type="button" onclick="window.aiSlidePrev()">❮</button><b>الشريحة <span id="aiSlideCounterBottom">1 / '+slides.length+'</span></b><button type="button" onclick="window.aiSlideNext()">❯</button></div><div class="ai-classroom-playback"><button type="button" onclick="window.aiSlideSpeak()">▶ تشغيل الشرح الصوتي</button><button type="button" onclick="window.aiSlideStop()">■ إيقاف الصوت</button><button type="button" onclick="window.aiSlidePrev()">↶ السابقة</button><button type="button" onclick="window.aiSlideNext()">التالية ↷</button></div><div class="ai-classroom-volume">🔊 <span>الصوت المباشر المجاني من جهازك</span></div></div></section>';
  }
  async function renderAiLectureHall(deptCode,lessonId){
    selectedDepartment=deptCode||selectedDepartment;
    selectedLesson=lessonId||'';
    await loadVideos();
    const depts=DB?.departments||[];
    const dept=depts.find(d=>String(d.code)===String(selectedDepartment));
    const lesson=dept&&selectedLesson?lessonsFor(dept).find(l=>String(l.id)===String(selectedLesson)):null;
    if(lesson){activeSlides=lessonSlideText(lesson,videoFor(lesson.id));activeSlideIndex=0;
      pageShell('قاعة المحاضرات','دروس مرئية يقدمها المعلم الافتراضي للأكاديمية.', '<div class="ai-hall-toolbar"><button class="home-return" type="button" onclick="window.aiHallOpenDepartment(\''+safe(dept.code)+'\')">← العودة إلى محاضرات القسم</button><span class="ai-hall-chip">AI VIDEO LECTURE</span></div><section class="ai-hall-selected-lesson"><div class="ai-hall-lesson-heading"><small>'+safe(dept.name_en||dept.code)+'</small><h3>'+safe(lesson.title_en)+'</h3><p>'+safe(lesson.title_ar||'')+'</p></div>'+renderPlayer(lesson)+'<div class="ai-hall-note">يعرض هذا القسم نسخة الفيديو بصورة مستقلة عن نص المحاضرة الأصلي، ولا يغيّر محتوى المنهج أو الاختبارات.</div></section>');
      return;
    }
    if(dept){
      pageShell('قاعة المحاضرات',safe(dept.name_en||dept.code)+' — اختر المحاضرة التي تريد مشاهدتها.', '<div class="ai-hall-toolbar"><button class="home-return" type="button" onclick="window.aiHallOpenDepartment(\'\')">← جميع الأقسام</button><span class="ai-hall-chip">'+safe(dept.code)+'</span></div>'+renderLessonList(dept));
      return;
    }
    pageShell('قاعة المحاضرات','اختر أحد الأقسام العلمية الأربعة عشر لعرض محاضراته المرئية.', '<div class="ai-hall-intro"><span class="ai-hall-intro-icon">▶</span><div><b>نفس المنهج، بطريقة مشاهدة جديدة</b><p>اختر القسم ثم المحاضرة. ستُعرض الدروس المرئية هنا دون حذف أو استبدال المحاضرات الأصلية.</p></div></div>'+departmentCards());
  }
  function adminLessonOptions(){
    return (DB?.lessons||[]).filter(l=>published(l)||isAdmin()).sort((a,b)=>String(a.department_code||'').localeCompare(String(b.department_code||''))||Number(a.display_order||0)-Number(b.display_order||0)).map(l=>'<option value="'+safe(l.id)+'">'+safe(l.department_code||'')+' · '+safe(l.title_en||l.id)+'</option>').join('');
  }
  async function renderAiVideoAdmin(){
    if(!isAdmin()){pageShell('إدارة المحاضرات المرئية','هذه الصفحة مخصصة لإدارة الأكاديمية.', '<div class="notice">يلزم حساب إداري للدخول.</div>');return}
    await loadVideos();
    pageShell('إدارة المحاضرات المرئية','اربط كل محاضرة برابط الفيديو النهائي، والصوت، وبيانات السلايدات.', '<form id="aiVideoAdminForm" class="content-card ai-video-admin-form"><label>المحاضرة<select id="aiVideoLesson" required><option value="">اختر المحاضرة</option>'+adminLessonOptions()+'</select></label><label>رابط الفيديو النهائي MP4<input id="aiVideoUrl" type="url" placeholder="https://..." dir="ltr"></label><label>رابط الشرح الإنجليزي MP3<input id="aiAudioEnUrl" type="url" placeholder="رابط ملف MP3" dir="ltr"></label><label>رابط الشرح العربي MP3<input id="aiAudioArUrl" type="url" placeholder="رابط ملف MP3" dir="ltr"></label><label>النص العلمي الإنجليزي<textarea id="aiScriptEn" rows="4"></textarea></label><label>النص العلمي العربي<textarea id="aiScriptAr" rows="4"></textarea></label><label>صورة المعلم<input id="aiTeacherPhoto" type="text" value="./assets/founder-photo.jpg" dir="ltr"></label><label>لغة التدريس<select id="aiVideoLanguage"><option value="en-ar">الإنجليزية مع التفسير العربي</option><option value="en">الإنجليزية فقط</option><option value="ar">العربية فقط</option></select></label><label>حالة النشر<select id="aiVideoStatus"><option value="draft">مسودة — غير ظاهرة للطلاب</option><option value="published">منشورة — ظاهرة للطلاب</option></select></label><label>بيانات السلايدات بصيغة JSON (اختياري)<textarea id="aiSlideData" rows="4" dir="ltr" placeholder="[]"></textarea></label><div class="ai-video-admin-actions"><button class="primary" type="submit">حفظ بيانات الفيديو</button><span id="aiVideoAdminMessage" role="status"></span></div></form><section class="content-card"><h3>الفيديوهات المسجلة</h3><div id="aiVideoAdminList"></div></section>');
    const form=document.getElementById('aiVideoAdminForm');
    const select=document.getElementById('aiVideoLesson');
    const fill=()=>{
      const row=videoRows.find(v=>String(v.lesson_id)===String(select.value));
      document.getElementById('aiVideoUrl').value=row?.video_url||'';
      document.getElementById('aiAudioEnUrl').value=row?.narration_en_url||'';document.getElementById('aiAudioArUrl').value=row?.narration_ar_url||'';document.getElementById('aiScriptEn').value=row?.narration_script_en||'';document.getElementById('aiScriptAr').value=row?.narration_script_ar||'';
      document.getElementById('aiTeacherPhoto').value=row?.teacher_photo_url||'./assets/founder-photo.jpg';
      document.getElementById('aiVideoLanguage').value=row?.language||'en-ar';
      document.getElementById('aiVideoStatus').value=row?.status||'draft';
      document.getElementById('aiSlideData').value=JSON.stringify(row?.slide_data||[],null,2);
    };
    select.addEventListener('change',fill);
    document.getElementById('aiVideoAdminList').innerHTML=videoRows.length?'<div class="ai-video-admin-list">'+videoRows.map(v=>{const l=(DB?.lessons||[]).find(x=>String(x.id)===String(v.lesson_id));return '<div><b>'+safe(l?.title_en||v.lesson_id)+'</b><small>'+(v.status==='published'?'منشور':'مسودة')+'</small></div>'}).join('')+'</div>':'<p class="muted">لم تتم إضافة فيديوهات بعد.</p>';
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      const msg=document.getElementById('aiVideoAdminMessage');
      const lessonId=select.value;
      if(!lessonId){msg.textContent='اختر المحاضرة أولاً.';return}
      let slides=[];
      try{slides=JSON.parse(document.getElementById('aiSlideData').value||'[]');if(!Array.isArray(slides))throw new Error('يجب أن تكون بيانات السلايدات قائمة JSON.')}catch(err){msg.textContent=err.message;return}
      const videoUrl=document.getElementById('aiVideoUrl').value.trim();
      const audioEnUrl=document.getElementById('aiAudioEnUrl').value.trim();const audioArUrl=document.getElementById('aiAudioArUrl').value.trim();
      if(videoUrl&&!/^https?:\/\//i.test(videoUrl)){msg.textContent='رابط الفيديو يجب أن يبدأ بـ https://';return}
      if([audioEnUrl,audioArUrl].some(u=>u&&!/^https?:\/\//i.test(u))){msg.textContent='روابط الصوت يجب أن تبدأ بـ https://';return}
      const payload={lesson_id:lessonId,video_url:videoUrl||null,narration_url:null,narration_en_url:audioEnUrl||null,narration_ar_url:audioArUrl||null,narration_script_en:document.getElementById('aiScriptEn').value.trim(),narration_script_ar:document.getElementById('aiScriptAr').value.trim(),teacher_photo_url:document.getElementById('aiTeacherPhoto').value.trim()||'./assets/founder-photo.jpg',language:document.getElementById('aiVideoLanguage').value,status:document.getElementById('aiVideoStatus').value,slide_data:slides,updated_at:new Date().toISOString()};
      msg.textContent='جارٍ الحفظ…';
      try{
        const existing=videoRows.find(v=>String(v.lesson_id)===String(lessonId));
        const endpoint=SUPABASE_URL+'/rest/v1/academy_ai_lecture_videos'+(existing?'?lesson_id=eq.'+encodeURIComponent(lessonId):'');
        const response=await authorizedFetch(endpoint,{method:existing?'PATCH':'POST',headers:{...authHeaders(),'Content-Type':'application/json','Prefer':'return=representation'},body:JSON.stringify(payload)});
        if(!response.ok){const body=await response.json().catch(()=>({}));throw new Error(body.message||body.details||'تعذر حفظ بيانات الفيديو.')}
        const rows=await response.json().catch(()=>[]);
        const saved=Array.isArray(rows)?rows[0]:null;
        if(saved){videoRows=videoRows.filter(v=>String(v.lesson_id)!==String(lessonId));videoRows.push(saved);try{localStorage.setItem(CACHE_KEY,JSON.stringify(videoRows))}catch(_){}}
        msg.textContent='تم حفظ بيانات الفيديو. حالة النشر: '+(payload.status==='published'?'منشور':'مسودة');
        await renderAiVideoAdmin();
      }catch(err){msg.textContent=err.message}
    });
  }
  const originalShowPage=window.showPage;
  if(typeof originalShowPage==='function'){
    window.showPage=function(page){
      if(page==='video-lectures'){const params=new URLSearchParams(location.search);const lessonId=params.get('lecture')||'';const deptCode=params.get('department')||'';selectedDepartment=deptCode;selectedLesson=lessonId;return renderAiLectureHall(deptCode,lessonId)}
      if(page==='video-admin')return renderAiVideoAdmin();
      return originalShowPage.apply(this,arguments);
    };
  }
  const originalRenderHome=window.renderHome;
  if(typeof originalRenderHome==='function'){
    window.renderHome=function(){
      const result=originalRenderHome.apply(this,arguments);
      const nav=document.querySelector('.home-shortcuts');
      if(nav&&!nav.querySelector('[data-ai-video-hall]'))nav.insertAdjacentHTML('beforeend','<button type="button" data-ai-video-hall onclick="showPage(\'video-lectures\')"><span class="shortcut-number">✦</span><span class="shortcut-icon">▶</span><b>قاعة المحاضرات</b></button>');
      const deepLink=new URLSearchParams(location.search);const targetLesson=deepLink.get('lecture');
      if(targetLesson&&!window.__hakimLectureDeepLinkOpened){window.__hakimLectureDeepLinkOpened=true;setTimeout(()=>renderAiLectureHall(deepLink.get('department')||'',targetLesson),250);}
      return result;
    };
  }
  const originalRenderAdmin=window.renderAdmin;
  if(typeof originalRenderAdmin==='function'){
    window.renderAdmin=async function(){
      const result=await originalRenderAdmin.apply(this,arguments);
      const grid=document.querySelector('.admin-grid');
      if(grid&&!grid.querySelector('[data-ai-video-admin]'))grid.insertAdjacentHTML('beforeend','<button class="quick-card" data-ai-video-admin onclick="showPage(\'video-admin\')"><b>إدارة قاعة المحاضرات</b><small>ربط الفيديوهات والصوت والسلايدات بالمحاضرات الحالية دون تعديل المنهج الأصلي.</small></button>');
      return result;
    };
  }
  let activeSlideIndex=0,activeSlides=[];
  function updateSlide(){
    const stage=document.querySelector('.ai-classroom');if(!stage)return;
    const slide=activeSlides[activeSlideIndex]||{};
    const points=value=>{const t=String(value||'').replace(/\s+/g,' ').trim();if(!t)return [];const p=t.split(/(?<=[.!?؟])\s+/).filter(Boolean);return p.length>1?p:[t]};
    const makeList=(value,cls)=>'<ul class="'+cls+'">'+points(value).map(x=>'<li>'+safe(x)+'</li>').join('')+'</ul>';
    const body=stage.querySelector('.ai-slide-body');
    if(body)body.innerHTML='<div class="ai-slide-points"><section class="ai-slide-language ai-slide-language-en"><b>KEY POINTS · ENGLISH</b>'+makeList(slide.en,'ai-slide-en')+'</section><section class="ai-slide-language ai-slide-language-ar"><b>النقاط الأساسية · العربية</b>'+makeList(slide.ar,'ai-slide-ar')+'</section></div>'+renderConceptMap(slide);
    stage.querySelectorAll('#aiSlideCounter,#aiSlideCounterBottom').forEach(c=>c.textContent=(activeSlideIndex+1)+' / '+activeSlides.length);
    const title=stage.querySelector('.ai-slide-heading h3');if(title)title.textContent=slide.title||'Lecture concept';
  }
  function stopSpeech(){try{if(window.speechSynthesis)window.speechSynthesis.cancel()}catch(_){};document.querySelectorAll('.ai-generated-audio audio').forEach(p=>{try{p.pause();p.currentTime=0}catch(_){}})}
  window.aiSlideNext=()=>{if(!activeSlides.length)return;activeSlideIndex=Math.min(activeSlideIndex+1,activeSlides.length-1);stopSpeech();updateSlide()};
  window.aiSlidePrev=()=>{if(!activeSlides.length)return;activeSlideIndex=Math.max(0,activeSlideIndex-1);stopSpeech();updateSlide()};
  window.aiSlideStop=stopSpeech;
  function deviceVoice(lang){const voices=window.speechSynthesis?.getVoices?.()||[];const prefix=lang==='ar'?'ar':'en';return voices.find(v=>String(v.lang||'').toLowerCase().startsWith(prefix)&&(/female|woman|sara|zira|hoda|maged|salma/i.test(v.name||'')))||voices.find(v=>String(v.lang||'').toLowerCase().startsWith(prefix))||null;}
  window.aiSlideSpeak=()=>{
    if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window)){alert('متصفحك لا يدعم القراءة الصوتية. جرّب Chrome أو حدّث المتصفح.');return}
    stopSpeech();
    const sequence=[];
    activeSlides.forEach((slide,index)=>{if(slide.en)sequence.push({text:(index===0?'Lecture: ':'')+slide.en,lang:'en-US',slideIndex:index});if(slide.ar)sequence.push({text:slide.ar,lang:'ar',slideIndex:index});});
    if(!sequence.length){alert('لا يوجد نص متاح للقراءة في هذه المحاضرة.');return}
    let cursor=0;
    const speakNext=()=>{if(cursor>=sequence.length)return;const item=sequence[cursor++];if(activeSlideIndex!==item.slideIndex){activeSlideIndex=item.slideIndex;updateSlide()}const utterance=new SpeechSynthesisUtterance(item.text);utterance.lang=item.lang;utterance.rate=item.lang==='ar'?0.88:0.92;utterance.pitch=1;const voice=deviceVoice(item.lang==='ar'?'ar':'en');if(voice)utterance.voice=voice;utterance.onend=()=>{if(cursor<sequence.length)speakNext();};utterance.onerror=(event)=>{if(event&&event.error!=='canceled'&&event.error!=='interrupted')console.warn('Academy speech playback error:',event.error)};window.speechSynthesis.speak(utterance);};
    window.speechSynthesis.onvoiceschanged=()=>{};
    speakNext();
  };
  window.aiSlideToggleFullscreen=()=>{const el=document.querySelector('.ai-classroom');if(!el)return;if(document.fullscreenElement)document.exitFullscreen?.();else el.requestFullscreen?.()};


  window.aiHallOpenDepartment=code=>{selectedDepartment=code||'';selectedLesson='';renderAiLectureHall()};
  window.aiHallOpenLesson=id=>{selectedLesson=id||'';const d=(DB?.departments||[]).find(x=>String(x.code)===String(selectedDepartment));const l=d&&lessonsFor(d).find(x=>String(x.id)===String(selectedLesson));activeSlideIndex=0;activeSlides=l?lessonSlideText(l,videoFor(l.id)):[];renderAiLectureHall(selectedDepartment,selectedLesson)};
  window.renderAiLectureHall=renderAiLectureHall;
  window.renderAiVideoAdmin=renderAiVideoAdmin;
})();