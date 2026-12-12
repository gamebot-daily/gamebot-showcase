/* Lumen Bay. One open archipelago for direct sailing.
   The grid is 20 by 26 cells, 4 units each. Low rows are north.
   Water deeper than the tide reads as sea; the reef and the sandbars
   are the tide gates. Home port is the southern cove. */
var TK_LEVELS=(function(){
var C=20,R=26,N=C*R;

function idx(c,r){return r*C+c}

function emptyMap(){
  var bed=new Float64Array(N),sand=new Float64Array(N);
  var ocean=new Uint8Array(N),harbor=new Uint8Array(N);
  var village=new Uint8Array(N),build=new Uint8Array(N),pond=new Uint8Array(N);
  for(var i=0;i<N;i++)bed[i]=13.8;
  return {bed:bed,sand:sand,ocean:ocean,harbor:harbor,village:village,build:build,pond:pond};
}
function setCell(M,c,r,bed,sand,kind){
  if(c<0||r<0||c>=C||r>=R)return;
  var i=idx(c,r);
  M.bed[i]=bed;
  M.sand[i]=sand||0;
  M.ocean[i]=kind==='ocean'?1:0;
  M.harbor[i]=kind==='harbor'?1:0;
}
function paint(M,c0,c1,r0,r1,bed,sand,kind){
  for(var r=r0;r<=r1;r++)for(var c=c0;c<=c1;c++)setCell(M,c,r,bed,sand,kind);
}

function finish(def,M){
  var boats=def.boats||[],harborN=0,oceanN=0;
  for(var i=0;i<N;i++){if(M.harbor[i])harborN++;if(M.ocean[i])oceanN++}
  if(!oceanN)throw new Error(def.name+' has no ocean');
  if(!def.boatExit&&!harborN)throw new Error(def.name+' has no harbor');
  boats.forEach(function(b){
    var i=idx(b.c,b.r);
    if(M.ocean[i])throw new Error(def.name+' boat starts in the ocean');
  });
  return {
    name:def.name,hint:def.hint,goal:def.goal,par:def.par||0,
    base:def.base,Am:def.Am,As:def.As||0,
    moon:def.moon,sun:def.sun==null?null:def.sun,
    draft:def.draft||0,boatExit:!!def.boatExit,
    floodLine:def.floodLine==null?20:def.floodLine,
    pondLevel:0,buildH:0,buildN:0,gate:def.gate||null,marks:def.marks||[],
    bed:M.bed,sand:M.sand,ocean:M.ocean,harbor:M.harbor,
    village:M.village,build:M.build,pond:M.pond,
    boats:boats,crabs:[],logs:[],pearl:null,
    sail:!!def.sail,
    tideMid:def.tideMid==null?def.base:def.tideMid,
    tideAmp:def.tideAmp==null?def.Am:def.tideAmp,
    tidePeriod:def.tidePeriod||52,
    tideLead:def.tideLead==null?2:def.tideLead,
    wrecks:def.wrecks||[],
    crates:def.crates||[],
    portRadius:def.portRadius||6
  };
}

/* North lagoon sits behind a reef. The east gut is the long way in.
   The straight road north from the cove is open water until that reef.
   Sandbars on either hand carry the wrecks. */
function lumen(){
  var M=emptyMap();
  paint(M,0,19,0,0,13.95,0);
  paint(M,0,19,1,1,11.7,0.04);
  paint(M,3,16,1,1,11.35,0.05);

  paint(M,0,3,1,10,11.45,0.04);
  paint(M,1,2,3,6,12.6,0);

  paint(M,18,19,1,17,11.55,0.04);
  paint(M,18,19,3,6,12.5,0);

  paint(M,4,14,2,6,1.7,0);
  paint(M,15,17,2,11,1.66,0);
  paint(M,3,14,7,8,5.82,0);

  paint(M,2,17,9,17,1.7,0);
  paint(M,13,13,11,11,12.3,0);
  paint(M,6,8,12,14,12.2,0);
  paint(M,2,4,14,15,4.7,0);
  paint(M,14,17,15,16,5.05,0);

  paint(M,0,1,9,16,8.5,0.16);
  paint(M,7,12,18,21,1.86,0,'harbor');
  paint(M,7,13,17,17,1.78,0);

  paint(M,0,6,17,24,11.2,0.05);
  paint(M,1,4,18,21,12.4,0);
  paint(M,5,6,19,21,9.55,0.12);

  paint(M,14,19,18,24,11.25,0.05);
  paint(M,15,18,19,22,12.35,0);
  paint(M,13,13,18,21,8.65,0.18);

  paint(M,7,13,22,23,8.4,0.22);
  paint(M,0,19,24,25,13.95,0);
  paint(M,8,11,24,25,1.12,0,'ocean');

  return finish({
    name:'Lumen Bay',
    goal:'Sail, salvage, upgrade',
    hint:'Sail the bay. Low tide bares the wrecks. High tide opens the north reef.',
    base:5.85,Am:1.35,As:0,moon:0,sun:0.24,par:0,draft:1.08,
    sail:true,tideMid:5.85,tideAmp:1.35,tidePeriod:52,tideLead:2,portRadius:6,
    boats:[{c:10,r:17}],
    marks:[
      {kind:'light',c:2,r:20},
      {kind:'cottage',c:16,r:20},
      {kind:'cottage',c:2,r:4},
      {kind:'staff',c:6,r:20},
      {kind:'tree',c:2,r:5},
      {kind:'tree',c:7,r:13},
      {kind:'tree',c:13,r:11},
      {kind:'tree',c:18,r:4},
      {kind:'tree',c:3,r:19},
      {kind:'tree',c:16,r:21}
    ],
    wrecks:[
      {c:4,r:14,yaw:0.7,value:100},
      {c:14,r:15,yaw:-0.45,value:70}
    ],
    crates:[
      {c:10,r:15,value:22},
      {c:10,r:13,value:20},
      {c:10,r:11,value:18},
      {c:5,r:12,value:16},
      {c:15,r:12,value:25},
      {c:16,r:5,value:28},
      {c:8,r:4,value:40},
      {c:12,r:3,value:36}
    ]
  },M);
}

return [lumen()];
})();

var TK_SOLUTIONS=[];

if(typeof module!=='undefined'){
  module.exports=TK_LEVELS;
  module.exports.solutions=TK_SOLUTIONS;
}
