import {tx,unpack,problem} from './db.mjs';
import {open} from './security.mjs';
export const catalog={
 anthropic:['Anthropic Claude','ANTHROPIC_API_KEY'],openai:['OpenAI','OPENAI_API_KEY'],gemini:['Google Gemini','GEMINI_API_KEY'],brave:['Brave Search','BRAVE_API_KEY'],youtube:['YouTube Data','YOUTUBE_API_KEY'],elevenlabs:['ElevenLabs','ELEVENLABS_API_KEY']
};
export async function credential(w,provider,optional=false){
 const item=await tx(db=>db.one('SELECT "secret" FROM "Integration" WHERE "workspace"=? AND "provider"=?',w,provider));
 const val=item?open(item.secret):process.env[catalog[provider]?.[1]];
 if(!val&&!optional)problem('Configure '+(catalog[provider]?.[0]||provider)+' in Integrations.',422);return val;
}
export async function checked(url,init={},timeout=180000){
 const res=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(timeout)});
 if(!res.ok){let reason='';try{const j=await res.json(); reason=String(j?.error?.status||j?.error?.type||j?.error?.code||'').replace(/[^\w-]/g,'').slice(0,80);}catch{}throw new Error(new URL(url).hostname+' returned HTTP '+res.status+' '+reason);}
 return res;
}
const json=(body,headers={})=>({method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)});
export async function generate(w,ctx,prompt,fetcher=checked){
 const provider=ctx.config.provider||process.env.AI_PROVIDER||'anthropic';
 const key=await credential(w,provider);
 let result;
 if(provider==='anthropic'){
 const res=await fetcher('https://api.anthropic.com/v1/messages',json({model:process.env.ANTHROPIC_MODEL||'claude-sonnet-4-5',max_tokens:16000,system:ctx.system_prompt,messages:[{role:'user',content:prompt}]},{'x-api-key':key,'anthropic-version':'2023-06-01'}));result=(await res.json()).content.map(b=>b.text||'').join('');
 }else if(provider==='openai'){
 const res=await fetcher('https://api.openai.com/v1/chat/completions',json({model:process.env.OPENAI_MODEL||'gpt-4.1',messages:[{role:'system',content:ctx.system_prompt},{role:'user',content:prompt}]},{authorization:'Bearer '+key}));result=(await res.json()).choices[0].message.content;
 }else if(provider==='gemini'){
 const res=await fetcher('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(process.env.GEMINI_MODEL||'gemini-2.5-flash')+':generateContent',json({systemInstruction:{parts:[{text:ctx.system_prompt}]},contents:[{role:'user',parts:[{text:prompt}]}]},{'x-goog-api-key':key}));result=(await res.json()).candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('');
 }else problem('Unsupported AI provider');
 if(!result)throw Error('The model returned no text');return result;
}
export async function search(w,queries){
 const key=await credential(w,'brave'); const results=[];
 for(const q of queries){
 const p=new URLSearchParams({q:q.query,country:q.country_code,search_lang:q.search_lang,count:'8',safesearch:'moderate'});if(q.freshness)p.set('freshness',q.freshness);
 results.push(await (await checked('https://api.search.brave.com/res/v1/web/search?'+p,{headers:{'X-Subscription-Token':key,Accept:'application/json'}})).json());
 }return results;
}
export async function testProvider(w,p){
 const key=await credential(w,p);
 const urls={brave:'https://api.search.brave.com/res/v1/web/search?q=youtube&count=1',anthropic:'https://api.anthropic.com/v1/models?limit=1',openai:'https://api.openai.com/v1/models',gemini:'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1',youtube:'https://www.googleapis.com/youtube/v3/videos?part=id&chart=mostPopular&maxResults=1',elevenlabs:'https://api.elevenlabs.io/v1/voices'};
 const headers={brave:{'X-Subscription-Token':key},anthropic:{'x-api-key':key,'anthropic-version':'2023-06-01'},openai:{authorization:'Bearer '+key},gemini:{'x-goog-api-key':key},youtube:{'X-Goog-Api-Key':key},elevenlabs:{'xi-api-key':key}};
 await checked(urls[p],{headers:headers[p]},20000);
}
export {json};
