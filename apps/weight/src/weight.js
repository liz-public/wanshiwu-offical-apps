import {$,esc,id,day,delta,sum,fmt,track,line,badge,button,tabs,field,select,pair,empty,addButton,sheet,text} from './shared/app.js';
import {shift,clock,validDay,pastDate,amount,toggle,stat,page} from './shared/health.js';

const root=$('#app'),ui=page(render),db=ui.db;
let tab='weight',period='month',energyDate=day(),history=false,point='';
const profile=()=>db.value('profile')||{};
const weights=()=>db.rows('weights').filter(r=>validDay(r.date)&&Number.isFinite(r.kg)&&r.kg>0).sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')));
const entries=()=>db.rows('energy');
const measurement=n=>Number(n).toFixed(1)+' kg';
const bmiBadge=v=>v<18.5?badge('偏瘦'):v<24?badge('正常','good'):v<28?badge('超重','warn'):badge('肥胖','danger');
function chart(shown,start,end){
  if(!shown.length)return empty('有体重记录后，会在这里显示趋势。');
  const nums=shown.map(r=>r.kg),lo=Math.floor(Math.min(...nums)-.2),hi=Math.ceil(Math.max(...nums)+.2);
  const width=277,left=31,bottom=127,height=104,n=Math.max(1,delta(end,start));
  const x=d=>left+delta(d,start)*width/n,y=v=>bottom-(v-lo)/(hi-lo)*height;
  const marks=Array.from({length:period==='week'?7:5},(_,i)=>Math.round(i*n/(period==='week'?6:4)));
  return '<div class="card trend"><svg viewBox="0 0 324 155" class="chart" role="img" aria-label="体重趋势，每日取最早一次">'+[lo,(lo+hi)/2,hi].map(v=>'<path d="M31 '+y(v)+'H309" stroke="currentColor" opacity=".18" stroke-dasharray="3 3"/><text x="28" y="'+(y(v)+3)+'" text-anchor="end" font-size="9">'+fmt(v,1)+'</text>').join('')+
    '<polyline points="'+shown.map(r=>x(r.date)+','+y(r.kg)).join(' ')+'" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>'+
    shown.map(r=>'<circle cx="'+x(r.date)+'" cy="'+y(r.kg)+'" r="'+(r.id===point?5:3)+'" fill="var(--accent)" stroke="var(--paper)"/>').join('')+
    marks.map(i=>'<text x="'+(left+i*width/n)+'" y="147" text-anchor="middle" font-size="9">'+Number(shift(start,i).slice(8))+'日</text>').join('')+'</svg></div>';
}
function weightView(){
  const rs=weights(),last=rs.at(-1),p=profile(),daily=new Map();
  for(const w of rs)if(!daily.has(w.date))daily.set(w.date,w);
  const t=day(),start=shift(t,period==='week'?-6:-29),shown=[...daily.values()].filter(r=>r.date>=start&&r.date<=t);
  const d=new Map(shown.map(r=>[r.id,r])),selected=d.get(point);
  const bmi=last&&p.height>0?(last.kg/(p.height/100)**2).toFixed(1):'—',change=shown.length>=2?last.kg-shown[0].kg:null;
  const goal=p.target&&last,base=rs[0]?.kg,span=goal?Math.abs(base-p.target):0,dist=goal?Math.abs(last.kg-p.target):0;
  return '<section class="panel tint"><div class="row"><small>最近一次测量</small><small>'+esc(last?[last.date,last.time].filter(Boolean).join(' · '):'暂无记录')+'</small></div><div class="row"><p class="metric">'+(last?measurement(last.kg):'—')+'</p>'+(change==null?'':'<small class="good">'+(change>0?'+':'')+measurement(change)+' · 较期初</small>')+'</div><div class="split section-sep">'+stat('BMI',bmi+(bmi==='—'?'':' '+bmiBadge(Number(bmi))))+stat('目标体重',p.target?measurement(p.target):'—')+'</div></section>'+
    '<div class="row heading"><h2>体重趋势</h2><div class="chiprow">'+['week','month'].map(v=>'<button type="button" data-period="'+v+'" aria-pressed="'+(period===v)+'">'+(v==='week'?'周':'月')+'</button>').join('')+'</div></div>'+
    chart(shown,start,t)+'<p class="muted">趋势取每日第一次测量；当天其他测量仍保留。</p>'+
    (shown.length?'<div class="point-grid">'+shown.slice(-5).map(r=>'<button data-point="'+esc(r.id)+'" aria-pressed="'+(point===r.id)+'"><small>'+esc(r.date.slice(5))+'</small>'+Number(r.kg).toFixed(1)+'</button>').join('')+'</div>':'')+
    (selected?'<div class="panel row"><div><b>'+measurement(selected.kg)+'</b><p class="muted">'+esc([selected.date,selected.time].filter(Boolean).join(' · '))+'</p></div>'+button('编辑','weight',selected.id)+'</div>':'')+
    (goal?'<div class="card section"><div class="row"><h2>目标进度</h2><strong>相差 '+measurement(dist)+'</strong></div>'+track(span>0?span-dist:dist<.05?1:0,span||1)+line('<small>初始 '+measurement(base)+'</small>','<small>目标 '+measurement(p.target)+'</small>')+'</div>':'')+
    '<div class="row heading"><h2>测量记录</h2>'+button(history?'收起':'全部记录','history')+'</div>'+
    (rs.length?[...rs].reverse().slice(0,history?rs.length:3).map(r=>'<button type="button" class="record row hist-item" data-weight="'+esc(r.id)+'"><span><strong>'+esc(r.date)+'</strong><small>'+esc(r.time||'时间未记')+'</small></span><b>'+measurement(r.kg)+'</b></button>').join(''):empty('还没有体重记录。'))+addButton('记体重');
}
const kinds=[['intake','饮食摄入'],['exercise','运动消耗']];
function energyView(){
  const rs=entries().filter(r=>r.date===energyDate),i=sum(rs.filter(r=>r.kind==='intake'),r=>r.kcal),o=sum(rs.filter(r=>r.kind==='exercise'),r=>r.kcal);
  return '<div class="row heading"><h2>每日热量记录</h2><input class="date" type="date" aria-label="记录日期" data-energy-date value="'+energyDate+'" max="'+day()+'"></div><section class="panel tint energy-net"><small>已记录摄入 − 运动消耗</small><p class="metric">'+fmt(i-o)+' kcal</p><div class="split section">'+stat('摄入',fmt(i)+' kcal')+stat('运动消耗',fmt(o)+' kcal')+'</div><div class="split">'+track(i,Math.max(1,i,o))+track(o,Math.max(1,i,o))+'</div><p class="muted">不含基础代谢及其他未记录消耗，不代表全天热量平衡。</p></section>'+
    '<h2 class="heading">当天明细</h2>'+(rs.length?rs.map(r=>'<button type="button" class="record row hist-item" data-energy="'+esc(r.id)+'"><span class="grow"><strong>'+esc(r.name)+'</strong><small>'+esc(r.estimated?'估算热量':'手动确认数值')+'</small></span><b>'+(r.kind==='intake'?'+':'−')+fmt(r.kcal)+' kcal</b></button>').join(''):empty('当天暂无热量记录。'))+
    '<div class="two-actions section">'+button('＋ 运动','add-energy','exercise')+button('＋ 饮食','add-energy','intake','primary')+'</div>';
}
function render(){root.innerHTML=tabs([['weight','体重'],['energy','热量记录']],tab)+ui.feedback()+(tab==='weight'?weightView():energyView());}
function weigh(r){
  const v=r||{kg:weights().at(-1)?.kg??'',date:day(),time:clock()};
  sheet({title:r?'修改体重':'记录体重',body:'<div class="row ruler-head">'+button('−','nudge','-1')+'<output id="dial-value" class="metric">'+(v.kg?measurement(v.kg):'— kg')+'</output>'+button('＋','nudge','1')+'</div><svg viewBox="0 0 300 34" class="ruler" aria-hidden="true">'+Array.from({length:41},(_,i)=>'<path d="M'+(10+i*7)+' 2v'+(i%10===0?24:i%5===0?16:9)+'" stroke="currentColor" opacity="'+(i%5===0?.65:.25)+'"/>').join('')+'<path d="M150 0V31" stroke="var(--accent)" stroke-width="2"/></svg>'+
    field('kg','直接输入体重（kg）',v.kg,'number','min=".1" max="300" step=".1" required inputmode="decimal"')+pair(field('date','测量日期',v.date,'date','required max="'+day()+'"'),field('time','测量时间',v.time,'time','required')),
    bind:()=>{const input=$('#sheet-form [name=kg]'),update=()=>{$('#dial-value').textContent=input.value?measurement(input.value):'— kg';};input.oninput=update;
      document.querySelectorAll('[data-nudge]').forEach(b=>b.onclick=()=>{if(!input.value)return;input.value=Math.max(1,Math.min(3000,Math.round(Number(input.value)*10)+Number(b.dataset.nudge)))/10;update();});
    },
    save:async x=>ui.save('weights',r,{id:r?.id||id(),date:pastDate(x.date),time:x.time,kg:amount(x.kg,{min:.1,max:300})},'体重已记录'),
    remove:r?()=>ui.save('weights',r,null,'已删除体重记录'):null});
}
function energy(r,kind='intake'){
  const d=r||{date:energyDate,kind,estimated:true};
  sheet({title:r?'编辑热量记录':'热量记录',body:select('kind','类型',kinds,d.kind)
    +field('name','名称',d.name,'text','required maxlength="80"')
    +pair(field('kcal','热量（kcal）',d.kcal,'number','required min="1" max="20000" step="any"'),field('date','发生日期',d.date,'date','required max="'+day()+'"'))
    +toggle('estimated','这是估算值',d.estimated),
    save:async v=>ui.save('energy',r,{id:r?.id||id(),name:text(v.name,80,true),kind:v.kind,date:pastDate(v.date),kcal:amount(v.kcal,{min:1,max:20000}),estimated:v.estimated==='on'},'热量记录已保存'),
    remove:r?()=>ui.save('energy',r,null,'已删除热量记录'):null});
}
function settings(){
  const p=profile();sheet({title:'基本资料',body:pair(field('height','身高（cm）',p.height,'number','min="1" max="300" step="any"'),field('target','目标体重（kg）',p.target,'number','min=".1" max="300" step="any"')),
    save:async v=>{await db.change(x=>{x.profile={height:v.height?amount(v.height,{min:1,max:300}):null,target:v.target?amount(v.target,{min:.1,max:300}):null}});ui.update('资料已保存');}});
}
root.onclick=e=>{
  const a=e.target.closest('button')?.dataset;if(!a)return;
  if(a.undo!==undefined)return ui.reverse();
  if(a.tab){tab=a.tab;point=''}
  else if(a.period){period=a.period;point=''}
  else if(a.point)point=point===a.point?'':a.point;
  else if(a.history!==undefined)history=!history;
  else if(a.add!==undefined)return weigh();
  else if(a.weight)return weigh(weights().find(r=>r.id===a.weight));
  else if(a.energy)return energy(entries().find(r=>r.id===a.energy));
  else if(a.addEnergy)return energy(null,a.addEnergy);
  else return;render();
};
root.onchange=e=>{if(e.target.matches('[data-energy-date]')&&validDay(e.target.value)&&e.target.value<=day()){energyDate=e.target.value;render()}};
$('#settings').onclick=settings;$('#reload').onclick=ui.load;void ui.load();
