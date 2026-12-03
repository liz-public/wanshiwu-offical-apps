import {app} from '../lingxi-sdk.js';
export const $=s=>document.querySelector(s);
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const id=()=>crypto.randomUUID();
export const day=()=>localDay(new Date());
export function localDay(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export function delta(date,from=day()){
  const a=Date.parse(date+'T00:00:00Z'),b=Date.parse(from+'T00:00:00Z');
  return Number.isFinite(a)&&Number.isFinite(b)?Math.round((a-b)/864e5):null;
}
export const sum=(a,fn)=>a.reduce((n,v)=>n+fn(v),0);
export function groupBy(a,key){const g=new Map();for(const v of a){const k=key(v);if(!g.has(k))g.set(k,[]);g.get(k).push(v)}return g}
export const fmt=(n,d=2)=>Number(n).toLocaleString('zh-CN',{maximumFractionDigits:d});
export const cash=(n,c='CNY')=>n==null?'—':({CNY:'¥',JPY:'JP¥',USD:'US$',HKD:'HK$',EUR:'€',GBP:'£'}[c]||(c+' '))+fmt(n);
export const colors=['#73978a','#8198b8','#b99964','#a38aaf','#739ba4','#bb8878'];
export function track(part,total,label=''){
  const ratio=total>0&&Number.isFinite(part)?Math.max(0,Math.min(100,100*part/total)):0;
  return '<div class="track" aria-hidden="true" title="'+esc(label)+'"><i style="width:'+ratio+'%"></i></div>';
}
export const line=(left,right,cls='')=>'<div class="row '+cls+'"><span>'+left+'</span><span>'+right+'</span></div>';
export const badge=(x,c='')=>'<span class="badge '+c+'">'+esc(x)+'</span>';
export const button=(label,key,value='',cls='')=>'<button type="button" class="'+cls+'" data-'+key+'="'+esc(value)+'">'+esc(label)+'</button>';
export const tabs=(list,active,key='tab')=>'<nav class="tabs" aria-label="页面">'+list.map(([v,n])=>'<button type="button" data-'+key+'="'+esc(v)+'" aria-pressed="'+(v===active)+'">'+esc(n)+'</button>').join('')+'</nav>';
export const field=(name,label,value='',type='text',attrs='')=>'<label><span>'+esc(label)+'</span><input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></label>';
export const select=(name,label,options,value)=>'<label><span>'+esc(label)+'</span><select name="'+name+'">'+options.map(([v,n])=>'<option value="'+esc(v)+'"'+(v===value?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>';
export const pair=(a,b)=>'<div class="pair">'+a+b+'</div>';
export const empty=x=>'<div class="empty">'+esc(x)+'</div>';
export function addButton(name){return button('＋','add','','fab').replace('data-add','aria-label="'+esc(name)+'" data-add')}
export function number(s,positive=false){
  const n=Number(s);
  if(s===''||!Number.isFinite(n)||n<0||(positive&&n===0)||n>1e10)throw Error('请填写有效金额');
  return Math.round(n*100)/100;
}
export function text(s,max,required=false){
  const v=String(s??'').trim();
  if(v.length>max||(required&&!v))throw Error(required?'请填写必填项，并检查字数':'输入内容太长');
  return v;
}
export const trimFields=o=>Object.fromEntries(Object.entries(o).filter(([,x])=>x!=null&&x!==''));
export function store(){
  let s;
  async function load(){
    const r=await app.data.get();
    if(!r?.ok||!Number.isSafeInteger(r.revision))throw Error('暂时无法读取，请重试。');
    s=r;return r;
  }
  function check(r){if(!r?.ok)throw Error(r?.error==='app_data_conflict'?'记录已经变化，请刷新后核对。':'未确认保存，请刷新后核对。')}
  return {
    load, value:k=>s?.value?.[k], rows:k=>Array.isArray(s?.value?.[k])?s.value[k]:[],
    async append(collection,record){const r=await app.data.append(collection,record);check(r);await load();return r},
    async change(fn){
      if(!s)throw Error('请先读取记录');
      const value=structuredClone(s.value??{});fn(value);
      if(new TextEncoder().encode(JSON.stringify({action:'set',expectedRevision:s.revision,value})).length>15500)throw Error('记录超出当前手机端单次编辑容量，未保存。');
      const r=await app.data.set(s.revision,value);check(r);s={revision:r.revision,value};
    }
  };
}
export function replaceRow(target,key,original,record){
  const list=target[key]??[],i=list.findIndex(v=>v.id===original);
  if(i<0)throw Error('未找到这条记录，请刷新');
  if(record)list[i]=record;else list.splice(i,1);
}
let current,busy=false,closer,previous;
function alignSheet(node){
  const v=window.visualViewport;
  if(!v)return;
  node.style.top=Math.max(0,v.offsetTop)+'px';
  node.style.bottom=Math.max(0,window.innerHeight-v.height-v.offsetTop)+'px';
}
const overlay=()=>{
  let node=$('#sheet-layer');
  if(node)return node;
  node=document.createElement('div');node.id='sheet-layer';node.hidden=true;
  node.innerHTML='<div class="dim"></div><section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><i class="handle" aria-hidden="true"></i><form id="sheet-form" novalidate><header><h2 id="sheet-title"></h2><button class="close" type="button" data-close aria-label="取消">×</button></header><div id="sheet-fields"></div><p id="sheet-error" role="alert" hidden></p><footer></footer></form></section>';
  document.body.append(node);
  for(const event of ['resize','scroll'])window.visualViewport?.addEventListener(event,()=>{if(!node.hidden)alignSheet(node)});
  $('#sheet-form').addEventListener('submit',async e=>{
    e.preventDefault();if(!current?.save||busy)return;
    const form=e.currentTarget;
    if(!form.reportValidity())return;
    let result;
    try{busy=true;$('#sheet-error').hidden=true;form.querySelectorAll('button').forEach(b=>b.disabled=true);
      result=await current.save(Object.fromEntries(new FormData(form)));
      busy=false;
      if(result===true)return;
      if(result)sheet(result);else closeSheet();
    }catch(err){$('#sheet-error').textContent=err.message||'未能保存';$('#sheet-error').hidden=false;}
    finally{busy=false;form.querySelectorAll('button').forEach(b=>b.disabled=false);}
  });
  node.addEventListener('click',e=>{
    if(busy)return;
    if(e.target.closest('[data-close],.dim'))closeSheet();
    if(e.target.closest('[data-remove]')&&current?.remove){
      const prev=current;
      sheet({title:'删除记录？',body:'<p class="muted">删除后不会出现在统计中。</p>',submit:'确认删除',save:prev.remove,
        extra:'<button type="button" data-back>返回</button>',bind:()=>$('#sheet-layer [data-back]').onclick=()=>sheet(prev)});
    }
  });
  document.addEventListener('keydown',e=>{if(!node.hidden&&e.key==='Escape'&&!busy)closeSheet()});
  return node;
};
export function sheet(config){
  const node=overlay(), opening=node.hidden;
  clearTimeout(closer);
  if(opening)previous=document.activeElement;
  current=config;
  $('#sheet-title').textContent=config.title;
  $('#sheet-fields').innerHTML=config.body;
  $('#sheet-error').hidden=true;
  $('#sheet-form footer').innerHTML=(config.remove?'<button type="button" class="danger" data-remove>删除</button>':'')+(config.extra||'')+
    (config.save?'<button type="submit" class="primary">'+esc(config.submit||'保存')+'</button>':'');
  $('#screen').inert=true;document.body.classList.add('sheet-open');
  node.hidden=false;alignSheet(node);
  if(opening)node.getBoundingClientRect();
  node.classList.add('opened');node.querySelector('[data-close]').focus({preventScroll:true});config.bind?.();
}
export function closeSheet(){
  const node=overlay();
  if(node.hidden)return;
  node.classList.remove('opened');clearTimeout(closer);
  closer=setTimeout(()=>{
    node.hidden=true;current=null;$('#screen').inert=false;document.body.classList.remove('sheet-open');
    if(previous?.isConnected)previous.focus({preventScroll:true});
  },matchMedia('(prefers-reduced-motion: reduce)').matches?0:270);
}
