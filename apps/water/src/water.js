import {$,esc,day,localDay,sum,fmt,button,tabs,field,pair,empty,addButton,sheet} from './shared/app.js';
import {shift,clock,pastDate,amount,stat,page} from './shared/health.js';

const root=$('#app'),ui=page(render),db=ui.db;
let tab='today',period='month',anchor=day(),picked=day(),processing=false;
let config={goal:2000,cup:250};
const blue='#5596b6';
const source=()=>db.rows('drinks');
const records=()=>source().map((r,i)=>({r,i,d:new Date(r.ts)})).filter(x=>Number.isFinite(+x.d)&&x.r.ml>0).map(x=>({...x,local:localDay(x.d)}));
const rowsAt=d=>records().filter(x=>x.local===d).sort((a,b)=>+b.d-+a.d||b.i-a.i);
const mL=n=>fmt(n)+' ml';
function glass(n,goal){
  const y=143-Math.min(1,n/goal)*125;
  return '<svg class="glass" viewBox="0 0 128 158" role="img" aria-label="饮水目标进度 '+Math.round(n/goal*100)+'%"><defs><clipPath id="glass"><path d="M17 14h94l-10 120q-1 9-10 9H37q-9 0-10-9Z"/></clipPath><linearGradient id="liquid" x2="0" y2="1"><stop stop-color="#7dc3db"/><stop offset="1" stop-color="#438bb9"/></linearGradient></defs><path d="M17 14h94l-10 120q-1 9-10 9H37q-9 0-10-9Z" fill="#7dc3db" fill-opacity=".08" stroke="#7ca5bb" stroke-width="2"/><g clip-path="url(#glass)"><path d="M0 '+y+'Q31 '+(y-7)+' 64 '+y+'T128 '+y+'V155H0Z" fill="url(#liquid)"/>'+[.25,.5,.75,1].map(f=>'<path d="M20 '+(142-f*121)+'h11m66 0h11" stroke="#7ca5bb"/>').join('')+'</g></svg>';
}
function meter(goal,cup){
  const rows=rowsAt(day()),n=sum(rows,x=>x.r.ml);
  const preset=[150,250,350,500].filter(x=>x!==cup).slice(0,3);
  return '<div class="panel water-panel"><div class="row"><small>'+esc(new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long'}).format(new Date()))+'</small><small class="legend-blue">'+(n>=goal?'今日已达标':'已完成 '+Math.round(n/goal*100)+'%')+'</small></div><div class="row">'+glass(n,goal)+'<div class="grow readings"><small>今日饮水</small><p class="metric">'+mL(n)+'</p><small>目标 '+mL(goal)+'</small><div class="section-sep"><small>'+(n>=goal?'超出目标':'距离目标还差')+'</small><p class="metric medium legend-blue">'+mL(Math.abs(n-goal))+'</p></div><small>今天已记录 '+rows.length+' 次</small></div></div>'+button('＋ '+cup+' ml · 记一杯','quick',cup,'primary')+'<div class="split three cups">'+preset.map(v=>'<button type="button" data-quick="'+v+'"><svg viewBox="0 0 38 38" aria-hidden="true"><path d="M8 5h22l-3 27H11Z" fill="none" stroke="'+blue+'"/><path d="M10 '+(30-v/500*22)+'h18l-1 11H11Z" fill="'+blue+'" opacity=".65"/></svg>＋'+v+' ml</button>').join('')+'</div></div>';
}
function showRecords(date){
  const rows=rowsAt(date);
  return '<div class="row heading"><div><h2>'+(tab==='today'?'今日记录':esc(date))+'</h2>'+(tab==='stats'?'<small>共 '+mL(sum(rows,r=>r.r.ml))+'</small>':'')+'</div>'+button(tab==='today'?'＋ 自定义':'＋ 补记','add')+'</div>'+
    (rows.length?rows.map(x=>'<button type="button" class="row record hist-item" data-edit="'+x.i+'"><span><strong>'+clock(x.d)+'</strong><small>饮水</small></span><b>'+mL(x.r.ml)+'</b></button>').join(''):empty('当天暂无饮水记录。'));
}
function timeline(goal){
  const now=day(),start=period==='week'?shift(anchor,-6):anchor.slice(0,7)+'-01';
  const next=new Date(Date.UTC(Number(anchor.slice(0,4)),Number(anchor.slice(5,7)),1)).toISOString().slice(0,10);
  const last=period==='week'?anchor:shift(next,-1),days=[];
  for(let d=start;d<=last&&d<=now;d=shift(d,1))days.push(d);
  const values=new Map();for(const x of records())values.set(x.local,(values.get(x.local)||0)+x.r.ml);
  const total=d=>values.get(d)||0,n=sum(days,total),mx=Math.max(goal,1000,...days.map(total))*1.1,cell=292/Math.max(1,days.length);
  const level=d=>total(d)===0?0:total(d)>=goal?3:total(d)>=goal*.6?2:1;
  const y=v=>130-v/mx*108;
  const head=period==='week'?start.replaceAll('-','/')+' – '+anchor.replaceAll('-','/'):anchor.slice(0,7).replace('-',' 年 ')+' 月';
  return '<div class="row heading"><button type="button" data-shift="-1" aria-label="上一周期">‹</button><strong>'+esc(head)+'</strong><button type="button" data-shift="1" aria-label="下一周期" '+(anchor>=now||(period==='month'&&anchor.slice(0,7)===now.slice(0,7))?'disabled':'')+'>›</button></div>'+
    '<div class="chiprow">'+['week','month'].map(k=>'<button type="button" data-period="'+k+'" aria-pressed="'+(period===k)+'">'+(k==='week'?'周':'月')+'</button>').join('')+'</div>'+
    '<div class="card section"><div class="row"><h2>每日饮水量</h2><small>ml</small></div><svg class="chart water-axis" viewBox="0 0 330 153" aria-label="每日饮水量柱状图">'+[0,Math.round(mx/2000)*500,goal].filter((v,i,a)=>v<=mx&&a.indexOf(v)===i).map(v=>'<path d="M32 '+y(v)+'H326" stroke="currentColor" opacity=".16" stroke-dasharray="3 3"/><text x="28" y="'+(y(v)+3)+'" font-size="8" text-anchor="end">'+v+'</text>').join('')+
    days.map((d,i)=>'<rect data-date="'+d+'" x="'+(33+i*cell)+'" y="'+y(total(d))+'" width="'+Math.max(3,cell-3)+'" height="'+(130-y(total(d)))+'" rx="2" fill="'+(d===picked?'#326f9a':total(d)>=goal?'#6cacc5':'#accdda')+'"/>'+((period==='week'||i%5===0||i===days.length-1)?'<text x="'+(33+(i+.43)*cell)+'" y="146" text-anchor="middle" font-size="8">'+Number(d.slice(8))+'</text>':'')).join('')+'<path d="M32 '+y(goal)+'H326" stroke="#6cacc5" stroke-dasharray="5 3"/></svg><small>虚线为每日目标，点日期看明细</small><div class="day-grid '+period+'">'+days.map(d=>'<button type="button" class="level-'+level(d)+'" data-date="'+d+'" aria-label="'+d+' · '+mL(total(d))+'" aria-pressed="'+(d===picked)+'">'+Number(d.slice(8))+'</button>').join('')+'</div><div class="water-key" aria-label="饮水量分档"><small>无记录</small><i class="level-0"></i><i class="level-1"></i><i class="level-2"></i><i class="level-3"></i><small>达标</small></div></div>'+
    '<div class="panel split three section">'+stat('日均饮水',mL(Math.round(n/Math.max(1,days.length))))+stat('达标天数',days.filter(d=>total(d)>=goal).length+' / '+days.length,'按当前目标')+stat('累计饮水',fmt(n/1000,2)+' L')+'</div>';
}
function render(){
  const saved=db.value('waterSettings');
  if(saved?.goal>0&&saved?.cup>0)config=saved;
  root.innerHTML=tabs([['today','今天'],['stats','饮水统计']],tab)+ui.feedback()+(tab==='today'?meter(config.goal,config.cup):timeline(config.goal))+showRecords(tab==='today'?day():picked)+addButton('新增饮水');
}
const same=(a,b)=>a?.ts===b?.ts&&a?.ml===b?.ml;
async function quick(ml){
  if(processing)return;processing=true;
  try{
    const result=await db.append('drinks',{ml});
    ui.update('已记录 '+mL(ml),()=>db.change(v=>{if(!same(v.drinks[result.index],result.record))throw Error('记录已变化，请从明细修改');v.drinks.splice(result.index,1)}));
  }catch(e){ui.update(e.message)}finally{processing=false}
}
async function saveRecord(old,next){
  if(!old)return db.append('drinks',next);
  return db.change(v=>{
    if(!same(v.drinks?.[old.i],old.r))throw Error('记录已经变化，请刷新后重试');
    if(next)v.drinks[old.i]=next;else v.drinks.splice(old.i,1);
  });
}
function editor(index){
  const old=Number.isInteger(index)?records().find(x=>x.i===index):undefined;
  const date=old?.local??(tab==='stats'?picked:day()),t=old?clock(old.d):clock();
  sheet({title:old?'修改饮水记录':'记录饮水',body:field('ml','饮水量（ml）',old?.r.ml??config.cup,'number','required min="1" max="5000" inputmode="decimal" step="any"')+
    '<div class="chiprow">'+[150,250,350,500].map(n=>button(n+' ml','ml',n)).join('')+'</div>'+
    pair(field('date','日期',date,'date','required max="'+day()+'"'),field('time','时间',t,'time','required')),
    bind:()=>document.querySelectorAll('[data-ml]').forEach(b=>b.onclick=()=>{$('#sheet-form [name=ml]').value=b.dataset.ml;}),
    save:async v=>{
      const stamp=v.date===date&&v.time===t&&old?old.r.ts:new Date(pastDate(v.date)+'T'+v.time+':00').toISOString();
      const r={ml:amount(v.ml,{min:1,max:5000}),ts:stamp};
      const result=await saveRecord(old,r),i=old?.i??result.index;
      ui.update('饮水记录已保存',()=>db.change(v=>{
        if(!same(v.drinks?.[i],r))throw Error('记录已变化，请从明细修改');
        if(old)v.drinks[i]=old.r;else v.drinks.splice(i,1);
      }));
    },remove:old?async()=>{await saveRecord(old,null);ui.update('已删除饮水记录',()=>db.change(v=>{v.drinks.splice(old.i,0,old.r)}));}:null});
}
function settings(){
  sheet({title:'饮水设置',body:pair(field('goal','每日目标（ml）',config.goal,'number','required min="1"'),field('cup','常用杯量（ml）',config.cup,'number','required min="1" max="5000"')),
    save:async v=>{const settings={goal:amount(v.goal,{min:1,max:50000}),cup:amount(v.cup,{min:1,max:5000})};await db.change(x=>{x.waterSettings=settings});config=settings;ui.update('设置已保存');}});
}
root.onclick=e=>{
  const d=e.target.closest('[data-date],button')?.dataset;if(!d)return;
  if(d.undo!==undefined)return ui.reverse();
  if(d.tab){tab=d.tab;}
  else if(d.quick)return quick(Number(d.quick));
  else if(d.edit!==undefined)return editor(Number(d.edit));
  else if(d.add!==undefined)return editor();
  else if(d.date)picked=d.date;
  else if(d.period){period=d.period;anchor=day();picked=day();}
  else if(d.shift){const dir=Number(d.shift);let next=period==='week'?shift(anchor,dir*7):new Date(Date.UTC(Number(anchor.slice(0,4)),Number(anchor.slice(5,7))-1+dir,1)).toISOString().slice(0,10);anchor=next>day()?day():next;picked=anchor;}
  else return;render();
};
$('#settings').onclick=settings;
$('#reload').onclick=ui.load;
void ui.load();
