import {tool} from './lingxi-sdk.js';

const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text!=null)node.textContent=text;
  return node;
};
const svg=(name,attrs={})=>{
  const node=document.createElementNS('http://www.w3.org/2000/svg',name);
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
  return node;
};
const glyph={
  battery:'M3 6h17v12H3z M22 10v4 M6 9v6',wifi:'M3 8q9-8 18 0 M6 12q6-5 12 0 M9 16q3-3 6 0 M12 20h.01',
  sun:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2',
  disk:'M3 5h18v14H3z M6 15h2 M11 15h7',volume:'M3 9h4l5-5v16l-5-5H3z M16 8q5 4 0 8 M19 5q8 7 0 14',
  headphones:'M4 15v-3a8 8 0 0 1 16 0v3 M4 13h4v7H4z M16 13h4v7h-4z',
  bluetooth:'M6 7l11 10-5 5V2l5 5L6 17',thermo:'M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z M12 8v8'
};
function icon(name){
  const n=svg('svg',{class:'icon',viewBox:'0 0 24 24',fill:'none','stroke-width':1.6,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'});
  n.append(svg('path',{d:glyph[name]}));return n;
}
const networkNames={wifi:'Wi‑Fi',cellular:'蜂窝网络',ethernet:'有线网络'};
const audioNames={speaker:'扬声器',receiver:'听筒',headphones:'耳机',bluetooth:'蓝牙音频',car_audio:'车载',airplay:'隔空播放',usb:'USB',hdmi:'HDMI',line_out:'线路输出',other:'其他'};
const batteryNames={charging:'正在充电',full:'已充满',unplugged:'未充电'};
const heatNames={nominal:'正常',fair:'略热',serious:'偏热',critical:'严重'};
const state=(v,on='已开启',off='已关闭')=>v===true?on:v===false?off:'未知';
const finite=Number.isFinite;
const pct=v=>finite(v)&&v>=0&&v<=100?v:null;
const gb=v=>finite(v)&&v>=0?new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1}).format(v/1e9)+' GB':null;
const bytesPair=(total,free)=>finite(total)&&total>0&&finite(free)&&free>=0&&free<=total;
const fromList=(list,names)=>Array.isArray(list)?list.map(x=>names[x]).filter(Boolean).join('、')||null:null;
function rail(p){
  const rail=el('div','meter'),fill=el('i');
  rail.setAttribute('role','meter');rail.setAttribute('aria-valuemin','0');rail.setAttribute('aria-valuemax','100');
  rail.setAttribute('aria-valuenow',String(p));fill.style.width=p+'%';rail.append(fill);return rail;
}
function tile(kind,title,glyphName){
  const t=el('section','tile '+kind),label=el('div','label');
  label.append(icon(glyphName),el('h3',null,title));t.append(label);return t;
}
function battery(b){
  const t=tile('battery','电池','battery'),v=pct(b.percent);
  const image=svg('svg',{class:'battery-art',viewBox:'0 0 145 50',role:'img','aria-label':v==null?'电量未知':'电量 '+v+'%'});
  image.append(svg('rect',{class:'case',x:6,y:5,width:127,height:40,rx:8}),svg('rect',{class:'cap',x:135,y:18,width:5,height:14,rx:2}));
  if(v!=null)image.append(svg('rect',{class:'fill',x:10,y:9,width:119*v/100,height:32,rx:4}));
  const text=svg('text',{x:69,y:31,'text-anchor':'middle'});text.textContent=v==null?'—':v+'%';image.append(text);
  t.append(image,el('p','subline',batteryNames[b.state]??'充电状态未知'));return t;
}
function network(n,connection){
  const t=tile('network','网络','wifi'),hero=el('div','net-body');
  if(n.connected===true&&Array.isArray(n.active_interfaces)&&n.active_interfaces.includes('wifi'))hero.append(icon('wifi'));
  hero.append(el('span',null,n.connected===false?'离线':connection??(n.connected===true?'在线':'未知')));
  t.append(hero,el('p','subline',state(n.connected,'已连接','未连接')));return t;
}
function storage(o){
  const t=tile('storage wide','存储空间','disk'),head=el('div','capacity-head'),original=t.firstChild;
  head.append(original);t.append(head);
  const total=gb(o.total_bytes), free=gb(o.available_bytes),valid=bytesPair(o.total_bytes,o.available_bytes);
  if(total)head.append(el('small',null,'总量 '+total));
  if(free)t.append(el('p','big tile-body',free+' 可用'));
  else t.append(el('p','subline',total?'可用容量未知':'容量未知'));
  if(valid){
    const used=o.total_bytes-o.available_bytes,bar=rail(Math.round(used*100/o.total_bytes)),foot=el('div','capacity-foot');
    bar.setAttribute('aria-label','存储已用比例');
    foot.append(el('span',null,'已用 '+gb(used)),el('span',null,'剩余 '+free));t.append(bar,foot);
  }
  return t;
}
function reading(key,title,glyphName,v){
  const t=tile(key,title,glyphName),p=pct(v);
  t.append(el('p','big tile-body',p==null?'—':p+'%'));
  if(p!=null){const r=rail(p);r.setAttribute('aria-label',title);t.append(r);}
  else t.append(el('p','subline','未知'));
  return t;
}
function row(label,value,glyphName){
  const r=el('div'),term=el('dt');
  if(glyphName)term.append(icon(glyphName));
  term.append(document.createTextNode(label));r.append(term,el('dd',null,value??'未知'));
  return r;
}
function show(result){
  const {device:d={},battery:b={},network:n={},power:p={},bluetooth:bt={},storage:st={},memory:m={},volume:v={},display:x={},brightness:br={}}=result;
  const model=d.model||d.name||'手机',connection=fromList(n.active_interfaces,networkNames);
  const system=d.ios_version?'iOS '+d.ios_version:d.android_release?'Android '+d.android_release:null;
  $('model').textContent=model;
  $('subtitle').textContent=[system,gb(st.total_bytes)].filter(Boolean).join(' · ');
  $('check').removeAttribute('hidden');
  $('metrics').replaceChildren(battery(b),network(n,connection),storage(st),reading('brightness','屏幕亮度','sun',br.percent),reading('volume','媒体音量','volume',v.music?.percent));
  $('secondary').replaceChildren(row('音频输出',fromList(v.output_routes,audioNames),'headphones'),row('热状态',heatNames[p.thermal_state],'thermo'),row('蓝牙',state(bt.enabled),'bluetooth'));
  $('more').replaceChildren(row('设备',d.model||d.name),row('系统版本',system),row('物理内存',gb(m.total_bytes)),row('网络类型',connection),
    row('屏幕分辨率',finite(x.width_px)&&finite(x.height_px)?x.width_px+' × '+x.height_px:null),
    row('低电量模式',state(p.power_save_mode)));
  $('status').hidden=false;
}
let readTime;
async function refresh(){
  const button=$('refresh'),note=$('note');
  if(button.disabled)return;
  button.disabled=true;note.textContent='正在读取…';
  try{
    const result=await tool.invoke('phone',{command:'device.status device,battery,storage,memory,network,brightness,volume,display,power,bluetooth'});
    if(result?.ok!==true)throw Error('read failed');
    show(result);readTime=new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});note.textContent='读取于 '+readTime;
  }catch{
    note.textContent=readTime?'刷新失败 · 仍显示 '+readTime+' 的快照':'暂时无法读取，请重试';
  }finally{button.disabled=false;}
}
$('refresh').onclick=refresh;refresh();
