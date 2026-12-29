import test from 'node:test';
import assert from 'node:assert/strict';
import { duration, posesAt } from '../src/hub/plan.ts';
import { handoffs, tasks, workAt, workIds } from '../src/hub/work.ts';
import { snapshotAt, clockAt } from '../src/hub/snapshot.ts';
import { search } from '../src/data/search.ts';

const snapshot=t=>snapshotAt(t,0);
test('场内五件与单据分账，每一帧的承载方、件数和三维坐标一致',()=>{
  assert.equal(new Set(workIds.map(id=>tasks[id].node)).size,5);
  for(let frame=0;frame<=duration*25;frame++) {
    const t=frame/25, poses=posesAt(t), rows=workAt(t);
    assert.deepEqual(rows.map(r=>r.id),workIds);
    for(const w of rows) {
      assert.deepEqual(w.p,poses[tasks[w.id].node].p);
      assert.equal(w.holder,w.events.at(-1)?.to ?? w.source);
      assert.equal(w.done,w.events.at(-1)?.done ?? false);
    }
  }
  for(const time of [0,18,37,46,55,74,88]) {
    const s=snapshot(time);
    assert.equal(s.boxes.length,65);
    assert.ok(!s.boxes.some(b=>workIds.includes(b.code)));
    assert.equal(search('', 'work',s).length,5);
    assert.equal(search('','box',s).length,65);
    if(time<76) assert.equal(s.dashboard.todayThroughput,snapshot(0).dashboard.todayThroughput);
  }
});
test('交接动态可回溯，每个节点进入一次，倒拖恢复上一承载方',()=>{
  assert.equal(handoffs.length,18);
  assert.equal(handoffs.filter(e=>e.done).length,5);
  for(const event of handoffs) {
    const {at,id,from,to}=event;
    const before=snapshot(at-.001), after=snapshot(at);
    const lookup=s=>s.work.find(w=>w.id===id);
    assert.equal(lookup(before).holder,from);
    assert.equal(lookup(after).holder,to);
    const clicks=s=>s.dashboard.events.filter(row=>row.handoff?.id===id && row.handoff.at===at);
    assert.equal(clicks(before).length,0);
    assert.equal(clicks(after).length,1);
    assert.equal(clicks(after)[0].at,clockAt(at)*1000);
    assert.deepEqual(snapshot(at-.001).work,before.work);
    assert.deepEqual(search(id,'work',after)[0].target,{view:'work',id});
    assert.ok(search(id,'work',after)[0].location.includes(to));
  }
});
test('按编号、货位和设备检索到同一作业，跳转点有序且都在本轮内',()=>{
  const s=snapshot(25);
  for(const [key,id] of [['叉车','PL-03'],['PT-01','PL-03'],['S03','PL-03'],['FL-01','PL-03'],
    ['H03-03-06','RS-01'],['SC-02','RS-02'],['P-01','IN-06'],['包装工位 02','IN-02']]) {
    assert.equal(search(key,'work',s)[0]?.target.id,id,key);
  }
  for(const item of Object.values(tasks)){
    const times=item.cues.map(([,at])=>at);
    assert.ok(times.every((t,i)=>t>=0 && t<duration && (!i || t>times[i-1])));
    assert.ok(item.at(times.at(-1)).done);
  }
  assert.equal(workAt(0).filter(w=>w.done).length,0);
  assert.equal(workAt(88).filter(w=>w.done).length,5);
});
