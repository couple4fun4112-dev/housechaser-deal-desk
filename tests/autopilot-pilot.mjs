import assert from "node:assert/strict";
import worker from "../scout-worker.js";

const storage = new Map();
const env = {
  SCOUT_API_TOKEN: "fixture-token",
  OPENAI_API_KEY: "fixture-model-key",
  SCOUT_KV: {
    get: async (key, kind) => kind === "json" ? JSON.parse(storage.get(key) ?? "null") : storage.get(key),
    put: async (key, value) => storage.set(key, value),
    list: async ({prefix}) => ({keys:[...storage.keys()].filter(name=>name.startsWith(prefix)).map(name=>({name})),list_complete:true})
  }
};
const buyer = {id:"fixture-buyer",name:"Verified in fixture",verified:true,pofVerified:true,buyerStatus:"Active",decisionMaker:"Fixture",lastVerified:"2026-12-21",market:"Fixture",type:"SFR",max:150000};
const other = {id:"fixture-new", name:"Unverified in fixture"};
await env.SCOUT_KV.put("ops:state", JSON.stringify({tasks:[],stages:[],audit:[],deals:[],buyerBuyboxes:[buyer]}));
const call = async (path, body) => {
  const r=await worker.fetch(new Request("https://housechaser.test/api/ops/"+path, {
    method:body===undefined?"GET":path==="state"?"PUT":"POST", headers:{"Content-Type":"application/json","X-Scout-Token":env.SCOUT_API_TOKEN},
    body:body===undefined?undefined:JSON.stringify(body)
  }),env);
  return [r.status,await r.json()];
};
const publish=(buyer,expectedVersion=0)=>call("buyers",{id:buyer.id,buyer,expectedVersion,action:"publish",confirmed:true});
const selected={id:"pilot-fixture",address:"Synthetic pilot lead"};
assert.equal((await call("launch",{limit:1,leads:[]}))[0],400);
assert.equal((await call("launch",{limit:0,leads:[selected]}))[0],400);
const [status, result]=await call("launch",{limit:1,leads:[selected],buyers:[{...buyer,verified:false},other]});
assert.equal(status,200); assert.equal(result.added,1);
assert.equal((await call("launch",{limit:1,leads:[selected],buyers:[]}))[1].added,0);
let state=(await call("state"))[1].state;
assert.equal((await call("buyers"))[1].buyers.length,0);
assert.equal((await publish(buyer))[0],200);
assert.equal((await publish(other))[0],200);
assert.equal((await publish({...buyer,verified:false}))[0],409);
assert.equal((await call("state",{...state,buyerBuyboxes:[{...buyer,verified:false}]}))[0],200);
assert.equal((await call("buyers"))[1].buyers.find(r=>r.id===buyer.id).buyer.verified,true);
assert.equal(state.deals.length,1);
assert.equal(state.tasks.filter(t=>t.status==="Queued").length,1);
const outside=[], modelInputs=[];
globalThis.fetch = async(url, init)=>{
  outside.push(url);
  const input=JSON.parse(JSON.parse(init.body).input); modelInputs.push(input);
  assert.equal(input.lead.id, selected.id);
  assert.deepEqual(input.buyers,[buyer,other]);
  return Response.json({output:[{type:"message",content:[{type:"output_text",text:JSON.stringify({summary:"Synthetic fixture "+input.step,...(input.step==="underwriting"?{arv:200000,repair_estimate:20000,mao:100000,proposed_offer:90000,assignment_fee_estimate:10000}:{})})}]}]});
};
assert.equal((await call("decision",{dealId:state.deals[0].id,decision:"GO"}))[0],409);
for(let i=0;i<4;i++){
  let pending;
  await worker.scheduled({cron:"* * * * *"},env,{waitUntil(p){pending=p}});
  const run=await pending; assert.equal(run.ok,true, JSON.stringify(run));
}
state=(await call("state"))[1].state;
assert.equal(state.deals[0].phase,"awaiting_curtis");
assert.deepEqual(Object.keys(state.deals[0].analysis),["qualification","underwriting","matching","compliance"]);
assert.equal(state.tasks.filter(t=>t.status==="Awaiting Curtis").length,1);
assert.equal(state.tasks.filter(t=>t.status==="Queued").length,0);
assert.deepEqual(outside,Array(4).fill("https://api.openai.com/v1/responses"));
console.log("PASS: selected pilot, duplicate prevention, preserved shared buyers, four mocked steps, stops at approval.");

