import {$,esc,id,day,delta,localDay,sum,groupBy,cash,colors,track,line,badge,button,tabs,field,select,pair,empty,addButton,number,text,trimFields,store,replaceRow,sheet} from './shared/app.js';
const db=store(),root=$('#app');
let tab='cash',period='month',direction='',category='',cardMode='active',projectId='',openCard='',message='',lastUndo;
const txs=()=>db.rows('txs'),projects=()=>db.rows('projects'),subs=()=>db.rows('subs'),cards=()=>db.rows('cards');
const cy={weekly:'每周',monthly:'每月',quarterly:'每季',yearly:'每年',once:'一次性'};
const cycleUnits={weekly:'周',monthly:'月',quarterly:'季',yearly:'年'};
const paid=(r,t)=>Math.round(100*sum(r.filter(x=>x.type===t),x=>x.amount))/100;
const cycleMonths={monthly:1,quarterly:3,yearly:12};
const costDays={weekly:7,monthly:30.44,quarterly:91.31,yearly:365.25};
const cost=(s,days)=>costDays[s.cycle]?s.amount*days/costDays[s.cycle]:0;
const yearCost=s=>cost(s,365.25),monthCost=s=>cost(s,30.44);
function nextCharge(s){
  const anchor=s.startDate||s.nextDate;
  if(!anchor)return '';
  if(anchor>=day())return anchor;
  if(s.cycle==='once')return '';
  const base=new Date(anchor+'T12:00:00');
  if(!Number.isFinite(+base))return '';
  if(s.cycle==='weekly'){base.setDate(base.getDate()+Math.ceil(-delta(anchor)/7)*7);return localDay(base)}
  const period=cycleMonths[s.cycle];if(!period)return '';
  const now=new Date(),m=(now.getFullYear()-base.getFullYear())*12+now.getMonth()-base.getMonth();
  const get=k=>{const d=new Date(base.getFullYear(),base.getMonth()+k*period,1,12);d.setDate(Math.min(base.getDate(),new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));return localDay(d)};
  const k=Math.max(1,Math.floor(m/period)),v=get(k);return v>=day()?v:get(k+1);
}
const KPI=(label,value)=>'<div class="old-kpi"><b>'+esc(value)+'</b><small>'+esc(label)+'</small></div>';
const scoped=()=>txs().filter(t=>period==='all'||t.date.startsWith(day().slice(0,period==='month'?7:4)));
const cats=rows=>[...new Set(rows.filter(x=>x.type==='expense').map(x=>x.category||'未分类'))].map(c=>[c,paid(rows.filter(x=>(x.category||'未分类')===c),'expense')]).sort((a,b)=>b[1]-a[1]);
function donut(rows){
  if(!rows.length)return empty('这个期间没有支出');
  const total=sum(rows,r=>r[1]);let a=0;
  const slices=rows.map((r,i)=>{const start=a;a+=r[1]/total*360;return colors[i%colors.length]+' '+start+'deg '+a+'deg'});
  return '<div class="chart-body"><div class="donut" aria-hidden="true" style="background:conic-gradient('+slices.join(',')+')"></div><div class="legend">'+rows.map(([c,n],i)=>'<button type="button" data-category="'+esc(c)+'" aria-pressed="'+(c===category)+'"><span class="label"><i style="background:'+colors[i%colors.length]+'"></i><span>'+esc(c)+'</span></span><span><b>'+cash(n)+'</b><small class="share">'+(100*n/total).toLocaleString('zh-CN',{maximumFractionDigits:1})+'%</small></span></button>').join('')+'</div></div>';
}
function records(rows){
  if(!rows.length)return empty('没有符合条件的流水。');
  const groups=groupBy([...rows].sort((a,b)=>(b.date+(b.time||'')).localeCompare(a.date+(a.time||''))),r=>r.date);
  return [...groups].map(([date,rs])=>'<div><p class="date-head muted">'+esc(date)+'</p>'+rs.map(t=>{
    const c=projects().find(p=>p.id===t.projectId);
    return '<button type="button" class="row record" data-tx="'+esc(t.id)+'"><span class="glyph">'+(t.type==='income'?'↙':'↗')+'</span><span class="grow"><strong>'+esc(t.counterparty||t.category||'流水')+'</strong><small>'+esc([t.category,c?.name,t.note].filter(Boolean).join(' · '))+'</small></span><b class="'+(t.type==='income'?'good':'')+'">'+(t.type==='income'?'+':'−')+cash(t.amount)+'</b></button>'
  }).join('')+'</div>').join('');
}
function cashView(){
  const rows=scoped(),i=paid(rows,'income'),o=paid(rows,'expense'),visible=rows.filter(r=>(!direction||r.type===direction)&&(!category||(r.category||'未分类')===category));
  const choices=[...new Set(rows.map(t=>t.category||'未分类'))].sort().map(c=>[c,c]);
  return '<div class="panel tint"><div class="row"><h2>收支概况</h2><select aria-label="统计范围" data-period>'+[['month','本月'],['year','本年'],['all','全部']].map(([v,n])=>'<option value="'+v+'"'+(period===v?' selected':'')+'>'+n+'</option>').join('')+'</select></div><p class="muted">结余</p><p class="metric">'+cash(i-o)+'</p><div class="sum-grid"><div><small>收入</small><p class="good">'+cash(i)+'</p></div><div><small>支出</small><p>'+cash(o)+'</p></div><div><small>流水</small><p>'+rows.length+' 笔</p></div></div></div><div class="panel section"><h2>支出构成</h2>'+donut(cats(rows))+'</div><div class="filters">'+select('direction','收支',[['','全部'],['income','收入'],['expense','支出']],direction)+select('filter','分类',[['','全部'],...choices],category)+'</div>'+records(visible);
}
function subscriptionView(){
  const all=subs(),active=all.filter(x=>x.status==='active'),dates=new Map(active.map(s=>[s.id,nextCharge(s)]));
  const coming=active.filter(x=>dates.get(x.id)).sort((a,b)=>dates.get(a.id).localeCompare(dates.get(b.id)));
  const y=sum(active,yearCost),m=sum(active,monthCost),next=coming[0];
  return '<section class="panel"><h2>订阅成本</h2><div class="split four section">'+KPI('平均每月',cash(m))+KPI('平均每年',cash(y))+KPI('生效中',active.length+' 项')+KPI('距下次扣费',next?delta(dates.get(next.id))+' 天':'—')+'</div></section><div class="row heading"><h2>即将扣费</h2><small>'+esc(next?next.name+' · '+dates.get(next.id):'暂无日期')+'</small></div><div class="stack">'+[...all].sort((a,b)=>(a.status==='paused')-(b.status==='paused')||(dates.get(a.id)||'9999').localeCompare(dates.get(b.id)||'9999')).map(s=>{
    const date=dates.get(s.id),n=date?delta(date):null;
    const mark=s.status==='paused'?badge('已暂停'):n!=null&&n<=7?badge(n===0?'今天扣费':n+' 天后扣费','warn'):badge('生效中','good');
    const price=cycleUnits[s.cycle]?cash(s.amount)+' / '+cycleUnits[s.cycle]:cash(s.amount)+' · 一次性';
    const meta=[s.startDate?'起始 '+s.startDate:'起始未记录',date?'下次扣费 '+date:'',s.note].filter(Boolean).join(' · ');
    return '<button type="button" class="panel charge" data-sub="'+esc(s.id)+'"><span class="row"><span class="charge-title"><strong>'+esc(s.name)+'</strong>'+mark+(s.category?badge(s.category,'category'):'')+'</span><b class="amount">'+esc(price)+'</b></span><span class="meta">'+esc(meta)+'</span></button>';
  }).join('')+(all.length?'':empty('还没有订阅，点 ＋ 添加计划。'))+'</div>';
}
function usable(c){return c.balance>0&&(!c.expireDate||c.expireDate>=day())}
function cardView(){
  const all=cards(),active=all.filter(usable),soon=active.filter(c=>c.expireDate&&delta(c.expireDate)<=30),list=all.filter(c=>usable(c)===(cardMode==='active'));
  return '<section class="panel"><div class="row"><h2>卡券总额</h2><small>'+all.length+' 张 · 失效 '+(all.length-active.length)+'</small></div><div class="split three section">'+KPI('可用余额',cash(sum(active,c=>c.balance)))+KPI('有效卡券',active.length+' 张')+KPI('30 天内到期',soon.length+' 张')+'</div></section>'+tabs([['active','有效'],['dead','已用完／过期']],cardMode,'card-mode')+'<div class="stack">'+list.sort((a,b)=>(a.expireDate||'9999').localeCompare(b.expireDate||'9999')).map(c=>{
    const mark=soon.includes(c)?badge(delta(c.expireDate)===0?'今天到期':delta(c.expireDate)+' 天后到期','warn'):c.expireDate&&c.expireDate<day()?badge('已过期'):c.balance<=0?badge('已用完'):badge('有效','good');
    const spends=c.spends||[];
    return '<article class="panel coupon"><div class="row"><h2>'+esc(c.name)+'</h2>'+mark+'</div><small>'+esc([c.expireDate?'有效期至 '+c.expireDate:'无固定有效期',c.note].filter(Boolean).join(' · '))+'</small><div class="row balance"><span class="muted">余额 / 面值</span><b>'+cash(c.balance)+' / '+cash(c.total)+'</b></div>'+track(c.balance,c.total)+'<div class="actions">'+(usable(c)?button('记消费','spend',c.id,'primary'):'')+button(openCard===c.id?'收起明细':'消费明细','history',c.id)+button('编辑','coupon',c.id)+'</div>'+(openCard===c.id?'<div class="inline-list">'+(spends.length?[...spends].sort((a,b)=>b.date.localeCompare(a.date)).map(s=>line(esc(s.date)+' '+esc(s.note||''),'−'+cash(s.amount))).join(''):empty('还没有消费。'))+'</div>':'')+'</article>';
  }).join('')+(list.length?'':empty(cardMode==='active'?'还没有可用的卡券。':'没有已用完或过期的卡券。'))+'</div>';
}
function projectView(){
  const all=projects(),p=all.find(x=>x.id===projectId);
  if(!p)return '<div class="row heading"><h2>我的专项</h2>'+button('新建专项','new-project','','primary')+'</div><div class="stack">'+all.map(x=>{
    const r=txs().filter(t=>t.projectId===x.id),o=paid(r,'expense'),i=paid(r,'income');
    return '<button type="button" class="panel project-entry" data-project="'+esc(x.id)+'"><span class="row"><strong>'+esc(x.name)+'</strong>'+(x.archived?badge('已归档'):'<small>›</small>')+'</span><span class="row"><small>'+r.length+' 笔</small><b>净投入 '+cash(o-i)+'</b></span></button>'
  }).join('')+(all.length?'':empty('建一个专项，把相关流水归在一起。'))+'</div>';
  const rows=txs().filter(t=>t.projectId===p.id),i=paid(rows,'income'),o=paid(rows,'expense');
  return '<div class="row heading">'+button('‹ 全部专项','project','')+button('专项设置','edit-project',p.id)+'</div><div class="panel tint"><h2>'+esc(p.name)+'</h2><small>净投入</small><p class="metric">'+cash(o-i)+'</p><div class="split section">'+KPI('专项收入',cash(i))+KPI('专项支出',cash(o))+'</div></div><div class="panel section"><h2>投入构成</h2>'+cats(rows).map(([c,n])=>line(esc(c),cash(n))+track(n,o)).join('')+(o?'':empty('还没有专项支出。'))+'</div><h2 class="heading">专项流水</h2>'+records(rows);
}
function render(){
  root.innerHTML=tabs([['cash','收支'],['subs','订阅'],['cards','卡券'],['projects','专项']],tab)
    +(message?'<div class="notice row"><span>'+esc(message)+'</span>'+(lastUndo?button('撤销','undo'):'')+'</div>':'')
    +({cash:cashView,subs:subscriptionView,cards:cardView,projects:projectView}[tab]())
    +addButton({cash:'记一笔',subs:'新增订阅',cards:'添加卡券',projects:projectId?'记专项流水':'新建专项'}[tab]);
}
function changed(msg){message=msg;render()}
async function save(key,prior,next,msg){
  if(prior)await db.change(v=>replaceRow(v,key,prior.id,next));
  else await db.append(key,next);
  lastUndo=async()=>db.change(v=>{
    if(prior&&next)replaceRow(v,key,prior.id,prior);
    else if(next)replaceRow(v,key,next.id,null);
    else (v[key]??=[]).push(prior);
  });
  changed(msg);
}
const expense=[['expense','支出'],['income','收入']];
const projectOptions=selected=>[['','不归入专项'],...projects().filter(p=>!p.archived||p.id===selected).map(p=>[p.id,p.name])];
function transaction(prior){
  const draft={type:'expense',date:day(),projectId:projectId||'',...prior};
  const persist=async values=>{const r=trimFields({...draft,...values,id:prior?.id||id(),amount:number(values.amount,true),counterparty:text(values.counterparty,40,true),category:text(values.category,20),note:text(values.note??draft.note,60),source:prior?.source||'manual'});await save('txs',prior,r,'流水已保存')};
  const core=()=>pair(select('type','收支类型',expense,draft.type),field('amount','金额（元）',draft.amount,'number','inputmode="decimal" min=".01" step=".01" required'))
    +field('counterparty','名称 / 对象',draft.counterparty??draft.category,'text','maxlength="40" required')
    +pair(field('category','分类',draft.category,'text','maxlength="20"'),field('date','发生日期',draft.date,'date','required'))
    +select('projectId','专项',projectOptions(draft.projectId),draft.projectId);
  function main(){
    sheet({title:prior?'编辑流水':'记一笔',body:core(),save:persist,remove:prior?()=>save('txs',prior,null,'已删除流水'):null,
      extra:prior?button('时间 / 备注','tx-detail'):'',
      bind:()=>{const b=$('#sheet-layer [data-tx-detail]');if(b)b.onclick=()=>{
        Object.assign(draft,Object.fromEntries(new FormData($('#sheet-form'))));
        sheet({title:'时间与备注',body:field('time','发生时间',draft.time,'time')+field('note','备注',draft.note,'text','maxlength="60"'),
          submit:'返回录入',save:async v=>{Object.assign(draft,v);main();return true},extra:button('取消','back'),bind:()=>$('#sheet-layer [data-back]').onclick=main});
      }}});
  }main();
}
function subscription(prior){
  const d=prior||{cycle:'monthly',status:'active'};
  const detail=pair(field('category','类别',d.category,'text','maxlength="20"'),field('note','备注',d.note,'text','maxlength="60"'));
  sheet({title:prior?'编辑订阅':'新增订阅',body:field('name','订阅名称',d.name,'text','maxlength="30" required')
    +pair(field('amount','每期金额（元）',d.amount,'number','inputmode="decimal" min=".01" step=".01" required'),select('cycle','扣费周期',Object.entries(cy),d.cycle))
    +pair(field('startDate','起始日期',d.startDate??(prior?'':day()),'date',prior?'':'required'),select('status','状态',[['active','启用'],['paused','暂停']],d.status))+detail,
    save:async v=>save('subs',prior,trimFields({...v,nextDate:v.startDate?'':d.nextDate,id:d.id||id(),name:text(v.name,30,true),amount:number(v.amount,true),category:text(v.category,20),note:text(v.note,60)}),'订阅已保存'),
    remove:prior?()=>save('subs',prior,null,'已删除订阅'):null});
}
function coupon(prior){
  const d=prior||{};
  sheet({title:prior?'编辑卡券':'添加卡券',body:field('name','卡券名称',d.name,'text','maxlength="30" required')
    +pair(field('total','面值（元）',d.total,'number','inputmode="decimal" min=".01" step=".01" required'),field('balance','余额（元）',d.balance,'number','inputmode="decimal" min="0" step=".01" required'))
    +pair(field('expireDate','有效期',d.expireDate,'date'),field('note','备注',d.note,'text','maxlength="60"')),
    save:async v=>{const total=number(v.total,true),balance=number(v.balance);if(balance>total)throw Error('余额不能超过面值');await save('cards',prior,trimFields({...v,id:d.id||id(),name:text(v.name,30,true),total,balance,spends:d.spends||[]}),'卡券已保存')},
    remove:prior?()=>save('cards',prior,null,'已删除卡券'):null});
}
function spend(c){
  sheet({title:'记消费 · '+c.name,body:pair(field('amount','消费金额（元）','','number','inputmode="decimal" min=".01" step=".01" required'),field('date','消费日期',day(),'date','required'))+field('note','备注','','text','maxlength="60"'),
    save:async v=>{const amount=number(v.amount,true);if(amount>c.balance)throw Error('消费金额超过当前余额');await save('cards',c,{...c,balance:Math.round((c.balance-amount)*100)/100,spends:[...(c.spends||[]),trimFields({...v,id:id(),amount,note:text(v.note,60)})]},'消费已记，余额已扣减')}});
}
function project(prior){
  sheet({title:prior?'专项设置':'新建专项',body:field('name','专项名称',prior?.name,'text','maxlength="30" required')
    +(prior?select('state','状态',[['active','使用中'],['archived','归档']],prior.archived?'archived':'active'):''),
    save:async v=>{const name=text(v.name,30,true);if(projects().some(p=>p.name===name&&p.id!==prior?.id))throw Error('已有同名专项');const r={id:prior?.id||id(),name,archived:v.state==='archived'};await save('projects',prior,r,'专项已保存');projectId=r.id;render()}});
}
root.addEventListener('click',async e=>{
  const d=e.target.closest('button')?.dataset;if(!d)return;
  if(d.undo!==undefined&&lastUndo){
    const undo=lastUndo;lastUndo=null;
    try{await undo();changed('已撤销')}catch(err){changed(err.message)}return;
  }
  if(d.tab){tab=d.tab;message='';lastUndo=null;}
  else if(d.add!==undefined){if(tab==='subs')return subscription();if(tab==='cards')return coupon();if(tab==='projects'&&!projectId)return project();return transaction()}
  else if(d.tx)return transaction(txs().find(t=>t.id===d.tx));
  else if(d.sub)return subscription(subs().find(t=>t.id===d.sub));
  else if(d.coupon)return coupon(cards().find(t=>t.id===d.coupon));
  else if(d.spend)return spend(cards().find(t=>t.id===d.spend));
  else if(d.history)openCard=openCard===d.history?'':d.history;
  else if(d.cardMode)cardMode=d.cardMode;
  else if(d.category){category=category===d.category?'':d.category;direction=category?'expense':''}
  else if(d.project!==undefined)projectId=d.project;
  else if(d.newProject!==undefined)return project();
  else if(d.editProject)return project(projects().find(p=>p.id===d.editProject));
  else return;
  render();
});
root.addEventListener('change',e=>{if(e.target.matches('[data-period]')){period=e.target.value;category=''}else if(e.target.name==='direction')direction=e.target.value;else if(e.target.name==='filter')category=e.target.value;else return;render()});
async function load(){const r=$('#reload');r.disabled=true;$('#status').textContent='正在读取…';try{await db.load();$('#status').textContent='';render()}catch(e){$('#status').textContent=e.message}finally{r.disabled=false}}
$('#reload').onclick=load;void load();
