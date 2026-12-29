import type { Point, Pose } from './plan.ts';
import { clamp, mix, move } from './timing.ts';

// The slot and end coordinates denote the underside of the wooden pallet.
// The same pallet remains in the scene from retrieval to the outbound stop.
const portZ = -12.05;
const tableY = .84;
const inset = .197;
const forkStroke = 2.25 - inset;
const insertionGap = .025;
const clearance = .04;
const rollerRadius = .074;
const rollerCount = 21;

function task(index: number, home: Point, column: number, level: number, name: string) {
  const [x, , z] = home;
  const row = index === 0 ? 3 : 6;
  const slot: Point = [x + 2.25, .62 + (level - 1) * 1.63, -25 + (column - 1) * 1.7];
  const end: Point = [x + 4.85, tableY, portZ];
  return {
    id: 'RS-0' + (index + 1), name, station: 'OUT-0' + (index + 1),
    crane: 'SC-0' + (index + 1), source: 'H0' + row + '-0' + column + '-0' + level,
    start: index * 18, x, level, slot, end, homeY: home[1], homeZ: z,
  };
}

export const reserveTasks = [
  task(0, [-12.75, 7.14, -16.50], 3, 6, '纸箱托盘'),
  task(1, [.75, 3.88, -23.30], 4, 4, '缠膜托盘'),
];

// All intervals are local to the task, including first contact and release.
const pickup = 15.6;
const release = 42.8;
const convey = 49.2;
const arrival = 55.2;
const parked = 63.2;
export const reserveTransfers=(index:number)=>[pickup,release,arrival].map(t=>t+reserveTasks[index].start);
const phases: [number, string, boolean][] = [
  [0, '等待取货', true],
  [9.6, '空车寻址', false],
  [10, '货位对准', true],
  [15, '伸叉入托', false],
  [pickup, '贴合托板', false],
  [16.4, '微升离架', false],
  [16.8, '离架确认', true],
  [21.8, '缩叉取货', false],
  [22.2, '收叉确认', true],
  [36.2, '载货出巷', false],
  [36.6, '辊道对准', true],
  [41.6, '伸叉交接', false],
  [42, '交接确认', true],
  [release, '落托交接', false],
  [43.4, '空叉下降', false],
  [43.8, '脱离托板', true],
  [48.8, '空叉收回', false],
  [convey, '收叉确认', true],
  [parked, '空车回程', false],
  [Infinity, '原位待命', true],
];

export function stackerAt(index: number, t: number) {
  const job = reserveTasks[index];
  const u = t - job.start;
  const [, base, depth] = job.slot;
  const [, phase, stopped] = phases.find(([end]) => u < end)!;
  const homeward = move(u, convey, parked);
  const z = mix(mix(mix(job.homeZ, depth, move(u, 0, 9.6)), portZ, move(u, 22.2, 36.2)),
    job.homeZ, homeward);

  // Enter the pallet with 25 mm of headroom. Only lift after the telescopic
  // stage is fully extended. Travel cannot start until both stages retract.
  let y = mix(job.homeY, base - insertionGap, move(u, .6, 9.6));
  y = mix(y, base, move(u, 15, pickup));
  y = mix(y, base + clearance, move(u, pickup, 16.4));
  y = mix(y, tableY + clearance, move(u, 22.2, 36.2));
  y = mix(y, tableY, move(u, 42, release));
  y = mix(y, tableY - insertionGap, move(u, release, 43.4));
  y = mix(y, job.homeY, homeward);
  const fork = clamp(move(u, 10, 15) - move(u, 16.8, 21.8)
    + move(u, 36.6, 41.6) - move(u, 43.8, 48.8));
  const targetLevel = u < 22.2 ? job.level : u < convey ? 1 : Math.round((job.homeY - .62) / 1.63) + 1;
  return { x: job.x, y, z, stopped, targetLevel, phase, fork, carrying: u >= pickup && u < release };
}

function pallet(index: number, t: number, crane: ReturnType<typeof stackerAt>) {
  const job = reserveTasks[index];
  const u = t - job.start;
  let p: Point;
  if (crane.carrying) {
    p = [crane.x + inset + crane.fork * forkStroke, crane.y, crane.z];
    return { p, holder: job.crane, phase: crane.phase, done: false };
  }
  if (u < pickup) {
    p = [...job.slot];
    const phase = u < 10 ? '在库待取' : crane.phase;
    return { p, holder: job.source, phase, done: false };
  }
  const done = u >= arrival;
  p = [mix(job.slot[0], job.end[0], move(u, convey, arrival)), tableY, portZ];
  const phase = done ? '末端暂存' : u < convey ? '等待退叉' : '辊道输送';
  return { p, holder: job.station, phase, done };
}

export function reserveAt(index: number, t: number) {
  return pallet(index, t, stackerAt(index, t));
}

export function reservePoses(t: number): Record<string, Pose> {
  const poses: Record<string, Pose> = {};
  reserveTasks.forEach((job, index) => {
    const n = index + 1;
    const crane = stackerAt(index, t);
    const load = pallet(index, t, crane);
    const stroke = crane.fork * forkStroke;
    poses['Stacker' + n] = { p: [crane.x, 0, crane.z] };
    poses['Carriage' + n] = { p: [0, crane.y, 0] };
    poses['ReserveStage' + n] = { p: [stroke / 2, 0, 0] };
    poses['ReserveFork' + n] = { p: [stroke, 0, 0] };
    poses['ReserveLoad' + n] = { p: load.p };
    // Positive X transport means clockwise rotation about +Z. The line runs
    // only once the fork is out, and stops with the pallet at the buffer.
    const roll = load.holder === job.station ? -(load.p[0] - job.slot[0]) / rollerRadius : 0;
    for (let j = 0; j < rollerCount; j++) {
      poses['ReserveDrum' + n + '_' + j] = {
        p: [-.66 + j * .196, tableY - rollerRadius, 0], roll,
      };
    }
  });
  return poses;
}

export function reserveSteps(index: number): [string, number][] {
  const { start } = reserveTasks[index];
  return [
    ['伸叉', start + 13.4], ['取货', start + 19.4], ['出巷', start + 29.2],
    ['交接', start + release], ['输送', start + 52.2], ['暂存', start + arrival],
  ];
}
