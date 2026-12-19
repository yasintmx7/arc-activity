'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');
const candidates=[process.env.HTML_FILE,process.env.POINTS_HTML,path.join(__dirname,'arc-activity/index.html'),path.join(__dirname,'../index.html'),path.join(__dirname,'../outputs/points-dashboard.html')].filter(Boolean);
const htmlPath=candidates.find(p=>fs.existsSync(p));
if(!htmlPath)throw new Error('Build the dashboard first, or set POINTS_HTML to its HTML file.');
const html=fs.readFileSync(htmlPath,'utf8');
function record(activity='Publish a Post',date='2026-12-19',points=10,count=1,title='A community post'){
 return `${activity}\nx${count}\n${date} · ${title}\n${points<0?'-':'+'}\n${Math.abs(points)}`;
}
function mount(t,text=html){
 const downloads=[],errors=[],virtualConsole=new VirtualConsole();
 virtualConsole.on('jsdomError',e=>errors.push(e.message));
 const dom=new JSDOM(text,{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole,beforeParse(w){
  w.scrollTo=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  w.URL.createObjectURL=blob=>{downloads.push(blob);return 'blob:local-test';};
  w.URL.revokeObjectURL=()=>{};
  w.HTMLAnchorElement.prototype.click=()=>{};
 }});
 t.after(()=>dom.window.close());
 const w=dom.window,d=w.document,$=id=>d.getElementById(id);
 assert.ok(w.ArcActivity,'The dashboard initialized successfully');
 return {w,d,$,downloads,errors,snapshot:()=>w.ArcActivity.snapshot()};
}
function importText(m,text,{dedupe=false}={}){
 m.d.querySelector('[data-action="import"]').click();
 m.$('paste').value=text;m.$('analyze').click();
 assert.equal(m.$('confirm-import').hidden,false,'Valid import can be confirmed');
 m.$('dedupe').checked=dedupe;m.$('confirm-import').click();
}
function change(m,id,value){m.$(id).value=value;m.$(id).dispatchEvent(new m.w.Event('change'));}
function input(m,id,value){m.$(id).value=value;m.$(id).dispatchEvent(new m.w.Event('input'));}
function click(m,selector){const el=m.d.querySelector(selector);assert.ok(el,selector);el.dispatchEvent(new m.w.MouseEvent('click',{bubbles:true}));}
function blobText(m,blob){return new Promise((resolve,reject)=>{const r=new m.w.FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsText(blob);});}
function plain(value){return JSON.parse(JSON.stringify(value));}
const mixed=[record('Publish a Post','2026-12-19',30,3,'Three posts'),record('Comment / Reply','2026-12-18',10,2,'Two replies'),record('Event Registration','2026-12-17',0,2,'A future event'),record('Online Event Participation','2026-12-16',20,1,'An attended event'),record('Join a Club','2026-11-15',20,1,'Builders club'),record('Adjustment','2026-12-20',-15,1,'Point deduction')].join('\n');
test('starts empty and import dialog opens, closes and rejects unrecognized text',t=>{
 const m=mount(t);assert.equal(m.$('dashboard').hidden,true);assert.equal(m.snapshot().entries.length,0);
 click(m,'[data-action="import"]');assert.equal(m.$('import-dialog').open,true);
 m.$('paste').value='This is not a points history';m.$('analyze').click();
 assert.equal(m.$('confirm-import').hidden,true);assert.match(m.$('parse-result').textContent,/No complete entries/);
 click(m,'[data-close="import-dialog"]');assert.equal(m.$('import-dialog').open,false);assert.deepEqual(m.errors,[]);
});
test('import retains xN counts, zero-point registrations and deductions without multiplying points',t=>{
 const m=mount(t);importText(m,mixed);
 const s=m.w.PointsCore.summarize(m.snapshot().entries);
 assert.equal(s.entryCount,6);assert.equal(s.count,10);assert.equal(s.points,65);assert.equal(s.zeroPointEntries,1);
 assert.equal(s.byCategory.Posts.count,3);assert.equal(s.byCategory.Posts.points,30);
 assert.equal(s.byCategory['Event registrations'].count,2);assert.equal(s.byCategory['Event attendance'].count,1);
 assert.match(m.$('kpis').textContent,/Posts published3/);assert.match(m.$('quick-stats').textContent,/2Event registrations/);
 assert.equal(m.$('welcome').hidden,true);assert.equal(m.$('dashboard').hidden,false);assert.equal(m.$('import-dialog').open,false);
 assert.deepEqual(m.errors,[]);
});
test('date and category filters update all dashboard totals and empty/reversed ranges recover',t=>{
 const m=mount(t);importText(m,mixed);change(m,'from','2026-12-01');assert.equal(m.snapshot().filtered.length,5);
 change(m,'category','Posts');assert.equal(m.snapshot().filtered.length,1);assert.equal(m.snapshot().filtered[0].count,3);
 change(m,'to','2026-12-01');assert.equal(m.snapshot().filtered.length,0);assert.match(m.$('chart').textContent,/No activity/);assert.equal(m.$('export-csv').disabled,true);
 change(m,'from','2026-12-20');assert.equal(m.snapshot().filtered.length,0);assert.match(m.$('filter-note').textContent,/From date must/);
 m.$('reset').click();assert.equal(m.snapshot().filtered.length,6);assert.equal(m.$('save-chart').disabled,false);
});
test('duplicates stay by default and removal requires an explicit import checkbox',t=>{
 const m=mount(t),raw=[record(),record()].join('\n');importText(m,raw);
 assert.equal(m.snapshot().entries.length,2);assert.match(m.$('notice-text').textContent,/possible repeats are kept/);
 assert.equal(m.d.querySelectorAll('#history-body .tag').length,1);
 importText(m,raw,{dedupe:true});assert.equal(m.snapshot().entries.length,1);assert.match(m.$('notice-text').textContent,/1 exact repeats were removed/);
});
test('unknown activities retain their source names and HTML titles remain inert text',t=>{
 const m=mount(t),title='<img src=x onerror="globalThis.pwned=1"> & </script><script>globalThis.pwned=2</script>';
 importText(m,record('Unfamiliar reward','2026-12-19',7,1,title));
 assert.equal(m.snapshot().entries[0].category,'Unfamiliar reward');assert.equal(m.snapshot().entries[0].title,title);
 assert.equal(m.$('history-body').querySelectorAll('img,script').length,0);assert.equal(m.w.pwned,undefined);
 assert.match(m.$('breakdown').textContent,/Unfamiliar reward/);assert.match(m.$('notice-text').textContent,/source label/);
 assert.deepEqual(m.errors,[]);
});
test('negative points draw below a visible zero baseline and zero actions show activity counts',t=>{
 const m=mount(t);importText(m,[record('Adjustment','2026-12-19',-15),record('Event Registration','2026-12-19',0,2)].join('\n'));
 change(m,'category','Adjustment');
 const svg=m.$('chart').querySelector('svg'),zeroText=[...svg.querySelectorAll('text')].find(el=>el.textContent==='0');
 const baseline=+zeroText.getAttribute('y')-4,negativeBar=svg.querySelector('g rect:not(.hit)');
 assert.ok(+negativeBar.getAttribute('y')>=baseline-.01);assert.ok(+negativeBar.getAttribute('height')>0);assert.match(svg.textContent,/-15/);
 change(m,'category','Event registrations');click(m,'[data-metric="count"]');assert.equal(m.snapshot().metric,'count');assert.match(m.$('chart').textContent,/2 activities/);
 assert.match(m.$('period-data').textContent,/Total activities/);assert.match(m.$('period-data').textContent,/2/);
});
test('awards and deductions keep separate chart segments and source labels',t=>{
 const m=mount(t);importText(m,[record('Event Speaker','2026-12-19',20),record('Adjustment','2026-12-19',-15),record('Event Registration','2026-12-19',0)].join('\n'));
 assert.match(m.$('legend').textContent,/Speaking/);assert.match(m.$('legend').textContent,/Adjustment/);assert.match(m.$('legend').textContent,/Event registrations/);
 assert.doesNotMatch(m.$('legend').textContent,/Bonuses & other/);
 const svg=m.$('chart-svg'),zeroText=[...svg.querySelectorAll('text')].find(el=>el.textContent==='0'),baseline=+zeroText.getAttribute('y')-4;
 const bars=[...svg.querySelectorAll('g rect:not(.hit)')];assert.equal(bars.length,2);
 assert.ok(bars.some(el=>+el.getAttribute('y')<baseline));assert.ok(bars.some(el=>+el.getAttribute('y')>=baseline-.01));
});
test('chart periods use UTC Mondays, retain years and bar selection filters the dashboard',t=>{
 const m=mount(t);importText(m,[record('Daily Active','2026-12-31',1),record('Daily Active','2027-01-01',1),record('Daily Active','2027-02-01',1)].join('\n'));
 assert.ok([...m.$('chart-svg').querySelectorAll('text')].some(el=>el.textContent==='Dec 26'));
 assert.ok([...m.$('chart-svg').querySelectorAll('text')].some(el=>el.textContent==='Jan 27'));
 change(m,'period','week');assert.match(m.$('period-data').textContent,/Week of Dec 28, 2026/);
 click(m,'[data-bucket="0"]');assert.equal(m.$('from').value,'2026-12-31');assert.equal(m.$('to').value,'2027-01-03');assert.equal(m.snapshot().filtered.length,2);
 m.$('reset').click();change(m,'period','month');click(m,'[data-bucket="1"]');assert.equal(m.$('from').value,'2027-01-01');assert.equal(m.$('to').value,'2027-01-31');assert.equal(m.snapshot().filtered.length,1);
});
test('log supports pagination, sorting, title searches and searching source names',t=>{
 const m=mount(t),raw=Array.from({length:31},(_,i)=>record('Publish a Post','2026-12-'+String(i+1).padStart(2,'0'),10,1,'Community post '+i)).join('\n');
 importText(m,raw);assert.equal(m.$('history-body').rows.length,15);assert.equal(m.$('page-number').textContent,'1 / 3');
 m.$('next').click();assert.equal(m.snapshot().page,2);m.$('next').click();assert.equal(m.$('history-body').rows.length,1);assert.equal(m.$('next').disabled,true);
 input(m,'search','Community post 30');assert.equal(m.snapshot().logRows.length,1);assert.equal(m.snapshot().page,1);assert.equal(m.$('history-body').rows.length,1);
 input(m,'search','Publish a Post');assert.equal(m.snapshot().logRows.length,31);
 input(m,'search','');change(m,'sort','oldest');assert.equal(m.snapshot().logRows[0].date,'2026-12-01');
});
test('CSV exports only current filtered and searched history and reimports exact records',async t=>{
 const m=mount(t);importText(m,mixed);change(m,'category','Posts');input(m,'search','Three posts');m.$('export-csv').click();
 const csv=await blobText(m,m.downloads.at(-1)),parsed=m.w.PointsCore.parseHistory(csv);
 assert.equal(parsed.issues.length,0);assert.equal(parsed.entries.length,1);assert.equal(parsed.entries[0].count,3);assert.equal(parsed.entries[0].points,30);assert.equal(parsed.entries[0].title,'Three posts');
 importText(m,csv);assert.equal(m.snapshot().entries.length,1);assert.equal(m.snapshot().entries[0].category,'Posts');
});
test('saved HTML report safely reopens all history after filtered view and hostile closing-script text',async t=>{
 const title='</script><script>globalThis.pwned=1</script><img src=x onerror="globalThis.pwned=2">';
 const m=mount(t);importText(m,[mixed,record('Mystery label','2027-01-02',9,1,title)].join('\n'));
 change(m,'category','Posts');input(m,'search','Three');m.$('save-report').click();
 const saved=await blobText(m,m.downloads.at(-1));
 assert.match(saved,/<!doctype html>/i);assert.ok(!saved.includes('<script>globalThis.pwned=1</script>'));
 const reopened=mount(t,saved),snapshot=reopened.snapshot();
 assert.equal(snapshot.entries.length,7);assert.equal(snapshot.filtered.length,7);assert.equal(snapshot.entries.find(e=>e.activity==='Mystery label').title,title);
 assert.equal(reopened.w.pwned,undefined);assert.deepEqual(reopened.errors,[]);
 const prior=m.snapshot().entries.map(({id,line,duplicateOf,...e})=>e),after=snapshot.entries.map(({id,line,duplicateOf,...e})=>e);
 assert.deepEqual(plain(after),plain(prior));
});
test('demo is explicit and start fresh removes visible report and saved seed',t=>{
 const m=mount(t);m.$('demo').click();assert.equal(m.snapshot().demo,true);assert.equal(m.$('demo-badge').hidden,false);assert.ok(m.snapshot().entries.length);
 m.$('clear').click();assert.equal(m.snapshot().entries.length,0);assert.equal(m.$('welcome').hidden,false);assert.equal(m.$('dashboard').hidden,true);assert.equal(m.$('report-seed').textContent,'null');assert.equal(m.$('paste').value,'');assert.equal(m.$('save-report').hidden,true);
});
test('optional private fixture imports without embedding personal data in this test', {skip:!process.env.POINTS_FIXTURE},t=>{
 const m=mount(t),raw=fs.readFileSync(process.env.POINTS_FIXTURE,'utf8');importText(m,raw);
 const expected=m.w.PointsCore.parseHistory(raw),actual=m.snapshot().entries;
 assert.equal(actual.length,expected.entries.length);assert.equal(m.w.PointsCore.summarize(actual).points,m.w.PointsCore.summarize(expected.entries).points);
 assert.deepEqual(m.errors,[]);
});
function openShare(m){
 assert.ok(m.$('share-png'),'Share PNG action is present');
 assert.equal(m.$('share-png').disabled,false,'Share action is enabled for matching history');
 m.$('share-png').click();assert.equal(m.$('share-dialog').open,true);
 const svg=m.$('share-preview').querySelector('svg');assert.ok(svg,'A local SVG preview is rendered');return svg;
}
function shareStat(m,name){const stat=m.$('share-preview').querySelector(`[data-stat="${name}"]`);assert.ok(stat,'Share preview stat '+name);return Number(stat.getAttribute('data-value'));}
function sharePoints(m){return [...m.$('share-preview').querySelectorAll('[data-period]')].reduce((total,bar)=>total+Number(bar.getAttribute('data-points')),0);}
const shareRecords=[record('Daily Active','2026-12-19',1,1,'First daily record'),record('Daily Active','2026-12-19',1,1,'Another daily record'),record('Publish a Post','2026-12-19',30,3,'Three posts'),record('Comment / Reply','2026-12-20',10,2,'Two replies'),record('Event Registration','2026-12-20',0,1,'Registration')].join('\n');
test('Share PNG preview counts distinct daily check-in dates and xN stats from filtered history',t=>{
 const m=mount(t);importText(m,shareRecords);const svg=openShare(m);
 assert.equal(sharePoints(m),42);assert.equal(shareStat(m,'activeDays'),2);assert.equal(shareStat(m,'dailyActiveDays'),1);assert.equal(shareStat(m,'posts'),3);assert.equal(shareStat(m,'replies'),2);
 assert.equal(shareStat(m,'events'),0);assert.equal(shareStat(m,'clubs'),0);
 assert.match(svg.textContent,/Daily active days/i);
 const box=svg.getAttribute('viewBox').split(/\s+/).map(Number);assert.equal(box[2],1600);assert.ok(box[3]>=900);assert.equal(Number(svg.getAttribute('height')),box[3]);

 assert.deepEqual(m.errors,[]);
});
test('Share PNG snapshots dates and category filters, independent of log-only search',t=>{
 const m=mount(t);importText(m,shareRecords);change(m,'from','2026-12-20');change(m,'to','2026-12-20');input(m,'search','does not match any title');openShare(m);
 assert.equal(sharePoints(m),10);assert.equal(shareStat(m,'activeDays'),1);assert.equal(shareStat(m,'dailyActiveDays'),0);assert.equal(shareStat(m,'posts'),0);assert.equal(shareStat(m,'replies'),2);
 click(m,'[data-close="share-dialog"]');m.$('reset').click();change(m,'category','Posts');openShare(m);
 assert.equal(sharePoints(m),30);assert.equal(shareStat(m,'activeDays'),1);assert.equal(shareStat(m,'posts'),3);assert.equal(shareStat(m,'replies'),0);assert.equal(shareStat(m,'dailyActiveDays'),0);assert.match(m.$('share-preview').textContent,/Posts/);
 assert.deepEqual(m.errors,[]);
});
test('Share PNG headline and handle stay escaped text inside the preview SVG',t=>{
 const m=mount(t);importText(m,shareRecords);openShare(m);
 input(m,'share-headline','<img src=x onerror="pwned=1"> & progress');
 input(m,'share-handle','<script>pwned=2</script> & @me');
 const preview=m.$('share-preview');assert.equal(preview.querySelectorAll('img,script,foreignObject,iframe').length,0);
 assert.match(preview.textContent,/<img src=x/);assert.match(preview.textContent,/<script>pwned=2<\/script>/);assert.match(preview.textContent,/& @me/);assert.equal(m.w.pwned,undefined);
 assert.deepEqual(m.errors,[]);
});
test('Midnight and Paper card themes are independent of the dashboard theme',t=>{
 const m=mount(t);importText(m,shareRecords);openShare(m);
 const dashboardTheme=m.d.documentElement.dataset.theme;
 assert.equal(m.d.querySelector('[data-share-theme="midnight"]').getAttribute('aria-pressed'),'true');
 const midnight=m.$('share-preview').innerHTML;click(m,'[data-share-theme="paper"]');
 assert.equal(m.d.querySelector('[data-share-theme="paper"]').getAttribute('aria-pressed'),'true');assert.equal(m.d.querySelector('[data-share-theme="midnight"]').getAttribute('aria-pressed'),'false');
 assert.equal(m.d.documentElement.dataset.theme,dashboardTheme);const paper=m.$('share-preview').innerHTML;assert.notEqual(paper,midnight);
 click(m,'[data-close="share-dialog"]');m.$('theme').click();assert.notEqual(m.d.documentElement.dataset.theme,dashboardTheme);openShare(m);
 assert.equal(m.d.querySelector('[data-share-theme="paper"]').getAttribute('aria-pressed'),'true');assert.equal(m.$('share-preview').innerHTML,paper);assert.equal(shareStat(m,'dailyActiveDays'),1);
 assert.deepEqual(m.errors,[]);
});
test('empty dashboard filters disable Share PNG until filters match records again',t=>{
 const m=mount(t);importText(m,shareRecords);change(m,'from','2027-01-01');assert.equal(m.snapshot().filtered.length,0);assert.equal(m.$('share-png').disabled,true);
 m.$('reset').click();assert.equal(m.$('share-png').disabled,false);openShare(m);assert.equal(shareStat(m,'dailyActiveDays'),1);
});
test('optional private fixture share card distinguishes 156 daily check-in dates from 165 activity dates', {skip:!process.env.POINTS_FIXTURE},t=>{
 const m=mount(t);importText(m,fs.readFileSync(process.env.POINTS_FIXTURE,'utf8'));openShare(m);
 assert.equal(sharePoints(m),4148);assert.equal(shareStat(m,'activeDays'),165);assert.equal(shareStat(m,'dailyActiveDays'),156);assert.equal(shareStat(m,'posts'),78);assert.equal(shareStat(m,'replies'),122);assert.equal(shareStat(m,'events'),21);assert.equal(shareStat(m,'clubs'),5);
 assert.deepEqual(m.errors,[]);
});
