import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOX_CATALOG, isLoaded, RACK_ZONES, TRUCK_UNITS } from '../src/data/mockData.ts';
import { cargoPhase } from '../src/data/journey.ts';
import { search } from '../src/data/search.ts';
import { bayPoint, carrier, cargoPoint, departures, duration, exitTime, goods, hoist, initialTime, jobs,
  posesAt, slotPoint, tote, travel, intakeScan, intakeCount, intakeId, readers, spurs, spurSeconds,
  stackerAt } from '../src/hub/plan.ts';
import { clockAt, snapshotAt } from '../src/hub/snapshot.ts';

const day=new Date(2026,11,22).getTime();
const snapshot=t=>snapshotAt(t,day);
const distance=(p,q)=>Math.hypot(...p.map((v,k)=>v-q[k]));
const near=(p,q)=>assert.ok(distance(p,q)<1e-5,JSON.stringify({p,q}));
test('12 件预检货物只在光束范围内读码，预测的下次读码时刻与模型位置一致',()=>{
  assert.equal(intakeCount,12);
  for(let i=0;i<intakeCount;i++) {
    const line=spurs.find(s=>s.index===i);
    for(let frame=0;frame<=duration*25;frame++) {
      const t=frame/25;
      const {active,next,seconds}=intakeScan(i,t);
      const [x,,z]=tote(i,t).p;
      const beam=readers.findIndex(([rx,rz])=>Math.hypot(rx-x,rz-z)<.57);
      assert.equal(active,beam,intakeId(i)+' @ '+t);
      assert.notEqual(active,next,'当前读码不能同时显示为下一次读码');
      if(next===null) {
        assert.ok(line,'循环件必须保留下一次读码');
        assert.equal(seconds,null);
        continue;
      }
      assert.ok(Number.isFinite(seconds) && seconds>=0);
      const scanTime=t+seconds;
      if(line) assert.ok(scanTime<line.turn);
      const [rx,rz]=readers[next];
      near(tote(i,scanTime).p,[rx,1.05,rz]);
      assert.equal(intakeScan(i,scanTime).active,next);
    }
  }
});
test('IN-06、IN-02 各完成一次读码后分流，沿各自支线停在前件后方，后续无虚假读码',()=>{
  assert.deepEqual(spurs.map(s=>[intakeId(s.index),s.name,s.x]),[
    ['IN-06','P-01',-15.5],['IN-02','P-02',-6],
  ]);
  for(const [lane,{index,x,turn}] of spurs.entries()) {
    const reader=lane===0?1:0;
    const first=intakeScan(index,0);
    assert.equal(first.next,reader);
    assert.ok(first.seconds>0 && first.seconds<turn);
    assert.equal(intakeScan(index,first.seconds).active,reader);
    near(tote(index,turn-1e-6).p,[x,1.05,8.03]);
    near(tote(index,turn).p,[x,1.05,8.03]);
    near(tote(index,turn+spurSeconds).p,[x,1.05,10.52]);
    const belt=at=>posesAt(turn+at)['Transfer'+(lane+1)].p;
    near(belt(-.3),[0,.985,8.03]);
    near(belt(0),[0,1.05,8.03]);
    near(belt(1.5),[0,1.05,8.03]);
    near(belt(1.8),[0,.985,8.03]);
    const visits=[];
    let lastReader=-1,previous=tote(index,0).p;
    for(let frame=0;frame<=duration*25;frame++) {
      const t=frame/25;
      const {active,next,seconds}=intakeScan(index,t);
      if(active!==lastReader && active!==-1) visits.push(active);
      lastReader=active;
      if(t>first.seconds) {
        assert.equal(next,null);
        assert.equal(seconds,null);
      }
      const p=tote(index,t).p;
      assert.ok(distance(p,previous)<.06,'分流跳帧 '+intakeId(index)+' @ '+t);
      if(t>=turn) {
        assert.equal(active,-1);
        assert.equal(p[0],x);
        assert.equal(p[1],1.05);
        assert.ok(p[2]>=previous[2] && p[2]<=10.52);
        const ahead=posesAt(t)['PackLoad'+(lane+1)].p;
        near(ahead,[x,1.05,11.9]);
        assert.ok(ahead[2]-p[2]>1.35);
        if(t>=turn+spurSeconds) near(p,[x,1.05,10.52]);
      }
      previous=p;
    }
    assert.deepEqual(visits,[reader]);
  }
});
function hubModel() {
  const glb=readFileSync(new URL('../public/assets/replay/hub.glb',import.meta.url));
  assert.equal(glb.readUInt32LE(8),glb.length);
  return JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
}
test('全仓模型包含六张内嵌贴图、65 个独立货物节点、三个货架区和全部可动部件',()=>{
  const asset=hubModel();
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
test('扩建 GLB 的立体库七排七列、两台堆垛机、包装线、暂存区和冷库分别保留可定位的节点',()=>{
  const asset=hubModel();
  const children=node=>new Map(node.children.map(i=>[asset.nodes[i].name,asset.nodes[i]]));
  const roots=children({children:asset.scenes[asset.scene??0].nodes});
  for(const name of ['HighBay','RoofTruss','FireMain','ColdStore','Staging','Stacker1','Stacker2',
    'PackingLine1','PackingLine2','PackLoad1','PackLoad2']) assert.ok(roots.has(name),name);
  assert.ok(children(roots.get('Staging')).has('Forklift'));
  assert.ok(children(roots.get('Staging')).has('BufferLoadC'));
  const high=children(roots.get('HighBay'));
  assert.equal([...high.keys()].filter(k=>k.startsWith('RackBank')).length,7);
  assert.equal([...high.keys()].filter(k=>k.startsWith('HighStock')).length,49);
  const meshes=new Set();
  for(let r=1;r<=7;r++) {
    const x=-19.5+(r-1)*4.5;
    near(high.get('RackBank'+r).translation,[x,0,-19.9]);
    for(let c=1;c<=7;c++) {
      const stock=high.get('HighStock'+r+'_'+c);
      near(stock.translation,[x,0,-25+(c-1)*1.7]);
      assert.ok(asset.meshes[stock.mesh]?.primitives.length);
      meshes.add(stock.mesh);
    }
  }
  assert.ok(meshes.size>1 && meshes.size<49,'高位库存应复用多组网格');
  for(const [i,spur] of spurs.entries()) {
    const n=i+1;
    const mast=roots.get('Stacker'+n);
    assert.ok(children(mast).has('Carriage'+n),'载台须跟随堆垛机');
    near(high.get('StackerTrack'+n).translation,[mast.translation[0],0,-19.9]);
    const station=roots.get('PackingLine'+n);
    near(station.translation,[spur.x,0,0]);
    assert.ok(children(station).has('Spur'+n));
    assert.ok(children(station).has('Transfer'+n));
    assert.ok(children(station).has('Packer'+n));
  }
});
test('两台堆垛机逐帧保持水平、垂直行程及轨道约束，每 44 秒完整循环一次',()=>{
  assert.equal(duration,88);
  for(let i=0;i<2;i++) {
    const x=i===0?-12.75:.75;
    const stops=[[],[]];
    let previous=stackerAt(i,0);
    for(let frame=0;frame<=duration*25;frame++) {
      const t=frame/25, state=stackerAt(i,t);
      const {y,z,stopped,targetLevel}=state;
      const pose=posesAt(t);
      assert.equal(state.x,x);
      near(pose['Stacker'+(i+1)].p,[x,0,z]);
      near(pose['Carriage'+(i+1)].p,[0,y,0]);
      assert.ok(z>=-25-1e-6 && z<=-14.8+1e-6 && y>=.62-1e-6 && y<=10.4+1e-6);
      assert.ok(Math.hypot(y-previous.y,z-previous.z)<.081,'堆垛机 '+(i+1)+' 跳帧 @ '+t);
      assert.ok(Number.isInteger(targetLevel) && targetLevel>=1 && targetLevel<=7);
      if(stopped) {
        const depth=Math.round((-14.8-z)/1.7);
        near([y,z],[.62+(targetLevel-1)*1.63,-14.8-depth*1.7]);
        if(!previous.stopped) stops[Math.floor(t/44)].push([depth,targetLevel]);
      }
      if(t>=44) {
        const prior=stackerAt(i,t-44);
        near([y,z],[prior.y,prior.z]);
        assert.equal(stopped,prior.stopped);
        assert.equal(targetLevel,prior.targetLevel);
      }
      previous=state;
    }
    const route=i===0 ? [[6,2],[0,6],[4,7],[0,1],[1,5]] : [[0,7],[4,2],[6,5],[0,3],[5,3]];
    assert.deepEqual(stops,[route,route]);
  }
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
    // After diversion the adjacent IDs need not be physical neighbours.
    const totes=Array.from({length:intakeCount},(_,i)=>base['Tote'+i].p);
    for(let i=0;i<totes.length;i++) for(let j=i+1;j<totes.length;j++) {
      assert.ok(distance(totes[i],totes[j])>1.6,'预检件碰撞 @ '+t);
    }
  }
});
test('65 件货物全程均有位置，同一时刻只能由货架、机器人、吊具或卡车中的一处计重',()=>{
  const mass=BOX_CATALOG.reduce((s,b)=>s+b.weightKg,0);
  const ids=BOX_CATALOG.map(b=>b.id).sort();
  const baseline=snapshot(0).dashboard.todayThroughput;
  assert.equal(ids.length,65);
  for(let t=0;t<=duration;t+=.5){
    const s=snapshot(t);
    const inventory=s.racks.flatMap(r=>r.bays).filter(b=>b.boxId&&!b.outgoing);
    const lifting=jobs.filter(j=>t>=j.handoff&&t<j.loaded);
    const aboard=s.trucks.flatMap(t=>t.slots.filter(isLoaded));
    const tracked=[...inventory.map(b=>b.boxId),...lifting.map(j=>j.id),...aboard.map(b=>b.boxId),
      ...s.units.filter(a=>a.carrying).map(a=>a.linkedBoxId)];
    assert.deepEqual(tracked.sort(),ids);
    assert.deepEqual(s.boxes.map(b=>b.id).sort(),ids);
    assert.equal(s.racks.flatMap(r=>r.bays).length,36);
    assert.equal(s.trucks.flatMap(v=>v.slots).length,54);
    const shipped=s.boxes.reduce((n,b)=>n+(b.flow[5].done?b.qty:0),0);
    assert.equal(s.dashboard.todayThroughput,baseline+shipped,'预检、立库与暂存货物不得计入吞吐');
    const kg=inventory.reduce((s,b)=>s+b.weightKg,0)+s.trucks.reduce((s,v)=>s+v.loadedKg,0)
      +s.units.reduce((s,u)=>s+u.loadKg,0)+lifting.reduce((s,j)=>s+j.box.weightKg,0);
    assert.equal(kg,mass);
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
