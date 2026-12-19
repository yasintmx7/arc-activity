'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {execFileSync}=require('node:child_process');

test('Vercel config builds its static output without installing dependencies',t=>{
  const project=path.resolve(__dirname,'..');
  const temporaryRoot=path.resolve(os.tmpdir());
  const fixture=fs.mkdtempSync(path.join(temporaryRoot,'arc-activity-deploy-'));
  t.after(()=>{
    assert.equal(path.dirname(path.resolve(fixture)),temporaryRoot);
    assert.ok(path.basename(fixture).startsWith('arc-activity-deploy-'));
    fs.rmSync(fixture,{recursive:true,force:true});
  });

  fs.cpSync(path.join(project,'src'),path.join(fixture,'src'),{recursive:true});
  fs.cpSync(path.join(project,'assets'),path.join(fixture,'assets'),{recursive:true});
  fs.mkdirSync(path.join(fixture,'scripts'));
  fs.copyFileSync(path.join(project,'scripts','build.cjs'),path.join(fixture,'scripts','build.cjs'));
  fs.copyFileSync(path.join(project,'vercel.json'),path.join(fixture,'vercel.json'));
  assert.equal(fs.existsSync(path.join(fixture,'node_modules')),false);
  assert.equal(fs.existsSync(path.join(fixture,'package.json')),false);

  const config=JSON.parse(fs.readFileSync(path.join(fixture,'vercel.json'),'utf8'));
  assert.equal(config.framework,null);
  assert.equal(config.installCommand,'');
  assert.equal(config.outputDirectory,'dist');
  const [command,...args]=config.buildCommand.trim().split(/\s+/);
  assert.equal(command,'node');
  assert.deepEqual(args,['scripts/build.cjs','--deploy']);
  const options={cwd:fixture,encoding:'utf8',env:{...process.env,NODE_PATH:''}};
  execFileSync(process.execPath,args,options);

  const outputDirectory=path.resolve(fixture,config.outputDirectory);
  assert.equal(path.dirname(outputDirectory),fixture);
  assert.deepEqual(fs.readdirSync(outputDirectory),['index.html']);
  const rootHTML=fs.readFileSync(path.join(fixture,'index.html'),'utf8');
  assert.ok(rootHTML.length>0);
  assert.equal(fs.readFileSync(path.join(outputDirectory,'index.html'),'utf8'),rootHTML);
  assert.match(execFileSync(process.execPath,['scripts/build.cjs','--check'],options),/index\.html matches the source files/);
  assert.equal(fs.existsSync(path.join(fixture,'node_modules')),false);
});
