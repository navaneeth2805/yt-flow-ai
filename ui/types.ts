export type Row=Record<string,any>;
export interface Project {id:string;topic:string;status:string;version:number;channel:string;data:Row;versions:Row[];approvals:Row[];assets:Row[]}
export interface State {user:Row;channels:Row[];projects:Row[];jobs:Row[];events:Row[];schedule:Row[];automations:Row[];integrations:Row[];published:Row[];infra:Row}
export async function api<T=Row>(path:string,data?:unknown,method?:string):Promise<T>{const res=await fetch('/api/'+path,{method:method||(data===undefined?'GET':'POST'),headers:data===undefined?{}:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),cache:'no-store'});const result=await res.json().catch(()=>({error:'Studio service is unavailable.'}));if(!res.ok)throw Error(result.error||'Request failed');return result;}
export function download(name:string,text:string,type='text/plain'){const u=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);}
export const pretty=(s:string)=>s.replace(/_/g,' ').toLowerCase().replace(/(^|\s)\S/g,l=>l.toUpperCase());
export const stamp=(s:string)=>new Date(s).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
export const types=['LONG_FORM','YOUTUBE_SHORT','EDUCATIONAL','TUTORIAL','PRODUCT_REVIEW','EXPLAINER','DOCUMENTARY','STORYTELLING','NEWS_COMMENTARY','LISTICLE'];
export type Run=(work:()=>Promise<unknown>,message?:string)=>Promise<void>;
