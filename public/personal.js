import {evaluate} from './clock.js'
import {bear,colors,i} from './art.js'
import {prefs} from './beat.js'
import {preloadVoice} from './speech.js'
import {race,release,connect,checkSetup} from './run.js'
import {watch,publishClip} from './film.js'
import {compare} from './clock.js'
export const $=s=>document.querySelector(s),main=$('main'),dialog=$('dialog')
export const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const sec=t=>(t/1000).toFixed(1)+'s'
export const avatar=(p,m=0)=>bear(colors[p?.avatar]||'#fff4da',m)
const code=location.pathname.split('/')[2]
let toastTimer,selected,previewGame,target,me,local
export function toast(msg){
 $('#toast').textContent=msg;clearTimeout(toastTimer)
 toastTimer=setTimeout(()=>$('#toast').textContent='',3400)
}
export async function api(op,b={}){
 const resp=await fetch('/api/run-'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)})
 const v=await resp.json()
 if(!resp.ok)throw Error(v.error)
 return v
}
export function popup(html){
 dialog.className='';dialog.innerHTML='<button class="round close" aria-label="Close">'+i('close')+'</button>'+html
 $('.close').onclick=()=>dialog.close()
 dialog.showModal()
}
dialog.onclick=e=>{if(e.target===dialog&&e.offsetX<0)dialog.close()}
const logo='<a class="logo" href="/"><img src="/paw.svg" alt="">beargo<span>.</span></a>'
export function layout(content){
 document.body.className=''
 main.innerHTML=`<header>${logo}<nav>
 <button id="help" aria-label="How to play">${i('question')}<span>How to play</span></button>
 <button class="round" id="sound" aria-label="Toggle sound">${i(prefs.music||prefs.sound?'sound':'mute')}</button>
 <button class="round user" id="user" aria-label="Your profile">${bear('#fff5d8',1)}</button></nav></header>${content}
 <footer>beargo. <span>For the group chat.</span><a href="/admin">Studio ↗</a><button id="privacy">Privacy</button></footer>`
 $('#help').onclick=()=>popup('<h2>Beat my time</h2><h3>Say what you see.</h3><p>Turn on your camera and microphone. Everyone gets the same clues in the same order. You have up to 70 seconds. Keep guessing or say “pass” for a two-second penalty.</p><h3>Accuracy first.</h3><p>More right answers wins. Tied? Faster time wins. Play once per edition, then open any friend’s link to compare and unlock their shared replay.</p>')
 $('#sound').onclick=()=>{
  popup('<h2>Game audio</h2><p>Clue audio always follows your device volume.</p><label class="option"><input type="checkbox" id="music">Music</label><label class="option"><input type="checkbox" id="effects">Sound effects</label>')
  for(const [s,k] of [['#music','music'],['#effects','sound']]){
   $(s).checked=prefs[k]
   $(s).onchange=()=>{prefs[k]=$(s).checked;localStorage[k]=prefs[k]?'on':'off';$('#sound').innerHTML=i(prefs.music||prefs.sound?'sound':'mute')}
  }
 }
 $('#user').onclick=()=>{
  popup(`<h2>Your bear</h2><label>Username<input id="profileName" maxlength="18" value="${esc(localStorage.player||'')}"></label><button class="btn" id="save">Save name</button><p>This browser remembers your scores. Opening a link in another browser starts a different guest.</p>`)
  $('#save').onclick=()=>{localStorage.player=$('#profileName').value.trim();if($('#handle')&&!$('#handle').readOnly)$('#handle').value=localStorage.player;dialog.close()}
 }
 $('#privacy').onclick=()=>popup('<h2>Privacy</h2><p>Your result stays private until you tap Share my time. That publishes your username, setup photo, time, scorecard and available recorded replay together. A link preview can show your image, even when the recipient has not played. Use a nickname. A browser cookie identifies your runs. We count invitation opens and replay starts by guest and edition for Studio analytics.</p><p>Beargo sends short microphone clips to DeepInfra Whisper Large V3 for English transcription during mic checks and gameplay. Beargo does not store those request clips. Our server saves scores and accepted answers. Your recorded replay includes camera and microphone audio. People with your link can watch it after completing this edition. Replays expire after seven days. Shared portraits remain until you remove them. Remove yours from your result page.</p><p>Turning off the link deletes your shared media from Beargo. Other apps may retain cached previews, saved images or screen recordings. Closing the share sheet does not turn off the link.</p>')
 scrollTo(0,0)
}
const previewId=new URLSearchParams(location.search).get('preview')

