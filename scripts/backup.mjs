import {backup,DatabaseSync} from 'node:sqlite';
import {mkdir,cp,access,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {spawn} from 'node:child_process';
const data=resolve(process.env.DATA_DIR||'.studio-data'),dest=resolve('backups',new Date().toISOString().replace(/[:.]/g,'-'));await mkdir(dest,{recursive:true});
if(process.env.DATABASE_URL){const uri=new URL(process.env.DATABASE_URL);await new Promise((ok,fail)=>{const child=spawn('pg_dump',['--format=custom','--file',join(dest,'database.dump')],{env:{...process.env,PGHOST:uri.hostname,PGPORT:uri.port||'5432',PGUSER:decodeURIComponent(uri.username),PGPASSWORD:decodeURIComponent(uri.password),PGDATABASE:decodeURIComponent(uri.pathname.slice(1))},stdio:'inherit',windowsHide:true});child.on('error',fail);child.on('exit',c=>c===0?ok():fail(Error('pg_dump exited '+c)));});}
else{const db=new DatabaseSync(join(data,'studio.db'),{readOnly:true});try{await backup(db,join(dest,'studio.db'));}finally{db.close();}}
if(!process.env.S3_BUCKET){try{await access(join(data,'assets'));await cp(join(data,'assets'),join(dest,'assets'),{recursive:true});}catch(e){if(e.code!=='ENOENT')throw e;}}
if(!process.env.APP_SECRET){await cp(join(data,'local.key'),join(dest,'local.key'));}
await writeFile(join(dest,'restore.txt'),'Restore with the web server and worker stopped. Restore the database and assets as a pair. Use the original APP_SECRET or the matching local.key. S3 media needs independent bucket backup.\n');console.log('Backup created: '+dest);
