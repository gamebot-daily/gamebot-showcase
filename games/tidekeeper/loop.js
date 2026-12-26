/* Tide-loop for Harbor Shallows (tk-loop3): record a tide, replay it as a
   golden Echo, hold the sea-chain crank, and sail the next tide through.
   Two patrol gunboats each chase the nearest living ship. */
var TKLoop=(function(){
var ECHO_HP=78,GUN_HP=72,PLAYER_HP=100,SINK_T=0.72;
var BROAD_DMG=24,GUN_DMG=16;
var BROAD_CD=0.82,GUN_CD=1.15,BROAD_DIST=15.5,GUN_DIST=20;
var BROAD_REACH=1.32,GUN_REACH=1.15;
var WAKE_LIFE=2.5,WAKE_STEP=1.05,WAKE_SLOTS=128,WAKE_HOLD=1.2,WAKE_EASE=0.4,WAKE_BANK=WAKE_HOLD+WAKE_EASE,WAKE_REACH=1.5;
var SMOKE_CD=11.0,SMOKE_LIFE=4.5,SMOKE_R=13.5,MAX_SMOKES=6;

function playerMaxHpHeist(run){
  var bonus=run&&run.metaMods?(run.metaMods.hullBonus|0):0;
  return PLAYER_HP+bonus;
}
function applyRunMetaHeist(run){
  if(!run||!run.heist)return;
  var h=run.heist;
  var mods=run.metaMods;
  h.playerMax=playerMaxHpHeist(run);
  if(mods){
    h.metaBroadCd=BROAD_CD*(mods.broadMult>0?mods.broadMult:1);
    h.metaSmokeCd=Math.max(4,SMOKE_CD-(mods.smokeCdReduce||0));
    h.metaSmokeLifeBonus=mods.smokeLifeBonus||0;
    h.metaWakeLifeBonus=mods.wakeLifeBonus||0;
  }else{
    h.metaBroadCd=BROAD_CD;
    h.metaSmokeCd=SMOKE_CD;
    h.metaSmokeLifeBonus=0;
    h.metaWakeLifeBonus=0;
  }
  if(!isFinite(h.playerHp)||h.playerHp<1)h.playerHp=h.playerMax;
  if(h.playerHp>h.playerMax)h.playerHp=h.playerMax;
}

function hypot(x,y){return Math.sqrt(x*x+y*y)}
function clamp(v,a,b){return v<a?a:v>b?b:v}

function lerpAngle(a,b,u){
  var d=b-a;
  while(d>Math.PI)d-=Math.PI*2;
  while(d<-Math.PI)d+=Math.PI*2;
  return a+d*u;
}
function steerTo(hd,want,dt,rate){
  var d=want-hd;
  while(d>Math.PI)d-=Math.PI*2;
  while(d<-Math.PI)d+=Math.PI*2;
  var step=rate*dt;
  if(Math.abs(d)<=step)return want;
  return hd+(d>0?step:-step);
}
function sideOf(x,z,hd,tx,tz){
  var dx=tx-x,dz=tz-z,dist=hypot(dx,dz);
  if(dist<0.05)return null;
  var ang=Math.atan2(dx,dz);
  var rel=ang-hd;
  while(rel>Math.PI)rel-=Math.PI*2;
  while(rel<-Math.PI)rel+=Math.PI*2;
  return {dist:dist,rel:rel,beam:Math.abs(Math.abs(rel)-Math.PI/2)};
}
function inDisc(x,z,c){
  if(!c)return false;
  var dx=x-c.x,dz=z-c.z;
  return dx*dx+dz*dz<c.r*c.r;
}
function cranksOf(layout){
  if(layout&&layout.cranks&&layout.cranks.length)return layout.cranks;
  return layout&&layout.crank?[layout.crank]:[];
}
function inSmoke(smokes,x,z){
  if(!smokes||!smokes.length)return false;
  for(var i=0;i<smokes.length;i++){
    var s=smokes[i];
    if(s.age>=s.life)continue;
    var dx=x-s.x,dz=z-s.z;
    if(dx*dx+dz*dz<s.r*s.r)return true;
  }
  return false;
}
function makeWakePool(){
  var pool=[];
  for(var i=0;i<WAKE_SLOTS;i++)pool.push({on:false,x:0,z:0,age:0,echo:-1});
  return pool;
}

function sampleAt(samples,t){
  if(!samples||!samples.length)return null;
  if(samples.length===1||t<=samples[0].t)return samples[0];
  var last=samples[samples.length-1];
  if(t>=last.t)return last;
  for(var i=1;i<samples.length;i++){
    if(samples[i].t>=t){
      var a=samples[i-1],b=samples[i];
      var u=(t-a.t)/Math.max(1e-4,b.t-a.t);
      return {
        x:a.x+(b.x-a.x)*u,
        z:a.z+(b.z-a.z)*u,
        hd:lerpAngle(a.hd,b.hd,u),
        surge:u<0.5?a.surge:b.surge
      };
    }
  }
  return last;
}

function routesOf(layout){
  if(layout.patrols&&layout.patrols.length)return layout.patrols;
  return [layout.patrol];
}

function resetCombat(run){
  var h=run.heist;
  var routes=routesOf(h.layout);
  h.guns=routes.map(function(p,i){
    return {
      x:p.x,z:p.z,hd:Math.PI,hp:GUN_HP,max:GUN_HP,
      alive:true,cool:0.35+i*0.18,sink:0,ping:0,target:null,route:p
    };
  });
  h.gun=h.guns[0];
  h.playerHp=playerMaxHpHeist(run);
  h.playerMax=playerMaxHpHeist(run);
  applyRunMetaHeist(run);
  h.playerCool=0;
  h.playerFlash=0;
  h.shake=0;
  h.playerDown=0;
  h.playerSinking=false;
  h.flash=0;
  h.shots=[];
  h.smokes=[];
  h.smokeCd=0;
  h.wakes=makeWakePool();
  h.wakeCursor=0;
  h.live=h.echoes.map(function(e){
    var s=e.samples[0];
    return {
      hp:ECHO_HP,max:ECHO_HP,sunk:false,x:s.x,z:s.z,hd:s.hd||Math.PI,
      cool:0.15,wx:s.x,wz:s.z,smokeIdx:0
    };
  });
  h.gateOpen=0;
  h.blocking=true;
  h.held=false;
  h.holders=[];
  var list=cranksOf(h.layout);
  h.crankStates=list.map(function(c){return {x:c.x,z:c.z,r:c.r,held:false}});
  h.cranksHeld=0;
  h.cranksTotal=list.length;
  run.wakeT=0;
  run.wakeK=0;
  run.wakeOn=false;
}

function makeState(layout){
  var list=cranksOf(layout);
  return {
    layout:layout,
    level:layout.levelNum||1,
    tide:1,
    max:layout.tides||4,
    period:layout.period||35,
    time:0,
    acc:0,
    recording:[],
    recShots:[],
    recSmokes:[],
    echoes:[],
    live:[],
    shots:[],
    smokes:[],
    smokeCd:0,
    wakes:makeWakePool(),
    wakeCursor:0,
    gateOpen:0,
    blocking:true,
    held:false,
    holders:[],
    crankStates:list.map(function(c){return {x:c.x,z:c.z,r:c.r,held:false}}),
    cranksHeld:0,
    cranksTotal:list.length,
    treasure:false,
    vaultTaken:false,
    won:false,
    star:'',
    tidesUsed:0,
    playerHp:PLAYER_HP,
    playerMax:PLAYER_HP,
    playerCool:0,
    playerFlash:0,
    shake:0,
    flash:0,
    lastPing:false,
    gun:null
  };
}

function writeView(run){
  var h=run.heist;
  if(!h){run.st.heistView=null;return}
  var b=run.st.boats[0];
  var veiled=b?inSmoke(h.smokes,b.x,b.y):false;
  run.st.heistView={
    gateOpen:h.gateOpen,
    blocking:h.blocking,
    held:h.held,
    holders:h.holders.slice(),
    crank:h.layout.crank,
    cranks:(h.crankStates||[]).map(function(c){return {x:c.x,z:c.z,r:c.r,held:!!c.held}}),
    cranksHeld:h.cranksHeld||0,
    cranksTotal:h.cranksTotal||1,
    gate:h.layout.gate,
    vault:{x:h.layout.vault.x,z:h.layout.vault.z,r:h.layout.vault.r,taken:!!h.vaultTaken},
    smokes:(h.smokes||[]).map(function(s){return {x:s.x,z:s.z,r:s.r,age:s.age,life:s.life}}),
    playerVeiled:veiled,
    echoes:h.echoes.map(function(e,i){
      var live=h.live[i];
      return {
        x:live.x,z:live.z,hd:live.hd,hp:live.hp,max:live.max,
        sunk:!!live.sunk,samples:e.samples,shots:e.shots
      };
    }),
    guns:h.guns.map(gunView),
    gun:gunView(h.guns[0]),
    shots:h.shots.map(function(s){
      return {x0:s.x0,z0:s.z0,x1:s.x1,z1:s.z1,t:s.t,dur:s.dur,done:!!s.done,who:s.who,hit:!!s.hit,side:s.side||0,n:s.n||0};
    }),
    flash:h.flash||0,
    tide:h.tide,
    treasure:!!h.treasure,
    playerHp:h.playerHp,
    playerMax:h.playerMax||PLAYER_HP,
    playerFlash:h.playerFlash||0,
    shake:h.shake||0,
    playerDown:h.playerDown||0,
    playerSink:h.playerSinking?Math.max(0,Math.min(1,1-(h.playerDown||0)/SINK_T)):0
  };
}

function gunView(g){
  return {
    x:g.x,z:g.z,hd:g.hd,hp:g.hp,max:g.max,
    alive:!!g.alive,sink:g.sink||0,target:g.target
  };
}

function returnToPort(run){
  var b=run.st.boats[0];
  // A step north-east of the buoy center, still inside the banking ring,
  // so the west-shore pier is not on the chase camera's sail-out line.
  b.x=run.port.x+1.6;
  b.y=run.port.y-2.4;
  b.vx=0;b.vy=0;b.sp=0;
  b.hd=Math.PI;
  b.grounded=false;
  run.groundedT=0;
  run.shallow=0;
  run.caughtT=0;
  run.groundLock=false;
  run.inRing=true;
  run.wasInRing=true;
  run.boostT=0;
  run.boostHeld=false;
  run.boostCd=0;
}

function living(run){
  var h=run.heist,b=run.st.boats[0];
  var list=[{id:'player',i:-1,x:b.x,z:b.y,hd:b.hd,alive:true}];
  for(var i=0;i<h.live.length;i++){
    var e=h.live[i];
    if(e.sunk)continue;
    list.push({id:'echo'+i,i:i,x:e.x,z:e.z,hd:e.hd,alive:true});
  }
  return list;
}

function muzzle(x,z,hd,tx,tz,reach){
  var fx=Math.sin(hd),fz=Math.cos(hd);
  var rx=-fz,rz=fx;
  var along=((tx-x)*rx+(tz-z)*rz);
  var s=along>=0?1:-1;
  var dist=reach==null?GUN_REACH:reach;
  return {x:x+rx*s*dist,z:z+rz*s*dist,side:s>0?-1:1};
}

function fire(run,who,x,z,hd,targetId,tx,tz,dmg,reach){
  var m=muzzle(x,z,hd,tx,tz,reach);
  var h=run.heist;
  h.shotN=(h.shotN||0)+1;
  h.shots.push({
    x0:m.x,z0:m.z,x1:tx,z1:tz,t:0,dur:0.52,
    dmg:dmg,who:who,target:targetId,done:false,hit:false,side:m.side,n:h.shotN
  });
  run.events.push({type:'cannon',who:who,x:m.x,z:m.z,tx:tx,tz:tz});
  if(who==='player'){
    run.heist.recShots.push({t:run.heist.time,x:m.x,z:m.z,hd:hd,tx:tx,tz:tz});
  }
}

function hurt(run,target,dmg){
  var h=run.heist;
  h.flash=0.18;
  if(target==='player'){
    h.playerFlash=0.2;
    h.shake=0.22;
    if(h.playerSinking)return;
    h.playerHp=Math.max(0,h.playerHp-dmg);
    run.events.push({type:'hullHit',who:'player',dmg:dmg,hp:h.playerHp});
    if(h.playerHp<=0){
      h.playerHp=0;
      h.playerSinking=true;
      h.playerDown=SINK_T;
      run.events.push({type:'playerSunk',tide:h.tide,echoes:h.echoes.length});
    }
    return;
  }
  if(target&&target.indexOf('gun')===0){
    var gi=target==='gun'?0:+target.slice(3);
    var g=h.guns[gi];
    if(!g||!g.alive)return;
    g.hp-=dmg;
    run.events.push({type:'hullHit',who:'gun'+gi,dmg:dmg,hp:Math.max(0,g.hp)});
    if(g.hp<=0){
      g.hp=0;g.alive=false;g.sink=0;
      run.events.push({type:'sink',who:'gun'+gi});
    }
    return;
  }
  if(target&&target.indexOf('echo')===0){
    var i=+target.slice(4);
    var e=h.live[i];
    if(!e||e.sunk)return;
    e.hp-=dmg;
    run.events.push({type:'hullHit',who:target,dmg:dmg,hp:Math.max(0,e.hp)});
    if(e.hp<=0){
      e.hp=0;e.sunk=true;
      run.events.push({type:'sink',who:target});
    }
  }
}

function moveEchoes(run){
  var h=run.heist;
  for(var i=0;i<h.echoes.length;i++){
    var live=h.live[i];
    if(!live||live.sunk)continue;
    var s=sampleAt(h.echoes[i].samples,h.time);
    if(!s)continue;
    live.x=s.x;live.z=s.z;live.hd=s.hd;
  }
}

function settleCraft(run,body,dt,scale){
  if(!window.TKSail||!TKSail.nudge)return;
  TKSail.nudge(run,body,dt,window.TKCore,scale);
}

function spawnSmoke(run,x,z,who){
  var h=run.heist;
  if(!h)return;
  if(!h.smokes)h.smokes=[];
  var life=SMOKE_LIFE+((h.metaSmokeLifeBonus)|0);
  h.smokes.push({x:x,z:z,r:SMOKE_R,age:0,life:life,who:who||'player'});
  if(h.smokes.length>MAX_SMOKES)h.smokes.shift();
  run.events.push({type:'smoke',who:who||'player',x:x,z:z});
}
function dropSmoke(run){
  var h=run&&run.heist;
  if(!h||h.won||h.playerSinking)return {ok:false,reason:'off'};
  if(h.smokeCd>0.01)return {ok:false,reason:'cd',cd:h.smokeCd};
  var b=run.st.boats[0];
  if(!b)return {ok:false,reason:'boat'};
  var sx=b.x-Math.sin(b.hd)*2.5;
  var sz=b.y-Math.cos(b.hd)*2.5;
  var cdBase=h.metaSmokeCd>0?h.metaSmokeCd:SMOKE_CD;
  h.smokeCd=cdBase;
  h.recSmokes.push({t:+h.time.toFixed(3),x:sx,z:sz});
  spawnSmoke(run,sx,sz,'player');
  writeView(run);
  return {ok:true,cd:cdBase,x:sx,z:sz};
}
function tickSmokes(run,dt){
  var h=run.heist;
  if(h.smokeCd>0)h.smokeCd=Math.max(0,h.smokeCd-dt);
  for(var i=h.smokes.length-1;i>=0;i--){
    h.smokes[i].age+=dt;
    if(h.smokes[i].age>=h.smokes[i].life)h.smokes.splice(i,1);
  }
  for(var ei=0;ei<h.echoes.length;ei++){
    var e=h.echoes[ei],live=h.live[ei];
    if(!live||live.sunk||!e.smokes||!e.smokes.length)continue;
    while(live.smokeIdx<e.smokes.length&&e.smokes[live.smokeIdx].t<=h.time){
      var sm=e.smokes[live.smokeIdx++];
      spawnSmoke(run,sm.x,sm.z,'echo'+ei);
    }
  }
}
function layEchoWakes(run){
  var h=run.heist;
  if(!h||!h.wakes)return;
  for(var i=0;i<h.live.length;i++){
    var e=h.live[i];
    if(!e||e.sunk)continue;
    if(hypot(e.x-e.wx,e.z-e.wz)<WAKE_STEP)continue;
    var slot=h.wakes[h.wakeCursor];
    slot.on=true;slot.x=e.x;slot.z=e.z;slot.age=0;slot.echo=i;
    h.wakeCursor=(h.wakeCursor+1)%WAKE_SLOTS;
    e.wx=e.x;e.wz=e.z;
  }
}
function wakeBoost(run,dt){
  if(!run||!run.heist||!(dt>0))return;
  var h=run.heist;
  if(!h.wakes)return;
  var b=run.st.boats[0];
  var hit=false;
  var reach=WAKE_REACH*2.8;
  var r2=reach*reach;
  for(var i=0;i<h.wakes.length;i++){
    var w=h.wakes[i];
    if(!w.on)continue;
    w.age+=dt;
    if(w.age>=WAKE_LIFE){w.on=false;continue}
    if(b&&!h.playerSinking){
      var dx=b.x-w.x,dz=b.y-w.z;
      if(dx*dx+dz*dz<=r2)hit=true;
    }
  }
  var prevOn=!!run.wakeOn;
  if(hit){
    run.wakeT=WAKE_BANK;
    run.wakeOn=true;
    if(!prevOn)run.events.push({type:'wakeBoost'});
  }else if(run.wakeT>0){
    run.wakeT=Math.max(0,run.wakeT-dt);
    run.wakeOn=run.wakeT>0;
  }else{
    run.wakeOn=false;
  }
  if(run.wakeT<=0)run.wakeK=0;
  else if(run.wakeT>=WAKE_EASE)run.wakeK=1;
  else run.wakeK=run.wakeT/WAKE_EASE;
}

function moveGuns(run,dt){
  var h=run.heist;
  var list=living(run);
  var maxX=(window.TKCore?TKCore.C*TKCore.DX:180)-4;
  var maxZ=(window.TKCore?TKCore.R*TKCore.DX:220)-4;
  var gunScale=window.TKSail&&TKSail.GUN_SCALE?TKSail.GUN_SCALE:0.9;
  for(var gi=0;gi<h.guns.length;gi++){
    var g=h.guns[gi];
    if(!g.alive){g.sink+=dt;continue}
    var target=null,best=1e9;
    for(var i=0;i<list.length;i++){
      if(inSmoke(h.smokes,list[i].x,list[i].z))continue;
      var d=hypot(list[i].x-g.x,list[i].z-g.z);
      if(d<best){best=d;target=list[i]}
    }
    if(target&&best<42){
      g.target=target.id;
      var want=Math.atan2(target.x-g.x,target.z-g.z);
      g.hd=steerTo(g.hd,want,dt,1.6);
      if(best>17.5){
        g.x+=Math.sin(g.hd)*4.6*dt;
        g.z+=Math.cos(g.hd)*4.6*dt;
      }else if(best<6.5){
        g.x-=Math.sin(g.hd)*3.4*dt;
        g.z-=Math.cos(g.hd)*3.4*dt;
      }
      if(g.cool<=0&&best<GUN_DIST&&best>2.5){
        g.cool=GUN_CD;
        fire(run,'gun'+gi,g.x,g.z,g.hd,target.id,target.x,target.z,GUN_DMG);
      }
    }else{
      g.target=null;
      var p=g.route;
      var goal=g.ping?{x:p.x,z:p.z}:{x:p.x2,z:p.z2};
      var dx=goal.x-g.x,dz=goal.z-g.z;
      if(hypot(dx,dz)<1.3)g.ping=g.ping?0:1;
      g.hd=steerTo(g.hd,Math.atan2(dx,dz),dt,0.9);
      g.x+=Math.sin(g.hd)*3.5*dt;
      g.z+=Math.cos(g.hd)*3.5*dt;
    }
    if(g.cool>0)g.cool-=dt;
    var body={x:g.x,y:g.z,vx:0,vy:0,hd:g.hd};
    settleCraft(run,body,dt,gunScale);
    g.x=clamp(body.x,4,maxX);
    g.z=clamp(body.y,4,maxZ);
    g.hd=body.hd;
  }
  h.gun=h.guns[0];
}

function nearestGun(run,x,z){
  var guns=run.heist.guns,best=null,bd=1e9,id=null;
  for(var i=0;i<guns.length;i++){
    if(!guns[i].alive)continue;
    var d=hypot(guns[i].x-x,guns[i].z-z);
    if(d<bd){bd=d;best=guns[i];id='gun'+i}
  }
  return best?{gun:best,id:id,dist:bd}:null;
}

function broadsides(run,dt){
  var h=run.heist;
  if(!h.guns||!h.guns.length)return;
  if(h.playerCool>0)h.playerCool-=dt;
  for(var i=0;i<h.live.length;i++)if(h.live[i].cool>0)h.live[i].cool-=dt;
  var ships=living(run);
  for(var s=0;s<ships.length;s++){
    var ship=ships[s];
    var near=nearestGun(run,ship.x,ship.z);
    if(!near)continue;
    var cool=ship.i<0?h.playerCool:h.live[ship.i].cool;
    var rel=sideOf(ship.x,ship.z,ship.hd,near.gun.x,near.gun.z);
    if(!rel||cool>0)continue;
    if(rel.dist<BROAD_DIST&&rel.dist>2.2&&rel.beam<0.72){
      var cd=h.metaBroadCd>0?h.metaBroadCd:BROAD_CD;
      if(ship.i<0)h.playerCool=cd;
      else h.live[ship.i].cool=cd;
      fire(run,ship.id,ship.x,ship.z,ship.hd,near.id,near.gun.x,near.gun.z,BROAD_DMG,BROAD_REACH);
    }
  }
}

function stepShots(run,dt){
  var shots=run.heist.shots;
  for(var i=shots.length-1;i>=0;i--){
    var s=shots[i];
    s.t+=dt;
    if(!s.done&&s.t>=s.dur){
      s.done=true;s.hit=true;
      hurt(run,s.target,s.dmg);
    }
    if(s.t>s.dur+0.48)shots.splice(i,1);
  }
}

function updateGate(run,dt){
  var h=run.heist;
  var cranks=cranksOf(h.layout);
  var holders=[];
  var b=run.st.boats[0];
  var heldCount=0;
  var states=[];
  for(var ci=0;ci<cranks.length;ci++){
    var c=cranks[ci];
    var cHeld=false;
    if(inDisc(b.x,b.y,c)){cHeld=true;if(holders.indexOf('player')<0)holders.push('player')}
    for(var i=0;i<h.live.length;i++){
      var e=h.live[i];
      if(e.sunk)continue;
      if(inDisc(e.x,e.z,c)){cHeld=true;var eid='echo'+i;if(holders.indexOf(eid)<0)holders.push(eid)}
    }
    if(cHeld)heldCount++;
    states.push({x:c.x,z:c.z,r:c.r,held:cHeld});
  }
  h.crankStates=states;
  h.cranksHeld=heldCount;
  h.cranksTotal=cranks.length;
  h.holders=holders;
  h.held=cranks.length>0&&heldCount>=cranks.length;
  var target=h.held?1:0;
  var k=1-Math.exp(-9*dt);
  h.gateOpen+=(target-h.gateOpen)*k;
  if(Math.abs(h.gateOpen-target)<0.012)h.gateOpen=target;
  h.blocking=h.gateOpen<0.55;
}

function updateVault(run){
  var h=run.heist;
  if(h.won)return;
  var b=run.st.boats[0];
  if(!h.vaultTaken&&h.gateOpen>=0.62&&inDisc(b.x,b.y,h.layout.vault)){
    h.vaultTaken=true;
    h.treasure=true;
    run.events.push({type:'treasure',x:b.x,z:b.y});
  }
  if(h.treasure&&run.inRing&&!h.won){
    h.won=true;
    h.tidesUsed=h.tide;
    var gold=h.layout.goldTides||2;
    h.star=h.tide<=gold?'gold':h.tide===gold+1?'silver':'bronze';
    run.events.push({type:'victory',tides:h.tidesUsed,star:h.star,level:h.level||1});
  }
}

function pushSample(run){
  var h=run.heist,b=run.st.boats[0];
  h.recording.push({
    t:+h.time.toFixed(3),
    x:b.x,z:b.y,hd:b.hd,
    surge:run.boostT>0
  });
}

function attach(run,level){
  if(!run)return null;
  if(!level||!level.heist){
    run.heist=null;
    if(run.st)run.st.heistView=null;
    return null;
  }
  run.heist=makeState(level.heist);
  resetCombat(run);
  applyRunMetaHeist(run);
  writeView(run);
  return snapshot(run);
}

function pre(run){
  if(!run||!run.heist||!run.obstacles)return;
  var h=run.heist;
  if(!h.blocking){run.obstacles.gate=null;return}
  var g=h.layout.gate;
  run.obstacles.gate={x0:g.x0,x1:g.x1,z:g.z,half:g.half||1.35};
}

function post(run,dt){
  if(!run||!run.heist||!(dt>0))return;
  var h=run.heist;
  if(h.won){writeView(run);return}
  h.time+=dt;
  if(h.flash>0)h.flash-=dt;
  if(h.playerFlash>0)h.playerFlash-=dt;
  if(h.shake>0)h.shake-=dt;
  moveEchoes(run);
  layEchoWakes(run);
  tickSmokes(run,dt);
  moveGuns(run,dt);
  broadsides(run,dt);
  stepShots(run,dt);
  if(h.playerSinking){
    h.playerDown-=dt;
    if(h.playerDown<=0){
      finishSink(run);
      return;
    }
  }
  updateGate(run,dt);
  updateVault(run);
  h.acc+=dt;
  if(h.acc>=0.12){
    h.acc=0;
    pushSample(run);
  }
  if(h.playerSinking){writeView(run);return}
  if(h.time>=h.period){
    if(h.tide<h.max){
      nextTide(run);
      return;
    }
    h.time=h.period;
    if(!h.lastPing){
      h.lastPing=true;
      run.events.push({type:'lastTide',tide:h.tide});
    }
  }
  writeView(run);
}

function finishSink(run){
  var h=run.heist;
  var kept=h.echoes.length;
  var tide=h.tide;
  h.playerDown=0;
  h.playerSinking=false;
  h.recording=[];
  h.recShots=[];
  h.recSmokes=[];
  h.acc=0;
  h.time=0;
  h.lastPing=false;
  h.treasure=false;
  h.vaultTaken=false;
  resetCombat(run);
  returnToPort(run);
  run.events.push({type:'sunkRedo',tide:tide,echoes:kept});
  writeView(run);
}

function nextTide(run){
  var h=run.heist;
  if(!h)return {ok:false,reason:'off'};
  if(h.won)return {ok:false,reason:'won'};
  if(h.tide>=h.max)return {ok:false,reason:'last',tide:h.tide,echoes:h.echoes.length};
  if(!h.recording.length){
    var b=run.st.boats[0];
    h.recording.push({t:0,x:b.x,z:b.y,hd:b.hd,surge:false});
  }
  h.echoes.push({samples:h.recording.slice(),shots:h.recShots.slice(),smokes:h.recSmokes.slice()});
  h.tide+=1;
  h.recording=[];
  h.recShots=[];
  h.recSmokes=[];
  h.acc=0;
  h.time=0;
  h.treasure=false;
  h.vaultTaken=false;
  h.lastPing=false;
  resetCombat(run);
  returnToPort(run);
  run.events.push({type:'tideLock',tide:h.tide,echoes:h.echoes.length});
  writeView(run);
  return {ok:true,tide:h.tide,echoes:h.echoes.length};
}

function redo(run){
  var h=run.heist;
  if(!h)return {ok:false,reason:'off'};
  if(h.won)return {ok:false,reason:'won'};
  h.recording=[];
  h.recShots=[];
  h.recSmokes=[];
  h.acc=0;
  h.time=0;
  h.lastPing=false;
  h.treasure=false;
  h.vaultTaken=false;
  resetCombat(run);
  returnToPort(run);
  run.events.push({type:'redo',tide:h.tide,echoes:h.echoes.length});
  writeView(run);
  return {ok:true,tide:h.tide,echoes:h.echoes.length};
}

function reset(run){
  var h=run.heist;
  if(!h)return {ok:false,reason:'off'};
  var layout=h.layout;
  run.heist=makeState(layout);
  resetCombat(run);
  returnToPort(run);
  run.events.push({type:'resetBay'});
  writeView(run);
  return {ok:true,tide:1,echoes:0};
}

function placeGun(run,x,z,hd,index){
  var h=run.heist;
  var gi=index|0;
  if(!h||!h.guns||!h.guns[gi])return null;
  var g=h.guns[gi];
  g.x=x;
  g.z=z;
  if(hd!=null)g.hd=hd;
  g.alive=g.hp>0;
  g.sink=0;
  h.gun=h.guns[0];
  writeView(run);
  return {x:g.x,z:g.z,hp:g.hp,alive:g.alive,index:gi};
}

function forceGunboatSink(run,target){
  var h=run.heist;
  if(!h||!h.guns)return {ok:false,reason:'off'};
  var id,tx,tz,hp,echoI=-1;
  if(target==='player'){
    var b=run.st.boats[0];
    id='player';tx=b.x;tz=b.y;hp=h.playerHp;
  }else{
    echoI=target|0;
    var e=h.live[echoI];
    if(!e||e.sunk)return {ok:false,reason:'echo'};
    id='echo'+echoI;tx=e.x;tz=e.z;hp=e.hp;
  }
  var gun=null,gi=-1,best=1e9;
  for(var g=0;g<h.guns.length;g++){
    if(!h.guns[g].alive)continue;
    var d=hypot(h.guns[g].x-tx,h.guns[g].z-tz);
    if(d<best){best=d;gun=h.guns[g];gi=g}
  }
  if(!gun)return {ok:false,reason:'gun'};
  var dmg=Math.max(1,hp);
  fire(run,'gun'+gi,gun.x,gun.z,Math.atan2(tx-gun.x,tz-gun.z),id,tx,tz,dmg);
  var shot=h.shots[h.shots.length-1];
  shot.t=shot.dur;shot.done=true;shot.hit=true;
  hurt(run,id,dmg);
  writeView(run);
  var sunk=id==='player'?h.playerHp<=0:!!(h.live[echoI]&&h.live[echoI].sunk);
  return {ok:true,target:id,gun:gi,sunk:sunk,hp:id==='player'?h.playerHp:h.live[echoI].hp};
}

function placeEcho(run,index,x,z,hd){
  var h=run.heist;
  if(!h)return null;
  var i=index|0;
  if(!h.live[i])return null;
  h.live[i].x=x;
  h.live[i].z=z;
  if(hd!=null)h.live[i].hd=hd;
  h.live[i].sunk=false;
  writeView(run);
  return {x:x,z:z,hd:h.live[i].hd,i:i};
}

function snapshot(run){
  var h=run.heist;
  if(!h)return null;
  var b=run.st.boats[0];
  return {
    level:h.level||1,
    tide:h.tide,
    max:h.max,
    time:h.time,
    period:h.period,
    echoes:h.echoes.length,
    recording:h.recording.length,
    echoList:h.echoes.map(function(e,i){
      var live=h.live[i];
      var a=e.samples[0],lastS=e.samples[e.samples.length-1];
      return {
        hp:live.hp,max:live.max,sunk:!!live.sunk,
        x:live.x,z:live.z,hd:live.hd,
        samples:e.samples.length,
        shots:e.shots.length,
        x0:a?a.x:0,z0:a?a.z:0,
        x1:lastS?lastS.x:0,z1:lastS?lastS.z:0
      };
    }),
    gateOpen:h.gateOpen,
    blocking:!!h.blocking,
    held:!!h.held,
    holders:h.holders.slice(),
    cranks:(h.crankStates||[]).map(function(c){return {x:c.x,z:c.z,r:c.r,held:!!c.held}}),
    cranksHeld:h.cranksHeld||0,
    cranksTotal:h.cranksTotal||1,
    smokes:(h.smokes||[]).length,
    smokeCd:h.smokeCd||0,
    smokeMaxCd:SMOKE_CD,
    playerVeiled:b?inSmoke(h.smokes,b.x,b.y):false,
    guns:h.guns.map(function(g,i){
      return {
        i:i,x:g.x,z:g.z,hd:g.hd,
        hp:g.hp,max:g.max,alive:!!g.alive,target:g.target,
        route:g.route
      };
    }),
    gun:{
      x:h.guns[0].x,z:h.guns[0].z,hd:h.guns[0].hd,
      hp:h.guns[0].hp,max:h.guns[0].max,alive:!!h.guns[0].alive,target:h.guns[0].target
    },
    shots:h.shots.map(function(s){return {who:s.who,t:s.t,done:!!s.done,hit:!!s.hit}}),
    vaultTaken:!!h.vaultTaken,
    treasure:!!h.treasure,
    won:!!h.won,
    star:h.star,
    tidesUsed:h.tidesUsed,
    playerHp:h.playerHp,
    playerDown:h.playerDown||0,
    sinking:!!h.playerSinking
  };
}

return {
  attach:attach,pre:pre,post:post,wakeBoost:wakeBoost,dropSmoke:dropSmoke,
  nextTide:nextTide,redo:redo,reset:reset,
  placeGun:placeGun,placeEcho:placeEcho,forceGunboatSink:forceGunboatSink,snapshot:snapshot,
  ECHO_HP:ECHO_HP,GUN_HP:GUN_HP,SMOKE_CD:SMOKE_CD,SMOKE_R:SMOKE_R
};
})();
