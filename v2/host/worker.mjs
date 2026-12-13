import { DurableObject } from 'cloudflare:workers';
import rooms from './room.js';
const {Room,codePattern}=rooms;
const json=value=>Response.json(value,{headers:{'Cache-Control':'no-store'}});

export default {
  async fetch(req,env) {
    const url=new URL(req.url);
    if(url.pathname==='/config')return json({transport:'ws',base:url.origin});
    if(url.pathname!=='/connect')return new Response('Not found',{status:404});
    if(req.headers.get('Origin')!==url.origin || req.headers.get('Upgrade')!=='websocket')return new Response('WebSocket required',{status:403});
    const code=url.searchParams.get('code');
    if(!codePattern.test(code))return new Response('Room code required',{status:400});
    const limit=await env.CONNECTIONS.limit({key:req.headers.get('CF-Connecting-IP')||'local'});
    if(!limit.success)return new Response('Please wait a minute',{status:429});
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
  }
};

// Active matches use regular sockets for a continuous 20 Hz stream. Closing
// the last room shuts down the interval and releases all in-memory player data.
export class Race extends DurableObject {
  constructor(ctx,env){super(ctx,env);this.room=null;this.timer=null;}
  async fetch(){
    const [browser,socket]=Object.values(new WebSocketPair());
    socket.accept();
    let room=null;
    const c={
      close(){try{socket.close(1000,'Room closed');}catch{}},
      send(data){try{socket.send(JSON.stringify(data));}catch{c.close();}}
    };
    const timeout=setTimeout(()=>c.close(),7000);
    const disconnect=()=>{clearTimeout(timeout);if(room)room.detach(c);};
    socket.addEventListener('close',disconnect);
    socket.addEventListener('error',disconnect);
    socket.addEventListener('message',e=>{
      if(typeof e.data!=='string'||e.data.length>512)return c.close();
      let m;
      try{m=JSON.parse(e.data);}catch{return c.close();}
      if(!m||typeof m!=='object')return c.close();
      if(room)return room.input(c,m);
      clearTimeout(timeout);
      if(!this.room || this.room.done)this.room=new Room();
      room=this.room;
      if(!room.attach(c,m))return;
      if(!this.timer)this.timer=setInterval(()=>{
        this.room.tick();
        if(this.room.done){clearInterval(this.timer);this.timer=null;this.room=null;}
      },50);
    });
    return new Response(null,{status:101,webSocket:browser});
  }
}
