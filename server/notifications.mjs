import {tx,id,now,unpack,log} from './db.mjs';
export async function notifyCompletion(job){
 if(job.kind!=='pipeline'&&job.kind!=='render')return;
 const p=await tx(db=>db.one('SELECT "data","topic","status","version" FROM "VideoRequest" WHERE "id"=?',job.project));if(!p)return;
 const d=unpack(p.data);const recipient=d.channel.notify_email;
 if(!recipient||!process.env.SMTP_URL)return;
 try{const name='nodemailer';const {default:mailer}=await import(name);const subject=p.status==='IDEAS_READY'?'Ideas ready for selection':p.status==='VIDEO_READY'?'Final cut ready for review':'Production package ready for review';
 const page=p.status==='IDEAS_READY'?'discovery':'approval';const url=(process.env.APP_URL||'http://localhost:3000')+'/'+page+'?id='+job.project;
 await mailer.createTransport(process.env.SMTP_URL).sendMail({from:process.env.MAIL_FROM,to:recipient,subject:subject+' · '+p.topic,text:p.topic+'\n\n'+subject+'.\n\nOpen the workspace to review:\n'+url});await tx(db=>log(db,job.workspace,job.project,'worker','Email notification delivered',subject));
 }catch(e){await tx(db=>log(db,job.workspace,job.project,'worker','Email delivery failed',String(e.code||'Check SMTP settings')));}
}
