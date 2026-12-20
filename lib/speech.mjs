import {createHash} from 'node:crypto'
const endpoint='https://api.deepinfra.com/v1/inference/openai/whisper-large-v3'
const deny=(condition,message)=>{if(!condition)throw Error(message)}
export function validateWav(b){
 // Canonical 16 kHz mono linear PCM only, with no embedded metadata or URLs.
 deny(b.length>=44+3200&&b.length<=44+160000&&b.length%2===0&&
  b.toString('ascii',0,4)==='RIFF'&&b.readUInt32LE(4)===b.length-8&&
  b.toString('ascii',8,16)==='WAVEfmt '&&b.readUInt32LE(16)===16&&
  b.readUInt16LE(20)===1&&b.readUInt16LE(22)===1&&b.readUInt32LE(24)===16000&&
  b.readUInt32LE(28)===32000&&b.readUInt16LE(32)===2&&b.readUInt16LE(34)===16&&
  b.toString('ascii',36,40)==='data'&&b.readUInt32LE(40)===b.length-44,'Invalid speech clip.')
}
export async function transcribe(bytes,game,key,send=fetch){
 const form=new FormData()
 form.append('audio',new Blob([bytes],{type:'audio/wav'}),'guess.wav')
 form.append('language','en')
 form.append('task','transcribe')
 form.append('temperature','0')
 // Whole-edition vocabulary only. Never single out the current solution.
 const terms=[...new Set(game?.cards?.map(q=>q.answers[0]).filter(Boolean)||[])]
 if(terms.length>=3)form.append('initial_prompt',('Trivia. '+terms.join(', ')+'.').slice(0,360))
 let response
 try{
  response=await send(endpoint,{method:'POST',headers:{Authorization:'Bearer '+key},body:form,signal:AbortSignal.timeout(6500),redirect:'error'})
 }catch{throw Error('Voice service unreachable. Try again.')}
 if([401,403].includes(response.status))throw Error('DeepInfra rejected the API key. Contact the host.')
 if(response.status===402)throw Error('DeepInfra billing needs attention.')
 if(response.status===429)throw Error('Voice service busy. Try again shortly.')
 deny(response.ok,'Voice service unavailable. Try again.')
 const data=await response.json().catch(()=>null)
 deny(typeof data?.text==='string','Voice service returned an invalid transcript.')
 return {text:data.text.trim().slice(0,300)}
}
async function limit(db,bucket,max,windowMs){
 const expires=(Math.floor(Date.now()/windowMs)+1)*windowMs
 const id=createHash('sha256').update(bucket+'-'+expires).digest('hex')
 const row=await db.one('insert into voice_limits(bucket,hits,expires) values(?,1,?) on conflict(bucket) do update set hits=voice_limits.hits+1 returning hits',id,expires)
 deny(Number(row.hits)<=max,'Voice request limit reached. Try again later.')
}
export async function speech(req,bytes,player,db,studio,runs){
 const key=process.env.DEEPINFRA_API_KEY?.trim()
 deny(key,'Voice is not configured. The host must add DEEPINFRA_API_KEY.')
 const mode=req.headers['x-voice'],id=req.headers['x-voice-id']
 deny(req.headers['content-type']==='audio/wav','Expected WAV audio.')
 validateWav(bytes)
 const game=await db.tx(async()=>{
  if(mode==='studio'){
   deny(await studio.auth(req),'Sign in to Studio again.')
   await limit(db,'studio-'+player,120,60000)
   return id?studio.decode(await studio.issued(id)):null
  }
  deny(typeof id==='string'&&/^[a-f0-9]{30,36}$/.test(id),'Missing game or run.')
  const ip=process.env.VERCEL?req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']:req.socket.remoteAddress
  await limit(db,'ip-'+String(ip).split(',')[0],360,60000)
  if(mode==='check'){
   deny(studio.live(await studio.issued(id)),'Choose a live game first.')
   await limit(db,'check-'+player,10,60000)
   return null
  }
  deny(mode==='play','Invalid speech request.')
  const run=await runs.find(id)
  deny(run&&run.player===player&&run.score==null&&Date.now()-run.started<600000,'This run is no longer active.')
  await limit(db,'run-'+id,64,3600000)
  return studio.decode(await studio.issued(run.edition))
 })
 // Keep external latency out of Neon/SQLite transactions.
 return transcribe(bytes,game,key)
}
