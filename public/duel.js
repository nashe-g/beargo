import {main,$,esc,sec,avatar,beep,api,toast} from './app.js'
import {crown,i,bear} from './art.js'
const now=()=>performance.now()
const wait=ms=>new Promise(r=>setTimeout(r,ms))
let recognizer,mic,video,context,listen,active,analyser,buf,disabled
function stopVoice(){
 active=false;listen=null
 try{recognizer?.abort()}catch{}
 mic?.getTracks().forEach(t=>t.stop())
 context?.close().catch(()=>{});context=null

}
export function release(){
 stopVoice()
 video?.srcObject?.getTracks().forEach(t=>t.stop())
 video=null
}
window.addEventListener('pagehide',release)
function dataURI(blob){return new Promise(res=>{const f=new FileReader();f.onload=()=>res(f.result);f.onerror=()=>res(null);f.readAsDataURL(blob)})}
function record(item){
 if(!window.MediaRecorder||!mic?.active)return ()=>Promise.resolve()
 try{
  const rec=new MediaRecorder(mic,{audioBitsPerSecond:24000}),chunks=[]
  rec.ondataavailable=e=>chunks.push(e.data)
  rec.start()
  return ()=>new Promise(res=>{
   rec.onstop=async()=>{if(chunks.length)item.audio=await dataURI(new Blob(chunks,{type:rec.mimeType}));res()}
   if(rec.state==='inactive')res();else rec.stop()
  })
 }catch{return ()=>Promise.resolve()}
}
async function calibrate(){
 main.innerHTML=`<article class="sheet"><div class="tinyart">${bear('#ffdb55',2)}</div><h2>Mic check</h2><p id="status">Allow your microphone to play.</p><div id="testwave"></div><button id="ready" disabled class="btn">Say “bear” to test</button><button id="fallback" class="line">${i('keys')} Use keyboard instead</button></article>`
 return new Promise(resolve=>{
  let passed=false,ended=false
  const go=v=>{if(ended)return;ended=true;listen=null;if(!v)stopVoice();resolve(v)}
  $('#fallback').onclick=()=>go(false)
  $('#ready').onclick=()=>{if(passed)go(true)}
  const fail=()=>{
   disabled=true;active=false
   if(!ended){$('#status').textContent='Speech unavailable. Try the keyboard or check microphone access.';$('#ready').disabled=true}
  }
  navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true}}).then(stream=>{
   if(ended){stream.getTracks().forEach(t=>t.stop());return}
   mic=stream
   context=new AudioContext()
   analyser=context.createAnalyser();analyser.fftSize=1024
   buf=new Uint8Array(analyser.fftSize)
   context.createMediaStreamSource(mic).connect(analyser)
   recognizer=new (window.SpeechRecognition||window.webkitSpeechRecognition)()
   recognizer.lang='en-US';recognizer.continuous=true;recognizer.interimResults=true
   active=true;disabled=false
   recognizer.onerror=e=>{if(!['no-speech','aborted'].includes(e.error))fail()}
   recognizer.onend=()=>{if(active)setTimeout(()=>{if(active)try{recognizer.start()}catch{}},100)}
   recognizer.onresult=e=>{
    for(let j=e.resultIndex;j<e.results.length;j++){
     const r=e.results[j]
     listen?.(clean(r[0].transcript),r.isFinal)
    }
   }
   listen=s=>{
    if(passed&&/\bready\b/.test(s)){go(true);return}
    if(/\b(bear|bare|beer)\b/.test(s)){
     passed=true;$('#ready').disabled=false;$('#ready').textContent='I’m ready'
     $('#status').textContent='Got it! Say “ready” to start. Say “pass” to skip a clue.'
    }else if(!passed)$('#status').textContent='Heard “'+s+'”. Try “bear”.'
   }
   $('#status').textContent='Say “bear” to check your mic.'
   recognizer.start()
  }).catch(fail)
 })
}
import {show,render} from './media.js'
import {clean,matches} from './match.js'
let total
const wave='<div class="wave">'+Array.from({length:15},(_,n)=>'<span style="--x:'+Math.abs(Math.sin(n*4.4))+'"></span>').join('')+'</div>'
const face=(p,isChamp=false)=>`<div class="player"><div class="face">${isChamp?crown:''}<div class="crop">${avatar(p)}</div><span class="seal"><img src="/paw.svg" alt="">SEALED</span></div><b>${esc(p.name)}</b></div>`
function stage(title,me,opp,keys){
 main.innerHTML=`<section class="stage">
 <div class="meta"><a href="/" aria-label="Leave game">${i('close')}</a><span>${esc(title)}</span><span id="num"></span></div>
 <div class="marks">${'<span></span>'.repeat(total)}</div>
 <div class="players">${face(me)}<strong>${opp?'VS':total+'×'}</strong>${opp?face(opp,true):'<div class="player podium"><div class="face">'+crown+'</div><b>Open crown</b></div>'}</div>
 <div class="clue"><svg class="fuse" width="100%" height="100%"><rect x="0" y="0" width="100%" height="100%" pathLength="100" rx="26" fill="none" stroke="#8d65ee" stroke-width="9" stroke-dasharray="100"/></svg><div id="object"></div><div id="reveal"></div></div>
 <div class="controls"><strong id="timer">5.0</strong>${keys?'<input id="guess" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Type here" aria-label="Answer">':wave}<button id="pass">Pass ${i('skip')}</button></div>
 <div class="feedback" role="status"></div><div class="break"></div></section>`
 $('.meta a').onclick=e=>{if(!confirm('Leave this attempt? You can’t restart this set.'))e.preventDefault()}
}
const showFrame=(el,f)=>{
 if(!f||el.dataset.t===String(f.t))return
 el.dataset.t=f.t
 if(!el.querySelector('img'))el.innerHTML='<img alt="">'
 el.querySelector('img').src=f.src
}
function getEnergy(){
 analyser.getByteTimeDomainData(buf)
 let sum=0
 for(const n of buf)sum+=(n-128)**2
 return Math.sqrt(sum/buf.length)
}
async function clue({question:q,other,voice,cam,audio,n}){
 const item={frames:[]},field=$('#guess'),preview=$('.player:last-child .crop'),fuse=$('.fuse rect'),feedback=$('.feedback')
 const sealEl=$('.player:last-child .face'),canvas=document.createElement('canvas')
 canvas.width=canvas.height=160
 const limit=q.seconds*1000
 $('#num').textContent=(n+1)+' / '+total
 $('.marks').children[n].className='current'
 $('.clue').className='clue'
 $('#reveal').textContent=''
 $('.break').innerHTML=''
 feedback.textContent=field?'Type the name · Enter to try again':'Listening…'
 if(field){field.value='';field.focus({preventScroll:true})}
 if(other){preview.innerHTML=avatar(other.player);delete preview.dataset.t;sealEl.classList.remove('sealed')}
 const current=await show(q)
 await new Promise(resolve=>requestAnimationFrame(resolve))
 const stop=audio?record(item):()=>Promise.resolve()
 const t0=now()
 let first=null,onset=null,lastNoise=-500,done=false,raf,lastFrame=-200,resolve
 const promise=new Promise(r=>resolve=r)
 function lock(ok,word='',t=now()-t0){
  if(done)return
  done=true;cancelAnimationFrame(raf)
  current?.pause?.()
  $('#object').className=''
  const end=Math.min(now()-t0,limit)
  listen=null;$('#pass').onclick=null
  if(field){field.oninput=null;field.onkeydown=null}
  const time=ok?Math.max(0,Math.min(limit,Math.round(t/100)*100)):limit
  const row={ok,time,end,seal:first??end,word}
  resolve({row,media:item,saving:stop()})
 }
 function answer(s,final){
  const t=now()-t0
  if(!s||done)return
  if(t>=limit&&(onset==null||t>limit+600||field))return
  first??=onset??t
  const a=q.answers.find(a=>field?(s.trim()===a||clean(a)&&clean(s)===clean(a)):matches({answers:[a]},s))
  if(a)return lock(true,a,onset??t)
  if(!field&&/^(skip|pass)$/.test(s))return lock(false)
  if(!field){
   feedback.textContent='“'+s+'”'+(final?' · Try again':'')
   if(final)onset=null
  }
 }
 if(field){
  field.oninput=()=>answer(field.value,false)
  field.onkeydown=e=>{if(e.key==='Enter'&&!done){answer(field.value,true);field.value='';if(!done)feedback.textContent='Try again'}}
 }else listen=answer
 $('#pass').onclick=()=>lock(false)
 const draw=()=>{
  if(done)return
  const t=now()-t0,left=Math.max(0,limit-t)
  if(document.hidden||t>=(voice&&onset!=null?limit+600:limit))return lock(false)
  $('#timer').textContent=(Math.ceil(left/100)/10).toFixed(1)
  fuse.style.strokeDashoffset=100-left*100/limit;fuse.style.stroke=left<=1000?'#ff7960':'#9167f6'
  if(voice){
   const level=getEnergy()
   $('.wave').style.setProperty('--power',Math.min(1,level/17))
   if(disabled){lock(false);return}
   if(level>6&&t<limit){
    if(t-lastNoise>190||onset==null)onset=t
    first??=t;lastNoise=t
   }
  }
  if(other){
   const f=other.frames.findLast(frame=>frame.t<=t)
   if(f)showFrame(preview,f)
   if(t>=other.seal)sealEl.classList.add('sealed')
  }
  if(cam&&video.readyState>=2&&t-lastFrame>=167){
   const w=video.videoWidth,h=video.videoHeight,l=Math.min(w,h)
   if(l){
    canvas.getContext('2d').drawImage(video,(w-l)/2,(h-l)/2,l,l,0,0,160,160)
    item.frames.push({t:Math.round(t),src:canvas.toDataURL('image/jpeg',.54)})
    lastFrame=t
   }
  }
  raf=requestAnimationFrame(draw)
 }
 draw()
 return promise
}
export async function play({name,title,opp,cam,voice,audio,prepare,complete}){
 document.body.className='gaming'
 if(cam){
  video=document.createElement('video');video.muted=true;video.playsInline=true;video.srcObject=cam
  await video.play()
 }
 if(voice)voice=await calibrate()
 main.innerHTML='<div class="center"><h2>Warming up…</h2></div>'
 const {questions,rival,avatar:color}=await prepare()
 total=questions.length
 const preload=questions.filter(q=>q.asset&&q.type==='image').map(q=>{const img=new Image();img.src='/asset/'+q.asset;return img})
 const rows=[],media=[],saves=[]
 stage(title,{name,avatar:color},opp,!voice)
 if(cam)$('.crop').replaceChildren(video)
 if(!voice){$('#guess').focus({preventScroll:true});$('#keyTrigger')?.remove()}
 for(const s of ['3','2','1','GO!']){
  $('.break').innerHTML='<h1>'+s+'</h1>'
  beep(s==='GO!'?780:380);await wait(540)
 }
 for(let n=0;n<total;n++){
  if(disabled&&voice){voice=false;stage(title,{name,avatar:color},opp,true);toast('Voice disconnected. Continue with keyboard.')}
  if(document.hidden)await new Promise(r=>document.addEventListener('visibilitychange',r,{once:true}))
  const other=rival&&{...rival[n],player:opp}
  const {row,media:item,saving}=await clue({question:questions[n],other,voice,cam,audio:voice&&audio,n})
  rows.push(row);media.push(item);saves.push(saving)
  $('.marks').children[n].className=row.ok?'hit':'miss'
  $('.clue').classList.add(row.ok?'correct':'missed')
  $('#reveal').textContent=questions[n].answers[0]+(questions[n].after?' · '+questions[n].after:'')
  $('.player:last-child .face').classList.remove('sealed')
  if(other){
   const badge=$('.player:last-child b')
   badge.textContent=other.ok?sec(other.time):'Missed it'
   badge.classList.add('response')
  }
  const delta=other?other.time-row.time:0
  $('.feedback').textContent='You '+sec(row.time)+(other?' vs '+sec(other.time)+'  ·  '+(delta===0?'Tie':sec(Math.abs(delta))+(delta>0?' gained':' lost')):row.ok?'  ·  Got it!':'  ·  Pass')
  beep(row.ok?780:205)
  await wait(questions[n].after?1800:1050)
  if(other){
   $('.player:last-child b').textContent=opp.name
   $('.player:last-child b').classList.remove('response')
  }
  if(other&&(total>=6&&[Math.ceil(total/3),Math.ceil(2*total/3)].includes(n+1))){
   const diff=rows.reduce((s,r,k)=>s+rival[k].time-r.time,0)
   $('.break').innerHTML='<h2>'+(diff===0?'Dead even':sec(Math.abs(diff))+(diff>0?' ahead':' behind'))+'</h2><p>'+(total-1-n)+' clues left</p>'
   await wait(1550)
  }
 }
 await Promise.all(saves)
 await complete(rows,cam||audio?media:null)
}

