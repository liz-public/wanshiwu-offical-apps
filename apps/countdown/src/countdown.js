import {$,esc,id,day,delta,fmt,line,button,tabs,field,pair,empty,addButton,sheet,text,trimFields,replaceRow} from './shared/app.js';
import {validDay,toggle,page} from './shared/health.js';
const root=$('#app'),ui=page(render),db=ui.db;
const cat=[['纪念日','♡','#bb9296'],['节日','✧','#698f7e'],['旅行','✈','#839db8'],['期待','✦','#9687b3'],['里程碑','⚑','#b69b72'],['其他','▦','#8296a1']];
const theme=e=>cat.find(c=>c[0]===e.category)||cat.at(-1);
const items=()=>db.rows('events').filter(e=>validDay(e.date));
const pad=n=>String(n).padStart(2,'0');
let tab='future',detail='',pastDetail=false;
function annual(year,d){
  const m=Number(d.slice(5,7)),n=Math.min(Number(d.slice(8)),new Date(Date.UTC(year,m,0)).getUTCDate());
  return year+'-'+pad(m)+'-'+pad(n);
}
function next(e,today=day()){
  if(!e.repeat||e.date>=today)return e.date;
  const y=Number(today.slice(0,4)),a=annual(y,e.date);
  return a>=today?a:annual(y+1,e.date);
}
const svg=e=>'<svg viewBox="0 0 98 105" aria-hidden="true"><circle cx="49" cy="52" r="42" fill="white" opacity=".08"/><circle cx="49" cy="52" r="31" fill="none" stroke="white" stroke-dasharray="2 6" opacity=".32"/>'+
  (e.category==='节日'?'<path d="M49 22 30 46h9L23 69h18v11h16V69h18L59 46h9Z" fill="#fff7e5" opacity=".82"/><path d="m49 10 2 6 6 1-5 4 1 6-4-4-5 4 1-6-5-4 7-1Z" fill="#efd29c"/>':'<path d="M33 22h32M33 82h32m-29-59c0 18 8 22 13 29s13 12 13 28m0-57c0 18-8 22-13 29s-13 12-13 28" stroke="#fff5e5" stroke-linecap="round" stroke-width="2.7" fill="none"/><path d="m38 76 11-12 11 12Z" fill="white" opacity=".65"/>')+'</svg>';
