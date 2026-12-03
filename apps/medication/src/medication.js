import {$,esc,id,day,fmt,groupBy,button,tabs,field,select,pair,empty,sheet,text,trimFields,badge} from './shared/app.js';
import {clock,pastDate,validTime,amount,toggle,page} from './shared/health.js';

const root=$('#app'),ui=page(render),db=ui.db;
let person='',tab='today',taking=false,inventoryFilter='all',managing=false;
function people(){
  const rows=db.rows('people');
  // Existing records may point to the old implicit name. Expose it only if data exists.
  return !rows.some(p=>p.id==='self')&&[...db.rows('meds'),...db.rows('logs')].some(r=>r.personId==='self')?
    [{id:'self',name:'本人'},...rows]:rows;
}
const who=()=>people().find(p=>p.id===person);
const meds=()=>db.rows('meds').filter(m=>m.personId===person);
const logs=()=>db.rows('logs').filter(x=>x.personId===person);
const onPlan=(m,date=day())=>m.active&&(!m.start||m.start<=date)&&(!m.end||m.end>=date);
const available=()=>meds().filter(m=>onPlan(m));
const daily=m=>m.dose>0?m.dose*(m.times??[]).filter(validTime).length:0;
const remainingDays=m=>daily(m)>0&&Number.isFinite(m.stock)?m.stock/daily(m):null;
const totalStock=m=>m.stockTotal??m.stock;
function stockTone(m){
  if(!Number.isFinite(m.stock))return 'unknown';
  if(!onPlan(m))return 'normal';
  const days=remainingDays(m);
  return m.stock===0||days!==null&&days<=3?'critical':days!==null&&days<=7?'low':'normal';
}
const isLow=m=>['low','critical'].includes(stockTone(m));
const slotLog=(medId,date,scheduled)=>logs().find(l=>l.medId===medId&&l.date===date&&l.scheduled===scheduled);
const displayDose=m=>fmt(m.dose)+' '+esc(m.unit);
function ring(done,n){
  return '<svg viewBox="0 0 90 90" class="dose-ring" aria-label="已记录 '+done+' / '+n+'"><circle cx="45" cy="45" r="36" fill="none" stroke="var(--soft)" stroke-width="8"/><circle cx="45" cy="45" r="36" fill="none" stroke="var(--accent)" stroke-width="8" stroke-linecap="round" stroke-dasharray="'+(226.19*done/Math.max(1,n))+' 226.19" transform="rotate(-90 45 45)"/><text x="45" y="43" text-anchor="middle" font-size="21" font-weight="700">'+done+'/'+n+'</text><text x="45" y="58" text-anchor="middle" opacity=".6" font-size="10">已记录</text></svg>';
}
function todayView(){
  const active=available(),doses=active.flatMap(m=>(m.times||[]).filter(validTime).map(t=>({m,t,l:slotLog(m.id,day(),t)}))).sort((a,b)=>a.t.localeCompare(b.t));
  const done=doses.filter(d=>d.l).length,low=active.filter(isLow).length;
  return '<div class="panel tint row">'+ring(done,doses.length)+'<div class="grow"><h2>'+(!doses.length?'暂无服药计划':done===doses.length?'今日全部已记录':'还有 '+(doses.length-done)+' 剂待记录')+'</h2><small>'+esc(who().name)+'的今日用药</small>'+(low?'<button type="button" class="low-stock" data-low>'+low+' 种药品库存偏低 ›</button>':'')+'</div></div>'+
    [...groupBy(doses,d=>d.t)].map(([t,rs])=>'<section class="section"><div class="row heading"><h2>'+t+' <small>'+(t<'12:00'?'早晨':t<'18:00'?'下午':'晚上')+'</small></h2><small>'+rs.filter(x=>x.l).length+'/'+rs.length+' 已记录</small></div><div class="card">'+rs.map(({m,l})=>'<div class="dose-row"><div><h3>'+esc(m.name)+'</h3><small class="muted">每次 '+displayDose(m)+(m.note?' · '+esc(m.note):'')+'</small>'+(l?'<p class="good muted">记录于 '+esc(l.actual)+'</p>':(isLow(m)?'<p class="warn muted">库存剩余 '+fmt(m.stock)+' '+esc(m.unit)+'</p>':''))+'</div>'+
      (l?button('✓ 已记','log',l.id):'<button type="button" class="primary" data-dose="'+esc(m.id)+'" data-slot="'+t+'">✓ 打卡</button>')+'</div>').join('')+'</div></section>').join('')+
    '<p class="muted section">仅在确认实际服用后打卡。未记录不等于未服用。</p>';
}
const inventoryFilters=[['all','全部',()=>true],['active','服用中',onPlan],['paused','已停用',m=>!m.active],['low','库存告急',isLow]];
function stockBar(m){
  const tone=stockTone(m),base=Number.isFinite(m.stock)?totalStock(m):null;
  const remaining=onPlan(m)&&(!m.expires||m.expires>=day())?remainingDays(m):null;
  const label=base===null?'未登记库存':m.stock===0?'已用完':remaining===null?'剩 '+fmt(m.stock)+' '+m.unit:remaining<1?'不足 1 天':'约剩 '+Math.floor(remaining)+' 天';
  const pct=base>0?Math.max(0,Math.min(100,100*m.stock/base)):0;
  const reading=base===null?'未登记库存':'剩 '+fmt(m.stock)+' '+m.unit+'，登记及补货共 '+fmt(base)+' '+m.unit;
  return '<span class="stock-line '+tone+'">'+(base===null?'<span class="stock-track unknown" aria-hidden="true"></span>':'<span class="stock-track" role="progressbar" aria-label="剩余库存" aria-valuenow="'+Math.round(pct)+'" aria-valuetext="'+esc(reading)+'"><i style="width:'+pct+'%"></i></span>')+'<small>'+esc(label)+'</small></span>';
}
function medicationView(){
  const all=meds(),today=day(),accept=inventoryFilters.find(x=>x[0]===inventoryFilter)[2],rows=all.filter(m=>accept(m,today));
  return '<div class="row heading"><h2>'+esc(who().name)+'的药品</h2>'+button('＋ 添加','add','','primary')+'</div>'+
    '<nav class="chiprow inventory-filters" aria-label="库存筛选">'+inventoryFilters.map(([k,n])=>'<button type="button" data-inventory-filter="'+k+'" aria-pressed="'+(inventoryFilter===k)+'">'+n+'</button>').join('')+'</nav>'+
    '<div class="stack inventory-cards">'+(rows.length?rows.map(m=>{
      const tone=stockTone(m),status=!m.active?'已停用':m.end&&m.end<today?'疗程已结束':m.start&&m.start>today?'未开始':'服用中';
      const details=[(m.times??[]).length?'每天 '+m.times.length+' 次':'',(m.times??[]).join(' / '),Number.isFinite(m.stock)?'剩 '+fmt(m.stock)+' '+m.unit:''].filter(Boolean);
      return '<button type="button" class="card med-card" data-med="'+esc(m.id)+'"><span class="med-title"><strong class="dose-name">'+esc(m.name)+'</strong>'+badge(status,status==='服用中'?'good':'')+(tone==='critical'?badge(m.stock===0?'已用完':'库存紧急','critical'):tone==='low'?badge('库存告急','warn'):'')+'</span><small class="med-dose">每次 '+displayDose(m)+(details.length?' · '+esc(details.join(' · ')):'')+'</small>'+stockBar(m)+(m.expires?'<small class="med-expiry '+(m.expires<today?'expired':'')+'">'+(m.expires<today?'已过有效期 · ':'有效期至 ')+esc(m.expires)+'</small>':'')+'</button>'
    }).join(''):empty(all.length?'这个筛选没有药品。':'还没有药品。'))+'</div>';
}
function history(){
  const rows=[...logs()].sort((a,b)=>(b.date+b.actual).localeCompare(a.date+a.actual));
  return '<div class="row heading"><h2>服药历史</h2>'+button('＋ 补记','backfill')+'</div>'+
    ([...groupBy(rows,l=>l.date)].map(([d,items])=>'<section class="section"><small>'+esc(d)+'</small>'+items.map(l=>'<button class="row record hist-item" type="button" data-log="'+esc(l.id)+'"><span class="good">✓</span><span class="grow"><strong>'+esc(l.name)+'</strong><small>计划 '+esc(l.scheduled)+' · 实际 '+esc(l.actual)+'</small></span><b>'+displayDose(l)+'</b></button>').join('')+'</section>').join('')||empty('还没有服药记录。'))+
    '<p class="muted section">以实际记录为准，不根据空白日期推断漏服。</p>';
}
function render(){
  const list=people();
  if(!list.some(p=>p.id===person))person=list[0]?.id||'';
  if(managing||!person){
    root.innerHTML=ui.feedback()+'<div class="row heading"><h2>用药人管理</h2>'+button('添加用药人','new-person','','primary')+'</div><div class="stack section">'+
      (list.length?list.map(p=>'<div class="panel row"><strong class="grow">'+esc(p.name)+'</strong>'+button('改名','rename-person',p.id)+button('删除','delete-person',p.id,'danger')+'</div>').join(''):empty('还没有用药人。添加一个人后，就可以建立他的用药计划。'))+'</div>';
    return;
  }
  root.innerHTML='<div class="row people-row"><div class="chiprow">'+list.map(p=>'<button type="button" data-person="'+esc(p.id)+'" aria-pressed="'+(person===p.id)+'">'+esc(p.name)+'</button>').join('')+'</div><small>'+esc(new Intl.DateTimeFormat('zh-CN',{month:'short',day:'numeric',weekday:'short'}).format(new Date()))+'</small></div>'+
    tabs([['today','今日'],['meds','药品库存'],['history','服药历史']],tab)+ui.feedback()+({today:todayView,meds:medicationView,history}[tab]());
}
const adjust=(stock,delta)=>Math.round((stock+delta)*1e6)/1e6;
async function record(m,date,scheduled,actual,deduct){
  if(!validTime(scheduled)||!validTime(actual))throw Error('请校对服用时间');
  pastDate(date);
  if(slotLog(m.id,date,scheduled))throw Error('此时段已经记录，未重复保存');
  const l={id:id(),medId:m.id,personId:m.personId,name:m.name,dose:m.dose,unit:m.unit,date,scheduled,actual,debited:0};
  await db.change(v=>{
    const med=v.meds?.find(x=>x.id===m.id);
    if(!med||med.personId!==person)throw Error('药品已变化，请刷新');
    if((v.logs||[]).some(x=>x.medId===m.id&&x.date===date&&x.scheduled===scheduled))throw Error('此时段已经记录');
    if(deduct&&Number.isFinite(med.stock)){
      if(med.stock<l.dose)throw Error('账面库存不足，请先核对库存');
      med.stockTotal=totalStock(med);
      med.stock=adjust(med.stock,-l.dose);l.debited=l.dose;l.stockRev=med.stockRev||0;
    }
    (v.logs??=[]).push(l);
  });
  ui.update(m.name+' 已记录',()=>rollback(l,false));
}
function refundable(m,l){return !!(m&&Number.isFinite(m.stock)&&l.debited>0&&(m.stockRev||0)===(l.stockRev||0)&&m.unit===l.unit)}
async function rollback(l,feedback=true){
  await db.change(v=>{
    const i=v.logs?.findIndex(x=>x.id===l.id)??-1;if(i<0)throw Error('记录已变化，请刷新');
    const med=v.meds?.find(m=>m.id===l.medId);
    if(refundable(med,l))med.stock=adjust(med.stock,l.debited);
    v.logs.splice(i,1);
  });
  if(feedback)ui.update('已撤销这次服药记录');
}
function historyDetail(l){
  const m=meds().find(m=>m.id===l.medId);
  sheet({title:'纠正服药记录',body:'<div class="panel"><h2>'+esc(who().name)+' · '+esc(l.name)+'</h2><small>'+esc(l.date+' · '+l.actual)+'</small><p class="muted">'+(refundable(m,l)?'撤销后会恢复这次扣减的库存。':'这次撤销不改当前库存。')+'</p></div>'+toggle('confirmed','确认撤销这次记录',false),
    submit:'撤销记录',save:async v=>{if(v.confirmed!=='on')throw Error('请先确认撤销');await rollback(l);}});
}
function inventoryActions(m){
  if(!m)return;
  const has=Number.isFinite(m.stock);
  sheet({title:m.name,body:'<div class="stack"><p>'+(has?'当前剩余 <b>'+fmt(m.stock)+' '+esc(m.unit)+'</b>':'还没有登记库存。先录入实际剩余量。')+'</p>'+stockBar(m)+
    (has?'<small>登记及补货共 '+fmt(totalStock(m))+' '+esc(m.unit)+'。按登记计划估算，≤ 7 天标黄，≤ 3 天标红。</small>':'')+
    (m.start||m.end||m.expires?'<small>'+esc([m.start?'开始 '+m.start:'',m.end?'疗程结束 '+m.end:'',m.expires?'有效期至 '+m.expires:''].filter(Boolean).join(' · '))+'</small>':'')+'</div>',
    extra:'<div class="inventory-actions">'+(has?button('补货','restock','','primary'):'')+button(has?'库存纠错':'登记库存','correct')+button('编辑药品','med-edit')+'</div>',
    bind:()=>{const root=$('#sheet-form');root.querySelector('[data-restock]')?.addEventListener('click',()=>stock(m,true));root.querySelector('[data-correct]').onclick=()=>stock(m,false);root.querySelector('[data-med-edit]').onclick=()=>medicine(m)}});
}
function stock(m,refill){
  sheet({title:refill?'补货':'登记 / 纠错',body:'<p class="muted">'+esc(m.name)+(Number.isFinite(m.stock)?' · 当前 '+fmt(m.stock)+' '+esc(m.unit):' · 未登记库存')+'</p>'+
    (refill?field('stock','本次补入数量（'+m.unit+'）','','number','required min=".000001" step="any"'):
      pair(field('stock','实际剩余（'+m.unit+'）',m.stock,'number','required min="0" step="any"'),field('total','累计登记量（'+m.unit+'）',totalStock(m),'number','min="0" step="any"')))+
    '<small>'+(refill?'补入量同时加到剩余量和进度条上限。':'累计登记量填已购入和补入的总量，含已经服用的部分。纠错前的打卡仍可撤销，但不再恢复库存。')+'</small>',
    extra:button('返回','stock-back'),bind:()=>{$('#sheet-form [data-stock-back]').onclick=()=>inventoryActions(m)},
    save:async v=>{
      const count=amount(v.stock,{min:refill ? .000001 : 0});
      await db.change(x=>{
        const row=x.meds?.find(r=>r.id===m.id&&r.personId===person);if(!row)throw Error('请刷新');
        if(refill&&!Number.isFinite(row.stock))throw Error('请先登记库存');
        const stock=refill?amount(adjust(row.stock,count)):count;
        const total=refill?amount(adjust(totalStock(row),count)):v.total===''?stock:amount(v.total);
        if(total<stock)throw Error('累计登记量不能小于实际剩余');
        row.stockTotal=total;row.stock=stock;
        if(!refill)row.stockRev=(row.stockRev||0)+1;
      });
      ui.update(refill?'已补入 '+fmt(count)+' '+m.unit:'库存已更新');
    }});
}
function medicine(prior){
  const d={unit:'片',times:['08:00'],start:day(),active:true,...prior};
  function main(){
    sheet({title:prior?'服药计划':'添加药品',body:field('name','药品名称',d.name,'text','required maxlength="45"')+
      pair(field('dose','每次用量',d.dose,'number','required min=".001" step="any"'),select('unit','单位',(d.unit&&!['片','粒','ml','袋','滴','支'].includes(d.unit)?[d.unit]:[]).concat(['片','粒','ml','袋','滴','支']).map(k=>[k,k]),d.unit))+
      field('times','每日时点（例如 08:00, 20:00）',d.times.join(', '),'text','required inputmode="text"')+
      (!prior?field('stock','登记库存',d.stock,'number','min="0" step="any"'):'')+
      toggle('active','启用服药计划',d.active),extra:button('疗程 / 有效期 / 备注','med-more'),
      bind:()=>{$('[data-med-more]').onclick=()=>{const v=Object.fromEntries(new FormData($('#sheet-form')));Object.assign(d,v,{times:v.times.split(/[,，]/),active:v.active==='on'});details();};},
      save:async v=>{
        const times=[...new Set(v.times.split(/[,，]/).map(x=>x.trim()))].sort();
        if(!times.length||times.length>8||times.some(x=>!validTime(x)))throw Error('请填写有效的时点，最多八个');
        if(d.end&&d.start&&d.end<d.start)throw Error('疗程结束日不能早于开始日');
        const r=trimFields({id:prior?.id||id(),personId:person,name:text(v.name,45,true),dose:amount(v.dose,{min:.001,max:10000}),unit:v.unit,times,
          active:v.active==='on',stock:prior?.stock??(v.stock?amount(v.stock):undefined),stockTotal:prior?.stockTotal,start:d.start,end:d.end,expires:d.expires,note:text(d.note,100),symptom:text(d.symptom,64)});
        if(!prior&&Number.isFinite(r.stock))r.stockTotal=r.stock;
        if(prior?.stockRev||prior&&r.unit!==prior.unit)r.stockRev=(prior.stockRev||0)+(r.unit!==prior.unit?1:0);
        await ui.save('meds',prior,r,'服药计划已保存');
      }});
  }
  function details(){sheet({title:'疗程与备注',body:pair(field('start','开始日',d.start,'date'),field('end','疗程结束日',d.end,'date'))+field('expires','有效期',d.expires,'date')+field('symptom','关联症状（可选）',d.symptom,'text','maxlength="64"')+field('note','备注',d.note,'text','maxlength="100"'),
    extra:button('返回','med-back'),bind:()=>{$('[data-med-back]').onclick=main;},submit:'返回录入',save:async v=>{if(v.start&&v.end&&v.start>v.end)throw Error('结束日不能早于开始日');Object.assign(d,v);main();return true;}});}
  main();
}
function backfill(){
  const list=meds();if(!list.length){ui.update('请先添加药品');return;}
  sheet({title:'补记实际服用',body:select('medId','药品',list.map(m=>[m.id,m.name]),list[0].id)+pair(field('date','服用日期',day(),'date','required max="'+day()+'"'),field('actual','实际时间',clock(),'time','required'))+
    field('scheduled','对应时段',list[0].times[0],'time','required')+toggle('confirmed','确认已实际服用',false)+toggle('deduct','这次尚未计入库存，扣减',false)+'<p class="muted">补记使用当前登记剂量；与当时剂量不同请勿用这一入口扣库存。</p>',
    bind:()=>{$('#sheet-form [name=medId]').onchange=e=>{$('#sheet-form [name=scheduled]').value=list.find(m=>m.id===e.target.value).times[0];};},
    save:async v=>{if(v.confirmed!=='on')throw Error('请确认实际服用');await record(list.find(m=>m.id===v.medId),v.date,v.scheduled,v.actual,v.deduct==='on');}});
}
function editPerson(prior){
  sheet({title:prior?'修改用药人姓名':'添加用药人',body:field('name','姓名',prior?.name,'text','maxlength="30" required'),
    submit:prior?'保存':'添加',
    save:async v=>{
      const name=text(v.name,30,true);
      if(people().some(p=>p.id!==prior?.id&&p.name===name))throw Error('已有同名用药人');
      const p={id:prior?.id||id(),name};
      if(prior)await db.change(x=>{const xs=x.people??[];x.people=[...xs.filter(y=>y.id!==p.id),p]});else await db.append('people',p);
      if(!prior){person=p.id;tab='today';managing=false;}
      ui.update(prior?'姓名已修改':'用药人已添加');
    }});
}
function deletePerson(p){
  const medCount=db.rows('meds').filter(m=>m.personId===p.id).length,logCount=db.rows('logs').filter(l=>l.personId===p.id).length;
  sheet({title:'删除「'+p.name+'」？',body:'<p class="muted">会同时删除此人的 '+medCount+' 个用药计划及库存、'+logCount+' 条服药记录。其他人的数据不受影响。</p>',
    submit:'删除用药人',save:async()=>{
      await db.change(v=>{
        for(const [k,f] of [['people','id'],['meds','personId'],['logs','personId']])if(Array.isArray(v[k]))v[k]=v[k].filter(r=>r[f]!==p.id);
      });
      ui.update('已删除用药人');
    }});
}
root.onclick=async e=>{
  const b=e.target.closest('button'),d=b?.dataset;if(!d)return;
  if(d.undo!==undefined)return ui.reverse();
  if(d.newPerson!==undefined)return editPerson();
  if(d.renamePerson)return editPerson(people().find(p=>p.id===d.renamePerson));
  if(d.deletePerson)return deletePerson(people().find(p=>p.id===d.deletePerson));
  if(d.tab){tab=d.tab;inventoryFilter='all'}
  else if(d.person){person=d.person;inventoryFilter='all'}
  else if(d.low!==undefined){tab='meds';inventoryFilter='low'}
  else if(d.inventoryFilter)inventoryFilter=d.inventoryFilter;
  else if(d.add!==undefined)return medicine();
  else if(d.med)return inventoryActions(meds().find(m=>m.id===d.med));
  else if(d.log)return historyDetail(logs().find(l=>l.id===d.log));
  else if(d.backfill!==undefined)return backfill();
  else if(d.dose){
    const m=meds().find(m=>m.id===d.dose);if(!m||taking)return;
    taking=true;b.disabled=true;
    try{await record(m,day(),d.slot,clock(),true);}catch(err){ui.update(err.message)}finally{taking=false;b.disabled=false;}
    return;
  }else return;render();
};
$('#people').onclick=()=>{managing=!managing;$('#people').setAttribute('aria-pressed',String(managing));render()};$('#reload').onclick=ui.load;void ui.load();
