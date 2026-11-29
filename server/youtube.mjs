import {tx,id,now,problem,unpack,log} from './db.mjs';
import {seal,open,hash,token,expiry} from './security.mjs';
import {checked,credential} from './providers.mjs';
import {bytes} from './storage.mjs';
import {project,assess,editable,enqueue} from './projects.mjs';
const google='https://www.googleapis.com';
const auth='https://oauth2.googleapis.com/token';
function oauthConfig(){
 const client_id=process.env.GOOGLE_CLIENT_ID,client_secret=process.env.GOOGLE_CLIENT_SECRET;
 if(!client_id||!client_secret)problem('Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the API server.',422);
 const redirect_uri=(process.env.APP_URL||'http://localhost:3000')+'/api/oauth/callback';
 return {client_id,client_secret,redirect_uri};
}
export async function connect(user,channel){
 const cfg=oauthConfig(),state=token();
 await tx(async db=>{if(!await db.one('SELECT "id" FROM "Channel" WHERE "workspace"=? AND "id"=?',user.workspace,channel))problem('Channel not found',404);await db.insert('OAuthState',{id:hash(state),channel,userId:user.id,expires:expiry(600000)});});
 return 'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:cfg.client_id,redirect_uri:cfg.redirect_uri,state,response_type:'code',scope:'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube.force-ssl',access_type:'offline',prompt:'consent'});
}
export async function callback(user,params){
 const state=await tx(async db=>{const key=hash(params.get('state')||'');const r=await db.one('SELECT * FROM "OAuthState" WHERE "id"=? AND "userId"=? AND "expires">?',key,user.id,now());if(!r||!await db.run('DELETE FROM "OAuthState" WHERE "id"=?',key))problem('Expired authorization state',403);return r;});
 const tokens=await (await checked(auth,{method:'POST',body:new URLSearchParams({...oauthConfig(),grant_type:'authorization_code',code:params.get('code')||''})})).json();
 if(!tokens.refresh_token)problem('Google did not return offline access. Reconnect with consent.');
 const linked=await (await checked(google+'/youtube/v3/channels?part=id,snippet&mine=true',{headers:{authorization:'Bearer '+tokens.access_token}})).json();const yt=linked.items?.[0];if(!yt)problem('Google account has no accessible YouTube channel');
 await tx(async db=>{const ch=await db.one('SELECT * FROM "Channel" WHERE "id"=? AND "workspace"=?',state.channel,user.workspace);if(!ch)problem('Channel not found',404);const data=unpack(ch.data);if(data.youtube_channel_id&&data.youtube_channel_id!==yt.id)problem('The authorized account does not match the configured YouTube channel.');
 await db.run('DELETE FROM "ChannelIntegration" WHERE "channel"=? AND "provider"=?',ch.id,'youtube');await db.insert('ChannelIntegration',{id:id(),channel:ch.id,provider:'youtube',secret:seal(tokens.refresh_token),updated:now()});await db.run('UPDATE "Channel" SET "data"=?::jsonb WHERE "id"=?',JSON.stringify({...data,youtube_channel_id:yt.id}),ch.id);await log(db,user.workspace,null,user.id,'YouTube connected',yt.snippet.title);});
}
async function access(channel){const saved=await tx(db=>db.one('SELECT "secret" FROM "ChannelIntegration" WHERE "channel"=? AND "provider"=?',channel,'youtube'));if(!saved)problem('Connect this channel through Google OAuth.',422);
 const {client_id,client_secret}=oauthConfig();const result=await (await checked(auth,{method:'POST',body:new URLSearchParams({client_id,client_secret,grant_type:'refresh_token',refresh_token:open(saved.secret)})})).json();return result.access_token;}
