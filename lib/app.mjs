import {speech} from './speech.mjs'
import {personal} from './personal.mjs'
import {randomBytes,randomInt} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {handleUpload} from '@vercel/blob/client'
import {studio} from '../studio.mjs'
import {matches} from '../deck.mjs'
import {openDb,insertIgnore,lock} from './db.mjs'
import {openStore,blobAccess} from './store.mjs'

const token=()=>randomBytes(15).toString('hex'),day=86400000
const types={js:'text/javascript',css:'text/css',svg:'image/svg+xml',png:'image/png',ttf:'font/ttf',html:'text/html'}
const clean=(v,n)=>String(v||'').trim().replace(/[<>\x00-\x1f]/g,'').slice(0,n)
function check(v,msg='Unavailable'){if(!v)throw new Error(msg)}
const secure=()=>process.env.SECURE_COOKIE||process.env.VERCEL
const csp="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob: data:; connect-src 'self' https://vercel.com https://*.vercel.com https://*.blob.vercel-storage.com https://blob.vercel-storage.com; frame-ancestors 'none'"

function routePath(req){
 const u=new URL(req.url||'/','http://beargo.local')
 if(u.pathname==='/api/index'||u.pathname==='/api'){
  if(u.searchParams.get('card'))return '/card/'+u.searchParams.get('card')
  if(u.searchParams.get('share'))return '/p/'+u.searchParams.get('share')
  if(u.searchParams.get('studio'))return '/studio/'+u.searchParams.get('studio')
  if(u.searchParams.get('asset'))return '/asset/'+u.searchParams.get('asset')
  if(u.searchParams.get('op'))return '/api/'+u.searchParams.get('op')
 }
 return u.pathname
}

async function readBody(req,limit){
 const chunks=[];let size=0
 for await(const part of req){size+=part.length;check(size<limit,'Request too large');chunks.push(part)}
 return Buffer.concat(chunks)
}

function checkMedia(media,len){
 check(Array.isArray(media)&&media.length===len)
 for(const m of media){
  check(Array.isArray(m.frames)&&m.frames.length<=85)
  for(const f of m.frames)check(Number.isInteger(f.t)&&f.t>=0&&f.t<=13000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.src)&&f.src.length<45000)
  if(m.audio)check(/^data:audio\/(webm|ogg|mp4)[^,]{0,80},[\w+/=]+$/.test(m.audio))
 }
}

let boot
export async function createApp(){
 if(boot)return boot
 boot=start()
 return boot
}

