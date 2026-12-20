import {build} from 'esbuild'
await build({
 entryPoints:['node_modules/@vercel/blob/dist/client.js'],
 bundle:true,
 format:'esm',
 platform:'browser',
 outfile:'public/blob-client.js',
 logLevel:'info'
})

await build({
 entryPoints:['node_modules/@ozymandiasthegreat/vad/lib/embedded.js'],
 bundle:true,format:'esm',platform:'browser',outfile:'public/vad.js'
})
