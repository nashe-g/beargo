import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
test('empty install through publication, uploads, private preview and crown race',async t=>{
 const dir=mkdtempSync('./test-')
 const key=randomBytes(20).toString('hex')
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,STUDIO_KEY:key,DATA_DIR:dir,PORT:'0',DATABASE_URL:'',DEEPINFRA_API_KEY:'',BLOB_READ_WRITE_TOKEN:'',VERCEL:''},stdio:['ignore','pipe','inherit']})
 t.after(async()=>{child.kill();await once(child,'exit');rmSync(dir,{recursive:true,force:true})})
 const base='http://127.0.0.1:'+String((await once(child.stdout,'data'))[0]).trim().split(' ').at(-1)
 const get=async path=>fetch(base+path)
 for(const path of ['/','/admin','/studio.js','/app.js','/media.css','/dash.svg','/still.svg','/paw.svg','/reveal.js','/vertical.js','/duel.js','/match.js','/media.js','/studio.css','/remix.css'])assert.equal((await get(path)).status,200,path)
 function player(studio=false){
  let cookie=''
  return async(op,body={},type)=>{
   const r=await fetch(base+(studio?'/studio/':'/api/')+op,{method:'POST',headers:{cookie,'content-type':type||'application/json','x-studio':'1'},body:type?body:JSON.stringify(body)})
   if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
   const v=await r.json()
   if(!r.ok)throw Error(v.error)
   return v
  }
 }
 const admin=player(true),a=player(),b=player(),c=player()
 assert.equal((await a('home')).games.length,0)
 await assert.rejects(admin('list'));await assert.rejects(admin('login',{key:'bad'}))
 await admin('login',{key})
 await assert.rejects(admin('upload',Buffer.from('not a valid image stream'),'image/png'))
 const {today}=await admin('list')
 const pic=await admin('upload',Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7ZkAAAAASUVORK5CYII=','base64'),'image/png')
 const cards=[{prompt:'Test',answers:['Test','Alias'],asset:'',seconds:5,effect:'plain'}, {prompt:'',answers:['Fixture'],asset:pic.id,seconds:8,effect:'zoom'}]
 if(process.env.FIXTURES){
  for(const [file,type] of [['test.wav','audio/wav'],['test.mp4','video/mp4']]){
   const fileInfo=await admin('upload',readFileSync(process.env.FIXTURES+'/'+file),type)
   cards.push({...cards[1],effect:'plain',asset:fileInfo.id})
  }
 }
 while(cards.length<7)cards.push({...cards[0]})
 const draft=await admin('save',{title:'QA only',date:today,cards})
 assert.equal((await get('/asset/'+pic.id)).status,404)
 assert.equal((await admin('preview',draft)).cards.length,cards.length)
 assert.equal((await a('home')).games.length,0)
 const future=await admin('publish',{date:'2099-01-01',cards,title:'Future'})
 await assert.rejects(a('create',{kind:future.id}))
 const live=await admin('publish',draft)
 await assert.rejects(admin('publish',{title:'double',cards,date:today}))
 await assert.rejects(admin('save',draft))
 assert.equal((await a('home')).games.length,1)
 for(const q of cards.filter(q=>q.asset)){
  const r=await fetch(base+'/asset/'+q.asset,{headers:{Range:'bytes=1-7'}})
  assert.equal(r.status,206);assert.equal((await r.arrayBuffer()).byteLength,7)
 }
 const {id}=await a('create',{kind:live.id})
 const qs=(await a('start',{id,name:'A'})).questions
 if(process.env.FIXTURES)assert.deepEqual(qs.map(q=>q.type),['text','image','audio','video','text','text','text'])
 const finish=(p,time)=>p('finish',{id,rows:qs.map(q=>({word:q.answers.at(-1),time,seal:700,end:time}))})
 assert.equal((await finish(a,2000)).score,qs.length*2000)
 const f=t=>({t,src:'data:image/jpeg;base64,AAAA'})
 await a('upload',{id,media:qs.map(()=>({frames:[f(100),f(600)]}))})
 const champ=(await b('room',{id})).champ.id
 const start=(p,name)=>p('start',{id,champ,name})
 assert.equal((await start(b,'B')).rival[0].frames.length,1)
 await assert.rejects(b('replay',{id}))
 await start(c,'C')
 await finish(b,1500)
 assert.equal((await finish(b,100)).score,qs.length*1500)
 assert.equal((await finish(c,1700)).won,false)
 assert.equal((await c('result',{id})).other.name,'A')
 assert.equal((await b('stamp',{id,stamp:3}))[0].name,'B')
 assert.equal((await a('result',{id})).stamps[0].stamp,3)
 assert.equal((await b('replay',{id}))[1][0].frames.length,2)
 const winner=(await c('room',{id})).champ.id
 const entrants=Array.from({length:100},()=>player())
 await Promise.all(entrants.map(p=>p('start',{id,champ:winner})))
 await Promise.all(entrants.map((p,j)=>finish(p,1400-j*10)))
 assert.equal((await b('room',{id})).history[0].score,qs.length*400)
 const d=player(),second=await d('create',{kind:live.id})
 await d('start',second)
 await d('finish',{...second,rows:qs.map(()=>({word:'wrong',time:0}))})
 const r=await b('room',second)
 assert.equal(r.dailyScore,qs.length*1500)
 const enter={...second,champ:r.champ.id}
 await assert.rejects(b('start',enter))
 assert.equal((await b('reuse',enter)).score,qs.length*1500)
 await admin('archive',live)
 assert.equal((await a('home')).games.length,0)
 assert.equal((await a('result',{id})).cards.length,qs.length)
 await admin('logout');await assert.rejects(admin('list'))
})
test('personal links, attempts, score integrity and replay gate',async t=>{
 const dir=mkdtempSync('./test-')
 const key=randomBytes(20).toString('hex')
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,STUDIO_KEY:key,DATA_DIR:dir,PORT:'0',DATABASE_URL:'',DEEPINFRA_API_KEY:'',BLOB_READ_WRITE_TOKEN:'',VERCEL:''},stdio:['ignore','pipe','inherit']})
 t.after(async()=>{child.kill();await once(child,'exit');rmSync(dir,{recursive:true,force:true})})
 const base='http://127.0.0.1:'+String((await once(child.stdout,'data'))[0]).trim().split(' ').at(-1)
 const get=async path=>fetch(base+path)
 for(const path of ['/','/admin','/studio.js','/app.js','/media.css','/dash.svg','/still.svg','/paw.svg','/reveal.js','/vertical.js','/duel.js','/match.js','/media.js','/studio.css','/remix.css'])assert.equal((await get(path)).status,200,path)
 function player(studio=false){
  let cookie=''
  return async(op,body={},type)=>{
   const r=await fetch(base+(studio?'/studio/':'/api/')+op,{method:'POST',headers:{cookie,'content-type':type||'application/json','x-studio':'1'},body:type?body:JSON.stringify(body)})
   if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
   const v=await r.json()
   if(!r.ok)throw Error(v.error)
   return v
  }
 }
 const admin=player(true),a=player(),b=player(),c=player()
 await admin('login',{key})
 const {today}=await admin('list')
 const cards=Array.from({length:7},()=>({prompt:'Test',answers:['yes','correct'],seconds:5,effect:'plain'}))
 const pic=await admin('upload',Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7ZkAAAAASUVORK5CYII=','base64'),'image/png')
 const scheduled={title:'Later',date:today,time:'23:59',cards:[{...cards[0],asset:pic.id,effect:'pixel'},...cards.slice(1)]}
 await assert.rejects(admin('publish',{...scheduled,time:'25:30'}))
 const draft=await admin('save',scheduled)
 assert.equal(draft.cards[0].effect,'pixel')
 const updated=await admin('save',{...draft,title:'Changed'})
 const later=await admin('publish',updated)
 assert.equal(later.title,'Changed')
 assert.equal(later.time,'23:59')
 if((await admin('list')).minute<'23:59'){
  assert.equal((await a('run-feed')).games.length,0)
  await assert.rejects(a('run-begin',{edition:later.id}))
  assert.equal((await get('/asset/'+pic.id)).status,404)
 }
 await admin('archive',{id:later.id})
 await assert.rejects(admin('publish',{title:'Short',cards:cards.slice(0,6)}))
 const held=await admin('save',{title:'Hold now',date:today,time:'now',cards})
 assert.equal(held.time,'now')
 const instant=await admin('publish',held)
 assert.match(instant.time,/^([01]\d|2[0-3]):[0-5]\d$/)
 assert.equal((await a('run-feed')).games[0].id,instant.id)
 await admin('takedown',{id:instant.id})
 await admin('delete',{id:instant.id})
 const futureNow=await admin('publish',{title:'Future now',date:'2099-01-02',time:'now',cards})
 assert.equal(futureNow.time,'00:00')
 assert.equal((await a('run-feed')).games.length,0)
 await admin('delete',{id:futureNow.id})
 const {id:edition}=await admin('publish',{title:'Timed',date:today,cards})
 const mic=await fetch(base+'/api/speech',{method:'POST',headers:{'Content-Type':'audio/wav','X-Voice':'check','X-Voice-Id':edition},body:wav(Array(12).fill(new Int16Array(320)))})
 assert.equal(mic.status,400)
 assert.match((await mic.json()).error,/DEEPINFRA_API_KEY/)
 const init={edition,mode:'voice',name:'Jo'}
 await assert.rejects(a('run-begin',{edition,name:'  '}))
 const {id,cards:issued}=await a('run-begin',init)
 assert.ok(issued.every(q=>q.seconds===10))
 await assert.rejects(a('run-begin',init))
 const answer={used:1000,action:'answer',word:'correct'}
 const events=[answer,{used:500,action:'pass'},{...answer,word:'wrong'},...Array(4).fill({action:'timeout'})]
 await assert.rejects(a('run-complete',{id,events:[answer]}))
 await assert.rejects(b('run-complete',{id,events}))
 const result=await a('run-complete',{id,events})
 assert.equal(result.score,53500)
 assert.equal(result.correct,1)
 assert.deepEqual(await a('run-complete',{id,events:[]}),result)
 await assert.rejects(b('run-invite',{id}))
 await a('run-visibility',{id,shared:true,image:'data:image/jpeg;base64,/9j/2Q=='})
 assert.equal((await get('/card/'+id+'.jpg')).status,200)
 assert.match(await (await get('/p/'+id)).text(),/og:image/)
 assert.equal((await b('run-invite',{id})).target.score,53500)
 assert.match(await (await get('/api/index?share='+id)).text(),/Jo · 1\/7 in 53.5s/)
 await assert.rejects(b('run-view',{id}))
 await assert.rejects(b('run-visibility',{id,shared:false}))
 const second=await b('run-begin',init)
 await b('run-complete',{id:second.id,events})
 assert.equal((await b('run-invite',{id})).me.id,second.id)
 assert.equal((await b('run-begin',init)).played,second.id)
 await assert.rejects(b('run-view',{id}))
 assert.equal((await a('run-view',{id})).rows.length,7)
 await assert.rejects(c('run-watch',{id}))
 await assert.rejects(player(true)('insights',{id:edition}))
 const stats=await admin('insights',{id:edition})
 assert.equal(stats.finishes,2)
 assert.equal(stats.invites,1)
 assert.equal(stats.converted,1)
 assert.equal(stats.links,1)
 assert.equal(stats.clues[0].hits,2)
 assert.equal(stats.clues[1].passes,2)
 assert.equal(stats.clues[2].hits,0)
 await a('run-visibility',{id,shared:false})
 assert.equal((await get('/card/'+id+'.jpg')).status,404)
 await assert.rejects(b('run-invite',{id}))
 const down=await admin('takedown',{id:edition})
 assert.equal(down.state,'draft')
 assert.equal((await a('run-feed')).games.length,0)
 await assert.rejects(a('run-begin',init))
 await assert.rejects(admin('save',{...down,title:'Nope',updated:down.updated-1}))
 const revised=await admin('save',{...down,title:'Fixed drop'})
 assert.equal(revised.title,'Fixed drop')
 const again=await admin('publish',revised)
 assert.equal(again.state,'released')
 assert.equal((await a('run-feed')).games[0].title,'Fixed drop')
 await admin('delete',{id:edition})
 assert.equal((await admin('list')).games.some(g=>g.id===edition),false)
 assert.equal((await a('run-feed')).games.length,0)
 await assert.rejects(a('run-invite',{id}))
})
import {compare,evaluate} from './public/clock.js'
test('ten-second deadline, retry feedback and pass costs',()=>{
 const clue={seconds:5,answers:['blue']}
 const answer={action:'answer',word:'blue',used:9999,misses:[500,10001]}
 const run=evaluate([clue,clue,clue],[answer,{...answer,used:10000},{action:'pass',used:1700}])
 assert.equal(run.correct,1)
 assert.deepEqual(run.rows[0].misses,[500])
 assert.deepEqual(run.rows.map(r=>r.cost),[9999,10000,3700])
 assert.equal(run.score,23700)
})
test('budget caps and tie resolution',()=>{
 const q={seconds:12,answers:['blue']}
 const x=evaluate(Array(7).fill(q),Array(7).fill({action:'timeout'}))
 assert.equal(x.score,70000)
 assert.equal(compare(x,x),0)
 assert.equal(compare({...x,score:100},x),1)
 assert.equal(compare({...x,correct:1},{...x,score:100}),1)
})

