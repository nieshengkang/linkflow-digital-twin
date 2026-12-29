import { routes, type Coord } from './schedule';

// Local Web Mercator coordinates in degrees relative to the Yangtze delta.
// Subtracting the origin keeps the GPU paths precise even at street zoom.
const rad=Math.PI/180;
export function project([lon,lat]:Coord):Coord {
  return [lon-121,33-Math.asinh(Math.tan(lat*rad))/rad];
}
export const lines=routes.map(r=>r.points.map(q=>project(q.p)));
export interface Camera { x:number; y:number; scale:number }
export interface Size { w:number; h:number }
const [west,south]=project([118.86,29.8]);
const [east,north]=project([122.84,31.92]);
export function confine({x,y,scale}:Camera,{w,h}:Size) {
  const bound=(v:number,a:number,b:number,inset:number)=>a+inset>b-inset?(a+b)/2:Math.min(b-inset,Math.max(a+inset,v));
  return {x:bound(x,west,east,w/(2*scale)),y:bound(y,north,south,h/(2*scale)),scale};
}
export function framing({w,h}:Size,lane?:number):Camera {
  const ps=lane===undefined?lines.flat():lines[lane];
  const xs=ps.map(p=>p[0]),ys=ps.map(p=>p[1]);
  const left=Math.min(...xs),top=Math.min(...ys);
  const right=Math.max(...xs),bottom=Math.max(...ys);
  const wide=Math.max(w/(east-west),h/(south-north));
  const scale=Math.min(Math.max(160,w-215)/(right-left),
    Math.max(wide,(h-158)/(bottom-top)),Math.max(90,h-98)/(bottom-top));
  return confine({x:(left+right)/2,y:(top+bottom)/2-(h<410?18:5)/scale,scale},{w,h});
}
export const screenPoint=([x,y]:Coord,c:Camera,{w,h}:Size):Coord=>
  [(x-c.x)*c.scale+w/2,(y-c.y)*c.scale+h/2];

