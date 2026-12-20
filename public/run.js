import {render,show} from './media.js'
import {clean,matches} from './match.js'
import {step,MAX} from './clock.js'
import {wake,hit,backing,stopBeat} from './beat.js'
import {i} from './art.js'
const $=s=>document.querySelector(s),now=()=>performance.now()
const wait=n=>new Promise(r=>setTimeout(r,n))
let mic,cam,recognition,active,listen,failed,rec,context,analyser,buf
let generation=0
export function stopVoice(){
 generation++
 active=false;listen=null
 try{recognition?.abort()}catch{}
 mic?.getTracks().forEach(t=>t.stop());mic=null;recognition=null
 context?.close().catch(()=>{});context=null
}
export function release(){
 stopVoice();stopBeat()
 cam?.getTracks().forEach(t=>t.stop());cam=null
}
addEventListener('pagehide',release)
export async function camera(v){
 if(cam){cam.getTracks().forEach(t=>t.stop());cam=null;v.srcObject=null;return false}
 cam=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:540},height:{ideal:720}}})
 v.srcObject=cam;await v.play()
 return true
}
function portrait(video){
 if(!video?.videoWidth)return null
 const c=document.createElement('canvas');c.width=c.height=384
 const w=video.videoWidth,h=video.videoHeight,s=Math.min(w,h)
 const g=c.getContext('2d');g.translate(384,0);g.scale(-1,1)
 g.drawImage(video,(w-s)/2,(h-s)/2,s,s,0,0,384,384)
 return c.toDataURL('image/jpeg',.78)
}
export async function calibrate(status,ok,start){
 wake()
 stopVoice();const token=generation
 failed=false
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
 if(!Speech||!navigator.mediaDevices)throw Error('Voice unavailable. Try Chrome or the keyboard option.')
 const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})
 if(token!==generation){stream.getTracks().forEach(t=>t.stop());return}
 mic=stream
 context=new AudioContext();await context.resume()
 if(token!==generation)return
 analyser=context.createAnalyser();analyser.fftSize=1024;buf=new Uint8Array(1024)
 context.createMediaStreamSource(mic).connect(analyser)
 const speech=recognition=new Speech()
 speech.lang='en-US';speech.continuous=true;speech.interimResults=true;active=true
 speech.onerror=e=>{
  if(token!==generation)return
  if(!['no-speech','aborted'].includes(e.error)){
   failed=true;active=false;status('Voice disconnected. Use keyboard or check mic access.')
  }
 }
 speech.onend=()=>setTimeout(()=>{if(active&&recognition===speech)try{speech.start()}catch{}},90)
 let previous='',handler,prefix=''
 speech.onstart=()=>{previous=prefix=''}
 speech.onresult=ev=>{
  if(token!==generation)return
  for(let k=ev.resultIndex;k<ev.results.length;k++){
   const r=ev.results[k],phrase=clean(r[0].transcript)
   // Interim dictation can contain words from the preceding clue.
   if(handler!==listen){handler=listen;prefix=previous}
   const next=prefix&&phrase.startsWith(prefix+' ')?phrase.slice(prefix.length+1):phrase===prefix?'':phrase
   previous=r.isFinal?'':phrase
   if(r.isFinal)prefix=''
   if(next)listen?.(next,r.isFinal)
  }
 }
 let passed=false
 listen=s=>{
  if(passed&&/\bready\b/.test(s))start()
  else if(/\b(bear|bare|beer)\b/.test(s)){passed=true;ok()}
  else if(!passed)status('Heard “'+s+'”. Say “bear”.')
 }
 speech.start();status('Say “bear” to check your mic.')
}
function record(){
 const tracks=[...(cam?.getVideoTracks()||[]),...(mic?.getAudioTracks()||[])]
 if(!tracks.length||!window.MediaRecorder)return null
 try{
  const parts=[]
  rec=new MediaRecorder(new MediaStream(tracks),{videoBitsPerSecond:900000,audioBitsPerSecond:48000})
  rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
  const ready=new Promise(resolve=>{rec.onstop=()=>resolve(new Blob(parts,{type:rec.mimeType.split(';')[0]}))})
  rec.start()
  return {stop:()=>{if(rec.state!=='inactive')rec.stop();return ready},pause:()=>{if(rec.state==='recording')rec.pause()},resume:()=>{if(rec.state==='paused')rec.resume()}}
 }catch{return null}
}
export async function race({root,voice,photoVideo,tail,prepare,target,esc,face}){
 wake()
 const photo=portrait(photoVideo)
 listen=null
 const keyboard=$('#typeAnswer')
 if(!voice){keyboard.hidden=false;keyboard.focus({preventScroll:true})}
 const run=await prepare()
 if(run.played){release();location.replace('/p/'+run.played);return}
 const cards=run.cards
 const warm=cards.filter(c=>c.type==='image').map(c=>{const m=new Image();m.src='/asset/'+c.asset;return m})
 root.className='running'
 root.innerHTML=`<section class="race"><div class="trackhead">
 ${target?'<div class="rival">'+face(target)+'<b>'+esc(target.name)+'</b><span>'+target.correct+'/'+cards.length+'</span><strong>'+(target.score/1000).toFixed(1)+'s</strong></div>':'<b class="solo">beargo.</b>'}
 <span id="number"></span></div>
 <div class="railtime"><div></div>${target?'<i style="left:'+target.score/300+'%"></i>':''}</div>
 <div class="visual"><div id="object"></div><div id="pulse"></div><div class="limit"></div></div>
 <div class="meters"><div class="self"></div><div class="clock"><strong>0.0</strong><small> / 30s</small></div><button id="pass">Pass ${i('skip')}</button></div>
 <div id="input">${voice?'<span id="wave"></span><span id="heard">Listening</span>':''}</div>
 <div id="count"></div></section>`
 if(!voice){$('#input').replaceChildren(keyboard);keyboard.focus({preventScroll:true})}
 if(cam){$('.self').append(photoVideo);photoVideo.play().catch(()=>{})}
 else $('.self').innerHTML=i(voice?'mic':'keys')
 for(const word of ['3','2','1','GO!']){
  $('#count').textContent=word;hit('tick');await wait(470)
 }
 $('#count').remove()
 let elapsed=0,live=0,duck=false,film,mode=voice?'voice':'keyboard'
 const events=[]
 const display=t=>{
  live=Math.min(t,MAX)
  $('.clock strong').textContent=(live/1000).toFixed(1)
  $('.railtime div').style.width=live/300+'%'
  root.classList.toggle('urgent',live>=25000)
  root.classList.toggle('past',!!target&&live>=target.score)
 }
 let paused=0,first=0
 for(const [j,q] of cards.entries()){
  if(elapsed>=MAX)break
  $('#number').textContent=(j+1)+' / '+cards.length
  duck=q.type==='audio'||q.type==='video'&&!q.silent
  const pauseStart=now()
  film?.pause()
  const m=await show(q)
  if(!j){
   film=record();first=now()
   backing(()=>({time:live,duck,target:target?.score}))
  }else{paused+=now()-pauseStart;film?.resume()}
  if(voice&&failed){
   voice=false;stopVoice();mode='keyboard';listen=null
   keyboard.hidden=false;$('#input').replaceChildren(keyboard);keyboard.focus()
  }
  const start=now(),cap=Math.min(MAX-elapsed,q.seconds*1000)
  if(!voice)keyboard.value=''
  else $('#heard').textContent='Listening'
  let done=false,frame
  const ev=await new Promise(resolve=>{
   function settle(action,word=''){
    if(done)return
    done=true
    const used=Math.max(0,Math.round(now()-start))
    if(used>=cap||document.hidden){action='timeout';word=''}
    cancelAnimationFrame(frame);listen=null;keyboard.oninput=null;$('#pass').onclick=null
    m?.pause?.()
    resolve({action,word,used:Math.min(cap,used),at:Math.round(start-first-paused)})
   }
   function answer(s){
    if(!s)return
    if(voice)$('#heard').textContent=s
    const a=q.answers.find(a=>voice?matches({answers:[a]},s):a===s||clean(a)&&clean(a)===clean(s))
    if(a)settle('answer',a)
    else if(voice&&/^(pass|skip)$/.test(s))settle('pass')
   }
   function tick(){
    if(done)return
    const t=now()-start
    if(document.hidden||t>=cap)return settle('timeout')
    display(elapsed+t)
    $('.limit').style.transform='scaleX('+(1-t/cap)+')'
    if(voice){
     analyser.getByteTimeDomainData(buf)
     $('#wave').style.setProperty('--amp',Math.min(1,Math.max(...buf)/35-3.55))
     if(failed)$('#heard').textContent='Mic lost · tap Pass for keyboard'
    }
    frame=requestAnimationFrame(tick)
   }
   if(voice)listen=answer
   else{
    keyboard.oninput=()=>answer(keyboard.value.trim())
    keyboard.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();keyboard.value=''}}
   }
   $('#pass').onclick=()=>{settle('pass');if(!voice)keyboard.focus()}
   tick()
  })
  const row=step(q,elapsed,ev)
  elapsed=row.elapsed;events.push(ev);display(elapsed)
  hit(row.ok?'yes':'pass')
  const pulse=$('#pulse')
  pulse.textContent=row.ok?'✓':row.pass?'+2s':'TIME'
  pulse.className=row.ok?'right':'wrong'
  pulse.getAnimations?.().forEach(anim=>anim.cancel())
  pulse.animate([{opacity:1,transform:'scale(.8)'},{opacity:0,transform:'scale(1.18)'}],{duration:330})
 }
 stopBeat()
 hit(elapsed>=MAX?'end':'finish')
 keyboard.hidden=true;keyboard.blur()
 root.innerHTML='<div class="center"><h1>Time!</h1>'+(tail&&film?'<p>Recording your reaction · 2s</p>':'')+'</div>'
 if(tail&&film)await wait(2000)
 const clip=await film?.stop()
 release()
 return {events,photo,clip,mode,id:run.id}
}
const resize=()=>document.documentElement.style.setProperty('--height',(window.visualViewport?.height||innerHeight)+'px')
window.visualViewport?.addEventListener('resize',resize)
resize()
