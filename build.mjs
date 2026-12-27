import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=dirname(fileURLToPath(import.meta.url));
const upstreams=[
 {key:'ARKH',name:'arkh',url:'https://github.com/Arkh-BR/idleon-leaderboards-tracker.git',sha:'24221ef8953df37f0f4fa0c874fb1af9b4939b53'},
 {key:'TOOLBOX',name:'toolbox',url:'https://github.com/Morta1/IdleonToolbox.git',sha:'98715aef864cde95d06f69af1b9b5accd0cedfe6'}
];
function resolveRepo(p){
 const dest=resolve(root,process.env[p.key+'_DIR']||'.upstream/'+p.name);
 if(!existsSync(dest+'/.git')) {
  mkdirSync(dest,{recursive:true});
  execFileSync('git',['init',dest],{stdio:'inherit'});
  execFileSync('git',['-C',dest,'fetch','--depth=1',p.url,p.sha],{stdio:'inherit'});
  execFileSync('git',['-C',dest,'checkout','--detach','FETCH_HEAD'],{stdio:'inherit'});
 }
 const head=execFileSync('git',['-C',dest,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
 if(head!==p.sha) throw Error(p.name+' version mismatch: '+head);
 return dest;
}
const [arkh,toolbox]=upstreams.map(resolveRepo);
const read=(name)=>JSON.parse(readFileSync(resolve(toolbox,'data/website-data',name),'utf8'));
const bubbles=read('cauldrons.json'),stamps=read('stamps.json'),table=read('shared-data.json').gameTables.bubbleCost;
const catalog={bubbles,stamps,table};
mkdirSync(resolve(root,'dist'),{recursive:true});
copyFileSync(resolve(root,'index.html'),resolve(root,'dist/index.html'));
copyFileSync(resolve(root,'src/core.mjs'),resolve(root,'dist/core.mjs'));
writeFileSync(resolve(root,'dist/catalog.json'),JSON.stringify(catalog));
const arkhWeb=resolve(arkh,'web');
await build({entryPoints:[resolve(root,'src/worker.ts')],bundle:true,platform:'browser',format:'iife',target:'es2022',outfile:resolve(root,'dist/worker.js'),alias:{'@':arkhWeb,'@engine':resolve(arkhWeb,'lib/game')},logLevel:'info'});
copyFileSync(resolve(arkh,'LICENSE'),resolve(root,'dist/LICENSE-ARKH'));
copyFileSync(resolve(toolbox,'LICENSE'),resolve(root,'dist/LICENSE-TOOLBOX'));
console.log('Built. Run npm start and open http://127.0.0.1:8787.');
