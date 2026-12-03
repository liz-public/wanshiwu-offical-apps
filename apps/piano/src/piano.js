const root=document.querySelector('#keys'),note=document.querySelector('#note'),labels=document.querySelector('#labels');
const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const controls='awsedftgyhujk',keys=new Map(),voices=new Map(),inputs=new Map();
let audio,bus,whiteCount=0;
for(let midi=48;midi<=83;midi++){
  const pc=midi%12,isBlack=names[pc].includes('♯'),name=names[pc]+(Math.floor(midi/12)-1),b=document.createElement('button');
  b.className='key '+(isBlack?'black':pc===0?'white named':'white');
  b.type='button';b.dataset.midi=midi;b.setAttribute('aria-label',name);
  if(isBlack)b.style.setProperty('--boundary',whiteCount);else whiteCount++;
  const label=document.createElement('span');label.setAttribute('aria-hidden','true');label.textContent=name;b.append(label);
  keys.set(midi,b);root.append(b);
}
function enableSound(){
  if(!audio){
    const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('音频不可用');
    audio=new Audio();bus=audio.createGain();bus.gain.value=.42;
    const limit=audio.createDynamicsCompressor();limit.threshold.value=-14;bus.connect(limit).connect(audio.destination);
  }
  if(audio.state!=='running')void audio.resume().catch(()=>{note.textContent='音频未启动，请再按一次琴键'});
}
function play(midi){
  const t=audio.currentTime,f=440*2**((midi-69)/12),voice=audio.createGain(),oscs=[];
  voice.gain.setValueAtTime(1,t);voice.connect(bus);
  for(const [partial,gain,end] of [[1,.23,2.8],[2.001,.098,1.35],[3.004,.045,.68],[4.008,.021,.32]]){
    const o=audio.createOscillator(),env=audio.createGain();
    o.frequency.value=f*partial;env.gain.setValueAtTime(.0001,t);
    env.gain.exponentialRampToValueAtTime(gain,t+.005);
    env.gain.exponentialRampToValueAtTime(.0001,t+end);
    o.connect(env).connect(voice);o.start(t);o.stop(t+end+.02);oscs.push(o);
  }
  oscs[0].onended=()=>voice.disconnect();
  return ()=>{
    const end=audio.currentTime;voice.gain.setTargetAtTime(0,end,.032);
    for(const osc of oscs){try{osc.stop(Math.min(end+.23,t+2.82))}catch{}}
  };
}
function lift(input){
  const midi=inputs.get(input);if(!midi)return;
  inputs.delete(input);
  if([...inputs.values()].includes(midi))return;
  keys.get(midi).classList.remove('pressed');voices.get(midi)?.();voices.delete(midi);
  if(!inputs.size)note.textContent='三八度 · 多指可弹';
}
function strike(input,midi){
  if(inputs.get(input)===midi)return;
  lift(input);
  if(!keys.has(midi))return;
  const sounding=[...inputs.values()].includes(midi);inputs.set(input,midi);
  keys.get(midi).classList.add('pressed');
  note.textContent=[...new Set(inputs.values())].map(n=>keys.get(n).getAttribute('aria-label')).join(' · ');
  try{enableSound();if(!sounding)voices.set(midi,play(midi))}catch{note.textContent='当前不能播放音频'}
}
const at=(x,y)=>Number(document.elementFromPoint(x,y)?.closest('[data-midi]')?.dataset.midi);
root.addEventListener('pointerdown',e=>{e.preventDefault();root.setPointerCapture(e.pointerId);strike(e.pointerId,at(e.clientX,e.clientY))});
root.addEventListener('pointermove',e=>{if(root.hasPointerCapture(e.pointerId))strike(e.pointerId,at(e.clientX,e.clientY))});
for(const type of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(type,e=>lift(e.pointerId));
root.addEventListener('click',e=>{if(e.detail!==0)return;const b=e.target.closest('[data-midi]');if(!b)return;const input='tap:'+b.dataset.midi;strike(input,+b.dataset.midi);setTimeout(()=>lift(input),180)});
addEventListener('keydown',e=>{if(e.repeat||e.metaKey||e.ctrlKey||e.altKey)return;const i=controls.indexOf(e.key.toLowerCase());if(i<0)return;e.preventDefault();strike('keyboard:'+e.code,60+i)});
addEventListener('keyup',e=>lift('keyboard:'+e.code));
function stop(){for(const input of [...inputs.keys()])lift(input)}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
addEventListener('pagehide',stop);addEventListener('blur',stop);
labels.onclick=()=>{const show=labels.getAttribute('aria-pressed')==='false';labels.setAttribute('aria-pressed',String(show));root.classList.toggle('hide-names',!show)};
