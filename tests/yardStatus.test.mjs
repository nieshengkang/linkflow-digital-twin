import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshotAt } from '../src/hub/snapshot.ts';
import { enteredAt } from '../src/hub/yardStatus.ts';
import { arrivals, departures, exitTime, reverseAt, barrierX, truckPose, curtainDepth } from '../src/hub/yard.ts';
import { jobs } from '../src/hub/plan.ts';
import { search } from '../src/data/search.ts';
import { returnSlot } from '../src/hub/returnLoad.ts';
import { duration } from '../src/hub/timing.ts';

const snap=t=>snapshotAt(t,0);
test('门禁按尾帘越线计数，叫号遵循 Q-01 / Q-02 顺序并在倒拖后恢复',()=>{
  assert.ok(Math.abs(truckPose(2,enteredAt).p[0]+curtainDepth-barrierX)<1e-6);
  assert.equal(snap(enteredAt-.001).dashboard.activeTrucks,2);
  assert.equal(snap(enteredAt).dashboard.activeTrucks,3);
  const queues=t=>snap(t).trucks.map(v=>v.yard.queue);
  assert.deepEqual(queues(9),[0,1,2]);
  assert.deepEqual(queues(10),[0,0,1]);
  assert.equal(snap(14).trucks[2].yard.location,'Q-02 → Q-01');
  assert.equal(snap(18).trucks[2].yard.location,'Q-01 · 候车区');
  assert.deepEqual(queues(30),[0,0,0]);
  for(const i of [1,2]) {
    const reversing=snap(reverseAt[i]+1).trucks[i];
    assert.equal(reversing.yard.gear,'R');
    assert.equal(reversing.statusLabel,'倒车靠台');
    assert.equal(reversing.yard.atDock,false);
    assert.equal(snap(arrivals[i]).trucks[i].yard.atDock,true);
  }
  assert.deepEqual(queues(9),[0,1,2]);
});

test('任务动作、车辆位置、车位、装卸清单和搜索结果同步，返空不增加出库量',()=>{
  for(const job of jobs) {
    const {lane,id,handoff,loaded}=job;
    assert.ok(handoff>=arrivals[lane]+2);
    const truck=t=>snap(t).trucks[lane];
    const step=t=>truck(t).yard.steps.find(s=>s.key===id);
    assert.equal(step(handoff-.1).state,'pending');
    assert.equal(step(handoff).state,'active');
    assert.equal(step(loaded).state,'done');
    assert.equal(truck(handoff).statusLabel,'装车中');
    assert.equal(truck(loaded).palletCount,truck(handoff).palletCount+1);
    assert.equal(truck(loaded).slots.find(s=>s.boxId===id).label,job.box.truckSlotLabel);
  }
  const before=snap(59.9),after=snap(60),done=snap(76);
  for(const [s,holder] of [[before,'TRK-03'],[after,'3 号吊具'],[snap(70),'RC-03'],[done,'返空接收位']]) {
    const v=s.trucks[2];
    assert.equal(v.yard.returnLoad.holder,holder);
    assert.equal(v.palletCount,10);
    assert.equal(v.loadedKg,before.trucks[2].loadedKg);
    assert.equal(s.dashboard.todayThroughput,before.dashboard.todayThroughput);
    assert.equal(search('RT-03','truck',s)[0].target.id,v.id);
    assert.ok(search(v.plate,'truck',s)[0].location.includes(v.statusLabel));
  }
  assert.match(search(returnSlot,'slot',before)[0].title,/返空待卸/);
  assert.match(search(returnSlot,'slot',after)[0].title,/空位/);
  assert.deepEqual(snap(59.9),before);
});

test('车辆清闸才更新车次及全部关联运单，手动回放不会重复统计',()=>{
  for(const [i,start] of departures.entries()) {
    const exit=exitTime(i);
    const t=snap(start).trucks[i];
    assert.equal(t.yard.atDock,false);
    assert.equal(t.yard.departed,false);
    assert.ok(Math.abs(truckPose(i,exit).p[0]-curtainDepth-barrierX)<1e-6);
    const before=snap(exit-.01),after=snap(exit);
    const orders=s=>s.boxes.filter(b=>b.truckId===t.id);
    assert.ok(orders(before).every(b=>!b.flow[5].done));
    assert.ok(orders(after).every(b=>b.flow[5].done&&b.locationLabel.includes('已发运')));
    assert.equal(after.trucks[i].yard.departed,true);
    assert.equal(after.trucks[i].yard.steps.at(-1).state,'done');
    assert.equal(after.dashboard.events.filter(e=>e.title===t.code+' 已发运').length,1);
    assert.deepEqual(snap(exit-.01),before);
  }
});
test('所有车次的作业节点顺序稳定，对应时刻可定位',()=>{
  for(let t=0;t<=duration;t+=.25) {
    for(const v of snap(t).trucks) {
      const {steps,phase}=v.yard;
      assert.equal(v.statusLabel,phase);
      assert.ok(steps.filter(s=>s.state==='active').length<=1);
      assert.ok(steps.every((s,i)=>!i || s.at>steps[i-1].at && s.time>=steps[i-1].time));
      assert.ok(!steps.some((s,i)=>i && s.state==='done' && steps[i-1].state!=='done'));
    }
  }
});
