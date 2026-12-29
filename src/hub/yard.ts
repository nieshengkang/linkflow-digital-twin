import { clamp, duration, mix, move } from './timing.ts';
import type { Point, Pose } from './plan.ts';

// Metres, Y up. The pivot is midway between the two rear axles. The
// truck origin is at its tail, so all cargo must rotate about that origin.
export const parkX=11.8;
export const docks=[-4.15,1.45,7.05];
export const arrivals=[0,36,53];
export const calls=[0,10,30];
export const reverseAt=[0,22.6,40.6];
export const departures=[70,78,86];
export const exitTime=(lane:number)=>departures[lane]+16;
export const entryZ=25.45, barrierX=60;
export const curtainDepth=.108;
const pivot=1.834*1.258;
const axleOffsets=[1.274,2.394,5.888,8.146];
const parked=pivot+parkX;
const turnX=38;
const approachZ=docks[0];
const halfTurn=Math.PI;

function outbound(lane:number,d:number) {
  // Accelerate off the dock, meet the gantry speed limit and keep moving
  // until the entire body clears the outbound loop detector at x=60.
  const accel=2.8, cruise=(barrierX+curtainDepth-parkX)/(16-accel/2);
  const run=Math.max(0,d);
  const metres=cruise*(run<accel ? run*run/(2*accel):run-accel/2);
  const x=parked+metres;
  // Quintic lane change with zero curvature at either end. Yaw is the
  // tangent of the rear axle path, not an interpolation of the cab angle.
  const u=clamp((x-24)/27);
  const z=mix(docks[lane],approachZ,u*u*u*(10+u*(-15+6*u)));
  const slope=(approachZ-docks[lane])*30*(u*(1-u))**2/27;
  return {x,z,yaw:-Math.atan(slope)};
}

// Longer acceleration and deceleration across the marked stop lines.
function ramp(t:number,start:number,end:number) {
  const x=clamp((t-start)/(end-start)),k=.29;
  return (x<k ? x*x/(2*k):x>1-k?1-k-(1-x)**2/(2*k):x-k/2)/(1-k);
}

function axle(lane:number,t:number) {
  if(lane===0 || t>=arrivals[lane]) return outbound(lane,t-departures[lane]);
  const begin=calls[lane], reverse=reverseAt[lane];
  if(t<begin) {
    // The reefer is already booked in. The third truck brakes at the
    // reader, enters Q-02, then closes the gap when Q-01 is vacated.
    const brake=Math.max(0,1-t/2.1);
    const x=lane===1 ? 41.5 : 73+4*brake*brake-17.5*ramp(t,3.2,9)-14*ramp(t,12,18);
    return {x,z:entryZ,yaw:halfTurn};
  }
  if(t<begin+2) return {x:mix(41.5,turnX,(1-Math.cos((t-begin)*Math.PI/2))/2),z:entryZ,yaw:halfTurn};
  if(t<reverse) {
    const radius=(entryZ-docks[lane])*.5;
    const yaw=halfTurn*(1-move(t,begin+2,reverse-.7));
    return {x:turnX-radius*Math.sin(yaw),z:docks[lane]+radius*(1-Math.cos(yaw)),yaw};
  }
  // Back straight along the guide lines, decelerating to the dock bumpers.
  return {x:mix(turnX,parked,move(t,reverse,arrivals[lane])),z:docks[lane],yaw:0};
}

export function truckPose(lane:number,t:number) {
  const {x,z,yaw}=axle(lane,t);
  const p:Point=[x-pivot*Math.cos(yaw),0,z+pivot*Math.sin(yaw)];
  return {p,yaw};
}
export function onTruck(lane:number,t:number,[dx,y,dz]:Point) {
  const {p:[x,,z],yaw}=truckPose(lane,t), c=Math.cos(yaw),s=Math.sin(yaw);
  const p:Point=[x+dx*c+dz*s,y,z-dx*s+dz*c];
  return {p,yaw};
}
export function drive(lane:number,t:number) {
  const a=axle(lane,t-.02),b=axle(lane,t+.02);
  const speedKmh=Math.round(900*Math.hypot(b.x-a.x,b.z-a.z))/10;
  const reversing=lane>0 && t>=reverseAt[lane] && t<arrivals[lane];
  const gear=reversing?'R' as const:speedKmh>0?'D' as const:'P' as const;
  return {gear,speedKmh};
}

