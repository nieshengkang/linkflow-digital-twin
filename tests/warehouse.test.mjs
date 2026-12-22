import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { duration, motionAt, stageMs, stops } from '../src/replay/motion.ts';
import { cameraPose } from '../src/replay/camera.ts';
import { rigAt } from '../src/replay/rig.ts';
import { isCarried } from '../src/data/mockData.ts';
import { project, bayCode, slotCode } from '../src/replay/projection.ts';
import { stations } from '../src/replay/route.ts';
import { signalsAt } from '../src/replay/signals.ts';
import { nearestBay, profileFor, rackSlots, sceneSelection, selectable } from '../src/replay/inspection.ts';

const at = s => rigAt(motionAt(s * stageMs));
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, x + ' != ' + y);

test('本地 GLB 内嵌六张素材，各运动节点及父级都能被回放找到', () => {
  const buffer = readFileSync(new URL('../public/assets/replay/warehouse.glb', import.meta.url));
  assert.equal(buffer.toString('ascii', 0, 4), 'glTF');
  assert.equal(buffer.readUInt32LE(4), 2);
  assert.equal(buffer.readUInt32LE(8), buffer.length);
  const gltf = JSON.parse(buffer.toString('utf8', 20, 20 + buffer.readUInt32LE(12)));
  assert.deepEqual(gltf.images.map(i => i.name).sort(),
    ['agv-idle', 'box-brown-sealed', 'rack-zone-b', 'sorter', 'truck-cutaway', 'truck-side']);
  assert.ok(gltf.images.every(i => !i.uri && gltf.bufferViews[i.bufferView]?.byteLength > 0));
  assert.ok(gltf.buffers.every(b => !b.uri));
  const nodes = new Map(gltf.nodes.map((n, i) => [n.name, i]));
  for (const key of Object.keys(at(0))) assert.ok(nodes.has(key), key);
  for (const [name, children] of [
    ['Robot', ['Deck', 'Caster0', 'Caster1', 'Jack', 'Bellows4']],
    ['Lorry', ['Curtain', 'Bridge', 'Sill', 'Shutter0', 'Shutter1', 'Shutter2', 'Shutter3', 'Wheel0', 'Wheel1', 'Wheel2', 'Wheel3']],
  ]) {
    for (const child of children) assert.ok(gltf.nodes[nodes.get(name)].children.includes(nodes.get(child)), child);
  }
});

test('货叉、低位行驶、升降接驳、桥板回收、落锁与车轮旋转按时间可逆', () => {
  const stored = at(1.85);
  assert.deepEqual(stored.Parcel.position, stored.Fork.position);
  close(stored.Extension.position[2], stored.Fork.position[2] / 2);
  close(at(3.1).Deck.position[1], 1.05);
  close(at(3.5).Deck.position[1], .72);
  for (let ms = 0; ms <= duration; ms += 40) {
    const f = motionAt(ms), rig = rigAt(f);
    if (f.x > 7.05 && f.x < 8.74) {
      close(rig.Deck.position[1], 1.38);
      close(rig.Parcel.position[1], rig.Deck.position[1]);
      close(rig.Bridge.length, 1);
    }
    if (f.shutter > 0) close(rig.Bridge.length, .001);
    const h = 2.182 / 4;
    let y = rig.Sill.position[1], z = 1.121;
    for (let i = 0; i < 4; ++i) {
      const panel = rig['Shutter'+i];
      close(panel.position[1], y);
      close(panel.position[2], z);
      y += h * Math.cos(panel.pitch);
      z += h * Math.sin(panel.pitch);
    }
    close(y, 3.54);
    if (f.truckTravel) {
      close(rig.Curtain.height, 1);
      close(rig.Sill.position[1], 1.358);
      close(rig.Wheel2.roll * -.503, rig.Lorry.position[0] - 8);
    }
  }
  assert.deepEqual(at(1.85), stored);
});

test('两种镜头在不同宽高比及六个交接点均连续，焦距匹配目标位置', () => {
  for (const aspect of [1.18, 16 / 9, 2.65]) {
    for (const wide of [false, true]) {
      let previous;
      for (let ms = 0; ms <= duration; ms += 40) {
        const shot = cameraPose(motionAt(ms), wide, aspect);
        assert.ok(shot.eye.every(Number.isFinite) && shot.aim.every(Number.isFinite));
        close(Math.hypot(...shot.eye.map((v,i) => v - shot.aim[i])), shot.distance);
        close(2 * Math.tan(shot.fov * Math.PI / 360) * shot.distance, shot.field);
        if (previous) assert.ok(Math.hypot(...shot.eye.map((v,i) => v - previous[i])) < 1, '镜头跳变 ' + ms);
        previous = shot.eye;
      }
    }
  }
});

