/* Direct sailing on top of the tide sim.
   The sim owns the water plane. This owns the boat, the hold, and the yard.
   Throttle picks a target speed. Holding it ramps up; letting go bleeds
   speed on water drag; reverse is a short gentle cap. Low speed still pivots. */
var TKSail=(function(){
var ARMADA_MIN_SPEED=12.5;
var ARMADA_MIN_ACCEL=7.4;
var ARMADA_MIN_TURN=1.05;
var ENGINE=[
  {speed:7.7,accel:4.5,name:'Lug sail'},
  {speed:9.5,accel:5.5,name:'Gaff sail'},
  {speed:11.2,accel:6.5,name:'Cutter'},
  {speed:13.0,accel:7.7,name:'Racer'}
];
var HOLDS=[4,7,11,16];
var DRAFTS=[1.08,0.72,0.46,0.28];
/* Cargo sits the hull down. Later hold tiers sit each piece deeper. */
var CARGO_DRAFT=[0.05,0.07,0.10,0.14];
/* Past the second sail, the rig carries more way and turns wider. */
var TURN_MUL=[1,1,0.86,0.72];
var CHAIN=[1,1.25,1.5];
var CHAIN_WINDOW=6;
var MARK_S=-0.8;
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
  refreshDraft(run);
  if(run.metaSpeedMult&&run.metaSpeedMult>1){
    run.maxSp*=run.metaSpeedMult;
    run.accel*=Math.min(1.35,run.metaSpeedMult);
  }
  if(run.armada){
    run.maxSp=Math.max(run.maxSp,ARMADA_MIN_SPEED);
    run.accel=Math.max(run.accel,ARMADA_MIN_ACCEL);
    run.turnMul=Math.max(run.turnMul||1,ARMADA_MIN_TURN);
  }
}
function refreshDraft(run){
  var per=CARGO_DRAFT[run.tiers.hold|0];
  if(per==null)per=CARGO_DRAFT[0];
  var turn=TURN_MUL[run.tiers.engine|0];
  if(turn==null)turn=1;
  run.perDraft=per;
  run.turnMul=turn;
  run.draft=DRAFTS[run.tiers.hull|0]+per*run.hold.length;
}
function resetChain(run){
  run.chain=1;
  run.chainStep=0;
  run.chainT=0;
}
function takeBest(run){
  if(!run.hold.length)return null;
  var bi=0;
  for(var i=1;i<run.hold.length;i++){
    if((run.hold[i].value|0)>(run.hold[bi].value|0))bi=i;
  }
  var lost=run.hold.splice(bi,1)[0];
  refreshDraft(run);
  return lost;
}

function publish(run){
  var st=run.st;
  st.sail=true;
  st.loot=run.loot;
  st.hold=run.hold;
  st.engineTier=run.tiers.engine;
  st.hullTier=run.tiers.hull;
  st.boosting=run.boostT>0;
  st.wakeK=run.wakeK||0;
  st.cap=run.cap;
}

function tierOf(saved,key){
  var n=saved&&saved.tiers?saved.tiers[key]:0;
  n=n|0;
  if(n<0)n=0;
  if(n>3)n=3;
  return n;
}

function depletedMap(saved){
  var src=saved&&saved.depleted;
  var out={};
  if(!src)return out;
  for(var k in src){
    if(!Object.prototype.hasOwnProperty.call(src,k))continue;
    var list=src[k];
    if(!list||!list.length)continue;
    var bay=[];
    for(var i=0;i<list.length;i++){
      var it=list[i];
      if(!it||it.id==null)continue;
      bay.push({id:String(it.id),gone:isFinite(it.gone)?it.gone|0:-1});
    }
    if(bay.length)out[String(k|0)]=bay;
  }
  return out;
}
function applyDepleted(run){
  var list=run.depleted[String(run.bay|0)];
  if(!list)return;
  for(var i=0;i<list.length;i++){
    var rec=list[i];
    for(var j=0;j<run.loot.length;j++){
      var it=run.loot[j];
      if(it.kind!=='crate'||String(it.id)!==rec.id)continue;
      it.alive=false;
      it.flying=false;
      it.flyT=0;
      it.goneCycle=rec.gone;
    }
  }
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
    wakeT:0,
    wakeK:0,
    wakeOn:false,
    chain:1,
    chainStep:0,
    chainT:0,
    phase:st.phase||'',
    groundLock:false,
    caughtT:0,
    warnGap:0,
    markedId:null,
    cycle:Math.floor((st.t+1e-4)/(level.tidePeriod||52)),
    milestone:!!saved.milestone,
    fullPing:false,
    events:[],
    bay:level.index==null?0:level.index|0,
    charts:chartsOf(saved),
    depleted:depletedMap(saved)
  };
  if(!run.charts[run.bay])run.charts[run.bay]=1;
  if(run.milestone)run.earned=Math.max(run.earned,GOAL);
  (level.crates||[]).forEach(function(c,i){
    var p=core.center(c.c,c.r);
    run.loot.push({id:'c'+i,kind:'crate',x:p.x,z:p.y,value:c.value|0,alive:true,hot:true,flying:false,flyT:0,bed:0,goneCycle:-1,marked:false});
  });
  (level.wrecks||[]).forEach(function(w,i){
    var p=core.center(w.c,w.r);
    var g=core.sample(st,p.x,p.y).ground;
    run.loot.push({id:'w'+i,kind:'chest',x:p.x,z:p.y,value:w.value|0,alive:true,hot:false,flying:false,flyT:0,bed:g,yaw:w.yaw||0,marked:false,mult:1,wasHot:false});
  });
  if(saved.hold&&saved.hold.length){
    for(var hi=0;hi<saved.hold.length;hi++){
      var h=saved.hold[hi];
      if(!h||!isFinite(h.value))continue;
      run.hold.push({kind:h.kind==='chest'?'chest':'crate',value:h.value|0});
    }
  }
  apply(run);
  run.obstacles=obstaclesFor(level,core);
  if(isFinite(saved.tideT))applyClock(run,level,core,saved.tideT);
  else {markWreck(run);syncHot(run,true)}
  applyDepleted(run);
  refreshDraft(run);
  publish(run);
  return run;
}

