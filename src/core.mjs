// The import message is a contract between the page and its worker.
export const IMPORT_PROTOCOL=3;
export function validateImportResponse(m){
 if(m.protocol!==IMPORT_PROTOCOL||!Array.isArray(m.mapOptions)||!m.mapOptions.length)
  throw Error('The page and calculator versions do not match. Refresh the page and import again.');
 if(!Array.isArray(m.names)||!m.names.length||!Array.isArray(m.maps)||m.maps.length!==m.names.length||!m.bal||typeof m.bal!=='object')
  throw Error('The calculator returned incomplete account information. Reload and import again.');
}
export const number=(x)=>x===null||x===undefined||x===''?null:Number.isFinite(Number(x))?Number(x):null;
export function decode(v){if(typeof v==='string'&&/^[\s]*[\[{]/.test(v)){return JSON.parse(v)}return v;}
export function changePath(save,key,path,target){
 const next={...save,data:{...save.data}},original=save.data[key], field=structuredClone(decode(original));
 let parent=field;
 for(const i of path.slice(0,-1)){if(parent?.[i]==null)throw Error('Missing '+key+'['+path.join('][')+']');parent=parent[i]}
 const last=path.at(-1);
 if(last===undefined||parent==null||!Object.hasOwn(parent,last))throw Error('Missing '+key+'['+path.join('][')+']');
 parent[last]=target; next.data[key]=typeof original==='string'?JSON.stringify(field):field;return next;
}
export function changeLevel(save,key,tab,index,target){return changePath(save,key,[tab,index],target)}
export function applyCandidate(save,c){return (c.edits??[{key:c.key,path:c.path??[c.tab,c.index],target:c.target}]).reduce((s,e)=>changePath(s,e.key,e.path,e.target),save)}
export function inventory(data){
 const names=decode(data.ChestOrder), quantities=decode(data.ChestQuantity), bal={};
 if(names&&quantities)for(const ix of Object.keys(names)){const id=names[ix],qty=number(quantities[ix]);if(typeof id==='string'&&id!=='Blank'&&qty!==null)bal[id]=(bal[id]||0)+qty;}
 const liquid=decode(data.CauldronInfo)?.[6]; if(liquid)for(let i=0;i<4;i++){const v=number(liquid[i]);if(v!==null)bal['Liquid'+(i+1)]=v;}
 const bank=number(data.MoneyBANK);if(bank!==null)bal.Coins=bank+Object.entries(data).filter(([k])=>/^Money_\d+$/.test(k)).reduce((s,[,v])=>s+(number(v)||0),0);
 return {bal,completeChest:!!(names&&quantities)};
}
export function bubbleCost(table,index,level,base,id,factor=1){
 if(/^Liquid\d$/.test(id))return base+Math.floor(level/table.liquidStep);
 if(id==='Bits')return base*table.bitsRate**level; // discounts not estimated for bits
 const high=index>table.highAboveIndex,[rate,decay,offset]=high?[table.highRate,table.highDecay,table.highOffset]:[table.lowRate,table.lowDecay,table.lowOffset];
 return Math.round(Math.min(table.max,Math.max(1,base*(rate-decay*level/(offset+level))**level*factor)));
}
export function coinsCost(stamp,l){const req=stamp.reqItemMultiplicationLevel||1;return Math.floor(stamp.baseCoinCost*Math.max(1.05,stamp.powCoinBase-l/(l+5*req)*.25)**(l*10/req))}
export function upgradeSpecs(save,catalog,factor){
 const raw=save.data, results=[], bubble=decode(raw.CauldronInfo), stamps=decode(raw.StampLv??raw.StampLevel), limits=decode(raw.StampLvM??raw.StampLevelMAX);
 for(const [tab,color] of ['power','quicc','high-iq','kazam'].entries()){
  for(const v of Object.values(catalog.bubbles[color]||{})){
   if(!v.bubbleIndex||!v.bubbleName)continue;
   const index=Number(v.bubbleIndex.slice(1)),level=number(bubble?.[tab]?.[index]);
   if(!(level>0))continue;
   const items=(v.itemReq||[]).filter(item=>!['Blank','ERROR'].includes(item.rawName)&&item.baseCost>0);
   if(!items.length)continue; // do not imply an upgrade costs nothing when the recipe is absent
   results.push({id:'bubble:'+tab+':'+index,system:'Alchemy',name:v.bubbleName.replaceAll('_',' '),key:'CauldronInfo',tab,index,level,cap:Infinity,notes:'Upgrade on a matching class; confirm real discounted costs and atom eligibility.',costAt:l=>Object.fromEntries(items.map(item=>[item.rawName,{name:/^(SailTr|W[67]item)/.test(item.rawName)?item.rawName:item.name?.replaceAll('_',' ')||item.rawName,amount:bubbleCost(catalog.table,index,l,item.baseCost,item.rawName,factor)}]))});
  }
 }
 for(const [tab,category] of ['combat','skills','misc'].entries()){
  for(const [idx,v] of Object.entries(catalog.stamps[category]||{})){
   const index=Number(idx),level=number(stamps?.[tab]?.[index]),cap=number(limits?.[tab]?.[index]);
   if(!(level>0)||!(cap>level))continue;
   results.push({id:'stamp:'+tab+':'+index,system:'Stamps',name:v.displayName.replaceAll('_',' '),key:raw.StampLv!==undefined?'StampLv':'StampLevel',tab,index,level,cap,notes:'Spend coins within the existing stamp cap; cap-raising upgrades are not modeled.',costAt:l=>({Coins:{name:'Coins (copper units)',amount:coinsCost(v,l)}})});
  }
 }
 return results;
}
// Exponential probes with exact cumulative costs and a binary-search affordability boundary.
// A work budget protects the browser from pathological saves; truncation is disclosed per action.
export const SEARCH_BUDGET=50000;
export function automaticCandidates(save,catalog,factor,stock,rates,completeChest,specs=upgradeSpecs(save,catalog,factor)){
 const results=[];
 for(const spec of specs){
  const {costAt,cap,targets,costFor,editsFor,...base}=spec;
  const add=(target,costs,extra={})=>results.push({...base,target,costs,...(editsFor?{edits:editsFor(target)}:{}),...extra});
  if(targets){for(const target of targets)add(target,costFor(target),{marginal:target===targets[0]});continue}
  const max=Math.min(SEARCH_BUDGET,Math.floor(cap-base.level));if(!(max>0))continue;
  const prefix=[{}];let limit=0;
  function at(n){while(prefix.length<=n){
   const costs={...prefix.at(-1)};
   for(const [id,c] of Object.entries(costAt(base.level+prefix.length-1)))costs[id]={name:c.name,amount:(costs[id]?.amount??0)+c.amount};
   prefix.push(costs);
  }return prefix[n]}
  const wanted=new Set(); let low=0,high=0,unknown=false;
  for(let n=1;;n=Math.min(max,n*2)){
   wanted.add(n);limit=n;
   const status=evaluateCost(at(n),stock,rates,0,completeChest).affordability;
   if(status==='In stock')low=n;else if(status==='Missing resources'){high=n;break}else {unknown=true;if(n>=32)break}
   if(n===max||base.conditional&&n>=32)break;
  }
  if(high){while(high-low>1){const mid=Math.floor((low+high)/2);if(evaluateCost(at(mid),stock,rates,0,completeChest).affordability==='In stock')low=mid;else high=mid}if(low)wanted.add(low)}
  // Include modest stretch targets where the next purchase is already unaffordable.
  if(limit<max&&!unknown){for(const n of [Math.min(max,Math.max(2,limit*2)),Math.min(max,Math.max(4,limit*4))])wanted.add(n)}
  if(Number.isFinite(cap)&&max<=500)wanted.add(max);
  const truncated=(limit===SEARCH_BUDGET&&cap-base.level>SEARCH_BUDGET)||unknown||!!base.conditional;
  for(const n of [...wanted].sort((a,b)=>a-b))add(base.level+n,at(n),{marginal:n===1,searchTruncated:truncated,affordableBoundary:n===low&&!unknown&&!base.conditional});
 }
 return results;
}
export function evaluateCost(costs,stock,_rates,_effort,completeChest=false){
 let unknown=false,shortage=false,burden=0;
 const details=Object.entries(costs).map(([id,c])=>{
 const held=number(stock[id])??(completeChest&&!/^(Liquid|SailTr|W[67]item|Bits|Coins|MajikPoints|FountainCurrency|HoleSediment|CoveShape|ArcadeGold|AtomParticles|TalentPoints|CardCopies|Unknown|Meal:|POBox|Statue:|Artifact:|Essence:|Bone:|Amber)/.test(id)?0:null);
 if(held===null||!Number.isFinite(c.amount)||c.amount<0){unknown=true;return {...c,id,held,missing:null}}
 const missing=Math.max(0,c.amount-held);if(missing>0)shortage=true;
 burden+=c.amount/Math.max(held,1);
 return {...c,id,held,missing};
 });
 return {details,affordability:shortage?'Missing resources':unknown?'Unknown':'In stock',burden:unknown?null:burden};
}
export function rank(rows,mode){
 const eligible=r=>r.affordability==='In stock'||r.affordability==='Estimated in stock';
 const filtered=rows.filter(r=>mode==='marginal'?r.marginal:mode==='maxAffordable'?eligible(r):true);
 const score=r=>mode==='gain'||mode==='marginal'||mode==='maxAffordable'?r.gain:r.burden===null||r.burden===undefined?null:r.burden===0?Infinity:r.gain/r.burden;
 const priority=r=>r.affordability==='In stock'?4:r.affordability==='Estimated in stock'?3:r.affordability==='Missing resources'?2:1;
 return filtered.map(r=>({...r,score:score(r)})).sort((a,b)=>(mode==='affordable'?priority(b)-priority(a):0)||(b.score??-Infinity)-(a.score??-Infinity)||b.gain-a.gain||a.id.localeCompare(b.id)||a.target-b.target);
}
export function bestPerUpgrade(rows,mode){
 const grouped=new Map();
 for(const r of rank(rows,mode))if(!grouped.has(r.id))grouped.set(r.id,{...r,alternatives:rows.filter(x=>x.id===r.id&&x.target!==r.target)});
 return [...grouped.values()];
}
