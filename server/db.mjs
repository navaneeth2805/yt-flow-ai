import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

export const now = () => new Date().toISOString();
export const id = randomUUID;
export const unpack = value => typeof value === 'string' ? JSON.parse(value) : value;
export const home = resolve(process.env.DATA_DIR || '.studio-data');
mkdirSync(home, {recursive:true});
let sqlite, prisma, tail = Promise.resolve();
const postgres = Boolean(process.env.DATABASE_URL);
if (postgres) {
  const mod = '@prisma/client';
  const {PrismaClient} = await import(mod);
  prisma = new PrismaClient();
} else {
  sqlite = new DatabaseSync(resolve(home,'studio.db'));
  sqlite.exec('PRAGMA busy_timeout=10000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
  sqlite.exec(readFileSync(new URL('../prisma/migrations/0001_studio/migration.sql',import.meta.url),'utf8'));
}
function api(client) {
  function query(sql,args,read) {
    if (!postgres) {
      const statement = sqlite.prepare(sql.replaceAll('::jsonb',''));
      return read ? statement.all(...args) : Number(statement.run(...args).changes);
    }
    let index=0;
    sql=sql.replace(/\?/g,()=>'$'+ ++index);
    return read ? client.$queryRawUnsafe(sql,...args) : client.$executeRawUnsafe(sql,...args);
  }
  const db = {
    all:(s,...p)=>query(s,p,true),
    one:async(s,...p)=>(await query(s,p,true))[0],
    run:(s,...p)=>query(s,p,false),
    insert:(table, fields)=>{
      const keys=Object.keys(fields);
      const jsonKeys=['data','args'];
      return query('INSERT INTO "'+table+'" ('+keys.map(k=>'"'+k+'"').join(',')+') VALUES ('+keys.map(k=>jsonKeys.includes(k)?'?::jsonb':'?').join(',')+')',keys.map(k=>jsonKeys.includes(k)?JSON.stringify(fields[k]):fields[k]),false);
    }
  };
  return db;
}
export async function tx(work) {
  if (postgres) return prisma.$transaction(c=>work(api(c)),{timeout:30000});
  const waiting=tail;
  let release;
  tail=new Promise(done=>release=done);
  await waiting;
  try {
    sqlite.exec('BEGIN IMMEDIATE');
    const result=await work(api(sqlite));
    sqlite.exec('COMMIT');
    return result;
  } catch(e){sqlite.exec('ROLLBACK');throw e;} finally {release();}
}
export function log(db,w,p,actor,event,detail='') {
  return db.insert('JobExecution',{id:id(),workspace:w,project:p,actor,event,detail:String(detail).slice(0,1500),created:now()});
}
export function problem(message,status=400){throw Object.assign(new Error(message),{status});}
export const conflict = e => /unique|constraint failed.*dedupe|23505/i.test(e.message);
