import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto'
import {evaluate} from '../public/clock.js'
import {insertIgnore,lock} from './db.mjs'
const id=()=>randomBytes(15).toString('hex'),week=7*86400000
const verify=(ok,msg='Unavailable')=>{if(!ok)throw Error(msg)}
const summary=g=>({id:g.id,title:g.title,teaser:g.teaser,cover:g.cover,date:g.date,theme:g.theme,count:g.cards.length,types:[...new Set(g.cards.map(c=>c.type))]})
const card=r=>r&&({id:r.id,name:r.name,mode:r.mode,score:r.score,correct:r.correct,photo:r.photo,shared:!!r.shared,video:!!r.film&&JSON.parse(r.film).expires>Date.now()})
export function personal(db,store,studio){
 const mine=(edition,p)=>db.one('select * from performances where edition=? and player=?',edition,p)
 const find=(k,exclusive=false)=>db.one('select * from performances where id=?'+(exclusive?lock(db):''),k)
 async function context(k,p){
  const r=await find(k)
  verify(r&&r.score!=null&&(r.shared||r.player===p),'This link is private or unavailable.')
  const issue=await studio.issued(r.edition)
  const self=await mine(r.edition,p)
  return {r,self,issue,g:studio.decode(issue)}
 }
 async function remove(k){
  const parts=await db.all('select * from footage where performance=?',k)
  for(const f of parts)await store.removeMedia(f.id,f.url)
  await db.exec('delete from footage where performance=?',k)
 }
 async function sweep(){
  const expired=await db.all('select distinct performance from footage where expires<?',Date.now())
  for(const row of expired)await remove(row.performance)
 }
 async function api(op,b,p){
  if(op==='feed'){
   const games=[]
   const runs=new Map((await db.all('select id,edition,score from performances where player=?',p)).map(r=>[r.edition,r]))
   for(const g of await studio.library()){
    const r=runs.get(g.id)
    games.push({...summary(g),played:r?.score!=null?r.id:null,spent:!!r&&r.score==null})
   }
   const recent=await db.all('select p.id,p.score,p.correct,i.body from performances p join issues i on i.id=p.edition where p.player=? and p.score is not null order by p.started desc limit 12',p)
   return {games,upcoming:await studio.upcoming(),recent:recent.map(r=>({id:r.id,title:JSON.parse(r.body).title,score:r.score,correct:r.correct,count:JSON.parse(r.body).cards.length}))}
  }
  const mark=(edition,kind)=>db.exec(insertIgnore(db,'pulse_events',['edition','kind','guest']),edition,kind,p)
  if(op==='watch'){
   const {self,r}=await context(b.id,p)
   verify(self?.score!=null&&r.id!==self.id&&card(r).video)
   await mark(r.edition,'eligible')
   await mark(r.edition,'watch')
   return {}
  }
  if(op==='invite'){
   const {r,self,g,issue}=await context(b.id,p)
   if(r.player!==p){
    if(!self&&studio.live(issue))await mark(r.edition,'invite')
    if(card(r).video&&(self?.score!=null||(!self&&studio.live(issue))))await mark(r.edition,'eligible')
   }
   return {game:summary(g),target:card(r),me:self?.score!=null?card(self):null,spent:!!self&&self.score==null,live:studio.live(issue)}
  }
  if(op==='begin'){
   const issue=await studio.issued(b.edition)
   verify(studio.live(issue),'This drop has ended.')
   const g=studio.decode(issue)
   const name=String(typeof b.name==='string'?b.name:'').replace(/[<>\x00-\x1f]/g,'').trim().replace(/^@+/,'').trim().slice(0,18)
   verify(name,'Enter a username to play.')
   const k=id(),mode='voice'
   await db.exec(insertIgnore(db,'performances',['id','edition','player','name','mode','started']),k,g.id,p,name,mode,Date.now())
   const a=await mine(g.id,p)
   if(a.id!==k){
    verify(a.score!=null,'You already started this edition. Reopen the original tab.')
    return {played:a.id}
   }
   return {id:k,cards:g.cards.map(c=>({...c,seconds:10}))}
  }
  if(op==='view'){
   const {self,r,g}=await context(b.id,p)
   verify(self?.score!=null,'Play this edition first.')
   verify(self.id===r.id||card(r).video,'Replay unavailable')
   return {cards:g.cards.map(c=>({...c,seconds:10})),rows:JSON.parse(r.timeline),film:card(r).video?JSON.parse(r.film):null}
  }
  const r=await find(b.id,true)
  if(op==='complete'&&b.keyboard&&r?.player===p&&r.score==null){await db.exec("update performances set mode='keyboard' where id=?",r.id);r.mode="keyboard"}
  verify(r&&r.player===p)
  if(op==='complete'&&r.score==null){
   verify(Date.now()-r.started<600000,'This attempt expired.')
   const g=studio.decode(await studio.issued(r.edition))
   verify(Array.isArray(b.events)&&b.events.length<=24)
   const {rows,correct,score}=evaluate(g.cards,b.events)
   await db.exec('update performances set timeline=?,score=?,correct=? where id=?',JSON.stringify(rows),score,correct,r.id)
   return card({...r,score,correct})
  }
  verify(r.score!=null)
  if(op==='complete')return card(r)
  if(op==='visibility'){
   if(!b.shared||b.image){
    await db.exec('delete from score_images where performance=?',r.id)
    if(b.shared&&b.image){
     verify(typeof b.image==='string'&&b.image.length<850000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(b.image),'Invalid scorecard')
     await db.exec('insert into score_images(performance,image) values(?,?)',r.id,b.image.split(',')[1])
    }
   }
   const photo=b.shared?(b.photo===true?r.photo:b.photo||null):null
   verify(!photo||typeof photo==='string'&&photo.length<170000&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(photo),'Invalid portrait')
   if(!b.shared||b.clearVideo){
    await remove(r.id)
    await db.exec('update performances set film=null where id=?',r.id)
   }
   await db.exec('update performances set shared=?,photo=? where id=?',b.shared?1:0,photo,r.id)
   return card(await find(r.id))
  }
  if(op==='enable'){
   verify(r.shared&&!r.film&&/^(video|audio)\/(webm|mp4|ogg)$/.test(b.mime))
   const parts=await db.all('select part,expires from footage where performance=? order by part',r.id)
   verify(parts.length&&parts.length===b.parts&&parts.every((f,j)=>f.part===j))
   const film={mime:b.mime,parts:b.parts,expires:parts[0].expires}
   await db.exec('update performances set film=? where id=?',JSON.stringify(film),r.id)
   return card(await find(r.id))
  }
  throw Error('Unknown action')
 }
 // Small binary pieces keep requests below serverless payload limits.
 // Even a public Blob store only sees opaque ciphertext.
 async function chunk(k,j,p,buf){
  verify(Number.isInteger(j)&&j>=0&&j<12)
  if(buf){
   const r=await find(k,true)
   verify(r&&r.player===p&&r.shared&&!r.film&&buf.length&&buf.length<=2000000)
   const existing=await db.one('select * from footage where performance=? and part=?',k,j)
   if(existing){await store.removeMedia(existing.id,existing.url);await db.exec('delete from footage where id=?',existing.id)}
   const secret=randomBytes(32),iv=randomBytes(12),ref=id()
   const cipher=createCipheriv('aes-256-gcm',secret,iv)
   const body=Buffer.concat([iv,cipher.update(buf),cipher.final(),cipher.getAuthTag()])
   const item=await store.putMedia(ref,body,'application/octet-stream')
   await db.exec('insert into footage(id,performance,part,secret,url,expires) values(?,?,?,?,?,?)',ref,k,j,secret.toString('hex'),item.url,Date.now()+week)
   return Buffer.from('ok')
  }
  const {r,self}=await context(k,p)
  verify(self?.score!=null&&card(r).video,'Replay locked')
  const f=await db.one('select * from footage where performance=? and part=? and expires>?',k,j,Date.now())
  verify(f)
  const bytes=await store.readMedia(f.id,f.url)
  const dec=createDecipheriv('aes-256-gcm',Buffer.from(f.secret,'hex'),bytes.subarray(0,12))
  dec.setAuthTag(bytes.subarray(-16))
  return Buffer.concat([dec.update(bytes.subarray(12,-16)),dec.final()])
 }
 return {api,chunk,sweep,find}
}
