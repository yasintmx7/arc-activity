'use strict';
const fs=require('node:fs');
const path=require('node:path');

const project=path.resolve(__dirname,'..');
const source=name=>fs.readFileSync(path.join(project,'src',name),'utf8').replace(/\r\n/g,'\n');
let html=source('template.html');
const brandMarker='/* ARC_BRAND_IMAGE */';
if(html.split(brandMarker).length!==2)throw new Error('Expected exactly one Arc brand image marker.');
const brandImage='data:image/png;base64,'+fs.readFileSync(path.join(project,'assets','arc-logo.png')).toString('base64');
html=html.replace(brandMarker,()=>`globalThis.ArcBrandImage=${JSON.stringify(brandImage)};`);
for(const [marker,file] of [['/* POINTS_CORE */','points-core.js'],['/* SHARE_CARD */','share-card.js'],['/* DASHBOARD_APP */','app.js']]){
  if(html.split(marker).length!==2)throw new Error(`Expected exactly one ${marker} marker in src/template.html.`);
  const javascript=source(file);
  if(/<\/script\s*>/i.test(javascript))throw new Error(`${file} contains a closing script tag, which cannot be embedded safely.`);
  html=html.replace(marker,()=>javascript);
}
const output=path.join(project,'index.html');
if(process.argv.includes('--check')){
  if(!fs.existsSync(output)||fs.readFileSync(output,'utf8')!==html){
    console.error('index.html is out of date. Run npm run build and commit the generated file.');
    process.exitCode=1;
  }else console.log('index.html matches the source files.');
}else{
  fs.writeFileSync(output,html,'utf8');
  console.log('Built index.html.');
  if(process.argv.includes('--deploy')){
    const directory=path.join(project,'dist');
    fs.mkdirSync(directory,{recursive:true});
    fs.writeFileSync(path.join(directory,'index.html'),html,'utf8');
    console.log('Built dist/index.html for static hosting.');
  }
}
