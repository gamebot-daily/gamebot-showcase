/* Four sailing charts. The grid is 20 by 26 cells, 4 units each.
   Low rows are north. Water deeper than the tide reads as sea.
   Harbor Shallows is the original Lumen Bay map, unchanged.
   The other three are separate coasts on the same tide plane. */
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
    portRadius:def.portRadius||6,
    title:def.title||def.name,
    blurb:def.blurb||def.hint||'',
    unlock:def.unlock|0,
    mood:def.mood||'day',
    rocks:def.rocks||null,
    visualRocks:def.visualRocks||null,
    cairns:def.cairns||null,
    pillars:def.pillars||null,
    road:def.road||null,
    beam:!!def.beam,
    rockTint:def.rockTint||null,
    sunLo:def.sunLo,
    sunHi:def.sunHi,
    heist:def.heist||null
  };
}

function wx(c){return (c+0.5)*4}
function wz(r){return (r+0.5)*4}
function rockAt(c,r,sx,sy){return [wx(c),wz(r),sx,sy]}
function visualAt(c,r,sx,sy,sz){return [wx(c),wz(r),sx,sy,sz]}

/* Southern cove, dock shore, and ocean mouth. Shared by the later charts
   so every boat still ties up on the same kind of home ring. */
function paintHome(M){
  paint(M,6,14,16,16,1.66,0);
  paint(M,7,12,18,21,1.84,0,'harbor');
  paint(M,7,13,17,17,1.74,0);
  paint(M,0,6,17,24,11.15,0.05);
  paint(M,1,4,18,21,12.35,0);
  paint(M,5,6,19,21,9.5,0.12);
  paint(M,14,19,18,24,11.2,0.05);
  paint(M,15,18,19,22,12.3,0);
  paint(M,13,13,18,21,8.6,0.16);
  paint(M,7,13,22,23,8.35,0.2);
  paint(M,0,19,24,25,13.9,0);
  paint(M,8,11,24,25,1.12,0,'ocean');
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
    title:'Harbor Shallows',
    blurb:'Starter salvage. Low tide bares the wrecks.',
    unlock:0,
    mood:'day',
    goal:'Sail, salvage, upgrade',
    hint:'Hold the crank buoy with one tide. The next tide sails the open chain, takes the vault, and beats the gunboat home.',
    heist:{
      period:35,
      tides:4,
      gate:{x0:58,x1:76,z:32,half:1.4},
      crank:{x:46,z:48,r:6.4},
      vault:{x:40,z:20,r:3.6},
      patrol:{x:66,z:54,x2:72,z:46}
    },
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

/* A stone ridge splits the bay. The middle causeway is a high-tide
   shortcut; the east gut stays deep. Outer bars bare at low water. */
function causeway(){
  var M=emptyMap();
  paint(M,0,19,0,0,13.9,0);
  paint(M,0,19,25,25,13.9,0);
  paint(M,0,0,1,24,12.5,0);
  paint(M,19,19,1,24,12.4,0);
  paint(M,1,18,1,17,1.58,0);

  paint(M,1,5,8,13,12.55,0);
  paint(M,14,16,8,13,12.35,0);
  paint(M,6,13,10,11,6.02,0);
  paint(M,6,13,12,13,1.6,0);
  paint(M,17,18,2,17,1.5,0);

  paint(M,5,16,12,17,1.62,0);
  paint(M,4,6,3,4,5.02,0);
  paint(M,11,13,4,5,4.9,0);
  paint(M,8,9,6,7,5.12,0);
  paint(M,2,4,14,16,4.95,0);
  paint(M,15,16,15,16,5.08,0);
  paintHome(M);

  return finish({
    name:'Sunken Causeway',
    title:'Sunken Causeway',
    blurb:'High tide opens the causeway. Crates 46–74g.',
    unlock:120,
    mood:'golden',
    sunLo:0.76,sunHi:0.86,
    rockTint:[1.08,0.94,0.78],
    goal:'Sail, salvage, upgrade',
    hint:'Cross the causeway near high tide, or take the east gut.',
    base:5.9,Am:1.38,As:0,moon:0,par:0,draft:1.08,
    sail:true,tideMid:5.9,tideAmp:1.38,tidePeriod:50,tideLead:2,portRadius:6,
    boats:[{c:10,r:17}],
    road:{x0:30,x1:50,z0:41.2,z1:46.6},
    rocks:[
      rockAt(3,10,1.7,1.35),
      rockAt(3,12,1.55,1.25),
      rockAt(15,10,1.65,1.3),
      rockAt(15,12,1.5,1.2),
      rockAt(6,10,1.35,1.05),
      rockAt(13,10,1.35,1.05),
      rockAt(6,11,1.25,1.0),
      rockAt(13,11,1.25,1.0)
    ],
    visualRocks:[
      visualAt(3,10,1.45,1.15,1.25),
      visualAt(3,12,1.25,0.95,1.1),
      visualAt(15,10,1.4,1.1,1.2),
      visualAt(15,12,1.2,0.9,1.05),
      visualAt(4,9,1.05,0.7,0.9),
      visualAt(14,9,1.0,0.68,0.88)
    ],
    cairns:[
      {x:wx(6),z:wz(10),s:1.15,rot:0.4},
      {x:wx(13),z:wz(10),s:1.05,rot:1.1},
      {x:wx(6),z:wz(11),s:0.95,rot:2.2},
      {x:wx(13),z:wz(11),s:1.2,rot:0.8}
    ],
    marks:[
      {kind:'light',c:2,r:20},
      {kind:'cottage',c:16,r:20},
      {kind:'staff',c:6,r:20},
      {kind:'tree',c:3,r:10},
      {kind:'tree',c:15,r:11},
      {kind:'tree',c:2,r:21},
      {kind:'tree',c:17,r:21}
    ],
    wrecks:[
      {c:4,r:15,yaw:0.4,value:140},
      {c:15,r:16,yaw:-0.6,value:160},
      {c:4,r:4,yaw:0.9,value:190},
      {c:13,r:5,yaw:-0.3,value:220},
      {c:8,r:7,yaw:0.2,value:250}
    ],
    crates:[
      {c:10,r:15,value:48},
      {c:8,r:13,value:46},
      {c:12,r:16,value:52},
      {c:17,r:14,value:55},
      {c:17,r:6,value:58},
      {c:8,r:8,value:62},
      {c:12,r:3,value:70},
      {c:6,r:6,value:74}
    ]
  },M);
}

/* Ring reef with two narrow passes. Outer bars are a low-tide loop.
   The lagoon itself stays deep once you are inside. */
function atoll(){
  var M=emptyMap();
  paint(M,0,19,0,0,13.85,0);
  paint(M,0,19,25,25,13.85,0);
  paint(M,0,0,1,24,12.4,0);
  paint(M,19,19,1,24,12.3,0);
  paint(M,1,18,1,22,1.55,0);

  paint(M,4,15,4,16,12.15,0);
  paint(M,6,13,7,13,1.5,0);
  paint(M,9,11,4,6,6.1,0);
  paint(M,9,11,14,16,6.16,0);

  paint(M,7,8,8,9,5.0,0);
  paint(M,11,12,11,12,5.1,0);
  paint(M,2,4,2,3,4.88,0);
  paint(M,14,16,1,2,5.02,0);
  paintHome(M);

  return finish({
    name:'Lantern Atoll',
    title:'Lantern Atoll',
    blurb:'Reef passes open near high tide. Crates 80–120g.',
    unlock:260,
    mood:'dusk',
    sunLo:0.91,sunHi:0.97,
    beam:true,
    rockTint:[0.82,0.84,0.92],
    goal:'Sail, salvage, upgrade',
    hint:'Thread the reef near high tide. The lantern marks the ring.',
    base:5.88,Am:1.48,As:0,moon:0,par:0,draft:1.08,
    sail:true,tideMid:5.88,tideAmp:1.48,tidePeriod:48,tideLead:2,portRadius:6,
    boats:[{c:10,r:17}],
    rocks:[
      rockAt(8,5,1.7,1.35),
      rockAt(12,5,1.65,1.3),
      rockAt(8,15,1.7,1.35),
      rockAt(12,15,1.6,1.25),
      rockAt(5,8,1.4,1.1),
      rockAt(5,12,1.35,1.05),
      rockAt(14,8,1.15,0.9),
      rockAt(14,12,1.05,0.8)
    ],
    visualRocks:[
      visualAt(5,8,1.15,0.85,1.0),
      visualAt(5,12,1.05,0.75,0.95),
      visualAt(14,8,1.1,0.8,1.0),
      visualAt(14,12,1.0,0.72,0.9)
    ],
    pillars:[
      {x:wx(8),z:wz(5)},
      {x:wx(12),z:wz(5)},
      {x:wx(8),z:wz(15)},
      {x:wx(12),z:wz(15)}
    ],
    marks:[
      {kind:'light',c:5,r:10},
      {kind:'cottage',c:16,r:20},
      {kind:'staff',c:6,r:20},
      {kind:'tree',c:5,r:6},
      {kind:'tree',c:14,r:6},
      {kind:'tree',c:5,r:14},
      {kind:'tree',c:14,r:14},
      {kind:'tree',c:16,r:21}
    ],
    wrecks:[
      {c:4,r:2,yaw:0.5,value:270},
      {c:14,r:2,yaw:-0.4,value:300},
      {c:7,r:8,yaw:0.7,value:340},
      {c:12,r:11,yaw:-0.2,value:390}
    ],
    crates:[
      {c:10,r:18,value:80},
      {c:2,r:8,value:84},
      {c:17,r:9,value:88},
      {c:3,r:1,value:92},
      {c:7,r:11,value:98},
      {c:12,r:8,value:104},
      {c:10,r:12,value:112},
      {c:8,r:13,value:120}
    ]
  },M);
}

/* Wide, fast tide. Stacks and bars. The center shoal wants a shoal hull;
   a notch still lets a stock boat through at the top of the tide. */
function shoals(){
  var M=emptyMap();
  paint(M,0,19,0,0,13.7,0);
  paint(M,0,19,25,25,13.7,0);
  paint(M,0,0,1,24,12.2,0);
  paint(M,19,19,1,24,12.15,0);
  paint(M,1,18,1,17,1.48,0);

  paint(M,2,3,3,4,13.6,0);
  paint(M,15,16,3,4,13.45,0);
  paint(M,2,3,9,10,13.5,0);
  paint(M,16,17,10,11,13.4,0);
  paint(M,5,6,13,14,13.35,0);
  paint(M,14,15,14,15,13.3,0);

  paint(M,6,6,2,8,12.45,0);
  paint(M,13,14,2,6,12.25,0);
  paint(M,6,14,2,2,12.15,0);
  paint(M,7,12,3,6,1.46,0);
  paint(M,6,14,7,8,6.5,0);
  paint(M,9,10,7,8,6.05,0);
  paint(M,8,9,4,5,4.55,0);

  paint(M,1,3,6,7,4.4,0);
  paint(M,16,18,6,7,4.5,0);
  paint(M,8,11,11,12,5.15,0);
  paintHome(M);

  return finish({
    name:"Wreckers' Shoals",
    title:"Wreckers' Shoals",
    blurb:'Fast tides, richest holds. Crates 132–200g.',
    unlock:450,
    mood:'overcast',
    sunLo:0.4,sunHi:0.5,
    rockTint:[0.7,0.74,0.8],
    goal:'Sail, salvage, upgrade',
    hint:'Stacks and bars shift with a fast tide. The notch opens at high water.',
    base:5.75,Am:1.95,As:0,moon:0,par:0,draft:1.08,
    sail:true,tideMid:5.75,tideAmp:1.95,tidePeriod:34,tideLead:2,portRadius:6,
    boats:[{c:10,r:17}],
    rocks:[
      rockAt(2.5,3.5,2.5,2.05),
      rockAt(15.5,3.5,2.45,2.0),
      rockAt(2.5,9.5,2.4,1.95),
      rockAt(16.5,10.5,2.45,2.0),
      rockAt(5.5,13.5,2.35,1.9),
      rockAt(14.5,14.5,2.3,1.85),
      rockAt(3,7,0.9,0.6),
      rockAt(17,6,0.85,0.55)
    ],
    visualRocks:[
      visualAt(2.5,3.5,1.55,5.2,1.35),
      visualAt(15.5,3.5,1.4,4.6,1.25),
      visualAt(2.5,9.5,1.35,4.9,1.2),
      visualAt(16.5,10.5,1.5,5.4,1.3),
      visualAt(5.5,13.5,1.3,4.4,1.15),
      visualAt(14.5,14.5,1.25,4.2,1.1),
      visualAt(3,7,0.85,0.55,0.75),
      visualAt(17,6,0.8,0.5,0.7)
    ],
    marks:[
      {kind:'light',c:2,r:20},
      {kind:'cottage',c:16,r:20},
      {kind:'staff',c:6,r:20},
      {kind:'tree',c:2,r:21},
      {kind:'tree',c:17,r:21},
      {kind:'tree',c:1,r:19}
    ],
    wrecks:[
      {c:3,r:6,yaw:0.35,value:420},
      {c:16,r:7,yaw:-0.5,value:480},
      {c:8,r:11,yaw:0.15,value:540},
      {c:8,r:4,yaw:0.8,value:620}
    ],
    crates:[
      {c:10,r:16,value:132},
      {c:4,r:12,value:140},
      {c:15,r:12,value:148},
      {c:4,r:8,value:156},
      {c:12,r:10,value:164},
      {c:17,r:5,value:176},
      {c:10,r:3,value:188},
      {c:11,r:5,value:200}
    ]
  },M);
}

var LEVELS=[lumen(),causeway(),atoll(),shoals()];
LEVELS.forEach(function(lv,i){lv.index=i});
return LEVELS;
})();

var TK_SOLUTIONS=[];

if(typeof module!=='undefined'){
  module.exports=TK_LEVELS;
  module.exports.solutions=TK_SOLUTIONS;
}
