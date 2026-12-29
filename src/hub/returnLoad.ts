import type { Point, Pose } from './plan.ts';
import { slotPose } from './plan.ts';
import { mix, move } from './timing.ts';
import { qualityPoses } from './quality.ts';

// RT-03 is a returnable cage. It travels in an unallocated position and
// never contributes to outbound order counts or shipped quantities.
export const returnSlot = 'T3-A3';
const laneZ = 7.05, receiveX = 6.4, handoffX = 9.95, deckY = .49;
const pickup = 60, landing = 70, received = 76;
const runningHeight = 4.02;

function shuttleX(t:number) {
  return mix(receiveX,handoffX,move(t,48,54)-move(t,72,received));
}

// The bridge and trolley align while the hook is clear of the canopy. Use
// the final parked pose only: returning home must not follow a departing cab.
function hook(t:number):Point {
  const [sx,sy,sz] = slotPose(returnSlot,pickup).p;
  return [
    mix(handoffX,sx,move(t,55,57.8)-move(t,63.55,67)),
    runningHeight - (runningHeight-sy)*(move(t,57.9,59.6)-move(t,pickup,63.4))
      - (runningHeight-deckY)*(move(t,67.15,landing)-move(t,70.45,73.6)),
    mix(laneZ,sz,move(t,55.45,57.85)-move(t,63.65,66.4)),
  ];
}

function cagePose(t:number,grip:Point,x:number):Pose {
  if (t < pickup) {
    const {p,yaw} = slotPose(returnSlot,t);
    return {p,yaw:yaw ?? 0};
  }
  return {p:t < landing ? grip : [x,deckY,laneZ],yaw:0};
}

export function returnPose(t:number):Pose {
  return cagePose(t,hook(t),shuttleX(t));
}

export function returnPoint(t:number):Point {
  return returnPose(t).p;
}

export function returnAt(t:number) {
  const holder = t < pickup ? 'TRK-03' : t < landing ? '3 号吊具'
    : t < received ? 'RC-03' : '返空接收位';
  const phase = t < 53 ? '随车待卸' : t < 55 ? '开篷待卸' : t < 57.9 ? '吊具对位'
    : t < 59.6 ? '下放吊具' : t < pickup ? '锁紧器具' : t < 63.55 ? '吊离车厢'
    : t < 67.15 ? '横移回仓' : t < landing ? '下放至移载车' : t < 72 ? '落座解锁'
    : t < received ? '短驳回仓' : '返空已接收';
  return {phase,holder,unloaded:t>=pickup,received:t>=received};
}

export function returnPoses(t:number):Record<string,Pose> {
  const grip = hook(t), [x,y,z] = grip;
  const cartX = shuttleX(t);
  const cage = cagePose(t,grip,cartX);
  const lock = move(t,59.6,pickup)-move(t,landing,70.4);
  const poses:Record<string,Pose> = {
    Crane3: {p:[x,0,laneZ]},
    Trolley3: {p:[x,5.686,z]},
    Winch3: {p:[x,5.62,z],scale:[1,5.62-y-.91,1]},
    Grip3: {p:grip},
    'RT-03': cage,
    ...qualityPoses(t,cage),
    ReturnShuttle: {p:[cartX,0,laneZ]},
  };
  for (const side of [-1,1]) {
    const suffix = side < 0 ? 'L' : 'R';
    // Shoe origins are local to the spreader. A positive mechanical ledge
    // carries the cage even without friction against the steel uprights.
    poses['ReturnJaw'+suffix] = {p:[side*mix(.618,.552,lock),.17,0]};
    poses['ReturnAxle'+suffix] = {
      p:[side*.493,.194,0],roll:-(cartX-receiveX)/.119,
    };
  }
  return poses;
}
