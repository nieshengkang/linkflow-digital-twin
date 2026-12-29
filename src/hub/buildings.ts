import * as T from 'three';
import { decal } from '../replay/models';
import type { Portal } from './site';
import { inboundGrossKg, weighAt } from './dispatch';
export type ColdPart = {view:'fixture';id:string;label:string};
function fixture(id:string) {
  const slot=/^ColdPallet([A-F])([1-5])([1-3])$/.exec(id);
  if(slot) return slot[1]+' 排 · 第 '+slot[2]+' 列 · 第 '+slot[3]+' 层';
  if(/^ColdRow[A-F]$/.test(id)) return '冷藏货架 '+id.at(-1)+' 排 · 15 个托位';
  if(/^ColdAir[1-3]$/.test(id)) return '冷风机 EV-0'+id.at(-1)+' · 双风扇';
  if(id==='ColdHandTruck') return '手动托盘搬运车';
  if(id==='ColdControls') return '温控柜 · 3 路模拟测温';
  if(id==='ColdProbe') return 'C2 门 · 出库测温通道';
}

// The GLB shares a finish palette across the building, the loads and the
// machines. Only the enclosure gets a section plane, never the moving parts.
function cutaway(node:T.Object3D,normal=new T.Vector3(0,-1,0)) {
  const plane=new T.Plane(normal,24);
  const finishes=new Map<T.Material,T.Material>();
  node.traverse(o=>{
    if(!(o instanceof T.Mesh)) return;
    let material=finishes.get(o.material);
    if(!material) {
      material=(o.material as T.Material).clone();
      material.clippingPlanes=[plane];
      material.clipShadows=true;
      finishes.set(o.material,material);
    }
    o.material=material;
  });
  return plane;
}

export function prepareBuildings(root:T.Group,get:(name:string)=>T.Object3D) {
  const hall=get('WarehouseShell'),store=get('ColdStore'),cold=get('ColdInterior');
  decal(hall,'浦 东 中 心 仓',[6.05,12.15,18.17],13.1,2.15,'','#ffffff');
  const qc=get('QualityShell');
  decal(qc,'退 货 质 检 中 心',[0,4.17,29.77],9.6,1.03,'','#ffffff');
  decal(get('QualityInterior'),'退 货 质 检 中 心',[0,3.26,20.95],7.4,.77,'','#ffffff');
  const display=['待称重',inboundGrossKg+' kg'].map(text=>
    decal(get('ScaleTerminal'),text,[0,2.705,.201],3.54,.806,'#102c33','#69ffe5'));
  const roof=cutaway(hall),lid=cutaway(store),qcRoof=cutaway(qc);
  const side=cutaway(get('QualitySkyway'),new T.Vector3(-1,0,0));
  const portals=new Map<T.Object3D,Portal>();
  for(const [node,id] of [[hall,'all'],[store,'cold']] as const) {
    for(const part of node.children) {
      if(/^(Surround|WarehouseGarden|WarehouseForecourt)/.test(part.name)) continue;
      part.traverse(o=>{if(o instanceof T.Mesh) portals.set(o,{view:'entrance',id});});
    }
  }
  function register(node:T.Object3D,id:Portal['id'],lane?:number) {
    node.traverse(o=>{if(o instanceof T.Mesh) portals.set(o,{view:'entrance',id,lane});});
  }
  register(qc,'quality');
  register(get('QualityInterior'),'quality');
  register(get('WarehouseDocks'),'shipping');
  for(const n of [1,2,3]) for(const key of ['Track','Crane','Winch','Grip','Trolley']) {
    register(get(key+n),'shipping',n-1);
  }
  for(const part of get('Yard').children) {
    if(/^GateOut/.test(part.name)) register(part,'outbound');
    if(/^(GateIn|Gatehouse|CheckpointApron|Weighbridge|ScaleTerminal)/.test(part.name)) register(part,'gate');
    if(part.name==='Queue') register(part,'queue');
  }
  const fixtures=new Map<T.Object3D,ColdPart>();
  cold.traverse(part=>{
    const label=fixture(part.name);
    if(label) part.traverse(o=>{
      if(o instanceof T.Mesh) fixtures.set(o,{view:'fixture',id:part.name,label});
    });
  });
  for(const [id,label] of [['ColdCarrier','CT-01 · 低温转运车'],['WP-2108','WP-2108 · 温控托盘']]) {
    get(id).traverse(o=>{if(o instanceof T.Mesh) fixtures.set(o,{view:'fixture',id,label});});
  }
  // Keep instanced draws at the scene root. batchParts() filters their source
  // meshes by ancestor visibility, including when the cold room is isolated.
  const site=new T.Group();
  root.add(site);
  for(const node of [...root.children]) {
    if(node!==site && node!==cold && !['ColdCarrier','WP-2108'].includes(node.name) && !(node instanceof T.InstancedMesh)) site.add(node);
  }
  const plinth=new T.Mesh(new T.PlaneGeometry(240,240),new T.MeshStandardMaterial({color:0xd8e3ed,roughness:.88}));
  plinth.rotation.x=-Math.PI/2;
  plinth.position.set(19.47,-.003,-19.56);
  plinth.receiveShadow=true;
  cold.add(plinth);
  const rear=get('Facade'),truss=get('RoofTruss'),pipes=get('FireMain'),wall=get('WestWall');
  function show({cover,room,quality}:Pose,eye:T.Vector3,t:number) {
    const weighed=t>=weighAt && t<8.4;
    display[0].visible=!weighed;
    display[1].visible=weighed;
    side.constant=quality>.99 && t>=75 && t<89 ? 6.97:24;
    qc.visible=quality<.999 && cover>.001;
    qcRoof.constant=12*(1-quality)-.04;
    get('ColdCarrier').visible=t<0 || room<.93;

    site.visible=room<.93;
    cold.visible=room>.015;
    plinth.visible=!site.visible;
    hall.visible=cover>.001;
    store.visible=room<.999 && t>=-21;
    roof.constant=20.5*cover-.04;
    lid.constant=11*(1-room)-.04;
    rear.visible=cover<.84 && eye.z>-28.95;
    truss.visible=cover<.84 && eye.z>-26.6;
    pipes.visible=wall.visible=cover<.84 && eye.x>-22.58;
  }
  return {portals,fixtures,show};
}

export type Pose = {eye:T.Vector3;aim:T.Vector3;cover:number;room:number;quality:number};
export function flight(from:Pose,to:Pose) {
  const start=performance.now();
  const ms=window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:from.cover!==to.cover?1080:820;
  const delta=from.eye.clone().sub(from.aim);
  const end=to.eye.clone().sub(to.aim);
  const a=new T.Spherical().setFromVector3(delta),b=new T.Spherical().setFromVector3(end);
  // Rotate along the short arc even when starting behind the building.
  const turn=Math.atan2(Math.sin(b.theta-a.theta),Math.cos(b.theta-a.theta));
  return (pose:Pose)=>{
    const t=ms?T.MathUtils.smootherstep(performance.now()-start,0,ms):1;
    pose.aim.lerpVectors(from.aim,to.aim,t);
    pose.eye.setFromSphericalCoords(T.MathUtils.lerp(a.radius,b.radius,t),
      T.MathUtils.lerp(a.phi,b.phi,t),a.theta+t*turn).add(pose.aim);
    pose.cover=T.MathUtils.lerp(from.cover,to.cover,t);
    pose.quality=T.MathUtils.lerp(from.quality,to.quality,t);
    pose.room=T.MathUtils.lerp(from.room,to.room,t);
    return t<1;
  };
}
