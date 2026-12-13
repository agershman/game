// World coordinates form a square from -1 to +1 on each axis.
// Inputs are screen-relative, so "up" always goes straight up on the TV.
(function (root) {
  'use strict';
  const names = ['Rosie','Sky','Sunny','Clover'];
  const starts = [[-.70,.71],[.70,-.71],[.46,.86],[-.46,-.86]];
  const clamp = (x,min,max) => Math.max(min,Math.min(max,x));
  const norm = (x,y) => Math.sqrt(x*x + y*y);
  const distance = (a,b) => norm(a.x-b.x,a.y-b.y);
  function make(roster,mode='rush') {
    const stars = [];
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) stars.push({x:.51*i,y:.51*j,owner:-1});
    const racers = roster.map(({id,name,bot=false}) => ({
      id,name,bot,x:starts[id][0],y:starts[id][1],vx:0,vy:0,
      score:0, dash:0, cooldown:0, face:id%2 ? -1 : 1, shield:0, stunned:0, think:.55+id*.14, target:-1
    }));
    return {mode,racers,stars,phase:'count',time:-3,events:[],seq:0};
  }
  const emit=(g,type,racer,value=0)=>{
    g.events.push({type,id:racer.id,x:racer.x,y:racer.y,value,seq:++g.seq});
    if(g.events.length>12)g.events.shift();
  };
  function spill(g,p,kind) {
    const loss=g.mode==='classic'?p.score:Math.min(1,p.score);
    emit(g,kind,p,loss);
    if(g.mode==='classic')for(const s of g.stars)if(s.owner===p.id)s.owner=-1;
    p.score-=loss;
    p.shield=1.1; p.stunned=.23; p.target=-1;
  }
  function bot(g,p,dt) {
    p.think-=dt;
    if(p.think<=0) {
      p.think=.28+p.id*.04;
      let best=Infinity;
      g.stars.forEach((s,i)=>{
        if(s.owner!==-1)return;
        let d=distance(p,s);
        for(const q of g.racers) if(q!==p && distance(q,s)<d-.12)d+=.27;
        if(d<best){best=d;p.target=i;}
      });
    }
    const s=g.stars[p.target];
    if(!s || s.owner!==-1)return [0,0];
    const d=distance(p,s)||1, speed=.57+p.id*.022;
    let x=(s.x-p.x)/d*speed, y=(s.y-p.y)/d*speed;
    for(const q of g.racers) {
      if(q===p || p.shield || q.shield)continue;
      const l=distance(q,p);
      if(l<.31 && l>0) {
        const w=(.31-l)*3/l;
        x+=(p.x-q.x)*w; y+=(p.y-q.y)*w;
      }
    }
    return [x,y];
  }
  // Call at a fixed 60 Hz on the authority. Each unordered pair is resolved once.
  function step(g,inputs) {
    const dt=1/60;
    if(g.phase==='over'||g.phase==='paused')return;
    g.time=(Math.round(g.time*60)+1)/60;
    if(g.time<0)return;
    g.phase='race';
    if(g.mode==='rush'){
      if(g.time>=60){g.phase='over';return;}
      for(const s of g.stars)if(s.owner!==-1 && g.time>=s.until && !g.racers.some(p=>distance(p,s)<.19))s.owner=-1;
    }
    for(const p of g.racers) {
      p.cooldown=Math.max(0,p.cooldown-dt);
      p.dash=Math.max(0,p.dash-dt);
      p.shield=Math.max(0,p.shield-dt);
      p.stunned=Math.max(0,p.stunned-dt);
      if(p.stunned===0) {
        let ax=0,ay=0;
        if(p.bot) [ax,ay]=bot(g,p,dt);
        else {
          const a=inputs[p.id] || [0,0];
          const d=norm(a[0],a[1]*2) || 1;
          const m=Math.min(1,norm(a[0],a[1]))*.707107/d;
          ax=(a[0]+2*a[1])*m;
          ay=(2*a[1]-a[0])*m;
        }
        const wantsDash=inputs[p.id]&&inputs[p.id][2];
        if(g.mode==='rush'&&wantsDash&&!p.cooldown){
          // A short leap, aimed along the stick or facing direction. The rim still matters.
          const d=norm(ax,ay);
          p.vx=d?ax/d*1.54:p.face*1.09;
          p.vy=d?ay/d*1.54:-p.face*1.09;
          p.dash=.24;p.cooldown=3;
        }
        if(!p.dash){
          p.vx+=(ax*.63-p.vx)*.34;
          p.vy+=(ay*.63-p.vy)*.34;
        }
      } else {p.vx*=.92;p.vy*=.92;}
      if(Math.abs(p.vx-p.vy)>.045)p.face=p.vx>p.vy ? 1 : -1;
      p.x+=p.vx*dt; p.y+=p.vy*dt;
      if(Math.max(Math.abs(p.x),Math.abs(p.y))>=.947) {
        p.dash=0;
        if(!p.shield)spill(g,p,'edge');
        for(const k of ['x','y']) if(Math.abs(p[k])>=.947) {
          const dir=Math.sign(p[k]);
          p[k]=.90*dir;
          p['v'+k]=-.95*dir;
        }
      }
    }
    for (let i=0;i<g.racers.length;i++) for(let j=i+1;j<g.racers.length;j++) {
      const p=g.racers[i],q=g.racers[j],d=distance(p,q);
      if(p.dash||q.dash||p.shield||q.shield||d>.193)continue;
      const x=d?(p.x-q.x)/d:1,y=d?(p.y-q.y)/d:0;
      spill(g,p,'bump');spill(g,q,'bump');
      p.vx=x; p.vy=y;q.vx=-x;q.vy=-y;
    }
    for(const s of g.stars){
      if(s.owner!==-1)continue;
      let best=.143,who;
      for(const p of g.racers) {
        const d=distance(s,p);
        if(!p.stunned&&d<best){who=p;best=d;}
      }
      if(who){
        const points=g.mode==='rush'&&g.time>=50?2:1;
        s.owner=who.id;s.until=g.time+2.65;
        who.score+=points;emit(g,'star',who,points);
      }
    }
    if(g.mode==='classic'&&!g.stars.some(s=>s.owner===-1))g.phase='over';
  }
  function winners(g) {
    const top=Math.max(...g.racers.map(p=>p.score));
    return g.racers.filter(p=>p.score===top);
  }
  const Game={make,step,winners,names,norm,distance,clamp};
  if(typeof module!=='undefined')module.exports=Game;
  else root.Game=Game;
})(typeof window==='undefined'?{}:window);
