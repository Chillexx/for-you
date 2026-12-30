/* Frostwood landscape painting. Coordinates are logical pixels. */
(() => {
  'use strict';
  const hash=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
  const rect=(c,x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
  function poly(c,pts,col) {
    c.fillStyle=col;
    for(let y=Math.floor(Math.min(...pts.map(p=>p[1])));y<Math.ceil(Math.max(...pts.map(p=>p[1])));y++){
      const xs=[];
      for(let i=0;i<pts.length;i++){
        const [a,b]=pts[i],[d,e]=pts[(i+1)%pts.length];
        if((b<=y&&e>y)||(e<=y&&b>y))xs.push(a+(y-b)*(d-a)/(e-b));
      }
      xs.sort((a,b)=>a-b);
      for(let i=0;i+1<xs.length;i+=2)c.fillRect(Math.ceil(xs[i]),y,Math.max(1,Math.floor(xs[i+1])-Math.ceil(xs[i])+1),1);
    }
  }
  function disk(c,x,y,r,col) {
    for(let j=-r;j<=r;j++){const d=Math.floor(Math.sqrt(r*r-j*j));rect(c,x-d,y+j,2*d+1,1,col);}
  }
  const themes=[
    {sky:'#17243c',haze:'#526d79',far:'#40546c',ridge:'#334959',wood:'#263e49',near:'#20333b',rim:'#698982',light:'#ffcf83',leaf:'#456b62'},
    {sky:'#25203b',haze:'#776176',far:'#554763',ridge:'#443a53',wood:'#343347',near:'#282838',rim:'#857286',light:'#f7b982',leaf:'#57536b'},
    {sky:'#15283c',haze:'#56798b',far:'#405e75',ridge:'#304c62',wood:'#273f52',near:'#1d3341',rim:'#6c9a9d',light:'#91e3ca',leaf:'#426f75'},
    {sky:'#11182d',haze:'#41465f',far:'#30374f',ridge:'#282c46',wood:'#20243a',near:'#191e30',rim:'#67647f',light:'#a9b8ff',leaf:'#444761'},
    {sky:'#28182e',haze:'#875164',far:'#61384e',ridge:'#502e44',wood:'#39283b',near:'#302332',rim:'#9c6773',light:'#ffb477',leaf:'#684051'},
    {sky:'#30182c',haze:'#a95b68',far:'#743c50',ridge:'#5b3048',wood:'#44283e',near:'#332239',rim:'#b36d78',light:'#ffcc8a',leaf:'#713e55'}
  ];
  function blend(a,b,f){
    const x=parseInt(a.slice(1),16),y=parseInt(b.slice(1),16);
    return '#'+[16,8,0].map(s=>Math.round(((x>>s)&255)*(1-f)+((y>>s)&255)*f).toString(16).padStart(2,'0')).join('');
  }
  const starts=[0,25,56,95,137,175];
  function theme(sec,t) {
    const f=Math.min(1,Math.max(0,(t-starts[sec])/2));
    if(!sec||f===1)return themes[sec];
    return Object.fromEntries(Object.entries(themes[sec]).map(([k,v])=>[k,blend(themes[sec-1][k],v,f)]));
  }
  const halos=new Map();
  function starHalo(color) {
    let img=halos.get(color);
    if(img)return img;
    if(halos.size>32)halos.clear();
    img=document.createElement('canvas');img.width=11;img.height=11;
    const q=img.getContext('2d');
    const rgb=[16,8,0].map(n=>(parseInt(color.slice(1),16)>>n)&255).join(',');
    for(let y=0;y<11;y++)for(let x=0;x<11;x++){
      const d=Math.hypot(x-5,y-5)/5;
      const alpha=Math.max(0,1-d)**2*.65;
      if(alpha>0)rect(q,x,y,1,1,'rgba('+rgb+','+alpha+')');
    }
    halos.set(color,img);return img;
  }
  const trees=new Map(), ridgeCache=new Map();
  function tree(c,x,y,h,p,near) {
    const key=[h,p.near,p.wood,p.rim,p.leaf,near].join();
    let img=trees.get(key);
    if(!img){
      if(trees.size>300)trees.clear();
      img=document.createElement('canvas');img.width=Math.ceil(h*.9)+8;img.height=h+5;
      const q=img.getContext('2d'),cx=Math.floor(img.width/2),base=h+2;
      // Trunk and flared roots remain visible below the needles.
      rect(q,cx-2,base-h*.6,4,h*.6,p.near);
      rect(q,cx-1,base-h*.33,2,h*.31,p.leaf);
      poly(q,[[cx-2,base-7],[cx-4,base-3],[cx-8,base-1],[cx-7,base],[cx-2,base-1],
        [cx,base],[cx+3,base-1],[cx+7,base],[cx+6,base-2],[cx+2,base-5]],p.near);
      rect(q,cx-4,base-2,4,1,p.leaf);rect(q,cx+1,base-4,1,3,p.leaf);
      for(let j=0;j<5;j++){
        const yy=base-h+j*h*.16,ww=h*(.075+j*.037);
        poly(q,[[cx,yy],[cx-ww*.45,yy+h*.12],[cx-ww,yy+h*.28],[cx-ww*.48,yy+h*.25],[cx-ww*.63,yy+h*.31],[cx+ww,yy+h*.29],[cx+ww*.56,yy+h*.18]],near?p.wood:p.leaf);
        poly(q,[[cx,yy+1],[cx-ww*.8,yy+h*.24],[cx-ww*.22,yy+h*.17],[cx+1,yy+h*.06]],near?p.leaf:p.rim);
        rect(q,cx-ww*.42,yy+h*.22,Math.max(2,ww*.35),1,p.rim);
      }
      trees.set(key,img);
    }
    c.imageSmoothingEnabled=false;c.drawImage(img,Math.round(x-img.width/2),Math.round(y-h-2));
  }
  function paint(c,w,h,g,cam,t,sec,omen=0) {
    const p=theme(sec,t);
    rect(c,0,0,w,h,p.sky);
    // Narrow, stepped atmospheric bands.
    for(let j=0;j<12;j++){
      const y=g*(.19+j*.066);
      rect(c,0,y,w,g*.07+2,blend(p.sky,p.haze,(j/11)**1.5));
    }
    const mx=((w*.76-cam*.018)%(w+110)+w+110)%(w+110)-35,my=g*.23,r=Math.min(22,Math.round(g*.14));
    disk(c,mx,my,r+3,blend(p.sky,p.light,.19));disk(c,mx,my,r,p.light);
    disk(c,mx+2,my-1,r-3,blend(p.light,p.haze,.28));
    for(let j=0;j<5;j++)rect(c,mx-r+3+hash(j)*r,my-r*.6+j*r*.3,r*.55,1,blend(p.light,p.haze,.47));
    for(let j=0;j<65;j++){
      const x=Math.round(((hash(j+91)*w-cam*.012)%(w+4)+w+4)%(w+4));
      const y=Math.round(hash(j+511)*g*.56);
      if(Math.hypot(x-mx,y-my)<r+6)continue;
      const wave=(Math.sin(t*(.55+hash(j+4)*.65)+j*2.3)+1)*.5;
      const glow=.16+.84*wave*wave*(3-2*wave);
      c.save();
      if(j%6===0){
        c.globalAlpha=glow*.65;
        c.drawImage(starHalo(p.light),x-5,y-5);
        c.globalAlpha=glow;
        rect(c,x-1,y,3,1,p.light);rect(c,x,y-1,1,3,p.light);
      }
      c.globalAlpha=glow;
      rect(c,x,y,1,1,'#fff1cc');
      c.restore();
    }
    // Continuous mountain profiles. Adjacent sections share their valley
    // coordinates, and each summit has its own asymmetric shoulders.
    for(let layer=0;layer<2;layer++){
      const tile=112, shift=cam*(layer?.13:.055);
      const first=Math.floor(shift/tile)-2;
      const valley=k=>g*(layer?.66:.50)+hash(k*13+layer*491+70)*g*.075;
      for(let k=first;k<first+Math.ceil(w/tile)+4;k++){
        const key=[layer,k,g,p.far,p.ridge,p.rim,p.haze,p.light,p.wood].join('|');
        let sprite=ridgeCache.get(key);
        if(!sprite){
          if(ridgeCache.size>240)ridgeCache.clear();
          sprite=document.createElement('canvas');sprite.width=tile+1;sprite.height=Math.ceil(g)+2;
          const c=sprite.getContext('2d');
          const col=layer?p.ridge:p.far;
        const x=0, left=valley(k), right=valley(k+1);
        const peakX=x+30+hash(k*17+layer*37+4)*49;
        const peakY=g*(layer?.44:.29)+hash(k*29+layer*81+2)*g*.12;
        const shoulderX=x+(peakX-x)*(.42+hash(k+9)*.22);
        const shoulderY=left+(peakY-left)*(.28+hash(k+34)*.22);
        const farX=peakX+(x+tile-peakX)*(.42+hash(k+51)*.24);
        const farY=peakY+(right-peakY)*(.48+hash(k+82)*.24);
        poly(c,[[x,g],[x,left],[shoulderX,shoulderY],[peakX,peakY],
          [farX,farY],[x+tile,right],[x+tile,g]],col);
        // Snow catches on the upper left face; broken edges keep it organic.
        const snow=layer?blend(p.rim,p.far,.42):blend(p.haze,p.light,.20);
        poly(c,[[shoulderX,shoulderY],[peakX,peakY],[farX,farY],
          [peakX+5,peakY+7],[peakX+1,peakY+5],[peakX-8,peakY+15],
          [peakX-5,peakY+8],[shoulderX+3,shoulderY+3]],snow);
        const face=layer?blend(p.ridge,p.wood,.35):blend(p.far,p.ridge,.30);
        poly(c,[[peakX+2,peakY+7],[farX,farY],[x+tile,right],
          [x+tile-7,g],[peakX+18,g],[peakX+9,peakY+24]],face);
        const seam=layer?blend(p.ridge,p.rim,.26):blend(p.far,p.haze,.30);
        for(let j=0;j<3;j++){
          const yy=peakY+15+j*8;
          const xx=peakX-7-j*5+hash(k*7+j)*3;
          poly(c,[[xx,yy],[xx+3,yy-3],[xx+1,yy+3],[xx-4,yy+7]],seam);
        }
          ridgeCache.set(key,sprite);
        }
        c.imageSmoothingEnabled=false;
        c.drawImage(sprite,Math.round(k*tile-shift),0);
      }
    }
    // Each forest layer grows from a continuous bank. The same height
    // function places both the bank surface and the base of every tree.
    for(let layer=0;layer<2;layer++){
      const shift=cam*(layer?.53:.34), tile=layer?29:24;
      const floorAt=wx=>{
        if(layer) return g-2-Math.round(2+Math.sin(wx*.045)*2);
        return Math.round(g*.83+Math.sin(wx*.027+1)*g*.035+Math.sin(wx*.061)*2);
      };
      const bank=layer?p.near:p.wood;
      const begin=Math.floor(shift/8)*8-16;
      const pts=[[begin-shift,g+4]];
      for(let wx=begin;wx<shift+w+24;wx+=8)pts.push([wx-shift,floorAt(wx)]);
      pts.push([shift+w+24-shift,g+4]);
      poly(c,pts,bank);
      for(let wx=begin;wx<shift+w+16;wx+=8){
        const x=wx-shift,y=floorAt(wx);
        rect(c,x,y,8,2,layer?blend(p.near,p.leaf,.48):blend(p.wood,p.rim,.28));
        if(hash(wx+layer*81)>.62) {
          rect(c,x+2,y+3,3,1,p.leaf);
          rect(c,x+4,y+5,2,1,p.near);
        }
      }
      const first=Math.floor(shift/tile)-2;
      for(let k=first;k<first+Math.ceil(w/tile)+5;k++){
        const wx=k*tile+hash(k+11)*9, x=wx-shift, y=floorAt(wx);
        const hh=Math.round((layer?32:25)+hash(k*7+layer*89)*(layer?25:18));
        // Contact shadows tie trunks to the bank even when the layers scroll.
        rect(c,x-8,y-1,17,2,p.near);
        tree(c,x,y,hh,p,layer);
        if(layer&&hash(k*31+6)>.77){
          const ly=y-10-hash(k)*8;
          rect(c,x,ly-5,6,1,p.leaf);rect(c,x+5,ly-4,1,4,p.leaf);
          rect(c,x+3,ly,6,7,p.near);rect(c,x+4,ly+1,4,4,p.leaf);
          rect(c,x+5,ly+2,2,3,p.light);
        }
      }
    }

  }
  function groundDetail(c,w,h,g,cam,t,level,sec){
    const p=theme(sec,t);
    const gaps=level.filter(o=>o.type==='gap'||o.type==='bridge');
    const solid=x=>!gaps.some(o=>x>=o.x-o.w/2-3&&x<=o.x+o.w/2+3);
    for(let wx=Math.floor(cam/12)*12;wx<cam+w+12;wx+=12){
      if(!solid(wx))continue;
      const x=wx-cam,n=hash(wx+41);
      // Moss caps, hanging roots, strata and flecks of mineral.
      rect(c,x,g,10,2,p.rim);rect(c,x+2,g+2,6,2,p.leaf);
      if(n>.38){
        rect(c,x+2,g+4,2,5,p.wood);rect(c,x+3,g+8,2,3,p.wood);
        rect(c,x+6,g+13,4,2,p.leaf);
      }
      if(n>.72&&h-g>14){
        poly(c,[[x+1,g+17],[x+5,g+14],[x+8,g+19],[x+5,g+25]],p.ridge);
        rect(c,x+4,g+17,2,3,p.rim);
      }
      if(n<.27){
        const sway=Math.round(Math.sin(t*2+wx)*1);
        poly(c,[[x,g],[x-3+sway,g-6],[x+1,g-3],[x+3+sway,g-8],[x+3,g]],p.leaf);
        rect(c,x+2+sway,g-7,1,2,p.light);
      }
    }
  }
  window.FrostLandscape={paint,groundDetail};
})();


