import {createApp} from '../lib/app.mjs'
let app
export default async function handler(req,res){
 try{
  app??=await createApp()
  await app.handle(req,res)
 }catch(e){
  if(!res.headersSent){
   res.statusCode=500
   res.setHeader('Content-Type','application/json')
   res.end(JSON.stringify({error:'Server failed to start'}))
  }
 }
}