function markWreck(run){
  var wrecks=[];
  for(var i=0;i<run.loot.length;i++)if(run.loot[i].kind==='chest')wrecks.push(run.loot[i]);
  var idx=wrecks.length?((run.cycle%wrecks.length)+wrecks.length)%wrecks.length:-1;
  var prev=run.markedId;
  for(var j=0;j<wrecks.length;j++){
    wrecks[j].marked=j===idx;
    wrecks[j].mult=j===idx?2:1;
  }
  run.markedId=idx>=0?wrecks[idx].id:null;
  if(run.markedId!==prev&&idx>=0)wrecks[idx].wasHot=false;
}
function regrowOne(run){
  var best=null;
  for(var i=0;i<run.loot.length;i++){
    var it=run.loot[i];
    if(it.kind!=='crate'||it.alive)continue;
    if(!best||it.goneCycle<best.goneCycle||(it.goneCycle===best.goneCycle&&String(it.id)<String(best.id)))best=it;
  }
  if(!best)return;
  best.alive=true;
  best.flying=false;
  best.flyT=0;
  best.goneCycle=-1;
  run.events.push({type:'regrow',id:best.id});
}
function syncHot(run,silent){
  var L=run.st.L;
  var tideS=run.st.tideS||0;
  for(var i=0;i<run.loot.length;i++){
    var it=run.loot[i];
    var hot=true;
    if(it.kind==='chest'){
      var cover=L-it.bed;
      hot=it.marked?(tideS<MARK_S&&cover<0.9):(cover<HOT);
    }
    if(it.marked&&hot&&!it.wasHot&&!silent)run.events.push({type:'wreckHot',id:it.id,x:it.x,z:it.z});
    it.wasHot=!!hot;
    it.hot=!!hot;
  }
}
function syncPhase(run){
  var p=run.st.phase||'';
  if(p===run.phase)return;
  run.phase=p;
  if(p)run.events.push({type:'tide',phase:p});
}
function applyClock(run,level,core,t){
  var target=Math.max(0,+t||0);
  var dt=0.02;
  run.st.t=Math.max(0,target-dt);
  core.step(level,run.st,dt);
  run.cycle=Math.floor((run.st.t+1e-4)/(level.tidePeriod||52));
  run.phase=run.st.phase||'';
  markWreck(run);
  syncHot(run,true);
}

function syncCycle(run,level){
  var period=level.tidePeriod||52;
  var cycle=Math.floor((run.st.t+1e-4)/period);
  if(cycle===run.cycle)return;
  var steps=cycle-run.cycle;
  run.cycle=cycle;
  if(steps<1)steps=1;
  if(steps>12)steps=12;
  for(var i=0;i<run.loot.length;i++){
    var it=run.loot[i];
    if(it.kind!=='chest')continue;
    it.alive=true;
    it.flying=false;
    it.flyT=0;
  }
  for(var s=0;s<steps;s++)regrowOne(run);
  markWreck(run);
  run.events.push({type:'cycle',n:cycle,regrew:steps});
}

