/* Original, hand-drawn pixel sprites. Each pose is rasterized once. */
(() => {
  const ink='#0b0b10', shade='#34343f', mid='#777782', bone='#c9c9cf', white='#f5f3ed';
  const red='#ef5358', gold='#ffd07b', ice='#a4e5ed';
  const cache=new Map(), whites=new Map();
  const scaleFor=kind=>kind==='lantern'?.62:kind==='wraith'?.54:1;
  const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  function flashLevel(age){
    if(reduced)return .32;
    // A slow, readable white pulse, with a brief hold at either end.
    const v=(1-Math.cos(age*Math.PI*2*1.45))/2;
    return Math.max(0,Math.min(1,(v-.12)/.76));
  }
  function sprite(kind,pose,frame) {
    const key=[kind,pose,frame].join('/');if(cache.has(key)) return cache.get(key);
    const canvas=document.createElement('canvas');canvas.width=80;canvas.height=72;
    const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;
    const dot=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),w,h);};
    function line(x,y,X,Y,col,n=1) {
      x=Math.round(x);y=Math.round(y);X=Math.round(X);Y=Math.round(Y);
      const dx=Math.abs(X-x),dy=-Math.abs(Y-y),sx=x<X?1:-1,sy=y<Y?1:-1;let e=dx+dy;
      for(;;){dot(x,y,n,n,col);if(x===X&&y===Y)break;const q=2*e;if(q>=dy){e+=dy;x+=sx;}if(q<=dx){e+=dx;y+=sy;}}
    }
    function poly(points,col) {
      const ys=points.map(p=>p[1]);
      for(let y=Math.floor(Math.min(...ys));y<=Math.ceil(Math.max(...ys));y++) {
        const xs=[];
        for(let i=0;i<points.length;i++) {
          const [x1,y1]=points[i],[x2,y2]=points[(i+1)%points.length];
          if((y1<=y&&y2>y)||(y2<=y&&y1>y)) xs.push(x1+(y-y1)*(x2-x1)/(y2-y1));
        }
        xs.sort((a,b)=>a-b);for(let i=0;i+1<xs.length;i+=2) dot(Math.ceil(xs[i]),y,Math.max(1,Math.floor(xs[i+1])-Math.ceil(xs[i])+1),1,col);
      }
    }
    const f=frame, wind=pose==='wind'||pose.endsWith('-wind'), hit=pose==='strike';
    const reach=hit?8:wind?-3:0;
    if(kind==='stalker') {
      // A hollow mask above a torn, floating mantle. The hem trails in waves.
      const wave=Math.sin(f*Math.PI/4), y=Math.round(wave*1.5);
      const lean=hit?8:pose==='dash-wind'?-6:wind?-3:0, tail=Math.round(wave*4);
      poly([[30+lean,25+y],[41+lean,23+y],[48+lean,32+y],[45,41+y],
        [40,46+y],[35,54+tail],[30,58+tail],[32,49+y],[24,55-tail],
        [19,54-tail],[25,46+y],[22,39+y],[25,30+y]],white);
      poly([[30+lean,28+y],[41+lean,26+y],[44+lean,33+y],[40,42+y],
        [35,48+y],[29,53+tail],[32,45+y],[24,49-tail],[27,40+y]],shade);
      for(let j=0;j<3;j++){
        const x=29+j*5;
        line(x+lean,31+y,x-3,40+y,mid,2);
        line(x-3,40+y,x-7,47+tail,mid,1);
      }
      // Separate drifting shreds follow the mantle.
      poly([[25,48],[21,54-tail],[15,57-tail],[19,52-tail]],bone);
      poly([[31,51],[28,58+tail],[24,61+tail],[26,55+tail]],mid);
      const handX=53+reach,handY=37+y;
      line(42+lean,31+y,48+reach,40+y,white,4);
      line(44+lean,33+y,48+reach,40+y,mid,2);
      line(48+reach,40+y,handX,handY,white,3);
      for(let j=0;j<3;j++)line(handX,handY+j,handX+4+j,handY-5+j*3,bone,1);
      line(27+lean,31+y,21,39+y,bone,3);
      line(21,39+y,17,42+tail,mid,2);
      poly([[29+lean,18+y],[37+lean,13+y],[47+lean,17+y],[50+lean,25+y],
        [45+lean,32+y],[33+lean,32+y],[27+lean,25+y]],white);
      poly([[31+lean,19+y],[38+lean,16+y],[46+lean,19+y],[47+lean,25+y],
        [42+lean,29+y],[33+lean,27+y]],bone);
      poly([[34+lean,22+y],[46+lean,21+y],[45+lean,26+y],[35+lean,27+y]],ink);
      dot(41+lean,23+y,3,2,red);dot(43+lean,23+y,1,1,gold);
      for(const [x,dir] of [[32,-1],[43,1]]) {
        line(x+lean,18+y,x+lean+dir*5,9+y,white,2);
        line(x+lean+dir*5,9+y,x+lean+dir*7,3+y,bone,2);
        line(x+lean+dir*4,11+y,x+lean+dir*10,8+y,mid,2);
      }
    } else if(kind==='lantern') {
      const y=[0,-2,-3,-2,0,2,3,2][f];
      // The lantern floats freely. A rounded cage rim closes the base.
      poly([[24,22+y],[29,16+y],[41,16+y],[47,24+y],[46,39+y],[40,45+y],[28,45+y],[22,38+y]],white);
      poly([[25,24+y],[30,19+y],[40,19+y],[44,25+y],[43,38+y],[38,42+y],[29,42+y],[25,37+y]],shade);
      poly([[33,23+y],[39,29+y],[39,35+y],[35,39+y],[29,36+y],[28,31+y]],red);
      poly([[34,27+y],[37,33+y],[34,36+y],[31,33+y]],gold);
      for(const x of [27,40]) line(x,22+y,x,39+y,bone,2);
      line(25,27+y,44,27+y,mid);line(25,38+y,43,38+y,white);
      if(pose==='fire-wind'||pose==='ghost-wind'){
        dot(30,25+y,2,2,gold);dot(38,35+y,2,2,gold);
      }
      poly([[26,39+y],[31,43+y],[39,43+y],[43,39+y],[39,45+y],[30,45+y]],bone);
      dot(31,13+y,9,3,bone);line(33,13+y,35,8+y,white,2);
    } else {
      const y=[0,-1,-3,-2,0,2,3,1][f], spread=hit?7:wind?4:0;
      // Folded wings and torn floating hem.
      poly([[30,25+y],[20-spread,28+y],[8-spread,40+y],[19,38+y],[14,48+y],[25,42+y],[28,48+y],[35,35+y]],white);
      poly([[28,29+y],[20-spread,32+y],[12-spread,38+y],[22,35+y],[19,43+y],[27,38+y]],shade);
      poly([[42,24+y],[53+spread,27+y],[63+spread,38+y],[53,35+y],[57,45+y],[46,41+y],[40,34+y]],bone);
      poly([[30,22+y],[39,18+y],[47,25+y],[45,40+y],[49,51+y],[42,48+y],[38,57+y],[34,50+y],[27,55+y],[29,43+y],[25,35+y]],white);
      poly([[31,25+y],[40,22+y],[44,27+y],[42,41+y],[44,47+y],[38,45+y],[34,51+y],[30,45+y],[29,35+y]],shade);
      poly([[31,25+y],[39,22+y],[45,27+y],[42,35+y],[34,37+y],[30,32+y]],bone);
      poly([[32,28+y],[43,27+y],[42,32+y],[35,34+y]],ink);
      dot(35,29+y,2,2,ice);dot(40,28+y,2,2,red);
      line(30,39+y,25-spread,46+y,mid,2);line(44,39+y,51+spread,43+y,white,2);
      for(let j=0;j<3;j++) line(31+j*5,52+y,28+j*5,57+y+(f+j)%3,mid);
    }
    cache.set(key,canvas);return canvas;
  }
  function whiteSprite(kind,pose,frame){
    const key=[kind,pose,frame].join('/');
    if(whites.has(key))return whites.get(key);
    const img=sprite(kind,pose,frame), canvas=document.createElement('canvas');
    canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
    ctx.globalCompositeOperation='source-in';ctx.fillStyle='#ffffff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.globalCompositeOperation='source-over';whites.set(key,canvas);return canvas;
  }
  function draw(c,kind,pose,t,x,y,flip,flash=0,opacity=1){
    const frame=((Math.floor(t*(kind==='stalker'?5:pose==='strike'?12:8))%8)+8)%8;
    const img=sprite(kind,pose,frame), scale=scaleFor(kind);
    c.save();c.translate(Math.round(x),Math.round(y));
    c.scale(flip?-scale:scale,scale);
    const hover=kind==='stalker'?-7+Math.sin(t*2.2)*3:0;
    c.imageSmoothingEnabled=false;c.globalAlpha*=opacity;
    const top=Math.round(-66+hover+(kind==='wraith'?8:0));
    c.drawImage(img,-36,top);
    if(flash>0){
      c.globalAlpha*=Math.min(1,flash);
      c.drawImage(whiteSprite(kind,pose,frame),-36,top);
    }
    c.restore();
  }
  window.FrostMonsters={draw,scaleFor,flashLevel};
})();
