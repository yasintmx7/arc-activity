'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Core=require('../src/points-core.js');
const Share=require('../src/share-card.js');
function row(date,activity,points,count=1,title='Synthetic activity'){
  return {id:date+activity+points,date,activity,category:Core.canonicalCategory(activity),count,points,title,line:1};
}
const entries=[
  row('2026-12-19','Publish a Post',20,2),
  row('2026-12-19','Daily Active',1),
  row('2026-12-19','Daily Active',1),
  row('2026-12-20','Comment / Reply',5),
  row('2026-12-20','Online Event Participation',20),
  row('2026-12-20','In-Person Event Participation',200),
  row('2026-12-20','Join a Club',20),
  row('2026-12-21','Event Registration',0)
];
test('chart photo gives exact totals and distinguishes Daily Active dates from all activity dates',()=>{
  const result=Share.render({entries});
  assert.equal(result.width,1600);assert.equal(result.height,1000);
  assert.equal(result.summary.points,267);assert.equal(result.summary.count,9);
  assert.equal(result.summary.dailyActiveDays,1);assert.equal(result.summary.activeDays,3);
  for(const [stat,value] of [['posts',2],['replies',1],['events',2],['clubs',1],['dailyActiveDays',1],['activeDays',3]]){
    assert.ok(result.svg.includes(`data-stat="${stat}" data-value="${value}"`));
  }
  assert.match(result.svg,/Daily active days/);assert.match(result.svg,/3 days with any activity/);
  assert.match(result.svg,/My Arc activity/);assert.match(result.svg,/Points by month/);
  assert.doesNotMatch(result.svg,/Showing up|Adds up/);
});
test('headline, handle and filter are escaped and cannot inject SVG elements',()=>{
  const result=Share.render({entries,headline:'<script>& "headline"',handle:'@<script>alert("x")</script>',filterLabel:'A&B <tag> "quoted"',demo:true});
  assert.match(result.svg,/&lt;script&gt;&amp; &quot;headline&quot;/);
  assert.match(result.svg,/@&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;/);
  assert.match(result.svg,/A&amp;B &lt;tag&gt; &quot;quoted&quot;/);
  assert.doesNotMatch(result.svg,/<script|<tag>/);
  assert.match(result.svg,/DEMO DATA/);
});
test('more than twelve months are grouped with no points, activities or category totals lost',()=>{
  const rows=Array.from({length:30},(_,i)=>row(new Date(Date.UTC(2024,i,15)).toISOString().slice(0,10),i%2?'Publish a Post':'Comment / Reply',i-10,i%3+1));
  const result=Share.render({entries:rows});
  assert.ok(result.periods.length<=12);assert.equal(result.periods.reduce((n,p)=>n+p.months,0),30);
  assert.equal(result.periods[0].from,'2024-01');assert.equal(result.periods.at(-1).to,'2026-06');
  assert.equal(result.periods.reduce((n,p)=>n+p.points,0),Core.summarize(rows).points);
  assert.equal(result.periods.reduce((n,p)=>n+p.count,0),Core.summarize(rows).count);
  assert.equal(result.periods.reduce((n,p)=>n+p.entries,0),30);
  assert.match(result.svg,/consecutive months; all imported activity is included/);
  for(const category of ['Posts','Comments']){
    assert.equal(result.periods.reduce((n,p)=>n+(p.categories[category]?.points||0),0),Core.summarize(rows).byCategory[category].points);
  }
});
test('week and day selections, activity metric and total style are preserved',()=>{
  const rows=[row('2026-11-01','Publish a Post',10,4),row('2026-12-31','Event Registration',0,3)];
  for(const period of ['week','day']){
    const result=Share.render({entries:rows,period,metric:'count',style:'total'});
    assert.match(result.svg,new RegExp('Activities by '+period));
    assert.match(result.svg,/Total activities/);
    assert.ok(result.periods.length<=12);
    assert.equal(result.periods.reduce((n,p)=>n+p.count,0),7);
    assert.equal(result.periods.reduce((n,p)=>n+p.points,0),10);
  }
  assert.match(Share.render({entries:rows,period:'week'}).svg,/Weeks start Monday/);
});
test('zero and negative point bars retain exact net values and valid geometry',()=>{
  const rows=[row('2026-10-01','Publish a Post',20),row('2026-10-02','Adjustment',-30),row('2026-11-01','Event Registration',0),row('2026-12-01','Publish a Post',10)];
  for(const style of ['stacked','total']){
    const result=Share.render({entries:rows,style});
    assert.deepEqual(result.periods.map(p=>p.points),[-10,0,10]);
    assert.match(result.svg,/data-points="-10"/);assert.match(result.svg,/data-points="0"/);
    assert.doesNotMatch(result.svg,/NaN|Infinity|height="-|width="-/);
  }
  assert.doesNotMatch(Share.render({entries:[row('2026-12-01','Adjustment',-4)]}).svg,/NaN|Infinity/);
});
test('themes and demo badges are explicit, rendering is deterministic and assets are self contained',()=>{
  const first=Share.render({entries,theme:'paper'}),again=Share.render({entries,theme:'paper'});
  assert.equal(first.svg,again.svg);assert.match(first.svg,/#f5f0e6/);
  assert.match(Share.render({entries,theme:'midnight'}).svg,/#0e1323/);
  assert.doesNotMatch(first.svg,/DEMO DATA|foreignObject|<image|@import|@font-face|https:\/\//i);
  assert.match(Share.render({entries,demo:true}).svg,/DEMO DATA/);
});
test('empty and long-label histories render safely within fixed dimensions',()=>{
  const empty=Share.render({entries:[]});assert.equal(empty.summary.dailyActiveDays,0);assert.deepEqual(empty.periods,[]);assert.match(empty.svg,/Import history to build your chart/);
  const long=Share.render({entries,headline:'M'.repeat(1000),handle:'@'.repeat(1000),filterLabel:'W'.repeat(1000)});
  assert.ok(long.svg.length<15000);assert.match(long.svg,/…/);assert.doesNotMatch(long.svg,/NaN|Infinity/);
});
test('every activity category appears with count and points, including zero badges',()=>{
  const rows=Array.from({length:35},(_,i)=>row('2026-12-19','Custom category '+i,i===0?0:i-10,i+1));
  const result=Share.render({entries:rows});
  assert.equal(result.summary.categories.length,35);
  assert.ok(result.height>1000);
  assert.equal((result.svg.match(/data-category=/g)||[]).length,35);
  for(const entry of rows)assert.ok(result.svg.includes(`data-category="${entry.category}" data-count="${entry.count}" data-points="${entry.points}"`));
  assert.match(result.svg,/Full activity breakdown/);
  assert.doesNotMatch(result.svg,/Other categories/);
  assert.match(result.svg,new RegExp(`viewBox="0 0 1600 ${result.height}"`));
});
test('embedded Arc PNG logo is accepted, external or unsafe image sources are ignored',()=>{
  try{
    globalThis.ArcBrandImage='data:image/png;base64,aGVsbG8=';
    assert.match(Share.render({entries}).svg,/<image href="data:image\/png;base64,aGVsbG8="/);
    globalThis.ArcBrandImage='https://example.invalid/logo.png';
    assert.doesNotMatch(Share.render({entries}).svg,/<image/);
    globalThis.ArcBrandImage='data:image/png;base64,abc" onload="evil';
    assert.doesNotMatch(Share.render({entries}).svg,/onload|<image/);
  }finally{delete globalThis.ArcBrandImage;}
});
