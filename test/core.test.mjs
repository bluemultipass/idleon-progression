import test from 'node:test';import assert from 'node:assert/strict';import {changeLevel,inventory,bubbleCost,coinsCost,evaluateCost,rank} from '../src/core.mjs';
test('save mutation preserves original and encoding',()=>{const s={data:{CauldronInfo:'[[1,2]]'}};assert.deepEqual(JSON.parse(changeLevel(s,'CauldronInfo',0,1,7).data.CauldronInfo),[[1,7]]);assert.equal(s.data.CauldronInfo,'[[1,2]]')});
test('inventory aggregates stacks and coins',()=>assert.deepEqual(inventory({ChestOrder:['Copper','Copper'],ChestQuantity:[3,5],MoneyBANK:5,Money_0:2}).bal,{Copper:8,Coins:7}));
test('unknown cost stays unknown and known balances determine stock',()=>{const cost={Copper:{name:'Copper',amount:100}};assert.equal(evaluateCost(cost,{}, {},2).affordability,'Unknown');assert.equal(evaluateCost(cost,{Copper:40},{},2).affordability,'Missing resources');assert.equal(evaluateCost(cost,{Copper:100},{},2).affordability,'In stock');assert.equal(evaluateCost(cost,{Copper:100},{},2).burden,1)});
test('cost formulas basic checks',()=>{const t={liquidStep:20,lowRate:1.35,lowDecay:.3,lowOffset:50,highAboveIndex:14,max:1e9};assert.equal(bubbleCost(t,1,40,5,'Liquid1'),7);assert.equal(bubbleCost(t,1,0,100,'Copper'),100);assert.equal(coinsCost({baseCoinCost:10,powCoinBase:1.2,reqItemMultiplicationLevel:5},0),10)});
test('rank marginal, affordable and resource efficiency distinctly',()=>{const rows=[{id:'a',gain:20,burden:4,affordability:'Missing resources',marginal:false},{id:'b',gain:2,burden:.1,affordability:'In stock',marginal:true}];assert.equal(rank(rows,'resource')[0].gain,2);assert.equal(rank(rows,'gain')[0].gain,20);assert.equal(rank(rows,'marginal').length,1);assert.equal(rank(rows,'maxAffordable').length,1)});
test('automatic quantities include exact affordable breakpoint and stamp cap',async()=>{
 const {automaticCandidates}=await import('../src/core.mjs');
 const save={data:{CauldronInfo:[[0,1]],StampLv:[[1]],StampLvM:[[4]]}};
 const catalog={bubbles:{power:{b:{bubbleIndex:'b1',bubbleName:'DAMAGE',desc:'damage',itemReq:[{rawName:'Liquid1',baseCost:10,name:'Liquid'}]}}},stamps:{combat:{0:{displayName:'POW',stat:'dmg',baseCoinCost:10,powCoinBase:1.2,reqItemMultiplicationLevel:5}}},table:{liquidStep:20}};
 const list=automaticCandidates(save,catalog,1,{Liquid1:35,Coins:10000},{},true);
 const affordable=list.find(r=>r.id==='bubble:0:1'&&r.target===4);
 assert.equal(affordable.costs.Liquid1.amount,30);
 assert.ok(list.some(r=>r.id==='stamp:0:0'&&r.target===4));
 assert.ok(list.filter(r=>r.id==='stamp:0:0').every(r=>r.target<=4));
});
test('best quantity changes with objective and retains alternatives',async()=>{
 const {bestPerUpgrade}=await import('../src/core.mjs');
 const rows=[{id:'a',target:2,gain:2,eta:2,effort:2,burden:.1},{id:'a',target:10,gain:4,eta:100,effort:2,burden:5},{id:'b',target:2,gain:1,eta:2,effort:2,burden:.2}];
 assert.equal(bestPerUpgrade(rows,'resource')[0].target,2);
 assert.equal(bestPerUpgrade(rows,'gain')[0].target,10);
 assert.equal(bestPerUpgrade(rows,'gain')[0].alternatives.length,1);
});
test('stale or incomplete worker responses fail with a clear import error',async()=>{
 const {IMPORT_PROTOCOL,validateImportResponse}=await import('../src/core.mjs');
 const good={protocol:IMPORT_PROTOCOL,names:['Example'],maps:[1],mapOptions:[{index:1,name:'Example',world:1}],bal:{}};
 assert.doesNotThrow(()=>validateImportResponse(good));
 assert.throws(()=>validateImportResponse({...good,mapOptions:undefined}),/versions do not match/);
 assert.throws(()=>validateImportResponse({...good,protocol:1}),/versions do not match/);
 assert.throws(()=>validateImportResponse({...good,maps:[]}),/incomplete account information/);
});

test('adaptive search exceeds old 100-level cap and finds exact multi-resource boundary',async()=>{const {automaticCandidates}=await import('../src/core.mjs');const spec={id:'a',level:10,cap:Infinity,costAt:()=>({Copper:{name:'Copper',amount:3},Liquid1:{name:'Liquid',amount:2}})};const rows=automaticCandidates({}, {},1,{Copper:10000,Liquid1:2468},{},true,[spec]);const boundary=rows.find(x=>x.affordableBoundary);assert.equal(boundary.target,1244);assert.equal(boundary.costs.Copper.amount,3702);assert.ok(rows.some(x=>x.marginal));});
test('unknown search is explicitly limited and no false affordable boundary',async()=>{const {automaticCandidates}=await import('../src/core.mjs');const rows=automaticCandidates({}, {},1,{}, {},false,[{id:'a',level:0,cap:Infinity,costAt:()=>({Unknown:{name:'Unknown',amount:1}})}]);assert.ok(rows.every(x=>x.searchTruncated&&!x.affordableBoundary));});
