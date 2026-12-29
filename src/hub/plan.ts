import { BOX_CATALOG, RACK_ZONES, TRUCK_UNITS } from '../data/mockData.ts';
import type { CargoBox } from '../types';

// Metric floor plan shared by Blender, the WebGL viewer and the order ledger.
// Y is up. The three trucks park facing east, A/B/C rows run across the bed.
export type Point = [number, number, number];
export type Pose = { p: Point; scale?: Point; yaw?: number; roll?: number };
export const duration = 88;
export const initialTime = 9;
export const rackZ = -8.5;
export const pickupZ = -6.35;
export const transferX = 9.55;
export const parkX = 11.8;
export const rackCentres = [-13.8, -4.4, 5];
export const docks = [-4.15, 1.45, 7.05];
export const departures = [70, 75, 80];
export const exitTime = (lane: number) => departures[lane] + 6;
export const truckLane = (id: string) => TRUCK_UNITS.findIndex(t => t.id === id);
export const clamp = (x: number) => Math.max(0, Math.min(x, 1));
const mix = (a: number, b: number, f: number) => a + (b - a) * f;
// Short acceleration and braking ramps with a constant cruising speed.
function move(t: number, start: number, end: number) {
  const x = clamp((t - start) / (end - start)), k = .16;
  return (x < k ? .5*x*x/k : x > 1-k ? 1-k-.5*(1-x)*(1-x)/k : x-k/2) / (1-k);
}

export function bayPoint(code: string): Point {
  const [zone, tier, col] = code.split('-');
  return [rackCentres['ABC'.indexOf(zone)] + (+col - 2.5)*2.16, [.16,1.88,3.6][+tier-1], rackZ];
}
export function slotPoint(label: string, offset = 0): Point {
  const lane = +label[1]-1;
  return [parkX + .79 + (+label[4]-1)*1.304 + offset, 1.41, docks[lane] + ('ABC'.indexOf(label[3])-1)*.918];
}
export function travel(lane: number, t: number) {
  const start = departures[lane];
  return (lane === 2 ? 10*(1-move(t,0,15)) : 0) + 19*move(t,start,start+8);
}
export const jobs = [
  { id:'bx-4092', pick:0, dock:23, agent:0 },
  { id:'wp-2108', pick:10, dock:37, agent:1 },
  { id:'bx-3175', pick:41, dock:58, agent:2 },
].map(item => {
  const box = BOX_CATALOG.find(b => b.id === item.id)!;
  const lane = truckLane(box.truckId!);
  return { ...item, box, lane, bay:bayPoint(box.bayCode!), slot:slotPoint(box.truckSlotLabel!),
    lift:item.pick+2, carry:item.pick+4, handoff:item.dock+2, loaded:item.dock+8 };
});
export type Job = typeof jobs[number];
export const jobFor = (id: string) => jobs.find(job => job.id === id);
export const goods = BOX_CATALOG.map(box => ({
  id:box.id, type:box.cargoType, bay:box.bayCode, slot:box.truckSlotLabel,
  point:box.bayCode ? bayPoint(box.bayCode) : slotPoint(box.truckSlotLabel!),
}));
export const racks = RACK_ZONES.map((zone, i) => ({ id:zone.id, x:rackCentres[i], z:rackZ }));

// Two powered forks slide into the tray. The carrier stays clear of the uprights,
// retracts before lowering, then travels sideways in its own aisle.
export function carrier(job: Job, t: number) {
  const { agent, pick, bay:[bx,by], lane, dock } = job;
  const a = t-pick, d = t-dock;
  let x = bx, z = pickupZ;
  if (agent === 1) x -= 2.65*(1-move(t,8,10));
  if (agent === 2) {
    x += (3.3-bx)*(1-move(t,24,29));
    z += (7.05+1.28)*(1-move(t,18,24)) + (-1.28-pickupZ)*(1-move(t,37,41));
  }
  const turn = agent === 1 ? 11 : 8;
  z += (docks[lane]-pickupZ)*move(a,6,turn);
  x += (transferX-bx)*move(t,pick+turn,dock);
  const home = [-10.5,3.3,.35][agent];
  x += (home-transferX)*move(d,4,agent === 0 ? 16 : 10);
  if (agent === 1) z += (7.05-docks[lane])*move(d,11,15);
  const fork = move(a,.95,2)-move(a,2.4,4);
  const deck = .72+(by-.72)*(move(a,0,.95)-move(a,4.1,6))
    + .075*(move(a,2,2.4)-move(a,4.1,6));
  return { x, z, deck, fork, carrying:t>=job.lift && t<job.handoff };
}

