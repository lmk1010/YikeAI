// 自绘 SVG 图表：面积/折线、柱状（含直方图标记线）、环形、半圆仪表、迷你趋势线。
// 选择自绘而不是引入 uPlot：需要的环形图与仪表 uPlot 没有；颜色全部走 CSS 变量（深浅色、品牌主色切换零成本）；
// 体积小、无第三方样式注入，与严格 CSP 天然兼容。
// 颜色只通过 class（s-c1 / g-c1 …）给出，不写 style 属性；尺寸随容器（ResizeObserver）重绘；动画尊重 prefers-reduced-motion（见 app.css）。
import {h,s,compact} from './dom.js';

let gid=0;
function niceTicks(max,count=4){
 if(!(max>0))return [0,1];
 if(max<1e-9)return [0,1];
 const raw=max/count,mag=10**Math.floor(Math.log10(raw)),n=raw/mag;
 const step=(n<=1?1:n<=2?2:n<=2.5?2.5:n<=5?5:10)*mag;
 const top=Math.ceil(max/step)*step,t=[];
 for(let v=0;v<=top+step/2;v+=step)t.push(v);
 return t;
}
function tipBox(root){
 const tip=h('div',{class:'tip',role:'tooltip'});root.append(tip);
 return {
  show(x,y,title,rows){
   tip.replaceChildren(h('b',{text:title}),...rows.map(r=>h('div',{class:'t-row'},h('span',null,r.cls?h('i',{class:'sw s-'+r.cls}):null,r.label),h('span',{text:r.value}))));
   tip.classList.add('on');
   const w=tip.offsetWidth,hh=tip.offsetHeight,W=root.clientWidth;
   let left=x+14;if(left+w>W)left=x-w-14;if(left<0)left=Math.max(0,Math.min(W-w,x-w/2));
   tip.style.left=left+'px';tip.style.top=Math.max(-8,y-hh/2)+'px';
  },
  hide(){tip.classList.remove('on');},
 };
}
// 根据容器宽度绘制；首次绘制带入场动画，尺寸变化时静默重绘
function responsive(root,draw){
 let first=true,lastW=0;
 const run=()=>{const w=Math.floor(root.clientWidth);if(!w||w===lastW)return;lastW=w;draw(w,first);first=false;};
 const ro=new ResizeObserver(run);ro.observe(root);
 requestAnimationFrame(run);
 return root;
}

