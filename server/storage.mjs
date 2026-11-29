import {mkdir,writeFile,readFile,unlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {id,now,home,problem,tx} from './db.mjs';
const root=resolve(home,'assets');await mkdir(root,{recursive:true});
async function s3(){const pkg='@aws-sdk/client-s3';const m=await import(pkg);return [new m.S3Client({region:process.env.AWS_REGION||'us-east-1',endpoint:process.env.S3_ENDPOINT||undefined,forcePathStyle:Boolean(process.env.S3_ENDPOINT)}),m];}
export async function put(project,kind,mime,bytes,name,meta={}){
 if(!Buffer.isBuffer(bytes)||!bytes.length)problem('Empty asset');
 const key=id();const bucket=process.env.S3_BUCKET;
 if(bucket){const [client,m]=await s3();await client.send(new m.PutObjectCommand({Bucket:bucket,Key:key,Body:bytes,ContentType:mime}));}
 else await writeFile(join(root,key),bytes,{flag:'wx'});
 try{await tx(db=>db.insert('MediaAsset',{id:key,project,kind,mime,name,bytes:bytes.length,data:meta,created:now()}));}catch(e){if(!bucket)await unlink(join(root,key)).catch(()=>{});throw e;}return key;
}
export async function bytes(key){if(!/^[a-f0-9-]{36}$/i.test(key))problem('Invalid asset identifier');if(process.env.S3_BUCKET){const [client,m]=await s3();const r=await client.send(new m.GetObjectCommand({Bucket:process.env.S3_BUCKET,Key:key}));return Buffer.from(await r.Body.transformToByteArray());}return readFile(join(root,key));}
export function imageType(b){if(b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))return 'image/png';if(b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';problem('Choose a PNG or JPEG image.');}
