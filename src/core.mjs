// The import message is a contract between the page and its worker.
export const IMPORT_PROTOCOL=2;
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
 if(last===undefined||number(parent?.[last])===null)throw Error('Missing '+key+'['+path.join('][')+']');
 parent[last]=target; next.data[key]=typeof original==='string'?JSON.stringify(field):field;return next;
}
export function changeLevel(save,key,tab,index,target){return changePath(save,key,[tab,index],target)}
export function applyCandidate(save,c){return changePath(save,c.key,c.path??[c.tab,c.index],c.target)}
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
   if(!(level>0)||!/damage|weapon.power|total.str|total.agi|total.wis|total.luk|all.stat|movement.speed|max.hp|max.mp|crit|bubble.*bonus|bubble.*effect/i.test(v.desc||''))continue;
   const items=(v.itemReq||[]).filter(item=>!['Blank','ERROR'].includes(item.rawName)&&item.baseCost>0);
   if(!items.length)continue; // do not imply an upgrade costs nothing when the recipe is absent
   results.push({id:'bubble:'+tab+':'+index,system:'Alchemy',name:v.bubbleName.replaceAll('_',' '),key:'CauldronInfo',tab,index,level,cap:Infinity,notes:'Upgrade on a matching class; confirm real discounted costs and atom eligibility.',costAt:l=>Object.fromEntries(items.map(item=>[item.rawName,{name:/^(SailTr|W[67]item)/.test(item.rawName)?item.rawName:item.name?.replaceAll('_',' ')||item.rawName,amount:bubbleCost(catalog.table,index,l,item.baseCost,item.rawName,factor)}]))});
  }
 }
 for(const [tab,category] of ['combat','skills','misc'].entries()){
  for(const [idx,v] of Object.entries(catalog.stamps[category]||{})){
   const index=Number(idx),level=number(stamps?.[tab]?.[index]),cap=number(limits?.[tab]?.[index]);
   if(!(level>0)||!(cap>level)||!/dmg|base(str|agi|wis|luk|hp|mp)|allstat|speed|crit/i.test(v.stat||''))continue;
   results.push({id:'stamp:'+tab+':'+index,system:'Stamps',name:v.displayName.replaceAll('_',' '),key:raw.StampLv!==undefined?'StampLv':'StampLevel',tab,index,level,cap,notes:'Spend coins within the existing stamp cap; cap-raising upgrades are not modeled.',costAt:l=>({Coins:{name:'Coins (copper units)',amount:coinsCost(v,l)}})});
  }
 }
 return results;
}
// Bounded search: sample a spread of sizes plus the exact largest affordable quantity inside the window.
// Cost is cumulative from the original save, not the cost of only the last level.
export const AUTO_MAX_LEVELS=100;
export function automaticCandidates(save,catalog,factor,stock,rates,completeChest, specs=upgradeSpecs(save,catalog,factor)){
 const results=[];
 for(const spec of specs){
  const {costAt,cap,targets,costFor,...base}=spec;
  if(targets){for(const target of targets)results.push({...base,target,effort:2,costs:costFor(target)});continue}
  const max=Math.min(AUTO_MAX_LEVELS,cap-base.level), all=[],costs={}; let affordable=0;
  for(let n=1;n<=max;n++){
   for(const [id,c] of Object.entries(costAt(base.level+n-1)))costs[id]={name:c.name,amount:(costs[id]?.amount??0)+c.amount};
   const effort=2+0.05*(n-1); // explicit rough estimate: one menu visit plus repeated clicks
   const c={...base,target:base.level+n,effort,costs:structuredClone(costs)};
   all.push(c);
   if(!c.conditional&&evaluateCost(c.costs,stock,rates,effort,completeChest).affordability==='In stock')affordable=n;
  }
  const wanted=new Set([1,2,5,10,25,50,100,max,affordable]);
  for(const n of [...wanted].sort((a,b)=>a-b))if(n>0&&all[n-1])results.push(all[n-1]);
 }
 return results;
}
export function evaluateCost(costs,stock,rates,effort,completeChest=false){
 let unknown=false,missingRate=false,shortage=false,wait=0,burden=0;
 const details=Object.entries(costs).map(([id,c])=>{
 const held=number(stock[id])??(completeChest&&!/^(Liquid|SailTr|W[67]item|Bits|Coins|MajikPoints|FountainCurrency|HoleSediment|CoveShape|ArcadeGold|AtomParticles|TalentPoints|CardCopies|Unknown)/.test(id)?0:null);
 if(held===null||!Number.isFinite(c.amount)){unknown=true;return {...c,id,held,missing:null}}
 const missing=Math.max(0,c.amount-held); const rate=number(rates[id]); if(missing>0){shortage=true;if(!(rate>0))missingRate=true;else wait+=missing/rate*60;}
 burden+=c.amount/Math.max(held,1);
 return {...c,id,held,missing};
 });
 return {details,affordability:unknown?'Unknown':shortage?'Missing resources':'In stock',eta:unknown||missingRate?null:effort+wait,burden:unknown?null:burden};
}
export function rank(rows,mode){
 const score=r=>mode==='gain'?r.gain:mode==='time'?r.eta===null?null:r.gain/Math.max(1,r.eta):mode==='resource'||mode==='affordable'?r.burden===null?null:r.gain/(1+r.burden):r.eta===null?null:r.gain/(r.effort+0.1*Math.max(0,r.eta-r.effort))/(1+(r.burden??0));
 const priority=r=>r.affordability==='In stock'?3:r.affordability==='Missing resources'?2:r.affordability==='Unknown'?1:0;
 return rows.map(r=>({...r,score:score(r)})).sort((a,b)=>(mode==='affordable'?priority(b)-priority(a):0)||(b.score??-Infinity)-(a.score??-Infinity)||b.gain-a.gain);
}
// Rank quantities using the same scoring rule, then keep one recommendation per upgrade.
export function bestPerUpgrade(rows,mode){
 const grouped=new Map();
 for(const r of rank(rows,mode)){
  if(!grouped.has(r.id))grouped.set(r.id,{...r,alternatives:[]});
  else grouped.get(r.id).alternatives.push(r);
 }
 return [...grouped.values()];
}
