(function(root){
  'use strict';
  const DAY = 86400000;
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const MONTH_INDEX = Object.fromEntries(MONTHS.map((m,i)=>[m.toLowerCase(),i]));
  const DATE_PATTERN = /^(?:(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})|(\d{4})-(\d{2})-(\d{2}))(?=$|\s|[·•|])/i;
  const CATEGORY_MAP = new Map();
  function aliases(category,names){ names.forEach(name=>CATEGORY_MAP.set(name,category)); }
  aliases('Posts',['publish a post','publish post','create a post','posts']);
  aliases('Comments',['comment / reply','comment/reply','comment','reply','comments']);
  aliases('Videos',['watch a video','watch video','videos']);
  aliases('Reading',['read content','read an article','read article','reading']);
  aliases('Daily activity',['daily active','daily activity']);
  aliases('Event attendance',['online event participation','online event attendance','event attendance','event participation']);
  aliases('In-person events',['in-person event participation','in person event participation','in-person events']);
  aliases('Event registrations',['event registration','register for an event','event registrations']);
  aliases('Clubs joined',['join a club','join club','clubs joined']);
  aliases('Onboarding',['finish onboarding','complete onboarding','onboarding']);
  aliases('Speaking',['event speaker','speaking']);
  aliases('Hackathons',['hackathon participant','hackathons']);
  aliases('Arc Studio',['arc studio user','arc studio']);
  const CATEGORY_ORDER = ['Posts','Comments','Videos','Reading','Daily activity','Event attendance','In-person events','Event registrations','Clubs joined','Onboarding','Speaking','Hackathons','Arc Studio'];
  function clean(text){ return String(text == null ? '' : text).replace(/\u00a0/g,' ').trim(); }
  function canonicalCategory(activity){ const a=clean(activity).replace(/\s+/g,' '); return CATEGORY_MAP.get(a.toLowerCase()) || a; }
  function isKnownActivity(activity){ return CATEGORY_MAP.has(clean(activity).replace(/\s+/g,' ').toLowerCase()); }
  function isoDate(y,m,d){
    if(!Number.isInteger(y)||y<100||y>9999||!Number.isInteger(m)||m<0||m>11||!Number.isInteger(d)||d<1||d>31)return null;
    const dt=new Date(Date.UTC(y,m,d));
    return dt.getUTCFullYear()===y&&dt.getUTCMonth()===m&&dt.getUTCDate()===d ? `${String(y).padStart(4,'0')}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}` : null;
  }
  function parseDate(text){
    const m=DATE_PATTERN.exec(clean(text)); if(!m)return null;
    const date=m[1]?isoDate(+m[3],MONTH_INDEX[m[1].slice(0,3).toLowerCase()],+m[2]):isoDate(+m[4],+m[5]-1,+m[6]);
    return {date,length:m[0].length};
  }
  function numeric(text){
    const s=clean(text).replace(/[−–]/g,'-').replace(/\s/g,'');
    if(!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s))return null;
    const v=Number(s.replace(/,/g,'')); return Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER ? (Object.is(v,-0)?0:v) : null;
  }
  function issue(line,message,text){ return {line,message,text:clean(text).slice(0,240)}; }
  function attachDuplicates(entries){
    const seen=new Map(),duplicates=[];
    for(const e of entries){
      const key=JSON.stringify([e.date,e.activity,e.category,e.count,e.points,e.title]);
      if(seen.has(key)){ e.duplicateOf=seen.get(key); duplicates.push({id:e.id,duplicateOf:e.duplicateOf,line:e.line}); }
      else seen.set(key,e.id);
    }
    return duplicates;
  }
  function result(entries,issues,format,ignoredLines){
    return {entries,issues,format,ignoredLines:ignoredLines||0,duplicates:attachDuplicates(entries),unknownActivities:[...new Set(entries.filter(e=>!isKnownActivity(e.activity)).map(e=>e.activity))]};
  }
  function makeEntry(entries,date,activity,category,count,points,title,line){
    const e={id:'entry-'+(entries.length+1),date,activity:clean(activity),category:clean(category)||canonicalCategory(activity),count,points,title:clean(title),line};
    entries.push(e);return e;
  }
  function countCandidate(line){
    if(DATE_PATTERN.test(line.text))return null;
    const solo=/^[x×]\s*(\d+)(?=$|\s)(.*)$/i.exec(line.text);
    const inline=/^(.+?)\s+[x×]\s*(\d+)(?=$|\s)(.*)$/i.exec(line.text);
    let activity='',count,rest;
    if(solo){count=+solo[1];rest=clean(solo[2]);}
    else if(inline){activity=clean(inline[1]);count=+inline[2];rest=clean(inline[3]);}
    else return null;
    if(rest&&!DATE_PATTERN.test(rest))return null;
    return {activity,count,rest};
  }
  function parseText(text){
    const lines=String(text).replace(/^\uFEFF/,'').split(/\r?\n|\r/).map((text,i)=>({text:clean(text),line:i+1})).filter(l=>l.text);
    const candidates=[];
    for(let i=0;i<lines.length;i++){
      const c=countCandidate(lines[i]);if(!c)continue;
      c.index=i;c.start=i;
      if(!c.activity&&i>0){
        const prev=lines[i-1];
        if(!countCandidate(prev)&&!DATE_PATTERN.test(prev.text)&&numeric(prev.text)===null&&!/^[+\-−–]$/.test(prev.text)){
          c.activity=prev.text;c.start=i-1;
        }
      }
      candidates.push(c);
    }
    const entries=[],issues=[],used=new Set();let ignored=0;
    const isAvatar=text=>/(?:'s|’s) Avatar$/i.test(text);
    for(let ci=0;ci<candidates.length;ci++){
      const c=candidates[ci],end=ci+1<candidates.length?Math.max(c.index+1,candidates[ci+1].start):lines.length;
      const span=lines.slice(c.index+1,end);
      const line=lines[c.start].line;
      // A failed candidate is still represented by one clear issue, rather than several fragments.
      for(let i=c.start;i<end;i++)used.add(i);
      if(!c.activity){issues.push(issue(line,'Missing activity name before the count.',lines[c.index].text));continue;}
      if(!Number.isSafeInteger(c.count)||c.count<1){issues.push(issue(line,'Activity count must be a positive whole number.',lines[c.index].text));continue;}
      const dateLine=c.rest?{text:c.rest,line:lines[c.index].line}:span.shift();
      const d=dateLine&&parseDate(dateLine.text);
      if(!d){issues.push(issue(line,'Missing or unrecognized date. Use Dec 19th, 2026 or 2026-12-19.',dateLine?dateLine.text:c.activity));continue;}
      if(!d.date){issues.push(issue(dateLine.line,'Invalid calendar date.',dateLine.text));continue;}
      let firstTitle=clean(dateLine.text.slice(d.length)).replace(/^[·•|]\s*/,'');
      let points=null,pointsAt=-1,pointsEnd=-1;
      for(let j=0;j<span.length;j++){
        const s=span[j].text;
        if(/^[+\-−–]$/.test(s)&&span[j+1]){
          const v=numeric(s+span[j+1].text);if(v!==null){points=v;pointsAt=j;pointsEnd=j+1;break;}
        }
        const v=numeric(s);if(v!==null){points=v;pointsAt=j;pointsEnd=j;break;}
      }
      let title;
      if(pointsAt>=0){
        title=[firstTitle,...span.slice(0,pointsAt).map(l=>l.text)].filter(Boolean).join('\n');
        for(const extra of span.slice(pointsEnd+1)){
          if(isAvatar(extra.text))ignored++;
          else issues.push(issue(extra.line,'Extra text after this entry was not imported.',extra.text));
        }
      }else{
        const joined=[firstTitle,...span.map(l=>l.text)].filter(Boolean).join('\n');
        const pm=/(?:^|\s)([+\-−–]\s*(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?)\s*$/.exec(joined);
        if(pm){points=numeric(pm[1]);title=clean(joined.slice(0,pm.index));}
      }
      if(points===null){issues.push(issue(line,'Missing or invalid points value. Include +10, -5 or a separate sign and number.',[dateLine.text,...span.map(l=>l.text)].join(' ')));continue;}
      makeEntry(entries,d.date,c.activity,canonicalCategory(c.activity),c.count,points,title,line);
    }
    let block=[];
    function flush(){if(block.length){issues.push(issue(block[0].line,`${block.length} unrecognized line${block.length===1?' was':'s were'} not imported.`,block.map(l=>l.text).join(' ')));block=[];}}
    lines.forEach((l,i)=>{if(!used.has(i)){ignored++;if(!isAvatar(l.text))block.push(l);}else flush();});flush();
    return result(entries,issues,'text',ignored);
  }
  function splitCSV(text){
    const rows=[],issues=[];let cells=[],cell='',quoted=false,afterQuote=false,line=1,startLine=1;
    const s=String(text).replace(/^\uFEFF/,'');
    function pushCell(){cells.push(cell);cell='';afterQuote=false;}
    function pushRow(){pushCell();if(cells.some(c=>c.trim()))rows.push({cells,line:startLine});cells=[];startLine=line+1;}
    for(let i=0;i<s.length;i++){
      const c=s[i];
      if(quoted){
        if(c==='"'){if(s[i+1]==='"'){cell+='"';i++;}else{quoted=false;afterQuote=true;}}
        else{cell+=c;if(c==='\n')line++;}
      }else if(c==='"'&&cell===''){quoted=true;}
      else if(c===','){pushCell();}
      else if(c==='\n'||c==='\r'){
        if(c==='\r'&&s[i+1]==='\n')i++;
        pushRow();line++;
      }else{
        if(afterQuote&&c.trim()){issues.push(issue(line,'Unexpected text after a quoted CSV field.',c));afterQuote=false;}
        cell+=c;
      }
    }
    if(quoted)issues.push(issue(startLine,'Unclosed quoted CSV field.',''));
    if(cell||cells.length)pushRow();
    return {rows,issues};
  }
  function safeUnquote(text){return /^'[=+\-@\t\r']/.test(text)?text.slice(1):text;}
  function parseCSV(text){
    const data=splitCSV(text),entries=[],issues=data.issues.slice(),header=data.rows.shift();
    if(!header)return result(entries,issues,'csv',0);
    const names=header.cells.map(h=>clean(h).toLowerCase());
    const indices=Object.fromEntries(names.map((h,i)=>[h,i]));
    if(['date','activity','points'].some(k=>indices[k]===undefined)){
      issues.push(issue(header.line,'CSV needs Date, Activity and Points columns. Optional: Category, Count, Title.',header.cells.join(', ')));
      return result(entries,issues,'csv',0);
    }
    for(const row of data.rows){
      const get=name=>indices[name]===undefined?'':clean(row.cells[indices[name]]||'');
      if(row.cells.length!==names.length){issues.push(issue(row.line,'CSV row has a different number of fields than its header.',row.cells.join(', ')));continue;}
      const dateParsed=parseDate(get('date')),activity=safeUnquote(get('activity'));
      const count=indices.count===undefined?1:numeric(get('count'));
      const points=numeric(get('points'));
      if(!dateParsed||!dateParsed.date||dateParsed.length!==get('date').length){issues.push(issue(row.line,'Invalid CSV date. Use YYYY-MM-DD.',get('date')));continue;}
      if(!activity){issues.push(issue(row.line,'Missing CSV activity name.',''));continue;}
      if(!Number.isSafeInteger(count)||count<1){issues.push(issue(row.line,'Activity count must be a positive whole number.',get('count')));continue;}
      if(points===null){issues.push(issue(row.line,'Invalid CSV points value.',get('points')));continue;}
      makeEntry(entries,dateParsed.date,activity,safeUnquote(get('category'))||canonicalCategory(activity),count,points,safeUnquote(get('title')),row.line);
    }
    return result(entries,issues,'csv',0);
  }
  function parseHistory(text){
    const t=String(text==null?'':text).replace(/^\uFEFF/,'');
    if(!t.trim())return result([],[],'text',0);
    const first=t.split(/\r?\n/).find(l=>l.trim())||'';
    const csvLike=first.includes(',')&&/(?:^|,)\s*"?date"?\s*(?:,|$)/i.test(first)&&/(?:^|,)\s*"?(?:activity|points)"?\s*(?:,|$)/i.test(first);
    return csvLike?parseCSV(t):parseText(t);
  }
  function categorySort(a,b){
    const ai=CATEGORY_ORDER.indexOf(a),bi=CATEGORY_ORDER.indexOf(b);
    return (ai<0?999:ai)-(bi<0?999:bi)||a.localeCompare(b);
  }
  function summarize(entries){
    const s={points:0,count:0,entryCount:entries.length,zeroPointEntries:0,earned:0,deducted:0,activeDays:0,dailyActiveDays:0,from:null,to:null,categories:[],byCategory:Object.create(null)};
    const days=new Set(),dailyDays=new Set();
    for(const e of entries){
      s.points+=e.points;s.count+=e.count;
      if(e.points===0)s.zeroPointEntries++;
      if(e.points>0)s.earned+=e.points;else s.deducted-=e.points;
      days.add(e.date);if(!s.from||e.date<s.from)s.from=e.date;if(!s.to||e.date>s.to)s.to=e.date;
      if(e.category==='Daily activity')dailyDays.add(e.date);
      const c=s.byCategory[e.category]||(s.byCategory[e.category]={category:e.category,points:0,count:0,entryCount:0});
      c.points+=e.points;c.count+=e.count;c.entryCount++;
    }
    s.activeDays=days.size;s.dailyActiveDays=dailyDays.size;s.categories=Object.values(s.byCategory).sort((a,b)=>categorySort(a.category,b.category));
    return s;
  }
  function periodKey(date,period){
    if(period==='month')return date.slice(0,7);
    if(period==='day')return date;
    const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);
  }
  function nextKey(key,period){
    if(period==='month'){
      const d=new Date(key+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+1);return d.toISOString().slice(0,7);
    }
    const d=new Date(key+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+(period==='week'?7:1));return d.toISOString().slice(0,10);
  }
  function periodLabel(key,period){
    const d=new Date(key+(period==='month'?'-01':'')+'T00:00:00Z');
    return (period==='week'?'Week of ':'')+MONTHS[d.getUTCMonth()]+' '+(period==='month'?'':d.getUTCDate()+', ')+d.getUTCFullYear();
  }
  function buckets(entries,period){
    if(!['month','week','day'].includes(period))period='month';
    if(!entries.length)return [];
    const map=new Map();let lo=null,hi=null;
    for(const e of entries){
      const key=periodKey(e.date,period);
      if(!lo||key<lo)lo=key;if(!hi||key>hi)hi=key;
      if(!map.has(key))map.set(key,{key,label:periodLabel(key,period),entries:0,points:0,count:0,categories:Object.create(null)});
      const b=map.get(key);b.entries++;b.points+=e.points;b.count+=e.count;
      const c=b.categories[e.category]||(b.categories[e.category]={points:0,count:0,entries:0});c.points+=e.points;c.count+=e.count;c.entries++;
    }
    const out=[];
    const dateLo=new Date(lo+(period==='month'?'-01':'')+'T00:00:00Z'),dateHi=new Date(hi+(period==='month'?'-01':'')+'T00:00:00Z');
    const span=period==='month'?(dateHi.getUTCFullYear()-dateLo.getUTCFullYear())*12+dateHi.getUTCMonth()-dateLo.getUTCMonth():(dateHi-dateLo)/(DAY*(period==='week'?7:1));
    // Extreme date ranges use occupied periods, preserving every imported record.
    if(span>40000)return [...map.values()].sort((a,b)=>a.key.localeCompare(b.key));
    for(let key=lo;key<=hi;key=nextKey(key,period)){
      out.push(map.get(key)||{key,label:periodLabel(key,period),entries:0,points:0,count:0,categories:Object.create(null)});
    }
    return out;
  }
  function removeDuplicates(entries){
    const seen=new Set();return entries.filter(e=>{
      const key=JSON.stringify([e.date,e.activity,e.category,e.count,e.points,e.title]);
      if(seen.has(key))return false;seen.add(key);return true;
    });
  }
  function csv(entries){
    function cell(v,text){let s=String(v==null?'':v);if(text&&/^[=+\-@\t\r']/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
    const out=['Date,Activity,Category,Count,Points,Title'];
    for(const e of entries)out.push([cell(e.date),cell(e.activity,true),cell(e.category,true),cell(e.count),cell(e.points),cell(e.title,true)].join(','));
    return '\uFEFF'+out.join('\r\n');
  }
  const api={parseHistory,summarize,buckets,csv,canonicalCategory,isKnownActivity,removeDuplicates,periodKey,periodLabel,CATEGORY_ORDER};
  root.PointsCore=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
