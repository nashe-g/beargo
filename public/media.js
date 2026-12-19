export const src=id=>'/asset/'+id
export function render(target,q){
 target.replaceChildren()
 const media=q.type!=='text'?document.createElement(q.type==='image'?'img':q.type):null
 if(media){
  media.src=src(q.asset)
  if(q.type==='image')media.alt='Picture clue'
  else{
   media.muted=q.type==='video'&&q.silent
   media.playsInline=true;media.preload='auto';media.loop=!q.start&&!q.clip
   if(q.start)media.currentTime=q.start
   if(q.clip){
    media.addEventListener('timeupdate',()=>{
     if(media.currentTime>=q.start+q.clip){media.pause();target.classList.add('stopped')}
    })
    media.addEventListener('play',()=>{
     if(media.currentTime>=q.start+q.clip)media.currentTime=q.start
     target.classList.remove('stopped')
    })
   }
  }
  target.append(media)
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
  p.textContent=q.prompt;target.append(p)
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
