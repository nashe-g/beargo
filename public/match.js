export const clean=s=>String(s).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
export const matches=(q,s)=>q.answers.some(a=>clean(a)&&(' '+clean(s)+' ').includes(' '+clean(a)+' ')||s.trim()===a)