const dealId=state.deals[0].id;
const evidence={buyerId:buyer.id,buyerVersion:1,underwritingReference:"fixture comps and scope",counselReference:"fixture counsel",closingCosts:5000,confirmed:true};
assert.equal((await call("decision",{dealId,decision:"GO"}))[0],409);
assert.equal((await call("decision",{dealId,decision:"GO",evidence:{...evidence,buyerId:other.id}}))[0],409);
assert.equal((await call("decision",{dealId,decision:"GO",evidence:{...evidence,counselReference:""}}))[0],409);
assert.equal((await call("decision",{dealId,decision:"GO",evidence:{...evidence,closingCosts:-1}}))[0],409);
assert.equal((await call("buyers",{id:buyer.id,action:"revoke",expectedVersion:1,confirmed:true}))[0],200);
assert.equal((await publish(buyer,1))[0],409);
assert.equal((await call("decision",{dealId,decision:"GO",evidence}))[0],409);
assert.equal((await publish(buyer,2))[0],200);
assert.equal((await call("decision",{dealId,decision:"GO",evidence}))[0],409);
const yes=await call("decision",{dealId,decision:"GO",evidence:{...evidence,buyerVersion:3}});
assert.equal(yes[1].phase,"offer_strategy_queued");
assert.equal((await call("state"))[1].state.tasks.find(t=>t.kind==="deal_approval").offerClearance.buyerId,buyer.id);
assert.equal(outside.length,4);
console.log("PASS: decision holds for missing proof, buyer, counsel or costs; only queues a draft after explicit review.");

let offerPending;
await worker.scheduled({cron:"* * * * *"},env,{waitUntil(p){offerPending=p}});
assert.equal((await offerPending).ok,true);
assert.equal(modelInputs.at(-1).step,"offer");
assert.equal(modelInputs.at(-1).offerClearance.closingCosts,5000);
assert.equal(modelInputs.at(-1).offerClearance.counselReference,"fixture counsel");
const signed={dealId,confirmed:true,contractReference:"fixture-signature",effectiveDate:"2026-12-21"};
assert.equal((await call("contract-signed",signed))[0],409);
const handoffEvidence={sellerDisclosureReference:"fixture disclosure",assignableFormReference:"fixture counsel form",sellerDisclosedAt:"2026-12-21T10:30-06:00",sellerSignedAt:"2026-12-21T11:30-06:00",confirmed:true};
assert.equal((await call("contract-signed",{...signed,handoffEvidence:{...handoffEvidence,sellerDisclosedAt:"2026-12-21T18:30Z"}}))[0],409);
assert.equal((await call("contract-signed",{...signed,handoffEvidence:{...handoffEvidence,sellerDisclosedAt:"2026-11-31T10:30-06:00"}}))[0],409);
assert.equal((await call("contract-signed",{...signed,handoffEvidence:{...handoffEvidence,assignableFormReference:" "}}))[0],409);
state=(await call("state"))[1].state;
assert.equal(state.deals[0].phase,"offer_authorization");
assert.equal(state.tasks.some(t=>t.agentStep==="assignment_compliance"),false);
assert.equal((await call("contract-signed",{...signed,handoffEvidence}))[1].phase,"seller_contract_signed");
state=(await call("state"))[1].state;
assert.equal(state.deals[0].contract.handoffEvidence.sellerDisclosureReference,"fixture disclosure");
assert.equal(state.tasks.filter(t=>t.agentStep==="assignment_compliance"&&t.status==="Queued").length,1);
assert.equal(outside.length,5);
console.log("PASS: offer input carries clearance; missing/invalid/reversed disclosure evidence holds; valid human handoff queues only assignment compliance.");
