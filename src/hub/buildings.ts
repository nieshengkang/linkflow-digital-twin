import * as T from 'three';
import { decal } from '../replay/models';
import type { HubView } from './useHub';

export type Portal = {view:'entrance';id:'all'|'cold'};
export type ColdPart = {view:'fixture';id:string;label:string};
function fixture(id:string) {
  const slot=/^ColdPallet([A-F])([1-5])([1-3])$/.exec(id);
  if(slot) return slot[1]+' 排 · 第 '+slot[2]+' 列 · 第 '+slot[3]+' 层';
  if(/^ColdRow[A-F]$/.test(id)) return '冷藏货架 '+id.at(-1)+' 排 · 15 个托位';
  if(/^ColdAir[1-3]$/.test(id)) return '冷风机 EV-0'+id.at(-1)+' · 双风扇';
  if(id==='ColdHandTruck') return '手动托盘搬运车';
  if(id==='ColdControls') return '温控柜 · 未接入传感器';
}

export const exterior=(area:HubView)=>area==='park'||area==='yard';

// The GLB shares a finish palette across the building, the loads and the
// machines. Only the enclosure gets a section plane, never the moving parts.
function cutaway(node:T.Object3D) {
  const plane=new T.Plane(new T.Vector3(0,-1,0),24);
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
  const roof=cutaway(hall),lid=cutaway(store);
  const portals=new Map<T.Object3D,Portal>();
  for(const [node,id] of [[hall,'all'],[store,'cold']] as const) {
    for(const part of node.children) {
      if(/^(Surround|WarehouseGarden|WarehouseForecourt)/.test(part.name)) continue;
      part.traverse(o=>{if(o instanceof T.Mesh) portals.set(o,{view:'entrance',id});});
    }
  }
  const fixtures=new Map<T.Object3D,ColdPart>();
  cold.traverse(part=>{
    const label=fixture(part.name);
    if(label) part.traverse(o=>{
      if(o instanceof T.Mesh) fixtures.set(o,{view:'fixture',id:part.name,label});
    });
  });
  // Keep instanced draws at the scene root. batchParts() filters their source
  // meshes by ancestor visibility, including when the cold room is isolated.
  const site=new T.Group();
  root.add(site);
  for(const node of [...root.children]) {
    if(node!==site && node!==cold && !(node instanceof T.InstancedMesh)) site.add(node);
  }
  const plinth=new T.Mesh(new T.PlaneGeometry(240,240),new T.MeshStandardMaterial({color:0xd8e3ed,roughness:.88}));
  plinth.rotation.x=-Math.PI/2;
  plinth.position.set(19.47,-.003,-19.56);
  plinth.receiveShadow=true;
  cold.add(plinth);
  const rear=get('Facade'),truss=get('RoofTruss'),pipes=get('FireMain'),wall=get('WestWall');
  function show(cover:number,room:number,eye:T.Vector3) {
    site.visible=room<.93;
    cold.visible=room>.015;
    plinth.visible=!site.visible;
    hall.visible=cover>.001;
    store.visible=room<.999;
    roof.constant=20.5*cover-.04;
    lid.constant=11*(1-room)-.04;
    rear.visible=cover<.84 && eye.z>-28.95;
    truss.visible=cover<.84 && eye.z>-26.6;
    pipes.visible=wall.visible=cover<.84 && eye.x>-22.58;
  }
  return {portals,fixtures,show};
}

export type Pose = {eye:T.Vector3;aim:T.Vector3;cover:number;room:number};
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
    pose.room=T.MathUtils.lerp(from.room,to.room,t);
    return t<1;
  };
}