// ---------- 面积 / 折线 ----------
// series:[{name,values,cls:'c1'|'accent'…,area:true,dashed:false}]
export function areaChart({labels,series,height=260,fmtY=compact,fmtTip=v=>compact(v),xLabel=l=>l,tipTitle=i=>labels[i]}){
 const root=h('div',{class:'chart'});
 return responsive(root,(W,first)=>{
  root.replaceChildren();
  const tip=tipBox(root);
  const pad={l:48,r:12,t:12,b:28},iw=W-pad.l-pad.r,ih=height-pad.t-pad.b,n=labels.length;
  const max=Math.max(...series.flatMap(x=>x.values))||1;
  const ticks=niceTicks(max),top=ticks.at(-1);
  const X=i=>pad.l+(n<=1?iw/2:i*iw/(n-1)),Y=v=>pad.t+ih-(v/top)*ih;
  const svg=s('svg',{viewBox:`0 0 ${W} ${height}`,height,role:'img','aria-label':series.map(x=>x.name).join('、')+'趋势图'});
  const defs=s('defs');svg.append(defs);
  for(const v of ticks){svg.append(s('line',{class:v?'grid-line':'base-line',x1:pad.l,x2:W-pad.r,y1:Y(v),y2:Y(v),'stroke-dasharray':v?'3 4':null}),s('text',{x:pad.l-10,y:Y(v)+4,'text-anchor':'end'},fmtY(v)));}
  const every=Math.max(1,Math.ceil(n/Math.max(2,Math.floor(iw/64))));
  for(let i=0;i<n;i+=every)svg.append(s('text',{x:X(i),y:height-8,'text-anchor':i===0&&n>1?'start':'middle'},xLabel(labels[i],i)));
  const plot=s('g',{class:first?'reveal':null});
  for(const sr of series){
   const pts=sr.values.map((v,i)=>[X(i),Y(v)]);
   const d=smooth(pts);
   if(sr.area!==false&&!sr.dashed){
    const id='g'+(++gid);
    defs.append(s('linearGradient',{id,x1:0,x2:0,y1:0,y2:1,class:'g-'+sr.cls},s('stop',{offset:'0%',class:'g-top'}),s('stop',{offset:'100%',class:'g-bot'})));
    plot.append(s('path',{class:'area',d:d+`L${pts.at(-1)[0]},${Y(0)}L${pts[0][0]},${Y(0)}Z`,fill:`url(#${id})`}));
   }
   plot.append(s('path',{class:'line s-'+sr.cls+(sr.dashed?' prev':''),d}));
  }
  svg.append(plot);
  const cross=s('line',{class:'cross',y1:pad.t,y2:pad.t+ih,visibility:'hidden'});svg.append(cross);
  const dots=series.filter(x=>!x.dashed).map(sr=>{const c=s('circle',{class:'dot s-'+sr.cls,r:4.5,visibility:'hidden'});svg.append(c);return c;});
  const hit=s('rect',{class:'hit',x:pad.l,y:pad.t,width:iw,height:ih});svg.append(hit);
  const move=e=>{
   const r=svg.getBoundingClientRect(),x=(e.clientX-r.left)*(W/r.width);
   const i=Math.max(0,Math.min(n-1,Math.round((x-pad.l)/(iw/(Math.max(1,n-1))))));
   cross.setAttribute('x1',X(i));cross.setAttribute('x2',X(i));cross.setAttribute('visibility','visible');
   series.filter(x=>!x.dashed).forEach((sr,k)=>{dots[k].setAttribute('cx',X(i));dots[k].setAttribute('cy',Y(sr.values[i]));dots[k].setAttribute('visibility','visible');});
   tip.show(X(i)*r.width/W,Y(Math.max(...series.map(x=>x.values[i])))*r.height/height,tipTitle(i),series.map(sr=>({cls:sr.cls,label:sr.name,value:fmtTip(sr.values[i],i,sr)})));
  };
  hit.addEventListener('pointermove',move);hit.addEventListener('pointerdown',move);
  hit.addEventListener('pointerleave',()=>{cross.setAttribute('visibility','hidden');dots.forEach(d=>d.setAttribute('visibility','hidden'));tip.hide();});
  root.prepend(svg);
 });
}
// 单调三次插值，曲线不越过数据点（避免出现负值的鼓包）
function smooth(p){
 if(p.length<3)return p.map((q,i)=>(i?'L':'M')+q[0]+','+q[1]).join('');
 const n=p.length,dx=[],dy=[],m=[],t=[];
 for(let i=0;i<n-1;i++){dx[i]=p[i+1][0]-p[i][0];dy[i]=p[i+1][1]-p[i][1];m[i]=dy[i]/dx[i];}
 t[0]=m[0];t[n-1]=m[n-2];
 for(let i=1;i<n-1;i++)t[i]=m[i-1]*m[i]<=0?0:3*(dx[i-1]+dx[i])/((2*dx[i]+dx[i-1])/m[i-1]+(dx[i]+2*dx[i-1])/m[i]);
 let d='M'+p[0][0]+','+p[0][1];
 for(let i=0;i<n-1;i++){const h3=dx[i]/3;d+=`C${p[i][0]+h3},${p[i][1]+t[i]*h3} ${p[i+1][0]-h3},${p[i+1][1]-t[i+1]*h3} ${p[i+1][0]},${p[i+1][1]}`;}
 return d;
}

