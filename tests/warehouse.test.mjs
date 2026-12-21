import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { duration, motionAt, stageMs } from '../src/replay/motion.ts';
import { cameraPose } from '../src/replay/camera.ts';
import { rigAt } from '../src/replay/rig.ts';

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
