// A mechanic adapter declares a family, data dependencies and a generator of isolated upgrade specs.
// Add adapters here, not to the damage formula. Every spec is simulated by the same pinned engine.
import {decode,number,upgradeSpecs,evaluateCost} from './core.mjs';
const val=(raw,key,path)=>{let x=decode(raw[key]);for(const i of path)x=x?.[i];return number(x)};
const clean=x=>String(x??'').replaceAll('_',' ');
const cost=(id,name,amount)=>({[id]:{name,amount}});
const optKey=raw=>raw.OptLacc!==undefined?'OptLacc':'OptionsListAccount';
const spec=(id,system,name,key,path,level,cap,costAt,notes,conditional=false)=>({id,system,name,key,path,level,cap,costAt,notes,conditional});
const relevant=(calls,name,arg)=>calls.some(c=>c.name===name&&(arg===undefined||c.args[0]===arg));
const match=(calls,name,...args)=>calls.some(c=>c.name===name&&args.every((v,i)=>v===c.args[i]));
const VIAL_CAP=13;
function vialSpecs({raw,catalog,calls}){
 const out=[];
 for(const [index,v] of Object.entries(catalog.vials??{})){
  const i=Number(index),level=val(raw,'CauldronInfo',[4,i]); if(!v.name||!(level>0&&level<VIAL_CAP))continue;
  // A maxed vial can strengthen other vials via Rift mastery, even if its own effect is unrelated.
  if(!relevant(calls,'DNSM.AlchVials',v.stat)&&level!==12)continue;
  const req=(v.itemReq??[]).filter(x=>x.rawName&&!['Blank','ERROR'].includes(x.rawName));if(!req.length)continue;
  out.push(spec('vial:'+i,'Vials',clean(v.name),'CauldronInfo',[4,i],level,VIAL_CAP,l=>{
   const row=catalog.vialCosts?.find(x=>Number(x.level)===l+1);
   return Object.fromEntries(req.map(x=>[x.rawName,{name:clean(x.name??x.rawName),amount:row?Number(/^Liquid/.test(x.rawName)?row.liquid:row.materials):Infinity}]));
  },'Upgrade the discovered vial in Alchemy. Nominal material and liquid costs; unlocking new vials is not modeled.'));
 }return out
}
function majikSpecs({raw,catalog,calls}){
 const out=[];for(const [tree,list] of (catalog.cosmoUpgrades??[]).entries())for(const [i,v] of list.entries()){
  const l=val(raw,'Holes',[4+tree,i]),cap=number(catalog.holesInfo?.[56+tree]?.[i]);if(l===null||cap===null||cap<l||!v.name||/Confused/.test(v.name)||!match(calls,'Holes','CosmoBonusQTY',tree,i))continue;
  // Toolbox displays maxLevel=raw cap+1. Use that cap; point availability not verified.
  if(l>=cap+1)continue;
  out.push(spec('majik:'+tree+':'+i,'Hole / Majiks',clean(v.name),'Holes',[4+tree,i],l,cap+1,()=>cost('MajikPoints','Unspent Majik points',1),'Spend a Conjuror Majik point in the indicated tree. Point balance, tree eligibility and respec rules are not verified.',true));
 }return out
}
function schematicSpecs({raw,catalog,calls}){
 const out=[],engineer=val(raw,'Holes',[1,1]);if(!(engineer>0))return out;
 const order=catalog.holesInfo?.[40]??[],wish=val(raw,'Holes',[21,5])??0;
 for(const [pos,id] of order.entries()){
  const i=Number(id),v=catalog.holesBuildings?.[i],l=val(raw,'Holes',[13,i]);if(!v?.name||l!==0||!match(calls,'Holes','B_UPG',i))continue;
  // Conservative subset of available schematics; Toolbox describes three per Engineer level plus milestones.
  if(pos>=Math.min(105,3*engineer))continue;
  const x2=Number(v.x2),discount=Math.max(.01,.85**wish),amount=Number(v.x4)===1?discount*Number(v.x3):x2<10?50*discount*1.28**(pos+Math.floor(pos/2.7)):x2<20?50*discount*1.28**(pos-16+Math.floor((pos-16)/2.7))*1.23**Math.min(Math.max(0,(pos-16)/2),14):40*discount*1.34**(pos-54+Math.floor((pos-54)/2.7))*1.26**Math.min(Math.max(0,(pos-54)/2),14);
  out.push(spec('schematic:'+i,'Hole / Schematics',clean(v.name),'Holes',[13,i],0,1,()=>cost('HoleSediment'+x2,'Well resource '+x2,amount),'Create this Engineer schematic; check visibility and price in game. Resource cost mirrors Toolbox’s BuildCost formula.',true));
 }return out
}
function fountainSpecs({raw,catalog,calls}){
 const out=[];for(const [t,list] of (catalog.holeFountUpg??[]).entries())for(const [i,v] of list.entries()){
  const l=val(raw,'Holes',[31,t,i]),pr=Number(v.prereqIndex);if(l===null||l<0||l>=10||!v.name||!match(calls,'Holes2','Fountain_BonTOT',t,i))continue;
  if(t>0&&!(val(raw,'Holes',[31,t-1,0])>0))continue;
  if(pr!==-1&&!(val(raw,'Holes',[31,t,pr])>=(t===0&&[14,2].includes(i)?1:10)))continue;
  const base=Number(v.baseCost),multi=Number(v.costMulti),currency=Number(v.currencyType);if(!(base>0&&multi>0&&currency>=0))continue;
  out.push(spec('fountain:'+t+':'+i,'Hole / Fountain',clean(v.name),'Holes',[31,t,i],l,10,n=>cost('FountainCurrency'+currency,['Bronze','Silver','Gold','Dollar','Credit','Treasury','Moolah','Shilling','Greane'][currency]??'Fountain currency',base===1?(n+base)*multi**n:base*multi**n),'Purchase at the Fountain; modeled prerequisites and level 10 cap. Marbleization not included.'));
 }return out
}
function coveSpecs({raw,catalog,calls}){
 const out=[],key=optKey(raw),r=catalog.randomList2??[],discount=val(raw,key,[637]);
 for(const [i,name] of (r[11]??[]).entries()){
  if(i>=24||!name||!match(calls,'Holes2','Cglunko_upgBon',i))continue;
  const l=val(raw,key,[630+i]),shape=Math.floor(i%12/2)+6*Math.floor(i/12),held=val(raw,key,[654+shape]),base=Number(r[14]?.[i]);if(l===null||!(held>0)||!(base>0))continue;
  const multi=1/(1+(discount??0)*Number(r[13]?.[7]??0)/100);
  out.push(spec('cove:'+i,'Hole / Cove',clean(name),key,[630+i],l,Infinity,n=>{const a=(base**n+n)*multi*(i%2?5:1);return cost('CoveShape'+shape,'Gooey shape '+(shape+1),a<1e6?Math.floor(Math.max(1,a)):a)},'Purchase the Cove upgrade using its shape currency. Conservative cost excludes daily study discount; no verified level cap.'));
 }return out
}
function arcadeSpecs({raw,catalog,calls}){
 const out=[];for(const [i,v] of (catalog.arcadeShop??[]).entries()){
  const l=val(raw,'ArcadeUpg',[i]);if(l===null||l<0||l>=100||!v?.effect||/who_knows/i.test(v.effect)||!match(calls,'ArcadeBonus',i))continue;
  out.push(spec('arcade:'+i,'Arcade',clean(v.effect.replace(/^[^A-Za-z]*/,'')).replaceAll('{','').replaceAll('}',''),'ArcadeUpg',[i],l,100,n=>cost('ArcadeGold','Gold balls',Math.round(i===39?5+3*n:[51,54,999].includes(i)?10+5*n+n**1.43:i>=70?20+10*n+n**1.92:i>=62?20+10*n+n**1.69:i>=55&&i!==60&&i!==61?20+10*n+n**1.83:5+3*n+n**1.3)),'Buy in Arcade Shop when offered; nominal cost without Arcade Stamp discount. Rotation eligibility not confirmed.',true));
 }return out
}
function talentSpecs({raw,catalog,calls,player}){
 const out=[],key='SL_'+player,capKey='SM_'+player,seen=new Set();
 for(const list of Object.values(catalog.talents??{}))for(const t of Object.values(list??{})){
  const i=Number(t.skillIndex),l=val(raw,key,[i]),cap=val(raw,capKey,[i]);
  if(!Number.isInteger(i)||seen.has(i)||!(l>0&&cap>l)||!t.name||!(/damage|weapon.power|total.str|total.agi|total.wis|total.luk|all.stat|max.hp|max.mp|movement.speed/i.test(t.description??'')||/weapon.power|damage/i.test(t.name)))continue;
  if(!calls.some(c=>c.name==='GetTalentNumber'&&c.args[1]===i))continue;
  seen.add(i);
  out.push(spec('talent:'+i,'Talents',clean(t.name),key,[i],l,cap,()=>cost('TalentPoints','Talent points in the corresponding tab',1),'Spend points in the current talent preset, within its saved talent cap. Available points and tab eligibility are not established; respec trade-offs not modeled.',true));
 }return out
}
function cardSpecs({raw,catalog,calls,player}){
 const out=[],cards=decode(raw.Cards0),equipped=decode(raw['CardEquip_'+player]);if(!cards||!Array.isArray(equipped))return out;
 const rift=calls.find(c=>c.name==='RiftStuff'&&c.args[0]==='5starCards')?.value??0,spelunk=calls.find(c=>c.name==='Spelunk'&&c.args[0]==='6starCards')?.value??0,tiers=Math.round(4+rift+spelunk);
 for(const id of new Set([...equipped,'w5b2','fallEvent2','Crystal6'])){
  const d=catalog.cards?.[id],copies=number(cards[id]),lv=calls.find(c=>c.name==='RunCodeOfTypeXforThingY'&&c.args[0]==='CardLv'&&c.args[1]===id)?.value;
  if(!d?.displayName||!(copies>0)||!(lv>=1&&lv<=tiers)||!(d.perTier>0))continue;
  const f=lv-1,target=Math.floor(id==='Boss3B'?1.5*(f+1+Math.floor(f/3))**2:Number(d.perTier)*(f+1+Math.floor(f/3)+16*Math.floor(f/4)+100*Math.floor(f/5))**2)+1;
  if(target<=copies)continue;
  const c=spec('card:'+id,'Cards',clean(d.displayName),'Cards0',[id],copies,target,null,'Collect enough copies for the next natural card star; equipped or direct-effect cards only. Collect the missing copies in game.');
  out.push({...c,unit:'copies',targets:[target],costFor:n=>cost('CardCopies:'+id,clean(d.displayName)+' copies',n-copies)});
 }return out
}
function saltSpecs({raw,catalog,calls}){
 const out=[],unlocked=val(raw,'TowerInfo',[catalog.towers?.Salt_Lick?.index??3]);if(!(unlocked>0))return out;
 for(const [i,v] of (catalog.saltLicks??[]).entries()){
  const l=val(raw,'SaltLick',[i]),cap=Number(v.maxLevel);
  if(l===null||l>=cap||i>=unlocked||!v.rawName||!match(calls,'SaltLick',i))continue;
  out.push(spec('salt:'+i,'Salt Lick',clean(v.name),'SaltLick',[i],l,cap,n=>cost(v.rawName,clean(v.name),Math.floor(Number(v.baseCost)*Number(v.increment)**n)),'Purchase at the Salt Lick. Building unlock and base cap checked; refinery-held salts excluded from inventory.'));
 }return out
}
function atomSpecs({raw,catalog,calls}){
 const out=[];if(!(val(raw,'TowerInfo',[8])>0))return out;
 for(const [i,v] of (catalog.atomsInfo??[]).entries()){
  const l=val(raw,'Atoms',[i]);if(i>=11||l===null||l>=20||!v?.name||!match(calls,'AtomCollider','AtomBonuses',i))continue;
  out.push(spec('atom:'+i,'Atoms',clean(v.name),'Atoms',[i],l,20,n=>{const a=(Number(v.x3)+Number(v.x1)*n)*Number(v.x2)**n;return cost('AtomParticles','Particles',a<1e6?Math.floor(a):a)},'Buy at Atom Collider. Base cap of 20 only; nominal cost omits discounts.'));
 }return out
}
function vaultSpecs({raw,catalog,calls}){
 const out=[],list=decode(raw.UpgVault);if(!Array.isArray(list))return out;
 const total=list.reduce((sum,l)=>sum+(number(l)??0),0);
 for(const [i,v] of (catalog.upgradeVault??[]).entries()){
  const l=number(list[i]),cap=Number(v.maxLevel);if(l===null||!(cap>l)||!v.name||total<Number(v.unlockLevel)||!match(calls,'Summoning','VaultUpgBonus',i))continue;
  if(!/damage|weapon.power|all.stat|total.str|total.agi|total.wis|total.luk|max.hp|max.mp|movement.speed/i.test(v.description??'')&&![32,61,89].includes(i))continue;
  out.push(spec('vault:'+i,'Upgrade Vault',clean(v.name),'UpgVault',[i],l,cap,n=>cost('Coins','Coins (copper units)',Math.pow(1.1,Math.max(0,i-61))*(n+(Number(v.x1)+n)*Number(v.x2)**n)),'Purchase in Upgrade Vault. Base unlock and cap checked; nominal costs omit discounts and extra cap sources.'));
 }return out
}
export const MECHANICS=[
 {id:'bubbles',family:'Alchemy',systems:['Alchemy'],generate:({save,catalog,factor})=>upgradeSpecs(save,catalog,factor).filter(x=>x.system==='Alchemy'),coverage:'Partial — unlocked damage-related bubbles; nominal costs'},
 {id:'stamps',family:'Stamps',systems:['Stamps'],generate:({save,catalog,factor})=>upgradeSpecs(save,catalog,factor).filter(x=>x.system==='Stamps'),coverage:'Partial — current caps only'},
 {id:'vials',family:'Alchemy',systems:['Vials'],generate:vialSpecs,coverage:'Partial — discovered vials; no unlock rolls'},
 {id:'majiks',family:'The Hole',systems:['Hole / Majiks'],generate:majikSpecs,coverage:'Conditional — point balance and eligibility unknown'},
 {id:'schematics',family:'The Hole',systems:['Hole / Schematics'],generate:schematicSpecs,coverage:'Conditional — Engineer visibility needs confirmation'},
 {id:'fountain',family:'The Hole',systems:['Hole / Fountain'],generate:fountainSpecs,coverage:'Partial — found upgrade prerequisites; no marbleization'},
 {id:'cove',family:'The Hole',systems:['Hole / Cove'],generate:coveSpecs,coverage:'Partial — saved shapes; nominal price'},
 {id:'talents',family:'Talents',systems:['Talents'],generate:talentSpecs,coverage:'Conditional — saved caps; unspent points not verified'},
 {id:'cards',family:'Cards',systems:['Cards'],generate:cardSpecs,coverage:'Partial — equipped/direct cards at next natural star; rate unknown'},
 {id:'salt',family:'Construction and salts',systems:['Salt Lick'],generate:saltSpecs,coverage:'Partial — saved building unlock and base cap'},
 {id:'atoms',family:'Atom Collider',systems:['Atoms'],generate:atomSpecs,coverage:'Partial — base 11 atoms and level 20 only; nominal costs'},
 {id:'vault',family:'Summoning / Vault / Grimoire / Tome',systems:['Upgrade Vault'],generate:vaultSpecs,coverage:'Partial — damage-related vault upgrades, base caps and nominal prices'},
 {id:'arcade',family:'Arcade',systems:['Arcade'],generate:arcadeSpecs,coverage:'Conditional — shop rotation and discounts not confirmed'}
];
export function mechanicStocks(raw){
 const h=decode(raw.Holes),opts=decode(raw[optKey(raw)]),stock={};
 const put=(key,v)=>{const n=number(v);if(n!==null&&n>=0)stock[key]=n};
 for(let i=0;i<40;i++)put('HoleSediment'+i,h?.[9]?.[i]);
 for(let i=0;i<9;i++)put('FountainCurrency'+i,h?.[9]?.[30+i]);
 for(let i=0;i<12;i++)put('CoveShape'+i,opts?.[654+i]);put('ArcadeGold',opts?.[75]);put('AtomParticles',decode(raw.Divinity)?.[39]);return stock
}
export function readCalls(cache){
 const out=[];for(const [key,value] of cache){const match=/^\d+\|\d+\|([^[]+)(\[.*\])$/.exec(key);if(!match)continue;try{out.push({name:match[1],args:JSON.parse(match[2]),value})}catch{}}
 return out
}
const familyRules=[
 [/Holes|Holes2/,'The Hole'],[/Alch|Cauldron/,'Alchemy'],[/Stamp/,'Stamps'],[/Arcade/,'Arcade'],[/Talent/,'Talents'],[/Card/,'Cards'],[/TotalStats|EtcBonuses|GetSetBonus|Obol|Gallery/,'Equipment and stats'],[/Meal|Cooking|Kitchen/,'Cooking'],[/Sailing|Artifact/,'Sailing'],[/Divinity/,'Divinity'],[/Atom/,'Atom Collider'],[/Salt|Refinery/,'Construction and salts'],[/Labb|Mainframe|chipBonuses/,'Laboratory'],[/Companion|haveBan/,'Companions and bundles'],[/Gaming/,'Gaming'],[/Farming/,'Farming'],[/Ninja/,'Sneaking'],[/Rift/,'Rift'],[/Summoning/,'Summoning / Vault / Grimoire / Tome'],[/Windwalker|Compass/,'Compass'],[/Arcane/,'Arcane'],[/Minehead/,'Minehead'],[/Spelunk/,'Spelunking'],[/Research|Stuff2/,'Research / Resource Fund'],[/Bubba/,'Bubba'],[/Breeding/,'Breeding'],[/Sushi/,'Sushi'],[/RoyalG/,'Royal Guardian'],[/Jelly/,'Jelly operation'],[/Thingies/,'Coral Reef / account mechanics'],[/Dream/,'Equinox'],[/Barrel|Guild|Bribe/,'Guild / bribes'],[/BoxReward/,'Post office'],[/StarSign/,'Star signs'],[/Food/,'Food'],[/Shrine/,'Shrines'],[/prayers/,'Prayers'],[/Achieve/,'Achievements'],[/FamBonus/,'Family bonuses']
];
export function familyOf(name){return familyRules.find(([re])=>re.test(name))?.[1]??'Unclassified / derived engine calls'}
export function coverageReport(catalog,calls,specs,rows=[],adapterErrors=[]){
 const groups=new Map(),get=f=>{if(!groups.has(f))groups.set(f,{family:f,direct:[],observed:[],adapters:[],candidateTypes:0,positiveTypes:0});return groups.get(f)};
 for(const name of catalog.damageCalls??[]){const g=get(familyOf(name));if(!g.direct.includes(name))g.direct.push(name)}
 for(const call of calls){const g=get(familyOf(call.name));if(!g.observed.includes(call.name))g.observed.push(call.name)}
 for(const m of MECHANICS){const g=get(m.family);g.adapters.push({id:m.id,coverage:m.coverage,error:adapterErrors.find(e=>e.id===m.id)?.message});g.candidateTypes+=specs.filter(x=>m.systems.includes(x.system)).length;g.positiveTypes+=new Set(rows.filter(x=>m.systems.includes(x.system)).map(x=>x.id)).size}
 return [...groups.values()].sort((a,b)=>a.family.localeCompare(b.family))
}
export function registrySpecs(context,adapterErrors=[]){
 const specs=[];
 for(const m of MECHANICS){try{specs.push(...m.generate(context))}catch(e){adapterErrors.push({id:m.id,message:e instanceof Error?e.message:String(e)})}}
 return specs;
}
export function candidateEvaluation(c,stock,rates,completeChest){
 const adjusted={...stock};for(const id of Object.keys(c.costs))if(id.startsWith('CardCopies:'))adjusted[id]??=0;
 const evaluation=evaluateCost(c.costs,adjusted,rates,c.effort,completeChest);
 if(!c.conditional)return evaluation;
 return {...evaluation,affordability:'Check availability',eta:null,stockStatus:evaluation.affordability}
}
