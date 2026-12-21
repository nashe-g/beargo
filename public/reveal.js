// One deterministic timeline. No timers per pixel level, no full image filters per frame.
const clamp=x=>Math.min(1,Math.max(0,x))
function surface(w,h){
 const c=document.createElement('canvas')
 c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h))
 return c
}
export function reveal(image,kind){
 const w=image.naturalWidth,h=image.naturalHeight
 const scale=Math.min(1,960/Math.max(w,h))
 const base=surface(w*scale,h*scale)
 base.getContext('2d').drawImage(image,0,0,base.width,base.height)
 const slices=new Map()
 function plate(width){
  if(slices.has(width))return slices.get(width)
  const ratio=width/Math.max(w,h),c=surface(w*ratio,h*ratio)
  const g=c.getContext('2d')
  g.imageSmoothingQuality='high'
  g.drawImage(base,0,0,c.width,c.height)
  slices.set(width,c)
  return c
 }
 const levels=kind==='pixel'?[10,13,17,22,28,36,46,60,80,110,152,220,330,500]:[9,12,15,19,24,30,38,50,68,95,140,220,370,550]
 let mask
 if(kind==='shadow'){
  mask=plate(512)
  const ctx=mask.getContext('2d'),data=ctx.getImageData(0,0,mask.width,mask.height),p=data.data
  // Transparent cutouts get a silhouette. Solid photos get an ink duotone
  // so an opaque background can't make the whole clue a blank rectangle.
  let clear=0
  for(let i=3;i<p.length;i+=4)if(p[i]<48)clear++
  const opaque=clear<p.length*.018
  for(let i=0;i<p.length;i+=4){
   const bright=!opaque||p[i]*.3+p[i+1]*.59+p[i+2]*.11>134
   p[i]=bright?255:31;p[i+1]=bright?244:33;p[i+2]=bright?218:35
  }
  ctx.putImageData(data,0,0)
 }
 return function frame(ms,duration){
  const t=clamp(ms/Math.max(1,duration*.8))
  if(t>=1)return [image,null,0,1]
  if(kind==='zoom')return [image,null,0,1+2.8*(1-t)**2]
  if(kind==='shadow')return [mask,image,t*t*(3-2*t),1]
  const n=t*levels.length,k=Math.floor(n)
  return [plate(levels[k]),levels[k+1]?plate(levels[k+1]):image,n-k,1]
 }
}
export function attach(image,q){
 if(!['zoom','pixel','blur','shadow'].includes(q.effect))return
 image.style.visibility='hidden'
 const init=()=>{
  if(!image.isConnected||image.paintReveal)return
  const frame=reveal(image,q.effect)
  const layers=[surface(1,1),surface(1,1)]
  for(const c of layers){
   c.className='revealLayer '+q.effect
   image.before(c)
  }
  const start=performance.now()
  const duration=1000*(q.seconds||10)
  function paint(ms){
   const [a,b,mix,zoom]=frame(ms,duration)
   const done=a===image&&zoom===1&&!b
   image.style.visibility=done?'visible':'hidden'
   layers.forEach((c,i)=>{
    const src=i?b:a
    c.hidden=done||!src
    if(c.hidden)return
    if(c.last!==src){
     c.last=src
     c.width=src===image?Math.max(1,Math.round(image.naturalWidth*Math.min(1,1200/Math.max(image.naturalWidth,image.naturalHeight)))):src.width
     c.height=src===image?Math.max(1,Math.round(c.width*image.naturalHeight/image.naturalWidth)):src.height
     c.getContext('2d').drawImage(src,0,0,c.width,c.height)
    }
    c.style.opacity=i?mix:1
    if(q.effect==='zoom')c.style.transform='scale('+zoom+')'
   })
  }
  image.paintReveal=paint
  function tick(){
   if(!image.isConnected||image.manual)return
   const ms=performance.now()-start
   paint(ms)
   if(ms<duration*.8)requestAnimationFrame(tick)
  }
  if(image.manual)paint(image.position||0)
  else tick()
 }
 image.addEventListener('load',init,{once:true})
 if(image.complete&&image.naturalWidth)init()
}
export function seekReveal(image,ms){
 if(!image||image.tagName!=='IMG')return
 image.manual=true;image.position=ms;image.paintReveal?.(ms)
}
