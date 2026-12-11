/* Tidekeeper 2.5D shore (tk-s1).
   The sim stays a height field. This view samples it per pixel, so the
   picture is not a grid of cells: beaches slope, cliffs and sandbars show
   their faces, and the water is a translucent sheet over the sand. */
var TKView=(function(){
var K=TKCore;
var off, img, bufW=0, bufH=0;
var colBottom, colWet;
var A={bed:0,sand:0,extra:0,ground:0,eta:0,u:0,v:0};
var B={bed:0,sand:0,extra:0,ground:0,eta:0,u:0,v:0};

function hash2(ix,iy){
  var n=(ix*374761393+iy*668265263)|0;
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967295;
}
function noise(x,y){
  var x0=Math.floor(x),y0=Math.floor(y),tx=x-x0,ty=y-y0;
  var sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty);
  var a=hash2(x0,y0),b=hash2(x0+1,y0),c=hash2(x0,y0+1),d=hash2(x0+1,y0+1);
  return a+(b-a)*sx+(c-a)*sy+(a-b-c+d)*sx*sy;
}
function ripple(x,y){return (noise(x*0.16,y*0.16)-0.5)*0.36}

function layout(W,H,inset){
  var portrait=H>W*1.12;
  var worldW=K.C*K.DX, worldH=K.R*K.DX;
  var shearK=portrait?0.14:0.30;
  var yK=portrait?1.22:0.60;
  var zK=yK*1.48;
  var zMax=14.8;
  var minX=0, maxX=worldW+worldH*shearK;
  var minY=-zMax*zK, maxY=worldH*yK;
  var bw=maxX-minX, bh=maxY-minY;
  var availW=Math.max(48,W-inset.left-inset.right);
  var availH=Math.max(48,H-inset.top-inset.bot);
  var scale=Math.min(availW/bw, availH/bh);
  var yScale=yK*scale;
  var dpr=inset.dpr||1;
  var steps=Math.round(worldH*yScale*dpr/2.4);
  if(steps<90)steps=90;
  if(steps>180)steps=180;
  return {
    W:W,H:H,dpr:dpr,scale:scale,shear:shearK*scale,yScale:yScale,zScale:zK*scale,
    ox:inset.left+(availW-bw*scale)/2-minX*scale,
    oy:inset.top+(availH-bh*scale)/2-minY*scale,
    worldW:worldW,worldH:worldH,steps:steps,portrait:portrait
  };
}
function project(cam,x,y,z){
  return {x:cam.ox+x*cam.scale+y*cam.shear, y:cam.oy+y*cam.yScale-z*cam.zScale};
}

function ensure(dw,dh){
  if(bufW===dw&&bufH===dh&&img)return;
  bufW=dw;bufH=dh;
  off=document.createElement('canvas');
  off.width=dw;off.height=dh;
  img=off.getContext('2d',{alpha:true,willReadFrequently:true}).createImageData(dw,dh);
  colBottom=new Int32Array(dw);
  colWet=new Uint8Array(dw);
}

function sampleAt(st,x,y,out,worldW,worldH,sea){
  if(x<-0.8||x>worldW+0.8||y<0||y>worldH){
    if(y>worldH*0.58){out.ground=0.85;out.bed=0.85;out.sand=0;out.eta=sea;out.u=0;out.v=0.4;return true}
    return false;
  }
  K.sampleInto(st,Math.max(0,Math.min(worldW-0.01,x)),Math.min(worldH-0.01,y),out);
  return true;
}

function tone(r,g,b,light,haze){
  r*=light;g*=light;b*=light;
  r+=(214-r)*haze;g+=(228-g)*haze;b+=(236-b)*haze;
  return [r<0?0:r>255?255:r, g<0?0:g>255?255:g, b<0?0:b>255?255:b];
}

var R0={n:0},R1={n:0};
function rowAlloc(row,n){
  if(row.n===n)return;
  row.n=n;
  row.g=new Float32Array(n);row.e=new Float32Array(n);
  row.bed=new Float32Array(n);row.sand=new Float32Array(n);
  row.u=new Float32Array(n);row.v=new Float32Array(n);
}
function captureRow(st,y,sea,worldW,worldH,row){
  var n=row.n,dx=worldW/(n-1);
  for(var i=0;i<n;i++){
    var x=i*dx;
    if(!sampleAt(st,x,y,A,worldW,worldH,sea)){row.g[i]=-1;continue}
    row.g[i]=A.ground+(A.bed>12.2?0:ripple(x,y));
    row.e[i]=A.eta;row.bed[i]=A.bed;row.sand[i]=A.sand;row.u[i]=A.u;row.v[i]=A.v;
  }
}
function lerpRow(row,f,out){
  var n=row.n;
  if(!(f>=0&&f<=n-1))return false;
  var i0=f|0,i1=i0+1,t=f-i0;
  if(i1>=n)i1=n-1;
  if(row.g[i0]<0||row.g[i1]<0)return false;
  var it=1-t;
  out.g=row.g[i0]*it+row.g[i1]*t;
  out.e=row.e[i0]*it+row.e[i1]*t;
  out.bed=row.bed[i0]*it+row.bed[i1]*t;
  out.sand=row.sand[i0]*it+row.sand[i1]*t;
  out.u=row.u[i0]*it+row.u[i1]*t;
  out.v=row.v[i0]*it+row.v[i1]*t;
  return true;
}
function raster(data,dw,dh,cam,st,lv,T){
  var worldW=cam.worldW,worldH=cam.worldH,steps=cam.steps,dpr=cam.dpr;
  var ox=cam.ox,oy=cam.oy,scale=cam.scale,shear=cam.shear,yScale=cam.yScale,zScale=cam.zScale;
  var sea=st.L,king=0;
  if(lv.As){var pm=K.pull(st.sm),ps=K.pull(st.ss);if(pm>0.45&&ps>0.45)king=pm*ps}
  var n=48;
  rowAlloc(R0,n);rowAlloc(R1,n);
  colBottom.fill(0);colWet.fill(0);
  var spanLimit=Math.min(dh,Math.round(zScale*dpr*7+24));
  var P={g:0,e:0,bed:0,sand:0,u:0,v:0},Q={g:0,e:0,bed:0,sand:0,u:0,v:0};
  var xScale=worldW/(n-1);
  var stride=dw>900?2:1;
  captureRow(st,0,sea,worldW,worldH,R0);
  for(var s=0;s<steps;s++){
    var y=worldH*(s/steps),yNext=worldH*((s+1)/steps);
    captureRow(st,yNext,sea,worldW,worldH,R1);
    var haze=(1-y/worldH)*0.18;
    for(var sx=0;sx<dw;sx+=stride){
      var css=sx/dpr;
      var x=(css-ox-y*shear)/scale;
      var x2=(css-ox-yNext*shear)/scale;
      if(!lerpRow(R0,x/xScale,P)||!lerpRow(R1,x2/xScale,Q))continue;
      var z=P.g,z2=Q.g;
      var sy=(oy+y*yScale-z*zScale)*dpr;
      var sy2=(oy+yNext*yScale-z2*zScale)*dpr;
      var iTop=sy<sy2?sy:sy2, iBot=(sy<sy2?sy2:sy)+3;
      iTop=iTop|0;iBot=iBot|0;
      if(iBot-iTop<1)iBot=iTop+1;
      if(iBot-iTop>spanLimit)iBot=iTop+spanLimit;
      if(iTop<0)iTop=0;if(iBot>dh)iBot=dh;
      if(iTop>=iBot)continue;
      var drop=z-z2,face=drop>1.6&&(iBot-iTop)>8;
      var bed=P.bed,sand=P.sand,wet=P.e>z+0.08;
      var cr,cg,cb;
      if(sand>0.45){cr=wet?186:228;cg=wet?148:196;cb=wet?96:140}
      else if(bed>11.6){cr=face?98:168;cg=face?90:156;cb=face?82:144}
      else if(bed>8.7){cr=face?70:112;cg=face?108:168;cb=face?58:96}
      else {cr=wet?178:216;cg=wet?146:188;cb=wet?102:136}
      var lift=1;
      cr=cr*lift+(214-cr)*haze;cg=cg*lift+(228-cg)*haze;cb=cb*lift+(236-cb)*haze;
      var rowBytes=dw*4;
      for(var py=iTop;py<iBot;py++){
        var rr=cr,gg=cg,bb=cb;
        if(face&&((py>>3)&1)){rr*=0.84;gg*=0.84;bb*=0.84}
        for(var sk=0;sk<stride&&sx+sk<dw;sk++){
          var o=(py*dw+sx+sk)*4;
          data[o]=rr;data[o+1]=gg;data[o+2]=bb;data[o+3]=255;
        }
      }
      if(iBot>colBottom[sx])colBottom[sx]=iBot;
      if(stride>1&&sx+1<dw&&iBot>colBottom[sx+1])colBottom[sx+1]=iBot;
      var dep=P.e-z;
      if(dep>0.04){
        var syW=(oy+y*yScale-P.e*zScale)*dpr|0;
        var syG=sy|0;
        if(syW<0)syW=0;if(syG>dh)syG=dh;
        if(syG>syW){
          var deep=dep>3.2?1:dep/3.2;
          var wr=120+(18-120)*deep+king*36;
          var wg=210+(70-210)*deep+king*12;
          var wb=204+(140-204)*deep;
          var sp=Math.hypot(P.u,P.v);
          var foamLine=dep<0.16;
          var crest=dep<1.05&&dep>0.08&&sp>2.1;
          for(var wy=syW;wy<syG;wy++){
            for(var sk2=0;sk2<stride&&sx+sk2<dw;sk2++){
              var wi=(wy*dw+sx+sk2)*4;
              if(data[wi+3]<8)continue;
              var band=(wy-syW)/Math.max(1,syG-syW);
              var a=0.26+deep*0.5;
              var fr=wr,fg=wg,fb=wb;
              if(foamLine&&band<0.35){fr=255;fg=255;fb=255;a=0.8}
              else if(crest&&band<0.5){var ca=Math.min(0.55,(sp-2.1)*0.2);fr=255*ca+fr*(1-ca);fg=255*ca+fg*(1-ca);fb=255*ca+fb*(1-ca)}
              var ia=1-a;
              data[wi]=fr*a+data[wi]*ia;
              data[wi+1]=fg*a+data[wi+1]*ia;
              data[wi+2]=fb*a+data[wi+2]*ia;
            }
          }
          if(s>steps*0.62){colWet[sx]=1;if(stride>1&&sx+1<dw)colWet[sx+1]=1}
        }
      }
    }
    var swap=R0;R0=R1;R1=swap;
  }
  for(var sx2=0;sx2<dw;sx2++){
    if(!colWet[sx2])continue;
    var from=colBottom[sx2];
    if(from<0)from=0;
    for(var py2=from;py2<dh;py2++){
      var t2=(py2-from)/Math.max(1,dh-from);
      var i2=(py2*dw+sx2)*4;
      data[i2]=16+(6-16)*t2;data[i2+1]=92+(40-92)*t2;data[i2+2]=160+(110-160)*t2;data[i2+3]=255;
    }
  }
}

function label(ctx,text,x,y,size,fill){
  ctx.font='700 '+Math.round(size)+'px "Trebuchet MS","Avenir Next",system-ui,sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.lineWidth=4;ctx.strokeStyle='rgba(14,24,48,.78)';
  ctx.strokeText(text,x,y);
  ctx.fillStyle=fill||'#fff';
  ctx.fillText(text,x,y);
}

function drawRibbons(ctx,cam,streaks){
  if(!streaks)return;
  ctx.lineCap='round';
  for(var i=0;i<streaks.length;i++){
    var s=streaks[i];
    if(s.sp<0.9||s.dep<0.35)continue;
    var head=project(cam,s.x,s.y,s.z);
    var tail=project(cam,s.x-s.u*1.05,s.y-s.v*1.05,s.z);
    var dx=head.x-tail.x,dy=head.y-tail.y;
    if(dx*dx+dy*dy<220)continue;
    var alpha=Math.min(0.75,(s.sp-0.9)/3.2);
    var w=2.2+Math.min(4.5,s.sp*0.4);
    ctx.strokeStyle='rgba(255,255,255,'+(alpha*0.35)+')';
    ctx.lineWidth=w+3.5;
    ctx.beginPath();ctx.moveTo(tail.x,tail.y);ctx.lineTo(head.x,head.y);ctx.stroke();
    ctx.strokeStyle='rgba(236,252,255,'+alpha+')';
    ctx.lineWidth=w;
    ctx.stroke();
    var ang=Math.atan2(head.y-tail.y,head.x-tail.x);
    ctx.fillStyle='rgba(255,255,255,'+alpha+')';
    ctx.beginPath();
    ctx.moveTo(head.x,head.y);
    ctx.lineTo(head.x-Math.cos(ang-0.45)*8,head.y-Math.sin(ang-0.45)*8);
    ctx.lineTo(head.x-Math.cos(ang+0.45)*8,head.y-Math.sin(ang+0.45)*8);
    ctx.fill();
  }
}

function drawHarbor(ctx,cam,st){
  var minC=99,maxC=-1,edge=99,n=0;
  for(var i=0;i<K.N;i++)if(st.harbor[i]){
    var c=i%K.C,r=(i/K.C)|0;n++;
    if(r<edge)edge=r;
  }
  if(!n)return;
  for(var i2=0;i2<K.N;i2++)if(st.harbor[i2]&&((i2/K.C)|0)<=edge+1){
    var c2=i2%K.C;if(c2<minC)minC=c2;if(c2>maxC)maxC=c2;
  }
  var x0=minC*K.DX+0.4,x1=(maxC+1)*K.DX-0.4;
  var y0=edge*K.DX+0.3,y1=y0+K.DX*1.05;
  var cx=(x0+x1)/2,cy=(y0+y1)/2;
  K.sampleInto(st,cx,cy+(K.DX*1.2),A);
  var z=Math.max(A.ground+0.2,A.eta+0.18);
  var corners=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
  ctx.beginPath();
  for(var k=0;k<4;k++){
    var p=project(cam,corners[k][0],corners[k][1],z);
    if(k===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
  }
  ctx.closePath();
  ctx.fillStyle='#8d5b34';ctx.fill();
  ctx.strokeStyle='#f4e7d2';ctx.lineWidth=2;ctx.stroke();
  [[x0+0.5,y0+0.4],[x1-0.5,y0+0.4],[x0+0.5,y1-0.2],[x1-0.5,y1-0.2]].forEach(function(q){
    var top=project(cam,q[0],q[1],z),bot=project(cam,q[0],q[1],Math.min(z-0.8,A.ground));
    ctx.strokeStyle='#5c3d24';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(top.x,top.y);ctx.lineTo(bot.x,bot.y);ctx.stroke();
  });
  var mid=project(cam,cx,cy,z+0.9);
  label(ctx, edge>12?'Anchorage':'Cove', mid.x, mid.y, Math.max(14,cam.scale*1.05), '#ffe7b0');
}

function drawTower(ctx,cam,x,y,gz){
  var base=project(cam,x,y,gz), top=project(cam,x,y,gz+5.1);
  var w=Math.max(8,cam.scale*0.85);
  ctx.fillStyle='rgba(20,36,64,.28)';
  ctx.beginPath();ctx.ellipse(base.x+3,base.y+4,w*1.5,w*0.55,0,0,7);ctx.fill();
  ctx.fillStyle='#f3efe4';
  ctx.beginPath();
  ctx.moveTo(base.x-w,base.y);ctx.lineTo(base.x+w*0.75,base.y);
  ctx.lineTo(top.x+w*0.42,top.y);ctx.lineTo(top.x-w*0.55,top.y);ctx.closePath();ctx.fill();
  ctx.strokeStyle='#d4534a';ctx.lineWidth=Math.max(2,w*0.28);
  var my=base.y+(top.y-base.y)*0.42;
  ctx.beginPath();ctx.moveTo(base.x-w*0.72,my);ctx.lineTo(base.x+w*0.5,my);ctx.stroke();
  ctx.fillStyle='#ffe08a';
  ctx.beginPath();ctx.arc(top.x,top.y,Math.max(4,w*0.5),0,7);ctx.fill();
  ctx.fillStyle='rgba(255,214,110,.28)';
  ctx.beginPath();ctx.arc(top.x,top.y,w*1.7,0,7);ctx.fill();
}
function drawTree(ctx,cam,x,y,gz){
  var p=project(cam,x,y,gz), t=project(cam,x,y,gz+1.6);
  ctx.strokeStyle='#6b4a2c';ctx.lineWidth=3;
  ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(t.x,t.y);ctx.stroke();
  ctx.fillStyle='#2f8f4e';
  ctx.beginPath();ctx.arc(t.x,t.y-6,Math.max(8,cam.scale*0.7),0,7);ctx.fill();
  ctx.fillStyle='#49a864';
  ctx.beginPath();ctx.arc(t.x-5,t.y-2,Math.max(6,cam.scale*0.5),0,7);ctx.fill();
}
function drawBuoy(ctx,cam,x,y,z,T){
  var p=project(cam,x,y,z);
  var bob=Math.sin(T*2.6+x)*3;
  ctx.fillStyle='rgba(20,40,70,.25)';
  ctx.beginPath();ctx.ellipse(p.x,p.y+6,10,4,0,0,7);ctx.fill();
  ctx.fillStyle='#ff5a4a';
  ctx.beginPath();ctx.arc(p.x,p.y+bob,8,0,Math.PI,true);ctx.fill();
  ctx.fillStyle='#fff';
  ctx.beginPath();ctx.arc(p.x,p.y+bob,8,0,Math.PI);ctx.fill();
  ctx.strokeStyle='#234';ctx.lineWidth=1.5;ctx.stroke();
}
function drawMarks(ctx,cam,st,lv,T){
  var marks=lv.marks||[];
  for(var i=0;i<marks.length;i++){
    var m=marks[i];
    var x=(m.c+0.5)*K.DX,y=(m.r+0.5)*K.DX;
    K.sampleInto(st,x,y,A);
    if(m.kind==='light')drawTower(ctx,cam,x,y,A.ground);
    else if(m.kind==='tree')drawTree(ctx,cam,x,y,A.ground);
    else if(m.kind==='buoy')drawBuoy(ctx,cam,x,y,Math.max(A.ground,A.eta),T);
  }
}
function drawStaff(ctx,cam,st,lv){
  if(!lv.gate)return;
  var best=null,mn=1e9,bi=0;
  var gte=lv.gate;
  for(var r=gte.r0;r<=gte.r1;r++)for(var c=gte.c0;c<=gte.c1;c++){
    var i=r*K.C+c,g=K.ground(st,i);
    if(g<mn){mn=g;best={x:(c+0.5)*K.DX,y:(r+0.5)*K.DX,g:g};bi=i}
  }
  if(!best)return;
  var draft=lv.draft||K.DRAFT, need=best.g+draft, eta=st.eta[bi];
  var topZ=Math.max(need,eta,best.g)+1.5;
  var base=project(cam,best.x,best.y,best.g);
  var top=project(cam,best.x,best.y,topZ);
  var nk=project(cam,best.x,best.y,need);
  var wk=project(cam,best.x,best.y,Math.max(best.g,eta));
  ctx.strokeStyle='#f7f4ee';ctx.lineWidth=3;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(base.x,base.y);ctx.lineTo(top.x,top.y);ctx.stroke();
  ctx.strokeStyle='#e23b3b';ctx.lineWidth=3;
  ctx.beginPath();ctx.moveTo(nk.x-9,nk.y);ctx.lineTo(nk.x+12,nk.y);ctx.stroke();
  var open=eta+0.05>=need;
  ctx.fillStyle=open?'#8dffa8':'#8fd4ff';
  ctx.beginPath();ctx.arc(wk.x+1,wk.y,5.5,0,7);ctx.fill();
  label(ctx, open?'Open':'Bar', nk.x+28, nk.y, Math.max(12,cam.scale*0.95), open?'#d8ffe4':'#ffe1e1');
}
function drawBoat(ctx,cam,b,i,T,st){
  K.sampleInto(st,b.x,b.y,A);
  var z=Math.max(A.ground,A.eta);
  var bob=Math.sin(T*2.3+b.x*0.2)*Math.max(1.5,cam.scale*0.1);
  var p=project(cam,b.x,b.y,z);p.y+=bob;
  var len=Math.max(54,cam.scale*6.6);
  var hx=b.vx,hy=b.vy;
  if(hx*hx+hy*hy<0.05){hx=0;hy=-1}
  var ahead=project(cam,b.x+hx,b.y+hy,z);
  var ang=Math.atan2(ahead.y-(p.y-bob),ahead.x-p.x);
  ctx.save();
  ctx.translate(p.x+2,p.y+len*0.05);
  ctx.scale(1,0.42);
  ctx.fillStyle='rgba(16,36,64,.30)';
  ctx.beginPath();ctx.ellipse(0,0,len*0.46,len*0.46,0,0,7);ctx.fill();
  ctx.restore();
  if(Math.hypot(b.vx,b.vy)>0.3){
    var tail=project(cam,b.x-b.vx*0.7,b.y-b.vy*0.7,z);
    ctx.strokeStyle='rgba(255,255,255,.72)';ctx.lineWidth=2.4;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(p.x,p.y);
    ctx.quadraticCurveTo((p.x+tail.x)/2+8,(p.y+tail.y)/2,tail.x,tail.y);ctx.stroke();
    ctx.beginPath();ctx.moveTo(p.x,p.y);
    ctx.quadraticCurveTo((p.x+tail.x)/2-8,(p.y+tail.y)/2,tail.x+6,tail.y+4);ctx.stroke();
  }
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(ang);
  var w=len*0.3,L=len*0.52;
  ctx.fillStyle=['#e25d4c','#f0a202','#3c7ec8'][i%3];
  ctx.beginPath();
  ctx.moveTo(L,0);
  ctx.quadraticCurveTo(L*0.15,w,-L*0.9,w*0.7);
  ctx.lineTo(-L*0.9,-w*0.7);
  ctx.quadraticCurveTo(L*0.15,-w,L,0);
  ctx.closePath();ctx.fill();
  ctx.lineWidth=2;ctx.strokeStyle='rgba(255,255,255,.9)';ctx.stroke();
  ctx.fillStyle='#f6e6c8';
  ctx.beginPath();ctx.ellipse(-L*0.08,0,L*0.26,w*0.4,0,0,7);ctx.fill();
  ctx.strokeStyle='#5c4632';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(-L*0.05,0);ctx.lineTo(-L*0.05,-len*0.58);ctx.stroke();
  ctx.fillStyle='#fffaf3';
  ctx.beginPath();
  ctx.moveTo(-L*0.02,-len*0.52);ctx.lineTo(L*0.42,-len*0.22);ctx.lineTo(-L*0.02,-len*0.06);
  ctx.closePath();ctx.fill();
  ctx.strokeStyle='rgba(90,70,50,.45)';ctx.stroke();
  if(b.docked){
    ctx.fillStyle='#3ecf88';
    ctx.beginPath();ctx.arc(L*0.15,-w*0.1,5,0,7);ctx.fill();
  }
  ctx.restore();
  if(b.grounded)label(ctx,'Stuck',p.x,p.y-len*0.55,Math.max(13,cam.scale),'#ffd0c8');
}
function drawTufts(ctx,cam,st){
  ctx.strokeStyle='#3f7d3c';ctx.lineWidth=1.6;ctx.lineCap='round';
  for(var n=0;n<26;n++){
    var c=2+(Math.floor(hash2(n,3)*16)), r=3+(Math.floor(hash2(n,9)*16));
    if(c<0||r<0||c>=K.C||r>=K.R)continue;
    var i=r*K.C+c;
    if(st.ocean[i]||st.harbor[i])continue;
    var g=K.ground(st,i);
    if(g<8.4||g>12.4)continue;
    if(st.eta[i]>g+0.15)continue;
    var p=project(cam,(c+0.5)*K.DX,(r+0.5)*K.DX,g);
    ctx.beginPath();
    ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-3,p.y-8);
    ctx.moveTo(p.x,p.y);ctx.lineTo(p.x+3,p.y-9);
    ctx.moveTo(p.x,p.y);ctx.lineTo(p.x,p.y-7);
    ctx.stroke();
  }
}
function drawBits(ctx,parts,floats,cell){
  var i;
  for(i=0;i<parts.length;i++){
    var p=parts[i];
    ctx.globalAlpha=Math.max(0,1-p.t/p.life);
    ctx.fillStyle=p.c;
    ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fill();
  }
  ctx.globalAlpha=1;
  for(i=0;i<floats.length;i++){
    var f=floats[i];
    ctx.globalAlpha=Math.max(0,1-f.t/1.4);
    label(ctx,f.txt,f.x,f.y-f.t*18,Math.max(15,cell));
  }
  ctx.globalAlpha=1;
}

function draw(ctx,cam,st,lv,fx){
  var dpr=cam.dpr,W=cam.W,H=cam.H;
  var dw=Math.round(W*dpr),dh=Math.round(H*dpr);
  ensure(dw,dh);
  img.data.fill(0);
  raster(img.data,dw,dh,cam,st,lv,fx.T||0);
  off.getContext('2d').putImageData(img,0,0);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  var day=lv.As?(0.7+0.3*Math.max(0,Math.sin(Math.PI*(st.ss||0)))):0.86;
  var sky=ctx.createLinearGradient(0,0,0,H);
  sky.addColorStop(0,day>0.55?'#6eb6e4':'#1b2748');
  sky.addColorStop(0.55,day>0.55?'#f3d7b0':'#31466f');
  sky.addColorStop(1,day>0.55?'#8fb8c4':'#1c3348');
  ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
  if(day<0.7&&fx.stars){
    for(var i=0;i<fx.stars.length;i++){
      var s=fx.stars[i],al=(0.35+0.4*Math.sin((fx.T||0)+s.p))*(1-day);
      if(al<0.05)continue;
      ctx.fillStyle='rgba(255,252,230,'+al+')';
      ctx.fillRect(s.x*W,s.y*H*0.45,s.r*2,s.r*2);
    }
  }
  ctx.drawImage(off,0,0,W,H);
  drawRibbons(ctx,cam,fx.streaks);
  drawTufts(ctx,cam,st);
  drawHarbor(ctx,cam,st);
  drawMarks(ctx,cam,st,lv,fx.T||0);
  drawStaff(ctx,cam,st,lv);
  for(var b=0;b<st.boats.length;b++)drawBoat(ctx,cam,st.boats[b],b,fx.T||0,st);
  drawBits(ctx,fx.parts||[],fx.floats||[],Math.max(14,cam.scale*1.2));
}

return {layout:layout,project:project,draw:draw,hash2:hash2};
})();
