import {openDb} from '../lib/db.mjs'
const db=await openDb()
console.log(db.pg?'Neon schema beargo is ready':'SQLite schema is ready')
process.exit(0)
