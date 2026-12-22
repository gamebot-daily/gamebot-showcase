/* Four sailing charts. The grid is 45 by 55 cells, 4 units each (180 by 220).
   Low rows are north. Water deeper than the tide reads as sea.
   Harbor Shallows fills the grid. The other three keep their original
   coasts in the northwest corner; the rest of those charts is high ground.
   TK_ARMADA_LEVELS is separate: index 0 is Harbor Shallows, index 1 is Iron Strait,
   index 2 is Beacon Shoals, index 3 is Tidewall Causeway. */
var TK_HEIST_LEVELS;
var TK_ARMADA_LEVELS;
var TK_ENDLESS_LEVEL;
var TK_ENDLESS_WAVES;
var TK_LEVELS=(function(){
var C=45,R=55,N=C*R;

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
    heist:def.heist||null,
    armada:def.armada||null,
    tips:def.tips||null,
    arches:def.arches||null,
    cols:C,rows:R,
    islands:def.islands||0
  };
}

function wx(c){return (c+0.5)*4}
function wz(r){return (r+0.5)*4}
function rockAt(c,r,sx,sy){return [wx(c),wz(r),sx,sy]}
function visualAt(c,r,sx,sy,sz){return [wx(c),wz(r),sx,sy,sz]}
/* Raise a noisy mound. Distance is warped so the shore wiggles, and the
   bed steps down through beach, shoal, and shelf instead of a cliff. */
function rise(M,c,r,bed){
  if(c<0||r<0||c>=C||r>=R)return;
  if(M.harbor[idx(c,r)])return;
  if(c>=22&&c<=24)return;
  var i=idx(c,r);
  if(M.bed[i]>=bed)return;
  setCell(M,c,r,bed,0);
}
function blob(M,cx,cz,rx,ry,top,seed){
  var c0=Math.floor(cx-rx-2.4),c1=Math.ceil(cx+rx+2.4);
  var r0=Math.floor(cz-ry-2.4),r1=Math.ceil(cz+ry+2.4);
  for(var r=r0;r<=r1;r++)for(var c=c0;c<=c1;c++){
    var dx=(c+0.5-cx)/rx,dz=(r+0.5-cz)/ry;
    var ang=Math.atan2(dz,dx);
    var wob=0.76+0.16*Math.sin(ang*3+seed)+0.1*Math.sin(ang*7+seed*1.6);
    var d=Math.sqrt(dx*dx+dz*dz)/wob;
    var bed=0;
    if(d<0.38)bed=top;
    else if(d<0.58)bed=top*0.74+0.35;
    else if(d<0.78)bed=top*0.5+0.2;
    else if(d<0.98)bed=Math.max(2.45,top*0.32);
    else if(d<1.18)bed=2.4;
    else continue;
    rise(M,c,r,bed);
  }
}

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

/* Big Harbor. Port sits in the south, the crank buoy is mid-bay, and the
   sea-chain plus vault close the far north. Three islands and a west cove
   split the water into routes. Heist patrols keep the side channels.
   Armada gunboats hold three depth bands north of port: a near scout,
   east and west flankers, and two far-bay raiders. */
