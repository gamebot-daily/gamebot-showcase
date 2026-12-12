/* Direct sailing on top of the tide sim.
   The sim owns the water plane. This owns the boat, the hold, and the yard.
   Throttle picks a target speed. Holding it ramps up; letting go bleeds
   speed on water drag; reverse is a short gentle cap. Low speed still pivots. */
var TKSail=(function(){
var ENGINE=[
  {speed:6.0,accel:3.5,name:'Lug sail'},
  {speed:7.4,accel:4.3,name:'Gaff sail'},
  {speed:8.8,accel:5.1,name:'Cutter'},
  {speed:10.2,accel:6.0,name:'Racer'}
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

function chartsOf(saved){
  var out=[1,0,0,0];
  var src=saved&&saved.charts;
  if(src&&src.length){
    for(var i=0;i<4;i++)out[i]=src[i]?1:0;
  }
  out[0]=1;
  return out;
}
function bayIndex(saved){
  var charts=chartsOf(saved||{});
  var bay=saved&&isFinite(saved.bay)?saved.bay|0:0;
  if(bay<0||bay>3||!charts[bay])bay=0;
  return bay;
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
    events:[],
    bay:level.index==null?0:level.index|0,
    charts:chartsOf(saved)
  };
  if(!run.charts[run.bay])run.charts[run.bay]=1;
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
  run.obstacles=obstaclesFor(level,core);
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

/* Keel footprint stays in water at least `draft` deep. The raised stem
   may overhang a beach; it must not pass through the dock or a rock. */
var KEEL_FWD=1.55,KEEL_AFT=1.35,KEEL_BEAM=1.12;
var HULL_FWD=4.55,HULL_AFT=2.9,HULL_BEAM=1.32;
var SHORE_ROCKS=[
  [14,78,1.15,0.95],
  [18,86,0.9,0.78],
  [66,84,1.05,0.9],
  [10,28,1.2,1.05],
  [30,54,0.85,0.72],
  [74,24,1.1,0.95]
];

function obstaclesFor(level,core){
  var h=harborOf(level,core);
  var z=h.y-0.2;
  var rocks=[];
  var src=(level&&level.rocks&&level.rocks.length)?level.rocks:SHORE_ROCKS;
  for(var i=0;i<src.length;i++){
    var p=src[i];
    var rad=0.62*Math.max(p[2],p[3])+0.18;
    rocks.push({x:p[0],z:p[1],r:rad});
  }
  return {
    dock:{x0:h.x-14,x1:h.x-1.5,z0:z-1.22,z1:z+1.22},
    rocks:rocks
  };
}

function hullPoints(x,y,hd,fwd,aft,beam){
  var fx=Math.sin(hd),fz=Math.cos(hd);
  var rx=-fz,rz=fx;
  var pts=[
    [x,y],
    [x+fx*fwd,y+fz*fwd],
    [x-fx*aft,y-fz*aft],
    [x+rx*beam,y+rz*beam],
    [x-rx*beam,y-rz*beam]
  ];
  var fs=[0.62,0.62], as=[0.5,0.5], bs=[0.78,-0.78];
  for(var i=0;i<2;i++){
    pts.push([x+fx*fwd*fs[0]+rx*beam*bs[i],y+fz*fwd*fs[0]+rz*beam*bs[i]]);
    pts.push([x-fx*aft*as[0]+rx*beam*bs[i]*0.85,y-fz*aft*as[0]+rz*beam*bs[i]*0.85]);
  }
  return pts;
}

function gradient(st,core,x,y){
  var h=1.3;
  var gx=depth(st,core,x+h,y)-depth(st,core,x-h,y);
  var gy=depth(st,core,x,y+h)-depth(st,core,x,y-h);
  var l=hypot(gx,gy);
  if(l<0.04)return {x:0,y:0};
  return {x:gx/l,y:gy/l};
}

function moveToward(sp,target,dt,rate){
  var diff=target-sp;
  var step=rate*dt;
  if(Math.abs(diff)<=step)return target;
  return sp+(diff>0?step:-step);
}
function dragRate(sp,lin,quad){return lin+quad*Math.abs(sp)}

function clampBoat(b,core){
  var min=core.DX*0.7;
  var maxX=core.DX*(core.C-0.7);
  var maxY=core.DX*(core.R-0.7);
  if(b.x<min){b.x=min;if(b.vx<0)b.vx=0}
  if(b.x>maxX){b.x=maxX;if(b.vx>0)b.vx=0}
  if(b.y<min){b.y=min;if(b.vy<0)b.vy=0}
  if(b.y>maxY){b.y=maxY;if(b.vy>0)b.vy=0}
}

function escapeDir(st,core,x,y){
  var g=gradient(st,core,x,y);
  if(g.x||g.y)return g;
  // Flat shoal: look far enough to see the channel on either side of a reef.
  var best={x:0,y:-1},bd=-1e9;
  var radii=[2.4,4.8,8];
  for(var r=0;r<radii.length;r++){
    for(var k=0;k<12;k++){
      var a=k*Math.PI/6;
      var d=depth(st,core,x+Math.cos(a)*radii[r],y+Math.sin(a)*radii[r]);
      if(d>bd){bd=d;best={x:Math.cos(a),y:Math.sin(a)}}
    }
  }
  return best;
}

function boundsHit(x,y,core){
  var min=core.DX*0.7;
  var maxX=core.DX*(core.C-0.7);
  var maxY=core.DX*(core.R-0.7);
  var nx=0,ny=0,pen=0;
  if(x<min){nx=1;pen=min-x}
  else if(x>maxX){nx=-1;pen=x-maxX}
  if(y<min&&(min-y)>pen){nx=0;ny=1;pen=min-y}
  else if(y>maxY&&(y-maxY)>pen){nx=0;ny=-1;pen=y-maxY}
  if(pen<=0)return null;
  return {pen:pen,nx:nx,ny:ny,soft:pen,solid:true};
}

function dockHit(x,y,dock){
  if(!dock||x<dock.x0||x>dock.x1||y<dock.z0||y>dock.z1)return null;
  var dl=x-dock.x0,dr=dock.x1-x,db=y-dock.z0,dt=dock.z1-y;
  var m=dl,nx=-1,ny=0;
  if(dr<m){m=dr;nx=1;ny=0}
  if(db<m){m=db;nx=0;ny=-1}
  if(dt<m){m=dt;nx=0;ny=1}
  return {pen:m+0.04,nx:nx,ny:ny,soft:m+0.04,solid:true};
}

function rockHit(x,y,rocks){
  var worst=null;
  for(var i=0;i<rocks.length;i++){
    var r=rocks[i];
    var dx=x-r.x,dy=y-r.z,dist=hypot(dx,dy);
    if(dist>=r.r)continue;
    var pen=r.r-dist+0.04;
    var inv=dist>0.05?1/dist:1;
    var hit={pen:pen,nx:(dx*inv)||1,ny:dy*inv,soft:pen,solid:true};
    if(!worst||hit.pen>worst.pen)worst=hit;
  }
  return worst;
}

function consider(worst,hit){
  if(!hit)return worst;
  if(!worst||hit.pen>worst.pen)return hit;
  return worst;
}

function hullHit(st,core,x,y,hd,draft,obs){
  var worst=null;
  var keel=hullPoints(x,y,hd,KEEL_FWD,KEEL_AFT,KEEL_BEAM);
  for(var i=0;i<keel.length;i++){
    var px=keel[i][0],py=keel[i][1];
    var d=depth(st,core,px,py);
    if(d<draft){
      var n=escapeDir(st,core,px,py);
      var deficit=draft-d;
      worst=consider(worst,{
        pen:Math.min(1.2,deficit*1.35+0.03),
        nx:n.x,ny:n.y,soft:deficit,solid:false
      });
    }
    worst=consider(worst,dockHit(px,py,obs.dock));
    worst=consider(worst,rockHit(px,py,obs.rocks));
  }
  var hull=hullPoints(x,y,hd,HULL_FWD,HULL_AFT,HULL_BEAM);
  for(var j=0;j<hull.length;j++){
    worst=consider(worst,dockHit(hull[j][0],hull[j][1],obs.dock));
    worst=consider(worst,rockHit(hull[j][0],hull[j][1],obs.rocks));
    worst=consider(worst,boundsHit(hull[j][0],hull[j][1],core));
  }
  return worst;
}

function stripInto(b,nx,ny){
  var into=-(b.vx*nx+b.vy*ny);
  if(into>0){b.vx+=nx*into;b.vy+=ny*into}
}

function slideOnce(b,st,core,dt,draft,obs){
  var hit=hullHit(st,core,b.x+b.vx*dt,b.y+b.vy*dt,b.hd,draft,obs);
  if(!hit){b.x+=b.vx*dt;b.y+=b.vy*dt;return}
  stripInto(b,hit.nx,hit.ny);
  var slip=Math.max(0,1-1.15*dt);
  b.vx*=slip;b.vy*=slip;
  if(!hullHit(st,core,b.x+b.vx*dt,b.y+b.vy*dt,b.hd,draft,obs)){
    b.x+=b.vx*dt;b.y+=b.vy*dt;return
  }
  if(!hullHit(st,core,b.x+b.vx*dt,b.y,b.hd,draft,obs)){b.x+=b.vx*dt;b.vy*=0.35;return}
  if(!hullHit(st,core,b.x,b.y+b.vy*dt,b.hd,draft,obs)){b.y+=b.vy*dt;b.vx*=0.35;return}
  b.vx*=0.2;b.vy*=0.2;
}

function freeEmbedded(b,st,core,dt,draft,obs){
  var hit=hullHit(st,core,b.x,b.y,b.hd,draft,obs);
  if(!hit||hit.soft<0.06)return;
  var dir=hit.solid?{x:hit.nx,y:hit.ny}:escapeDir(st,core,b.x,b.y);
  var push=Math.min(2.1,0.85+Math.min(hit.soft,1.2)*0.9);
  var nx=b.x+dir.x*push*dt;
  var ny=b.y+dir.y*push*dt;
  var h2=hullHit(st,core,nx,ny,b.hd,draft,obs);
  // A flat shoal does not get deeper in one small step. Keep walking toward
  // the channel as long as the overlap does not grow, and never into a solid.
  if(h2&&h2.solid&&(!hit.solid||h2.soft>hit.soft+0.01))return;
  if(!h2||h2.soft<=hit.soft+0.015){
    b.x=nx;b.y=ny;
    stripInto(b,dir.x,dir.y);
  }
}

function tryMove(run,core,dt){
  var st=run.st,b=st.boats[0],draft=run.draft;
  var obs=run.obstacles;
  if(!obs)obs=obstaclesFor({harbor:st.harbor},core);
  var steps=1;
  var travel=hypot(b.vx,b.vy)*dt;
  if(travel>0.4)steps=Math.ceil(travel/0.4);
  var sub=dt/steps;
  for(var s=0;s<steps;s++)slideOnce(b,st,core,sub,draft,obs);
  freeEmbedded(b,st,core,dt,draft,obs);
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
    // Shed way as the bow meets a shoal, but keep enough throttle to slide.
    throttle*=1-pen*0.65;
  }
  var shallow=center<draft?clamp01((draft-center)/draft):0;
  if(pen>0.25)shallow=Math.max(shallow,pen);
  run.shallow=shallow;
  var was=run.scraping;
  run.scraping=shallow>0.2;
  if(run.scraping&&!was)run.events.push({type:'scrape'});

  var boosting=run.boostT>0;
  // A raised cap the hull accelerates into. No speed kick, so the burst stays steerable.
  var cap=run.maxSp*(boosting?1.22:1);
  var accel=run.accel*(boosting?1.45:1);
  var reverseCap=cap*0.34;
  var target,rate;
  if(throttle>0.04){
    target=throttle*cap*(1-shallow*0.72);
    // Easing the stick (or the boost ending) sheds the extra way on drag,
    // instead of holding the old speed.
    rate=b.sp>target+0.05?dragRate(b.sp-target,2.2,0.45):accel*(0.82+0.18*Math.min(1,throttle));
  }else if(throttle<-0.04){
    target=throttle*reverseCap;
    rate=b.sp>0.12?dragRate(b.sp,6.4,0.22):accel*0.72;
  }else{
    target=0;
    rate=dragRate(b.sp,2.8,0.55);
  }
  b.sp=moveToward(b.sp,target,dt,rate);
  if(Math.abs(b.sp)<0.045&&Math.abs(target)<0.045)b.sp=0;
  if(b.sp>run.maxSp*1.7)b.sp=run.maxSp*1.7;
  if(b.sp<-run.maxSp*0.6)b.sp=-run.maxSp*0.6;

  var asp=Math.abs(b.sp);
  // Helm stays crisp as speed falls, and a near-stop can still pivot onto the dock.
  var turn=1.55+0.9*Math.exp(-asp/2.1);
  b.hd-=steer*turn*dt;

  fx=Math.sin(b.hd);fz=Math.cos(b.hd);
  var tx=fx*b.sp,ty=fz*b.sp;
  var align=3.5+6.4*Math.exp(-asp/1.7);
  var vk=1-Math.exp(-align*dt);
  b.vx+=(tx-b.vx)*vk;
  b.vy+=(ty-b.vy)*vk;
  tryMove(run,core,dt);
  center=depth(run.st,core,b.x,b.y);
  b.grounded=center<draft*0.48;
  var sp=hypot(b.vx,b.vy);
  if(center<draft*0.72&&sp<0.85)run.groundedT+=dt;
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
    run.boostT=0.7;
    run.boostCd=2.6;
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
    tiers:{engine:run.tiers.engine,hold:run.tiers.hold,hull:run.tiers.hull},
    bay:run.bay|0,
    charts:(run.charts||[1,0,0,0]).slice()
  };
}

function unlockChart(run,index,levels){
  if(!levels||!levels[index])return {ok:false,reason:'bad'};
  if(run.charts[index])return {ok:false,reason:'open',index:index};
  var cost=levels[index].unlock|0;
  if(run.gold<cost)return {ok:false,reason:'gold',cost:cost,gold:run.gold};
  run.gold-=cost;
  run.charts[index]=1;
  publish(run);
  return {ok:true,index:index,cost:cost,gold:run.gold};
}

/* Bank whatever is aboard, then hand back a fresh run on the next chart.
   Gold, charts, and hull tiers ride along in the snapshot. */
function depart(run,index,levels,core){
  if(!levels||!levels[index])return {ok:false,reason:'bad'};
  if(!run.charts[index])return {ok:false,reason:'locked'};
  if((run.bay|0)===index)return {ok:false,reason:'here'};
  var banked=0;
  for(var i=0;i<run.hold.length;i++)banked+=run.hold[i].value|0;
  if(banked){
    run.hold.splice(0,run.hold.length);
    run.gold+=banked;
    run.earned+=banked;
    if(!run.milestone&&run.earned>=GOAL)run.milestone=true;
  }
  var snap=snapshot(run);
  snap.bay=index;
  var next=create(levels[index],core,snap);
  return {ok:true,run:next,banked:banked};
}

return {
  ENGINE:ENGINE,HOLDS:HOLDS,DRAFTS:DRAFTS,COSTS:COSTS,GOAL:GOAL,
  create:create,step:step,seek:seek,buy:buy,tow:tow,snapshot:snapshot,
  unlockChart:unlockChart,depart:depart,bayIndex:bayIndex,chartsOf:chartsOf
};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=TKSail;
