/* Frostwood pursuit simulation. Positions and hitboxes use world pixels. */
(() => {
  'use strict';
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const duration=210, distance=t=>82*t+.32*t*t;
  const DASH_TIME=.78,LANTERN_TIME=.4;
  const smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v);};
  const ease=v=>{v=clamp(v,0,1);return v*v*(3-2*v);};
  const rng=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const species={
    stalker:{name:'The Stalker',color:'#ef7772'},
    lantern:{name:'The Lantern',color:'#ffc481'},
    wraith:{name:'The Wraith',color:'#9ce2dc'}
  };
  function level(seed=419) {
    const rand=rng(seed), out=[];
    let t=3, prev='';
    while(t<duration-5) {
      if(distance(t)/distance(duration)>=.94)break;
      const f=t/duration;
      const pool=f>.9?['moving','sequence','wall','spike','gap']:f<.12?['spike','gate','gap']:
        f<.3?['spike','gate','gap','bridge','drop']:
        ['spike','gate','gap','bridge','drop','moving','sequence','wall'];
      let type=pool[Math.floor(rand()*pool.length)];
      if(type===prev)type=pool[(pool.indexOf(type)+1+Math.floor(rand()*(pool.length-1)))%pool.length];
      // Gap length is scaled to the speed at the approach. Longer gaps need dash.
      const speed=82+.64*t;
      const w=type==='gap'?speed*(.38+rand()*(f>.3?.48:.20)):
        type==='bridge'?speed*.48:type==='gate'?18:type==='sequence'?32:type==='wall'?18:16;
      out.push({type,x:distance(t),w,t,phase:rand()*Math.PI*2,touched:-1,broken:false});
      prev=type;
      // A landing and recovery corridor separates obstacle groups.
      t+=Math.max(2.35,w/speed+1.65)+(1-f)*.75+rand()*.75;
      // Open encounter arenas give coordinated attacks room without trapping the runner.
      if(f>.3 && out.length%5===0)t+=3.8;
    }
    return out;
  }
  function hazardBox(o,t,px) {
    let x=o.x,y=0,w=o.w,h=16,active=!o.broken;
    const phase=o.phase||0;
    if(o.type==='gate'||o.type==='wall'){y=-11;h=20;}
    if(o.type==='wall'){x+=Math.sin(t*1.55+phase)*8;}
    if(o.type==='moving'){x+=Math.sin(t*1.8+phase)*11;h=14+Math.sin(t*2.2+phase)*3;}
    if(o.type==='sequence'){
      // A group advances in a wave, with independent rising sections.
      x+=Math.sin(t*1.55+phase)*5;h=17;
    }
    if(o.type==='drop'){
      const fall=clamp((px-(o.x-70))/45,0,1);
      y=-42+42*fall;h=13;active=active&&fall>.65;
    }
    return {x,y,w,h,active};
  }
  function hazardBoxes(o,t,px) {
    const b=hazardBox(o,t,px);
    if(o.type!=='sequence')return [b];
    return [-1,0,1].map((n)=>{
      const wave=(Math.sin(t*2.1+(o.phase||0)+n*1.8)+1)/2;
      return {...b,x:b.x+n*11,w:9,h:5+wave*15};
    });
  }
  function overlaps(p,b) {
    return !!b&&b.active!==false&&p.x+5>b.x-b.w/2&&p.x-5<b.x+b.w/2&&
      p.y-2>b.y-b.h&&p.y-(p.slide?8:17)<b.y;
  }
  class Director {
    constructor(seed=419) {
      this.rand=rng(seed^0x5a17);this.events=[];this.attacks=[];this.next=2.3;
      this.history=[];this.lastKinds={};this.serial=0;this.progress=0;this.enraged=false;
      this.rush=null;this.wraithMotion=null;
      this.actors=[
        {name:'stalker',x:-64,y:-3,joined:true,ready:true,phase:0},
        {name:'lantern',x:-175,y:-76,joined:false,ready:false,phase:1.8},
        {name:'wraith',x:0,y:0,joined:false,ready:false,phase:3.1,flip:true}
      ];
    }
    drain(){const e=this.events;this.events=[];return e;}
    observe(p){
      const last=this.history[this.history.length-1];
      if(!last||p.time-last.t>=.1){
        this.history.push({t:p.time,x:p.x,y:p.y,vy:p.vy,ground:p.grounded,dash:p.dash>0,steer:p.steer||0});
        if(this.history.length>35)this.history.shift();
      }
    }
    habits(){
      const h=this.history,n=Math.max(1,h.length);
      return {jump:h.filter(v=>!v.ground).length/n,dash:h.filter(v=>v.dash).length/n,
        steer:h.reduce((s,v)=>s+v.steer,0)/n};
    }
    predict(p,dt){
      const h=this.habits(),time=p.time||0;
      let x=p.x,vx=p.vx||82,t=0;
      const steer=clamp((p.steer||0)*.8+h.steer*.2,-1,1);
      while(t<dt){
        const d=Math.min(.025,dt-t),at=time+t;
        const speed=82+.64*Math.min(duration,at)+clamp((distance(at)-x)*.45,-9,9)+
          steer*12+((p.dash||0)>t?195:0)-((p.hurt||0)>t?30:0);
        const accel=(p.dash||0)>t?4000:p.grounded?520:360;
        vx+=clamp(speed-vx,-accel*d,accel*d);x+=vx*d;t+=d;
      }
      const vy=p.vy||0,y=p.y||0,g=vy<0&&p.jumpHeld?410:541.2;
      return {x,y:Math.min(0,y+vy*dt+g*dt*dt/2)};
    }
    wraithStep(p,age,v){
      // Fixed screen position. Ease in a small vertical hover after arrival.
      const blend=smooth((age-.6)/.8);
      const x=Math.min(v.width-35,distance(duration)-24-v.left);
      return {x,y:blend*(-4+Math.sin(p.time*1.8)*2)};
    }
    view(p){
      const width=p.viewWidth||340, left=Number.isFinite(p.viewLeft)?p.viewLeft:p.x-Math.min(86,width*.23);
      return {left,width};
    }
    scale(name){return window.FrostMonsters.scaleFor(name);}
    muzzle(a,kind){
      const s=this.scale(a.name);
      if(a.name==='wraith')return {x:a.x-9*s,y:a.y-22*s};
      return {x:a.x-2*s,y:a.y-34*s};
    }
    aim(a,p,lead=0){
      const dt=a.kind==='lanternDash'?LANTERN_TIME:a.kind==='dash'?DASH_TIME:
        a.kind==='fire'?.78:.55;
      const aim=this.predict(p,dt+lead);
      a.target=aim.x;
      a.targetY=a.kind==='dash'?-3:a.kind==='lanternDash'?aim.y+21*this.scale('lantern'):aim.y;
    }
    choose(actor,p){
      const h=this.habits();
      const weights=actor.name==='stalker'?
        [['dash',2.5+h.dash*2],['spikes',2+h.jump*3]]:
        actor.name==='lantern'?[['fire',2+h.jump*2],['lanternDash',2+h.dash*3]]:
        [['beam',1]];
      let best=weights[0][0],score=-Infinity;
      for(const [kind,w] of weights){
        const v=w*(this.lastKinds[actor.name]===kind?.55:1)+this.rand()*1.6;
        if(v>score){score=v;best=kind;}
      }
      this.lastKinds[actor.name]=best;return best;
    }
    schedule(actor,p,start){
      const kind=this.choose(actor,p);
      const warn=kind==='beam'?1.65:kind==='dash'||kind==='lanternDash'?1.7:
        this.progress<.05?1.8:this.enraged?Math.max(.95,1.18-(this.progress-.9)*2):1.15+this.rand()*.25;
      const a={id:++this.serial,name:actor.name,kind,start,warn,delay:0,age:0,
        origin:actor.x,originY:actor.y,target:p.x,targetY:p.y,hit:false,variant:Math.floor(this.rand()*3)};
      a.travel=kind==='lanternDash'?LANTERN_TIME:kind==='dash'?DASH_TIME:0;
      a.duration=warn+(a.travel?a.travel+.6:1.15);
      this.aim(a,p);this.attacks.push(a);return a;
    }
    // Conservative sampled checks for normal combinations. Final rush has an open runway.
    safePlan(p,attacks){
      const planned=attacks.filter(a=>!a.hit&&!a.cancelled).map(a=>{
        if(a.age>=a.warn)return a;
        const delay=Math.max(0,a.start+a.warn-p.time),travel=a.kind==='fire'?.78:
          a.kind==='dash'?DASH_TIME:a.kind==='lanternDash'?LANTERN_TIME:.55;
        const aim=this.predict(p,Math.min(3.8,delay+travel)),v=this.view(p),s=this.scale(a.name);
        const origin=a.name==='wraith'?Math.min(v.left+v.width-35,distance(duration)-24)-9*s:
          p.x+p.vx*delay+(a.name==='stalker'?-63:-63-2*s);
        return {...a,target:aim.x,targetY:a.kind==='dash'?-3:
          a.kind==='lanternDash'?aim.y+21*s:aim.y,origin,
          originY:a.kind==='beam'?-22*s:a.kind==='dash'?-3:
            a.name==='lantern'?-76-34*s:-3};
      });
      const horizon=Math.min(5,Math.max(.5,...planned.map(a=>a.start+a.duration-p.time)));
      const speed=82+.64*Math.min(duration,p.time);
      const obstacles=(p.level||[]).filter(o=>!o.broken&&o.x+o.w/2+30>p.x&&
        o.x-o.w/2-30<p.x+(speed+210)*horizon);
      const plans=[{jump:Infinity,dash:Infinity,slide:false},{jump:Infinity,dash:Infinity,slide:true}];
      for(const at of [0,.16,.32,.5,.7,1,1.4,1.8,2.3,2.8]){
        plans.push({jump:at,dash:Infinity,slide:false},{jump:Infinity,dash:at,slide:false},
          {jump:at,dash:at+.3,slide:false});
      }
      for(const plan of plans){
        let x=p.x,y=p.y,vy=p.vy,ground=p.grounded,usedJump=false,usedDash=false;
        let dash=p.dash||0,immune=p.invulnerable||0,ok=true;
        for(let t=.025;t<=horizon+.0125;t+=.025){
          if(!usedDash&&t>=plan.dash&&p.dashCooldown<=t){dash=.26;usedDash=true;}
          if(!usedJump&&t>=plan.jump&&ground){vy=-205;ground=false;usedJump=true;}
          x+=(speed+(dash>0?195:0))*.025;
          vy=Math.min(250,vy+(vy<0?410:541.2)*.025);
          const old=y;y+=vy*.025;let solid=true,surface=0;
          for(const o of obstacles)if((o.type==='gap'||o.type==='bridge')&&
            x>=o.x-o.w/2&&x<=o.x+o.w/2){
            solid=o.type==='bridge'&&(o.touched<0||p.time+t-o.touched<.55);
            if(solid)surface=-3;
          }
          if(solid&&vy>=0&&old<=surface+4&&y>=surface){y=surface;vy=0;ground=true;}
          else ground=false;
          if(y>65){ok=false;break;}
          const body={x,y,slide:plan.slide&&ground};
          if(dash<=0&&immune<=0){
            if(obstacles.some(o=>!['gap','bridge'].includes(o.type)&&
              hazardBoxes(o,p.time+t,x).some(b=>overlaps(body,b)))||
              planned.some(a=>{
                const q={...a,age:Math.max(0,p.time+t-a.start)};
                if(q.kind==='beam'){
                  const v=this.view(p),w=this.actors[2];
                  q.origin=Math.min(x-(p.x-v.left)+v.width-35,distance(duration)-24)-9*this.scale('wraith');
                  q.originY=w.y-22*this.scale('wraith');
                  return [-6,-4,-2].some(y=>this.boxes({...q,originY:y-22*this.scale('wraith')},p.time+t).some(b=>overlaps(body,b)));
                }
                return this.boxes(q,p.time+t).some(b=>overlaps(body,b));
              })){ok=false;break;}
          }
          dash=Math.max(0,dash-.025);immune=Math.max(0,immune-.025);
        }
        if(ok)return true;
      }
      return false;
    }
    lanternFlight(a,elapsed,returnX,returnY){
      if(elapsed<LANTERN_TIME){
        const u=smooth(elapsed/LANTERN_TIME),drop=smooth((u-.65)/.35);
        return {x:a.origin+(a.target-a.origin)*u,
          y:a.originY+(a.targetY-a.originY)*drop-8*Math.sin(Math.PI*u)};
      }
      const t=elapsed-LANTERN_TIME;
      if(t<.18){
        const u=smooth(t/.18);
        return {x:a.target,y:a.targetY+(a.originY-20-a.targetY)*u};
      }
      const u=smooth((t-.18)/.37);
      return {x:a.target+(returnX-a.target)*u,
        y:a.originY-20+(returnY-a.originY+20)*u};
    }
    updateActors(dt,p){
      const v=this.view(p),slots=[{x:-63,y:-3},{x:-63,y:-76}];
      for(let i=0;i<3;i++){
        const a=this.actors[i],join=this.progress>=[0,.3,.75][i];
        if(join&&!a.joined){
          a.joined=true;a.joinTime=p.time;a.ready=false;this.events.push('join');
        }
        if(!a.joined)continue;
        const age=a.joinTime===undefined?100:p.time-a.joinTime;
        const attack=this.attacks.find(q=>q.name===a.name&&q.age>0&&!q.cancelled&&q.age<q.duration);
        if(i===2){
          const motion=this.wraithStep(p,age,v);
          a.x=v.left+motion.x;a.y=motion.y;a.flip=true;a.ready=age>=1.6;
          a.opacity=clamp((distance(duration)-p.x)/85,0,1);
          continue;
        }
        const slot=slots[i];
        if(i===1&&age<1.25){
          const u=smooth(age/1.25);
          a.x=p.x-175+(slot.x+175)*u;a.y=slot.y-10*Math.sin(Math.PI*u);
          continue;
        }
        if(i===1)a.ready=age>=1.25;
        let tx=p.x+slot.x,ty=slot.y+Math.sin(p.time*(i?3.1:1.7)+a.phase)*(i?3:2);
        if(this.rush){
          const retreat=this.rush.retreat||0;tx-=210*retreat;
        }
        const elapsed=attack?attack.age-attack.warn:0;
        if(attack&&attack.kind==='dash'&&elapsed<0)
          ty-=6*smooth(attack.age/attack.warn);
        if(attack&&['dash','lanternDash'].includes(attack.kind)&&elapsed>=0){
          const lantern=attack.kind==='lanternDash',travel=lantern?LANTERN_TIME:DASH_TIME,recover=.6;
          if(lantern&&elapsed<travel+recover){
            const pos=this.lanternFlight(attack,elapsed,tx,ty);
            a.x=pos.x;a.y=pos.y;continue;
          }
          if(!lantern&&elapsed<travel){
            const u=smooth(elapsed/travel);
            a.x=attack.origin+(attack.target-attack.origin)*u;
            a.y=attack.originY+(attack.targetY-attack.originY)*u;continue;
          }
          if(!lantern&&elapsed<travel+recover){
            const u=smooth((elapsed-travel)/recover);
            a.x=attack.target+(tx-attack.target)*u;
            a.y=attack.targetY+(ty-attack.targetY)*u;continue;
          }
        }
        a.x+=clamp(tx-a.x,-720*dt,720*dt);a.y+=clamp(ty-a.y,-360*dt,360*dt);
      }
    }
    startRush(p){
      const v=this.view(p);
      this.rush={phase:'wind',age:0,pass:0,dir:-1,screenX:v.width-35,y:-4,
        duration:1.15,wait:0,trail:[],trailNext:0,retreat:0,hit:false};
      this.attacks=[];
    }
    stepRush(dt,p){
      const r=this.rush,w=this.actors[2],v=this.view(p),right=v.width+35,left=-35;
      const home=dir=>dir<0?v.width-35:35,start=dir=>dir<0?right:left,end=dir=>dir<0?left:right;
      r.age+=dt;r.retreat=clamp(r.retreat+dt/.5,0,1);
      if(r.phase==='pause'&&r.age>=r.wait-.8){
        r.phase='wind';r.age=0;r.dir=r.pass%2===0?-1:1;r.screenX=home(r.dir);
      }else if(r.phase==='wind'){
        // Pull back beyond the starting edge before crossing.
        r.screenX=home(r.dir)+(start(r.dir)-home(r.dir))*smooth((r.age-.55)/.25);
        if(r.age>=.8){
          r.screenX=start(r.dir);r.phase='dash';r.age=0;r.hit=false;
        }
      }else if(r.phase==='dash'){
        const u=Math.min(1,r.age/r.duration);
        r.screenX=start(r.dir)+(end(r.dir)-start(r.dir))*u;
        if(p.time>=r.trailNext){
          r.trail.push({x:Math.min(v.left+r.screenX,distance(duration)-24),y:r.y,flip:r.dir<0,t:p.time});
          r.trailNext=p.time+.04;
        }
        const b=this.rushBox(p,r);
        if(!r.hit&&overlaps(p,b)){r.hit=true;p.damage('wraith dash');}
        if(r.age>=r.duration){
          r.pass++;r.age=0;
          if(r.pass>=4)r.phase='done';
          else {
            r.phase='pause';
            // Wait includes the next 0.8-second tell. Reserve enough runway
            // for every remaining crossing even at maximum sustained pace.
            const remaining=4-r.pass,budget=(distance(duration)-p.x-40)/270;
            const maxWait=clamp(budget-remaining*r.duration-(remaining-1)*2,2,4);
            r.wait=2+this.rand()*(maxWait-2);
          }
        }
      }
      r.trail=r.trail.filter(q=>p.time-q.t<.12);
      w.x=Math.min(v.left+r.screenX,distance(duration)-24);w.y=r.y;w.flip=r.dir<0;
      w.opacity=r.phase==='done'||r.phase==='pause'?0:
        r.phase==='wind'&&r.pass>0?smooth(r.age/.12):1;
      // Let the other pursuers clear the entry lane before showing the wraith.
      if(r.pass===0&&r.phase==='wind'){
        const gap=Math.abs(w.x-this.actors[0].x);
        w.opacity*=smooth((gap-55)/20);
      }
    }
    rushBox(p,r=this.rush){
      const v=this.view(p),s=this.scale('wraith');
      return {x:v.left+r.screenX,y:r.y-2,w:28*s,h:33*s,active:true};
    }
    step(dt,p){
      this.observe(p);this.progress=clamp(p.x/distance(duration),0,1);this.enraged=this.progress>=.9;
      if(this.progress>=.875&&!this.rush)this.startRush(p);
      // The gate ends the encounter even if the last volley is still charging.
      if(this.progress>=1&&this.rush){
        this.rush.phase='done';this.rush.age=0;this.attacks=[];
      }
      this.updateActors(dt,p);
      const lantern=this.actors[1],stalker=this.actors[0];
      if(lantern.joined){
        // Keep the floating lantern clear of the stalker during a crossing.
        const gap=Math.abs(lantern.x-stalker.x);
        const lift=1-smooth((gap-40)/28),ceiling=stalker.y-68;
        lantern.y+=Math.min(0,ceiling-lantern.y)*lift;
      }
      if(this.rush)this.stepRush(dt,p);
      this.attacks=this.attacks.filter(a=>!a.cancelled&&p.time<a.start+a.duration+.3);
      // Leave a clear runway before the final screen-crossing sequence.
      if(!this.rush&&this.progress<.925&&p.time>=this.next){
        const available=this.actors.filter(a=>a.joined&&a.ready);
        const order=available.slice();
        if(this.progress>=.7&&order.length===3){
          order.unshift(order.pop());
          if(this.rand()<.5)[order[1],order[2]]=[order[2],order[1]];
        } else if(order.length>1&&this.rand()<.5)order.push(order.shift());
        const count=this.enraged?Math.min(2,order.length):this.progress>=.7?Math.min(2,order.length):1;
        let start=p.time;
        for(let i=0;i<count;i++){
          if(this.attacks.some(a=>a.name===order[i].name&&p.time<a.start+a.duration))continue;
          const a=this.schedule(order[i],p,start);
          if(!this.safePlan(p,this.attacks)){this.attacks.pop();continue;}
          start+=this.enraged?.98:1.35;
        }
        this.next=this.progress<.05?p.time+4.5+this.rand():
          Math.max(p.time+.35,start+(this.enraged?.35:1.1)+this.rand()*.55);
      }
      for(const a of this.attacks){
        const old=a.age;a.age=Math.max(0,p.time-a.start);
        const actor=this.actors.find(q=>q.name===a.name);
        if(old===0&&a.age>0)this.events.push('warning');
        const dashAttack=a.kind==='dash'||a.kind==='lanternDash';
        if(dashAttack&&a.age<a.warn-.35)this.aim(a,p,a.warn-a.age);
        else if(!dashAttack&&a.age<a.warn-.1)this.aim(a,p);
        if(old<a.warn&&a.age>=a.warn){
          if(!dashAttack)this.aim(a,p);
          const m=this.muzzle(actor,a.kind);
          a.origin=['dash','lanternDash'].includes(a.kind)?actor.x:m.x;
          a.originY=['dash','lanternDash'].includes(a.kind)?actor.y:m.y;
          if(!this.safePlan(p,this.attacks)){a.cancelled=true;continue;}
          this.events.push('attack');
        }
        if(a.kind==='dash'&&a.age>=a.warn&&a.age<a.warn+DASH_TIME){
          const f=smooth((a.age-a.warn)/DASH_TIME);
          actor.x=a.origin+(a.target-a.origin)*f;
          actor.y=a.originY+(a.targetY-a.originY)*f;
        }
        if(a.kind==='lanternDash'&&a.age>=a.warn&&a.age<a.warn+LANTERN_TIME){
          a.bodyX=actor.x;a.bodyY=actor.y;a.bodyAge=a.age;
        }
        if(a.kind==='beam'&&a.age>=a.warn){
          const m=this.muzzle(actor,'beam');a.origin=m.x;a.originY=m.y;
        }
        const boxes=this.boxes(a,p.time);
        if(!a.hit&&boxes.some(b=>overlaps(p,b))){
          a.hit=true;
          if(p.dash>0)this.events.push('evade');
          else if(p.invulnerable<=0){p.damage('monster');this.events.push('hit');}
        }
      }
    }
    boxes(a,t){
      if(a.cancelled)return [];
      const u=a.age-a.warn;
      if(u<0)return [];
      const box=(x,y,w,h)=>({x,y,w,h,active:true});
      if(a.kind==='dash'){
        if(u>DASH_TIME)return [];
        const f=smooth(u/DASH_TIME);
        return [box(a.origin+(a.target-a.origin)*f,a.originY+(a.targetY-a.originY)*f,18,14)];
      }
      if(a.kind==='lanternDash'){
        if(u>LANTERN_TIME)return [];
        const pos=this.lanternFlight(a,u,0,0),s=this.scale('lantern');
        const x=Math.abs(a.bodyAge-a.age)<.00001?a.bodyX:pos.x;
        const y=Math.abs(a.bodyAge-a.age)<.00001?a.bodyY:pos.y;
        return [box(x-2*s,y-20*s,20*s,27*s)];
      }
      if(a.kind==='fire'){
        if(u>.78)return [];
        const f=clamp(u/.78,0,1),x=a.origin+(a.target-a.origin)*f;
        const y=a.originY+(a.targetY-6-a.originY)*f-4*Math.sin(f*Math.PI);
        return [box(x,y+5,10,10)];
      }
      if(a.kind==='spikes'&&u>=.22&&u<=.93)
        return [-1,0,1].map(n=>box(a.target+n*10+(u-.22)*18*(a.variant===1?-1:1),0,8,13));
      if(a.kind==='beam'&&u>=.15&&u<=.7)return [box(a.origin-512,a.originY+2.5,1024,5)];
      return [];
    }
  }
  window.FrostSurvival={duration,distance,level,Director,species,rng,hazardBox,hazardBoxes,overlaps,clamp};
})();



