/* Direct sailing on top of the tide sim.
   The sim owns the water plane. This owns the boat, the hold, and the yard. */
var TKSail=(function(){
var ENGINE=[
  {speed:10.5,accel:6.6,name:'Lug sail'},
  {speed:13,accel:8.2,name:'Gaff sail'},
  {speed:15.5,accel:10,name:'Cutter'},
  {speed:18,accel:12,name:'Racer'}
];
var HOLDS=[4,7,11,16];
var DRAFTS=[1.08,0.72,0.46,0.28];
var COSTS={
  engine:[50,110,190],
  hold:[40,95,170],
  hull:[60,130,220]
};
var GOAL=500;
var RING=6;
var CRATE_R=3.35;
var CHEST_R=4.05;
var HOT=1.02;

function clamp(v,a,b){return v<a?a:v>b?b:v}
function clamp01(v){return clamp(v,0,1)}
function hypot(x,y){return Math.sqrt(x*x+y*y)}

function harborOf(level,core){
  var n=0,x=0,y=0;
  for(var i=0;i<core.N;i++)if(level.harbor[i]){
    var c=i%core.C,r=(i/core.C)|0;
    x+=(c+0.5)*core.DX;y+=(r+0.5)*core.DX;n++;
  }
  return n?{x:x/n,y:y/n}:{x:40,y:80};
}

function apply(run){
  var e=ENGINE[run.tiers.engine];
  run.maxSp=e.speed;
  run.accel=e.accel;
  run.cap=HOLDS[run.tiers.hold];
  run.draft=DRAFTS[run.tiers.hull];
}

function publish(run){
  var st=run.st;
  st.sail=true;
  st.loot=run.loot;
  st.hold=run.hold;
  st.engineTier=run.tiers.engine;
  st.hullTier=run.tiers.hull;
  st.boosting=run.boostT>0;
  st.cap=run.cap;
}

function tierOf(saved,key){
  var n=saved&&saved.tiers?saved.tiers[key]:0;
  n=n|0;
  if(n<0)n=0;
  if(n>3)n=3;
  return n;
}

function create(level,core,saved){
  saved=saved||{};
  var st=core.newState(level);
  var run={
    st:st,
    gold:Math.max(0,isFinite(saved.gold)?saved.gold:0),
    earned:Math.max(0,isFinite(saved.earned)?saved.earned:0),
    tiers:{engine:tierOf(saved,'engine'),hold:tierOf(saved,'hold'),hull:tierOf(saved,'hull')},
    loot:[],
    hold:[],
    port:harborOf(level,core),
    ring:level.portRadius||RING,
    inRing:false,
    wasInRing:false,
    groundedT:0,
    shallow:0,
    scraping:false,
    boostT:0,
    boostCd:0,
    boostHeld:false,
    cycle:Math.floor((st.t+1e-4)/(level.tidePeriod||52)),
    milestone:!!saved.milestone,
    fullPing:false,
    events:[]
  };
  if(run.milestone)run.earned=Math.max(run.earned,GOAL);
  (level.crates||[]).forEach(function(c,i){
    var p=core.center(c.c,c.r);
    run.loot.push({id:'c'+i,kind:'crate',x:p.x,z:p.y,value:c.value|0,alive:true,hot:true,flying:false,flyT:0,bed:0});
  });
  (level.wrecks||[]).forEach(function(w,i){
    var p=core.center(w.c,w.r);
    var g=core.sample(st,p.x,p.y).ground;
    run.loot.push({id:'w'+i,kind:'chest',x:p.x,z:p.y,value:w.value|0,alive:true,hot:false,flying:false,flyT:0,bed:g,yaw:w.yaw||0});
  });
  apply(run);
  syncHot(run);
  publish(run);
  return run;
}

function syncHot(run){
  var L=run.st.L;
  for(var i=0;i<run.loot.length;i++){
    var it=run.loot[i];
    it.hot=it.kind==='chest'?(L-it.bed)<HOT:true;
  }
}

function syncCycle(run,level){
  var period=level.tidePeriod||52;
  var cycle=Math.floor((run.st.t+1e-4)/period);
  if(cycle===run.cycle)return;
  run.cycle=cycle;
  for(var i=0;i<run.loot.length;i++){
    var it=run.loot[i];
    it.alive=true;
    it.flying=false;
    it.flyT=0;
  }
  run.events.push({type:'cycle',n:cycle});
}

function depth(st,core,x,y){return core.depthAt(st,x,y)}

function clearance(st,core,x,y){
  var d=depth(st,core,x,y);
  d=Math.min(d,depth(st,core,x+0.9,y),depth(st,core,x-0.9,y));
  d=Math.min(d,depth(st,core,x,y+0.9),depth(st,core,x,y-0.9));
  return d;
}

function gradient(st,core,x,y){
  var h=1.3;
  var gx=depth(st,core,x+h,y)-depth(st,core,x-h,y);
  var gy=depth(st,core,x,y+h)-depth(st,core,x,y-h);
  var l=hypot(gx,gy);
  if(l<0.04)return {x:0,y:0};
  return {x:gx/l,y:gy/l};
}

function clampBoat(b,core){
  var min=core.DX*0.7;
  var maxX=core.DX*(core.C-0.7);
  var maxY=core.DX*(core.R-0.7);
  if(b.x<min){b.x=min;if(b.vx<0)b.vx=0}
  if(b.x>maxX){b.x=maxX;if(b.vx>0)b.vx=0}
  if(b.y<min){b.y=min;if(b.vy<0)b.vy=0}
  if(b.y>maxY){b.y=maxY;if(b.vy>0)b.vy=0}
}

function tryMove(run,core,dt){
  var st=run.st,b=st.boats[0],draft=run.draft;
  var minC=draft*0.5;
  var nx=b.x+b.vx*dt,ny=b.y+b.vy*dt;
  if(clearance(st,core,nx,ny)>=minC){b.x=nx;b.y=ny;clampBoat(b,core);return}
  var g=gradient(st,core,b.x,b.y);
  var into=b.vx*-g.x+b.vy*-g.y;
  if(into>0){b.vx+=g.x*into;b.vy+=g.y*into}
  var slip=Math.max(0,1-1.6*dt);
  b.vx*=slip;b.vy*=slip;
  var sx=b.x+b.vx*dt,sy=b.y+b.vy*dt;
  if(clearance(st,core,sx,sy)>=minC*0.92){b.x=sx;b.y=sy;clampBoat(b,core);return}
  if(clearance(st,core,b.x+b.vx*dt,b.y)>=minC*0.88)b.x+=b.vx*dt;else b.vx*=0.42;
  if(clearance(st,core,b.x,b.y+b.vy*dt)>=minC*0.88)b.y+=b.vy*dt;else b.vy*=0.42;
  if(clearance(st,core,b.x,b.y)<draft*0.3){b.x+=g.x*3.4*dt;b.y+=g.y*3.4*dt}
  clampBoat(b,core);
}

function drive(run,input,dt,core){
  var b=run.st.boats[0];
  var throttle=clamp(input.throttle||-0,-1,1);
  var steer=clamp(input.steer||0,-1,1);
  var draft=run.draft;
  var fx=Math.sin(b.hd),fz=Math.cos(b.hd);
  var bow=depth(run.st,core,b.x+fx*2.15,b.y+fz*2.15);
  var center=depth(run.st,core,b.x,b.y);
  var gate=draft*0.9;
  var pen=0;
  if(throttle>0&&bow<gate){
    pen=clamp01((gate-bow)/0.55);
    throttle*=1-pen;
  }
  var shallow=center<draft?clamp01((draft-center)/draft):0;
  if(pen>0.25)shallow=Math.max(shallow,pen);
  run.shallow=shallow;
  var was=run.scraping;
  run.scraping=shallow>0.2;
  if(run.scraping&&!was)run.events.push({type:'scrape'});

  var boosting=run.boostT>0;
  var cap=run.maxSp*(boosting?1.34:1);
  var driveAmt=throttle>=0?throttle:throttle*0.62;
  var target=driveAmt*cap*(1-shallow*0.72);
  var rate=Math.abs(throttle)>0.08?run.accel:run.accel*0.36;
  b.sp+=(target-b.sp)*(1-Math.exp(-rate*dt));
  var over=cap+1.4;
  if(b.sp>over)b.sp=over;
  if(b.sp<-cap*0.62)b.sp=-cap*0.62;

  var turn=(2.15+Math.min(0.65,Math.abs(b.sp)*0.045))*(0.78+0.22*Math.min(1,Math.abs(b.sp)/4));
  b.hd-=steer*turn*dt;

  fx=Math.sin(b.hd);fz=Math.cos(b.hd);
  var tx=fx*b.sp,ty=fz*b.sp;
  var vk=1-Math.exp(-3.5*dt);
  b.vx+=(tx-b.vx)*vk;
  b.vy+=(ty-b.vy)*vk;
  if(center<draft*0.82){
    var g=gradient(run.st,core,b.x,b.y);
    var push=Math.min(16,(draft*0.82-center)*8);
    b.vx+=g.x*push*dt;
    b.vy+=g.y*push*dt;
  }
  tryMove(run,core,dt);
  center=depth(run.st,core,b.x,b.y);
  b.grounded=center<0.26;
  var sp=hypot(b.vx,b.vy);
  if(center<0.32&&sp<0.85)run.groundedT+=dt;
  else run.groundedT=Math.max(0,run.groundedT-dt*3);
}

function collect(run){
  var b=run.st.boats[0];
  var nearFull=false;
  for(var i=0;i<run.loot.length;i++){
    var it=run.loot[i];
    if(!it.alive||!it.hot||it.flying)continue;
    var dx=it.x-b.x,dz=it.z-b.y;
    var r=it.kind==='chest'?CHEST_R:CRATE_R;
    if(dx*dx+dz*dz>r*r)continue;
    if(run.hold.length>=run.cap){nearFull=true;continue}
    it.alive=false;
    it.flying=true;
    it.flyT=0;
    it.fromX=it.x;
    it.fromZ=it.z;
    run.hold.push({kind:it.kind,value:it.value});
    run.events.push({type:'pop',value:it.value,kind:it.kind,x:it.x,z:it.z});
  }
  if(nearFull&&!run.fullPing){
    run.fullPing=true;
    run.events.push({type:'full'});
  }
  if(!nearFull)run.fullPing=false;
}

function touchPort(run){
  var b=run.st.boats[0];
  var dx=b.x-run.port.x,dy=b.y-run.port.y;
  var inside=dx*dx+dy*dy<run.ring*run.ring;
  run.inRing=inside;
  if(!inside){run.wasInRing=false;return}
  if(run.wasInRing)return;
  run.wasInRing=true;
  if(!run.hold.length)return;
  var sum=0;
  for(var i=0;i<run.hold.length;i++)sum+=run.hold[i].value|0;
  run.hold.splice(0,run.hold.length);
  run.gold+=sum;
  run.earned+=sum;
  run.events.push({type:'bank',amount:sum,x:b.x,z:b.y});
  if(!run.milestone&&run.earned>=GOAL){
    run.milestone=true;
    run.events.push({type:'milestone',earned:run.earned});
  }
  run.events.push({type:'yard'});
}

function boost(run,input,dt){
  var want=!!(input&&input.boost);
  var throttle=input&&input.throttle||0;
  if(want&&!run.boostHeld&&run.boostCd<=0&&throttle>0.2){
    run.boostT=0.48;
    run.boostCd=2.7;
    run.st.boats[0].sp+=3.4;
    run.events.push({type:'boost'});
  }
  run.boostHeld=want;
  if(run.boostT>0)run.boostT-=dt;
  if(run.boostCd>0)run.boostCd-=dt;
}

function step(run,input,dt,core,level){
  if(!(dt>0))return [];
  dt=Math.min(0.05,dt);
  input=input||{};
  core.step(level,run.st,dt);
  syncCycle(run,level);
  syncHot(run);
  boost(run,input,dt);
  var sub=dt*0.5;
  drive(run,input,sub,core);
  drive(run,input,sub,core);
  collect(run);
  touchPort(run);
  publish(run);
  return drain(run);
}

function drain(run){
  var ev=run.events.slice();
  run.events.length=0;
  return ev;
}

function seek(run,seconds,core,level){
  var left=Math.max(0,seconds);
  while(left>1e-6){
    var dt=Math.min(0.05,left);
    core.step(level,run.st,dt);
    left-=dt;
  }
  syncCycle(run,level);
  syncHot(run);
  publish(run);
}

function buy(run,id){
  var costs=COSTS[id];
  if(!costs)return {ok:false,reason:'bad'};
  var tier=run.tiers[id]|0;
  if(tier>=3)return {ok:false,reason:'max',tier:tier};
  var cost=costs[tier];
  if(run.gold<cost)return {ok:false,reason:'gold',cost:cost,tier:tier};
  run.gold-=cost;
  run.tiers[id]=tier+1;
  apply(run);
  publish(run);
  return {ok:true,id:id,cost:cost,tier:run.tiers[id],gold:run.gold};
}

function tow(run){
  var b=run.st.boats[0];
  b.x=run.port.x;
  b.y=run.port.y;
  b.vx=0;b.vy=0;b.sp=0;
  b.hd=Math.PI;
  b.grounded=false;
  run.groundedT=0;
  run.shallow=0;
  run.wasInRing=false;
  run.inRing=false;
  touchPort(run);
  run.events.push({type:'tow'});
  publish(run);
  return drain(run);
}

function snapshot(run){
  return {
    gold:run.gold,
    earned:run.earned,
    milestone:run.milestone,
    tiers:{engine:run.tiers.engine,hold:run.tiers.hold,hull:run.tiers.hull}
  };
}

return {
  ENGINE:ENGINE,HOLDS:HOLDS,DRAFTS:DRAFTS,COSTS:COSTS,GOAL:GOAL,
  create:create,step:step,seek:seek,buy:buy,tow:tow,snapshot:snapshot
};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=TKSail;
