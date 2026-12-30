/* Chase scenery and effects. Drawn in the same logical pixels as the landscape. */
(() => {
  'use strict';
  const hash=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
  const rect=(c,x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
  function poly(c,pts,col){
    c.fillStyle=col;
    for(let y=Math.floor(Math.min(...pts.map(p=>p[1])));y<Math.ceil(Math.max(...pts.map(p=>p[1])));y++){
      const xs=[];
      for(let i=0;i<pts.length;i++){
        const [x1,y1]=pts[i],[x2,y2]=pts[(i+1)%pts.length];
        if((y1<=y&&y2>y)||(y2<=y&&y1>y))xs.push(x1+(y-y1)*(x2-x1)/(y2-y1));
      }
      xs.sort((a,b)=>a-b);
      for(let i=0;i+1<xs.length;i+=2)rect(c,Math.ceil(xs[i]),y,Math.max(1,Math.floor(xs[i+1])-Math.ceil(xs[i])+1),1,col);
    }
  }
  function mix(a,b,f){
    const x=parseInt(a.slice(1),16),y=parseInt(b.slice(1),16);
    return '#'+[16,8,0].map(n=>Math.round(((x>>n)&255)*(1-f)+((y>>n)&255)*f).toString(16).padStart(2,'0')).join('');
  }
  const ease=v=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v);};
  function entrance(c,kind,x,y,age,t){
    if(age>=(kind==='lantern'?1.9:1.5)||age<0)return;
    const lantern=kind==='lantern',life=1-age/(lantern?1.9:1.5);
    c.save();c.globalAlpha=Math.min(.75,life*1.2);
    for(let j=0;j<12;j++){
      const u=(age*(lantern?.65:.8)+j/12)%1;
      if(lantern){
        rect(c,x-8-u*24,y-12-u*28+Math.sin(j*2+t*4)*3,
          Math.max(1,3-u*2),2,j%3?'#d99061':'#ffd18b');
      } else {
        const ang=j*2.4+u*3;
        rect(c,x-7-u*23+Math.cos(ang)*5,y-25+Math.sin(ang)*u*12,
          Math.max(1,3-u*2),2,j%2?'#79bbb9':'#d5f5ec');
      }
    }
    c.restore();
  }
  function pursuers(c,d,p,cam,g,t){
    for(const a of d.actors){
      if(!a.joined)continue;
      const attack=d.attacks.find(q=>q.name===a.name&&q.age>0&&!q.cancelled&&q.age<q.duration);
      const rush=a.name==='wraith'?d.rush:null;
      const wind=rush?rush.phase==='wind':!!attack&&attack.age<attack.warn;
      const elapsed=attack?attack.age-attack.warn:0;
      const strike=rush?rush.phase==='dash':!!attack&&!wind&&elapsed<.85;
      const x=a.x-cam,y=g+a.y,age=a.joinTime===undefined?10:p.time-a.joinTime;
      if(rush)for(const q of rush.trail){
        const life=Math.max(0,1-(p.time-q.t)/.12);
        if(life>0)window.FrostMonsters.draw(c,'wraith','strike',t,q.x-cam,g+q.y,q.flip,0,life*.32);
      }
      if(x< -90||x>c.canvas.width+90)continue;
      const quietLanternDash=a.name==='lantern'&&attack?.kind==='lanternDash';
      const pose=quietLanternDash?'rest':wind?(rush?'dash-wind':attack.kind+'-wind'):strike?'strike':'rest';
      const flash=wind&&((a.name==='stalker'&&attack?.kind==='spikes')||
        (a.name==='lantern'&&['fire','lanternDash'].includes(attack?.kind))||
        (a.name==='wraith'&&(rush?wind:attack?.kind==='beam')))
        ?window.FrostMonsters.flashLevel(rush?rush.age:attack.age)*(quietLanternDash?.75:1):0;
      const opacity=(age<.35?Math.max(.08,age/.35):1)*(a.opacity??1);
      window.FrostMonsters.draw(c,a.name,pose,t,x,y,!!a.flip,flash,opacity);
      entrance(c,a.name,x,y,age,t);
      if(a.name==='lantern'&&!quietLanternDash){
        c.save();c.globalAlpha=.28;
        for(let j=0;j<4;j++){
          const u=(t*.32+j/4)%1;
          rect(c,x-6-u*10,y-22-u*13+Math.sin(t*2+j)*2,2,1,j%2?'#ffc481':'#dc956c');
        }
        c.restore();
      }
      if(d.enraged&&a.name==='stalker'){
        c.save();c.globalAlpha=.25;
        for(let j=0;j<3;j++){
          const u=(t*.8+j/3)%1;
          rect(c,x-8-u*14,y-14-j*5,2,1,a.name==='stalker'?'#ef7772':'#9ce2dc');
        }
        c.restore();
      }
    }
  }
  function beam(c,b,cam,g,t){
    const left=Math.max(0,Math.round(b.x-cam-b.w/2));
    const right=Math.min(c.canvas.width,Math.round(b.x-cam+b.w/2));
    const top=Math.max(0,Math.round(g+b.y-b.h));
    const bottom=Math.min(c.canvas.height,Math.round(g+b.y));
    if(right<=left||bottom<=top)return;
    const w=right-left,h=bottom-top;
    rect(c,left,top,w,h,'#79bbb9');
    rect(c,left,top+1,w,Math.max(1,h-2),'#e2fff0');
    c.save();c.globalAlpha=.55;
    for(let j=0;j<5;j++){
      const xx=left+((t*85+j*w/5)%w);
      rect(c,xx,top-2,3,2,'#a5e7dc');rect(c,xx+3,bottom,2,2,'#a5e7dc');
    }
    c.restore();
  }
  function attacks(c,d,p,cam,g,t){
    for(const a of d.attacks){
      if(a.cancelled||a.age<a.warn||['dash','lanternDash'].includes(a.kind))continue;
      for(const b of d.boxes(a,p.time)){
        const x=b.x-cam,y=g+b.y;
        if(a.kind==='beam'){
          beam(c,b,cam,g,t);
          const u=a.age-a.warn-.15;
          if(u>=0&&u<.16){
            c.save();c.globalAlpha=(1-u/.16)*.8;
            rect(c,a.origin-cam-3,g+a.originY-3,6,6,'#e2fff0');
            c.restore();
          }
        } else if(a.kind==='fire'){
          if(x< -25||x>c.canvas.width+25)continue;
          const f=Math.max(0,Math.min(1,(a.age-a.warn)/.78));
          const cy=y-5,dx=a.target-a.origin,dy=a.targetY-6-a.originY-4*Math.PI*Math.cos(f*Math.PI),len=Math.hypot(dx,dy)||1;
          const ux=dx/len,uy=dy/len,tail=Math.min(1,Math.max(0,(a.age-a.warn-.04)*8));
          for(let j=3;j>=1;j--){
            const d0=(j*3+3)*tail;
            if(d0>1)rect(c,x-ux*d0-1,cy-uy*d0-1,Math.max(1,3-j*.5),2,j===1?'#ffd18b':'#a85c70');
          }
          poly(c,[[x-5,cy],[x-3,cy-4],[x+1,cy-5],[x+5,cy-1],[x+3,cy+4],[x-2,cy+5]],'#ef7772');
          rect(c,x-2,cy-2,4,4,'#ffd18b');
        } else if(a.kind==='spikes'){
          poly(c,[[x-5,y],[x-3,y-b.h*.6],[x+1,y-b.h],[x+5,y]],'#b47479');
          poly(c,[[x-2,y-1],[x+1,y-b.h+2],[x+2,y-3]],'#ffc18b');
        }
      }
    }
  }
  function foreground(c,w,h,g,cam,t,d){
    const shift=cam*1.12, tile=43, first=Math.floor(shift/tile)-1;
    for(let k=first;k<first+Math.ceil(w/tile)+3;k++){
      const x=k*tile-shift, yy=h-3-hash(k+7)*7;
      poly(c,[[x-8,h],[x-4,yy],[x,yy-4],[x+2,yy+2],[x+8,yy-1],[x+11,h]],'#192638');
      rect(c,x-2,yy-1,2,2,d.enraged?'#a36c75':'#5c7780');
    }
  }
  window.FrostChaseArt={foreground,pursuers,attacks};
})();