function depth(st,core,x,y){return core.depthAt(st,x,y)}

/* Keel footprint stays in water at least `draft` deep. The raised stem
   may overhang a beach; it must not pass through the dock or a rock.
   Outline matches buildHull() in scene.js (z -2.68..4.02, beam 1.18)
   at BOAT_SCALE, plus a margin so the drawn mesh stays off the bank. */
var BOAT_SCALE=0.85;
var GUN_SCALE=0.85*1.06;
var LOCAL_FWD=4.02,LOCAL_AFT=2.68,LOCAL_BEAM=1.18;
var HULL_MARGIN=0.5;
var KEEL_FWD=1.55,KEEL_AFT=1.35,KEEL_BEAM=1.12;
function metricsFor(scale){
  scale=scale||BOAT_SCALE;
  return {
    scale:scale,
    fwd:LOCAL_FWD*scale+HULL_MARGIN,
    aft:LOCAL_AFT*scale+HULL_MARGIN,
    beam:LOCAL_BEAM*scale+HULL_MARGIN,
    keelFwd:KEEL_FWD*scale,
    keelAft:KEEL_AFT*scale,
    keelBeam:KEEL_BEAM*scale
  };
}
var PLAYER_HULL=metricsFor(BOAT_SCALE);
var activeHull=null;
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
  // Keep this footprint identical to makeDock in scene.js. The pier is
  // pulled onto the west shore, south of the sail-out lane.
  var z=h.y+3.6;
  var rocks=[];
  var src=(level&&level.rocks&&level.rocks.length)?level.rocks:SHORE_ROCKS;
  for(var i=0;i<src.length;i++){
    var p=src[i];
    var rad=0.62*Math.max(p[2],p[3])+0.18;
    rocks.push({x:p[0],z:p[1],r:rad});
  }
  return {
    dock:{x0:h.x-22,x1:h.x-15,z0:z-1.22,z1:z+1.22},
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

function gateHit(x,y,gate){
  if(!gate)return null;
  var x0=gate.x0,x1=gate.x1,z=gate.z,half=gate.half||1.35;
  if(x1<x0){var s=x0;x0=x1;x1=s}
  if(x<x0||x>x1)return null;
  var dz=y-z;
  if(Math.abs(dz)>half)return null;
  var pen=half-Math.abs(dz)+0.05;
  return {pen:pen,nx:0,ny:dz>=0?1:-1,soft:pen,solid:true};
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

function meshHit(x,z,st,scale){
  var api=typeof window!=='undefined'?window.TKMesh:null;
  if(!api||!api.terrainY)return null;
  var ty=api.terrainY(x,z);
  // Keel world height at this scale, a little under the posed hull.
  var limit=st.L+0.42-0.74*(scale||BOAT_SCALE)-0.22;
  if(!(ty>limit))return null;
  var e=0.65;
  var gx=api.terrainY(x+e,z)-api.terrainY(x-e,z);
  var gz=api.terrainY(x,z+e)-api.terrainY(x,z-e);
  var len=hypot(gx,gz);
  var nx=len<0.02?0:-gx/len;
  var ny=len<0.02?-1:-gz/len;
  var pen=Math.min(1.55,(ty-limit)*0.42+0.06);
  return {pen:pen,nx:nx,ny:ny,soft:pen,solid:true};
}

function hullHit(st,core,x,y,hd,draft,obs){
  var worst=null;
  var m=activeHull||PLAYER_HULL;
  var keel=hullPoints(x,y,hd,m.keelFwd,m.keelAft,m.keelBeam);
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
    worst=consider(worst,gateHit(px,py,obs.gate));
    worst=consider(worst,meshHit(px,py,st,m.scale));
  }
  var hull=hullPoints(x,y,hd,m.fwd,m.aft,m.beam);
  for(var j=0;j<hull.length;j++){
    worst=consider(worst,dockHit(hull[j][0],hull[j][1],obs.dock));
    worst=consider(worst,rockHit(hull[j][0],hull[j][1],obs.rocks));
    worst=consider(worst,gateHit(hull[j][0],hull[j][1],obs.gate));
    worst=consider(worst,boundsHit(hull[j][0],hull[j][1],core));
    worst=consider(worst,meshHit(hull[j][0],hull[j][1],st,m.scale));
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

function slideBody(b,st,core,dt,draft,obs){
  var steps=1;
  var travel=hypot(b.vx,b.vy)*dt;
  if(travel>0.4)steps=Math.ceil(travel/0.4);
  var sub=dt/steps;
  for(var s=0;s<steps;s++)slideOnce(b,st,core,sub,draft,obs);
  freeEmbedded(b,st,core,dt,draft,obs);
  clampBoat(b,core);
}

function tryMove(run,core,dt){
  var st=run.st,b=st.boats[0],draft=run.draft;
  var obs=run.obstacles;
  if(!obs)obs=obstaclesFor({harbor:st.harbor},core);
  slideBody(b,st,core,dt,draft,obs);
}

function nudge(run,body,dt,core,scale){
  var prev=activeHull;
  activeHull=metricsFor(scale||BOAT_SCALE);
  var st=run.st;
  var obs=run.obstacles;
  if(!obs)obs=obstaclesFor({harbor:st.harbor},core);
  slideBody(body,st,core,dt,run.draft,obs);
  activeHull=prev;
  return {x:body.x,z:body.y,hd:body.hd};
}

function floatable(run,core,x,y,hd,scale){
  var prev=activeHull;
  activeHull=metricsFor(scale||BOAT_SCALE);
  var st=run.st;
  var obs=run.obstacles;
  if(!obs)obs=obstaclesFor({harbor:st.harbor},core);
  var ok=!hullHit(st,core,x,y,hd==null?Math.PI:hd,run.draft,obs);
  activeHull=prev;
  return ok;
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
  // Golden wake boost: +35% max speed while wakeK is 1, easing with wakeK.
  // Surge stays its own multiplier. Echo lanes do not stack on each other.
  var wakeK=run.wakeK||0;
  if(wakeK<0)wakeK=0;
  if(wakeK>1)wakeK=1;
  var cap=run.maxSp*(boosting?1.32:1)*(1+0.35*wakeK);
  var accel=run.accel*(boosting?1.55:1)*(1+0.2*wakeK);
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
  }else if(boosting){
    // Surge is its own thrust, so a tap from a dead stop still runs forward.
    target=Math.max(3.6,cap*0.7);
    rate=accel;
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
  // Sails past tier 2 widen that turn (TURN_MUL).
  var turn=(1.78+0.95*Math.exp(-asp/2.1))*(run.turnMul||1);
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
  var caught=run.shallow>0.52&&sp<1.05&&!run.inRing;
  if(caught)run.caughtT+=dt;
  else run.caughtT=Math.max(0,run.caughtT-dt*2);
  var keelDown=(b.grounded||run.caughtT>0.45)&&!run.inRing;
  if(keelDown){
    if(!run.groundLock){
      run.groundLock=true;
      resetChain(run);
      if(run.hold.length){
        var lost=takeBest(run);
        if(lost)run.events.push({type:'jettison',value:lost.value|0,kind:lost.kind,reason:'ground'});
      }
    }
  }else if(!b.grounded&&run.shallow<0.2){
    run.groundLock=false;
    if(!caught)run.caughtT=0;
  }
  var warn=run.shallow>0.22&&!b.grounded&&run.caughtT<0.2&&!run.inRing;
  if(warn){
    run.warnGap-=dt;
    if(run.warnGap<=0){
      run.events.push({type:'near',shallow:run.shallow});
      run.warnGap=1.4;
    }
  }else run.warnGap=0;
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
    var prevChain=run.chain;
    if(run.chainT>0)run.chainStep=Math.min(CHAIN.length-1,run.chainStep+1);
    else run.chainStep=0;
    run.chain=CHAIN[run.chainStep];
    run.chainT=CHAIN_WINDOW;
    var mark=it.kind==='chest'&&it.marked?2:1;
    var pay=Math.max(1,Math.round((it.value|0)*mark*run.chain));
    it.alive=false;
    it.flying=true;
    it.flyT=0;
    it.fromX=it.x;
    it.fromZ=it.z;
    if(it.kind==='crate')it.goneCycle=run.cycle;
    run.hold.push({kind:it.kind,value:pay,base:it.value|0,marked:!!it.marked,chain:run.chain});
    run.events.push({type:'pop',value:pay,base:it.value|0,kind:it.kind,x:it.x,z:it.z,chain:run.chain,marked:!!it.marked});
    if(run.chainStep>0&&run.chain>prevChain+1e-6)run.events.push({type:'chain',mult:run.chain});
    refreshDraft(run);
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
  resetChain(run);
  refreshDraft(run);
  run.events.push({type:'bank',amount:sum,x:b.x,z:b.y});
  if(!run.milestone&&run.earned>=GOAL){
    run.milestone=true;
    run.events.push({type:'milestone',earned:run.earned});
  }
}

function boost(run,input,dt){
  var want=!!(input&&input.boost);
  var b=run.st.boats[0];
  if(want&&!run.boostHeld&&run.boostCd<=0){
    run.boostT=0.85;
    run.boostCd=2.6;
    if(b.sp<3.2)b.sp=3.2;
    var fx=Math.sin(b.hd),fz=Math.cos(b.hd);
    b.vx=fx*b.sp;
    b.vy=fz*b.sp;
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
  if(run.heist&&run.heist.playerDown>0)input={throttle:0,steer:0,boost:false};
  if(run.armada&&run.armada.playerDown>0)input={throttle:0,steer:0,boost:false};
  core.step(level,run.st,dt);
  syncCycle(run,level);
  syncPhase(run);
  syncHot(run);
  if(run.chainT>0){
    run.chainT-=dt;
    if(run.chainT<=0){run.chainT=0;run.chain=1;run.chainStep=0}
  }
  if(window.TKLoop)TKLoop.pre(run,level);
  if(window.TKArmada)TKArmada.pre(run,level);
  if(window.TKLoop&&TKLoop.wakeBoost)TKLoop.wakeBoost(run,dt);
  if(window.TKArmada&&TKArmada.wakeBoost)TKArmada.wakeBoost(run,dt);
  boost(run,input,dt);
  var sub=dt*0.5;
  drive(run,input,sub,core);
  drive(run,input,sub,core);
  collect(run);
  touchPort(run);
  if(window.TKLoop)TKLoop.post(run,dt,level);
  if(window.TKArmada)TKArmada.post(run,dt,level);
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
    if(run.chainT>0){
      run.chainT-=dt;
      if(run.chainT<=0){run.chainT=0;run.chain=1;run.chainStep=0}
    }
    left-=dt;
  }
  syncCycle(run,level);
  syncHot(run);
  if((run.st.phase||'')!==(run.phase||'')){
    run.phase=run.st.phase||'';
    if(run.phase)run.events.push({type:'tide',phase:run.phase});
  }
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
  run.caughtT=0;
  run.groundLock=false;
  run.wasInRing=false;
  run.inRing=false;
  resetChain(run);
  if(run.hold.length){
    var lost=takeBest(run);
    if(lost)run.events.push({type:'jettison',value:lost.value|0,kind:lost.kind,reason:'tow'});
  }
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
    charts:(run.charts||[1,0,0,0]).slice(),
    hold:run.hold.map(function(h){return{kind:h.kind,value:h.value|0}}),
    tideT:run.st.t,
    depleted:depletedOf(run)
  };
}
function depletedOf(run){
  var map={};
  var src=run.depleted||{};
  var bay=String(run.bay|0);
  for(var k in src){
    if(!Object.prototype.hasOwnProperty.call(src,k)||String(k)===bay)continue;
    if(src[k]&&src[k].length)map[String(k)]=src[k];
  }
  var mine=[];
  for(var i=0;i<run.loot.length;i++){
    var it=run.loot[i];
    if(it.kind==='crate'&&!it.alive)mine.push({id:it.id,gone:it.goneCycle|0});
  }
  if(mine.length)map[bay]=mine;
  run.depleted=map;
  return map;
}
function recompute(run){
  refreshDraft(run);
  publish(run);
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
  delete snap.tideT;
  delete snap.hold;
  var next=create(levels[index],core,snap);
  return {ok:true,run:next,banked:banked};
}

return {
  ENGINE:ENGINE,HOLDS:HOLDS,DRAFTS:DRAFTS,CARGO_DRAFT:CARGO_DRAFT,TURN_MUL:TURN_MUL,CHAIN:CHAIN,COSTS:COSTS,GOAL:GOAL,
  BOAT_SCALE:BOAT_SCALE,GUN_SCALE:GUN_SCALE,metricsFor:metricsFor,
  ARMADA_MIN_SPEED:ARMADA_MIN_SPEED,ARMADA_MIN_ACCEL:ARMADA_MIN_ACCEL,ARMADA_MIN_TURN:ARMADA_MIN_TURN,
  create:create,applyEngine:apply,step:step,seek:seek,buy:buy,tow:tow,snapshot:snapshot,recompute:recompute,clock:applyClock,
  unlockChart:unlockChart,depart:depart,bayIndex:bayIndex,chartsOf:chartsOf,nudge:nudge,floatable:floatable
};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=TKSail;
