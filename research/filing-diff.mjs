import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const parser=fileURLToPath(new URL('./filing-text.py',import.meta.url));
const cache=new Map();
let nextRequest=0;

async function download(url) {
  const target=new URL(url);
  if (target.protocol!=='https:' || target.hostname!=='www.sec.gov' || !target.pathname.startsWith('/Archives/edgar/data/')) throw new Error('Unsupported filing URL.');
  const saved=cache.get(url);
  if (saved && Date.now()-saved.time<3600000) return saved.paragraphs;
  const agent=process.env.SEC_USER_AGENT;
  if (!agent || !agent.includes('@')) throw new Error('SEC contact is not configured.');
  while (Date.now()<nextRequest) await delay(nextRequest-Date.now());
  nextRequest=Date.now()+1000;
  const response=await fetch(target,{headers:{'User-Agent':agent},signal:AbortSignal.timeout(30000),redirect:'error'});
  if (response.status===403 || response.status===429) nextRequest=Math.max(nextRequest,Date.now()+60000);
  if (!response.ok) throw new Error(`SEC returned HTTP ${response.status}.`);
  const chunks=[];
  let length=0;
  for await (const chunk of response.body) {
    length+=chunk.length;
    if (length>12_000_000) throw new Error('Filing exceeds the supported size.');
    chunks.push(chunk);
  }
  const paragraphs=await new Promise((resolve,reject)=>{
    const child=spawn('python3',[parser],{stdio:['pipe','pipe','pipe']});
    const out=[],err=[];
    let bytes=0;
    const timer=setTimeout(()=>child.kill(),30000);
    child.stdout.on('data',chunk=>{bytes+=chunk.length;if(bytes>20_000_000) child.kill();else out.push(chunk);});
    child.stderr.on('data',chunk=>err.push(chunk));
    child.stdin.on('error',()=>{});
    child.on('error',error=>{clearTimeout(timer);reject(error);});
    child.on('close',code=>{
      clearTimeout(timer);
      if (code!==0) return reject(new Error('Could not extract filing text.'));
      try {resolve(JSON.parse(Buffer.concat(out).toString()));} catch {reject(new Error('Could not read extracted filing text.'));}
    });
    child.stdin.end(Buffer.concat(chunks));
  });
  if (cache.size>=20) cache.delete(cache.keys().next().value);
  cache.set(url,{time:Date.now(),paragraphs});
  return paragraphs;
}

function riskSection(paragraphs) {
  const candidates=[];
  for (let i=0;i<paragraphs.length;i++) {
    if (!/^item\s*1a\s*[.\-:]?\s*risk factors\b/i.test(paragraphs[i])) continue;
    let end=i+1;
    while (end<paragraphs.length && !/^item\s*(1b|1c|2)\s*[.\-:]/i.test(paragraphs[end])) end++;
    candidates.push(paragraphs.slice(i+1,end));
  }
  return candidates.sort((a,b)=>b.join('').length-a.join('').length)[0] || null;
}

export function compareParagraphs(older,newer,{riskOnly=false}={}) {
  if (riskOnly) {
    older=riskSection(older);
    newer=riskSection(newer);
    if (!older || !newer) return {added:[],removed:[],unavailable:'Risk factor headings could not be located in both documents.'};
  }
  const valid=text=>text.length>=50 && text.length<=2000 && /[a-z]{4}/i.test(text);
  const normalize=text=>text.toLowerCase().replace(/\s+/g,' ').trim();
  const oldSet=new Set(older.map(normalize)), newSet=new Set(newer.map(normalize));
  const removed=older.filter(text=>valid(text) && !newSet.has(normalize(text)));
  const added=newer.filter(text=>valid(text) && !oldSet.has(normalize(text)));
  return {added:added.slice(0,40),removed:removed.slice(0,40),added_count:added.length,removed_count:removed.length,
    note:'Paragraph text comparison only. Changes can include reformatting; consult both original filings.'};
}

export async function compareFilings(olderUrl,newerUrl,riskOnly) {
  const older=await download(olderUrl);
  const newer=await download(newerUrl);
  return compareParagraphs(older,newer,{riskOnly});
}
