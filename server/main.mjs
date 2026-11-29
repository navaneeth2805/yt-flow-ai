import http from 'node:http';
import {pathToFileURL} from 'node:url';
import {z} from 'zod';
import {tx,id,now,log,unpack,problem,conflict} from './db.mjs';
import {account,authorize,password,check,token,hash,expiry,cookie,sessionKey,rate,seal} from './security.mjs';
import {credentials,channelSchema,intake} from './validation.mjs';
import {project,createProject,cleanContext} from './projects.mjs';
import {action,reviewer,externalReview,uploadAsset} from './actions.mjs';
import {analytics,connect,callback,authorizeUpload} from './youtube.mjs';
import {catalog,credential,testProvider} from './providers.mjs';
import {assetLink,verifyAssetLink} from './links.mjs';
import {bytes} from './storage.mjs';
import {command} from './media.mjs';
const roles=['OWNER','EDITOR','REVIEWER'];
const send=(res,obj,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(obj));};
async function body(req,max){let size=0,parts=[];for await(const part of req){size+=part.length;if(size>max)problem('Request is too large.',413);parts.push(part);}return Buffer.concat(parts);}
async function json(req){if(!req.headers['content-type']?.includes('application/json'))problem('Expected application/json',415);try{return JSON.parse((await body(req,1024*1024)).toString()||'{}');}catch(e){if(e.status)throw e;problem('Invalid JSON');}}
async function summary(u){return tx(async db=>{
 const w=u.workspace;const channels=(await db.all('SELECT c.*,i."id" AS "oauth" FROM "Channel" c LEFT JOIN "ChannelIntegration" i ON c."id"=i."channel" WHERE c."workspace"=? ORDER BY c."created" DESC',w)).map(c=>({...unpack(c.data),id:c.id,channel_name:c.name,connected:!!c.oauth}));
 const projects=(await db.all('SELECT * FROM "VideoRequest" WHERE "workspace"=? ORDER BY "updated" DESC',w)).map(p=>{const d=unpack(p.data);return {id:p.id,topic:p.topic,channel:p.channel,status:p.status,version:p.version,created:p.created,updated:p.updated,type:d.request.content_type,ideas:d.ideas?.length||0,script:!!d.script,package:!!d.quality,completed:d.completed};});
 const jobs=await db.all('SELECT "id","kind","step","error","status","project","attempts","created","updated" FROM "ProductionJob" WHERE "workspace"=? ORDER BY "created" DESC',w);
 const events=await db.all('SELECT * FROM "JobExecution" WHERE "workspace"=? ORDER BY "created" DESC LIMIT 100',w);
 const schedule=await db.all('SELECT s.* FROM "ContentSchedule" s JOIN "VideoRequest" p ON s."project"=p."id" WHERE p."workspace"=? ORDER BY s."at"',w);
 const automations=(await db.all('SELECT * FROM "Automation" WHERE "workspace"=? ORDER BY "at"',w)).map(r=>({...r,data:unpack(r.data)}));
 const integrations=[];for(const [key,[name,env]] of Object.entries(catalog)){const saved=await db.one('SELECT "data" FROM "Integration" WHERE "workspace"=? AND "provider"=?',w,key);integrations.push({key,name,configured:!!(saved||process.env[env]),...(saved?unpack(saved.data):{})});}
 const published=(await db.all('SELECT v.* FROM "PublishedVideo" v JOIN "VideoRequest" p ON p."id"=v."project" WHERE p."workspace"=?',w)).map(v=>({...v,data:unpack(v.data)}));
 return {user:u,channels,projects,jobs,events,schedule,automations,integrations,published,infra:{database:process.env.DATABASE_URL?'PostgreSQL':'Local SQLite',queue:process.env.REDIS_URL?'Redis / BullMQ':'Local durable queue',storage:process.env.S3_BUCKET?'S3':'Local files',oauth:!!process.env.GOOGLE_CLIENT_ID&&!!process.env.GOOGLE_CLIENT_SECRET,externalRender:!!process.env.RENDER_URL,smtp:!!process.env.SMTP_URL}};
 });}
