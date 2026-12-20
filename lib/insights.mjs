// Aggregate only. The editor never needs guest IDs, recordings or raw guesses.
export async function insights(db,edition){
 const totals=await db.one('select count(*) as starts,count(score) as finishes,avg(score) as avg,sum(shared) as links from performances where edition=?',edition)
 const count=async kind=>Number((await db.one('select count(*) as n from pulse_events where edition=? and kind=?',edition,kind)).n)
 const converted=await db.one("select count(*) as n from pulse_events e join performances p on p.edition=e.edition and p.player=e.guest where e.edition=? and e.kind='invite' and p.score is not null",edition)
 const rows=db.pg?
  "select idx-1 as pos,(v->>'ok')::boolean as hit,(v->>'pass')::boolean as skipped,(v->>'used')::int as duration from performances p cross join lateral jsonb_array_elements(p.timeline::jsonb) with ordinality as j(v,idx) where edition=? and score is not null":
  "select j.key as pos,json_extract(j.value,'$.ok') as hit,json_extract(j.value,'$.pass') as skipped,json_extract(j.value,'$.used') as duration from performances p,json_each(p.timeline) j where edition=? and score is not null"
 const clues=await db.all('select pos,count(*) as seen,sum(case when hit then 1 else 0 end) as hits,sum(case when skipped then 1 else 0 end) as passes,avg(duration) as ms from ('+rows+') t group by pos order by pos',edition)
 return {...totals,invites:await count('invite'),converted:converted.n,eligible:await count('eligible'),watched:await count('watch'),clues}
}
