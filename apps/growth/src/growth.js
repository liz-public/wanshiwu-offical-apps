import {$,esc,id,day,fmt,groupBy,button,tabs,field,select,pair,empty,addButton,text,sheet,trimFields,colors} from './shared/app.js';
import {page,shift,pastDate,amount,stat} from './shared/health.js';

const builtin=[
  ['height','身高','cm','neutral'],['weight','体重','kg','neutral'],['jump','立定跳远','cm','up'],
  ['run50','50 米跑','秒','down'],['visionLeft','左眼视力','','neutral'],['visionRight','右眼视力','','neutral']
].map(([id,name,unit,direction])=>({id,name,unit,direction}));
const directions=[['neutral','只观察数值变化'],['up','数值越大越好'],['down','数值越小越好']];
const periods=[['half','近半年'],['year','本年'],['all','全部']];
const sexes=[['','未填写'],['female','女'],['male','男']];
let childId,metricId='height',tab='overview',period='year',point=null;
const ui=page(render),children=()=>ui.db.rows('children'),metrics=()=>[...builtin,...ui.db.rows('metrics')];
const child=()=>children().find(c=>c.id===childId),metric=(key=metricId)=>metrics().find(m=>m.id===key);
const tint=m=>colors[Math.max(0,metrics().findIndex(x=>x.id===m.id))%colors.length];
const own=()=>ui.db.rows('measurements').filter(r=>r.childId===childId&&metric(r.metricId)&&Number.isFinite(r.value)&&/^\d{4}-\d\d-\d\d$/.test(r.date)).sort((a,b)=>a.date.localeCompare(b.date));
const rows=key=>own().filter(r=>r.metricId===key);
const measured=(r,m)=>r?fmt(r.value)+(m.unit?' '+esc(m.unit):''):'—';
const difference=(a,m)=>a.length>1?(a.at(-1).value>=a[0].value?'+':'')+fmt(a.at(-1).value-a[0].value)+(m.unit?' '+esc(m.unit):''):'—';
function chart(a,color,compact=false){
  if(!a.length)return compact?'':empty('这个区间还没有测量记录。');
  if(compact&&a.length<2)return '';
  const w=compact?150:320,h=compact?32:132,lo=Math.min(...a.map(r=>r.value)),hi=Math.max(...a.map(r=>r.value)),start=Date.parse(a[0].date),end=Date.parse(a.at(-1).date);
  const points=a.map(r=>[end===start?w/2:6+(w-12)*(Date.parse(r.date)-start)/(end-start),lo===hi?h/2:h-8-(h-16)*(r.value-lo)/(hi-lo)]);
  const dot=points[a.findIndex(r=>r.id===point)]??points.at(-1);
  return '<svg class="chart trend" role="img" aria-label="测量趋势" viewBox="0 0 '+w+' '+h+'">'+(compact?'':[.25,.5,.75].map(x=>'<path d="M0 '+h*x+'H'+w+'" stroke="var(--line)" stroke-dasharray="3 4"/>').join(''))+'<polyline points="'+points.join(' ')+'" fill="none" stroke="'+color+'" stroke-width="2" stroke-linejoin="round"/><circle cx="'+dot[0]+'" cy="'+dot[1]+'" r="'+(compact?2:4)+'" fill="'+color+'"/></svg>';
}
const figure='<svg viewBox="0 0 105 90" aria-hidden="true"><path d="M6 79H100M16 5V79M16 14h10m-10 10h7m-7 10h10m-10 10h7m-7 10h10m-10 10h7" fill="none" stroke="currentColor" opacity=".45"/><g fill="currentColor"><circle cx="47" cy="38" r="7" opacity=".58"/><path d="M37 52q10-12 20 0l4 13h-8v14H42V65h-8z" opacity=".58"/><circle cx="78" cy="21" r="9"/><path d="M66 39q12-14 24 0l5 19h-9v21H70V58h-9z"/></g></svg>';
function render(){
  const members=children();if(!child())childId=members[0]?.id;
  const c=child(),m=metric(),all=own(),h=rows('height');
  const member=members.length&&tab!=='settings'?'<nav class="chiprow kids" aria-label="选择孩子">'+members.map(x=>'<button type="button" data-child="'+esc(x.id)+'" aria-pressed="'+(x.id===childId)+'">'+esc(x.name)+'</button>').join('')+'</nav>':'';
  let body='';
  if(tab==='settings'){
    body='<section class="panel stack"><div class="row"><h3>家庭成员</h3>'+button('添加孩子','kid')+'</div>'+members.map(x=>'<button class="record row" data-kid="'+esc(x.id)+'"><div><b>'+esc(x.name)+'</b><small>'+esc(x.birthday)+'</small></div><span>›</span></button>').join('')+'</section><section class="panel stack"><div class="row"><h3>成长指标</h3>'+button('自定义指标','metric-edit')+'</div>'+metrics().map(x=>'<div class="record row"><div><b>'+esc(x.name)+'</b><small>'+esc(x.unit||'无单位')+' · '+directions.find(d=>d[0]===x.direction)?.[1]+'</small></div></div>').join('')+'</section>';
  }else if(!c){
    body='<div class="panel tint growth-hero"><div><small>又长大了一点</small><h2>记录成长的每一步</h2>'+button('添加孩子','kid','','primary')+'</div>'+figure+'</div>';
  }else if(tab==='overview'){
    body='<div class="panel tint growth-hero"><div><small>又长大了一点</small><h2>'+(h.length>1?difference(h,metric('height')):'记录成长的每一步')+'</h2><small>'+(h.length>1?'自首次身高记录以来':'身高、体重和每一次突破')+'</small></div>'+figure+'</div><div class="split">'+metrics().map(x=>{
      const a=rows(x.id),last=a.at(-1);
      return '<button type="button" class="card growth-metric" data-trend="'+esc(x.id)+'"><div class="row"><small><i class="g-dot" style="background:'+tint(x)+'"></i>'+esc(x.name)+'</small><small>›</small></div><p class="metric">'+(last?fmt(last.value):'—')+' <small>'+esc(x.unit)+'</small></p>'+chart(a,tint(x),true)+'<small>'+(a.length>1?'较首次 '+difference(a,x):(last?.date??'暂无记录'))+'</small></button>';
    }).join('')+'</div>';
  }else if(tab==='trend'){
    const a=rows(metricId),start=period==='year'?day().slice(0,4)+'-01-01':period==='half'?shift(day(),-182):'0000',shown=a.filter(r=>r.date>=start),last=shown.at(-1),best=m.direction==='up'?Math.max:Math.min;
    body='<div class="row growth-filters">'+select('metric','指标',metrics().map(x=>[x.id,x.name]),metricId)+tabs(periods,period,'period')+'</div><section class="panel stack"><small>'+esc(m.name)+' · 最近记录</small><div class="row"><p class="metric">'+measured(last,m)+'</p><small>'+esc(last?.date)+'</small></div>'+chart(shown,tint(m))+(last?'<div class="row"><small>'+shown[0].date+'</small><small>'+last.date+'</small></div>':'')+'<div class="split statline">'+stat('期间变化',difference(shown,m))+stat('测量次数',shown.length+' 次')+'</div>'+(m.direction!=='neutral'&&shown.length?'<div class="row section-sep"><small>期间最佳成绩</small><b>'+measured({value:best(...shown.map(r=>r.value))},m)+'</b></div>':'')+'</section><h3>测量明细</h3>'+shown.slice().reverse().map(r=>row(r,false)).join('');
  }else{
    body=[...groupBy(all.slice().reverse(),r=>r.date)].map(([d,a])=>'<section class="panel"><h3>'+d+'</h3>'+a.map(r=>row(r,true)).join('')+'</section>').join('')||empty('还没有测量记录。');
  }
  $('#app').innerHTML='<div class="section">'+member+tabs([['overview','概览'],['trend','趋势'],['history','记录'],['settings','设置']],tab)+ui.feedback()+'<div class="stack">'+body+'</div>'+(c&&tab!=='settings'?addButton('记录成长'):'')+'</div>';
  $('#app [name=metric]')?.addEventListener('change',e=>{metricId=e.target.value;point=null;render()});
}
function row(r,history){
  const m=metric(r.metricId);
  return '<button class="record row" data-record="'+esc(r.id)+'"><div class="grow"><b>'+(history?esc(m.name):r.date)+'</b>'+(r.note?'<small>'+esc(r.note)+'</small>':'')+'</div><b>'+measured(r,m)+'</b><small>›</small></button>';
}
function editChild(old){
  sheet({title:old?'编辑孩子资料':'添加孩子',body:field('name','姓名',old?.name,'text','required maxlength="40"')+pair(field('birthday','出生日期',old?.birthday??day(),'date','required max="'+day()+'"'),select('sex','性别（可选）',sexes,old?.sex??'')),
    extra:old?button('删除孩子','delete-child','','danger'):undefined,
    bind:()=>{const b=$('#sheet-form [data-delete-child]');if(b)b.onclick=()=>deleteChild(old)},
    save:async d=>{const next=trimFields({id:old?.id??id(),name:text(d.name,40,true),birthday:pastDate(d.birthday),sex:d.sex});childId=next.id;tab='overview';await ui.save('children',old,next,'孩子资料已保存')}});
}
function deleteChild(c){
  const n=ui.db.rows('measurements').filter(r=>r.childId===c.id).length;
  sheet({title:'删除「'+c.name+'」？',body:'<p>将删除这个孩子及其 '+n+' 条测量记录。其他孩子和共享指标不受影响。</p>',
    submit:'确认删除',extra:button('返回','return-child'),bind:()=>$('#sheet-form [data-return-child]').onclick=()=>editChild(c),
    save:async()=>{await ui.db.change(v=>{v.children=v.children.filter(x=>x.id!==c.id);if(Array.isArray(v.measurements))v.measurements=v.measurements.filter(r=>r.childId!==c.id)});ui.update('已删除孩子和测量记录')}});
}
function editMetric(){
  sheet({title:'自定义指标',body:pair(field('name','指标名称','','text','required maxlength="40"'),field('unit','计量单位','','text','maxlength="15"'))+select('direction','观察方式',directions,'neutral'),
    save:async d=>{const next={id:id(),name:text(d.name,40,true),unit:text(d.unit,15),direction:d.direction};metricId=next.id;tab='trend';await ui.save('metrics',null,next,'已添加指标')}});
}
function editRecord(old){
  const c=child(),m=metric(old?.metricId??metricId);if(!c||!m)return;
  sheet({title:old?'修改记录':'记录成长',body:'<p class="muted">为 '+esc(c.name)+' 记录</p>'+select('metricId','成长指标',metrics().map(x=>[x.id,x.name]),m.id)+pair(field('value','测量数值'+(m.unit?' · '+m.unit:''),old?.value,'number','required min="0" step="any" inputmode="decimal"'),field('date','测量日期',old?.date??day(),'date','required max="'+day()+'"'))+field('note','备注（可选）',old?.note,'text','maxlength="160"'),
    bind:()=>{const f=$('#sheet-form');f.elements.metricId.onchange=()=>{const unit=metric(f.elements.metricId.value)?.unit;f.elements.value.previousElementSibling.textContent='测量数值'+(unit?' · '+unit:'')}},
    remove:old?()=>ui.save('measurements',old,null,'已删除记录'):undefined,
    save:async d=>{const next=trimFields({id:old?.id??id(),childId:c.id,metricId:d.metricId,date:pastDate(d.date),value:amount(d.value),note:text(d.note,160)});metricId=next.metricId;point=next.id;await ui.save('measurements',old,next,'成长记录已保存')}});
}
$('#app').onclick=e=>{
  const d=e.target.closest('button')?.dataset;if(!d)return;
  if(d.tab){tab=d.tab;render()}else if(d.child){childId=d.child;point=null;render()}else if(d.period){period=d.period;point=null;render()}else if(d.trend){metricId=d.trend;tab='trend';render()}
  else if('kid'in d)editChild(children().find(x=>x.id===d.kid));else if('metricEdit'in d)editMetric();
  else if('add'in d)editRecord();else if(d.record){point=d.record;render();editRecord(own().find(x=>x.id===d.record))}else if('undo'in d)void ui.reverse();
};
$('#reload').onclick=ui.load;void ui.load();
