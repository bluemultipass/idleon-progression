import test from 'node:test';
import assert from 'node:assert/strict';
import {automaticCandidates,applyCandidate,evaluateCost} from '../src/core.mjs';
import {readCalls,registrySpecs,coverageReport,mechanicStocks,candidateEvaluation} from '../src/mechanics.mjs';
test('three-dimensional save edits preserve encoding and other tiers',()=>{
 const s={data:{Holes:JSON.stringify(Array.from({length:32},(_,i)=>i===31?[[1],[2]]:[]))}};
 const r=applyCandidate(s,{key:'Holes',path:[31,1,0],target:4});
 assert.equal(JSON.parse(r.data.Holes)[31][1][0],4);
 assert.equal(JSON.parse(s.data.Holes)[31][1][0],2);
});
test('registry uses vial costs and observed effect ids, with bounded cap',()=>{
 const raw={CauldronInfo:[[],[],[],[],[11]],OptLacc:[]},save={data:raw};
 const catalog={bubbles:{},stamps:{},vials:{0:{name:'Weapon vial',stat:'WeaponPOW',itemReq:[{rawName:'Copper'},{rawName:'Liquid1'}]}},vialCosts:[{level:12,materials:100,liquid:33},{level:13,materials:1000,liquid:36}]};
 const calls=[{name:'DNSM.AlchVials',args:['WeaponPOW'],value:1}];
 const specs=registrySpecs({save,raw,catalog,calls,factor:1,player:0});
 const rows=automaticCandidates(save,catalog,1,{Copper:1e5,Liquid1:100},{},true,specs);
 assert.equal(rows.length,2);assert.equal(rows[1].target,13);assert.equal(rows[1].costs.Copper.amount,1100);assert.equal(rows[1].costs.Liquid1.amount,69);
});
test('coverage preserves new unknown engine dependency and flags conditional action',()=>{
 const calls=readCalls(new Map([['0|1|FutureWorldBonus[5]',10],['0|1|Holes["CosmoBonusQTY",2,4]',5]]));
 assert.equal(calls.length,2);
 const groups=coverageReport({damageCalls:['FutureWorldBonus']},calls,[]);
 assert.ok(groups.some(g=>g.direct.includes('FutureWorldBonus')&&!g.adapters.length));
 assert.ok(groups.some(g=>g.family==='The Hole'));
 const c={conditional:true,costs:{MajikPoints:{name:'Points',amount:1}},effort:2};
 assert.equal(candidateEvaluation(c,{MajikPoints:3},{},true).affordability,'Check availability');
 assert.equal(candidateEvaluation(c,{MajikPoints:3},{},true).eta,null);
 assert.equal(evaluateCost(c.costs,{}, {},2,true).affordability,'Unknown');
});
test('new registry currencies are read from the account rather than chest',()=>{
 const h=Array.from({length:10},()=>[]);h[9][31]=44;
 const opts=Array(666).fill(0);opts[75]=50;opts[654]=7;
 const s=mechanicStocks({Holes:JSON.stringify(h),OptLacc:JSON.stringify(opts)});
 assert.equal(s.FountainCurrency1,44);assert.equal(s.CoveShape0,7);assert.equal(s.ArcadeGold,50);
});
test('card copy action spends the incremental copies, not current count',()=>{
 const raw={Cards0:{x:11},CardEquip_0:['x']},save={data:raw};
 const catalog={bubbles:{},stamps:{},cards:{x:{displayName:'Example',perTier:5}}};
 const calls=[{name:'RunCodeOfTypeXforThingY',args:['CardLv','x'],value:2}];
 const specs=registrySpecs({save,raw,catalog,calls,factor:1,player:0});
 const card=automaticCandidates(save,catalog,1,{}, {},true,specs).find(x=>x.system==='Cards');
 assert.equal(card.target,21);assert.equal(card.costs['CardCopies:x'].amount,10);
 assert.equal(applyCandidate(save,card).data.Cards0.x,21);
 assert.equal(candidateEvaluation(card,{}, {'CardCopies:x':10},true).eta,62);
});
test('affordable efficiency prioritizes verified stock without time estimates',async()=>{
 const {rank}=await import('../src/core.mjs');
 const rows=[{id:'unknown',gain:100,burden:null,affordability:'Check availability'},{id:'a',gain:5,burden:0.5,affordability:'In stock',eta:null},{id:'short',gain:50,burden:1.2,affordability:'Missing resources'},{id:'b',gain:4,burden:0.1,affordability:'In stock',eta:null}];
 assert.deepEqual(rank(rows,'affordable').map(x=>x.id),['b','a','short','unknown']);
});
test('salt, atom, and vault adapters honor base caps and account prerequisites',()=>{
 const raw={TowerInfo:Array(9).fill(15),SaltLick:[1],Atoms:[1],UpgVault:[1]},save={data:raw};
 const catalog={bubbles:{},stamps:{},saltLicks:[{name:'Salt',rawName:'Salt',baseCost:10,increment:2,maxLevel:3}],atomsInfo:[{name:'Atom',x1:1,x2:2,x3:2}],upgradeVault:[{name:'Damage',description:'Damage',maxLevel:4,unlockLevel:0,x1:8,x2:2}]};
 const calls=[{name:'SaltLick',args:[0]},{name:'AtomCollider',args:['AtomBonuses',0]},{name:'Summoning',args:['VaultUpgBonus',0]}];
 const specs=registrySpecs({save,raw,catalog,calls,factor:1,player:0});
 assert.equal(specs.find(x=>x.system==='Salt Lick').costAt(1).Salt.amount,20);
 assert.equal(specs.find(x=>x.system==='Atoms').costAt(1).AtomParticles.amount,6);
 assert.equal(specs.find(x=>x.system==='Upgrade Vault').costAt(1).Coins.amount,19);
 assert.equal(specs.find(x=>x.system==='Atoms').cap,20);
});
