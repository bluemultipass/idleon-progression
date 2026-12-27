import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, readFileSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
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
const shared=read('shared-data.json'), holesInfo=read('holesInfo.json');
const {vialCosts,cosmoUpgrades,holeFountUpg,holesBuildings,randomList2,arcadeShop,saltLicks,towers,atomsInfo,upgradeVault,cookingMenu,postOffice,prayers,statues}=shared;
// Direct dependencies are regenerated from the pinned damage function on every build.
// Runtime cache inspection in the worker supplements them with transitive dependencies.
const damageSource=readFileSync(resolve(arkh,'web/lib/game/njs/DamageDealed.ts'),'utf8');
const damageCalls=[...new Set([...damageSource.matchAll(/\b([A-Za-z_]\w*)\(ctx(?:,|\))/g)].map(m=>m[1]))].sort();
const catalog={bubbles,stamps,table,vials:read('vials.json'),cards:read('cards.json'),talents:read('talents.json'),vialCosts,cosmoUpgrades,holeFountUpg,holesBuildings,randomList2,arcadeShop,saltLicks,towers,atomsInfo,upgradeVault,holesInfo,damageCalls,prayerCost:shared.gameTables.prayerCost,cookingMenu,postOffice,prayers,statues,grimoire:shared.grimoire,spelunkingUpgrades:shared.spelunkingUpgrades,summoningUpgrades:read('summoningUpgrades.json'),researchGrid:read('researchGridSquares.json'),items:read('items.json'),artifacts:read('artifacts.json')};
// Content-address the assets so a new HTML build never starts a cached older worker.
const dist=resolve(root,'dist');
const assetName=(stem,ext,content)=>stem+'.'+createHash('sha256').update(content).digest('hex').slice(0,16)+'.'+ext;
const catalogJSON=JSON.stringify(catalog), catalogFile=assetName('catalog','json',catalogJSON);
const core=readFileSync(resolve(root,'src/core.mjs')),coreFile=assetName('core','mjs',core);
const arkhWeb=resolve(arkh,'web');
const bundle=await build({entryPoints:[resolve(root,'src/worker.ts')],bundle:true,platform:'browser',format:'iife',target:'es2022',write:false,alias:{'@':arkhWeb,'@engine':resolve(arkhWeb,'lib/game')},define:{__CATALOG_URL__:JSON.stringify('./'+catalogFile)},logLevel:'info'});
const worker=bundle.outputFiles[0].contents,workerFile=assetName('worker','js',worker);
const html=readFileSync(resolve(root,'index.html'),'utf8').replace('./core.mjs','./'+coreFile).replace('./worker.js','./'+workerFile);
rmSync(dist,{recursive:true,force:true});
mkdirSync(dist,{recursive:true});
writeFileSync(resolve(dist,'index.html'),html);
writeFileSync(resolve(dist,coreFile),core);
writeFileSync(resolve(dist,catalogFile),catalogJSON);
writeFileSync(resolve(dist,workerFile),worker);
copyFileSync(resolve(arkh,'LICENSE'),resolve(root,'dist/LICENSE-ARKH'));
copyFileSync(resolve(toolbox,'LICENSE'),resolve(root,'dist/LICENSE-TOOLBOX'));
console.log('Built. Run npm start and open http://127.0.0.1:8787.');
