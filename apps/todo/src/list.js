import {$,esc,id,day,groupBy,button,tabs,field,select,pair,empty,addButton,text,sheet,trimFields} from './shared/app.js';
import {page,toggle,shift,validDay,pastDate,amount} from './shared/health.js';
import {intervalOf,nextDue} from './recurrence.js';

const repeatOptions=[['daily','天'],['weekly','周'],['monthly','月']],rules=[['fixed','固定日历'],['rolling','完成日滚动']];
let tab='today',group=null,selected=null,busy=false;
const ui=page(render),rows=()=>ui.db.rows('tasks');
const logs=t=>Array.isArray(t.completed)?t.completed:[];
const cadence=t=>t.repeat==='once'?'单次':'每 '+intervalOf(t)+' '+(repeatOptions.find(x=>x[0]===t.repeat)?.[1]??'天');
const groups=()=>[...new Set(rows().map(x=>x.group||''))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
const filtered=()=>rows().filter(t=>group===null||(t.group||'')===group);
const allDone=a=>a.flatMap(t=>logs(t).flatMap((l,i)=>validDay(l.date)?[{t,l,i}]:[]));
const when=d=>validDay(d)?d.slice(5).replace('-', ' 月 ')+' 日':'未指定';
const ring=(n,total)=>{const arc=182.2*n/Math.max(1,total);return '<svg class="today-ring" viewBox="0 0 74 74" aria-label="今天已完成 '+n+' 项"><circle cx="37" cy="37" r="29" stroke="var(--soft)"/><circle cx="37" cy="37" r="29" stroke="var(--strong)" stroke-dasharray="'+arc+' 182.2" transform="rotate(-90 37 37)"/><text x="37" y="36" font-size="20">'+n+'</text><text x="37" y="49" font-size="10">已完成</text></svg>'}
const check='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4 10-9" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5"/></svg>';
function taskRow(t){
  return '<div class="task-row"><button class="check" type="button" aria-label="完成 '+esc(t.title)+'" data-finish="'+esc(t.id)+'" '+(busy?'disabled':'')+'><i></i></button><button class="task-main" type="button" data-task="'+esc(t.id)+'"><div><b>'+esc(t.title)+'</b><small>'+esc([t.group,t.repeat!=='once'?cadence(t):'',validDay(t.due)&&t.due!==day()?when(t.due):''].filter(Boolean).join(' · '))+'</small></div><span>›</span></button></div>';
}
function eventRow({t,l,i},inside=false){
  return '<div class="task-row"><span class="check finished">'+check+'</span><button type="button" class="task-main" data-task="'+esc(t.id)+'"'+(inside?' data-log="'+i+'"':'')+'><div><b>'+esc(inside?l.date:t.title)+'</b><small>'+esc(inside?(l.due?'原计划 '+l.due:'未记录原计划日期'):[t.group,cadence(t)].filter(Boolean).join(' · '))+'</small></div><span>'+(inside?'纠正':'›')+'</span></button></div>';
}
function history(records){
  const days=Array.from({length:7},(_,i)=>shift(day(),i-6)),max=Math.max(1,...days.map(d=>records.filter(x=>x.l.date===d).length));
  const counts=days.map(d=>records.filter(x=>x.l.date===d).length),done=counts.reduce((a,b)=>a+b,0),used=counts.filter(c=>c>0).length;
  return '<section class="panel week-progress"><div class="row"><h3>最近 7 天</h3><b>'+done+' 次完成</b></div><div class="bars" aria-label="每天完成次数">'+days.map((d,i)=>'<div><b>'+counts[i]+'</b><div class="bar-cell"><i style="height:'+Math.max(3,100*counts[i]/max)+'%"></i></div><small>'+d.slice(5)+'</small></div>').join('')+'</div><small>'+used+' / 7 天有完成记录</small></section>'+
    ([...groupBy(records.slice().sort((a,b)=>b.l.date.localeCompare(a.l.date)||(b.l.at??'').localeCompare(a.l.at??'')),x=>x.l.date)].map(([d,a])=>'<div><div class="row heading"><h3>'+when(d)+'</h3><small>'+a.length+' 次</small></div><section class="panel task-list">'+a.map(x=>eventRow(x)).join('')+'</section></div>').join('')||empty('完成后的事项会按实际完成日出现在这里。'));
}
function render(){
  const t=rows().find(x=>x.id===selected);
  if(t){
    $('#app').innerHTML=ui.feedback()+'<div class="stack section"><div class="row">'+button('‹ 返回待办','back','','quiet')+button('编辑事项','edit')+'</div><h2 class="task-title">'+esc(t.title)+'</h2><div class="panel stack"><small>'+esc([t.group,cadence(t),t.repeat==='once'?'':t.rule==='fixed'?'固定日历':'完成日滚动'].filter(Boolean).join(' · '))+'</small><div class="row"><div><small>'+(t.done?'完成状态':'下次到期')+'</small><p class="metric medium">'+(t.done?'已完成':when(t.due))+'</p></div>'+(t.done?button('恢复为待办','reopen'):button('完成这一次','finish',t.id,'primary'))+'</div>'+(t.note?'<p>'+esc(t.note)+'</p>':'')+'</div><h3>完成历史</h3><div class="panel task-list">'+(logs(t).map((l,i)=>({t,l,i})).sort((a,b)=>b.l.date.localeCompare(a.l.date)).map(x=>eventRow(x,true)).join('')||empty('尚无完成记录。'))+'</div></div>';
    return;
  }
  const a=filtered(),done=allDone(a),today=day(),pending=a.filter(x=>!x.done).sort((x,y)=>(x.due||'9999').localeCompare(y.due||'9999')),due=pending.filter(x=>x.due&&x.due<=today).length,n=done.filter(x=>x.l.date===today).length;
  const view=tab==='history'?history(done):[
    ['已逾期',t=>t.due&&t.due<today],['今天',t=>t.due===today],['即将到来',t=>t.due>today],['未指定日期',t=>!t.due]
  ].filter(([title])=>tab==='all'||title!=='即将到来').map(([title,fn])=>{
    const a=pending.filter(fn);return a.length?'<div><div class="row heading"><h3 class="'+(title==='已逾期'?'warn':'')+'">'+title+'</h3><small>'+a.length+' 项</small></div><section class="panel task-list">'+a.map(taskRow).join('')+'</section></div>':'';
  }).join('')||empty('当前没有待处理的事项。');
  $('#app').innerHTML='<div class="panel tint hero row section"><div><small>'+new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long'}).format(new Date())+'</small><h2>'+(due?'今天还有 '+due+' 件到期待办':'今天没有待处理的到期事项')+'</h2></div>'+ring(n,due+n)+'</div>'+
    tabs([['today','今天'],['all','全部'],['history','历史']],tab)+ui.feedback()+
    (groups().length?'<nav class="chiprow stack-tabs" aria-label="待办分组">'+[['all','全部',null],...groups().map((x,i)=>[i,x||'未分组',x])].map(([i,l,v])=>'<button type="button" data-group="'+i+'" aria-pressed="'+(group===v)+'">'+esc(l)+'</button>').join('')+'</nav>':'')+
    '<div class="stack">'+view+'</div>'+(tab==='history'?'':'<form id="quick" class="row section"><input type="text" name="title" placeholder="随手记一件事…" aria-label="快速记录待办" maxlength="80" required><button type="submit" class="primary">添加</button><button type="button" data-configure>配置</button></form>')+addButton('新增待办');
  const q=$('#quick');if(q)q.onsubmit=async e=>{
    e.preventDefault();const title=q.elements.title.value.trim();if(!title||busy)return;
    busy=true;q.querySelector('[type=submit]').disabled=true;
    try{await ui.save('tasks',null,trimFields({id:id(),title,repeat:'once',due:tab==='today'?day():undefined,group:group??undefined}),'已添加待办')}
    catch(err){ui.update(err.message);$('#quick').elements.title.value=title}
    finally{busy=false;const b=$('#quick [type=submit]');if(b)b.disabled=false}
  };
}
async function finish(t){
  if(!t||busy||t.done)return;
  busy=true;
  const done=t.repeat==='once',actual=day(),due=t.due,now=new Date().toISOString();
  const next={...t,done,completed:[...logs(t),trimFields({date:actual,at:now,due})]};
  if(!done){next.due=nextDue(t,actual);if(t.rule==='fixed'&&!t.anchor)next.anchor=validDay(due)?due:actual}
  try{await ui.save('tasks',t,next,done?'已完成':'已完成 · 下次 '+when(next.due))}
  catch(e){ui.update(e.message)}finally{busy=false;render()}
}
function edit(old,prefill=''){
  let draft={title:prefill,group:group??'',due:tab==='today'?day():'',repeat:'once',interval:1,rule:'rolling',...old};
  const repeated=()=>draft.repeat!=='once';
  function main(){
    const preset=groups().filter(Boolean),known=preset.includes(draft.group);
    sheet({title:old?'编辑待办':'新增待办',body:field('title','要做什么？',draft.title,'text','maxlength="80" required')+
      pair(field('due','到期日期',draft.due,'date'),select('group','分组',[['','未分组'],...preset.map((g,i)=>['g'+i,g]),['new','新建分组…']],known?'g'+preset.indexOf(draft.group):draft.group?'new':''))+
      '<div data-new-group>'+field('newGroup','新分组名称',draft.group,'text','maxlength="24"')+'</div>'+toggle('repeats','重复待办',repeated())+
      '<div class="sheet-links">'+button(repeated()?cadence(draft)+' · '+(draft.rule==='fixed'?'固定日历':'完成日滚动'):'重复规则','recurrence')+button(draft.note?'查看备注':'添加备注','note')+'</div>',
      bind:()=>{const f=$('#sheet-form'),s=f.elements.group,g=f.elements.newGroup,r=f.elements.repeats,due=f.elements.due;
        const sync=()=>{g.parentElement.parentElement.hidden=s.value!=='new';g.required=s.value==='new';due.required=r.checked;f.querySelector('[data-recurrence]').hidden=!r.checked};
        const remember=()=>{draft={...draft,title:f.elements.title.value,due:due.value,group:s.value==='new'?g.value:preset[+s.value.slice(1)]&&s.value?preset[+s.value.slice(1)]:'',repeat:r.checked?(repeated()?draft.repeat:'daily'):'once'}};
        s.onchange=sync;r.onchange=()=>{if(r.checked&&!due.value)due.value=day();if(r.checked&&!repeated())draft.repeat='daily';if(!r.checked)draft.repeat='once';f.querySelector('[data-recurrence]').textContent= cadence(draft)+' · '+(draft.rule==='fixed'?'固定日历':'完成日滚动');sync()};
        f.querySelector('[data-recurrence]').onclick=()=>{remember();recurrence()};f.querySelector('[data-note]').onclick=()=>{remember();note()};sync();
      },
      remove:old?async()=>{selected=null;await ui.save('tasks',old,null,'已删除事项和完成历史')}:undefined,
      save:async d=>{
        const name=text(d.group==='new'?d.newGroup:d.group?preset[+d.group.slice(1)]:'',24,d.group==='new');
        const repeat=d.repeats?(repeated()?draft.repeat:'daily'):'once',due=d.due;
        if((due||repeat!=='once')&&!validDay(due))throw Error('请填写有效的到期日期');
        const next=trimFields({id:old?.id??id(),title:text(d.title,80,true),group:name,due,repeat,note:text(draft.note,240),createdAt:old?.createdAt??new Date().toISOString()});
        if(old){if('done'in old)next.done=old.done;if('completed'in old)next.completed=old.completed}
        if(repeat!=='once'){next.interval=intervalOf(draft);next.rule=draft.rule??'rolling';if(next.rule==='fixed')next.anchor=old?.due===due&&old.repeat===repeat&&old.rule==='fixed'?old.anchor||due:due}
        if(!old&&(tab==='history'||due>day()))tab='all';
        await ui.save('tasks',old,next,'待办已保存')
      }});
  }
  function recurrence(){
    sheet({title:'重复规则',body:pair(field('interval','每隔',intervalOf(draft),'number','required min="1" max="365" step="1"'),select('repeat','单位',repeatOptions,draft.repeat))+select('rule','日期规则',rules,draft.rule??'rolling')+'<p class="muted">固定日历按原计划顺延，适合缴费；完成日滚动按实际完成日重新计时，适合清洁或更换耗材。</p>',
      submit:'返回待办',save:d=>{const n=amount(d.interval,{min:1,max:365});if(!Number.isInteger(n))throw Error('请输入整数间隔');draft={...draft,...d,interval:n};main();return true}});
  }
  function note(){sheet({title:'待办备注',body:'<label>备注<textarea name="note" maxlength="240" rows="4">'+esc(draft.note)+'</textarea></label>',submit:'返回待办',save:d=>{draft.note=d.note;main();return true}})}
  main();
}
function correction(t,i){
  const events=logs(t),l=events[i];
  sheet({title:'纠正完成日期',body:field('date','实际完成日期',l.date,'date','required max="'+day()+'"')+'<p class="muted">只修改这条记录，不改变以后到期的日期。</p>',
    save:d=>ui.save('tasks',t,{...t,completed:events.map((l,k)=>k===i?{...l,date:pastDate(d.date)}:l)},'已纠正完成日期')});
}
$('#app').onclick=e=>{
  const d=e.target.closest('button')?.dataset;if(!d)return;const t=rows().find(x=>x.id===selected);
  if(d.tab){tab=d.tab;group=null;render()}else if(d.group!==undefined){group=d.group==='all'?null:groups()[+d.group];render()}
  else if(d.finish)void finish(rows().find(x=>x.id===d.finish));
  else if(d.log!==undefined)correction(t,+d.log);else if(d.task){selected=d.task;render();window.scrollTo(0,0)}
  else if('back'in d){selected=null;render()}else if('edit'in d)edit(t);
  else if('add'in d)edit();else if('configure'in d)edit(null,$('#quick [name=title]').value);else if('undo'in d)void ui.reverse();
  else if('reopen'in d&&t.done&&!busy)void ui.save('tasks',t,{...t,done:false,completed:logs(t).slice(0,-1)},'已恢复待办').catch(e=>ui.update(e.message));
};
$('#reload').onclick=ui.load;void ui.load();
