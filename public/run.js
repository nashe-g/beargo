import {seekReveal} from './reveal.js'
import {show} from './media.js'
import {judge,isReady} from './match.js'
import {openMic,recognize,setupError} from './speech.js'
import {step,MAX} from './clock.js'
import {wake,hit,backing,stopBeat} from './beat.js'
import {i} from './art.js'
const $=s=>document.querySelector(s),now=()=>performance.now()
const wait=n=>new Promise(r=>setTimeout(r,n))
let mic,cam,rec,voice,calibration
export function release(){
 calibration?.abort();voice?.close();voice=mic=cam=null
 stopBeat()
}
addEventListener('pagehide',release)
function portrait(video){
 if(!video?.videoWidth)return null
 const c=document.createElement('canvas');c.width=c.height=384
 const w=video.videoWidth,h=video.videoHeight,s=Math.min(w,h)
 const g=c.getContext('2d');g.translate(384,0);g.scale(-1,1)
 g.drawImage(video,(w-s)/2,(h-s)/2,s,s,0,0,384,384)
 return c.toDataURL('image/jpeg',.78)
}
const camView={facingMode:'user',width:{ideal:540},height:{ideal:720}}
export function checkSetup(){
 return Boolean(voice?.alive()&&cam?.getVideoTracks().length)
}
export async function connect({photoVideo,edition,preview,status,level,verified,reset}){
 release()
 const controller=calibration=new AbortController()
 const signal=controller.signal
 let timer,animation,pending=false,stale=0
 const fail=err=>{if(!signal.aborted){release();reset(err)}}
 signal.addEventListener('abort',()=>{clearTimeout(timer);cancelAnimationFrame(animation)},{once:true})
 try{
  const opening=openMic({video:camView,signal,preview:photoVideo,progress:status})
  try{wake()}catch{}
  const device=await opening
  if(signal.aborted){device.close();return}
  voice=device;mic=cam=device.stream
  const samples=new Uint8Array(device.analyser.fftSize)
  function meter(){
   if(signal.aborted)return
   if(!device.alive()){
    stale||=now()
    if(now()-stale>2500)return fail(setupError('interrupted','Camera or microphone disconnected. Try again.'))
   }else stale=0
   device.analyser.getByteTimeDomainData(samples)
   let power=0
   for(const sample of samples)power+=(sample-128)**2
   level(Math.min(1,Math.sqrt(power/samples.length)/14))
   animation=requestAnimationFrame(meter)
  }
  meter()
  status('Say “Ready” to start')
  timer=setTimeout(()=>fail(setupError('silence','No speech detected. Check your mic, then try again.')),20000)
  device.listen(async({clip})=>{
   if(pending||signal.aborted)return
   pending=true;clearTimeout(timer)
   status('Checking your voice…')
   try{
    const {text}=await recognize(clip,preview?'studio':'check',preview?'':edition,signal)
    if(signal.aborted)return
    if(!device.alive())return fail(setupError('interrupted','Camera or mic interrupted. Try again.'))
    // A submitted voice clip plus a valid service response unlocks Start.
    // Only an explicit positive command should consume the attempt hands-free.
    verified(isReady(text))
   }catch(err){fail(setupError('transcription',err.message))}
   finally{pending=false}
  })
 }catch(err){fail(err)}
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
export async function race({root,photoVideo,prepare,target,esc,face}){
 wake()
 if(!cam)throw Error('This game needs your camera.')
 if(!mic)throw Error('This game needs your microphone.')
 const photo=portrait(photoVideo)
 if(!voice.alive())throw Error('Reconnect your microphone and try again.')
 calibration?.abort();voice.listen(null)
 const analyser=voice.analyser,buf=new Uint8Array(analyser.fftSize)
 const run=await prepare()
 if(run.played){release();location.replace('/p/'+run.played);return}
 const cards=run.cards
 const warm=cards.filter(c=>c.type==='image').map(c=>{const m=new Image();m.src='/asset/'+c.asset;return m})
 root.className='running'
 root.innerHTML=`<section class="race"><div class="trackhead">
 ${target?'<div class="rival">'+face(target)+'<b>'+esc(target.name)+'</b><span>'+target.correct+'/'+cards.length+'</span><strong>'+(target.score/1000).toFixed(1)+'s</strong></div>':'<b class="solo">beargo.</b>'}
 <span id="number"></span></div>
 <div class="railtime"><div></div>${target?'<i style="left:'+target.score*100/MAX+'%"></i>':''}</div>
 <div class="visual"><div id="object"></div><div id="pulse"></div><div class="limit"></div></div>
 <div class="meters"><div class="self"></div><div class="clock"><strong>0.0</strong><small> / 70s</small></div><button id="pass">Pass ${i('skip')}</button></div>
 <div id="input"><span id="wave"></span><span id="heard">Listening</span></div>
 <div id="count"></div></section>`
 $('.self').append(photoVideo);photoVideo.play().catch(()=>{})
 for(const word of ['3','2','1','GO!']){
  $('#count').textContent=word;hit('tick');await wait(470)
 }
 $('#count').remove()
 let elapsed=0,live=0,duck=false,currentMedia,film,mode='voice'
 const events=[],diagnostics=[]
 const display=t=>{
  live=Math.min(t,MAX)
  $('.clock strong').textContent=(live/1000).toFixed(1)
  $('.railtime div').style.width=live*100/MAX+'%'
  root.classList.toggle('urgent',live>=MAX-5000)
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
  currentMedia=m;seekReveal(m,0)
  if(!j){
   film=record();first=now()
   backing(()=>({time:live,duck:duck&&currentMedia?.paused===false,target:target?.score}))
  }else{paused+=now()-pauseStart;film?.resume()}
  let start=now()
  const at=Math.round(start-first-paused),cap=Math.min(MAX-elapsed,10000)
  const heard=$('#heard'),pass=$('#pass'),controller=new AbortController()
  let done=false,frame,expired=false,hold=0
  const queue=[],misses=[]
  heard.textContent='Listening'
  const ev=await new Promise(resolve=>{
   function settle(action,word='',end=now()){
    if(done)return
    done=true
    const used=Math.max(0,Math.round(end-start))
    if(used>=cap||document.hidden){action='timeout';word=''}
    controller.abort();cancelAnimationFrame(frame);voice.listen(null);pass.onclick=null
    m?.pause?.()
    resolve({action,word,misses,used:Math.min(cap,used),at})
   }
   function drain(){
    if(done||hold)return
    while(queue.length&&queue[0].ready){
     const item=queue[0]
     if(item.error){
      // Retry the same PCM without re-recording or spending the clue clock.
      const resumeMedia=m?.paused===false
      hold=now();film?.pause();voice.listen(null);m?.pause?.()
      const panel=document.createElement('div')
      panel.className='voicePause'
      const label=document.createElement('p'),retry=document.createElement('button')
      label.textContent=item.error
      retry.textContent='Retry this answer'
      panel.append(label,retry);$('.race').append(panel)
      retry.onclick=()=>{
       panel.remove()
       const lost=now()-hold
       paused+=lost;start+=lost
       for(const queued of queue)queued.end+=lost
       hold=0;film?.resume()
       if(!expired){voice.listen(submit);if(resumeMedia)m.play().catch(()=>{})}
       send(item)
      }
      return
     }
     queue.shift()
     const result=judge(q,item.text)
     if(!run.id)diagnostics.push({clue:j+1,expected:q.answers[0],heard:item.text,method:result.method,ms:item.ms})
     if(result.action!=='miss')return settle(result.action,result.word,item.end)
     if(result.method==='Unclear'){heard.textContent='Listening';continue}
     misses.push(Math.max(0,Math.round(item.end-start)))
     heard.textContent='Incorrect · Try again'
     hit('miss')
     const badge=$('#pulse')
     badge.className='wrong';badge.textContent='✕ Incorrect'
     badge.getAnimations().forEach(a=>a.cancel())
     badge.animate([{opacity:1,transform:'translateX(-6px)'},{opacity:1,transform:'translateX(4px)',offset:.1},{opacity:1,transform:'translateX(0)',offset:.72},{opacity:0}],{duration:810})
     $('.visual').animate([{boxShadow:'inset 0 0 0 5px #ff546d'},{boxShadow:'inset 0 0 0 0 transparent'}],{duration:600})
    }
    if(expired&&!queue.length)settle('timeout')
   }
   async function send(item){
    item.ready=false;item.error=null
    heard.textContent='Checking…'
    try{Object.assign(item,await recognize(item.clip,run.id?'play':'studio',run.id||run.preview,controller.signal))}
    catch(error){item.error=error.message}
    if(done)return
    item.ready=true;drain()
   }
   function submit(part){
    if(done||hold||part.end-start>=cap)return
    queue.push(part);send(part)
   }
   function tick(){
    if(done)return
    if(!hold){
     const t=now()-start
     if(document.hidden)return settle('timeout')
     if(!expired&&t>=cap){
      expired=true
      voice.flush()
      m?.pause?.()
      drain()
      if(done)return
     }
     const shown=Math.min(cap,queue.length?queue[0].end-start:t)
     seekReveal(m,hold?hold-start:t)
     display(elapsed+shown)
     $('.limit').style.transform='scaleX('+(1-shown/cap)+')'
     analyser.getByteTimeDomainData(buf)
     $('#wave').style.setProperty('--amp',Math.min(1,Math.max(...buf)/35-3.55))
     if(!voice.alive())heard.textContent='Mic lost · tap Pass'
    }
    frame=requestAnimationFrame(tick)
   }
   voice.listen(submit)
   pass.onclick=()=>{if(!expired&&!hold)settle('pass')}
   tick()
  })
  const row=step(q,elapsed,ev)
  elapsed=row.elapsed;events.push(ev);display(elapsed)
  hit(row.ok?'yes':'pass')
  const pulse=$('#pulse')
  pulse.textContent=row.ok?'✓':row.pass?'+2s':'TIME'
  pulse.className=row.ok?'right':'wrong'
  pulse.getAnimations?.().forEach(anim=>anim.cancel())
  pulse.animate([{opacity:1,transform:'scale(.8)'},{opacity:0,transform:'scale(1.18)'}],{duration:430})
  // Keep feedback visible in both the live view and the recorded timeline.
  await wait(j===cards.length-1||elapsed>=MAX ? 410 : 300)
 }
 stopBeat()
 hit(elapsed>=MAX?'end':'finish')
 root.innerHTML='<div class="center"><h1>Time!</h1>'+(film?'<p>Nice. Saving your reaction.</p>':'')+'</div>'
 if(film)await wait(2000)
 const clip=await film?.stop()
 release()
 return {events,photo,clip,mode,id:run.id,diagnostics}
}
const resize=()=>document.documentElement.style.setProperty('--height',(window.visualViewport?.height||innerHeight)+'px')
window.visualViewport?.addEventListener('resize',resize)
resize()
