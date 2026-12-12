/* Tidekeeper bay sim.
   A 2D height-field: water pressure through cell edges, sediment that
   erodes in fast water and settles in slow or shallow water.
   Deterministic: no randomness. The view reads this field; it does not
   own the water.
   st.pieces is reserved for Step 3 (sandbag, sluice, seawall, tidal mill).
   An empty list leaves the bay unchanged. */
var TKCore=(function(){
var C=20,R=26,DX=4,N=C*R,DT=1/30,SUB=2;
var G=80,FR=0.55,CF=0.28,UMAX=9,HMIN=0.08;
var UE=2.05,CAPK=0.055,RX=1.35,SHALLOW=0.22;
var MAXD=2.4,SLUMPS=2;
var DRAFT=1.05,LOGDRAFT=0.2,DOCKV=0.92;
var CRAB_SPEED=6.5,WADE=0.48,SWIM=0.72,CRAB_BIAS=1.15;
var FLOOD_TIME=1.15,CLIFF=12.5;
/* Critically damped followers: slider motion and the water level it drives.
   Peak speeds stay near the old constant chase, but acceleration eases
   in and out instead of stepping on and slamming off. */
var BODY_W=6.0,TIDE_W=5.6;
var FLOW_PUSH=2.5,COAST_DRAG=0.36,AMAX=5.4,SHOAL_BAND=0.38;
var EX=C-1,EY=R-1;

function pull(s){return -Math.cos(2*Math.PI*s)}
function tideOf(lv,sm,ss){return lv.base+lv.Am*pull(sm)+(lv.As||0)*pull(ss)}
/* Automatic tide for the sailing bay. Phase -pi/2 is low water.
   The whole bay shares one plane: dry ground stays dry, everything
   under the tide line fills to it. Reefs and bars appear and vanish
   with that line instead of a slow river fill. */
/* Day charts keep the original 0.24–0.46 sun. Later bays pass sunLo/sunHi. */
function sunFor(lv,s){
  var k=s*0.5+0.5;
  var lo=lv.sunLo==null?0.24:lv.sunLo;
  var hi=lv.sunHi==null?0.46:lv.sunHi;
  return lo+(hi-lo)*k;
}
function tideLevel(lv,t){
  var period=lv.tidePeriod||52;
  var mid=lv.tideMid==null?lv.base:lv.tideMid;
  var amp=lv.tideAmp==null?lv.Am:lv.tideAmp;
  var phase=(t/period)*Math.PI*2-Math.PI/2;
  var s=Math.sin(phase),c=Math.cos(phase);
  var L=mid+amp*s;
  var label=s>0.62?'High':s<-0.62?'Low':c>0?'Rising':'Falling';
  return {L:L,s:s,c:c,label:label,tide01:(s+1)*0.5,v:amp*(Math.PI*2/period)*c};
}
function planeWater(st,L){
  for(var i=0;i<N;i++){
    var g=ground(st,i);
    st.eta[i]=g>L?g:L;
    st.u[i]=0;st.v[i]=0;
  }
}
function sailTide(lv,st,dt){
  st.t+=dt;
  var td=tideLevel(lv,st.t);
  st.L=td.L;st.Lv=td.v;st.prevL=td.L;
  st.phase=td.label;st.tide01=td.tide01;st.tideS=td.s;
  var sunT=sunFor(lv,td.s);
  st.ss=sunT;st.ssT=sunT;st.ssV=0;
  st.sm=0;st.smT=0;st.smV=0;
  planeWater(st,st.L);
  st.speed=Math.abs(td.v);
  st.won=false;st.lost=false;
}
/* King: sun and moon both high, pulls add. Neap: they oppose, the sun dampens. */
function regime(sm,ss){
  var pm=pull(sm),ps=pull(ss);
  if(pm>0.72&&ps>0.72)return 'king';
  if(pm*ps<-0.42)return 'neap';
  return '';
}
function ground(st,i){return st.bed[i]+st.sand[i]+st.extra[i]}
function cellAt(x,y){
  var c=Math.floor(x/DX),r=Math.floor(y/DX);
  if(c<0)c=0;else if(c>=C)c=C-1;
  if(r<0)r=0;else if(r>=R)r=R-1;
  return r*C+c;
}
function center(c,r){return{x:(c+0.5)*DX,y:(r+0.5)*DX}}

function newState(lv){
  var st={
    t:0,sm:lv.moon,smT:lv.moon,ss:lv.sun==null?0.5:lv.sun,ssT:lv.sun==null?0.5:lv.sun,
    smV:0,ssV:0,Lv:0,
    L:0,prevL:0,phase:'slack',speed:0,flood:0,won:false,lost:false,why:'',events:[],
    bed:new Float64Array(lv.bed),sand:new Float64Array(lv.sand),extra:new Float64Array(N),
    eta:new Float64Array(N),sed:new Float64Array(N),
    u:new Float64Array(N),v:new Float64Array(N),
    qx:new Float64Array(EX*R),qy:new Float64Array(C*EY),
    sx:new Float64Array(EX*R),sy:new Float64Array(C*EY),
    scale:new Float64Array(N),out:new Float64Array(N),dSand:new Float64Array(N),
    ocean:lv.ocean,harbor:lv.harbor,village:lv.village,build:lv.build,pond:lv.pond,
    buildN:lv.buildN|0,buildH:lv.buildH||0,
    boats:[],crabs:[],logs:[],pearl:null,pieces:[]
  };
  st.L=tideOf(lv,st.sm,st.ss);st.prevL=st.L;
  stillFill(st,st.L);
  if(lv.pondLevel){for(var i=0;i<N;i++){if(st.pond[i]){var g=ground(st,i);if(st.eta[i]<lv.pondLevel)st.eta[i]=Math.max(g,lv.pondLevel)}}}
  (lv.boats||[]).forEach(function(b){var p=center(b.c,b.r);st.boats.push({x:p.x,y:p.y,vx:0,vy:0,hd:Math.PI,docked:false,grounded:false,out:false})});
  (lv.crabs||[]).forEach(function(b){var p=center(b.c,b.r),h=center(b.hc,b.hr);st.crabs.push({x:p.x,y:p.y,hx:h.x,hy:h.y,done:false,walking:false,swim:false})});
  (lv.logs||[]).forEach(function(b){var p=center(b.c,b.r);st.logs.push({x:p.x,y:p.y,vx:0,vy:0,out:false,fish:!!b.fish,stuck:false})});
  if(lv.pearl){var p=center(lv.pearl.c,lv.pearl.r);st.pearl={x:p.x,y:p.y,elev:lv.pearl.elev,buried:!!lv.pearl.buried,got:false}}
  if(lv.sail){
    st.t=lv.tideLead==null?2:lv.tideLead;
    var td=tideLevel(lv,st.t);
    st.L=td.L;st.prevL=td.L;st.Lv=td.v;
    st.phase=td.label;st.tide01=td.tide01;st.tideS=td.s;
    st.ss=sunFor(lv,td.s);st.ssT=st.ss;st.sm=0;st.smT=0;
    planeWater(st,st.L);
    if(st.boats[0]){st.boats[0].hd=Math.PI;st.boats[0].sp=0;st.boats[0].grounded=false}
  }
  return st;
}

function stillFill(st,L){
  var eta=st.eta,q=[],qh=0;
  for(var i=0;i<N;i++)eta[i]=ground(st,i);
  for(var i=0;i<N;i++){if(!st.ocean[i])continue;eta[i]=Math.max(ground(st,i),L);q.push(i)}
  while(qh<q.length){
    var i=q[qh++],c=i%C,r=(i/C)|0,wl=eta[i];
    if(r>0)spill(st,q,i-C,wl,L);
    if(r<R-1)spill(st,q,i+C,wl,L);
    if(c>0)spill(st,q,i-1,wl,L);
    if(c<C-1)spill(st,q,i+1,wl,L);
  }
}
function spill(st,q,j,wl,L){
  var sill=ground(st,j);
  if(sill>=L-0.04)return;
  var cap=L<wl?L:wl;
  if(cap<=sill+0.04)return;
  if(st.eta[j]>=cap-0.001)return;
  st.eta[j]=cap;q.push(j);
}

/* Step 3 builds with these. Types: sandbag, sluice, seawall, mill.
   Empty pieces leave the bay unchanged. Mill is accepted and reserved. */
function applyPieces(st){
  if(!st.pieces.length)return;
  st.extra.fill(0);
  for(var k=0;k<st.pieces.length;k++){
    var p=st.pieces[k],i=p.r*C+p.c;
    if(i<0||i>=N)continue;
    if(p.type==='sandbag')st.extra[i]+=1.6;
    else if(p.type==='seawall')st.extra[i]+=8;
    else if(p.type==='sluice'&&!p.open)st.extra[i]+=6;
    else if(p.type==='mill'){/* reserved: no flow change until Step 3 */}
  }
}

function waterSub(st,L,dt){
  var eta=st.eta,qx=st.qx,qy=st.qy,ocean=st.ocean;
  for(var i=0;i<N;i++)if(ocean[i])eta[i]=Math.max(L,ground(st,i));
  // horizontal faces
  for(var r=0;r<R;r++)for(var c=0;c<EX;c++){
    var e=r*EX+c,i=r*C+c,j=i+1;
    var gi=ground(st,i),gj=ground(st,j),sill=gi>gj?gi:gj;
    var top=eta[i]>eta[j]?eta[i]:eta[j],hf=top-sill,q=qx[e];
    if(hf<HMIN){qx[e]=0;continue}
    var dh=eta[j]-eta[i];
    q=(q-G*hf*dt*dh/DX)/(1+dt*(FR+CF*Math.abs(q)/(hf*hf+0.35)));
    var lim=hf*UMAX;if(q>lim)q=lim;else if(q<-lim)q=-lim;
    qx[e]=q;
  }
  for(var r=0;r<EY;r++)for(var c=0;c<C;c++){
    var e=r*C+c,i=r*C+c,j=i+C;
    var gi=ground(st,i),gj=ground(st,j),sill=gi>gj?gi:gj;
    var top=eta[i]>eta[j]?eta[i]:eta[j],hf=top-sill,q=qy[e];
    if(hf<HMIN){qy[e]=0;continue}
    var dh=eta[j]-eta[i];
    q=(q-G*hf*dt*dh/DX)/(1+dt*(FR+CF*Math.abs(q)/(hf*hf+0.35)));
    var lim=hf*UMAX;if(q>lim)q=lim;else if(q<-lim)q=-lim;
    qy[e]=q;
  }
  var out=st.out,scale=st.scale;
  out.fill(0);
  for(var r=0;r<R;r++)for(var c=0;c<EX;c++){
    var q=qx[r*EX+c];if(q>0)out[r*C+c]+=q;else if(q<0)out[r*C+c+1]-=q;
  }
  for(var r=0;r<EY;r++)for(var c=0;c<C;c++){
    var q=qy[r*C+c];if(q>0)out[r*C+c]+=q;else if(q<0)out[r*C+c+C]-=q;
  }
  for(var i=0;i<N;i++){
    if(ocean[i]){scale[i]=1;continue}
    var avail=Math.max(0,eta[i]-ground(st,i))*DX/(dt*1.15);
    scale[i]=out[i]>avail&&out[i]>1e-8?avail/out[i]:1;
  }
  for(var r=0;r<R;r++)for(var c=0;c<EX;c++){
    var e=r*EX+c,q=qx[e];
    if(q>0)q*=scale[r*C+c];else if(q<0)q*=scale[r*C+c+1];
    qx[e]=q;
  }
  for(var r=0;r<EY;r++)for(var c=0;c<C;c++){
    var e=r*C+c,q=qy[e];
    if(q>0)q*=scale[r*C+c];else if(q<0)q*=scale[r*C+c+C];
    qy[e]=q;
  }
  for(var r=0;r<R;r++)for(var c=0;c<C;c++){
    var i=r*C+c;if(ocean[i])continue;
    var qin=(c>0?qx[r*EX+c-1]:0)-(c<EX?qx[r*EX+c]:0)+(r>0?qy[(r-1)*C+c]:0)-(r<EY?qy[r*C+c]:0);
    eta[i]+=qin*dt/DX;
    var g=ground(st,i);if(eta[i]<g)eta[i]=g;
  }
  // velocities + sediment
  var u=st.u,v=st.v,sed=st.sed,AREA=DX*DX;
  for(var r=0;r<R;r++)for(var c=0;c<C;c++){
    var i=r*C+c,h=eta[i]-ground(st,i);
    if(h<0.05||ocean[i]){u[i]=0;v[i]=0;continue}
    var qw=c>0?qx[r*EX+c-1]:0,qe=c<EX?qx[r*EX+c]:0;
    var qn=r>0?qy[(r-1)*C+c]:0,qs=r<EY?qy[r*C+c]:0;
    var uu,vv,hd=h>0.4?h:0.4;
    if(c===0)uu=qe/hd;else if(c===EX)uu=qw/hd;else uu=(qw+qe)*0.5/hd;
    if(r===0)vv=qs/hd;else if(r===EY)vv=qn/hd;else vv=(qn+qs)*0.5/hd;
    if(uu>UMAX)uu=UMAX;else if(uu<-UMAX)uu=-UMAX;
    if(vv>UMAX)vv=UMAX;else if(vv<-UMAX)vv=-UMAX;
    u[i]=uu;v[i]=vv;
  }
  var fx=st.qx,fy=st.qy; // reuse after we'll have copied? NO don't overwrite qx. Use local sediment flux via scale array after... 
  // sediment fluxes stored temporarily in out[] is too small. Use dSand as x-flux scratch? Need two arrays.
  // Dedicated: st.sx st.sy allocated.
  var sx=st.sx,sy=st.sy;
  for(var r=0;r<R;r++)for(var c=0;c<EX;c++){
    var q=qx[r*EX+c],fl=0;
    if(q>1e-6){var i=r*C+c,h=eta[i]-ground(st,i),vol=Math.max(h,0.25)*AREA;fl=q*DX*sed[i]/vol;if(fl*dt>sed[i]*0.45)fl=sed[i]*0.45/dt}
    else if(q<-1e-6){var j=r*C+c+1,h2=eta[j]-ground(st,j),vol2=Math.max(h2,0.25)*AREA;fl=q*DX*sed[j]/vol2;if(-fl*dt>sed[j]*0.45)fl=-sed[j]*0.45/dt}
    sx[r*EX+c]=fl;
  }
  for(var r=0;r<EY;r++)for(var c=0;c<C;c++){
    var q=qy[r*C+c],fl=0;
    if(q>1e-6){var i=r*C+c,h=eta[i]-ground(st,i),vol=Math.max(h,0.25)*AREA;fl=q*DX*sed[i]/vol;if(fl*dt>sed[i]*0.45)fl=sed[i]*0.45/dt}
    else if(q<-1e-6){var j=r*C+c+C,h2=eta[j]-ground(st,j),vol2=Math.max(h2,0.25)*AREA;fl=q*DX*sed[j]/vol2;if(-fl*dt>sed[j]*0.45)fl=-sed[j]*0.45/dt}
    sy[r*C+c]=fl;
  }
  for(var r=0;r<R;r++)for(var c=0;c<C;c++){
    var i=r*C+c;
    if(!ocean[i]){
      var sin=(c>0?sx[r*EX+c-1]:0)-(c<EX?sx[r*EX+c]:0)+(r>0?sy[(r-1)*C+c]:0)-(r<EY?sy[r*C+c]:0);
      sed[i]+=sin*dt;if(sed[i]<0)sed[i]=0;
    }else sed[i]=0;
    if(ocean[i]||st.bed[i]>CLIFF)continue;
    var h=eta[i]-ground(st,i),sp=Math.hypot(u[i],v[i]);
    if(h<=SHALLOW){
      if(sed[i]>0){st.sand[i]+=sed[i]/AREA;sed[i]=0}
      continue;
    }
    var ex=sp-UE,cap=0;
    if(ex>0)cap=CAPK*ex*Math.sqrt(ex)*Math.min(h,2.2)*AREA;
    if(sed[i]<cap){
      var e=RX*(cap-sed[i])*dt,av=st.sand[i]*AREA;if(e>av)e=av;
      if(e>0){st.sand[i]-=e/AREA;sed[i]+=e}
    }else{
      var d=RX*(sed[i]-cap)*dt;if(d>sed[i])d=sed[i];
      sed[i]-=d;st.sand[i]+=d/AREA;
    }
    if(h<0.55&&sed[i]>0){var drop=sed[i]*(0.55-h)/0.55;st.sand[i]+=drop/AREA;sed[i]-=drop}
  }
  for(var i=0;i<N;i++){if(ocean[i])continue;var g=ground(st,i);if(eta[i]<g)eta[i]=g}
  var flux=0;
  for(var r=0;r<R;r++)for(var c=0;c<EX;c++){
    var i=r*C+c,q=qx[r*EX+c];
    if(ocean[i]&&!ocean[i+1])flux+=q;else if(ocean[i+1]&&!ocean[i])flux-=q;
  }
  for(var r=0;r<EY;r++)for(var c=0;c<C;c++){
    var i=r*C+c,q=qy[r*C+c];
    if(ocean[i]&&!ocean[i+C])flux+=q;else if(ocean[i+C]&&!ocean[i])flux-=q;
  }
  st.oceanFlux=flux;
}

function slump(st){
  var ds=st.dSand,ocean=st.ocean;
  for(var pass=0;pass<SLUMPS;pass++){
    ds.fill(0);
    for(var r=0;r<R;r++)for(var c=0;c<C;c++){
      var i=r*C+c;if(ocean[i]||st.bed[i]>CLIFF)continue;
      var gi=ground(st,i);
      if(c<EX)slide(st,ds,i,i+1,gi);
      if(r<EY)slide(st,ds,i,i+C,gi);
    }
    for(var i=0;i<N;i++){if(ds[i]!==0){st.sand[i]+=ds[i];if(st.sand[i]<0)st.sand[i]=0;var g=ground(st,i);if(st.eta[i]<g)st.eta[i]=g}}
  }
}
function slide(st,ds,i,j,gi){
  if(st.ocean[j]||st.bed[j]>CLIFF)return;
  var gj=ground(st,j),df=gi-gj;
  if(Math.abs(df)<=MAXD)return;
  var hi=df>0?i:j,lo=df>0?j:i;
  // A rock ledge holds sand. Only slump where the beds themselves could
  // support a slope, so a spit can stand above a deep channel.
  if(st.bed[hi]-st.bed[lo]>MAXD*0.8)return;
  var m=(Math.abs(df)-MAXD)*0.5;
  if(m>st.sand[hi]+ds[hi])m=st.sand[hi]+ds[hi];
  if(m>0){ds[hi]-=m;ds[lo]+=m}
}

function sampleInto(st,x,y,out){
  var c=x/DX-0.5,r=y/DX-0.5;
  if(c<0)c=0;else if(c>C-1.001)c=C-1.001;
  if(r<0)r=0;else if(r>R-1.001)r=R-1.001;
  var c0=c|0,r0=r|0,c1=c0+1,r1=r0+1,tx=c-c0,ty=r-r0,itx=1-tx,ity=1-ty;
  var i00=r0*C+c0,i10=r0*C+c1,i01=r1*C+c0,i11=r1*C+c1;
  var bed=st.bed,sand=st.sand,extra=st.extra,eta=st.eta,u=st.u,v=st.v;
  var b00=bed[i00],b10=bed[i10],b01=bed[i01],b11=bed[i11];
  var s00=sand[i00],s10=sand[i10],s01=sand[i01],s11=sand[i11];
  var e00=extra[i00],e10=extra[i10],e01=extra[i01],e11=extra[i11];
  out.bed=(b00*itx+b10*tx)*ity+(b01*itx+b11*tx)*ty;
  out.sand=(s00*itx+s10*tx)*ity+(s01*itx+s11*tx)*ty;
  out.extra=(e00*itx+e10*tx)*ity+(e01*itx+e11*tx)*ty;
  out.ground=out.bed+out.sand+out.extra;
  out.eta=(eta[i00]*itx+eta[i10]*tx)*ity+(eta[i01]*itx+eta[i11]*tx)*ty;
  out.u=(u[i00]*itx+u[i10]*tx)*ity+(u[i01]*itx+u[i11]*tx)*ty;
  out.v=(v[i00]*itx+v[i10]*tx)*ity+(v[i01]*itx+v[i11]*tx)*ty;
  out.i=cellAt(x,y);
  return out;
}
function sample(st,x,y){return sampleInto(st,x,y,{});}
var SCRATCH={};
function depthAt(st,x,y){var s=sampleInto(st,x,y,SCRATCH);return s.eta-s.ground}
function inside(x,y){return x>DX*0.35&&y>DX*0.35&&x<DX*(C-0.35)&&y<DX*(R-0.35)}

/* Exact critically damped step. Velocity is continuous, and a resting
   release does not overshoot the target. */
function springTo(x,v,target,w,dt){
  var A=x-target,B=v+w*A,e=Math.exp(-w*dt),ee=(A+B*dt)*e,v2=(B-w*(A+B*dt))*e;
  if(Math.abs(ee)<1e-5&&Math.abs(v2)<1e-4)return {x:target,v:0};
  return {x:target+ee,v:v2};
}
function clampTide(lv,st){
  var lo=lv.base-lv.Am-(lv.As||0)-0.04,hi=lv.base+lv.Am+(lv.As||0)+0.04;
  if(st.L<lo){st.L=lo;if(st.Lv<0)st.Lv=0}
  else if(st.L>hi){st.L=hi;if(st.Lv>0)st.Lv=0}
}
function smooth01(x,a,b){var t=(x-a)/(b-a);if(t<0)t=0;else if(t>1)t=1;return t*t*(3-2*t)}
function angDiff(a,b){var d=b-a;while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;return d}
function harborCenter(st){
  if(st._hc!==undefined)return st._hc;
  var n=0,x=0,y=0;
  for(var i=0;i<N;i++)if(st.harbor[i]){var c=i%C,r=(i/C)|0;x+=(c+0.5)*DX;y+=(r+0.5)*DX;n++}
  st._hc=n?{x:x/n,y:y/n,n:n}:null;
  return st._hc;
}

function moveFloater(st,b,dt,draft,oceanLose){
  if(b.docked||b.out)return;
  var s=sample(st,b.x,b.y),dep=s.eta-s.ground;
  if(dep<draft){b.grounded=true;b.stuck=true;b.vx=0;b.vy=0;return}
  b.grounded=false;b.stuck=false;
  b.vx+=(s.u*0.92-b.vx)*Math.min(1,dt*3);
  b.vy+=(s.v*0.92-b.vy)*Math.min(1,dt*3);
  var nx=b.x+b.vx*dt,ny=b.y+b.vy*dt;
  if(!inside(nx,ny)){b.vx=0;b.vy=0;return}
  var d1=depthAt(st,nx,ny);
  if(d1>=draft*0.82){b.x=nx;b.y=ny}
  else{
    var dx=depthAt(st,nx,b.y),dy=depthAt(st,b.x,ny);
    if(dx>=draft*0.82&&inside(nx,b.y))b.x=nx;else b.vx=0;
    if(dy>=draft*0.82&&inside(b.x,ny))b.y=ny;else b.vy=0;
  }
  var i=cellAt(b.x,b.y);
  if(st.ocean[i]){
    if(oceanLose)return 'sea';
    b.out=true;return b.fish?'fishout':'logout';
  }
  return null;
}

function canFloat(st,x,y,minD){return inside(x,y)&&depthAt(st,x,y)>=minD}

/* Pressed against a shore or a shoal, keep the along-bank part of the
   velocity and bleed the part that is trying to climb out of the water.
   A hard zero there is what made the hull snag and twitch. */
function slideBoat(st,b,dt,draft){
  var sp0=Math.hypot(b.vx,b.vy);
  // Way on the hull carries her across a brief thin sheet. Adrift, she grounds.
  var minD=draft*(sp0>2.2?0.7:sp0>1.1?0.78:0.86);
  var nx=b.x+b.vx*dt,ny=b.y+b.vy*dt;
  if(canFloat(st,nx,ny,minD)){b.x=nx;b.y=ny;return}
  var h=0.7,d0=depthAt(st,b.x,b.y);
  var gx=depthAt(st,b.x+h,b.y)-depthAt(st,b.x-h,b.y);
  var gy=depthAt(st,b.x,b.y+h)-depthAt(st,b.x,b.y-h);
  var gl=Math.hypot(gx,gy);
  if(gl>1e-4){
    gx/=gl;gy/=gl;
    var into=b.vx*(-gx)+b.vy*(-gy);
    if(into>0){
      // Bleed the bank-normal part at a capped rate so the hull slides
      // along the tangent instead of stopping in one frame.
      var bleed=Math.min(into,6*dt);
      b.vx+=gx*bleed;b.vy+=gy*bleed;
      var fr=Math.max(0,1-0.55*dt);
      b.vx*=fr;b.vy*=fr;
    }
  }
  var m=DX*0.35,maxX=DX*(C-0.35),maxY=DX*(R-0.35);
  if(b.x<m+0.15&&b.vx<0)b.vx=0;
  if(b.x>maxX-0.15&&b.vx>0)b.vx=0;
  if(b.y<m+0.15&&b.vy<0)b.vy=0;
  if(b.y>maxY-0.15&&b.vy>0)b.vy=0;
  nx=b.x+b.vx*dt;ny=b.y+b.vy*dt;
  if(canFloat(st,nx,ny,minD)){b.x=nx;b.y=ny;return}
  if(canFloat(st,nx,b.y,minD*0.96)){b.x=nx;b.vy*=Math.max(0,1-0.8*dt);return}
  if(canFloat(st,b.x,ny,minD*0.96)){b.y=ny;b.vx*=Math.max(0,1-0.8*dt);return}
  b.vx*=Math.max(0,1-1.5*dt);
  b.vy*=Math.max(0,1-1.5*dt);
  if(d0<draft*0.62)b.grounded=true;
}

function moveBoat(st,b,dt,draft){
  if(b.docked||b.out)return null;
  if(b.hd==null)b.hd=Math.PI;
  if(b.docking){
    var damp=Math.max(0,1-3.6*dt);
    b.vx*=damp;b.vy*=damp;
    var gx=b.x+b.vx*dt,gy=b.y+b.vy*dt;
    if(inside(gx,gy)){b.x=gx;b.y=gy}
    return null;
  }
  var s=sampleInto(st,b.x,b.y,SCRATCH);
  var dep=s.eta-s.ground,uu=s.u,vv=s.v;
  var flow=Math.hypot(uu,vv),sp0=Math.hypot(b.vx,b.vy);
  var aground=dep<draft*0.5;
  var k=aground?3.2:(COAST_DRAG+(FLOW_PUSH-COAST_DRAG)*smooth01(flow,0.12,1.15));
  var tx=aground?0:uu*0.95,ty=aground?0:vv*0.95;
  var ax=(tx-b.vx)*k,ay=(ty-b.vy)*k,am=Math.hypot(ax,ay);
  if(am>AMAX){ax*=AMAX/am;ay*=AMAX/am}
  b.vx+=ax*dt;b.vy+=ay*dt;
  if(dep<draft+SHOAL_BAND){
    var t=dep<=draft*0.42?1:(draft+SHOAL_BAND-dep)/((draft+SHOAL_BAND)-draft*0.42);
    if(t<0)t=0;else if(t>1)t=1;
    // A hull with way sheds speed gently. A slow one settles onto the shoal.
    var moving=Math.min(1,sp0/2.4);
    var drag=(0.4+t*3.6)*(aground?1.35:(1-0.62*moving));
    if(sp0>0.35)drag=Math.min(drag,5.5/sp0);
    var keep=Math.max(0,1-drag*dt);
    b.vx*=keep;b.vy*=keep;
    b.grounded=dep<draft*0.62&&sp0<0.7;
  }else b.grounded=false;
  b.stuck=b.grounded;
  var sp=Math.hypot(b.vx,b.vy);
  if(sp>0.1){
    var follow=1-Math.exp(-2.4*dt);
    b.hd+=angDiff(b.hd,Math.atan2(b.vx,b.vy))*follow;
  }
  slideBoat(st,b,dt,draft);
  if(st.ocean[cellAt(b.x,b.y)])return 'sea';
  return null;
}

/* Once she is slow and near the anchorage, ease her toward the ring
   and take the dock without asking for a dead stop on one cell. */
function steerDock(st,b,dt){
  if(b.docked||b.out)return false;
  if(b.docking){
    if(Math.hypot(b.vx,b.vy)<0.16){b.docked=true;b.docking=false;b.vx=0;b.vy=0;return true}
    return false;
  }
  if(b.grounded)return false;
  var c=harborCenter(st);if(!c)return false;
  var dx=c.x-b.x,dy=c.y-b.y,dist=Math.hypot(dx,dy);
  var i=cellAt(b.x,b.y),inH=!!st.harbor[i];
  if(!inH&&dist>6)return false;
  var s=sampleInto(st,b.x,b.y,SCRATCH);
  var flow=Math.hypot(s.u,s.v);
  var calm=flow<1.45||st.phase==='slack'||(inH&&flow<2.1);
  // Glide toward the ring at a speed that shrinks with the distance.
  // A constant thrust here held a cruise and she never settled.
  if(calm&&dist<9){
    var want=Math.min(0.68,Math.max(0,dist-0.4)*0.36);
    var tx=dist>0.08?dx/dist*want:0,ty=dist>0.08?dy/dist*want:0;
    var ax=tx-b.vx,ay=ty-b.vy,am=Math.hypot(ax,ay),cap=(inH?4.2:2.4)*dt;
    if(am>cap&&am>0){ax*=cap/am;ay*=cap/am}
    b.vx+=ax;b.vy+=ay;
  }
  var sp=Math.hypot(b.vx,b.vy);
  var close=inH&&dist<3.3&&sp<1.15&&flow<1.7;
  if(inH&&((dist<7.4&&sp<DOCKV&&calm)||close)){
    b.docking=true;
    return false;
  }
  return false;
}

function crabStep(st,cr,dt){
  if(cr.done)return null;
  var dx=cr.hx-cr.x,dy=cr.hy-cr.y,dist=Math.hypot(dx,dy);
  if(dist<DX*0.55){cr.done=true;cr.walking=false;cr.swim=false;return 'home'}
  var s=sample(st,cr.x,cr.y),dep=s.eta-s.ground;
  if(st.ocean[s.i])return 'sea';
  if(dep>=SWIM){
    cr.swim=true;cr.walking=false;
    var inv=dist>0.001?1/dist:0;
    var nx=cr.x+(s.u*0.7+dx*inv*CRAB_BIAS)*dt,ny=cr.y+(s.v*0.7+dy*inv*CRAB_BIAS)*dt;
    if(!inside(nx,ny)){cr.swim=true}
    else{
      var di=cellAt(nx,ny);
      if(st.bed[di]>CLIFF){
        var ax=cellAt(nx,cr.y),ay=cellAt(cr.x,ny);
        if(st.bed[ax]<=CLIFF&&!st.ocean[ax])cr.x=nx;
        if(st.bed[ay]<=CLIFF&&!st.ocean[ay])cr.y=ny;
      }else{cr.x=nx;cr.y=ny}
    }
  }else{
    cr.swim=false;
    var best=null,bestD=dist,step=CRAB_SPEED*dt;
    var dirs=[[1,0],[-1,0],[0,1],[0,-1],[0.7,0.7],[0.7,-0.7],[-0.7,0.7],[-0.7,-0.7]];
    for(var k=0;k<8;k++){
      var nx=cr.x+dirs[k][0]*step,ny=cr.y+dirs[k][1]*step;
      if(!inside(nx,ny))continue;
      var ss=sample(st,nx,ny),dd=ss.eta-ss.ground;
      if(dd>=SWIM||st.bed[ss.i]>CLIFF||st.ocean[ss.i])continue;
      var nd=Math.hypot(cr.hx-nx,cr.hy-ny);
      if(nd<bestD-0.001){bestD=nd;best=[nx,ny]}
    }
    if(best){cr.x=best[0];cr.y=best[1];cr.walking=true}else cr.walking=false;
  }
  var i2=cellAt(cr.x,cr.y);
  if(st.ocean[i2])return 'sea';
  if(Math.hypot(cr.hx-cr.x,cr.hy-cr.y)<DX*0.55){cr.done=true;cr.walking=false;cr.swim=false;return 'home'}
  return null;
}

function barDone(st){
  if(!st.buildN)return true;
  var n=0,sum=0,mn=1e9;
  for(var i=0;i<N;i++)if(st.build[i]){var g=ground(st,i);sum+=g;if(g<mn)mn=g;n++}
  return mn>=st.buildH-1e-4;
}

function step(lv,st,dt){
  if(st.won||st.lost)return;
  if(!(dt>0))return;
  if(lv&&lv.sail){sailTide(lv,st,dt);return}
  st.t+=dt;
  var sm=springTo(st.sm,st.smV||0,st.smT,BODY_W,dt);
  st.sm=sm.x;st.smV=sm.v;
  var ss=springTo(st.ss,st.ssV||0,st.ssT,BODY_W,dt);
  st.ss=ss.x;st.ssV=ss.v;
  var target=tideOf(lv,st.sm,st.ss);
  var wl=springTo(st.L,st.Lv||0,target,TIDE_W,dt);
  st.L=wl.x;st.Lv=wl.v;
  clampTide(lv,st);
  var L=st.L;
  applyPieces(st);
  var sub=dt/SUB;
  for(var s=0;s<SUB;s++)waterSub(st,L,sub);
  slump(st);
  var spd=0,wet=0;
  for(var i=0;i<N;i++){if(st.ocean[i])continue;var h=st.eta[i]-ground(st,i);if(h>0.2){spd+=Math.hypot(st.u[i],st.v[i]);wet++}}
  st.speed=wet?spd/wet:0;
  var dL=L-st.prevL;st.prevL=L;
  var flux=st.oceanFlux||0;
  st.phase=Math.abs(flux)<1.1&&st.speed<0.8?'slack':flux>=0?'flood':'ebb';
  var draft=lv.draft||DRAFT,exitGoal=!!lv.boatExit;
  for(var j=0;j<st.boats.length;j++){
    var b=st.boats[j];if(b.docked||b.out)continue;
    var ev=moveBoat(st,b,dt,draft);
    if(ev==='sea'){
      if(exitGoal){b.out=true;st.events.push('exit');continue}
      st.lost=true;st.why='boat';st.events.push('lose');return
    }
    if(exitGoal)continue;
    if(steerDock(st,b,dt))st.events.push('dock');
  }
  for(var j=0;j<st.crabs.length;j++){
    var ev2=crabStep(st,st.crabs[j],dt);
    if(ev2==='sea'){st.lost=true;st.why='crab';st.events.push('lose');return}
    if(ev2==='home')st.events.push('home');
  }
  for(var j=0;j<st.logs.length;j++){
    var lg=st.logs[j];if(lg.out)continue;
    var ev3=moveFloater(st,lg,dt,LOGDRAFT,false);
    if(ev3)st.events.push(ev3);
  }
  if(st.village){
    var over=false,line=lv.floodLine||9;
    for(var i=0;i<N;i++)if(st.village[i]&&st.eta[i]>line&&st.eta[i]>ground(st,i)+0.08)over=true;
    if(over)st.flood+=dt/FLOOD_TIME;else st.flood=Math.max(0,st.flood-dt*0.45);
    if(st.flood>=1){st.flood=1;st.lost=true;st.why='village';st.events.push('lose');return}
  }
  var all=barDone(st);
  for(var j=0;j<st.boats.length;j++){
    var bb=st.boats[j];
    if(lv.boatExit){if(!bb.out)all=false}
    else if(!bb.docked)all=false;
  }
  for(var j=0;j<st.crabs.length;j++)if(!st.crabs[j].done)all=false;
  for(var j=0;j<st.logs.length;j++)if(!st.logs[j].out)all=false;
  var goals=(st.boats.length+st.crabs.length+st.logs.length+st.buildN)>0;
  if(all&&goals){st.won=true;st.events.push('win')}
}

function pearlOpen(st){
  var p=st.pearl;if(!p||p.got)return false;
  var i=cellAt(p.x,p.y),g=ground(st,i),h=st.eta[i]-g;
  if(p.buried)return g<=p.elev&&h<1.15;
  return h<0.8;
}
function collectPearl(st){if(pearlOpen(st)){st.pearl.got=true;st.events.push('pearl');return true}return false}
function stars(lv,st){
  if(!st.won)return 0;
  var n=1;
  if(st.t<=lv.par+1e-6)n++;
  if(st.t<=lv.par*0.75+1e-6)n++;
  return n;
}

function snap(st){
  return{t:st.t,sm:st.sm,smT:st.smT,ss:st.ss,ssT:st.ssT,smV:st.smV||0,ssV:st.ssV||0,L:st.L,Lv:st.Lv||0,prevL:st.prevL,flood:st.flood,
    sand:st.sand.slice(),eta:st.eta.slice(),sed:st.sed.slice(),extra:st.extra.slice(),
    qx:st.qx.slice(),qy:st.qy.slice(),u:st.u.slice(),v:st.v.slice(),
    boats:st.boats.map(copy),crabs:st.crabs.map(copy),logs:st.logs.map(copy),
    pearl:st.pearl?copy(st.pearl):null,pieces:st.pieces.map(copy)};
}
function copy(o){var n={};for(var k in o)n[k]=o[k];return n}
function restore(st,s){
  st.t=s.t;st.sm=s.sm;st.smT=s.smT;st.ss=s.ss;st.ssT=s.ssT;st.smV=s.smV||0;st.ssV=s.ssV||0;st.L=s.L;st.Lv=s.Lv||0;st.prevL=s.prevL;st.flood=s.flood;
  st.sand.set(s.sand);st.eta.set(s.eta);st.sed.set(s.sed);st.extra.set(s.extra);
  st.qx.set(s.qx);st.qy.set(s.qy);st.u.set(s.u);st.v.set(s.v);
  st.boats=s.boats.map(copy);st.crabs=s.crabs.map(copy);st.logs=s.logs.map(copy);
  st.pearl=s.pearl?copy(s.pearl):null;st.pieces=s.pieces.map(copy);
  st.won=false;st.lost=false;st.why='';st.events=[];
}

function ascii(st){
  var rows=[];
  for(var r=0;r<R;r++){var line='';for(var c=0;c<C;c++){var i=r*C+c;if(st.ocean[i]){line+='o';continue}var h=st.eta[i]-ground(st,i);if(h>0.3){var sp=Math.hypot(st.u[i],st.v[i]);line+=sp>2?'~':sp>0.6?':':'.'}else if(st.sand[i]>1.2)line+='s';else if(st.bed[i]>CLIFF)line+='#';else line+=',';}rows.push(line)}
  return rows.join('\n');
}

return{C:C,R:R,DX:DX,N:N,DT:DT,DRAFT:DRAFT,DOCKV:DOCKV,pull:pull,tideOf:tideOf,regime:regime,newState:newState,ground:ground,cellAt:cellAt,center:center,sample:sample,sampleInto:sampleInto,depthAt:depthAt,step:step,pearlOpen:pearlOpen,collectPearl:collectPearl,stars:stars,snap:snap,restore:restore,barDone:barDone,ascii:ascii,applyPieces:applyPieces};
})();
if(typeof module!=='undefined')module.exports=TKCore;
