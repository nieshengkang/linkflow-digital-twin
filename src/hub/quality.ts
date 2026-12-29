import type { Point, Pose } from './plan.ts';
import { mix, move } from './timing.ts';
import { returnAt, returnPose } from './returnLoad.ts';

// Two returns ride inside RT-03. The cage remains on its original shuttle
// after receipt. Only the items inside are lifted into the inspection cell.
const receive = 76, lift = 78, crossing = 81, docked = 88, landed = 91;
const inspect = 96, divide = 99.5, finish = 104;
const bridgeX = 6.4, cageZ = 7.05, tableZ = 22.48, table = .91;
const height = .36, base = .18, spread = .225;
const units = [
  { id: 'RQ-031', offset: -spread, read: 94.8, result: '完好', target: '合格回库位 A-01' },
  { id: 'RQ-032', offset: spread, read: 95.2, result: '破损', target: '破损隔离位 H-01' },
] as const;

export const qualitySteps: [string, number][] = [
  ['接收', receive], ['提取', 79.8], ['跨区移送', 85], ['扫码质检', 95],
  ['判定', inspect], ['分流', 102], ['入位', finish],
];

function motion(t: number, cage: Pose) {
  const z = mix(cageZ, tableZ, move(t, crossing, docked));
  const contact = .49 + base + height;
  const high = 3.26 + height;
  const head = high + (contact - high) * (move(t, receive, lift) - move(t, lift, crossing))
    + (table + height - high) * (move(t, docked, landed) - move(t, 91.36, 94));
  const scan = mix(2.383, 3.517, move(t, 94.4, 95.6));
  const belt = mix(bridgeX, 2.95, move(t, 91.58, 94.3)) - 3.625 * move(t, inspect, divide);
  const divert = move(t, divide, 100) - move(t, 103.5, finish);
  const cross = mix(tableZ, 27.25, move(t, 100, 103.5));
  const restock = 5.52 * move(t, 99.8, finish);
  const points = units.map(({ offset }, i): Point => {
    if (t < lift) {
      const [x, y, z] = cage.p, yaw = cage.yaw ?? 0;
      return [x + offset*Math.cos(yaw), y + base, z - offset*Math.sin(yaw)];
    }
    if (t < landed) return [bridgeX + offset, head-height, z];
    return i === 0 ? [belt+offset-restock, table, tableZ] : [belt+offset, table+.048*divert, cross];
  });
  return { points, z, head, scan, divert, cross, belt, restock, yaw: t < lift ? cage.yaw ?? 0 : 0 };
}

const gate = (on: boolean): Point => on ? [1, 1, 1] : [.001, .001, .001];
export function qualityPoses(t: number, cage = returnPose(t)): Record<string, Pose> {
  const { points, yaw, head, z, scan, divert, belt, restock, cross } = motion(t, cage);
  const poses: Record<string, Pose> = {
    QualityCarriage: { p: [bridgeX, 4.75, z] },
    QualityCable: { p: [bridgeX, 4.7, z], scale: [1, 4.7-head-.23, 1] },
    QualityHead: { p: [bridgeX, head, z] },
    QualityBogies: { p: [bridgeX, 5.025, z], pitch: (z-cageZ)/.095 },
    QualityReader: { p: [scan, 1.994, tableZ] },
    QualityBeam: { p: [scan, 1.542, tableZ], scale: gate(t>=94.4 && t<95.6) },
    QualityPass: { p: [2.325, 2.278, 23.17], scale: gate(t>=inspect) },
    QualityReject: { p: [3.575, 2.278, 23.17], scale: gate(t>=inspect) },
    QualityTransfer: { p: [-.45, table+.048*divert-.026*(1-move(t,99.35,divide)+move(t,104,104.28)), tableZ] },
    QualityShutter: { p: [-.45, 1.047+.733*(move(t,99,100)-move(t,103.6,104.8)), 25.27] },
    QualityFeedWheel: { p: [4.694, table-.06, tableZ], roll: (bridgeX-belt)/.06 },
    QualityRackWheel: { p: [-4.426, table-.06, tableZ], roll: restock/.06 },
    QualitySpurWheel: { p: [-.45, table+.048*divert-.06, 24.182], pitch: (cross-tableZ)/.06 },
  };
  units.forEach(({ id }, i) => { poses[id] = { p: points[i], yaw }; });
  return poses;
}

export function qualityAt(t: number) {
  const { points, yaw } = motion(t, returnPose(t));
  const inspected = t>=inspect, done = t>=finish;
  const phase = t<receive ? '待接收' : t<lift ? '接收对位' : t<crossing ? '真空提取'
    : t<docked ? '跨区移送' : t<landed ? '落件交接' : t<94.4 ? '送至检测位'
    : !inspected ? '扫码与外观检测' : t<divide ? '判定分流' : !done ? '分类入位' : '质检完成';
  const holder = t<receive ? returnAt(t).holder : t<lift ? 'RT-03 返空笼'
    : t<landed ? 'QC-01 移载吊具' : t<inspect ? '视觉检测线' : !done ? '分流辊道' : '退货质检中心';
  const items = units.map(({ id, read, result, target }, i) => ({
    id, p: points[i], yaw, scanned: t>=read, inspected, done,
    phase: done ? i===0 ? '完好已回库' : '破损已隔离' : phase,
    holder: done ? target : t>=divide && i===1 ? '隔离移载带' : holder,
    result: inspected ? result : '待检', destination: inspected ? target : '待判定',
  }));
  const received = t>=receive ? units.length : 0;
  const restocked = Number(done), isolated = Number(done);
  return { phase, holder, p: points[0], total: units.length, received,
    scanned: items.filter(i=>i.scanned).length, inspected: inspected ? units.length : 0,
    restocked, isolated, pending: received-restocked-isolated, done, items };
}