function lumen(){
  var M=emptyMap();
  paint(M,4,41,3,46,1.62,0);
  paint(M,22,25,8,41,1.48,0);

  // South shore and the west bank the pier sits on.
  paint(M,0,19,43,54,11.35,0.05);
  paint(M,1,5,44,50,12.25,0);
  paint(M,27,44,47,54,11.4,0.04);
  paint(M,0,44,0,2,13.6,0);
  paint(M,0,3,0,54,12.5,0);
  paint(M,42,44,0,54,12.4,0);

  // North fort wall. The gap is the only way into the vault basin.
  paint(M,4,9,10,12,12.15,0);
  paint(M,31,41,10,12,12.05,0);
  paint(M,6,36,3,9,1.55,0);

  paint(M,20,26,42,46,1.84,0,'harbor');
  paint(M,21,25,41,41,1.7,0);

  // Three islands and the west spit. Shoulders fall off into the water
  // so the shore is a beach, and the radius wobbles so it is not a box.
  blob(M,9.2,33.0,4.4,3.9,11.25,1.1);
  blob(M,34.2,25.8,4.0,3.5,11.05,2.6);
  blob(M,29.6,17.0,3.3,2.9,10.95,3.4);
  blob(M,5.2,25.2,2.6,1.35,10.55,4.7);
  // Mid-bay shoals off the straight run home: a wreck bar, a cache, a rock arch.
  blob(M,20.0,25.0,2.3,1.9,5.6,6.2);
  blob(M,27.0,23.0,2.4,1.9,5.7,7.4);
  blob(M,18.6,19.5,2.0,1.6,6.7,8.1);

  paint(M,22,25,53,54,1.15,0,'ocean');

  return finish({
    name:'Lumen Bay',
    title:'Harbor Shallows',
    blurb:'A wide bay. Two tides is a gold star if the line stays clean.',
    unlock:0,
    mood:'day',
    islands:3,
    goal:'Sail, salvage, upgrade',
    hint:'Hold the crank buoy with one tide. The next tide sails the open chain, takes the vault, and beats the gunboats home.',
    heist:{
      period:55,
      tides:4,
      gate:{x0:40,x1:124,z:46,half:2},
      crank:{x:78,z:116,r:7.2},
      vault:{x:94,z:30,r:4.5},
      patrol:{x:40,z:100,x2:46,z2:68},
      patrols:[
        {x:40,z:100,x2:46,z2:68},
        {x:150,z:128,x2:162,z2:78}
      ],
      tips:{
        mechanics:['Crank Buoy','Sea-Chain Gate','Echo Tides'],
        controls:'Drag or WASD to sail · Surge to boost · Next Tide banks your route',
        bullets:[
          'Park on the crank buoy to open the sea-chain gate, then sail through to the vault.',
          'Tap Next Tide to bank your route as a golden Echo; leave an Echo on the crank while you take the vault.',
          'You have 4 tides. Redo retries the current tide; fewer tides earns a better star.'
        ]
      }
    },
    armada:{
      period:20,
      maxEchoes:8,
      gate:{x0:0,x1:1,z:-900,half:1},
      crank:{x:-800,z:-800,r:1},
      vault:{x:-800,z:-800,r:1},
      patrol:{band:1,x:94,z:132,x2:94,z2:114,sx:94,sz:126},
      patrols:[
        {band:1,x:94,z:132,x2:94,z2:114,sx:94,sz:126},
        {band:2,x:46,z:112,x2:50,z2:82,sx:46,sz:106},
        {band:2,x:146,z:118,x2:142,z2:84,sx:146,sz:112},
        {band:3,x:68,z:66,x2:64,z2:44,sx:68,sz:58},
        {band:3,x:122,z:64,x2:126,z2:42,sx:122,sz:56}
      ],
      tips:{
        mechanics:['Auto-Broadside','20s Loops','Echo Wakes'],
        controls:'Drag or WASD to sail · Auto-broadside on flanks · Surge to boost',
        bullets:[
          'Sail alongside gunboats: your cannons fire automatically from the port and starboard flanks.',
          'Every 20s your route becomes a golden Echo that replays and fights with you, up to 8.',
          'Ride a fresh Echo wake for a speed boost. Sink all 5 gunboats to win.'
        ]
      }
    },
    base:5.85,Am:1.35,As:0,moon:0,sun:0.24,par:0,draft:1.08,
    sail:true,tideMid:5.85,tideAmp:1.35,tidePeriod:52,tideLead:2,portRadius:6,
    boats:[{c:23,r:44}],
    marks:[
      {kind:'light',c:4,r:48},
      {kind:'cottage',c:16,r:49},
      {kind:'cottage',c:8,r:46},
      {kind:'staff',c:18,r:45},
      {kind:'tree',c:9,r:33},
      {kind:'tree',c:10,r:34},
      {kind:'tree',c:34,r:26},
      {kind:'tree',c:35,r:25},
      {kind:'tree',c:29,r:17},
      {kind:'tree',c:30,r:17},
      {kind:'tree',c:5,r:49},
      {kind:'tree',c:14,r:50},
      {kind:'tree',c:6,r:28}
    ],
    rocks:[
      rockAt(9,33,1.15,0.75),
      rockAt(11,33,1.35,2.45),
      rockAt(34,26,1.2,0.78),
      rockAt(35.2,24.4,1.0,0.64),
      rockAt(29,17,1.1,0.7),
      rockAt(30.4,16.2,0.95,0.6),
      rockAt(6,48,1.05,0.66),
      rockAt(18.1,19.6,1.15,0.82),
      rockAt(19.6,19.5,1.1,0.78)
    ],
    visualRocks:[
      visualAt(9,33,1.15,0.75,1.0),
      visualAt(11,33,1.35,2.45,1.25),
      visualAt(34,26,1.2,0.78,1.05),
      visualAt(35.2,24.4,1.0,0.64,0.88),
      visualAt(29,17,1.1,0.7,0.96),
      visualAt(30.4,16.2,0.95,0.6,0.84),
      visualAt(6,48,1.05,0.66,0.9),
      visualAt(18.1,19.6,1.15,0.82,1.0),
      visualAt(19.6,19.5,1.1,0.78,0.95)
    ],
    arches:[{x:wx(18.85),z:wz(19.55),yaw:0.35}],
    wrecks:[
      {c:17,r:26,yaw:0.6,value:90},
      {c:16,r:21,yaw:-0.4,value:70},
      {c:19,r:24,yaw:0.85,value:120}
    ],
    crates:[
      {c:23,r:40,value:18},
      {c:29,r:36,value:22},
      {c:5,r:33,value:26},
      {c:38,r:32,value:30},
      {c:23,r:28,value:34},
      {c:27,r:23,value:46},
      {c:16,r:22,value:40},
      {c:38,r:20,value:44},
      {c:12,r:16,value:48},
      {c:23,r:7,value:55},
      {c:30,r:5,value:60}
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

/* Iron Strait. Twin stone islands split a golden bay into three deep
   north-south channels. South harbor and port match Harbor Shallows. */
function ironStrait(){
  var M=emptyMap();
  paint(M,1,43,4,48,1.52,0);
  paint(M,0,44,0,3,12.7,0);
  paint(M,0,0,0,54,12.6,0);
  paint(M,44,44,0,54,12.55,0);
  paint(M,0,44,49,54,12.45,0.04);
  // West island, around c 12..18, r 20..30. c 18 stays water so the
  // west mouth patrol (74, 114) sits in the channel beside the rock.
  paint(M,12,17,20,29,12.65,0);
  // East island, around c 27..33, r 19..29. r 28+ stays water so the
  // east mouth patrol (116, 114) is in the strait, not on the stone.
  paint(M,27,33,19,27,12.65,0);
  paint(M,20,26,42,46,1.84,0,'harbor');
  paint(M,21,25,41,41,1.7,0);
  paint(M,22,25,53,54,1.15,0,'ocean');

  return finish({
    name:'Iron Strait',
    title:'Iron Strait',
    blurb:'A golden strait split by two stone islands. Seven gunboats hold the channels.',
    unlock:0,
    mood:'golden',
    sunLo:0.72,sunHi:0.86,
    rockTint:[1.10,0.95,0.78],
    islands:2,
    goal:'Sink the strait gunboats',
    hint:'Ride the center strait on your Echo wake. Use the islands for cover when the heavies push south.',
    armada:{
      levelNum:2,
      period:20,
      maxEchoes:8,
      gunCd:[3.2,1.35,1.0],
      bandRings:[[45,68],[75,115],[115,155]],
      gate:{x0:0,x1:1,z:-900,half:1},
      crank:{x:-800,z:-800,r:1},
      vault:{x:-800,z:-800,r:1},
      patrol:{band:1,hp:72,x:68,z:134,x2:74,z2:114,sx:68,sz:128},
      patrols:[
        {band:1,hp:72,x:68,z:134,x2:74,z2:114,sx:68,sz:128},
        {band:1,hp:72,x:122,z:134,x2:116,z2:114,sx:122,sz:128},
        {band:2,hp:72,x:26,z:108,x2:30,z2:76,sx:28,sz:98},
        {band:2,hp:72,x:88,z:100,x2:92,z2:72,sx:90,sz:88},
        {band:2,hp:72,x:154,z:108,x2:150,z2:76,sx:152,sz:98},
        {band:3,hp:96,x:56,z:56,x2:64,z2:38,sx:58,sz:48},
        {band:3,hp:96,x:130,z:56,x2:122,z2:38,sx:128,sz:48}
      ],
      tips:{
        mechanics:['Auto-Broadside','Echo Wakes','Twin Islands'],
        controls:'Drag or WASD to sail · Auto-broadside on flanks · Surge to boost',
        bullets:[
          'Seven gunboats hold three channels split by two stone islands.',
          'Ride the center strait on an Echo wake and use the islands as cover when heavy gunboats push south.',
          'Band 2 and 3 gunboats wake when you or an Echo come within 40, so pick your route.'
        ]
      }
    },
    base:5.85,Am:1.35,As:0,moon:0,sun:0.72,par:0,draft:1.08,
    sail:true,tideMid:5.85,tideAmp:1.35,tidePeriod:52,tideLead:2,portRadius:6,
    boats:[{c:23,r:44}],
    marks:[
      {kind:'light',c:4,r:51},
      {kind:'cottage',c:16,r:51},
      {kind:'cottage',c:36,r:50},
      {kind:'staff',c:40,r:51},
      {kind:'tree',c:14,r:24},
      {kind:'tree',c:15,r:26},
      {kind:'tree',c:13,r:22},
      {kind:'tree',c:31,r:23},
      {kind:'tree',c:32,r:25}
    ],
    rocks:[
      rockAt(13,23,1.15,0.75),
      rockAt(15,24,1.3,0.85),
      rockAt(14,26,1.1,0.7),
      rockAt(16,22,1.2,0.78),
      rockAt(13,27,1.05,0.66),
      rockAt(30,22,1.2,0.78),
      rockAt(32,24,1.25,0.8),
      rockAt(31,26,1.1,0.7),
      rockAt(33,21,1.0,0.64),
      rockAt(30,25,0.95,0.6)
    ],
    visualRocks:[
      visualAt(13,23,1.15,0.75,1.0),
      visualAt(15,24,1.3,0.85,1.15),
      visualAt(14,26,1.1,0.7,0.95),
      visualAt(16,22,1.2,0.78,1.05),
      visualAt(13,27,1.05,0.66,0.9),
      visualAt(30,22,1.2,0.78,1.05),
      visualAt(32,24,1.25,0.8,1.1),
      visualAt(31,26,1.1,0.7,0.95),
      visualAt(33,21,1.0,0.64,0.88),
      visualAt(30,25,0.95,0.6,0.84)
    ],
    cairns:[
      {x:wx(12),z:wz(22),s:1.1,rot:0.4},
      {x:wx(16),z:wz(27),s:1.05,rot:1.2},
      {x:wx(30),z:wz(21),s:1.15,rot:0.8},
      {x:wx(32),z:wz(26),s:1.0,rot:2.0}
    ],
    wrecks:[
      {c:4,r:16,yaw:0.5,value:90},
      {c:23,r:14,yaw:-0.35,value:110},
      {c:38,r:16,yaw:0.7,value:120}
    ],
    crates:[
      {c:23,r:40,value:18},
      {c:8,r:38,value:22},
      {c:36,r:38,value:26},
      {c:6,r:34,value:30},
      {c:22,r:34,value:34},
      {c:38,r:34,value:40},
      {c:8,r:18,value:44},
      {c:23,r:12,value:48},
      {c:40,r:12,value:52},
      {c:10,r:8,value:55},
      {c:34,r:8,value:60}
    ]
  },M);
}

/* Beacon Shoals. Three stone shoals split a bright daytime bay into lanes
   and two coves. South harbor and port match Harbor Shallows. Water in
   every lane and cove stays at bed 1.52 so it reads deep and navigable.
   Level 2's dark amber sun is not used here. */
function beaconShoals(){
  var M=emptyMap();
  paint(M,1,43,4,48,1.52,0);
  paint(M,0,44,0,3,12.7,0);
  paint(M,0,0,0,54,12.6,0);
  paint(M,44,44,0,54,12.55,0);
  paint(M,0,44,49,54,12.45,0.04);
  // South-west shoal, around c 13..18, r 28..33. c 17+ stays water so the
  // west scout at (72, 126) sits in the lane beside the rock.
  paint(M,13,16,28,32,12.45,0);
  // South-east shoal, around c 28..33, r 27..32. c 28-29 stays water so the
  // east scout at (118, 126) sits in the lane.
  paint(M,30,33,27,31,12.45,0);
  // North-center rock, around c 20..25, r 16..21. r 21 stays water so the
  // center flanker spawn at (92, 92) is south of the stone.
  paint(M,20,25,16,20,12.5,0);
  paint(M,20,26,42,46,1.84,0,'harbor');
  paint(M,21,25,41,41,1.7,0);
  paint(M,22,25,53,54,1.15,0,'ocean');

  return finish({
    name:'Beacon Shoals',
    title:'Beacon Shoals',
    blurb:'A bright bay split by three shoals. Two signal beacons hold the coves.',
    unlock:0,
    mood:'day',
    rockTint:[0.92,0.98,1.04],
    islands:3,
    goal:'Shatter the beacons and sink the gunboats',
    hint:'Lay an Echo into a cove, then ride its wake and Boost Ram the signal beacon.',
    armada:{
      levelNum:3,
      period:20,
      maxEchoes:8,
      ramUnlocked:true,
      gunCd:[2.6,1.2,0.9],
      bandRings:[[45,68],[75,115],[115,155]],
      gate:{x0:0,x1:1,z:-900,half:1},
      crank:{x:-800,z:-800,r:1},
      vault:{x:-800,z:-800,r:1},
      beacons:[
        {x:34,z:96},
        {x:146,z:96}
      ],
      patrol:{band:1,hp:72,x:70,z:134,x2:78,z2:114,sx:72,sz:126},
      patrols:[
        {band:1,hp:72,x:70,z:134,x2:78,z2:114,sx:72,sz:126},
        {band:1,hp:72,x:120,z:134,x2:112,z2:114,sx:118,sz:126},
        {band:2,hp:72,x:24,z:110,x2:28,z2:78,sx:26,sz:98},
        {band:2,hp:72,x:88,z:102,x2:96,z2:78,sx:92,sz:92},
        {band:2,hp:72,x:156,z:110,x2:152,z2:78,sx:154,sz:98},
        {band:3,hp:96,x:44,z:58,x2:54,z2:40,sx:46,sz:50},
        {band:3,hp:96,x:86,z:52,x2:102,z2:38,sx:94,sz:44},
        {band:3,hp:96,x:142,z:58,x2:132,z2:40,sx:140,sz:50}
      ],
      tips:{
        mechanics:['Boost Ram','Signal Beacons','Echo Wakes'],
        controls:'Drag or WASD to sail · Auto-broadside on flanks · Surge to boost · Ride an Echo wake to Boost Ram',
        bullets:[
          'Boost Ram unlocks here: while riding an Echo wake, Surge into a gunboat or beacon to ram it (48 damage).',
          'Two signal beacons sit in the side coves and heal surviving gunboats each new loop.',
          'Lay an Echo into a cove, ride its wake, and Boost Ram the beacon.'
        ]
      }
    },
    base:5.85,Am:1.35,As:0,moon:0,sun:0.24,par:0,draft:1.08,
    sail:true,tideMid:5.85,tideAmp:1.35,tidePeriod:52,tideLead:2,portRadius:6,
    boats:[{c:23,r:44}],
    marks:[
      {kind:'light',c:4,r:51},
      {kind:'cottage',c:16,r:51},
      {kind:'cottage',c:36,r:50},
      {kind:'staff',c:40,r:51},
      {kind:'tree',c:14,r:30},
      {kind:'tree',c:15,r:31},
      {kind:'tree',c:31,r:29},
      {kind:'tree',c:32,r:30},
      {kind:'tree',c:22,r:18},
      {kind:'tree',c:23,r:17}
    ],
    rocks:[
      rockAt(14,29,1.15,0.72),
      rockAt(15,31,1.25,0.8),
      rockAt(13,30,1.05,0.66),
      rockAt(31,28,1.2,0.76),
      rockAt(32,30,1.2,0.78),
      rockAt(33,29,1.05,0.64),
      rockAt(21,17,1.15,0.74),
      rockAt(23,18,1.3,0.82),
      rockAt(24,19,1.1,0.7),
      rockAt(22,19,1.0,0.62)
    ],
    visualRocks:[
      visualAt(14,29,1.15,0.72,1.0),
      visualAt(15,31,1.25,0.8,1.1),
      visualAt(13,30,1.05,0.66,0.9),
      visualAt(31,28,1.2,0.76,1.05),
      visualAt(32,30,1.2,0.78,1.08),
      visualAt(33,29,1.05,0.64,0.88),
      visualAt(21,17,1.15,0.74,1.0),
      visualAt(23,18,1.3,0.82,1.15),
      visualAt(24,19,1.1,0.7,0.95),
      visualAt(22,19,1.0,0.62,0.86)
    ],
    wrecks:[
      {c:8,r:36,yaw:0.4,value:90},
      {c:36,r:36,yaw:-0.5,value:110},
      {c:23,r:12,yaw:0.2,value:120}
    ],
    crates:[
      {c:23,r:40,value:18},
      {c:10,r:38,value:22},
      {c:36,r:38,value:26},
      {c:8,r:34,value:30},
      {c:23,r:28,value:34},
      {c:38,r:34,value:40}
    ]
  },M);
}

/* Tidewall Causeway. Twin stone bastions flank a sunken center span.
   Bed 5.45 is dry at low water and passable once L clears draft
   (L - 5.45 > 1.08). Shallow bars cap the north coves; the outer
   channels stay deep so a boat can flank them at low tide. */
function tidewallCauseway(){
  var M=emptyMap();
  paint(M,1,43,4,48,1.52,0);
  paint(M,0,44,0,3,12.7,0);
  paint(M,0,0,0,54,12.6,0);
  paint(M,44,44,0,54,12.55,0);
  paint(M,0,44,49,54,12.45,0.04);
  paint(M,11,17,22,27,12.55,0);
  paint(M,27,33,22,27,12.55,0);
  paint(M,18,26,23,26,5.45,0);
  paint(M,7,10,13,15,5.45,0);
  paint(M,34,37,13,15,5.45,0);
  paint(M,20,26,42,46,1.84,0,'harbor');
  paint(M,21,25,41,41,1.7,0);
  paint(M,22,25,53,54,1.15,0,'ocean');

  return finish({
    name:'Tidewall Causeway',
    title:'Tidewall Causeway',
    blurb:'A tidal causeway splits the bay. High water opens the center shortcut every second loop.',
    unlock:0,
    mood:'overcast',
    sunLo:0.42,
    sunHi:0.54,
    rockTint:[0.78,0.83,0.88],
    islands:2,
    goal:'Ride the high tide, shatter the beacons, and sink the fleet',
    hint:'High tide floods the center causeway. Flank the outer channels at low water, then Boost Ram straight through when the water rises.',
    road:{x0:72,x1:108,z0:92,z1:108},
    armada:{
      levelNum:4,
      tidal:true,
      period:20,
      maxEchoes:8,
      ramUnlocked:true,
      gunCd:[2.3,1.15,0.85],
      bandRings:[[45,68],[75,115],[115,155]],
      gate:{x0:0,x1:1,z:-900,half:1},
      crank:{x:-800,z:-800,r:1},
      vault:{x:-800,z:-800,r:1},
      beacons:[
        {x:32,z:70},
        {x:148,z:70}
      ],
      patrol:{band:1,hp:72,x:68,z:134,x2:78,z2:118,sx:70,sz:128},
      patrols:[
        {band:1,hp:72,x:68,z:134,x2:78,z2:118,sx:70,sz:128},
        {band:1,hp:72,x:120,z:134,x2:110,z2:118,sx:118,sz:128},
        {band:2,hp:72,x:24,z:116,x2:26,z2:84,sx:24,sz:104},
        {band:2,hp:72,x:88,z:124,x2:96,z2:114,sx:92,sz:118},
        {band:2,hp:72,x:156,z:116,x2:154,z2:84,sx:156,sz:104},
        {band:3,hp:96,x:48,z:52,x2:58,z2:38,sx:50,sz:46},
        {band:3,hp:96,x:86,z:68,x2:102,z2:50,sx:94,sz:60},
        {band:3,hp:96,x:132,z:52,x2:122,z2:38,sx:130,sz:46},
        {band:3,hp:96,x:90,z:36,x2:98,z2:30,sx:94,sz:34}
      ],
      tips:{
        mechanics:['Tidal Causeway','Boost Ram','Signal Beacons'],
        controls:'Drag or WASD to sail · Auto-broadside on flanks · Surge to boost · Ride an Echo wake to Boost Ram',
        bullets:[
          'The center causeway is blocked at low water and opens as a shortcut at high tide.',
          'Flank through the outer channels at low water, then Boost Ram through the center when it floods.',
          'Watch the "Causeway open!" / "Causeway closing" toasts and the tide on the gun line.'
        ]
      }
    },
    /* Tide phase is sin(2πt/40 - π/2), low at t=0. Passable while L>6.53,
       absolute t mod 40 in (13.11, 26.89). tideLead 30 parks that window
       inside every even 20s loop, local 3.11s–16.89s, instead of splitting
       it across the loop boundary the way tideLead 0 or 2 does. */
    base:5.85,Am:1.45,As:0,moon:0,sun:0.46,par:0,draft:1.08,
    sail:true,tideMid:5.85,tideAmp:1.45,tidePeriod:40,tideLead:30,portRadius:6,
    boats:[{c:23,r:44}],
    marks:[
      {kind:'light',c:4,r:51},
      {kind:'cottage',c:16,r:51},
      {kind:'cottage',c:36,r:50},
      {kind:'staff',c:40,r:51},
      {kind:'tree',c:13,r:24},
      {kind:'tree',c:15,r:25},
      {kind:'tree',c:29,r:24},
      {kind:'tree',c:31,r:25}
    ],
    rocks:[
      rockAt(12,23,1.25,0.82),
      rockAt(16,25,1.2,0.78),
      rockAt(14,26,1.15,0.74),
      rockAt(28,23,1.25,0.82),
      rockAt(32,25,1.2,0.78),
      rockAt(30,26,1.15,0.74)
    ],
    visualRocks:[
      visualAt(12,23,1.25,0.82,1.08),
      visualAt(16,25,1.2,0.78,1.02),
      visualAt(14,26,1.15,0.74,0.96),
      visualAt(28,23,1.25,0.82,1.08),
      visualAt(32,25,1.2,0.78,1.02),
      visualAt(30,26,1.15,0.74,0.96)
    ],
    cairns:[
      {x:wx(17),z:wz(23),s:1.15,rot:0.4},
      {x:wx(27),z:wz(23),s:1.15,rot:1.1},
      {x:wx(17),z:wz(26),s:1.1,rot:2.0},
      {x:wx(27),z:wz(26),s:1.1,rot:0.8}
    ],
    wrecks:[
      {c:6,r:34,yaw:0.4,value:90},
      {c:38,r:34,yaw:-0.5,value:110},
      {c:23,r:14,yaw:0.25,value:120}
    ],
    crates:[
      {c:23,r:40,value:18},
      {c:10,r:36,value:22},
      {c:34,r:36,value:26},
      {c:6,r:26,value:30},
      {c:38,r:26,value:34}
    ]
  },M);
}

function ironcladAtoll(){
  var M=emptyMap();
  paint(M,1,43,4,48,1.52,0);
  paint(M,0,44,0,3,12.7,0);
  paint(M,0,0,0,54,12.6,0);
  paint(M,44,44,0,54,12.55,0);
  paint(M,0,44,49,54,12.45,0.04);
  paint(M,12,18,27,30,12.55,0);
  paint(M,26,32,27,30,12.55,0);
  paint(M,12,15,12,18,12.55,0);
  paint(M,29,32,12,18,12.55,0);
  paint(M,16,28,11,13,12.55,0);
  paint(M,20,26,42,46,1.84,0,'harbor');
  paint(M,21,25,41,41,1.7,0);
  paint(M,22,25,53,54,1.15,0,'ocean');

  return finish({
    name:'Ironclad Atoll',
    title:'Ironclad Atoll',
    blurb:'A dusk ring reef guarded by Plated Ironclads. Boost Ram to crack their armor for your Echoes.',
    unlock:0,
    mood:'dusk',
    sunLo:0.90,sunHi:0.96,
    beam:true,
    rockTint:[0.82,0.86,0.94],
    islands:4,
    goal:'Crack the ironclads, shatter the beacons, and clear the atoll',
    hint:'Plated Ironclads shrug off broadsides. Ride an Echo wake and Boost Ram them to crack their armor, then let your Echoes shred them.',
    armada:{
      levelNum:5,
      period:20,
      maxEchoes:8,
      ramUnlocked:true,
      gunCd:[2.2,1.1,0.82],
      bandRings:[[45,68],[75,115],[115,155]],
      gate:{x0:0,x1:1,z:-900,half:1},
      crank:{x:-800,z:-800,r:1},
      vault:{x:-800,z:-800,r:1},
      beacons:[{x:32,z:86},{x:148,z:86}],
      patrol:{band:1,hp:72,x:70,z:134,x2:82,z2:122,sx:72,sz:128},
      patrols:[
        {band:1,hp:72,x:70,z:134,x2:82,z2:122,sx:72,sz:128},
        {band:1,hp:72,x:118,z:134,x2:106,z2:122,sx:116,sz:128},
        {band:2,hp:72,x:24,z:112,x2:28,z2:78,sx:26,sz:100},
        {band:2,hp:72,x:86,z:94,x2:98,z2:74,sx:92,sz:86},
        {band:2,hp:72,x:156,z:112,x2:152,z2:78,sx:154,sz:100},
        {band:3,hp:108,armored:true,x:74,z:72,x2:86,z2:62,sx:78,sz:68},
        {band:3,hp:108,armored:true,x:108,z:72,x2:96,z2:62,sx:104,sz:68},
        {band:3,hp:108,armored:true,x:44,z:42,x2:62,z2:34,sx:50,sz:38},
        {band:3,hp:108,armored:true,x:136,z:42,x2:118,z2:34,sx:130,sz:38}
      ],
      tips:{
        mechanics:['Boost Ram','Ironclad Armor','Signal Beacons'],
        controls:'Drag or WASD to sail · Auto-broadside on flanks · Surge to boost · Ride an Echo wake to Boost Ram',
        bullets:[
          'Plated Ironclads take half broadside damage until a Boost Ram cracks their armor for 7s.',
          'Ride an Echo wake, Surge into an Ironclad, then let your Echoes finish it while cracked.',
          'Shatter the two side beacons so they stop healing the fleet.'
        ]
      }
    },
    base:5.85,Am:1.35,As:0,moon:0,sun:0.92,par:0,draft:1.08,
    sail:true,tideMid:5.85,tideAmp:1.35,tidePeriod:52,tideLead:2,portRadius:6,
    boats:[{c:23,r:44}],
    marks:[
      {kind:'light',c:13,r:14},
      {kind:'cottage',c:16,r:51},
      {kind:'cottage',c:36,r:50},
      {kind:'staff',c:40,r:51},
      {kind:'tree',c:15,r:28},
      {kind:'tree',c:29,r:28},
      {kind:'tree',c:22,r:12},
      {kind:'tree',c:30,r:15}
    ],
    pillars:[{x:wx(18),z:wz(28)},{x:wx(26),z:wz(28)},{x:wx(14),z:wz(18)},{x:wx(30),z:wz(18)}],
    rocks:[
      rockAt(14,28,1.25,0.82),rockAt(17,29,1.15,0.75),rockAt(27,29,1.15,0.75),
      rockAt(30,28,1.25,0.82),rockAt(13,15,1.2,0.78),rockAt(31,15,1.2,0.78),rockAt(22,12,1.3,0.85)
    ],
    visualRocks:[
      visualAt(14,28,1.25,0.82,1.08),visualAt(17,29,1.15,0.75,0.98),visualAt(27,29,1.15,0.75,0.98),
      visualAt(30,28,1.25,0.82,1.08),visualAt(13,15,1.2,0.78,1.04),visualAt(31,15,1.2,0.78,1.04),visualAt(22,12,1.3,0.85,1.15)
    ],
    wrecks:[{c:8,r:34,yaw:0.5,value:90},{c:36,r:34,yaw:-0.4,value:110},{c:22,r:21,yaw:0.2,value:120}],
    crates:[{c:23,r:40,value:18},{c:10,r:36,value:22},{c:34,r:36,value:26},{c:22,r:23,value:34}]
  },M);
}

function twinSluices(){
  var M=emptyMap();
  paint(M,1,43,4,48,1.52,0);
  paint(M,0,44,0,3,12.7,0);
  paint(M,0,0,0,54,12.6,0);
  paint(M,44,44,0,54,12.55,0);
  paint(M,0,44,49,54,12.45,0.04);
  paint(M,7,11,20,27,12.55,0);
  paint(M,12,19,20,27,5.45,0);
  paint(M,20,24,18,29,12.55,0);
  paint(M,25,32,20,27,5.45,0);
  paint(M,33,37,20,27,12.55,0);
  paint(M,20,26,42,46,1.84,0,'harbor');
  paint(M,21,25,41,41,1.7,0);
  paint(M,22,25,53,54,1.15,0,'ocean');

  return finish({
    name:'Twin Sluices',
    title:'Twin Sluices',
    blurb:'An overcast twin-channel fort. High tide opens both sluices; Plated Ironclads guard the north basin.',
    unlock:0,
    mood:'overcast',
    sunLo:0.42,sunHi:0.54,
    rockTint:[0.78,0.83,0.88],
    islands:3,
    goal:'Ride the high tide through the sluices, shatter the beacons, and sink the fleet',
    hint:'Low tide closes both sluices: flank the outer channels. High tide opens them on even loops. Boost Ram the Ironclads to crack their armor.',
    road:[{x0:50,x1:78,z0:82,z1:110},{x0:102,x1:130,z0:82,z1:110}],
    armada:{
      levelNum:6,
      tidal:true,
      tideProbe:{x:66,z:98},
      tideToast:['Sluices open!','Sluices closing'],
      period:20,
      maxEchoes:8,
      ramUnlocked:true,
      gunCd:[2.2,1.1,0.82],
      bandRings:[[45,68],[75,115],[115,155]],
      gate:{x0:0,x1:1,z:-900,half:1},
      crank:{x:-800,z:-800,r:1},
      vault:{x:-800,z:-800,r:1},
      beacons:[{x:52,z:46},{x:128,z:46}],
      patrol:{band:1,hp:72,x:68,z:136,x2:78,z2:122,sx:70,sz:128},
      patrols:[
        {band:1,hp:72,x:68,z:136,x2:78,z2:122,sx:70,sz:128},
        {band:1,hp:72,x:112,z:136,x2:102,z2:122,sx:110,sz:128},
        {band:2,hp:72,x:14,z:128,x2:14,z2:100,sx:14,sz:116},
        {band:2,hp:72,x:166,z:128,x2:166,z2:100,sx:166,sz:116},
        {band:1,hp:72,x:66,z:124,x2:78,z2:116,sx:70,sz:120},
        {band:1,hp:72,x:114,z:124,x2:102,z2:116,sx:110,sz:120},
        {band:3,hp:108,armored:true,x:14,z:64,x2:14,z2:40,sx:14,sz:52},
        {band:3,hp:108,armored:true,x:166,z:64,x2:166,z2:40,sx:166,sz:52},
        {band:3,hp:108,armored:true,x:60,z:30,x2:78,z2:30,sx:68,sz:30},
        {band:3,hp:108,armored:true,x:120,z:30,x2:102,z2:30,sx:112,sz:30}
      ],
      tips:{
        mechanics:['Twin Sluices','Tide Timing','Ironclads'],
        controls:'Drag or WASD to sail · Auto-broadside on flanks · Surge to boost · Ride an Echo wake to Boost Ram',
        bullets:[
          'Low tide closes both sluices: flank through the outer channels.',
          'High tide opens both sluices into the north basin guarded by Ironclads.',
          'Crack Ironclads with Boost Ram before your broadsides and Echoes strike.'
        ]
      }
    },
    base:5.85,Am:1.45,As:0,moon:0,sun:0.46,par:0,draft:1.08,
    sail:true,tideMid:5.85,tideAmp:1.45,tidePeriod:40,tideLead:30,portRadius:6,
    boats:[{c:23,r:44}],
    marks:[
      {kind:'light',c:22,r:19},{kind:'cottage',c:16,r:51},{kind:'cottage',c:36,r:50},
      {kind:'staff',c:40,r:51},{kind:'tree',c:9,r:23},{kind:'tree',c:35,r:23}
    ],
    pillars:[{x:wx(8),z:wz(21)},{x:wx(10),z:wz(26)},{x:wx(34),z:wz(21)},{x:wx(36),z:wz(26)}],
    rocks:[
      rockAt(8,22,1.25,0.82),rockAt(10,25,1.2,0.78),rockAt(34,22,1.25,0.82),
      rockAt(36,25,1.2,0.78),rockAt(21,26,1.15,0.74),rockAt(23,26,1.15,0.74)
    ],
    visualRocks:[
      visualAt(8,22,1.25,0.82,1.08),visualAt(10,25,1.2,0.78,1.02),visualAt(34,22,1.25,0.82,1.08),
      visualAt(36,25,1.2,0.78,1.02),visualAt(21,26,1.15,0.74,0.96),visualAt(23,26,1.15,0.74,0.96)
    ],
    cairns:[
      {x:wx(9),z:wz(24),s:1.1,rot:0.4},{x:wx(35),z:wz(24),s:1.1,rot:1.1},
      {x:wx(22),z:wz(28),s:1.1,rot:2.0},{x:wx(22),z:wz(18),s:1.1,rot:0.8}
    ],
    wrecks:[{c:4,r:36,yaw:0.4,value:90},{c:40,r:36,yaw:-0.5,value:110},{c:22,r:10,yaw:0.25,value:120}],
    crates:[{c:23,r:40,value:18},{c:4,r:30,value:22},{c:40,r:30,value:26},{c:14,r:12,value:30},{c:30,r:12,value:34}]
  },M);
}

function lanternLabyrinth(){
  var M=emptyMap();
  paint(M,1,43,4,48,1.52,0);
  paint(M,0,44,0,3,12.7,0);
  paint(M,0,0,0,54,12.6,0);
  paint(M,44,44,0,54,12.55,0);
  paint(M,0,44,49,54,12.45,0.04);
  paint(M,8,14,10,15,12.55,0);
  paint(M,19,25,8,13,12.55,0);
  paint(M,30,36,10,15,12.55,0);
  paint(M,13,18,20,25,12.55,0);
  paint(M,26,31,20,25,12.55,0);
  paint(M,5,9,28,33,12.55,0);
  paint(M,35,39,28,33,12.55,0);
  paint(M,19,25,29,34,12.55,0);
  paint(M,11,16,36,39,12.55,0);
  paint(M,28,33,36,39,12.55,0);
  paint(M,20,26,42,46,1.84,0,'harbor');
  paint(M,21,25,41,41,1.7,0);
  paint(M,22,25,53,54,1.15,0,'ocean');

  return finish({
    name:'Lantern Labyrinth',
    title:'Lantern Labyrinth',
    blurb:'A dusk island maze swept by a lighthouse beam. Three beacons hide among patrolled channels.',
    unlock:0,
    mood:'dusk',
    sunLo:0.90,sunHi:0.96,
    beam:true,
    rockTint:[0.80,0.84,0.94],
    islands:9,
    goal:'Shatter all three beacons and sink the fleet in the labyrinth',
    hint:'Three beacons, winding channels. Use island cover to flank Ironclads, then Boost Ram to crack their armor for your Echoes.',
    armada:{
      levelNum:7,
      period:20,
      maxEchoes:8,
      ramUnlocked:true,
      gunCd:[2.1,1.05,0.8],
      bandRings:[[45,68],[75,115],[115,155]],
      gate:{x0:0,x1:1,z:-900,half:1},
      crank:{x:-800,z:-800,r:1},
      vault:{x:-800,z:-800,r:1},
      beacons:[{x:14,z:78},{x:90,z:66},{x:166,z:78}],
      patrol:{band:1,hp:72,x:70,z:130,x2:64,z2:116,sx:70,sz:122},
      patrols:[
        {band:1,hp:72,x:70,z:130,x2:64,z2:116,sx:70,sz:122},
        {band:1,hp:72,x:110,z:130,x2:116,z2:116,sx:110,sz:122},
        {band:2,hp:72,x:42,z:112,x2:42,z2:94,sx:42,sz:104},
        {band:2,hp:72,x:138,z:112,x2:138,z2:94,sx:138,sz:104},
        {band:2,hp:72,x:90,z:104,x2:90,z2:90,sx:90,sz:98},
        {band:2,hp:108,armored:true,x:14,z:110,x2:14,z2:96,sx:14,sz:104},
        {band:2,hp:108,armored:true,x:166,z:110,x2:166,z2:96,sx:166,sz:104},
        {band:2,hp:108,armored:true,x:60,z:66,x2:76,z2:66,sx:68,sz:66},
        {band:2,hp:108,armored:true,x:104,z:66,x2:120,z2:66,sx:112,sz:66},
        {band:3,hp:108,armored:true,x:80,z:30,x2:100,z2:30,sx:90,sz:30}
      ],
      tips:{
        mechanics:['Island Maze','Ironclads','Three Beacons'],
        controls:'Drag or WASD to sail · Auto-broadside on flanks · Surge to boost · Ride an Echo wake to Boost Ram',
        bullets:[
          'Three beacons hide among winding channels; shatter all three and sink the fleet.',
          'Use island cover to flank Ironclads, then Boost Ram to crack their armor.',
          'Five Ironclads patrol here, so plan each loop\'s route before the 20s clock ends.'
        ]
      }
    },
    base:5.85,Am:1.35,As:0,moon:0,sun:0.92,par:0,draft:1.08,
    sail:true,tideMid:5.85,tideAmp:1.35,tidePeriod:52,tideLead:2,portRadius:6,
    boats:[{c:23,r:44}],
    marks:[
      {kind:'light',c:22,r:10},{kind:'cottage',c:16,r:51},{kind:'cottage',c:36,r:50},
      {kind:'staff',c:40,r:51},{kind:'tree',c:15,r:22},{kind:'tree',c:29,r:22},{kind:'tree',c:22,r:31}
    ],
    pillars:[{x:wx(10),z:wz(12)},{x:wx(34),z:wz(12)},{x:wx(15),z:wz(24)},{x:wx(29),z:wz(24)}],
    rocks:[
      rockAt(9,13,1.25,0.82),rockAt(13,12,1.15,0.75),rockAt(31,12,1.15,0.75),rockAt(35,13,1.25,0.82),
      rockAt(14,21,1.2,0.78),rockAt(30,21,1.2,0.78),rockAt(6,30,1.15,0.74),rockAt(38,30,1.15,0.74),
      rockAt(20,32,1.2,0.78),rockAt(24,32,1.2,0.78),rockAt(12,37,1.15,0.74),rockAt(32,37,1.15,0.74)
    ],
    visualRocks:[
      visualAt(9,13,1.25,0.82,1.08),visualAt(13,12,1.15,0.75,0.98),visualAt(31,12,1.15,0.75,0.98),visualAt(35,13,1.25,0.82,1.08),
      visualAt(14,21,1.2,0.78,1.02),visualAt(30,21,1.2,0.78,1.02),visualAt(6,30,1.15,0.74,0.96),visualAt(38,30,1.15,0.74,0.96),
      visualAt(20,32,1.2,0.78,1.02),visualAt(24,32,1.2,0.78,1.02),visualAt(12,37,1.15,0.74,0.96),visualAt(32,37,1.15,0.74,0.96)
    ],
    wrecks:[{c:3,r:20,yaw:0.5,value:90},{c:41,r:20,yaw:-0.4,value:110},{c:22,r:24,yaw:0.2,value:120}],
    crates:[{c:23,r:40,value:18},{c:4,r:40,value:22},{c:40,r:40,value:26},{c:22,r:17,value:34}]
  },M);
}

function dreadnoughtReach(){
  var M=emptyMap();
  paint(M,1,43,4,48,1.52,0);
  paint(M,0,44,0,3,12.7,0);
  paint(M,0,0,0,54,12.6,0);
  paint(M,44,44,0,54,12.55,0);
  paint(M,0,44,49,54,12.45,0.04);
  paint(M,11,17,20,28,12.55,0);
  paint(M,27,33,20,28,12.55,0);
  paint(M,18,26,22,26,5.45,0);
  paint(M,16,20,8,12,12.55,0);
  paint(M,24,28,8,12,12.55,0);
  paint(M,20,26,42,46,1.84,0,'harbor');
  paint(M,21,25,41,41,1.7,0);
  paint(M,22,25,53,54,1.15,0,'ocean');

  return finish({
    name:'Dreadnought Reach',
    title:'Dreadnought Reach',
    blurb:'The golden harbor fortress. A tidal sandbar splits twin bastions guarded by six Plated Ironclads.',
    unlock:0,
    mood:'golden',
    rockTint:[0.86,0.80,0.70],
    islands:4,
    goal:'Break the fortress: shatter three beacons and sink the dreadnought fleet',
    hint:'Flank the bastions at low tide, or charge the sandbar at high tide on even loops. Crack the Ironclads with Boost Ram before your Echoes strike.',
    road:{x0:72,x1:108,z0:88,z1:108},
    armada:{
      levelNum:8,
      tidal:true,
      tideProbe:{x:90,z:98},
      tideToast:['Sandbar open!','Sandbar closing'],
      period:20,
      maxEchoes:10,
      ramUnlocked:true,
      gunCd:[2.0,1.0,0.76],
      bandRings:[[45,68],[75,115],[115,155]],
      gate:{x0:0,x1:1,z:-900,half:1},
      crank:{x:-800,z:-800,r:1},
      vault:{x:-800,z:-800,r:1},
      beacons:[{x:34,z:96},{x:146,z:96},{x:90,z:26}],
      patrol:{band:1,hp:72,x:66,z:132,x2:78,z2:122,sx:70,sz:128},
      patrols:[
        {band:1,hp:72,x:66,z:132,x2:78,z2:122,sx:70,sz:128},
        {band:1,hp:72,x:114,z:132,x2:102,z2:122,sx:110,sz:128},
        {band:2,hp:72,x:22,z:140,x2:22,z2:120,sx:22,sz:130},
        {band:2,hp:72,x:158,z:140,x2:158,z2:120,sx:158,sz:130},
        {band:1,hp:72,x:90,z:124,x2:90,z2:114,sx:90,sz:120},
        {band:3,hp:72,x:14,z:96,x2:14,z2:70,sx:14,sz:84},
        {band:3,hp:108,armored:true,x:166,z:96,x2:166,z2:70,sx:166,sz:84},
        {band:2,hp:108,armored:true,x:90,z:76,x2:90,z2:64,sx:90,sz:70},
        {band:3,hp:108,armored:true,x:40,z:62,x2:40,z2:44,sx:40,sz:54},
        {band:3,hp:108,armored:true,x:140,z:62,x2:140,z2:44,sx:140,sz:54},
        {band:3,hp:108,armored:true,x:56,z:32,x2:70,z2:26,sx:62,sz:30},
        {band:3,hp:108,armored:true,x:124,z:32,x2:110,z2:26,sx:118,sz:30}
      ],
      tips:{
        mechanics:['Tidal Sandbar','Ironclads','Three Beacons'],
        controls:'Drag or WASD to sail · Auto-broadside on flanks · Surge to boost · Ride an Echo wake to Boost Ram',
        bullets:[
          'Six Plated Ironclads guard twin bastions; crack each with Boost Ram first.',
          'Flank the bastions at low tide, or cross the center sandbar at high tide.',
          'Shatter all three beacons. This reach keeps up to 10 Echoes.'
        ]
      }
    },
    base:5.85,Am:1.45,As:0,moon:0,sun:0.7,par:0,draft:1.08,
    sail:true,tideMid:5.85,tideAmp:1.45,tidePeriod:40,tideLead:30,portRadius:6,
    boats:[{c:23,r:44}],
    marks:[
      {kind:'light',c:14,r:24},{kind:'cottage',c:16,r:51},{kind:'cottage',c:36,r:50},
      {kind:'staff',c:40,r:51},{kind:'tree',c:18,r:10},{kind:'tree',c:26,r:10}
    ],
    pillars:[{x:wx(12),z:wz(21)},{x:wx(16),z:wz(27)},{x:wx(28),z:wz(21)},{x:wx(32),z:wz(27)}],
    rocks:[
      rockAt(12,24,1.25,0.82),rockAt(16,23,1.15,0.75),rockAt(28,23,1.15,0.75),
      rockAt(32,24,1.25,0.82),rockAt(17,9,1.2,0.78),rockAt(27,9,1.2,0.78)
    ],
    visualRocks:[
      visualAt(12,24,1.25,0.82,1.08),visualAt(16,23,1.15,0.75,0.98),visualAt(28,23,1.15,0.75,0.98),
      visualAt(32,24,1.25,0.82,1.08),visualAt(17,9,1.2,0.78,1.02),visualAt(27,9,1.2,0.78,1.02)
    ],
    cairns:[
      {x:wx(14),z:wz(20),s:1.15,rot:0.4},{x:wx(30),z:wz(20),s:1.15,rot:1.1},
      {x:wx(14),z:wz(27),s:1.1,rot:2.0},{x:wx(30),z:wz(27),s:1.1,rot:0.8}
    ],
    wrecks:[{c:6,r:36,yaw:0.4,value:90},{c:38,r:36,yaw:-0.5,value:110},{c:22,r:16,yaw:0.25,value:120}],
    crates:[{c:23,r:40,value:18},{c:8,r:34,value:22},{c:36,r:34,value:26},{c:6,r:16,value:30},{c:38,r:16,value:34}]
  },M);
}

var LEVELS=[lumen(),causeway(),atoll(),shoals()];
LEVELS.forEach(function(lv,i){lv.index=i});
var iron=ironStrait();
iron.index=0;
var beaconChart=beaconShoals();
beaconChart.index=0;
var tidewallChart=tidewallCauseway();
tidewallChart.index=0;
var ironcladChart=ironcladAtoll();
ironcladChart.index=0;
var twinChart=twinSluices();
twinChart.index=0;
var lanternChart=lanternLabyrinth();
lanternChart.index=0;
var dreadChart=dreadnoughtReach();
dreadChart.index=0;

function endlessArena(){
  var M=emptyMap();
  paint(M,1,43,4,48,1.52,0);
  paint(M,0,44,0,3,12.7,0);
  paint(M,0,0,0,54,12.6,0);
  paint(M,44,44,0,54,12.55,0);
  paint(M,0,44,49,54,12.45,0.04);
  paint(M,7,13,9,15,12.55,0);
  paint(M,31,37,9,15,12.55,0);
  paint(M,7,13,28,34,12.55,0);
  paint(M,31,37,28,34,12.55,0);
  paint(M,20,26,42,46,1.84,0,'harbor');
  paint(M,21,25,41,41,1.7,0);
  paint(M,22,25,53,54,1.15,0,'ocean');

  return finish({
    name:'Endless Reef',
    title:'Endless Reef',
    blurb:'A dusk ring reef with four wide passes. Waves keep coming until your hull gives out.',
    unlock:0,
    mood:'dusk',
    sunLo:0.90,sunHi:0.96,
    beam:true,
    rockTint:[0.82,0.86,0.94],
    islands:4,
    goal:'Survive the waves and beat your best score',
    hint:'Clear every gunboat and beacon to start the next wave. Ride Echo wakes and Boost Ram Ironclads to crack their armor.',
    tips:{
      mechanics:['Boost Ram','Wave Heal +25','Keep Echoes'],
      controls:'Drag or WASD to sail · Auto-broadside on flanks · Surge to boost · Ride an Echo wake to Boost Ram',
      bullets:[
        'Clear every active gunboat and beacon to start the next wave: +500 x wave and +25 hull (max 100).',
        'Ironclads appear from Wave 1; Boost Ram them on an Echo wake to crack their armor.',
        'Echoes carry over between waves, up to 10. The run ends when your hull hits 0.'
      ]
    },
    armada:{
      endless:true,
      levelNum:0,
      period:20,
      maxEchoes:10,
      ramUnlocked:true,
      gunCd:[2.4,1.3,1.0],
      bandRings:[[45,68],[75,115],[115,155]],
      gate:{x0:0,x1:1,z:-900,half:1},
      crank:{x:-800,z:-800,r:1},
      vault:{x:-800,z:-800,r:1},
      beacons:[{x:26,z:86,slot:0},{x:154,z:86,slot:1},{x:90,z:84,slot:2}],
      patrol:{band:1,hp:72,x:66,z:132,x2:78,z2:122,sx:70,sz:128},
      patrols:[
        {band:1,hp:72,x:66,z:132,x2:78,z2:122,sx:70,sz:128},
        {band:1,hp:72,x:114,z:132,x2:102,z2:122,sx:110,sz:128},
        {band:1,hp:72,x:90,z:124,x2:90,z2:114,sx:90,sz:120},
        {band:2,hp:72,x:22,z:136,x2:22,z2:116,sx:22,sz:126},
        {band:2,hp:72,x:158,z:136,x2:158,z2:116,sx:158,sz:126},
        {band:2,hp:72,x:80,z:100,x2:100,z2:100,sx:90,sz:100},
        {band:3,hp:72,x:12,z:84,x2:12,z2:62,sx:12,sz:72},
        {band:3,hp:72,x:168,z:84,x2:168,z2:62,sx:168,sz:72},
        {band:3,hp:108,armored:true,x:50,z:30,x2:66,z2:30,sx:58,sz:30},
        {band:3,hp:108,armored:true,x:130,z:30,x2:114,z2:30,sx:122,sz:30},
        {band:3,hp:108,armored:true,x:80,z:22,x2:80,z2:36,sx:80,sz:28},
        {band:3,hp:108,armored:true,x:100,z:22,x2:100,z2:36,sx:100,sz:28}
      ]
    },
    base:5.85,Am:1.35,As:0,moon:0,sun:0.92,par:0,draft:1.08,
    sail:true,tideMid:5.85,tideAmp:1.35,tidePeriod:52,tideLead:2,portRadius:6,
    boats:[{c:23,r:44}],
    marks:[
      {kind:'light',c:10,r:11},{kind:'cottage',c:16,r:51},{kind:'cottage',c:36,r:50},
      {kind:'staff',c:40,r:51},{kind:'tree',c:34,r:12},{kind:'tree',c:9,r:31},{kind:'tree',c:35,r:31}
    ],
    rocks:[
      rockAt(8,12,1.2,0.78),rockAt(12,13,1.15,0.75),rockAt(32,13,1.15,0.75),rockAt(36,12,1.2,0.78),
      rockAt(8,30,1.2,0.78),rockAt(12,32,1.15,0.75),rockAt(32,32,1.15,0.75),rockAt(36,30,1.2,0.78)
    ],
    visualRocks:[
      visualAt(8,12,1.2,0.78,1.02),visualAt(12,13,1.15,0.75,0.98),visualAt(32,13,1.15,0.75,0.98),visualAt(36,12,1.2,0.78,1.02),
      visualAt(8,30,1.2,0.78,1.02),visualAt(12,32,1.15,0.75,0.98),visualAt(32,32,1.15,0.75,0.98),visualAt(36,30,1.2,0.78,1.02)
    ],
    wrecks:[{c:4,r:40,yaw:0.4,value:90},{c:40,r:40,yaw:-0.5,value:110},{c:22,r:6,yaw:0.25,value:120}],
    crates:[{c:23,r:40,value:18},{c:4,r:20,value:22},{c:40,r:20,value:26}]
  },M);
}

var ENDLESS_WAVES=[
  {guns:5, iron:[2],        slots:[0,1,2,3,4],                 beacons:[2],     cd:2.4},
  {guns:6, iron:[2,5],      slots:[0,1,2,3,4,5],               beacons:[0],     cd:2.2},
  {guns:7, iron:[2,5,6],    slots:[0,1,2,3,4,5,6],             beacons:[0,1],   cd:2.0},
  {guns:9, iron:[4,5,6,7],  slots:[0,1,2,3,4,5,6,7,8],         beacons:[0,1],   cd:1.8},
  {guns:10,iron:[5,6,7,8,9],slots:[0,1,2,3,4,5,6,7,8,9],       beacons:[0,1,2], cd:1.6},
  {guns:12,iron:[5,6,7,8,9,10,11],slots:[0,1,2,3,4,5,6,7,8,9,10,11], beacons:[0,1,2], cd:1.45},
  {guns:12,iron:[4,5,6,7,8,9,10], slots:[0,1,2,3,4,5,6,7,8,9,10,11], beacons:[0,1,2], cd:1.3}
];

/* Heist 2: Twin-Crank Strait. Two crank buoys in the outer straits must both
   be held simultaneously to drop the northern sea-chain gate. */
function heistTwinStrait(){
  var M=emptyMap();
  paint(M,1,43,4,48,1.52,0);
  paint(M,0,44,0,3,12.7,0);
  paint(M,0,0,0,54,12.6,0);
  paint(M,44,44,0,54,12.55,0);
  paint(M,0,44,49,54,12.45,0.04);
  // North fortress wing walls framing the sea-chain channel (c 12..32).
  paint(M,1,11,11,13,12.45,0);
  paint(M,33,43,11,13,12.45,0);
  // Twin strait islands.
  paint(M,12,17,20,29,12.65,0);
  paint(M,27,33,19,27,12.65,0);
  paint(M,20,26,42,46,1.84,0,'harbor');
  paint(M,21,25,41,41,1.7,0);
  paint(M,22,25,53,54,1.15,0,'ocean');

  return finish({
    name:'Twin-Crank Strait',
    title:'Twin-Crank Strait',
    blurb:'Two crank buoys lock the golden strait. Park Echoes on both cranks, then run the vault.',
    unlock:0,
    mood:'golden',
    sunLo:0.72,sunHi:0.86,
    rockTint:[1.10,0.95,0.78],
    islands:2,
    goal:'Hold both cranks, loot the vault, and sail home',
    hint:'Park Echoes on both West and East cranks to open the sea-chain, then sprint up the center strait.',
    heist:{
      levelNum:2,
      period:60,
      tides:5,
      goldTides:3,
      gate:{x0:46,x1:134,z:50,half:2},
      crank:{x:26,z:102,r:7.2},
      cranks:[
        {x:26,z:102,r:7.2},
        {x:154,z:102,r:7.2}
      ],
      vault:{x:90,z:28,r:4.8},
      patrol:{x:26,z:132,x2:28,z2:76},
      patrols:[
        {x:26,z:132,x2:28,z2:76},
        {x:90,z:118,x2:90,z2:68},
        {x:154,z:132,x2:152,z2:76}
      ],
      tips:{
        mechanics:['Dual Cranks','Smoke Veil','Echo Wakes'],
        controls:'Drag or WASD · Surge to boost · Smoke (E) hides from gunboats · Next Tide banks your Echo',
        bullets:[
          'BOTH crank buoys (West & East straits) must be held at once to lower the northern sea-chain.',
          'Leave Tide 1 on the West crank and Tide 2 on the East crank, then run the center strait on Tide 3.',
          'Drop a Smoke Screen (E / Smoke button) to break gunboat lock — your Echoes replay your smoke!'
        ]
      }
    },
    base:5.85,Am:1.35,As:0,moon:0,sun:0.72,par:0,draft:1.08,
    sail:true,tideMid:5.85,tideAmp:1.35,tidePeriod:52,tideLead:2,portRadius:6,
    boats:[{c:23,r:44}],
    marks:[
      {kind:'light',c:4,r:51},{kind:'cottage',c:16,r:51},{kind:'cottage',c:36,r:50},
      {kind:'staff',c:40,r:51},{kind:'tree',c:14,r:24},{kind:'tree',c:15,r:26},
      {kind:'tree',c:31,r:23},{kind:'tree',c:32,r:25}
    ],
    rocks:[
      rockAt(13,23,1.15,0.75),rockAt(15,24,1.3,0.85),rockAt(29,21,1.2,0.8),rockAt(31,24,1.15,0.74)
    ],
    visualRocks:[
      visualAt(13,23,1.15,0.75,1.0),visualAt(15,24,1.3,0.85,1.12),
      visualAt(29,21,1.2,0.8,1.05),visualAt(31,24,1.15,0.74,0.96)
    ],
    wrecks:[{c:4,r:36,yaw:0.4,value:85},{c:40,r:36,yaw:-0.4,value:95}],
    crates:[{c:22,r:36,value:18},{c:6,r:20,value:22},{c:38,r:20,value:24}]
  },M);
}

/* Heist 3: Tidewall Vault. Combines the flooding Tidewall Causeway with a
   western crank buoy so players time high water for the center vault run. */
function heistTidewall(){
  var M=emptyMap();
  paint(M,1,43,4,48,1.52,0);
  paint(M,0,44,0,3,12.7,0);
  paint(M,0,0,0,54,12.6,0);
  paint(M,44,44,0,54,12.55,0);
  paint(M,0,44,49,54,12.45,0.04);
  paint(M,1,12,10,12,12.45,0);
  paint(M,32,43,10,12,12.45,0);
  paint(M,11,17,22,27,12.55,0);
  paint(M,27,33,22,27,12.55,0);
  paint(M,18,26,23,26,5.45,0);
  paint(M,20,26,42,46,1.84,0,'harbor');
  paint(M,21,25,41,41,1.7,0);
  paint(M,22,25,53,54,1.15,0,'ocean');

  return finish({
    name:'Tidewall Vault',
    title:'Tidewall Vault',
    blurb:'An overcast tidal causeway splits the bay. Flank low water to hold the crank, then dash the center at high tide.',
    unlock:0,
    mood:'overcast',
    sunLo:0.42,sunHi:0.54,
    rockTint:[0.78,0.83,0.88],
    islands:2,
    goal:'Time the causeway tide, hold the crank, and loot the vault',
    hint:'Send Tide 1 around the west channel to hold the crank, then ride High Tide straight across the center causeway!',
    road:{x0:72,x1:108,z0:92,z1:108},
    heist:{
      levelNum:3,
      tidal:true,
      tideProbe:{x:90,z:98},
      tideToast:['Causeway open!','Causeway closing'],
      period:55,
      tides:4,
      goldTides:2,
      gate:{x0:50,x1:130,z:46,half:2},
      crank:{x:26,z:96,r:7.2},
      vault:{x:90,z:26,r:4.8},
      patrol:{x:24,z:132,x2:26,z2:74},
      patrols:[
        {x:24,z:132,x2:26,z2:74},
        {x:156,z:132,x2:154,z2:74},
        {x:74,z:68,x2:110,z2:68}
      ],
      tips:{
        mechanics:['Tidal Causeway','Crank Buoy','Smoke Veil'],
        controls:'Drag or WASD · Surge to boost · Smoke (E) breaks gunboat lock · Next Tide banks your Echo',
        bullets:[
          'The center causeway is dry at Low Tide and opens as a fast shortcut at High Tide.',
          'Route Tide 1 up the deep West channel to park on the crank buoy.',
          'On Tide 2, ride the flooded causeway (or smoke past gunboats) to raid the vault in 2 tides for Gold!'
        ]
      }
    },
    base:5.85,Am:1.45,As:0,moon:0,sun:0.46,par:0,draft:1.08,
    sail:true,tideMid:5.85,tideAmp:1.45,tidePeriod:40,tideLead:30,portRadius:6,
    boats:[{c:23,r:44}],
    marks:[
      {kind:'light',c:4,r:51},{kind:'cottage',c:16,r:51},{kind:'cottage',c:36,r:50},
      {kind:'staff',c:40,r:51},{kind:'tree',c:13,r:24},{kind:'tree',c:15,r:25},
      {kind:'tree',c:29,r:24},{kind:'tree',c:31,r:25}
    ],
    rocks:[
      rockAt(12,23,1.25,0.82),rockAt(16,25,1.2,0.78),rockAt(28,23,1.25,0.82),rockAt(32,25,1.2,0.78)
    ],
    visualRocks:[
      visualAt(12,23,1.25,0.82,1.06),visualAt(16,25,1.2,0.78,1.02),
      visualAt(28,23,1.25,0.82,1.06),visualAt(32,25,1.2,0.78,1.02)
    ],
    wrecks:[{c:4,r:36,yaw:0.45,value:90},{c:40,r:36,yaw:-0.35,value:100}],
    crates:[{c:22,r:36,value:20},{c:39,r:22,value:26}]
  },M);
}

/* Heist 4: Lantern Run. A dusk island maze swept by a lighthouse beam,
   with dual cranks deep in the side channels and four patrolling gunboats. */
function heistLanternRun(){
  var M=emptyMap();
  paint(M,1,43,4,48,1.52,0);
  paint(M,0,44,0,3,12.7,0);
  paint(M,0,0,0,54,12.6,0);
  paint(M,44,44,0,54,12.55,0);
  paint(M,0,44,49,54,12.45,0.04);
  paint(M,1,14,8,10,12.45,0);
  paint(M,30,43,8,10,12.45,0);
  paint(M,13,18,20,25,12.55,0);
  paint(M,26,31,20,25,12.55,0);
  paint(M,5,9,29,33,12.55,0);
  paint(M,35,39,29,33,12.55,0);
  paint(M,19,25,29,33,12.55,0);
  paint(M,11,15,36,39,12.55,0);
  paint(M,29,33,36,39,12.55,0);
  paint(M,20,26,42,46,1.84,0,'harbor');
  paint(M,21,25,41,41,1.7,0);
  paint(M,22,25,53,54,1.15,0,'ocean');

  return finish({
    name:'Lantern Run',
    title:'Lantern Run',
    blurb:'A dusk island maze under the lighthouse beam. Sync two hidden cranks and outrun four patrols.',
    unlock:0,
    mood:'dusk',
    sunLo:0.90,sunHi:0.96,
    beam:true,
    rockTint:[0.80,0.84,0.94],
    islands:7,
    goal:'Sync both labyrinth cranks, steal the vault, and escape',
    hint:'Use Smoke Screens and Echo wakes to thread past four patrols, hold both maze cranks, and dash home.',
    heist:{
      levelNum:4,
      period:65,
      tides:5,
      goldTides:3,
      gate:{x0:58,x1:122,z:38,half:2},
      crank:{x:30,z:92,r:7.2},
      cranks:[
        {x:30,z:92,r:7.2},
        {x:150,z:92,r:7.2}
      ],
      vault:{x:90,z:22,r:4.8},
      patrol:{x:48,z:134,x2:48,z2:108},
      patrols:[
        {x:48,z:134,x2:48,z2:108},
        {x:132,z:134,x2:132,z2:108},
        {x:66,z:66,x2:114,z2:66},
        {x:90,z:52,x2:90,z2:72}
      ],
      tips:{
        mechanics:['Dual Cranks','Dusk Maze','Smoke Veil'],
        controls:'Drag or WASD · Surge to boost · Smoke (E) hides you & Echoes · Next Tide banks your route',
        bullets:[
          'Sync both crank buoys hidden in the West and East maze channels to drop the far-north sea-chain.',
          'Four patrol gunboats prowl the dusk channels — drop Smoke Screens to slip past them cleanly.',
          'Draft behind your own Echoes\' golden wakes to build a speed highway to the vault!'
        ]
      }
    },
    base:5.85,Am:1.35,As:0,moon:0,sun:0.92,par:0,draft:1.08,
    sail:true,tideMid:5.85,tideAmp:1.35,tidePeriod:52,tideLead:2,portRadius:6,
    boats:[{c:23,r:44}],
    marks:[
      {kind:'light',c:22,r:31},{kind:'cottage',c:16,r:51},{kind:'cottage',c:36,r:50},
      {kind:'staff',c:40,r:51},{kind:'tree',c:15,r:22},{kind:'tree',c:29,r:22}
    ],
    pillars:[{x:wx(15),z:wz(24)},{x:wx(29),z:wz(24)}],
    rocks:[
      rockAt(14,21,1.2,0.78),rockAt(30,21,1.2,0.78),rockAt(6,30,1.15,0.74),
      rockAt(38,30,1.15,0.74),rockAt(20,31,1.2,0.78),rockAt(24,31,1.2,0.78)
    ],
    visualRocks:[
      visualAt(14,21,1.2,0.78,1.02),visualAt(30,21,1.2,0.78,1.02),
      visualAt(6,30,1.15,0.74,0.96),visualAt(38,30,1.15,0.74,0.96),
      visualAt(20,31,1.2,0.78,1.02),visualAt(24,31,1.2,0.78,1.02)
    ],
    wrecks:[{c:3,r:20,yaw:0.5,value:95},{c:41,r:20,yaw:-0.4,value:115}],
    crates:[{c:23,r:40,value:20},{c:4,r:40,value:24},{c:40,r:40,value:26}]
  },M);
}

var heist2=heistTwinStrait(); heist2.index=0;
var heist3=heistTidewall(); heist3.index=0;
var heist4=heistLanternRun(); heist4.index=0;
TK_HEIST_LEVELS=[LEVELS[0],heist2,heist3,heist4];
TK_ARMADA_LEVELS=[LEVELS[0],iron,beaconChart,tidewallChart,ironcladChart,twinChart,lanternChart,dreadChart];
TK_ENDLESS_LEVEL=endlessArena();
TK_ENDLESS_LEVEL.index=0;
TK_ENDLESS_WAVES=ENDLESS_WAVES;
return LEVELS;
})();

var TK_SOLUTIONS=[];

if(typeof module!=='undefined'){
  module.exports=TK_LEVELS;
  module.exports.solutions=TK_SOLUTIONS;
  module.exports.heistLevels=TK_HEIST_LEVELS;
  module.exports.armadaLevels=TK_ARMADA_LEVELS;
  module.exports.endlessLevel=TK_ENDLESS_LEVEL;
  module.exports.endlessWaves=TK_ENDLESS_WAVES;
}
