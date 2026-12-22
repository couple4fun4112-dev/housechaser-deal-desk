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

function validCalendarDate(v) {
  const n=Date.parse(v+"T00:00:00Z");
  return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===v;
}
function agentText(response) {
  for (const item of (response.output||[])) {
    if(item.type==="message" && Array.isArray(item.content)) {
      const part=item.content.find(x=>x.type==="output_text"&&x.text);
      if(part) return part.text;
    }
  }
  return "";
}
async function runOpsAgentTask(env,state,task) {
  if(!env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY secret is missing. Add it in Cloudflare Worker settings.");
  const deal=(state.deals||[]).find(d=>d.id===task.dealId);
  if(!deal) throw new Error("Linked deal record is missing.");
  const step=task.agentStep||"qualification";
  const role={
    qualification:"You are HouseChaser's property qualification analyst. Verify the supplied candidate using public web research where useful. Distinguish verified facts from estimates and unknowns. Do not claim ownership, vacancy, distress, seller motivation, or availability unless a source supports it.",
    underwriting:"You are HouseChaser's real-estate underwriting analyst. Research recent comparable sales and available property information using web search. State source dates and limitations. Do not invent comps, repair costs, ARV, rent, or facts. If evidence is insufficient, say UNKNOWN and request human verification. Calculate only when inputs support it.",
    matching:"You are HouseChaser's buyer matching analyst. Compare the property against the supplied buyer buyboxes. Do not invent buyers or claim proof of funds unless explicitly marked verified. Identify best match and gaps.",
    compliance:"You are HouseChaser's pre-offer compliance checklist analyst. Research the property jurisdiction and identify relevant real-estate wholesaling, licensing, disclosure, advertising, contract-assignment and consumer-protection issues. Provide cited official sources where possible. You are NOT a lawyer and cannot approve legality. Mark every unresolved legal question for qualified local counsel and block any claim of compliance approval.",
    assignment_compliance:"You are HouseChaser's assignment compliance checklist analyst. Review the supplied seller contract facts and proposed assignment structure for contract rights, assignability, disclosures, marketing/advertising restrictions, buyer disclosures, earnest money, title company acceptance and jurisdiction-specific rules. You are NOT a lawyer and cannot determine legality. Flag every item needing attorney/title confirmation.",
    disposition:"You are HouseChaser's disposition analyst. Prepare a buyer-facing assignment summary and checklist using only approved deal facts. Do not send it, market it, promise access, or represent buyer interest as verified unless explicitly documented.",
    offer:"You are HouseChaser's acquisition strategy analyst. Prepare a proposed offer and negotiation plan using the deal analysis and human-recorded offer clearance. Carry the recorded closing cost total into the calculation; if clearance is absent, flag manual review. Human review records are not a legal opinion or proof of facts. Do not contact anyone, send an offer, make a commitment, or represent that a seller has agreed."
  }[step]||"You are a careful real-estate operations analyst.";
  const registry=await env.SCOUT_KV.list({prefix:"ops:buyer:",limit:1000});
  if(registry.list_complete===false)throw new Error("Buyer registry exceeds staging capacity");
  const buyers=(await Promise.all(registry.keys.map(x=>env.SCOUT_KV.get(x.name,"json")))).filter(r=>r&&!r.revoked&&r.buyer).map(r=>r.buyer);
  const input={step,lead:deal.lead,buyers,priorAnalysis:deal.analysis||{},offerClearance:step==="offer"?state.tasks.find(t=>t.dealId===deal.id&&t.kind==="deal_approval"&&t.decision==="GO")?.offerClearance??null:undefined,instructions:"Return ONLY valid JSON with keys: summary, verified_facts, estimates, unknowns, sources, risks, arv, repair_estimate, mao, proposed_offer, acquisition_strategy, matched_buyers, assignment_fee_estimate, estimated_closing_timeline, confidence, recommendation, human_actions_required. Use null for unknown numeric values. Include URLs in sources when available. Never fabricate evidence. Clearly label estimates. No legal conclusion. Any legal/compliance question must be flagged for qualified human review."};
  const req={model:env.OPENAI_MODEL||"gpt-6-luna",store:false,max_output_tokens:1800,instructions:role,input:JSON.stringify(input)};
  if(["qualification","underwriting","compliance","assignment_compliance"].includes(step)) req.tools=[{type:"web_search"}];
  const res=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{"Authorization":"Bearer "+env.OPENAI_API_KEY,"Content-Type":"application/json"},body:JSON.stringify(req)});
  const body=await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(body.error?.message||("OpenAI API HTTP "+res.status));
  const raw=agentText(body);
  if(!raw) throw new Error("AI returned no text output.");
  let parsed; try { parsed=JSON.parse(raw.replace(/^\`\`\`json\s*/i,"").replace(/\`\`\`$/,"").trim()); } catch { parsed={summary:raw,risks:["AI output was not valid JSON; manual review required."],recommendation:"HUMAN_REVIEW",human_actions_required:["Review raw agent report and verify all claims."]}; }
  deal.analysis=deal.analysis||{}; deal.analysis[step]=parsed; deal.updatedAt=new Date().toISOString();
  task.evidence=JSON.stringify(parsed).slice(0,12000); task.status="Completed"; task.completedAt=new Date().toISOString(); task.blocker="";
  state.audit.unshift({at:task.completedAt,message:"AI "+step+" agent completed "+deal.id+"; output saved for human verification."});
  if(step==="qualification") { task.agentStep="underwriting"; task.agent="Underwriting Agent"; task.stage="5"; task.status="Queued"; task.title="Underwrite · "+deal.lead.address; task.notes="AI qualification completed. Next: research comps, ARV, repairs, MAO and confidence. All values remain estimates until verified."; }
  else if(step==="underwriting") { task.agentStep="matching"; task.agent="Buyer Matching Agent"; task.stage="6"; task.status="Queued"; task.title="Match buyers · "+deal.lead.address; task.notes="Underwriting report completed. Compare against supplied buyer buyboxes."; }
  else if(step==="matching") { task.agentStep="compliance"; task.agent="Pre-Offer Compliance Agent"; task.stage="7"; task.status="Queued"; task.title="Pre-offer compliance checklist · "+deal.lead.address; task.notes="Identify jurisdiction-specific rules and legal issues. Checklist only; no AI legal approval."; }
  else if(step==="compliance") {
    task.status="Completed";
    const approval={id:"op_approval_"+deal.id,dealId:deal.id,title:"REVIEW ONLY · "+deal.lead.address,agent:"Curtis",stage:"8",priority:"Critical",status:"Awaiting Curtis",kind:"deal_approval",createdAt:new Date().toISOString(),notes:"Review qualification, underwriting, buyer match, proposed offer, assignment fee estimate, timeline, risks and sources in the deal report. No offer is sent until you authorize it."};
    if(!state.tasks.some(t=>t.id===approval.id)) state.tasks.unshift(approval);
    deal.phase="awaiting_curtis"; deal.updatedAt=new Date().toISOString();
    state.audit.unshift({at:new Date().toISOString(),message:"Deal "+deal.id+" reached Curtis's approval desk."});
  } else if(step==="assignment_compliance") {
    task.status="Completed";
    const auth={id:"op_dispo_auth_"+deal.id,dealId:deal.id,title:"DISPOSITION RELEASE REVIEW · "+deal.lead.address,agent:"Curtis",stage:"10",priority:"Critical",status:"Awaiting Curtis",kind:"disposition_authorization",createdAt:new Date().toISOString(),notes:"Review assignment compliance checklist, contract assignability, disclosures and title-company requirements. Obtain qualified legal/title confirmation before release to buyers."};
    if(!state.tasks.some(t=>t.id===auth.id)) state.tasks.unshift(auth); deal.phase="awaiting_disposition_authorization"; deal.updatedAt=new Date().toISOString();
  } else if(step==="disposition") {
    task.status="Completed";
    const auth={id:"op_buyer_release_"+deal.id,dealId:deal.id,title:"BUYER PACKET RELEASE · "+deal.lead.address,agent:"Curtis",stage:"10",priority:"Critical",status:"Awaiting Curtis",kind:"buyer_release_authorization",createdAt:new Date().toISOString(),notes:"Buyer-facing assignment packet drafted. Confirm permitted marketing, buyer qualification, proof of funds, disclosures and title instructions before manually sending."};
    if(!state.tasks.some(t=>t.id===auth.id)) state.tasks.unshift(auth); deal.phase="buyer_packet_ready"; deal.updatedAt=new Date().toISOString();
  } else if(step==="offer") {
    task.status="Completed";
    const auth={id:"op_offer_auth_"+deal.id,dealId:deal.id,title:"OFFER AUTHORIZATION · "+deal.lead.address,agent:"Curtis",stage:"8",priority:"Critical",status:"Awaiting Curtis",kind:"offer_authorization",createdAt:new Date().toISOString(),notes:"Offer strategy drafted. Review price, terms, deadlines and negotiation limits. External sending/negotiation is not connected and requires explicit authorization and a verified communication channel."};
    if(!state.tasks.some(t=>t.id===auth.id)) state.tasks.unshift(auth);
    deal.phase="offer_authorization"; deal.updatedAt=new Date().toISOString();
  }
  state.audit=state.audit.slice(0,500);
  await env.SCOUT_KV.put("ops:state",JSON.stringify({...state,updatedAt:new Date().toISOString()}));
}
async function runOpsQueue(env) {
  if(!env.SCOUT_KV||!env.OPENAI_API_KEY) return {ok:false,skipped:true,reason:!env.SCOUT_KV?"SCOUT_KV missing":"OPENAI_API_KEY missing"};
  const cfg=await env.SCOUT_KV.get("ops:config","json")||{paused:false};
  if(cfg.paused) return {ok:true,paused:true};
  const state=await env.SCOUT_KV.get("ops:state","json");
  if(!state||!Array.isArray(state.tasks)) return {ok:true,processed:0};
  const staleBefore=Date.now()-10*60*1000; for(const pending of state.tasks.filter(t=>t.automation===true&&t.status==="In progress"&&Date.parse(t.startedAt||0)<staleBefore)){pending.status="Queued";pending.blocker="Recovered stale agent lease after worker interruption.";state.audit.unshift({at:new Date().toISOString(),message:"Recovered interrupted agent task "+pending.id+" back to queue."});}
  const task=state.tasks.find(t=>t.automation===true&&t.status==="Queued");
  if(!task) { await env.SCOUT_KV.put("ops:state",JSON.stringify({...state,updatedAt:new Date().toISOString()})); return {ok:true,processed:0}; }
  task.status="In progress"; task.startedAt=new Date().toISOString();
  await env.SCOUT_KV.put("ops:state",JSON.stringify({...state,updatedAt:new Date().toISOString()}));
  try { await runOpsAgentTask(env,state,task); return {ok:true,processed:1,taskId:task.id}; }
  catch(e) {
    task.status="Blocked"; task.blocker=String(e.message||e).slice(0,1500); task.failedAt=new Date().toISOString();
    state.audit.unshift({at:task.failedAt,message:"AI agent blocked "+task.dealId+": "+task.blocker});
    await env.SCOUT_KV.put("ops:state",JSON.stringify({...state,updatedAt:task.failedAt}));
    return {ok:false,processed:1,error:task.blocker};
  }
}

async function handle(request,env) {
  if(request.method==="OPTIONS") return new Response(null,{status:204,headers:CORS});
  const url=new URL(request.url), path=url.pathname;
  if(path==="/health") return json({ok:true,service:"HouseChaser Scout Engine",version:"1.0.0",kv:!!env.SCOUT_KV,feedsConfigured:!!(env.SCOUT_FEEDS&&env.SCOUT_FEEDS!=="[]")});
  if(!path.startsWith("/api/scout/") && !path.startsWith("/api/ops/")) return json({error:"Not found"},404);
  if(!env.SCOUT_API_TOKEN) return json({error:"SCOUT_API_TOKEN secret is not configured"},503);
  const token=request.headers.get("X-Scout-Token")||request.headers.get("Authorization")?.replace(/^Bearer\s+/i,"");
  if(token!==env.SCOUT_API_TOKEN) return json({error:"Unauthorized"},401);


  if(path==="/api/ops/automation" && request.method==="GET") {
    const cfg=await env.SCOUT_KV.get("ops:config","json")||{paused:false};
    const state=await env.SCOUT_KV.get("ops:state","json")||{tasks:[],deals:[]};
    return json({ok:true,paused:!!cfg.paused,aiConfigured:!!env.OPENAI_API_KEY,model:env.OPENAI_MODEL||"gpt-6-luna",queued:(state.tasks||[]).filter(t=>t.automation&&t.status==="Queued").length,blocked:(state.tasks||[]).filter(t=>t.automation&&t.status==="Blocked").length,awaitingCurtis:(state.tasks||[]).filter(t=>t.status==="Awaiting Curtis").length,deals:(state.deals||[]).length});
  }

  if(path==="/api/ops/buyers"&&request.method==="GET"){
    if(!env.SCOUT_KV)return json({error:"SCOUT_KV binding is missing"},503);
    const rows=await env.SCOUT_KV.list({prefix:"ops:buyer:",limit:1000});
    if(rows.list_complete===false)return json({error:"Buyer registry exceeds staging capacity"},503);
    return json({ok:true,buyers:(await Promise.all(rows.keys.map(x=>env.SCOUT_KV.get(x.name,"json")))).filter(Boolean)});
  }
  if(path==="/api/ops/buyers"&&request.method==="POST"){
    if(!env.SCOUT_KV)return json({error:"SCOUT_KV binding is missing"},503);
    let b;try{b=await request.json()}catch{return json({error:"Invalid JSON body"},400)}
    const id=b?.id;
    if(typeof id!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(id)||!["publish","revoke"].includes(b.action)||
       !Number.isSafeInteger(b.expectedVersion)||b.expectedVersion<0||b.confirmed!==true)
      return json({error:"Explicit buyer ID, action, confirmation and expected version are required"},400);
    const key="ops:buyer:"+id, prior=await env.SCOUT_KV.get(key,"json");
    if((prior?.version||0)!==b.expectedVersion)return json({error:"Buyer changed; reload and reconcile the shared version first."},409);
    if(b.action==="revoke"&&!prior)return json({error:"No shared record to revoke"},404);
    if(b.action==="publish"&&(!b.buyer||b.buyer.id!==id||JSON.stringify(b.buyer).length>12000))
      return json({error:"A small matching Buyer Vault record is required"},400);
    const fields=["id","name","buyerName","market","type","min","max","areas","strategy","buyerStatus","verified","pof","pofVerified","decisionMaker","lastVerified"];
    const buyer=b.action==="publish"?Object.fromEntries(fields.filter(k=>Object.hasOwn(b.buyer,k)).map(k=>[k,b.buyer[k]])):null;
    const row={id,version:b.expectedVersion+1,revoked:b.action==="revoke",buyer,updatedAt:new Date().toISOString()};
    await env.SCOUT_KV.put(key,JSON.stringify(row));
    return json({ok:true,row});
  }
  if(path==="/api/ops/launch" && request.method==="POST") {
    if(!env.OPENAI_API_KEY) return json({error:"AI engine is not configured. Add OPENAI_API_KEY as a Worker secret before launching."},503);
    if(!env.SCOUT_KV) return json({error:"SCOUT_KV binding is missing"},503);
    let body={}; try{body=await request.json()}catch{return json({error:"Invalid JSON body"},400)}
    let leads;
    if(Array.isArray(body.leads)){
      if(!body.leads.length) return json({error:"No leads selected"},400);
      leads=body.leads.slice(0,200);
    }else{
      const listed=await env.SCOUT_KV.list({prefix:"lead:",limit:1000});
      leads=(await Promise.all(listed.keys.map(k=>env.SCOUT_KV.get(k.name,"json")))).filter(Boolean);
    }
    const state=await env.SCOUT_KV.get("ops:state","json")||{tasks:[],stages:[],audit:[],deals:[]};
    state.tasks=Array.isArray(state.tasks)?state.tasks:[]; state.deals=Array.isArray(state.deals)?state.deals:[];
    const limit=body.limit===undefined?1:Number(body.limit);
    if(!Number.isInteger(limit)||limit<1||limit>200) return json({error:"limit must be an integer from 1 to 200"},400);
    const existing=new Set(state.deals.map(d=>d.leadId));
    let added=0;
    for(const lead of leads) {
      if(added>=limit) break;
      if(!lead||!lead.id||existing.has(lead.id)) continue;
      const id="deal_"+String(lead.id).replace(/[^a-zA-Z0-9_-]/g,"").slice(0,90);
      const deal={id,leadId:lead.id,lead,phase:"qualification_queued",analysis:{},createdAt:new Date().toISOString()};
      state.deals.push(deal);
      state.tasks.push({id:"op_auto_"+id,dealId:id,title:"Qualify lead · "+(lead.address||lead.id),agent:"Qualification Agent",agentStep:"qualification",automation:true,stage:"4",priority:"High",status:"Queued",createdAt:new Date().toISOString(),deal:lead.address||lead.id,notes:"Verify address, source, ownership indicators, distress signal and missing facts. Do not infer seller motivation."});
      existing.add(lead.id); added++;
    }
    state.audit.unshift({at:new Date().toISOString(),message:"Autopilot launched: "+added+" new leads queued for qualification. Duplicate leads skipped."});
    state.updatedAt=new Date().toISOString();
    await env.SCOUT_KV.put("ops:state",JSON.stringify(state));
    return json({ok:true,added,totalDeals:state.deals.length,queued:state.tasks.filter(t=>t.automation&&t.status==="Queued").length,message:"Queue created. The scheduled agent runner processes one task every five minutes."});
  }
  if(path==="/api/ops/decision" && request.method==="POST") {
    let body={}; try{body=await request.json()}catch{return json({error:"Invalid JSON body"},400)}
    const state=await env.SCOUT_KV.get("ops:state","json");
    if(!state||!Array.isArray(state.tasks)) return json({error:"Operations state not initialized"},404);
    const deal=(state.deals||[]).find(d=>d.id===body.dealId);
    if(!deal) return json({error:"Deal not found"},404);
    const approval=state.tasks.find(t=>t.dealId===deal.id&&t.status==="Awaiting Curtis"&&["deal_approval","disposition_authorization","buyer_release_authorization"].includes(t.kind));
    if(!approval) return json({error:"Deal is not awaiting a Curtis decision"},409);
    if(body.decision==="NO_GO") { deal.phase="rejected"; approval.status="Completed"; approval.decision="NO_GO"; approval.completedAt=new Date().toISOString(); state.audit.unshift({at:approval.completedAt,message:"Curtis rejected/stopped deal "+deal.id+"; no external action taken."}); }
    else if(body.decision==="GO") {
      if(!env.OPENAI_API_KEY) return json({error:"AI engine unavailable"},503);
      if(approval.kind==="deal_approval"){
        const e=body.evidence||{}, u=deal.analysis?.underwriting||{};
        const nums=[u.arv,u.repair_estimate,u.mao,u.proposed_offer,u.assignment_fee_estimate,e.closingCosts];
        if(!nums.every(v=>typeof v==="number"&&Number.isFinite(v)&&v>=0)||u.arv<=0||u.proposed_offer<=0||u.proposed_offer>u.mao) return json({error:"Hold: underwriting needs ARV, repairs, closing costs, MAO, assignment fee and an offer within MAO."},409);
        if(e.confirmed!==true||![e.underwritingReference,e.counselReference].every(v=>typeof v==="string"&&v.trim())) return json({error:"Hold: record independently checked underwriting and local counsel review before preparing an offer."},409);
        const row=typeof e.buyerId==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(e.buyerId)?await env.SCOUT_KV.get("ops:buyer:"+e.buyerId,"json"):null;
        const eligible=b=>b&&String(b.id)===e.buyerId&&b.buyerStatus==="Active"&&b.verified===true&&(b.pofVerified===true||b.pof==="Verified")&&[b.decisionMaker,b.lastVerified,b.market,b.type].every(v=>String(v??"").trim())&&Number.isFinite(Number(b.max))&&Number(b.max)>0;
        if(!row||row.revoked||row.version!==e.buyerVersion||!eligible(row.buyer))return json({error:"Hold: select a qualified Buyer Vault match with documented funds."},409);
        approval.offerClearance={buyerId:e.buyerId,buyerVersion:e.buyerVersion,closingCosts:e.closingCosts,underwritingReference:e.underwritingReference.trim().slice(0,200),counselReference:e.counselReference.trim().slice(0,200),recordedAt:new Date().toISOString()};
      }
      approval.status="Completed"; approval.decision="GO"; approval.completedAt=new Date().toISOString();
      if(approval.kind==="deal_approval") { deal.phase="offer_strategy_queued"; state.tasks.push({id:"op_offer_"+deal.id,dealId:deal.id,title:"Prepare offer & negotiation strategy · "+deal.lead.address,agent:"Offer Strategy Agent",agentStep:"offer",automation:true,stage:"8",priority:"High",status:"Queued",createdAt:new Date().toISOString(),deal:deal.lead.address||deal.id,notes:"Prepare offer strategy within Curtis-approved limits. Draft only. Do not contact seller or send an offer."}); }
      else if(approval.kind==="disposition_authorization") { deal.phase="disposition_queued"; state.tasks.push({id:"op_dispo_"+deal.id,dealId:deal.id,title:"Prepare buyer disposition packet · "+deal.lead.address,agent:"Disposition Agent",agentStep:"disposition",automation:true,stage:"10",priority:"High",status:"Queued",createdAt:new Date().toISOString(),deal:deal.lead.address||deal.id,notes:"Prepare buyer packet only. Do not advertise or send without separate approval."}); }
      else if(approval.kind==="buyer_release_authorization") { deal.phase="buyer_packet_authorized"; state.audit.unshift({at:approval.completedAt,message:"Curtis authorized buyer packet release for "+deal.id+". External distribution remains a manual action."}); }
      state.audit.unshift({at:approval.completedAt,message:"Curtis approved "+approval.kind+" for "+deal.id+". No external message was sent."});
    } else return json({error:"decision must be GO or NO_GO"},400);
    state.updatedAt=new Date().toISOString(); await env.SCOUT_KV.put("ops:state",JSON.stringify(state));
    return json({ok:true,phase:deal.phase});
  }
  if(path==="/api/ops/contract-signed" && request.method==="POST") {
    let body={}; try{body=await request.json()}catch{return json({error:"Invalid JSON body"},400)}
    if(body.confirmed!==true||!String(body.contractReference||"").trim()) return json({error:"Curtis must confirm the seller contract is signed and enter a contract reference."},400);
    const state=await env.SCOUT_KV.get("ops:state","json"); if(!state||!Array.isArray(state.tasks)) return json({error:"Operations state not initialized"},404);
    const deal=(state.deals||[]).find(d=>d.id===body.dealId); if(!deal) return json({error:"Deal not found"},404);
    const offer=state.tasks.find(t=>t.dealId===deal.id&&t.kind==="offer_authorization"&&t.status==="Awaiting Curtis");
    if(!offer) return json({error:"Deal is not awaiting offer/contract review"},409);
    const e=body.handoffEvidence||{};
    const refs=[e.sellerDisclosureReference,e.assignableFormReference];
    const stamp=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v))&&validCalendarDate(v.slice(0,10));
    if(e.confirmed!==true||!refs.every(v=>typeof v==="string"&&v.trim())||!stamp(e.sellerDisclosedAt)||!stamp(e.sellerSignedAt)||Date.parse(e.sellerDisclosedAt)>=Date.parse(e.sellerSignedAt)){
      return json({error:"Handoff held for manual review: record the seller disclosure and counsel-approved assignable form references and a verifiable disclosure time before signing. This does not determine whether a contract was signed."},409);
    }
    const handoffEvidence={sellerDisclosureReference:e.sellerDisclosureReference.trim().slice(0,200),assignableFormReference:e.assignableFormReference.trim().slice(0,200),sellerDisclosedAt:e.sellerDisclosedAt,sellerSignedAt:e.sellerSignedAt,confirmed:true};
    offer.status="Completed"; offer.contractReference=String(body.contractReference).slice(0,200); offer.completedAt=new Date().toISOString();
    deal.phase="seller_contract_signed"; deal.contract={reference:offer.contractReference,effectiveDate:String(body.effectiveDate||"").slice(0,30),handoffEvidence,confirmedByCurtis:true,confirmedAt:offer.completedAt};
    state.tasks.push({id:"op_assignment_compliance_"+deal.id,dealId:deal.id,title:"Assignment compliance review · "+deal.lead.address,agent:"Assignment Compliance Agent",agentStep:"assignment_compliance",automation:true,stage:"9",priority:"Critical",status:"Queued",createdAt:new Date().toISOString(),deal:deal.lead.address||deal.id,notes:"Review seller contract rights, assignability, disclosures and title-company requirements. AI checklist only; legal/title approval remains required."});
    state.audit.unshift({at:offer.completedAt,message:"Curtis recorded seller contract as signed for "+deal.id+"; assignment compliance review queued."});
    state.updatedAt=new Date().toISOString(); await env.SCOUT_KV.put("ops:state",JSON.stringify(state)); return json({ok:true,phase:deal.phase});
  }
  if(path==="/api/ops/buyer-signed" && request.method==="POST") {
    let body={}; try{body=await request.json()}catch{return json({error:"Invalid JSON body"},400)}
    if(body.confirmed!==true||!String(body.buyerName||"").trim()||!String(body.contractReference||"").trim()) return json({error:"Confirm the buyer signature and enter the buyer name and executed assignment reference."},400);
    const state=await env.SCOUT_KV.get("ops:state","json"); if(!state||!Array.isArray(state.tasks)) return json({error:"Operations state not initialized"},404);
    const deal=(state.deals||[]).find(d=>d.id===body.dealId); if(!deal) return json({error:"Deal not found"},404);
    if(deal.phase!=="buyer_packet_authorized") return json({error:"Buyer packet has not been authorized for this deal"},409);
    deal.buyerContract={buyerName:String(body.buyerName).slice(0,160),reference:String(body.contractReference).slice(0,200),confirmedByCurtis:true,confirmedAt:new Date().toISOString()};
    deal.phase="closing"; deal.closing={targetDate:"",titleStatus:"Not started",assignmentFeeExpected:deal.analysis?.underwriting?.assignment_fee_estimate??null,assignmentFeeActual:null,assignmentFeeReceived:false,closingConfirmed:false,notes:""};
    const task={id:"op_closing_"+deal.id,dealId:deal.id,title:"Closing & assignment-fee tracker · "+deal.lead.address,agent:"Closing Coordinator",stage:"10",priority:"Critical",status:"In progress",kind:"closing_tracker",createdAt:new Date().toISOString(),deal:deal.lead.address||deal.id,notes:"Track title, buyer/seller closing, closing date and assignment-fee receipt. Do not mark closed until closing and fee receipt are independently confirmed."};
    state.tasks.push(task); state.audit.unshift({at:task.createdAt,message:"Curtis recorded buyer-signed assignment for "+deal.id+"; closing and fee tracker opened."});
    state.updatedAt=new Date().toISOString(); await env.SCOUT_KV.put("ops:state",JSON.stringify(state)); return json({ok:true,phase:deal.phase,expectedFee:deal.closing.assignmentFeeExpected});
  }
  if(path==="/api/ops/closing-update" && request.method==="POST") {
    let body={}; try{body=await request.json()}catch{return json({error:"Invalid JSON body"},400)}
    const state=await env.SCOUT_KV.get("ops:state","json"); if(!state||!Array.isArray(state.tasks)) return json({error:"Operations state not initialized"},404);
    const deal=(state.deals||[]).find(d=>d.id===body.dealId); if(!deal||!deal.closing) return json({error:"Closing tracker not found"},404);
    deal.closing.targetDate=String(body.targetDate||"").slice(0,20); deal.closing.titleStatus=String(body.titleStatus||"Not started").slice(0,100);
    deal.closing.assignmentFeeActual=body.assignmentFeeActual===null||body.assignmentFeeActual===""?null:Number(body.assignmentFeeActual);
    deal.closing.assignmentFeeReceived=body.assignmentFeeReceived===true; deal.closing.closingConfirmed=body.closingConfirmed===true; deal.closing.notes=String(body.notes||"").slice(0,2000); deal.closing.updatedAt=new Date().toISOString();
    const task=state.tasks.find(t=>t.dealId===deal.id&&t.kind==="closing_tracker");
    if(deal.closing.closingConfirmed&&deal.closing.assignmentFeeReceived) { deal.phase="closed"; if(task){task.status="Completed";task.evidence="Closing independently confirmed and assignment fee receipt confirmed: "+(deal.closing.assignmentFeeActual??"amount not entered");task.completedAt=deal.closing.updatedAt;} }
    else { deal.phase=deal.closing.closingConfirmed?"closing_fee_pending":"closing"; if(task){task.status="In progress";task.notes="Title status: "+deal.closing.titleStatus+"; target closing: "+(deal.closing.targetDate||"not set")+"; fee expected: "+(deal.closing.assignmentFeeExpected??"unknown")+"; actual fee: "+(deal.closing.assignmentFeeActual??"not entered")+"; fee received: "+deal.closing.assignmentFeeReceived+"; closing confirmed: "+deal.closing.closingConfirmed+". "+deal.closing.notes;} }
    state.audit.unshift({at:deal.closing.updatedAt,message:"Closing tracker updated for "+deal.id+" · phase "+deal.phase+" · assignment fee received "+deal.closing.assignmentFeeReceived});
    state.updatedAt=deal.closing.updatedAt; await env.SCOUT_KV.put("ops:state",JSON.stringify(state)); return json({ok:true,phase:deal.phase,closed:deal.phase==="closed"});
  }
  if(path==="/api/ops/pause" && request.method==="POST") {
    let body={}; try{body=await request.json()}catch{return json({error:"Invalid JSON body"},400)}
    const cfg={paused:!!body.paused,updatedAt:new Date().toISOString()};
    await env.SCOUT_KV.put("ops:config",JSON.stringify(cfg)); return json({ok:true,paused:cfg.paused});
  }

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
    const prior=await env.SCOUT_KV.get("ops:state","json"); const state={tasks:body.tasks,stages:body.stages,audit:body.audit.slice(0,500),deals:Array.isArray(body.deals)?body.deals:(prior?.deals||[]),titleFiles:Array.isArray(body.titleFiles)?body.titleFiles:(prior?.titleFiles||[]),buyerBuyboxes:[],updatedAt:new Date().toISOString(),updatedBy:"operations-dashboard"};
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
  async scheduled(event,env,ctx) { if(event.cron==="* * * * *") ctx.waitUntil(runOpsQueue(env)); else ctx.waitUntil(runScout(env)); }
};
