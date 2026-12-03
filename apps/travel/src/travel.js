import {$,esc,id,day,delta,sum,groupBy,cash,track,line,badge,button,tabs,field,select,pair,empty,addButton,number,text,trimFields,store,replaceRow,sheet} from './shared/app.js';
const root=$('#app'),db=store();
let tab='upcoming',open='',year='',month='',currency='',dimension='journey',drill='',notice='',undo;
const trips=()=>db.rows('trips'),journeys=()=>db.rows('journeys');
const kinds=[['train','火车'],['flight','飞机']];
const symbol=t=>t.type==='flight'?'✈️':'🚄';
const key=t=>t.date+' '+t.time;
const group=t=>journeys().find(j=>j.id===t.journeyId);
const purpose=t=>t.purpose||group(t)?.purpose||'';
const hasFare=t=>Number.isFinite(t.amount)&&t.amount>=0&&/^[A-Z]{3}$/.test(t.currency||'');
const fare=t=>hasFare(t)?cash(t.amount,t.currency):'未记费用';
function record(t){
  return '<button type="button" class="row record" data-trip="'+esc(t.id)+'"><span class="trip-symbol" aria-hidden="true">'+symbol(t)+'</span><span class="grow"><small>'+esc([t.date,t.time,t.number].filter(Boolean).join(' · '))+'</small><strong>'+esc(t.from)+' → '+esc(t.to)+'</strong><small>'+esc([t.status==='done'?'已出行':'待出行',group(t)?.title,purpose(t)].filter(Boolean).join(' · '))+'</small></span><b>'+esc(fare(t))+'</b></button>';
}
function nextTicket(t){
  const days=delta(t.date),rel=days===0?'今天出发':days===1?'明天出发':days<0?'日期已过，待确认':days+' 天后';
  return '<article class="card ticket"><div class="ticket-face"><div class="row"><h2>'+symbol(t)+' 下一段行程</h2>'+badge(rel,days<0?'warn':'good')+'</div><small>'+esc([t.date,group(t)?.title].filter(Boolean).join(' · '))+'</small><div class="route"><div><p class="metric">'+esc(t.time)+'</p><h3>'+esc(t.from)+'</h3><small>出发</small></div><div class="arrow"><strong>⟶</strong><small>'+esc(t.number||'')+'</small></div><div class="right"><p class="metric">'+esc(t.arrivalTime||'—')+'</p><h3>'+esc(t.to)+'</h3><small>'+esc(t.arrivalDate&&t.arrivalDate!==t.date?t.arrivalDate+' 到达':'到达')+'</small></div></div></div><div><div class="row"><span class="muted">'+esc([purpose(t),t.note].filter(Boolean).join(' · ')||'未添加事由或备注')+'</span><b class="amount">'+esc(fare(t))+'</b></div><div class="actions">'+button('修改','trip',t.id)+button('✓ 已出行','done',t.id,'primary')+'</div></div></article>';
}
const totals=rows=>[...groupBy(rows.filter(hasFare),t=>t.currency)].map(([c,items])=>[c,Math.round(sum(items,t=>t.amount)*100)/100,items.length]);
function upcoming(){
  const all=trips(),pending=[...all.filter(t=>t.status==='pending')].sort((a,b)=>key(a).localeCompare(key(b)));
  const groups=new Map();
  for(const j of journeys())if(pending.some(t=>t.journeyId===j.id)||!all.some(t=>t.journeyId===j.id))groups.set(j.id,{j,items:all.filter(t=>t.journeyId===j.id)});
  const loose=pending.filter(t=>!group(t));if(loose.length)groups.set('-', {j:{title:'单段行程'},items:loose});
  const next=pending.find(t=>t.date>=day())||pending[0];
  return (next?nextTicket(next):empty('还没有待出行记录。'))
    +'<div class="row heading"><h2>近期行程</h2>'+button('新建行程分组','new-journey')+'</div><div class="stack">'
    +[...groups].map(([k,{j,items}])=>{
      const opened=open===k;
      return '<article class="card"><button type="button" class="row group-head" data-group="'+esc(k)+'" aria-expanded="'+opened+'"><span class="grow"><strong>'+esc(j.title)+'</strong>'+(j.purpose?'<p class="muted">'+esc(j.purpose)+'</p>':'')+'</span><small>'+items.length+' 段 '+(opened?'⌃':'⌄')+'</small></button>'
        +(opened?'<div>'+[...items].sort((a,b)=>key(a).localeCompare(key(b))).map(record).join('')+totals(items).map(([c,n])=>line('已记费用 · '+esc(c),cash(n,c))).join('')+'<div class="row section">'+button('＋ 添加一段','add-to',k==='-'?'':k)+(j.id?button('分组设置','edit-journey',j.id):'')+'</div></div>':'')+'</article>';
    }).join('')+'</div>';
}
function history(){
  const done=trips().filter(t=>t.status==='done').sort((a,b)=>key(b).localeCompare(key(a)));
  return [...groupBy(done,t=>t.date.slice(0,7))].map(([m,rs])=>'<section><div class="row heading"><h2>'+esc(m.replace('-',' 年 '))+' 月</h2><small>'+rs.length+' 次</small></div>'+rs.map(record).join('')+'</section>').join('')||empty('没有已出行的记录。');
}
const pad=n=>String(n).padStart(2,'0');
function stats(){
  const done=trips().filter(t=>t.status==='done'),current=day().slice(0,4),ys=[...new Set([current,...done.map(t=>t.date.slice(0,4))])].sort().reverse();
  if(!year)year=current;
  const annual=done.filter(t=>t.date.startsWith(year)), scope=month?annual.filter(t=>t.date.slice(5,7)===month):annual;
  const cities=new Set(scope.flatMap(t=>[t.from,t.to]));
  const byTo=[...groupBy(scope,t=>t.to)].map(([name,rs])=>[name,rs.length]).sort((a,b)=>b[1]-a[1]).slice(0,6);
  const days=month?new Date(Number(year),Number(month),0).getDate():0;
  const bins=month?[[1,7],[8,14],[15,21],[22,days]].map(([a,b])=>({label:a+'–'+b,n:scope.filter(t=>Number(t.date.slice(8,10))>=a&&Number(t.date.slice(8,10))<=b).length}))
    :Array.from({length:12},(_,i)=>({label:i+1,n:annual.filter(t=>t.date.slice(5,7)===pad(i+1)).length,month:pad(i+1)}));
  const top=Math.max(1,...bins.map(x=>x.n)), amounts=totals(scope),cs=amounts.map(x=>x[0]);
  if(!cs.includes(currency))currency=cs[0]||'';
  const fa=scope.filter(t=>hasFare(t)&&t.currency===currency);
  const label=t=>dimension==='place'?t.to:dimension==='kind'?(t.type==='train'?'火车':'飞机'):(group(t)?.title||'未分组');
  const split=[...groupBy(fa,t=>dimension==='journey'?(t.journeyId||'-'):label(t))].map(([key,items])=>[label(items[0]),sum(items,t=>t.amount),items,key]).sort((a,b)=>b[1]-a[1]);
  const k=(n,v)=>'<div><p class="metric">'+v+'</p><small>'+n+'</small></div>';
  const options=d=>d.map(([v,n])=>'<option value="'+esc(v)+'">'+esc(n)+'</option>').join('');
  return '<div class="row heading"><h2>出行统计</h2><div class="row"><select aria-label="年份" data-year>'+ys.map(y=>'<option'+(y===year?' selected':'')+'>'+esc(y)+'</option>').join('')+'</select><select aria-label="月份" data-month-select>'+[['','全年'],...Array.from({length:12},(_,i)=>[pad(i+1),i+1+' 月'])].map(([v,n])=>'<option value="'+v+'"'+(v===month?' selected':'')+'>'+n+'</option>').join('')+'</select></div></div>'
    +'<div class="panel stats-tiles split three">'+k('出行次数',scope.length+' 次')+k('飞机 / 火车',scope.filter(t=>t.type==='flight').length+' / '+scope.filter(t=>t.type==='train').length)+k('涉及地点',cities.size)+'</div>'
    +'<div class="panel section"><h2>'+(month?'按日期段分布':'按月分布')+'</h2><div class="chart">'+bins.map(b=>'<button type="button" '+(b.month?'data-bin="'+b.month+'"':'disabled')+' aria-label="'+b.label+'：'+b.n+' 次"><span>'+(b.n||'')+'</span><i style="height:'+Math.max(3,56*b.n/top)+'px"></i>'+b.label+'</button>').join('')+'</div></div>'
    +'<div class="panel section ranks"><h2>常去目的地</h2>'+byTo.map(([n,c])=>line(esc(n),c+' 次')+track(c,byTo[0][1])).join('')+(byTo.length?'':empty('本期暂无已出行记录。'))+'</div>'
    +'<div class="panel section"><h2>出行费用</h2><small>仅统计已出行 · 不同币种不合计</small><div class="cost-amounts">'+amounts.map(([c,n,count])=>'<button type="button" data-currency="'+esc(c)+'" aria-pressed="'+(c===currency)+'">'+esc(c)+' <strong>'+esc(cash(n,c))+'</strong><br><small>'+count+' 段已记</small></button>').join('')+'</div>'
    +(amounts.length?'<div class="row"><h3>费用比较</h3><select data-dimension aria-label="费用维度">'+options([['journey','按分组'],['place','按目的地'],['kind','按交通方式']]).replace('value="'+dimension+'"','value="'+dimension+'" selected')+'</select></div>'+split.map(([k,n,items,key])=>'<div><button type="button" class="cost-group" data-cost="'+esc(key)+'">'+line(esc(k),esc(cash(n,currency)))+track(n,split[0][1])+'</button>'+(key===drill?items.map(record).join(''):'')+'</div>').join(''):empty('本期未记费用。'))+'</div>';
}
function render(){
  root.innerHTML=tabs([['upcoming','待出行'],['history','出行记录'],['stats','统计']],tab)
    +(notice?'<div class="notice row"><span>'+esc(notice)+'</span>'+(undo?button('撤销','undo'):'')+'</div>':'')
    +({upcoming,history,stats}[tab]())+addButton('新增行程');
}
async function save(key,prior,next,msg){
  if(prior)await db.change(v=>replaceRow(v,key,prior.id,next));
  else await db.append(key,next);
  undo=async()=>db.change(v=>{if(prior&&next)replaceRow(v,key,prior.id,prior);else if(next)replaceRow(v,key,next.id,null);else (v[key]??=[]).push(prior)});
  notice=msg;render();
}
function editJourney(prior){
  sheet({title:prior?'修改行程分组':'新建行程分组',body:field('title','分组名称',prior?.title,'text','maxlength="40" required')+field('purpose','出行事由',prior?.purpose,'text','maxlength="80"'),
    save:async v=>{const j=trimFields({id:prior?.id||id(),title:text(v.title,40,true),purpose:text(v.purpose,80)});open=j.id;await save('journeys',prior,j,'行程分组已保存')}});
}
const journeyOptions=()=>[['','不分组'],...journeys().map(j=>[j.id,j.title])];
function editTrip(prior,parent=''){
  const d={type:'train',date:day(),status:'pending',journeyId:parent,...prior};
  function main(){
    sheet({title:prior?'修改行程段':'新增行程段',body:pair(select('type','交通方式',kinds,d.type),field('number','车次 / 航班号',d.number,'text','maxlength="20"'))
      +pair(field('from','出发地',d.from,'text','maxlength="40" required'),field('to','目的地',d.to,'text','maxlength="40" required'))
      +pair(field('date','出发日期',d.date,'date','required'),field('time','出发时间',d.time,'time','required'))
      +pair(select('journeyId','所属行程',journeyOptions(),d.journeyId),field('purpose','出行事由',d.purpose,'text','maxlength="80"')),
      extra:prior?button('到达 / 费用 / 备注','trip-extra'):'',
      bind:()=>{const b=$('#sheet-layer [data-trip-extra]');if(b)b.onclick=()=>{Object.assign(d,Object.fromEntries(new FormData($('#sheet-form'))));details();}},
      save:async v=>save('trips',prior,trimFields({...d,...v,id:prior?.id||id(),from:text(v.from,40,true),to:text(v.to,40,true),number:text(v.number,20),purpose:text(v.purpose,80)}),'行程已保存'),
      remove:prior?()=>save('trips',prior,null,'已删除行程'):null});
  }
  function details(){
    sheet({title:'到达、费用与备注',body:pair(field('arrivalDate','到达日期',d.arrivalDate,'date'),field('arrivalTime','到达时间',d.arrivalTime,'time'))
      +pair(field('amount','费用（可空）',d.amount,'number','inputmode="decimal" min="0" step=".01"'),field('currency','币种',d.currency||'CNY','text','maxlength="3" autocapitalize="characters"'))
      +field('note','座位 / 备注',d.note,'text','maxlength="100"')+select('status','状态',[['pending','待出行'],['done','已出行']],d.status),
      submit:'返回录入',extra:button('取消','back'),bind:()=>$('#sheet-layer [data-back]').onclick=main,
      save:async v=>{
        const c=v.currency.trim().toUpperCase();
        if(v.amount!==''&&!/^[A-Z]{3}$/.test(c))throw Error('请填写三字母币种，如 CNY');
        if(v.arrivalDate&&v.arrivalDate<d.date)throw Error('到达日期不能早于出发日期');
        Object.assign(d,{...v,amount:v.amount===''?undefined:number(v.amount),currency:v.amount===''?undefined:c,note:text(v.note,100)});main();return true;
      }});
  }
  main();
}
root.addEventListener('click',async e=>{
  const d=e.target.closest('button')?.dataset;if(!d)return;
  if(d.undo!==undefined&&undo){const f=undo;undo=null;try{await f();notice='已撤销'}catch(err){notice=err.message}render();return}
  if(d.tab){tab=d.tab;notice='';undo=null;}
  else if(d.add!==undefined)return editTrip();
  else if(d.addTo!==undefined)return editTrip(null,d.addTo);
  else if(d.newJourney!==undefined)return editJourney();
  else if(d.editJourney)return editJourney(journeys().find(j=>j.id===d.editJourney));
  else if(d.group)open=open===d.group?'':d.group;
  else if(d.trip)return editTrip(trips().find(t=>t.id===d.trip));
  else if(d.done){const t=trips().find(t=>t.id===d.done);if(t)try{await save('trips',t,{...t,status:'done'},'已标记为出行完成')}catch(err){notice=err.message}}
  else if(d.bin){month=d.bin;drill=''}
  else if(d.currency){currency=d.currency;drill=''}
  else if(d.cost)drill=drill===d.cost?'':d.cost;
  else return;render();
});
root.addEventListener('change',e=>{if(e.target.matches('[data-year]'))year=e.target.value;else if(e.target.matches('[data-month-select]'))month=e.target.value;else if(e.target.matches('[data-dimension]'))dimension=e.target.value;else return;drill='';render()});
async function load(){const r=$('#reload');r.disabled=true;$('#status').textContent='正在读取…';try{await db.load();$('#status').textContent='';render()}catch(e){$('#status').textContent=e.message}finally{r.disabled=false}}
$('#reload').onclick=load;void load();
