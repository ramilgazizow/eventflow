import {copyFile,mkdir,readdir,readFile} from 'node:fs/promises';
import path from 'node:path';
import {build} from 'esbuild';

const types = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.svg':'image/svg+xml', '.png':'image/png', '.txt':'text/plain; charset=utf-8',
  '.webmanifest':'application/manifest+json',
};
const files = {};
for (const file of (await readdir('dist',{recursive:true,withFileTypes:true})).filter(entry => entry.isFile())) {
  const filePath = path.join(file.parentPath,file.name);
  const urlPath = '/' + path.relative('dist',filePath).split(path.sep).join('/');
  files[urlPath] = [types[path.extname(file.name)] ?? 'application/octet-stream',(await readFile(filePath)).toString('base64')];
}
if (!files['/index.html'] || !files['/sw.js']) throw Error('Vite build is incomplete');
// The Sites Worker uses a self-contained ES module, including the existing PWA assets.
await build({
  entryPoints:['server/sites-worker.ts'],outfile:'dist/server/index.js',bundle:true,minify:true,
  platform:'browser',target:'es2022',format:'esm',define:{SITE_FILES:JSON.stringify(files)},
});
await mkdir('dist/.openai',{recursive:true});
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