import {validateWav,transcribe} from './lib/speech.mjs'
import {gate,wav} from './public/speech.js'
import {judge} from './public/match.js'
test('speech clips retain onset, omit idle silence and timestamp the last voiced frame',async()=>{
 const vad=gate({processFrame:f=>Number(f[0]!==0)})
 const quiet=new Int16Array(320),word=quiet.slice().fill(4500)
 for(let t=0;t<500;t+=20)assert.equal(vad.frame(quiet,t),undefined)
 for(let t=500;t<=800;t+=20)vad.frame(word,t)
 for(let t=820;t<1040;t+=20)vad.frame(quiet,t)
 const {clip,end}=vad.frame(quiet,1040)
 assert.equal(end,800)
 assert.equal(clip.size,44+640*(10+16+12))
 validateWav(Buffer.from(await clip.arrayBuffer()))
 assert.equal(vad.flush(),null)
 for(let t=0;t<300;t+=20)vad.frame(word,t)
 assert.equal(vad.flush().end,280)
})
test('Whisper Large V3 multipart request and sanitized failures',async()=>{
 const body=Buffer.from(await wav(Array(10).fill(new Int16Array(320))).arrayBuffer())
 validateWav(body)
 assert.throws(()=>validateWav(body.subarray(0,80)))
 assert.throws(()=>validateWav(Buffer.alloc(6000)))
 const game={cards:['Lemon','Pear','Apple'].map(a=>({answers:[a]}))}
 const result=await transcribe(body,game,'fake',async(url,options)=>{
  assert.equal(url,'https://api.deepinfra.com/v1/inference/openai/whisper-large-v3')
  assert.equal(options.headers.Authorization,'Bearer fake')
  assert.equal(options.body.get('language'),'en')
  assert.equal(options.body.get('audio').type,'audio/wav')
  assert.match(options.body.get('initial_prompt'),/Pear/)
  return Response.json({text:'  Apple. ',inference_status:{runtime_ms:100}})
 })
 assert.deepEqual(result,{text:'Apple.'})
 await assert.rejects(transcribe(body,null,'fake',async()=>new Response('secret',{status:401})),/rejected the API key/)
 await assert.rejects(transcribe(body,null,'fake',async()=>Response.json({})),/invalid transcript/)
})
test('voice aliases, short near-misses, common variants and commands',()=>{
 const q={answers:['Shakespeare','Bard']}
 assert.equal(judge(q,'The bard!').method,'Alias')
 assert.equal(judge(q,'Shake speare').word,'Shakespeare')
 assert.equal(judge({answers:['Beyoncé']},'Beyonce').word,'Beyoncé')
 assert.equal(judge({answers:['Iran']},'Iraq').action,'miss')
 assert.equal(judge(q,'skip!').action,'pass')
 assert.equal(judge(q,'').action,'miss')
 assert.equal(judge(q,'Shakespear').action,'answer')
})

