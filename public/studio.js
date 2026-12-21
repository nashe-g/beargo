import {seekReveal} from './reveal.js'
import {balance,voice,stopTest,report} from './director.js'
import {src,render} from './media.js'
import {i} from './art.js'
const $=s=>document.querySelector(s),main=$('main'),modal=$('dialog')
const e=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
let lib,g,n=0,dirty=false,tab='Games',timeout,month,working=false
const blank=()=>({volume:100,loop:false,freeze:true,answers:[],seconds:10,start:0,clip:0,prompt:'',asset:'',effect:'plain',type:'text'})
const logo='<a href="/admin" class="brand"><img src="/still.svg">beargo<span>studio</span></a>'
function note(msg){$('aside').textContent=msg;clearTimeout(timeout);timeout=setTimeout(()=>$('aside').textContent='',4000)}
window.onbeforeunload=ev=>{if(dirty){ev.preventDefault();ev.returnValue=true}}
async function request(op,payload={},file){
 const headers={'X-Studio':'1','Content-Type':'application/json'}
 if(file){
  if(file.size>32*1024*1024)throw Error('Max 32 MB per file.')
  headers['X-Name']=encodeURIComponent(file.name)
  headers['Content-Type']=({'audio/x-wav':'audio/wav','audio/x-m4a':'audio/mp4'})[file.type]||file.type
 }
 const r=await fetch('/studio/'+op,{method:'POST',headers,body:file||JSON.stringify(payload)})
 if(r.status===401){login();throw Error('Sign in to Studio')}
 const result=await r.json()
 if(!r.ok)throw Error(result.error)
 return result
}
async function uploadFile(file){
 if(file.size>32*1024*1024)throw Error('Max 32 MB per file.')
 const mime=({'audio/x-wav':'audio/wav','audio/x-m4a':'audio/mp4'})[file.type]||file.type
 const mode=await request('mode')
 if(!mode.blob)return request('upload',{},file)
 const {upload}=await import('./blob-client.js')
 const ext=(file.name.split('.').pop()||'bin').replace(/[^a-zA-Z0-9]/g,'').slice(0,8)
 const blob=await upload('studio/'+crypto.randomUUID()+'.'+ext,file,{
  access:mode.access,handleUploadUrl:'/api/blob',contentType:mime,
  multipart:file.size>8*1024*1024,clientPayload:JSON.stringify({kind:'studio',name:file.name,mime}),
  headers:{'X-Studio':'1'}
 })
 return request('commit',{url:blob.url,pathname:blob.pathname,name:file.name,mime,bytes:file.size})
}
window.onunhandledrejection=ev=>note(ev.reason.message)
function login(){
 main.innerHTML=`<form id="login"><img class="mascot" src="/dash.svg"><h1>Studio<span>.</span></h1><p>Behind the scenes at beargo.</p><label>Studio key<input required type="password" autocomplete="current-password" id="key"></label><button class="primary">Sign in ${i('next')}</button><small>Server owner? See data/studio.key or your STUDIO_KEY setting.</small><a href="/">Back to beargo</a></form>`
 $('#login').onsubmit=async ev=>{ev.preventDefault();await request('login',{key:$('#key').value});await dashboard()}
}
const clock=t=>!t||t==='now'?'Now':t
const due=t=>!t||t==='now'||t<=lib.minute
const status=x=>x.state!=='released'?x.state:x.date&&(x.date>lib.today||x.date===lib.today&&!due(x.time))?'scheduled':x.date&&x.date<lib.today?'ended':'live'
const action=(s,cb)=>{const el=$(s);if(el)el.onclick=cb}
function top(tools=''){
 return '<header>'+logo+'<nav>'+tools+'</nav></header>'
}
function create(date=''){
 g={title:'',date,time:date&&date>lib.today?'00:00':'now',teaser:'',theme:'violet',cover:'',cards:[blank()]};dirty=false;n=0;edit()
}
async function dashboard(){
 stopTest();lib=await request('list');dirty=false;g=null;month??=lib.today.slice(0,7)
 main.innerHTML=top('<a href="/" target="_blank">Player ↗</a><button id="logout">Log out</button>')+`
 <section><div class="banner row"><div><small>STUDIO / ${lib.today} / ${e(lib.zone)}</small><h1>The drop desk<span>.</span></h1><p>${lib.games.filter(x=>status(x)==="live").length} live &nbsp; / &nbsp; ${lib.games.filter(x=>status(x)==="scheduled").length} scheduled &nbsp; / &nbsp; ${lib.games.filter(x=>status(x)==="draft").length} drafts</p><img src="/dash.svg" alt=""></div><button class="primary" id="new">+ New game</button></div>
 <nav class="tabs">${['Games','Calendar','Media','Question bank','Analytics'].map(t=>`<button class="${tab===t?'on':''}">${t}</button>`).join('')}</nav>
 <div id="content"></div></section>`
 action('#new',()=>create())
 action('#logout',async()=>{await request('logout');login()})
 document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{tab=b.textContent;dashboard()})
 const out=$('#content')
 if(tab==='Games'){
  out.innerHTML=lib.games.length?lib.games.map((x,j)=>`<article class="game">
  <div class="thumb ${x.theme}">${x.cover?'<img src="'+src(x.cover)+'">':i('play')}</div>
  <div class="wide"><b>${e(x.title)||'Untitled'}</b><small>${x.date?x.date+' · '+clock(x.time):'Open play'} · ${x.cards.length} clues</small></div>
  <mark class="${status(x)}">${status(x)}</mark>
  <small>${x.stats.finishes} / ${x.stats.starts} finished<br>${x.stats.avg==null?'—':(x.stats.avg/1000).toFixed(1)+'s'} avg.</small>
  <button data-edit="${j}">Edit</button>
  ${x.state==='draft'?'':'<button data-copy="'+j+'">Duplicate</button>'}
  ${x.state==='released'?'<button data-down="'+j+'">Take down</button>':''}
  <button data-delete="${j}">Delete</button></article>`).join(''):
  '<div class="empty"><img src="/dash.svg"><h2>Your first drop starts here.</h2><p>Mix videos, photos, audio and text. Set the order, then play it before anyone else.</p><button id="first" class="primary">Create first game</button></div>'
  action('#first',()=>create())
  document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editGame(lib.games[b.dataset.edit]))
  document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=()=>openGame(lib.games[b.dataset.copy],true))
  document.querySelectorAll('[data-down]').forEach(b=>b.onclick=async()=>{
   if(!confirm('Take this game down? It will leave the live feed until you publish it again. Existing scores stay available.'))return
   await request('takedown',{id:lib.games[b.dataset.down].id});dashboard()
  })
  document.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{
   if(!confirm('Delete this game permanently? Its scores, links and replays will be removed.'))return
   await request('delete',{id:lib.games[b.dataset.delete].id});dashboard()
  })
 }
 if(tab==='Calendar'){
  const dt=new Date(month+'-01T00:00Z'),start=dt.getUTCDay(),days=new Date(Date.UTC(dt.getUTCFullYear(),dt.getUTCMonth()+1,0)).getUTCDate()
  out.innerHTML='<div class="row"><button id="last">←</button><h2>'+month+'</h2><button id="next">→</button></div><p>Choose a day to draft a daily game. Set the release time in '+e(lib.zone)+'.</p><div class="calendar">'+Array.from('SMTWTFS',x=>'<b>'+x+'</b>').join('')+'<div></div>'.repeat(start)+Array.from({length:days},(_,i)=>{
   const date=month+'-'+String(i+1).padStart(2,'0'),game=lib.games.find(y=>y.date===date&&y.state==='released')||lib.games.find(y=>y.date===date&&y.state==='draft')
   return '<button data-day="'+date+'" class="'+(date===lib.today?'today':'')+'">'+(i+1)+'<small>'+(game?e(game.title)+' · '+clock(game.time)+' · '+status(game):'+')+'</small></button>'
  }).join('')+'</div>'
  for(const [id,d] of [['#last',-1],['#next',1]])action(id,()=>{dt.setUTCMonth(dt.getUTCMonth()+d);month=dt.toISOString().slice(0,7);dashboard()})
  document.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{
   const date=b.dataset.day,x=lib.games.find(y=>y.date===date&&y.state==='draft')
   if(x)openGame(x);else create(date)
  })
 }
 if(tab==='Analytics'){
  const games=lib.games.filter(x=>x.state!=='draft')
  if(!games.length){out.innerHTML='<article>Publish your first game to see results here.</article>';return}
  out.innerHTML='<label>Edition<select id="edition">'+games.map((x,j)=>'<option value="'+j+'">'+e(x.title)+' · '+(x.date||'Open play')+'</option>').join('')+'</select></label><div id="insights"></div>'
  const load=()=>{const el=document.createElement('div');$('#insights').replaceChildren(el);return report(el,games[$('#edition').value],request,e)}
  $('#edition').onchange=load;await load()
 }
 if(tab==='Media')picker(out,'browse')
 if(tab==='Question bank')bank(out)
}
function openGame(x,copy=false){
 g=structuredClone(x);delete g.stats;g.time??=g.date?'00:00':'now';delete g.accent
 if(copy){delete g.id;g.date='';g.title=g.title.slice(0,50)+' copy';dirty=true}
 n=0;edit()
}
async function editGame(x){
 if(x.state!=='draft'){
  if(!confirm('Take this game down and edit it? It will leave the live feed until you publish again.'))return
  x=await request('takedown',{id:x.id})
 }
 openGame(x)
}
function bank(el,cb){
 const cards=lib.games.flatMap(x=>x.cards.filter(c=>c.answers.length))
 el.innerHTML='<input placeholder="Find a previous answer or prompt"><div class="list"></div>'
 const draw=()=>{
  const query=el.querySelector('input').value.toLowerCase()
  const list=el.querySelector('.list')
  list.innerHTML=cards.map((q,j)=>[...q.answers,q.prompt].join(' ').toLowerCase().includes(query)?`<button data-q="${j}">${e(q.answers[0])} <small>${q.type} · ${e(q.prompt)} · ${q.seconds}s</small></button>`:'').join('')||'<p>Saved clues will appear here.</p>'
  list.querySelectorAll('button').forEach(b=>b.onclick=()=>{const q=structuredClone(cards[b.dataset.q]);if(cb)cb(q);else{create();g.cards=[q];dirty=true;edit()}})
 }
 el.querySelector('input').oninput=draw;draw()
}
function picker(el,mode){
 const files=lib.assets.filter(f=>mode!=='cover'||f.mime.startsWith('image/'))
 el.innerHTML=`<label class="upload">+ Upload files<input type="file" multiple accept="${mode==='cover'?'image/*':'image/*,audio/*,video/*'}"></label><small>32 MB each · JPEG, PNG, GIF, WebP, MP4, WebM, MP3, M4A, WAV, Ogg</small>
 <p class="progress"></p><div class="files">${files.map((f,k)=>`<button data-file="${k}">${f.mime.startsWith('image/')?'<img loading="lazy" src="'+src(f.id)+'">':i(f.mime.startsWith('audio/')?'mic':'play')}<small>${e(f.name)}</small></button>`).join('')}</div>`
 el.querySelector('input').onchange=async ev=>{
  ev.target.disabled=true
  try{
   const selected=Array.from(ev.target.files)
   for(const file of selected){
    el.querySelector('.progress').textContent='Uploading '+file.name
    const asset=await uploadFile(file);lib.assets.unshift(asset)
    if(selected.length===1&&mode!=='browse')return pick(asset,mode)
   }
   picker(el,mode)
  }catch(err){el.querySelector('.progress').textContent=err.message;ev.target.disabled=false}
 }
 el.querySelectorAll('[data-file]').forEach(b=>b.onclick=()=>pick(files[b.dataset.file],mode))
}
function pick(f,mode){
 if(mode==='browse'){window.open(src(f.id),'_blank','noopener');return}
 if(mode==='cover')g.cover=f.id
 else Object.assign(g.cards[n],{type:f.mime.split('/')[0],asset:f.id,start:0,clip:0,silent:false,volume:100,loop:false,freeze:true,effect:'plain',emoji:false})
 dirty=true;modal.close();edit()
}
function library(mode){
 modal.innerHTML='<div class="row"><h2>'+(mode==='bank'?'Reuse a clue':'Choose media')+'</h2><button id="close">Close</button></div><div id="pick"></div>'
 action('#close',()=>modal.close())
 if(mode==='bank')bank($('#pick'),q=>{g.cards.push(q);n=g.cards.length-1;modal.close();dirty=true;edit()})
 else picker($('#pick'),mode)
 modal.showModal()
}
const label=(name,key,type='text',max=120)=>`<label>${name}<input id="${key}" type="${type}" maxlength="${max}"></label>`
const options=(key,values)=>'<select id="'+key+'">'+values.map(x=>'<option value="'+x+'">'+(x==='violet'?'Track orange':x)+'</option>').join('')+'</select>'
function edit(){
 stopTest()
 for(const c of g.cards){delete c.difficulty;c.seconds=10;c.volume??=100;c.loop??=!c.start&&!c.clip;c.freeze??=true}

 const q=g.cards[n],av=['video','audio'].includes(q.type)
 main.innerHTML=top('<button id="exit">Close</button><button id="save">Save draft</button><button id="preview">Rehearse</button><button class="primary" id="publish">Publish</button>')+`
 <section class="editor"><div class="row"><h2>Drop editor</h2><small id="saved"></small></div>
 <div class="settings">${label('Game title','title','text',58)}${label('Short hook','teaser','text',140)}
 <label>Accent${options('theme',['violet','pink','ice','lime'])}</label>
 ${label('Daily date','date','date')}<label>Release time<select id="when"><option value="now">Now</option><option value="at">Choose a time</option></select>${g.time==='now'?'':'<input id="time" type="time">'}</label>
 <button id="cover">${g.cover?'<img src="'+src(g.cover)+'"> Change cover':'+ Cover image'}</button></div>
 <small>${e(lib.zone)} · Daily games end at midnight. Leave the date blank for open play. Choose Now to go live as soon as you publish.</small>
 <details id="checks" class="notes" hidden></details>
 <div class="workspace">
 <article class="sequence"><div class="row"><b>Clues · ${g.cards.length}/7</b><button id="add">+ Add</button></div>
 <div class="rail">${g.cards.map((c,k)=>`<button draggable="true" data-index="${k}" class="${k===n?'on':''}">${k+1}. ${e(c.answers[0])||c.type}<small>${c.seconds}s</small></button>`).join('')}</div>
 <button id="reuse">+ From bank</button></article>
 <article class="fields"><div class="row"><b>Clue ${n+1}</b><nav><button id="up" aria-label="Move earlier">↑</button><button id="down" aria-label="Move later">↓</button><button id="remove">Delete</button></nav></div>
 <div class="modes"><button id="words" class="${!q.asset&&!q.emoji?'on':''}">Text</button><button id="emoji" class="${q.emoji?'on':''}">Emoji</button><button class="upload" id="choose">${q.asset?'Replace media':'+ Picture, video or sound'}</button></div>
 ${q.emoji?'<div class="emojiSet">'+Array.from('🎤🎬🔥👑💔🚀💅🐻🎧🤯🍿⚡🌍🏆🎯').map(t=>'<button>'+t+'</button>').join('')+'</div>':''}
 ${label(q.emoji?'Emoji puzzle':q.asset?'Overlay prompt (optional)':'On-screen prompt','prompt','text',150)}
 ${label('Answer first, then aliases separated by commas','answers','text',1600)}
 <details class="test"><summary>Test voice &amp; alternate pronunciations</summary><p>Test one English answer with DeepInfra Whisper Large V3. Your short recording goes to DeepInfra. Rehearse to test the full game with its vocabulary.</p><div class="row"><input aria-label="Test transcript" id="tryWords" placeholder="Or type a transcript"><button id="tryMic">Test mic</button></div><small id="transcript" role="status"></small></details>
 <div class="row"><label>10s per clue · 70s max</label>
 ${av?label('Start (s)','start','number')+label('Clip (s)','clip','number'):q.type==='image'?'<label>Reveal'+options('effect',['plain','zoom','blur','shadow','pixel'])+'</label>':''}
 ${q.type==='video'?'<label>Mute clip<input type="checkbox" id="silent"></label>':''}</div>
 ${av?'<div class="row"><label>Volume<input type="range" id="volume" min="0" max="100"></label><label>Repeat<input id="loop" type="checkbox"></label>'+(q.type==='video'?'<label>Hold last frame<input id="freeze" type="checkbox"></label>':'')+'</div>':''}
 ${label('Answer sheet punchline (optional)','after','text',100)}
 <small>${av?'Set Clip to 0 for full playback. For a freeze, set a clip length and turn off Repeat.':'For photos, try a slow reveal.'} Use media you have permission to share.</small></article>
 <article class="viewer ${g.theme}"><div class="row"><b id="vtitle"></b><button aria-label="Restart preview" id="refresh">↻</button></div><div id="object"></div><label id="scrub" hidden>Reveal preview <output></output><input type="range" min="0" max="10000" step="50" value="0"></label><b id="solution"></b><small id="warning"></small></article></div></section>`
 function statusLine(){ $('#saved').textContent=dirty?'Unsaved changes':g.id?'Saved':'New draft' }
 statusLine()
 function update(){
  balance(g)
  $('#vtitle').textContent=g.title||'Player view'
  $('#solution').textContent=(q.answers[0]||'?')+' · '+q.seconds+'s'
  const box=$('#object');box.className=''
  $('#warning').textContent=''
  const m=render(box,q)
  if(m){
   m.onerror=()=>$('#warning').textContent='Cannot decode. Try a different format.'
   if(m.play){m.controls=true;m.onloadedmetadata=()=>{if(q.start>=m.duration)$('#warning').textContent='Start is past the end of this clip.'}}
  }
  box.className=q.effect
  const scrub=$('#scrub'),range=scrub.querySelector('input'),readout=scrub.querySelector('output')
  scrub.hidden=q.type!=='image'||q.effect==='plain'
  if(!scrub.hidden){
   const showTime=t=>{range.value=t;readout.textContent=(t/1000).toFixed(1)+'s'}
   showTime(0)
   range.oninput=()=>{seekReveal(m,Number(range.value));showTime(Number(range.value))}
   m.addEventListener('load',()=>{
    const start=performance.now()
    function tick(){
     if(!m.isConnected||m.manual)return
     const t=performance.now()-start
     showTime(Math.min(10000,t))
     if(t<10000)requestAnimationFrame(tick)
    }
    tick()
   },{once:true})
  }
  if($('#freeze'))$('#freeze').disabled=q.loop||!q.clip
  $('.viewer').className='viewer '+g.theme
 }
 update();action('#refresh',update)
 for(const id of ['title','teaser','theme','date','prompt','answers','seconds','start','clip','silent','after','effect','volume','loop','freeze','time']){
  const input=$('#'+id);if(!input)continue
  const obj=['title','teaser','theme','date','time'].includes(id)?g:q
  if(id==='clip'||id==='start'){input.step=0.1;input.min=0}
  if(input.type==='checkbox')input.checked=q[id]
  else input.value=id==='answers'?q.answers.join(', '):obj[id]??''
  input.oninput=()=>{
   obj[id]=id==='answers'?input.value.split(',').map(v=>v.trim()).filter(Boolean):input.type==='checkbox'?input.checked:['seconds','start','clip','volume'].includes(id)?Number(input.value):input.value
   if(id==='seconds')$('[data-index="'+n+'"] small').textContent=q.seconds+'s'
   dirty=true;statusLine();update()
   if(id==='answers')$('[data-index="'+n+'"]').firstChild.textContent=(n+1)+'. '+(q.answers[0]||q.type)
   if(id==='date'&&g.date&&g.date>lib.today&&g.time==='now'){g.time='00:00';edit()}
  }
 }
 const when=$('#when')
 if(when){
  when.value=g.time==='now'?'now':'at'
  when.onchange=()=>{
   g.time=when.value==='now'?'now':(/^\d\d:\d\d$/.test(g.time)?g.time:lib.minute)
   if(g.time==='now'&&g.date&&g.date>lib.today)g.date=lib.today
   dirty=true;edit()
  }
 }
 document.querySelectorAll('[data-index]').forEach(b=>b.onclick=()=>{n=Number(b.dataset.index);edit()})
 const change=fn=>()=>{fn();dirty=true;edit()}
 action('#cover',()=>library('cover'));action('#choose',()=>library('asset'))
 for(const kind of ['words','emoji'])action('#'+kind,change(()=>Object.assign(q,{asset:'',type:'text',effect:'plain',start:0,clip:0,silent:false,emoji:kind==='emoji'})))
 for(const b of document.querySelectorAll('.emojiSet button'))b.onclick=()=>{const input=$('#prompt');input.value+=b.textContent;input.oninput()}
 voice(q)
 let from
 for(const b of document.querySelectorAll('[data-index]')){
  b.ondragstart=ev=>{from=Number(b.dataset.index);ev.dataTransfer.setData('text/plain',String(from))}
  b.ondragover=ev=>{ev.preventDefault();b.classList.add('dragover')}
  b.ondragleave=b.ondragend=()=>b.classList.remove('dragover')
  b.ondrop=ev=>{
   ev.preventDefault();if(from==null)return
   n=Number(b.dataset.index);g.cards.splice(n,0,...g.cards.splice(from,1));dirty=true;edit()
  }
 }
 action('#remove',()=>{if(confirm('Remove this clue?')){g.cards.splice(n,1);if(!g.cards.length)g.cards.push(blank());n=Math.max(0,n-1);dirty=true;edit()}})
 for(const [id,delta] of [['#up',-1],['#down',1]])action(id,change(()=>{if(g.cards[n+delta]){g.cards.splice(n,1);n+=delta;g.cards.splice(n,0,q)}}))
 action('#add',change(()=>{if(g.cards.length<7)n=g.cards.push(blank())-1;else note('7 clues maximum')}))
 action('#reuse',()=>g.cards.length<7?library('bank'):note('7 clues maximum'))
 action('#exit',()=>{if(!dirty||confirm('Discard unsaved changes?'))dashboard()})
 async function save(publish=false){
  if(working)throw Error('Saving in progress')
  working=true;main.inert=true
  try{
   stopTest()
   const saved=await request(publish?'publish':'save',g)
   Object.assign(g,{id:saved.id,state:saved.state,updated:saved.updated})
   dirty=false;statusLine()
  }
  finally{main.inert=false;working=false}
 }
 action('#save',async()=>{await save();note('Draft saved')})
 action('#preview',async()=>{
  if(g.cards.some(c=>!c.answers.length||(!c.prompt&&!c.asset)))return note('Complete every clue and answer first')
  await save()
  $('#object video,#object audio')?.pause()
  modal.className='phone'
  modal.innerHTML='<button id="endTest">Close rehearsal ×</button><iframe title="Private mobile rehearsal" allow="camera; microphone; autoplay" src="/?preview='+g.id+'"></iframe>'
  modal.onclose=()=>{modal.innerHTML='';modal.className='';modal.onclose=null}
  action('#endTest',()=>modal.close());modal.showModal()
 })
 action('#publish',async()=>{
  if(g.cards.length!==7)return note('Add exactly seven clues to publish. You can save or rehearse a shorter draft.')
  if(!confirm('Publish “'+g.title+'” with '+g.cards.length+' clues '+(g.time==='now'||!g.date?'now':g.date===lib.today?'today at '+g.time+' in '+lib.zone:'on '+g.date+' at '+g.time+' in '+lib.zone)+'? The order and answers will be locked.'))return
  await save(true);await dashboard();note('Published')
 })
}
dashboard().catch(err=>{if(!$('#login'))note(err.message)})
