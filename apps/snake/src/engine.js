export const WIDTH=360,HEIGHT=465,R=9,STEP=1/120;
const MAX_TURN=4.3,SPACING=4,MAX_POINTS=450,TAU=2*Math.PI;
const nearest=(a,b)=>((a-b+3*Math.PI)%TAU)-Math.PI;
const dist2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;

export function createGame(random=Math.random){
  let head,heading,food,score,targetLength,carried,points,reason;
  function reset(){
    head={x:128,y:233};heading=0;score=0;reason='';targetLength=13;carried=0;
    points=Array.from({length:targetLength},(_,i)=>({x:head.x-(targetLength-i)*SPACING,y:head.y}));
    food={x:230,y:233};
  }
  function spawn(){
    const legal=p=>dist2(p,head)>48**2&&points.every(t=>dist2(t,p)>21**2);
    for(let i=0;i<64;i++){
      const p={x:22+(WIDTH-44)*random(),y:22+(HEIGHT-44)*random()};
      if(legal(p))return p;
    }
    for(let y=22;y<HEIGHT-20;y+=18)for(let x=22;x<WIDTH-20;x+=18)if(legal({x,y}))return {x,y};
    return null;
  }
  function step(desired){
    if(reason)return null;
    if(Number.isFinite(desired)){
      const turn=nearest(desired,heading);
      heading=nearest(heading+Math.max(-MAX_TURN*STEP,Math.min(MAX_TURN*STEP,turn)),0);
    }
    const distance=Math.min(184,105+score*.27)*STEP,dx=Math.cos(heading)*distance,dy=Math.sin(heading)*distance;
    if(carried+distance>=SPACING){
      const f=(SPACING-carried)/distance;
      points.push({x:head.x+dx*f,y:head.y+dy*f});carried-=SPACING;
    }
    carried+=distance;head.x+=dx;head.y+=dy;
    if(head.x<R||head.x>WIDTH-R||head.y<R||head.y>HEIGHT-R){reason='wall';return reason}
    for(let i=0;i<points.length-12;i++)if(dist2(head,points[i])<(R*1.58)**2){reason='body';return reason}
    let event=null;
    if(food&&dist2(head,food)<(R+8)**2){score+=10;targetLength=Math.min(MAX_POINTS,targetLength+5);food=spawn();event='eat';if(!food){reason='clear';return reason}}
    if(points.length>targetLength)points.shift();
    return event;
  }
  reset();
  return {reset,step,get head(){return head},get heading(){return heading},get food(){return food},get points(){return points},get score(){return score}};
}