const mark='<img class="king" src="/king.png" alt="">'
const sparkle='<svg class="spark" viewBox="0 0 80 80"><path fill="currentColor" d="M40 0Q41 38 80 40Q42 42 40 80Q38 42 0 40Q38 38 40 0"/></svg>'
const types=g=>g.types.map(t=>({image:'Photo',audio:'Audio',video:'Video',text:'Text'})[t]).join(' + ')
const stickers=`<span class="orb">✳</span><span class="sketch">${sparkle}${sparkle}</span><span class="bubble">?!</span>`
function art(g){return g?.cover?`<img class="cover" src="/asset/${g.cover}" alt="">`:mark}
async function home(){
 if(previewId){
  const resp=await fetch('/studio/preview',{method:'POST',headers:{'Content-Type':'application/json','X-Studio':'1'},body:JSON.stringify({id:previewId})})
  previewGame=await resp.json()
  if(resp.ok)previewGame.cards.forEach(q=>q.seconds=10)
  if(!resp.ok)throw Error(previewGame.error)
  selected={count:previewGame.cards.length,types:previewGame.cards.map(q=>q.type),cover:previewGame.cover}
  return setup({...selected,title:previewGame.title||'Studio preview',theme:previewGame.theme})
 }
 const {games,recent,upcoming}=await api('feed'),lead=games[0]
 if(lead){selected=lead;theme()}
 layout(`<section class="billboard ${lead?.theme||'violet'}">
 <div class="words">
 <div class="eyebrow"><em></em> ${lead?lead.date?'TODAY’S DROP':'OPEN CHALLENGE':'BETWEEN DROPS'}</div>
 <h1 class="${lead?.title.length>18?'long':''}">${lead?esc(lead.title):'No drops <br>yet<span>.</span>'}</h1>
 <p>${lead?esc(lead.teaser)||'One run. 70 seconds. Send your time to the group chat.':upcoming?'Next game on '+new Date(upcoming+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',timeZone:'UTC'})+'. Bring the group chat.':'When the next game drops, bring your group chat.'}</p>
 ${lead?`<div class="format">${lead.count} clues &nbsp; / &nbsp; ${types(lead)}</div><button class="btn" data-game="0">${i('play')} ${lead.played?'View my run':'Play now'}</button>`:'<button class="btn" id="rules">How it works '+i('next')+'</button>'}
 </div>
 <div class="heroSticker ${lead?.cover?'photo':''}">${art(lead)}${stickers}<span class="tape">${lead?'BEAT ME':'BRB'}</span></div></section>
 ${games.length>1?'<div class="section"><h2>More drops</h2></div><div class="feed">'+games.slice(1).map((g,k)=>`<button data-game="${k+1}" class="post ${g.theme}"><div>${art(g)}<span>${i('play')}</span></div><strong>${esc(g.title)}</strong><small>${g.count} clues · ${types(g)}</small></button>`).join('')+'</div>':''}
 ${recent.length?'<div class="recent"><h2>Your runs</h2>'+recent.map(x=>`<a class="line" href="/p/${x.id}">${i('play')} ${esc(x.title)} <b>${x.correct}/${x.count} · ${sec(x.score)}</b>${i('next')}</a>`).join('')+'</div>':''}`)
 if($('#rules'))$('#rules').onclick=()=>$('#help').click()
 document.querySelectorAll('[data-game]').forEach(b=>b.onclick=()=>{
  selected=games[b.dataset.game]
  if(selected.played)location.href='/p/'+selected.played
  else if(selected.spent)toast('Already started. Return to your original tab.');else setup(selected)
 })
}

