(function(){
'use strict';
const KEY='hcBuyerProspects';
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=()=>{try{const x=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(x)?x:[]}catch(_){return []}};
const write=x=>{try{localStorage.setItem(KEY,JSON.stringify(x));return true}catch(_){alert('Browser storage is unavailable or full. Export your backup and retry.');return false}};
let records=read();
const dateNow=()=>new Date().toISOString().slice(0,10);
function toastMsg(s){const t=$('toast');if(t){t.textContent=s;t.className='show';setTimeout(()=>t.className='',2600)}}
function validUrl(s){try{const u=new URL(s);return ['http:','https:'].includes(u.protocol)?u.href:''}catch(_){return ''}}
function render(){
 const filtered=records.filter(r=>(!$('bhFilter').value||r.status===$('bhFilter').value)&&(!$('bhAssetFilter').value||r.asset===$('bhAssetFilter').value)).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
 $('bhCount').textContent=records.length;
 $('bhVerified').textContent=records.filter(r=>!!r.source&&!!r.sourceDate&&['criteria-found','qualified'].includes(r.status)).length;
 $('bhQualified').textContent=records.filter(r=>r.status==='qualified'&&r.evidence&&r.source).length;
 $('bhList').innerHTML=filtered.length?filtered.map(r=>{
 const qualified=r.status==='qualified'&&r.evidence&&r.source;
 return '<article class="card"><div class="actions" style="justify-content:space-between"><h3>'+esc(r.name)+'</h3><span class="badge '+(qualified?'verified':'possible')+'">'+esc(r.status.toUpperCase())+'</span></div>'
 +'<div>'+esc(r.asset)+' · '+esc(r.markets||'Markets not established')+'</div>'
 +(r.price?'<div class="small">Price evidence: '+esc(r.price)+'</div>':'')
 +(r.size?'<div class="small">Scale evidence: '+esc(r.size)+'</div>':'')
 +'<div class="small">Evidence: '+esc(r.signal)+' · Source checked: '+esc(r.sourceDate||'Date not recorded')+'</div>'
 +(r.website?'<div><a href="'+esc(r.website)+'" target="_blank" rel="noopener">Official website</a></div>':'')
 +'<div><a href="'+esc(r.source)+'" target="_blank" rel="noopener">Open supporting public source</a></div>'
 +(r.contact?'<div class="small">Public business contact: '+esc(r.contact)+'</div>':'')
 +(r.evidence?'<p style="white-space:pre-wrap">'+esc(r.evidence)+'</p>':'<p class="small">No supporting evidence entered.</p>')
 +(r.gaps?'<div class="warn"><b>Still to verify:</b> '+esc(r.gaps)+'</div>':'')
 +'<div class="actions"><button class="sm" data-bh-action="promote" data-id="'+esc(r.id)+'">Add to Buyer Vault</button><button class="sm" data-bh-action="edit" data-id="'+esc(r.id)+'">Edit</button><button class="sm danger" data-bh-action="delete" data-id="'+esc(r.id)+'">Delete</button></div></article>';
 }).join(''):'<p class="muted">No prospects match this filter. Add a researched company above.</p>';
}
function resetForm(){ $('bhForm').reset(); $('bhSourceDate').value=dateNow(); editing=''; }
function save(e){
 e.preventDefault();
 const name=$('bhName').value.trim(),source=validUrl($('bhSource').value.trim()),website=$('bhWebsite').value.trim()?validUrl($('bhWebsite').value.trim()):'';
 if(!name||!source){alert('Enter a buyer name and a valid public source URL.');return}
 if($('bhWebsite').value.trim()&&!website){alert('Official website must be a valid http(s) URL.');return}
 const rec={id:editing||('bp_'+Date.now().toString(36)+Math.random().toString(36).slice(2,7)),name,website,source,sourceDate:$('bhSourceDate').value||dateNow(),asset:$('bhAsset').value,markets:$('bhMarkets').value.trim(),price:$('bhPrice').value.trim(),size:$('bhSize').value.trim(),signal:$('bhSignal').value,status:$('bhStatus').value,contact:$('bhContact').value.trim(),verifiedDate:$('bhVerifiedDate').value,evidence:$('bhEvidence').value.trim(),gaps:$('bhGaps').value.trim(),updatedAt:Date.now()};
 if(rec.status==='qualified'&&(!rec.evidence||!rec.sourceDate)){alert('A qualified buy box needs dated source evidence. Use “criteria found” until evidence is recorded.');return}
 if(editing){const i=records.findIndex(x=>x.id===editing);if(i>=0)records[i]=rec;editing=''}else records.push(rec);
 if(write(records)){resetForm();render();toastMsg('Buyer prospect saved locally.');}
}
let editing='';
function edit(id){
 const r=records.find(x=>x.id===id);if(!r)return;editing=id;
 $('bhName').value=r.name;$('bhWebsite').value=r.website;$('bhSource').value=r.source;$('bhSourceDate').value=r.sourceDate;$('bhAsset').value=r.asset;$('bhMarkets').value=r.markets;$('bhPrice').value=r.price;$('bhSize').value=r.size;$('bhSignal').value=r.signal;$('bhStatus').value=r.status;$('bhContact').value=r.contact;$('bhVerifiedDate').value=r.verifiedDate;$('bhEvidence').value=r.evidence;$('bhGaps').value=r.gaps;
 $('bhForm').scrollIntoView({behavior:'smooth',block:'start'});
}
function promote(id){
 const r=records.find(x=>x.id===id);if(!r)return;
 if(!r.source||!r.evidence){alert('Add a public source and describe what it supports before moving this prospect to Buyer Vault.');return}
 let buyers=[];try{buyers=JSON.parse(localStorage.getItem('hcBuyers')||'[]')}catch(_){}
 if(!Array.isArray(buyers))buyers=[];
 if(buyers.some(b=>String(b.name||'').toLowerCase()===r.name.toLowerCase())){alert('A buyer with this name already exists in Buyer Vault. No duplicate was added.');return}
 const type=({'Multifamily':'Multifamily','Mobile-home park':'Manufactured home','Land / acreage':'Land / acreage','Single-family':'Single-family','RV park':'RV park'})[r.asset]||'Other';
 buyers.push({id:'buyer_'+Date.now().toString(36),name:r.name,market:r.markets,type,max:null,minPrice:null,minAcres:null,maxAcres:null,status:'unknown',strategy:'any',acceptsAssignment:'unknown',pofStatus:'not-requested',lastVerified:'',contact:r.contact,criteria:'Public research prospect. Evidence: '+r.evidence+' Source: '+r.source+' Checked: '+r.sourceDate+'. Buy box and current buying activity NOT confirmed.',verified:false,verifiedNote:'',createdAt:Date.now(),prospectId:r.id,publicSource:r.source});
 try{localStorage.setItem('hcBuyers',JSON.stringify(buyers));window.dispatchEvent(new CustomEvent('housechaser:buyers-updated'));toastMsg('Added as UNVERIFIED prospect in Buyer Vault.');}catch(_){alert('Could not save Buyer Vault record. Export a backup and retry.')}
}
document.addEventListener('submit',e=>{if(e.target&&e.target.id==='bhForm')save(e)});
document.addEventListener('change',e=>{if(e.target&&['bhFilter','bhAssetFilter'].includes(e.target.id))render()});
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-bh-action]');if(!b)return;
 const id=b.dataset.id,act=b.dataset.bhAction;
 if(act==='search'){
 const q=$('bhSearchType').value+' investors acquisitions '+$('bhMarket').value+' official acquisition criteria';
 window.open('https://www.google.com/search?q='+encodeURIComponent(q),'_blank','noopener');
 }else if(act==='query'){
 const q='Research real estate '+$('bhSearchType').value+' in '+$('bhMarket').value+'. Return only publicly verifiable companies, official source URLs, dated acquisition criteria or owned portfolio evidence, stated asset types, markets, unit/pad/acreage ranges, published price range, and unknowns. Do not infer current interest, proof of funds, assignment acceptance or buyer criteria. Do not contact anyone.';
 if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(q).then(()=>toastMsg('Research prompt copied.')).catch(()=>alert(q));else alert(q);
 }else if(act==='promote')promote(id);
 else if(act==='edit')edit(id);
 else if(act==='delete'){if(confirm('Delete this buyer prospect?')){records=records.filter(r=>r.id!==id);write(records);render()}}
 else if(act==='export'){
 const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),prospects:records},null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='housechaser-buyer-prospects.json';a.click();URL.revokeObjectURL(url);
 }else if(act==='promote-all'){location.hash='#buyers';document.querySelector('[data-page="buyers"]')?.click()}
});
document.addEventListener('DOMContentLoaded',()=>{if($('bhSourceDate'))$('bhSourceDate').value=dateNow();render()});
if($('bhSourceDate'))$('bhSourceDate').value=dateNow();
render();
})();