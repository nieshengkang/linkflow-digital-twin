import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arrivals, barrierX, departures, docks, drive, entryZ, gateLift,
  onTruck, parkX, reverseAt, truckPose, yardPoses,
} from '../src/hub/yard.ts';
import { duration } from '../src/hub/timing.ts';
import { slotPose } from '../src/hub/plan.ts';

const fps = 25;
const near = (a,b,e=1e-8) => assert.ok(Math.abs(a-b)<e, a+' != '+b);
const dot = (a,b) => a[0]*b[0]+a[1]*b[1];

// OBB in the horizontal XZ plane. The model origin is at the tail, not at
// the centre. A positive gap on any separating axis proves clearance.
function box({p:[x,,z],yaw=0},rear,front,halfWidth) {
  const c=Math.cos(yaw), s=Math.sin(yaw), mid=(rear+front)/2;
  return {x:x+mid*c, z:z-mid*s, u:[c,-s], v:[s,c], a:(front-rear)/2, b:halfWidth};
}
const fixed = (x,z,w,d) => box({p:[x,0,z]},-w/2,w/2,d/2);
const radius = (r,n) => r.a*Math.abs(dot(r.u,n))+r.b*Math.abs(dot(r.v,n));
function clear(a,b,margin=0) {
  const delta=[b.x-a.x,b.z-a.z];
  return [a.u,a.v,b.u,b.v].some(n => Math.abs(dot(delta,n))>radius(a,n)+radius(b,n)+margin);
}

// Dimensions in metres after the Body scale in art/hub.py. The curtain
// projects 107 mm behind the origin. Test mirrors and steering tyres in
// their own longitudinal bands, or a fictitious wide nose hits Track3.
const parts = pose => [
  box(pose,-.108,11.451,1.68),
  box(pose,6.78,8.04,1.93),
  box(pose,9.60,10.88,2.018),
];

test('三车转弯、倒库与并线全程避开彼此、月台立柱及门岗安全岛', () => {
  const obstacles=docks.flatMap((z,lane) => [8.32,20.44].flatMap(x =>
    [-1,1].map(s => fixed(x+(lane===2?1.12:0),z+s*2.39,.616,.548))));
  const curbs=[fixed(59.5,10.65,9,22.546)];
  for (const z of [entryZ,docks[0]]) {
    obstacles.push(fixed(60,z-2.59,.179,.178),fixed(59.78,z+2.85,.455,.47));
    for (const s of [-1,1]) {
      curbs.push(fixed(barrierX,z+s*2.894,5.61,.712));
      for (const x of [57.62,62.38]) obstacles.push(fixed(x,z+s*2.894,.16,.16));
    }
  }
  // Check each export frame and the intervening half-frame at tight turns.
  for (let i=0;i<=duration*fps*2;i++) {
    const t=i/(2*fps);
    const poses=docks.map((_,lane) => truckPose(lane,t));
    const trucks=poses.map(parts);
    for (const [lane,truck] of trucks.entries()) {
      // Only tyres reach the 170 mm kerb. At this height the 503 mm tyre
      // radius gives a 377 mm half-chord. Enclose its full steering sweep.
      const tyres=[box(poses[lane],1.1,3.52,1.68),box(poses[lane],6.78,10.88,1.84)];
      assert.ok(tyres.every(r => curbs.every(o => clear(r,o,.05))), 'kerb at '+t);
      for (const part of truck) {
        assert.ok(obstacles.every(o => clear(part,o,.05)), 'fixed obstacle, truck '+(lane+1)+' at '+t);
        for (let j=0;j<lane;j++) {
          assert.ok(trucks[j].every(other => clear(part,other,.1)), 'truck overlap at '+t);
        }
      }
    }
  }
});

test('从车头到尾帘通过期间闸杆保持竖直绿灯，单次入场、三次出场', () => {
  for (const entry of [true,false]) {
    const key=entry?'GateIn':'GateOut', z=entry?entryZ:docks[0];
    const sweep=fixed(barrierX,z,.143,5.583);
    const crossed=[];
    let occupied=false, last=0;
    for (let i=0;i<=duration*fps;i++) {
      const t=i/fps, poses=yardPoses(t), lift=gateLift(t,entry);
      assert.ok(lift>=0 && lift<=1 && Math.abs(lift-last)<.05);
      near(poses[key].pitch,lift*Math.PI/2);
      near(poses[key].p[2],z+2.85);
      assert.equal(poses[key+'Green'].scale[0]===1,lift>.999);
      assert.equal(poses[key+'Red'].scale[0]===1,lift<=.999);
      const lanes=docks.flatMap((_,lane) => {
        const truck=parts(poses['Truck'+(lane+1)]);
        return truck.some(part => !clear(part,sweep,.25)) ? [lane] : [];
      });
      if (lanes.length) {
        assert.equal(lanes.length,1);
        near(lift,1);
        if (!occupied) crossed.push(lanes[0]);
      }
      occupied=lanes.length>0;
      last=lift;
    }
    assert.deepEqual(crossed,entry?[2]:[0,1,2]);
    near(last,0);
  }
});

