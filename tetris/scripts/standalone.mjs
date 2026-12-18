// Build a file:// edition from the same compiled entry points as the site.
// No service worker, local server, CDN or external font requests.
import { examples } from './examples.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { rollup } from 'rollup';

const dist = new URL('../dist/', import.meta.url);
const read = (file, codec='utf8')=>readFile(new URL(file,dist),codec);
const encode = (file,type)=>read(file,'base64').then(data=>'data:'+type+';base64,'+data);
const quote = value=>JSON.stringify(value).replaceAll('<','\\u003c');

// Each module has to run in its own realm without importing relative files.
async function bundle(name){
  const build=await rollup({input:fileURLToPath(new URL(name,dist))});
  try{
    const {output}=await build.generate({format:'es',inlineDynamicImports:true});
    if(output.length!==1||output[0].imports.length)throw Error('Unbundled dependency in '+name);
    return output[0].code;
  } finally {
    await build.close();
  }
}

let html=await read('index.html');
let css=await read('game.css');
const notices=[await read('../../LICENSE')];
for(const name of ['space-grotesk','jetbrains-mono','barlow-condensed']){
  const file='fonts/'+name+'.woff2';
  css=css.replaceAll(file,await encode(file,'font/woff2'));
  notices.push(name+'\n'+await read('fonts/'+name+'.txt'));
}

const files={
  'wasm/z_spin_engine.js':'text/javascript',
  'wasm/z_spin_engine_bg.wasm':'application/wasm',
  ...Object.fromEntries(examples.map(file=>[file,'application/json'])),
};
const data=await Promise.all(Object.entries(files).map(async ([name,type])=>[name,type,await read(name,'base64')]));
const worker=await bundle('planner.worker.js');
const page=await bundle('bundle.js');
// Module workers loaded from a local file have an opaque origin. Embed the
// bindings and binary as data URLs so neither needs a cross-origin fetch.
const program=[
  'const ZSPIN_FILES = {};',
  'for (const [name,type,data] of '+quote(data)+') {',
  '  ZSPIN_FILES[name]="data:"+type+";base64,"+data;',
  '}',
  'ZSPIN_FILES["planner.worker.js"]="data:text/javascript;charset=utf-8,"+encodeURIComponent(',
  '  "const ZSPIN_FILES="+JSON.stringify(ZSPIN_FILES)+";\\n"+'+quote(worker)+');',
  page,
].join('\n');

function replace(tag,content){
  if(!html.includes(tag))throw Error('Expected '+tag+' in dist/index.html');
  html=html.replaceAll(tag,()=>content);
}
replace('mark.svg',await encode('mark.svg','image/svg+xml'));
replace('<link rel="stylesheet" href="game.css">','<style>\n'+css+'\n</style>');
replace('<script type="module" src="bundle.js"></script>',
  '<script type="application/json" id="licenses">'+quote(notices)+'</script>\n'+
  '<script type="module">\n'+program.replace(/<\/script/gi,'<\\/script')+'\n</script>');
await writeFile(new URL('Z-Spin.html',dist),html);
console.log('Standalone Z-Spin.html · '+Math.ceil(Buffer.byteLength(html)/1024)+' KiB');
