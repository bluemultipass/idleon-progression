import { buildGameState } from '@engine/state';
import { makeCtx } from '@engine/ctx';
import { DamageDealed } from '@engine/njs/DamageDealed';
import { candidates, changeLevel, decode, inventory, number, evaluateCost } from './core.mjs';
let save:any,catalog:any;
const emit=(type:string,payload:any)=>self.postMessage({type,...payload});
function max(env:any,player:number,map:number){
 const state=buildGameState(env),ctx=makeCtx(state,{player,map});
 return DamageDealed(ctx,'Max');
}
self.onmessage=async({data:m})=>{
 try{
  if(m.type==='load'){
   if(!m.save?.data||!Array.isArray(m.save.charNames)||!m.save.charNames.length)throw Error('Expected Idleon Toolbox Copy for Support JSON (data + charNames). Raw/partial exports are not yet supported.');
   save=m.save; catalog??=await fetch('./catalog.json').then(r=>{if(!r.ok)throw Error('Catalog unavailable. Run npm run build.');return r.json()});
   const inv=inventory(save.data);
   emit('loaded',{names:save.charNames,maps:save.charNames.map((_:any,i:number)=>number(decode(save.data['CurrentMap_'+i]))??0),...inv});
  }
  if(m.type==='run'){
   if(!save)throw Error('Import a save first.');
   const {player,map,step,factor,stock,rates,completeChest}=m;
   if(map===43||map===306)throw Error('Special arena/Clamworks maps are excluded. Choose a normal combat map.');
   const baseline=max(save,player,map);
   if(!(baseline>0))throw Error('Baseline damage must be positive. Dungeon/runtime damage not supported.');
   emit('baseline',{baseline});
   const all=candidates(save,catalog,step,factor),rows:any[]=[],failures:any[]=[];
   for(let i=0;i<all.length;i++){
    const c=all[i];
    try{
     const next=max(changeLevel(save,c.key,c.tab,c.index,c.target),player,map),gain=(next/baseline-1)*100;
     if(gain>1e-8)rows.push({...c,gain,next,...evaluateCost(c.costs,stock,rates,c.effort,completeChest)});
    }catch(e){failures.push({name:c.name,error:String(e)})}
    emit('progress',{done:i+1,total:all.length});
   }
   emit('result',{rows,failures,total:all.length});
  }
 }catch(e){emit('error',{message:e instanceof Error?e.message:String(e)})}
};