export function server(){return http.createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,'http://studio.local'),path=url.pathname.replace(/^\/api\/?/,'').split('/').filter(Boolean),[r,k,sub]=path,method=req.method;
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 if(method!=='GET'&&req.headers.origin){const expected=process.env.APP_URL||'http://localhost:3000';if(req.headers.origin!==new URL(expected).origin)problem('Origin does not match APP_URL.',403);}
 if(r==='health'&&method==='GET'){await tx(db=>db.one('SELECT 1 AS "ok"'));return send(res,{ok:true});}
 const ip=req.socket.remoteAddress||'local';
 if(r==='auth'&&['register','login'].includes(k)&&method==='POST'){rate(ip+':auth',30,600000);const b=credentials.parse(await json(req));const key=token();
 const user=await tx(async db=>{let u=await db.one('SELECT * FROM "User" WHERE "email"=?',b.email);
 if(k==='register'){if(u)problem('Email is already registered.',409);const w=id();await db.insert('Workspace',{id:w,name:b.workspace,created:now()});u={id:id(),workspace:w,email:b.email,password:await password(b.password),role:'OWNER',created:now()};await db.insert('User',u);}
 else if(!u||!await check(b.password,u.password))problem('Email or password is incorrect.',401);
 await db.insert('Session',{id:hash(key),userId:u.id,expires:expiry(7*86400000)});return {id:u.id,email:u.email,role:u.role};});res.setHeader('Set-Cookie',cookie(key,604800));return send(res,user);}
 if(r==='review'){rate(ip+':review',150,60000);if(method==='GET')return send(res,await reviewer(k||''));if(method==='POST'){await externalReview(k||'',await json(req));return send(res,{saved:true});}}
 const user=await tx(db=>account(db,req));if(r==='auth'&&k==='me')return send(res,{user:user||null});
 if(r==='assets'&&method==='GET'){let asset;if(url.searchParams.has('signature')){verifyAssetLink(url.searchParams.get('signature'),k);asset=await tx(db=>db.one('SELECT * FROM "MediaAsset" WHERE "id"=?',k));}else if(url.searchParams.has('review')){const p=await reviewer(url.searchParams.get('review'));asset=await tx(db=>db.one('SELECT * FROM "MediaAsset" WHERE "id"=? AND "project"=?',k,p.id));}
 else{authorize(user,roles);asset=await tx(db=>db.one('SELECT a.* FROM "MediaAsset" a JOIN "VideoRequest" p ON a."project"=p."id" WHERE a."id"=? AND p."workspace"=?',k,user.workspace));}
 if(!asset)problem('Asset not found',404);const b=await bytes(k);let start=0,end=b.length-1,status=200;const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);if(range){start=Number(range[1]);end=range[2]?Math.min(Number(range[2]),end):end;if(start>end||start>=b.length){res.writeHead(416,{'Content-Range':'bytes */'+b.length});return res.end();}status=206;res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+b.length);}res.writeHead(status,{'Content-Type':asset.mime,'Accept-Ranges':'bytes','Content-Length':end-start+1,'Content-Disposition':(url.searchParams.has('download')?'attachment':'inline')+'; filename="'+asset.name.replace(/[^a-z0-9._-]/gi,'_')+'"'});return res.end(b.subarray(start,end+1));}
 authorize(user,roles);rate(user.id,450,60000);
 if(r==='auth'&&k==='logout'&&method==='POST'){await tx(db=>db.run('DELETE FROM "Session" WHERE "id"=?',sessionKey(req)));res.setHeader('Set-Cookie',cookie('',0));return send(res,{});}
 if(r==='asset-link'&&method==='POST'){const found=await tx(db=> db.one('SELECT a."id" FROM "MediaAsset" a JOIN "VideoRequest" p ON p."id"=a."project" WHERE a."id"=? AND p."workspace"=?',k,user.workspace));if(!found)problem('Asset not found',404);return send(res,{url:'/api/assets/'+k+'?download=1&signature='+encodeURIComponent(assetLink(k))});}
 if(r==='state'&&method==='GET')return send(res,await summary(user));
 if(r==='events'&&method==='GET'){res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive','X-Accel-Buffering':'no'});let last='';
 const tick=async()=>{try{const recent=await tx(db=>db.one('SELECT "id","updated","status","step" FROM "ProductionJob" WHERE "workspace"=? ORDER BY "updated" DESC LIMIT 1',user.workspace));const value=JSON.stringify(recent||{});if(value!==last){last=value;res.write('data: '+value+'\n\n');}else res.write(': ping\n\n');}catch{res.end();}};await tick();const t=setInterval(tick,3000);const end=setTimeout(()=>res.end(),55000);res.on('close',()=>{clearInterval(t);clearTimeout(end);});return;}
 if(r==='channels'){
 authorize(user,['OWNER','EDITOR']);if(method==='POST'){const data=channelSchema.parse(await json(req)),cid=k||id();await tx(async db=>{if(k){const old=await db.one('SELECT * FROM "Channel" WHERE "workspace"=? AND "id"=?',user.workspace,k);if(!old)problem('Channel not found',404);if(unpack(old.data).youtube_channel_id!==data.youtube_channel_id)await db.run('DELETE FROM "ChannelIntegration" WHERE "channel"=?',k);await db.run('UPDATE "Channel" SET "name"=?,"data"=?::jsonb WHERE "id"=?',data.channel_name,JSON.stringify(data),k);}else await db.insert('Channel',{id:cid,workspace:user.workspace,name:data.channel_name,data,created:now()});await log(db,user.workspace,null,user.id,'Channel saved',data.channel_name);});return send(res,{id:cid});}
 if(method==='DELETE'){if(!(await json(req)).confirm)problem('Confirm deletion');await tx(async db=>{if(await db.one('SELECT "id" FROM "VideoRequest" WHERE "workspace"=? AND "channel"=?',user.workspace,k))problem('Deactivate a channel with existing projects.',409);await db.run('DELETE FROM "Channel" WHERE "id"=? AND "workspace"=?',k,user.workspace);});return send(res,{});}}
 if(r==='projects'){
 if(!k&&method==='POST'){authorize(user,['OWNER','EDITOR']);const b=intake.parse(await json(req));return send(res,{id:await tx(db=>createProject(db,user,b))},201);}
 if(k&&method==='GET'){return send(res,await tx(async db=>{const p=await project(db,user.workspace,k);return {...p,data:cleanContext(p.data),versions:(await db.all('SELECT "version","created","data" FROM "ScriptVersion" WHERE "project"=? ORDER BY "version" DESC',k)).map(v=>({...v,data:unpack(v.data)})),approvals:await db.all('SELECT * FROM "Approval" WHERE "project"=? ORDER BY "created" DESC',k),assets:(await db.all('SELECT * FROM "MediaAsset" WHERE "project"=? ORDER BY "created" DESC',k)).map(a=>({...a,data:unpack(a.data)}))};}));}
 if(k&&method==='POST'){if(sub==='upload'){authorize(user,['OWNER','EDITOR']);const b=await body(req,16*1024*1024);return send(res,await uploadAsset(user,k,url.searchParams.get('kind'),Number(url.searchParams.get('scene')),Number(url.searchParams.get('version')),b,url.searchParams.get('licensed')==='true'));}
 if(sub==='publish'){authorize(user,['OWNER']);return send(res,{job:await authorizeUpload(user,k,await json(req))});}if(sub==='action')return send(res,await action(user,k,await json(req)));}}
 if(r==='integrations'&&method==='POST'){authorize(user,['OWNER']);if(!Object.hasOwn(catalog,k))problem('Unknown integration');const b=await json(req);if(sub==='test'){try{await testProvider(user.workspace,k);}catch(e){throw Object.assign(e,{status:422});}await tx(db=>db.run('UPDATE "Integration" SET "data"=?::jsonb WHERE "workspace"=? AND "provider"=?',JSON.stringify({tested:now()}),user.workspace,k));return send(res,{tested:now()});}
 const key=z.string().trim().min(5).max(4096).parse(b.key);await tx(async db=>{await db.run('DELETE FROM "Integration" WHERE "workspace"=? AND "provider"=?',user.workspace,k);await db.insert('Integration',{id:id(),workspace:user.workspace,provider:k,secret:seal(key),data:{},updated:now()});});return send(res,{});}
 if(r==='oauth'){authorize(user,['OWNER']);if(k==='start'&&method==='POST')return send(res,{url:await connect(user,(await json(req)).channel)});if(k==='callback'&&method==='GET'){await callback(user,url.searchParams);res.writeHead(303,{Location:'/channels'});return res.end();}}
 if(r==='analytics'&&method==='GET')return send(res,await analytics(user));
 if(r==='ffmpeg'&&method==='POST'){await command(process.env.FFMPEG_PATH||'ffmpeg',['-version']);await command(process.env.FFPROBE_PATH||'ffprobe',['-version']);return send(res,{available:true});}
 if(r==='automations'){authorize(user,['OWNER','EDITOR']);if(method==='DELETE'){await tx(db=>db.run('DELETE FROM "Automation" WHERE "id"=? AND "workspace"=?',k,user.workspace));return send(res,{});}
 if(method==='POST'){const b=await json(req),data=intake.parse(b);const at=new Date(b.at);if(!(at.getTime()>Date.now()))problem('Choose a future generation date');await tx(async db=>{if(!await db.one('SELECT "id" FROM "Channel" WHERE "workspace"=? AND "id"=?',user.workspace,data.channel_id))problem('Channel not found');await db.insert('Automation',{id:id(),workspace:user.workspace,channel:data.channel_id,at:at.toISOString(),data,created:now()});});return send(res,{});}}
 if(r==='settings'&&method==='POST'){authorize(user,['OWNER']);const b=await json(req);if(k==='member'){const c=credentials.parse(b);const role=z.enum(['EDITOR','REVIEWER']).parse(b.role);await tx(async db=>db.insert('User',{id:id(),workspace:user.workspace,email:c.email,password:await password(c.password),role,created:now()}));}else await tx(db=>db.run('UPDATE "Workspace" SET "name"=? WHERE "id"=?',z.string().trim().min(1).max(100).parse(b.name),user.workspace));return send(res,{});}
 problem('Route not found',404);
 }catch(e){if(res.headersSent){res.end();return;}const validation=e instanceof z.ZodError;const status=validation?400:conflict(e)?409:e.status||500;const message=validation?e.issues.map(x=>x.path.join('.')+' · '+x.message).join('\n'):conflict(e)?'A matching active record already exists.':e.message;
 send(res,{error:message},status);}
 });}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)server().listen(Number(process.env.API_PORT||4313),process.env.API_HOST||'127.0.0.1',()=>console.log('YT Flow API on port '+(process.env.API_PORT||4313)));