async function start(){
 const db=await openDb()
 const store=openStore(db.data||process.env.DATA_DIR||'data')
 const studioApp=await studio({db,store})
 const runs=personal(db,store,studioApp)
 const room=id=>db.one('select * from rooms where id=?',id)
 const run=id=>db.one('select * from runs where id=?',id)
 const mine=(r,p)=>db.one('select * from runs where room=? and player=?',r,p)
 const profile=r=>r&&({name:r.name,avatar:r.avatar,id:r.id})
 const deck=r=>JSON.parse(r.deck)
 async function previousDaily(r,p){
  if(!r.edition||!(await studioApp.issued(r.edition))?.slot)return null
  return db.one('select runs.* from runs join rooms on runs.room=rooms.id where runs.player=? and rooms.edition=? and runs.score is not null order by runs.started limit 1',p,r.edition)
 }
 async function getMedia(id){
  const row=await db.one('select body,url from media where id=? and expires>?',id,Date.now())
  if(!row)return []
  if(row.url){
   const buf=await store.readMedia(id,row.url)
   return JSON.parse(buf?.toString()||'[]')
  }
  return JSON.parse(row.body||'[]')
 }
 async function finish(r,a,b){
  if(a.receipt)return JSON.parse(a.receipt)
  check(Date.now()-a.started<600000,'Attempt expired. Start a fresh pack.')
  check(b.rows?.length===deck(r).length)
  const rows=deck(r).map((q,k)=>{
   const v=b.rows[k],word=clean(v.word,90),ok=matches(q,word)
   const cap=(q.seconds||5)*1000,clock=v=>Math.min(cap,Math.max(0,Math.round((Number(v)||0)/100)*100))
   return {ok,time:ok?clock(v.time):cap,seal:clock(v.seal??cap),end:clock(v.end??cap),word:ok?q.answers[0]:word?'Miss':'Pass'}
  })
  const score=rows.reduce((s,x)=>s+x.time,0)
  const locked=await db.one('select * from rooms where id=?'+lock(db),r.id)
  const current=await run(a.id)
  if(current.receipt)return JSON.parse(current.receipt)
  const prev=await run(locked.champ),won=!prev||score<prev.score
  const receipt={score,won,prev:profile(prev)||null}
  await db.exec('update runs set score=?,results=?,receipt=? where id=?',score,JSON.stringify(rows),JSON.stringify(receipt),a.id)
  if(won){
   await db.exec('insert into reigns values(?,?,?)',locked.id,a.id,Date.now())
   await db.exec('update rooms set champ=?,expires=? where id=?',a.id,prev?locked.expires:Date.now()+day,locked.id)
  }
  return receipt
 }
 async function saveMedia(a,media,url){
  const now=Date.now()
  if(url){
   check(store.blob&&/^https:\/\/.+\.blob\.vercel-storage\.com\//.test(url),'Upload unavailable')
   const buf=await store.readMedia(a.id,url)
   const parsed=JSON.parse(buf.toString())
   checkMedia(parsed,deck(await room(a.room)).length)
   await db.exec(insertIgnore(db,'media',['id','expires','body','url']),a.id,now+7*day,null,url)
   return
  }
  checkMedia(media,deck(await room(a.room)).length)
  if(store.blob){
   const saved=await store.putMedia(a.id,Buffer.from(JSON.stringify(media)))
   await db.exec(insertIgnore(db,'media',['id','expires','body','url']),a.id,now+7*day,null,saved.url)
   return
  }
  await db.exec(insertIgnore(db,'media',['id','expires','body','url']),a.id,now+7*day,JSON.stringify(media),null)
 }
 async function api(op,b,p){
  if(op.startsWith('run-'))return runs.api(op.slice(4),b,p)
  if(op==='config')return {blob:store.blob,access:blobAccess()}
  if(op==='home'){
   const games=[]
   for(const g of await studioApp.library()){
    games.push({
     id:g.id,title:g.title,teaser:g.teaser,theme:g.theme,cover:g.cover,date:g.date,count:g.cards.length,
     types:[...new Set(g.cards.map(c=>c.type))],played:g.date?(await previousDaily({edition:g.id},p))?.room:null
    })
   }
   return {upcoming:await studioApp.upcoming(),games,recent:await db.all('select rooms.id,title,score,champ=runs.id as crown,expires from runs join rooms on rooms.id=room where player=? and score is not null and edition is not null order by started desc limit 12',p)}
  }
  if(op==='create'){
   const row=await studioApp.issued(b.kind),id=token()
   check(studioApp.live(row),'This game is no longer live')
   const g=studioApp.decode(row)
   await db.exec('insert into rooms(id,title,deck,kind,owner,champ,expires,callout,edition) values(?,?,?,?,?,NULL,?,?,?)',id,g.title,JSON.stringify(g.cards),g.id,p,Date.now()+day,clean(b.callout,90),g.id)
   return {id}
  }
  const r=await room(b.id)
  check(r?.edition&&(r.champ||r.owner===p),'Challenge unavailable')
  const a=await mine(r.id,p),c=await run(r.champ),now=Date.now()
  if(op==='room'){
   const history=await db.all('select name,score,at from reigns join runs on runs.id=reigns.run where reigns.room=? order by at desc, reigns.run desc limit 30',r.id)
   const defenses=c?(await db.one('select count(*) as n from runs where opp=? and score>=?',c.id,c.score)).n:0
   return {count:deck(r).length,types:[...new Set(deck(r).map(c=>c.type))],id:r.id,title:r.title,kind:r.kind,callout:r.callout,champ:profile(c),mine:profile(a),done:a?.score!=null,expires:r.expires,history,defenses:Number(defenses),dailyScore:(await previousDaily(r,p))?.score,expired:now>=r.expires,abandoned:a&&now-a.started>=600000}
  }
  if(op==='start'||op==='reuse'){
   check(!a,'You already started this round.')
   check(now<r.expires,'The crown is closed.')
   check((b.champ||null)===r.champ,'The crown just changed! Open the new duel.')
   const name=clean(b.name,18)||'Bear',avatar=randomInt(6),id=token()
   await db.exec('insert into runs values(?,?,?,?,?,?,?,NULL,NULL,NULL)',id,r.id,p,name,avatar,r.champ,now)
   const previous=await previousDaily(r,p)
   if(op==='reuse'){
    check(previous,'Daily score unavailable')
    const rows=JSON.parse(previous.results).map(v=>({...v,word:v.ok?v.word:''}))
    return finish(r,await run(id),{rows})
   }
   check(!previous,'Use your existing daily score for this chat.')
   if((await studioApp.issued(r.edition))?.slot)check(!await db.one('select 1 as n from runs join rooms on room=rooms.id where player=? and edition=? and runs.id<>?',p,r.edition,id),'Daily attempt already started in another room')
   const questions=deck(r)
   const media=c?await getMedia(c.id):[]
   const rival=c?JSON.parse(c.results).map((row,n)=>({
     ...row,frames:(media[n]?.frames||[]).filter(f=>f.t<row.seal-200)
   })):null
   return {questions,rival,avatar}
  }
  check(a)
  if(op==='finish')return finish(r,a,b)
  if(op==='delete'){
   const row=await db.one('select url from media where id=?',a.id)
   await db.exec('delete from media where id=?',a.id)
   if(row?.url)await store.removeMedia(a.id,row.url)
   else await store.removeMedia(a.id)
   return {}
  }
  check(a.receipt,'Complete your round first')
  if(op==='upload'){
   check(now-a.started<900000)
   await saveMedia(a,b.media,b.url)
   return {}
  }
  const stamps=()=>db.all('select name,stamp from stamps join runs on stamps.run=runs.id where stamps.room=? order by at desc limit 10',r.id)
  if(op==='stamp'){
   check(Number.isInteger(b.stamp)&&b.stamp>=0&&b.stamp<5)
   if(db.pg)await db.exec('insert into stamps(room,run,stamp,at) values(?,?,?,?) on conflict (run) do update set room=excluded.room,stamp=excluded.stamp,at=excluded.at',r.id,a.id,b.stamp,Date.now())
   else await db.exec('insert or replace into stamps values(?,?,?,?)',r.id,a.id,b.stamp,Date.now())
   return stamps()
  }
  if(op==='result'){
   const me=b.defense?await run(b.defense):a
   check(me&&(!b.defense||me.opp===a.id)&&me.receipt)
   const other=await run(me.opp)
   const describe=async x=>x&&({...profile(x),score:x.score,rows:JSON.parse(x.results),hasMedia:!!await db.one('select id from media where id=? and expires>?',x.id,now)})
   return {stamps:await stamps(),me:await describe(me),other:await describe(other),receipt:JSON.parse(me.receipt),
    cards:deck(r),
    duels:await db.all('select id,name,score from runs where opp=? and score is not null order by started desc limit 30',a.id)}
  }
  if(op==='replay'){
   const me=b.defense?await run(b.defense):a
   check(me&&me.receipt&&(!b.defense||me.opp===a.id))
   return [await getMedia(me.id),await getMedia(me.opp)]
  }
  throw Error('Unknown action')
 }
 async function sweep(){
  await runs.sweep()
  await db.exec('delete from voice_limits where expires<?',Date.now())
  const expired=await db.all('select id,url from media where expires<?',Date.now())
  for(const row of expired)await store.removeMedia(row.id,row.url)
  await db.exec('delete from media where expires<?',Date.now())
  await db.exec('delete from rooms where champ is null and expires<?',Date.now())
  await db.exec('delete from studio_sessions where expires<?',Date.now())
  await db.exec('delete from studio_failures where at<?',Date.now()-60000)
 }
 await sweep()
 if(!process.env.VERCEL)setInterval(()=>sweep().catch(()=>{}),9000000).unref()

 async function handleBlob(req,res,p){
  const buf=await readBody(req,20000)
  const body=JSON.parse(buf.toString()||'{}')
  const json=await handleUpload({
   body,request:req,
   onBeforeGenerateToken:async(pathname,clientPayload)=>{
    const meta=JSON.parse(clientPayload||'{}')
    if(meta.kind==='studio'){
     check(await studioApp.auth(req),'Sign in to Studio')
     check(/^studio\/[a-zA-Z0-9._-]+$/.test(pathname),'Invalid upload path')
     return {allowedContentTypes:['image/jpeg','image/png','image/gif','image/webp','video/mp4','video/webm','audio/mpeg','audio/wav','audio/mp4','audio/ogg','audio/x-wav','audio/x-m4a'],maximumSizeInBytes:32*1024*1024,validUntil:Date.now()+60*60*1000,addRandomSuffix:false,tokenPayload:clientPayload}
    }
    check(meta.kind==='reaction'&&/^reactions\/[a-f0-9]{30}$/.test(pathname),'Invalid upload path')
    const current=await room(pathname.slice(10))
    const a=current&&await mine(current.id,p)
    check(a&&a.receipt,'Complete your round first')
    return {allowedContentTypes:['application/json'],maximumSizeInBytes:24*1024*1024,validUntil:Date.now()+60*60*1000,addRandomSuffix:false,allowOverwrite:true,tokenPayload:clientPayload}
   }
  })
  res.setHeader('Content-Type','application/json')
  res.end(JSON.stringify(json))
 }

 async function handle(req,res){
  const path=routePath(req)
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Permissions-Policy','camera=(self), microphone=(self)')
  const rehearsal=path==='/'&&new URL(req.url,'http://localhost').searchParams.has('preview')
  res.setHeader('Content-Security-Policy',rehearsal?csp.replace("frame-ancestors 'none'","frame-ancestors 'self'"):csp)
  if(path.startsWith('/studio/')||path.startsWith('/asset/'))return studioApp.handle(req,res,path)
  if(path.startsWith('/api/')){
   res.setHeader('Content-Type','application/json')
   res.setHeader('Cache-Control','no-store')
   try{
    check(req.method==='POST'&&req.headers['sec-fetch-site']!=='cross-site')
    let p=req.headers.cookie?.match(/(?:^|; )bear=([a-f0-9]{30})/)?.[1]
    if(!p){
     p=token()
     res.setHeader('Set-Cookie','bear='+p+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000'+(secure()?'; Secure':''))
    }
    if(path==='/api/speech'){
     const bytes=await readBody(req,160045)
     return res.end(JSON.stringify(await speech(req,bytes,p,db,studioApp,runs)))
    }
    if(path==='/api/recording'){
     const buf=req.headers['x-write']==='1'?await readBody(req,2000001):null
     const part=await db.tx(()=>runs.chunk(req.headers['x-run'],Number(req.headers['x-part']),p,buf))
     res.setHeader('Content-Type','application/octet-stream')
     return res.end(part)
    }
    if(path==='/api/blob'){
     check(req.headers['content-type']==='application/json')
     return handleBlob(req,res,p)
    }
    check(req.headers['content-type']==='application/json')
    const limit=path==='/api/run-visibility'?1050000:path==='/api/upload'?(store.blob?24000:24000000):24000
    const body=JSON.parse((await readBody(req,limit)).toString()||'{}')
    const answer=await db.tx(()=>api(path.slice(5),body,p))
    res.end(JSON.stringify(answer))
   }catch(e){res.statusCode=400;res.end(JSON.stringify({error:e.code||e instanceof TypeError?'Request failed':e.message}))}
   return
  }
  try{
   if(/^\/card\/[a-f0-9]{30}\.jpg$/.test(path)){
    const img=await db.one('select image from score_images join performances on performance=performances.id where performance=? and shared=1',path.slice(6,-4))
    res.setHeader('Cache-Control','no-store')
    if(!img)return res.writeHead(404).end()
    res.setHeader('Content-Type','image/jpeg')
    return res.end(Buffer.from(img.image,'base64'))
   }
   if(/^\/p\/[a-f0-9]{30}$/.test(path)){
    let html=await readFile(new URL('../public/index.html',import.meta.url),'utf8')
    const r=await runs.find(path.slice(3))
    if(r?.shared){
     const g=studioApp.decode(await studioApp.issued(r.edition))
     const escape=v=>v.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
     const title=escape(r.name+' · '+r.correct+'/'+g.cards.length+' in '+(r.score/1000).toFixed(1)+'s')
     const host=String(req.headers.host||'beargo.pro')
     const protocol=/^(localhost|127\.0\.0\.1)(:|$)/.test(host)?'http':'https'
     const image=escape(protocol+'://'+host+'/card/'+r.id+'.jpg')
     const hasCard=await db.one('select 1 as n from score_images where performance=?',r.id)
     const meta=hasCard?`<meta property="og:image" content="${image}"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1080"><meta property="og:image:height" content="1080"><meta property="og:image:alt" content="${title}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${image}">`:''
     html=html.replace('</head>',()=>`<meta property="og:title" content="${title}"><meta property="og:description" content="${escape(g.title)} · Beat my time on beargo.">${meta}</head>`)
    }
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Type','text/html')
    return res.end(html)
   }
   const file=path.startsWith('/c/')?'/legacy.html':path==='/admin' ||path==='/admin/'?'/admin.html':path==='/'?'/index.html':path
   const type=types[file.split('.').at(-1)]
   check(type&&/^\/[a-zA-Z0-9_./-]+\.[a-z]+$/.test(file))
   const content=await readFile(new URL('../public'+file,import.meta.url))
   res.setHeader('Content-Type',type)
   res.end(content)
  }catch{res.writeHead(404).end()}
 }
 return {handle,sweep}
}
