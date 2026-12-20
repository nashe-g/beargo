export const clean=s=>String(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
export const matches=(q,s)=>q.answers.some(a=>clean(a)&&(' '+clean(s)+' ').includes(' '+clean(a)+' ')||s.trim()===a)

// Speech-only normalization. Short names and number-like answers need an
// exact match or an explicit Studio alias. Avoid open-ended phonetic guesses.
const fold=s=>clean(String(s).normalize('NFKD').replace(/\p{M}/gu,'').replace(/[’']/g,''))
const sound=s=>s.replace(/ph/g,'f').replace(/ck/g,'k').replace(/([a-z])\1+/g,'$1')
function near(a,b){
 if(a.length<8||b.length<8||a[0]!==b[0]||/[^a-z]/.test(a+b))return false
 if(sound(a)===sound(b))return true
 if(Math.abs(a.length-b.length)>1)return false
 if(a.length>b.length)return near(b,a)
 let k=0
 while(k<a.length&&a[k]===b[k])k++
 return a.slice(k+Number(a.length===b.length))===b.slice(k+1)
}
export function judge(q,phrase){
 const s=fold(phrase)
 if(/^(pass|skip)( please)?$/.test(s))return {action:'pass',method:'Pass'}
 if(!s)return {action:'miss',method:'Unclear'}
 const words=s.split(' ')
 for(const [i,a] of q.answers.entries()){
  const key=fold(a)
  if(key&&(' '+s+' ').includes(' '+key+' '))return {action:'answer',word:a,method:i?'Alias':'Exact'}
 }
 for(const a of q.answers){
  const key=fold(a).replaceAll(' ','')
  if(key.length<6||/[^a-z]/.test(key))continue
  const heard=words.join('')
  if(heard===key||near(heard,key))return {action:'answer',word:a,method:'Close match'}
 }
 return {action:'miss',method:'Try again'}
}

export const isReady=text=>/^(?:(?:i am|i m|im|i|we re|we are) )?ready(?: to (?:go|play|start))?$/.test(clean(text))
