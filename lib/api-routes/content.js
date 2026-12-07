import { readFile } from 'node:fs/promises';
import path from 'node:path';

const ORIGIN = 'https://urbanatv.vercel.app';
const HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Accept, Content-Type',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'public, s-maxage=180, stale-while-revalidate=900',
  'X-Content-Type-Options': 'nosniff',
};
const reply = (res, status, data, type) => {
  Object.entries(HEADERS).forEach(([k,v]) => res.setHeader(k,v));
  res.setHeader('Content-Type', type || 'application/json; charset=utf-8');
  return res.status(status).send(data);
};
const clean = (v,n=2000) => String(v ?? '').trim().slice(0,n);
const safeDate = v => { const d=v?new Date(v):null; return d && Number.isFinite(d.getTime()) ? d.toISOString() : null; };
const escapeXml = v => clean(v,12000).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
async function readJson(file,fallback) {
  try { return JSON.parse(await readFile(path.join(process.cwd(),file),'utf8')); } catch { return fallback; }
}
async function loadArticles() {
  const data=await readJson('data/articles.json',{articles:[]});
  return (Array.isArray(data.articles)?data.articles:[])
    .filter(a=>a && /^[a-z0-9-]{1,140}$/.test(String(a.slug||'')) && a.slug!=='evento-1-de-noviembre-de-2026-mv22sqzz')
    .map(a=>({id:clean(a.id,80),slug:clean(a.slug,140),title:clean(a.title,240),description:clean(a.description,1200),image_url:clean(a.image_url,2000)||null,type:clean(a.article_type||'articulo',40),author:clean(a.author||'Comunidad',120),source:clean(a.source,160)||null,source_url:clean(a.source_url,2000)||null,published_at:safeDate(a.display_date||a.created_at),url:ORIGIN+'/noticias/'+encodeURIComponent(a.slug),content:clean(a.content,30000)}))
    .filter(a=>a.title);
}
async function loadVideos() {
  const data=await readJson('data/videos.json',{videos:[]});
  return (Array.isArray(data.videos)?data.videos:[])
    .filter(v=>/^[\w-]{11}$/.test(String(v.id||'')))
    .map(v=>({id:String(v.id),title:clean(v.title,240),artist:clean(v.artist,160),category:clean(v.category||'Audiovisual',100),description:clean(v.description,1200),start:Math.max(0,Number(v.start)||0),url:'https://www.youtube.com/watch?v='+encodeURIComponent(v.id),embed_url:'https://www.youtube-nocookie.com/embed/'+encodeURIComponent(v.id),thumbnail:'https://img.youtube.com/vi/'+encodeURIComponent(v.id)+'/hqdefault.jpg',platform:'YouTube',type:'video',source:'UrbanaTV'}))
    .filter(v=>v.title);
}
async function loadMusic() {
  try {
    const r=await fetch(ORIGIN+'/api/tracks?catalog=1&limit=200&sort=newest',{headers:{Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(9000)});
    if(!r.ok) throw new Error('music_feed_unavailable');
    const data=await r.json();
    return (Array.isArray(data.tracks)?data.tracks:[]).map(t=>({id:clean(t.id,100),title:clean(t.title,180),artist:clean(t.artist,160),description:clean(t.description,1200),audio_url:clean(t.stream_url||t.file,2000),cover_url:clean(t.cover_url||t.cover,2000)||null,updated_at:safeDate(t.updated_at),type:'music',source:'UrbanaTV'})).filter(t=>t.title && /^https:\/\//i.test(t.audio_url));
  } catch { return []; }
}
function makeRss(items) {
  const entries=items.map(item=>{
    const link=item.url||item.audio_url||ORIGIN;
    const description=item.description||item.title;
    return '<item><title>'+escapeXml(item.title)+'</title><link>'+escapeXml(link)+'</link><guid isPermaLink="false">'+escapeXml(item.type+':'+item.id)+'</guid><description>'+escapeXml(description)+'</description><category>'+escapeXml(item.type)+'</category>'+(item.published_at?'<pubDate>'+new Date(item.published_at).toUTCString()+'</pubDate>':'')+'</item>';
  }).join('\n');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>UrbanaTV · Contenido</title><link>'+ORIGIN+'</link><description>Videos, música, noticias y eventos de UrbanaTV.</description><language>es-MX</language><lastBuildDate>'+new Date().toUTCString()+'</lastBuildDate><generator>UrbanaTV Content API</generator>'+entries+'</channel></rss>';
}
export default async function handler(req,res) {
  if(req.method==='OPTIONS'){Object.entries(HEADERS).forEach(([k,v])=>res.setHeader(k,v));return res.status(204).end();}
  if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD, OPTIONS');return reply(res,405,{ok:false,error:'method_not_allowed'});}
  try {
    const format=clean(req.query?.format||'json',10).toLowerCase();
    const type=clean(req.query?.type||'all',20).toLowerCase();
    if(!['json','rss','xml'].includes(format)) return reply(res,400,{ok:false,error:'unsupported_format'});
    if(!['all','videos','articles','music','events'].includes(type)) return reply(res,400,{ok:false,error:'unsupported_type',supported:['all','videos','articles','music','events']});
    const [videoItems,articleItems,musicItems]=await Promise.all([loadVideos(),loadArticles(),loadMusic()]);
    const eventItems=articleItems.filter(a=>a.type==='evento');
    let items=type==='videos'?videoItems:type==='articles'?articleItems:type==='music'?musicItems:type==='events'?eventItems:[...videoItems,...articleItems,...musicItems];
    const q=clean(req.query?.q,100).toLocaleLowerCase('es-MX');
    if(q) items=items.filter(i=>[i.title,i.description,i.artist,i.category].join(' ').toLocaleLowerCase('es-MX').includes(q));
    const n=Number.parseInt(String(req.query?.limit||'100'),10),limit=Number.isFinite(n)?Math.min(Math.max(n,1),200):100;
    const o=Number.parseInt(String(req.query?.offset||'0'),10),offset=Number.isFinite(o)?Math.max(o,0):0;
    const total=items.length;
    items=items.slice(offset,offset+limit);
    if(format!=='json') return reply(res,200,makeRss(items),'application/rss+xml; charset=utf-8');
    if(req.method==='HEAD') return reply(res,200,'');
    const payload={ok:true,version:'1.0',source:'UrbanaTV',source_url:ORIGIN,generated_at:new Date().toISOString(),type,total,limit,offset,has_more:offset+items.length<total,feeds:{all:ORIGIN+'/api/content?format=json',videos:ORIGIN+'/api/content?type=videos',articles:ORIGIN+'/api/content?type=articles',music:ORIGIN+'/api/content?type=music',events:ORIGIN+'/api/content?type=events',rss:ORIGIN+'/api/content?format=rss'},items};
    if(type==='all') payload.counts={videos:videoItems.length,articles:articleItems.length,events:eventItems.length,music:musicItems.length};
    return reply(res,200,payload);
  } catch(e) {
    console.error('[api/content]',e?.message||e);
    return reply(res,503,{ok:false,error:'content_feed_temporarily_unavailable'});
  }
}