import test from 'node:test';
import assert from 'node:assert/strict';
import { BOX_CATALOG, TRUCK_UNITS } from '../src/data/mockData.ts';
import { duration, posesAt } from '../src/hub/plan.ts';
import { returnPose, returnPoint } from '../src/hub/returnLoad.ts';
import { qualityAt, qualityPoses, qualitySteps } from '../src/hub/quality.ts';
import { routes } from '../src/transit/schedule.ts';

const near = (a, b) => assert.ok(Math.abs(a-b) < 1e-7, a + ' != ' + b);
const point = (p, q) => p.forEach((v, i) => near(v, q[i]));
const distance = (a, b) => Math.hypot(...a.map((v, i) => v-b[i]));

test('RT-03 内两件退货随笼转向，移载吊具取走子件后返空笼留在接收位', () => {
  const keys = Object.keys(qualityPoses(0));
  const ids = ['RQ-031', 'RQ-032'];
  let prev = qualityAt(0);
  for (let frame=0; frame<=duration*25; frame++) {
    const t = frame/25, state = qualityAt(t), poses = qualityPoses(t);
    assert.deepEqual(Object.keys(poses), keys);
    assert.deepEqual(state.items.map(item => item.id), ids);
    const { p: [x,y,z], yaw } = returnPose(t);
    if (t >= 76) point(returnPoint(t), [6.4,.49,7.05]);
    state.items.forEach(({ id, p, yaw: angle }, i) => {
      point(p, poses[id].p);
      near(angle, poses[id].yaw);
      assert.ok(distance(p, prev.items[i].p) < .32, id + ' 跳变 ' + t);
      const dx = i ? .225 : -.225;
      if (t <= 78) {
        point(p, [x+dx*Math.cos(yaw), y+.18, z-dx*Math.sin(yaw)]);
        near(angle, yaw);
      }
      if (t >= 78 && t <= 91) {
        const [hx,hy,hz] = poses.QualityHead.p;
        point(p, [hx+dx, hy-.36, hz]);
        near(poses.QualityCable.p[1]-poses.QualityCable.scale[1], hy+.23);
        near(poses.QualityCarriage.p[2], hz);
        near(poses.QualityBogies.pitch*.095, hz-7.05);
        // Clear the cage rim, worker aisle, forklift and both facade openings.
        if (hz>7.05 && hz<22.48) near(p[1], 3.26);
        if (hz>=17.3 && hz<=21.1) {
          assert.ok(p[0]-.203>5.26 && p[0]+.203<7.54);
          assert.ok(p[1]>2.84 && poses.QualityCarriage.p[1]+.54<5.55);
        }
      }
    });
    prev = state;
  }
  for (const [, t] of qualitySteps) {
    const scene = posesAt(t), poses = qualityPoses(t);
    for (const name of keys) assert.deepEqual(scene[name], poses[name], name+' @ '+t);
  }
});

test('两次扫描逐件对准标签，质检判定后分流到 A-01 和 H-01', () => {
  for (const [i, t] of [94.8, 95.2].entries()) {
    const state = qualityAt(t), poses = qualityPoses(t);
    assert.equal(qualityAt(t-.001).scanned, i);
    assert.equal(state.scanned, i+1);
    near(poses.QualityReader.p[0], state.items[i].p[0]);
    near(poses.QualityBeam.p[0], state.items[i].p[0]);
    near(poses.QualityBeam.scale[1], 1);
  }
  assert.deepEqual(qualityAt(95.99).items.map(i => i.result), ['待检','待检']);
  assert.deepEqual(qualityAt(96).items.map(i => i.result), ['完好','破损']);
  for (let frame=91*25; frame<=duration*25; frame++) {
    const t = frame/25, poses = qualityPoses(t);
    const [a, b] = qualityAt(t).items;
    near(a.p[1], .91);
    near(a.p[2], 22.48);
    assert.ok(b.p[0]-a.p[0] > .406);
    if (t<=99.5) near(b.p[0]-a.p[0], .45);
    else near(b.p[0], -.45);
    if (t>=99.5 && t<=104) {
      near(b.p[1], poses.QualityTransfer.p[1]);
      near(b.p[2], 22.48 + .06*poses.QualitySpurWheel.pitch);
    }
    if (Math.abs(b.p[2]-25.27)<.34) assert.ok(poses.QualityShutter.p[1] > b.p[1]+.36);
  }
  const { items: [pass, fail] } = qualityAt(104);
  point(pass.p, [-6.42,.91,22.48]);
  point(fail.p, [-.45,.91,27.25]);
  assert.match(pass.holder, /A-01/);
  assert.match(fail.holder, /H-01/);
});

test('退货独立守恒，回拖恢复计数，不进入 41 件发运清单', () => {
  const ids = qualityAt(106).items.map(i => i.id.toLowerCase());
  const outbound = routes.flatMap(r => r.manifest);
  assert.equal(outbound.length, 41);
  assert.equal(BOX_CATALOG.length, 65);
  assert.ok(!outbound.some(id => ids.includes(id)));
  assert.ok(!BOX_CATALOG.some(b => ids.includes(b.id)));
  assert.ok(!TRUCK_UNITS.flatMap(v => v.slots).some(s => ids.includes(s.boxId)));
  const checkpoints = [0, 76, 77.9, 85, 94.8, 95.2, 96, 99.5, 102, 104, 106];
  const forward = checkpoints.map(t => qualityAt(t));
  assert.deepEqual(checkpoints.toReversed().map(t => qualityAt(t)), forward.toReversed());
  for (let frame=0; frame<=duration*25; frame++) {
    const t = frame/25, q = qualityAt(t);
    assert.equal(q.total, 2);
    assert.equal(q.received, t>=76 ? 2 : 0);
    assert.equal(q.pending + q.restocked + q.isolated, q.received);
    assert.equal(q.scanned, Number(t>=94.8)+Number(t>=95.2));
    assert.equal(q.inspected, t>=96 ? 2 : 0);
    assert.equal(q.restocked, Number(t>=104));
    assert.equal(q.isolated, Number(t>=104));
    assert.equal(q.done, t>=104);
  }
});
