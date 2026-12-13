const {test}=require('node:test');
const assert=require('node:assert/strict');
const Game=require('../public/game');
const {Room}=require('../host/room');
const players=Game.names.map((name,id)=>({id,name}));
function start(mode='rush',size=2){
  const g=Game.make(players.slice(0,size),mode);
  for(let n=0;n<180;n++)Game.step(g,[]);
  return g;
}
function take(g,p,index){
  const s=g.stars[index];
  Object.assign(p,{x:s.x,y:s.y,vx:0,vy:0});
  Game.step(g,[]);
}
test('Classic distributes exactly nine points, and a tie names every winner',()=>{
  const g=start('classic',3);
  for(let j=0;j<9;j++)take(g,g.racers[j%3],j);
  assert.equal(g.phase,'over');
  assert.equal(Game.winners(g).length,3);
  assert.deepEqual(g.racers.map(p=>p.score),[3,3,3]);
  const end=JSON.stringify(g);
  Game.step(g,[[1,0]]);
  assert.equal(end,JSON.stringify(g));
});
test('Classic restores all stars on a bump exactly once for both players',()=>{
  const g=start('classic'),[a,b]=g.racers;
  take(g,a,0);take(g,a,1);take(g,b,8);
  a.x=b.x;a.y=b.y;
  Game.step(g,[]);Game.step(g,[]);
  assert.equal(g.stars.filter(s=>s.owner===-1).length,9);
  assert.equal(g.seq,5);
  assert.equal(a.score+b.score,0);
  assert.ok(a.shield>0&&b.shield>0);
});
test('The edge spills one point in Rush and the whole haul in Classic',()=>{
  for(const mode of ['rush','classic']){
    const g=start(mode),p=g.racers[0];
    take(g,p,0);take(g,p,3);
    p.x=.948;Game.step(g,[]);
    assert.equal(p.score,mode==='rush'?1:0);
    assert.ok(p.x<.94&&p.vx<0);
  }
});
test('Rush prevents camping, returns stars, then doubles points in the final ten seconds',()=>{
  let g=start('rush',1),p=g.racers[0];
  take(g,p,4);
  for(let i=0;i<200;i++)Game.step(g,[]);
  assert.equal(p.score,1);
  p.x=.33;Game.step(g,[]);
  assert.equal(g.stars[4].owner,-1);
  g.time=50;take(g,p,4);
  assert.equal(p.score,3);
  for(let i=0;i<600;i++)Game.step(g,[]);
  assert.equal(g.phase,'over');
  assert.equal(g.time,60);
});
test('Dash avoids contact and requires cooldown',()=>{
  let g=start(),[a,b]=g.racers;
  Object.assign(a,{x:-.1,y:.1});Object.assign(b,{x:0,y:0});
  for(let i=0;i<20;i++)Game.step(g,[[1,0,true]]);
  assert.ok(a.cooldown>2&&a.cooldown<3);
  assert.equal(a.dash,0);
  assert.equal(g.events.filter(e=>e.type==='bump').length,0);
});
test('The simulation stays bounded across repeated collisions, including corners',()=>{
  const g=start('classic',4);
  for(let j=0;j<4800;j++){
    Game.step(g,g.racers.map(p=>[Math.sin(j/55+p.id),Math.cos(j/54-p.id)]));
    assert.equal(g.stars.filter(s=>s.owner===-1).length+g.racers.reduce((n,p)=>n+p.score,0),9);
    for(let p of g.racers)assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<=.947);
  }
});
function join(r,role,key){
  const c={send(m){this.last=m;},close(){this.closed=true;}};
  r.attach(c,{role,key:key.repeat(32)});
  return c;
}
test('Four seats, host controls, private reconnect keys and read-only observers',()=>{
  const r=new Room(),h=join(r,'host','0'),w=join(r,'watch','1');
  const [a,b]=['2','3','4','5'].map(k=>join(r,'player',k));
  assert.ok(join(r,'player','6').last.error);
  assert.equal(JSON.stringify(w.last).includes(a.key),false);
  r.input(w,{op:'start'});r.input(b,{op:'start'});
  assert.equal(r.game,null);
  r.input(a,{op:'mode',mode:'classic'});r.input(a,{op:'start'});
  assert.equal(r.game.mode,'classic');
  r.detach(b);
  r.input(h,{op:'resume'});
  assert.equal(r.game.phase,'paused');
  assert.equal(join(r,'player','3').p.id,1);
  r.input(h,{op:'resume'});
  assert.equal(r.game.phase,'count');
  r.input(h,{op:'leave'});
  assert.ok(w.closed&&a.closed);
});
test('Stale inputs time out and expired seats return their stars',()=>{
  const r=new Room(),h=join(r,'host','0'),a=join(r,'player','1'),b=join(r,'player','2');
  r.input(h,{op:'mode',mode:'classic'});r.input(h,{op:'start'});
  r.game.time=0;r.input(a,{op:'move',x:1,y:0});
  const now=Date.now();
  r.tick(now+400);
  assert.equal(r.game.racers[0].vx,0);
  take(r.game,r.game.racers[1],8);
  r.detach(b,now);
  for(let i=1;i<=40;i++){
    r.input(h,{op:'ping'},now+i*1000);r.input(a,{op:'ping'},now+i*1000);
    r.tick(now+i*1000);
  }
  assert.equal(r.seats.length,1);
  assert.equal(r.game.stars[8].owner,-1);
  r.input(h,{op:'resume'});
  assert.equal(r.game.phase,'race');
});
test('Rush can finish and start another round with the same room and racers',()=>{
  const r=new Room();join(r,'host','0');
  const p=join(r,'player','1');
  r.input(p,{op:'start'});r.game.time=59.99;
  r.tick();assert.equal(r.game.phase,'over');
  r.input(p,{op:'start'});assert.equal(r.round,2);assert.equal(r.game.phase,'count');
  assert.equal(r.game.racers.length,1);
});