import {isReady} from './public/match.js'
import {openMic} from './public/speech.js'
test('setup starts on explicit Ready only',()=>{
 for(const phrase of ['Ready!','I’m ready.','ready to play'])assert.equal(isReady(phrase),true)
 for(const phrase of ['not ready','bear','already','are you ready?', ''])assert.equal(isReady(phrase),false)
})
test('combined capture starts even if resume hangs, cancels and releases late tracks',async t=>{
 const requests=[]
 let stopped=0,closed=0,resumed=0,grant
 const pending=new Promise(resolve=>{grant=resolve})
 const fake=(obj,key,value)=>{
  const prev=Object.getOwnPropertyDescriptor(obj,key)
  Object.defineProperty(obj,key,{value,configurable:true})
  t.after(()=>{if(prev)Object.defineProperty(obj,key,prev);else delete obj[key]})
 }
 fake(globalThis,'window',globalThis)
 fake(globalThis,'AudioContext',class{
  audioWorklet={addModule:async()=>{}}
  resume(){resumed++;return new Promise(()=>{})}
  async close(){closed++}
 })
 fake(globalThis,'AudioWorkletNode',class{})
 fake(navigator,'mediaDevices',{getUserMedia:constraints=>{requests.push(constraints);return pending}})
 const controller=new AbortController()
 const job=openMic({video:{facingMode:'user'},signal:controller.signal})
 assert.equal(resumed,1)
 assert.equal(requests.length,1)
 assert.ok(requests[0].audio)
 assert.equal(requests[0].video.facingMode,'user')
 controller.abort()
 await assert.rejects(job,{name:'AbortError'})
 grant({getTracks:()=>[{stop(){stopped++}},{stop(){stopped++}}]})
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(closed,1)
 assert.equal(stopped,2)
})
