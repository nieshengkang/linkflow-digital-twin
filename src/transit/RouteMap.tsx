import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Check, Crosshair, Expand, Flag, MapPinned, Minus, Plus, Truck, Warehouse } from 'lucide-react';
import type { Hub } from '../hub/useHub';
import { colors, edgeTime, originName, roadPosition, stamp, type Coord } from './schedule';
import { baseMap, confine, context, framing, lines, project, region, screenPoint, type Camera, type Region, type Size } from './cartography';

interface Props {hub:Hub; lane:number; onSelect:(id:string)=>void; compact?:boolean}
const stops=['嘉定分拨','苏州园区','杭州余杭'];
const start=lines[0][0];
const xy=([x,y]:Coord,accent:string)=>({left:x,top:y,'--ink':accent} as CSSProperties);

function pickRoute(x:number,y:number,c:Camera,size:Size,lane:number) {
  const line=lines[lane];
  const u=(x-size.w/2)/c.scale+c.x,v=(y-size.h/2)/c.scale+c.y;
  let best=(10/c.scale)**2, hit=-1, fraction=0;
  for(let j=0;j<line.length-1;j++) {
    const [ax,ay]=line[j],dx=line[j+1][0]-ax,dy=line[j+1][1]-ay;
    const f=Math.min(1,Math.max(0,((u-ax)*dx+(v-ay)*dy)/(dx*dx+dy*dy)));
    const distance=(u-ax-f*dx)**2+(v-ay-f*dy)**2;
    if(distance<best) {hit=j;fraction=f;best=distance;}
  }
  if(hit<0) return;
  const at=edgeTime(lane,hit,fraction);
  const {road,distanceKm}=roadPosition(lane,at);
  return {at,x,y,road,distanceKm,lane};
}

function paintRoutes(canvas:HTMLCanvasElement,time:number,lane:number,c:Camera,size:Size) {
  const g=context(canvas,size);
  for(const i of [0,1,2].sort((a,b)=>Number(a===lane)-Number(b===lane))) {
    const road=roadPosition(i,time);
    const points=lines[i];
    const p=screenPoint(project(road.location),c,size);
    const main=i===lane;
    const width=main?5:3.4;
    const trace=(end:number)=>{
      g.beginPath();
      for(let j=0;j<=end;j++) {
        const [x,y]=screenPoint(points[j],c,size);
        if(j) g.lineTo(x,y);
        else g.moveTo(x,y);
      }
    };
    g.globalAlpha=main?1:.84;
    trace(points.length-1);
    g.lineWidth=width+3.5;g.strokeStyle='white';g.stroke();
    g.strokeStyle=colors[i];
    g.lineWidth=width-.6;
    g.setLineDash([6,7]);
    g.stroke();
    g.setLineDash([]);
    trace(road.edge);g.lineTo(...p);
    g.lineWidth=width;g.stroke();
  }
  g.globalAlpha=1;
}

// Callouts move independently of the direction arrows when trucks share a ramp.
function callouts(points:Coord[],stops:Coord[],source:Coord,visible:boolean[],size:Size) {
  const [sx,sy]=source;
  const taken=[
    {x:sx+38,y:sy,w:120,h:27},
    ...stops.map(([x,y],i)=>({x:i?x-42:x,y:i?y:y-17,w:i?123:96,h:i?28:54})),
    ...points.flatMap(([x,y],i)=>visible[i]?[{x,y,w:20,h:20}]:[]),
    {x:109,y:34,w:218,h:48},{x:size.w-100,y:32,w:200,h:45},
    {x:size.w-37,y:size.h-126,w:48,h:189}
  ];
  const up:Coord=[0,-36],down:Coord=[0,36],left:Coord=[-62,0],right:Coord=[62,0];
  return points.map(([x,y],i)=>{
    const choices:Coord[]=i===0?[up,right,left,down]:i===1?[left,down,up,right]:[down,right,left,up];
    choices.push([-60,-34],[60,-34],[-60,34],[60,34],[0,-71],[0,71],[-102,0],[102,0]);
    if(!visible[i]) return up;
    const delta=choices.find(([a,b])=>x+a>=46&&x+a<size.w-46&&y+b>=17&&y+b<size.h-20&&
      !taken.some(q=>Math.abs(x+a-q.x)<q.w/2+45 && Math.abs(y+b-q.y)<q.h/2+17))??choices[0];
    taken.push({x:x+delta[0],y:y+delta[1],w:86,h:30});
    return delta;
  });
}

