function runTree(data) {
  const canvas=document.querySelector("canvas"), ctx=canvas.getContext("2d");
  const images=data.photos.map(src=>{const img=new Image();img.src=src;return img;});
  const points=[];
  let seed=8123, expanded=false, mix=0, w=0, h=0, cards=[];
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<3200;i++){
    const y=random(), angle=random()*Math.PI*2, r=y*(0.55+random()*0.45);
    points.push({x:Math.cos(angle)*r,y:y*2-1,gx:(random()*2-1),gy:(random()*2-1),
      size:0.6+random()*1.8,color:["#67e58a","#25a95d","#ffda78","#a8ffae","#f67e8d"][Math.floor(random()*5)],phase:random()*6.28});
  }
  function resize(){
    w=innerWidth;h=innerHeight;const d=Math.min(devicePixelRatio||1,2);
    canvas.width=w*d;canvas.height=h*d;canvas.style.width=w+"px";canvas.style.height=h+"px";ctx.setTransform(d,0,0,d,0,0);
  }
  addEventListener("resize",resize);resize();
  document.querySelector("h1").textContent=data.title||"圣诞回忆树";
  document.querySelector("p").textContent=data.subtitle||"愿每一段回忆闪闪发光";
  const viewer=document.querySelector("aside"), large=viewer.querySelector("img");
  let selected=0;
  function show(i){selected=(i+images.length)%images.length;large.src=images[selected].src;viewer.hidden=false;}
  viewer.querySelector(".close").onclick=()=>viewer.hidden=true;
  viewer.querySelector(".next").onclick=()=>show(selected+1);
  document.querySelector(".toggle").onclick=()=>{expanded=!expanded;document.querySelector(".toggle").textContent=expanded?"聚成圣诞树":"展开星河";};
  canvas.onclick=e=>{
    const hit=cards.find(c=>Math.abs(e.clientX-c.x)<c.s/2 && Math.abs(e.clientY-c.y)<c.s/2);
    if(hit)show(hit.i);
  };
  addEventListener("keydown",e=>{if(e.key==="Escape")viewer.hidden=true;});
  function frame(time){
    mix+=(Number(expanded)-mix)*0.065;
    ctx.fillStyle="#050b17";ctx.fillRect(0,0,w,h);
    const scale=Math.min(w*0.43,h*0.34), cx=w/2, cy=h*0.51;
    for(let i=0;i<110;i++){
      const x=((i*137.508)%997)/997*w,y=((i*83.31)%991)/991*h;
      ctx.globalAlpha=0.25+0.22*Math.sin(time/1300+i);
      ctx.fillStyle="#d8eaff";ctx.fillRect(x,y,1.5,1.5);
    }
    for(const p of points){
      const x=cx+scale*(p.x*(1-mix)+p.gx*mix*1.25);
      const y=cy+scale*(p.y*(1-mix)+p.gy*mix*1.1);
      ctx.globalAlpha=0.62+0.35*Math.sin(time/550+p.phase);
      ctx.fillStyle=p.color;ctx.fillRect(x,y,p.size,p.size);
    }
    ctx.globalAlpha=1;
    const starX=cx,starY=cy-scale*1.08;
    ctx.fillStyle="#ffe19a";ctx.font="bold "+Math.max(22,scale*0.18)+"px serif";ctx.textAlign="center";ctx.fillText("★",starX,starY);
    cards=[];
    images.forEach((img,i)=>{
      if(!img.complete||!img.naturalWidth)return;
      const f=(i+0.7)/(images.length+0.4), angle=i*2.399+time/18000;
      const tx=cx+Math.cos(angle)*f*scale*0.76,ty=cy-scale+f*scale*1.85;
      const gx=cx+Math.cos(i*2.399)*scale*1.18,gy=cy+Math.sin(i*2.399)*scale*1.12;
      const x=tx*(1-mix)+gx*mix,y=ty*(1-mix)+gy*mix,s=Math.max(26,scale*0.18);
      ctx.fillStyle="#ffe7ad";ctx.fillRect(x-s/2-2,y-s/2-2,s+4,s+4);
      const side=Math.min(img.naturalWidth,img.naturalHeight);
      ctx.drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,x-s/2,y-s/2,s,s);
      cards.push({x,y,s,i});
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

export async function makeKeepsake(rows, title, subtitle) {
  if(!rows.length)throw Error("请先添加照片。");
  const photos=await Promise.all(rows.slice(0,10).map(row=>new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(row.blob);
  })));
  const data=JSON.stringify({photos,title,subtitle}).replaceAll("<","\\u003c");
  const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>圣诞回忆树</title><style>'+
    '*{box-sizing:border-box}body{margin:0;background:#050b17;color:#ffe7ad;font:16px system-ui;text-align:center;overflow:hidden}canvas{position:fixed;inset:0}header,footer{position:fixed;left:0;right:0;pointer-events:none}header{top:3%}h1{font-size:clamp(22px,6vw,48px);margin:0}p{font-size:14px}footer{bottom:4%}button{pointer-events:auto;background:#14372e;color:#ffe7ad;border:1px solid #c7a86a;border-radius:20px;padding:10px 20px;margin:4px}aside{position:fixed;inset:0;background:#000d;display:grid;place-content:center}aside[hidden]{display:none}aside img{max-width:90vw;max-height:75vh;object-fit:contain}'+
    '</style><body><canvas></canvas><header><h1></h1><p></p></header><footer><button class="toggle">展开星河</button><div>点击树上的照片查看回忆</div></footer><aside hidden><img><div><button class="close">收起</button><button class="next">下一张</button></div></aside><script>('+runTree.toString()+')('+data+');<'+ '/script></body></html>';
  return new File([html],"圣诞回忆树.html",{type:"text/html;charset=utf-8"});
}
