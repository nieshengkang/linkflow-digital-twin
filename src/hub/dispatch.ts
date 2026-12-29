import { TRUCK_UNITS } from '../data/mockData.ts';
import { jobs } from './plan.ts';
import { arrivals, calls, departures, exitTime, gateLift } from './yard.ts';
import { enteredAt, serviceAt } from './yardStatus.ts';
import { clamp } from './timing.ts';

// In the current wave TRK-01 and TRK-02 have already checked in.
// A tare and a return cage with its contents are simulated site measurements.
// Neither is part of the outbound order weight.
const inbound = TRUCK_UNITS[2];
const tareKg = 8370, returnKg = 96;
const netKg = Math.round((inbound.loadedKg + returnKg)*10)/10;
export const inboundGrossKg = Math.round((tareKg + netKg)*10)/10;
export const weighAt = 2.1;

export function checkInAt(t:number) {
  const read = t>=.65, matched = t>=1.45, weighed = t>=weighAt;
  const passed = t>=enteredAt;
  const phase = !read?'识别车牌':!matched?'核对预约':!weighed?'地磅称重':t<3.2?'抬杆放行':!passed?'车辆通过':'入园完成';
  return {phase,read,matched,weighed,passed,plate:read?inbound.plate:null,
    reservation:matched?'IN-03 · '+inbound.dockLabel:null,tareKg,
    grossKg:weighed?inboundGrossKg:null,netKg:weighed?netKg:null,returnKg,
    raised:gateLift(t,true)>.999};
}

export function checkOutAt(t:number) {
  const lane = departures.filter(at=>t>=at+10).length-1;
  const n = Math.max(0,lane);
  const cleared = t>=exitTime(n);
  return {lane:n,raised:gateLift(t,false)>.999,cleared,
    phase:lane<0?'等待出园':cleared?'已出园':t<departures[n]+11.8?'核验抬杆':'车辆通过'};
}

export function waitingAt(t:number) {
  return [1,2].filter(i=>t>=(i===1?0:9) && t<calls[i])
    .map(i=>({lane:i,call:calls[i],seconds:Math.ceil(calls[i]-t),
      bay:i===2&&t<18?t<12?'Q-02':'移位中':'Q-01'}));
}

export function berthAt(lane:number,t:number) {
  const start=arrivals[lane], end=departures[lane], finish=serviceAt(lane);
  const booked=t<start, occupied=!booked && t<end;
  const moves=jobs.filter(job=>job.lane===lane);
  // Progress is along the scheduled handling intervals, never the truck's
  // preloaded pallet count. D03 has only the reverse-logistics unloading job.
  const progress=lane===2?clamp((t-55)/(finish-55)):
    moves.reduce((n,j)=>n+clamp((t-j.handoff)/(j.loaded-j.handoff)),0)/moves.length;
  const done=lane===2?Number(t>=finish):moves.filter(j=>t>=j.loaded).length;
  return {start,end,finish,booked,occupied,progress,done,total:lane===2?1:moves.length,
    phase:booked?'已预约':!occupied?'空闲':t>=finish?'待发车':lane===2?'卸货':'装车',
    detail:lane===2?'RT-03':moves.map(j=>j.box.code).join(' / ')};
}
