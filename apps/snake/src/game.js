import {app} from './lingxi-sdk.js';
import {createGame,WIDTH,HEIGHT,R,STEP} from './engine.js';
const $=s=>document.getElementById(s),arena=$('arena'),board=$('board'),pad=$('pad'),stick=$('stick'),ctx=board.getContext('2d');
const game=createGame();
let mode='start',direction,drag,frame=0,last=0,acc=0,scale=1,left=0,top=0,best=0,pending=0,saving=false;
const twoPi=2*Math.PI;
const arrows={ArrowRight:0,ArrowDown:Math.PI/2,ArrowLeft:Math.PI,ArrowUp:-Math.PI/2,d:0,s:Math.PI/2,a:Math.PI,w:-Math.PI/2};
const floorDots=new Path2D();
for(let y=15;y<HEIGHT;y+=20)for(let x=10;x<WIDTH;x+=20){floorDots.moveTo(x+1,y);floorDots.arc(x,y,1,0,twoPi)}

function fit(){
  const w=arena.clientWidth,h=arena.clientHeight;
  if(!w||!h)return;
  const dpr=Math.min(2,devicePixelRatio||1);board.width=Math.round(w*dpr);board.height=Math.round(h*dpr);
  scale=Math.min(w/WIDTH,h/HEIGHT);left=(w-WIDTH*scale)/2;top=(h-HEIGHT*scale)/2;
  ctx.setTransform(dpr*scale,0,0,dpr*scale,left*dpr,top*dpr);paint();
}
function circle(x,y,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,twoPi);ctx.fill()}
function paint(){
  ctx.clearRect(-left/scale,-top/scale,WIDTH+2*left/scale,HEIGHT+2*top/scale);
  ctx.fillStyle='#23392c';ctx.fillRect(0,0,WIDTH,HEIGHT);
  ctx.fillStyle='#ffffff17';ctx.fill(floorDots);
  ctx.strokeStyle='#729274';ctx.lineWidth=2;ctx.strokeRect(1,1,WIDTH-2,HEIGHT-2);
  const {head,points,heading,food}=game;
  if(food){
    circle(food.x,food.y,11,'#f8b78d24');circle(food.x,food.y,7.8,'#ee987e');circle(food.x-2.5,food.y-2.5,1.4,'#ffd5a2');
    ctx.strokeStyle='#d4dc9d';ctx.lineWidth=2;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(food.x,food.y-7);ctx.quadraticCurveTo(food.x+2,food.y-11,food.x+5,food.y-10);ctx.stroke();
  }
  ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
  for(let j=1;j<points.length;j++)ctx.lineTo(points[j].x,points[j].y);
  ctx.lineTo(head.x,head.y);ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=R*1.63;ctx.strokeStyle='#86ae76';ctx.stroke();
  circle(head.x,head.y,R,'#b4cb92');
  const c=Math.cos(heading),s=Math.sin(heading);
  for(const d of [-1,1])circle(head.x+c*3-s*3.5*d,head.y+s*3+c*3.5*d,1.6,'#253d2f');
}
function score(){const n=game.score;$('score').textContent=n;if(n>best){best=n;pending=Math.max(pending,n);void saveBest()}$('best').textContent=best}
async function saveBest(){
  if(saving||!pending)return;saving=true;
  try{
    let conflict=false;
    while(pending){
      const n=pending,current=await app.data.get();if(!current?.ok)throw Error();
      const value=current.value??{},target=Math.max(value.best||0,n);
      if(value.best!==target){
        const result=await app.data.set(current.revision,{...value,best:target});
        if(!result?.ok){if(!conflict&&result?.error==='app_data_conflict'){conflict=true;continue}throw Error()}
      }
      conflict=false;if(pending<=target)pending=0;
      if(target>best){best=target;$('best').textContent=best}
    }
    $('save-status').textContent='';
  }catch{$('save-status').textContent='最高分暂未保存';}
  finally{saving=false}
}
function loop(now){
  if(mode!=='run')return;
  if(last)acc+=Math.min(.05,(now-last)/1000);last=now;
  while(acc>=STEP&&mode==='run'){
    acc-=STEP;
    const event=game.step(direction);
    if(event){score();if(event!=='eat')overlay(event)}
  }
  paint();
  if(mode==='run')frame=requestAnimationFrame(loop);
}
function center(){drag=undefined;stick.style.removeProperty('--dx');stick.style.removeProperty('--dy')}
function overlay(next){
  cancelAnimationFrame(frame);direction=undefined;center();mode=next;
  $('pause').disabled=true;$('overlay').hidden=false;
  const copy={
    pause:['暂停','休息一下，随时接着玩。','继续'],
    wall:['撞到墙了','本局 '+game.score+' 分 · 最高 '+best+' 分','再来一局'],
    body:['咬到尾巴了','本局 '+game.score+' 分 · 最高 '+best+' 分','再来一局'],
    clear:['吃满了！','本局 '+game.score+' 分 · 最高 '+best+' 分','再来一局'],
  }[next];
  if(copy){[$('title').textContent,$('message').textContent,$('start').textContent]=copy}
  if(next!=='pause')void saveBest();
}
function start(){
  if(mode==='run')return;
  if(mode!=='pause')game.reset();
  last=acc=0;mode='run';direction=undefined;score();
  $('pause').disabled=false;$('overlay').hidden=true;paint();frame=requestAnimationFrame(loop);
}
function steer(e){
  const x=e.clientX-drag.x,y=e.clientY-drag.y,r=Math.hypot(x,y),limit=drag.r;
  stick.style.setProperty('--dx',(r>limit?x*limit/r:x)+'px');
  stick.style.setProperty('--dy',(r>limit?y*limit/r:y)+'px');
  direction=r>=9?Math.atan2(y,x):undefined;
}
pad.addEventListener('pointerdown',e=>{
  if(drag||mode!=='run')return;
  e.preventDefault();pad.setPointerCapture(e.pointerId);
  const b=pad.getBoundingClientRect();drag={id:e.pointerId,x:b.x+b.width/2,y:b.y+b.height/2,r:b.width*.29};steer(e);
});
pad.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId)steer(e)});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(ev,e=>{if(drag?.id===e.pointerId){direction=undefined;center()}});
window.addEventListener('keydown',e=>{
  const key=e.key.length===1?e.key.toLowerCase():e.key;
  if(key===' '&&!e.target.closest?.('button')){e.preventDefault();if(mode==='run')overlay('pause');else start()}
  else if(Object.hasOwn(arrows,key)){e.preventDefault();if(mode!=='run'&&mode!=='pause')start();if(mode==='run')direction=arrows[key]}
});
const pause=()=>{if(mode==='run')overlay('pause')};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
addEventListener('pagehide',pause);
$('pause').onclick=pause;$('start').onclick=start;
new ResizeObserver(fit).observe(arena);
app.data.get().then(d=>{if(d?.ok&&Number.isFinite(d.value?.best)){best=Math.max(best,d.value.best);$('best').textContent=best}}).catch(()=>{});
