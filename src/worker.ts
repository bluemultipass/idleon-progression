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
// Each child owns its own independent engine contexts. No mutable cache is shared.
function evaluateBatch(env:any,all:any[],player:number,map:number,baseline:number,stock:any,rates:any,completeChest:boolean,progress:(n:number)=>void){
 const rows:any[]=[],failures:any[]=[];
 for(let i=0;i<all.length;i++){
  const c=all[i];try{
   const next=max(applyCandidate(env,c),player,map),gain=(next/baseline-1)*100;
   if(Number.isFinite(gain)&&gain>1e-8)rows.push({...c,gain,next,...candidateEvaluation(c,stock,rates,completeChest)});
  }catch(e){failures.push({name:c.name,error:String(e)})}
  if((i+1)%8===0||i+1===all.length)progress(i+1);
 }
 return {rows,failures};
}
async function evaluateParallel(args:any,all:any[],requested?:number){
 const start=performance.now(),count=Math.min(all.length,requested??Math.max(1,Math.min(4,(self.navigator?.hardwareConcurrency??2)-1)));
 const local=()=>evaluateBatch(args.save,all,args.player,args.map,args.baseline,args.stock,args.rates,args.completeChest,n=>emit('progress',{done:n,total:all.length}));
 if(count<2||typeof Worker==='undefined')return {...local(),workers:1,elapsedMs:performance.now()-start};
 const workers:Worker[]=[],done=Array(count).fill(0);
 try{
  const chunks=Array.from({length:count},()=>[] as any[]);all.forEach((c,i)=>chunks[i%count].push(c));
  const batch=await Promise.all(chunks.map((c,i)=>new Promise<any>((resolve,reject)=>{
   const w=new Worker(self.location.href);workers.push(w);
   w.onerror=e=>reject(Error(e.message||'Child worker failed'));
   w.onmessage=({data:m})=>{
    if(m.type==='batch-progress'){done[i]=m.done;emit('progress',{done:done.reduce((a,b)=>a+b,0),total:all.length})}
    if(m.type==='batch-result')resolve(m);
    if(m.type==='error')reject(Error(m.message));
   };
   w.postMessage({type:'batch',...args,all:c});
  })));
  return {rows:batch.flatMap(x=>x.rows),failures:batch.flatMap(x=>x.failures),workers:count,elapsedMs:performance.now()-start};
 }catch(e){workers.forEach(w=>w.terminate());return {...local(),workers:1,elapsedMs:performance.now()-start,fallback:String(e)}}
 finally{workers.forEach(w=>w.terminate())}
}
self.onmessage=async({data:m})=>{
 try{
  if(m.type==='batch'){ const result=evaluateBatch(m.save,m.all,m.player,m.map,m.baseline,m.stock,m.rates,m.completeChest,n=>emit('batch-progress',{done:n}));emit('batch-result',result);return; }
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
   if(!(baseline>0&&Number.isFinite(baseline)))throw Error('Baseline damage must be positive. Dungeon/runtime damage not supported.');
   emit('baseline',{baseline});
   const calls=readCalls(ctx.cache),adapterErrors:any[]=[],specs=registrySpecs({save,raw:save.data,catalog,calls,factor,player,stock},adapterErrors),all=automaticCandidates(save,catalog,factor,stock,rates,completeChest,specs);
   const {rows,failures,workers,elapsedMs,fallback}=await evaluateParallel({save,player,map,baseline,stock,rates,completeChest},all,m.workers);
   emit('result',{rows,failures:[...failures,...adapterErrors.map(e=>({name:e.id,error:e.message}))],total:all.length,coverage:coverageReport(catalog,calls,specs,rows,adapterErrors),workers,elapsedMs,fallback});

  }
 }catch(e){emit('error',{message:e instanceof Error?e.message:String(e)})}
};
