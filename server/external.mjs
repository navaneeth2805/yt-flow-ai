import https from 'node:https';
import {lookup} from 'node:dns/promises';
import {isIP,BlockList} from 'node:net';
import {put,bytes} from './storage.mjs';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {command} from './media.mjs';
const blocked=new BlockList();
for(const [ip,bits] of [['0.0.0.0',8],['10.0.0.0',8],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.168.0.0',16],['100.64.0.0',10],['192.0.0.0',24],['192.0.2.0',24],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',3]])blocked.addSubnet(ip,bits,'ipv4');
export async function externalRender(p,d,a){
 if(!d.approvedScript)throw Error('Approve the script first');if(!process.env.RENDER_URL)throw Error('Configure RENDER_URL on the worker');
 const url=new URL(process.env.RENDER_URL);if(url.protocol!=='https:'||url.username||url.password||isIP(url.hostname)||url.port&&url.port!=='443')throw Error('Use a trusted HTTPS renderer hostname');
 const ips=await lookup(url.hostname,{all:true,family:4});if(!ips.length||ips.some(i=>blocked.check(i.address,'ipv4')))throw Error('Renderer must resolve to a public IPv4 address');
 const scenes=[];for(const s of d.storyboard){const audio=d.media.audio?.[s.scene_number],image=d.media.visuals?.[s.scene_number];if(!audio||!image)throw Error('Missing scene audio or image');scenes.push({...s,audio_base64:(await bytes(audio)).toString('base64'),image_base64:(await bytes(image)).toString('base64')});}
 const body=JSON.stringify({aspect:a.aspect||'16:9',scenes,srt:d.media.aligned?.srt||d.subtitles.srt});const result=await new Promise((ok,fail)=>{const req=https.request(url,{method:'POST',family:4,autoSelectFamily:false,lookup:(h,opts,cb)=>cb(null,ips[0].address,4),headers:{'content-type':'application/json',authorization:'Bearer '+(process.env.RENDER_TOKEN||'')}},res=>{if(res.statusCode!==200){res.resume();return fail(Error('Renderer returned HTTP '+res.statusCode));}let size=0;const buffers=[];res.on('data',b=>{size+=b.length;if(size>256*1024*1024){req.destroy(Error('Render exceeds 256 MB'));return;}buffers.push(b);});res.on('error',fail);res.on('end',()=>ok(Buffer.concat(buffers)));});req.setTimeout(900000,()=>req.destroy(Error('Render timed out')));req.on('error',fail);req.end(body);});
 const dir=await mkdtemp(join(tmpdir(),'yt-verify-'));try{await writeFile(join(dir,'final.mp4'),result);const info=JSON.parse(await command(process.env.FFPROBE_PATH||'ffprobe',['-v','error','-show_streams','-show_format','-of','json','final.mp4'],dir));if(!info.format.format_name.includes('mp4')||!info.streams.some(s=>s.codec_type==='video')||!info.streams.some(s=>s.codec_type==='audio'))throw Error('Renderer returned invalid media');}finally{await rm(dir,{recursive:true,force:true});}
 return {...d.media,video:await put(p.id,'video','video/mp4',result,'final.mp4',{engine:'external'})};
}
