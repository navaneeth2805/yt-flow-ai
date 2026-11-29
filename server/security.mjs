import {randomBytes,scrypt as derive,timingSafeEqual,createHash,createCipheriv,createDecipheriv} from 'node:crypto';
import {promisify} from 'node:util';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {home,problem} from './db.mjs';
const scrypt=promisify(derive);
let secret=process.env.APP_SECRET;
if(!secret){
  if(process.env.NODE_ENV==='production'||process.env.DATABASE_URL)problem('Set APP_SECRET to a random secret of at least 32 characters',503);
  const file=join(home,'local.key');
  try{writeFileSync(file,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600});}catch(e){if(e.code!=='EEXIST')throw e;}
  secret=readFileSync(file,'utf8');
}
if(secret.length<32)problem('APP_SECRET must contain at least 32 characters',503);
const key=createHash('sha256').update(secret).digest();
export const token=()=>randomBytes(32).toString('base64url');
export const hash=s=>createHash('sha256').update(s).digest('hex');
export async function password(s){const salt=randomBytes(16).toString('hex');return salt+'.'+(await scrypt(s,salt,64)).toString('hex');}
export async function check(s,stored){const [salt,digest]=stored.split('.');return timingSafeEqual(await scrypt(s,salt,64),Buffer.from(digest,'hex'));}
export function seal(value){const iv=randomBytes(12);const c=createCipheriv('aes-256-gcm',key,iv);const bytes=Buffer.concat([c.update(value,'utf8'),c.final()]);return [iv,c.getAuthTag(),bytes].map(b=>b.toString('base64url')).join('.');}
export function open(value){const [iv,tag,cipher]=value.split('.').map(s=>Buffer.from(s,'base64url'));const d=createDecipheriv('aes-256-gcm',key,iv);d.setAuthTag(tag);return Buffer.concat([d.update(cipher),d.final()]).toString('utf8');}
export const expiry=(ms)=>new Date(Date.now()+ms).toISOString();
export const cookie=(s,age)=>'studio_session='+s+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+((process.env.APP_URL||'').startsWith('https:')?'; Secure':'');
export function sessionKey(req){return hash((req.headers.cookie||'').match(/(?:^|; *)studio_session=([\w-]+)/)?.[1]||'');}
export async function account(db,req){return db.one('SELECT u."id",u."workspace",u."role",u."email",w."name" AS "workspaceName" FROM "Session" s JOIN "User" u ON u."id"=s."userId" JOIN "Workspace" w ON w."id"=u."workspace" WHERE s."id"=? AND s."expires">?',sessionKey(req),new Date().toISOString());}
export function authorize(user,roles){if(!user)problem('Sign in to open your workspace.',401);if(!roles.includes(user.role))problem('Your role cannot perform this action.',403);}
const buckets=new Map();
export function rate(key,max,windowMs){const time=Date.now();if(buckets.size>2000)for(const [k,v] of buckets)if(v.end<time)buckets.delete(k);let b=buckets.get(key);if(!b||b.end<time){b={count:0,end:time+windowMs};buckets.set(key,b);}if(++b.count>max)problem('Too many requests. Try again shortly.',429);}
