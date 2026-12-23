import fs from 'node:fs';
for (const d of fs.readdirSync('assets_src/models')) { const b='assets_src/models/'+d, g=b+'/'+d+'.gltf'; if(!fs.existsSync(g)) continue; const j=JSON.parse(fs.readFileSync(g)); 
 j.images.forEach((im,i)=>{ if(im.uri.length<9) return; fs.copyFileSync(b+'/'+im.uri, b+'/t'+i+'.jpg'); im.uri='t'+i+'.jpg'; }); j.buffers.forEach((bf,i)=>{ fs.copyFileSync(b+'/'+bf.uri,b+'/b'+i+'.bin'); bf.uri='b'+i+'.bin'; }); fs.writeFileSync(b+'/m.gltf',JSON.stringify(j)); }
