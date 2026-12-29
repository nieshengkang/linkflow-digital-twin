import test from 'node:test';
import assert from 'node:assert/strict';
import { checkInAt, checkOutAt, berthAt, waitingAt } from '../src/hub/dispatch.ts';
import { snapshotAt } from '../src/hub/snapshot.ts';
import { gateLift, truckPose } from '../src/hub/yard.ts';
import { enteredAt } from '../src/hub/yardStatus.ts';
import { coldTimes } from '../src/hub/coldChain.ts';
import { initialOperations, issuesFor, operationsAt, setIssue } from '../src/data/operations.ts';

test('识别、核约、全车停磅、入园及离场顺序与实际道闸一致',()=>{
  assert.equal(checkInAt(0).plate,null);
  assert.equal(checkInAt(1).reservation,null);
  assert.equal(checkInAt(2).grossKg,null);
  const weighed=checkInAt(2.1), truck=snapshotAt(2.1,0).trucks[2];
  assert.equal(weighed.plate,truck.plate);
  assert.ok(weighed.reservation.includes(truck.dockLabel));
  assert.equal(weighed.netKg,truck.loadedKg+weighed.returnKg);
  assert.equal(weighed.grossKg,weighed.netKg+weighed.tareKg);
  const tail=truckPose(2,2.1).p[0];
  assert.ok(tail-11.6>63 && tail<76.6);
  assert.equal(truckPose(2,3.2).p[0],tail);
  assert.equal(checkInAt(enteredAt-.01).passed,false);
  assert.equal(checkInAt(enteredAt).passed,true);
  for(let t=0;t<106;t+=.1) {
    assert.equal(checkInAt(t).raised,gateLift(t,true)>.999);
    assert.equal(checkOutAt(t).raised,gateLift(t,false)>.999);
  }
  for(const [lane,at] of [86,94,102].entries()) {
    assert.equal(checkOutAt(at).lane,lane);
    assert.equal(checkOutAt(at-.01).cleared,false);
    assert.equal(checkOutAt(at).cleared,true);
  }
});

test('候车顺序与三个装卸口的交接进度可逆，预约和预装不计为到台完成',()=>{
  for(let t=0;t<=106;t+=.5) {
    const {trucks}=snapshotAt(t,0);
    const queue=waitingAt(t);
    for(const [i,truck] of trucks.entries()) {
      assert.equal(truck.yard.queue,queue.findIndex(q=>q.lane===i)+1);
      const state=berthAt(i,t);
      assert.equal(state.occupied,truck.yard.atDock);
      assert.equal(state.progress===1,state.done===state.total);
    }
  }
  assert.equal(waitingAt(15)[0].bay,'移位中');
  assert.equal(berthAt(0,50).progress,.5);
  assert.equal(berthAt(1,45).done,1);
  assert.equal(berthAt(2,76).done,1);
  assert.equal(berthAt(2,52).progress,0);
});

test('温控出库前库位空置，落位恢复，告警和人工复核按时间回退',()=>{
  for (const [t,placed] of [[-44,false],[-10,false],[-3,true],[0,true],[-28,false]]) {
    const state=snapshotAt(t,0);
    const box=state.boxes.find(b=>b.id==='wp-2108');
    assert.equal(box.bayCode==='A-2-01',placed);
    assert.equal(state.racks[0].bays.some(b=>b.boxId===box.id),placed);
    assert.equal(state.boxes.length,65);
  }
  const now=t=>snapshotAt(t,0).dashboard.nowMs;
  const start=now(coldTimes.warning);
  const state=setIssue(initialOperations(now(0)),'cold-excursion','closed',now(130));
  const read=t=>issuesFor(operationsAt(state,now(t)),now(t)>=start?start:undefined).find(i=>i.id==='cold-excursion');
  assert.equal(read(131).stage,'closed');
  assert.equal(read(123).stage,'pending');
  assert.equal(read(119),undefined);
});