// Overhead bridge collects a load, clears the trailer lip, traverses to its
// assigned column, lowers into the selected row and returns above the stop.
export function hoist(job: Job, t: number): Point {
  const d = t-job.dock, [sx,,sz] = job.slot;
  const slide = move(d,4,6)-move(d,10,14);
  return [mix(transferX,sx,slide), 4.02-3.30*(move(d,0,2)-move(d,2,4))
    -2.61*(move(d,6,8)-move(d,8.3,10)), mix(docks[job.lane],sz,slide)];
}

export function cargoPoint(box: CargoBox, t: number): Point {
  const job = jobFor(box.id);
  if (job && t>=job.lift && t<job.loaded) {
    if (t >= job.handoff) return hoist(job,t);
    const { x,z,deck,fork } = carrier(job,t);
    return [x,deck,z+(rackZ-pickupZ)*fork];
  }
  if (box.bayCode && (!job || t<job.lift)) return bayPoint(box.bayCode);
  return slotPoint(box.truckSlotLabel!,travel(truckLane(box.truckId!),t));
}

// The intake loop holds pre-admission totes. They do not enter outbound inventory.
export const readers = [[-12.04,5.07],[-7.83,8.03]];
export const intakeCount = 12;
export const intakeId = (i:number) => 'IN-'+String(i+1).padStart(2,'0');
export const intakeIndex = (id:string) => Number(id.slice(3))-1;
const loopLength=2*(14+Math.PI*1.48);
export const beltSpeed=loopLength/32;
const progress=(i:number,t:number)=>(i/intakeCount+t/32)%1;
// The two checked parcels transfer laterally on pop-up belts. A second carton
// ahead of each one is already on the spur when the demonstration starts.
export const spurs = [{x:-15.5,index:5}, {x:-6,index:1}].map(({x,index},i)=>({
  x, index, name:'P-0'+(i+1),
  turn:(loopLength/2-3.5-x)/beltSpeed-index*32/intakeCount,
}));
const assignedSpur = (i:number) => spurs.find(line=>line.index===i);
export const spurSeconds=2.8;
export function intakeScan(i:number,t:number) {
  const spur=assignedSpur(i);
  if(spur && t>=spur.turn) return {active:-1, next:null, seconds:null, spur};
  const pos=progress(i,t)*loopLength;
  const offsets=[readers[0][0]+17.5,loopLength/2-3.5-readers[1][0]];
  const distance=offsets.map(at=>(at-pos+loopLength)%loopLength);
  const active=distance.findIndex(d=>Math.min(d,loopLength-d)<.57);
  // Once a beam is active it is the current scan, never the next one.
  const next=active>=0 ? 1-active : distance[0]<distance[1]?0:1;
  const seconds=distance[next]/beltSpeed;
  if(spur && t+seconds>=spur.turn) return {active,next:null,seconds:null,spur};
  return {active,next,seconds,spur};
}
export function tote(i: number, t: number): Pose {
  const spur=assignedSpur(i);
  if(spur && t>=spur.turn) {
    const z=mix(8.03,10.52,move(t,spur.turn,spur.turn+spurSeconds));
    return {p:[spur.x,1.05,z],yaw:Math.PI};
  }
  const straight=14, r=1.48, bend=Math.PI*r;
  const s=progress(i,t)*loopLength;
  const back = s>=straight+bend;
  const u = back ? s-straight-bend : s;
  const sign=back?-1:1, phi=Math.max(0,(u-straight)/r);
  return { p:[-10.5+sign*(u<=straight?u-7:7+r*Math.sin(phi)),1.05,6.55-sign*r*Math.cos(phi)],
    yaw: (back ? Math.PI : 0)-phi };
}

