function makeRenderer(canvas) {
  const ctx=canvas.getContext('2d'),{sin,cos,round}=Math;
  let w,h,x0,y0,k,dpr,particles=[],last=0;
  const demo=Game.make(Game.names.map((name,id)=>({id,name})));
  let live=false, arena,endedAt=-20,ended=false;
  const surface=document.getElementById('arena');
  function fallback(e){
    console.warn('Using Canvas fallback',e);surface.hidden=true;arena=null;
  }
  try{arena=Arena3D.init(surface);}catch(e){fallback(e);}
  surface.addEventListener('webglcontextlost',fallback);

  function resize(active){
    live=active;
    dpr=Math.min(window.devicePixelRatio||1,2,2200/innerWidth);
    w=innerWidth;h=innerHeight;
    canvas.width=round(w*dpr);canvas.height=round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.imageSmoothingEnabled=true;
    const portrait=h>w;
    k=Math.min(w/(portrait?468:518),h/(live?369:464));
    x0=round(w/2);y0=round(h*(live?.505:portrait?.485:.485));
    if(arena)arena.resize(w,h,x0,y0,k);
  }
  resize(false);window.addEventListener('resize',()=>resize(live));
  const point=p=>[x0+(p.x-p.y)*105*k,y0+(p.x+p.y)*52.5*k];
  function pix(x,y,r,col){ctx.fillStyle=col;ctx.beginPath();
    for(let i=0;i<8;i++){let z=i%2?.28*r:r;ctx.lineTo(x+cos(i*Math.PI/4)*z,y+sin(i*Math.PI/4)*z*1.35);}
    ctx.fill()}
  function shadow(x,y,r){
    ctx.save();ctx.translate(x,y);ctx.scale(1,.45);
    const grad=ctx.createRadialGradient(0,0,0,0,0,r*k*1.3);
    grad.addColorStop(0,'#10204699');grad.addColorStop(.5,'#1020466b');grad.addColorStop(1,'#10204600');
    ctx.fillStyle=grad;ctx.fillRect(-r*k*1.3,-r*k*1.3,2.6*r*k,2.6*r*k);ctx.restore();
  }
  function burst(e,t){
    const [x,y]=point(e);
    for(let i=0;i<17;i++)particles.push({x,y,t,vx:(Math.random()-.5)*75,vy:-Math.random()*65,col:e.type==='star'?(i%2?'#fff9a4':'#ffda24'):'#ff83be'});
    particles.push({x,y,t,msg:e.type==='star'?'+'+e.value:e.value?'-'+e.value:'Bump!',col:e.type==='star'?'#ffeb56':'#ff9db7'});
  }
  function draw(g,t) {
    if(!!g!==live)resize(!!g);
    const finish=g&&g.phase==='over';
    if(finish&&!ended)endedAt=t;
    ended=finish;
    const m=g||demo;
    ctx.clearRect(0,0,w,h);
    for(let i=0;i<55;i++){
      const f=sin(t*1.5+i*22);
      if(f>.3)pix((i*117.354%100)/100*w,(i*38.146%100)/100*h,round((i%4+1)*f*k),i%2?'#fffbe8':'#ffd3ee');
    }
    if(arena){try{arena.draw(m,t,live);}catch(e){fallback(e);}}
    if(!arena){ctx.save();ctx.translate(x0,y0);ctx.scale(k,k);
    if(Art.island.naturalWidth)ctx.drawImage(Art.island,-260,-163,520,344);Art.falls(ctx,t);
    ctx.restore();}
    for(let i=0;i<22;i++){
      const p=(t*.12+i*.247)%1;
      ctx.fillStyle=i%2?'#ffd0da':'#ff83b7';
      ctx.fillRect(x0+(i%3?-1:1)*(150-p*70+sin(t+i)*18)*k,y0+(-77+p*150)*k,2*k,k);
    }
    const drawList=[];
    m.stars.forEach((s,i)=>{
      if(s.owner!==-1)return;
      let [x,y]=point(s);
      if(!arena)shadow(x,y,8);
      const yf=y-(1.5+sin(i*3+t*3)*1.6)*k;
      drawList.push({y,paint(){
        if(!arena){const grad=ctx.createRadialGradient(x,yf-10*k,0,x,yf-10*k,20*k);
        grad.addColorStop(0,'#ffec57df');grad.addColorStop(1,'#ffe07800');
        ctx.fillStyle=grad;ctx.fillRect(x-20*k,yf-30*k,40*k,40*k);
        const r=k*(m.mode==='rush'&&m.time>=50?26:22);
        if(Art.star.naturalWidth){
          ctx.save();ctx.translate(x,yf-r*.5);ctx.rotate(sin(i+t*1.9)*.13);
          ctx.drawImage(Art.star,-r*.5,-r*.5,r,r);ctx.restore();
        }}
        pix(x+9*k,yf-18*k,round((1.7+sin(t*5+i))*k),'#fffde5');
        pix(x-11*k,yf-6*k,round((1.5+cos(t*4+i))*k),'#fffac1');
      }});
    });
    for(const p of m.racers){
      let [x,y]=point(p);
      const moving=!!g&&Game.norm(p.vx,p.vy)>.07&&m.phase==='race';
      const bob=round(moving?Math.abs(sin(t*14))*3:sin(t*2.8+p.id)*.84);
      const trail=Art.colors[p.id];
      if(!arena)shadow(x,y,16);
      const sc=live?.807:.91;
      drawList.push({y,paint(){
        if(!arena&&(p.shield||p.dash)) {
          ctx.strokeStyle='rgba(255,255,255,.85)';ctx.lineWidth=1.6*k;ctx.beginPath();ctx.arc(x,y-17*k,22*k,0,Math.PI*2);ctx.stroke();
        }
        if(moving){
          for(let i=0;i<6;i++){
            let f=(t*4+i/6)%1;
            ctx.globalAlpha=1-f;
            pix(x-(p.vx-p.vy)*55*f*k,y-(p.vx+p.vy)*27*f*k-5*k+sin(t*19+i)*4*k,2*k,trail);
          }
          ctx.globalAlpha=1;
        }
        if(!arena&&Art.horses[p.id].naturalWidth){
          const frame=moving?[1,0,2,0][Math.floor(t*12)%4]:0;
          const dir=moving?(round((Math.atan2(p.vx,p.vy)-Math.PI/4)*4/Math.PI)+8)%8:(p.face>0?1:7);
          const size=sc*k*79.196;
          const lev=p.dash>0?sin(Math.PI*p.dash/.24)*11:0;
          ctx.drawImage(Art.horses[p.id],dir*160,frame*160,160,160,x-size/2,y-size*.765-(bob+lev)*k,size,size);
        }
        if(g&&!p.bot){
          const s=Math.max(13,8.7*k),label=p.name;
          ctx.font='bold '+s+'px Nunito,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
          const wid=ctx.measureText(label).width+12;
          const top=y-(46+bob)*k;
          ctx.fillStyle='#261247';ctx.beginPath();
          if(ctx.roundRect)ctx.roundRect(x-wid/2,top-s*.67,wid,s*1.34,7);else ctx.rect(x-wid/2,top-s*.67,wid,s*1.34);
          ctx.fill();
          ctx.fillStyle=trail;ctx.fillText(label,x,top);
        }
      }});
    }
    drawList.sort((a,b)=>a.y-b.y).forEach(a=>a.paint());
    if(finish&&t-endedAt<4){
      const dt=t-endedAt;
      for(let i=0;i<105;i++){
        const y=(dt*(.37+i%6*.075)-(i*2.13%1)*.8)*h;
        const x=(i*.618%1)*w+sin(t*4+i)*30;
        ctx.save();ctx.translate(x,y);ctx.rotate(i+t*4);
        ctx.fillStyle=['#fff064','#ff7fcb','#56efff','#96ffbc'][i%4];
        ctx.fillRect(-2,-5,4*k,5*k);ctx.restore();
      }
    }
    particles=particles.filter(p=>t-p.t<.8);
    for(const p of particles){
      let f=(t-p.t)/.8;ctx.globalAlpha=Math.min(1,(1-f)*2);
      if(p.msg){
        ctx.font='bold '+Math.max(22,k*13)+'px Nunito,sans-serif';ctx.textAlign='center';
        ctx.strokeStyle='#391746';ctx.lineWidth=4;ctx.fillStyle=p.col;
        ctx.strokeText(p.msg,p.x,p.y-(32+f*34)*k);ctx.fillText(p.msg,p.x,p.y-(32+f*34)*k);
      }else pix(p.x+p.vx*f*k,p.y+(p.vy*f+50*f*f-14)*k,2*k,p.col);
      ctx.globalAlpha=1;
    }
  }
  function target(p,x,y){
    const a=point(p),dx=x-a[0],dy=y-a[1],d=Game.norm(dx,dy);
    return d<k*2?[0,0]:[dx/Math.max(d,k*8),dy/Math.max(d,k*8)];
  }
  return {draw,burst,target};
}
