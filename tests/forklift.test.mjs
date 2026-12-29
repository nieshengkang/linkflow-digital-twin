import test from 'node:test';
import assert from 'node:assert/strict';
import { forkliftAt, forkliftPoses, forkliftSteps, palletAt, transferAt } from '../src/hub/forklift.ts';
import { duration } from '../src/hub/timing.ts';

const fps = 25;
const near = (a, b, epsilon = 1e-8) => assert.ok(Math.abs(a - b) < epsilon, a + ' != ' + b);
function world({ x, z, yaw }, dx, dz) {
  return [x + dx * Math.cos(yaw) + dz * Math.sin(yaw), z - dx * Math.sin(yaw) + dz * Math.cos(yaw)];
}

test('PL-03 has exactly one support, with continuous position through both handovers', () => {
  const owners = new Set();
  let prev = palletAt(0).p;
  for (let frame = 0; frame <= duration * fps; frame++) {
    const t = frame / fps;
    const car = forkliftAt(t), cart = transferAt(t), load = palletAt(t), pose = forkliftPoses(t);
    const [x, y, z] = load.p;
    owners.add(load.holder);
    assert.equal(Number(car.carrying) + Number(cart.carrying) + Number(load.done), 1);
    assert.deepEqual(pose.BufferLoadF, { p: load.p, yaw: load.yaw });
    near(pose.ForkCarriage.p[1] + .093, car.lift);
    near(pose.MastRunner.p[1] * 2, pose.ForkCarriage.p[1]);
    assert.ok(pose.MastRunner.p[1] + 2.198 < 2.5);
    assert.ok(Math.hypot(x - prev[0], y - prev[1], z - prev[2]) < .055, 'jump at ' + t);
    prev = load.p;
    if (cart.carrying) {
      assert.equal(load.holder, 'PT-01');
      assert.deepEqual(load.p, [cart.x, .38, cart.z]);
    } else if (car.carrying) {
      assert.equal(load.holder, 'FL-01');
      const [fx, fz] = world(car, -2.04, 0);
      near(x, fx);
      near(z, fz);
      near(y + .128, car.lift);
      near(load.yaw, car.yaw);
    } else {
      assert.equal(load.holder, 'S-03');
      assert.deepEqual(load.p, [3.875, 0, 13.04]);
      near(load.yaw, 0);
    }
  }
  assert.deepEqual([...owners], ['PT-01', 'FL-01', 'S-03']);
  near(forkliftAt(12.2).lift, .508);
  near(forkliftAt(46).lift, .128);
  assert.ok(forkliftAt(19).speed < 0 && forkliftPoses(19).DriverHead.yaw > 1);
  assert.ok(forkliftAt(34).speed > 0 && forkliftAt(34).yaw > 0);
  const times = forkliftSteps.map(([, t]) => t);
  const snapshots = times.map(forkliftPoses);
  assert.deepEqual(times.reverse().map(forkliftPoses), snapshots.reverse());
});

// Conservative horizontal bounds from staging.py, including mirrors, backrest,
// tapered fork tips, bumper sensors and the pallet's wooden runners.
function box(pose, left, right, halfWidth) {
  const centre = world(pose, (left + right) / 2, 0);
  const c = Math.abs(Math.cos(pose.yaw)), s = Math.abs(Math.sin(pose.yaw));
  const dx = c * (right - left) / 2 + s * halfWidth;
  const dz = s * (right - left) / 2 + c * halfWidth;
  return [centre[0] - dx, centre[0] + dx, centre[1] - dz, centre[1] + dz];
}
const overlaps = (a, b) => a[1] > b[0] && a[0] < b[1] && a[3] > b[2] && a[2] < b[3];
const pallet = (x, z, yaw = 0) => box({ x, z, yaw }, -.603, .603, .5);

test('FL-01 clears walkways, posts, occupied cells and PT-01 before steering', () => {
  const fixed = [pallet(-.486, 11.13), pallet(-.451, 12.81), pallet(1.724, 11.17),
    pallet(3.884, 11.19), pallet(1.702, 12.81)];
  for (let frame = 0; frame <= duration * fps; frame++) {
    const t = frame / fps, car = forkliftAt(t), load = palletAt(t);
    const [x, y, z] = load.p;
    const body = box(car, -1.27, 1.34, .72), guard = box(car, -1.4, -1.23, .58);
    const forks = box(car, -2.59, -1.32, .303), cargo = pallet(x, z, load.yaw);
    const cart = box({ ...transferAt(t), yaw: 0 }, -.71, .71, .56);
    for (const part of [body, guard, forks, cargo, cart]) {
      assert.ok(part[2] > 10.1 && part[3] < 14.3 && part[1] < 15.85, 'out of aisle at ' + t);
      assert.ok(fixed.every(other => !overlaps(part, other)), 'occupied slot at ' + t);
    }
    assert.ok(!overlaps(cart, body), 'chassis hits PT-01 at ' + t);
    if (overlaps(cart, forks) || overlaps(cart, guard)) assert.ok(car.lift - .067 > .38);
    if (!car.carrying && overlaps(forks, cargo)) {
      near(car.yaw, 0);
      near(car.z, z);
      assert.ok(car.lift <= y + .128 + 1e-8 && car.lift - .067 > y + .022);
    }
    if (car.yaw > 0) near(transferAt(t).x, 5.46);
  }
});

test('each tyre rolls its own distance with no lateral slip through the S-turn', () => {
  const previous = {};
  for (let frame = 0; frame <= duration * fps; frame++) {
    const pose = forkliftPoses(frame / fps), body = pose.Forklift;
    const [x, , z] = body.p;
    for (const side of ['L', 'R']) {
      near(pose['CartAxle' + side].roll * .115, 5.46 - pose.TransferCart.p[0]);
      for (const axle of ['Drive', 'Steer']) {
        const key = axle + 'Roll' + side;
        const hub = axle === 'Drive' ? pose[key] : pose['SteerKnuckle' + side];
        const [wx, wz] = world({ x, z, yaw: body.yaw }, hub.p[0], hub.p[2]);
        const angle = body.yaw + (hub.yaw ?? 0);
        const roll = pose[key].roll, last = previous[key];
        if (last) {
          const yaw = (angle + last.angle) / 2;
          const dx = wx - last.wx, dz = wz - last.wz;
          // A 40 ms chord approximates the curved tyre track to 0.1 mm.
          near(dx * Math.sin(yaw) + dz * Math.cos(yaw), 0, .0001);
          near(-dx * Math.cos(yaw) + dz * Math.sin(yaw), hub.p[1] * (roll - last.roll), .0001);
        }
        previous[key] = { wx, wz, angle, roll };
      }
    }
  }
  for (const { roll } of Object.values(previous)) near(roll, 0);
});
