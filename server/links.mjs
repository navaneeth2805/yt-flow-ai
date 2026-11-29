import {createHmac,timingSafeEqual} from 'node:crypto';
import {seal,open} from './security.mjs';
import {problem} from './db.mjs';
export function assetLink(key){return seal(JSON.stringify({purpose:'asset-download',key,expires:Date.now()+600000}));}
export function verifyAssetLink(t,key){try{const x=JSON.parse(open(t));if(x.purpose==='asset-download'&&x.key===key&&Number.isFinite(x.expires)&&x.expires>Date.now())return true;}catch{}problem('Download link is invalid or expired.',403);}
