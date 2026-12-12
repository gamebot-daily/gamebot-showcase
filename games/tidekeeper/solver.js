/* Beam search over tide targets. Plays the real sim in sim.js. */
const K=require('./sim.js');
const LV=require('./levels.js');
const DT=K.DT;

function harborCells(lv){const a=[];for(let i=0;i<K.N;i++)if(lv.harbor[i])a.push(i);return a}
function oceanCells(lv){const a=[];for(let i=0;i<K.N;i++)if(lv.ocean[i])a.push(i);return a}

function distCell(x,y,cells){
  let best=1e9;
  for(let k=0;k<cells.length;k++){
    const i=cells[k],c=i%K.C,r=(i/K.C)|0;
    const dx=x-(c+0.5)*K.DX,dy=y-(r+0.5)*K.DX;
    const d=dx*dx+dy*dy;if(d<best)best=d;
  }
  return Math.sqrt(best);
}

function barMin(st){
  if(!st.buildN)return 0;
  let mn=1e9;
  for(let i=0;i<K.N;i++)if(st.build[i]){const g=K.ground(st,i);if(g<mn)mn=g}
  return mn;
}

function score(lv,st,H,O){
  if(st.won)return 1e7-st.t*8+(st.pearl&&st.pearl.got?400:0);
  let sc=0;
  for(let i=0;i<st.boats.length;i++){
    const b=st.boats[i];
    sc+=b.docked?500:(-distCell(b.x,b.y,H)*2-(b.grounded?30:0));
  }
  for(let i=0;i<st.crabs.length;i++){
    const c=st.crabs[i];
    sc+=c.done?500:-Math.hypot(c.x-c.hx,c.y-c.hy)*2;
  }
  for(let i=0;i<st.logs.length;i++){
    const l=st.logs[i];
    sc+=l.out?500:-distCell(l.x,l.y,O)*1.4;
  }
  if(st.buildN)sc+=(barMin(st)/Math.max(0.5,st.buildH))*650;
  if(st.pearl&&st.pearl.got)sc+=120;
  sc-=st.flood*100;
  sc-=st.t*0.2;
  return sc;
}

function act(lv,st,a,dur){
  st.smT=a[0];st.ssT=a[1];
  const n=Math.round(dur/DT);
  for(let i=0;i<n;i++){K.step(lv,st,DT);K.collectPearl(st);if(st.won||st.lost)break}
}

function actions(lv,opt){
  const M=opt.moons||[0,0.25,0.5];
  const S=lv.As?(opt.suns||[0,0.25,0.5]):[0.5];
  const A=[];
  for(const m of M)for(const s of S)A.push([m,s]);
  return A;
}

function solve(i,opt){
  opt=opt||{};
  const lv=LV[i];
  if(!lv||lv.sail)return null;
  const H=harborCells(lv),O=oceanCells(lv);
  const A=actions(lv,opt);
  const D=opt.dur||[2,4,8];
  const BW=opt.bw||12,DEP=opt.depth||8;
  let beam=[{st:K.newState(lv),plan:[]}];
  let best=null;
  for(let d=0;d<DEP;d++){
    const next=[];
    for(const node of beam){
      for(const a of A)for(const du of D){
        const st=K.newState(lv);
        K.restore(st,K.snap(node.st));
        act(lv,st,a,du);
        if(st.lost)continue;
        const plan=node.plan.concat([[a[0],a[1],du]]);
        const item={st,plan};
        if(st.won){if(!best||score(lv,st,H,O)>score(lv,best.st,H,O))best=item}
        else next.push(item);
      }
    }
    next.sort((p,q)=>score(lv,q.st,H,O)-score(lv,p.st,H,O));
    const seen=new Set();beam=[];
    for(const n of next){
      const s=n.st;
      const key=[
        s.boats.map(b=>((b.x/6)|0)+','+((b.y/6)|0)+(b.docked?'d':'')).join(';'),
        s.crabs.map(c=>((c.x/8)|0)+','+((c.y/8)|0)+(c.done?'h':'')).join(';'),
        s.logs.map(l=>l.out?'o':((l.x/6)|0)+','+((l.y/6)|0)).join(';'),
        stBuildKey(s),
        (s.L*2|0),
        s.pearl&&s.pearl.got?1:0
      ].join('|');
      if(seen.has(key))continue;
      seen.add(key);beam.push(n);
      if(beam.length>=BW)break;
    }
    if(best&&(!lv.pearl||best.st.pearl.got))break;
    if(!beam.length)break;
  }
  return best;
}
function stBuildKey(st){
  if(!st.buildN)return '';
  return (barMin(st)*2|0).toString();
}

function optsFor(i){
  const lv=LV[i];
  if(lv.buildN)return {dur:[3,4],depth:10,bw:8,moons:[0,0.5]};
  if(lv.logs.some(l=>l.fish)||(lv.sand&&false))return {dur:[4,6,8],depth:8,bw:10};
  if(i===6)return {dur:[4,6,8],depth:6,bw:8};
  if(i===5)return {dur:[4,5,6],depth:8,bw:10};
  if(i===9)return {dur:[6,8,12],depth:5,bw:10};
  if(lv.As)return {dur:[4,6,8],depth:7,bw:10};
  return {dur:[4,6,10],depth:6,bw:10};
}

if(require.main===module){
  const which=process.argv[2]?process.argv[2].split(',').map(Number):LV.map((_,i)=>i);
  for(const i of which){
    const t0=Date.now();
    if(LV[i].sail){console.log(i+1,LV[i].name,'sailed, not solved');continue}
    const b=solve(i,optsFor(i));
    const sec=((Date.now()-t0)/1000).toFixed(1);
    if(!b){console.log(i+1,LV[i].name,'UNSOLVED',sec+'s');continue}
    console.log(i+1,LV[i].name,'t='+b.st.t.toFixed(1),'pearl='+(b.st.pearl?b.st.pearl.got:'-'),'steps='+b.plan.length,sec+'s',JSON.stringify(b.plan));
  }
}
module.exports={solve,optsFor};
