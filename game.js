/* The Frostwood Chase. All art and simulation are generated locally. */
(() => {
  "use strict";
  const DURATION=window.FrostSurvival.duration, STEP=1/120, G=410, MAX_HP=200;
  // A fresh route on reload, with identical encounters on each retry.
  const sessionSeed=Math.floor(Math.random()*4294967296);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const distance=t=>82*t+.32*t*t;
  const SECTIONS=[
    [0,"01 / QUIET ASS","SPACE / TAP · JUMP"],
    [25,"02 / COOKED HEALTH","S / ↓ · SLIDE"],
    [56,"03 / BLACK ASS","SHIFT / E · DASH"],
    [95,"04 / HOLLOW BRAIN","WATCH THE FLYING SPECTER"],
    [137,"05 / WEAR YO BRA SIS","DASH TO EVADE"],
    [175,"06 / TORTURE","WATCH THE WARNINGS"]
  ];
  function makeLevel(seed=419) { return window.FrostSurvival.level(seed); }
  const hazardBox=window.FrostSurvival.hazardBox;
  class Physics {
    constructor(seed=sessionSeed){this.seed=seed;this.reset();}
    reset(){
      this.time=0;this.x=0;this.vx=82;this.viewWidth=340;this.viewLeft=-Math.min(86,340*.23);this.y=0;this.vy=0;this.grounded=true;
      this.coyote=.1;this.buffer=0;this.jumpHeld=false;this.jumpAge=0;this.slideHeld=false;this.slide=false;
      this.dash=0;this.dashCooldown=0;this.land=0;this.hurt=0;this.stumble=0;this.invulnerable=0;
      this.health=MAX_HP;this.dead=false;this.won=false;this.hit=null;this.steer=0;this.state='run';
      this.level=makeLevel(this.seed);this.director=new window.FrostSurvival.Director(this.seed);this.events=[];
    }
    damage(kind){
      if(this.invulnerable>0||this.dead||this.dash>0)return false;
      this.health--;this.invulnerable=1.25;this.hurt=.24;this.stumble=.22;this.events.push('damage');
      if(this.health<=0){this.dead=true;this.hit=kind;}
      return true;
    }
    pressJump(){this.buffer=.13;this.jumpHeld=true;}
    releaseJump(){this.jumpHeld=false;}
    pressDash(){
      if(this.dead||this.won||this.dashCooldown>0)return false;
      this.dash=.26;this.dashCooldown=1.6;this.events.push('dash');return true;
    }
    step(dt){
      if(this.dead||this.won)return;
      this.time+=dt;
      for(const k of ['buffer','land','hurt','stumble','invulnerable','dash','dashCooldown'])
        this[k]=Math.max(0,this[k]-dt);
      this.coyote=this.grounded?.1:Math.max(0,this.coyote-dt);
      const speed=82+.64*Math.min(DURATION,this.time);
      const pace=clamp((distance(this.time)-this.x)*.45,-9,9);
      const target=speed+pace+this.steer*12+(this.dash>0?195:0)-(this.hurt>0?30:0);
      const accel=this.dash>0?4000:this.grounded?520:360;
      this.vx+=clamp(target-this.vx,-accel*dt,accel*dt);
      if(this.buffer>0&&this.coyote>0&&!this.slideHeld){
        this.vy=-205;this.grounded=false;this.coyote=0;this.buffer=0;this.jumpAge=0;this.events.push('jump');
      }
      this.slide=this.slideHeld&&this.grounded;this.jumpAge+=dt;
      if(!this.jumpHeld&&this.jumpAge>.16&&this.vy < -65)this.vy=-65;
      const oldY=this.y;
      this.x=Math.min(distance(DURATION),this.x+this.vx*dt);
      this.vy=Math.min(250,this.vy+(this.vy<0&&this.jumpHeld?G:G*1.32)*dt);
      this.y+=this.vy*dt;
      let surface=0,hasGround=true;
      for(const o of this.level){
        if((o.type==='gap'||o.type==='bridge')&&this.x>=o.x-o.w/2&&this.x<=o.x+o.w/2){
          hasGround=false;
          if(o.type==='bridge'&&(o.touched<0||this.time-o.touched<.55)){
            hasGround=true;surface=-3;
            if(this.vy>=0&&this.y>=surface&&o.touched<0)o.touched=this.time;
          }
        }
      }
      if(hasGround&&this.vy>=0&&oldY<=surface+4&&this.y>=surface){
        if(!this.grounded){this.land=.18;this.events.push('land');}
        this.y=surface;this.vy=0;this.grounded=true;
      }else this.grounded=false;
      if(this.y>65){this.dead=true;this.hit='fall';}
      for(const o of this.level){
        if(o.type==='gap'||o.type==='bridge'||o.broken)continue;
        if(Math.abs(o.x-this.x)>65)continue;
        if(window.FrostSurvival.hazardBoxes(o,this.time,this.x).some(b=>window.FrostSurvival.overlaps(this,b))){
          if(this.dash>0&&o.type!=='gate'&&o.type!=='wall'){o.broken=true;this.events.push('break');}
          else if(this.damage(o.type))o.broken=true;
        }
      }
      this.viewLeft=this.x-Math.min(86,this.viewWidth*.23);
      this.director.step(dt,this);
      if(this.x>=distance(DURATION)&&!this.dead&&this.director.rush?.phase==='done'){this.won=true;this.events.push('win');}
      this.state=this.dead||this.hurt>0?'hit':this.won?'victory':this.dash>0?'dodge':
        this.slide?'slide':!this.grounded?(this.vy<0?'jump':'fall'):this.land>0?'land':'run';
    }
  }
  // Pixel primitives use integer scanlines. No smoothed vector edges in the game buffer.
  const INK="#111323";
  function rect(c,x,y,w,h,col) {
    c.fillStyle=col; c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
  }
  function oval(c,x,y,rx,ry,col) {
    c.fillStyle=col;
    for(let j=-ry;j<=ry;j++) {
      const n=Math.floor(rx*Math.sqrt(Math.max(0,1-j*j/(ry*ry))));
      c.fillRect(Math.round(x)-n,Math.round(y)+j,n*2+1,1);
    }
  }
  function poly(c,pts,col) {
    let lo=Math.floor(Math.min(...pts.map(p=>p[1]))), hi=Math.ceil(Math.max(...pts.map(p=>p[1])));
    c.fillStyle=col;
    for(let y=lo;y<=hi;y++) {
      const cuts=[];
      for(let i=0,j=pts.length-1;i<pts.length;j=i++) {
        const a=pts[j],b=pts[i];
        if((a[1]<=y && b[1]>y)||(b[1]<=y && a[1]>y))
          cuts.push(a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]));
      }
      cuts.sort((a,b)=>a-b);
      for(let i=0;i+1<cuts.length;i+=2) c.fillRect(Math.ceil(cuts[i]),y,Math.floor(cuts[i+1])-Math.ceil(cuts[i])+1,1);
    }
  }
  function stroke(c,x0,y0,x1,y1,col,size=1) {
    x0=Math.round(x0); y0=Math.round(y0); x1=Math.round(x1); y1=Math.round(y1);
    const dx=Math.abs(x1-x0),dy=-Math.abs(y1-y0),sx=x0<x1?1:-1,sy=y0<y1?1:-1;
    let err=dx+dy;
    c.fillStyle=col;
    for(;;) {
      c.fillRect(x0-Math.floor(size/2),y0-Math.floor(size/2),size,size);
      if(x0===x1&&y0===y1) break;
      const e=2*err; if(e>=dy){err+=dy;x0+=sx;} if(e<=dx){err+=dx;y0+=sy;}
    }
  }
  function hash(n) { const v=Math.sin(n*127.1+311.7)*43758.5453; return v-Math.floor(v); }
  const rabbit={dark:"#253047",shade:"#718c99",mid:"#c4d9d6",light:"#eff4db",pink:"#e88486",scarf:"#e66363"};
  function bunnyArt(c,x,y,t,state,look,land) {
    const p=rabbit, run=state==="run", slide=state==="slide";
    const air=state==="jump"||state==="fall"||state==="dodge";
    const victory=state==="victory", hit=state==="hit";
    const phase=t*16, swing=run?Math.sin(phase):0;
    let bob=run?Math.round(Math.abs(Math.cos(phase))*2):0;
    if(land>0) bob=-2;
    const baseY=Math.round(y)-bob, bx=Math.round(x);
    const crouch=slide||land>0||hit||state==="stumble", bodyY=baseY-(crouch?7:12);
    // Tail and scarf trail behind the body.
    oval(c,bx-9,bodyY+2,4,4,p.dark); oval(c,bx-10,bodyY+1,3,3,p.light);
    const trail=Math.round(Math.sin(t*11)*2);
    poly(c,[[bx-3,bodyY-5],[bx-13,bodyY-8],[bx-21,bodyY-4+trail],[bx-16,bodyY-3+trail],[bx-19,bodyY],[bx-9,bodyY-3]],p.scarf);
    // Two independent feet with contrasting far-side shading.
    const a=air?-3:Math.round(swing*4), b=air?3:-a;
    oval(c,bx-3+a,baseY-3,4,3,p.dark); oval(c,bx-3+a,baseY-4,3,2,p.shade);
    oval(c,bx+3+b,baseY-2,5,3,p.dark); oval(c,bx+3+b,baseY-3,4,2,p.light);
    oval(c,bx,bodyY,8, crouch?5:8,p.dark);
    oval(c,bx,bodyY-1,7,crouch?4:7,p.mid);
    oval(c,bx+2,bodyY-3,4,4,p.light);
    rect(c,bx-5,bodyY-6,12,3,p.scarf);
    rect(c,bx-4,bodyY-6,3,1,"#ffbd83");
    const hx=bx+(slide?6:3), hy=bodyY-(crouch?5:8);
    const earTilt=hit?5:victory?-3+Math.round(Math.sin(t*12)*2):state==="jump"?-4:state==="fall"?3:run?Math.round(swing*2)-2:-1;
    // Long ears bend at their tips, with a dark far ear.
    poly(c,[[hx-6,hy-3],[hx-9+earTilt,hy-15],[hx-8+earTilt,hy-20],[hx-4+earTilt,hy-20],[hx-1,hy-5]],p.dark);
    poly(c,[[hx-6,hy-5],[hx-7+earTilt,hy-16],[hx-5+earTilt,hy-18],[hx-3,hy-5]],p.shade);
    poly(c,[[hx-1,hy-5],[hx+1+earTilt,hy-19],[hx+5+earTilt,hy-21],[hx+8+earTilt,hy-18],[hx+5,hy-4]],p.dark);
    poly(c,[[hx+1,hy-6],[hx+3+earTilt,hy-18],[hx+5+earTilt,hy-18],[hx+4,hy-6]],p.light);
    stroke(c,hx+3,hy-8,hx+4+earTilt,hy-16,p.pink,2);
    oval(c,hx,hy,8,7,p.dark); oval(c,hx,hy-1,7,6,p.mid);
    oval(c,hx+1,hy-3,5,3,p.light);
    const eye=hx+(look?-4:4);
    rect(c,eye,hy-3,2,hit?1:3,INK); if(!hit) rect(c,eye,hy-3,1,1,"#ffffff");
    rect(c,hx+5,hy+1,2,1,p.pink);
    const arm=run?Math.round(-swing*4):air?-2:0;
    oval(c,bx+4+arm,bodyY+1,3,4,p.shade); oval(c,bx+5+arm,bodyY,2,3,p.light);
    if(victory) {
      stroke(c,bx+5,bodyY-2,bx+12,bodyY-12,p.dark,4);
      oval(c,bx+12,bodyY-13,2,2,p.light);
    }
  }
  const bunnySheet=document.createElement("canvas");
  bunnySheet.width=64; bunnySheet.height=56;
  const bunnyCtx=bunnySheet.getContext("2d");
  function drawBunny(c,x,y,t,state,look,land=0,rotation=0,tint=false) {
    bunnyCtx.clearRect(0,0,64,56);
    bunnyArt(bunnyCtx,31,51,t,state,look,land);
    if(tint) {
      bunnyCtx.globalCompositeOperation="source-atop";
      bunnyCtx.fillStyle="rgba(105,197,220,.6)"; bunnyCtx.fillRect(0,0,64,56);
      bunnyCtx.globalCompositeOperation="source-over";
    }
    const squash=clamp(land/.21,0,1), stretch=state==="jump"?.12:state==="dodge"?.08:0;
    const sx=1+squash*.35-stretch*.45, sy=1-squash*.27+stretch;
    c.save(); c.imageSmoothingEnabled=false;
    if(rotation) {
      c.translate(Math.round(x),Math.round(y-18)); c.rotate(rotation);
      c.drawImage(bunnySheet,Math.round(-31*sx),Math.round(-33*sy),Math.round(64*sx),Math.round(56*sy));
    } else {
      c.drawImage(bunnySheet,Math.round(x-31*sx),Math.round(y-51*sy),Math.round(64*sx),Math.round(56*sy));
    }
    c.restore();
  }
  function endingGate(c,w,h,g,wallX,t) {
    if(wallX>w+180) return;
    const portal=wallX+82;
    rect(c,portal,0,w-portal,h,"#f5f7f0");
    // Stepped, illuminated stonework around the destination.
    for(let i=0;i<7;i++) {
      const x=portal-26+i*4;
      rect(c,x,Math.max(0,g-104-i*3),4,h-Math.max(0,g-104-i*3),["#806279","#a1889b","#c2abb8","#e1d2d7","#eee4df","#f7f5eb","#ffffff"][i]);
    }
    for(let i=0;i<8;i++) {
      const yy=g-94+i*13;
      rect(c,portal-28,yy,10,2,"#73596e");
      rect(c,portal-25,yy+3,4,4,"#dbb8b7");
    }
    for(let i=0;i<14;i++) {
      const yy=hash(i+900)*h, xx=portal-30-hash(i+930)*20;
      rect(c,xx+Math.sin(t*2+i)*2,yy,2,2,"#dfc2c6");
    }
    rect(c,wallX-8,g-2,30,4,"#e5c5bb");
    rect(c,wallX-4,g-5,20,3,"#f5e6d7");
  }
  // The antlered creature is assembled from articulated limbs on its own pixel sheet.
  const PALETTES=[
    ["#101c32","#24384e","#39576a","#253e50","#4c6774","#9db6bd"],
    ["#17152b","#34283f","#514356","#352e48","#655568","#ac9da9"],
    ["#10182b","#243249","#36475d","#263951","#4e687d","#9eb6c4"],
    ["#090d1c","#17172d","#28243d","#202139","#40394e","#817987"],
    ["#210f23","#402038","#643147","#40263d","#784356","#bf8890"],
    ["#281226","#512138","#763049","#49283e","#925363","#d7a4a1"]
  ];
  function palette(sec,t) {
    if(!sec) return PALETTES[0];
    const f=clamp((t-SECTIONS[sec][0])/1.4,0,1);
    if(f===1) return PALETTES[sec];
    return PALETTES[sec].map((col,i)=>{
      const a=parseInt(PALETTES[sec-1][i].slice(1),16),b=parseInt(col.slice(1),16);
      const mix=(s)=>Math.round(((a>>s)&255)*(1-f)+((b>>s)&255)*f);
      return "rgb("+mix(16)+","+mix(8)+","+mix(0)+")";
    });
  }
  function section(t) {
    let n=0; for(let i=1;i<SECTIONS.length;i++) if(t>=SECTIONS[i][0]) n=i;
    return n;
  }
  function scenery(c,w,h,g,cam,t,sec,omen=0) {
    window.FrostLandscape.paint(c,w,h,g,cam,t,sec,omen);
  }
  function groundArt(c,w,h,g,cam,t,level,sec) {
    const p=palette(sec,t);
    const gaps=level.filter(o=>o.type==="gap"||o.type==="bridge");
    const cuts=[-10000,...gaps.flatMap(o=>[o.x-o.w/2,o.x+o.w/2]),100000];
    for(let i=0;i<cuts.length;i+=2) {
      const l=Math.max(0,Math.floor(cuts[i]-cam)),r=Math.min(w,Math.ceil(cuts[i+1]-cam));
      if(r<=l) continue;
      rect(c,l,g,r-l,h-g,"#192333"); rect(c,l,g,r-l,4,p[5]); rect(c,l,g+4,r-l,4,p[3]);
      rect(c,l,g+13,r-l,3,p[4]); rect(c,l,g+30,r-l,2,p[3]);
      for(let world=Math.ceil((l+cam)/5)*5;world<r+cam;world+=5) {
        const x=world-cam, n=hash(world);
        if(n>.55) rect(c,x,g+7+Math.floor(n*20),2,2,n>.8?p[4]:p[3]);
        if((world/5)%4===0) {
          const bend=Math.round(Math.sin(t*3+world)*2);
          stroke(c,x,g-1,x-2+bend,g-5,"#667f83",1);
          stroke(c,x,g-1,x+3+bend,g-4,"#81969a",1);
        }
        if((world/5)%7===0 && h-g>20) {
          stroke(c,x,g+12,x+4,g+20,"#354054",2);
          stroke(c,x+4,g+20,x+2,g+26,"#354054",1);
        }
        if((world/5)%11===0 && h-g>35) {
          poly(c,[[x-4,g+31],[x+2,g+29],[x+5,g+39],[x+1,g+45]],"#30374a");
        }
      }
    }
    for(const o of gaps) {
      const x=o.x-cam-o.w/2;
      if(x>w||x+o.w<0) continue;
      rect(c,x,g+2,2,14,p[4]); rect(c,x+o.w-2,g+2,2,14,p[4]);
      if(o.type==="bridge" && (o.touched<0 || t-o.touched<.65)) {
        rect(c,x,g-3,o.w,4,p[5]); rect(c,x,g+1,o.w,4,p[3]);
        for(let j=8;j<o.w;j+=13) stroke(c,x+j,g-3,x+j-3,g+2,"#182338",1);
      }
    }
  }
  function obstacleArt(c,o,cam,g,t,px) {
    const x=Math.round(o.x-cam);
    if(x < -80 || x>c.canvas.width+80 || o.broken) return;
    const box=hazardBox(o,t,px), xx=Math.round(box.x-cam);
    if(o.type==="gap"||o.type==="bridge") return;
    if(o.type==="sequence") {
      for(const b of window.FrostSurvival.hazardBoxes(o,t,px)) {
        const bx=b.x-cam;poly(c,[[bx-5,g],[bx,g-b.h],[bx+5,g]],"#b0c8c7");
        stroke(c,bx,g-b.h+2,bx-2,g-2,"#708e99",1);
      }
    } else if(o.type==="spike"||o.type==="moving") {
      const hh=Math.round(box.h);
      poly(c,[[xx-8,g],[xx-5,g-hh+4],[xx,g-hh],[xx+4,g-hh+6],[xx+8,g]],"#29253b");
      poly(c,[[xx-5,g-1],[xx,g-hh],[xx+3,g-hh+7],[xx+5,g-1]],"#9aaab5");
      stroke(c,xx-3,g-3,xx,g-hh+3,"#d0d9d2",1);
      
    } else if(o.type==="orb") {
      oval(c,xx,g-8,8,8,"#20172b"); oval(c,xx-1,g-9,6,6,"#75516a");
      const a=t*7;
      stroke(c,xx-1,g-9,xx+Math.cos(a)*5,g-9+Math.sin(a)*5,"#d6908d",2);
      rect(c,xx-4,g-13,2,2,"#e5b9a4");
    } else if(o.type==="gate"||o.type==="wall") {
      rect(c,xx-10,g-32,3,32,"#30243c"); rect(c,xx+7,g-32,3,32,"#30243c");
      rect(c,xx-10,g-31,20,20,"#3a263d"); rect(c,xx-8,g-28,16,14,"#815466");
      for(let j=-7;j<8;j+=5) stroke(c,xx+j,g-15,xx+j+3,g-26,"#d28b80",2);
      rect(c,xx-9,g-11,18,2,"#f1b182");
    } else if(o.type==="drop") {
      const yy=Math.round(g+box.y);
      rect(c,x-7,yy-13,14,13,"#32243b"); rect(c,x-5,yy-11,10,9,"#8c6470");
      stroke(c,x-4,yy-9,x+3,yy-3,"#d49b8a",2);
      if(box.y<0) { rect(c,x-1,g-2,2,2,"#ff9a79"); rect(c,x-7,g-1,14,1,"#d64b5c"); }
    } else if(o.type==="shadow") {
      rect(c,x-13,g-2,26,3,box.active?"#db4b5c":"#6e394c");
      for(let j=-10;j<=10;j+=5) poly(c,[[x+j-2,g],[x+j,g-6],[x+j+2,g]],"#71283e");
    }
  }
  function collapseArt(c,w,g,cam,px,t,sec) {
    if(sec<2) return;
    // Ice breaks behind the runner. Each fragment follows its own short ballistic arc.
    const begin=Math.floor((px-100)/14),end=Math.floor((px-12)/14);
    for(let k=begin;k<=end;k++) {
      const wx=k*14, age=(px-wx-12)/(82+.64*t);
      const x=wx-cam;
      if(x<-20||x>w+20||age<0) continue;
      const fall=age*age*65;
      rect(c,x,g+Math.min(3,fall),12,3,"#333047");
      stroke(c,x+2,g-1,x+6,g+3,"#252038",1);
      if(fall>2) {
        rect(c,x+Math.round(Math.sin(k)*age*5),g+fall+5,4,3,"#917082");
        rect(c,x+8,g+fall*1.4+9,3,2,"#c59491");
      }
    }
  }
  const ui=document.getElementById("game-ui"), ready=document.getElementById("game-ready");
  const startBtn=document.getElementById("game-start"), skip=document.getElementById("game-skip");
  const slideBtn=document.getElementById("game-slide"), dashBtn=document.getElementById("game-dash");
  const retry=document.getElementById("retry-screen"), retryBtn=document.getElementById("retry-btn");
  const top=document.getElementById("game-section"), fill=document.getElementById("game-progress-fill");
  const cue=document.getElementById("game-cue"), title=document.getElementById("game-ready-title");
  const buffer=document.createElement("canvas"), ctx=buffer.getContext("2d",{alpha:false});
  buffer.width=0;
  let mode="off",target=null,callback=null,clock=0,last=0,acc=0,physics=null;
  let camera=0,shake=0,deathTime=0,winTime=0,sectionId=-1,cueUntil=0;
  let viewW=360,viewH=216,particles=[],jumpPointer=null,jumpKey=false;
  let revealCue=0,nextStep=0,previousPose="",renderDt=0,trail=[],trailNext=0;
  const sound=(name,pan=0)=>window.FrostSound?.play(name,pan);
  const soundScene=name=>window.FrostSound?.setScene(name);
  const keys=new Set(),heldCodes=new Set();
  const pauseScreen=document.getElementById("pause-screen");
  const pauseBtn=document.getElementById("game-pause");
  const resumeBtn=document.getElementById("resume-btn");
  let slidePointer=null;
  function clearControls() {
    keys.clear();heldCodes.clear();jumpKey=false;jumpPointer=null;slidePointer=null;
    if(physics){physics.releaseJump();physics.slideHeld=false;}
  }
  function pauseChase() {
    if(mode!=="playing")return;
    mode="paused";clearControls();acc=0;last=0;
    pauseScreen.hidden=false;ui.inert=true;resumeBtn.focus();
  }
  function resumeChase() {
    if(mode!=="paused")return;
    clearControls();mode="playing";acc=0;last=0;
    pauseScreen.hidden=true;ui.inert=false;pauseBtn.focus();
  }
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pauseChase();});
  pauseBtn.addEventListener("click",pauseChase);
  resumeBtn.addEventListener("click",resumeChase);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)pauseChase();});
  function dimensions() {
    const w=Math.max(1,window.innerWidth),h=Math.max(1,window.innerHeight);
    const scale=Math.max(Math.min(w/300,h/200),w/560,h/700);
    const nw=Math.max(160,Math.round(w/scale)),nh=Math.max(160,Math.round(h/scale));
    if(nw!==viewW||nh!==viewH||!buffer.width) {
      viewW=nw; viewH=nh; buffer.width=nw; buffer.height=nh; ctx.imageSmoothingEnabled=false;
    }
  }
  function showUI(kind) {
    ui.className="game-visible "+kind;
    ready.hidden=kind!=="ready";
    skip.hidden=kind!=="reveal";
    document.getElementById("game-top").hidden=kind!=="playing";
    document.getElementById("game-controls").hidden=kind!=="playing";
    cue.hidden=true;
    for(const id of ["game-status"])
      document.getElementById(id).hidden=kind!=="playing";
  }
  function reveal(canvas,onReady) {
    target=canvas; callback=onReady; mode="reveal"; clock=0; last=0; shake=0;
    particles=[]; revealCue=0; soundScene("reveal"); sound("sweep"); showUI("reveal");
  }
  function revealDone() {
    if(mode!=="reveal") return;
    mode="ready"; clock=0; last=0; showUI("ready");
    title.textContent="THE FROSTWOOD CHASE";
    if(callback) { const fn=callback; callback=null; fn(); }
  }
  function start(canvas,onWin) {
    target=canvas; callback=onWin; mode="ready"; clock=0; last=0; camera=0;
    physics=new Physics(); soundScene("game"); showUI("ready");
  }
  function reset() {
    const retrying=mode==="over";
    physics=new Physics(); mode="playing"; clock=0; last=0; acc=0; camera=0;
    shake=0; deathTime=0; winTime=0; sectionId=-1; cueUntil=0; particles=[];
    clearControls(); nextStep=0; previousPose=""; trail=[]; trailNext=0;
    soundScene("game"); sound(retrying?"retry":"confirm");
    retry.classList.remove("visible"); retry.inert=true; showUI("playing");
    fill.style.width="0%"; updateSection();
  }
  function updateSection() {
    const s=section(physics.time);
    if(s!==sectionId) {
      sectionId=s; top.textContent=SECTIONS[s][1]; cue.textContent=SECTIONS[s][2]; cueUntil=clock+3.2;
    }
  }
  function emit(x,y,count,col,power=20) {
    for(let i=0;i<count;i++) {
      if(particles.length>=110) particles.shift();
      const a=hash(clock*200+i*7)*Math.PI*2, v=power*(.45+hash(i*23+clock)*.55);
      particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-8,life:.35+hash(i+clock)*.4,col});
    }
  }
  function updateParticles(dt) {
    for(let i=particles.length-1;i>=0;i--) {
      const p=particles[i]; p.life-=dt;
      if(p.life<=0) { particles.splice(i,1); continue; }
      p.x+=p.vx*dt; p.y+=p.vy*dt; p.vy+=45*dt;
    }
  }
  function snowArt(c,w,h,t,cam,omen=0) {
    for(let i=0;i<65;i++) {
      const speed=4+hash(i+7)*12;
      let x=hash(i+33)*w-cam*.1+t*(omen>0.2?speed:-speed)*.3;
      let y=hash(i+73)*h+t*speed*(1-omen*1.8);
      x=((x%w)+w)%w; y=((y%h)+h)%h;
      rect(c,x,y,i%7===0?2:1,i%7===0?2:1,omen>.5&&i%9===0?"#e1616b":"#a3b5bf");
    }
  }
  // A silent specter drifts out of the mist, notices the runner, then surges.
  function revealScene() {
    const t=clock,g=Math.round(viewH*.68),w=viewW;
    const ease=v=>{v=clamp(v,0,1);return v*v*(3-2*v);};
    const enter=ease((t-.9)/3.5), notice=ease((t-4.4)/1.4);
    const surge=ease((t-6.3)/1.7), close=ease((t-8.55)/.9);
    const cues=[[.65,"sweep"],[1.6,"creature"],[4.7,"charge"],[6.3,"sweep"],[7.8,"impact"]];
    while(revealCue<cues.length&&t>=cues[revealCue][0])sound(cues[revealCue++][1]);
    scenery(ctx,w,viewH,g,0,t,0);
    groundArt(ctx,w,viewH,g,0,t,[],0);
    window.FrostLandscape.groundDetail(ctx,w,viewH,g,0,t,[],0);
    const scale=Math.min(1.75,(g-12)/76,w/145);
    const x=-55*scale+(w*.40+55*scale)*enter+surge*w*.66;
    const y=g-7*scale-Math.sin(t*2.2)*3*scale-notice*3*scale;
    const opacity=ease((t-.8)/1.5);
    // Low, translucent mist passes behind the apparition.
    ctx.save();
    for(let j=0;j<18;j++){
      const xx=((hash(j+50)*w+t*(2+hash(j)*5))%(w+30))-15;
      const yy=g-4-hash(j+81)*13;
      ctx.globalAlpha=(.08+.07*Math.sin(t*1.3+j))*opacity;
      rect(ctx,xx,yy,8+hash(j+19)*18,2,"#a5b7c5");
    }
    ctx.restore();
    // The shadow stays on the ground while the cloak floats above it.
    if(enter>0){
      ctx.save();ctx.globalAlpha=opacity*.3*(1-surge*.5);
      oval(ctx,x,g+1,Math.round(15*scale),2,"#18172b");ctx.restore();
    }
    if(opacity>0){
      ctx.save();ctx.globalAlpha=opacity;
      ctx.translate(Math.round(x),Math.round(y));
      ctx.scale(scale,scale);
      window.FrostMonsters.draw(ctx,"stalker",surge>0?"strike":notice>.3?"wind":"rest",t,0,0,false);
      ctx.restore();
      // Trailing wisps follow the floating mantle.
      for(let j=0;j<13;j++){
        const u=(t*.45+hash(j+40))%1;
        ctx.save();ctx.globalAlpha=opacity*(1-u)*.5;
        rect(ctx,x-scale*(12+u*25),y-scale*(14+hash(j+72)*22)+Math.sin(t*2+j)*2,
          Math.max(1,4*(1-u)),2,j%3?"#a7b5c2":"#dc9895");
        ctx.restore();
      }
      if(notice>0&&surge<.9){
        ctx.save();ctx.globalAlpha=notice*(1-surge);
        const eyeX=x+scale*(5+(notice>.3?-4:0));
        const eyeY=y+scale*(-43-7+Math.sin(t*2.2));
        rect(ctx,eyeX-1,eyeY-1,4,3,"#ef7772");
        rect(ctx,eyeX,eyeY,2,1,"#ffe1a6");
        ctx.restore();
      }
    }
    const flee=ease((t-6.3)/1.7);
    drawBunny(ctx,w*(.76+flee*.4),g,t,
      flee>0?"run":"idle",flee===0&&notice>.3);
    snowArt(ctx,w,viewH,t,0,.2);
    if(close>0){
      ctx.save();ctx.globalAlpha=close;
      rect(ctx,0,0,w,viewH,"#171524");ctx.restore();
    }
    if(t>=9.5)revealDone();
  }
  function playScene() {
    const p=physics,sec=section(p.time),g=Math.round(viewH*.68);
    const anchor=Math.min(86,viewW*.23);
    const desired=p.x-anchor;
    camera=desired;
    const cam=Math.round(camera);
    scenery(ctx,viewW,viewH,g,cam,p.time,sec);
    groundArt(ctx,viewW,viewH,g,cam,p.time,p.level,sec);
    window.FrostLandscape.groundDetail(ctx,viewW,viewH,g,cam,p.time,p.level,sec);
    collapseArt(ctx,viewW,g,cam,p.x,p.time,sec);
    for(const o of p.level) obstacleArt(ctx,o,cam,g,p.time,p.x);
    window.FrostChaseArt.attacks(ctx,p.director,p,cam,g,clock);
    window.FrostChaseArt.pursuers(ctx,p.director,p,cam,g,clock);
    for(const q of particles) rect(ctx,q.x-cam,g+q.y,2,2,q.col);
    const bx=Math.round(p.x-cam),by=g+p.y;
    const wallX=distance(DURATION)-cam;
    const light=clamp((300-(distance(DURATION)-p.x))/300,0,1)*.38;
    if(light>0) rect(ctx,0,0,viewW,viewH,"rgba(235,243,238,"+light+")");
    endingGate(ctx,viewW,viewH,g,wallX,clock);
    let pose=mode==="dying"?"hit":mode==="winning"?"victory":p.state;
    if(mode==="ready") pose="idle";
    if(mode==="dying") {
      // The bunny tumbles into a low stunned pose while the creature closes in.
      drawBunny(ctx,bx+Math.round(deathTime*10),g-3,clock,deathTime<.24?"hit":"slide",true,0,deathTime<.5?deathTime*5:0);
    } else if(mode==="winning") {
      // A semicircular launch carries the bunny from the threshold into the light.
      const u=clamp(winTime/1.65,0,1),a=Math.PI*u,r=41;
      const vx=bx+r*(1-Math.cos(a)),vy=g-r*Math.sin(a);
      drawBunny(ctx,vx,vy,clock,"victory",false,0,Math.PI*2*u);
    } else {
      for(const ghost of trail) {
        ctx.save();ctx.globalAlpha=.24*Math.max(0,1-(p.time-ghost.t)/.23);
        drawBunny(ctx,ghost.x-cam,g+ghost.y,ghost.t,ghost.pose,false,0,0,true);
        ctx.restore();
      }
      ctx.save();
      if(p.invulnerable>0) ctx.globalAlpha=.55+.4*Math.abs(Math.sin(clock*24));
      drawBunny(ctx,bx,by,clock,pose,p.director.attacks.length>0||sec>3&&Math.sin(clock*2)>.97,p.land);
      ctx.restore();
    }
    window.FrostChaseArt.foreground(ctx,viewW,viewH,g,cam,p.time,p.director);
    snowArt(ctx,viewW,viewH,clock,cam,sec>3?.35:0);
    if(mode==="dying" && deathTime>.75) rect(ctx,0,0,viewW,viewH,"rgba(7,4,13,"+clamp((deathTime-.75)/.5,0,1)+")");
    if(mode==="winning" && winTime>1.55) {
      const f=clamp((winTime-1.55)/1.05,0,1);
      rect(ctx,0,0,viewW,viewH,"rgba(245,247,240,"+f+")");
    }
  }
  function frame(now) {
    if(mode==="off"||!target) return;
    dimensions();
    const dt=mode==="paused"?0:last?clamp((now-last)/1000,0,.1):0; last=now; clock+=dt;
    renderDt=dt; shake=Math.max(0,shake-dt*18);
    if(mode==="reveal") revealScene();
    else {
      if(mode==="playing") {
        acc+=dt;
        while(acc>=STEP && mode==="playing") {
          physics.slideHeld=keys.has("slide")||keys.has("touch-slide");
          
          physics.steer=(keys.has("right")?1:0)-(keys.has("left")?1:0);
          physics.viewWidth=viewW;physics.step(STEP); acc-=STEP;
          for(const ev of physics.director.drain()) {
            if(ev==='join'){shake=Math.max(shake,1.5);sound('charge');}
            else if(ev==='warning')sound('charge');
            else if(ev==='attack')sound('sweep');
            else if(ev==='evade'){sound('confirm');emit(physics.x,physics.y-10,8,'#9ce2dc',20);}
          }
          if(physics.dash>0 && physics.time>=trailNext) {
            trail.push({x:physics.x,y:physics.y,t:physics.time,pose:physics.state}); trailNext=physics.time+.045;
          }
          trail=trail.filter(q=>physics.time-q.t<.23);
          for(const ev of physics.events) {
            if(ev==="jump") { emit(physics.x,0,8,"#a6bdc5",20); sound("jump"); }
            if(ev==="land") { emit(physics.x,0,14,"#c7d5d0",30); shake=2; sound("land"); }
            if(ev==="damage") {shake=5;sound("impact");}
            if(ev==="dash"||ev==="break") { emit(physics.x,physics.y-8,10,"#df6873",28); shake=2; sound(ev); }
          }
          physics.events.length=0;
          if(physics.dead) { mode="dying"; deathTime=0; shake=5; sound("death"); emit(physics.x,physics.y-9,18,"#df6873",40); }
          else if(physics.won) { mode="winning"; winTime=0; shake=4; sound("win"); soundScene("final"); emit(physics.x,0,32,"#f5bd89",50); }
        }
        document.getElementById("game-health").textContent=physics.health+" / "+MAX_HP;
        document.getElementById("game-status").style.setProperty("--hp",physics.health/MAX_HP*100+"%");
        if(physics.dash>0) shake=Math.max(shake,1.1);
        updateSection();
        updateDashUI();
        document.getElementById("enemy-name").textContent=physics.director.enraged?"Holy Fk":"";
        fill.style.width=clamp(physics.x/distance(DURATION)*100,0,100)+"%";
        cue.hidden=true;
        if(physics.state==="slide" && previousPose!=="slide") sound("slide");
        previousPose=physics.state;
        if(physics.grounded && !physics.slide && physics.time>=nextStep) {
          sound("step"); nextStep=physics.time+(physics.dash>0?.13:.23);
        }
        if(physics.grounded && physics.state==="run" && hash(clock*61)>.82)
          emit(physics.x-7,0,1,"#8196a5",10);
      } else if(mode==="dying") {
        deathTime+=dt;
        if(deathTime>1.35) {
          mode="over"; retry.classList.add("visible"); retry.inert=false; ui.className="";
          retryBtn.focus();
        }
      } else if(mode==="winning") {
        winTime+=dt;
        if(winTime>2.65) {
          mode="off"; ui.className=""; target=null;
          const fn=callback; callback=null; if(fn) fn();
          return;
        }
      }
      updateParticles(dt);
      playScene();
    }
    const out=target.getContext("2d");
    out.save(); out.setTransform(1,0,0,1,0,0); out.imageSmoothingEnabled=false;
    out.fillStyle="#101021"; out.fillRect(0,0,target.width,target.height);
    const ox=shake>0?Math.round(Math.sin(clock*91)*shake*target.width/viewW):0;
    const oy=shake>0?Math.round(Math.cos(clock*73)*shake*target.height/viewH):0;
    const zoom=mode==="dying"?1.035:mode==="winning"?1.06:1;
    if(zoom>1) {
      const sw=viewW/zoom,sh=viewH/zoom;
      out.drawImage(buffer,(viewW-sw)/2,(viewH-sh)/2,sw,sh,ox,oy,target.width,target.height);
    } else out.drawImage(buffer,ox,oy,target.width,target.height);
    out.restore();
  }
  skip.addEventListener("click",revealDone);
  startBtn.addEventListener("click",()=>{ if(mode==="ready") reset(); });
  retryBtn.addEventListener("click",()=>{ if(mode==="over") reset(); });
  function dash() {
    if(mode==='playing'&&physics.pressDash()) {
      sound('dash');emit(physics.x,physics.y-10,12,'#9ce2dc',28);
      trail.push({x:physics.x,y:physics.y,t:physics.time,pose:'dodge'});
    }
  }
  function updateDashUI() {
    const left=physics.dashCooldown;
    dashBtn.style.setProperty('--charge',(1-left/1.6)*100+'%');
    dashBtn.setAttribute('aria-disabled',String(left>0));
    dashBtn.textContent=left>0?'DASH '+left.toFixed(1)+'s':'DASH READY';
  }
  function jump() { if(mode==="playing") physics.pressJump(); }
  function release() { if(mode==="playing" && !jumpKey && jumpPointer===null) physics.releaseJump(); }
  window.addEventListener("keydown",e=>{
    if(e.code==="Escape"&&!e.repeat&&(mode==="playing"||mode==="paused")){
      e.preventDefault();if(mode==="playing")pauseChase();else resumeChase();return;
    }
    if(mode!=="playing") return;
    if(e.target?.closest?.("#sound-panel")) return;
    heldCodes.add(e.code);
    if(e.code==="Space"||e.code==="ArrowUp"||e.code==="KeyW") {
      e.preventDefault(); if(!e.repeat) {jumpKey=true; jump();}
    } else if(e.code==="ArrowDown"||e.code==="KeyS") { e.preventDefault(); keys.add("slide"); }
    else if(e.code==="ArrowLeft"||e.code==="KeyA") { e.preventDefault(); keys.add("left"); }
    else if(e.code==="ArrowRight"||e.code==="KeyD") { e.preventDefault(); keys.add("right"); }
    else if(e.code==="ShiftLeft"||e.code==="ShiftRight"||e.code==="KeyE") {
      e.preventDefault(); if(!e.repeat) dash();
    }
  });
  window.addEventListener("keyup",e=>{
    heldCodes.delete(e.code);
    const held=(...codes)=>codes.some(code=>heldCodes.has(code));
    if(["Space","ArrowUp","KeyW"].includes(e.code)){
      jumpKey=held("Space","ArrowUp","KeyW");release();
    }
    if(["ArrowDown","KeyS"].includes(e.code)&&!held("ArrowDown","KeyS"))keys.delete("slide");
    if(["ArrowLeft","KeyA"].includes(e.code)&&!held("ArrowLeft","KeyA"))keys.delete("left");
    if(["ArrowRight","KeyD"].includes(e.code)&&!held("ArrowRight","KeyD"))keys.delete("right");
  });
  window.addEventListener("pointerdown",e=>{
    if(mode==="playing" && jumpPointer===null && !e.target.closest("button,summary,input")) {
      e.preventDefault(); jumpPointer=e.pointerId; jump();
    }
  });
  function endJumpPointer(e) { if(e.pointerId===jumpPointer) {jumpPointer=null;release();} }
  window.addEventListener("pointerup",endJumpPointer);
  window.addEventListener("pointercancel",endJumpPointer);
  window.addEventListener("lostpointercapture",endJumpPointer);
  slideBtn.addEventListener("pointerdown",e=>{
    if(mode!=="playing"||slidePointer!==null)return;
    e.preventDefault(); e.stopPropagation(); slidePointer=e.pointerId;
    keys.add("touch-slide");slideBtn.setPointerCapture(e.pointerId);
  });
  const endSlide=e=>{
    if(e.pointerId!==slidePointer)return;
    slidePointer=null;keys.delete("touch-slide");
  };
  slideBtn.addEventListener("pointerup",endSlide); slideBtn.addEventListener("pointercancel",endSlide);
  slideBtn.addEventListener("lostpointercapture",endSlide);
  dashBtn.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();dash();});
  dashBtn.addEventListener('click',e=>{if(e.detail===0)dash();});
  window.addEventListener("blur",()=>{pauseChase();clearControls();last=0;});
  // Shared pixel world for the opening, questions, frost and final page.
  function paintBackdrop(canvas,seconds,phase) {
    const w=Math.max(1,window.innerWidth),h=Math.max(1,window.innerHeight);
    const scale=Math.max(2,Math.min(w/340,h/200));
    const cw=Math.max(100,Math.round(w/scale)),ch=Math.max(100,Math.round(h/scale));
    if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}
    const c=canvas.getContext("2d");c.imageSmoothingEnabled=false;
    const g=Math.round(ch*.85),sec=phase===6?2:0;
    window.FrostLandscape.paint(c,cw,ch,g,seconds*.45,seconds,sec);
    groundArt(c,cw,ch,g,0,seconds,[],sec);
    window.FrostLandscape.groundDetail(c,cw,ch,g,0,seconds,[],sec);
    // Frame the scene with small stones, leaving the center clear for text.
    for(const side of [0,1]){
      const x=side?cw-10:10;
      poly(c,[[x-8,g],[x-5,g-9],[x,g-12],[x+6,g-8],[x+9,g]],"#30465a");
      stroke(c,x-5,g-8,x,g-11,"#789498",2);
      rect(c,x-2,g-7,2,3,"#c5ad83");
    }
  }
  const testAPI={Physics,makeLevel,hazardBox,distance,STEP,DURATION};
  window.PixelChaseSystems=testAPI;
  window.PixelChase={reveal,start,frame,paintBackdrop};
})();
