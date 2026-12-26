import {mkdir,readFile,writeFile} from 'node:fs/promises';
const assets={};
for(const name of ['app.js','admin.js','style.css','home.html','train.webp'])assets[name]=await readFile('worker/'+name,name==='train.webp'?'base64':'utf8');
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js','const files='+JSON.stringify(assets)+';\n'+await readFile('worker/index.js','utf8'));
