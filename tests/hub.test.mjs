import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOX_CATALOG, isLoaded, RACK_ZONES, TRUCK_UNITS } from '../src/data/mockData.ts';
import { cargoPhase } from '../src/data/journey.ts';
import { search } from '../src/data/search.ts';
import { bayPoint, carrier, cargoPoint, departures, duration, exitTime, goods, hoist, initialTime, jobs,
  posesAt, slotPoint, tote, travel, intakeScan, intakeCount, readers } from '../src/hub/plan.ts';
import { clockAt, snapshotAt } from '../src/hub/snapshot.ts';

const day=new Date(2026,11,22).getTime();
const snapshot=t=>snapshotAt(t,day);
const distance=(p,q)=>Math.hypot(...p.map((v,k)=>v-q[k]));
const near=(p,q)=>assert.ok(distance(p,q)<1e-5,JSON.stringify({p,q}));
test('预检辊道的 12 件货物按实物位置读码，跳转到下一次扫描时与光束对齐',()=>{
  for(let i=0;i<intakeCount;i++) {
    for(let t=0;t<duration;t+=.25) {
      const {next,seconds}=intakeScan(i,t);
      const scanTime=t+seconds;
      const [x,z]=readers[next];
      near(tote(i,scanTime).p,[x,1.05,z]);
      assert.equal(intakeScan(i,scanTime).active,next);
    }
  }
});
test('全仓模型包含六张内嵌贴图、65 个独立货物节点、三个货架区和全部可动部件',()=>{
  const glb=readFileSync(new URL('../public/assets/replay/hub.glb',import.meta.url));
  assert.equal(glb.readUInt32LE(8),glb.length);
  const asset=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
  assert.equal(asset.images.length,6);
  assert.ok(asset.images.every(image=>!image.uri && asset.bufferViews[image.bufferView].byteLength>0));
  const nodes=new Map(asset.nodes.map(n=>[n.name,n]));
  assert.equal(goods.length,65);
  assert.equal(new Set(goods.map(g=>g.id)).size,65);
  for(const g of goods) {
    const mesh=nodes.get(g.id.toUpperCase());
    near(mesh.translation, cargoPoint(BOX_CATALOG.find(b=>b.id===g.id),0));
    assert.equal(asset.nodes[mesh.children[0]].name,'Load_'+mesh.name);
  }
  for(const name of ['AisleA_Zone','BayB_Zone','AisleC_Zone',...Object.keys(posesAt(0))]) assert.ok(nodes.has(name),name);
  for(const [key,pose] of Object.entries(posesAt(0))) near(nodes.get(key).translation??[0,0,0],pose.p);
  assert.equal(new Set(RACK_ZONES.flatMap(z=>z.bays.map(b=>String(bayPoint(b.bayCode))))).size,36);
  assert.equal(new Set(TRUCK_UNITS.flatMap(t=>t.slots.map(s=>String(slotPoint(s.label))))).size,54);
});
test('按 25 fps 检查 2200 帧，三台车体互不碰撞，取货、移交及装车连续',()=>{
  let previous=jobs.map(j=>cargoPoint(j.box,0));
  for(let frame=0;frame<=duration*25;frame++){
    const t=frame/25;
    const base=posesAt(t);
    const devices=jobs.map(j=>carrier(j,t));
    for(const job of jobs) {
      const at=cargoPoint(job.box,t);
      const {agent,lift,handoff,loaded,slot,bay,lane}=job;
      const robot=devices[agent];
      assert.ok(distance(previous[agent],at)<.18,'jump at '+t+' on '+job.id);
      previous[agent]=at;
      if(t<lift) near(at,bay);
      else if(t<handoff) {
        assert.ok(robot.carrying);
        near(at,[robot.x,robot.deck,robot.z+base['Fork'+(agent+1)].p[2]]);
      } else if(t<loaded) {
        near(at,hoist(job,t));
        near(at,base['Grip'+(lane+1)].p);
        assert.ok(!robot.carrying);
      } else near(at,[slot[0]+travel(lane,t),slot[1],slot[2]]);
      for(const other of devices.slice(agent+1)){
        assert.ok(Math.abs(other.x-robot.x)>2.12 || Math.abs(other.z-robot.z)>1.74,'collision at '+t);
      }
    }
    const loop=Array.from({length:12},(_,i)=>tote(i,t).p);
    loop.forEach((p,i)=>assert.ok(distance(p,loop[(i+1)%12])>1.6));
  }
});
test('65 件货物全程均有位置，同一时刻只能由货架、机器人、吊具或卡车中的一处计重',()=>{
  const mass=BOX_CATALOG.reduce((s,b)=>s+b.weightKg,0);
  for(let t=0;t<=duration;t+=.5){
    const s=snapshot(t);
    const inventory=s.racks.flatMap(r=>r.bays).filter(b=>b.boxId&&!b.outgoing);
    const lifting=jobs.filter(j=>t>=j.handoff&&t<j.loaded);
    const aboard=s.trucks.flatMap(t=>t.slots.filter(isLoaded));
    const tracked=[...inventory.map(b=>b.boxId),...lifting.map(j=>j.id),...aboard.map(b=>b.boxId),
      ...s.units.filter(a=>a.carrying).map(a=>a.linkedBoxId)];
    assert.deepEqual(tracked.sort(),BOX_CATALOG.map(b=>b.id).sort());
    const kg=inventory.reduce((s,b)=>s+b.weightKg,0)+s.trucks.reduce((s,v)=>s+v.loadedKg,0)
      +s.units.reduce((s,u)=>s+u.loadKg,0)+lifting.reduce((s,j)=>s+j.box.weightKg,0);
    assert.equal(kg,mass);
    assert.equal(s.boxes.length,65);
    for(const b of s.boxes) {
      assert.equal(b.flow.filter(f=>f.current).length,1);
      assert.ok(!b.flow.some((f,k)=>k>0 && f.done && !b.flow[k-1].done));
    }
  }
});
test('搜索、流转状态和三维货位共享进度，倒拖恢复预约，不影响基础库存',()=>{
  for(const job of jobs) {
    const {id,box,lift,handoff,loaded,lane,agent}=job;
    const at=t=>snapshot(t).boxes.find(b=>b.id===id);
    assert.equal(cargoPhase(at(lift)), '搬运中');
    assert.equal(cargoPhase(at(handoff)), '装车中');
    assert.equal(cargoPhase(at(loaded)), '已装车');
    assert.equal(cargoPhase(at(exitTime(lane))), '已发运');
    const moving=snapshot(lift+1);
    assert.equal(moving.units[agent].linkedBoxId,id);
    assert.equal(search(box.orderNo,'box',moving)[0].location,at(lift+1).locationLabel);
    assert.match(search(box.bayCode,'rack',moving)[0].title,/出库中/);
    assert.match(search(box.bayCode,'rack',snapshot(loaded))[0].title,/空库位/);
    assert.match(search(box.truckSlotLabel,'slot',snapshot(loaded))[0].title,/已装/);
    assert.match(search(box.truckSlotLabel,'slot',snapshot(loaded-.01))[0].title,/预留/);
    assert.deepEqual(moving,snapshot(lift+1));
  }
  assert.equal(snapshot(initialTime).dashboard.occupiedBays,27);
  assert.equal(snapshot(duration).dashboard.occupiedBays,24);
  assert.equal(snapshot(duration).trucks.reduce((n,t)=>n+t.palletCount,0),41);
  assert.equal(TRUCK_UNITS.reduce((n,t)=>n+t.palletCount,0),38);
});
test('仿真时钟单调，出园车次与发运增量只统计一次，刷新日期由业务日决定',()=>{
  for(let i=1;i<=duration*25;i++) assert.ok(clockAt(i/25)>=clockAt((i-1)/25));
  for(let lane=0;lane<3;lane++){
    const t=exitTime(lane), before=snapshot(t-.1),after=snapshot(t);
    assert.equal(after.dashboard.activeTrucks,2-lane);
    assert.equal(after.dashboard.dateStr,'12月22日');
    assert.equal(after.trucks[lane].statusLabel,'已发运');
    assert.equal(after.dashboard.timeStr.slice(0,5),after.trucks[lane].route[2].time);
    const count=after.boxes.filter(b=>b.truckId===after.trucks[lane].id).reduce((s,b)=>s+b.qty,0);
    assert.equal(after.dashboard.todayThroughput-before.dashboard.todayThroughput,count);
    assert.equal(snapshot(departures[lane]).trucks[lane].statusLabel,'驶出园区');
  }
});
test('车辆先靠泊再复核，同一时刻只有一个进行中的路线节点',()=>{
  for(const time of [0,14.9,15,18,31,45,66,76,81,86,88]) {
    const {trucks,boxes}=snapshot(time);
    for(const truck of trucks) {
      const times=truck.route.map(step=>step.time);
      assert.deepEqual(times,[...times].sort(),truck.code);
      assert.equal(truck.route.filter(step=>step.status==='active').length,truck.statusLabel==='已发运'?0:1);
    }
    for(const box of boxes) {
      const times=box.flow.map(step=>step.time).filter(Boolean);
      assert.deepEqual(times,[...times].sort(),box.code);
    }
  }
});
