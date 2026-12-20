export const src=id=>'/asset/'+id
export function render(target,q){
 target.replaceChildren()
 const media=q.type!=='text'?document.createElement(q.type==='image'?'img':q.type):null
 if(media){
  media.src=src(q.asset)
  if(q.type==='image')media.alt='Picture clue'
  else{
   media.muted=q.type==='video'&&q.silent
   media.playsInline=true;media.preload='auto'
   const repeat=q.loop??(!q.start&&!q.clip)
   media.volume=(q.volume??100)/100
   media.loop=repeat&&!q.start&&!q.clip
   media.onended=()=>{if(repeat&&!media.loop){media.currentTime=q.start;media.play().catch(()=>{})}}
   if(q.start)media.currentTime=q.start
   if(q.clip){
    function trim(){
     if(media.currentTime>=q.start+q.clip){
      if(repeat){media.currentTime=q.start;return}
      media.pause();target.classList.add('stopped')
      if(q.type==='video'&&q.freeze)media.currentTime=Math.max(q.start,q.start+q.clip-.04)
      else if(q.type==='video'&&q.freeze===false)media.style.visibility='hidden'
     }
    }
    let frame
    function monitor(){
     if(media.paused||!media.isConnected)return
     trim()
     if(!media.paused)frame=requestAnimationFrame(monitor)
    }
    media.addEventListener('timeupdate',trim)
    media.addEventListener('play',()=>{
     cancelAnimationFrame(frame)
     frame=requestAnimationFrame(monitor)
     if(target.classList.contains('stopped')||media.currentTime>=q.start+q.clip)media.currentTime=q.start
     media.style.visibility='';target.classList.remove('stopped')
    })
   }
  }
  target.append(media)
  if(q.type==='image'&&q.effect==='pixel'){
   media.addEventListener('load',()=>{
    if(!media.isConnected)return
    const canvas=document.createElement('canvas')
    canvas.className='pixels'
    canvas.style.aspectRatio=media.naturalWidth+'/'+media.naturalHeight
    const ctx=canvas.getContext('2d')
    media.hidden=true;media.style.display='none';target.append(canvas)
    let level=0
    const advance=()=>{
     if(!canvas.isConnected)return
     if(level===6){media.style.display='';media.hidden=false;canvas.remove();return}
     const scale=(10*2**level++)/Math.max(media.naturalWidth,media.naturalHeight)
     canvas.width=Math.max(1,Math.round(media.naturalWidth*scale))
     canvas.height=Math.max(1,Math.round(media.naturalHeight*scale))
     ctx.drawImage(media,0,0,canvas.width,canvas.height)
     setTimeout(advance,q.seconds*130)
    }
    advance()
   })
  }
  if(q.type==='audio'){
   const bars=document.createElement('div')
   bars.className='bars'
   for(let n=0;n<33;n++){
    const line=document.createElement('i')
    line.style.height=(12+Math.abs(Math.sin(n*.39)*Math.cos(n*.12))*82)+'%'
    line.style.animationDelay=(-n*.11)+'s'
    bars.append(line)
   }
   target.append(bars)
  }
 }
 if(q.prompt){
  const p=document.createElement('div');p.className='prompt '+(media?'tagline':'')
  if(q.emoji)p.classList.add('emoji');p.textContent=q.prompt;target.append(p)
 }
 return media
}
export async function show(q){
 const target=document.querySelector('#object')
 target.className=''
 const m=render(target,q)
 if(q.type==='image')await m.decode()
 if(m?.play){
  try{await m.play()}catch{
   if(m.error)throw Error('This browser cannot decode the clip.')
   await new Promise((resolve,reject)=>{
    const b=document.createElement('button')
    b.className='tapclip';b.textContent='Tap to play clip'
    b.onclick=()=>m.play().then(()=>{b.remove();resolve()}).catch(reject)
    target.append(b)
   })
  }
 }
 target.style.setProperty('--speed',q.seconds*.87+'s')
 target.className=q.effect
 return m
}
