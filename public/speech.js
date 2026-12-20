import loadDetector from './vad.js'
export function wav(frames){
 const size=frames.length*640
 const data=new ArrayBuffer(44+size),v=new DataView(data)
 for(const [offset,s] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])
  for(let i=0;i<s.length;i++)v.setUint8(offset+i,s.charCodeAt(i))
 for(const [i,n] of [[4,36+size],[16,16],[24,16000],[28,32000],[40,size]])v.setUint32(i,n,true)
 for(const [i,n] of [[20,1],[22,1],[32,2],[34,16]])v.setUint16(i,n,true)
 let offset=44
 for(const f of frames)for(const sample of f){v.setInt16(offset,sample,true);offset+=2}
 return new Blob([data],{type:'audio/wav'})
}
export async function recognize(clip,mode,id='',signal){
 const start=performance.now(),abort=new AbortController()
 const cancel=()=>abort.abort()
 const timeout=setTimeout(cancel,10000)
 signal?.addEventListener('abort',cancel)
 try{
  const resp=await fetch('/api/speech',{method:'POST',headers:{'Content-Type':'audio/wav','X-Voice':mode,'X-Voice-Id':id},body:clip,signal:abort.signal})
  const data=await resp.json()
  if(!resp.ok||typeof data.text!=='string')throw Error(data.error||'Speech service unavailable.')
  return {text:data.text,ms:Math.round(performance.now()-start)}
 }catch(e){
  if(e.name==='AbortError'||e instanceof TypeError||e instanceof SyntaxError)throw Error('Voice connection interrupted. Try again.')
  throw e
 }finally{clearTimeout(timeout);signal?.removeEventListener('abort',cancel)}
}
// WebRTC VAD classifies 20 ms frames. Keep an onset buffer, then wait for
// silence. Charge the last voiced frame, excluding trailing quiet and HTTP time.
export function gate(detector){
 let frames=[],voiced=0,quiet=0,last=0,peak=0
 function clear(){frames=[];voiced=quiet=last=peak=0}
 function flush(){
  const part=voiced>=5&&peak>=.005?{clip:wav(frames),end:last}:null
  clear()
  return part
 }
 function frame(samples,now){
  let sum=0
  for(const x of samples)sum+=x*x
  const rms=Math.sqrt(sum/samples.length)/32768
  const talking=detector.processFrame(samples)===1&&rms>.002
  frames.push(samples)
  if(talking){voiced++;quiet=0;last=now;peak=Math.max(peak,rms)}
  else if(voiced)quiet++
  else if(frames.length>10)frames.shift()
  if(quiet>=12||frames.length>=215)return flush()
 }
 return {clear,frame,flush}
}
let loading
export function preloadVoice(){
 if(!loading){
  loading=loadDetector()
  loading.catch(()=>{loading=null})
 }
 return loading
}

export function setupError(stage,message){
 return Object.assign(new Error(message),{stage})
}
function within(promise,ms,signal,stage,message){
 return new Promise((resolve,reject)=>{
  const cancel=()=>finish(reject,new DOMException('Canceled','AbortError'))
  function finish(fn,value){
   clearTimeout(timer)
   signal?.removeEventListener('abort',cancel)
   fn(value)
  }
  const timer=setTimeout(()=>finish(reject,setupError(stage,message)),ms)
  signal?.addEventListener('abort',cancel,{once:true})
  promise.then(value=>finish(resolve,value),err=>finish(reject,err))
  if(signal?.aborted)cancel()
 })
}
export async function openMic({video=false,signal,preview,progress=()=>{}}={}){
 if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode||!window.AudioContext)
  throw setupError('support','Open this link directly in a current browser over HTTPS.')
 const ctx=new AudioContext()
 let stream,node,detector,handler,closed=false,lastFrame=0
 const close=()=>{
  if(closed)return
  closed=true;handler=null
  if(node){node.port.onmessage=null;node.disconnect()}
  detector?.destroy()
  stream?.getTracks().forEach(t=>t.stop())
  if(preview&&preview.srcObject===stream){preview.srcObject=null;preview.hidden=true}
  ctx.close().catch(()=>{})
 }
 try{
  // Do both inside the original user gesture. Never await resume before capture.
  ctx.resume().catch(()=>{})
  const request=navigator.mediaDevices.getUserMedia({
   audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video
  }).then(media=>{
   if(closed||signal?.aborted)media.getTracks().forEach(t=>t.stop())
   else stream=media
   return media
  })
  const model=preloadVoice()
  const work=ctx.audioWorklet.addModule('/pcm.js')
  work.catch(()=>{})
  await within(request,20000,signal,'permission','Still waiting for access. Allow the browser to use your camera and microphone, then retry.')
  if(!stream?.getAudioTracks().length||video&&!stream.getVideoTracks().length)
   throw setupError('tracks','A device did not connect. Check permissions and retry.')
  progress('Getting you ready…')
  let playing=Promise.resolve()
  if(preview){
   preview.muted=true;preview.playsInline=true;preview.hidden=false
   preview.srcObject=stream
   playing=preview.play().catch(()=>{throw setupError('preview','Camera preview did not start. Close other camera apps and retry.')})
  }
  if(ctx.state!=='running')ctx.resume().catch(()=>{})
  const [Detector]=await within(Promise.all([model,work,playing]),8000,signal,'initialize','Camera or audio setup stalled. Try again.')
  detector=new Detector(2,16000)
  const captureFrames=gate(detector)
  try{node=new AudioWorkletNode(ctx,'beargo-pcm',{channelCount:1,channelCountMode:'explicit'})}
  catch{node=new AudioWorkletNode(ctx,'beargo-pcm')}
  const source=ctx.createMediaStreamSource(stream),analyser=ctx.createAnalyser(),mute=ctx.createGain()
  analyser.fftSize=512;mute.gain.value=0
  let confirm
  const flowing=new Promise(resolve=>{confirm=resolve})
  node.port.onmessage=ev=>{
   if(closed)return
   lastFrame=performance.now()
   if(confirm){confirm();confirm=null}
   if(!handler)return
   const part=captureFrames.frame(ev.data,lastFrame)
   if(part)handler(part)
  }
  source.connect(analyser);source.connect(node);node.connect(mute);mute.connect(ctx.destination)
  await within(flowing,4500,signal,'samples','No audio is reaching the game. Check your microphone and try again.')
  return {stream,analyser,close,
   listen(fn){captureFrames.clear();handler=fn},
   flush(){const part=captureFrames.flush();const fn=handler;handler=null;if(part)fn?.(part)},
   alive:()=>!closed&&stream.getTracks().every(t=>t.readyState==='live')&&ctx.state==='running'&&performance.now()-lastFrame<2000}
 }catch(err){close();throw err}
}
