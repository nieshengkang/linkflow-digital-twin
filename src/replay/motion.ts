import { archive, stageNames } from '../data/journey.ts';

// World axes are X along the line, Y up, Z toward the operator. All handoffs
// use a single parcel pose. Time is absolute, so seeking never stacks deltas.
export const stageMs = 6000;
// A paused chapter and its projected station always land on the same pose.
export const stops = [.5, 1.9, 2.88, 3.5, 4.85, 5.66] as const;
export const duration = archive.flow.length * stageMs;
export const clamp = (t: number) => Math.min(1, Math.max(0, t));
const ease = (t: number) => t * t * (3 - 2 * t);
const marks = [0.93, 1.78, 2.96, 3.94, 4.79, 5.93];
export const sortingGateX = -4.5;
export const laneOffset = 1.68;
export const agvPath = (p: number) => laneOffset * (1 + Math.cos(Math.PI * p)) * .5;

const times = [486, ...archive.flow.map(item => {
  const [h, m] = item.time.split(':').map(Number);
  return h * 60 + m;
})];

export function timeText(seconds: number) {
  return [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
}

export function motionAt(ms: number) {
  const s = Math.min(duration, Math.max(ms, 0)) / stageMs;
  const index = Math.min(5, Math.floor(s));
  const t = s - index;
  const move = (start: number, end: number) => ease(clamp((s - start) / (end - start)));
  const truckTravel = 11.8 * Math.pow(clamp((s - 5.13) / 0.8), 1.65);
  const agvTravel = move(3.18, 3.94) - move(4.68, 5.81);
  const agvX = .75 + 6.1 * agvTravel;
  const agvZ = agvPath(agvTravel);
  const agvYaw = Math.atan(laneOffset * .5 * Math.PI * Math.sin(Math.PI * agvTravel) / 6.1);
  const shift = move(2.78, 2.96);
  const diverter = laneOffset * (shift - move(3.14, 3.38));
  const hoist = move(1.02, 1.36) - move(2.26, 2.44);
  const fork = move(1.37, 1.78) - move(2.04, 2.26);
  // Travel low between the sorting belt and the higher vehicle bed.
  const deck = .72 + .33 * (move(2.68, 2.88) - move(3.12, 3.34))
    + .66 * (move(3.94, 4.27) - move(4.52, 4.75));
  const unloaded = s >= 4.43;
  const onAgv = s >= 3.1 && !unloaded;
  const onRack = s >= marks[1] && s < 2.1;
  const loaded = s >= marks[4];
  const departed = s >= marks[5];
  const x = s < 1 ? -15.5 + 7.5 * move(.02, .93)
    : s < 3.1 ? -8 + 6.13 * move(2.45, 2.78) + 2.62 * move(2.96, 3.1)
    : s < 4.27 ? agvX
    : 6.85 + 5.12 * move(4.27, 4.79) + truckTravel;
  const y = s < 3.1 ? 1.05 + hoist * .83 : s < 4.27 ? deck : 1.38;
  const z = s < 3.1 ? -2.04 * fork + laneOffset * shift : onAgv ? agvZ : 0;
  const yaw = onAgv ? agvYaw : 0;
  const shutter = move(4.8, 5.09);
  const completed = marks.filter(mark => s >= mark).length;
  const fraction = Math.min(1, t / (marks[index] - index));
  const seconds = Math.floor(60 * (times[index] + (times[index + 1] - times[index]) * fraction));
  const time = timeText(seconds);
  const detail = [
    t < .45 ? '收货输送线进料' : t < .74 ? '扫描箱码，核对入库单' : '送至上架升降台',
    t < .37 ? '堆垛机抬升货箱' : t < .78 ? '货叉送入 B-1-02' : '上架完成，库位已锁定',
    t < .45 ? '库位取货，降至输送线' : t < .78 ? '分拣线扫码复核' : t < .96 ? '侧推分流至 02 号口' : '复核通过，准备交接',
    t < .18 ? 'AGV-02 接驳货箱' : t < .94 ? 'AGV-02 载货驶往月台' : '已到达 2 号装卸口',
    t < .27 ? '升降台对齐车厢' : t < .79 ? '货箱移入 T6-A3' : '装车复称完成，关闭厢门',
    t < .13 ? '封厢，核验电子运单' : t < .93 ? 'TRK-06 驶出园区' : '已发运至苏州工业园区仓',
  ][index];
  const location = departed ? '已出园 · 前往苏州工业园区仓' : loaded ? 'TRK-06 · T6-A3'
    : unloaded ? '2 号装卸口 · 装车中' : onAgv ? 'AGV-02 · 月台接驳'
    : onRack ? 'B 区货架 · B-1-02' : s >= 2.45 ? '分拣线 · 02 号口'
    : s >= .93 ? 'B 区 · 堆垛机 SC-01' : '中心仓 · 收货区';
  return {
    s, index, t, time, seconds, completed, location, detail, stage: stageNames[archive.flow[index].id],
    onRack, onAgv, loaded, departed, x, y, z, yaw, deck, hoist, fork,
    agvX, agvZ, agvYaw, truckTravel, shutter, diverter, unloaded,
  };
}

export type Frame = ReturnType<typeof motionAt>;
