/**
 * HouseChaser Scout Engine v1
 * Cloudflare Worker + KV. Reads only feeds explicitly configured in SCOUT_FEEDS.
 * Every result is a research candidate, never a verified foreclosure or deal.
 */
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Scout-Token",
};
const json = (data, status=200) => new Response(JSON.stringify(data,null,2), {
  status, headers: { ...CORS, "Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store" }
});
const decode = s => String(s||"").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1")
  .replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").replace(/&lt;/g,"<")
  .replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'")
  .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/\s+/g," ").trim();
const tag = (s, name) => {
  const re = new RegExp("<(?:[\\w.-]+:)?"+name+"\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?"+name+"\\s*>","i");
  const m=String(s||"").match(re); return m ? decode(m[1]) : "";
};
function entries(xml) {
  const blocks = [...String(xml).matchAll(/<(item|entry)\b[^>]*>[\s\S]*?<\/\1>/gi)].map(x=>x[0]);
  return blocks.map(b=>{
    const linkTag=b.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?\s*>/i);
    const link=tag(b,"link") || (linkTag?linkTag[1]:"");
    return {title:tag(b,"title"), description:tag(b,"description")||tag(b,"summary")||tag(b,"content"), link, date:tag(b,"pubDate")||tag(b,"published")||tag(b,"updated"), guid:tag(b,"guid")||tag(b,"id")||link};
  }).filter(x=>x.title && x.link);
}
const norm = s => String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"");
async function digest(s) {
  const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
function candidate(entry, feed) {
  const text=(entry.title+" "+entry.description).replace(/\s+/g," ").trim();
  const distress=[ "foreclosure","trustee sale","sheriff sale","auction","bank owned","reo","tax sale","tax foreclosure","pre-foreclosure","pre foreclosure","short sale","estate sale","vacant","abandoned","code violation" ];
  const evidence=distress.filter(k=>text.toLowerCase().includes(k));
  const priceMatch=text.match(/\$\s?([\d,]{4,})/);
  const addressMatch=text.match(/\b\d{1,6}\s+[A-Z0-9.'# -]{3,55}\b(?:Street|St|Road|Rd|Avenue|Ave|Drive|Dr|Lane|Ln|Court|Ct|Way|Circle|Cir|Highway|Hwy|Boulevard|Blvd)\b/i);
  const cityState=(text.match(/\b([A-Z][A-Za-z .'-]{2,30}),\s*(TN|Tennessee)\b/)||[])[0]||feed.location||"Tennessee";
  const address=addressMatch?addressMatch[0].trim():entry.title.trim();
  const notes=[entry.description, evidence.length?"Matched terms: "+evidence.join(", "):"No explicit distress term detected in feed text. Verify relevance.", "Feed source: "+feed.name, "Feed entry date: "+(entry.date||"not supplied")].filter(Boolean).join("\n");
  return { id:"scout_"+norm(entry.guid||entry.link).slice(0,80), address, location:cityState, price:priceMatch?Number(priceMatch[1].replace(/,/g,"")):null, type:"", sourceUrl:entry.link, sourceDate:entry.date||new Date().toISOString(), distressSignal:evidence.length?("Feed text mentions: "+evidence.join(", ")):"Unclassified feed candidate; manual review required", evidence:evidence.join(", "), score:evidence.length?Math.min(65,25+evidence.length*10):15, priority:false, notes, statusNote:"UNVERIFIED CANDIDATE. Confirm current status, address, terms, ownership, title and property facts independently.", feedName:feed.name, fetchedAt:new Date().toISOString() };
}
async function runScout(env) {
  if(!env.SCOUT_KV) throw new Error("Missing SCOUT_KV binding. Create a KV namespace and bind it as SCOUT_KV.");
  let feeds=[]; try{feeds=JSON.parse(env.SCOUT_FEEDS||"[]")}catch{throw new Error("SCOUT_FEEDS must be valid JSON.")}
  if(!Array.isArray(feeds)||!feeds.length) return {ok:true, scanned:0, added:0, feeds:0, message:"No feeds configured. Set SCOUT_FEEDS to a JSON array of public RSS/Atom feed URLs."};
  let scanned=0,added=0,errors=[];
  for(const feed of feeds.slice(0,30)) {
    if(!feed || !/^https:\/\//i.test(feed.url||"")) {errors.push("Skipped feed with missing HTTPS URL.");continue;}
    try {
      const res=await fetch(feed.url,{headers:{"User-Agent":"HouseChaserScout/1.0 (+public-feed-reader)","Accept":"application/atom+xml, application/rss+xml, application/xml, text/xml, */*"},cf:{cacheTtl:300}});
      if(!res.ok) throw new Error("HTTP "+res.status);
      const xml=await res.text(); const items=entries(xml).slice(0,100); scanned+=items.length;
      for(const item of items) {
        const id=await digest((feed.url+"|"+(item.guid||item.link)).toLowerCase());
        if(await env.SCOUT_KV.get("lead:"+id)) continue;
        const row=candidate(item,{name:feed.name||new URL(feed.url).hostname,location:feed.location||"Tennessee"});
        row.id="scout_"+id.slice(0,24);
        await env.SCOUT_KV.put("lead:"+id,JSON.stringify(row),{expirationTtl:60*60*24*180});
        added++;
      }
    } catch(e) { errors.push((feed.name||feed.url)+": "+e.message); }
  }
  await env.SCOUT_KV.put("last_run",JSON.stringify({at:new Date().toISOString(),scanned,added,feeds:feeds.length,errors}));
  return {ok:true,scanned,added,feeds:feeds.length,errors};
}
async function handle(request,env) {
  if(request.method==="OPTIONS") return new Response(null,{status:204,headers:CORS});
  const url=new URL(request.url), path=url.pathname;
  if(path==="/health") return json({ok:true,service:"HouseChaser Scout Engine",version:"1.0.0",kv:!!env.SCOUT_KV,feedsConfigured:!!(env.SCOUT_FEEDS&&env.SCOUT_FEEDS!=="[]")});
  if(!path.startsWith("/api/scout/") && !path.startsWith("/api/ops/")) return json({error:"Not found"},404);
  if(!env.SCOUT_API_TOKEN) return json({error:"SCOUT_API_TOKEN secret is not configured"},503);
  const token=request.headers.get("X-Scout-Token")||request.headers.get("Authorization")?.replace(/^Bearer\s+/i,"");
  if(token!==env.SCOUT_API_TOKEN) return json({error:"Unauthorized"},401);

  // Shared Operations Manager state, persisted in the existing Scout KV namespace.
  if(path==="/api/ops/state" && request.method==="GET") {
    if(!env.SCOUT_KV) return json({error:"SCOUT_KV binding is missing"},503);
    const state=await env.SCOUT_KV.get("ops:state","json");
    return json({ok:true,state:state||null,updatedAt:state?.updatedAt||null});
  }
  if(path==="/api/ops/state" && request.method==="PUT") {
    if(!env.SCOUT_KV) return json({error:"SCOUT_KV binding is missing"},503);
    let body; try{body=await request.json()}catch{return json({error:"Request body must be valid JSON"},400)}
    if(!body||!Array.isArray(body.tasks)||!Array.isArray(body.stages)||!Array.isArray(body.audit)) return json({error:"State must contain tasks, stages and audit arrays"},400);
    if(body.tasks.length>2000||body.stages.length>30||body.audit.length>500) return json({error:"Operations state exceeds allowed record limits"},413);
    const state={tasks:body.tasks,stages:body.stages,audit:body.audit.slice(0,500),updatedAt:new Date().toISOString(),updatedBy:"operations-dashboard"};
    const serialized=JSON.stringify(state);
    if(serialized.length>900000) return json({error:"Operations state is too large for one KV record"},413);
    await env.SCOUT_KV.put("ops:state",serialized);
    return json({ok:true,saved:true,updatedAt:state.updatedAt,taskCount:state.tasks.length});
  }
  if(path==="/api/ops/report" && request.method==="POST") {
    if(!env.SCOUT_KV) return json({error:"SCOUT_KV binding is missing"},503);
    let report; try{report=await request.json()}catch{return json({error:"Request body must be valid JSON"},400)}
    if(!report||typeof report.taskId!=="string"||!report.taskId) return json({error:"taskId is required"},400);
    const allowed=["Queued","In progress","Blocked","Awaiting Curtis","Completed"];
    if(!allowed.includes(report.status)) return json({error:"Unsupported task status"},400);
    if(report.status==="Completed"&&!String(report.evidence||"").trim()) return json({error:"Completion evidence is required"},400);
    const state=await env.SCOUT_KV.get("ops:state","json");
    if(!state||!Array.isArray(state.tasks)) return json({error:"Operations state has not been initialized"},404);
    const task=state.tasks.find(t=>t.id===report.taskId);
    if(!task) return json({error:"Task not found"},404);
    task.status=report.status;
    if(report.blocker!==undefined) task.blocker=String(report.blocker).slice(0,2000);
    if(report.evidence!==undefined) task.evidence=String(report.evidence).slice(0,4000);
    if(report.agent) task.reportedBy=String(report.agent).slice(0,120);
    task.reportedAt=new Date().toISOString();
    if(report.status==="Blocked"&&!task.blocker) task.blocker="Agent reported a blocker without details.";
    if(report.status==="Awaiting Curtis") task.priority="Critical";
    state.audit=Array.isArray(state.audit)?state.audit:[];
    state.audit.unshift({at:task.reportedAt,message:"Agent report: "+task.title+" → "+report.status+(task.blocker?" · "+task.blocker:"")});
    state.audit=state.audit.slice(0,500);
    state.updatedAt=task.reportedAt;
    await env.SCOUT_KV.put("ops:state",JSON.stringify(state));
    return json({ok:true,task,updatedAt:state.updatedAt});
  }
  if(path==="/api/scout/run" && request.method==="POST") {
    try { return json(await runScout(env)); } catch(e) { return json({ok:false,error:e.message},500); }
  }
  if(path==="/api/scout/leads" && request.method==="GET") {
    if(!env.SCOUT_KV) return json({error:"SCOUT_KV binding is missing"},503);
    const listed=await env.SCOUT_KV.list({prefix:"lead:",limit:1000});
    const rows=await Promise.all(listed.keys.map(k=>env.SCOUT_KV.get(k.name,"json")));
    rows.sort((a,b)=>String(b?.fetchedAt||"").localeCompare(String(a?.fetchedAt||"")));
    return json({ok:true,count:rows.filter(Boolean).length,leads:rows.filter(Boolean),lastRun:await env.SCOUT_KV.get("last_run","json")});
  }
  return json({error:"Not found"},404);
}
export default {
  fetch:handle,
  async scheduled(event,env,ctx) { ctx.waitUntil(runScout(env)); }
};
