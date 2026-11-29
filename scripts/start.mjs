import {spawn} from 'node:child_process';import {existsSync} from 'node:fs';
if(existsSync('.env'))process.loadEnvFile('.env');
const mode=process.argv[2]||'dev',children=[];
function launch(args){const p=spawn(process.execPath,args,{stdio:'inherit',env:{...process.env,NEXT_TELEMETRY_DISABLED:'1'}});children.push(p);p.on('exit',code=>{for(const c of children)if(c!==p)c.kill();process.exit(code||0);});}
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{children.forEach(c=>c.kill());process.exit(0);});
launch(['server/worker.mjs']);launch(['scripts/web.mjs',mode]);
