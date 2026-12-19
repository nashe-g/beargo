import {createServer} from 'node:http'
import {createApp} from './lib/app.mjs'
const app=await createApp()
const server=createServer((req,res)=>app.handle(req,res).catch(()=>{if(!res.headersSent)res.writeHead(500).end()}))
server.listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1',()=>console.log('beargo ready on port '+server.address().port))