// ---------- 柱状 ----------
// markers:[{pos:分数索引,label}] 用于直方图上的 P50/P95 标记线；highlight:i 高亮某根
export function barChart({labels,values,height=220,cls='accent',fmtY=compact,tipTitle=i=>labels[i],tipRows,xLabel=l=>l,markers=[],highlight=-1,altCls}){
 const root=h('div',{class:'chart'});
 return responsive(root,(W,first)=>{
  root.replaceChildren();
  const tip=tipBox(root);
  const pad={l:44,r:8,t:markers.length?22:10,b:26},iw=W-pad.l-pad.r,ih=height-pad.t-pad.b,n=values.length;
  const ticks=niceTicks(Math.max(1,...values)),top=ticks.at(-1);
  const Y=v=>pad.t+ih-(v/top)*ih,slot=iw/n,bw=Math.max(3,Math.min(28,slot*0.62));
  const svg=s('svg',{viewBox:`0 0 ${W} ${height}`,height,role:'img','aria-label':'柱状图'});
  for(const v of ticks)svg.append(s('line',{class:v?'grid-line':'base-line',x1:pad.l,x2:W-pad.r,y1:Y(v),y2:Y(v),'stroke-dasharray':v?'3 4':null}),s('text',{x:pad.l-8,y:Y(v)+4,'text-anchor':'end'},fmtY(v)));
  const every=Math.max(1,Math.ceil(n/Math.floor(iw/34)));
  for(let i=0;i<n;i+=every)svg.append(s('text',{x:pad.l+slot*i+slot/2,y:height-8,'text-anchor':'middle'},xLabel(labels[i],i)));
  const bars=[];
  values.forEach((v,i)=>{
   const x=pad.l+slot*i+(slot-bw)/2,y=Y(v),hgt=Math.max(v>0?2:0,Y(0)-y),r=Math.min(4,bw/2,hgt);
   // 顶部圆角、底部直角，贴在基线上
   const d=`M${x},${Y(0)}V${y+r}Q${x},${y} ${x+r},${y}H${x+bw-r}Q${x+bw},${y} ${x+bw},${y+r}V${Y(0)}Z`;
   const b=s('path',{class:'bar s-'+(i===highlight?(altCls||cls):cls)+(first?' grow-up':''),d});
   if(first)b.style.animationDelay=(i*12)+'ms';
   bars.push(b);svg.append(b);
  });
  for(const m of markers){
   const x=pad.l+slot*m.pos;
   svg.append(s('line',{class:'mark-line',x1:x,x2:x,y1:pad.t-6,y2:pad.t+ih}),s('text',{class:'mark-text',x,y:pad.t-10,'text-anchor':'middle'},m.label));
  }
  const hit=s('rect',{class:'hit',x:pad.l,y:0,width:iw,height});svg.append(hit);
  const move=e=>{
   const r=svg.getBoundingClientRect(),x=(e.clientX-r.left)*(W/r.width),i=Math.max(0,Math.min(n-1,Math.floor((x-pad.l)/slot)));
   bars.forEach((b,k)=>b.classList.toggle('dim',k!==i));
   tip.show((pad.l+slot*i+slot/2)*r.width/W,Y(values[i])*r.height/height,tipTitle(i),tipRows?tipRows(i):[{cls,label:'数值',value:compact(values[i])}]);
  };
  hit.addEventListener('pointermove',move);hit.addEventListener('pointerdown',move);
  hit.addEventListener('pointerleave',()=>{bars.forEach(b=>b.classList.remove('dim'));tip.hide();});
  root.prepend(svg);
 });
}

// ---------- 环形 ----------
// items:[{label,value,cls}]，返回「环 + 图例」组合；悬停扇区或图例互相高亮
export function donut({items,center,size=180,fmt=compact,unit=''}){
 const total=items.reduce((a,b)=>a+b.value,0);
 const R=size/2,r0=R-2,th=Math.max(16,size*0.13),rIn=r0-th;
 const svg=s('svg',{viewBox:`0 0 ${size} ${size}`,width:size,height:size,role:'img','aria-label':'占比环形图'});
 const root=h('div',{class:'chart donut-chart'});
 const tip=tipBox(root);
 const legend=h('div',{class:'donut-legend'});
 const segs=[];
 svg.append(s('circle',{cx:R,cy:R,r:(r0+rIn)/2,fill:'none',class:'gauge-track','stroke-width':th}));
 const g=s('g',{class:'fade-in'});svg.append(g);
 let a0=-Math.PI/2;const gap=items.filter(x=>x.value>0).length>1?0.018:0;
 items.forEach((it,i)=>{
  const frac=total?it.value/total:0,a1=a0+frac*Math.PI*2;
  if(frac>0){
   const p=arcPath(R,R,r0,rIn,a0+gap/2,Math.min(a0+gap/2+Math.PI*2-0.0005,Math.max(a0+gap/2+0.001,a1-gap/2))); // 单段 100%：起止点重合时 SVG 弧会退化，留极小缺口
   const seg=s('path',{class:'seg s-'+it.cls,d:p});
   seg.addEventListener('pointerenter',()=>hl(i));seg.addEventListener('pointerleave',()=>hl(-1));
   seg.addEventListener('pointermove',e=>{const r=root.getBoundingClientRect();tip.show(e.clientX-r.left,e.clientY-r.top,it.label,[{cls:it.cls,label:'数量',value:fmt(it.value)+unit},{label:'占比',value:pct(frac)}]);});
   g.append(seg);segs[i]=seg;
  }
  a0=a1;
  const row=h('div',{class:'dl'},h('i',{class:'sw s-'+it.cls}),h('span',{class:'ellipsis',text:it.label}),h('b',{text:fmt(it.value)}),h('em',{text:pct(frac)}));
  row.addEventListener('pointerenter',()=>hl(i));row.addEventListener('pointerleave',()=>hl(-1));
  legend.append(row);
 });
 if(center)svg.append(s('text',{class:'center-big',x:R,y:R+2,'text-anchor':'middle'},center.big),s('text',{class:'center-small',x:R,y:R+22,'text-anchor':'middle'},center.small));
 function hl(i){segs.forEach((sg,k)=>sg?.classList.toggle('dim',i>=0&&k!==i));[...legend.children].forEach((r,k)=>r.classList.toggle('on',k===i));if(i<0)tip.hide();}
 root.append(svg);
 return h('div',{class:'donut-wrap'},root,legend);
}
const pct=f=>(Math.round(f*1000)/10)+'%';
function arcPath(cx,cy,r1,r2,a0,a1){
 const large=a1-a0>Math.PI?1:0,p=(r,a)=>[cx+r*Math.cos(a),cy+r*Math.sin(a)];
 const [x0,y0]=p(r1,a0),[x1,y1]=p(r1,a1),[x2,y2]=p(r2,a1),[x3,y3]=p(r2,a0);
 return `M${x0},${y0}A${r1},${r1} 0 ${large} 1 ${x1},${y1}L${x2},${y2}A${r2},${r2} 0 ${large} 0 ${x3},${y3}Z`;
}

