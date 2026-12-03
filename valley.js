// Three terraced ridgelines and pines, drawn at a low resolution.
(() => {
  const canvas = document.querySelector('#valley');
  const ctx = canvas.getContext('2d');
  function paint() {
    const h = 170, w = Math.max(150,Math.round(h * innerWidth / innerHeight));
    canvas.width=w; canvas.height=h;
    const sky=ctx.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#324c55'); sky.addColorStop(.53,'#899e82'); sky.addColorStop(1,'#718574');
    ctx.fillStyle=sky; ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#bac2a0';ctx.fillRect(Math.floor(w*.77),31,11,11);
    const terrain=(x,layer)=>Math.round((76+layer*19+12*Math.sin(x/(34+layer*3)+layer)+7*Math.sin(x/17+layer*2)+3*Math.cos(x/8))/2)*2;
    ['#697f76','#4e6962','#364f49'].forEach((color,layer)=>{
      ctx.fillStyle=color;
      for(let x=0;x<w;x+=2){const y=terrain(x,layer);ctx.fillRect(x,y,2,h-y)}
      for(let i=0;i<w;i+=3+layer){const x=i,y=terrain(x,layer),t=3+layer*2+Math.floor(3*(1+Math.sin(i*7)));for(let j=0;j<t;j+=2){const a=1+Math.floor(j/4);ctx.fillRect(x-a,y-t+j,a*2,2)}ctx.fillRect(x,y-2,1,3)}
    });
    ctx.fillStyle='#243d38';for(let x=0;x<w;x+=3){const y=Math.round(140+6*Math.sin(x/29)+4*Math.cos(x/13));ctx.fillRect(x,y,3,h-y)}
  }
  paint();window.addEventListener('resize',paint);
})();