function hero(e,past=false,mini=false,featured=false){
  const [,symbol,color]=theme(e),when=past?e.date:next(e),n=delta(when);
  const tag=mini?'实时预览':past?'已经走过':e.favorite?'重要的日子':'值得记住的日子';
  const content='<div class="row topline"><small>'+tag+'</small><b aria-hidden="true">'+symbol+'</b></div><div class="body"><div class="grow"><h2>'+esc(e.name||'一个值得记住的日子')+'</h2><small>'+(n==null?'':n===0?'就是今天':n>0?'距离那一天还有':'已经过去')+'</small><div class="count">'+(n==null?'—':fmt(Math.abs(n)))+' <small>天</small></div><small>'+esc(when.replaceAll('-',' / '))+(e.repeat&&!past?' · 每年':'')+'</small></div>'+(mini?'':svg(e))+'</div>';
  return featured?'<button type="button" class="count-hero" data-feature="'+esc(e.id)+'" style="--theme:'+color+'">'+content+'</button>':'<div class="count-hero '+(mini?'mini':'')+'" style="--theme:'+color+'">'+content+'</div>';
}
function summary(e,past=false){
  const [,symbol,color]=theme(e),when=past?e.date:next(e),n=delta(when);
  return '<button type="button" class="count-record" data-item="'+esc(e.id)+'" style="--theme:'+color+'"><span class="symbol" aria-hidden="true">'+symbol+'</span><span class="grow"><b>'+esc(e.name)+'</b><small class="muted">'+esc(when)+(e.repeat&&!past?' · 每年':'')+'</small></span><span class="right"><b class="n">'+fmt(Math.abs(n))+' 天</b><small>'+(n===0?'今天':n>0?'还有':'已经过去')+'</small></span></button>';
}
function render(){
  const current=items().find(x=>x.id===detail);
  if(current){
    root.innerHTML=ui.feedback()+'<div class="stack section"><div>'+button('‹ 返回','back')+'</div>'+hero(current,pastDetail)+'<div class="card">'+line('<small>原始日期</small>','<b>'+esc(current.date)+'</b>')+line('<small>重复方式</small>',current.repeat?'每年重复':'仅此一次','section-sep')+
      (current.repeat&&current.date<day()?line('<small>距离最初的日子</small>',fmt(-delta(current.date))+' 天','section-sep')+line('<small>下一次纪念日</small>',esc(next(current)),'section-sep'):'')+
      (current.note?'<p class="section-sep event-note">'+esc(current.note)+'</p>':'')+'</div><div class="two-actions">'+button(current.favorite?'取消置顶':'置顶','pin')+button('编辑','edit','','primary')+'</div></div>';
    return;
  }
  const today=day(),up=items().filter(e=>next(e)>=today).sort((a,b)=>next(a).localeCompare(next(b))),past=items().filter(e=>e.date<today).sort((a,b)=>b.date.localeCompare(a.date));
  const lead=up.findLast(e=>e.favorite)||up[0];
  const list=tab==='past'?past:up.filter(x=>x.id!==lead?.id);
  root.innerHTML=ui.feedback()+'<p class="section muted">'+esc(new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'}).format(new Date()))+'</p>'+
    '<div class="section">'+(lead?hero(lead,false,false,true):empty('还没有即将到来的日子。'))+'</div>'+tabs([['future','即将到来'],['past','已经走过']],tab)+
    '<div class="stack">'+(list.length?list.map(e=>summary(e,tab==='past')).join(''):empty(tab==='past'?'还没有已经走过的日子。':'没有其他即将到来的日子。'))+'</div>'+addButton('添加日子');
}
async function save(r,d){
  const old=db.rows('events').slice();
  if(!d.favorite&&!r){await ui.save('events',r,d,'日子已保存');return;}
  await db.change(v=>{
    const list=(v.events??=[]);
    if(d.favorite)for(const x of list)if(x.id!==d.id)x.favorite=false;
    if(r)replaceRow(v,'events',r.id,d);else list.push(d);
  });
  ui.update('日子已保存',()=>db.change(v=>{v.events=old}));
}
function editor(r){
  const e=r||{name:'',date:day(),category:'期待',favorite:false,repeat:false,note:''};
  const choices='<div class="event-theme"><small>类别与主题</small><input type="hidden" name="category" value="'+esc(e.category)+'"><div class="chiprow">'+cat.map(([k,s])=>'<button type="button" data-category="'+k+'" aria-pressed="'+(k===e.category)+'">'+s+' '+k+'</button>').join('')+'</div></div>';
  sheet({title:r?'编辑日子':'新的日子',body:'<div id="event-preview">'+hero(e,false,true)+'</div>'+field('name','日子名称',e.name,'text','required maxlength="48"')+
    field('date','日期',e.date,'date','required')+choices+pair(toggle('repeat','每年重复',e.repeat),toggle('favorite','设为重要日子',e.favorite))+
    field('note','备注（可选）',e.note,'text','maxlength="100"'),
    bind:()=>{
      const f=$('#sheet-form'),preview=()=>{const v=Object.fromEntries(new FormData(f));if(validDay(v.date))$('#event-preview').innerHTML=hero({...v,repeat:v.repeat==='on',favorite:v.favorite==='on'},false,true);};
      f.oninput=preview;f.onchange=preview;
      f.querySelectorAll('[data-category]').forEach(b=>b.onclick=()=>{f.elements.category.value=b.dataset.category;f.querySelectorAll('[data-category]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));preview()});
    },
    save:async v=>{if(!validDay(v.date))throw Error('请检查日期');await save(r,trimFields({id:r?.id||id(),name:text(v.name,48,true),date:v.date,category:v.category,repeat:v.repeat==='on',favorite:v.favorite==='on',note:text(v.note,100)}));},
    remove:r?()=>ui.save('events',r,null,'已删除日子'):null});
}
root.onclick=async e=>{
  const d=e.target.closest('button')?.dataset;if(!d)return;
  if(d.undo!==undefined)return ui.reverse();
  if(d.tab)tab=d.tab;
  else if(d.add!==undefined)return editor();
  else if(d.feature||d.item){detail=d.feature||d.item;pastDetail=!d.feature&&tab==='past';}
  else if(d.back!==undefined)detail='';
  else if(d.edit!==undefined)return editor(items().find(x=>x.id===detail));
  else if(d.pin!==undefined){const r=items().find(x=>x.id===detail);if(r)try{await save(r,{...r,favorite:!r.favorite})}catch(e){ui.update(e.message)}return;}
  else return;render();
};
$('#new-event').onclick=()=>editor();$('#reload').onclick=ui.load;void ui.load();
