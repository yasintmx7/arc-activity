(function(root){
'use strict';
const WIDTH=1600,BASE_HEIGHT=1000,DAY=86400000;
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const THEMES={midnight:{bg:'#0e1323',ink:'#f4f5ee',muted:'#a2afbd',accent:'#d6ff78',secondary:'#72d7c4',panel:'#182131',line:'#344254',negative:'#ff9a8c',glow:'#477563',palette:['#d6ff78','#72d7c4','#a795ee','#78b3ed','#f3cd7a','#ef9a9a','#c5a4d5','#8094ad']},paper:{bg:'#f5f0e6',ink:'#2b2043',muted:'#746a82',accent:'#6c45c5',secondary:'#177e73',panel:'#fffaf1',line:'#d6cddd',negative:'#b34d52',glow:'#b8a3e5',palette:['#6c45c5','#177e73','#b66a9b','#4f82ba','#a78322','#b65252','#8b6aab','#747d8c']}};
function plain(value){return Array.from(String(value==null?'':value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'')).map(c=>c.length===1&&c.charCodeAt(0)>=0xd800&&c.charCodeAt(0)<=0xdfff?'\ufffd':c).join('');}
function escape(value){return plain(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));}
function limit(value,max){const chars=Array.from(plain(value));return chars.length>max?chars.slice(0,max-1).join('')+'…':chars.join('');}
function number(value){const s=String(Object.is(value,-0)?0:value);if(/e/i.test(s))return s.replace(/^-/,'−');const [whole,fraction]=s.split('.');return whole.replace(/^-/,'−').replace(/\B(?=(\d{3})+(?!\d))/g,',')+(fraction?'.'+fraction:'');}
function weight(value){return Array.from(plain(value)).reduce((n,c)=>n+(/[ilI.,:'!| ]/.test(c)?.29:/[MW@%]/.test(c)?.9:/[0-9]/.test(c)?.62:.59),0);}
function fit(value,width,max,min){return Math.max(min,Math.min(max,width/Math.max(1,weight(value))));}
function text(x,y,value,size,color,extra,width){const squeeze=width&&weight(value)*size>width?` textLength="${width}" lengthAdjust="spacingAndGlyphs"`:'';return `<text x="${x}" y="${y}" font-size="${size}" fill="${color}"${squeeze}${extra?' '+extra:''}>${escape(value)}</text>`;}
function dateName(date,short){return +date.slice(8,10)+' '+MONTHS[+date.slice(5,7)-1]+(short?'':' '+date.slice(0,4));}
function monthName(key,short){const y=key.slice(0,4);return MONTHS[+key.slice(5,7)-1]+' '+(short&&+y>=2000&&+y<2100?'’'+y.slice(2):y);}
function indexOf(key,period){return period==='month'?+key.slice(0,4)*12+(+key.slice(5,7)-1):Date.parse(key+'T00:00:00Z')/DAY;}
function keyOf(index,period){return period==='month'?`${String(Math.floor(index/12)).padStart(4,'0')}-${String(index%12+1).padStart(2,'0')}`:new Date(index*DAY).toISOString().slice(0,10);}
function rangeLabel(from,to,period,short){
 if(period==='month'){
  if(from===to)return monthName(from,short);
  if(from.slice(0,4)===to.slice(0,4)){const y=to.slice(0,4);return MONTHS[+from.slice(5,7)-1]+'–'+MONTHS[+to.slice(5,7)-1]+' '+(short&&+y>=2000&&+y<2100?'’'+y.slice(2):y);}
  return monthName(from,short)+'–'+monthName(to,short);
 }
 if(from===to)return (period==='week'?(short?'W/c ':'Week of '):'')+dateName(from,short);
 return dateName(from,short)+'–'+dateName(to,short);
}
function chartPeriods(buckets,summary,period,core){
 if(!buckets.length)return [];
 const first=indexOf(core.periodKey(summary.from,period),period),last=indexOf(core.periodKey(summary.to,period),period),step=period==='week'?7:1,total=Math.round((last-first)/step)+1,groupSize=Math.ceil(total/12),periods=[];
 for(let offset=0;offset<total;offset+=groupSize){
  const end=Math.min(total-1,offset+groupSize-1),from=keyOf(first+offset*step,period),to=keyOf(first+end*step,period);
  periods.push({key:from,from,to,label:rangeLabel(from,to,period,false),shortLabel:rangeLabel(from,to,period,true),units:end-offset+1,months:period==='month'?end-offset+1:0,points:0,count:0,entries:0,categories:Object.create(null)});
 }
 for(const bucket of buckets){const target=periods[Math.floor(Math.round((indexOf(bucket.key,period)-first)/step)/groupSize)];target.points+=bucket.points;target.count+=bucket.count;target.entries+=bucket.entries;for(const [name,data] of Object.entries(bucket.categories)){const c=target.categories[name]||(target.categories[name]={points:0,count:0,entries:0});c.points+=data.points;c.count+=data.count;c.entries+=data.entries;}}
 return periods;
}
function nice(value){const p=Math.pow(10,Math.floor(Math.log10(value||1))),f=value/p;return(f<=1?1:f<=2?2:f<=5?5:10)*p;}
function hueColor(hue,paper){const h=((hue%360)+360)%360/60,s=paper?.48:.57,l=paper?.43:.71,c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs(h%2-1)),m=l-c/2,rgb=h<1?[c,x,0]:h<2?[x,c,0]:h<3?[0,c,x]:h<4?[0,x,c]:h<5?[x,0,c]:[c,0,x];return '#'+rgb.map(v=>Math.round((v+m)*255).toString(16).padStart(2,'0')).join('');}
function render(options){
 const settings=options||{},core=root.PointsCore;if(!core||typeof core.summarize!=='function')throw new Error('PointsCore must be loaded before ArcShare.');
 const entries=Array.isArray(settings.entries)?settings.entries:[],summary=core.summarize(entries),period=['month','week','day'].includes(settings.period)?settings.period:'month',metric=settings.metric==='count'?'count':'points',style=settings.style==='total'?'total':'stacked';
 const HEIGHT=Math.max(BASE_HEIGHT,summary.categories.length*32+560);
 if(summary.dailyActiveDays===undefined)summary.dailyActiveDays=new Set(entries.filter(e=>e.category==='Daily activity').map(e=>e.date)).size;
 const buckets=core.buckets(entries,period),periods=chartPeriods(buckets,summary,period,core),colors=THEMES[settings.theme==='paper'?'paper':'midnight'];
 const headline=limit(plain(settings.headline||'My Arc activity').replace(/\s+/g,' ').trim()||'My Arc activity',64),handle=limit(plain(settings.handle).replace(/\s+/g,' ').trim(),48),filter=limit(plain(settings.filterLabel).replace(/\s+/g,' ').trim(),110),getCount=name=>summary.byCategory[name]?summary.byCategory[name].count:0;
 const stats=[{key:'posts',label:'Posts',value:getCount('Posts')},{key:'replies',label:'Replies',value:getCount('Comments')},{key:'events',label:'Events attended',value:getCount('Event attendance')+getCount('In-person events')},{key:'clubs',label:'Clubs joined',value:getCount('Clubs joined')},{key:'dailyActiveDays',label:'Daily active days',value:summary.dailyActiveDays,note:'Distinct Daily Active dates'}];
 const allNames=summary.categories.slice().sort((a,b)=>Math.abs(b[metric])-Math.abs(a[metric])||a.category.localeCompare(b.category)).map(c=>c.category);
 const categoryColor=name=>{const i=allNames.indexOf(name);return i<colors.palette.length?colors.palette[i]:hueColor(i*137.508+170,settings.theme==='paper');};
 const groups=style==='total'?[{name:metric==='points'?'Total points':'Total activities',cats:allNames,color:colors.accent}]:allNames.map(name=>({name,cats:[name],color:categoryColor(name)}));
 const values=periods.map(p=>groups.map(g=>g.cats.reduce((sum,name)=>sum+(p.categories[name]?.[metric]||0),0)));
 let maximum=0,minimum=0;values.forEach(v=>{maximum=Math.max(maximum,style==='total'?v[0]:v.reduce((s,n)=>s+Math.max(0,n),0));minimum=Math.min(minimum,style==='total'?v[0]:v.reduce((s,n)=>s+Math.min(0,n),0));});
 const tick=Math.max(metric==='count'?1:0.000000001,nice((maximum-minimum)/4||1)),high=Math.ceil(maximum/tick)*tick||tick,low=Math.floor(minimum/tick)*tick;
 let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-labelledby="arc-share-title arc-share-desc"><title id="arc-share-title">Arc Activity chart</title><desc id="arc-share-desc">${escape(number(summary.points)+' recorded points, '+number(summary.count)+' activities, '+number(summary.dailyActiveDays)+' daily active days and '+number(summary.activeDays)+' days with any activity.')}</desc><defs><radialGradient id="arc-share-glow"><stop offset="0" stop-color="${colors.glow}" stop-opacity=".22"/><stop offset="1" stop-color="${colors.bg}" stop-opacity="0"/></radialGradient><linearGradient id="arc-share-bar" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${colors.accent}"/><stop offset="1" stop-color="${colors.secondary}"/></linearGradient></defs><rect width="1600" height="${HEIGHT}" fill="${colors.bg}"/><ellipse cx="1370" cy="100" rx="650" ry="400" fill="url(#arc-share-glow)"/><rect x="26" y="26" width="1548" height="${HEIGHT-52}" rx="24" fill="none" stroke="${colors.line}" stroke-opacity=".6"/><g font-family="Inter,Segoe UI,Arial,sans-serif">`;
 const brand=typeof root.ArcBrandImage==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(root.ArcBrandImage)?root.ArcBrandImage:null;
 if(brand)svg+=`<image href="${brand}" x="80" y="49" width="54" height="54" preserveAspectRatio="xMidYMid meet"/>`;
 else svg+=`<g transform="translate(82 58)" fill="${colors.accent}"><rect width="11" height="32" rx="3"/><rect x="16" y="10" width="11" height="22" rx="3"/><rect x="32" y="-5" width="11" height="37" rx="3"/></g>`;
 svg+=text(154,91,headline,fit(headline,826,43,25),colors.ink,'font-weight="750" letter-spacing="-1.3"',826);
 svg+=text(1520,56,'ARC ACTIVITY'+(settings.demo?' · DEMO DATA':''),13,settings.demo?colors.accent:colors.muted,'font-weight="700" letter-spacing="1.8" text-anchor="end"');
 svg+=text(1520,91,summary.from?dateName(summary.from)+' — '+dateName(summary.to):'No history imported',17,colors.muted,'text-anchor="end"',530);
 if(filter)svg+=text(82,119,'FILTERED VIEW · '+filter,13,colors.secondary,'font-weight="600"',1430);
 const points=number(summary.points);svg+=text(78,201,points,fit(points,340,78,31),colors.accent,'font-weight="800" letter-spacing="-3"',340);svg+=text(82,232,'RECORDED POINTS',13,colors.muted,'font-weight="700" letter-spacing="1.8"');
 stats.forEach((stat,i)=>{const x=446+i*216;svg+=`<g data-stat="${stat.key}" data-value="${stat.value}"><rect x="${x}" y="142" width="202" height="111" rx="13" fill="${colors.panel}" stroke="${colors.line}" stroke-opacity=".65"/>`;svg+=text(x+19,187,number(stat.value),fit(number(stat.value),166,39,21),stat.key==='dailyActiveDays'?colors.accent:colors.ink,'font-weight="750" letter-spacing="-1"',166);svg+=text(x+20,215,stat.label,14,colors.muted,'font-weight="600"',166);if(stat.note)svg+=text(x+20,237,stat.note,10.5,colors.muted,'',166);svg+='</g>';});
 svg+=text(82,278,number(summary.count)+' recorded activities  ·  '+number(getCount('Videos'))+' videos  ·  '+number(getCount('Reading'))+' reads',15,colors.muted,'',1420);
 svg+=`<rect x="64" y="300" width="970" height="${HEIGHT-385}" rx="20" fill="${colors.panel}" stroke="${colors.line}" stroke-opacity=".8"/>`;
 const unit=metric==='points'?'points':'activities';svg+=text(94,341,(metric==='points'?'Points':'Activities')+' by '+period,24,colors.ink,'font-weight="700"');
 const occupied=buckets.filter(p=>p.entries>0);if(occupied.length){const best=occupied.reduce((a,b)=>b[metric]>a[metric]?b:a);svg+=text(94,374,'Best '+period+' · '+best.label+' · '+number(best[metric])+' '+unit,14,colors.secondary,'font-weight="600"',906);}
 svg+=text(94,401,style==='stacked'?'Activity colors match the full breakdown →':(metric==='points'?'Total net points per period':'Total activities per period'),13,colors.muted,'',905);
 if(periods.length){
  const left=154,right=1004,top=452,bottom=HEIGHT-233,y=v=>bottom-(v-low)/(high-low)*(bottom-top),zero=y(0);
  for(let v=low,guard=0;v<=high+tick*.01&&guard<12;v+=tick,guard++){const value=Math.abs(v)<tick*.00001?0:v;svg+=`<line x1="${left}" y1="${y(value)}" x2="${right}" y2="${y(value)}" stroke="${colors.line}" stroke-opacity="${value===0?1:.48}" stroke-width="${value===0?1.5:1}"/>`;svg+=text(left-14,y(value)+5,number(value),fit(number(value),65,13,9),colors.muted,'text-anchor="end"',65);}
  const band=(right-left)/periods.length,barWidth=Math.min(100,band*.66);
  periods.forEach((p,i)=>{const center=left+band*(i+.5);let pos=0,neg=0;svg+=`<g data-period="${escape(p.key)}" data-points="${p.points}" data-count="${p.count}"><title>${escape(p.label+': '+number(p[metric])+' '+unit)}</title>`;
   values[i].forEach((value,g)=>{if(!value)return;let a,b;if(value>0){a=pos;pos+=value;b=pos;}else{a=neg;neg+=value;b=neg;}const yy=Math.min(y(a),y(b)),height=Math.max(.5,Math.abs(y(a)-y(b))),fill=style==='total'?(value<0?colors.negative:'url(#arc-share-bar)'):groups[g].color;svg+=`<rect x="${center-barWidth/2}" y="${yy}" width="${barWidth}" height="${height}" rx="4" fill="${fill}"/>`;});
   if(values[i].every(v=>v===0))svg+=`<rect x="${center-barWidth/2}" y="${zero-1.5}" width="${barWidth}" height="3" rx="1.5" fill="${colors.line}"/>`;
   const label=number(p[metric]),labelY=p[metric]<0?y(neg)+22:y(pos)-13;svg+=text(center,labelY,label,fit(label,band-8,17,10),colors.ink,'font-weight="700" text-anchor="middle"',band-8);svg+=text(center,HEIGHT-175,p.shortLabel,fit(p.shortLabel,band-8,14,9),colors.muted,'text-anchor="middle"',band-8);svg+='</g>';
  });
  const grouped=periods.some(p=>p.units>1),notes=[];if(grouped)notes.push('Bars combine up to '+number(Math.max(...periods.map(p=>p.units)))+' consecutive '+period+'s; all imported activity is included.');else notes.push(metric==='points'?'Labels show net points.':'Counts include zero-point activities.');if(period==='week')notes.push('Weeks start Monday.');svg+=text(96,HEIGHT-105,notes.join(' '),12.5,colors.muted,'',906);
 }else svg+=text(550,600,'Import history to build your chart.',24,colors.muted,'text-anchor="middle"');
 svg+=`<rect x="1058" y="300" width="478" height="${HEIGHT-385}" rx="20" fill="${colors.panel}" stroke="${colors.line}" stroke-opacity=".8"/>`;
 svg+=text(1084,341,'Full activity breakdown',21,colors.ink,'font-weight="700"');
 svg+=text(1084,372,'Every category · zero-point actions included',12,colors.muted,'',426);
 svg+=text(1085,401,'ACTIVITY',11,colors.muted,'font-weight="700" letter-spacing="1"');
 svg+=text(1382,401,'COUNT',11,colors.muted,'font-weight="700" text-anchor="end"');
 svg+=text(1510,401,'POINTS',11,colors.muted,'font-weight="700" text-anchor="end"');
 summary.categories.forEach((category,i)=>{const yy=434+i*32;svg+=`<g data-category="${escape(category.category)}" data-count="${category.count}" data-points="${category.points}"><rect x="1085" y="${yy-10}" width="9" height="9" rx="2.5" fill="${categoryColor(category.category)}"/>`+text(1105,yy,category.category,fit(category.category,218,13,9),colors.ink,'',218)+text(1382,yy,number(category.count),fit(number(category.count),52,14,9),colors.muted,'text-anchor="end"',52)+text(1510,yy,number(category.points),fit(number(category.points),111,14,9),category.points<0?colors.negative:colors.ink,'font-weight="650" text-anchor="end"',111)+'</g>';});
 const totalY=456+summary.categories.length*32;svg+=`<line x1="1084" y1="${totalY-20}" x2="1510" y2="${totalY-20}" stroke="${colors.line}"/>`+text(1085,totalY,'TOTAL',12,colors.muted,'font-weight="700"')+text(1382,totalY,number(summary.count),fit(number(summary.count),52,15,9),colors.ink,'font-weight="750" text-anchor="end"',52)+text(1510,totalY,number(summary.points),fit(number(summary.points),111,15,9),colors.accent,'font-weight="750" text-anchor="end"',111);
 svg+=`<g data-stat="activeDays" data-value="${summary.activeDays}">`+text(80,HEIGHT-37,'Arc Activity · '+number(summary.activeDays)+' days with any activity · Imported history',14,colors.muted,'',850)+'</g>';if(handle)svg+=text(1520,HEIGHT-37,handle,fit(handle,560,17,11),colors.ink,'font-weight="600" text-anchor="end"',560);svg+='</g></svg>';
 return {svg,width:WIDTH,height:HEIGHT,summary,periods};
}
const api={render};root.ArcShare=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
