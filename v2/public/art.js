// Pre-rendered model poses keep the game usable on TVs without WebGL.
const Art=(()=>{
  function load(name){const img=new Image();img.src=name+'.webp';return img;}
  const horses=[0,1,2,3].map(i=>load('pony'+i));
  const colors=['#ff89be','#70daff','#ffcb4b','#4cf5c9'];
  function falls(ctx,t){
    ctx.save();
    for(const s of [-1,1])for(let n=0;n<17;n++){
      const x=105+((n*7)%24),d=(t*40+n*13)%63;
      const y=118-x/2+d;
      ctx.globalAlpha=.33+.24*Math.sin(n+t*4);
      ctx.fillStyle='#e8ffff';
      if(d<44)ctx.fillRect(x*s,y,.7,n%3+3);
      else{ctx.beginPath();ctx.arc(x*s,y,.4+n%3*.25,0,Math.PI*2);ctx.fill();}
    }
    ctx.restore();
  }
  return {horses,colors,island:load('island'),star:load('star'),falls};
})();
