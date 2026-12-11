/* Coral Bay, top-down. Ten levels. Maps are 20 wide by 26 tall.
   North is the first row. The open sea is usually the south edge. */
var TK_LEVELS=(function(){
var C=20,R=26;
var TILE={
  '#':[14,0],
  '+':[10.6,0],
  ',':[7.35,0.2],
  '.':[3.45,0],
  ':':[2.35,0],
  'o':[1.15,0],
  'h':[2.5,0],
  'v':[8.55,0],
  'r':[8.7,0],
  'w':[5.45,0.15],
  '~':[3.0,0],
  'S':[2.5,6.55],
  's':[2.35,3.6],
  'b':[2.25,0]
};
var UNDER={B:':',L:'.',F:'~',C:'+',H:'+',P:',',Q:'S'};

function grid(fill){
  var g=[];for(var r=0;r<R;r++){var row=[];for(var c=0;c<C;c++)row.push(fill||'#');g.push(row)}return g;
}
function stamp(g,c0,r0,c1,r1,ch){for(var r=r0;r<=r1;r++)for(var c=c0;c<=c1;c++)g[r][c]=ch}
function put(g,c,r,ch){g[r][c]=ch}
function lines(g){return g.map(function(row){return row.join('')})}

function prep(def){
  var map=def.map,bed=new Float64Array(C*R),sand=new Float64Array(C*R);
  var ocean=new Uint8Array(C*R),harbor=new Uint8Array(C*R),village=new Uint8Array(C*R),build=new Uint8Array(C*R),pond=new Uint8Array(C*R);
  var boats=[],crabs=[],homes=[],logs=[],pearl=null,buildN=0;
  var tiles=Object.assign({},TILE,def.tiles||{});
  if(map.length!==R)throw new Error(def.name+' rows '+map.length);
  for(var r=0;r<R;r++){
    if(map[r].length!==C)throw new Error(def.name+' row '+r+' len '+map[r].length);
    for(var c=0;c<C;c++){
      var ch=map[r][c],base=UNDER[ch]||ch,t=tiles[base];
      if(!t)throw new Error(def.name+' bad '+ch);
      var i=r*C+c;
      bed[i]=t[0];sand[i]=t[1];
      if(base==='o')ocean[i]=1;
      if(base==='h')harbor[i]=1;
      if(base==='v')village[i]=1;
      if(base==='~'||ch==='F')pond[i]=1;
      if(base==='b'){build[i]=1;buildN++}
      if(ch==='B')boats.push({c:c,r:r});
      else if(ch==='L')logs.push({c:c,r:r,fish:false});
      else if(ch==='F')logs.push({c:c,r:r,fish:true});
      else if(ch==='C')crabs.push({c:c,r:r});
      else if(ch==='H')homes.push({c:c,r:r});
      else if(ch==='P')pearl={c:c,r:r,buried:false};
      else if(ch==='Q')pearl={c:c,r:r,buried:true};
    }
  }
  if(crabs.length!==homes.length)throw new Error(def.name+' crabs/homes');
  crabs.forEach(function(cr,i){cr.hc=homes[i].c;cr.hr=homes[i].r});
  if(pearl){
    var pi=pearl.r*C+pearl.c,g0=bed[pi]+sand[pi];
    pearl.elev=pearl.buried?g0-0.75:g0+0.4;
  }
  return{
    name:def.name,hint:def.hint,par:def.par,
    base:def.base,Am:def.Am,As:def.As||0,moon:def.moon,sun:def.sun==null?null:def.sun,
    floodLine:def.floodLine==null?8.85:def.floodLine,
    pondLevel:def.pondLevel==null?5.3:def.pondLevel,
    buildH:def.buildH||0,buildN:buildN,
    bed:bed,sand:sand,ocean:ocean,harbor:harbor,village:village,build:build,pond:pond,
    boats:boats,crabs:crabs,logs:logs,pearl:pearl,map:map
  };
}

/* ---------- levels ---------- */
function L1(){
  var g=grid('#');
  stamp(g,0,22,19,25,'o');
  stamp(g,6,5,13,21,',');
  stamp(g,8,6,11,21,':');
  stamp(g,8,6,11,9,'h');
  stamp(g,5,6,7,10,'+');
  stamp(g,12,6,14,10,'+');
  put(g,9,16,'B');
  put(g,6,8,'P');
  return g;
}
function L2(){
  var g=grid('#');
  stamp(g,0,21,19,25,'o');
  stamp(g,6,5,13,20,',');
  stamp(g,8,6,11,20,':');
  stamp(g,5,4,7,7,'+');
  put(g,9,16,'L');
  put(g,10,17,'L');
  put(g,6,5,'P');
  return g;
}
function L3(){
  var g=grid('#');
  stamp(g,0,22,19,25,'o');
  stamp(g,7,4,12,21,',');
  stamp(g,8,5,11,21,':');
  stamp(g,8,8,11,11,'h');
  stamp(g,8,5,11,6,'w'); // shallow trap past the harbor
  stamp(g,5,8,7,12,'+');
  put(g,9,17,'B');
  put(g,6,10,'P');
  return g;
}
function L4(){
  var g=grid('#');
  stamp(g,0,22,19,25,'o');
  stamp(g,6,5,13,21,',');
  stamp(g,8,6,11,21,':');
  stamp(g,8,6,11,8,'h');
  stamp(g,8,12,11,12,'r');
  stamp(g,5,6,7,9,'+');
  put(g,9,18,'B');
  put(g,6,7,'P');
  return g;
}
function L5(){
  var g=grid('#');
  stamp(g,0,22,19,25,'o');
  stamp(g,4,14,15,21,'.');
  stamp(g,7,10,12,21,':');
  stamp(g,7,12,12,15,'h');
  stamp(g,3,8,6,14,'v');
  stamp(g,13,8,16,14,'v');
  stamp(g,8,6,11,8,'+');
  put(g,9,18,'B');
  put(g,10,7,'P');
  return g;
}
function L6(){
  var g=grid('#');
  stamp(g,0,22,19,25,'o');
  stamp(g,6,4,13,21,',');
  stamp(g,8,5,11,21,':');
  stamp(g,8,5,11,8,'h');
  stamp(g,8,12,11,14,'S');
  stamp(g,5,10,7,13,'+');
  put(g,9,18,'B');
  put(g,9,13,'Q');
  return g;
}
function L7(){
  var g=grid('#');
  stamp(g,0,18,19,25,'o');
  stamp(g,7,16,12,17,':');
  stamp(g,8,13,11,15,'~');
  stamp(g,8,16,11,17,'S');
  stamp(g,4,12,7,14,'+');
  put(g,9,15,'F');
  put(g,5,12,'P');
  return g;
}
function L8(){
  var g=grid('#');
  // sea on the west, so the flood runs east toward home
  stamp(g,0,11,1,18,'o');
  stamp(g,2,13,17,15,':');
  stamp(g,2,11,5,12,'+');
  stamp(g,8,16,18,20,'+');
  put(g,3,14,'C');
  put(g,15,18,'H');
  put(g,16,18,'P');
  return g;
}
function L9(){
  var g=grid('#');
  stamp(g,0,22,19,25,'o');
  stamp(g,6,4,13,21,',');
  stamp(g,8,14,11,21,':');
  stamp(g,8,17,11,21,'s');
  stamp(g,8,13,11,13,'#'); // headland the spit grows against
  stamp(g,8,14,11,14,'b');
  stamp(g,5,8,7,12,'v');
  stamp(g,12,8,14,12,'v');
  stamp(g,8,6,11,10,'+');
  put(g,9,7,'P');
  return g;
}
function L10(){
  var g=grid('#');
  stamp(g,0,22,19,25,'o');
  stamp(g,5,6,14,21,'.');
  stamp(g,8,9,11,21,':');
  stamp(g,8,11,11,14,'h');
  stamp(g,3,6,6,13,'v');
  stamp(g,13,6,16,13,'v');
  stamp(g,8,5,11,8,'+');
  put(g,9,16,'B');
  put(g,10,18,'L');
  put(g,10,6,'P');
  return g;
}

var DEFS=[
  {name:'Ride the Flood',hint:'Lift the moon to bring the tide in. The flood current carries the boat up the channel. When the water goes calm, the boat can dock.',
    base:6,Am:2.2,As:0,moon:0,par:16,map:lines(L1())},
  {name:'Ebb Away',hint:'The bay is full and the driftwood is stuck. Lower the moon. The ebb current pulls the water, and the wood, back out to sea.',
    base:6,Am:2.2,As:0,moon:0.5,par:12,map:lines(L2())},
  {name:'Slack Water',hint:'Raise the moon and watch the flood. The boat sails into the harbor, then ties up by itself once the water calms down.',
    base:6,Am:2.2,As:0,moon:0,par:18,map:lines(L3())},
  {name:'Sun and Moon',hint:'A rock reef blocks the channel. Moon and sun both high make a king tide tall enough to lift the boat over it. Then let the water calm so it can dock.',
    base:6,Am:2.2,As:1.4,moon:0,sun:0,par:20,tiles:{r:[7.55,0]},map:lines(L4())},
  {name:'Neap Tide',hint:'A king tide floods the village. Keep the sun and the moon on opposite sides for a small neap tide. That is enough water to dock, and the houses stay dry.',
    base:6,Am:2.2,As:1.4,moon:0,sun:0.5,floodLine:8.7,par:14,map:lines(L5())},
  {name:'Cut the Bar',hint:'A sandbar blocks the harbor. King tides rush over it and wash the sand away. It can take more than one tide. The pearl is hiding in the bar.',
    base:6,Am:2.2,As:1.4,moon:0,sun:0,par:24,map:lines(L6())},
  {name:'Open the Lagoon',hint:'A fish is trapped in the lagoon. Wash the sandbar down with king tides, then lower the moon so the ebb current carries the fish out to sea.',
    base:6,Am:2.2,As:1.4,moon:0,sun:0,pondLevel:4.8,par:22,tiles:{':':[1.4,0],'~':[1.7,0]},map:lines(L7())},
  {name:'Crab Swim',hint:'The crab cannot wade this deep cut. Raise the moon. The flood runs toward home and carries the swimming crab across.',
    base:6,Am:2.2,As:0,moon:0,par:26,map:lines(L8())},
  {name:'Build the Spit',hint:'Fast water picks the sand up. Slow water sets it down. Raise the moon, then rest it low so the sand can settle against the headland. Grow the spit until it shelters the village.',
    base:6,Am:2.2,As:0,moon:0,buildH:5.35,floodLine:12,par:38,map:lines(L9())},
  {name:'Tidekeeper',hint:'Dock the boat on a gentle neap flood, then ebb the driftwood out to sea. The boat stays tied. A king tide would soak the village, so keep the sun and moon apart.',
    base:6,Am:2.2,As:1.4,moon:0,sun:0.5,floodLine:8.7,par:24,map:lines(L10())}
];
return DEFS.map(prep);
})();
var TK_SOLUTIONS=[
[[0.5,0.5,10]],
[[0,0.5,6]],
[[0.5,0.5,10]],
[[0.5,0.5,8],[0,0,4]],
[[0.5,0.25,6]],
[[0.5,0.5,6],[0.5,0.5,4],[0,0,4]],
[[0.5,0.5,6],[0,0,6]],
[[0.5,0.5,10],[0,0.5,6]],
[[0.5,0.5,4],[0,0.5,4],[0.5,0.5,4],[0,0.5,3],[0,0.5,3],[0.5,0.5,4]],
[[0,0,6],[0.5,0.25,8]]
];
if(typeof module!=='undefined')module.exports=TK_LEVELS;
if(typeof module!=='undefined')module.exports.solutions=TK_SOLUTIONS;
