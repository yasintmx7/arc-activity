'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../src/points-core.js');
function entry(activity='Publish a Post',date='Dec 19th, 2026',points='+10',count=1,title='A title'){
  return `${activity}\nx${count}\n${date} · ${title}\n${points}`;
}
function pick(e){const {id,line,duplicateOf,...rest}=e;return rest;}
test('daily check-in days and all activity days count distinct dates rather than records or xN',()=>{
  const p=C.parseHistory([
    entry('Daily Active','Dec 19th, 2026','+1'),
    entry('Daily Active','Dec 19th, 2026','+1'),
    entry('Daily Active','Dec 20th, 2026','+1',4),
    entry('Publish a Post','Dec 21st, 2026','+30',3),
    entry('Event Registration','Dec 22nd, 2026','+0')
  ].join('\n'));
  const s=C.summarize(p.entries);
  assert.equal(s.dailyActiveDays,2);assert.equal(s.activeDays,4);assert.equal(s.count,10);
});
test('xN counts activities independently and zero/negative points remain visible',()=>{
  const p=C.parseHistory([entry('Publish a Post','Dec 19th, 2026','+10',3),entry('Event Registration','Dec 19th, 2026','-\n0',2),entry('Adjustment','Dec 18th, 2026','−\n15',1)].join('\n'));
  const s=C.summarize(p.entries);
  assert.equal(p.issues.length,0);assert.equal(s.entryCount,3);assert.equal(s.count,6);assert.equal(s.points,-5);assert.equal(s.earned,10);assert.equal(s.deducted,15);assert.equal(s.zeroPointEntries,1);
  assert.equal(s.byCategory.Posts.count,3);assert.equal(s.byCategory.Posts.points,10);
});
test('fully inline and partly inline history imports correctly',()=>{
  const texts=[
    'Publish a Post x2 Dec 19th, 2026 · One · two +20',
    'Publish a Post x2\nDec 19th, 2026 · One · two\n+20',
    'Publish a Post\nx2 Dec 19th, 2026 · One · two\n+\n20',
    'Publish a Post\n× 2\nDecember 19, 2026 · One · two\n+ 20',
    'Publish a Post\nx2\n2026-12-19 · One · two\n+\n20'
  ];
  for(const text of texts){
    const p=C.parseHistory(text);assert.equal(p.issues.length,0,text);assert.equal(p.entries.length,1,text);
    assert.deepEqual(pick(p.entries[0]),{date:'2026-12-19',activity:'Publish a Post',category:'Posts',count:2,points:20,title:'One · two'});
  }
});
test('titles never determine an activity category',()=>{
  const p=C.parseHistory([entry('Watch a Video','Dec 19th, 2026','+4',1,'Join a Club and Event Registration'),entry('Mystery badge','Dec 19th, 2026','+7',1,'Publish a Post')].join('\n'));
  assert.deepEqual(p.entries.map(e=>e.category),['Videos','Mystery badge']);assert.deepEqual(p.unknownActivities,['Mystery badge']);
});
test('wrapped titles and internal signed numbers are retained',()=>{
  const p=C.parseHistory('Read Content\nx1\nDec 19th, 2026 · Changes +2 in the title\nand another line\n+\n4');
  assert.equal(p.entries[0].title,'Changes +2 in the title\nand another line');assert.equal(p.entries[0].points,4);assert.equal(p.issues.length,0);
});
test('blank lines, Unicode spaces, BOM, commas and decimals are supported',()=>{
  const p=C.parseHistory('\uFEFFPublish a Post\r\n\r\nx\u00a02\r\nDec\u00a019th, 2026 · A title\r\n+\r\n1,234.5\r\n');
  assert.equal(p.issues.length,0);assert.equal(p.entries[0].points,1234.5);assert.equal(p.entries[0].count,2);
});
test('bad dates and missing points are surfaced without losing valid neighbours',()=>{
  const p=C.parseHistory([entry('Watch a Video','Feb 30th, 2026','+4'),entry('Read Content','Feb 28th, 2026','not points'),entry('Publish a Post','Mar 1st, 2026','+10')].join('\n'));
  assert.equal(p.entries.length,1);assert.equal(p.entries[0].category,'Posts');assert.equal(p.issues.length,2);
  assert.equal(p.issues[0].line,3);assert.match(p.issues[0].message,/Invalid calendar date/);
  assert.equal(p.issues[1].line,5);assert.match(p.issues[1].message,/points/);
});
test('leap years are validated as actual calendar dates',()=>{
  assert.equal(C.parseHistory(entry('Read Content','Feb 29th, 2024','+2')).entries.length,1);
  assert.equal(C.parseHistory(entry('Read Content','Feb 29th, 2026','+2')).entries.length,0);
});
test('bad activity counts and missing category are reported',()=>{
  const zero=C.parseHistory(entry('Watch a Video','Dec 19th, 2026','+4',0));assert.equal(zero.entries.length,0);assert.match(zero.issues[0].message,/positive whole/);
  const missing=C.parseHistory('x1\nDec 19th, 2026 · test\n+4');assert.equal(missing.entries.length,0);assert.match(missing.issues[0].message,/Missing activity/);
});
test('duplicate detection warns but keeps exact records until explicitly removed',()=>{
  const a=entry(),b=entry('Publish a Post','Dec 19th, 2026','+10',1,'Different title');
  const p=C.parseHistory([a,a,b].join('\n'));assert.equal(p.entries.length,3);assert.equal(p.duplicates.length,1);assert.equal(C.summarize(p.entries).points,30);
  assert.equal(p.entries[1].duplicateOf,p.entries[0].id);assert.equal(C.removeDuplicates(p.entries).length,2);
});
test('no recognized records returns helpful ignored text diagnostics',()=>{
  const p=C.parseHistory('This is a heading\nNothing to import');assert.equal(p.entries.length,0);assert.equal(p.issues.length,1);assert.equal(p.ignoredLines,2);assert.equal(p.issues[0].line,1);
  assert.equal(C.parseHistory('   ').issues.length,0);
});
test('extra text is surfaced while known Avatar alt text is benign',()=>{
  const p=C.parseHistory(entry()+'\nSpeaker\'s Avatar\nUnexpected footer');assert.equal(p.entries.length,1);assert.equal(p.ignoredLines,1);assert.equal(p.issues.length,1);assert.equal(p.issues[0].line,6);
});
test('month gaps are filled and week keys start on Monday across a year boundary',()=>{
  const p=C.parseHistory([entry('Daily Active','Dec 31st, 2026','+1'),entry('Daily Active','Jan 1st, 2027','+1'),entry('Daily Active','Feb 1st, 2027','+1')].join('\n'));
  assert.deepEqual(C.buckets(p.entries,'month').map(b=>b.key),['2026-12','2027-01','2027-02']);
  assert.deepEqual(C.buckets(p.entries.slice(0,2),'week').map(b=>[b.key,b.count]),[['2026-12-28',2]]);
  const gap=C.parseHistory([entry('Daily Active','Jan 1st, 2027','+1'),entry('Daily Active','Mar 1st, 2027','+1')].join('\n'));
  assert.equal(C.buckets(gap.entries,'month')[1].count,0);
});
test('UTC day/week buckets are invariant under local time zones',()=>{
  const saved=process.env.TZ;
  const p=C.parseHistory([entry('Daily Active','Mar 8th, 2026','+1'),entry('Daily Active','Mar 9th, 2026','+1')].join('\n'));
  const results=[];
  for(const tz of ['America/Los_Angeles','Asia/Dhaka','Pacific/Kiritimati']){
    process.env.TZ=tz;results.push(JSON.stringify(C.buckets(p.entries,'week')));
  }
  if(saved===undefined)delete process.env.TZ;else process.env.TZ=saved;
  assert.equal(new Set(results).size,1);
  assert.deepEqual(C.buckets(p.entries,'week').map(b=>b.key),['2026-03-02','2026-03-09']);
});
test('CSV understands quoted multiline text and reports malformed rows',()=>{
  const csv='Date,Activity,Count,Points,Title\r\n2026-12-19,Publish a Post,2,20,"Line one, with comma\nLine two with ""quotes"""\r\n2026-12-20,Watch a Video,1,4\r\n2026-02-30,Read Content,1,2,Invalid';
  const p=C.parseHistory(csv);assert.equal(p.entries.length,1);assert.equal(p.entries[0].title,'Line one, with comma\nLine two with "quotes"');assert.equal(p.entries[0].count,2);assert.equal(p.issues.length,2);
});
test('CSV export roundtrips dangerous spreadsheet text without evaluating formulas',()=>{
  const titles=['=HYPERLINK("bad")','+evil','-evil','@evil',"'=literal","''literal"];
  const entries=titles.map((title,i)=>({id:String(i),date:'2026-12-19',activity:'Publish a Post',category:'Posts',count:1,points:-5,title,line:i+1}));
  const csv=C.csv(entries);assert.match(csv,/'=HYPERLINK/);assert.match(csv,/'\+evil/);
  const p=C.parseHistory(csv);assert.equal(p.issues.length,0);assert.deepEqual(p.entries.map(e=>e.title),titles);assert.deepEqual(p.entries.map(e=>e.points),titles.map(()=>-5));
});
test('untrusted category names cannot pollute objects',()=>{
  const p=C.parseHistory([entry('__proto__'),entry('constructor')].join('\n'));
  const s=C.summarize(p.entries);assert.equal(s.byCategory.__proto__.count,1);assert.equal(s.byCategory.constructor.count,1);assert.equal(C.buckets(p.entries,'month')[0].categories.__proto__.points,10);
});
test('unclosed CSV quoted field reports an issue',()=>{
  const p=C.parseHistory('Date,Activity,Points,Title\n2026-12-19,Publish a Post,10,"unclosed');assert.ok(p.issues.some(i=>/Unclosed/.test(i.message)));
});
test('extreme date spans preserve all real entries without allocating millions of empty days',()=>{
  const p=C.parseHistory([entry('Daily Active','Jan 1st, 0100','+1'),entry('Daily Active','Dec 31st, 9999','+1')].join('\n'));
  const b=C.buckets(p.entries,'day');assert.equal(b.length,2);assert.equal(b.reduce((n,r)=>n+r.count,0),2);
});