// Integrate the signed wheel paths once on Blender's sample grid. Keeping
// distance absolute makes a backwards seek identical to normal playback.
const fps=25;
const wheels=axleOffsets.flatMap((x,k)=>[-1,1].map(side=>({x,k,side,z:.967*side})));
const paths=docks.map((_,lane)=>{
  const totals=wheels.map(()=>0);
  let previous=axle(lane,0);
  return Array.from({length:duration*fps+1},(_,i)=>{
    const t=i/fps, current=axle(lane,t);
    const da=current.yaw-previous.yaw;
    const ds=Math.hypot(current.x-previous.x,current.z-previous.z)*(t>reverseAt[lane]&&t<=arrivals[lane]?-1:1);
    previous=current;
    return wheels.map(({x,k,z},j)=>{
      const run=ds+da*z*1.347, lateral=da*(x*1.258-pivot);
      totals[j]+=Math.sign(ds)*Math.hypot(run,lateral);
      // Both front axles steer. The tandem rear bogie stays parallel.
      let steer=k<2||Math.abs(run)<1e-8?0:Math.atan(lateral/run);
      if(k>=2 && lane>0 && t<reverseAt[lane]) {
        const radius=(entryZ-docks[lane])*.5;
        const lock=Math.atan((pivot-x*1.258)/(radius-z*1.347));
        steer=lock*(move(t,calls[lane]+1.7,calls[lane]+2.35)-move(t,reverseAt[lane]-.96,reverseAt[lane]-.08));
      }
      return {roll:-totals[j]/.503,steer};
    });
  });
});
export function gateLift(t:number,entry:boolean) {
  if(entry) return move(t,2.1,3.2)-move(t,8.4,9.8);
  return Math.max(...departures.map(at=>move(t,at+10.1,at+11.8)-move(t,at+16.36,at+17.96)));
}
export function yardPoses(t:number) {
  const poses:Record<string,Pose>={};
  for(const entry of [true,false]) {
    const key=entry?'GateIn':'GateOut', z=entry?28.3:-1.3;
    const lift=gateLift(t,entry);
    poses[key]={p:[barrierX,1.16,z],pitch:lift*Math.PI/2};
    for(const green of [true,false]) {
      const scale=green===(lift>.999)?1:.001;
      poses[key+(green?'Green':'Red')]={p:[entry?61:59,green?2:2.35,z],scale:[scale,scale,scale]};
    }
  }
  const frame=clamp(t/duration)*duration*fps, i=Math.floor(frame);
  for(const [lane,path] of paths.entries()) {
    const n=lane+1;
    poses['Truck'+n]=truckPose(lane,t);
    for(const [j,{x,k,side,z}] of wheels.entries()) {
      const a=path[i][j], b=path[Math.min(i+1,path.length-1)][j];
      poses['Wheel'+n+'_'+k+(side>0?'R':'L')]={p:[x*1.258,.503,z*1.347],
        roll:mix(a.roll,b.roll,frame-i),yaw:mix(a.steer,b.steer,frame-i)};
    }
    const {gear,speedKmh}=drive(lane,t);
    const backing=gear==='R', braking=gear==='P'||drive(lane,t+.16).speedKmh<speedKmh;
    // Separate reversing and brake lights on the rear crossmember.
    for(const [key,on] of [['Stop',braking],['Back',backing]] as const) {
      const v=on?1:.001;
      poses[key+n]={p:[-.032,.93,0],scale:[v,v,v]};
    }
    const open=lane===0?1:move(t,arrivals[lane],arrivals[lane]+2);
    const roof=1-open+move(t,departures[lane]-3.5,departures[lane]-.6);
    poses['Canvas'+n]={p:[6.48,3.62,0],scale:[Math.max(.018,roof),1,1]};
  }
  return poses;
}
