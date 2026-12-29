import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reserveAt, reservePoses, reserveSteps, reserveTasks, stackerAt } from '../src/hub/reserve.ts';
import { duration } from '../src/hub/timing.ts';

const distance = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
const near = (a, b) => assert.ok(distance(a, b) < 1e-5, JSON.stringify({actual:a, expected:b}));

test('两次高位拣取错峰执行，关键帧依次定位来源、堆垛机和出库台', () => {
  assert.deepEqual(reserveTasks.map(job => job.source), ['H03-03-06', 'H06-04-04']);
  assert.equal(reserveTasks[1].start - reserveTasks[0].start, 18);
  for (const [i, job] of reserveTasks.entries()) {
    const steps = reserveSteps(i);
    const times = steps.map(([,t]) => t);
    assert.deepEqual(times, [...new Set(times)].sort((a,b) => a-b));
    assert.deepEqual(times.map(t => reserveAt(i,t).holder),
      [job.source, job.crane, job.crane, job.station, job.station, job.station]);
    assert.ok(times.at(-1) < duration);
    assert.equal(reserveAt(i,times.at(-1)).done, true);
    const initial = reserveAt(i,0);
    near(initial.p, job.slot);
    near(reserveAt(i,duration).p, job.end);
    assert.deepEqual(reserveAt(i,0), initial);
  }
});

test('逐帧检查伸叉入托、抬离横梁、缩叉行驶、落托退叉与空车回程', () => {
  for (const [i, job] of reserveTasks.entries()) {
    const n = i+1, owners = [];
    const [,base,depth] = job.slot;
    let prev = job.slot, lastZ = job.homeZ;
    for (let frame=0; frame<=duration*25; frame++) {
      const t = frame/25, u = t-job.start;
      const poses = reservePoses(t);
      const load = reserveAt(i,t), crane = stackerAt(i,t);
      const { x,y,z,fork,carrying } = crane;
      const slide = poses['ReserveFork'+n].p[0];
      if (owners.at(-1)!==load.holder) owners.push(load.holder);
      assert.equal(carrying, load.holder===job.crane);
      near(poses['ReserveLoad'+n].p, load.p);
      near(poses['Stacker'+n].p, [job.x,0,z]);
      near(poses['Carriage'+n].p, [0,y,0]);
      near(poses['ReserveStage'+n].p, [slide/2,0,0]);
      assert.ok(distance(prev,load.p)<.05, job.id+' 托盘跳帧 @ '+t);
      assert.ok(Math.abs(z-lastZ)<.05 && fork>=0 && fork<=1);
      if (Math.abs(z-lastZ)>1e-6) assert.equal(fork,0,'行车前必须缩叉');
      if (fork>0) {
        const picking = u<22;
        const support = picking ? base : .84;
        near([z], [picking ? depth : -12.05]);
        // Lower stage must clear the beam, and share the 92 mm opening
        // above the bottom board whenever the fork is inside the pallet.
        assert.ok(y+.065 > support);
        assert.ok(y+.065 > load.p[1]+.036);
        assert.ok(y+.128 <= load.p[1]+.128+1e-6);
        if (carrying && fork<1) assert.ok(y>=support+.039);
      }
      if (carrying) {
        near(load.p,[x+.197+slide,y,z]);
        if (z===depth) assert.ok(y+1.393 < base+1.63-.16,'货物碰到上层横梁');
      } else if (load.holder===job.source) {
        near(load.p,job.slot);
      } else {
        near(load.p.slice(1),[.84,-12.05]);
        if (fork>0) near([load.p[0]],[job.slot[0]]);
      }
      prev = load.p;
      lastZ = z;
    }
    assert.deepEqual(owners,[job.source,job.crane,job.station]);
    const parked = stackerAt(i,duration);
    near([parked.y,parked.z,parked.fork],[job.homeY,job.homeZ,0]);
    assert.ok(parked.stopped && !parked.carrying);
  }
});

