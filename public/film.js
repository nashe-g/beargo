import {seekReveal} from './reveal.js'
import {backing,hit,stopBeat,wake} from './beat.js'
import {render} from './media.js'
import {i} from './art.js'
async function piece(id,index,body){
 const resp=await fetch('/api/recording',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Run':id,'X-Part':String(index),'X-Write':body?'1':'0'},body})
 if(!resp.ok)throw Error('Recording unavailable. Check your connection.')
 return resp.blob()
}
export async function publishClip(id,clip,api,progress){
 if(clip.size>24000000||!clip.size)throw Error('Recording size unsupported. Share the score only.')
 const parts=Math.ceil(clip.size/2000000)
 for(let n=0;n<parts;n++){
  progress('Saving replay '+(n+1)+' / '+parts)
  await piece(id,n,clip.slice(n*2000000,(n+1)*2000000))
 }
 return api('enable',{id,parts,mime:clip.type})
}
export async function watch(user,local,api,esc,face){
 wake()
 const modal=document.querySelector('dialog')
 modal.className='theater'
 modal.innerHTML='<button class="quit">'+i('close')+'</button><p>Getting the replay…</p>'
 modal.showModal()
 const close=()=>modal.close()
 modal.querySelector('button').onclick=close
 try{
  const data=await api('view',{id:user.id})
  let file=local
  if(!file&&data.film){
   const parts=[]
   for(let k=0;k<data.film.parts;k++){
    if(!modal.open)return
    parts.push(await piece(user.id,k))
   }
   file=new Blob(parts,{type:data.film.mime})
  }
  if(!modal.open)return
  const {rows,cards}=data
  const duration=Math.max(200,rows.at(-1).at+rows.at(-1).used)
  const video=file?.type.startsWith('video')
  const handle='@'+esc(user.name.replace(/^@+/,''))
  modal.innerHTML=`<div class="screen ${video?'hasfilm':''}"><video playsinline></video>
  <div class="screenhead"><b>${handle}</b><span class="liveScore"></span><button class="quit" aria-label="Close replay">${i('close')}</button></div>
  <div class="segments">${cards.map(()=>'<i></i>').join('')}</div>
  ${video?'':'<div class="standin">'+face(user)+'</div>'}
  <div class="reaction" hidden>✕ Try again</div>
  <section><div class="laneTag"><img src="/paw.svg" alt="">beargo.</div><div id="object"></div><strong></strong></section>
  <div class="signoff" hidden><img src="/dash.svg" alt=""><b>beargo.</b><span>${handle}</span>
  <strong>${user.correct}/${cards.length} · ${(user.score/1000).toFixed(1)}s</strong></div>
  <div class="transport"><small></small><input aria-label="Seek replay" type="range" min="0" max="1000" value="0"><button class="toggle">Play</button></div></div>`
  const el=s=>modal.querySelector(s),v=el('video'),bar=el('input')
  const url=file&&URL.createObjectURL(file)
  if(file)v.src=url
  let duck=false,previous=-1,t=0,base=0,paused=true,index=-1,m,raf,finished=false
  const length=()=>file&&Number.isFinite(v.duration)&&v.duration?v.duration*1000:duration
  function sync(){
   const j=Math.max(0,rows.findLastIndex(r=>r.at<=t))
   const row=rows[j],q=cards[j]
   if(j!==index){
    duck=q.type==='audio'||q.type==='video'&&!q.silent
    index=j;m?.pause?.()
    m=render(el('#object'),q)
    if(m?.play){
     m.volume=(q.volume??100)/100*(file ? 0.28 : 0.85)
     m.currentTime=q.start+Math.max(0,(t-row.at)/1000)
     if(!paused)m.play().catch(()=>{})
    }
    el('#object').className=q.effect
    el('#object').style.setProperty('--speed',q.seconds*.87+'s')
   }
   seekReveal(m,t-row.at)
   const mark=row.at+row.used
   const revealed=t>=mark
   if(revealed&&m?.paused===false)m.pause()
   const misses=row.misses||[]
   const wrong=misses.some(ms=>t>=row.at+ms&&t<row.at+ms+760)
   el('.reaction').hidden=!wrong||revealed
   if(!paused&&previous>=0){
    if(misses.some(ms=>previous<row.at+ms&&t>=row.at+ms))hit('miss')
    if(previous<mark&&revealed)hit(row.ok?'yes':'pass')
   }
   previous=t
   let correct=0
   el('.segments').querySelectorAll('i').forEach((part,k)=>{
    const r=rows[k],over=r&&t>=r.at+r.used
    part.className=over?(r.ok?'green':'red'):k===j?'current':''
    if(over&&r.ok)correct++
   })
   el('.liveScore').textContent=correct+'/'+cards.length+'  ·  '+((revealed?row.elapsed:row.elapsed-row.cost+Math.max(0,t-row.at))/1000).toFixed(1)+'s'
   el('section strong').textContent=revealed?(row.ok?'✓ ':row.pass?'PASS · ':'TIME · ')+q.answers[0]:''
   el('section').className=revealed?(row.ok?'right':'wrong'):''
   el('small').textContent=(j+1)+' / '+cards.length
   bar.value=Math.min(1000,t/length()*1000)
  }
  const stop=()=>{
   stopBeat();paused=true;v.pause();m?.pause?.();cancelAnimationFrame(raf)
   el('.toggle').textContent=finished?'Again':'Play'
  }
  function finish(){
   if(finished||!modal.open)return
   finished=true;stop()
   el('.signoff').hidden=false
   bar.value=1000
   hit('logo')
  }
  function draw(){
   if(paused)return
   t=file?v.currentTime*1000:performance.now()-base
   sync()
   if(!file&&t>=duration+700){finish();return}
   raf=requestAnimationFrame(draw)
  }
  let reported=false
  async function toggle(){
   if(!paused)return stop()
   if(finished){el('.signoff').hidden=true;previous=-1;t=0;index=-1;finished=false;if(file)v.currentTime=0}
   if(file)try{await v.play()}catch{el('.toggle').textContent='Tap to play';return}
   if(!modal.open)return
   if(!reported&&user.id!==location.pathname.split('/')[2]&&file){
    reported=true;api('watch',{id:user.id}).catch(()=>{})
   }
   backing(()=>({time:t,duck:duck&&m?.paused===false}))
   paused=false;base=performance.now()-t;el('.toggle').textContent='Pause'
   m?.play?.().catch(()=>{});draw()
  }
  bar.oninput=()=>{el('.signoff').hidden=true;el('.toggle').textContent=paused?'Play':'Pause';previous=-1;t=bar.value/1000*length();base=performance.now()-t;finished=false;if(file)v.currentTime=t/1000;index=-1;sync()}
  v.onended=finish
  el('.toggle').onclick=toggle;el('.quit').onclick=close
  modal.onclose=()=>{v.onended=null;stop();if(file)URL.revokeObjectURL(url);modal.className='';modal.innerHTML='';modal.onclose=null}
  sync();toggle()
 }catch(err){close();alert(err.message)}
}
