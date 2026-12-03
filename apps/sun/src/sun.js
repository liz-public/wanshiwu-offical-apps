import {$,esc,button,line} from './shared/app.js';
import {tool} from './lingxi-sdk.js';
const root=$('#app'),H=3600000,DAY=24*H,rad=Math.PI/180;
const places=[
  ['上海',31.23,121.47,'Asia/Shanghai'],['北京',39.90,116.40,'Asia/Shanghai'],['香港',22.32,114.17,'Asia/Hong_Kong'],
  ['东京',35.68,139.69,'Asia/Tokyo'],['伦敦',51.51,-.13,'Europe/London'],['纽约',40.71,-74.01,'America/New_York'],
  ['悉尼',-33.87,151.21,'Australia/Sydney'],['雷克雅未克',64.15,-21.94,'Atlantic/Reykjavik'],['特罗姆瑟',69.65,18.96,'Europe/Oslo']
];
const shapes=[
  [[-168,65],[-145,71],[-120,72],[-95,75],[-60,55],[-52,47],[-80,25],[-100,17],[-120,32],[-130,50]],
  [[-82,12],[-65,10],[-38,-5],[-48,-27],[-70,-55],[-77,-20]],[[-73,60],[-15,61],[-20,82],[-55,83]],
  [[-10,36],[-11,58],[20,71],[50,70],[38,38],[20,36]],[[28,70],[76,77],[135,72],[178,61],[165,47],[128,32],[113,15],[100,5],[79,8],[60,25],[40,30],[35,45]],
  [[-17,35],[15,37],[50,31],[51,10],[37,-20],[18,-35],[5,-20],[-10,5]],[[112,-11],[153,-10],[155,-38],[131,-44],[114,-30]],
  [[96,5],[118,-3],[140,-8],[115,-9]],[[166,-34],[179,-38],[168,-47]],[[-180,-69],[-80,-72],[0,-70],[90,-70],[180,-69],[180,-88],[-180,-88]]
];
function inside(x,y,p){let yes=false;for(let i=0,j=p.length-1;i<p.length;j=i++){
  const [a,b]=p[i],[c,d]=p[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes;
}return yes;}
const points=Array.from({length:72*35},(_,i)=>[-177.5+i%72*5,85-Math.floor(i/72)*5]).filter(([x,y])=>shapes.some(p=>inside(x,y,p)));
const pad=n=>String(n).padStart(2,'0');
const clocks=new Map();
function parts(ms,tz){
  if(!clocks.has(tz))clocks.set(tz,new Intl.DateTimeFormat('en-GB',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));
  return Object.fromEntries(clocks.get(tz).formatToParts(ms).map(p=>[p.type,p.value]));
}
const dstr=p=>p.year+'-'+p.month+'-'+p.day;
const hstr=p=>p.hour+':'+p.minute;
const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const offset=(ms,tz)=>{const p=parts(ms,tz);return (Date.parse(dstr(p)+'T'+hstr(p)+':00Z')-Math.floor(ms/60000)*60000)/H;};
function instant(d,h,tz){
  const nominal=Date.parse(d+'T00:00:00Z')+h*H, candidates=[];
  for(const ref of [nominal-DAY,nominal,nominal+DAY]){
    const x=nominal-offset(ref,tz)*H,wall=x+offset(x,tz)*H;candidates.push({x,wall});
  }
  const match=candidates.filter(c=>c.wall===nominal).sort((a,b)=>a.x-b.x)[0];
  return match?.x??candidates.sort((a,b)=>Math.abs(a.wall-nominal)-Math.abs(b.wall-nominal)||b.wall-a.wall)[0].x;
}
function alpha(ms){
  const d=new Date(ms),y=d.getUTCFullYear(),n=(ms-Date.UTC(y,0,1))/DAY;
  const g=2*Math.PI/(new Date(Date.UTC(y,1,29)).getUTCMonth()===1?366:365)*(n-.5);
  return {
    dec:.006918-.399912*Math.cos(g)+.070257*Math.sin(g)-.006758*Math.cos(2*g)+.000907*Math.sin(2*g)-.002697*Math.cos(3*g)+.00148*Math.sin(3*g),
    eq:229.18*(.000075+.001868*Math.cos(g)-.032077*Math.sin(g)-.014615*Math.cos(2*g)-.040849*Math.sin(2*g))
  };
}
function calc(date,lat,lon,tz){
  const midnight=Date.parse(date+'T00:00:00Z'),loc=instant(date,12,tz),{dec,eq}=alpha(loc);
  const ha=(Math.cos(90.833*rad)-Math.sin(lat*rad)*Math.sin(dec))/(Math.cos(lat*rad)*Math.cos(dec));
  if(ha>1||ha< -1)return {span:ha>1?0:24,rise:null,set:null};
  let noon=midnight+(12-lon/15-eq/60)*H;
  noon+=Math.round((loc-noon)/DAY)*DAY;
  const semi=Math.acos(ha)/rad/15;
  return {span:semi*2,rise:noon-semi*H,set:noon+semi*H};
}
function illumination(ms){
  const {dec,eq}=alpha(ms),utc=((ms%DAY)+DAY)%DAY/H,sub=180-15*utc-eq/4;
  return (a,b)=>Math.sin(a*rad)*Math.sin(dec)+Math.cos(a*rad)*Math.cos(dec)*Math.cos((b-sub)*rad);
}
function duration(h){const m=Math.max(0,Math.round(h*60));return Math.floor(m/60)+' 小时 '+m%60+' 分钟'}
const zone=ms=>{const n=offset(ms,place()[3]),m=Math.round(Math.abs(n)*60);return 'UTC'+(n>=0?'+':'−')+pad(Math.floor(m/60))+':'+pad(m%60)};
let city='local',device=null,locating=false,locationError='',mode='world',date,hour,live=true;
const place=()=>city==='local'?device:places[Number(city)];
function sync(){
  const now=parts(Date.now(),place()[3]);date=dstr(now);hour=Number(now.hour)+Number(now.minute)/60;
}
const axis=(x=15,w=310,y=168)=>[0,6,12,18,24].map(h=>'<text x="'+(x+w*h/24)+'" y="'+y+'" text-anchor="'+(h===0?'start':h===24?'end':'middle')+'" font-size="9" fill="currentColor">'+h+':00</text>').join('');
function world(name,lat,lon,light){
  const labelLeft=lon>28;
  const bands=Array.from({length:36},(_,r)=>Array.from({length:72},(_,i)=>light(87.5-r*5,-177.5+i*5)>0?'M'+(i*5)+' '+(r*5)+'h5v5h-5z':'').join('')).join('');
  return '<svg viewBox="0 0 360 193" class="sun-chart" role="img" aria-label="全球昼夜示意图"><rect width="360" height="179" rx="6" fill="#0d1929" opacity=".4"/><path d="'+bands+'" fill="#e6b87a" opacity=".12"/>'+
    [-60,-30,0,30,60].map(a=>'<path d="M0 '+(90-a)+'H360" stroke="#adc2d7" opacity=".19" stroke-dasharray="2 4"/>').join('')+
    points.map(([x,y])=>'<circle cx="'+(x+180)+'" cy="'+(90-y)+'" r="1.62" fill="'+(light(y,x)>0?'#e0bc80':'#66839f')+'"/>').join('')+
    '<circle cx="'+(lon+180)+'" cy="'+(90-lat)+'" r="6" fill="none" stroke="white"/><circle cx="'+(lon+180)+'" cy="'+(90-lat)+'" r="2.6" fill="white"/>'+
    '<text x="'+(lon+180+(labelLeft?-10:10))+'" y="'+(83-lat)+'" text-anchor="'+(labelLeft?'end':'start')+'" font-size="10" fill="white">'+esc(name)+'</text><text x="8" y="190" font-size="9" fill="#e0bc80">● 昼</text><text x="42" y="190" font-size="9" fill="#9aaec3">● 夜</text></svg>';
}
const wall=ms=>{const p=parts(ms,place()[3]);return Number(p.hour)+Number(p.minute)/60;};
let curve={key:''};
function trajectory(lat,lon,tz,ms){
  const a=(n)=>illumination(instant(date,n,tz))(lat,lon);
  const x=h=>15+310*h/24,y=a=>80-69*a;
  const h=wall(ms),v=illumination(ms)(lat,lon);
  const key=city+':'+lat+':'+lon+':'+date;
  if(curve.key!==key)curve={key,points:Array.from({length:49},(_,i)=>x(i/2)+','+y(a(i/2))).join(' ')};
  return '<svg viewBox="0 0 340 177" class="sun-chart" role="img" aria-label="当地太阳轨迹"><path d="M15 80H325" stroke="currentColor" opacity=".6" stroke-dasharray="4 4"/><text x="15" y="73" font-size="8" fill="currentColor">地平线</text><polyline points="'+curve.points+'" fill="none" stroke="#e4b879" stroke-width="2"/><path d="M'+x(h)+' 5V151" stroke="white" opacity=".32" stroke-dasharray="3 4"/><circle cx="'+x(h)+'" cy="'+y(v)+'" r="6.6" fill="'+(v>=0?'#f5cb84':'#bdcce0')+'"/>'+axis()+'</svg>';
}
function events(e,ms,tz,lat,lon){
  if(e.rise===null)return '<div class="card polar"><h2>'+(e.span>0?'极昼':'极夜')+'</h2><small>所选地点与日期没有常规日出或日落。日照 '+duration(e.span)+'。</small></div>';
  const rise=hstr(parts(e.rise,tz)),set=hstr(parts(e.set,tz)),h=wall(ms);
  const next=ms<e.rise?{label:'日出',t:e.rise}:ms<e.set?{label:'日落',t:e.set}:{label:'下一次日出',t:calc(shift(date,1),lat,lon,tz).rise};
  const start=wall(e.rise),end=wall(e.set),clip=n=>Math.min(24,Math.max(0,n)),x=n=>9+clip(n)*302/24;
  const same=dstr(parts(e.rise,tz))===dstr(parts(e.set,tz));
  return '<div class="split sun-endpoints"><div class="card"><small>☀ 日出</small><p class="metric">'+rise+'</p></div><div class="card"><small>☀ 日落</small><p class="metric">'+set+'</p></div></div>'+
    '<div class="panel section"><small>'+(next.t==null?'没有下一次常规日出':(live?'距':'从观察时刻到')+next.label+'约')+'</small><p class="metric medium">'+(next.t==null?'—':duration((next.t-ms)/H))+'</p>'+
    '<svg viewBox="0 0 320 40" class="daylight-chart" aria-hidden="true"><rect x="9" y="7" width="302" height="11" rx="5" fill="#5b7392"/>'+
    (same?'<rect x="'+x(start)+'" y="7" width="'+Math.max(0,x(end)-x(start))+'" height="11" fill="#d9b274"/>':'')+'<circle cx="'+x(h)+'" cy="12.5" r="6" fill="var(--paper)" stroke="#61748c"/>'+axis(9,302,34)+'</svg>'+line('<small>日照时长</small>','<b>'+duration(e.span)+'</b>')+'</div>';
}
function render(){
  const p=place();
  if(!p){root.innerHTML='<div class="card section"><p role="status">'+(locating?'正在获取手机位置…':esc(locationError||'未取得手机位置。可从右上角选城市。'))+'</p>'+(locating?'':button('重新定位','locate'))+'</div>';return;}
  const [name,lat,lon,tz]=p;
  root.innerHTML='<section class="sunpanel section" id="sunpanel"><div class="row"><div><small>'+esc(name)+' · 当地时间</small><p class="sun-time" id="local-time"></p><small id="sundate"></small></div><span class="sun-symbol" id="sunsymbol" aria-hidden="true"></span></div><div class="sun-tabs">'+[['world','全球昼夜'],['local','太阳轨迹']].map(([v,n])=>'<button type="button" data-mode="'+v+'" aria-pressed="'+(mode===v)+'">'+n+'</button>').join('')+'</div><div id="visual"></div><div class="row"><small>观察一天中的不同时刻</small><b id="time-label"></b></div><input type="range" id="hour" aria-label="观察时刻" min="0" max="23.98" step=".01" value="'+hour+'"></section><div id="events"></div>'+
    '<div class="row section"><label class="sun-date">观察日期 <input type="date" id="observe" value="'+esc(date)+'" min="1900-01-01" max="2100-12-31"></label>'+button('回到当地现在','live')+'</div>'+
    '<p class="muted">'+Math.abs(lat).toFixed(2)+'° '+(lat>=0?'N':'S')+' · '+Math.abs(lon).toFixed(2)+'° '+(lon>=0?'E':'W')+(city==='local'?' · 按手机时区显示':'')+'<br>离线近似计算 · 地形和天气会影响实测。</p>';
  paint();
}
function paint(){
  if(!place())return;
  const [n,lat,lon,tz]=place(),ms=live?Date.now():instant(date,hour,tz),e=calc(date,lat,lon,tz),lit=illumination(ms);
  const isDay=e.span===24||e.span>0&&ms>=e.rise&&ms<e.set;
  $('#sunpanel').classList.toggle('night',!isDay);
  $('#local-time').textContent=hstr(parts(ms,tz));$('#time-label').textContent=$('#local-time').textContent;
  $('#sundate').textContent=date+' · '+zone(ms)+(live?'':' · 观察');
  $('#sunsymbol').textContent=isDay?'☀':'☾';
  $('#visual').innerHTML=mode==='world'?world(n,lat,lon,lit):trajectory(lat,lon,tz,ms);
  $('#events').innerHTML=events(e,ms,tz,lat,lon);
}
async function locate(){
  if(locating)return;
  locating=true;render();
  try{
    const r=await tool.invoke('phone',{command:'location'});
    if(!(r?.ok===true||r?.status==='partial')||!Number.isFinite(r.latitude)||!Number.isFinite(r.longitude)||Math.abs(r.latitude)>90||Math.abs(r.longitude)>180)throw Error();
    const a=r.address??{};
    const region=[...new Set([a.city||a.province,a.district,a.township].filter(v=>typeof v==='string'&&v.trim()))].join(' · ');
    device=[region||'当前位置（区域未知）',r.latitude,r.longitude,Intl.DateTimeFormat().resolvedOptions().timeZone];
    if(city==='local'){live=true;sync()}
  }catch{locationError='未取得手机位置。可重新定位，或从右上角选城市。'}
  finally{locating=false;if(city==='local')render()}
}
let pending=0;
root.oninput=e=>{if(e.target.id!=='hour')return;live=false;hour=Number(e.target.value);if(!pending)pending=requestAnimationFrame(()=>{pending=0;paint()});};
root.onclick=e=>{const d=e.target.closest('button')?.dataset;if(!d)return;if(d.mode){mode=d.mode;render();}else if(d.live!==undefined){live=true;sync();render();}else if(d.locate!==undefined)locate();};
root.onchange=e=>{if(e.target.id==='observe'&&Number.isFinite(Date.parse(e.target.value))){date=e.target.value;live=date===dstr(parts(Date.now(),place()[3]));if(live)sync();render();}};
$('#places').innerHTML='<option value="local">当前位置</option>'+places.map(([n],i)=>'<option value="'+i+'">'+esc(n)+'</option>').join('');
$('#places').onchange=e=>{city=e.target.value;live=true;if(place()){sync();render();}else if(locating)render();else locate();};
locate();
setInterval(()=>{if(place()&&live&&!document.hidden){const p=date;sync();if(p!==date)render();else{$('#hour').value=hour;paint();}}},60000);
