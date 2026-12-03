import {app} from './lingxi-sdk.js';
import {defaults} from './defaults.js';
const $=id=>document.getElementById(id);
function score(s){
  if(!s||typeof s.id!=='string'||typeof s.name!=='string'||!Number.isFinite(s.bpm)||s.bpm<30||s.bpm>240||!Array.isArray(s.notes)||s.notes.length>1000)return null;
  const beat=60/s.bpm;
  const notes=s.notes.filter(row=>Array.isArray(row)&&row.length===4&&row.every(Number.isFinite)&&row[0]>=0&&row[0]<=1600&&Number.isInteger(row[1])&&row[1]>=24&&row[1]<=96&&row[2]>0&&row[2]<=32&&row[3]>0&&row[3]<=127)
    .map(([start,pitch,len,vel])=>({pitch,vel,at:start*beat,release:(start+len)*beat}))
    .sort((a,b)=>a.at-b.at);
  return notes.length?{...s,notes,duration:Math.max(...notes.map(n=>n.release))+.75}:null;
}
let tracks=[],state,loading=false;
const tines=Array.from({length:16},(_,i)=>{
  const el=document.createElement('i');el.className='tine';el.style.setProperty('--len',(28-i*.72)+'px');$('comb').append(el);return el;
});
const canvas=$('roll'),paint=canvas.getContext('2d');
let i=0,audio,out,startedAt=0,offset=0,noteIndex=0,visualIndex=0,playing=false,requestId=0,generation=0,lastDraw=-1;
const active=new Set(),reduce=matchMedia('(prefers-reduced-motion: reduce)');
const track=()=>tracks[i];
const now=()=>playing?Math.max(0,audio.currentTime-startedAt):offset;
const time=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
function message(text=''){$('error').hidden=!text;$('error').textContent=text;}
function pulse(n,at){
  const f=440*2**((n.pitch-69)/12),voice=audio.createGain(),parts=[];
  voice.connect(out);
  const power=.15*(n.vel/100)**1.4,decay=n.pitch>70?.72:.44;
  [[1,1,decay],[2.006,.31,.19],[3.68,.12,.105]].forEach(([harm,gain,tail])=>{
    const oscillator=audio.createOscillator(), envelope=audio.createGain();
    oscillator.frequency.value=f*harm;
    envelope.gain.setValueAtTime(.0001,at);
    envelope.gain.linearRampToValueAtTime(Math.max(.001,power*gain),at+.006);
    envelope.gain.exponentialRampToValueAtTime(.0001,at+tail);
    oscillator.connect(envelope).connect(voice);oscillator.start(at);oscillator.stop(at+tail+.015);parts.push(oscillator);
  });
  const handle={voice,parts};
  active.add(handle);
  parts[0].onended=()=>{voice.disconnect();active.delete(handle);};
}
function silence(){
  for(const {voice,parts} of active){voice.disconnect();for(const p of parts){try{p.stop()}catch{}}}
  active.clear();
}
function draw(t,force=false){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  if(!force&&(reduce.matches||Math.abs(t-lastDraw)<.026))return;
  lastDraw=t;
  const ratio=Math.min(devicePixelRatio||1,2),width=Math.round(w*ratio),height=Math.round(h*ratio);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const style=getComputedStyle($('musicStage')),ink=style.getPropertyValue('--strong'),muted=style.getPropertyValue('--line');
  paint.setTransform(ratio,0,0,ratio,0,0);paint.clearRect(0,0,w,h);
  const origin=w*.21,speed=49;
  paint.strokeStyle=muted;paint.lineWidth=.65;
  for(let y=12;y<h;y+=8){paint.beginPath();paint.moveTo(0,y);paint.lineTo(w,y);paint.stroke();}
  paint.fillStyle=ink;
  for(const n of track()?.notes??[]){
    const x=origin+(n.at-t)*speed;
    if(x<-6)continue;if(x>w+6)break;
    const y=9+((n.pitch-36+240)%26)*(h-18)/25;
    paint.globalAlpha=n.vel>60?.83:.46;
    paint.beginPath();paint.arc(x,y,n.vel>60?2.65:1.8,0,Math.PI*2);paint.fill();
  }
  paint.globalAlpha=1;
}
function render(t,force=false){
  $('seek').value=Math.round(t/(track()?.duration||1)*1000);
  $('elapsed').textContent=time(t);$('length').textContent=time(track()?.duration??0);
  $('play').textContent=playing?'暂停':track()&&t>=track().duration?'重播':t>0?'继续播放':'播放';
  draw(t,force);
}
function animate(){
  if(!playing)return;
  const t=now(),{notes,duration}=track();
  if(t>=duration){pause(duration);return;}
  while(noteIndex<notes.length&&notes[noteIndex].at<=t+.13){
    const n=notes[noteIndex++];
    if(n.at>=t-.13)pulse(n,Math.max(audio.currentTime+.006,startedAt+n.at));
  }
  while(visualIndex<notes.length&&notes[visualIndex].at<=t+.025){
    const n=notes[visualIndex++],el=tines[n.pitch%tines.length];
    el.classList.remove('hot');void el.offsetWidth;el.classList.add('hot');
  }
  render(t);requestId=requestAnimationFrame(animate);
}
function pause(position=now()){
  ++generation;playing=false;offset=Math.min(position,track()?.duration??0);
  cancelAnimationFrame(requestId);silence();tines.forEach(el=>el.classList.remove('hot'));render(offset,true);
}
async function play(){
  if(!track())return;
  const g=++generation;
  try{
    if(!audio){
      const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('audio unavailable');
      audio=new AC();out=audio.createGain();out.gain.value=.32;
      const compression=audio.createDynamicsCompressor();
      out.connect(compression).connect(audio.destination);
    }
    await audio.resume();
    if(g!==generation)return;
    if(audio.state!=='running')throw Error('audio blocked');
    if(offset>=track().duration)offset=0;
    const first=track().notes.findIndex(n=>n.at>=offset-.0001);
    noteIndex=visualIndex=first<0?track().notes.length:first;
    startedAt=audio.currentTime-offset+.034;playing=true;message();animate();
  }catch{if(g===generation)message('现在无法播放，请确认设备音频后重试。');}
}
function select(index){
  const was=playing;pause(0);i=index;offset=0;message();
  $('title').textContent=track().name;$('credit').textContent=track().credit||'';
  for(const [k,b] of [...$('tracks').children].entries())b.setAttribute('aria-pressed',k===i);
  render(0,true);
  if(was)void play();
}
function list(){
  const target=$('tracks');target.replaceChildren();
  tracks.forEach((t,k)=>{
    const b=document.createElement('button');b.className='track';b.type='button';
    const number=document.createElement('span'),name=document.createElement('span'),length=document.createElement('small');
    number.className='track-num';number.textContent=String(k+1).padStart(2,'0');
    name.className='track-name';name.textContent=t.name;length.textContent=time(t.duration);
    b.append(number,name,length);b.onclick=()=>{if(i!==k)select(k)};target.append(b);
  });
}
async function load(){
  if(loading)return;
  const selected=track()?.id;loading=true;$('reload').disabled=true;$('defaults').disabled=true;
  try{
    const latest=await app.data.get();
    if(!latest?.ok)throw Error();
    const raw=latest.value?.songs;
    if(state&&JSON.stringify(raw)===JSON.stringify(state.value?.songs)){message();return}
    state=latest;pause(0);
    tracks=Array.isArray(raw)?raw.map(score).filter(Boolean):[];
    list();$('play').disabled=$('seek').disabled=!tracks.length;
    $('defaults').hidden=Array.isArray(raw)&&raw.length>0;
    if(tracks.length){const index=tracks.findIndex(t=>t.id===selected);select(Math.max(0,index))}
    else{$('title').textContent='还没有曲目';$('credit').textContent='可让伙伴添加乐谱，或加入两首示例曲。';render(0,true)}
    const bad=(raw?.length??0)-tracks.length;message(bad>0?'有 '+bad+' 首乐谱格式不完整，未加载。':'');
  }catch{message('未能读取曲目，请刷新重试。')}
  finally{loading=false;$('reload').disabled=$('defaults').disabled=false}
}
$('defaults').onclick=async()=>{
  if(!state||loading)return;
  loading=true;$('defaults').disabled=true;
  try{
    const saved=await app.data.set(state.revision,{...state.value,songs:defaults});
    if(!saved?.ok)throw Error();
  }catch{message('未能加入示例曲目，请先刷新核对。');return}
  finally{loading=false;$('defaults').disabled=false}
  await load();
};
$('reload').onclick=()=>void load();
$('play').onclick=()=>playing?pause():void play();
$('seek').oninput=e=>{
  if(!track())return;
  const was=playing;pause(Number(e.target.value)/1000*track().duration);if(was)void play();
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else void load()});
addEventListener('pagehide',()=>pause());
addEventListener('wsw:theme',()=>draw(now(),true));
new ResizeObserver(()=>draw(now(),true)).observe(canvas);
void load();
