import {id,now,tx,log,unpack,problem} from './db.mjs';
import {project,save,editable,assess,enqueue,invalidate,stages,cleanContext} from './projects.mjs';
import {decision,mediaArgs} from './validation.mjs';
import {expiry,hash,token} from './security.mjs';
import * as wf from '../core/workflow/index.mjs';
import {scriptText} from './worker.mjs';
import {put,bytes,imageType} from './storage.mjs';
export async function review(db,p,actor,body){
 const choice=decision.parse(body.decision);await editable(db,p,body.version);let status;
 const d={...p.data};
 if(choice.startsWith('APPROVE')){assess(d);if(!body.reviewed)problem('Confirm that you reviewed the content and warnings.');if(choice==='APPROVE'&&(!d.media?.video||!d.approvedScript))problem('A rendered final video and script approval are required.');
 if(choice==='APPROVE')await bytes(d.media.video);d.approvedScript=true;status=choice==='APPROVE'?'APPROVED':'SCRIPT_APPROVED';}
 else{if(!body.note?.trim())problem('Add a review note.');d.approvedScript=false;status=choice==='REJECT'?'REJECTED':'REVISION';}
 await save(db,p,d,status);if(status==='REJECTED')await db.run('UPDATE "VideoRequest" SET "dedupe"=NULL WHERE "id"=?',p.id);await db.insert('Approval',{id:id(),project:p.id,actor,decision:choice,note:String(body.note||'').slice(0,2000),version:p.version,created:now()});await log(db,p.workspace,p.id,actor,choice,body.note||'');
}
export async function reviewer(key){return tx(async db=>{const r=await db.one('SELECT t."version",p.* FROM "ReviewToken" t JOIN "VideoRequest" p ON t."project"=p."id" AND t."version"=p."version" WHERE t."id"=? AND t."expires">?',hash(key),now());if(!r)problem('This review link expired, was used, or the project changed.',410);return {id:r.id,topic:r.topic,version:r.version,status:r.status,data:cleanContext(unpack(r.data))};});}
export async function externalReview(key,body){await tx(async db=>{const t=await db.one('SELECT * FROM "ReviewToken" WHERE "id"=? AND "expires">?',hash(key),now());if(!t||!await db.run('DELETE FROM "ReviewToken" WHERE "id"=?',hash(key)))problem('Review link expired or already used.',410);const p=await db.one('SELECT "workspace" FROM "VideoRequest" WHERE "id"=?',t.project);await review(db,await project(db,p.workspace,t.project),'external reviewer', {...body,version:t.version});});}
export async function action(user,pid,body){
 return tx(async db=>{const p=await project(db,user.workspace,pid);await editable(db,p,body.version,{allowLocked:body.action==='delete'||body.action==='archive'});let d=p.data;
 const a=body.action;
 if(a==='review'){if(user.role==='EDITOR')problem('Reviewer role required',403);await review(db,p,user.id,body);return {};}
 if(a==='review-link'){if(user.role==='EDITOR')problem('Reviewer role required',403);const key=token();await db.insert('ReviewToken',{id:hash(key),project:p.id,version:p.version,expires:expiry(86400000)});return {url:(process.env.APP_URL||'http://localhost:3000')+'/review#'+key};}
 if(user.role==='REVIEWER')problem('Editor role required',403);
 if(a==='archive'||a==='delete'){if(body.confirm!==true)problem('Confirm this operation.');if(a==='archive')await db.run('UPDATE "VideoRequest" SET "status"=\'ARCHIVED\',"dedupe"=NULL,"version"="version"+1 WHERE "id"=?',p.id);else await db.run('DELETE FROM "VideoRequest" WHERE "id"=?',p.id);await log(db,p.workspace,p.id,user.id,a,p.topic);return {};}
 if(a==='plan'){const at=new Date(body.at);if(!Number.isFinite(at.getTime()))problem('Choose a valid date');await db.run('DELETE FROM "ContentSchedule" WHERE "project"=? AND "kind"=?',p.id,'PLANNED');await db.insert('ContentSchedule',{id:id(),project:p.id,kind:'PLANNED',at:at.toISOString(),created:now()});return {};}
 if(a==='retry'){const j=await db.one('SELECT * FROM "ProductionJob" WHERE "project"=? AND "status"=\'FAILED\''+(body.jobId?' AND "id"=?':'')+' ORDER BY "updated" DESC LIMIT 1',p.id,...(body.jobId?[body.jobId]:[]));if(!j)problem('No failed job to retry');if(j.kind==='pipeline'){await db.run('UPDATE "VideoRequest" SET "dedupe"=?,"status"=\'QUEUED\' WHERE "id"=?',p.data.request.dedupe_key,p.id);}return {job:await enqueue(db,p.workspace,p.id,j.kind,unpack(j.args))};}
 if(['image','voiceover','align','render','section'].includes(a)){const args=mediaArgs.parse(body);if(!d.script)problem('Generate a script first.');if(a==='render'&&!d.approvedScript)problem('Approve the script first.');return {job:await enqueue(db,p.workspace,p.id,a,args)};}
 if(a==='continue'||a==='regenerate'){
 const stage=a==='continue'?(body.idea&&body.idea!==d.request.topic?'discovery':'script'):body.stage;
 if(!stages.includes(stage))problem('Choose a valid stage.');
 const prev=stages[stages.indexOf(stage)-1];if(prev&&!d.completed.includes(prev))problem('Complete '+prev+' first.');
 if(a==='continue'&&body.idea&&!d.ideas?.some(i=>i.topic===body.idea)&&body.idea!==d.request.topic)problem('Unknown idea.');
 d=invalidate(d,stage);d.request={...d.request,topic:body.idea||d.request.topic||d.request.primary_keyword,discovery_only:a==='continue'?false:d.request.discovery_only,language:String(body.language||d.request.language).slice(0,50),tone:String(body.tone||d.request.tone).slice(0,100)};
 await save(db,p,d,'QUEUED');return {job:await enqueue(db,p.workspace,p.id,'pipeline')};}
 if(a==='script'){if(typeof body.markdown!=='string'||body.markdown.length>180000)problem('Invalid script text.');d=wf.parseScript({text:body.markdown},invalidate(d,'storyboard'));if(!d.completed.includes('script'))d.completed.push('script');await save(db,p,d,'DRAFT');}
 else if(a==='storyboard'){if(!Array.isArray(body.scenes)||body.scenes.length!==d.script?.scenes.length||new Set(body.scenes.map(s=>s.scene_number)).size!==d.script.scenes.length)problem('Include each script scene exactly once.');const original=d.script.scenes;const reordered=body.scenes.map(s=>original.find(x=>x.scene_number===s.scene_number));if(reordered.some(x=>!x))problem('Unknown scene number');const raw=scriptText(d.script.title,reordered,d.script.fact_check_notes);d=wf.parseScript({text:raw},invalidate(d,'metadata'));d=wf.parseBoard({text:JSON.stringify({scenes:body.scenes.map((s,i)=>({...s,scene_number:i+1}))})},d);await save(db,p,d,'DRAFT');}
 else if(a==='metadata'){if(!d.metadata)problem('Generate metadata first');const title=String(body.title||'').trim(),desc=String(body.description||'').trim();if(!title||title.length>100||!desc||desc.length>5000)problem('Check title and description lengths');d={...d,approvedScript:false,metadata:{...d.metadata,recommended_title:title,description:desc,titles:[{title,style:'DIRECT'},...d.metadata.titles.filter(t=>t.title!==title)]}};if(d.quality)d=wf.quality(d);await save(db,p,d,'REVIEW');}
 else if(a==='shorts'){if(!d.shorts?.[body.index]||typeof body.script!=='string'||!body.script.trim())problem('Choose a Short and enter narration');d={...d,approvedScript:false,shorts:d.shorts.map((s,i)=>i===body.index?{...s,script:body.script}:s)};await save(db,p,d,'REVIEW');}
 else if(a==='subtitles'){if(!d.subtitles||!body.srt?.includes(' --> '))problem('Enter valid SRT cues');const sub={...(d.media.aligned||d.subtitles),srt:body.srt,vtt:'WEBVTT\n\n'+body.srt.replace(/^(\d+)\r?\n/gm,'').replace(/(\d\d:\d\d:\d\d),(\d{3})/g,'$1.$2'),timing_source:'HUMAN_EDITED'};d={...d,media:{...d.media,aligned:sub,video:null}};await save(db,p,d,'REVIEW');}
 else if(a==='select-thumbnail'){if(!d.media.concepts?.[body.concept])problem('Generate an image for this concept first');d={...d,media:{...d.media,thumbnail:d.media.concepts[body.concept]}};await save(db,p,d,'REVIEW');}
 else problem('Unknown project action');
 await log(db,p.workspace,p.id,user.id,a+' saved');return {};
 });}
export async function uploadAsset(user,pid,kind,n,version,b,licensed){
 if(!['thumbnail','scene','music'].includes(kind))problem('Invalid asset kind');
 const p=await tx(async db=>{const p=await project(db,user.workspace,pid);await editable(db,p,version);return p;});
 if(kind==='scene'&&!p.data.storyboard?.some(s=>s.scene_number===n))problem('Select a storyboard scene');
 let mime;if(kind==='music'){if(!licensed)problem('Confirm the music licence');if(b.subarray(0,3).toString()!=='ID3'&&!(b[0]===255&&(b[1]&224)===224))problem('Upload MP3 audio');mime='audio/mpeg';}else mime=imageType(b);
 const key=await put(p.id,kind,mime,b,kind+(kind==='music'?'.mp3':mime==='image/png'?'.png':'.jpg'),{origin:'upload',licensed});
 await tx(async db=>{const current=await project(db,user.workspace,pid);await editable(db,current,version);const media={...current.data.media};if(kind==='scene')media.visuals={...media.visuals,[n]:key};else media[kind]=key;if(kind!=='thumbnail')delete media.video;await save(db,current,{...current.data,media},'REVIEW');await log(db,p.workspace,p.id,user.id,'Asset uploaded',kind);});return {asset:key};
}
