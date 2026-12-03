import {$,esc,button,tabs,field,select,pair,empty,addButton,text,sheet,trimFields} from './shared/app.js';
import {page} from './shared/health.js';

const types=[['book','书籍','▤'],['movie','电影','▣'],['series','剧集','▧'],['game','游戏','◇'],['video','视频','▷']];
const stages=[['want','想体验'],['doing','进行中'],['done','已完成']];
const labels={book:['想读','在读','已读'],game:['想玩','在玩','已玩'],movie:['想看','在看','已看']};
const options=t=>stages.map(([v,n],i)=>[v,(labels[t]??(t==='all'?null:labels.movie))?.[i]??n]);
const kind=t=>types.find(k=>k[0]===t)?.[1]??'其他';
const stage=c=>options(c.type).find(([v])=>v===(c.status||'want'))?.[1]??'';
const https=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}};
let type='all',status='all',search='',view='grid',active=null,ready=false;
const ui=page(render),rows=()=>ui.db.rows('items');
function cover(c){
  const symbol=types.find(k=>k[0]===c.type)?.[2]??'◇',src=https(c.cover);
  return '<div class="cover" data-kind="'+esc(c.type)+'"><div class="cover-meta"><span>'+symbol+'</span><span>'+esc(c.year)+'</span></div><div class="cover-orbit"></div><b>'+esc(c.title)+'</b>'+(src?'<img src="'+esc(src)+'" alt="" referrerpolicy="no-referrer" loading="lazy">':'')+'</div>';
}
function card(c,i){
  return '<button type="button" class="entry '+view+'" data-item="'+i+'">'+cover(c)+'<div class="entry-copy"><strong>'+esc(c.title)+'</strong><small>'+esc(c.creator||kind(c.type))+'</small><div class="entry-meta"><small class="stage" data-stage="'+esc(c.status||'want')+'">'+esc(stage(c))+'</small>'+(c.rating?'<small class="rating">★ '+c.rating.toFixed(1)+'</small>':'')+'</div></div></button>';
}
function render(){
  if(!ready)return;
  const c=active?.row;
  if(c){
    $('#app').innerHTML='<div class="section stack">'+button('‹ 返回收藏','back','','quiet')+ui.feedback()+'<div class="detail-hero">'+cover(c)+'<div class="stack"><h2>'+esc(c.title)+'</h2><small>'+[c.creator,c.year,kind(c.type)].filter(Boolean).map(esc).join(' · ')+'</small>'+select('status','进度',options(c.type),c.status||'want')+button('编辑资料','edit')+'</div></div><section class="panel stack"><div class="row"><h3>我的评分</h3><small>'+(c.rating?c.rating.toFixed(1)+' / 5':'尚未评分')+'</small></div><div class="stars">'+[1,2,3,4,5].map(n=>'<button type="button" data-star="'+n+'" aria-label="'+n+' 星" aria-pressed="'+(n<=c.rating)+'">'+(n<=c.rating?'★':'☆')+'</button>').join('')+'</div></section><section class="panel stack"><div class="row"><h3>感想与笔记</h3>'+button(c.note?'修改':'写一点','note','','quiet')+'</div><p class="impression">'+(esc(c.note)||'<small>还没有留下感想。</small>')+'</p></section>'+(c.link?'<section class="panel stack"><h3>作品链接</h3><small class="impression">'+esc(c.link)+'</small></section>':'')+button('移除收藏','remove-item','','danger quiet')+'</div>';
    $('#app [name=status]').onchange=e=>quick({status:e.target.value});
  }else{
    $('#app').innerHTML=ui.feedback()+'<section class="panel tint section shelf"><small>我的私人收藏</small><p class="metric">'+rows().length+' <small>件喜欢的事物</small></p><div class="kinds">'+types.map(([v,n,s])=>'<button type="button" data-type="'+v+'" aria-pressed="'+(type===v)+'"><span aria-hidden="true">'+s+'</span><b>'+rows().filter(c=>c.type===v).length+'</b><small>'+n+'</small></button>').join('')+'</div></section>'+tabs([['all','全部'],...options(type)],status,'status')+'<div class="row search"><input type="search" aria-label="搜索标题、作者" placeholder="搜索标题、作者" value="'+esc(search)+'">'+button(view==='grid'?'☰':'▦','view').replace('data-view','aria-label="'+(view==='grid'?'切换到列表':'切换到封面')+'" data-view')+'</div><div class="row heading"><h3>'+(type==='all'?'全部收藏':kind(type))+'</h3><small id="count"></small></div><div id="entries"></div>'+addButton('添加收藏');
    $('.search input').oninput=e=>{search=e.target.value;list()};list();
  }
  document.querySelectorAll('.cover img').forEach(img=>{img.onerror=()=>img.remove();if(img.complete&&!img.naturalWidth)img.remove()});
}
function list(){
  const q=search.trim().toLowerCase(),a=rows().map((c,i)=>({c,i})).filter(({c})=>(type==='all'||c.type===type)&&(status==='all'||(c.status||'want')===status)&&[c.title,c.creator].join(' ').toLowerCase().includes(q));
  $('#count').textContent=a.length+' 件';
  $('#entries').className='entries '+view;
  $('#entries').innerHTML=a.map(({c,i})=>card(c,i)).join('')||empty(q||type!=='all'||status!=='all'?'没有符合条件的收藏':'还没有收藏，点右下角添加。');
  document.querySelectorAll('#entries img').forEach(img=>{img.onerror=()=>img.remove();if(img.complete&&!img.naturalWidth)img.remove()});
}
async function apply(ref,next,message){
  await ui.db.change(v=>{
    if(JSON.stringify(v.items?.[ref.index])!==JSON.stringify(ref.row))throw Error('收藏已变化，请刷新');
    if(next)v.items[ref.index]=next;else v.items.splice(ref.index,1);
  });
  active=next?{row:next,index:ref.index}:null;
  ui.update(message, !next ? async()=>{await ui.db.change(v=>(v.items??=[]).splice(ref.index,0,ref.row));active=null}:null);
}
async function quick(patch){try{const ref=active;await apply(ref,{...ref.row,...patch},'收藏已更新')}catch(e){ui.update(e.message)}}
function edit(ref,draft=ref?.row??{type:type==='all'?'book':type,status:'want'}){
  const core=d=>({title:text(d.title,120,true),type:d.type,status:d.status});
  sheet({title:ref?'编辑收藏':'添加收藏',
    body:field('title','作品名称',draft.title,'text','maxlength="120" required')+pair(select('type','类型',types,draft.type),select('status','进度',options(draft.type),draft.status))+pair(field('creator','作者 / 创作者',draft.creator,'text','maxlength="120"'),field('year','年份',draft.year,'text','maxlength="20"'))+'<div class="sheet-links">'+button('封面与链接','links')+'</div>',
    bind:()=>{
      const f=$('#sheet-form');f.elements.type.onchange=()=>{
        const s=f.elements.status,prev=s.value;s.replaceChildren(...options(f.elements.type.value).map(([v,n])=>new Option(n,v)));s.value=prev;
      };
      f.querySelector('[data-links]').onclick=()=>links({...draft,...Object.fromEntries(new FormData(f))});
    },
    save:async d=>{const next={...draft,...core(d),...trimFields({creator:text(d.creator,120),year:text(d.year,20)})};if(!d.creator)delete next.creator;if(!d.year)delete next.year;
      if(ref)await apply(ref,next,'收藏已保存');
      else{await ui.db.append('items',next);type=next.type;status='all';search='';ui.update('已添加收藏')}
    }});
  function links(d){
    sheet({title:'封面与链接',body:'<p class="muted">封面填可直接打开的公开图片地址，作品链接另填。</p>'+field('cover','封面图片 URL',d.cover,'url','maxlength="1500"')+field('link','作品页面 URL',d.link,'url','maxlength="1500"'),submit:'返回资料',
      save:v=>{if(v.cover&&!https(v.cover))throw Error('封面需要公开 HTTPS 图片地址');const next={...d};for(const k of ['cover','link'])if(v[k])next[k]=v[k];else delete next[k];edit(ref,next);return true}});
  }
}
$('#app').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const d=b.dataset;
  if('type'in d){type=d.type===type?'all':d.type;status='all';render()}
  if('status'in d){status=d.status;render()}
  if('view'in d){view=view==='grid'?'list':'grid';render()}
  if('item'in d){active={index:+d.item,row:rows()[+d.item]};render();window.scrollTo(0,0)}
  if('back'in d){active=null;render()}
  if('add'in d)edit(null);
  if('edit'in d)edit(active);
  if('star'in d)void quick({rating:active.row.rating===+d.star?0:+d.star});
  if('note'in d){const ref=active;sheet({title:'感想与笔记',body:'<label>感想<textarea name="note" rows="4" maxlength="1200">'+esc(ref.row.note)+'</textarea></label>',save:v=>apply(ref,{...ref.row,note:text(v.note,1200)},'感想已保存')})}
  if('removeItem'in d){const ref=active;sheet({title:'移除收藏？',body:'<p>'+esc(ref.row.title)+'</p>',submit:'移除收藏',save:()=>apply(ref,null,'已移除收藏')})}
  if('undo'in d)void ui.reverse();
};
async function load(){active=null;ready=true;await ui.load()}
$('#reload').onclick=load;void load();
