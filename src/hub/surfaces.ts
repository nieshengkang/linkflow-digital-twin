import * as T from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Blender splits a machine into a glTF primitive per finish. Solid finishes
// share a tiny palette so the browser can draw them in a single pass, without
// flattening articulated joints or losing click targets. Keep decals and
// luminous surfaces on their original materials.
export function combineFinishes(file:GLTF) {
  const {scene,parser}=file;
  const width=parser.json.materials.length;
  const rgba=new Uint8Array(width*4), properties=new Uint8Array(width*4);
  const paint=new T.DataTexture(rgba,width,1);
  paint.colorSpace=T.SRGBColorSpace;
  const pbr=new T.DataTexture(properties,width,1);
  const finish=new T.MeshStandardMaterial({map:paint,metalnessMap:pbr,roughnessMap:pbr,metalness:1});
  finish.addEventListener('dispose',()=>pbr.dispose());
  const slots=new Map<T.MeshStandardMaterial,number>();
  const merged=new Map<number,T.BufferGeometry>();
  const groups:T.Group[]=[];
  scene.traverse(node=>{if(node instanceof T.Group && node!==scene) groups.push(node);});
  for(const group of groups) {
    const id=parser.associations.get(group)?.meshes;
    if(id===undefined) continue;
    const parts=group.children.filter((part):part is T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>=>{
      if(!(part instanceof T.Mesh) || part.children.length) return false;
      const ref=parser.associations.get(part);
      const m=part.material;
      return ref?.meshes===id && ref.nodes===undefined && m instanceof T.MeshStandardMaterial
        && !m.map && !m.transparent && m.side===T.FrontSide && !m.emissive.getHex();
    });
    if(parts.length<2) continue;
    let geometry=merged.get(id);
    if(!geometry) {
      const layers=parts.map(({geometry:g,material:m})=>{
        if(!slots.has(m)) {
          const slot=slots.size;
          slots.set(m,slot);
          const color=m.color.getHex(T.SRGBColorSpace);
          rgba.set([color>>16,(color>>8)&255,color&255,255],slot*4);
          properties.set([255,Math.round(255*m.roughness),Math.round(255*m.metalness),255],slot*4);
        }
        const layer=new T.BufferGeometry();
        layer.index=g.index;
        layer.setAttribute('position',g.attributes.position);
        layer.setAttribute('normal',g.attributes.normal);
        const uv=new T.BufferAttribute(new Float32Array(g.attributes.position.count*2),2);
        const u=(slots.get(m)!+.5)/width;
        for(let i=0;i<uv.count;i++) uv.setXY(i,u,.5);
        return layer.setAttribute('uv',uv);
      });
      geometry=mergeGeometries(layers);
      merged.set(id,geometry);
    }
    group.remove(...parts);
    group.add(new T.Mesh(geometry,finish));
  }
  paint.needsUpdate=pbr.needsUpdate=true;
  return scene;
}
