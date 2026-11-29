import Studio from '../../ui/Studio';
export default async function Page({params}:{params:Promise<{page?:string[]}>}) {const {page}=await params;return <Studio page={page?.[0]||'overview'}/>;}
