(() => {
  "use strict";

  // Pixel scenes render at a deliberately low resolution, then scale with nearest-neighbor.
  const DPR = 1;
  let W = window.innerWidth;
  let H = window.innerHeight;

  const snowCanvas = document.getElementById("snow-canvas");
  const snowCtx = snowCanvas.getContext("2d");
  const scratchCanvas = document.getElementById("scratch-canvas");
  const scratchCtx = scratchCanvas.getContext("2d");
  const entityCanvas = document.getElementById("entity-canvas");
  const entityCtx = entityCanvas.getContext("2d");
  const fxCanvas = document.getElementById("fx-canvas");
  const fxCtx = fxCanvas.getContext("2d");
  const runnerCanvas = document.getElementById("runner-canvas");
  const runnerCtx = runnerCanvas.getContext("2d");

  const veil = document.getElementById("veil");
  const retryScreen = document.getElementById("retry-screen");
  const retryBtn = document.getElementById("retry-btn");
  const progressFill = document.getElementById("subtle-progress-fill");

  const phases = {
    1: document.getElementById("phase-1"),
    2: document.getElementById("phase-2"),
    3: document.getElementById("phase-3"),
    5: document.getElementById("phase-5"),
    6: document.getElementById("phase-6"),
  };

  function resizeAll() {
    W = window.innerWidth;
    H = window.innerHeight;
    [snowCanvas, scratchCanvas, entityCanvas, fxCanvas, runnerCanvas].forEach((c) => {
      const pixelScene = c === entityCanvas || c === runnerCanvas;
      const scale = Math.max(Math.min(W/300,H/200),W/560,H/700);
      c.width = pixelScene ? Math.max(160,Math.round(W/scale)) : Math.floor(W * DPR);
      c.height = pixelScene ? Math.max(160,Math.round(H/scale)) : Math.floor(H * DPR);
      c.style.width = `${W}px`;
      c.style.height = `${H}px`;
      const ctx = c.getContext("2d");
      ctx.setTransform(pixelScene ? 1 : DPR, 0, 0, pixelScene ? 1 : DPR, 0, 0);
      ctx.imageSmoothingEnabled = false;
    });
  }
  resizeAll();
  window.addEventListener("resize", resizeAll);

  let currentPhase = 1;
  const interaction={busy:false};
  function lock(phase) {
    if(currentPhase!==phase || interaction.busy) return false;
    interaction.busy=true; return true;
  }
  function unlock() { interaction.busy=false; }
  function setPhase(n) {
    Object.values(phases).forEach((el) => el.classList.remove("active"));
    if (phases[n]) phases[n].classList.add("active");
    currentPhase = n;
    unlock();
    window.FrostSound.setScene(n===1?"intro":n<=3?"snow":n===4?"reveal":n===5?"game":"final");
  }

  /* =========================================================
     SHARED PIXEL SHARDS, TEXT SHATTER & CRACKS
  ========================================================= */
  // One bounded, time-based pixel system for impact and lettering.
  const pxParticles=[];
  let fxLast=0, fxDrawn=false;
  function pixel(x,y,vx,vy,color,size=3,delay=0) {
    if(pxParticles.length>=500) pxParticles.shift();
    pxParticles.push({x,y,vx,vy,color,size,delay,life:.55+Math.random()*.3});
  }
  function spawnPixelBurst(x,y,count=12,color="#d8f0ff",spread=5) {
    for(let i=0;i<Math.min(count,24);i++) {
      const a=Math.random()*Math.PI*2, speed=30+Math.random()*spread*17;
      pixel(x+(Math.random()-.5)*8,y+(Math.random()-.5)*6,
        Math.cos(a)*speed,Math.sin(a)*speed-45,color,i%4?3:4,i*.003);
    }
  }
  function shatterElementToPixels(el,color="#d8f0ff") {
    if(!el) return;
    const bounds=el.getBoundingClientRect(), center=bounds.left+bounds.width/2;
    // Rasterize each actual glyph at the same coarse pixel scale.
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    const glyph=document.createElement("canvas"), gc=glyph.getContext("2d",{willReadFrequently:true});
    let node,order=0;
    while((node=walker.nextNode())) {
      const style=getComputedStyle(node.parentElement);
      for(let i=0;i<node.length;i++) {
        const ch=node.textContent[i]; if(!ch.trim()) continue;
        const range=document.createRange(); range.setStart(node,i); range.setEnd(node,i+1);
        const r=range.getBoundingClientRect(); if(!r.width||!r.height) continue;
        const unit=3; glyph.width=Math.ceil(r.width/unit)+2; glyph.height=Math.ceil(r.height/unit)+2;
        gc.setTransform(1/unit,0,0,1/unit,0,0);
        gc.font=style.fontWeight+" "+style.fontSize+" "+style.fontFamily;
        gc.textBaseline="top"; gc.fillStyle="#fff"; gc.fillText(ch,0,0);
        const data=gc.getImageData(0,0,glyph.width,glyph.height).data;
        for(let y=0;y<glyph.height;y++) for(let x=0;x<glyph.width;x++) {
          if(data[(y*glyph.width+x)*4+3]<95) continue;
          const dir=r.left+r.width/2-center;
          pixel(r.left+x*unit,r.top+y*unit,dir*.9+(Math.random()-.5)*65,-55-Math.random()*95,
            color,3,Math.min(.18,order*.012));
        }
        order++;
      }
    }
  }
  function spawnIceButtonShards(cx,cy,w,h) {
    for(let i=0;i<42;i++) {
      const dx=(Math.random()-.5)*w*.85,dy=(Math.random()-.5)*h*.8;
      pixel(cx+dx,cy+dy,dx*2+btnPhys.vx*.35+(Math.random()-.5)*80,
        dy*2+btnPhys.vy*.25-55,i%3?"#a9d3e5":"#edf8f5",i%4?4:6,i*.002);
    }
  }
  function updateFX(now) {
    if(!pxParticles.length&&!fxDrawn) { fxLast=now; return; }
    const dt=Math.min(.05,Math.max(0,(now-fxLast)/1000)); fxLast=now;
    fxCtx.clearRect(0,0,W,H); fxDrawn=!!pxParticles.length;
    for(let i=pxParticles.length-1;i>=0;i--) {
      const p=pxParticles[i];
      if(p.delay>0) { p.delay-=dt; continue; }
      p.life-=dt;
      if(p.life<=0||p.y>H+20) { pxParticles.splice(i,1); continue; }
      p.vy+=235*dt; p.vx*=Math.exp(-1.8*dt); p.x+=p.vx*dt; p.y+=p.vy*dt;
      const x=Math.round(p.x/2)*2,y=Math.round(p.y/2)*2;
      fxCtx.globalAlpha=Math.min(1,p.life*3);
      fxCtx.fillStyle=p.color; fxCtx.fillRect(x,y,p.size,p.size);
      if(p.size>3) { fxCtx.fillStyle="#edf8f5"; fxCtx.fillRect(x,y,2,1); }
    }
    fxCtx.globalAlpha=1;
  }

  /* =========================================================
     PHASE 01 — FALLING FROM ABSOLUTE TOP + SHATTER
  ========================================================= */
  const iceWrapper = document.getElementById("ice-wrapper");
  const iceBtn = document.getElementById("ice-btn");
  const iceCracks = document.getElementById("ice-cracks");

  const ICE_CLICKS_REQUIRED = 30;
  let iceActive = false;
  let iceClicks = 0;

  const btnPhys = {
    x: W / 2,
    y: -180,
    vx: 0,
    vy: 0,
    rot: -0.25,
    vrot: 0.04,
    w: 180,
    h: 76,
    scaleX: 1,
    scaleY: 1,
    scaleVx: 0,
    scaleVy: 0,
    gx: 0,
    gy: 0.78,
  };

  function enableGyro() {
    if (typeof DeviceOrientationEvent === "undefined") return;
    const handler = (e) => {
      if (e.gamma === null || e.beta === null) return;
      btnPhys.gx = Math.max(-45, Math.min(45, e.gamma)) / 45;
      btnPhys.gy = 0.78 + Math.max(-45, Math.min(45, e.beta - 35)) / 45 * 0.30;
    };
    if (typeof DeviceOrientationEvent.requestPermission === "function") {
      DeviceOrientationEvent.requestPermission()
        .then((res) => { if (res === "granted") window.addEventListener("deviceorientation", handler); })
        .catch(() => {});
    } else {
      window.addEventListener("deviceorientation", handler);
    }
  }

  function startIceEntrance() {
    Object.assign(btnPhys,{x:W/2,y:-100,vx:35,vy:150,rot:-.22,vrot:1.4});
    iceWrapper.style.opacity="1"; iceActive=true;
  }
  setTimeout(startIceEntrance,1800);

  function addIceCrackLine() {
    const x=12+Math.floor(Math.random()*75)*2,y=8+Math.floor(Math.random()*30)*2;
    const dx=Math.random()>.5?1:-1;
    const path=document.createElementNS("http://www.w3.org/2000/svg","path");
    path.setAttribute("d","M"+x+" "+y+"h"+(dx*6)+"v4h"+(dx*5)+"v6h"+(dx*4)+
      " M"+(x+dx*6)+" "+(y+4)+"h"+(-dx*4)+"v4");
    path.setAttribute("fill","none"); path.setAttribute("stroke","#355675");
    path.setAttribute("stroke-width","2"); iceCracks.appendChild(path);
  }

  let iceLast=0, iceAcc=0, groundedIce=false;
  function updateIcePhysics(now) {
    const dt=iceLast?Math.min(.05,(now-iceLast)/1000):0; iceLast=now;
    if(!iceActive)return;
    iceAcc+=dt;
    const p=btnPhys, step=1/120;
    while(iceAcc>=step) {
      iceAcc-=step;
      const floor=H-28, hw=Math.min(p.w/2,Math.max(15,W/2-10)), hh=p.h/2;
      p.gx=Math.max(-1,Math.min(1,p.gx));
      p.vx=(p.vx+p.gx*420*step)*Math.exp(-.55*step);
      p.vy+=Math.max(350,p.gy*1400)*step;
      p.x+=p.vx*step; p.y+=p.vy*step;
      p.rot+=p.vrot*step; p.vrot*=Math.exp(-1.5*step);
      const halfY=Math.abs(Math.cos(p.rot))*hh+Math.abs(Math.sin(p.rot))*hw;
      groundedIce=false;
      if(p.y+halfY>=floor && p.vy>=0) {
        p.y=floor-halfY; groundedIce=true;
        const impact=p.vy;
        if(impact>65) {
          p.vy=-impact*.84;
          p.scaleVx+=Math.min(3,impact/180); p.scaleVy-=Math.min(3,impact/180);
          p.vrot+=Math.max(-4,Math.min(4,p.vx*.018))+Math.sin(p.rot)*2;
        } else { p.vy=0; p.vrot-=p.rot*18*step; p.vrot*=Math.exp(-9*step); }
        p.vx*=.91;
      }
      if(p.x<hw+8||p.x>W-hw-8) {
        p.x=Math.max(hw+8,Math.min(W-hw-8,p.x));
        p.vx*=-.78; p.vrot+=p.vx*.018;
      }
      const base=1-iceClicks/ICE_CLICKS_REQUIRED*.12;
      p.scaleVx+=((base-p.scaleX)*115-p.scaleVx*9)*step;
      p.scaleVy+=((base-p.scaleY)*115-p.scaleVy*9)*step;
      p.scaleX=Math.max(.55,Math.min(1.5,p.scaleX+p.scaleVx*step));
      p.scaleY=Math.max(.55,Math.min(1.5,p.scaleY+p.scaleVy*step));
    }
    const speed=Math.hypot(p.vx,p.vy);
    iceWrapper.style.setProperty("--trail-x",(-Math.max(-12,Math.min(12,p.vx*.025)))+"px");
    iceWrapper.style.setProperty("--trail-y",(-Math.max(-14,Math.min(14,p.vy*.025)))+"px");
    iceWrapper.style.setProperty("--trail-alpha",String(Math.min(.23,Math.max(0,(speed-100)/2200))));
    iceWrapper.style.transform="translate3d("+Math.round(p.x-p.w/2)+"px,"+Math.round(p.y-p.h/2)+"px,0) rotate("+Math.round(p.rot*40)/40+"rad) scale("+p.scaleX+","+p.scaleY+")";
  }

  let lastIceHit=-Infinity;
  function hitIce() {
    if (!iceActive || iceClicks >= ICE_CLICKS_REQUIRED) return;
    const now=performance.now();
    if(now-lastIceHit<110) return;
    lastIceHit=now;
    if (iceClicks === 0) enableGyro();

    iceClicks++;
    btnPhys.vy = -(520 + Math.random() * 90);
    btnPhys.vx = (Math.random() - 0.5) * 180;
    btnPhys.vrot = (Math.random() - 0.5) * 5;
    btnPhys.scaleVx += 3.2;
    btnPhys.scaleVy -= 3.2;

    addIceCrackLine();
    window.FrostSound.play("crack"); window.FrostSound.play("ice");
    spawnPixelBurst(btnPhys.x, btnPhys.y, 10, "#e2f5ff", 5);

    if (iceClicks >= ICE_CLICKS_REQUIRED) {
      iceActive = false;
      window.FrostSound.prepareMusic();

      spawnIceButtonShards(btnPhys.x, btnPhys.y, btnPhys.w, btnPhys.h);
      window.FrostSound.play("shatter");
      window.FrostSound.fadeMusic(220,560);
      iceWrapper.style.opacity = "0";
      setTimeout(() => {
        setPhase(2);
        startSnowPhase();
      }, 850);
    }
  }
  iceBtn.addEventListener("pointerdown",hitIce);
  iceBtn.addEventListener("click",e=>{ if(e.detail===0) hitIce(); });

  /* =========================================================
     PHASE 02 & 03 — TOP-DOWN PIXEL SNOWFALL + SHATTER TRANSITIONS
  ========================================================= */
  const snowflakes = [];
  let snowActive = false;
  let snowDrawn = false;
  let snowTargetCount = 12;
  let snowSpawnTimer = 0;
  let snowSpeedMult = 0.55;
  let snowCoverAlpha = 0;
  let snowConsuming = false;

  function spawnTopSnowflake() {
    const depth = 0.45 + Math.random() * 0.85;
    snowflakes.push({
      x: Math.random() * W,
      y: -6 - Math.random() * 24, // Strictly from the top
      size: depth > 1 ? 3 : depth > 0.7 ? 2 : 1,
      vy: (0.45 + Math.random() * 0.9) * depth,
      vx: (Math.random() - 0.5) * 0.35,
      wobble: Math.random() * Math.PI * 2,
      alpha: 0.35 + depth * 0.45,
      color: Math.random() > 0.35 ? "#e9f6ff" : "#a8d8ff",
    });
  }

  function updateSnow() {
    if (!snowActive) {
      if (snowDrawn) { snowCtx.clearRect(0, 0, W, H); snowDrawn=false; }
      return;
    }
    snowCtx.clearRect(0, 0, W, H);
    snowDrawn=true;

    // Gradually introduce snowflakes from the top
    snowSpawnTimer++;
    if (snowflakes.length < snowTargetCount && snowSpawnTimer % 4 === 0) {
      spawnTopSnowflake();
    }

    for (let i = 0; i < snowflakes.length; i++) {
      const f = snowflakes[i];
      f.wobble += 0.02 * snowSpeedMult;
      f.y += f.vy * snowSpeedMult;
      f.x += (f.vx + Math.sin(f.wobble) * 0.25) * snowSpeedMult;

      if (f.y > H + 10) {
        f.y = -6;
        f.x = Math.random() * W;
      }
      if (f.x < -8) f.x = W + 8;
      if (f.x > W + 8) f.x = -8;

      snowCtx.globalAlpha = f.alpha;
      snowCtx.fillStyle = f.color;
      snowCtx.fillRect(Math.round(f.x), Math.round(f.y), f.size, f.size);
    }
    snowCtx.globalAlpha = 1;

    if (snowConsuming) {
      snowCoverAlpha = Math.min(1, snowCoverAlpha + 0.009);
      snowCtx.fillStyle = `rgba(218, 234, 248, ${snowCoverAlpha})`;
      snowCtx.fillRect(0, 0, W, H);
      if (snowCoverAlpha >= 1) {
        snowConsuming = false;
        beginPhase4();
      }
    }
  }

  const p2Question = document.getElementById("p2-question");
  const btnYes = document.getElementById("btn-yes");
  const btnNo = document.getElementById("btn-no");

  function startSnowPhase() {
    snowActive = true;
    snowTargetCount = 140;
    snowSpeedMult = 0.65;
    setTimeout(() => p2Question.classList.add("visible"), 2200);
    setTimeout(() => {
      btnYes.classList.add("formed");
      btnNo.classList.add("formed");
      btnYes.disabled=false; btnNo.disabled=false;
      window.FrostSound.play("snow");
    }, 3800);
  }

  let noContinued=false;
  function chooseInitial(button) {
    if(!lock(2)) return;
    btnYes.disabled=true; btnNo.disabled=true;
    const other=button===btnYes?btnNo:btnYes;
    button.classList.add("chosen");
    window.FrostSound.play("select");
    shatterElementToPixels(other);
    const r=other.getBoundingClientRect();
    spawnPixelBurst(r.left+r.width/2,r.top+r.height/2,24,"#b8dcea",9);
    other.classList.add("shattering");
    setTimeout(()=>{other.style.visibility="hidden";},340);
    window.FrostSound.play("shatter");
    if(button===btnNo && !noContinued) {
      setTimeout(()=>{
        shatterElementToPixels(p2Question); p2Question.style.opacity="0";
      },380);
      setTimeout(()=>{
        p2Question.textContent="then why did you come this far?";
        p2Question.style.opacity="1";
        btnNo.textContent="CONTINUE"; btnNo.classList.remove("chosen");
        noContinued=true; btnNo.disabled=false; unlock();
      },850);
    } else {
      setTimeout(()=>{
        shatterElementToPixels(p2Question); shatterElementToPixels(button);
        button.style.visibility="hidden";
      },350);
      setTimeout(()=>{setPhase(3);showQuestion(0);},850);
    }
  }
  btnYes.addEventListener("click",()=>chooseInitial(btnYes));
  btnNo.addEventListener("click",()=>chooseInitial(btnNo));

  const questions = window.EXPERIENCE_CONTENT.questions;

  const qContainer = document.getElementById("q-container");
  const qText = document.getElementById("q-text");
  const qOptions = document.getElementById("q-options");

  function applySnowProgression(idx) {
    const qNum = idx + 1;
    if (qNum === 1) { snowSpeedMult = 0.7; snowTargetCount = 150; }
    else if (qNum <= 3) { snowSpeedMult = 1.4; snowTargetCount = 210; }
    else if (qNum <= 6) { snowSpeedMult = 2.6; snowTargetCount = 310; }
    else if (qNum <= 9) { snowSpeedMult = 4.4; snowTargetCount = 460; }
    else { snowSpeedMult = 6.5; snowTargetCount = 620; }
  }

  function showQuestion(idx) {
    applySnowProgression(idx);
    const data = questions[idx];
    qText.textContent = data.q;
    qOptions.innerHTML = "";
    qContainer.style.opacity = "1";

    data.opts.forEach((label) => {
      const b = document.createElement("button");
      b.className = "q-opt";
      b.type = "button";
      b.textContent = label;
      b.addEventListener("click", () => {
        if(!lock(3)) return;
        window.FrostSound.play("select"); window.FrostSound.play("shatter");
        for(const option of qOptions.children) option.disabled=true;
        // Ice-shatter transition before next question
        shatterElementToPixels(qText, "#e8f6ff", 75);
        shatterElementToPixels(b, "#b9e0ff", 35);
        qContainer.style.opacity = "0";
        setTimeout(() => {
          if (idx + 1 < questions.length) {
            showQuestion(idx + 1);
            unlock();
          } else {
            snowConsuming = true;
            window.FrostSound.play("sweep");
          }
        }, 650);
      });
      qOptions.appendChild(b);
    });
  }

  // Phase 04: erase the snow, then hand off to the pixel encounter.
  let scratching = false, scratchActive = false, cleared = false;
  let lastScratch = null;
  const marks = [];
  const cells = new Uint8Array(64 * 36);
  function paintFrost() {
    scratchCtx.globalCompositeOperation = "source-over";
    scratchCtx.fillStyle = "#dceaf6"; scratchCtx.fillRect(0,0,W,H);
    for(let y=0;y<H;y+=8) for(let x=0;x<W;x+=8) {
      if(((x*13+y*7)%23)<5) {
        scratchCtx.fillStyle = (x+y)%3 ? "#c9dce9" : "#f1f7fc";
        scratchCtx.fillRect(x,y,3,3);
      }
    }
    // Stepped ice crystals, clustered along the edges of the frost sheet.
    for(let i=0;i<32;i++) {
      const x=(i*137.5)%W, y=i%2?H-(i*31%Math.max(30,H*.22)):(i*43%Math.max(30,H*.22));
      for(let j=0;j<7;j++) {
        scratchCtx.fillStyle=j<3?"#f4faf8":"#b1cbdc";
        scratchCtx.fillRect(Math.round(x+j*3),Math.round(y-j*3),4,4);
        if(j>2) scratchCtx.fillRect(Math.round(x-j*2),Math.round(y-j*3),3,3);
      }
    }
    const stamp=document.createElement("canvas"); stamp.width=150; stamp.height=24;
    const sc=stamp.getContext("2d");
    sc.fillStyle="#789bb3"; sc.fillRect(0,0,150,24);
    sc.fillStyle="#e7f3f3"; sc.fillRect(2,2,146,20);
    sc.fillStyle="#38546d"; sc.font="bold 12px monospace"; sc.textAlign="center";
    sc.fillText("WIPE THE SNOW",75,16);
    scratchCtx.imageSmoothingEnabled=false;
    const sw=Math.min(W*.72,300), sh=sw*24/150;
    scratchCtx.drawImage(stamp,(W-sw)/2,(H-sh)/2,sw,sh);
    scratchCtx.globalCompositeOperation = "destination-out";
    for(const m of marks) {
      scratchCtx.beginPath(); scratchCtx.arc(m.x*W,m.y*H,Math.min(W,H)*m.r,0,Math.PI*2); scratchCtx.fill();
    }
    scratchCtx.globalCompositeOperation = "source-over";
  }
  function beginPhase4() {
    snowActive=false; snowCtx.clearRect(0,0,W,H); setPhase(4);
    marks.length=0; cells.fill(0); cleared=false; scratchActive=true; lastScratch=null;
    paintFrost(); scratchCanvas.style.opacity="1"; scratchCanvas.style.pointerEvents="auto";
    window.FrostSound.play("snow");
  }
  function eraseSnow(x,y) {
    if(!scratchActive || cleared) return;
    window.FrostSound.play("snow");
    const r=Math.max(38,Math.min(88,Math.min(W,H)*.13));
    const prev=lastScratch || {x,y};
    const steps=Math.max(1,Math.ceil(Math.hypot(x-prev.x,y-prev.y)/(r*.35)));
    scratchCtx.globalCompositeOperation="destination-out";
    for(let i=1;i<=steps;i++) {
      const px=prev.x+(x-prev.x)*i/steps, py=prev.y+(y-prev.y)*i/steps;
      scratchCtx.beginPath(); scratchCtx.arc(px,py,r,0,Math.PI*2); scratchCtx.fill();
      marks.push({x:px/W,y:py/H,r:r/Math.min(W,H)});
      for(let cy=0;cy<36;cy++) for(let cx=0;cx<64;cx++) {
        const dx=(cx+.5)*W/64-px, dy=(cy+.5)*H/36-py;
        if(dx*dx+dy*dy<r*r) cells[cy*64+cx]=1;
      }
    }
    scratchCtx.globalCompositeOperation="source-over"; lastScratch={x,y};
    if(cells.reduce((a,b)=>a+b,0)/cells.length>=.72) {
      cleared=true; scratchActive=false; scratching=false;
      scratchCanvas.style.pointerEvents="none"; scratchCanvas.style.opacity="0";
      entityCanvas.style.opacity="1";
      PixelChase.reveal(entityCanvas, () => {
        entityCanvas.style.opacity="0"; runnerCanvas.style.opacity="1"; setPhase(5);
        PixelChase.start(runnerCanvas, () => {
          veil.classList.add("on");
          setTimeout(() => {
            runnerCanvas.style.opacity="0"; setPhase(6); beginPhase6Final();
            setTimeout(()=>veil.classList.remove("on"),500);
          },500);
        });
      });
    }
  }
  scratchCanvas.addEventListener("pointerdown",e=>{
    if(!scratchActive) return;
    e.preventDefault(); scratching=true; lastScratch=null;
    scratchCanvas.setPointerCapture(e.pointerId); eraseSnow(e.clientX,e.clientY);
  });
  scratchCanvas.addEventListener("pointermove",e=>{
    if(scratching) { e.preventDefault(); eraseSnow(e.clientX,e.clientY); }
  });
  const stopScratch=()=>{ scratching=false; lastScratch=null; };
  scratchCanvas.addEventListener("pointerup",stopScratch);
  scratchCanvas.addEventListener("pointercancel",stopScratch);
  window.addEventListener("resize",()=>{ if(scratchActive) paintFrost(); });
  /* =========================================================
     PHASE 06 — FINAL MESSAGE
  ========================================================= */
  const finalTitle = document.getElementById("final-title");
  const whisperLayer = document.getElementById("whisper-layer");

  function beginPhase6Final() {
    window.FrostSound.play("page");
    const text = window.EXPERIENCE_CONTENT.finalNote.title;
    finalTitle.setAttribute("aria-label",text);
    finalTitle.innerHTML = "";
    [...text].forEach((ch, idx) => {
      const span = document.createElement("span");
      span.className = "final-char";
      span.textContent = ch === " " ? "\u00A0" : ch;
      finalTitle.appendChild(span);
      setTimeout(() => span.classList.add("show"), 650 + idx * 85);
    });

    const whispers = window.EXPERIENCE_CONTENT.finalNote.lines;

    whispers.forEach((w) => {
      const el = document.createElement("div");
      el.className = "whisper";
      el.textContent = w.txt;
      whisperLayer.appendChild(el);
      setTimeout(() => { el.classList.add("show"); }, w.d ?? (2000+whispers.indexOf(w)*650));
    });
  }

  /* =========================================================
     MAIN LOOP
  ========================================================= */
  const world=document.getElementById("world-canvas");
  let lastWorld=-100;
  function loop(now) {
    if(currentPhase!==5 && now-lastWorld>=33) {
      PixelChase.paintBackdrop(world,now/1000,currentPhase); lastWorld=now;
    }
    updateIcePhysics(now);
    updateSnow();
    PixelChase.frame(now);
    updateFX(now);

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
