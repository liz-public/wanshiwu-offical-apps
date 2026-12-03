import {$,esc,id,day,button,tabs,field,select,pair,empty,addButton,text,sheet,trimFields,groupBy} from './shared/app.js';
import {page,shift,clock,validDay,validTime,toggle} from './shared/health.js';

const categories=[['work','工作','#8099b7'],['life','生活','#79a08d'],['project','个人项目','#a48cb6'],['travel','出行','#c2a073'],['family','家庭','#bd858a']];
const weekdays=['日','一','二','三','四','五','六'],dow=d=>new Date(d+'T00:00:00Z').getUTCDay();
const cat=k=>categories.find(c=>c[0]===k)??categories[1],minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
const fmtDate=d=>Number(d.slice(5,7))+' 月 '+Number(d.slice(8))+' 日';
const today=()=>day();
let date=today(),tab='day',filter='all';
const ui=page(render),events=()=>ui.db.rows('events').filter(x=>validDay(x.date)&&(x.allDay||validTime(x.start)&&validTime(x.end)&&x.end>x.start));
const shown=()=>events().filter(x=>filter==='all'||filter===x.category);
const daily=d=>shown().filter(x=>x.date===d).sort((a,b)=>Number(b.allDay)-Number(a.allDay)||(a.start??'').localeCompare(b.start??''));
const week=()=>Array.from({length:7},(_,i)=>shift(date,i-(dow(date)+6)%7));
const range=e=>e.allDay?'全天':e.start+'–'+e.end;
const categoryOptions=categories.map(([v,n])=>[v,n]);
function move(n){
  if(tab==='day')date=shift(date,n);else if(tab==='week')date=shift(date,7*n);else{
    const first=new Date(date.slice(0,7)+'-01T00:00:00Z');first.setUTCMonth(first.getUTCMonth()+n);date=first.toISOString().slice(0,10);
  }
  render();
}
function dateGrid(month){
  const first=date.slice(0,7)+'-01',off=(dow(first)+6)%7,days=new Date(Date.UTC(+date.slice(0,4),+date.slice(5,7),0)).getUTCDate();
  const dates=month?Array.from({length:Math.ceil((off+days)/7)*7},(_,i)=>shift(first,i-off)):week();
  return '<div class="cal-grid">'+[...weekdays.slice(1),weekdays[0]].map(x=>'<small>'+x+'</small>').join('')+dates.map(d=>'<button type="button" data-date="'+d+'" aria-label="'+d+'" aria-pressed="'+(d===date)+'" class="'+(d===today()?'today ':'')+(d.slice(0,7)!==date.slice(0,7)?'outside':'')+'"><b>'+Number(d.slice(8))+'</b><span class="dots">'+daily(d).slice(0,4).map(e=>'<i style="background:'+cat(e.category)[2]+'"></i>').join('')+'</span></button>').join('')+'</div>';
}
function lanes(timed){
  const groups=[];
  for(const event of timed){
    const start=minutes(event.start),end=minutes(event.end);let g=groups.at(-1);
    if(!g||start>=g.end){g={start,end,lanes:[],items:[]};groups.push(g)}
    g.end=Math.max(g.end,end);let l=g.lanes.findIndex(until=>until<=start);if(l<0)l=g.lanes.length;
    g.lanes[l]=end;g.items.push({event,start,end,l});
  }
  return groups;
}
function timeline(d,weekMode=false){
  const rows=daily(d),timed=rows.filter(e=>!e.allDay),isNow=d===today(),now=minutes(clock());
  if(weekMode){
    return '<div class="week-col"><div class="week-hours">'+timeBlocks(timed,0,24,true)+'</div></div>';
  }
  if(!rows.length)return '';
  const lo=Math.min(8,...timed.map(e=>Math.floor(minutes(e.start)/60))),hi=Math.max(21,...timed.map(e=>Math.ceil(minutes(e.end)/60)));
  const taken=lanes(timed).reduce((s,g)=>s+g.end-g.start,0);
  return '<section class="panel stack timeline"><div class="row"><h3>时间安排</h3><small>已安排 '+Math.floor(taken/60)+' 小时 '+taken%60+' 分钟</small></div>'+rows.filter(e=>e.allDay).map(record).join('')+(timed.length?'<div class="hours" style="height:'+((hi-lo)*32+12)+'px">'+Array.from({length:hi-lo+1},(_,i)=>'<div class="hour" style="top:'+i*32+'px"><span>'+String(lo+i).padStart(2,'0')+':00</span></div>').join('')+timeBlocks(timed,lo,hi)+(isNow&&now>=lo*60&&now<hi*60?'<i class="now" style="top:'+((now/60-lo)*32)+'px"></i>':'')+'</div>':'')+'</section>';
}
function eventBlock(e,top,l,n,weekMode,height=0){
  return '<button type="button" class="time-event '+(e.allDay?'all-day':'')+'" data-event="'+esc(e.id)+'" aria-label="'+esc(e.title+' '+range(e))+'" style="--event:'+cat(e.category)[2]+(e.allDay?'':';top:'+top+(weekMode?'%':'px')+';left:calc('+100*l/n+'% + 1px);width:calc('+100/n+'% - 2px);height:'+height+(weekMode?'%':'px'))+'">'+esc(e.title)+(weekMode||height<29?'':'<small>'+range(e)+'</small>')+'</button>';
}
function timeBlocks(timed,lo,hi,weekMode=false){
  const f=weekMode?100/(60*(hi-lo)):32/60;
  return '<div class="time-blocks">'+lanes(timed).map(g=>g.items.map(x=>eventBlock(x.event,(x.start-60*lo)*f,x.l,g.lanes.length,weekMode,Math.max(weekMode?0:10,(x.end-x.start)*f-(weekMode?0:1)))).join('')).join('')+'</div>';
}
function weekView(){
  const days=week();
  const all=days.map(d=>daily(d).filter(e=>e.allDay));
  return '<section class="panel week-view"><div class="week-grid"><span></span>'+days.map(d=>button(weekdays[dow(d)]+' '+Number(d.slice(8)),'weekday',d)).join('')+(all.some(a=>a.length)?'<small>全天</small>'+all.map(a=>'<div class="week-all">'+a.map(e=>eventBlock(e,0,0,1,true)).join('')+'</div>').join(''):'')+'<div class="week-labels">'+[0,6,12,18].map(h=>'<small style="top:'+h/24*100+'%">'+h+':00</small>').join('')+'</div>'+days.map(d=>timeline(d,true)).join('')+'</div></section>';
}
function record(e){
  return '<button type="button" class="record row cal-record" style="--event:'+cat(e.category)[2]+'" data-event="'+esc(e.id)+'"><div class="when"><b>'+(e.allDay?'全天':e.start)+'</b>'+(e.allDay?'':'<small>'+e.end+'</small>')+'</div><div class="grow"><b>'+esc(e.title)+'</b><small>'+cat(e.category)[1]+(e.place?' · '+esc(e.place):'')+'</small></div><small>›</small></button>';
}
function render(){
  const a=daily(date),list=tab==='list',w=tab==='week',label=w?week()[0].slice(5)+' — '+week()[6].slice(5):tab==='day'?fmtDate(date):date.slice(0,4)+' 年 '+Number(date.slice(5,7))+' 月';
  let body;
  if(w)body=weekView();
  else if(list)body=[...groupBy(shown().filter(e=>e.date>=date).sort((a,b)=>a.date.localeCompare(b.date)),e=>e.date)].map(([d])=>'<section class="panel"><h3>'+fmtDate(d)+' · 周'+weekdays[dow(d)]+'</h3>'+daily(d).map(record).join('')+'</section>').join('')||empty('暂无即将到来的日程。');
  else body=dateGrid(tab==='month')+(tab==='day'?timeline(date):'')+'<section class="panel stack"><div class="row"><h3>'+fmtDate(date)+' · 当天日程</h3><small>'+a.length+' 项</small></div>'+(a.map(record).join('')||empty('这天还没有安排。'))+'</section>';
  $('#app').innerHTML=ui.feedback()+'<div class="row section"><h2>'+label+'</h2><div class="nav-arrows">'+button('‹','move','-1')+button('›','move','1')+'</div></div>'+tabs([['day','日'],['week','周'],['month','月'],['list','列表']],tab)+'<div class="filter">'+select('filter','分类',[['all','全部'],...categoryOptions],filter)+'</div><div class="stack">'+body+'</div>'+addButton('新日程')+'<p class="muted section">轻应用内的日程，不同步系统日历或发送通知。</p>';
  $('#app [name=filter]').onchange=e=>{filter=e.target.value;render()};
}
function detail(e){
  if(!e)return;
  sheet({title:e.title,body:'<div class="stack"><div class="row"><b>'+fmtDate(e.date)+' · '+range(e)+'</b><small>'+cat(e.category)[1]+'</small></div>'+(e.place?'<p>'+esc(e.place)+'</p>':'')+(e.note?'<p class="muted cal-note">'+esc(e.note)+'</p>':'')+'</div>',
    extra:'<button type="button" data-edit-event>修改日程</button>',bind:()=>$('#sheet-form [data-edit-event]').onclick=()=>edit(e)});
}
function edit(old){
  const initial=old??{date,category:filter==='all'?'life':filter,allDay:false};
  sheet({title:old?'修改日程':'新的日程',body:field('title','什么安排？',initial.title,'text','required maxlength="80"')+pair(field('date','日期',initial.date,'date','required'),select('category','分类',categoryOptions,initial.category))+toggle('allDay','全天日程',initial.allDay)+'<div id="timefields">'+pair(field('start','开始时间',initial.start||'09:00','time','required'),field('end','结束时间',initial.end||'10:00','time','required'))+'</div><p id="overlap" class="warn" role="status" hidden></p>'+field('place','地点（可选）',initial.place,'text','maxlength="100"')+field('note','备注（可选）',initial.note,'text','maxlength="180"'),
    bind:()=>{
      const f=$('#sheet-form'),{allDay:a,start:s,end:t,date:d}=f.elements;
      const validate=()=>{const all=a.checked;$('#timefields').hidden=all;s.disabled=t.disabled=all;t.setCustomValidity(!all&&t.value<=s.value?'结束时间必须晚于开始时间':'');
        const conflict=!all&&t.value>s.value&&events().some(e=>e.id!==old?.id&&!e.allDay&&e.date===d.value&&e.start<t.value&&e.end>s.value);
        const msg=$('#overlap');msg.hidden=!conflict;msg.textContent=conflict?'与另一项日程时间重叠，仍可保存。':'';
      };for(const input of [a,s,t,d])input.oninput=validate;validate();
    },
    remove:old?()=>ui.save('events',old,null,'日程已删除'):undefined,
    save:async d=>{
      if(!validDay(d.date))throw Error('请选择有效的日期');
      if(!d.allDay&&(!validTime(d.start)||!validTime(d.end)||d.end<=d.start))throw Error('结束时间必须晚于开始时间');
      const next=trimFields({id:old?.id??id(),title:text(d.title,80,true),date:d.date,category:d.category,allDay:!!d.allDay,start:d.start,end:d.end,place:text(d.place,100),note:text(d.note,180)});
      date=next.date;await ui.save('events',old,next,'日程已保存');
    }});
}
$('#app').onclick=e=>{
  const d=e.target.closest('button')?.dataset;if(!d)return;
  if(d.tab){tab=d.tab;render()}else if(d.move)move(+d.move);else if(d.date){date=d.date;render()}else if(d.weekday){date=d.weekday;tab='day';render()}
  else if(d.event)detail(events().find(e=>e.id===d.event));else if('add'in d)edit();else if('undo'in d)void ui.reverse();
};
$('#actions').insertAdjacentHTML('afterbegin',button('今天','today'));
$('#actions [data-today]').onclick=()=>{date=today();render()};
$('#reload').onclick=ui.load;void ui.load();
