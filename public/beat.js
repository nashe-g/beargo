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
 }else if(kind==='miss'){
  note(294,.14,.065,0,'triangle',205);note(196,.19,.06,.095,'triangle',138)
 }else if(kind==='logo'){
  ;[659,988,1318].forEach((f,k)=>{note(f,.48,.06,k*.108);note(f/2,.37,.026,k*.108,'triangle')})
 }else if(kind==='pass')note(225,.22,.045,0,'triangle',72)
 else if(kind==='end')note(166,.48,.06,0,'sawtooth',65)
 else if(kind==='finish')[523,659,784,1046].forEach((f,k)=>note(f,.38,.072,k*.075))
 else note(411,.13,.065)
}
// Four-bar syncopated bass, bell and percussion loop. Schedule ahead on
// the audio clock so clue loads and delayed animation frames don't break it.
let bus
export function backing(state){
 stopBeat()
 wake()
 if(!ctx||!prefs.music)return
 const mix=bus=ctx.createGain()
 mix.connect(ctx.destination)
 const bass=[110,87.307,130.813,97.999]
 const scale=[440,523.25,587.33,659.25,784,880,1046.5,1174.66]
 const hook=[0,-1,-1,2,-1,-1,3,-1,4,-1,3,-1,-1,1,-1,-1,
             -1,-1,0,-1,1,-1,-1,3,-1,2,-1,-1,0,-1,1,-1]
 let at=ctx.currentTime+.03
 tick=0
 function play(freq,duration,volume,wave='sine',finish=freq,delay=0){
  const start=at+delay,osc=ctx.createOscillator(),amp=ctx.createGain()
  osc.type=wave;osc.frequency.setValueAtTime(freq,start)
  osc.frequency.exponentialRampToValueAtTime(finish,start+duration)
  amp.gain.setValueAtTime(.00001,start)
  amp.gain.exponentialRampToValueAtTime(volume,start+.009)
  amp.gain.exponentialRampToValueAtTime(.00001,start+duration)
  osc.connect(amp);amp.connect(mix);osc.start(start);osc.stop(start+duration+.01)
 }
 const pulse=()=>{
  if(bus!==mix)return
  if(ctx.state!=='running')ctx.resume().catch(()=>{})
  const {time,duck,target}=state()
  const urgent=time>=64000||target>time&&target-time<=2300
  mix.gain.setTargetAtTime(duck ? .20 : 1,ctx.currentTime,.055)
  at=Math.max(at,ctx.currentTime)
  while(at<ctx.currentTime+.18){
   const step=tick%16,root=bass[Math.floor(tick/16)%4]
   if([0,6,10,14].includes(step))play(root*(step===14?1.5:1),.48,.058,'triangle')
   if([0,6,8,14].includes(step))play(148,.21,.105,'sine',39)
   if(step===4||step===12){
    play(315,.13,.031,'triangle',149)
    play(1850,.088,.009,'triangle',460,.013)
   }
   if(step%4===2||urgent&&step%2)play(4200,.044,.007,'triangle',2920)
   const key=hook[tick%32]
   if(key>=0){
    play(scale[key],.34,.021);play(scale[key]*2,.11,.006)
    play(scale[key],.32,.006,'sine',scale[key],.21)
   }
   if(urgent&&step%4===0)play(987,.11,.019)
   tick++;at+=urgent ? .108 : .135
  }
  track=setTimeout(pulse,65)
 }
 pulse()
}
export function stopBeat(){
 clearTimeout(track)
 const old=bus;bus=null
 if(old){
  old.gain.cancelScheduledValues(ctx.currentTime)
  old.gain.setTargetAtTime(0,ctx.currentTime,.045)
  setTimeout(()=>old.disconnect(),260)
 }
}
