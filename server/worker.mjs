import {pathToFileURL} from 'node:url';
import {tx,now,id,unpack,log,conflict} from './db.mjs';
import {expiry} from './security.mjs';
import {project,save,pipeline,createProject,step,invalidate} from './projects.mjs';
import {image,render,narrate,align} from './media.mjs';
import {notifyCompletion} from './notifications.mjs';
import {upload} from './youtube.mjs';
import {generate} from './providers.mjs';
import * as wf from '../core/workflow/index.mjs';
import {externalRender} from './external.mjs';
async function claim(){
 return tx(async db=>{
 const time=now();
 await db.run('UPDATE "ProductionJob" SET "status"=\'FAILED\',"error"=\'Worker lease expired after three attempts\' WHERE "status"=\'RUNNING\' AND "lease"<? AND "attempts">=3',time);
 const row=await db.one('SELECT * FROM "ProductionJob" WHERE ("status"=\'QUEUED\' OR ("status"=\'RUNNING\' AND "lease"<?)) ORDER BY "created" LIMIT 1'+(process.env.DATABASE_URL?' FOR UPDATE SKIP LOCKED':''),time);
 if(!row)return;
 const number=row.attempts+1;
 await db.run('UPDATE "ProductionJob" SET "status"=\'RUNNING\',"attempts"=?,"lease"=?,"updated"=? WHERE "id"=?',number,expiry(120000),time,row.id);return {...row,args:unpack(row.args),attempts:number};
 });
}
export async function runOne(services){
 const job=await claim();if(!job)return false;
 const progress=async step=>{const n=await tx(db=>db.run('UPDATE "ProductionJob" SET "step"=?,"lease"=?,"updated"=? WHERE "id"=? AND "attempts"=? AND "status"=\'RUNNING\'',step,expiry(120000),now(),job.id,job.attempts));if(!n)throw Error('Worker lease lost');};
 const beat=setInterval(()=>tx(db=>db.run('UPDATE "ProductionJob" SET "lease"=? WHERE "id"=? AND "attempts"=? AND "status"=\'RUNNING\'',expiry(120000),job.id,job.attempts)).catch(console.error),30000);beat.unref();
 try{
 if(job.kind==='pipeline')await pipeline(job,progress,services);
 else if(job.kind==='publish')await upload(job,progress);
 else {
 const p=await tx(db=>project(db,job.workspace,job.project)),a=job.args;let d={...p.data,media:{...p.data.media}};
 if(job.kind==='voiceover')d.media=await narrate(p.workspace,p.id,d,a,progress);
 else if(job.kind==='align'){d.media.aligned=await align(p.workspace,d,progress);delete d.media.video;}
 else if(job.kind==='render'){d.media=a.engine==='external'?await externalRender(p,d,a):await render(p.workspace,p.id,d,a,progress);}
 else if(job.kind==='image'){const scene=a.scene,concept=d.thumbnails?.[a.concept??0];const prompt=a.prompt||(scene?d.storyboard?.find(s=>s.scene_number===scene)?.asset_prompt:concept?.image_prompt);if(!prompt)throw Error('Choose an existing scene or concept.');
 const key=await image(p.workspace,p.id,prompt,a.edit?d.media.thumbnail:null);
 if(scene){d.media.visuals={...d.media.visuals,[scene]:key};delete d.media.video;}else{d.media.thumbnail=key;d.media.concepts={...d.media.concepts,[a.concept??0]:key};}}
 else if(job.kind==='section'){const s=d.script.scenes.find(s=>s.scene_number===a.scene);if(!s)throw Error('Scene not found');const text=await generate(p.workspace,d,'Rewrite only the following spoken scene. Return narration only, with approximately '+s.word_count+' words in '+d.request.language+'. Tone: '+d.request.tone+'. Use only the supplied source evidence.\n'+JSON.stringify({scene:s,sources:d.research.sources}));const updated=d.script.scenes.map(row=>row===s?{...row,narration:text.replace(/\s+/g,' ').trim()}:row);const raw=scriptText(d.script.title,updated,d.script.fact_check_notes);d=wf.parseScript({text:raw},invalidate(d,'storyboard'));delete d.media.video;}
 else throw Error('Unsupported job kind');
 await tx(db=>save(db,p,d,job.kind==='render'?'VIDEO_READY':d.quality?'REVIEW':'DRAFT'));
 }
 await tx(async db=>{await db.run('UPDATE "ProductionJob" SET "status"=\'DONE\',"step"=\'Complete\',"lease"=NULL,"error"=NULL,"updated"=? WHERE "id"=? AND "attempts"=?',now(),job.id,job.attempts);await log(db,job.workspace,job.project,'worker',job.kind+' completed');});
  await notifyCompletion(job);
 }catch(e){
 await tx(async db=>{const n=await db.run('UPDATE "ProductionJob" SET "status"=\'FAILED\',"error"=?,"lease"=NULL,"updated"=? WHERE "id"=? AND "attempts"=?',String(e.message).slice(0,900),now(),job.id,job.attempts);if(n){await log(db,job.workspace,job.project,'worker',job.kind+' failed',e.message);await db.insert('ErrorLog',{id:id(),project:job.project,ordinal:Math.floor(Date.now()/1000)%2000000000,data:{job:job.id,kind:job.kind,message:String(e.message).slice(0,900)},created:now()});if(job.kind==='pipeline')await db.run('UPDATE "VideoRequest" SET "status"=\'FAILED\',"dedupe"=NULL,"updated"=? WHERE "id"=?',now(),job.project);}});
 }finally{clearInterval(beat);}
 return true;
}
export function scriptText(title,scenes,notes){let last='';return '# '+title+'\n'+scenes.map((s,i)=>{const head=s.section!==last?'\n## '+s.section+'\n':'';last=s.section;return head+'[S'+(i+1)+'] '+s.narration;}).join('\n')+'\n## FACT CHECK NOTES\n'+(notes||[]).join('\n');}
export async function due(){const items=await tx(db=>db.all('SELECT "id" FROM "Automation" WHERE "at"<=?',now()));for(const r of items){try{await tx(async db=>{const task=await db.one('SELECT * FROM "Automation" WHERE "id"=? AND "at"<=?'+(process.env.DATABASE_URL?' FOR UPDATE':''),r.id,now());if(!task)return;await createProject(db,{id:'scheduler',workspace:task.workspace},unpack(task.data));await db.run('DELETE FROM "Automation" WHERE "id"=?',r.id);});}catch(e){await tx(async db=>{const t=await db.one('SELECT * FROM "Automation" WHERE "id"=?',r.id);if(t){await log(db,t.workspace,null,'scheduler','Scheduled request failed',e.message);await db.run('DELETE FROM "Automation" WHERE "id"=?',r.id);}});}}}
async function drain(){await due();while(await runOne()){}}
export async function start(){
 if(process.env.REDIS_URL){const pkg='bullmq',redis='ioredis';const {Queue,Worker}=await import(pkg);const {default:Redis}=await import(redis);const connection=new Redis(process.env.REDIS_URL,{maxRetriesPerRequest:null});const q=new Queue('ytflow',{connection});
 await q.upsertJobScheduler('dispatch',{every:5000},{name:'dispatch',opts:{removeOnComplete:20,removeOnFail:50}});await q.upsertJobScheduler('hourly-recovery',{every:3600000},{name:'recovery',opts:{removeOnComplete:3}});new Worker('ytflow',drain,{connection,concurrency:1});}
 else{for(;;){try{await drain();}catch(e){console.error(e.message);}await new Promise(ok=>setTimeout(ok,1500));}}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await start();
