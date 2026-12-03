import {$,esc,id,day,delta,groupBy,track,line,badge,button,tabs,field,select,pair,empty,addButton,text,trimFields,store,replaceRow,sheet} from './shared/app.js';

const db=store(),root=$('#app'),weekdays=['一','二','三','四','五','六','日'];
const subjects=['语文','数学','英语','科学','体育','美术','音乐','阅读','信息技术','道德与法治'];
const colors=['#b9786c','#688fb7','#9785b6','#649487','#78a16e','#b08d56','#b58ead','#8299a6','#7798a9','#a3937a'];
const defaults=[['08:20','09:00'],['09:10','09:50'],['10:10','10:50'],['11:00','11:40'],['14:00','14:40'],['14:50','15:30']].map(([start,end])=>({start,end}));
const periods=[1,2,3,4,5,6], DAY=864e5;
const grade=x=>x.grade+' · '+x.term;
const offset=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const weekday=s=>(new Date(s+'T00:00:00Z').getUTCDay()+6)%7;
const short=s=>s.slice(5).replace('-','/');
const hue=name=>colors[subjects.indexOf(name)]||'#8197a8';
const inTerm=(s,t)=>s>=t.start&&s<=t.end;
const state=t=>day()<t.start?'未开始':day()>t.end?'已结束':'生效中';
const daysLabel=s=>{const n=delta(s,offset(day(),-weekday(day())))/7;return n===0?'本周':n===1?'下周':n===-1?'上周':Math.abs(n)+' 周'+(n>0?'后':'前')};
const isDay=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const hhmm=s=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s||'');
const tableRows=()=>db.rows('tables').filter(t=>isDay(t.start)&&isDay(t.end)&&t.start<=t.end);
let active='',view='day',chosen=day(),notice='',undo=null;
const table=()=>tableRows().find(t=>t.id===active);
function selectTable(t){
  if(!t){active='';return;}
  active=t.id;const today=day();
  chosen=today<t.start?t.start:today>t.end?t.end:today;
}
function initial(){
  if(table())return;
  const all=[...tableRows()].sort((a,b)=>b.start.localeCompare(a.start));
  selectTable(all.find(t=>inTerm(day(),t))||all.find(t=>t.end<day())||all.at(-1));
}
const schedule=t=>Array.isArray(t.periods)&&t.periods.length===6?t.periods:defaults;
function picking(t){
  const all=[...tableRows()].sort((a,b)=>b.start.localeCompare(a.start));
  return '<section class="table-bar row"><div class="grow"><h2>'+esc(t.name)+'</h2><small>'+esc(grade(t))+'</small></div><select data-table aria-label="切换课表">'+all.map(a=>'<option value="'+esc(a.id)+'"'+(a.id===active?' selected':'')+'>'+esc(a.name+' · '+a.term)+'</option>').join('')+'</select></section>';
}
function periodIndex(t){
  const regular=new Map,changes=new Map;
  for(const r of db.rows('lessons'))if(r.tableId===t.id)regular.set(r.weekday+':'+r.period,r);
  for(const r of db.rows('overrides'))if(r.tableId===t.id)changes.set(r.date+':'+r.period,r);
  return (date,p)=>{
    if(!inTerm(date,t))return {};
    const base=regular.get((weekday(date)+1)+':'+p),override=changes.get(date+':'+p);
    return {base,override,row:override?(override.cancelled?null:override):base};
  };
}
function weekbar(start){
  return '<section class="weekhead row"><button type="button" data-week="-1" aria-label="上一周">‹</button><div><strong>'+short(start)+' — '+short(offset(start,6))+'</strong><p><small>'+esc(daysLabel(start))+'</small></p></div><button type="button" data-week="1" aria-label="下一周">›</button></section>';
}
function daily(t,start,find){
  const effective=periods.map(p=>find(chosen,p)),rows=effective.filter(x=>x.row);
  const prep=rows.filter(x=>x.row.note);
  const caption=chosen===day()?'今天的课程':'星期'+weekdays[weekday(chosen)]+'的课程';
  return '<div class="weekstrip">'+weekdays.map((w,i)=>{
    const d=offset(start,i),any=periods.some(p=>find(d,p).row);
    return '<button type="button" data-day="'+d+'" aria-label="'+d+' 星期'+w+'" aria-pressed="'+(d===chosen)+'"><small>'+w+'</small><span class="dayno">'+Number(d.slice(8))+'</span><span class="dot'+(any?'':' blank')+'"></span></button>';
  }).join('')+'</div><div class="row heading"><h2>'+caption+'</h2><small>'+rows.length+' 节</small></div>'+
    (prep.length?'<div class="panel tint prepare"><h3>上课准备</h3>'+prep.map(({row:r})=>line(esc(r.name),esc(r.note))).join('')+'</div>':'')+
    (!inTerm(chosen,t)?empty('这一天不在本学期有效期内。'):'<div class="lesson-stack">'+schedule(t).map((time,i)=>{
      const {row,override}=effective[i],p=i+1;
      return (i===4?'<p class="lunch">午休</p>':'')+'<div class="lesson-line"><span class="timecol">'+esc(time.start)+'<small>'+esc(time.end)+'</small></span>'+
        (row?'<button type="button" class="subject" style="--course:'+hue(row.name)+'" data-slot="'+chosen+':'+p+'"><span class="row"><strong>'+esc(row.name)+'</strong><small>第 '+p+' 节 ›</small></span><span class="muted">'+esc([row.teacher,row.room].filter(Boolean).join(' · ')||'未设置老师和地点')+'</span>'+(override?'<p class="warn">本日有调课</p>':'')+'</button>':
          '<button type="button" class="subject empty-slot" data-slot="'+chosen+':'+p+'">'+(override?.cancelled?'本日停课 · 调整':'空闲 ＋')+'</button>')+'</div>';
    }).join('')+'</div>');
}
function weekly(t,start,find){
  const activeWeek=offset(start,6)>=t.start&&start<=t.end;
  if(!activeWeek)return empty('这一周不在本学期有效期内。');
  const counts=[...groupBy(Array.from({length:7},(_,i)=>periods.map(p=>find(offset(start,i),p).row)).flat().filter(Boolean),x=>x.name)].map(([name,rs])=>[name,rs.length]).sort((a,b)=>b[1]-a[1]);
  const wd=weekdays.slice(0,5);
  return '<div class="panel section" style="padding:8px"><div class="matrix"><span></span>'+wd.map((w,i)=>{
    const d=offset(start,i);
    return '<button type="button" data-day="'+d+'"><strong>'+w+'</strong><br><small>'+Number(d.slice(8))+' 日</small></button>';
  }).join('')+schedule(t).map((time,i)=>{
    const p=i+1;
    return (i===4?'<span class="lunch">午休</span>':'')+'<span class="slot">'+p+'<br><small>'+esc(time.start)+'</small></span>'+wd.map((_,j)=>{
      const d=offset(start,j),{row,override}=find(d,p),valid=inTerm(d,t);
      return '<button type="button" class="lesson-cell '+(row?'has':'')+'" data-slot="'+d+':'+p+'"'+(row?' style="--course:'+hue(row.name)+'"':'')+(!valid?' disabled':'')+'>'+
        (row?esc(row.name)+(override?'<br><small>● 调课</small>':''):override?.cancelled?'停课':valid?'＋':'—')+'</button>';
    }).join('');
  }).join('')+'</div></div><p class="muted section">点星期看当天，点课程格调整。周末在每日视图查看。</p><section class="panel counts section"><h2>本周课程分布</h2>'+
    (counts.length?counts.map(([n,k])=>'<div style="--chart:'+hue(n)+'">'+line(esc(n),k+' 节')+track(k,counts[0][1])+'</div>').join(''):empty('这一周还没有课程。'))+'</section>';
}
function management(){
  const all=tableRows();
  return '<div class="section row"><h2>课表管理</h2>'+button('新建课表','new-table','','primary')+'</div><div class="stack section">'+[...groupBy(all,t=>t.name)].map(([name,ts])=>
    '<h3>'+esc(name)+'</h3>'+[...ts].sort((a,b)=>b.start.localeCompare(a.start)).map(t=>'<article class="panel class-card"><div class="row"><div><h3>'+esc(grade(t))+'</h3><small>'+esc(t.start)+' 至 '+esc(t.end)+'</small></div>'+badge(state(t),state(t)==='生效中'?'good':'')+'</div><div class="split">'+button('配置','config',t.id)+button('查看课表','view-table',t.id,'primary')+'</div></article>').join('')
  ).join('')+(all.length?'':empty('还没有课表。先为一个孩子建立本学期课表。'))+'</div>';
}
function render(){
  initial();
  const t=table(),start=offset(chosen,-weekday(chosen));
  $('#manage').setAttribute('aria-pressed',String(view==='manage'));
  const feedback=notice?'<div class="notice row"><span>'+esc(notice)+'</span>'+(undo?button('撤销','undo'):'')+'</div>':'';
  if(!t||view==='manage'){root.innerHTML=feedback+management();return;}
  const find=periodIndex(t);
  root.innerHTML=picking(t)+feedback+tabs([['day','每日课程'],['week','一周课表']],view)+weekbar(start)+
    (view==='day'?daily(t,start,find):weekly(t,start,find))+addButton('添加课程');
}
function editTable(t){
  const d=t??{start:day()};
  sheet({title:t?'课表配置':'新建课表',body:field('name','孩子姓名',d.name,'text','maxlength="30" required')+
    pair(field('grade','年级 / 班级',d.grade,'text','maxlength="30" required'),field('term','学期名称',d.term,'text','maxlength="30" required'))+
    pair(field('start','生效日期',d.start,'date','required'),field('end','结束日期',d.end,'date','required')),
    extra:t?button('节次时间','configure-periods'):'',
    bind:()=>{const b=$('[data-configure-periods]');if(b)b.onclick=()=>pickPeriod(t);},
    save:async v=>{
      if(!isDay(v.start)||!isDay(v.end)||v.start>v.end)throw Error('请检查学期的起止日期');
      const r={...d,...v,id:t?.id||id(),name:text(v.name,30,true),grade:text(v.grade,30,true),term:text(v.term,30,true)};
      if(t)await db.change(x=>replaceRow(x,'tables',t.id,r));else await db.append('tables',r);
      selectTable(r);notice='课表已保存';undo=null;view='day';render();
    }});
}
function pickPeriod(t){
  const times=schedule(t);
  sheet({title:'节次时间',body:'<div class="split">'+times.map((r,i)=>button('第 '+(i+1)+' 节 '+r.start,'period-change',i)).join('')+'</div>',
    extra:button('返回','period-back'),bind:()=>{
      $('[data-period-back]').onclick=()=>editTable(t);
      document.querySelectorAll('[data-period-change]').forEach(b=>b.onclick=()=>{
        const i=Number(b.dataset.periodChange);
        sheet({title:'第 '+(i+1)+' 节',body:pair(field('start','开始',times[i].start,'time','required'),field('end','结束',times[i].end,'time','required')),save:async v=>{
          if(!hhmm(v.start)||!hhmm(v.end)||v.start>=v.end||i>0&&v.start<times[i-1].end||i<5&&v.end>times[i+1].start)throw Error('上课时段不能重叠，结束要晚于开始');
          const updated={...t,periods:times.map((r,j)=>j===i?v:r)};
          await db.change(x=>replaceRow(x,'tables',t.id,updated));notice='节次时间已保存';undo=null;render();pickPeriod(updated);return true;
        }});
      });
    }});
}
const sameSlot=(a,b,type)=>a.tableId===b.tableId&&a.period===b.period&&(type==='lessons'?a.weekday===b.weekday:a.date===b.date);
async function writeSlot(type,key,next,message){
  const prev=db.rows(type).filter(r=>sameSlot(r,key,type));
  await db.change(state=>{
    const others=(state[type]??[]).filter(r=>!sameSlot(r,key,type));
    state[type]=next?[...others,next]:others;
  });
  undo=async()=>db.change(state=>{state[type]=[...(state[type]??[]).filter(r=>!sameSlot(r,key,type)),...prev]});
  notice=message;render();
}
function editLesson(d,p,startEmpty=false){
  const t=table();if(!t||!inTerm(d,t)){notice='请先选择学期内的日期。';render();return;}
  const find=periodIndex(t),prev=find(d,p),x=prev.row??{};
  const dateOf=w=>offset(d,w-1-weekday(d));
  const write=(date,period,scope,v)=>{
    const row=trimFields({name:text(v.name,30,true),teacher:text(v.teacher,30),room:text(v.room,45),note:text(v.note,80)});
    if(!inTerm(date,t))throw Error('这个日期不在学期内');
    const other=find(date,period);
    if(other.row&&(period!==p||date!==d))throw Error('这个节次已有课程，请从该节次进入调整');
    const type=scope==='once'?'overrides':'lessons';
    const key={tableId:t.id,period,...(scope==='once'?{date}:{weekday:weekday(date)+1})};
    const existing=scope==='once'?other.override:other.base;
    return writeSlot(type,key,{...key,id:existing?.id||id(),...row},scope==='once'?'本日课程已调整':'常规课表已更新');
  };
  const option=button('课程操作','lesson-actions'),fixed=Boolean(prev.row||prev.override)&&!startEmpty;
  const dayChoices=weekdays.map((w,i)=>[String(i+1),'星期'+w]);
  const periodChoices=periods.map(n=>[String(n),'第 '+n+' 节']);
  const core=field('name','课程名称',x.name,'text','maxlength="30" required')+
    '<div class="quick-subjects">'+subjects.slice(0,8).map(n=>button(n,'subject',n)).join('')+'</div>'+
    pair(select('weekday','星期',fixed?[dayChoices[weekday(d)]]:dayChoices,String(weekday(d)+1)),select('period','节次',fixed?[periodChoices[p-1]]:periodChoices,String(p)))+
    pair(field('teacher','老师',x.teacher,'text','maxlength="30"'),field('room','地点',x.room,'text','maxlength="45"'))+
    field('note','上课准备 / 备注',x.note,'text','maxlength="80"')+
    select('scope','应用范围',[['once','只改所选日期'],['rule','本学期常规课表']],fixed?'once':'rule')+'<p id="scope-date" class="sub-date"></p>';
  const layer=()=>sheet({title:prev.row?'调整课程':'添加课程',body:core,extra:prev.row||prev.override?option:'',save:async v=>write(dateOf(Number(v.weekday)),Number(v.period),v.scope,v),
    bind:()=>{
      const dateLabel=()=>{$('#scope-date').textContent='对应日期 '+dateOf(Number($('#sheet-form [name=weekday]').value));};
      $('#sheet-form [name=weekday]').onchange=dateLabel;dateLabel();
      document.querySelectorAll('[data-subject]').forEach(b=>b.onclick=()=>{$('#sheet-form [name=name]').value=b.dataset.subject;});
      const b=$('[data-lesson-actions]');
      if(b)b.onclick=()=>{
        const key={tableId:t.id,date:d,period:p},rule={tableId:t.id,weekday:weekday(d)+1,period:p};
        const choices=(prev.override?button('恢复本日常规','restore'):'')+
          (prev.row&&!prev.override?.cancelled?button('仅这天停课','cancel-class'):'')+
          (prev.base?button('删除整学期这节常规课','delete-rule','','danger'):'');
        sheet({title:'课程操作',body:'<p class="muted">'+esc(d)+' · 第 '+p+' 节</p><div class="sheet-links">'+choices+'</div>',extra:button('返回','back-lesson'),
          bind:()=>{
            $('[data-back-lesson]').onclick=layer;
            const action=(selector,title,fn)=>{const a=$(selector);if(a)a.onclick=()=>sheet({title,body:'<p class="muted">'+esc(d)+' · 第 '+p+' 节</p>',save:fn,submit:'确认',extra:button('返回','back-action'),bind:()=>{$('[data-back-action]').onclick=layer;}});};
            action('[data-restore]','恢复本日常规？',()=>writeSlot('overrides',key,null,'已恢复常规课'));
            action('[data-cancel-class]','仅这天停课？',()=>writeSlot('overrides',key,{...key,id:prev.override?.id||id(),cancelled:true},'本日已停课'));
            action('[data-delete-rule]','删除本学期的这节常规课？',()=>writeSlot('lessons',rule,null,'常规课程已删除'));
          }});
      };
    }});
  layer();
}
root.addEventListener('click',async e=>{
  const d=e.target.closest('button')?.dataset;if(!d)return;
  if(d.tab){view=d.tab;render();}
  else if(d.week){chosen=offset(chosen,Number(d.week)*7);render();}
  else if(d.day){chosen=d.day;view='day';render();}
  else if(d.slot){const [date,p]=d.slot.split(':');editLesson(date,Number(p));}
  else if(d.add!==undefined){
    const t=table();if(!t)return;
    const find=periodIndex(t),p=periods.find(p=>!find(chosen,p).row);
    if(!p){notice='当天没有空节次，可点课格调整。';render();return;}
    editLesson(chosen,p,true);
  }
  else if(d.newTable!==undefined)editTable();
  else if(d.config)editTable(tableRows().find(t=>t.id===d.config));
  else if(d.viewTable){selectTable(tableRows().find(t=>t.id===d.viewTable));view='week';render();}
  else if(d.undo!==undefined&&undo){const f=undo;undo=null;try{await f();notice='已撤销课程调整';}catch(err){notice=err.message}render();}
});
root.addEventListener('change',e=>{if(e.target.matches('[data-table]')){selectTable(tableRows().find(t=>t.id===e.target.value));render();}});
$('#manage').onclick=()=>{view=view==='manage'?'day':'manage';render();};
async function load(){
  const r=$('#reload');r.disabled=true;$('#status').textContent='正在读取…';
  try{await db.load();$('#status').textContent='';render();}catch(e){$('#status').textContent=e.message;}finally{r.disabled=false;}
}
$('#reload').onclick=load;void load();