// Two independent rail cranes. Each stop is [seconds, depth index, tier],
// both indices zero based. Dwell at the stops before accelerating again.
const stackerStops = [
  [[0,1,4],[8,6,1],[17,0,5],[24,4,6],[35,0,0],[44,1,4]],
  [[0,5,2],[10,0,6],[19,4,1],[26,6,4],[34,0,2],[44,5,2]],
];
export function stackerAt(index:number,t:number) {
  const stops=stackerStops[index], at=t%44;
  const end=stops.findIndex(stop=>stop[0]>at);
  const [start,col,tier]=stops[end-1], [finish,dest,level]=stops[end];
  const depth=mix(col,dest,move(at,start,finish-1.35));
  const lift=mix(tier,level,move(at,start+.6,finish-.9));
  return {x:index===0?-12.75:.75, z:-14.8-depth*1.7, y:.62+lift*1.63,
    stopped:at>=finish-.9, targetLevel:level+1};
}

export function posesAt(t: number) {
  const poses: Record<string, Pose> = {};
  for (let i=0;i<3;i++) {
    const n=i+1, offset=travel(i,t);
    poses['Truck'+n]={p:[parkX+offset,0,docks[i]]};
    for (let k=0;k<4;k++) poses['Wheel'+n+'_'+k]={p:[[1.274,2.394,5.888,8.146][k],.503,0],roll:-offset/.503};
    const roof = i===2 ? 1 : move(t,departures[i]-3.5,departures[i]-.6);
    poses['Canvas'+n]={p:[6.48,3.62,0],scale:[Math.max(.018,roof),1,1]};
    // The third lane inspects a preloaded vehicle, with no moving crane.
    if(i===2) continue;
    const machine=stackerAt(i,t);
    poses['Stacker'+n]={p:[machine.x,0,machine.z]};
    poses['Carriage'+n]={p:[0,machine.y,0]};
    const elapsed=t-spurs[i].turn;
    const raised=move(elapsed,-.26,0)-move(elapsed,1.51,1.77);
    poses['Transfer'+n]={p:[0,.985+.065*raised,8.03]};
    poses['PackLoad'+n]={p:[spurs[i].x,1.05,mix(10.5,11.9,move(t,3+4*i,6+4*i))]};
    const job=jobs.find(j => j.lane===i && t>=j.dock && t<j.dock+14);
    const [x,y,z]=job ? hoist(job,t) : [transferX,4.02,docks[i]];
    poses['Crane'+n]={p:[x,0,docks[i]]};
    poses['Trolley'+n]={p:[x,5.686,z]};
    poses['Winch'+n]={p:[x,5.62,z],scale:[1,5.62-y-.91,1]};
    poses['Grip'+n]={p:[x,y,z]};
  }
  for (const job of jobs) {
    const { x,z,deck,fork }=carrier(job,t), n=job.agent+1;
    poses['AGV'+n]={p:[x,0,z]};
    poses['Deck'+n]={p:[0,deck,0]};
    poses['Jack'+n]={p:[0,.628,0],scale:[1,Math.max(.014,deck-.695),1]};
    poses['Fork'+n]={p:[0,deck,(rackZ-pickupZ)*fork]};
    poses['Stage'+n]={p:[0,deck,(rackZ-pickupZ)*fork*.5]};
    for (let k=0;k<2;k++) poses['Caster'+n+'_'+k]={p:[k? .62:-.62,.139,0],roll:-(x-job.bay[0])/.139};
  }
  for (const box of BOX_CATALOG) {
    if (box.truckId) poses[box.code]={p:cargoPoint(box,t)};
  }
  for (let i=0;i<intakeCount;i++) poses['Tote'+i]=tote(i,t);
  return poses;
}
