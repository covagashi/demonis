// usage: node render.cjs <resvgDir> <scale> <out.png> <in.svg>
const path=require('path'); const fs=require('fs');
const { Resvg } = require(path.join(process.argv[2],'node_modules','@resvg','resvg-js'));
const scale=Number(process.argv[3]); const out=process.argv[4]; const inp=process.argv[5];
const svg=fs.readFileSync(inp,'utf8');
const t=Date.now();
const r=new Resvg(svg,{fitTo:{mode:'zoom',value:scale},background:'rgba(0,0,0,0)',font:{loadSystemFonts:false}});
const img=r.render(); const png=img.asPng(); fs.writeFileSync(out,png);
console.log(JSON.stringify({in:path.basename(inp),w:img.width,h:img.height,bytes:png.length,ms:Date.now()-t}));
