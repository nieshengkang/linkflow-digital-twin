import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOX_CATALOG, isLoaded, RACK_ZONES, TRUCK_UNITS } from '../src/data/mockData.ts';
import { cargoPhase } from '../src/data/journey.ts';
import { search } from '../src/data/search.ts';
import { bayPoint, carrier, cargoPoint, departures, duration, exitTime, goods, hoist, initialTime, jobs,
  posesAt, slotPoint, tote, slotPose, intakeScan, intakeCount, intakeId, readers, spurs, spurSeconds,
  stackerAt } from '../src/hub/plan.ts';
import { packAt, packSteps } from '../src/hub/packing.ts';
import { reserveAt, reserveTasks } from '../src/hub/reserve.ts';
import { palletAt } from '../src/hub/forklift.ts';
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

test('全景厂房及外围道路独立于动态节点，切换屋顶不隐藏月台设备',()=>{
  const model=hubModel();
  const node=i=>model.nodes[i];
  const root=new Map(model.scenes[model.scene??0].nodes.map(i=>[node(i).name,node(i)]));
  const shell=root.get('WarehouseShell');
  assert.ok(shell);
  const sections=new Map(shell.children.map(i=>[node(i).name,node(i)]));
  for(const name of ['FrontCladding','WestCladding','NorthCladding','WingEast','WingSouth','OfficeEast',
    'WarehouseDocks','WarehouseFront','WarehouseRoof','WarehouseAirPlant','SurroundStreet','SurroundFence']) {
    assert.ok(model.meshes[sections.get(name)?.mesh]?.primitives.length,name);
  }
  const moving=new Set(Object.keys(posesAt(0)));
  function check(part) {
    assert.ok(!moving.has(part.name),part.name);
    for(const child of part.children??[]) check(node(child));
  }
  check(shell);
  for(const name of ['Facade','WestWall','RoofTruss','ColdStore','ColdInterior','ColdCarrier','QualityShell','QualityInterior','Yard']) assert.ok(root.has(name),name);
});