export function RouteMap({hub,lane,onSelect,compact}:Props) {
  const root=useRef<HTMLDivElement>(null);
  const base=useRef<HTMLCanvasElement>(null),paths=useRef<HTMLCanvasElement>(null);
  const [layer,setLayer]=useState<Region>(),[failed,fail]=useState(false);
  const [size,resize]=useState<Size>({w:800,h:500});
  const [manual,setManual]=useState<Camera>();
  const [mode,change]=useState<'all'|'line'|'follow'>('all');
  const [tip,showTip]=useState<ReturnType<typeof pickRoute>>();
  const drag=useRef<{x:number;y:number;moved:boolean;from:Camera}|null>(null);
  const fleet=hub.snapshot.trucks;
  const trip=fleet[lane].transport!;
  const fit=useMemo(()=>framing(size),[size]);
  const zoomed=useMemo(()=>framing(size,lane),[lane,size]);
  const fixed=manual??(mode==='line'?zoomed:fit);
  const [cx,cy]=project(trip.location);
  const c=useMemo(()=>mode==='follow'?{x:cx,y:cy,scale:Math.max(1400,fit.scale*3)}:fixed,[mode,cx,cy,fixed,fit.scale]);
  const pixel=(p:Coord)=>screenPoint(p,c,size);
  const overview=(next:typeof mode)=>{setManual(undefined);change(next);};
  const constrain=(next:Camera)=>confine(next,size);
  function zoom(k:number,dx=0,dy=0) {
    showTip(undefined);
    const scale=Math.max(fit.scale,Math.min(6000,c.scale*k));
    change('all');
    setManual(scale===fit.scale?undefined:constrain({x:c.x+dx*(1/c.scale-1/scale),y:c.y+dy*(1/c.scale-1/scale),scale}));
  }
  useEffect(()=>{
    let alive=true;
    region().then(result=>{if(alive) setLayer(result);}).catch(()=>{if(alive) fail(true);});
    const observer=new ResizeObserver(([entry])=>resize({w:entry.contentRect.width,h:entry.contentRect.height}));
    observer.observe(root.current!);
    return ()=>{alive=false;observer.disconnect();};
  },[]);
  useEffect(()=>{
    const el=paths.current!;
    const wheel=(e:WheelEvent)=>{
      e.preventDefault();
      const r=el.getBoundingClientRect();
      zoom(e.deltaY<0?1.24:1/1.24,e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);
    };
    el.addEventListener('wheel',wheel,{passive:false});
    return ()=>el.removeEventListener('wheel',wheel);
  },[c,fit]);
  useLayoutEffect(()=>{if(layer) baseMap(base.current!,c,size,layer);},[layer,c,size]);
  useLayoutEffect(()=>{paintRoutes(paths.current!,hub.time,lane,c,size);},[hub.time,lane,c,size]);
  const scaleWidth=111.32*Math.cos(Math.atan(Math.sinh((33-c.y)*Math.PI/180)));
  const km=[50,20,10,5,2,1,.5].find(n=>n*c.scale/scaleWidth<100)??.5;
  const positions=fleet.map(t=>pixel(project(t.transport!.location)));
  const deltas=callouts(positions,lines.map(l=>pixel(l.at(-1)!)),pixel(start),
    fleet.map(t=>t.transport!.progress<1 && t.transport!.phase!=='scheduled'),size);
  return <div className="rt-map" ref={root}>
    <canvas ref={base} aria-hidden="true"/>
    <canvas ref={paths} aria-label="长三角运输路线，拖动平移，滚轮缩放" onDoubleClick={e=>{
      const r=e.currentTarget.getBoundingClientRect();
      zoom(1.6,e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);
    }} onPointerDown={e=>{
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current={x:e.clientX,y:e.clientY,moved:false,from:c};
    }} onPointerUp={e=>{
      if(!compact && drag.current && !drag.current.moved) {
        const hit=pickRoute(e.nativeEvent.offsetX,e.nativeEvent.offsetY,c,size,lane);
        if(hit) hub.seek(hit.at);
      }
      showTip(undefined);
    }} onPointerLeave={()=>showTip(undefined)} onPointerMove={e=>{
      if(!drag.current) {
        if(!compact) showTip(pickRoute(e.nativeEvent.offsetX,e.nativeEvent.offsetY,c,size,lane));
        return;
      }
      const {x,y,from}=drag.current;
      if(Math.hypot(x-e.clientX,y-e.clientY)<4 && !drag.current.moved) return;
      if(!drag.current.moved) showTip(undefined);
      drag.current.moved=true;
      change('all');
      setManual(constrain({...from,x:from.x+(x-e.clientX)/from.scale,y:from.y+(y-e.clientY)/from.scale}));
    }} onLostPointerCapture={()=>{drag.current=null;}}/>
    {tip && tip.lane===lane && <div className="rt-hover" style={{left:Math.max(115,Math.min(tip.x,size.w-115)),top:tip.y<83?tip.y+14:tip.y-65}}>
      <b>{stamp(tip.at)} · {tip.road}</b><span>{tip.distanceKm} km · 点击定位到此处</span>
    </div>}
    <div className="rt-source" style={xy(pixel(start),'#203555')}><Warehouse size={15}/><b>{originName}</b></div>
    {fleet.map((truck,i)=>{
      const r=truck.transport!,done=r.progress>=1;
      return <button key={truck.id} className={'rt-stop rt-stop-'+i} style={xy(pixel(lines[i].at(-1)!),colors[i])}
        aria-label={truck.destination+' '+r.status} onClick={()=>onSelect(truck.id)}>
        {r.receipt?<Check size={15}/>:<Flag size={13} fill="currentColor"/>}
        <b>{stops[i]}{done?' · '+r.status:''}</b>
      </button>;
    })}
    {fleet.map((truck,i)=>{
      const r=truck.transport!;
      if(r.progress>=1||r.phase==='scheduled') return null;
      const [dx,dy]=deltas[i];
      return <button key={truck.id} className={'rt-pin'+(i===lane?' active':'')}
        style={xy(positions[i],colors[i])} onClick={()=>onSelect(truck.id)} aria-label={truck.code+' '+r.status}>
        <i style={{width:Math.hypot(dx,dy)-9,transform:'rotate('+Math.atan2(dy,dx)+'rad) translateX(9px)'}}/>
        <span style={{transform:'rotate('+r.heading+'deg)'}}/><b style={{marginLeft:dx,marginTop:dy}}><Truck size={15}/>{truck.code}</b>
      </button>;
    })}
    <div className="rt-tools">
      <button title="放大" aria-label="放大地图" onClick={()=>zoom(1.4)}><Plus/></button>
      <button title="缩小" aria-label="缩小地图" onClick={()=>zoom(1/1.4)}><Minus/></button>
      <button title="全部路线" aria-label="全部路线" onClick={()=>overview('all')}><Expand/></button>
      <button title="聚焦当前路线" aria-label="聚焦当前路线" aria-pressed={mode==='line'} onClick={()=>overview(mode==='line'?'all':'line')}><MapPinned/></button>
      <button title="跟随车辆" aria-label="跟随车辆" aria-pressed={mode==='follow'} onClick={()=>overview(mode==='follow'?'all':'follow')}><Crosshair/></button>
    </div>
    <div className="rt-distance" style={{width:km*c.scale/scaleWidth}}>{km} km</div>
    {!compact && <span className="rt-guidance">点击当前路线回看轨迹</span>}
    <div className="rt-credit"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap 贡献者</a> · Protomaps · OSRM</div>
    {!layer&&<div className="rt-loading">{failed?'底图无法载入，当前仅显示路线':'正在载入区域地图…'}</div>}
    {!compact&&<div className="rt-legend" style={{'--ink':colors[lane]} as CSSProperties}><i/>已行驶<i/>剩余路线</div>}
  </div>;
}