function face(user){
 return user?.photo?'<img alt="" src="'+user.photo+'">':avatar(user,2)
}
function theme(){
 document.body.dataset.theme=selected.theme
 document.body.style.removeProperty('--accent')
}
const metric=user=>user.correct+'/'+selected.count+' · '+sec(user.score)
function invite(info){
 selected=info.game;me=info.me
 target=info.target.id===me?.id?null:info.target
 if(me)return results()
 const can=info.live&&!info.spent
 layout(`<article class="ticket">
 <div class="portraitXL">${face(target)}<b>${esc(target.name)}</b></div>
 <section><span class="edition">${esc(selected.title)}</span>
 <h1>${sec(target.score)}</h1><p>${target.correct}/${selected.count} correct · ${target.mode==='voice'?'Voice':'Keyboard'}</p>
 <button class="btn" id="beat">${can?'Beat '+esc(target.name):'Browse drops'} ${i('next')}</button>
 <small>${!can?info.spent?'Attempt already started':'This edition has closed':target.video?'Play to unlock their replay':'Same clues. One shot.'}</small></section></article>`)
 theme()
 $('#beat').onclick=()=>can?setup(selected):location.assign('/')
}
function setup(g){
 selected=g
 layout(`<article class="sheet warm">
 <a class="back" href="${location.pathname}">${i('back')} Back</a>
 <div class="cam">${mark}<video id="self" playsinline muted autoplay hidden></video></div>
 <h2>${esc(g.title)}</h2>
 <p>${g.count} clues · 10s each · 70s max</p>
 ${target?`<div class="goal">${face(target)}<span>Beat ${esc(target.name)}</span><b>${metric(target)}</b></div>`:''}
 <p id="ruleset">Say the answer or “pass”. ${g.types.some(t=>t==='audio'||t==='video')?'Use headphones.':''}</p>
 <input id="handle" maxlength="18" required autocomplete="nickname" autocapitalize="none" aria-label="Username" placeholder="Your username (required)" value="${esc(localStorage.player)}">
 <div class="setup">
  <div id="soundcheck" aria-hidden="true" hidden></div>
  <p id="message" role="status" aria-live="polite"></p>
  <button class="btn" id="enable">${i('camera')} Enable camera &amp; mic</button>
  <button class="btn" id="start" hidden>Start game ${i('play')}</button>
  <small id="hint">Say “Ready” to start.</small>
  <button id="cancelSetup" hidden>Cancel setup</button>
  <small id="diagnostic" hidden></small>
 </div></article>`)
 theme()
 preloadVoice().catch(()=>{})
 const v=$('#self'),enable=$('#enable'),btn=$('#start'),meter=$('#soundcheck'),hint=$('#hint'),cancel=$('#cancelSetup'),diagnostic=$('#diagnostic')
 const notice=hint.textContent
 const message=s=>$('#message').textContent=s
 let ready=false,busy=false
 const bars=Array.from({length:23},()=>meter.appendChild(document.createElement('i')))
 const levels=Array(23).fill(0)
 function level(power){
  meter.hidden=false
  levels.shift();levels.push(power)
  bars.forEach((bar,j)=>bar.style.height=(4+28*levels[j])+'px')
 }
 function reset(err){
  $('#handle').readOnly=false;release();ready=false;busy=false;btn.disabled=false;levels.fill(0)
  v.hidden=true;enable.hidden=false;enable.disabled=false;btn.hidden=cancel.hidden=meter.hidden=true
  diagnostic.hidden=!err;hint.textContent=notice
  enable.textContent=err?'Try again':'Enable camera & mic'
  message('')
  if(!err)return
  const stage=err.stage||err.name||'capture'
  const denied=['NotAllowedError','SecurityError','permission'].includes(stage)
  const hardware=['NotFoundError','NotReadableError','OverconstrainedError','AbortError'].includes(stage)
  message(denied?'Camera & mic access needed':hardware?'Couldn’t open camera and mic':err.message||'Setup interrupted.')
  const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)
  const chrome=/CriOS/.test(navigator.userAgent)
  if(denied)hint.textContent=apple&&chrome?'In iPhone Settings → Apps → Chrome, allow Camera and Microphone. Check site permissions in Chrome, then retry. You can also open this link in Safari.':'Allow camera and microphone in your browser’s site settings and device settings. If you’re in another app, open this link directly in your browser.'
  else if(hardware)hint.textContent='Close other camera or call apps and try again. Use a browser with camera and microphone access.'
  else if(apple&&chrome&&stage!=='transcription')hint.textContent='Check Camera and Microphone under Settings → Apps → Chrome, or open in Safari.'
  diagnostic.textContent='Setup · '+stage
  console.warn('Beargo setup',stage)
  try{sessionStorage.setItem('beargoSetupFailure',JSON.stringify({stage,at:Date.now()}))}catch{}
 }
 enable.onclick=()=>{
  if(busy||enable.disabled)return
  const input=$('#handle')
  input.value=input.value.replace(/[<>\x00-\x1f]/g,'').trim().replace(/^@+/,'').trim()
  if(!input.value){message('Choose a username first.');input.focus();return}
  input.readOnly=true
  enable.disabled=true;enable.hidden=true;cancel.hidden=false;diagnostic.hidden=true
  message('Opening camera & mic…')
  hint.textContent='Allow camera and microphone.'
  connect({photoVideo:v,edition:g.id,preview:previewId,status:message,level,reset,
   verified(command){
    ready=true;btn.hidden=false
    message('Mic connected')
    hint.textContent='Say “Ready” or tap Start game.'
    if(command&&!dialog.open&&!document.hidden)start()
   }})
 }
 cancel.onclick=()=>reset()
 addEventListener('pageshow',event=>{if(event.persisted&&v.isConnected&&!busy)reset()})
 const start=async()=>{
  if(busy||dialog.open||!ready)return
  if(!checkSetup()||!v.videoWidth)return reset(new Error('Camera or mic interrupted. Try again.'))
  busy=true;btn.disabled=true;cancel.hidden=true
  message('You’re in!')
  const name=$('#handle').value.trim()
  if(!name)return reset(new Error('Choose a username first.'))
  try{localStorage.player=name}catch{}
  const prepare=()=>previewId?{cards:previewGame.cards,preview:previewId}:api('begin',{edition:g.id,name,mode:'voice'})
  try{
   const play=await race({root:main,photoVideo:v,prepare,target,esc,face})
   if(!play)return
   local=play
   if(previewId){
    const test=evaluate(previewGame.cards,play.events)
    me={name,mode:play.mode,correct:test.correct,score:test.score,photo:play.photo,id:'preview'}
    layout(`<article class="recap"><span class="edition">Studio preview</span><h2>${esc(selected.title)}</h2>
     <div class="scoreblock"><div class="meface">${face(me)}</div><div><h1>${sec(me.score)}</h1><b>${me.correct}/${g.count} correct · ${me.mode}</b></div></div>
     <div class="labReport"><b>Speech check · Whisper Large V3</b><small>Heard guesses and request times</small>
     ${play.events.map((event,k)=>{
      const attempts=play.diagnostics.filter(d=>d.clue===k+1)
      return '<div><strong>'+(k+1)+'. '+esc(previewGame.cards[k].answers[0])+'</strong>'+attempts.map(d=>'<p>“'+esc(d.heard||'…')+'” · '+esc(d.method)+' · '+d.ms+' ms</p>').join('')+(event.action==='timeout'?'<p>Timed out</p>':!attempts.length?'<p>Passed</p>':'')+'</div>'
     }).join('')}</div>
     <button id="cardPreview"  class="btn">Preview scorecard</button><button id="again" class="line">Play again</button></article>`)
    $('#cardPreview').onclick=()=>poster(true)
    $('#again').onclick=()=>location.reload()
    return
   }
   await finish()
  }catch(err){release();failure(err)}
 }
 btn.onclick=start
}
async function finish(){
 try{
  me=await api('complete',{id:local.id,events:local.events})
  history.replaceState(null,'','/p/'+me.id)
  results()
 }catch(err){
  layout('<article class="sheet"><h2>Save your run</h2><p>'+esc(err.message)+'</p><button class="btn" id="retry">Retry</button></article>')
  $('#retry').onclick=finish
 }
}
const own=()=>({...me,photo:local?.photo||me.photo})
function results(){
 const diff=target?compare(me,target):0
 const same=me.mode===target?.mode
 const head=target?(same?(diff>0?'You beat '+esc(target.name)+'!':diff<0?'They got you.':'Dead even.'):'Two ways to play.'):(me.correct===selected.count?'Clean sweep.':me.score>=70000?'Time’s up.':'That’s a wrap.')
 const reason=target&&same&&diff?(me.correct===target.correct?sec(Math.abs(me.score-target.score))+(diff>0?' faster':' slower'):Math.abs(me.correct-target.correct)+(diff>0?' more correct':' fewer correct')):''
 layout(`<article class="recap">
 <span class="edition">${esc(selected.title)}</span>
 <h2>${head}</h2>
 <div class="scoreblock"><div class="meface">${face(own())}</div><div><h1>${sec(me.score)}</h1><b>${me.correct}/${selected.count} correct · ${me.mode}</b></div></div>
 ${target?`<div class="goal">${face(target)} <span>${esc(target.name)} · ${target.mode}</span><b>${metric(target)}</b></div><p>${same?reason:'Voice and keyboard runs aren’t ranked against each other.'}</p>`:''}
 <button class="btn" id="send">${i('share')} Share my time <span>↗</span></button>
 ${target?.video?'<button class="line" id="friend">'+i('play')+' Watch '+esc(target.name)+'’s run '+i('next')+'</button>':''}
 <button class="line" id="own">${i('play')} ${local?.clip||me.video?'Watch my run':'Replay my clues'} ${i('next')}</button>
 <details class="breakdown"><summary>Answer sheet</summary><div></div></details>
 ${me.shared?'<button class="alternate" id="remove">Make private & delete shared media</button>':'<small>Private until you share</small>'}
 </article>`)
 theme()
 $('#own').onclick=()=>watch(own(),local?.clip,api,esc,face)
 if($('#friend'))$('#friend').onclick=()=>watch(target,null,api,esc,face)
 $('.breakdown').ontoggle=async e=>{
  const box=e.currentTarget.querySelector('div')
  if(!e.currentTarget.open||box.childElementCount)return
  try{
   const {cards,rows}=await api('view',{id:me.id})
   box.innerHTML=rows.map((r,j)=>'<p><b>'+(j+1)+'. '+esc(cards[j].answers[0])+'</b> · '+(r.ok?'✓':r.pass?'Pass':'Time')+' · '+sec(r.cost)+(cards[j].after?'<br>'+esc(cards[j].after):'')+'</p>').join('')
  }catch(err){box.textContent=err.message}
 }
 $('#send').onclick=share
 if($('#remove'))$('#remove').onclick=async()=>{
  if(!confirm('Turn off this link and delete your uploaded portrait and replay?'))return
  me=await api('visibility',{id:me.id,shared:false});results()
 }
}
async function share(){
 const url=location.origin+'/p/'+me.id
 const text='@'+me.name.replace(/^@+/,'')+' got '+me.correct+'/'+selected.count+' in '+sec(me.score)+' on '+selected.title+'. Beat my time!'
 const caption=text+' '+url
 popup('<h2>Share my time</h2><p id="status">Making your scorecard…</p><progress></progress><small id="error"></small>')
 const status=$('#status'),error=$('#error')
 const update=value=>status.textContent=value
 try{
  const card=await drawCard(own())
  me=await api('visibility',{id:me.id,shared:true,photo:local?.photo||me.photo||null,image:card})
  let warning=''
  if(local?.clip&&!me.video){
   try{me=await publishClip(me.id,local.clip,api,update)}
   catch(err){warning='Scorecard ready. Replay upload failed. Tap Share my time again to retry.'}
  }
  results()
  if(!status.isConnected||!dialog.open)return
  const bytes=Uint8Array.from(atob(card.split(',')[1]),ch=>ch.charCodeAt(0))
  const file=new File([bytes],'beargo-'+me.id+'.jpg',{type:'image/jpeg'})
  const files=[file]
  const canSend=!!navigator.canShare?.({files})
  popup(`<div class="sendcard">
  <h2>Beat my time.</h2>
  <img src="${card}" alt="Scorecard for ${esc(me.name)}">
  <p>${esc(text)}</p>
  ${canSend?'<button class="btn" id="native">'+i('share')+' Send image + link</button>':''}
  <a class="${canSend?'line':'btn'}" download="${file.name}" href="${card}" id="poster">Save image ${i('save')}</a>
  <button class="line" id="copy">Copy caption & link ${i('share')}</button>
  <small id="shareTip" role="status">${warning||'If your app drops the image or text, save the card and paste the caption separately.'}</small></div>`)
  if($('#native'))$('#native').onclick=async()=>{
   try{await navigator.share({files,text:caption})}
   catch(err){if(err.name!=='AbortError')$('#shareTip').textContent='Save the image, then copy the caption and link.'}
  }
  $('#copy').onclick=async()=>{
   try{await navigator.clipboard.writeText(caption);$('#copy').textContent='Copied!'}
   catch{
    const area=document.createElement('textarea')
    area.value=caption;area.readOnly=true;$('#shareTip').replaceChildren(area);area.select()
   }
  }
 }catch(err){
  results()
  if(status.isConnected){update('Couldn’t prepare your card.');error.textContent=err.message;dialog.querySelector('progress')?.remove()}
 }
}
async function drawCard(user){
 await document.fonts.ready
 const c=document.createElement('canvas');c.width=c.height=1080
 const g=c.getContext('2d')
 const gradient=g.createLinearGradient(0,0,1080,1080)
 gradient.addColorStop(0,'#4014ff');gradient.addColorStop(.54,'#a900f0');gradient.addColorStop(1,'#ff249d')
 g.fillStyle=gradient;g.fillRect(0,0,1080,1080)
 g.fillStyle='#ffffff22'
 for(let y=16;y<1080;y+=32)for(let x=16;x<1080;x+=32)g.fillRect(x,y,3,3)
 const accent='#d3ff49'
 function write(text,x,y,size,color,max){
  g.font='700 '+size+'px Pop, sans-serif';g.fillStyle=color;g.textAlign='center'
  g.fillText(text,x,y,max)
 }
 function sticker(x,y,width,height,color,angle,text,size,ink){
  g.save();g.translate(x,y);g.rotate(angle)
  g.fillStyle=color;g.beginPath();g.roundRect(-width/2,-height/2,width,height,height/2);g.fill()
  write(text,0,size*.34,size,ink,width-44);g.restore()
 }
 write('beargo.',195,130,87,'white',302)
 sticker(795,96,455,100,accent,.047,'BEAT MY TIME ↗',45,'#121018')
 g.fillStyle='#110e19';g.beginPath();g.roundRect(48,185,984,830,75);g.fill()
 const img=new Image();img.src=user.photo||'/king.png';await img.decode()
 g.save();g.translate(318,504);g.rotate(-.09)
 g.fillStyle='white';g.beginPath();g.arc(0,0,229,0,Math.PI*2);g.fill()
 g.beginPath();g.arc(0,0,218,0,Math.PI*2);g.clip()
 g.drawImage(img,-218,-218,436,436);g.restore()
 sticker(323,722,426,96,'white',-.065,'@'+user.name.replace(/^@+/,''),51,'#110e19')
 write('TIME TO BEAT',777,386,39,'#d6caea',394)
 write(sec(user.score),775,548,160,accent,421)
 sticker(778,644,376,91,'#3d294f',.047,user.correct+'/'+selected.count+' correct',49,'white')
 g.strokeStyle='#ffffff35';g.lineWidth=3;g.beginPath();g.moveTo(110,822);g.lineTo(970,822);g.stroke()
 write(selected.title,540,938,60,'white',890)
 let card=c.toDataURL('image/jpeg',.89)
 if(card.length>=850000)card=c.toDataURL('image/jpeg',.68)
 return card
}
async function poster(){
 const card=await drawCard(me)
 popup('<img alt="Scorecard preview" style="width:100%" src="'+card+'">')
}
function failure(err){layout('<article class="sheet"><h2>Hold up.</h2><p>'+esc(err.message)+'</p><a class="btn" href="/">Go home</a></article>')}
if(code)api('invite',{id:code}).then(invite).catch(failure)
else home().catch(failure)