interface Feature {
  properties:{kind:string;name?:string;ref?:string};
  geometry:{type:'Point';coordinates:Coord}|{type:'MultiPolygon';coordinates:Coord[][][]}
    |{type:'MultiLineString';coordinates:Coord[][]};
}
interface Label {p:Coord; name:string; kind:string}
interface Layer {paths:Map<string,Path2D>; labels:Label[]}
let request:Promise<Layer>|undefined;
export function region() {
  return request??=fetch('/assets/maps/region.geojson').then(async response=>{
    if(!response.ok) throw new Error('Map unavailable');
    const {features}:{features:Feature[]}=await response.json();
    const paths=new Map<string,Path2D>(),labels:Label[]=[];
    for(const {properties:{kind,name,ref},geometry} of features) {
      if(geometry.type==='Point') {
        if(name) labels.push({p:project(geometry.coordinates),name,kind});
        continue;
      }
      const path=paths.get(kind)??new Path2D();
      paths.set(kind,path);
      const polygon=geometry.type==='MultiPolygon';
      const segments=polygon?geometry.coordinates.flat():geometry.coordinates;
      let longest:Coord[]=[];
      for(const segment of segments) {
        if(segment.length>longest.length) longest=segment;
        for(let i=0;i<segment.length;i++) {
          const [x,y]=project(segment[i]);
          if(i===0) path.moveTo(x,y);
          else path.lineTo(x,y);
        }
        if(polygon) path.closePath();
      }
      if(ref && longest.length>4) labels.push({p:project(longest[longest.length>>1]),kind:'ref',name:ref.split(';')[0]});
    }
    const order=['city','district','ref'];
    labels.sort((a,b)=>order.indexOf(a.kind)-order.indexOf(b.kind));
    return {paths,labels};
  }).catch(e=>{request=undefined;throw e;});
}
export type Region=Awaited<ReturnType<typeof region>>;
export function context(canvas:HTMLCanvasElement,{w,h}:Size) {
  const ratio=Math.min(devicePixelRatio,2);
  if(canvas.width!==Math.round(w*ratio)) canvas.width=Math.round(w*ratio);
  if(canvas.height!==Math.round(h*ratio)) canvas.height=Math.round(h*ratio);
  const g=canvas.getContext('2d')!;
  g.setTransform(ratio,0,0,ratio,0,0);
  g.clearRect(0,0,w,h);
  g.lineCap='round';
  g.lineJoin='round';
  return g;
}
export function baseMap(canvas:HTMLCanvasElement,c:Camera,size:Size,layer:Region) {
  const {w,h}=size;
  const g=context(canvas,size);
  g.fillStyle='#e9f1e7';
  g.fillRect(0,0,w,h);
  const s=c.scale;
  // Keep a continuous sea backdrop if an ultra-wide viewport extends offshore.
  g.fillStyle='#afdaef';
  const shore=Math.ceil(w/2+(east-c.x)*s);
  if(shore<w) g.fillRect(shore-1,0,w-shore+1,h);
  g.save();
  g.translate(w/2-c.x*s,h/2-c.y*s);
  g.scale(s,s);
  const pen=(key:string,color:string,pixels=0)=>{
    const path=layer.paths.get(key);
    if(!path) return;
    if(pixels) {
      g.lineWidth=pixels/s;
      g.strokeStyle=color;
      g.stroke(path);
    } else {
      g.fillStyle=color;
      g.fill(path,'evenodd');
    }
  };
  const wide=Math.min(2,Math.max(.75,Math.sqrt(s/480)));
  pen('builtup','#eeeae4');
  pen('water','#afdaef');
  pen('river','#a3d4ee',1.25*wide);
  pen('rail','#bec6c8',1*wide);
  g.setLineDash([4/s,4/s]);
  pen('rail','#ffffff',.6*wide);
  g.setLineDash([]);
  pen('primary','#d5d9d8',1.95*wide);
  pen('primary','#fff',1.48*wide);
  pen('trunk','#cfd5d3',2.85*wide);
  pen('trunk','#fffdf5',2.05*wide);
  pen('motorway','#ddcaa4',3.7*wide);
  pen('motorway','#fff1c6',2.45*wide);
  g.restore();
  const occupied=[lines[0][0],...lines.map(l=>l.at(-1)!)].map(p=>{
    const [x,y]=screenPoint(p,c,size);
    return {x,y,r:52};
  });
  g.textAlign='center';
  g.textBaseline='middle';
  for(const {p,name,kind} of layer.labels) {
    let [x,y]=screenPoint(p,c,size);
    const city=kind==='city',shield=kind==='ref';
    const r=city?33:shield?18:24;
    if(city) {
      // Make room for terminal markers in dense urban areas.
      if(name==='苏州市') {x-=20;y+=24;}
      if(name==='上海市') {x-=30;y+=14;}
      if(name==='杭州市') y-=12;
    }
    if(x<r||x>w-r||y<14||y>h-18) continue;
    if(occupied.some(q=>Math.abs(x-q.x)<q.r+r+(city?-10:8) && Math.abs(y-q.y)<(city?15:shield?34:42))) continue;
    occupied.push({x,y,r});
    g.font=(city?'700 16':shield?'600 10':'500 12')+'px "Microsoft YaHei", sans-serif';
    if(shield) {
      const width=g.measureText(name).width+9;
      g.beginPath();g.roundRect(x-width/2,y-7,width,14,3);
      g.fillStyle='#79a891';g.fill();
      g.strokeStyle='#fff';g.lineWidth=1;g.stroke();
      g.fillStyle='white';
    } else {
      g.strokeStyle='#ffffffef';g.lineWidth=3.5;
      g.strokeText(name,x,y);
      g.fillStyle=city?'#45546a':'#76818a';
    }
    g.fillText(name,x,y);
  }
}
