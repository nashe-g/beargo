let ctx,track,tick=0,streak=0
export const prefs={music:localStorage.music!=='off',sound:localStorage.sound!=='off'}
export function wake(){
 if(!window.AudioContext)return
 ctx??=new AudioContext()
 ctx.resume().catch(()=>{})
}
function note(f,length,gain,delay=0,type='sine',end=f){
 if(!ctx)return
 const o=ctx.createOscillator(),v=ctx.createGain(),t=ctx.currentTime+delay
 o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+length)
 o.type=type;o.connect(v);v.connect(ctx.destination)
 v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(gain,t+.008);v.gain.exponentialRampToValueAtTime(.0001,t+length)
 o.start(t);o.stop(t+length+.02)
}
export function hit(kind){
 if(kind!=='yes')streak=0
 if(!prefs.sound)return
 if(kind==='yes'){
  const f=[523,587,659,784,880,1046][Math.min(streak++,5)]
  note(f,.17,.09);note(f*1.5,.17,.04,.055)
 }else if(kind==='pass')note(225,.22,.045,0,'triangle',72)
 else if(kind==='end')note(166,.48,.06,0,'sawtooth',65)
 else if(kind==='finish')[523,659,784,1046].forEach((f,k)=>note(f,.38,.072,k*.075))
 else note(411,.13,.065)
}
export function backing(state){
 stopBeat();tick=0
 const pulse=()=>{
  const {time,duck,target}=state()
  const urgent=time>=25000||target>time&&target-time<=2300
  if(prefs.music&&!duck){
   const root=[130.81,110,146.83,98][Math.floor(tick/8)%4]
   if(tick%2===0)note(root,.22,.04,0,'triangle')
   if(tick%4===0)note(127,.14,.07,0,'sine',42)
   if(tick%4===3)note(root*4,.11,.014)
   if(time>10000&&tick%2)note(890,.035,.014)
   if(urgent)note(1300,.045,.021)
  }
  tick++;track=setTimeout(pulse,urgent?185:255)
 }
 pulse()
}
export function stopBeat(){clearTimeout(track)}
