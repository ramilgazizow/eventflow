import {build} from 'esbuild';
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
const out=path.resolve(process.argv[2]||'standalone');mkdirSync(out,{recursive:true});
const result=await build({entryPoints:['src/main.tsx'],bundle:true,write:false,minify:true,format:'iife',target:'es2022',loader:{'.css':'empty'},define:{'import.meta.env':JSON.stringify({VITE_SUPABASE_URL:'',VITE_SUPABASE_ANON_KEY:'',VITE_LOCAL_ONLY:'true'}),'process.env.NODE_ENV':'"production"'}});
const cssName=readdirSync('dist/assets').find(n=>n.endsWith('.css'));const css=readFileSync('dist/assets/'+cssName,'utf8');
const js=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
writeFileSync(path.join(out,'Твои планы.html'),`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Твои планы · EventFlow</title><link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet"><style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>`);
console.log('Standalone HTML written to '+out);
