import {$,day,esc,store,replaceRow} from './app.js';
export const shift=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
export function clock(d=new Date()){return [d.getHours(),d.getMinutes()].map(s=>String(s).padStart(2,'0')).join(':')}
export const validTime=s=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s||'');
export const validDay=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function pastDate(s){if(!validDay(s)||s>day())throw Error('日期不能晚于今天');return s}
export function amount(raw,{min=0,max=1e7}={}){
  const n=Number(raw);if(raw===''||raw==null||!Number.isFinite(n)||n<min||n>max)throw Error('数值超出范围');return n;
}
export const toggle=(name,label,value)=>'<label class="toggle"><span>'+esc(label)+'</span><input role="switch" type="checkbox" name="'+name+'"'+(value?' checked':'')+'><i></i></label>';
export const stat=(label,value,detail='')=>'<div class="stat"><small>'+esc(label)+'</small><p class="metric medium">'+value+'</p>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</div>';
export function page(render){
  const db=store();let undo,notice='',loading=false;
  const update=(s,f)=>{notice=s;undo=f;render()};
  return {db,update,
    feedback:()=>notice?'<div class="notice row"><span>'+esc(notice)+'</span>'+(undo?'<button type="button" data-undo>撤销</button>':'')+'</div>':'',
    async reverse(){if(!undo)return;const f=undo;undo=null;try{await f();update('已撤销')}catch(e){update(e.message)}},
    async load(){if(loading)return;loading=true;$('#reload').disabled=true;$('#status').textContent='正在读取…';try{await db.load();$('#status').textContent='';render()}catch(e){$('#status').textContent=e.message;}finally{loading=false;$('#reload').disabled=false}},
    async save(collection,old,next,message){
      if(old)await db.change(v=>replaceRow(v,collection,old.id,next));else await db.append(collection,next);
      update(message,()=>db.change(v=>{
        if(old&&next)replaceRow(v,collection,old.id,old);
        else if(next)replaceRow(v,collection,next.id,null);
        else (v[collection]??=[]).push(old);
      }));
    }};
}
