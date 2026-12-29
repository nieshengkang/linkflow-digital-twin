import test from 'node:test';
import assert from 'node:assert/strict';
import { coldTransferAt, coldTransferPoses, coldTransferStart, coldPickup, coldApproved,
  coldStaged, coldSource } from '../src/hub/coldTransfer.ts';
import { bayPoint, carrier, duration, jobFor, posesAt } from '../src/hub/plan.ts';

const fps=25, skid=.0055*.59;
const distance=(a,b) => Math.hypot(...a.map((v,i) => v-b[i]));
const near=(a,b) => assert.ok(distance(a,b)<1e-7,JSON.stringify({a,b}));
const source=[17.35,1.98,-17.58], slot=bayPoint('A-2-01');

test('WP-2108 原托出 C12，C2 温度复核后转入 A-2-01，再交给原波次 AGV-02', () => {
  assert.deepEqual([coldTransferStart,coldPickup,coldApproved,coldStaged],[-44,-38,-28,-3]);
  const job=jobFor('wp-2108');
  let previous=source;
  for (let i=fps*coldTransferStart;i<=0;i++) {
    const t=i/fps, state=coldTransferAt(t);
    assert.ok(distance(previous,state.p)<.12, 'jump at '+t);
    previous=state.p;
    assert.equal(state.yaw,0);
    assert.equal(state.holder,t<coldPickup?coldSource:t<coldStaged?'CT-01':'A-2-01');
    assert.equal(state.checked,t>=coldApproved);
    assert.equal(state.staged,t>=coldStaged);
    if (t<=coldPickup) near(state.p,source);
    if (t>=coldStaged) near(state.p,slot);
    if (t>=-32 && t<=coldApproved) near(state.p,[19.47,.857,-14.675]);
    if (!state.checked) assert.ok(state.p[2]<-14.6);
  }
  for (const t of [0,-1,-3,-17,-28,-30,-38,-44]) {
    near(posesAt(t)['WP-2108'].p,coldTransferAt(t).p);
  }
  near(posesAt(job.lift)['WP-2108'].p,slot);
  const agent=carrier(job,job.carry);
  assert.equal(job.agent,1);
  near(posesAt(job.carry)['WP-2108'].p,[agent.x,agent.deck,agent.z]);
});

test('四级伸缩叉双向交接，剪架连杆及托底接触点逐帧吻合', () => {
  for (let i=fps*coldTransferStart;i<=0;i++) {
    const t=i/fps, state=coldTransferAt(t), pose=coldTransferPoses(t);
    const [x,y,z]=pose.ColdCarrier.p;
    const platform=pose.ColdPlatform.p[1], reach=pose.ColdFork4.p[2];
    for (let k=1;k<=4;k++) near(pose['ColdFork'+k].p,[0,0,reach*k/4]);
    let height=.409;
    for (let k=1;k<=3;k++) {
      const bar=pose['ColdLink'+k+'R'], other=pose['ColdLink'+k+'L'];
      const rise=.798*Math.sin(bar.roll);
      near([bar.roll,bar.p[1]],[-other.roll,height+rise/2]);
      near(bar.p,other.p);
      height+=rise;
    }
    near([height],[platform-.248]);
    if (t>=coldPickup && t<=coldStaged) near(state.p,[x,y+platform-skid,z+reach]);
    if (Math.abs(reach)>.001) {
      near([x,z],reach<0 ? [17.35,-15.91] : [-17.04,-9.87]);
      assert.ok(platform+y>(reach<0 ? source : slot)[1]-.033);
    }
    if (t>=-23.5 && t<=-7.84) {
      // Largest envelope is the skid, 1.435 m deep at 0.583 scale. Clear
      // both the high-bay end rails and the rear uprights of the pick racks.
      const half=1.435*.583/2;
      assert.ok(z-half>-10.355 && z+half<-9.385);
      near([reach,state.p[1]],[0,.823]);
    }
  }
});

test('转向轮原地换向，复核门扫过托顶，冷风机正反拖动均保持同一姿态', () => {
  const keys=Object.keys(coldTransferPoses(0)).sort();
  assert.ok(!keys.includes('WP-2108'));
  let last, prevScan=-Infinity;
  for (let i=fps*coldTransferStart;i<=duration*fps;i++) {
    const t=i/fps, pose=coldTransferPoses(t);
    assert.deepEqual(Object.keys(pose).sort(),keys);
    for (const p of Object.values(pose)) {
      assert.ok([...p.p,...p.scale??[],p.roll??0,p.yaw??0].every(Number.isFinite));
    }
    if (pose.ColdScan.scale[0]===1) {
      const z=pose.ColdReader.p[2];
      assert.ok(t>=-32 && t<coldApproved && z>=prevScan && Math.abs(z)<.37);
      near([pose.ColdReader.p[1]+pose.ColdScan.p[1]],[coldTransferAt(t).p[1]+.821]);
      prevScan=z;
    }
    if (t===-30) assert.equal(pose.ColdAmber.scale[0],1);
    if (t===coldApproved) assert.equal(pose.ColdReady.scale[0],1);
    if (last) {
      const dx=pose.ColdCarrier.p[0]-last.ColdCarrier.p[0];
      const dz=pose.ColdCarrier.p[2]-last.ColdCarrier.p[2];
      for (let n=0;n<4;n++) {
        const {yaw}=pose['ColdBogie'+n], wheel='ColdTyre'+n;
        near([dx*Math.sin(yaw)+dz*Math.cos(yaw)],[0]);
        near([dx*Math.cos(yaw)-dz*Math.sin(yaw)],[(last[wheel].roll-pose[wheel].roll)*.112]);
      }
      for (let n=1;n<=3;n++) for (const side of ['L','R']) {
        const key='ColdFan'+n+side, da=pose[key].roll-last[key].roll;
        assert.ok(da>.2 && da<.3 && Math.abs(pose[key].roll)<750);
      }
    }
    last=pose;
  }
  assert.ok(prevScan>.35);
  const stops=[-43,-38,-31.3,-12.1,-3,0,106];
  const frames=stops.map(coldTransferPoses);
  assert.deepEqual(stops.reverse().map(coldTransferPoses),frames.reverse());
});
