import type { TransportState, TruckUnit } from '../types';
import { TRUCK_UNITS } from '../data/mockData.ts';
import { clamp, duration as yardEnd, mix } from '../hub/timing.ts';
import { exitTime } from '../hub/yard.ts';
import { timeText } from '../replay/motion.ts';
import { roadsData } from './routes.generated.ts';

export type Coord=[number,number];
export const cities=['嘉定','苏州','余杭'];
export const colors=['#1167ef','#008577','#da6415'];
export const originName='浦东中心仓';
const anchors=[[0,914],[31,925],[66,935],[exitTime(0),940],[exitTime(1),942],[exitTime(2),944],[yardEnd,945]];
// After the 106 s Blender wave each simulation second spans two business
// minutes. Positions, arrival times and the business clock share this mapping.
export function businessSeconds(t:number) {
  if(t<0) return anchors[0][1]*60+t*10;
  if(t>=yardEnd) return (945+2*(t-yardEnd))*60;
  const end=anchors.findIndex(([at],i)=>i>0 && t<=at);
  const [a,start]=anchors[end-1], [b,finish]=anchors[end];
  return 60*mix(start,finish,clamp((t-a)/(b-a)));
}
export const clockAt=(t:number)=>Math.round(businessSeconds(t));
export const stamp=(t:number)=>timeText(clockAt(t)).slice(0,5);
const oneDecimal=(n:number)=>Math.round(n*10)/10;

function itinerary(truck:TruckUnit,lane:number) {
  const departureAt=exitTime(lane);
  const [,hours,minutes]=truck.eta.match(/(\d+):(\d+)/)!;
  const arrivalAt=yardEnd+(Number(hours)*60+Number(minutes)-945)/2;
  const manifest=truck.slots.filter(s=>s.boxId).sort((a,b)=>a.col-b.col||a.row-b.row).map(s=>s.boxId!);
  const unloadAt=arrivalAt+2, completeAt=unloadAt+manifest.length, signAt=completeAt+4;
  const weightKg=oneDecimal(truck.slots.reduce((s,item)=>s+item.weightKg,0));
  const {vertices,roads}=roadsData[lane];
  const depart=businessSeconds(departureAt), travel=businessSeconds(arrivalAt)-depart;
  const totalM=vertices.reduce((s,v)=>s+v[2]/10,0);
  // Respect relative OSRM costs for junctions, ramps and highways. Allocate
  // schedule slack across the whole route, including long highway stretches.
  const costs=vertices.map((v)=>Math.max(v[3]/10,v[2]/250));
  const baseline=costs.reduce((a,b)=>a+b);
  if(travel<baseline) throw new Error('班次时间不足 '+truck.code);
  let seconds=0,metres=0,road=0;
  const points=vertices.map(([lon,lat,length],i)=>{
    while(roads[road+1] && roads[road+1][0]<=i) road++;
    const p:Coord=[lon,lat];
    const edge=costs[i]*travel/baseline;
    const result={p,seconds,metres,road:roads[road][1],ref:roads[road][2],speed:edge?length*.36/edge:0};
    if(i<vertices.length-1) {metres+=length/10;seconds+=edge;}
    return result;
  });
  const steps:[string,string,number][]=[
    ['departure','出园',departureAt],['transit','在途',(yardEnd+arrivalAt)/2],
    ['arrive','到站',arrivalAt],['unload','卸货',unloadAt],['check','复核',completeAt],['sign','签收',signAt],
  ];
  return {lane,truckId:truck.id,departureAt,arrivalAt,unloadAt,completeAt,signAt,manifest,weightKg,
    totalM,depart,travel,points,steps};
}
export const routes=TRUCK_UNITS.map(itinerary);
export const journeyEnd=Math.max(...routes.map(r=>r.signAt))+4;
export const previewAt=123;

export function roadPosition(lane:number,t:number) {
  const {points,depart,travel,totalM}=routes[lane];
  const elapsed=Math.max(0,Math.min(travel,businessSeconds(t)-depart));
  let low=0,high=points.length-1;
  while(high-low>1) {
    const mid=(high+low)>>1;
    if(points[mid].seconds<=elapsed) low=mid;
    else high=mid;
  }
  const a=points[low],b=points[high];
  const f=elapsed>=travel?1:clamp((elapsed-a.seconds)/(b.seconds-a.seconds));
  const location:Coord=[mix(a.p[0],b.p[0],f),mix(a.p[1],b.p[1],f)];
  const heading=(Math.atan2((b.p[0]-a.p[0])*Math.cos(location[1]*Math.PI/180),b.p[1]-a.p[1])*180/Math.PI+360)%360;
  const metres=elapsed>=travel?totalM:mix(a.metres,b.metres,f);
  const distanceKm=oneDecimal(metres/1000),totalKm=oneDecimal(totalM/1000);
  return {edge:low,location,heading,progress:metres/totalM,distanceKm,remainingKm:oneDecimal(totalKm-distanceKm),totalKm,
    road:a.road,roadRef:a.ref,speedKmh:elapsed<=0 || elapsed>=travel?0:oneDecimal(a.speed)};
}

/** Invert the business clock for picking a point along a projected road. */
export function edgeTime(lane:number,edge:number,fraction:number) {
  const {points,depart,arrivalAt,departureAt}=routes[lane];
  const target=depart+mix(points[edge].seconds,points[edge+1].seconds,clamp(fraction));
  let low=departureAt,high=arrivalAt;
  for(let i=0;i<32;i++) {
    const middle=(low+high)/2;
    if(businessSeconds(middle)<target) low=middle;
    else high=middle;
  }
  return Math.round(high*1e6)/1e6;
}

export function transportAt(lane:number,t:number,day:number):TransportState {
  const {manifest,departureAt,arrivalAt,unloadAt,completeAt,signAt,steps,weightKg}=routes[lane];
  const unloadProgress=Math.min(manifest.length+1,Math.max(-1,t-unloadAt));
  const unloaded=Math.max(0,Math.min(manifest.length,Math.floor(unloadProgress)));
  const phase=t<departureAt?'scheduled':t<arrivalAt?'enroute':t<unloadAt?'arrived':
    t<completeAt?'unloading':t<signAt?'checking':'signed';
  const status={scheduled:'待出园',enroute:t===departureAt?'已发运':'运输中',
    arrived:'已到站',unloading:'卸货中',checking:'待签收',signed:'已签收'}[phase];
  const date=new Date(day);
  const code=[date.getFullYear(),date.getMonth()+1,date.getDate()].map(n=>String(n).padStart(2,'0')).join('');
  const receipt=t<signAt?undefined:{id:'POD-'+code+'-0'+(lane+1),time:stamp(signAt),receiver:cities[lane]+'收货岗',
    count:manifest.length,weightKg};
  const active=phase==='scheduled'?-1:phase==='enroute'?(t===departureAt?0:1):phase==='arrived'?2:
    phase==='unloading'?3:phase==='checking'?4:6;
  return {phase,status,...roadPosition(lane,t),manifest,unloadProgress,unloaded,
    currentBoxId:phase==='unloading'?manifest[unloaded]:undefined,
    departureAt,arrivalAt,unloadAt,completeAt,signAt,eta:stamp(arrivalAt),receipt,
    steps:steps.map(([key,label,at],i)=>({key,label,at,time:stamp(at),state:i<active?'done':i===active?'active':'pending'}))};
}