test('三组货架的 36 个库位按模型坐标对应库存，点选在库货物可双向定位', () => {
  const snapshot = project(motionAt(0));
  const buffer = readFileSync(new URL('../public/assets/replay/warehouse.glb', import.meta.url));
  const {nodes} = JSON.parse(buffer.toString('utf8', 20, 20+buffer.readUInt32LE(12)));
  const catalog = new Map(nodes.map(n => [n.name,n]));
  for (const zone of snapshot.racks) {
    for (const bay of zone.bays) {
      const target = { view:'rack', id:zone.id, position:bay.bayCode };
      const selected = sceneSelection(target,snapshot);
      assert.ok(selectable(selected.node) && catalog.has(selected.node));
      assert.equal(nearestBay(selected.node, (bay.col-1)*2.16, [3.6,1.88,.16][bay.row]), bay.bayCode);
      assert.deepEqual(profileFor(selected,snapshot).target,target);
      const stock = catalog.get('Stock_'+bay.bayCode);
      assert.equal(!!stock, !!bay.boxId && !isCarried(bay.boxId),bay.bayCode);
      assert.equal(catalog.has('Tray_'+bay.bayCode), bay.status === 'empty-pallet');
      if (!stock) continue;
      assert.ok(catalog.get(selected.node).children.includes(nodes.indexOf(stock)));
      assert.equal(nearestBay(selected.node, ...stock.translation.slice(0,2)),bay.bayCode);
      const box = { view:'box', id:bay.boxId };
      const pick = sceneSelection(box,snapshot);
      assert.equal(pick.node,stock.name);
      assert.deepEqual(profileFor(pick,snapshot).target,box);
    }
  }
  assert.equal(sceneSelection({ view:'agv', id:'agv-01' },snapshot),undefined);
  assert.equal(sceneSelection({ view:'truck', id:'trk-01' },snapshot),undefined);
  assert.equal(sceneSelection({ view:'box', id:'bx-4092' },snapshot),undefined);
  assert.equal(profileFor({node:'Staged0'},snapshot).target,undefined);
});

test('三维数据卡与业务页共享回放数据，切换环节和倒拖保留点选对象', () => {
  const scenes = [0,11200,21150,29500,36000,21150].map(time => project(motionAt(time)));
  const picks = [
    { node:'Parcel' }, { node:'BayB',bay:bayCode }, { node:'Robot' }, { node:'Lorry' },
  ];
  const values = scenes.map(scene => {
    const cards = picks.map(p => profileFor(p,scene));
    cards.forEach((card,i) => assert.equal(sceneSelection(card.target,scene).node,picks[i].node));
    assert.equal(cards[0].title,scene.box.code);
    assert.equal(cards[2].status,scene.robot.statusLabel);
    assert.equal(cards[3].target.position,slotCode);
    return cards.map(card => Object.fromEntries(card.rows));
  });
  assert.equal(values[0][1][bayCode],'空库位');
  assert.equal(values[1][1][bayCode],'BX-4028');
  assert.equal(values[1][1]['库位'],'10 / 12');
  assert.equal(values[2][1]['库位'],'9 / 12');
  assert.match(values[2][2]['载重'],/^245 /);
  assert.equal(values[2][3][slotCode],'已预留');
  assert.match(values[3][2]['载重'],/^0 /);
  assert.equal(values[3][3][slotCode],'已装车');
  assert.equal(profileFor(picks[0],scenes[4]).status,'已发运');
  assert.deepEqual(values[5],values[2]);
});

test('全景六个站点与进度条、库位占用、搬运和装车状态对齐', () => {
  assert.equal(stations.length,6);
  for (const [i, f] of stations.entries()) {
    assert.equal(f.index,i);
    assert.equal(f.s,stops[i]);
    assert.equal(Math.round(f.s*stageMs)%10,0);
    assert.deepEqual(rigAt(f).Parcel.position, [f.x,f.y,f.z]);
  }
  const [inbound,storage,sort,transfer,load,dispatch] = stations;
  assert.equal(signalsAt(inbound).receive,'reading');
  assert.equal(project(storage).zone.bays.find(b=>b.bayCode===bayCode).boxId,project(storage).box.id);
  assert.equal(sort.onRack,false);
  assert.ok(sort.diverter>0 && sort.z===sort.diverter);
  assert.equal(project(transfer).robot.loadKg,245);
  assert.equal(project(load).vehicle.slots.find(p=>p.label===slotCode).state,'loaded');
  assert.ok(dispatch.truckTravel>0 && signalsAt(dispatch).released);
});

test('标牌在三组货架正面且点击标牌与格位中心命中同一条库存记录', () => {
  const labels = new Set();
  for (const name of ['AisleA','BayB','AisleC']) {
    const slots = rackSlots(name);
    assert.equal(slots.length,12);
    for (const {code,x,y,z} of slots) {
      assert.equal(nearestBay(name,x,y),code);
      assert.equal(nearestBay(name,x,y+.845),code);
      close(z,.892);
      labels.add(code);
    }
  }
  assert.equal(labels.size,36);
  assert.ok(labels.has(bayCode));
  assert.deepEqual(rackSlots('Robot'),[]);
});

test('信号灯及地面导向可倒放，行进方向和调度数据一致，未封厢不放行', () => {
  const frames = [];
  for (let ms=0; ms<=duration; ms+=40) {
    const f = motionAt(ms), signal = signalsAt(f);
    const { robot } = project(f);
    assert.equal(signal.driving!==0, robot.speedMs>0);
    if (signal.driving>0) assert.ok(robot.carrying && !signal.returning);
    if (signal.driving<0) assert.ok(!robot.carrying && signal.returning);
    if (signal.headlights>0 || f.truckTravel>0) assert.ok(signal.released);
    if (signal.released) assert.ok(f.loaded && f.shutter===1);
    frames.push([ms,signal]);
  }
  assert.equal(signalsAt(motionAt(0)).receive,'idle');
  assert.equal(signalsAt(motionAt(2.63*stageMs)).sort,'reading');
  assert.equal(signalsAt(motionAt(duration)).sort,'passed');
  for (const [ms,signal] of frames.reverse()) assert.deepEqual(signalsAt(motionAt(ms)),signal);
});