test('交接瞬间坐标不跳变，退叉后辊筒按行程转动，托盘在前排货架后方停稳', () => {
  for (const [i,job] of reserveTasks.entries()) {
    const at = u => reserveAt(i,job.start+u);
    for (const change of [15.6,42.8]) {
      near(at(change-1e-6).p,at(change+1e-6).p);
      assert.notEqual(at(change-1e-6).holder,at(change+1e-6).holder);
    }
    near(at(15.6).p,job.slot);
    near(at(16.4).p,[job.slot[0],job.slot[1]+.04,job.slot[2]]);
    near(at(42.8).p,[job.slot[0],.84,-12.05]);
    let previous = job.slot[0];
    for (let frame=0; frame<=duration*25; frame++) {
      const t=frame/25, u=t-job.start;
      const load=reserveAt(i,t), poses=reservePoses(t);
      const offset = u<49.2 ? 0 : load.p[0]-job.slot[0];
      for (let j=0; j<21; j++) {
        const drum=poses['ReserveDrum'+(i+1)+'_'+j];
        near([-drum.roll*.074,drum.p[1]+.074],[offset,.84]);
      }
      if (u<42.8) continue;
      assert.ok(load.p[0]>=previous && load.p[0]<=job.end[0]);
      assert.ok(load.p[2]+.669 < -8.5-.905);
      assert.ok(load.p[2]-.669 > -19.9+6.25);
      if (u<49.2) assert.equal(load.p[0],job.slot[0]);
      assert.equal(load.done,u>=55.2);
      if (load.done) near(load.p,job.end);
      previous=load.p[0];
    }
  }
});

test('GLB 两个来源位已从成组货垛移除，306 个静态托盘和两个独立托盘合计仍为 308 个', () => {
  const glb=readFileSync(new URL('../public/assets/replay/hub.glb',import.meta.url));
  const jsonEnd=20+glb.readUInt32LE(12);
  const asset=JSON.parse(glb.toString('utf8',20,jsonEnd));
  const nodes=new Map(asset.nodes.map(node=>[node.name,node]));
  const roots=asset.scenes[asset.scene??0].nodes.map(i=>asset.nodes[i].name);
  const children=name=>nodes.get(name).children.map(i=>asset.nodes[i].name);
  // Inspect the actual pallet feet in the exported meshes, including linked
  // instances. Node names alone cannot detect an uncut static duplicate.
  function feet(node) {
    const primitive=asset.meshes[node.mesh].primitives.find(p=>asset.materials[p.material].name==='Kraft edges');
    const pos=asset.accessors[primitive.attributes.POSITION];
    assert.equal(pos.componentType,5126);
    const view=asset.bufferViews[pos.bufferView];
    const offset=jsonEnd+8+(view.byteOffset??0)+(pos.byteOffset??0);
    const heights=new Set();
    for(let i=0;i<pos.count;i++) {
      const y=glb.readFloatLE(offset+i*(view.byteStride??12)+4);
      heights.add(Math.round(y*1000));
    }
    return heights;
  }
  const slots=new Set();
  for(let r=1;r<=7;r++) for(let c=1;c<=7;c++) {
    const levels=feet(nodes.get('HighStock'+r+'_'+c));
    for(let level=1;level<=7;level++) {
      if(levels.has(620+1630*(level-1))) slots.add('H0'+r+'-0'+c+'-0'+level);
    }
  }
  assert.equal(slots.size,306);
  for(const [i,job] of reserveTasks.entries()) {
    const n=i+1, load='ReserveLoad'+n;
    assert.ok(!slots.has(job.source));
    assert.ok(roots.includes(load) && feet(nodes.get(load)).has(0));
    near(nodes.get(load).translation,job.slot);
    assert.ok(children('Carriage'+n).includes('ReserveFork'+n));
    assert.ok(children('Carriage'+n).includes('ReserveStage'+n));
    assert.ok(children('HighBay').includes('ReserveLine'+n));
    near(nodes.get('ReserveLine'+n).translation,[job.slot[0],0,-12.05]);
    assert.ok(!asset.meshes[nodes.get('Carriage'+n).mesh].primitives.some(p=>
      asset.materials[p.material].name==='Kraft edges'));
  }
  for(const [name,pose] of Object.entries(reservePoses(0))) {
    assert.ok(nodes.has(name),name);
    near(nodes.get(name).translation??[0,0,0],pose.p);
  }
});
