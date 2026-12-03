import {$,esc,day,localDay,sum,fmt,track,line,badge,button,tabs,field,pair,empty,addButton,text,store,sheet} from './shared/app.js';
const db=store(),root=$('#app');
let view='today',selected=-1;
const statuses={good:['正常','good'],warn:['注意','warn'],alert:['异常','danger']};
const palette={accent:'var(--accent)',blue:'#8198b8',green:'#73978a',amber:'#bf9659',violet:'#a38aaf'};
const typeLabels={reminder:'提醒',update:'动态',note:'记录',trip:'行程',progress:'进度',breakdown:'构成'};
const time=(value,opts={hour:'2-digit',minute:'2-digit'})=>{
  const d=new Date(value);return value&&Number.isFinite(+d)?d.toLocaleString('zh-CN',opts):'';
};
const dateOf=x=>{const d=new Date(x);return x&&Number.isFinite(+d)?(/^\d{4}-\d{2}-\d{2}$/.test(x)?x:localDay(d)):''};
const fullDate=x=>time(x+'T12:00:00',{month:'long',day:'numeric',weekday:'long'});
const tint=(name,index=0)=>Object.hasOwn(palette,name)?palette[name]:Object.values(palette)[index%5];
const units=(n,u)=>fmt(n)+(u?' '+esc(u):'');
const digests=()=>db.rows('digests').map((d,i)=>({...d,i})).filter(d=>d.date&&d.headline).sort((a,b)=>b.date.localeCompare(a.date)||(b.updatedAt||'').localeCompare(a.updatedAt||'')||b.i-a.i);
function readingProgress(items){
  if(!Array.isArray(items))return '';
  return items.filter(x=>Number.isFinite(x.current)&&Number.isFinite(x.target)&&x.target>0).map((x,i)=>
    '<div class="progress-group" style="--chart:'+tint(x.tone,i)+'">'+line(esc(x.label),'<b>'+fmt(x.current)+' / '+units(x.target,x.unit)+'</b>')+track(x.current,x.target)+'</div>').join('');
}
function breakdown(c){
  if(!Array.isArray(c.segments))return '';
  const segments=c.segments.filter(x=>Number.isFinite(x.value)&&x.value>=0),total=sum(segments,x=>x.value);
  if(!segments.length)return '';
  return '<p class="metric">'+units(total,c.metric_unit)+'</p>'+(total>0?'<div class="segmented" aria-hidden="true">'+segments.map((x,i)=>'<div style="--chart:'+tint(x.tone,i)+';width:'+x.value/total*100+'%"></div>').join('')+'</div>':'')+
    '<div class="legend">'+segments.map((x,i)=>'<small style="--chart:'+tint(x.tone,i)+'"><i></i>'+esc(x.label)+' '+units(x.value,c.metric_unit)+'</small>').join('')+'</div>';
}
function journey(x){
  if(!x?.from||!x?.to||!time(x.departAt))return '';
  const dep=time(x.departAt,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
  const arr=time(x.arriveAt,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
  return '<div class="trip-line"><b>'+esc(x.from)+' → '+esc(x.to)+'</b><small>'+esc(x.number||(x.mode==='flight'?'飞机':'火车'))+'</small></div><p class="muted">'+esc(dep)+' 出发'+(arr?' · '+esc(arr)+' 到达':'')+'</p>';
}
function entry(c){
  const k=c.category||typeLabels[c.type]||'动态',state=statuses[c.status],details=Array.isArray(c.detail)?c.detail:[];
  let visual='';
  if(c.type==='progress')visual=readingProgress(c.progress);
  else if(c.type==='breakdown')visual=breakdown(c);
  else if(c.type==='trip')visual=journey(c.trip);
  else if(Number.isFinite(c.metric))visual='<p class="metric">'+units(c.metric,c.metric_unit)+'</p>';
  const label='<small>'+esc(c.app_source?'来源：'+c.app_source:'')+'</small>';
  return '<article class="card"><div class="row"><span class="card-label"><i class="dot" aria-hidden="true"></i>'+esc(k)+'</span><small>'+esc(time(c.time))+(state?' · '+badge(...state):'')+'</small></div>'
    +'<h3 class="dyn-title">'+esc(c.title)+'</h3>'+visual+(c.note?'<p class="dynamic-note">'+esc(c.note)+'</p>':'')
    +(details.length?'<details class="card-footer"><summary>'+label+'<small class="fold">⌄</small></summary><ul class="lines">'+details.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></details>':(c.app_source?'<div class="card-footer">'+label+'</div>':''))
    +'</article>';
}
function summary(d){
  return '<article class="panel tint digest"><div class="row"><span class="digest-label"><i class="spark">✦</i>伙伴简报</span><small>'+esc(time(d?.updatedAt))+'</small></div>'
    +(d?'<h2>'+esc(d.headline)+'</h2>'+((d.points?.length||d.todos?.length)?'<ul class="lines">'+[...(d.points||[]),...(d.todos||[]).map(x=>(x.done?'✓ ':'')+x.text)].map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':''):'<p class="muted">还没有简报，可以请伙伴整理近况。</p>')+'</article>';
}
function daily(d=null){
  const date=d?.date||day(),edition=d||digests().find(x=>x.date===date);
  const cards=db.rows('cards').filter(c=>c.title&&(edition?.editionId&&c.editionId===edition.editionId||(!c.editionId&&!d&&dateOf(c.time||c.at||c.date)===date)||(!edition?.editionId&&d&&!c.editionId&&dateOf(c.time||c.at||c.date)===date)))
    .map(c=>({...c,time:c.time||c.at||c.date,note:c.note||c.body,app_source:c.app_source||c.source}));
  if(!d)for(const m of db.rows('metrics').filter(x=>x.date===date&&x.key&&Number.isFinite(x.value))){
    if(cards.some(c=>c.type==='metric'&&c.title===(m.label||m.key)))continue;
    cards.push({type:'metric',status:'info',title:m.label||m.key,metric:m.value,metric_unit:m.unit});
  }
  return '<p class="muted date-caption">'+esc(date.slice(0,4))+'</p><h2 class="day-title">'+esc(fullDate(date))+'</h2>'+summary(edition)
    +'<div class="row heading"><h2>值得关注</h2><small>'+cards.length+' 条动态</small></div><section class="feed">'+(cards.length?cards.sort((a,b)=>(b.time||'').localeCompare(a.time||'')).map(entry).join(''):empty('这天还没有动态。'))+'</section>';
}
function history(){
  const all=digests();
  if(selected>=0&&all.some(x=>x.i===selected))return button('‹ 返回历史','history','back')+'<div class="section">'+daily(all.find(x=>x.i===selected))+'</div>';
  return '<div class="stack">'+all.map(d=>'<button type="button" class="card history-entry" data-history="'+d.i+'"><small>'+esc(d.date+' '+time(d.updatedAt))+'</small><strong>'+esc(d.headline)+'</strong></button>').join('')+(all.length?'':empty('还没有历史简报。'))+'</div>';
}
function following(){
  const rows=db.rows('follows');
  return '<div class="row heading"><h2>我的关注</h2><small>'+rows.length+' 项</small></div><p class="muted">由你维护关注对象，伙伴负责整理动态。</p><div class="stack section">'+rows.map((f,i)=>'<button class="row record" type="button" data-follow="'+i+'"><span class="grow"><strong>'+esc(f.title)+'</strong><small>'+esc(f.category)+'</small></span><small>编辑 ›</small></button>').join('')+(rows.length?'':empty('还没有关注。点右下角的加号添加。'))+'</div>'+addButton('新增关注');
}
function render(){root.innerHTML=tabs([['today','今日'],['history','历史'],['follow','关注']],view)+({today:daily,history,follow:following}[view]())}
function edit(index=-1){
  const f=db.rows('follows')[index];
  const remove=async()=>{await db.change(v=>{v.follows.splice(index,1)});render()};
  sheet({title:f?'编辑关注':'添加关注',body:field('title','关注对象',f?.title,'text','maxlength="80" required')+field('category','类别',f?.category,'text','maxlength="24" required'),
    submit:f?'保存':'添加关注',extra:f?button('取消关注','unfollow','','danger'):'',
    bind:()=>{const b=$('#sheet-layer [data-unfollow]');if(b)b.onclick=()=>sheet({title:'取消关注？',body:'<p class="muted">'+esc(f.title)+'</p>',submit:'取消关注',save:remove});},
    save:async v=>{
      const item={...f,title:text(v.title,80,true),category:text(v.category,24,true)};
      if(db.rows('follows').some((x,i)=>i!==index&&x.title===item.title&&x.category===item.category))throw Error('该类别已有这项关注');
      if(f)await db.change(v=>{v.follows[index]=item});else await db.append('follows',item);
      render();
    }});
}
root.onclick=e=>{
  const d=e.target.closest('button')?.dataset;if(!d)return;
  if(d.tab){view=d.tab;selected=-1;}
  else if(d.history!==undefined)selected=d.history==='back'?-1:Number(d.history);
  else if(d.add!==undefined)return edit();
  else if(d.follow!==undefined)return edit(Number(d.follow));
  else return;render();
};
async function load(){const r=$('#reload');r.disabled=true;$('#status').textContent='正在读取…';try{await db.load();$('#status').textContent='';render()}catch(e){$('#status').textContent=e.message}finally{r.disabled=false}}
$('#reload').onclick=load;void load();
