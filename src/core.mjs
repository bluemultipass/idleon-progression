export const number=(x)=>x===null||x===undefined||x===''?null:Number.isFinite(Number(x))?Number(x):null;
export function decode(v){if(typeof v==='string'&&/^[\s]*[\[{]/.test(v)){return JSON.parse(v)}return v;}
export function changeLevel(save,key,tab,index,target){
 const next={...save,data:{...save.data}}, original=save.data[key];
 const field=structuredClone(decode(original));
 if(!field?.[tab]||number(field[tab][index])===null)throw Error('Missing '+key+'['+tab+']['+index+']');
 field[tab][index]=target;
 next.data[key]=typeof original==='string'?JSON.stringify(field):field;
 return next;
}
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
export function candidates(save,catalog,step,factor=1){
 const raw=save.data, results=[], bubble=decode(raw.CauldronInfo), stamps=decode(raw.StampLv??raw.StampLevel), limits=decode(raw.StampLvM??raw.StampLevelMAX);
 const colors=['power','quicc','high-iq','kazam'];
 for(let tab=0;tab<colors.length;tab++){
 const list=catalog.bubbles[colors[tab]]||{};
 for(const v of Object.values(list)){
 if(!v.bubbleIndex||!v.bubbleName)continue;
 const index=Number(v.bubbleIndex.slice(1)); const l=number(bubble?.[tab]?.[index]); 
 if(!(l>0)||!/damage|weapon.power|total.str|total.agi|total.wis|total.luk|all.stat|movement.speed|max.hp|max.mp|crit|bubble.*bonus|bubble.*effect/i.test(v.desc||''))continue;
 const target=l+step, costs={};
 for(const item of v.itemReq||[]){if(['Blank','ERROR'].includes(item.rawName)||!(item.baseCost>0))continue; let amount=0;for(let k=l;k<target;k++)amount+=bubbleCost(catalog.table,index,k,item.baseCost,item.rawName,factor);costs[item.rawName]={name:/^(SailTr|W[67]item)/.test(item.rawName)?item.rawName:item.name?.replaceAll('_',' ')||item.rawName,amount};}
 results.push({id:'bubble:'+tab+':'+index,system:'Alchemy',name:v.bubbleName.replaceAll('_',' '),key:'CauldronInfo',tab,index,level:l,target,costs,effort:2,notes:'Upgrade on a matching class; confirm real discounted costs and atom eligibility.'})
 }
 }
 for(const [tab,category] of ['combat','skills','misc'].entries()){
 for(const [idx,v] of Object.entries(catalog.stamps[category]||{})){
 const index=Number(idx),l=number(stamps?.[tab]?.[index]),cap=number(limits?.[tab]?.[index]);
 if(!(l>0)||!(cap>l)||!/dmg|base(str|agi|wis|luk|hp|mp)|allstat|speed|crit/i.test(v.stat||''))continue;
 const target=Math.min(cap,l+step);let cost=0;for(let k=l;k<target;k++)cost+=coinsCost(v,k);
 results.push({id:'stamp:'+tab+':'+index,system:'Stamps',name:v.displayName.replaceAll('_',' '),key:raw.StampLv!==undefined?'StampLv':'StampLevel',tab,index,level:l,target,costs:{Coins:{name:'Coins (copper units)',amount:cost}},effort:2,notes:'Spend coins within the existing stamp cap; cap-raising upgrades are not modeled.'})
 }
 }
 return results;
}
export function evaluateCost(costs,stock,rates,effort,completeChest=false){
 let unknown=false,missingRate=false,shortage=false,wait=0,burden=0;
 const details=Object.entries(costs).map(([id,c])=>{
 const held=number(stock[id])??(completeChest&&!/^(Liquid|SailTr|W[67]item|Bits|Coins)/.test(id)?0:null);
 if(held===null||!Number.isFinite(c.amount)){unknown=true;return {...c,id,held,missing:null}}
 const missing=Math.max(0,c.amount-held); const rate=number(rates[id]); if(missing>0){shortage=true;if(!(rate>0))missingRate=true;else wait+=missing/rate*60;}
 burden+=c.amount/Math.max(held,1);
 return {...c,id,held,missing};
 });
 return {details,affordability:unknown?'Unknown':shortage?'Missing resources':'In stock',eta:unknown||missingRate?null:effort+wait,burden:unknown?null:burden};
}
export function rank(rows,mode){
 const score=r=>mode==='gain'?r.gain:mode==='time'?r.eta===null?null:r.gain/Math.max(1,r.eta):mode==='resource'?r.burden===null?null:r.gain/(1+r.burden):r.eta===null?null:r.gain/(r.effort+0.1*Math.max(0,r.eta-r.effort));
 return rows.map(r=>({...r,score:score(r)})).sort((a,b)=>(b.score??-Infinity)-(a.score??-Infinity)||b.gain-a.gain);
}
