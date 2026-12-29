import test from 'node:test';
import assert from 'node:assert/strict';
import { packAt, packingPoses, packScale, packSteps } from '../src/hub/packing.ts';
import { duration, spurs, spurSeconds } from '../src/hub/timing.ts';

const distance = (a,b) => Math.hypot(...a.map((n,i) => n-b[i]));
const near = (a,b) => assert.ok(distance(a,b)<1e-7, JSON.stringify({a,b}));
const start = lane => spurs[lane].turn+spurSeconds;

test('同一预检件连续移载、双手接件、推送成品，固定交接时刻支持前后拖动', () => {
  for (const [lane,{name,x,index}] of spurs.entries()) {
    const at = s => packAt(lane,start(lane)+s);
    const dir = lane ? 1 : -1;
    assert.equal(index,lane ? 1 : 5);
    near(at(0).p,[x,1.05,10.52]);
    near(at(2.45).p,[x,1.05,12.08]);
    near(at(7).p,[x+dir*1.95,1.05,12.08]);
    near(at(16.8).p,[x+dir*2.71,1.05,12.08]);
    assert.equal(at(5.2).holder,name+' · 包装员');
    assert.equal(at(15.36).holder,name+' · 成品辊道');
    assert.ok(!at(16.799).done && at(16.8).done);
    let previous = at(0);
    const changes = [previous.holder];
    for (let k=1;k<=17*25;k++) {
      const state = at(k/25);
      assert.ok(distance(previous.p,state.p)<.05);
      assert.ok(dir*(state.p[0]-previous.p[0])>=0 && state.p[2]>=previous.p[2]);
      assert.equal(state.yaw,Math.PI);
      assert.equal(state.p[1],1.05);
      if (state.holder!==previous.holder) changes.push(state.holder);
      previous = state;
    }
    assert.deepEqual(changes,[name+' · 上料辊道',name+' · 包装员',name+' · 成品辊道']);
    const steps = packSteps(lane);
    assert.ok(steps.every(([,t],i) => t>=0 && t<duration && (i===0 || t>steps[i-1][1])));
    assert.ok(packAt(lane,steps.at(-1)[1]).done);
    assert.deepEqual(packAt(lane,duration),previous);
    assert.equal(at(1).holder,changes[0]);
  }
});

// The Blender sleeves point down local -Z, rotated using the same yaw and
// pitch as the renderer. Compare the actual link endpoints, not just lengths.
function endpoint({p,yaw,pitch},length) {
  const d = Math.cos(pitch)*length;
  return [p[0]-Math.sin(yaw)*d,p[1]+Math.sin(pitch)*length,p[2]-Math.cos(yaw)*d];
}

test('2200 帧包装员的肩肘腕关节连续，接件贴合箱壁，托举的工具跟手移动', () => {
  let previous = packingPoses(0);
  assert.ok(!Object.keys(previous).some(name => /^(Tote|PackLoad)/.test(name)));
  for (let frame=1;frame<=duration*25;frame++) {
    const t = frame/25;
    const poses = packingPoses(t);
    for (const [key,pose] of Object.entries(poses)) {
      assert.ok(distance(previous[key].p,pose.p)<.066,key+' @ '+t);
      if (pose.yaw!==undefined) assert.ok(Math.abs(previous[key].yaw-pose.yaw)<.4,key+' @ '+t);
    }
    for (const [lane,spur] of spurs.entries()) {
      const n = lane+1;
      const s = t-start(lane);
      const {p} = packAt(lane,t);
      for (const side of ['L','R']) {
        const key = n+side;
        const upper = poses['PackUpper'+key], fore = poses['PackFore'+key];
        const hand = poses['PackHand'+key].p;
        near(endpoint(upper,.321),fore.p);
        near(endpoint(fore,.347),hand);
        assert.ok(fore.p[1] > 1.07);
        if (s>=5.2 && s<=6.6) {
          const dx = (.742*packScale+.04)*(side==='L' ? -1 : 1);
          near(hand,[p[0]-spur.x+dx,1.274,p[2]+.156]);
        }
        if (side==='R' && s>=7.42 && s<=13.25) near(hand,poses['PackTool'+n].p);
      }
    }
    previous = poses;
  }
});

test('一号工位扫码打印贴标，二号工位滚压封签，标记与成品一起离开', () => {
  const a = start(0), b = start(1);
  assert.ok(packingPoses(a+9.18).PackScan.scale[0]>.99);
  assert.ok(packingPoses(a+10.7).PackScan.scale[0]<.01);
  assert.ok(packingPoses(b+10.7).PackSeal.scale[0]>.1);
  assert.ok(packingPoses(b+10.7).PackSeal.scale[0]<.9);
  for (const [lane,key] of ['PackLabel','PackSeal'].entries()) {
    for (const s of [11.4,14.5,15.6,16.8,50]) {
      const t = start(lane)+s;
      const {p} = packAt(lane,t);
      const marker = packingPoses(t)[key].p;
      near(marker,[p[0]-spurs[lane].x+(lane ? .006 : -.088), 1.052+1.057*packScale,p[2]+.062]);
    }
  }
});
