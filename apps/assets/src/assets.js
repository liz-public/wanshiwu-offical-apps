import {app} from './lingxi-sdk.js';
import {$,esc,id,day,delta,cash,groupBy,colors,button,tabs,field,select,pair,empty,addButton,text,sheet,trimFields,number} from './shared/app.js';
import {page,pastDate,shift,toggle,validDay} from './shared/health.js';

const states=[['in_use','在用'],['idle','闲置'],['repair','维修中'],['retired','已处置']];
const dimensions=[['group','按类别'],['status','按状态'],['location','按位置'],['topic','按专题']];
const measures=[['price','购置投入'],['net','净投入'],['count','物品数量']];
const dirs=[['recent','购入时间'],['price','购置金额'],['life','服役时长']];
let tab='held',category='',topic='',status='',q='',sort='recent',dim='group',measure='price',axis='year',drill=null,active=null;
const ui=page(render),items=()=>ui.db.rows('items'),indexed=()=>items().map((item,i)=>({item,i})),disposed=a=>a.status==='retired';
const label=a=>disposed(a)?({sold:'已出售',scrapped:'已报废'}[a.disposition]??'已处置'):states.find(x=>x[0]===a.status)?.[1]??'未知';
const end=a=>disposed(a)?a.retiredAt:day();
const duration=a=>{if(!validDay(a.purchasedAt)||!validDay(end(a)))return null;const d=delta(end(a),a.purchasedAt);return d>=0?d:null};
function life(a){
  const d=duration(a);if(d===null)return '未记录时长';
  const stop=end(a),start=a.purchasedAt;
  const months=Math.max(0,(+stop.slice(0,4)-+start.slice(0,4))*12+(+stop.slice(5,7)-+start.slice(5,7))-(+stop.slice(8)<+start.slice(8)?1:0));
  const y=Math.floor(months/12),m=months%12;
  return y?y+' 年'+(m?' '+m+' 个月':''):m?m+' 个月':d+' 天';
}
const price=a=>typeof a.price==='number'?a.price:null;
const net=a=>price(a)===null?null:a.price-(a.disposalAmount??0);
const plural=(key)=>[...new Set(items().map(a=>a[key]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
const chip=(text,key,value,on)=>button(text,key,value).replace('type="button"','type="button" aria-pressed="'+on+'"');
const money=n=>n===null?'—':cash(n);
const statusBadge=a=>'<span class="asset-tag '+(a.status==='repair'?'attention':'')+'">'+esc(label(a))+'</span>';
const addSign='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8l8-4 8 4v10l-8 4-8-4ZM4 8l8 4 8-4m-8 4v10M8 6l8 4v4" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/></svg>';
function thumb(a,large=false){
  const src=a.photo?.assetId?app.media.url(a.photo):null;
  return '<div class="asset-thumb'+(large?' large':'')+'">'+addSign+(src?'<img alt="" loading="lazy" src="'+esc(src)+'">':'')+'</div>';
}
function warranty(a){
  const left=delta(a.warrantyUntil);
  return left===null?'未记录保修':left<0?'已过保 · '+a.warrantyUntil:left===0?'今天到期':'保修剩 '+left+' 天 · '+a.warrantyUntil;
}
function charge(a){
  if(!Number.isInteger(a.chargeCycleDays)||a.chargeCycleDays<1)return null;
  const left=validDay(a.lastChargedAt)?delta(shift(a.lastChargedAt,a.chargeCycleDays)):null;
  return {left,text:'每 '+a.chargeCycleDays+' 天 · '+(left===null?'尚无充电记录':left===0?'今天该充电':left<0?'已超 '+(-left)+' 天':left+' 天后该充电')};
}
function record({item:a,i}){
  return '<button type="button" class="asset-record row" data-item="'+i+'">'+thumb(a)+'<div class="grow"><strong>'+esc(a.name)+'</strong><div class="meta">'+esc([a.model,a.location||a.group].filter(Boolean).join(' · '))+'</div><div class="meta">'+statusBadge(a)+' <small>'+life(a)+'</small></div></div><div class="right"><b>'+money(price(a))+'</b><small>'+esc(a.purchasedAt?.slice(0,7))+'</small></div><small>›</small></button>';
}
function art(rows){
  const groups=[...groupBy(rows,({item:a})=>a.group||'未分类')],total=groups.reduce((v,[,rs])=>v+rs.reduce((n,{item:a})=>n+(price(a)??0),0),0);
  if(total<=0)return '';
  return '<div class="splitbar" aria-hidden="true">'+groups.map(([,rs],i)=>'<i style="flex:'+rs.reduce((n,{item:a})=>n+(price(a)??0),0)+';background:'+colors[i%colors.length]+'"></i>').join('')+'</div>';
}
const sorted=(a,by)=>a.slice().sort((x,y)=>by==='life'?(duration(y.item)??-1)-(duration(x.item)??-1):by==='price'?(price(y.item)??-1)-(price(x.item)??-1):String(y.item.purchasedAt??'').localeCompare(String(x.item.purchasedAt??'')));
function showList(pool){
  const val=tab==='held'?price:net,known=pool.filter(({item:a})=>val(a)!==null),total=known.reduce((s,{item:a})=>s+val(a),0);
  const options=(key,title,v)=>select(key,title,[['','全部'],...plural(key).map(x=>[x,x])],v);
  const attention=tab==='held'?pool.filter(({item:a})=>{const c=charge(a),w=delta(a.warrantyUntil);return c?.left!=null&&c.left<=7||w!==null&&w>=0&&w<=30}):[];
  return '<section class="panel asset-hero"><small>'+(tab==='held'?'当前持有 · 购置成本':'已处置 · 累计净投入')+'</small><div class="row"><p class="metric">'+money(known.length?total:null)+'</p><b>'+pool.length+' 件</b></div>'+art(pool)+(pool.length>known.length?'<small>'+ (pool.length-known.length)+' 件未填购置金额</small>':'')+'</section>'+
    (attention.length?'<div class="panel attention-card"><b>近期维护</b><div class="stack">'+attention.slice(0,4).map(({item:a,i})=>button(a.name+' · '+(charge(a)?.left!=null&&charge(a).left<=7?charge(a).text:warranty(a)),'item',i)).join('')+'</div></div>':'')+
    '<input id="search" type="search" aria-label="查找资产" placeholder="查找物品、型号或存放位置" value="'+esc(q)+'"><div class="filter-grid">'+options('group','类别',category)+options('topic','专题',topic)+select('status','状态',[['','全部'],...states.filter(x=>(x[0]==='retired')===(tab==='history')),...(tab==='history'?[['sold','已出售'],['scrapped','已报废']]:[])],status)+select('sort','排序',dirs,sort)+'</div><div id="results"></div>';
}
function filterPool(pool){return sorted(pool.filter(({item:a})=>(!category||a.group===category)&&(!topic||a.topic===topic)&&(!status||[a.status,a.disposition].includes(status))&&[a.name,a.model,a.location,a.note].join(' ').toLowerCase().includes(q.trim().toLowerCase())),sort)}
function showResults(pool){const shown=filterPool(pool);$('#results').innerHTML='<div class="row heading"><h3>物品</h3><small>'+shown.length+' 件</small></div><div class="asset-list">'+(shown.map(record).join('')||empty(pool.length?'没有符合条件的物品':'还没有记录，点右下角添加。'))+'</div>';fixPhotos()}
function analyse(){
  const rows=indexed();
  const grouped=[...groupBy(rows,({item:a})=>dim==='status'?label(a):a[dim]||'未记录')].map(([n,rs])=>{
    const cost=measure==='price'?price:net,known=rs.filter(x=>cost(x.item)!==null);
    return {n,rs,v:measure==='count'?rs.length:known.length?known.reduce((s,{item:a})=>s+cost(a),0):null}
  }).sort((a,b)=>(b.v??-Infinity)-(a.v??-Infinity));
  const val=n=>measure==='count'?n+' 件':money(n),max=Math.max(1,...grouped.map(g=>Math.abs(g.v??0)));
  const a=rows.filter(({item})=>(!category||item.group===category)&&validDay(item.purchasedAt)&&duration(item)!==null);
  const count=a.length,start=count?Math.min(...a.map(({item})=>Date.parse(item.purchasedAt))):Date.parse(day()),endAt=Math.max(Date.parse(day()),...a.map(({item})=>Date.parse(end(item)))),span=Math.max(864e5,endAt-start);
  const maxDays=Math.max(1,...a.map(({item})=>duration(item)));
  const firstYear=new Date(start).getUTCFullYear(),lastYear=new Date(endAt).getUTCFullYear(),yearStep=Math.max(1,Math.ceil((lastYear-firstYear)/4));
  const labels=Array.from({length:Math.floor((lastYear-firstYear)/yearStep)+1},(_,i)=>firstYear+i*yearStep)
    .map(y=>[y,Math.max(0,Math.min(100,100*(Date.UTC(y,0,1)-start)/span))]);
  const scale=axis==='year'?'<div class="scale years">'+labels.map(([y,p])=>'<small style="--tick:'+p+'%">'+y+'</small>').join('')+'</div>':'<div class="row scale"><small>0 天</small><small>'+maxDays+' 天</small></div>';
  const series=axis==='length'?sorted(a,'life'):a.slice().sort((x,y)=>x.item.purchasedAt.localeCompare(y.item.purchasedAt));
  return '<section class="panel stack asset-analysis"><h2>资产分布</h2><div class="analysis-controls"><nav class="chiprow" aria-label="统计指标">'+measures.map(([v,n])=>chip(n,'measure',v,v===measure)).join('')+'</nav>'+select('dimension','分组',dimensions,dim)+'</div>'+
    (grouped.length?grouped.map(({n,rs,v},i)=>'<div><button type="button" class="asset-bar row" data-drill="'+esc(n)+'" aria-expanded="'+(n===drill)+'"><span>'+esc(n)+'</span><b>'+val(v)+' ›</b></button><div class="splitbar"><i style="width:'+100*Math.abs(v??0)/max+'%;background:'+colors[i%colors.length]+'"></i></div>'+(drill===n?rs.map(record).join(''):'')+'</div>').join(''):empty('添加资产后，这里会显示分布。'))+'</section>'+
    '<section class="panel stack life asset-analysis"><h2>服役周期</h2><div class="analysis-controls"><nav class="chiprow" aria-label="服役图表">'+chip('年份','axis','year',axis==='year')+chip('时长','axis','length',axis==='length')+'</nav>'+select('life-group','类别',[['','全部'],...plural('group').map(x=>[x,x])],category)+'</div>'+
    (count?scale+series.map(({item:x,i})=>{
      const startP=axis==='year'?100*(Date.parse(x.purchasedAt)-start)/span:0;
      const width=axis==='year'?100*864e5*duration(x)/span:100*duration(x)/maxDays;
      return '<button type="button" class="life-row" data-item="'+i+'"><div class="row"><b>'+esc(x.name)+'</b><small>'+life(x)+'</small></div><div class="life-bar"><i data-life="'+i+'" class="'+(disposed(x)?'retired':'')+'" style="--start:'+startP+'%;--length:'+width+'%"></i></div></button>';
    }).join('')+'<small>实色：持有中 · 灰色：已处置 · 未知日期不绘制</small>':empty('没有可计算服役时长的物品。'))+'</section>';
}
function detail(a){
  const c=charge(a),ret=disposed(a);
  return '<div class="row">'+button('‹ 返回','back','','quiet')+button('编辑物品','edit')+'</div><div class="asset-detail">'+thumb(a,true)+'<div><h2>'+esc(a.name)+'</h2><small>'+esc([a.model,a.group,a.topic].filter(Boolean).join(' · '))+'</small><div>'+statusBadge(a)+'</div></div></div>'+
    '<div class="split"><div class="panel"><small>购置金额</small><p class="metric medium">'+money(price(a))+'</p><small>'+esc(a.purchasedAt||'日期未记录')+'</small></div><div class="panel"><small>'+(ret?'曾服役':'已持有')+'</small><p class="metric medium">'+life(a)+'</p><small>'+esc(ret?a.retiredAt||'退役日未记录':'至今')+'</small></div></div>'+
    '<section class="panel details"><div class="row"><div><small>存放位置</small><p><strong>'+esc(a.location||'尚未记录')+'</strong></p></div>'+button('修改位置','quick','location','quiet')+'</div><div class="row"><div><small>保修信息</small><p>'+esc(warranty(a))+'</p></div>'+button('修改保修','quick','warranty','quiet')+'</div>'+
    (!ret?'<div class="row"><div><small>定期充电</small><p>'+esc(c?.text||'未设置')+'</p></div>'+button('设置充电','quick','charge','quiet')+'</div>'+(c?'<div class="row"><small>上次 '+esc(a.lastChargedAt||'未记录')+'</small>'+button('今天已充电','charged','','primary')+'</div>':''):'')+'</section>'+
    '<section class="panel stack"><div class="row"><h3>生命周期</h3>'+button('变更状态','quick','status','quiet')+'</div><div class="path"><p>购入 <small>'+esc(a.purchasedAt||'日期未记录')+'</small></p><p>'+esc(label(a))+' <small>'+esc(ret?a.retiredAt||'日期未记录':'当前状态')+'</small></p></div>'+
    (ret?'<div class="row"><small>回收 '+money(a.disposalAmount??null)+'</small><b>净投入 '+money(net(a))+'</b></div>':(a.estimatedValue==null?'':'<div class="row"><small>记录的估算现值</small><b>'+money(a.estimatedValue)+'</b></div>'))+'</section>'+(a.note?'<section class="panel"><h3>备注</h3><p class="note">'+esc(a.note)+'</p></section>':'');
}
function fixPhotos(){document.querySelectorAll('.asset-thumb img').forEach(img=>{img.onerror=()=>img.remove();if(img.complete&&!img.naturalWidth)img.remove()})}
function render(){
  const selected=active?.item,pool=indexed().filter(({item:a})=>disposed(a)===(tab==='history'));
  $('#app').innerHTML=ui.feedback()+(selected?'<div class="stack section">'+detail(selected)+'</div>':tabs([['held','持有'],['history','历史'],['analysis','分析']],tab)+'<div class="stack">'+(tab==='analysis'?analyse():showList(pool))+'</div>'+addButton('添加物品'));
  if(!selected&&tab!=='analysis'){$('#search').oninput=e=>{q=e.target.value;showResults(pool)};showResults(pool)}
  for(const [key,fn] of Object.entries({group:v=>category=v,topic:v=>topic=v,status:v=>status=v,sort:v=>sort=v,dimension:v=>{dim=v;drill=null},'life-group':v=>category=v})){
    const field=$('#app [name="'+key+'"]');if(field)field.onchange=e=>{fn(e.target.value);render()}
  }
  fixPhotos();
}
async function write(ref,next,message){
  if(!ref){await ui.db.append('items',next);tab=disposed(next)?'history':'held';category=topic=status=q='';ui.update(message);return}
  await ui.db.change(v=>{
    if(JSON.stringify(v.items?.[ref.i])!==JSON.stringify(ref.item))throw Error('物品已变化，请刷新后重试');
    if(next)v.items[ref.i]=next;else v.items.splice(ref.i,1);
  });
  active=next?{item:next,i:ref.i}:null;
  ui.update(message,!next?async()=>{await ui.db.change(v=>(v.items??=[]).splice(ref.i,0,ref.item));active=null}:null);
}
function optDate(d,onlyPast=false){if(!d)return '';if(onlyPast)return pastDate(d);if(!validDay(d))throw Error('日期无效');return d}
const optCost=d=>d===''||d==null?undefined:number(d);
const listID=(key,attr)=>'<datalist id="'+attr+'">'+plural(key).map(x=>'<option value="'+esc(x)+'"></option>').join('')+'</datalist>';
function edit(ref){
  let draft={id:id(),status:'in_use',group:category,topic,...ref?.item};
  if(!draft.id)draft.id=id();
  const apply=d=>{draft={...draft,...d};return draft};
  const f=(key,label,type='text',attrs='')=>field(key,label,draft[key],type,attrs);
  const capture=()=>Object.fromEntries(new FormData($('#sheet-form')));
  function main(){
    sheet({title:ref?'编辑物品':'添加物品',
      body:f('name','物品名称','text','required maxlength="60"')+pair(f('group','类别','text','list="asset-groups" maxlength="20"'),f('model','型号 / 规格','text','maxlength="70"'))+listID('group','asset-groups')+pair(f('price','购置金额（元）','number','min="0" step="0.01"'),f('purchasedAt','购入日期','date','max="'+day()+'"'))+
        '<div class="sheet-links">'+button('资料与照片','more')+button('状态与维护','maintenance')+'</div>',
      bind:()=>{for(const [k,act] of [['more',more],['maintenance',maintenance]])$('#sheet-form [data-'+k+']').onclick=()=>{apply(capture());act()}},
      remove:ref?()=>write(ref,null,'已删除物品'):undefined,
      save:async d=>{apply(d);const next=clean(draft);await write(ref,next,'物品已保存')}
    });
  }
  function more(){
    sheet({title:'资料与照片',body:pair(f('location','存放位置','text','maxlength="40"'),f('topic','专题','text','list="asset-topics" maxlength="24"'))+listID('topic','asset-topics')+
      f('note','备注','text','maxlength="300"')+'<div class="row photo-edit"><div data-image></div>'+button('选择照片','pick')+button('移除照片','unpick')+'</div><p data-pick-status class="muted" role="status"></p>',submit:'返回资料',
      bind:()=>{
        const p=$('#sheet-form [data-pick]'),u=$('#sheet-form [data-unpick]'),s=$('#sheet-form [data-pick-status]'),img=$('#sheet-form [data-image]'),save=$('#sheet-form [type=submit]');
        const paint=()=>{img.innerHTML=thumb(draft);u.hidden=!draft.photo;p.textContent=draft.photo?'更换照片':'选择照片';fixPhotos()};
        u.onclick=()=>{delete draft.photo;paint()};p.onclick=async()=>{
          p.disabled=u.disabled=save.disabled=true;s.textContent='正在选择照片…';
          try{const image=await app.media.pickImage();if(image?.assetId){draft.photo={assetId:image.assetId};if(p.isConnected)paint()}s.textContent=''}
          catch{s.textContent='照片未能保存，请重试'}
          finally{p.disabled=u.disabled=save.disabled=false}
        };paint();
      },save:d=>{apply(d);main();return true}});
  }
  function maintenance(){
    sheet({title:'状态与维护',body:select('status','使用状态',states,draft.status)+'<div class="sheet-links">'+button('保修与费用','expenses')+button('定期充电','charge-settings')+'</div><div data-disposal>'+pair(select('disposition','处置方式',[['','未记录'],['sold','出售'],['scrapped','报废']],draft.disposition??''),f('retiredAt','处置日期','date','max="'+day()+'"'))+f('disposalAmount','回收金额','number','min="0" step="0.01"')+'</div>',submit:'返回资料',
      bind:()=>{
        const status=$('#sheet-form [name=status]');const visible=()=>$('#sheet-form [data-disposal]').hidden=status.value!=='retired';status.onchange=visible;visible();
        $('#sheet-form [data-expenses]').onclick=()=>{apply(capture());expenses()};
        $('#sheet-form [data-charge-settings]').onclick=()=>{apply(capture());charging()};
      },save:d=>{apply(d);main();return true}});
  }
  function expenses(){sheet({title:'保修与费用',body:pair(f('warrantyUntil','保修到期','date'),f('estimatedValue','估算现值（元）','number','min="0" step="0.01"')),submit:'返回维护',save:d=>{apply(d);maintenance();return true}})}
  function charging(){
    sheet({title:'定期充电',body:toggle('charge','记录充电周期',Number(draft.chargeCycleDays)>0)+'<div data-fields>'+pair(f('chargeCycleDays','周期（天）','number','min="1" max="3650" step="1"'),f('lastChargedAt','上次充电','date','max="'+day()+'"'))+'</div><small>仅记录和计算到期日期，不发送通知。</small>',submit:'返回维护',
      bind:()=>{const on=$('#sheet-form [name=charge]'),cycle=$('#sheet-form [name=chargeCycleDays]');const show=()=>{$('#sheet-form [data-fields]').hidden=!on.checked;cycle.required=on.checked};on.onchange=show;show()},
      save:d=>{if(d.charge)apply(d);else{delete draft.chargeCycleDays;delete draft.lastChargedAt}delete draft.charge;maintenance();return true}});
  }
  main();
}
function clean(d){
  const chargeDays=Number(d.chargeCycleDays);
  if(d.chargeCycleDays&&(!Number.isInteger(chargeDays)||chargeDays<1||chargeDays>3650))throw Error('请填写 1–3650 天的充电周期');
  const p=optDate(d.purchasedAt,true),r=d.status==='retired'?optDate(d.retiredAt,true):'';
  if(p&&r&&r<p)throw Error('处置日期不能早于购入日期');
  return trimFields({id:d.id,name:text(d.name,60,true),group:text(d.group,20),model:text(d.model,70),topic:text(d.topic,24),location:text(d.location,40),note:text(d.note,300),status:d.status,
    price:optCost(d.price),estimatedValue:optCost(d.estimatedValue),purchasedAt:p,warrantyUntil:optDate(d.warrantyUntil),retiredAt:r,disposition:d.status==='retired'?d.disposition:undefined,disposalAmount:d.status==='retired'?optCost(d.disposalAmount):undefined,
    chargeCycleDays:d.chargeCycleDays?chargeDays:undefined,lastChargedAt:d.chargeCycleDays?optDate(d.lastChargedAt,true):undefined,photo:d.photo});
}
function quick(key,ref){
  const a=ref.item;
  if(key==='status'){
    sheet({title:'变更状态',body:select('status','使用状态',states,a.status)+'<div data-disposal>'+pair(select('disposition','处置方式',[['','未记录'],['sold','出售'],['scrapped','报废']],a.disposition??''),field('retiredAt','处置日期',a.retiredAt,'date','max="'+day()+'"'))+field('disposalAmount','回收金额',a.disposalAmount,'number','min="0" step=".01"')+'</div>',
      bind:()=>{const s=$('#sheet-form [name=status]');const sync=()=>$('#sheet-form [data-disposal]').hidden=s.value!=='retired';s.onchange=sync;sync()},
      save:d=>write(ref,clean({...a,...d}),'已更新状态')});
  }else if(key==='charge'){
    sheet({title:'定期充电',body:toggle('charge','记录充电周期',!!a.chargeCycleDays)+pair(field('chargeCycleDays','周期（天）',a.chargeCycleDays,'number','min="1" max="3650" step="1"'),field('lastChargedAt','上次充电',a.lastChargedAt,'date','max="'+day()+'"'))+'<small>仅记录和计算到期日期，不发送通知。</small>',
      bind:()=>{const on=$('#sheet-form [name=charge]'),n=$('#sheet-form [name=chargeCycleDays]'),t=$('#sheet-form [name=lastChargedAt]');const sync=()=>{n.disabled=t.disabled=!on.checked;n.required=on.checked;n.parentElement.hidden=t.parentElement.hidden=!on.checked};on.onchange=sync;sync()},
      save:d=>write(ref,clean({...a,chargeCycleDays:d.charge?d.chargeCycleDays:undefined,lastChargedAt:d.charge?d.lastChargedAt:undefined}),'已更新充电设置')});
  }else{
    const loc=key==='location',k=loc?'location':'warrantyUntil',label=loc?'存放位置':'保修到期';
    sheet({title:label,body:field(k,label,a[k],loc?'text':'date',loc?'maxlength="40"':''),save:d=>write(ref,clean({...a,...d}),'已更新'+label)});
  }
}
$('#app').onclick=e=>{
  const d=e.target.closest('button')?.dataset;if(!d)return;
  if(d.tab){tab=d.tab;category=topic=status=q='';drill=null;render()}else if(d.item!==undefined){active=indexed()[+d.item];render();window.scrollTo(0,0)}
  else if('back'in d){active=null;render()}else if('add'in d)edit(null);else if('edit'in d)edit(active);else if(d.quick)quick(d.quick,active);
  else if('charged'in d){const ref=active;e.target.closest('button').disabled=true;void write(ref,{...ref.item,lastChargedAt:day()},'已记下今天充电').catch(e=>ui.update(e.message))}
  else if(d.axis){axis=d.axis;render()}else if(d.measure){measure=d.measure;drill=null;render()}
  else if(d.drill){drill=drill===d.drill?null:d.drill;render()}else if('undo'in d)void ui.reverse();
};
$('#reload').onclick=()=>{active=null;void ui.load()};void ui.load();
