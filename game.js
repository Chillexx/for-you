/* The Frostwood Chase. All art and simulation are generated locally. */
(() => {
  "use strict";
  const DURATION=75, STEP=1/120, G=410;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const distance=t=>82*t+.32*t*t;
  const SECTIONS=[
    [0,"01 / QUIET WOOD","SPACE / TAP · JUMP"],
    [10,"02 / CROOKED WOOD","S / ↓ · HOLD TO SLIDE"],
    [25,"03 / FRACTURE PASS","CRACKED ICE · LAND AND LEAP"],
    [40,"04 / THE HOLLOW","HOLD SHIFT · BOOST"],
    [55,"05 / RED MARSH","THE SHADOW IS REACHING"],
    [70,"06 / LAST LIGHT","ONE MORE GAP · REACH THE WALL"]
  ];
  // Times are authored encounter beats. Positions are fixed, so every retry is identical.
  const BEATS=[
    [2.3,"spike"],[5.4,"orb"],[8.1,"spike"],
    [11.5,"gate"],[14.6,"spike"],[20.5,"gate"],[23,"orb"],
    [26.7,"bridge"],[30.1,"spike"],[34.5,"gap"],[36.1,"gate"],[38.4,"drop"],
    [44.4,"moving"],[47.2,"bridge"],[50.5,"gate"],[53,"orb"],
    [59,"drop"],[61.7,"gap"],[64.4,"gate"],[68.3,"moving"],[70.3,"spike"],
    [72,"gap"]
  ];
  function makeLevel() {
    return BEATS.map(([t,type])=>({
      t,type,x:distance(t),w:type==="gap"?42:type==="bridge"?52:
        type==="gate"?18:type==="orb"?15:14,
      touched:-1
    }));
  }
  // Fixed-step, swept vertical ground resolution and compact collision boxes.
  class Physics {
    constructor() { this.reset(); }
    reset() {
      this.time=0; this.x=0; this.vx=82; this.y=0; this.vy=0;
      this.grounded=true; this.coyote=.1; this.buffer=0; this.slide=false;
      this.boost=0; this.energy=1; this.boostHeld=false; this.land=0; this.state="run";
      this.health=3; this.invulnerable=0; this.boss=new Boss();
      this.level=makeLevel(); this.dead=false; this.won=false; this.hit=null;
      this.events=[]; this.jumpHeld=false; this.slideHeld=false; this.jumpAge=0;
      this.steer=0; this.stumble=0;
    }
    pressJump() { this.buffer=.13; this.jumpHeld=true; }
    releaseJump() { this.jumpHeld=false; }
    pressDash() { this.boostHeld=true; }
    step(dt) {
      if(this.dead||this.won) return;
      this.time+=dt;
      this.buffer=Math.max(0,this.buffer-dt);
      this.coyote=this.grounded?.1:Math.max(0,this.coyote-dt);
      this.land=Math.max(0,this.land-dt);
      this.stumble=Math.max(0,this.stumble-dt);
      this.invulnerable=Math.max(0,this.invulnerable-dt);
      if(this.boostHeld && this.energy>0) {
        this.boost=1; this.energy=Math.max(0,this.energy-dt/2.4); this.recharge=0;
      } else {
        this.boost=0; this.recharge=(this.recharge||0)+dt;
        if(this.recharge>.75) this.energy=Math.min(1,this.energy+dt/5);
      }
      const speed=82+.64*Math.min(DURATION,this.time);
      const pace=clamp((distance(this.time)-this.x)*.45,-9,9);
      const target=speed+pace+this.steer*12+(this.boost?58:0);
      const accel=this.grounded?440:310;
      this.vx+=clamp(target-this.vx,-accel*dt,accel*dt);
      if(this.buffer>0 && this.coyote>0 && !this.slideHeld) {
        this.vy=-195; this.grounded=false; this.coyote=0; this.buffer=0; this.jumpAge=0;
        this.events.push("jump");
      }
      this.slide=this.slideHeld && this.grounded;
      this.jumpAge+=dt;
      if(!this.jumpHeld && this.jumpAge>.16 && this.vy < -65) this.vy=-65;
      const oldY=this.y, oldX=this.x;
      this.x+=this.vx*dt;
      this.vy+=(this.vy<0 && this.jumpHeld?G:G*1.32)*dt;
      this.vy=Math.min(230,this.vy); this.y+=this.vy*dt;
      let surface=0, hasGround=true;
      for(const o of this.level) {
        if((o.type==="gap"||o.type==="bridge") && this.x>=o.x-o.w/2 && this.x<=o.x+o.w/2) {
          hasGround=false;
          if(o.type==="bridge" && (o.touched<0 || this.time-o.touched<.65)) {
            hasGround=true; surface=-3;
            if(this.vy>=0 && this.y>=surface && o.touched<0) o.touched=this.time;
          }
        }
      }
      if(hasGround && this.vy>=0 && oldY<=surface+4 && this.y>=surface) {
        if(!this.grounded) {
          this.land=.21;
          if(this.vy>220) this.stumble=.19;
          this.events.push("land");
        }
        this.y=surface; this.vy=0; this.grounded=true;
      } else this.grounded=false;
      if(this.y>65) { this.dead=true; this.hit="fall"; }
      for(const o of this.level) {
        if(o.type==="gap"||o.type==="bridge") continue;
        const box=hazardBox(o,this.time,this.x);
        if(!box.active) continue;
        // Player's feet and torso use a smaller box than the drawn ears.
        const top=this.y-(this.slide?8:17), bottom=this.y-2;
        const left=this.x-5, right=this.x+5;
        if(right>box.x-box.w/2 && left<box.x+box.w/2 && bottom>box.y-box.h && top<box.y) {
          if(this.boost && o.type==="orb") { o.broken=true; this.events.push("break"); }
          else if(!o.broken) { this.dead=true; this.hit=o.type; this.events.push("hit"); break; }
        }
      }
      this.boss.step(dt,this);
      if(this.boss.strikes(this) && this.invulnerable<=0 && !this.dead) {
        this.health--; this.invulnerable=1.25; this.events.push("bossHit");
        if(this.health<=0) {this.dead=true;this.hit="boss";}
      }
      if(this.x>=distance(DURATION) && !this.dead) { this.won=true; this.events.push("win"); }
      this.state=this.dead?"hit":this.won?"victory":this.slide?"slide":!this.grounded?
        (this.boost?"dodge":this.vy<0?"jump":"fall"):this.stumble>0?"stumble":this.land>0?"land":
        this.boost?"sprint":"run";
      if(this.x<oldX) this.x=oldX;
    }
  }
  // World-space attacks share their geometry with the renderer.
  const ATTACKS=[[18,"swipe"],[30.8,"slam"],[42,"grab"],[48.2,"slam"],[56,"chase"],[65.3,"swipe"]];
  class Boss {
    constructor(){this.index=0;this.state="idle";this.age=0;this.gap=54;this.target=0;this.wave=0;this.close=0;this.box=null;this.x=-54;}
    step(dt,p) {
      this.box=null;
      if(this.state==="idle" && this.index<ATTACKS.length && p.x>=distance(ATTACKS[this.index][0])) {
        this.kind=ATTACKS[this.index++][1]; this.state="windup"; this.age=0;
        this.target=p.x+p.vx*.95; this.close=0;
      }
      this.age+=dt;
      if(this.state==="windup" && this.age>=.95) {
        this.state="strike";this.age=0;this.wave=p.x-this.gap+17;
      } else if(this.state==="strike" && this.age>(this.kind==="chase"?2:.8)) {
        this.state="recover";this.age=0;
      } else if(this.state==="recover" && this.age>1.25) {
        this.state="idle";this.age=0;
      }
      if(this.state==="strike" && this.kind==="chase") {
        this.gap=Math.max(7,this.gap-dt*(p.boost?-72:42));
        this.close=this.gap<12?this.close+dt:0;
        if(this.close>.38) {this.box={x:p.x-this.gap/2,y:0,w:this.gap,h:20};}
      } else this.gap=Math.min(54,this.gap+dt*22);
      this.x=p.x-this.gap;
      if(this.state!=="strike") return;
      const u=clamp(this.age/.35,0,1);
      if(this.kind==="swipe" && this.age<.35)
        this.box={x:this.target-24+u*45,y:-9,w:16,h:12};
      if(this.kind==="slam") {
        this.wave+=dt*245;
        this.box={x:this.wave,y:0,w:13,h:7};
      }
      if(this.kind==="grab" && this.age>.17 && this.age<.52)
        this.box={x:this.target,y:-1,w:17,h:17};
    }
    strikes(p) {
      const b=this.box;
      return !!b && p.x+5>b.x-b.w/2 && p.x-5<b.x+b.w/2 &&
        p.y-2>b.y-b.h && p.y-(p.slide?8:17)<b.y;
    }
  }
  function hazardBox(o,t,x) {
    let bx=o.x,y=0,w=o.w,h=16,active=!o.broken;
    if(o.type==="gate") { y=-11; h=19; }
    if(o.type==="orb") { h=19; bx+=Math.sin(t*3)*3; }
    if(o.type==="moving") { h=13+Math.sin(t*5)*4; bx+=Math.sin(t*3)*4; }
    if(o.type==="drop") {
      const fall=clamp((x-(o.x-53))/35,0,1);
      y=-44+44*fall; h=13; active=fall>.88;
    }
    if(o.type==="shadow") { h=5; w=22; active= Math.sin(t*8)>-.92; }
    return {x:bx,y,w,h,active};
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
  const rabbit={dark:"#29364f",shade:"#889eb5",mid:"#c2d4df",light:"#edf5ed",pink:"#df8493",scarf:"#de4653"};
  function bunnyArt(c,x,y,t,state,look,land) {
    const p=rabbit, run=state==="run"||state==="sprint", slide=state==="slide";
    const air=state==="jump"||state==="fall"||state==="dodge";
    const victory=state==="victory", hit=state==="hit";
    const phase=t*(state==="sprint"?20:16), swing=run?Math.sin(phase):0;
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
    oval(c,bx+4,bodyY+1,3,4,p.shade); oval(c,bx+5,bodyY,2,3,p.light);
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
    bunnyArt(bunnyCtx,31,51,t,state,look,0);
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
  const beastSheet=document.createElement("canvas");
  beastSheet.width=128; beastSheet.height=144;
  const bc=beastSheet.getContext("2d");
  function beastArt(t,mode,look=0) {
    const c=bc; c.clearRect(0,0,128,144);
    const sway=Math.round(Math.sin(t*2.1)*3), breath=Math.round(Math.sin(t*2.8)*2);
    const reach=mode==="attack"?Math.round(12+Math.sin(t*9)*5):mode==="prep"?-5:0;
    const dark="#1b1024", mid="#432039", lit="#72334c", rim="#a34b60", bone="#b56b75";
    // Back antlers, branching like dead winter branches.
    const ax=64+sway, ay=40+breath;
    for(const side of [-1,1]) {
      stroke(c,ax+side*9,ay,ax+side*23,ay-15,dark,7);
      stroke(c,ax+side*23,ay-15,ax+side*32,ay-31,dark,5);
      stroke(c,ax+side*24,ay-17,ax+side*17,ay-29,dark,4);
      stroke(c,ax+side*29,ay-25,ax+side*39,ay-28,dark,3);
      stroke(c,ax+side*12,ay-2,ax+side*25,ay-17,lit,2);
      stroke(c,ax+side*25,ay-17,ax+side*31,ay-30,rim,2);
    }
    // Far limbs and crooked legs.
    poly(c,[[48,79],[39,108],[30,135],[45,138],[54,121],[65,95]],dark);
    poly(c,[[48,87],[44,108],[35,131],[42,132],[53,112],[58,94]],mid);
    poly(c,[[72,88],[86,108],[82,131],[96,139],[77,140],[69,124],[67,109],[59,99]],dark);
    poly(c,[[73,96],[80,110],[77,128],[84,133],[76,131],[71,115]],lit);
    const handY=87+Math.round(Math.sin(t*3)*4);
    poly(c,[[43,53],[31,63],[24,82],[13-reach,105],[17-reach,119],[25-reach,121],[31,101],[38,87],[53,66]],dark);
    poly(c,[[42,60],[34,67],[29,86],[18-reach,105],[22-reach,111],[31,95],[38,82],[48,67]],mid);
    stroke(c,35,70,29,86,lit,3);
    poly(c,[[81,52],[96,62],[104+reach,78],[112+reach,handY],[106+reach,handY+12],[97+reach,handY+10],[93,83],[76,67]],dark);
    poly(c,[[85,60],[94,68],[101+reach,81],[108+reach,handY],[102+reach,handY+4],[97,79],[82,66]],lit);
    for(let i=0;i<3;i++) {
      stroke(c,18-reach+i*4,111,15-reach+i*5,122+i%2*3,bone,2);
      stroke(c,101+reach+i*4,handY+4,103+reach+i*4,handY+13,bone,2);
    }
    // Tapered rib cage, segmented plates and sharp rim light.
    poly(c,[[43,51],[55,45],[78,47],[90,59],[81,82],[73,98],[60,103],[48,90],[38,65]],dark);
    poly(c,[[45,54],[57,49],[76,51],[85,60],[77,80],[70,94],[60,97],[49,83],[42,64]],mid);
    poly(c,[[44,56],[52,52],[50,72],[57,87],[50,81],[43,64]],lit);
    for(let i=0;i<4;i++) {
      const yy=58+i*8+breath;
      stroke(c,49+i,yy,62,yy+5,lit,3); stroke(c,65,yy+5,79-i*2,yy,rim,2);
    }
    stroke(c,63,53,64,91,bone,2);
    // Head tilts as the creature watches the runner.
    const headX=ax+Math.round(look*3), headY=39+breath;
    poly(c,[[headX-16,headY-8],[headX-9,headY-16],[headX+10,headY-14],[headX+18,headY-3],[headX+13,headY+11],[headX+2,headY+18],[headX-13,headY+10],[headX-19,headY]],dark);
    poly(c,[[headX-13,headY-7],[headX-6,headY-12],[headX+8,headY-11],[headX+14,headY-2],[headX+8,headY+8],[headX,headY+12],[headX-12,headY+6]],lit);
    stroke(c,headX-12,headY-7,headX-5,headY-11,rim,2);
    poly(c,[[headX-13,headY-2],[headX-3,headY+1],[headX-5,headY+5],[headX-13,headY+3]],"#ff4a51");
    poly(c,[[headX+3,headY+1],[headX+13,headY-4],[headX+12,headY+3],[headX+5,headY+5]],"#ff4a51");
    rect(c,headX-9,headY,2,2,"#ffe0a1"); rect(c,headX+8,headY-1,2,2,"#ffe0a1");
    stroke(c,headX-5,headY+9,headX+7,headY+8,dark,2);
    for(let i=0;i<4;i++) rect(c,headX-4+i*3,headY+9,1,2,bone);
    return beastSheet;
  }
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
  const firCache=new Map();
  function fir(c,x,y,h,col,edge,wind) {
    h=Math.round(h); wind=Math.round(wind*2)/2;
    const key=[h,col,edge,wind].join("|");
    let sprite=firCache.get(key);
    if(!sprite) {
      if(firCache.size>500) firCache.clear();
      sprite=document.createElement("canvas");
      sprite.width=Math.ceil(h*.9)+8; sprite.height=h+5;
      const sc=sprite.getContext("2d");
      firPixels(sc,Math.floor(sprite.width/2),h+2,h,col,edge,wind);
      firCache.set(key,sprite);
    }
    c.imageSmoothingEnabled=false;
    c.drawImage(sprite,Math.round(x-sprite.width/2),Math.round(y-h-2),sprite.width,sprite.height);
  }
  function firPixels(c,x,y,h,col,edge,wind) {
    const w=h*.31, lean=Math.round(wind*2);
    rect(c,x-2,y-h*.6,4,h*.6,"#202a38");
    for(let i=0;i<4;i++) {
      const yy=y-h+i*h*.18, ww=w*(.4+i*.22);
      poly(c,[[x+lean,yy],[x-ww,yy+h*.31],[x-ww*.55,yy+h*.28],[x-ww*.75,yy+h*.34],
        [x+ww,yy+h*.32],[x+ww*.5,yy+h*.24]],col);
      stroke(c,x+lean,yy+2,x-ww*.65,yy+h*.24,edge,2);
    }
  }
  function scenery(c,w,h,ground,cam,t,sec,omen=0) {
    const p=palette(sec,t);
    rect(c,0,0,w,h,p[0]);
    // Banded dusk and distant moon.
    for(let i=0;i<6;i++) {
      const y=Math.round(ground*(.38+i*.10));
      rect(c,0,y,w,ground*.11+2, i<2?p[0]:i<4?p[1]:p[2]);
    }
    const moonX=((w*.77-cam*.025)%(w+90)+w+90)%(w+90)-25;
    const my=Math.round(ground*.23), mr=sec>=4?Math.min(27,Math.round(ground*.22)):15;
    if(sec>=4) {
      oval(c,moonX,my,mr+4,mr+4,"#714d60");
      oval(c,moonX,my,mr+2,mr+2,"#a35c67");
    }
    oval(c,moonX,my,mr,mr,sec>=4?"#cf8990":"#65798a");
    oval(c,moonX-2,my-2,mr-3,mr-3,sec>=4?"#dc9a99":"#a0b5bb");
    if(sec>=4) {
      const x=Math.round(moonX),y=my;
      poly(c,[[x-15,y+15],[x-5,y-16],[x+4,y-16],[x+16,y+15],[x+8,y+15],[x+4,y+5],[x-5,y+5],[x-8,y+15]],"#925666");
      poly(c,[[x-4,y],[x,y-10],[x+4,y]],"#e7aaa0");
      stroke(c,x-14,y+13,x-5,y-15,"#f1b2a4",1);
    } else rect(c,moonX-8,my+4,11,2,"#53677b");
    for(let i=0;i<45;i++) {
      const x=((hash(i+70)*w-cam*.015)%(w+10)+w+10)%(w+10);
      const y=Math.round(hash(i+390)*ground*.48);
      rect(c,x,y,i%5===0?2:1,1,i%4?"#617589":"#d3c2ad");
    }
    // Far ridges scroll slowly, with a deterministic irregular skyline.
    for(let layer=0;layer<2;layer++) {
      const tile=76, shift=cam*(layer?.15:.075), first=Math.floor(shift/tile)-1;
      for(let k=first;k<first+Math.ceil(w/tile)+3;k++) {
        const x=k*tile-shift, top=ground*(layer?.47:.32)+hash(k+layer*400)*ground*.12;
        poly(c,[[x,ground],[x,top+16],[x+18,top+7],[x+34,top-7],[x+48,top+4],[x+62,top],[x+tile,top+17],[x+tile,ground]],p[layer+1]);
        if(!layer) poly(c,[[x+22,top+4],[x+34,top-7],[x+48,top+4],[x+39,top+1],[x+32,top+4]],p[4]);
      }
    }
    for(let layer=0;layer<2;layer++) {
      const tile=layer?36:25, shift=cam*(layer?.55:.30), first=Math.floor(shift/tile)-2;
      for(let k=first;k<first+Math.ceil(w/tile)+5;k++) {
        const x=k*tile-shift+hash(k*3+layer)*9;
        const y=ground-(layer?4:ground*.12);
        const size=(layer?30:22)+hash(k*7+layer*18)*(layer?25:16);
        fir(c,x,y,size,layer?p[3]:p[2],layer?p[4]:p[3],Math.sin(t*1.5+k)+omen*2);
        if(layer && k%5===0) {
          const ly=y-size*.48+Math.round(Math.sin(t*2+k)*2);
          stroke(c,x+5,ly-6,x+8,ly,"#372d3c",1);
          rect(c,x+6,ly,5,6,"#332537"); rect(c,x+7,ly+1,3,4,Math.sin(t*4+k)>-.7?"#e3ad70":"#88604f");
        }
      }
    }
    // Abandoned waystones and a sagging lantern line, repeated at world-space intervals.
    const shift=cam*.42, tile=218, first=Math.floor(shift/tile)-1;
    for(let k=first;k<first+Math.ceil(w/tile)+3;k++) {
      const x=k*tile-shift+35, y=ground-10, height=25+hash(k+19)*8;
      rect(c,x-6,y-height,13,height,"#25263a");
      rect(c,x-4,y-height+2,8,height-3,p[4]);
      rect(c,x-2,y-height+5,3,10,"#b58a80");
      stroke(c,x-4,y-5,x+5,y-8,"#26273a",2);
      for(let j=0;j<18;j++) {
        const u=j/18,v=(j+1)/18;
        const xx=x+u*tile, nx=x+v*tile;
        const yy=y-height-4+Math.sin(u*Math.PI)*9, ny=y-height-4+Math.sin(v*Math.PI)*9;
        stroke(c,xx,yy,nx,ny,"#302639",1);
      }
      for(let j=1;j<=3;j++) {
        const u=j/4, xx=x+u*tile, yy=y-height-4+Math.sin(u*Math.PI)*9;
        const swing=Math.round(Math.sin(t*2+k+j)*2);
        stroke(c,xx,yy,xx+swing,yy+5,"#302639",1);
        rect(c,xx+swing-3,yy+5,7,8,"#38263a");
        rect(c,xx+swing-2,yy+6,5,5,Math.sin(t*3+k+j)>-.8?"#e9a86c":"#986251");
      }
    }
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
    if(x < -60 || x>c.canvas.width+60 || o.broken) return;
    const box=hazardBox(o,t,px), xx=Math.round(box.x-cam);
    if(o.type==="gap"||o.type==="bridge") return;
    if(o.type==="spike"||o.type==="moving") {
      const hh=Math.round(box.h);
      poly(c,[[xx-8,g],[xx-5,g-hh+4],[xx,g-hh-3],[xx+4,g-hh+6],[xx+8,g]],"#29253b");
      poly(c,[[xx-5,g-1],[xx,g-hh],[xx+3,g-hh+7],[xx+5,g-1]],"#9aaab5");
      stroke(c,xx-3,g-3,xx,g-hh+3,"#d0d9d2",1);
      if(o.type==="moving") { rect(c,xx-9,g+2,18,2,"#e66a6a"); }
    } else if(o.type==="orb") {
      oval(c,xx,g-8,8,8,"#20172b"); oval(c,xx-1,g-9,6,6,"#75516a");
      const a=t*7;
      stroke(c,xx-1,g-9,xx+Math.cos(a)*5,g-9+Math.sin(a)*5,"#d6908d",2);
      rect(c,xx-4,g-13,2,2,"#e5b9a4");
    } else if(o.type==="gate") {
      rect(c,x-10,g-32,3,32,"#30243c"); rect(c,x+7,g-32,3,32,"#30243c");
      rect(c,x-10,g-31,20,20,"#3a263d"); rect(c,x-8,g-28,16,14,"#815466");
      for(let j=-7;j<8;j+=5) stroke(c,x+j,g-15,x+j+3,g-26,"#d28b80",2);
      rect(c,x-9,g-11,18,2,"#f1b182");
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
  function pursuit(t,sec,airborne) {
    const phase=(t%5.8)/5.8;
    let state="distant", reach=0;
    if(phase>.43 && phase<=.68) { state="approach"; reach=(phase-.43)/.25; }
    else if(phase>.68 && phase<=.80) { state="prep"; reach=1; }
    else if(phase>.80 && phase<=.92) { state="attack"; reach=1; }
    else if(phase>.92) { state="recover"; reach=(1-phase)/.08; }
    return {state,reach,offset:Math.round(reach*(12+sec*2)),look:airborne?1:Math.sin(t*1.7)};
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
  let viewW=360,viewH=216,particles=[],beastKey="",jumpPointer=null,jumpKey=false;
  let revealCue=0,nextStep=0,previousPose="",renderDt=0,trail=[],trailNext=0;
  const sound=name=>window.FrostSound?.play(name);
  const soundScene=name=>window.FrostSound?.setScene(name);
  const keys=new Set();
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
    cue.hidden=kind!=="playing";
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
    keys.clear(); jumpPointer=null; jumpKey=false; nextStep=0; previousPose=""; trail=[]; trailNext=0;
    soundScene("game"); sound(retrying?"retry":"confirm");
    retry.classList.remove("visible"); showUI("playing");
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
  function beast(c,x,y,scale,t,state,look=0,progress=1) {
    const key=state+":"+Math.floor(t*10)+":"+Math.round(look*2);
    if(key!==beastKey) { beastArt(Math.floor(t*10)/10,state,look); beastKey=key; }
    c.imageSmoothingEnabled=false;
    const dw=Math.round(128*scale),dh=Math.round(144*scale);
    const dx=Math.round(x-dw/2),dy=Math.round(y-dh);
    if(progress>=1) c.drawImage(beastSheet,dx,dy,dw,dh);
    else {
      const rows=clamp(Math.floor(144*progress),0,144);
      if(rows>0) c.drawImage(beastSheet,0,144-rows,128,rows,dx,dy+Math.round((144-rows)*scale),dw,Math.round(rows*scale));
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
  function revealScene() {
    const g=Math.round(viewH*.68),t=clock;
    const cues=[[1.6,"rumble"],[3.4,"creature"],[6,"creature"],[8.5,"sweep"],[9.5,"impact"]];
    while(revealCue<cues.length && t>=cues[revealCue][0]) sound(cues[revealCue++][1]);
    const omen=clamp((t-1.6)/4,0,1);
    scenery(ctx,viewW,viewH,g,0,t,omen>.45?1:0,omen);
    groundArt(ctx,viewW,viewH,g,0,t,[],0);
    // A long shadow precedes the creature.
    if(t>2.3) {
      const spread=clamp((t-2.3)/4,0,1);
      oval(ctx,viewW*.5,g+3,Math.round(viewW*.43*spread),Math.max(1,Math.round(9*spread)),"#242035");
    }
    if(t>1.6 && t<5.8) {
      for(let i=0;i<26;i++) {
        const a=hash(i+8)*6.283, d=(1-clamp((t-1.6)/4.2,0,1))*(45+hash(i+19)*viewW*.5);
        rect(ctx,viewW/2+Math.cos(a)*d,g-35+Math.sin(a)*d*.5,2,2,i%4?"#87364c":"#ed5260");
      }
    }
    // Brief peripheral glints and an almost-hidden shape precede the full entrance.
    if(t>2.1 && t<3.4) {
      const pulse=Math.sin((t-2.1)*13);
      if(pulse>.55) {
        const side=t<2.75?viewW*.07:viewW*.91, yy=g-30-Math.round(t*4);
        rect(ctx,side-4,yy,3,1,"#b63e51"); rect(ctx,side+2,yy-1,3,1,"#b63e51");
      }
      if(pulse<-.72) {
        ctx.globalAlpha=.18;
        beast(ctx,viewW*.94,g,.45,t,"idle",-1);
        ctx.globalAlpha=1;
      }
    }
    if(t>3.4) {
      const p=clamp((t-3.4)/2.6,0,1);
      const rush=clamp((t-8.2)/1.35,0,1);
      const scale=Math.min(viewW/155,(g-9)/144)*(1+rush*rush*3);
      beast(ctx,viewW/2+Math.sin(t*1.8)*3,g+3,scale,t,rush>0?"attack":"idle",
        Math.sin(t*1.7),p);
    }
    if(t<8.2) bunnyArt(ctx,viewW*.22,g,t,"idle",t>3,0);
    snowArt(ctx,viewW,viewH,t,0,omen);
    if(omen>0) {
      rect(ctx,0,0,viewW,3,"rgba(30,10,29,"+(omen*.5)+")");
      rect(ctx,0,viewH-4,viewW,4,"rgba(30,10,29,"+(omen*.5)+")");
    }
    if(t>9.45) {
      const p=clamp((t-9.45)/.7,0,1);
      for(let i=0;i<36;i++) {
        const x=hash(i+5)*viewW, y=hash(i+55)*viewH;
        rect(ctx,x+Math.sin(i)*p*14,y,3+Math.round(p*6),2,i%3?"#6e3348":"#d3797b");
      }
      shake=(1-p)*8;
      rect(ctx,0,0,viewW,viewH,p>.75?"#201427":"rgba(30,13,32,.25)");
    }
    if(t>=10.2) revealDone();
  }
  function playScene() {
    const p=physics,sec=section(p.time),g=Math.round(viewH*.68);
    const anchor=Math.min(86,viewW*.23);
    const desired=p.x-anchor;
    camera+=(desired-camera)*(1-Math.exp(-24*renderDt));
    if(Math.abs(desired-camera)>12) camera=desired;
    const cam=Math.round(camera);
    scenery(ctx,viewW,viewH,g,cam,clock,sec);
    groundArt(ctx,viewW,viewH,g,cam,p.time,p.level,sec);
    collapseArt(ctx,viewW,g,cam,p.x,p.time,sec);
    for(const o of p.level) obstacleArt(ctx,o,cam,g,p.time,p.x);
    const boss=p.boss;
    const chMode=boss.state==="strike"?"attack":boss.state==="windup"?"prep":"idle";
    const chaseX=boss.x-cam;
    beast(ctx,chaseX,g+2,.50,clock,chMode,p.grounded?0:1);
    // Telegraph the locked target and draw the exact strike box used by collision.
    if(boss.state==="windup") {
      const tx=boss.target-cam, pulse=Math.round(2+Math.sin(clock*18));
      rect(ctx,tx-12,g-2,24,2,"#c74e61");
      rect(ctx,tx-8,g-5-pulse,2,3,"#f3ac83");
      rect(ctx,tx+6,g-5-pulse,2,3,"#f3ac83");
    }
    if(boss.state==="windup" && boss.kind!=="chase" && boss.kind!=="slam") {
      const u=clamp(boss.age/.95,0,1), x=chaseX+10-u*8, y=g-25-u*7;
      stroke(ctx,chaseX+4,g-18,x,y,"#40283e",6);
      oval(ctx,x,y,5,4,"#995464");
    }
    if(boss.state==="strike" && boss.kind==="grab" && !boss.box) {
      const u=clamp(boss.age/.17,0,1), x=boss.target-cam, y=g-36+u*27;
      stroke(ctx,chaseX+8,g-22,x,y,"#35243a",7);
      oval(ctx,x,y,8,7,"#8e4b59");
    }
    if(boss.state==="strike" && boss.kind==="slam" && boss.age<.24) {
      const x=chaseX+17, y=g-22+boss.age/.24*22;
      stroke(ctx,chaseX+4,g-24,x,y,"#39243a",7);
      stroke(ctx,chaseX+4,g-24,x,y,"#784253",4);
      oval(ctx,x,y,7,4,"#a35c65");
      rect(ctx,x-8,g-2,16,2,"#d35c69");
    }
    if(boss.box) {
      const b=boss.box, x=b.x-cam, y=g+b.y;
      if(boss.kind==="slam") {
        poly(ctx,[[x-b.w/2,y],[x-3,y-b.h],[x+2,y-b.h-3],[x+b.w/2,y]],"#d35c69");
        rect(ctx,x-3,y-3,6,2,"#f3ad83");
        stroke(ctx,x-7,y-2,x-13,y-5,"#935363",2);
      } else {
        stroke(ctx,chaseX+8,g-22,x,y-b.h/2,"#35243a",7);
        stroke(ctx,chaseX+8,g-23,x,y-b.h/2,"#784253",4);
        oval(ctx,x,y-b.h/2,Math.max(3,Math.round(b.w/2)),Math.max(3,Math.round(b.h/2)),"#8e4b59");
        rect(ctx,x-3,y-b.h+2,6,3,"#d99180");
      }
    }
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
      drawBunny(ctx,bx,by,clock,pose,chMode==="attack"||sec>3&&Math.sin(clock*2)>.97,p.land);
      ctx.restore();
    }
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
    const dt=last?clamp((now-last)/1000,0,.1):0; last=now; clock+=dt;
    renderDt=dt; shake=Math.max(0,shake-dt*18);
    if(mode==="reveal") revealScene();
    else {
      if(mode==="playing") {
        acc+=dt;
        while(acc>=STEP && mode==="playing") {
          physics.slideHeld=keys.has("slide");
          physics.boostHeld=keys.has("boost");
          physics.steer=(keys.has("right")?1:0)-(keys.has("left")?1:0);
          physics.step(STEP); acc-=STEP;
          if(physics.boost && physics.time>=trailNext) {
            trail.push({x:physics.x,y:physics.y,t:physics.time,pose:physics.state}); trailNext=physics.time+.045;
          }
          trail=trail.filter(q=>physics.time-q.t<.23);
          for(const ev of physics.events) {
            if(ev==="jump") { emit(physics.x,0,8,"#a6bdc5",20); sound("jump"); }
            if(ev==="land") { emit(physics.x,0,14,"#c7d5d0",30); shake=2; sound("land"); }
            if(ev==="bossHit") {shake=5;sound("impact");}
            if(ev==="dash"||ev==="break") { emit(physics.x,physics.y-8,10,"#df6873",28); shake=2; sound(ev); }
          }
          physics.events.length=0;
          if(physics.dead) { mode="dying"; deathTime=0; shake=5; sound("death"); emit(physics.x,physics.y-9,18,"#df6873",40); }
          else if(physics.won) { mode="winning"; winTime=0; shake=4; sound("win"); soundScene("final"); emit(physics.x,0,32,"#f5bd89",50); }
        }
        document.getElementById("game-health").textContent="♥ ".repeat(physics.health).trim();
        document.getElementById("game-boost-fill").style.width=physics.energy*100+"%";
        if(physics.boost) shake=Math.max(shake,1.1);
        updateSection();
        fill.style.width=clamp(physics.x/distance(DURATION)*100,0,100)+"%";
        cue.hidden=clock>cueUntil;
        if(physics.state==="slide" && previousPose!=="slide") sound("slide");
        previousPose=physics.state;
        if(physics.grounded && !physics.slide && physics.time>=nextStep) {
          sound("step"); nextStep=physics.time+(physics.boost?.13:.23);
        }
        if(physics.grounded && physics.state==="run" && hash(clock*61)>.82)
          emit(physics.x-7,0,1,"#8196a5",10);
      } else if(mode==="dying") {
        deathTime+=dt;
        if(deathTime>1.35) {
          mode="over"; retry.classList.add("visible"); ui.className="";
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
    const zoom=mode==="dying"?1.035:mode==="winning"?1.06:mode==="reveal"&&clock>8.2?1+(clock-8.2)*.025:1;
    if(zoom>1) {
      const sw=viewW/zoom,sh=viewH/zoom;
      out.drawImage(buffer,(viewW-sw)/2,(viewH-sh)/2,sw,sh,ox,oy,target.width,target.height);
    } else out.drawImage(buffer,ox,oy,target.width,target.height);
    out.restore();
  }
  skip.addEventListener("click",revealDone);
  startBtn.addEventListener("click",()=>{ if(mode==="ready") reset(); });
  retryBtn.addEventListener("click",()=>{ if(mode==="over") reset(); });
  function jump() { if(mode==="playing") physics.pressJump(); }
  function release() { if(mode==="playing" && !jumpKey && jumpPointer===null) physics.releaseJump(); }
  window.addEventListener("keydown",e=>{
    if(mode!=="playing") return;
    if(e.target?.closest?.("#sound-panel")) return;
    if(e.code==="Space"||e.code==="ArrowUp"||e.code==="KeyW") {
      e.preventDefault(); if(!e.repeat) {jumpKey=true; jump();}
    } else if(e.code==="ArrowDown"||e.code==="KeyS") { e.preventDefault(); keys.add("slide"); }
    else if(e.code==="ArrowLeft"||e.code==="KeyA") { e.preventDefault(); keys.add("left"); }
    else if(e.code==="ArrowRight"||e.code==="KeyD") { e.preventDefault(); keys.add("right"); }
    else if(e.code==="ShiftLeft"||e.code==="ShiftRight"||e.code==="KeyE") {
      e.preventDefault(); keys.add("boost");
    }
  });
  window.addEventListener("keyup",e=>{
    if(e.code==="Space"||e.code==="ArrowUp"||e.code==="KeyW") {jumpKey=false;release();}
    if(e.code==="ArrowDown"||e.code==="KeyS") keys.delete("slide");
    if(e.code==="ArrowLeft"||e.code==="KeyA") keys.delete("left");
    if(e.code==="ArrowRight"||e.code==="KeyD") keys.delete("right");
    if(e.code==="ShiftLeft"||e.code==="ShiftRight"||e.code==="KeyE") keys.delete("boost");
  });
  window.addEventListener("pointerdown",e=>{
    if(mode==="playing" && jumpPointer===null && !e.target.closest("button,summary,input")) {
      e.preventDefault(); jumpPointer=e.pointerId; jump();
    }
  });
  function endJumpPointer(e) { if(e.pointerId===jumpPointer) {jumpPointer=null;release();} }
  window.addEventListener("pointerup",endJumpPointer);
  window.addEventListener("pointercancel",endJumpPointer);
  slideBtn.addEventListener("pointerdown",e=>{
    e.preventDefault(); e.stopPropagation(); keys.add("slide"); slideBtn.setPointerCapture(e.pointerId);
  });
  const endSlide=()=>keys.delete("slide");
  slideBtn.addEventListener("pointerup",endSlide); slideBtn.addEventListener("pointercancel",endSlide);
  dashBtn.addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation();keys.add("boost");dashBtn.setPointerCapture(e.pointerId);});
  const endBoost=()=>keys.delete("boost");
  dashBtn.addEventListener("pointerup",endBoost);dashBtn.addEventListener("pointercancel",endBoost);dashBtn.addEventListener("lostpointercapture",endBoost);
  window.addEventListener("blur",()=>{ keys.clear(); jumpKey=false; jumpPointer=null; release(); last=0; });
  // Shared pixel world for the opening, questions, frost and final page.
  function paintBackdrop(canvas,seconds,phase) {
    const w=Math.max(1,window.innerWidth),h=Math.max(1,window.innerHeight);
    const scale=Math.max(2,Math.min(w/340,h/200));
    const cw=Math.max(100,Math.round(w/scale)),ch=Math.max(100,Math.round(h/scale));
    if(canvas.width!==cw||canvas.height!==ch) { canvas.width=cw; canvas.height=ch; }
    const c=canvas.getContext("2d"); c.imageSmoothingEnabled=false;
    if(phase===1) {
      // The opening clearing leaves the center free for the ice button.
      rect(c,0,0,cw,ch,"#11192c");
      const horizon=ch*.78;
      for(let y=0;y<horizon;y+=3) {
        const a=y/horizon;
        const col="rgb("+Math.round(17+15*a)+","+Math.round(25+17*a)+","+Math.round(44+16*a)+")";
        rect(c,0,y,cw,3,col);
      }
      const mx=cw*.76,my=ch*.19;
      oval(c,mx,my,24,24,"#28354b"); oval(c,mx,my,20,20,"#37485c");
      oval(c,mx-2,my-2,15,15,"#61778a");
      rect(c,mx-10,my+3,14,2,"#465a70");
      for(let i=0;i<65;i++) {
        const x=(hash(i+710)*cw+seconds*(.2+hash(i)*.6))%cw;
        const y=hash(i+980)*ch*.72;
        rect(c,x,y,i%9===0?2:1,1,i%7?"#566b80":"#a8b6bb");
      }
      for(let layer=0;layer<3;layer++) {
        const tile=70-layer*9, shift=seconds*(.3+layer*.35);
        const first=Math.floor(shift/tile)-1;
        const colors=["#28374c","#203044","#18283b"];
        for(let k=first;k<first+Math.ceil(cw/tile)+3;k++) {
          const x=k*tile-shift,y=ch*(.40+layer*.13)+hash(k+layer*90)*ch*.08;
          poly(c,[[x,ch],[x,y+12],[x+tile*.27,y],[x+tile*.45,y+8],
            [x+tile*.72,y-5],[x+tile,y+10],[x+tile,ch]],colors[layer]);
          if(layer===0) stroke(c,x+tile*.60,y-1,x+tile*.72,y-5,"#425268",1);
          if(layer>0) for(let j=0;j<3;j++) {
            const tx=x+j*tile/3+hash(k*5+j)*5;
            fir(c,tx,y+22,13+hash(k*13+j)*12,colors[layer],"#304157",Math.sin(seconds+k)*.4);
          }
        }
      }
      rect(c,0,horizon,cw,ch-horizon,"#152337");
      for(let i=0;i<90;i++) {
        const x=hash(i+1100)*cw,y=horizon+hash(i+1300)*(ch-horizon);
        rect(c,x,y,2+hash(i)*4,1,i%4?"#26374a":"#34475a");
      }
      return;
    }
    if(phase===6) {
      rect(c,0,0,cw,ch,"#f5f7f0");
      // Pale tiled sky and distant snowy hills stay clear of the letter.
      for(let i=0;i<5;i++) {
        const y=ch*(.76+i*.045);
        poly(c,[[0,ch],[0,y],[cw*.16,y-8-i*2],[cw*.32,y+3],[cw*.52,y-6],
          [cw*.72,y+3],[cw*.88,y-10],[cw,y-3],[cw,ch]],["#e3ece8","#e0e9e6","#d9e5e3","#d1dfdf","#c7d8da"][i]);
      }
      for(const side of [0,1]) for(let i=0;i<4;i++) {
        const x=side?cw-5-i*7:5+i*7, y=ch-6-i*3, ht=15+hash(i+30)*15;
        for(let j=0;j<3;j++) {
          const yy=y-ht+j*ht*.21,ww=3+j*2;
          poly(c,[[x,yy],[x-ww,yy+ht*.45],[x+ww,yy+ht*.45]],j===0?"#9fb6bf":"#a9bec5");
          stroke(c,x,yy+1,x-ww+1,yy+ht*.4,"#e7efeb",1);
        }
      }
      for(let i=0;i<45;i++) {
        const x=Math.round(hash(i+51)*cw),y=Math.round((hash(i+90)*ch+seconds*(2+hash(i)*3))%ch);
        rect(c,x,y,1,1,i%5?"#c1d2d4":"#a0b9c3");
      }
      return;
    }
    const g=Math.round(ch*.84);
    scenery(c,cw,ch,g,0,seconds,0);
    groundArt(c,cw,ch,g,0,seconds,[],0);
    // Carved corner stones and frost along the frame.
    for(const x of [0,cw-1]) {
      const d=x===0?1:-1;
      for(let i=0;i<4;i++) {
        rect(c,x+(d>0?0:-5),i*6,6,5,"#29394c");
        rect(c,x+(d>0?1:-4),i*6+1,3,2,"#52677b");
      }
      for(let i=0;i<3;i++) rect(c,x+(d>0?i*5:-i*5-4),0,4,4,"#405469");
    }
  }
  const testAPI={Physics,Boss,makeLevel,hazardBox,distance,STEP,DURATION};
  window.PixelChaseSystems=testAPI;
  window.PixelChase={reveal,start,frame,paintBackdrop};
})();