// ---------- 半圆仪表 ----------
export function gauge({value,label,text,cls='good',size=200}){
 const W=size,H=size*0.6,R=size/2-10,th=14,cx=W/2,cy=H-6;
 const v=Math.max(0,Math.min(1,value));
 const svg=s('svg',{viewBox:`0 0 ${W} ${H}`,width:W,height:H,role:'img','aria-label':label+' '+text});
 const arc=(a0,a1)=>{const p=a=>[cx+R*Math.cos(a),cy+R*Math.sin(a)];const [x0,y0]=p(a0),[x1,y1]=p(a1);return `M${x0},${y0}A${R},${R} 0 0 1 ${x1},${y1}`;};
 svg.append(s('path',{d:arc(Math.PI,2*Math.PI),fill:'none',class:'gauge-track','stroke-width':th,'stroke-linecap':'round'}));
 if(v>0){const p=s('path',{d:arc(Math.PI,Math.PI+v*Math.PI-0.0001),fill:'none',class:'line s-'+cls+' reveal','stroke-width':th,'stroke-linecap':'round'});svg.append(p);}
 svg.append(s('text',{class:'gauge-val',x:cx,y:cy-14,'text-anchor':'middle'},text),s('text',{class:'center-small',x:cx,y:cy+2,'text-anchor':'middle'},label));
 return h('div',{class:'chart'},svg);
}

// ---------- 迷你趋势线 ----------
export function sparkline(values,cls='accent',{w=120,h:H=36}={}){
 const n=values.length,max=Math.max(1,...values),min=Math.min(0,...values);
 const X=i=>n<=1?w/2:i*(w-4)/(n-1)+2,Y=v=>H-3-(v-min)/(max-min||1)*(H-8);
 const pts=values.map((v,i)=>[X(i),Y(v)]);
 const id='sp'+(++gid);
 const svg=s('svg',{class:'spark',viewBox:`0 0 ${w} ${H}`,preserveAspectRatio:'none','aria-hidden':'true'},
  s('defs',null,s('linearGradient',{id,x1:0,x2:0,y1:0,y2:1,class:'g-'+cls},s('stop',{offset:'0%',class:'g-top'}),s('stop',{offset:'100%',class:'g-bot'}))));
 if(n){
  const d=smooth(pts);
  svg.append(s('path',{d:d+`L${pts.at(-1)[0]},${H}L${pts[0][0]},${H}Z`,fill:`url(#${id})`}),s('path',{class:'line s-'+cls,d,fill:'none','stroke-width':1.75,'vector-effect':'non-scaling-stroke'}));
 }
 return h('span',{class:'chart'},svg);
}
