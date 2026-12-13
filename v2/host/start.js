// No-install local host for home Wi-Fi. Only public assets are served.
// EventSource plus POST avoids requiring a third-party WebSocket server.
'use strict';
const http=require('node:http'), os=require('node:os'), fs=require('node:fs'), path=require('node:path');
const {Room,codePattern}=require('./room');
const {randomBytes}=require('node:crypto');
const mime={js:'text/javascript',html:'text/html',css:'text/css',webp:'image/webp',png:'image/png',woff:'font/woff',txt:'text/plain'};
function start(port=8080,ip='0.0.0.0'){
  let addresses=[];
  try{addresses=Object.values(os.networkInterfaces()).flat().filter(a=>a.family==='IPv4'&&!a.internal).map(a=>a.address);}catch{}
  const rooms=new Map(),pipes=new Map();
  const server=http.createServer(async(req,res)=>{
    function reply(status,msg=''){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(msg));}
    try{
      const {pathname,searchParams}=new URL(req.url,'http://localhost');
      const host=req.headers.host;
      if(req.headers.origin&&req.headers.origin!=='http://'+host&&req.headers.origin!=='https://'+host)return reply(403);
      if(pathname==='/config'){
        const base=/^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|$)/.test(host)&&addresses.length?'http://'+addresses[0]+':'+server.address().port:'';
        return reply(200,{transport:'sse',base});
      }
      if(pathname==='/stream'&&req.method==='GET'){
        if(pipes.size>=64)return reply(503);
        res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
        const id=randomBytes(16).toString('hex');
        const c={send(data){if(!res.writableEnded)res.write('data: '+JSON.stringify(data)+'\n\n');},close(){res.end();}};
        pipes.set(id,c);c.send({stream:id});
        const ready=setTimeout(()=>{if(!c.room)c.close();},8000);
        res.on('close',()=>{clearTimeout(ready);pipes.delete(id);if(c.room)c.room.detach(c);});
        return;
      }
      if(pathname==='/input'&&req.method==='POST'){
        const c=pipes.get(req.headers['x-stream']);
        if(!c)return reply(410);
        let b='';
        for await(const chunk of req){b+=chunk;if(b.length>512)return reply(413);}
        const m=JSON.parse(b);
        if(!m||typeof m!=='object')return reply(400);
        if(!c.room){
          if(!codePattern.test(m.code))return reply(400);
          c.room=rooms.get(m.code)||new Room();
          if(c.room.attach(c,m))rooms.set(m.code,c.room);
        }else if(m.op!=='move'||m.seq> (c.seq||0)){
          if(m.op==='move')c.seq=m.seq;
          c.room.input(c,m);
        }
        return reply(200,true);
      }
      const name=pathname==='/'?'index.html':pathname.slice(1),type=mime[name.split('.').pop()];
      if(!/^[\w.-]+$/.test(name)||!type||!['GET','HEAD'].includes(req.method))return reply(404);
      const file=path.join(__dirname,'../public',name);
      if(!fs.existsSync(file))return reply(404);
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache'});
      fs.createReadStream(file).pipe(res);
    }catch{if(!res.headersSent)reply(400);else res.end();}
  });
  const clock=setInterval(()=>{for(const [code,r] of rooms){r.tick();if(r.done)rooms.delete(code);}},50);
  server.on('close',()=>clearInterval(clock));
  return server.listen(port,ip,()=>{
    for(const h of ['localhost',...addresses])console.log('Unicorn Rush   http://'+h+':'+server.address().port);
  });
}
if(require.main===module){
  const portIndex=process.argv.indexOf('--port');
  start(Number(process.env.PORT || (portIndex>0?process.argv[portIndex+1]:8080)),process.env.HOST);
}
module.exports=start;
