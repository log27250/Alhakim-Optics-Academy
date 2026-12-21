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
    const suppliedSlides=Array.isArray(video?.slide_data)?video.slide_data.filter(x=>x&&typeof x==='object'):[];
    if(suppliedSlides.length){
      suppliedSlides.forEach((item,i)=>slides.push({
        title:clean(item.title||item.heading||('Slide '+(i+1))),
        en:clean(item.en||item.text_en||item.content_en||''),
        ar:clean(item.ar||item.text_ar||item.content_ar||''),
        visual:clean(item.visual||item.caption||''),
        image_url:item.image_url||item.image||'',
        image_alt:item.image_alt||item.alt||item.title||'Explanatory lecture image'
      }));
      if(slides.some(x=>x.en||x.ar||x.image_url||x.visual))return slides;
      slides.length=0;
    }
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
            visual:video.slide_data?.[i]?.visual||'',image_url:video.slide_data?.[i]?.image_url||video.slide_data?.[i]?.image||'',image_alt:video.slide_data?.[i]?.image_alt||video.slide_data?.[i]?.alt||''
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
    return '<section class="ai-hall-pending" role="status" aria-live="polite"><span aria-hidden="true">◷</span><h3>هذه المحاضرة قريباً</h3><p>نعمل حالياً على تجهيز الفيديو والشرح المرئي لهذه المحاضرة. لم تُنشر بعد، وستظهر هنا تلقائياً عند اكتمال تجهيزها واعتمادها من إدارة الأكاديمية.</p><p><strong>المحاضرة غير متاحة للمشاهدة في الوقت الحالي.</strong></p><button class="home-return" type="button" onclick="window.aiHallOpenDepartment(&quot;'+safe(lesson.department_code||selectedDepartment)+'&quot;)">العودة إلى قائمة المحاضرات</button></section>';
  }
  function renderSlideDeck(lesson,video){
    activeSlides=lessonSlideText(lesson,video);activeSlideIndex=0;
    const first=activeSlides[0]||{};
    const style='<style id="aiSlideDeckStyles">.ai-slide-deck{width:100%;max-width:1040px;margin:12px auto}.ai-slide-stage{box-sizing:border-box;width:100%;aspect-ratio:16/9;min-height:0;max-height:690px;overflow:hidden;display:flex;flex-direction:column;padding:clamp(12px,2vw,24px);border:1px solid #d8e4eb;border-radius:16px;background:#f7fafc;color:#18384f;box-shadow:0 8px 24px #10213a12}.ai-slide-top{display:flex;justify-content:space-between;gap:10px;color:#537286;font-size:11px}.ai-slide-stage h3{flex:none;margin:8px 0 10px;padding-bottom:8px;border-bottom:1px solid #dce5eb;color:#173d58;font-size:clamp(16px,2vw,23px);line-height:1.3}.ai-slide-points{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;min-height:0;flex:1}.ai-slide-language{min-width:0;overflow:auto;background:#edf3f7;border:1px solid #dbe5eb;border-radius:11px;padding:clamp(8px,1.3vw,14px);line-height:1.55}.ai-slide-language b{font-size:10px;color:#17647b}.ai-slide-language ul{padding-inline-start:18px;margin:6px 0}.ai-slide-language li{margin:0 0 5px;font-size:clamp(10px,1.1vw,14px);line-height:1.45;color:#253f53;overflow-wrap:anywhere}.ai-slide-visual{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(100px,.8fr);align-items:center;gap:10px;min-height:0;flex:1;margin-top:9px;padding:9px;border:1px solid #d7e5eb;border-radius:11px;background:linear-gradient(145deg,#e9f4f7,#f8fbfc);color:#35576a}.ai-slide-visual img{display:block;width:100%;height:100%;max-height:150px;object-fit:contain;border-radius:8px}.ai-slide-visual p{margin:0;font-size:clamp(10px,1vw,13px);line-height:1.5}.ai-slide-diagram{display:flex;align-items:center;justify-content:center;gap:6px;min-width:0}.ai-slide-diagram span{display:block;flex:1;padding:8px 5px;border:1px solid #8bb9c5;border-radius:8px;background:#fff;text-align:center;font-size:clamp(9px,.95vw,12px);line-height:1.35;overflow-wrap:anywhere}.ai-slide-diagram i{color:#24758a;font-style:normal;font-size:17px}.ai-slide-controls{display:flex;align-items:center;justify-content:center;gap:12px;margin:10px 0 5px}.ai-slide-controls button{width:42px;height:40px;border:1px solid #cbdbe4;border-radius:10px;background:#fff;color:#174d68;font-size:20px;cursor:pointer}.ai-slide-controls button:disabled{opacity:.35;cursor:default}.ai-slide-controls .ai-slide-speak{width:auto;padding:0 15px;background:#123c61;border-color:#123c61;color:#fff;font-size:12px}.ai-slide-audio-status{min-height:18px;margin:2px 0;text-align:center;color:#647d8e;font-size:11px}@media(max-width:640px){.ai-slide-stage{aspect-ratio:4/3;max-height:none;padding:10px}.ai-slide-stage h3{font-size:15px;margin:6px 0}.ai-slide-points{grid-template-columns:1fr 1fr;gap:6px}.ai-slide-language{padding:7px}.ai-slide-language b{font-size:8px}.ai-slide-language li{font-size:9px;line-height:1.35;margin-bottom:3px}.ai-slide-visual{grid-template-columns:1fr 88px;gap:6px;padding:6px}.ai-slide-visual img{max-height:105px}.ai-slide-diagram{flex-direction:column;gap:3px}.ai-slide-diagram span{width:100%;padding:4px;font-size:8px}.ai-slide-diagram i{transform:rotate(90deg);font-size:12px}.ai-slide-controls{margin:8px 0 3px;gap:9px}.ai-slide-controls button{width:40px;height:38px}.ai-slide-controls .ai-slide-speak{width:auto}}@media(max-width:380px){.ai-slide-stage{aspect-ratio:auto;min-height:310px}.ai-slide-points{grid-template-columns:1fr 1fr}.ai-slide-language li{font-size:9px}}</style>';
    return style+'<section class="ai-slide-deck" aria-label="Lecture presentation"><div class="ai-slide-stage"><div class="ai-slide-top"><span>HAKIM OPTICS ACADEMY · PRESENTATION</span><span id="aiDeckCounter">1 / '+activeSlides.length+'</span></div><h3 id="aiDeckTitle">'+safe(first.title||lesson.title_en||'Lecture')+'</h3><div id="aiDeckBody" style="display:flex;flex:1;min-height:0;flex-direction:column"></div></div><div class="ai-slide-controls"><button type="button" id="aiDeckPrev" aria-label="الشريحة السابقة" onclick="aiDeckPrev()">‹</button><button type="button" class="ai-slide-speak" onclick="aiDeckSpeak()">▶ شرح الشريحة</button><button type="button" onclick="aiDeckStop()" aria-label="إيقاف الشرح">■</button><button type="button" id="aiDeckNext" aria-label="الشريحة التالية" onclick="aiDeckNext()">›</button></div><p class="ai-slide-audio-status" id="aiDeckStatus">استخدم السهمين للتنقل بين الشرائح بالترتيب.</p></section>';
  }
  function paintSlideDeck(){
    const slide=activeSlides[activeSlideIndex]||{},body=document.getElementById('aiDeckBody');
    if(!body)return;
    const title=document.getElementById('aiDeckTitle'),counter=document.getElementById('aiDeckCounter');
    if(title)title.textContent=slide.title||'Lecture concept';
    const list=value=>'<ul>'+String(value||'').split(/(?<=[.!?؟])\\s+/).filter(Boolean).map(x=>'<li>'+safe(x)+'</li>').join('')+'</ul>';
    const imageUrl=(String(slide.image_url||'').startsWith('https://')||String(slide.image_url||'').startsWith('http://'))?String(slide.image_url):'';
    const visualText=slide.visual||'Key concept illustration';
    const terms=[String(slide.en||'').split(/(?<=[.!?])\\s+/)[0],String(slide.ar||'').split(/(?<=[.!?؟])\\s+/)[0],slide.title||''].map(x=>String(x||'').trim()).filter(Boolean);
    const diagram='<div class="ai-slide-diagram" aria-label="Concept flow">'+terms.slice(0,3).map((x,i)=>(i?'<i aria-hidden="true">→</i>':'')+'<span>'+safe(x.length>54?x.slice(0,51)+'…':x)+'</span>').join('')+'</div>';
    const visual=imageUrl?'<div class="ai-slide-visual"><img src="'+safe(imageUrl)+'" alt="'+safe(slide.image_alt||slide.title||'Explanatory lecture image')+'"><p>'+safe(visualText)+'</p></div>':'<div class="ai-slide-visual">'+diagram+'<p>'+safe(visualText)+'</p></div>';
    body.innerHTML='<div class="ai-slide-points"><section class="ai-slide-language" dir="ltr"><b>KEY POINTS · ENGLISH</b>'+list(slide.en)+'</section><section class="ai-slide-language" dir="rtl"><b>النقاط الأساسية · العربية</b>'+list(slide.ar)+'</section></div>'+visual;
    if(counter)counter.textContent=(activeSlideIndex+1)+' / '+activeSlides.length;
    const prev=document.getElementById('aiDeckPrev'),next=document.getElementById('aiDeckNext');
    if(prev)prev.disabled=activeSlideIndex===0;
    if(next)next.disabled=activeSlideIndex>=activeSlides.length-1;
  }
  function stopDeckSpeech(){if(window.speechSynthesis)window.speechSynthesis.cancel()}
  window.aiDeckGo=i=>{stopDeckSpeech();activeSlideIndex=Math.max(0,Math.min(Number(i)||0,activeSlides.length-1));paintSlideDeck()};
  window.aiDeckNext=()=>window.aiDeckGo(activeSlideIndex+1);
  window.aiDeckPrev=()=>window.aiDeckGo(activeSlideIndex-1);
  window.aiDeckStop=stopDeckSpeech;
  window.aiDeckSpeak=()=>{
    stopDeckSpeech();const slide=activeSlides[activeSlideIndex]||{},parts=[slide.en?{text:slide.en,lang:'en-US'}:null,slide.ar?{text:slide.ar,lang:'ar'}:null].filter(Boolean);
    const status=document.getElementById('aiDeckStatus');
    if(!parts.length){if(status)status.textContent='لا يوجد نص شرح لهذه الشريحة بعد.';return}
    if(!('speechSynthesis' in window)){if(status)status.textContent='متصفح الجهاز لا يدعم القراءة الصوتية.';return}
    if(status)status.textContent='يتم شرح الشريحة '+(activeSlideIndex+1)+' بالإنجليزية ثم العربية.';
    const voices=window.speechSynthesis.getVoices?window.speechSynthesis.getVoices():[];
    let i=0;const next=()=>{if(i>=parts.length){if(status)status.textContent='اكتمل شرح الشريحة '+(activeSlideIndex+1);return}const p=parts[i++],u=new SpeechSynthesisUtterance(p.text);u.lang=p.lang;u.rate=p.lang==='ar'?0.86:0.92;u.pitch=1;
      if(p.lang==='ar'){u.voice=voices.find(v=>/^ar-SD/i.test(v.lang||''))||voices.find(v=>/^ar/i.test(v.lang||''))||null;}
      else{u.voice=voices.find(v=>/^en/i.test(v.lang||''))||null;}
      u.onend=next;u.onerror=()=>{if(status)status.textContent='تعذر تشغيل الصوت؛ تحقق من أصوات الجهاز.'};window.speechSynthesis.speak(u)};next();
  };
  async function renderAiLectureHall(deptCode,lessonId){
    selectedDepartment=deptCode||selectedDepartment;
    selectedLesson=lessonId||'';
    if(!isAdmin()){
      pageShell('قاعة المحاضرات','قاعة المحاضرات المرئية قيد التجهيز.', '<section class="ai-hall-pending" role="status"><span aria-hidden="true">◷</span><h3>قاعة المحاضرات قريباً</h3><p>نعمل على استكمال الفيديوهات والشرائح والشرح الصوتي ومراجعتها قبل إتاحتها للطلاب.</p><p><strong>سيتم فتح القاعة للطلاب بعد اكتمال التجهيز والاعتماد.</strong></p><button class="home-return" type="button" onclick="showPage(\'home\')">العودة إلى الرئيسية</button></section>');
      return;
    }
    await loadVideos();
    const depts=DB?.departments||[];
    const dept=depts.find(d=>String(d.code)===String(selectedDepartment));
    const lesson=dept&&selectedLesson?lessonsFor(dept).find(l=>String(l.id)===String(selectedLesson)):null;
    if(lesson){
      const video=videoFor(lesson.id);
      const slideMarkup=renderSlideDeck(lesson,video);
      pageShell('قاعة المحاضرات','محاضرة مقسمة إلى شرائح قصيرة مع شرح صوتي لكل شريحة.', '<div class="ai-hall-toolbar"><button class="home-return" type="button" onclick="window.aiHallOpenDepartment(&quot;'+safe(dept.code)+'&quot;)">← العودة إلى محاضرات القسم</button><span class="ai-hall-chip">LECTURE SLIDES</span></div><section class="ai-hall-selected-lesson"><div class="ai-hall-lesson-heading"><small>'+safe(dept.name_en||dept.code)+'</small><h3>'+safe(lesson.title_en)+'</h3><p>'+safe(lesson.title_ar||'')+'</p></div>'+slideMarkup+(video?.video_url?'<details class="ai-hall-note"><summary>مشاهدة تسجيل الفيديو الكامل</summary>'+renderPlayer(lesson)+'</details>':'')+'<div class="ai-hall-note">كل شريحة تعرض جزءاً محدداً من المحاضرة. استخدم أرقام الصفحات للتنقل أو شغّل شرح الشريحة الحالية.</div></section>');
      setTimeout(paintSlideDeck,0);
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
    const adminRows=(DB?.lessons||[]).filter(l=>published(l)||isAdmin()).sort((a,b)=>String(a.department_code||'').localeCompare(String(b.department_code||''))||Number(a.display_order||0)-Number(b.display_order||0));
    const readyRows=adminRows.filter(l=>{const v=videoRows.find(x=>String(x.lesson_id)===String(l.id));return v?.status==='published'&&Array.isArray(v.slide_data)&&v.slide_data.length>0&&(v.narration_script_en||v.narration_script_ar||v.narration_en_url||v.narration_ar_url)});
    const draftRows=adminRows.filter(l=>{const v=videoRows.find(x=>String(x.lesson_id)===String(l.id));return v&&v.status!=='published'});
    const untouchedRows=adminRows.filter(l=>!videoRows.some(x=>String(x.lesson_id)===String(l.id)));
    const dashboard='<section class="content-card ai-video-progress"><h3>متابعة تجهيز الأقسام الأربعة عشر</h3><p>عدد المحاضرات المسجلة في قاعدة الأكاديمية: <b>'+adminRows.length+'</b> — الهدف المتوقع حسب الخطة: <b>670 محاضرة</b>.</p><div class="ai-video-progress-grid"><div><b>'+readyRows.length+'</b><small>مكتملة ومعتمدة مبدئياً</small></div><div><b>'+draftRows.length+'</b><small>مسودات قيد التجهيز</small></div><div><b>'+untouchedRows.length+'</b><small>لم يبدأ تجهيزها</small></div></div><small>لا تُعد المحاضرة جاهزة للطلاب إلا بعد مراجعة الشرائح والصوت والصور واعتماد نشرها.</small></section>';
    document.getElementById('aiVideoAdminList').innerHTML=dashboard+'<div class="ai-video-admin-list">'+adminRows.map(l=>{const v=videoRows.find(x=>String(x.lesson_id)===String(l.id));const parts=[v?.video_url?'فيديو مضاف':'الفيديو لم يكتمل',v?.narration_en_url?'صوت إنجليزي مضاف':'لا يوجد صوت إنجليزي',v?.narration_ar_url?'صوت عربي مضاف':'لا يوجد صوت عربي',v?.narration_script_en||v?.narration_script_ar?'النص العلمي مضاف':'النص العلمي غير مكتمل',Array.isArray(v?.slide_data)&&v.slide_data.length?'الشرائح: '+v.slide_data.length:'لا توجد شرائح'];return '<div class="ai-video-admin-row"><b>'+safe(l.department_code||'')+' · '+safe(l.title_en||l.id)+'</b><small class="ai-video-admin-status">'+(v?.status==='published'?'منشور للطلاب':v?'مسودة — مخفي عن الطلاب':'لم يبدأ التجهيز')+'</small><small>'+parts.map(safe).join(' · ')+'</small><small>آخر تحديث: '+(v?.updated_at?safe(new Date(v.updated_at).toLocaleString('ar')):'لا يوجد تحديث مسجل')+'</small></div>'}).join('')+'</div>';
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
      if(isAdmin()&&nav&&!nav.querySelector('[data-ai-video-hall]'))nav.insertAdjacentHTML('beforeend','<button type="button" data-ai-video-hall onclick="showPage(\'video-lectures\')"><span class="shortcut-number">✦</span><span class="shortcut-icon">▶</span><b>معاينة قاعة المحاضرات</b></button>');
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