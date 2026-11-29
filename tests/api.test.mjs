import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'yt-flow-api-'));delete process.env.DATABASE_URL;delete process.env.REDIS_URL;
const {testSocket,transport}=await import('./transport.mjs');const {server}=await import('../server/main.mjs');const {runOne}=await import('../server/worker.mjs');const {fake}=await import('./fixtures.mjs');const {tx,unpack}=await import('../server/db.mjs');const {generate}=await import('../server/providers.mjs');const {step,stages}=await import('../server/projects.mjs');
test('authenticated studio API and durable worker lifecycle',async t=>{const app=server(),socket=testSocket();await new Promise(r=>app.listen(socket,r));t.after(()=>app.close());const fetch=transport(socket),base='http://studio.local/api/';let session='';
 async function req(path,data,options={}){const res=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:{'Content-Type':'application/json',cookie:session,...options.headers},body:data===undefined?undefined:JSON.stringify(data)});const cookie=res.headers.get('set-cookie');if(cookie)session=cookie.split(';')[0];return {status:res.status,body:await res.json()};}
 assert.equal((await req('state')).status,401);assert.equal((await req('auth/register',{email:'owner@test.example',password:'a-long-test-password',workspace:'Fixture studio'})).status,200);const owner=session;
 const ch=(await req('channels',{channel_name:'Fixture studio'})).body.id;assert.ok(ch);assert.equal((await req('channels',{channel_name:'bad origin'},{headers:{origin:'https://unrelated.test'}})).status,403);
 const intake={channel_id:ch,topic:'Research methods',primary_keyword:'research',target_duration_minutes:2};
 assert.equal((await req('projects',{...intake,target_duration_minutes:1})).status,400);
 const created=await req('projects',intake);assert.equal(created.status,201,JSON.stringify(created.body));const p=created.body.id;
 assert.equal((await req('projects',intake)).status,409);
 const path='projects/'+p;const get=async()=>(await req(path)).body;const action=async(a,extra={})=>req(path+'/action',{action:a,version:(await get()).version,...extra});
 await runOne({...fake,generate:async()=>{throw Error('Test interruption')}});let result=await get();assert.deepEqual(result.data.completed,['research']);assert.equal(result.status,'FAILED');
 await action('retry');await runOne({...fake,search:async()=>{throw Error('Completed research should not run twice');}});result=await get();assert.equal(result.status,'REVIEW');assert.equal(result.versions.length,1);assert.equal(result.data.ideas.length,4);
 assert.equal((await action('review',{decision:'APPROVE',reviewed:true})).status,400);assert.equal((await action('review',{decision:'APPROVE_SCRIPT',reviewed:true})).status,200);
 const rev=(await action('review-link')).body.url.split('#')[1];assert.equal((await req('review/'+rev)).status,200);
 await req('auth/register',{email:'other@test.example',password:'another-long-password'});assert.equal((await req(path)).status,404);session=owner;
 assert.equal((await req('review/'+rev,{decision:'REVISION',note:'Review source evidence'})).status,200);assert.equal((await req('review/'+rev)).status,410);
 assert.equal((await req(path+'/publish',{version:(await get()).version,confirmUpload:true,visibility:'private'})).status,409);
 const bad=await fetch(base+path+'/upload?kind=thumbnail&version='+(await get()).version,{method:'POST',headers:{cookie:session},body:'bad-file'});assert.equal(bad.status,400);
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aXkAAAAASUVORK5CYII=','base64');
 const up=await fetch(base+path+'/upload?kind=thumbnail&version='+(await get()).version,{method:'POST',headers:{cookie:session},body:png});assert.equal(up.status,200);const asset=(await up.json()).asset;assert.equal((await fetch(base+'assets/'+asset,{headers:{cookie:owner}})).status,200);assert.equal((await fetch(base+'assets/'+asset)).status,401);
 const second=(await req('projects',{...intake,topic:'',primary_keyword:'discover',discovery_only:true})).body.id;await runOne(fake);const discovery=(await req('projects/'+second)).body;assert.equal(discovery.status,'IDEAS_READY');assert.equal(discovery.data.script,undefined);
 await req('projects/'+second+'/action',{action:'continue',idea:discovery.data.ideas[2].topic,version:discovery.version});await runOne(fake);assert.equal((await req('projects/'+second)).body.data.request.topic,'Idea 2');
 const w=(await req('state')).body.user.workspace;
 for(const provider of ['anthropic','openai','gemini']){await req('integrations/'+provider,{key:'fixture-api-key'});const d=(await get()).data;d.config.provider=provider;d.system_prompt='Fixture system';const txt=await generate(w,d,'Hello',async(url,init)=>{assert.ok(url.startsWith('https:'));assert.ok(JSON.stringify(init.headers).includes('fixture-api-key'));return Response.json(provider==='anthropic'?{content:[{text:'ok'}]}:provider==='openai'?{choices:[{message:{content:'ok'}}]}:{candidates:[{content:{parts:[{text:'ok'}]}}]});});assert.equal(txt,'ok');}
 await req('auth/logout',{});assert.equal((await req('auth/login',{email:'owner@test.example',password:'wrong-password'})).status,401);assert.equal((await req('auth/login',{email:'owner@test.example',password:'a-long-test-password'})).status,200);
});
