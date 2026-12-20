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
export async function openMic(){
 if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode)throw Error('Open in a modern browser over HTTPS to use voice.')
 const ctx=new AudioContext()
 let stream,node,detector,handler,closed=false
 const close=()=>{
  if(closed)return
  closed=true;handler=null
  if(node){node.port.onmessage=null;node.disconnect()}
  detector?.destroy()
  stream?.getTracks().forEach(t=>t.stop())
  ctx.close().catch(()=>{})
 }
 try{
  await ctx.resume()
  stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
  const [Detector]=await Promise.all([loadDetector(),ctx.audioWorklet.addModule('/pcm.js')])
  detector=new Detector(2,16000)
  const capture=gate(detector)
  node=new AudioWorkletNode(ctx,'beargo-pcm',{channelCount:1,channelCountMode:'explicit'})
  const source=ctx.createMediaStreamSource(stream),analyser=ctx.createAnalyser()
  analyser.fftSize=512
  source.connect(analyser);source.connect(node);node.connect(ctx.destination)
  node.port.onmessage=ev=>{
   if(!handler)return
   const part=capture.frame(ev.data,performance.now())
   if(part)handler(part)
  }
  return {stream,analyser,close,
   listen(fn){capture.clear();handler=fn},
   flush(){const part=capture.flush();const fn=handler;handler=null;if(part)fn?.(part)},
   alive:()=>!closed&&stream.getAudioTracks()[0]?.readyState==='live'&&ctx.state==='running'}
 }catch(err){close();throw err}
}
