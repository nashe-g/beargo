import {createReadStream,existsSync,mkdirSync,writeFileSync,unlinkSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {put,get,del} from '@vercel/blob'

const access=()=>process.env.BLOB_ACCESS==='public'?'public':'private'
export const blobEnabled=()=>!!process.env.BLOB_READ_WRITE_TOKEN
export const blobAccess=access

export function openStore(data){
 if(blobEnabled())return blobStore()
 if(process.env.VERCEL)throw Error('BLOB_READ_WRITE_TOKEN is required on Vercel')
 return diskStore(data)
}

function diskStore(data){
 const dir=data+'/assets'
 mkdirSync(dir,{recursive:true})
 return {
  blob:false,
  async put(id,buf){writeFileSync(dir+'/'+id,buf,{flag:'wx'});return {url:null}},
  async putMedia(id,buf){writeFileSync(dir+'/media-'+id,buf);return {url:null}},
  async read(id){return readFile(dir+'/'+id)},
  async readMedia(id,url){return url?null:readFile(dir+'/media-'+id).catch(()=>null)},
  async head(id,n=32){return (await readFile(dir+'/'+id)).subarray(0,n)},
  async remove(id){try{unlinkSync(dir+'/'+id)}catch{}},
  async removeMedia(id){try{unlinkSync(dir+'/media-'+id)}catch{}},
  stream(id,start,end){return createReadStream(dir+'/'+id,{start,end})},
  exists(id){return existsSync(dir+'/'+id)}
 }
}

function blobStore(){
 return {
  blob:true,
  async put(id,buf,mime){
   const blob=await put('studio/'+id,buf,{access:access(),contentType:mime,addRandomSuffix:false,allowOverwrite:false})
   return {url:blob.url,pathname:blob.pathname}
  },
  async putMedia(id,buf,contentType='application/json'){
   const blob=await put('reactions/'+id,buf,{access:access(),contentType,addRandomSuffix:false,allowOverwrite:true})
   return {url:blob.url}
  },
  async read(id,url){
   const result=await get(url||('studio/'+id),{access:access()})
   if(!result?.stream)throw Error('File missing')
   return Buffer.from(await new Response(result.stream).arrayBuffer())
  },
  async readMedia(id,url){
   if(!url)return null
   const result=await get(url,{access:access()})
   if(!result?.stream)return null
   return Buffer.from(await new Response(result.stream).arrayBuffer())
  },
  async head(id,n=32,url){
   const result=await get(url||('studio/'+id),{access:access(),headers:{Range:'bytes=0-'+(n-1)}})
   if(!result?.stream)throw Error('File missing')
   return Buffer.from(await new Response(result.stream).arrayBuffer()).subarray(0,n)
  },
  async remove(id,url){if(url)await del(url).catch(()=>{})},
  async removeMedia(id,url){if(url)await del(url).catch(()=>{})},
  async fetch(url,range){
   return get(url,{access:access(),headers:range?{Range:range}:undefined})
  }
 }
}
