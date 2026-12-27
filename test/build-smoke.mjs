// Build integration smoke: synthetic account, actual bundled worker, lightweight DOM for import handling.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
const dist=resolve('dist'), html=await readFile(resolve(dist,'index.html'),'utf8');
const script=html.match(/<script type="module">([\s\S]+?)<\/script>/)[1];
const corePath=script.match(/from '\.\/(core\.[a-f0-9]{16}\.mjs)'/)[1],workerPath=script.match(/new Worker\('\.\/(worker\.[a-f0-9]{16}\.js)'\)/)[1];
const core=await import(pathToFileURL(resolve(dist,corePath)));
async function asset(path){const bytes=await readFile(resolve(dist,path));assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0,16),path.split('.')[1]);return bytes.toString()}
await asset(corePath);const bundle=await asset(workerPath);
const catalogPath=bundle.match(/["']\.\/(catalog\.[a-f0-9]{16}\.json)["']/)[1];
const catalog=JSON.parse(await asset(catalogPath));
class Node {
 constructor(){this.value='';this.open=false;this.disabled=false;this.style={};this.dataset={};this.children=[];this.textContent=''}
 append(...children){this.children.push(...children)}
 replaceChildren(...children){this.children=children;if(children[0] instanceof Opt)this.value=children[0].value}
 setAttribute(){}
}
class Opt extends Node{constructor(text,value){super();this.textContent=text;this.value=String(value)}}
const nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,new Node());return nodes.get(id)};
let currentWorker, pending;
class Worker{
 constructor(path){assert.equal(path,'./'+workerPath);currentWorker=this;const self={postMessage:data=>this.onmessage({data})};runInNewContext(bundle,{self,console,structuredClone,fetch:async path=>{assert.equal(path,'./'+catalogPath);return {ok:true,json:async()=>catalog}}});this.self=self}
 postMessage(data){pending=Promise.resolve().then(()=>this.self.onmessage({data}))}
 terminate(){}
}
runInNewContext(script.replace(/^\s*import[^;]+;/,''),{...core,document:{getElementById:node,createElement:()=>new Node()},Option:Opt,Worker,console});
node('account').open=true;
node('paste').value=JSON.stringify({charNames:['Synthetic'],data:{CurrentMap_0:1,ChestOrder:[],ChestQuantity:[]}});
node('load').onclick();
await pending;
assert.match(node('status').textContent,/1 characters loaded/);
assert.equal(node('account').open,false);
assert.equal(node('run').disabled,false);
assert.ok(node('map').children.length>0);
assert.equal(node('paste').value,'');
// A stale loaded message must leave the account expanded and display a useful error.
currentWorker.onmessage({data:{type:'loaded',names:['Synthetic'],maps:[1],bal:{}}});
assert.equal(node('account').open,true);
assert.equal(node('run').disabled,true);
assert.match(node('status').textContent,/versions do not match/);
console.log('Built assets agree; successful import collapses account; stale response is handled.');
