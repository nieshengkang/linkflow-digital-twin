import test from 'node:test';
import assert from 'node:assert/strict';
import { returnSlot, returnPoint, returnPoses, returnAt } from '../src/hub/returnLoad.ts';
import { carrier, duration, jobs, posesAt, slotPose } from '../src/hub/plan.ts';
import { forkliftAt } from '../src/hub/forklift.ts';
import { BOX_CATALOG, TRUCK_UNITS } from '../src/data/mockData.ts';

const distance = (a,b) => Math.hypot(...a.map((n,i) => n-b[i]));
const near = (a,b) => assert.ok(distance(a,b)<1e-7, JSON.stringify({a,b}));

test('RT-03 占用车尾最近的空槽，随 TRK-03 转向倒库，独立于 65 件货品', () => {
  const slots = TRUCK_UNITS[2].slots.filter(s => s.state==='empty');
  assert.equal(returnSlot,'T3-A3');
  assert.equal(slots.find(s => s.label===returnSlot)?.col,Math.min(...slots.map(s => s.col)));
  assert.equal(BOX_CATALOG.length,65);
  assert.ok(!BOX_CATALOG.some(b => b.code==='RT-03' || b.truckSlotLabel===returnSlot));
  for (let frame=0;frame<=60*25;frame++) {
    const t=frame/25;
    const cage=returnPoses(t)['RT-03'], slot=slotPose(returnSlot,t);
    near(cage.p,slot.p);
    near([cage.yaw],[slot.yaw]);
  }
  // Scrubbing backwards must restore both the load and its original owner.
  for (const [t,owner] of [[duration,'返空接收位'],[76,'返空接收位'],[75.99,'RC-03'],
    [70,'RC-03'],[69.99,'3 号吊具'],[60,'3 号吊具'],[59.99,'TRK-03'],[0,'TRK-03']]) {
    const state=returnAt(t);
    assert.equal(state.holder,owner);
    assert.equal(state.received,t>=76);
    assert.equal(state.unloaded,t>=60);
    near(posesAt(t)['RT-03'].p,returnPoint(t));
  }
});

test('吊具对位、合爪承载、越过车厢，器具落座后松爪并交接给移载车', () => {
  const parked=slotPose(returnSlot,60).p;
  let previous=returnPoint(55);
  for (let frame=55*25;frame<=duration*25;frame++) {
    const t=frame/25, point=returnPoint(t);
    const {Grip3,Crane3,Trolley3,Winch3,ReturnJawL,ReturnJawR,ReturnShuttle}=returnPoses(t);
    const [x,y,z]=Grip3.p;
    assert.ok(distance(point,previous)<.09);
    previous=point;
    near([x,x,z],[Crane3.p[0],Trolley3.p[0],Trolley3.p[2]]);
    near([x,y+.91,z],[Winch3.p[0],Winch3.p[1]-Winch3.scale[1],Winch3.p[2]]);
    // The full height of the truck wall is 3.683 metres.
    if (y<3.69) near([x,z],t<64 ? [parked[0],parked[2]] : [9.95,7.05]);
    if (t>=60 && t<=70) {
      near(point,Grip3.p);
      near([ReturnJawL.p[0],ReturnJawR.p[0]],[-.552,.552]);
      near([y+ReturnJawR.p[1]+.041],[point[1]+.211]);
    }
    if (t<=59.6 || t>=70.4) near([ReturnJawL.p[0],ReturnJawR.p[0]],[-.618,.618]);
    if (t<=72) near(ReturnShuttle.p,[9.95,0,7.05]);
    if (t>=72) assert.ok(y>2);
    if (t>=70) near(point,[ReturnShuttle.p[0],.49,7.05]);
    if (t>=76) near(point,[6.4,.49,7.05]);
  }
});

test('低位移载车轮沿轨滚动，返空通道避让 AGV 与叉车通行区', () => {
  for (let frame=0;frame<=duration*25;frame++) {
    const t=frame/25;
    const {ReturnShuttle,ReturnAxleL,ReturnAxleR}=returnPoses(t);
    for (const axle of [ReturnAxleL,ReturnAxleR]) {
      near([axle.p[1]-.119,6.4-axle.roll*.119],[.075,ReturnShuttle.p[0]]);
    }
    // Include the receiver console and the pair of guard rails.
    for (const job of jobs) {
      const {x,z}=carrier(job,t);
      assert.ok(x+1.08<4.84 || x-1.08>11.26 || z+.93<5.85 || z-.93>8.25);
    }
    const forklift=forkliftAt(t);
    assert.ok(forklift.z-3*Math.abs(Math.sin(forklift.yaw))-.9>8.25);
  }
});