test('54 个装载位在掉头、倒库和并线时与各自的车体保持刚性', () => {
  for (let i=0;i<=duration*fps;i++) {
    const t=i/fps;
    for (const [lane,z] of docks.entries()) {
      const {p:[x,y,w],yaw}=truckPose(lane,t), c=Math.cos(yaw), s=Math.sin(yaw);
      if (t>=arrivals[lane] && t<=departures[lane]) {
        near(x,parkX);
        near(w,z);
        near(yaw,0);
      }
      for (const [row,letter] of ['A','B','C'].entries()) {
        for (let col=0;col<6;col++) {
          const slot=slotPose('T'+(lane+1)+'-'+letter+(col+1),t);
          const dx=slot.p[0]-x, dz=slot.p[2]-w;
          near(dx*c-dz*s,.79+col*1.304);
          near(dx*s+dz*c,(row-1)*.918);
          near(slot.p[1]-y,1.41);
          near(slot.yaw,yaw);
        }
      }
    }
  }
});

test('车速、加速度和朝向连续，首末帧与换挡时使用实际后桥轨迹', () => {
  for (const lane of docks.keys()) {
    const axle = t => onTruck(lane,t,[1.834*1.258,0,0]).p;
    let last;
    for (let i=0;i<=duration*fps;i++) {
      const t=i/fps, {gear,speedKmh}=drive(lane,t);
      const a=Math.max(0,t-.001), b=Math.min(duration,t+.001);
      const p=axle(a), q=axle(b);
      const vx=(q[0]-p[0])/(b-a), vz=(q[2]-p[2])/(b-a);
      const {yaw}=truckPose(lane,t);
      // Allow the 0.1 km/h display rounding and a wider speedometer sample.
      near(speedKmh,Math.hypot(vx,vz)*3.6,.2);
      assert.ok(speedKmh>=0 && speedKmh<=20);
      assert.equal(gear==='R',lane>0 && t>=reverseAt[lane] && t<arrivals[lane]);
      near(vx*Math.sin(yaw)+vz*Math.cos(yaw),0,.001);
      if (speedKmh>.1) assert.equal(vx*Math.cos(yaw)-vz*Math.sin(yaw)<0,gear==='R');
      if (last) {
        assert.ok(Math.hypot(vx-last.vx,vz-last.vz)*fps<5, 'acceleration at '+t);
        assert.ok(Math.abs(yaw-last.yaw)*fps<.65, 'yaw rate at '+t);
        assert.ok(Math.abs(speedKmh-last.speedKmh)<5*3.6/fps+.11, 'speed jump at '+t);
      }
      last={vx,vz,yaw,speedKmh};
    }
  }
});

test('24 个车轮按各自的有向弧长滚动，转向平顺，倒车前回正', () => {
  const previous={};
  for (let i=0;i<=duration*fps;i++) {
    const t=i/fps, poses=yardPoses(t);
    for (const lane of docks.keys()) {
      const truck=poses['Truck'+(lane+1)];
      for (let k=0;k<4;k++) for (const side of ['L','R']) {
        const key='Wheel'+(lane+1)+'_'+k+side;
        const {p,roll,yaw}=poses[key];
        const [x,y,z]=onTruck(lane,t,p).p;
        near(y,.503);
        assert.ok(Math.abs(yaw)<1);
        if (k<2 || (t>=reverseAt[lane] && t<=departures[lane])) near(yaw,0);
        const last=previous[key];
        if (last) {
          const dx=x-last.x, dz=z-last.z;
          const direction=dx*Math.cos(truck.yaw)-dz*Math.sin(truck.yaw)<0 ? -1 : 1;
          near((last.roll-roll)*.503, direction*Math.hypot(dx,dz),.0001);
          assert.ok(Math.abs(yaw-last.yaw)*fps<2.5, 'steering jump on '+key+' at '+t);
          // Once past low-speed pre-steering, a front wheel must point
          // along its own track. Allow 4 mm across a 40 ms chord.
          if (k>=2 && Math.hypot(dx,dz)*fps>1.5) {
            const angle=(truck.yaw+yaw+last.angle)/2;
            near(dx*Math.sin(angle)+dz*Math.cos(angle),0,.004);
          }
        }
        previous[key]={x,z,roll,yaw,angle:truck.yaw+yaw};
      }
    }
  }
});
