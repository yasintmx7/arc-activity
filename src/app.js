(() => {
'use strict';
const C=globalThis.PointsCore, $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>Number(v).toLocaleString(undefined,{maximumFractionDigits:2});
const dateLabel=(v,short=false)=>v?new Date(v+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',...(short?{}:{year:'numeric'}),timeZone:'UTC'}):'—';
const paths={logo:'<path d="M5 18 12 5l7 13M8 13h8"/>',upload:'<path d="M12 16V4m-4 4 4-4 4 4M5 15v5h14v-5"/>',download:'<path d="M12 4v12m-4-4 4 4 4-4M5 17v3h14v-3"/>',shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',moon:'<path d="M20 14A8 8 0 0 1 10 4a8.5 8.5 0 1 0 10 10Z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',left:'<path d="M19 12H5m5-5-5 5 5 5"/>',post:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h4"/>',event:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18m-14 5 3 2 5-4"/>',club:'<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m1-16a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 5"/>',chart:'<path d="M4 20h16M7 16v-5m5 5V4m5 12V8"/>',points:'<path d="m12 3 2.5 5.5 6 .8-4.4 4.2 1.1 6-5.2-3-5.2 3 1.1-6L3.5 9.3l6-.8L12 3Z"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',file:'<path d="M14 2H5v20h14V7l-5-5Z"/><path d="M14 2v6h5M8 13h8m-8 4h5"/>'};
const icon=(n,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[n]||paths.chart}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon,el.dataset.icon==='logo'?24:18));
if(globalThis.ArcBrandImage){document.querySelector('.mark').innerHTML=`<img src="${globalThis.ArcBrandImage}" alt="" width="36" height="36" style="display:block;width:100%;height:100%;border-radius:inherit;object-fit:cover">`;const favicon=document.createElement('link');favicon.rel='icon';favicon.type='image/png';favicon.href=globalThis.ArcBrandImage;document.head.append(favicon);}
const colors=new Map([['Posts','#7760db'],['Comments','#b7a3ed'],['Videos','#439d99'],['Reading','#85bcb2'],['Daily activity','#d1d6e7'],['Event attendance','#e6aa64'],['In-person events','#d78955'],['Event registrations','#e9c99b'],['Clubs joined','#6496c8'],['Onboarding','#96a8cd'],['Speaking','#d68ba4'],['Hackathons','#bc83ba'],['Arc Studio','#9192bb']]);
const extraColors=['#9495aa','#b3a0bb','#a4b49d','#c6ac96'];
function color(cat){if(!colors.has(cat))colors.set(cat,extraColors[(colors.size-13+400)%extraColors.length]);return colors.get(cat);}
let entries=[],source=null,filtered=[],logRows=[],chartBuckets=[],metric='points',style='stacked',page=1,pending=null,demo=false,removed=0;
let shareEntries=[],shareCard=null,shareTheme='midnight';
const pageSize=15;
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').hidden=true,4000);}
function download(name,content,type){const blob=content instanceof Blob?content:new Blob([content],{type});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);}
function openImport(){pending=null;$('parse-result').hidden=true;$('duplicate-option').hidden=true;$('confirm-import').hidden=true;$('dedupe').checked=false;$('import-dialog').showModal();setTimeout(()=>$('paste').focus(),50);}
document.querySelectorAll('[data-action="import"]').forEach(el=>el.onclick=openImport);
document.querySelectorAll('[data-close]').forEach(el=>el.onclick=()=>$(el.dataset.close).close());
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}}));
$('help-button').onclick=openImport;
$('theme').onclick=()=>{const dark=document.documentElement.dataset.theme!=='dark';document.documentElement.dataset.theme=dark?'dark':'light';$('theme').innerHTML=icon(dark?'sun':'moon');$('theme').setAttribute('aria-label',`Switch to ${dark?'light':'dark'} theme`);if(entries.length)drawChart();};
$('paste').oninput=()=>{pending=null;$('parse-result').hidden=true;$('duplicate-option').hidden=true;$('confirm-import').hidden=true;};
function analyze(){
 const raw=$('paste').value;
 pending=C.parseHistory(raw);const s=C.summarize(pending.entries),box=$('parse-result');box.hidden=false;box.classList.toggle('error',!s.entryCount);
 if(!s.entryCount){box.innerHTML=`<strong>${raw.trim()?'No complete entries found.':'Paste your history first.'}</strong><p>Each entry needs an activity name, x count, date and points. Text exports and this dashboard’s CSV exports are supported.</p>${issueList(pending.issues)}`;$('confirm-import').hidden=true;$('duplicate-option').hidden=true;return;}
 box.innerHTML=`<strong>${fmt(s.entryCount)} entries · ${fmt(s.count)} activities · ${fmt(s.points)} points</strong><p>${esc(dateLabel(s.from))} – ${esc(dateLabel(s.to))}. ${fmt(s.zeroPointEntries)} zero-point entries included.</p>${pending.duplicates.length?`<p>${fmt(pending.duplicates.length)} possible repeats found. They stay included by default because they may be valid.</p>`:''}${pending.issues.length?`<p><b>${fmt(pending.issues.length)} import warning${pending.issues.length===1?'':'s'}.</b> Check the skipped text below before continuing.</p>${issueList(pending.issues)}`:''}${pending.unknownActivities.length?`<p>Kept as written: ${pending.unknownActivities.map(esc).join(', ')}.</p>`:''}`;
 $('duplicate-option').hidden=!pending.duplicates.length;$('confirm-import').hidden=false;$('confirm-import').innerHTML=`${pending.issues.length?'Open dashboard with valid entries':'Open dashboard'}${icon('arrow')}`;
}
function issueList(issues){return issues.length?'<ul>'+issues.map(i=>`<li>Line ${fmt(i.line)}: ${esc(i.message)}${i.text?` <span>${esc(i.text)}</span>`:''}</li>`).join('')+'</ul>':'';}
$('analyze').onclick=analyze;
$('confirm-import').onclick=()=>{if(!pending?.entries.length)return;const n=$('dedupe').checked?pending.duplicates.length:0;const chosen=n?C.removeDuplicates(pending.entries):pending.entries;load(chosen,pending,false,n);$('import-dialog').close();window.scrollTo({top:0,behavior:'smooth'});toast(`${fmt(chosen.length)} entries imported. Your dashboard is ready.`);};
$('file-button').onclick=()=>$('file').click();
async function readFile(file){if(!file)return;if(file.size>12*1024*1024){toast('Please use a text or CSV file smaller than 12 MB.');return;}try{$('paste').value=await file.text();analyze();}catch{toast('This file could not be read. Try pasting its text instead.');}}
$('file').onchange=async e=>{await readFile(e.target.files[0]);e.target.value='';};
['dragenter','dragover'].forEach(ev=>$('paste').addEventListener(ev,e=>{e.preventDefault();$('paste').classList.add('over');}));
['dragleave','drop'].forEach(ev=>$('paste').addEventListener(ev,e=>{e.preventDefault();$('paste').classList.remove('over');}));
$('paste').addEventListener('drop',e=>{if(e.dataTransfer.files.length)readFile(e.dataTransfer.files[0]);else{const t=e.dataTransfer.getData('text/plain');if(t){$('paste').value=t;analyze();}}});
function load(data,meta,isDemo=false,removedCount=0){
 entries=data;source={issues:meta?.issues||[],duplicates:meta?.duplicates||[],unknownActivities:meta?.unknownActivities||[],ignoredLines:meta?.ignoredLines||0,format:meta?.format||'text'};demo=isDemo;removed=removedCount;page=1;
 const total=C.summarize(entries);
 $('category').innerHTML='<option value="">All activities</option>'+total.categories.map(x=>`<option value="${esc(x.category)}">${esc(x.category)}</option>`).join('');
 ['from','to'].forEach(id=>{$(id).value='';$(id).min=total.from;$(id).max=total.to;});
 $('search').value='';$('sort').value='newest';$('welcome').hidden=true;$('dashboard').hidden=false;$('demo-badge').hidden=!demo;$('clear').hidden=false;$('save-report').hidden=false;
 $('load-summary').textContent=`${fmt(total.entryCount)} imported entries · ${fmt(total.count)} activities\nOnly the history you imported is shown.`;
 render();
}
function countFor(s,...cats){return cats.reduce((a,c)=>a+(s.byCategory[c]?.count||0),0);}
function pointsFor(s,...cats){return cats.reduce((a,c)=>a+(s.byCategory[c]?.points||0),0);}
function kpi(label,value,sub,ic,main=false){return `<article class="kpi panel${main?' main':''}"><span class="kpi-icon">${icon(ic,20)}</span><span class="kpi-label">${label}</span><div class="kpi-value">${fmt(value)}</div><p class="kpi-sub">${sub}</p></article>`;}
function render(){
 const from=$('from').value,to=$('to').value,cat=$('category').value;
 const reversed=from&&to&&from>to;
 filtered=reversed?[]:entries.filter(e=>(!from||e.date>=from)&&(!to||e.date<=to)&&(!cat||e.category===cat));
 const s=C.summarize(filtered),all=C.summarize(entries);
 $('share-png').disabled=!filtered.length;
 $('filter-note').textContent=reversed?'From date must be before the end date.':(from||to||cat?`${fmt(s.entryCount)} of ${fmt(all.entryCount)} entries shown`:'Showing all imported history');
 $('date-caption').textContent=s.entryCount?`${dateLabel(s.from)} – ${dateLabel(s.to)} · ${fmt(s.count)} activities${cat?' · '+cat:''}`:'No activity matches your filters.';
 const attended=countFor(s,'Event attendance','In-person events');
 $('kpis').innerHTML=kpi('Total points',s.points,`${fmt(s.count)} activities${s.deducted?' · '+fmt(s.deducted)+' pts deducted':' in this view'}`,'points',true)+kpi('Posts published',countFor(s,'Posts'),`${fmt(pointsFor(s,'Posts'))} points from posts`,'post')+kpi('Events attended',attended,`${fmt(countFor(s,'Event attendance'))} online · ${fmt(countFor(s,'In-person events'))} in person`,'event')+kpi('Clubs joined',countFor(s,'Clubs joined'),`${fmt(pointsFor(s,'Clubs joined'))} points from club joins`,'club');
 $('quick-stats').innerHTML=[['Comments',countFor(s,'Comments')],['Videos watched',countFor(s,'Videos')],['Content read',countFor(s,'Reading')],['Event registrations',countFor(s,'Event registrations')],['Daily active days',s.dailyActiveDays],['Days with activity',s.activeDays]].map(([label,n])=>`<div class="quick-stat"><b>${fmt(n)}</b><span>${label}</span></div>`).join('');
 renderNotice(all);renderBreakdown(s);drawChart();page=1;renderHistory();
}
function renderNotice(all){
 const issues=source?.issues?.length||0,repeats=source?.duplicates?.length||0,unknown=source?.unknownActivities?.length||0;
 $('import-notice').hidden=!(issues||repeats||unknown||all.zeroPointEntries);
 $('notice-title').textContent=issues?`${fmt(issues)} import warning${issues===1?'':'s'} to review`:'A quick note about your import';
 const parts=[];if(all.zeroPointEntries)parts.push(`${fmt(all.zeroPointEntries)} zero-point entries are included`);if(repeats)parts.push(removed?`${fmt(removed)} exact repeats were removed by your choice`:`${fmt(repeats)} possible repeats are kept`);if(unknown)parts.push(`${fmt(unknown)} source label${unknown===1?' is':'s are'} kept as written`);if(issues)parts.push('some text could not be imported');
 $('notice-text').textContent=parts.join(' · ')+'.';
}
function renderBreakdown(s){
 const max=Math.max(1,...s.categories.map(c=>Math.abs(c.points)));
 $('breakdown').innerHTML=s.categories.length?s.categories.map(c=>`<div class="break-row"><button data-cat="${esc(c.category)}" title="Filter to ${esc(c.category)}"><span class="break-name"><i class="dot" style="background:${color(c.category)}"></i><span>${esc(c.category)} <span class="muted">(${fmt(c.count)})</span></span></span><span class="break-values">${fmt(c.points)}<small>pts</small></span></button><div class="track"><i style="width:${Math.abs(c.points)/max*100}%;background:${color(c.category)}"></i></div></div>`).join(''):'<p class="empty-result">No activities in this view.</p>';
 $('breakdown').querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{$('category').value=b.dataset.cat;render();});
}
['from','to','category'].forEach(id=>$(id).onchange=render);
$('reset').onclick=()=>{['from','to','category'].forEach(id=>$(id).value='');render();};
function getGroups(){
 return C.summarize(filtered).categories.map(c=>({name:c.category==='Event attendance'?'Online attendance':c.category,cats:[c.category],color:color(c.category)}));
}
function drawChart(){
 const period=$('period').value;
 chartBuckets=C.buckets(filtered,period);
 $('chart-heading').textContent=metric==='points'?'Points over time':'Activities over time';
 $('chart-subtitle').textContent=metric==='points'?`Where your points came from, ${period} by ${period}.`:`Activity counts, including zero-point entries, by ${period}.`;
 if(!chartBuckets.length){$('chart').innerHTML='<div class="empty-result"><strong>No activity in this view</strong>Try another date range or reset your filters.</div>';$('legend').innerHTML='';$('chart-insight').textContent='Nothing to show';$('period-data').innerHTML='';$('save-chart').disabled=true;return;}
 $('save-chart').disabled=false;
 const groups=getGroups(),n=chartBuckets.length;
 // Cap visible chart density; full-resolution numbers remain in the period table.
 const sparse=n>800;
 const displayed=sparse?chartBuckets.filter(b=>b.entries):chartBuckets;
 const showYear=new Set(displayed.map(b=>b.key.slice(0,4))).size>1;
 const W=Math.max(560,Math.min(22000,displayed.length*(period==='month'?65:period==='week'?35:24)+65)),H=270;
 const m={l:47,r:18,t:22,b:39},iw=W-m.l-m.r,ih=H-m.t-m.b;
 const css=getComputedStyle(document.documentElement),ink=css.getPropertyValue('--ink').trim(),muted=css.getPropertyValue('--muted').trim(),line=css.getPropertyValue('--line').trim(),panel=css.getPropertyValue('--panel').trim();
 const vals=displayed.map(b=>groups.map(g=>g.cats.reduce((a,c)=>a+(b.categories[c]?.[metric]||0),0)));
 let max=1,min=0;
 vals.forEach((v,j)=>{max=Math.max(max,style==='total'?displayed[j][metric]:v.reduce((a,x)=>a+Math.max(0,x),0));min=Math.min(min,style==='total'?displayed[j][metric]:v.reduce((a,x)=>a+Math.min(0,x),0));});
 const span=max-min,step=Math.max(metric==='count'?1:0.01,nice(span/4)),top=Math.ceil(max/step)*step,bottom=Math.floor(min/step)*step;
 const y=v=>m.t+(top-v)/(top-bottom)*ih,band=iw/displayed.length,bw=Math.min(40,band*.58),base=y(0);
 let svg=`<svg id="chart-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" style="min-width:${W}px" role="img" aria-labelledby="svg-title svg-desc"><title id="svg-title">${metric==='points'?'Points':'Activities'} by ${period}</title><desc id="svg-desc">${esc(chartBuckets.map(b=>`${b.label}: ${fmt(b[metric])}`).slice(0,40).join('; '))}. Full values are in the numbers by period table.</desc><rect width="${W}" height="${H}" fill="${panel}"/>`;
 for(let v=bottom;v<=top+step*.01;v+=step){const py=y(v);svg+=`<line x1="${m.l}" x2="${W-m.r}" y1="${py}" y2="${py}" stroke="${line}" ${Math.abs(v)<1e-7?'':'stroke-dasharray="3 4"'}/><text x="${m.l-10}" y="${py+4}" text-anchor="end" fill="${muted}" font-size="10" font-family="Segoe UI,system-ui,sans-serif">${fmt(v)}</text>`;}
 displayed.forEach((b,j)=>{
  const x=m.l+band*(j+.5),idx=chartBuckets.indexOf(b);let pos=0,neg=0;
  svg+=`<g class="chart-tile" role="button" tabindex="0" data-bucket="${idx}" aria-label="${esc(b.label)}: ${fmt(b[metric])} ${metric==='points'?'points':'activities'}. Filter to this period."><title>${esc(b.label)}: ${fmt(b[metric])} ${metric==='points'?'points':'activities'}</title><rect class="hit" x="${x-band/2+1}" y="${m.t-10}" width="${Math.max(1,band-2)}" height="${ih+25}" fill="transparent" rx="4"/>`;
  const stack=style==='total'?[{v:b[metric],c:color('Posts')}]:groups.map((g,i)=>({v:vals[j][i],c:g.color}));
  stack.forEach(({v,c})=>{if(!v)return;const start=v>0?pos:neg,end=start+v;const yy=Math.min(y(start),y(end)),hh=Math.abs(y(start)-y(end));svg+=`<rect x="${x-bw/2}" y="${yy}" width="${bw}" height="${Math.max(.5,hh)}" fill="${c}" rx="1.5" pointer-events="none"/>`;if(v>0)pos=end;else neg=end;});
  if(b[metric]===0)svg+=`<circle cx="${x}" cy="${base}" r="3" fill="${muted}" pointer-events="none"/>`;
  if(displayed.length<=14)svg+=`<text x="${x}" y="${Math.max(13,y(pos)-7)}" text-anchor="middle" font-size="10" font-family="Segoe UI,system-ui,sans-serif" fill="${ink}" pointer-events="none">${fmt(b[metric])}</text>`;
  const dt=new Date(b.key+(period==='month'?'-01':'')+'T00:00:00Z');
  const label=dt.toLocaleDateString('en-US',{month:'short',...(period==='month'?{}:{day:'numeric'}),...(showYear?{year:'2-digit'}:{}),timeZone:'UTC'});
  const every=Math.max(1,Math.ceil((showYear?70:48)/band));
  if(j%every===0)svg+=`<text x="${x}" y="${H-15}" text-anchor="middle" font-size="10" font-family="Segoe UI,system-ui,sans-serif" fill="${muted}" pointer-events="none">${esc(label)}</text>`;
  svg+='</g>';
 });
 svg+='</svg>';$('chart').innerHTML=svg;
 $('legend').innerHTML=style==='total'?`<span class="legend-item"><i class="dot" style="background:${color('Posts')}"></i>Total ${metric==='points'?'points':'activities'}</span>`:groups.map(g=>`<span class="legend-item"><i class="dot" style="background:${g.color}"></i>${esc(g.name)}</span>`).join('');
 const best=chartBuckets.reduce((a,b)=>b[metric]>a[metric]?b:a);$('chart-insight').innerHTML=`Best ${period}: <b>${esc(best.label)}</b> · ${fmt(best[metric])} ${metric==='points'?'pts':'activities'}${sparse?' · Empty periods hidden in chart':''}`;
 $('chart').querySelectorAll('[data-bucket]').forEach(el=>{const b=chartBuckets[+el.dataset.bucket];el.onclick=()=>filterPeriod(b,period);el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();filterPeriod(b,period);}};el.onpointermove=e=>showTip(b,e.clientX,e.clientY);el.onpointerleave=hideTip;el.onfocus=()=>{const r=el.getBoundingClientRect();showTip(b,r.left+r.width/2,r.top+25);};el.onblur=hideTip;});
 renderPeriodTable(groups);
}
function nice(v){const p=10**Math.floor(Math.log10(v||1)),n=v/p;return(n<=1?1:n<=2?2:n<=5?5:10)*p;}
function hideTip(){$('tooltip').hidden=true;}
function showTip(b,x,y){const tip=$('tooltip');tip.innerHTML=`<strong>${esc(b.label)} · ${fmt(b[metric])} ${metric==='points'?'pts':'activities'}</strong>`+Object.entries(b.categories).map(([n,v])=>`<div><span>${esc(n)}</span><b>${fmt(v[metric])}</b></div>`).join('');tip.hidden=false;const r=tip.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(innerWidth-r.width-8,x+14))+'px';tip.style.top=Math.max(8,Math.min(innerHeight-r.height-8,y+15))+'px';}
function filterPeriod(b,period){
 const start=b.key+(period==='month'?'-01':'');const end=new Date(start+'T00:00:00Z');if(period==='month'){end.setUTCMonth(end.getUTCMonth()+1);end.setUTCDate(0);}else if(period==='week')end.setUTCDate(end.getUTCDate()+6);
 const all=C.summarize(entries),finish=end.toISOString().slice(0,10);
 $('from').value=start<all.from?all.from:start;$('to').value=finish>all.to?all.to:finish;hideTip();render();
}
function renderPeriodTable(groups){
 const categories=C.summarize(filtered).categories.map(c=>c.category);
 // Show the exact values for every category behind the chart.
 $('period-data').innerHTML=`<table><thead><tr><th>Period</th>${categories.map(c=>`<th class="points-col">${esc(c)}</th>`).join('')}<th class="points-col">Total ${metric==='points'?'points':'activities'}</th></tr></thead><tbody>${chartBuckets.map(b=>`<tr><td style="white-space:nowrap">${esc(b.label)}</td>${categories.map(c=>`<td class="points-col">${fmt(b.categories[c]?.[metric]||0)}</td>`).join('')}<td class="points-col">${fmt(b[metric])}</td></tr>`).join('')}</tbody></table>`;
}
document.querySelectorAll('[data-metric]').forEach(el=>el.onclick=()=>{metric=el.dataset.metric;document.querySelectorAll('[data-metric]').forEach(b=>b.setAttribute('aria-pressed',b===el));drawChart();});
document.querySelectorAll('[data-style]').forEach(el=>el.onclick=()=>{style=el.dataset.style;document.querySelectorAll('[data-style]').forEach(b=>b.setAttribute('aria-pressed',b===el));drawChart();});
$('period').onchange=drawChart;
function renderHistory(){
 const query=$('search').value.trim().toLocaleLowerCase(),sort=$('sort').value;
 logRows=filtered.filter(e=>!query||[e.activity,e.category,e.title,e.date].join(' ').toLocaleLowerCase().includes(query)).sort((a,b)=>sort==='oldest'?a.date.localeCompare(b.date):sort==='points'?b.points-a.points||b.date.localeCompare(a.date):b.date.localeCompare(a.date));
 const pages=Math.max(1,Math.ceil(logRows.length/pageSize));page=Math.min(page,pages);
 const rows=logRows.slice((page-1)*pageSize,page*pageSize);
 $('history-body').innerHTML=rows.length?rows.map(e=>`<tr><td class="date">${esc(dateLabel(e.date))}</td><td><div class="activity-name">${esc(e.category)}${e.duplicateOf&&!removed?'<span class="tag" title="Another imported entry has identical values. Both are kept.">Possible repeat</span>':''}${!C.isKnownActivity(e.activity)?'<span class="tag">Source label</span>':''}</div><div class="activity-title">${esc(e.title||e.activity)}</div></td><td class="count-col">${fmt(e.count)}</td><td class="points-col ${e.points>0?'positive':e.points<0?'negative':'zero'}">${e.points>0?'+':''}${fmt(e.points)}</td></tr>`).join(''):'<tr><td colspan="4"><div class="empty-result"><strong>No matching entries</strong>Try a different search or reset your filters.</div></td></tr>';
 $('log-count').textContent=fmt(logRows.length)+' entries';$('page-info').textContent=logRows.length?`${fmt((page-1)*pageSize+1)}–${fmt(Math.min(page*pageSize,logRows.length))} of ${fmt(logRows.length)} entries`:'0 entries';$('page-number').textContent=`${page} / ${pages}`;$('prev').disabled=page<=1;$('next').disabled=page>=pages;$('export-csv').disabled=!logRows.length;
}
$('search').oninput=()=>{page=1;renderHistory();};$('sort').onchange=()=>{page=1;renderHistory();};
$('prev').onclick=()=>{page--;renderHistory();};$('next').onclick=()=>{page++;renderHistory();};
$('export-csv').onclick=()=>{download('arc-activity-history.csv',C.csv(logRows),'text/csv;charset=utf-8');toast(`${fmt(logRows.length)} entries exported, with current filters and search.`);};
$('save-chart').onclick=()=>$('share-png').click();
function renderShare(){
 if(!shareEntries.length)return null;
 shareCard=globalThis.ArcShare.render({entries:shareEntries,headline:$('share-headline').value,handle:$('share-handle').value,theme:shareTheme,demo,filterLabel:$('category').value,period:$('period').value,metric,style});
 $('share-preview').innerHTML=shareCard.svg;
 $('image-size').textContent=`High-resolution ${cardSize(shareCard)} PNG. Includes the chart and totals in this view.`;
 return shareCard;
}
function cardSize(card){return fmt(card.width*2)+' × '+fmt(card.height*2);}
$('share-png').onclick=()=>{if(!filtered.length)return;shareEntries=filtered.slice();renderShare();$('share-dialog').showModal();};
['share-headline','share-handle'].forEach(id=>$(id).oninput=renderShare);
document.querySelectorAll('[data-share-theme]').forEach(el=>el.onclick=()=>{shareTheme=el.dataset.shareTheme;document.querySelectorAll('[data-share-theme]').forEach(b=>b.setAttribute('aria-pressed',b===el));renderShare();});
$('download-png').onclick=async()=>{
 const card=renderShare();if(!card)return;
 const btn=$('download-png');btn.disabled=true;btn.setAttribute('aria-busy','true');btn.textContent='Preparing your PNG…';let imageURL;
 try{
  if(document.fonts?.ready)await document.fonts.ready;
  imageURL=URL.createObjectURL(new Blob([card.svg],{type:'image/svg+xml;charset=utf-8'}));
  const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('Image could not be rendered'));img.src=imageURL;});
  const canvas=document.createElement('canvas');canvas.width=card.width*2;canvas.height=card.height*2;
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Image export is unavailable');ctx.scale(2,2);ctx.drawImage(img,0,0);
  const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!png)throw new Error('PNG could not be created');
  download('arc-activity-chart.png',png,'image/png');toast('Your chart photo is ready.');
 }catch{toast('The PNG could not be created. Try again in a current browser.');}
 finally{if(imageURL)URL.revokeObjectURL(imageURL);btn.disabled=false;btn.removeAttribute('aria-busy');btn.innerHTML=icon('download')+'Download PNG';}
};
$('download-svg').onclick=()=>{const card=renderShare();if(card)download('arc-activity-chart.svg',card.svg,'image/svg+xml;charset=utf-8');};
$('review').onclick=()=>{
 const all=C.summarize(entries);let content=`<section><b>${fmt(all.entryCount)} entries · ${fmt(all.count)} activities · ${fmt(all.points)} points</b><p>${esc(dateLabel(all.from))} – ${esc(dateLabel(all.to))}. Your totals reflect the imported history only.</p></section><section><b>${fmt(all.zeroPointEntries)} zero-point entries included</b><p>Registrations and awards still count as activities when they earn no points.</p></section>`;
 if(source?.duplicates?.length)content+=`<section><b>${fmt(source.duplicates.length)} possible repeat entries ${removed?'removed':'kept'}</b><p>${removed?'You chose to remove exact repeats during import.':'Some records have the same date, activity, count, title and points. They may be valid, so both are included. Re-import and select “Remove exact repeats” only if you know they are duplicates.'}</p></section>`;
 if(source?.unknownActivities?.length)content+=`<section><b>Source labels kept as written</b><p>${source.unknownActivities.map(esc).join(', ')}. These appear as their own categories; their points are not guessed.</p></section>`;
 if(source?.issues?.length)content+=`<section><b>Text that could not be imported</b>${issueList(source.issues)}</section>`;
 if(source?.ignoredLines)content+=`<section><b>Copied page text</b><p>Unrelated page labels may be ignored. Every import warning is listed above.</p></section>`;
 $('review-content').innerHTML=content;$('review-dialog').showModal();
};
$('clear').onclick=()=>{entries=[];filtered=[];source=null;pending=null;demo=false;removed=0;shareEntries=[];shareCard=null;$('share-handle').value='';$('report-seed').textContent='null';$('dashboard').hidden=true;$('welcome').hidden=false;$('clear').hidden=true;$('save-report').hidden=true;$('paste').value='';['kpis','quick-stats','chart','legend','breakdown','history-body','period-data','review-content','parse-result','share-preview'].forEach(id=>$(id).replaceChildren());hideTip();window.scrollTo({top:0,behavior:'smooth'});toast('Ready for a new history.');};
$('save-report').onclick=()=>{
 const doc=document.documentElement.cloneNode(true),seed=doc.querySelector('#report-seed');
 seed.textContent=JSON.stringify({entries,source,demo,removed}).replace(/</g,'\\u003c');
 doc.querySelectorAll('dialog').forEach(d=>d.removeAttribute('open'));doc.querySelector('#paste').textContent='';doc.querySelector('#search').removeAttribute('value');doc.querySelector('#toast').hidden=true;doc.querySelector('#tooltip').hidden=true;
 download('my-arc-activity-report.html','<!doctype html>\n'+doc.outerHTML,'text/html;charset=utf-8');toast('Report saved with your history. Keep this file private.');
};
function demoText(){
 const rows=[];
 const labels={'Publish a Post':['A better way to build','What I learned this week','Sharing a community project'],'Comment / Reply':['A useful conversation'],'Watch a Video':['Community session replay'],'Read Content':['A community update'],'Online Event Participation':['Builders meetup'],'Event Registration':['Upcoming workshop'],'Join a Club':['Builders club'],'Daily Active':['']};
 for(let month=10;month<=12;month++){
  for(let day=4;day<=24;day+=5){
   const date=`2026-${month}-${String(day).padStart(2,'0')}`;
   for(const [activity,points] of [['Daily Active',1],['Watch a Video',4],['Read Content',2]])rows.push(`${activity}\nx1\n${date} · ${labels[activity][0]}\n+${points}`);
   if(day!==9)rows.push(`Publish a Post\nx1\n${date} · ${labels['Publish a Post'][(day+month)%3]}\n+10`);
   rows.push(`Comment / Reply\nx2\n${date} · A useful conversation\n+10`);
  }
  rows.push(`Online Event Participation\nx1\n2026-${month}-18 · Builders meetup\n+20`);
  rows.push(`Event Registration\nx1\n2026-${month}-12 · Upcoming workshop\n-0`);
 }
 rows.push('Join a Club\nx1\n2026-10-04 · Builders club\n+20');
 return rows.join('\n');
}
$('demo').onclick=()=>{const p=C.parseHistory(demoText());load(p.entries,p,true);toast('Demo data loaded. Import your history to see your own numbers.');};
try{const seed=JSON.parse($('report-seed').textContent);if(seed?.entries?.length){const reimport=C.parseHistory(C.csv(seed.entries));load(reimport.entries,seed.source||reimport,!!seed.demo,Number(seed.removed)||0);}}catch{toast('Saved history could not be opened. Please import your history again.');}
// Expose read-only snapshots for functional verification without browser dependencies.
globalThis.ArcActivity={snapshot:()=>({entries:entries.slice(),filtered:filtered.slice(),logRows:logRows.slice(),metric,style,period:$('period').value,page,demo}),demoText};
})();
