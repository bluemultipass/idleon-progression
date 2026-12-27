// Run locally with an exported account path; never copies the account into the repository.
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {runInThisContext} from 'node:vm';
import assert from 'node:assert/strict';
const dist=resolve('dist'),workerFile=resolve(dist,readdirSync(dist).find(x=>/^worker\..*\.js$/.test(x)));
class BrowserWorker{
 constructor(){this.w=new Worker(new URL(import.meta.url),{workerData:{child:true}});this.w.on('message',data=>this.onmessage?.({data}));this.w.on('error',e=>this.onerror?.(e))}
 postMessage(d){this.w.postMessage(d)}
 terminate(){this.w.terminate()}
}
if(!isMainThread){
 const self={postMessage:d=>parentPort.postMessage(d),navigator:{hardwareConcurrency:4},location:{href:workerFile}};
 Object.assign(globalThis,{self,Worker:BrowserWorker,fetch:async url=>({ok:true,json:async()=>JSON.parse(readFileSync(resolve(dist,url),'utf8'))})});
 runInThisContext(readFileSync(workerFile,'utf8'));
 parentPort.on('message',data=>self.onmessage({data}));
}else{
 const save=JSON.parse(readFileSync(process.argv[2],'utf8')),player=Number(process.argv[3]??0);
 const w=new Worker(new URL(import.meta.url),{workerData:{child:true}});
 const wait=(type,send)=>new Promise((resolve,reject)=>{const f=m=>{if(m.type==='progress'&&m.done%128===0)console.log('progress',m.done,'/',m.total);if(m.type==='error'){w.off('message',f);reject(Error(m.message))}if(m.type===type){w.off('message',f);resolve(m)}};w.on('message',f);w.postMessage(send)});
 try{
  const loaded=await wait('loaded',{type:'load',save});
  const map=loaded.mapOptions.some(x=>x.index===loaded.maps[player])?loaded.maps[player]:loaded.mapOptions[0].index;
  const args={type:'run',player,map,factor:1,stock:loaded.bal,completeChest:loaded.completeChest,rates:{}};
  const one=await wait('result',{...args,workers:1});
  console.log('single',JSON.stringify({ms:one.elapsedMs,total:one.total,positive:one.rows.length,failures:one.failures.length,coverage:one.coverage.map(x=>[x.family,x.candidateTypes,x.positiveTypes])}));
  const many=await wait('result',{...args,workers:3});
  console.log('parallel',JSON.stringify({ms:many.elapsedMs,workers:many.workers,total:many.total,positive:many.rows.length,failures:many.failures.length,fallback:many.fallback}));
  const sorted=r=>r.rows.map(x=>[x.id,x.target,x.gain,x.next,x.affordability]).sort((a,b)=>String(a).localeCompare(String(b)));
  assert.deepEqual(sorted(many),sorted(one));assert.equal(many.total,one.total);assert.equal(many.workers,3);
  console.log('Exact sequential/parallel damage and affordability parity; failure names:',[...new Set(one.failures.map(x=>x.error))].slice(0,8));
 }finally{await w.terminate()}
}
