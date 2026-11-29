import {tx,id,now,log,problem,unpack} from './db.mjs';
import {projections} from '../core/projections.mjs';
import * as wf from '../core/workflow/index.mjs';
import {generate,search} from './providers.mjs';
export const stages=['research','discovery','script','storyboard','metadata','shorts','subtitles','quality'];
const outputs={research:['research'],discovery:['ideas','strategy','keyword_research','competitor_analysis'],script:['script','target_words'],storyboard:['storyboard','asset_plan','storyboard_defaulted_count'],metadata:['metadata','thumbnails','voiceover'],shorts:['shorts'],subtitles:['subtitles'],quality:['quality']};
const engines={discovery:[wf.strategyPrompt,wf.parseStrategy],script:[wf.scriptPrompt,wf.parseScript],storyboard:[wf.boardPrompt,wf.parseBoard],metadata:[wf.metadataPrompt,wf.parseMetadata],shorts:[wf.shortsPrompt,wf.parseShorts]};
export async function project(db,w,p){const row=await db.one('SELECT * FROM "VideoRequest" WHERE "id"=? AND "workspace"=?'+(process.env.DATABASE_URL?' FOR UPDATE':''),p,w);if(!row)problem('Project not found.',404);return {...row,data:unpack(row.data)};}
export async function editable(db,p,version,{allowLocked=false}={}){
 if(p.version!==version)problem('This project changed. Refresh before saving.',409);
 if(!allowLocked&&['PUBLISHED','SCHEDULED','UPLOADED','ARCHIVED'].includes(p.status))problem('This project is locked.',409);
 if(await db.one('SELECT "id" FROM "ProductionJob" WHERE "project"=? AND "status" IN (\'QUEUED\',\'RUNNING\')',p.id))problem('Wait for the active job to finish.',409);
}
export async function save(db,p,data,status){
 const prev=p.data;
 const changed=await db.run('UPDATE "VideoRequest" SET "data"=?::jsonb,"status"=?,"version"="version"+1,"updated"=? WHERE "id"=? AND "version"=?',JSON.stringify(data),status,now(),p.id,p.version);
 if(!changed)problem('Concurrent project change. Reload the project.',409);
 for(const [table,path] of Object.entries(projections)){
 let val=path.split('.').reduce((v,k)=>v?.[k],data);const old=path.split('.').reduce((v,k)=>v?.[k],prev);
 if(val===old||JSON.stringify(val)===JSON.stringify(old))continue;
 await db.run('DELETE FROM "'+table+'" WHERE "project"=?',p.id);
 if(val==null)continue;
 if(table==='VideoPackage')val={request_id:p.id,quality:val.overall,version:p.version+1};
 const rows=Array.isArray(val)&&table!=='Storyboard'?val:[val];
 for(let i=0;i<rows.length;i++)await db.insert(table,{id:id(),project:p.id,ordinal:i,data:rows[i],created:now()});
 }
 if(data.script&&JSON.stringify(data.script)!==JSON.stringify(prev.script))await db.insert('ScriptVersion',{id:id(),project:p.id,version:p.version+1,data:data.script,created:now()});
}
export function invalidate(ctx,stage){
 let d={...ctx,completed:[...(ctx.completed||[])],media:{},approvedScript:false};
 for(const s of stages.slice(stages.indexOf(stage))){for(const k of outputs[s])delete d[k];d.completed=d.completed.filter(x=>x!==s);}
 return d;
}
export async function enqueue(db,w,p,kind,args={}){
 const job=id();await db.insert('ProductionJob',{id:job,workspace:w,project:p,kind,status:'QUEUED',step:kind,args,attempts:0,lease:null,error:null,created:now(),updated:now()});return job;
}
export async function createProject(db,user,body){
 const channel=await db.one('SELECT * FROM "Channel" WHERE "workspace"=? AND "id"=?',user.workspace,body.channel_id);if(!channel)problem('Choose a channel in this workspace.');
 if(!String(body.primary_keyword||'').trim())problem('Enter a primary keyword.');
 const v=wf.normalize({...body,request_id:id()});if(!v.valid)problem(v.errors.join(', '));
 const ctx=wf.context({...unpack(channel.data),channel_id:channel.id,channel_name:channel.name},v);
 if(!ctx.config_ok)problem(ctx.reject_reason);ctx.config.provider=body.provider||'anthropic';ctx.completed=[];ctx.media={};
 const p=v.request.request_id;await db.insert('VideoRequest',{id:p,workspace:user.workspace,channel:channel.id,topic:ctx.request.topic||ctx.request.primary_keyword,dedupe:v.request.dedupe_key,status:'QUEUED',version:1,data:ctx,created:now(),updated:now()});
 await enqueue(db,user.workspace,p,'pipeline');await log(db,user.workspace,p,user.id,'Request queued',ctx.request.primary_keyword);return p;
}
export async function step(stage,ctx,w,services={generate,search}){
 let d;
 if(stage==='research'){const qs=wf.queries(null,ctx);d=wf.research(await services.search(w,qs),ctx,qs);}
 else if(stage==='shorts'&&(!ctx.request.generate_shorts||ctx.request.content_type==='YOUTUBE_SHORT'))d={...ctx,shorts:[]};
 else if(stage==='subtitles')d=wf.subtitles({...ctx});
 else if(stage==='quality')d=wf.quality(ctx);
 else{const [build,parse]=engines[stage];const prompt=build(ctx,ctx);const raw=await services.generate(w,ctx,prompt.user_prompt);d=parse({text:raw},prompt);}
 d.completed=[...(ctx.completed||[]).filter(s=>s!==stage),stage];return d;
}
export async function pipeline(job,checkpoint,services){
 let p=await tx(db=>project(db,job.workspace,job.project));
 for(const stage of stages){
 if(p.data.completed.includes(stage))continue;
 if(p.data.request.discovery_only&&stage==='script')break;
 await checkpoint(stage);
 const d=await step(stage,p.data,job.workspace,services);
 const status=stage==='quality'?(d.quality.overall==='FAIL'?'QC_BLOCKED':'REVIEW'):stage==='discovery'&&d.request.discovery_only?'IDEAS_READY':'GENERATING';
 await tx(async db=>{await save(db,p,d,status);await log(db,job.workspace,p.id,'worker',stage+' complete');});
 p={...p,data:d,status,version:p.version+1};
 }
}
export function cleanContext(ctx){const {system_prompt,config_ok,reject_reason,...visible}=ctx;return visible;}
export function assess(data){if(!data.quality||data.quality.overall==='FAIL')problem('Resolve quality failures and complete the package before approval.',409);}
