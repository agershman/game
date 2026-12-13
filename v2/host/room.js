'use strict';
const Game=require('../public/game.js');
const codePattern=/^[ABCDEFGHJKMNPQRSTUVWXYZ]{5}$/;
const keyPattern=/^[a-f0-9]{32}$/;
const cleanName=s=>String(s||'').trim().replace(/[^a-zA-Z0-9 _-]/g,'').slice(0,12).trim();

// One instance per code. Only this process writes scores, seats or positions.
// The LAN and Worker transports both implement send(object) and close().
class Room {
  constructor(){
    this.clients=new Map();
    this.seats=[];
    this.host=null;
    this.game=null;
    this.round=0;this.mode='rush';
    this.ticks=0;
    this.idle=Date.now();
    this.done=false;
  }
  attach(c,hello,now=Date.now()){
    const {key,role}=hello;
    const fail=message=>{c.send({error:message});c.close();return false};
    if(this.done||typeof key!=='string'||!keyPattern.test(key)||!['host','player','watch'].includes(role))return fail('Invalid connection.');
    if(role==='host'){
      if(this.host && this.host!==key)return fail('Code taken');
      this.host=key;
    } else if(!this.host)return fail('Room not found. Check the code on the TV.');
    if(this.clients.size>=12&&!this.clients.has(key))return fail('Room full.');
    let p=this.seats.find(s=>s.key===key);
    if(role!=='player'&&p || role!=='host'&&key===this.host)return fail('Choose a different device.');
    if(role==='player'&&!p){
      if(this.game && this.game.phase!=='over')return fail('Race in progress. Join in the lobby after this race.');
      if(this.seats.length>=4)return fail('All four unicorns are taken.');
      let id=[0,1,2,3].find(i=>!this.seats.some(s=>s.id===i));
      let name=cleanName(hello.name)||Game.names[id];
      if(this.seats.some(s=>s.name.toLowerCase()===name.toLowerCase()))name=name.slice(0,10)+' '+(id+1);
      p={id,name,key,input:[0,0],stamp:0};
      this.seats.push(p);
      if(this.game)this.game=null;
    }
    const old=this.clients.get(key);
    Object.assign(c,{key,role,p,seen:now,window:now,received:0});
    this.clients.set(key,c);
    if(old)old.close();
    if(p)p.lost=0;
    if(role==='host')this.hostLost=0;
    this.idle=now;
    c.send({ready:true,id:p?p.id:-1});
    this.broadcast();
    return true;
  }
  detach(c,now=Date.now()){
    if(!c||this.done||this.clients.get(c.key)!==c)return;
    this.clients.delete(c.key);
    if(c.p){c.p.lost=now;c.p.input=[0,0];}
    if(c.role==='host')this.hostLost=now;
    if(c.role!=='watch'&&this.game&&this.game.phase!=='over')this.game.phase='paused';
    this.broadcast();
  }
  remove(p){
    this.seats=this.seats.filter(s=>s!==p);
    const c=this.clients.get(p.key);
    if(c){this.clients.delete(p.key);c.send({left:true});c.close();}
    if(this.game){
      this.game.racers=this.game.racers.filter(r=>r.id!==p.id);
      for(const s of this.game.stars)if(s.owner===p.id)s.owner=-1;
      if(!this.seats.length||this.game.phase==='over')this.game=null;
    }
  }
  input(c,m,now=Date.now()){
    if(this.done||!c||this.clients.get(c.key)!==c||!m)return;
    c.seen=now;
    if(now-c.window>=1000){c.window=now;c.received=0;}
    if(++c.received>45||m.op==='ping')return;
    if(m.op==='move'){
      if(!c.p||!this.game||this.game.phase==='over'||this.game.phase==='paused')return;
      if(!Number.isFinite(m.x)||!Number.isFinite(m.y))return;
      c.p.input=[Game.clamp(m.x,-1,1),Game.clamp(m.y,-1,1)];
      c.p.stamp=now;
      if(m.x||m.y)this.idle=now;
      return;
    }
    if(m.op==='dash'&&c.p&&this.game&&this.game.phase==='race'){
      c.p.dash=true;
      return;
    }
    if(m.op==='leave'){
      if(c.role==='host')return this.end('The host closed the room.');
      if(c.p)this.remove(c.p);
      else {this.clients.delete(c.key);c.close();}
    } else {
      if(c.role!=='host'&&(!c.p||c.p!==this.seats[0]))return;
      const g=this.game;
      if(m.op==='start'&&(!g||g.phase==='over')&&this.seats.length&&!this.seats.some(s=>s.lost)&&!this.hostLost){
        this.game=Game.make(this.seats,this.mode);
        this.round++;
      }else if(m.op==='pause'&&g&&['race','count'].includes(g.phase))g.phase='paused';
      else if(m.op==='resume'&&g&&g.phase==='paused'&&!this.seats.some(s=>s.lost)&&!this.hostLost)g.phase=g.time<0?'count':'race';
      else if(m.op==='mode'&&!g&&['rush','classic'].includes(m.mode))this.mode=m.mode;
      else if(m.op==='lobby')this.game=null;
      else if(m.op==='remove'&&c.role==='host'){
        const p=this.seats.find(s=>s.id===m.id);
        if(p)this.remove(p);
      }else return;
      for(const s of this.seats){s.input=[0,0];s.dash=false;}
    }
    this.idle=now;
    this.broadcast();
  }
  tick(now=Date.now()){
    if(this.done)return;
    if(now-this.idle>20*60000 || (this.hostLost&&now-this.hostLost>45000))return this.end('Room closed. Host a new game to play again.');
    if(++this.ticks%20===0){
      for(const c of this.clients.values())if(now-c.seen>18000){this.detach(c,now);c.close();}
      for(const s of this.seats.slice())if(s.lost&&now-s.lost>30000)this.remove(s);
    }
    const g=this.game;
    if(g&&['race','count'].includes(g.phase)){
      const input=[];
      for(const s of this.seats){
        input[s.id]=now-s.stamp<350?s.input.slice():[0,0];
        input[s.id].push(s.dash);s.dash=false;
      }
      for(let i=0;i<3;i++)Game.step(g,input);
      this.broadcast(true);
    }else if(this.ticks%20===0)this.broadcast();
  }
  broadcast(frame=false){
    const players=this.seats.map(({id,name,lost})=>({id,name,online:!lost}));
    const g=this.game;
    const state={players,mode:this.mode,round:this.round,phase:g?g.phase:'lobby',display:!this.hostLost};
    const phone=Object.assign({},state,{scores:g?g.racers.map(p=>[p.id,p.score,Math.ceil(p.cooldown*10)]):[],time:g?Math.ceil(g.time<0?-g.time:60-g.time):0});
    for(const c of this.clients.values()){
      if(c.p){
        if(!frame||this.ticks%3===0||g.phase==='over')c.send(phone);
      }else c.send(Object.assign({game:g},state));
    }
  }
  end(message){
    this.done=true;
    for(const c of this.clients.values()){c.send({error:message});c.close();}
    this.clients.clear();this.seats=[];this.game=null;this.host=null;
  }
}
module.exports={Room,keyPattern,codePattern};