export async function replay(data,defense,back,focus=null){
 const {me,other,cards}=data;total=cards.length
 document.body.className='gaming'
 main.innerHTML='<div class="center"><h2>Loading replay…</h2></div>'
 let media
 try{media=await api('replay',{defense})}catch{media=[[],[]];toast('Playing times only')}
 const people=[me,other].filter(Boolean)
 main.innerHTML=`<section class="stage replay">
 <div class="meta"><button id="done" aria-label="Close replay">${i('close')}</button>Recorded duel<button class="round" id="volume" aria-label="Replay audio">${i('mute')}</button></div>
 <div class="marks">${'<span></span>'.repeat(total)}</div>
 <div class="players">${people.map((p,j)=>face(p,!!j)).join('')}</div>
 <div class="clue"><div id="object"></div><div id="reveal"></div></div>
 <div class="controls"><button id="prev" aria-label="Previous">${i('back')}</button><button id="pause">Pause</button><button id="next" aria-label="Next">${i('next')}</button></div>
 <div class="feedback"></div></section>`
 let n=focus??0,elapsed=0,last=now(),paused=false,muted=true,raf,sounds=[]
 const stop=()=>sounds.forEach(a=>a.pause())
 const load=()=>{
  stop();sounds=[];elapsed=0;last=now()
  const clip=render($('#object'),cards[n])
  if(clip?.play){clip.muted=muted||cards[n].silent;sounds.push(clip);if(!paused)clip.play().catch(()=>{})}
  document.querySelectorAll('.marks span').forEach((x,k)=>x.className=k<=n?'hit':'')
  $('.feedback').textContent='Clue '+(n+1)+' / '+total
  $('#reveal').textContent=''
  people.forEach((p,j)=>{
   const crop=document.querySelectorAll('.crop')[j]
   delete crop.dataset.t;crop.innerHTML=avatar(p)
   const src=media[j][n]?.audio
   if(src){
    const a=new Audio(src);a.muted=muted;sounds.push(a)
    if(!paused)a.play().catch(()=>{})
   }
  })
 }
 function draw(){
  if(!paused){
   elapsed+=now()-last
   let end=0
   people.forEach((p,j)=>{
    const row=p.rows[n]
    end=Math.max(end,row.end)
    const f=media[j][n]?.frames.findLast(x=>x.t<=elapsed)
    if(f)showFrame(document.querySelectorAll('.crop')[j],f)
    document.querySelectorAll('.player b')[j].textContent=p.name+(elapsed>=row.end?' · '+(row.ok?sec(row.time):'Miss'):'')
   })
   if(elapsed>=end)$('#reveal').textContent=cards[n].answers[0]
   if(elapsed>end+1100){
    if(focus===null&&n<total-1){n++;load()}
    else{paused=true;stop();$('#pause').textContent='Restart'}
   }
  }
  last=now();raf=requestAnimationFrame(draw)
 }
 $('#pause').onclick=()=>{
  if($('#pause').textContent==='Restart'){n=focus??0;load()}
  paused=!paused;$('#pause').textContent=paused?'Play':'Pause'
  if(paused)stop();else sounds.forEach(a=>{if(!a.ended)a.play().catch(()=>{})})
 }
 const move=k=>{focus=null;n=(n+k+total)%total;load();$('#pause').textContent=paused?'Play':'Pause'}
 $('#prev').onclick=()=>move(-1);$('#next').onclick=()=>move(1)
 $('#volume').onclick=()=>{muted=!muted;$('#volume').innerHTML=i(muted?'mute':'sound');sounds.forEach(a=>a.muted=muted||a.tagName==="VIDEO"&&cards[n].silent)}
 $('#done').onclick=()=>{cancelAnimationFrame(raf);stop();back()}
 load();draw()
}
const resize=()=>document.body.style.setProperty('--available',(window.visualViewport?.height||innerHeight)+'px')
window.visualViewport?.addEventListener('resize',resize)
resize()
