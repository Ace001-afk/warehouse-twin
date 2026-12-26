import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const T={'.html':'text/html','.css':'text/css','.woff2':'font/woff2','.js':'text/javascript','.wasm':'application/wasm','.webp':'image/webp','.glb':'model/gltf-binary','.mp3':'audio/mpeg'}, R=path.resolve('web');
http.createServer((q,s)=>{ let p=path.join(R,decodeURIComponent(new URL(q.url,'http://x').pathname)); if(!p.startsWith(R)) return s.writeHead(403).end(); if(p.endsWith(path.sep)) p+='index.html';
 fs.readFile(p,(e,b)=>e?s.writeHead(404).end():s.writeHead(200,{'Content-Type':T[path.extname(p)]||'application/octet-stream','Cache-Control':'no-cache'}).end(b)); }).listen(5180,'127.0.0.1',()=>console.log('http://localhost:5180'));