export function publishGate(p,args){
 assess(p.data);if(p.status!=='APPROVED'||!p.data.media?.video)problem('A reviewed final MP4 and final approval are required.',409);
 if(args.confirmUpload!==true)problem('Confirm upload explicitly.');
 if(!['private','unlisted','public'].includes(args.visibility))problem('Choose a visibility.');
 if((args.visibility==='public'||args.publishAt)&&args.confirmPublic!==true)problem('Confirm public visibility separately.');
 if(args.publishAt&&(args.visibility!=='private'||!Number.isFinite(Date.parse(args.publishAt))||Date.parse(args.publishAt)<=Date.now()))problem('Choose a future publication time and private initial visibility.');
 if(!/^\d{1,3}$/.test(args.category||'22'))problem('Invalid YouTube category.');
}
export async function authorizeUpload(user,pid,args){
 return tx(async db=>{const p=await project(db,user.workspace,pid);await editable(db,p,args.version);publishGate(p,args);
 if(!await db.one('SELECT "id" FROM "ChannelIntegration" WHERE "channel"=?',p.channel))problem('Connect YouTube OAuth first.',422);
 if(!await db.one('SELECT "id" FROM "MediaAsset" WHERE "project"=? AND "id"=? AND "kind"=?',p.id,p.data.media.video,'video'))problem('Final video asset is missing.');
 const previous=await db.one('SELECT "id" FROM "PublishingJob" WHERE "project"=? AND "version"=?',p.id,p.version);if(previous)problem('Retry the existing upload job in Automation Center.',409);
 const authId=id();await db.insert('PublishingJob',{id:authId,project:p.id,actor:user.id,version:p.version,session:null,offset:0,data:args,created:now()});await log(db,p.workspace,p.id,user.id,'Upload authorized',args.visibility+(args.publishAt?' · '+args.publishAt:''));
 return enqueue(db,p.workspace,p.id,'publish',{authId});});
}
export async function upload(job,progress){
 const [p,entry]=await tx(async db=>[await project(db,job.workspace,job.project),await db.one('SELECT * FROM "PublishingJob" WHERE "id"=? AND "project"=?',job.args.authId,job.project)]);if(!entry)problem('Upload authorization missing');
 const finished=await tx(db=>db.one('SELECT * FROM "PublishedVideo" WHERE "project"=?',p.id));if(finished)return;
 if(p.version!==entry.version)problem('Approval is stale.');const opts=unpack(entry.data);publishGate(p,opts);const data=await bytes(p.data.media.video);const accessToken=await access(p.channel);const headers={authorization:'Bearer '+accessToken};
 let url=entry.session?open(entry.session):null;let offset=0,result;
 if(!url){
 const status={privacyStatus:opts.visibility,selfDeclaredMadeForKids:!!opts.madeForKids,containsSyntheticMedia:!!opts.synthetic};if(opts.publishAt)status.publishAt=new Date(opts.publishAt).toISOString();
 const r=await checked(google+'/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',{method:'POST',headers:{...headers,'Content-Type':'application/json','X-Upload-Content-Type':'video/mp4','X-Upload-Content-Length':String(data.length)},body:JSON.stringify({snippet:{title:p.data.metadata.recommended_title,description:p.data.metadata.description,tags:p.data.metadata.tags,categoryId:opts.category||'22'},status})});url=r.headers.get('location');
 if(!url||new URL(url).protocol!=='https:'||!['www.googleapis.com','youtube.googleapis.com'].includes(new URL(url).hostname))problem('Unexpected Google upload session');
 await tx(db=>db.run('UPDATE "PublishingJob" SET "session"=? WHERE "id"=?',seal(url),entry.id));
 }else{
 const r=await fetch(url,{method:'PUT',redirect:'manual',headers:{...headers,'Content-Length':'0','Content-Range':'bytes */'+data.length},signal:AbortSignal.timeout(60000)});
 if(r.status===308)offset=Number(r.headers.get('Range')?.match(/-(\d+)$/)?.[1]??-1)+1;
 else if(r.ok)result=await r.json();else throw Error('Upload session returned '+r.status+'. Check YouTube Studio before creating another authorization.');
 }
 while(!result&&offset<data.length){await progress('Upload '+Math.floor(offset/data.length*100)+'%');const end=Math.min(offset+8*1024*1024,data.length);const r=await fetch(url,{method:'PUT',redirect:'manual',signal:AbortSignal.timeout(180000),headers:{...headers,'Content-Type':'video/mp4','Content-Range':'bytes '+offset+'-'+(end-1)+'/'+data.length},body:data.subarray(offset,end)});
 if(r.status===308){const accepted=Number(r.headers.get('Range')?.match(/-(\d+)$/)?.[1]??-1)+1;if(accepted<=offset)throw Error('Upload paused. Retry to query the saved session.');offset=accepted;await tx(db=>db.run('UPDATE "PublishingJob" SET "offset"=? WHERE "id"=?',offset,entry.id));}
 else if(r.ok)result=await r.json();else throw Error('Google upload returned HTTP '+r.status);}
 if(!result?.id)throw Error('Google did not acknowledge a video ID');
 const state=result.status?.publishAt?'SCHEDULED':result.status?.privacyStatus==='public'?'PUBLISHED':'UPLOADED';
 await tx(async db=>{await db.insert('PublishedVideo',{id:result.id,project:p.id,data:{visibility:result.status?.privacyStatus,publishAt:result.status?.publishAt||null,url:'https://youtu.be/'+result.id},created:now()});await db.run('UPDATE "VideoRequest" SET "status"=?,"version"="version"+1,"updated"=? WHERE "id"=?',state,now(),p.id);if(state==='SCHEDULED')await db.insert('ContentSchedule',{id:id(),project:p.id,kind:'YOUTUBE_SCHEDULED',at:result.status.publishAt,created:now()});await log(db,p.workspace,p.id,entry.actor,'YouTube accepted upload',result.id);});
 if(p.data.media.thumbnail){try{const b=await bytes(p.data.media.thumbnail);await checked(google+'/upload/youtube/v3/thumbnails/set?uploadType=media&videoId='+encodeURIComponent(result.id),{method:'POST',headers:{...headers,'Content-Type':'application/octet-stream'},body:b});}catch(e){await tx(db=>log(db,p.workspace,p.id,'worker','Thumbnail upload failed',e.message));}}
}
export async function analytics(user){
 const channels=await tx(db=>db.all('SELECT * FROM "Channel" WHERE "workspace"=?',user.workspace));const results=[];
 for(const ch of channels){const yt=unpack(ch.data).youtube_channel_id;if(!yt){results.push({channel:ch.name,status:'YouTube channel ID required'});continue;}
 try{const apiKey=await credential(user.workspace,'youtube',true);const headers=apiKey?{'X-Goog-Api-Key':apiKey}:{authorization:'Bearer '+await access(ch.id)};
 const res=await (await checked(google+'/youtube/v3/channels?part=statistics&id='+encodeURIComponent(yt),{headers})).json();if(!res.items?.length)throw Error('Channel not found');
 const stats=res.items[0].statistics;const published=await tx(db=>db.all('SELECT v."id" FROM "PublishedVideo" v JOIN "VideoRequest" p ON p."id"=v."project" WHERE p."channel"=?',ch.id));
 const videos=[];for(let i=0;i<published.length;i+=50){const ids=published.slice(i,i+50).map(v=>v.id).join(',');const r=await (await checked(google+'/youtube/v3/videos?part=statistics,snippet&id='+encodeURIComponent(ids),{headers})).json();videos.push(...r.items.map(v=>({id:v.id,title:v.snippet.title,...v.statistics})));}
 const history=await tx(async db=>{const last=await db.one('SELECT "created" FROM "AnalyticsSnapshot" WHERE "channel"=? ORDER BY "created" DESC LIMIT 1',ch.id);if(!last||Date.now()-Date.parse(last.created)>3600000)await db.insert('AnalyticsSnapshot',{id:id(),channel:ch.id,data:{views:stats.viewCount||null,videos},created:now()});const rows=await db.all('SELECT "created","data" FROM "AnalyticsSnapshot" WHERE "channel"=? ORDER BY "created" DESC LIMIT 90',ch.id);return rows.reverse().map(r=>({created:r.created,...unpack(r.data)}));});
 results.push({channel:ch.name,status:'Live',history,...stats,subscriberCount:stats.hiddenSubscriberCount?null:stats.subscriberCount,videos,observed:now()});
 }catch(e){results.push({channel:ch.name,status:e.message});}}
 return results;
}
