import http from 'node:http';import {join} from 'node:path';import {tmpdir} from 'node:os';import {randomUUID} from 'node:crypto';
export function testSocket(){return process.platform==='win32'?'\\\\.\\pipe\\ytflow-'+randomUUID():join(tmpdir(),'ytflow-'+randomUUID()+'.sock');}
export function transport(socketPath){return (url,opts={})=>new Promise((resolve,reject)=>{
 const u=new URL(url);const req=http.request({socketPath,path:u.pathname+u.search,method:opts.method||'GET',headers:opts.headers},res=>{const data=[];res.on('data',b=>data.push(b));res.on('end',()=>{const headers=new Headers();for(let i=0;i<res.rawHeaders.length;i+=2)headers.append(res.rawHeaders[i],res.rawHeaders[i+1]);resolve(new Response(Buffer.concat(data),{status:res.statusCode,headers}));});});req.on('error',reject);req.end(opts.body);
});}
