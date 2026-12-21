import {insights} from './lib/insights.mjs'
import {randomBytes,timingSafeEqual,createHash} from 'node:crypto'
import {writeFileSync,readFileSync,existsSync} from 'node:fs'
import {insertIgnore,hosted} from './lib/db.mjs'
import {blobAccess} from './lib/store.mjs'

const uid=()=>randomBytes(18).toString('hex')
const digest=s=>createHash('sha256').update(String(s)).digest()
const text=(s,max=120)=>String(s||'').trim().slice(0,max)
function must(test,message){if(!test)throw Error(message)}
const zone=process.env.EDITOR_TZ||'America/Chicago'
const format=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'})
const wall=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const minute=()=>wall.format(new Date())
const today=()=>format.format(new Date())
export const checkType=(buf,type)=>{
 const matches=s=>buf.subarray(0,s.length/2).toString('hex')===s
 const tag=buf.toString('ascii',4,8)
 return ({
 'image/png':matches('89504e470d0a1a0a'),'image/jpeg':matches('ffd8ff'),'image/gif':matches('47494638'),
 'image/webp':matches('52494646')&&tag==='WEBP','video/mp4':tag==='ftyp','video/webm':matches('1a45dfa3'),
 'audio/mpeg':matches('494433')||(buf[0]===255&&(buf[1]&224)===224),
 'audio/wav':matches('52494646')&&buf.toString('ascii',8,12)==='WAVE',
 'audio/mp4':tag==='ftyp','audio/ogg':matches('4f676753')
 })[type]===true
}
export async function studio({db,store}){
 const keyfile=db.data?db.data+'/studio.key':null
 if(!process.env.STUDIO_KEY){
  must(!hosted&&keyfile,'STUDIO_KEY is required for this deployment')
  if(!existsSync(keyfile)){
   writeFileSync(keyfile,uid(),{mode:0o600,flag:'wx'})
   console.log('Studio access key written to '+keyfile+' (private).')
  }
 }
 const secret=process.env.STUDIO_KEY||readFileSync(keyfile,'utf8').trim()
 must(secret.length>=16,'Use a Studio key of at least 16 characters')
 const session=req=>req.headers.cookie?.match(/(?:^|; )studio=([a-f0-9]{36})/)?.[1]
 const auth=async req=>{
  const id=session(req)
  if(!id)return false
  const row=await db.one('select expires from studio_sessions where id=?',id)
  return row?.expires>Date.now()
 }
 const issued=id=>db.one('select * from issues where id=?',id)
 const due=time=>!time||time==='now'||time<=minute()
const released=r=>!r.slot||r.slot<today()||r.slot===today()&&due(JSON.parse(r.body).time)
 const live=r=>r?.state==='released'&&(!r.slot||r.slot===today()&&released(r))
 const decode=row=>({...JSON.parse(row.body),id:row.id,date:row.slot,state:row.state,updated:row.updated})
 const library=async()=>(await db.all("select * from issues where state='released' and (slot='' or slot=?) order by slot desc,updated desc",today())).filter(live).map(decode)
 async function normalize(b,final){
  const g={title:text(b.title,58),teaser:text(b.teaser,140),cover:text(b.cover),date:text(b.date,10),theme:['violet','pink','ice','lime'].includes(b.theme)?b.theme:'violet',notes:text(b.notes,500)}
  g.time=g.date&&b.time?String(b.time):g.date?'00:00':'now'
  must(g.time==='now'||/^([01]\d|2[0-3]):[0-5]\d$/.test(g.time),'Choose a valid release time')
  must(!g.date||/^\d{4}-\d\d-\d\d$/.test(g.date)&&Number.isFinite(Date.parse(g.date))&&new Date(g.date).toISOString().startsWith(g.date),'Invalid date')
  if(final){
   must(g.title,'Give the game a title')
   must(!g.date||g.date>=today(),'Pick today or a future date')
   if(g.time==='now'){
    if(!g.date||g.date===today())g.time=minute()
    else g.time='00:00'
   }
   if(g.date)must(!await db.one("select id from issues where slot=? and state='released'",g.date),'This date is already booked')
  }
  if(g.cover)must(await db.one("select * from assets where id=? and mime like 'image/%'",g.cover),'Choose an image for the cover')
  must(Array.isArray(b.cards)&&b.cards.length<=24,'Use up to 24 clues')
  if(final)must(b.cards.length===7,'Publish exactly seven clues. Save a draft to finish later.')
  g.cards=[]
  for(const [k,v] of b.cards.entries()){
   must(Array.isArray(v.answers)&&v.answers.length<=30&&v.answers.every(a=>String(a).length<=80),'Use up to 30 answers of 80 characters each.')
   const q={asset:text(v.asset),prompt:text(v.prompt,150),answers:[...new Set(v.answers.map(a=>text(a,80)).filter(Boolean))].slice(0,30),seconds:10,effect:text(v.effect),clip:Number(v.clip)||0,start:Number(v.start)||0,silent:!!v.silent,after:text(v.after,100)}
   q.volume=Number(v.volume??100)
   must(Number.isFinite(q.volume)&&q.volume>=0&&q.volume<=100,'Volume must be between 0 and 100')
   q.loop=v.loop==null?!q.start&&!q.clip:!!v.loop
   q.freeze=!!v.freeze
   q.emoji=!!v.emoji
   const asset=q.asset&&await db.one('select * from assets where id=?',q.asset)
   must(!q.asset||asset,'File missing')
   must(q.answers.every(a=>!['pass','skip'].includes(a.toLowerCase())),'Pass and skip are reserved voice commands.')
   q.type=asset?asset.mime.split('/')[0]:'text'
   must(['plain','zoom','blur','shadow','pixel'].includes(q.effect)&&q.start>=0&&q.start<86400&&q.clip>=0&&q.clip<=q.seconds,'Check timing or reveal. Clip length cannot exceed the clue timer.')
   if(final)must((q.asset||q.prompt)&&q.answers.length,'Check clue '+(k+1)+': add media or text and an answer')
   g.cards.push(q)
  }
  return g
 }
 async function action(op,b){
  if(op==='insights'){must(await issued(b.id),'Unknown game');return insights(db,b.id)}
  if(op==='preview'){const r=await issued(b.id);must(r,'Unknown game');return decode(r)}
  if(op==='list'){
   const games=[]
   for(const r of await db.all('select * from issues order by updated desc')){
    const stats=await db.one('select count(*) as starts,count(score) as finishes,round(avg(score)) as avg from runs join rooms on room=rooms.id where edition=?',r.id)
    const runs=await db.one('select count(*) as starts,count(score) as finishes,sum(score) as sumtime from performances where edition=?',r.id)
    const ms=Number(stats.avg||0)*stats.finishes+Number(runs.sumtime||0)
    stats.starts+=runs.starts;stats.finishes+=runs.finishes
    stats.avg=stats.finishes?Math.round(ms/stats.finishes):null
    games.push({...decode(r),stats})
   }
   return {today:today(),minute:minute(),zone,assets:await db.all('select * from assets order by created desc'),games}
  }
  if(op==='archive'||op==='takedown'){
   const r=await issued(b.id);must(r,'Unknown game')
   const state=op==='takedown'?'draft':'archived'
   await db.exec('update issues set state=?,updated=? where id=?',state,Date.now(),r.id)
   await db.exec('insert into log values(?,?,?)',r.id,op,Date.now())
   return decode(await issued(r.id))
  }
  if(op==='delete'){
   const r=await issued(b.id);must(r,'Unknown game')
   for(const p of await db.all('select id from performances where edition=?',r.id)){
    for(const f of await db.all('select * from footage where performance=?',p.id))await store.removeMedia(f.id,f.url)
    await db.exec('delete from footage where performance=?',p.id)
    await db.exec('delete from score_images where performance=?',p.id)
   }
   await db.exec('delete from performances where edition=?',r.id)
   await db.exec('delete from pulse_events where edition=?',r.id)
   for(const room of await db.all('select id from rooms where edition=?',r.id)){
    for(const run of await db.all('select id from runs where room=?',room.id)){
     const media=await db.one('select url from media where id=?',run.id)
     if(media)await store.removeMedia(run.id,media.url)
     await db.exec('delete from media where id=?',run.id)
     await db.exec('delete from stamps where run=?',run.id)
    }
    await db.exec('delete from reigns where room=?',room.id)
    await db.exec('delete from runs where room=?',room.id)
    await db.exec('delete from rooms where id=?',room.id)
   }
   await db.exec('delete from attached where issue=?',r.id)
   await db.exec('delete from log where issue=?',r.id)
   await db.exec('delete from issues where id=?',r.id)
   return {}
  }
  if(op==='save'||op==='publish'){
   const final=op==='publish',g=await normalize(b,final),id=b.id||uid()
   const old=await issued(id)
   if(b.id)must(old&&b.updated===old.updated,'This draft changed. Reload before editing.')
   if(b.id)must(old.state==='draft','Take the game down before editing.')
   const updated=Date.now()
   if(db.pg)await db.exec('insert into issues(id,state,slot,body,updated) values(?,?,?,?,?) on conflict (id) do update set state=excluded.state,slot=excluded.slot,body=excluded.body,updated=excluded.updated',id,final?'released':'draft',g.date,JSON.stringify(g),updated)
   else await db.exec('insert or replace into issues values(?,?,?,?,?)',id,final?'released':'draft',g.date,JSON.stringify(g),updated)
   await db.exec('delete from attached where issue=?',id)
   for(const key of [g.cover,...g.cards.map(x=>x.asset)].filter(Boolean))await db.exec(insertIgnore(db,'attached',['issue','asset']),id,key)
   await db.exec('insert into log values(?,?,?)',id,op,updated)
   return decode(await issued(id))
  }
  throw Error('Invalid action')
 }
 async function saveAsset({id,name,mime,bytes,url}){
  await db.exec('insert into assets(id,name,mime,bytes,created,url) values(?,?,?,?,?,?)',id,text(name),mime,bytes,Date.now(),url||null)
  return db.one('select * from assets where id=?',id)
 }
 async function readBody(req,limit){
  let size=0;const chunks=[]
  for await(const part of req){size+=part.length;must(size<=limit,'File too large');chunks.push(part)}
  return Buffer.concat(chunks)
 }
 async function serveAsset(req,res,key){
  const item=await db.one('select * from assets where id=?',key)
  const publicAsset=(await db.all("select issues.*,case when exists(select 1 from rooms where edition=issues.id) or exists(select 1 from performances where edition=issues.id) then 1 else 0 end as played from attached join issues on issue=issues.id where asset=?",key)).some(r=>r.played||r.state==='released'&&released(r))
  if(!item||(!await auth(req)&&!publicAsset))return res.writeHead(404).end()
  const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
  const start=Number(range?.[1]||0),end=Math.min(Number(range?.[2]||item.bytes-1),item.bytes-1)
  if(end<start)return res.writeHead(416).end()
  res.setHeader('Content-Type',item.mime);res.setHeader('Accept-Ranges','bytes')
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('Content-Length',end-start+1)
  if(range){res.statusCode=206;res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+item.bytes)}
  if(store.blob){
   const result=await store.fetch(item.url,range?`bytes=${start}-${end}`:undefined)
   if(!result?.stream)return res.writeHead(404).end()
   const {Readable}=await import('node:stream')
   return Readable.fromWeb(result.stream).on('error',()=>res.destroy()).pipe(res)
  }
  return store.stream(key,start,end).on('error',()=>res.destroy()).pipe(res)
 }
 async function handle(req,res,path){
  const asset=path.match(/^\/asset\/([a-f0-9]{36})$/)
  if(asset)return serveAsset(req,res,asset[1])
  res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store')
  const op=path.slice(8)
  const send=v=>res.end(JSON.stringify(v))
  try{
   must(req.method==='POST'&&req.headers['x-studio']==='1'&&(!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin'),'Use Studio')
   if(op!=='login'&&!await auth(req))return res.writeHead(401).end('{"error":"Sign in to Studio"}')
   if(op==='mode')return send({blob:store.blob,access:blobAccess()})
   if(op==='upload'){
    must(!store.blob,'Use direct upload')
    const mime=req.headers['content-type'],id=uid()
    const buf=await readBody(req,32*1024*1024)
    must(buf.length>12&&checkType(buf,mime),'Unsupported media. Try JPEG, PNG, GIF, WebP, MP4, WebM, MP3, M4A, Ogg or WAV.')
    await store.put(id,buf,mime)
    return send(await saveAsset({id,name:decodeURIComponent(req.headers['x-name']||'Upload'),mime,bytes:buf.length}))
   }
   const buf=await readBody(req,200000)
   const b=JSON.parse(buf.toString()||'{}')
   if(op==='commit'){
    must(store.blob,'Direct upload is not enabled')
    must(/^studio\/[a-zA-Z0-9._-]+$/.test(b.pathname||''),'Invalid upload path')
    const mime=({'audio/x-wav':'audio/wav','audio/x-m4a':'audio/mp4'})[b.mime]||b.mime
    const bytes=Number(b.bytes)
    must(bytes>12&&bytes<=32*1024*1024,'File too large')
    const head=await store.head(null,32,b.url)
    must(checkType(head,mime),'Unsupported media. Try JPEG, PNG, GIF, WebP, MP4, WebM, MP3, M4A, Ogg or WAV.')
    const id=uid()
    return send(await saveAsset({id,name:b.name,mime,bytes,url:b.url}))
   }
   if(op==='login'||op==='logout'){
    const id=uid()
    const prev=session(req)
    if(prev)await db.exec('delete from studio_sessions where id=?',prev)
    await db.exec('delete from studio_sessions where expires<?',Date.now())
    if(op==='login'){
     await db.exec('delete from studio_failures where at<?',Date.now()-60000)
     const fails=await db.one('select count(*) as n from studio_failures')
     must(Number(fails.n)<12,'Try again in one minute')
     if(!timingSafeEqual(digest(b.key),digest(secret))){
      await db.exec('insert into studio_failures(at) values(?)',Date.now())
      throw Error('Incorrect Studio key')
     }
     await db.exec('insert into studio_sessions(id,expires) values(?,?)',id,Date.now()+8*3600000)
    }
    const secure=process.env.SECURE_COOKIE||process.env.VERCEL
    res.setHeader('Set-Cookie','studio='+id+'; HttpOnly; Path=/; SameSite=Strict; Max-Age='+(op==='login'?28800:0)+(secure?'; Secure':''))
    return send({})
   }
   const result=await db.tx(()=>action(op,b))
   send(result)
  }catch(e){res.statusCode=400;send({error:e.code?'Studio could not save':e.message})}
 }
 async function upcoming(){
  const row=(await db.all("select slot,body from issues where slot>=? and state='released' order by slot limit 2",today())).find(r=>!released(r))
  return row?.slot
 }
 return {handle,library,live,issued,decode,upcoming,auth}
}
