import {Activity,Radio,Video,Compass,LibraryBig,Lightbulb,FileText,LayoutTemplate,Image,Tags,Clapperboard,Mic,Film,Subtitles,ShieldCheck,ClipboardCheck,FolderOpen,Send,CalendarDays,Workflow,ChartColumn,Unplug,Settings} from 'lucide-react';
export const groups=[
 {name:'Workspace',items:[['overview','Command Center',Activity],['channels','YouTube Channels',Radio],['create','Video Creation Studio',Video],['library','Content Library',FolderOpen]]},
 {name:'Development',items:[['discovery','AI Topic Discovery',Compass],['research','Research Intelligence',LibraryBig],['strategy','Content Strategy',Lightbulb],['script','Script Studio',FileText],['storyboard','Storyboard Studio',LayoutTemplate],['thumbnails','Thumbnail Studio',Image],['metadata','SEO & Metadata',Tags],['shorts','YouTube Shorts Studio',Clapperboard]]},
 {name:'Production',items:[['voiceover','Voiceover Studio',Mic],['production','Video Production Studio',Film],['subtitles','Subtitle Studio',Subtitles],['quality','Quality Control',ShieldCheck],['approval','Approval Center',ClipboardCheck]]},
 {name:'Distribution',items:[['publishing','Publishing Manager',Send],['calendar','Content Calendar',CalendarDays],['automation','Automation Center',Workflow],['analytics','Analytics',ChartColumn]]},
 {name:'System',items:[['integrations','Integrations',Unplug],['settings','Settings',Settings]]}
] as const;
export const pages=groups.flatMap(g=>Array.from(g.items as ReadonlyArray<readonly [string,string,typeof Activity]>));
