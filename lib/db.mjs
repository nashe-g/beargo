import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,readFileSync} from 'node:fs'
import {AsyncLocalStorage} from 'node:async_hooks'
import postgres from 'postgres'

const hosted=!!(process.env.VERCEL||process.env.DATABASE_URL)
const als=new AsyncLocalStorage()
const schema=readFileSync(new URL('../schema.sql',import.meta.url),'utf8')
  .split(';').map(s=>s.trim()).filter(Boolean)

function pgSql(sql){
 let i=0
 return sql.replace(/\?/g,()=>'$'+(++i))
}
function nums(row){
 if(!row)return row
 for(const [k,v] of Object.entries(row)){
  if(typeof v==='bigint')row[k]=Number(v)
  else if(typeof v==='string'&&/^-?\d+$/.test(v)&&/(^|_)(n|at|bytes|score|stamp|expires|started|created|updated|avg|starts|finishes|avatar|parts)$/.test(k))row[k]=Number(v)
 }
 return row
}

export async function openDb(){
 if(process.env.DATABASE_URL)return openPg(process.env.DATABASE_URL)
 if(process.env.VERCEL)throw Error('DATABASE_URL is required on Vercel')
 return openSqlite()
}

async function openSqlite(){
 const data=process.env.DATA_DIR||'data'
 mkdirSync(data,{recursive:true})
 const db=new DatabaseSync(data+'/game.db')
 db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;')
 for(const stmt of schema)db.exec(stmt)
 const cols=table=>db.prepare('pragma table_info('+table+')').all().map(c=>c.name)
 if(!cols('media').includes('url'))db.exec('alter table media add column url text')
 if(!cols('assets').includes('url'))db.exec('alter table assets add column url text')
 if(!cols('rooms').includes('edition'))db.exec('alter table rooms add column edition text')
 let chain=Promise.resolve()
 const run=(sql,args)=>db.prepare(sql).run(...args)
 const api={
  pg:false,data,hosted:false,
  async one(sql,...args){return db.prepare(sql).get(...args)},
  async all(sql,...args){return db.prepare(sql).all(...args)},
  async exec(sql,...args){run(sql,args)},
  async tx(fn){
   const next=chain.then(async()=>{
    db.exec('BEGIN IMMEDIATE')
    try{const out=await fn();db.exec('COMMIT');return out}
    catch(e){db.exec('ROLLBACK');throw e}
   })
   chain=next.catch(()=>{})
   return next
  }
 }
 return api
}

async function openPg(url){
 const sql=postgres(url,{
  max:process.env.VERCEL?1:5,
  idle_timeout:20,
  connect_timeout:15,
  ssl:'require',
  prepare:false,
  connection:{search_path:'beargo,public'}
 })
 const q=()=>als.getStore()||sql
 const withSchema=fn=>{
  if(als.getStore())return fn()
  return sql.begin(async tx=>{
   await tx`set local search_path to beargo, public`
   return als.run(tx,fn)
  })
 }
 await sql`create schema if not exists beargo`
 await withSchema(async()=>{
  for(const stmt of schema)await q().unsafe(stmt)
 })
 const api={
  pg:true,data:null,hosted:true,
  async one(text,...args){
   return withSchema(async()=>{
    const rows=await q().unsafe(pgSql(text),args)
    return nums(rows[0])
   })
  },
  async all(text,...args){
   return withSchema(async()=>{
    const rows=await q().unsafe(pgSql(text),args)
    return rows.map(nums)
   })
  },
  async exec(text,...args){
   return withSchema(()=>q().unsafe(pgSql(text),args))
  },
  async tx(fn){
   return withSchema(fn)
  }
 }
 return api
}

export function insertIgnore(db,table,cols){
 const marks=cols.map(()=>'?').join(',')
 return db.pg
  ?`insert into ${table}(${cols.join(',')}) values(${marks}) on conflict do nothing`
  :`insert or ignore into ${table}(${cols.join(',')}) values(${marks})`
}
export function lock(db){return db.pg?' for update':''}
export {hosted}
