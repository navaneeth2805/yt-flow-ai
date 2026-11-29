import {spawn} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {testSocket,transport} from './transport.mjs';
const require=createRequire(import.meta.url);const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const pipe=testSocket(),url='http://localhost:3000',request=transport(pipe);
const proc=spawn(process.execPath,['scripts/web.mjs','start'],{env:{...process.env,DATA_DIR:mkdtempSync(join(tmpdir(),'yt-browser-')),TEST_SOCKET:pipe,APP_URL:url,APP_SECRET:'browser-test-only-key-32-characters-long',DATABASE_URL:'',REDIS_URL:''},stdio:['ignore','pipe','pipe'],windowsHide:true});
let browser;try{
 await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Error('Server did not start')),45000);proc.stdout.on('data',b=>{if(String(b).includes('studio ready')){clearTimeout(t);ok();}});proc.stderr.on('data',b=>process.stderr.write(b));proc.on('exit',code=>{clearTimeout(t);fail(Error('Server exited '+code));});});
 browser=await chromium.launch({headless:true,channel:process.env.CHROME_PATH?undefined:'chrome',executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage']});
 const ctx=await browser.newContext({viewport:{width:1400,height:900}});const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async route=>{const r=route.request();if(!r.url().startsWith(url+'/'))return route.abort();if(r.url().endsWith('/api/events'))return route.fulfill({status:200,contentType:'text/event-stream',body:': ready\n\n'});try{const out=await request(r.url(),{method:r.method(),headers:await r.allHeaders(),body:r.postDataBuffer()});const headers=Object.fromEntries(out.headers);delete headers['transfer-encoding'];delete headers.connection;await route.fulfill({status:out.status,headers,body:Buffer.from(await out.arrayBuffer())});}catch{await route.abort().catch(()=>{});}});
 await page.goto(url);await page.getByLabel('Workspace name').fill('Test studio');await page.getByLabel('Email',{exact:true}).fill('browser@fixture.example');await page.getByLabel('Password').fill('test-browser-password');await page.locator('form').getByRole('button',{name:'Create workspace'}).click();
 await page.getByRole('heading',{name:'Command Center'}).waitFor();await page.getByRole('link',{name:'Add your first channel'}).click();await page.getByLabel('Channel Name',{exact:true}).fill('Demo channel');await page.getByRole('button',{name:'Save channel'}).click();await page.getByRole('heading',{name:'Demo channel'}).waitFor();
 await page.goto(url+'/create');await page.getByLabel('Topic',{exact:true}).fill('Editing a documentary');await page.getByLabel('Primary Keyword').fill('documentary');await page.getByRole('button',{name:'Queue production'}).click();await page.getByRole('heading',{name:'Job queue'}).waitFor();await page.getByText('Editing a documentary',{exact:true}).first().waitFor();
 for(const slug of ['overview','channels','create','discovery','research','strategy','script','storyboard','thumbnails','metadata','shorts','voiceover','production','subtitles','quality','approval','library','publishing','calendar','automation','analytics','integrations','settings']){await page.goto(url+'/'+slug);await page.locator('main h1').first().waitFor();assert.equal(await page.getByText('Page not found',{exact:true}).count(),0);}
 await page.setViewportSize({width:390,height:844});await page.goto(url+'/overview');await page.getByRole('button',{name:'Menu',exact:true}).click();await page.getByRole('link',{name:'Content Library',exact:true}).click();await page.getByRole('heading',{name:'Content Library'}).waitFor();assert.deepEqual(errors,[]);console.log('Browser: signup, channel, request, 23 pages and mobile navigation passed.');
 }finally{await browser?.close();proc.kill();}
