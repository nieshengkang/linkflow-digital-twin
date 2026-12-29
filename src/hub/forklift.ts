import { clamp, mix, move } from './timing.ts';
import type { Point, Pose } from './plan.ts';

// All distances in metres. The local front of FL-01 points along -X. The
// unsteered drive axle is the reference for the rear-steered vehicle.
const home = 11.42, retreat = 13.92;
const feedX = 5.46, handoffX = 7.64, feedZ = 11.40;
const dropX = 3.875, dropZ = 13.04;
const front = .749, wheelbase = 1.615, halfTrack = .48, reach = 2.04;
const deck = .38, clearance = .093, underside = .128;
const pickup = 12.2, landed = 46;
export const palletTransfers = [pickup, landed];

export const forkliftSteps: [string, number][] = [
  ['移载', 4], ['取托', 13.4], ['倒车', 19], ['转运', 34], ['落托', landed], ['回位', 65],
];

export function transferAt(t: number) {
  const x = mix(feedX, handoffX, move(t, 1, 6) - move(t, 19, 23.8));
  const phase = t < 1 ? '载货待命' : t < 6 ? '送往交接位' : t < pickup ? '等待叉车取托'
    : t < 19 ? '等待叉车退离' : t < 23.8 ? '空载返回' : '空载待命';
  return { x, z: feedZ, carrying: t < pickup, phase };
}

// A quintic shift merges tangent to both straight aisles at zero curvature.
// q is the X coordinate of the front axle, not the centre of the body.
const turnX = 13.15, span = 5.9, shift = dropZ - feedZ;
function bend(u: number) {
  const z = feedZ + shift * u ** 3 * (10 - 15 * u + 6 * u ** 2);
  const slope = 30 * shift / span * u ** 2 * (1 - u) ** 2;
  const tangent = Math.hypot(1, slope);
  const curvature = 60 * shift * u * (1 - u) * (1 - 2 * u) / (span ** 2 * tangent ** 3);
  return { z, yaw: Math.atan(slope), tangent, curvature };
}

// Distances along each rear tyre's own turning radius. Integrating once makes
// seeking, reversing and exporting deterministic. Front wheel travel is the
// centre distance minus the signed offset times the yaw change.
const intervals = 256;
const distances = [[0], [0], [0]];
for (let i = 0; i < intervals; i++) {
  const { curvature: k, tangent } = bend((i + .5) / intervals);
  const ds = tangent * span / intervals;
  distances[0].push(distances[0][i] + ds);
  for (const [index, side] of [[1, -1], [2, 1]]) {
    const ratio = Math.hypot(1 - side * halfTrack * k, wheelbase * k);
    distances[index].push(distances[index][i] + ds * ratio);
  }
}

function path(t: number) {
  const toFork = handoffX + reach, toSlot = dropX + reach;
  // Fully extract the forks before turning to avoid side-loading the deck.
  const withdraw = 7.75;
  const refX = home + (toFork - home) * move(t, 7, 11.4)
    + (retreat - toFork) * move(t, 15, 22)
    + (toSlot - retreat) * move(t, 26, 42)
    + (withdraw - toSlot) * move(t, 48, 53)
    + (retreat - withdraw) * move(t, 55, 68)
    + (home - retreat) * move(t, 69, 74);
  const q = refX - front;
  const u = (t >= 26 && t < 68) ? clamp((turnX - q) / span) : 0;
  const { z, yaw, curvature } = bend(u);
  const steering = Math.atan(-wheelbase * curvature);
  const index = Math.min(intervals - 1, Math.floor(u * intervals));
  const distance = (track: number) => {
    const points = distances[track];
    const length = mix(points[index], points[index + 1], u * intervals - index);
    return home - refX + length - span * u;
  };
  return { x: q + front * Math.cos(yaw), z: z - front * Math.sin(yaw), yaw, steering, curvature, distance };
}

function forkHeight(t: number) {
  // FL-01 enters the deck openings 35 mm below the top boards. Ownership
  // changes on contact, not when the tines first enter the pallet.
  return clearance + deck * move(t, 3, 6)
    + (underside - clearance) * move(t, 11.4, pickup)
    + .14 * move(t, pickup, 14) - (deck + .14 - .17) * move(t, 23, 25)
    - .17 * move(t, 43, landed) - (underside - clearance) * move(t, landed, 47)
    + .105 * (move(t, 53, 54.6) - move(t, 74, 75.6));
}

function phaseAt(t: number) {
  return t < 3 ? '等待移载' : t < 7 ? '升叉对位' : t < pickup ? '低速进叉' :
    t < 15 ? '举升取托' : t < 23 ? '载货倒车' : t < 26 ? '降低至行驶高度' :
    t < 42 ? '转运至 S-03' : t < landed ? '对位落托' : t < 53 ? '落叉抽离' :
    t < 69 ? '空载倒车' : t < 75.6 ? '返回待命位' : '驻车待命';
}

export function forkliftAt(t: number) {
  const { x, z, yaw, steering } = path(t);
  const speed = (path(t + .01).distance(0) - path(t - .01).distance(0)) / .02;
  return { x, z, yaw, steering, speed, lift: forkHeight(t),
    carrying: t >= pickup && t < landed, phase: phaseAt(t) };
}

export function palletAt(t: number) {
  let p: Point, holder: string, phase: string, yaw = 0;
  if (t < pickup) {
    const cart = transferAt(t);
    p = [cart.x, deck, cart.z];
    holder = 'PT-01';
    phase = cart.phase;
  } else if (t < landed) {
    const lift = path(t);
    yaw = lift.yaw;
    p = [lift.x - reach * Math.cos(yaw), forkHeight(t) - underside, lift.z + reach * Math.sin(yaw)];
    holder = 'FL-01';
    phase = phaseAt(t);
  } else {
    p = [dropX, 0, dropZ];
    holder = 'S-03';
    phase = '已落托';
  }
  return { p, yaw, holder, phase, done: t >= landed };
}

export function forkliftPoses(t: number): Record<string, Pose> {
  const car = path(t), cart = transferAt(t), load = palletAt(t);
  const lift = forkHeight(t) - clearance;
  const lookBack = move(t, 14, 15) - move(t, 21.5, 23) + move(t, 47, 48) - move(t, 67, 69);
  const poses: Record<string, Pose> = {
    Forklift: { p: [car.x, 0, car.z], yaw: car.yaw },
    ForkCarriage: { p: [0, lift, 0] },
    MastRunner: { p: [0, lift / 2, 0] },
    DriverHead: { p: [.22, 1.79, 0], yaw: 1.32 * lookBack },
    TransferCart: { p: [cart.x, 0, cart.z] },
    BufferLoadF: { p: load.p, yaw: load.yaw },
  };
  for (const side of [-1, 1]) {
    const suffix = side < 0 ? 'L' : 'R';
    const offset = side * halfTrack;
    const angle = Math.atan2(-wheelbase * car.curvature, 1 - offset * car.curvature);
    poses['DriveRoll' + suffix] = { p: [-front, .355, offset], roll: (car.distance(0) - offset * car.yaw) / .355 };
    poses['SteerKnuckle' + suffix] = { p: [.866, .27 * (.355 / .345), offset], yaw: angle };
    poses['SteerRoll' + suffix] = { p: [0, 0, 0], roll: car.distance(side < 0 ? 1 : 2) / (.27 * (.355 / .345)) };
    poses['CartAxle' + suffix] = { p: [side * .407, .1275, 0], roll: -(cart.x - feedX) / .115 };
  }
  return poses;
}
