import { buildGameState } from '@engine/state';
import { makeCtx } from '@engine/ctx';
import { MapDispName, MapAFKtarget, MONSTERS } from '@engine/data';
import { DamageDealed } from '@engine/njs/DamageDealed';
import { IMPORT_PROTOCOL, automaticCandidates, applyCandidate, decode, inventory, number } from './core.mjs';
declare const __CATALOG_URL__: string;
import { mechanicStocks,readCalls,registrySpecs,coverageReport,candidateEvaluation } from './mechanics.mjs';
let save:any,catalog:any;
const skip=new Set(['','PlayerSelect','Z','Nothing','Filler','Unused','fillername']);
const mapOptions=(MapDispName as string[]).flatMap((name,index)=>!name||skip.has(name)||name.startsWith('Tutorial')||index===43||index===306||!Object.hasOwn(MONSTERS,String(MapAFKtarget[index]))?[]:[{index,name:name.replaceAll('_',' '),world:Math.floor(index/50)+1}]);
const emit=(type:string,payload:any)=>self.postMessage({type,...payload});
function max(env:any,player:number,map:number){
 const state=buildGameState(env),ctx=makeCtx(state,{player,map});
 return DamageDealed(ctx,'Max');
}
self.onmessage=async({data:m})=>{
 try{
  if(m.type==='load'){
   if(!m.save?.data||!Array.isArray(m.save.charNames)||!m.save.charNames.length)throw Error('Expected Idleon Toolbox Copy for Support JSON (data + charNames). Raw/partial exports are not yet supported.');
   save=m.save; catalog??=await fetch(__CATALOG_URL__).then(r=>{if(!r.ok)throw Error('Catalog unavailable. Run npm run build.');return r.json()});
   const inv=inventory(save.data);
   emit('loaded',{protocol:IMPORT_PROTOCOL,names:save.charNames,mapOptions,maps:save.charNames.map((_:any,i:number)=>number(decode(save.data['CurrentMap_'+i]))??0),...inv,bal:{...inv.bal,...mechanicStocks(save.data)}});
  }
  if(m.type==='run'){
   if(!save)throw Error('Import a save first.');
   const {player,map,factor,stock,rates,completeChest}=m;
   if(!mapOptions.some(m=>m.index===map))throw Error('Choose a supported map.');
   const state=buildGameState(save),ctx=makeCtx(state,{player,map}),baseline=DamageDealed(ctx,'Max');
   if(!(baseline>0))throw Error('Baseline damage must be positive. Dungeon/runtime damage not supported.');
   emit('baseline',{baseline});
   const calls=readCalls(ctx.cache),adapterErrors:any[]=[],specs=registrySpecs({save,raw:save.data,catalog,calls,factor,player},adapterErrors),all=automaticCandidates(save,catalog,factor,stock,rates,completeChest,specs),rows:any[]=[],failures:any[]=[];
   for(let i=0;i<all.length;i++){
    const c=all[i];
    try{
     const next=max(applyCandidate(save,c),player,map),gain=(next/baseline-1)*100;
     if(gain>1e-8)rows.push({...c,gain,next,...candidateEvaluation(c,stock,rates,completeChest)});
    }catch(e){failures.push({name:c.name,error:String(e)})}
    emit('progress',{done:i+1,total:all.length});
   }
   emit('result',{rows,failures:[...failures,...adapterErrors.map(e=>({name:e.id,error:e.message}))],total:all.length,coverage:coverageReport(catalog,calls,specs,rows,adapterErrors)});
  }
 }catch(e){emit('error',{message:e instanceof Error?e.message:String(e)})}
};
