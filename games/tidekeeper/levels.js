/* Tidekeeper shores. Four handcrafted bays. The sun's weight (As) is
   live on every shore: aligned with the moon it raises a king tide,
   opposed it dampens to a neap. st.pieces stays empty for the building step.
   Heights are ledges: neighbor bed gaps stay above the slump threshold so
   bars and beaches hold their shape, while the view smooths the steps
   into slopes. Gameplay water is the deep channel. */
var TK_LEVELS=(function(){
var C=20,R=26,N=C*R;

function idx(c,r){return r*C+c}
function clamp(v,a,b){return v<a?a:v>b?b:v}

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

function paintShore(M,spec){
  var oceanRow=spec.oceanRow,cliffRow=spec.cliffRow;
  var mouthCh=spec.channel(oceanRow-1);
  for(var r=0;r<R;r++){
    var ch=spec.channel(r);
    for(var c=0;c<C;c++){
      var wave=Math.sin(c*0.79+spec.wave)*0.2+Math.sin(r*0.47+spec.wave*1.7)*0.12;
      var mouth=mouthCh&&c>=mouthCh.c0&&c<=mouthCh.c1;
      var bite=!mouth&&Math.sin(c*0.62+spec.wave)>0.55?1:0;
      if(r>=oceanRow-bite){setCell(M,c,r,1.12,0,'ocean');continue}
      if(r<=cliffRow){setCell(M,c,r,14.1+ (r===0?0.4:0),0);continue}
      if(ch&&c>=ch.c0&&c<=ch.c1&&r>cliffRow&&r<oceanRow){
        setCell(M,c,r,ch.bed,ch.sand||0,ch.harbor&&ch.harbor(c,r)?'harbor':null);
        continue;
      }
      var dc=99;
      if(ch){
        if(c<ch.c0)dc=ch.c0-c;
        else if(c>ch.c1)dc=c-ch.c1;
        else dc=0;
      }
      var bed;
      if(dc<=1)bed=spec.beach+wave;
      else if(dc===2)bed=spec.bluff+wave*0.45;
      else bed=spec.cliff;
      if(c<=1||c>=C-2)bed=Math.max(bed,13.6);
      setCell(M,c,r,bed,0);
    }
  }
  if(spec.stamp)spec.stamp(M);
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
    name:def.name,hint:def.hint,goal:def.goal,par:def.par,
    base:def.base,Am:def.Am,As:def.As||0,
    moon:def.moon,sun:def.sun==null?null:def.sun,
    draft:def.draft||0,boatExit:!!def.boatExit,
    floodLine:def.floodLine==null?20:def.floodLine,
    pondLevel:0,buildH:0,buildN:0,gate:def.gate||null,marks:def.marks||[],
    bed:M.bed,sand:M.sand,ocean:M.ocean,harbor:M.harbor,
    village:M.village,build:M.build,pond:M.pond,
    boats:boats,crabs:[],logs:[],pearl:null
  };
}

function bay(spec){
  var M=emptyMap();
  paintShore(M,spec);
  return finish(spec,M);
}

/* ---------- 1. Ride the Flood ---------- */
function ride(){
  return bay({
    name:'Ride the Flood',
    goal:'Carry the boat into the cove',
    hint:'Lift the moon toward the top of its path. The sun is already high: together they raise a king tide, and the flood carries the boat into the cove. Let the water go calm so it can dock.',
    base:6,Am:2.2,As:1.6,moon:0,sun:0.5,par:18,
    wave:0.4,oceanRow:22,cliffRow:4,beach:7.55,bluff:10.5,cliff:13.7,
    boats:[{c:10,r:17}],
    marks:[{kind:'light',c:5,r:8},{kind:'tree',c:14,r:9}],
    channel:function(r){
      if(r<5||r>21)return null;
      var cove=r<=10;
      return {
        c0:cove?7:8,c1:cove?12:11,bed:2.22,
        harbor:function(c,rr){return rr>=5&&rr<=9&&c>=8&&c<=11}
      };
    }
  });
}

/* ---------- 2. Ebb Away ----------
   The inner cove starts full. An ebb carries the boat south, past a
   headland, into an outer anchorage. The open sea is just beyond it. */
function ebb(){
  return bay({
    name:'Ebb Away',
    goal:'Sail out past the headland',
    hint:'The cove is full and the water is still. Lower the moon and leave the sun off to the side. A high sun holds the water up. The ebb runs out past the headland. Let the water calm so the boat can reach the outer anchorage.',
    base:6,Am:2.2,As:1.55,moon:0.5,sun:0.25,par:44,
    wave:1.3,oceanRow:20,cliffRow:3,beach:7.7,bluff:10.7,cliff:13.8,
    boats:[{c:10,r:6}],
    marks:[{kind:'light',c:6,r:12},{kind:'tree',c:5,r:9}],
    channel:function(r){
      if(r<4||r>19)return null;
      var tight=r>=9&&r<=16;
      return {
        c0:tight?10:8,c1:tight?12:11,bed:2.16,
        harbor:function(c,rr){return rr>=15&&rr<=17&&c>=10&&c<=12}
      };
    },
    stamp:function(M){
      for(var r=8;r<=16;r++)for(var c=3;c<=9;c++){
        var i=idx(c,r);
        if(M.ocean[i]||M.bed[i]<3)continue;
        M.bed[i]=12.55+Math.sin((r-8)*0.45)*0.3;
        M.sand[i]=0.1;
        M.harbor[i]=0;
      }
    }
  });
}

/* ---------- 3. Sun and Moon ---------- */
function king(){
  return bay({
    name:'Sun and Moon',
    goal:'Crest the sandbar on a king tide',
    hint:'A sandbar blocks the cove. Raise the moon and the sun together so a king tide climbs over it. Let the water calm and the boat will dock.',
    base:6,Am:2.2,As:1.4,moon:0,sun:0,par:16,
    wave:0.8,oceanRow:22,cliffRow:4,beach:9.05,bluff:11.3,cliff:13.9,
    boats:[{c:10,r:18}],
    gate:{c0:8,c1:11,r0:12,r1:14,label:'Bar'},
    marks:[{kind:'light',c:5,r:8},{kind:'staff',c:11,r:13}],
    channel:function(r){
      if(r<5||r>21)return null;
      var cove=r<=10;
      return {
        c0:cove?7:8,c1:cove?12:11,bed:2.2,
        harbor:function(c,rr){return rr>=5&&rr<=9&&c>=8&&c<=11}
      };
    },
    stamp:function(M){
      for(var r=11;r<=15;r++)for(var c=7;c<=12;c++){
        var i=idx(c,r);
        var crest=r>=12&&r<=14&&c>=8&&c<=11;
        var lip=(r===11||r===15)&&c>=8&&c<=11;
        if(crest){M.bed[i]=7.55;M.sand[i]=0.42}
        else if(lip){M.bed[i]=5.35;M.sand[i]=0.2}
        M.harbor[i]=0;M.ocean[i]=0;
      }
    }
  });
}

/* ---------- 4. Cut the Bar ---------- */
function cut(){
  return bay({
    name:'Cut the Bar',
    goal:'Erode a channel through the bar',
    hint:'Raise the moon and the sun together and keep them high. The king tide is still too short at first. Watch the current cut the bar down, then the flood carries the boat through.',
    base:6,Am:2.2,As:1.4,moon:0,sun:0,par:18,draft:1.05,
    wave:1.7,oceanRow:22,cliffRow:4,beach:8.9,bluff:11.4,cliff:13.9,
    boats:[{c:10,r:18}],
    gate:{c0:9,c1:10,r0:12,r1:14,label:'Notch'},
    marks:[{kind:'light',c:15,r:9},{kind:'staff',c:10,r:13}],
    channel:function(r){
      if(r<5||r>21)return null;
      var cove=r<=10;
      return {
        c0:cove?8:9,c1:cove?12:10,bed:2.15,
        harbor:function(c,rr){return rr>=5&&rr<=9&&c>=9&&c<=11}
      };
    },
    stamp:function(M){
      for(var r=11;r<=15;r++)for(var c=7;c<=13;c++){
        var i=idx(c,r);
        var saddle=r>=12&&r<=14&&c>=9&&c<=10;
        var lip=(r===11||r===15)&&c>=9&&c<=10;
        var bank=r>=11&&r<=15&&(c===7||c===8||c===11||c===12||c===13);
        if(saddle){M.bed[i]=6.7;M.sand[i]=1.9}
        else if(lip){M.bed[i]=4.65;M.sand[i]=0.15}
        else if(bank){M.bed[i]=10.4;M.sand[i]=0.9}
        M.harbor[i]=0;M.ocean[i]=0;
      }
      for(var rr=5;rr<=10;rr++)for(var cc=8;cc<=11;cc++){
        var h=idx(cc,rr);
        if(M.ocean[h])continue;
        M.bed[h]=2.25;M.sand[h]=0;M.harbor[h]=1;
      }
      for(var cc2=9;cc2<=10;cc2++){
        var lipN=idx(cc2,11);
        if(!M.ocean[lipN])M.harbor[lipN]=1;
      }
    }
  });
}

return [ride(),ebb(),king(),cut()];
})();

var TK_SOLUTIONS=[
  [[0.5,0.5,14]],
  [[0,0.25,36]],
  [[0.5,0.5,14]],
  [[0.5,0.5,20]]
];

if(typeof module!=='undefined'){
  module.exports=TK_LEVELS;
  module.exports.solutions=TK_SOLUTIONS;
}
