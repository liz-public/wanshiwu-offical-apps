import {shift,validDay} from './shared/health.js';
import {delta} from './shared/app.js';

export const intervalOf=t=>Number.isInteger(t.interval)&&t.interval>=1&&t.interval<=365?t.interval:1;
export function nextDue(task,actual){
  const fixed=task.rule==='fixed'&&validDay(task.due);
  const from=fixed?task.due:actual,n=intervalOf(task);
  if(task.repeat!=='monthly'){
    const step=(task.repeat==='weekly'?7:1)*n;
    return shift(from,step*Math.max(1,1+Math.floor(delta(actual,from)/step)));
  }
  const anchor=fixed&&validDay(task.anchor)?task.anchor:from,last=+anchor.slice(8);
  const month=s=>+s.slice(0,4)*12+Number(s.slice(5,7))-1;
  function at(k){
    const x=new Date(from.slice(0,7)+'-01T00:00:00Z');x.setUTCMonth(x.getUTCMonth()+k*n);
    x.setUTCDate(Math.min(last,new Date(Date.UTC(x.getUTCFullYear(),x.getUTCMonth()+1,0)).getUTCDate()));
    return x.toISOString().slice(0,10);
  }
  let k=Math.max(1,Math.floor((month(actual)-month(from))/n));
  if(at(k)<=actual)k++;
  return at(k);
}
