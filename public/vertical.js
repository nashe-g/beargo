// Build a vertical copy locally, leaving the private camera recording untouched.
import {reveal} from './reveal.js'
import {render} from './media.js'
import {prefs} from './beat.js'
const ink='#171815',paper='#fff9ed',orange='#ff713f'
const seconds=n=>(n/1000).toFixed(1)+'s'
const image=async src=>{const i=new Image();i.src=src;await i.decode();return i}

export async function makeVideo(dialog,user,file,title,api){
 dialog.querySelectorAll(':scope > :not(.close)').forEach(n=>n.remove())
 dialog.insertAdjacentHTML('beforeend','<h2>Making your video</h2><canvas id="exportCanvas" width="720" height="1280"></canvas><p id="videoNote">Preparing clips…</p>')
 const canvas=dialog.querySelector('canvas'),note=dialog.querySelector('#videoNote')
 const ctx=canvas.getContext('2d',{alpha:false})
 const v=document.createElement('video'),bin=document.createElement('div')
 bin.hidden=true;dialog.append(bin);bin.append(v)
 const url=URL.createObjectURL(file)
 v.playsInline=true;v.src=url
 let audio,stream,rec,raf,out,closed=false,ended=0,timeout,done=false
 const chunks=[]
 function cleanup(){
  cancelAnimationFrame(raf);clearTimeout(timeout)
  document.removeEventListener('visibilitychange',visibility)
  if(rec?.state==='recording')rec.stop()
  bin.querySelectorAll('video,audio').forEach(m=>{m.pause();m.removeAttribute('src');m.load()})
  bin.remove();audio?.close().catch(()=>{})
  stream?.getTracks().forEach(t=>t.stop())
  URL.revokeObjectURL(url)
 }
 dialog.onclose=()=>{closed=true;dialog.onclose=null;cleanup();if(out)URL.revokeObjectURL(out)}
 function fail(){
  if(done||closed)return
  done=true;cleanup()
  canvas.remove()
  dialog.querySelector('h2').textContent='Video interrupted'
  note.textContent='Keep this tab visible and try again, or use Share my time for the image and link.'
 }
 function visibility(){if(document.hidden)fail()}
 const block=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
 function text(str,x,y,size,color,width,align='center'){
  ctx.font='700 '+size+'px Pop,sans-serif';ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(str,x,y,width)
 }
 function prompt(str){
  const lines=[]
  ctx.font='700 55px Pop'
  let line=''
  for(const word of str.split(/\s+/)){
   if(line&&ctx.measureText(line+' '+word).width>590){lines.push(line);line=''}
   line+=(line?' ':'')+word
  }
  lines.push(line)
  const size=Math.min(55,245/lines.length)
  lines.forEach((s,k)=>text(s,360,885+(k-(lines.length-1)/2)*size*1.12,size,ink,588))
 }
 function picture(src,x,y,w,h,fill=false,zoom=1){
  const sw=src.videoWidth||src.naturalWidth||src.width,sh=src.videoHeight||src.naturalHeight||src.height
  if(!sw||!sh)return
  const r=(fill?Math.max:Math.min)(w/sw,h/sh)*zoom
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip()
  ctx.drawImage(src,x+(w-sw*r)/2,y+(h-sh*r)/2,sw*r,sh*r);ctx.restore()
 }
 try{
  audio=new AudioContext()
  const mix=audio.createMediaStreamDestination()
  function connect(m,volume){
   const f=audio.createGain();f.gain.value=volume
   audio.createMediaElementSource(m).connect(f);f.connect(mix)
  }
  connect(v,1)
  document.addEventListener('visibilitychange',visibility)
  timeout=setTimeout(fail,45000)
  const [{cards,rows},bear,paw,portrait]=await Promise.all([api('view',{id:user.id}),image('/dash.svg'),image('/paw.svg'),image(user.photo||'/dash.svg'),audio.resume()])
  if(closed||done)return
  const sources=await Promise.all(rows.map(async(_,i)=>{
   const q=cards[i]
   if(q.type==='text')return {}
   if(q.type==='image'){
    const img=await image('/asset/'+q.asset)
    return {img,frame:q.effect!=='plain'?reveal(img,q.effect):null}
   }
   const box=document.createElement('div');bin.append(box)
   const m=render(box,q)
   if(!m.muted)connect(m,.48)
   await new Promise((yes,no)=>{
    if(m.readyState>=2)return yes()
    m.onloadeddata=yes;m.onerror=no;m.load()
   })
   if(q.start)m.currentTime=q.start
   return {m}
  }))
  if(closed||done)return
  const mimeType=['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/webm;codecs=vp8,opus','video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))
  if(!mimeType)throw Error()
  stream=canvas.captureStream(30);stream.addTrack(mix.stream.getAudioTracks()[0])
  rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:3200000,audioBitsPerSecond:96000})
  rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
  rec.onerror=fail
  rec.onstop=()=>{
   if(closed||done)return
   if(!chunks.length)return fail()
   done=true;cleanup()
   const type=mimeType.split(';')[0]
   const copy=new File(chunks,['beargo',type.split('/')[1]].join('.'),{type})
   out=URL.createObjectURL(copy)
   const preview=document.createElement('video')
   preview.src=out;preview.controls=true;preview.playsInline=true;preview.className='exportPlayer'
   canvas.replaceWith(preview)
   dialog.querySelector('h2').textContent='Your cut'
   note.textContent='Includes answers · '+(copy.size/1e6).toFixed(1)+' MB'
   const save=document.createElement('a')
   save.href=out;save.download=copy.name;save.className='btn';save.textContent='Save video';dialog.append(save)
   if(navigator.canShare?.({files:[copy]})){
    const send=document.createElement('button')
    send.className='line';send.textContent='Share video'
    send.onclick=()=>navigator.share({files:[copy]}).catch(()=>{})
    dialog.append(send)
   }
  }
  let current=-1,hit=false
  function tone(hz,delay=0){
   if(!prefs.sound)return
   const o=audio.createOscillator(),g=audio.createGain(),at=audio.currentTime+delay
   o.frequency.value=hz;o.connect(g);g.connect(mix)
   g.gain.setValueAtTime(.07,at);g.gain.exponentialRampToValueAtTime(.0001,at+.3)
   o.start(at);o.stop(at+.31)
  }
  const handle='@'+user.name.replace(/^@+/,'')
  function draw(){
   if(closed||done)return
   try{
    if(ended){
     const t=performance.now()-ended
     block(ink,0,0,720,1280)
     const w=335*Math.min(1,.68+t/900)
     ctx.fillStyle=orange;ctx.beginPath();ctx.arc(360,400,191,0,Math.PI*2);ctx.fill()
     picture(bear,360-w/2,240,w,330)
     text('beargo.',360,660,95,paper,590)
     text(handle,360,744,41,paper,550)
     text(user.correct+'/'+cards.length+'  ·  '+seconds(user.score),360,851,68,orange,560)
     text('Play at beargo.pro',360,1020,35,paper,560)
     if(t>1850){rec.stop();return}
    }else{
     const t=v.currentTime*1000
     const j=Math.max(0,rows.findLastIndex(r=>r.at<=t)),row=rows[j],q=cards[j]
     const age=Math.max(0,t-row.at),over=age>=row.used
     const {m,img,frame}=sources[j]
     if(current!==j){
      sources[current]?.m?.pause();current=j;hit=false
      if(m&&!over)m.play().catch(fail)
      note.textContent='Clue '+(j+1)+' of '+cards.length+' · Keep this tab open'
     }
     if(over&&!hit){hit=true;m?.pause();tone(row.ok?659:196);if(row.ok)tone(988,.085)}
     block(paper,0,0,720,1280)
     if(t<120||v.readyState<2){
      block(orange,0,0,720,600);picture(portrait,0,0,720,600,!!user.photo)
     }else{
      ctx.save();ctx.translate(720,0);ctx.scale(-1,1);picture(v,0,0,720,600,true);ctx.restore()
     }
     block(ink,0,565,720,97)
     text(seconds(over?row.elapsed:row.elapsed-row.cost+age),38,634,58,orange,195,'left')
     text(handle,652,628,35,paper,383,'right')
     const dx=612/cards.length
     cards.forEach((_,k)=>block(k===j?orange:k<j?ink:'#dcd8cd',42+dx*k,688,dx-8,10))
     if(img){
      const [a,b,mix,zoom]=frame?frame(age,1000*q.seconds):[img,null,0,1]
      ctx.imageSmoothingEnabled=q.effect!=='pixel'
      picture(a,52,762,600,259,false,zoom)
      if(b){ctx.globalAlpha=mix;picture(b,52,762,600,259);ctx.globalAlpha=1}
      ctx.imageSmoothingEnabled=true
     }else if(q.type==='video'&&m.style.visibility!=='hidden')picture(m,52,762,600,259)
     else if(q.type==='audio'){
      for(let i=0;i<32;i++){const h=18+Math.abs(Math.sin(i*.4+age*.005))*138;block(orange,92+i*16,891-h/2,9,h)}
     }else if(q.type==='text')prompt(q.prompt)
     text(q.type!=='text'&&q.prompt?q.prompt:title,350,745,28,ink,590)
     const wrong=row.misses?.some(ms=>age>=ms&&age<ms+700)
     text(over?(row.ok?'✓ ':row.pass?'Pass · ':'Time · ')+q.answers[0]:wrong?'Try again':'Clue '+(j+1)+' / '+cards.length,350,1070,38,ink,590)
     ctx.drawImage(paw,246,1110,46,46);text('beargo.',304,1147,42,ink,206,'left')
    }
    raf=requestAnimationFrame(draw)
   }catch{fail()}
  }
  v.onended=()=>{ended=performance.now();sources[current]?.m?.pause();tone(659);tone(988,.12);tone(1318,.24)}
  await v.play()
  if(closed||done)return
  clearTimeout(timeout);timeout=setTimeout(fail,150000)
  draw()
  if(!done)rec.start()
 }catch{fail()}
}
