import {mkdtemp,writeFile,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {problem} from './db.mjs';
import {credential,checked,json} from './providers.mjs';
import * as storage from './storage.mjs';
export function command(bin,args,cwd){return new Promise((ok,fail)=>{
 const child=spawn(bin,args,{cwd,windowsHide:true,stdio:['ignore','pipe','pipe']});let out='',err='';const timer=setTimeout(()=>child.kill(),30*60000);
 child.stdout.on('data',s=>out=(out+s).slice(-12000));child.stderr.on('data',s=>err=(err+s).slice(-12000));
 child.on('error',e=>{clearTimeout(timer);fail(Error('Cannot run '+bin+'. Install FFmpeg and ffprobe or configure their paths.'));});child.on('close',code=>{clearTimeout(timer);code===0?ok(out):fail(Error(bin+' failed: '+err.slice(-650)));});
});}
export async function image(w,p,prompt,editId){
 const key=await credential(w,'openai');let init;
 if(editId){const form=new FormData();const b=await storage.bytes(editId);const mime=storage.imageType(b);form.set('image',new Blob([b],{type:mime}),mime==='image/png'?'source.png':'source.jpg');form.set('prompt',prompt);form.set('model',process.env.IMAGE_MODEL||'gpt-image-1');form.set('size','1536x1024');init={method:'POST',headers:{authorization:'Bearer '+key},body:form};}
 else init=json({model:process.env.IMAGE_MODEL||'gpt-image-1',prompt,size:'1536x1024',n:1},{authorization:'Bearer '+key});
 const r=await (await checked('https://api.openai.com/v1/images/'+(editId?'edits':'generations'),init)).json();
 if(!r.data?.[0]?.b64_json)throw Error('Image provider returned no image');const b=Buffer.from(r.data[0].b64_json,'base64');return storage.put(p,'image',storage.imageType(b),b,'image.png',{origin:'OpenAI'});
}
async function speech(w,text,args){
 const provider=args.tts||'openai';const key=await credential(w,provider);
 const res=provider==='elevenlabs'?await checked('https://api.elevenlabs.io/v1/text-to-speech/'+encodeURIComponent(args.voice||'JBFqnCBsd6RMkjVDRZzb'),json({text,model_id:'eleven_multilingual_v2',voice_settings:{speed:Math.max(0.7,Math.min(1.2,Number(args.speed||1)))}},{'xi-api-key':key,accept:'audio/mpeg'})):await checked('https://api.openai.com/v1/audio/speech',json({model:process.env.TTS_MODEL||'gpt-4o-mini-tts',input:text,voice:args.voice||'alloy',speed:Number(args.speed||1),instructions:args.instructions||undefined,response_format:'mp3'},{authorization:'Bearer '+key}));
 return Buffer.from(await res.arrayBuffer());
}
export async function narrate(w,p,ctx,args,progress){
 const media={...ctx.media,audio:{...ctx.media?.audio}};const scenes=ctx.script.scenes.filter(s=>!args.scene||s.scene_number===args.scene);
 if(!scenes.length)problem('Select a valid scene.');
 for(const s of scenes){await progress('Voiceover · scene '+s.scene_number);const b=await speech(w,s.narration,args);media.audio[s.scene_number]=await storage.put(p,'voiceover','audio/mpeg',b,'scene-'+s.scene_number+'.mp3',{scene:s.scene_number});}
 delete media.video;delete media.aligned;delete media.fullAudio;
 if(ctx.script.scenes.every(s=>media.audio[s.scene_number])){const dir=await mkdtemp(join(tmpdir(),'yt-narration-'));try{const list=[];for(const s of ctx.script.scenes){const file='s'+s.scene_number+'.mp3';await writeFile(join(dir,file),await storage.bytes(media.audio[s.scene_number]));list.push("file '"+file+"'");}await writeFile(join(dir,'audio.txt'),list.join('\n'));await command(process.env.FFMPEG_PATH||'ffmpeg',['-y','-f','concat','-safe','1','-i','audio.txt','-c:a','libmp3lame','-ar','44100','narration.mp3'],dir);media.fullAudio=await storage.put(p,'voiceover','audio/mpeg',await readFile(join(dir,'narration.mp3')),'narration.mp3',{scope:'full'});}catch(e){media.fullAudioNotice='Scene audio is available. Full-track assembly: '+e.message;}finally{await rm(dir,{recursive:true,force:true});}}
 return media;
}
const timecode=(n)=>new Date(Math.round(n*1000)).toISOString().slice(11,23);
export async function render(w,p,ctx,args,progress){
 if(!ctx.approvedScript)problem('Approve the script before rendering.');
 const dir=await mkdtemp(join(tmpdir(),'yt-flow-'));const ff=process.env.FFMPEG_PATH||'ffmpeg',probe=process.env.FFPROBE_PATH||'ffprobe';
 const [width,height]=({'16:9':[1280,720],'9:16':[720,1280],'1:1':[960,960]})[args.aspect||'16:9'];
 const segments=[],cues=[];let offset=0;
 try{
 for(const s of ctx.script.scenes){
 const i=s.scene_number,a=ctx.media?.audio?.[i],v=ctx.media?.visuals?.[i];if(!a||!v)problem('Scene '+i+' needs both an image and voiceover.');
 await progress('Rendering scene '+i+' of '+ctx.script.scenes.length);
 await writeFile(join(dir,'voice.mp3'),await storage.bytes(a));await writeFile(join(dir,'image'),await storage.bytes(v));
 const dur=Number(await command(probe,['-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1','voice.mp3'],dir));if(!(dur>0))throw Error('Invalid voiceover duration');
 cues.push({start:offset,end:offset+dur,text:s.narration});offset+=dur;
 const fade=ctx.storyboard?.[i-1]?.transition==='FADE'?',fade=t=in:st=0:d=0.3':'';
 const filter='scale='+width+':'+height+':force_original_aspect_ratio=decrease,pad='+width+':'+height+':(ow-iw)/2:(oh-ih)/2,setsar=1'+fade;
 const file='scene-'+i+'.mp4';await command(ff,['-y','-loop','1','-framerate','25','-i','image','-i','voice.mp3','-vf',filter,'-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-c:a','aac','-ar','48000','-ac','2','-t',dur.toFixed(3),file],dir);segments.push("file '"+file+"'");
 }
 const makeSrt=cs=>cs.map((c,i)=>(i+1)+'\n'+timecode(c.start).replace('.',',')+' --> '+timecode(c.end).replace('.',',')+'\n'+c.text).join('\n\n')+'\n';
 const srt=ctx.media?.aligned?.srt||makeSrt(cues);
 await writeFile(join(dir,'captions.srt'),srt);await writeFile(join(dir,'segments.txt'),segments.join('\n'));await progress('Muxing MP4 and captions');
 const params=['-y','-f','concat','-safe','1','-i','segments.txt','-i','captions.srt'];if(ctx.media.music){await writeFile(join(dir,'music'),await storage.bytes(ctx.media.music));params.push('-stream_loop','-1','-i','music','-filter_complex','[2:a]volume=0.12[bg];[0:a][bg]amix=inputs=2:duration=first[a]','-map','0:v','-map','[a]','-map','1:s','-c:a','aac');}else params.push('-map','0:v','-map','0:a','-map','1:s','-c:a','copy');
 await command(ff,[...params,'-c:v','copy','-c:s','mov_text','-movflags','+faststart','output.mp4'],dir);
 const info=JSON.parse(await command(probe,['-v','error','-show_streams','-show_format','-of','json','output.mp4'],dir));if(!info.streams.some(s=>s.codec_type==='video')||!info.streams.some(s=>s.codec_type==='audio')||!Number(info.format.duration))throw Error('Rendered file failed validation');
 return {...ctx.media,video:await storage.put(p,'video','video/mp4',await readFile(join(dir,'output.mp4')),'final.mp4',{duration:info.format.duration,width,height})};
 }finally{await rm(dir,{recursive:true,force:true});}
}
export async function align(w,ctx,progress){
 const key=await credential(w,'openai');const segments=[];let offset=0;const chapters=[];let previous='';
 for(const scene of ctx.script.scenes){const ref=ctx.media?.audio?.[scene.scene_number];if(!ref)problem('Generate voiceover for every scene first.');
 await progress('Aligning scene '+scene.scene_number);const f=new FormData();f.set('model','whisper-1');f.set('response_format','verbose_json');f.set('file',new Blob([await storage.bytes(ref)],{type:'audio/mpeg'}),'scene.mp3');
 const r=await (await checked('https://api.openai.com/v1/audio/transcriptions',{method:'POST',headers:{authorization:'Bearer '+key},body:f})).json();if(!r.segments?.length||!(r.duration>0))throw Error('Transcription has no aligned segments');
 if(scene.section!==previous){chapters.push({section:scene.section,start:timecode(offset)});previous=scene.section;}
 for(const s of r.segments)segments.push({start:timecode(offset+s.start),end:timecode(offset+s.end),text:s.text.trim()});offset+=r.duration;}
 return {timing_source:'AUDIO_ALIGNED',srt:segments.map((s,i)=>(i+1)+'\n'+s.start.replace('.',',')+' --> '+s.end.replace('.',',')+'\n'+s.text).join('\n\n'),vtt:'WEBVTT\n\n'+segments.map(s=>s.start+' --> '+s.end+'\n'+s.text).join('\n\n'),transcript:segments.map(s=>s.text).join('\n'),chapters,cue_count:segments.length};
}