test('冷链库剖面含三个冷风机与六排示例托位，独立于业务库存和车位',()=>{
  const asset=hubModel();
  const cold=asset.nodes.find(n=>n.name==='ColdInterior');
  const children=n=>(n.children??[]).map(i=>asset.nodes[i]);
  const equipment=children(cold);
  assert.equal(equipment.filter(n=>/^ColdAir[1-3]$/.test(n.name)).length,3);
  const shelves=equipment.filter(n=>/^ColdRow[A-F]$/.test(n.name));
  assert.equal(shelves.length,6);
  const ids=new Set();
  for(const row of shelves) {
    const pallets=children(row).filter(n=>n.name.startsWith('ColdPallet'));
    assert.equal(pallets.length,row.name==='ColdRowC'?11:12);
    for(const pallet of pallets) {
      assert.match(pallet.name,/^ColdPallet[A-F][1-5][1-3]$/);
      assert.equal(pallet.name.at(-3),row.name.at(-1));
      ids.add(pallet.name);
    }
  }
  assert.equal(ids.size,71);
  assert.ok(!ids.has('ColdPalletC12')); // Reserved for the tracked WP-2108.
  assert.ok(BOX_CATALOG.every(b=>!ids.has(b.code)));
  assert.equal(snapshot(17).boxes.length,65);
});
test('IN-06、IN-02 各读码一次，沿支线送至对应包装员，原件经贴标或压封进入成品辊道',()=>{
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
    const visits=[],holders=[];
    const handoff=turn+spurSeconds;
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
        if(t<handoff) {
          assert.equal(p[0],x);
          assert.equal(p[1],1.05);
          assert.ok(p[2]>=previous[2] && p[2]<=10.52);
        } else {
          const pack=packAt(lane,t);
          near(p,pack.p);
          if(holders.at(-1)!==pack.holder) holders.push(pack.holder);
        }
      }
      previous=p;
    }
    assert.deepEqual(visits,[reader]);
    const station=spurs[lane].name;
    assert.deepEqual(holders,['上料辊道','包装员','成品辊道'].map(stage=>station+' · '+stage));
    const done=packAt(lane,duration);
    assert.ok(done.done);
    // Labels and tape are children of the station, while the tote is in world space.
    const mark=lane===0?'PackLabel':'PackSeal';
    const result=posesAt(duration);
    const [dx,y,z]=result[mark].p;
    const [cx,cy,cz]=result['Tote'+index].p;
    assert.ok(Math.abs(x+dx-cx)<.3 && Math.abs(cz-z)<.24 && y>cy);
    near([cx,cy,cz],done.p);
    for(const [,at] of packSteps(lane)) {
      if(at<handoff) continue;
      near(posesAt(at)['Tote'+index].p,packAt(lane,at).p);
    }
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
    const parts=mesh.children.map(i=>asset.nodes[i].name);
    assert.deepEqual(parts.filter(n=>n.startsWith('Load_')),['Load_'+mesh.name]);
    assert.equal(parts.includes('ColdLogger'),mesh.name==='WP-2108');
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
    'PackingLine1','PackingLine2','ReserveLoad1','ReserveLoad2']) assert.ok(roots.has(name),name);
  assert.equal([...roots.keys()].filter(k=>/^Tote\d+$/.test(k)).length,intakeCount);
  assert.ok(![...roots.keys()].some(k=>k.startsWith('PackLoad')),'包装线应复用原预检件');
  const staging=children(roots.get('Staging'));
  for(const name of ['Forklift','BufferLoadC','BufferLoadF','TransferCart']) assert.ok(staging.has(name),name);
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
    const parts=children(station);
    for(const key of ['Spur','Transfer','Packer','PackTorso','PackLift','PackTool']) assert.ok(parts.has(key+n),key+n);
    assert.ok(parts.has(i===0?'PackLabel':'PackSeal'));
  }
});
test('106 秒内两台堆垛机错峰取货，各自完成一次交接并空载回程',()=>{
  assert.equal(duration,106);
  assert.equal(reserveTasks.length,2);
  assert.notEqual(reserveTasks[0].start,reserveTasks[1].start);
  for(const [i,task] of reserveTasks.entries()) {
    const owners=[];
    let previous=stackerAt(i,0);
    for(let frame=0;frame<=duration*25;frame++) {
      const t=frame/25, state=stackerAt(i,t), load=reserveAt(i,t);
      const {y,z,targetLevel}=state;
      assert.equal(state.x,i===0?-12.75:.75);
      assert.ok(z>=-25-1e-6 && z<=-12.05+1e-6 && y>=.62-1e-6 && y<=10.4+1e-6);
      assert.ok(Math.hypot(y-previous.y,z-previous.z)<.081,'堆垛机 '+(i+1)+' 跳帧 @ '+t);
      assert.ok(Number.isInteger(targetLevel) && targetLevel>=1 && targetLevel<=7);
      if(owners.at(-1)!==load.holder) {
        owners.push(load.holder);
        if(load.holder===task.station) near([z,load.p[2]],[-12.05,-12.05]);
      }
      previous=state;
    }
    assert.deepEqual(owners,[task.source,task.crane,task.station]);
    assert.ok(previous.stopped && !previous.carrying && reserveAt(i,duration).done);
    near([previous.y,previous.z],[task.homeY,task.homeZ]);
  }
});
test('按 25 fps 检查 2650 帧，三台车体互不碰撞，取货、移交及装车连续',()=>{
  let previous=jobs.map(j=>cargoPoint(j.box,0));
  for(let frame=0;frame<=duration*25;frame++){
    const t=frame/25;
    const base=posesAt(t);
    // Check the assembled rig as well as each standalone motion model.
    for(const i of [0,1]) {
      const n=i+1, {x,y,z}=stackerAt(i,t);
      near(base['Stacker'+n].p,[x,0,z]);
      near(base['Carriage'+n].p,[0,y,0]);
      near(base['ReserveLoad'+n].p,reserveAt(i,t).p);
    }
    near(base.BufferLoadF.p,palletAt(t).p);
    const devices=jobs.map(j=>carrier(j,t));
    for(const job of jobs) {
      const at=cargoPoint(job.box,t);
      const {agent,lift,handoff,loaded,bay,lane}=job;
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
      } else near(at,slotPose(job.box.truckSlotLabel,t).p);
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
