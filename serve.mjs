import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
const root=resolve('dist'), mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json'};
http.createServer(async(req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname;
 if (!['/','/index.html','/LICENSE-ARKH','/LICENSE-TOOLBOX'].includes(name)&&!/^\/(?:worker\.[a-f0-9]{16}\.js|core\.[a-f0-9]{16}\.mjs|catalog\.[a-f0-9]{16}\.json)$/.test(name)){res.writeHead(404).end('Not found');return;}
 try { const p=resolve(root,name==='/'?'index.html':name.slice(1));const content=await readFile(p);res.writeHead(200,{'Content-Type':mime[extname(p)]||'text/plain','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'"});res.end(content);}
 catch {res.writeHead(404).end('Run npm run build first.');}
}).listen(8787,'127.0.0.1',()=>console.log('Idleon Progression: http://127.0.0.1:8787'));
