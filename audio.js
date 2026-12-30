/* Original, locally synthesized sound design. No external recordings or autoplay. */
(() => {
  "use strict";
  let ctx,master,ambience,noise,scene="intro",muted=false,volume=.82,voices=0;
  let resuming=false, lastError="", queued=[];
  const recent=new Map();
  const config=window.EXPERIENCE_CONTENT;
  let music=null, fadeId=0, musicStarted=false, wantsMusic=false, pending=false, fadeRequest=null, musicError="";
  // Native playback also works on file:// pages, where a Web Audio media
  // source can be silenced by the browser's origin restrictions.
  function ensureMusic() {
    if(!config.soundtrackSrc || music) return;
    music=new Audio();
    music.preload="auto"; music.loop=true; music.volume=0;
    music.addEventListener("error",()=>{musicError="Media error "+(music.error?.code||"unknown");});
    music.src=config.soundtrackSrc;
    music.load();
  }
  ensureMusic();
  function prepareMusic() {
    if(!config.soundtrackSrc || musicStarted || pending) return;
    ensureMusic();
    wantsMusic=true; pending=true;
    let attempt;
    try {attempt=music.play();} catch(error) {pending=false;musicError=String(error);return;}
    if(attempt && typeof attempt.then==="function")
      attempt.then(()=>{
        musicStarted=true;pending=false;musicError="";
        if(fadeRequest) {
          const {at,duration}=fadeRequest;fadeRequest=null;
          fadeMusic(Math.max(0,at-performance.now()),duration);
        }
      }).catch(error=>{musicStarted=false;pending=false;musicError=String(error);});
    else {musicStarted=true;pending=false;}
  }
  function fadeMusic(delay=220,duration=560) {
    if(!config.soundtrackSrc) return;
    wantsMusic=true;
    if(!musicStarted) {fadeRequest={at:performance.now()+delay,duration};return;}
    if(fadeId) cancelAnimationFrame(fadeId);
    const start=performance.now()+delay, level=Math.max(0,Math.min(1,config.soundtrackVolume??.55));
    function tick(now) {
      const t=Math.max(0,Math.min(1,(now-start)/duration));
      if(music) music.volume=level*t*t*(3-2*t);
      fadeId=t<1?requestAnimationFrame(tick):0;
    }
    fadeId=requestAnimationFrame(tick);
  }
  function retryMusic() { if(wantsMusic && !musicStarted) prepareMusic(); }
  for(const event of ["pointerdown","pointerup","touchend","click","keydown"])
    document.addEventListener(event,retryMusic,true);
  const presets={
    pulse:[.34,520,1800,.08,240,720], ward:[.48,1200,700,.07,480,320],
    charge:[.48,300,950,.09,75,155], laser:[.4,2300,420,.10,680,95], fire:[.32,700,180,.11,150,55],
    ice:[.09,1100,1700,.065,950,720], crack:[.17,2200,620,.12,410,190],
    shatter:[.62,3100,420,.16,1250,510], select:[.08,850,1100,.05,520,460],
    confirm:[.22,1100,1600,.065,660,880], snow:[.16,1500,800,.035,0,0],
    sweep:[.32,900,220,.05,0,0], rumble:[1.3,160,55,.15,54,38],
    creature:[.42,340,95,.10,105,63], impact:[.42,460,65,.19,84,39],
    step:[.055,480,220,.035,120,85], jump:[.19,700,1200,.07,260,430],
    land:[.19,440,140,.09,100,54], slide:[.18,1200,370,.055,0,0],
    dash:[.22,650,1800,.08,180,420], break:[.28,1800,280,.12,230,90],
    death:[.65,380,70,.12,180,46], retry:[.16,700,1100,.06,340,510],
    win:[.8,1400,2300,.07,520,780], page:[.45,950,1700,.04,660,880]
  };
  function init() {
    if(ctx && ctx.state==="closed") {ctx=null;master=null;ambience=null;noise=null;}
    if(ctx) { resumeAudio(); return; }
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio) return;
    try {
      ctx=new Audio();
      master=ctx.createGain(); master.gain.value=muted?0:volume;
      const limiter=ctx.createDynamicsCompressor();
      limiter.threshold.value=-16; limiter.ratio.value=5;
      master.connect(limiter); limiter.connect(ctx.destination);
      noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
      const samples=noise.getChannelData(0);
      let brown=0;
      for(let i=0;i<samples.length;i++) {
        brown=(brown+.025*(Math.random()*2-1))/1.025;
        samples[i]=brown*3;
      }
      const wind=ctx.createBufferSource(), lowpass=ctx.createBiquadFilter();
      wind.buffer=noise;wind.loop=true;lowpass.type="lowpass";lowpass.frequency.value=260;
      ambience=ctx.createGain();ambience.gain.value=scene==="game"?.018:scene==="reveal"?.028:0;
      wind.connect(lowpass);lowpass.connect(ambience);ambience.connect(master);wind.start();
      // Background music comes only from the configured soundtrack.
      resumeAudio();
    } catch(error) {
      lastError=String(error);
      if(ctx) { try {ctx.close().catch(()=>{});} catch(_) {} }
      ctx=null; master=null; ambience=null; noise=null;
    }
  }
  function flushSounds() {
    if(!ctx || ctx.state!=="running") return;
    const items=queued; queued=[];
    for(const item of items) if(performance.now()-item.at<650) play(item.name);
  }
  function resumeAudio() {
    if(!ctx) return;
    if(ctx.state==="running") {flushSounds();return;}
    if(ctx.state==="closed") return;
    resuming=true;
    try {
      const result=ctx.resume();
      Promise.resolve(result).then(()=>{
        resuming=false;flushSounds();
      }).catch(error=>{resuming=false;lastError=String(error);});
    } catch(error) {resuming=false;lastError=String(error);}
  }
  function setScene(name) {
    scene=name;
    if(ambience && ctx) ambience.gain.setTargetAtTime(name==="game"?.018:name==="reveal"?.028:0,ctx.currentTime,.3);
  }
  function play(name,pan=0) {
    if(!ctx||muted||!presets[name]||document.hidden) return;
    if(ctx.state!=="running") {
      queued.push({name,at:performance.now()});
      if(queued.length>8) queued.shift();
      return;
    }
    const now=ctx.currentTime, ms=performance.now();
    const gap=name==="step"?170:name==="ice"?110:name==="snow"?240:name==="select"?180:100;
    if(ms-(recent.get(name)??-10000)<gap || voices>=12) return;
    recent.set(name,ms);
    const [dur,from,to,level,low,high]=presets[name];
    const gain=ctx.createGain();
    gain.gain.setValueAtTime(.0001,now);
    gain.gain.exponentialRampToValueAtTime(Math.max(.001,level*2),now+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,now+dur);
    let spatial=null;
    if(ctx.createStereoPanner && pan) {
      spatial=ctx.createStereoPanner();spatial.pan.value=Math.max(-1,Math.min(1,pan));
      gain.connect(spatial);spatial.connect(master);
    } else gain.connect(master);
    const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter();
    src.buffer=noise; filter.type="lowpass";
    filter.frequency.setValueAtTime(from,now); filter.frequency.exponentialRampToValueAtTime(to,now+dur);
    src.connect(filter); filter.connect(gain);
    voices++;
    src.onended=()=>{voices--;src.disconnect();filter.disconnect();gain.disconnect();if(spatial)spatial.disconnect();};
    src.start(now,(Math.random()*1.8)); src.stop(now+dur+.02);
    if(low) {
      const osc=ctx.createOscillator(), tone=ctx.createGain();
      osc.type=name==="rumble"||name==="creature"?"triangle":"sine";
      osc.frequency.setValueAtTime(low,now); osc.frequency.exponentialRampToValueAtTime(high,now+dur);
      tone.gain.setValueAtTime(level*.45,now); tone.gain.exponentialRampToValueAtTime(.0001,now+dur);
      osc.connect(tone); tone.connect(master); osc.start(now); osc.stop(now+dur);
      osc.onended=()=>{osc.disconnect();tone.disconnect();};
    }
  }
  // Touch activation can arrive on release, especially in Safari and embedded browsers.
  for(const event of ["pointerdown","pointerup","touchend","click","keydown"])
    document.addEventListener(event,init,{capture:true,passive:true});
  document.addEventListener("visibilitychange",()=>{
    if(music && musicStarted) {
      if(document.hidden) music.pause();
      else music.play().catch(()=>{musicStarted=false;});
    }
    if(!ctx) return;
    if(document.hidden) ctx.suspend().catch(()=>{});
    else resumeAudio();
  });
  window.FrostSound={play,setScene,prepareMusic,fadeMusic,
    getStatus:()=>({state:ctx?.state||"not initialized",error:lastError,
      music:musicStarted?"playing":pending?"starting":"idle",musicError,
      source:music?.currentSrc||config.soundtrackSrc||""})};
})();
