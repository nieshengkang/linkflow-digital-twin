import { useEffect, useMemo, useRef, useState } from 'react';
import { duration, initialTime, jobs } from './plan';
import { snapshotAt } from './snapshot';
import type { Destination } from '../data/operations';
import type { StationId } from './equipment';
import { tasks, type WorkId, type WorkTarget } from './work';

export type HubView = 'all' | 'reserve' | 'storage' | 'intake' | 'staging' | 'shipping' | 'yard';
export type HubTarget = Destination | WorkTarget | {view:'intake'; id:string; position?:undefined}
  | {view:'equipment'; id:StationId; position?:undefined};
export type CameraState = {eye:[number,number,number]; aim:[number,number,number]};

export function useHub(blocked:boolean, initialYard?:string) {
  const truck=initialYard && initialYard!=='all'?initialYard:null;
  const start=truck ? 0 : initialTime;
  const [day]=useState(()=>new Date().setHours(0,0,0,0));
  const head=useRef(start);
  const [time,setTime]=useState(start);
  const [speed,setSpeed]=useState(1);
  const [paused,setPaused]=useState(false);
  const [selection,select]=useState<HubTarget | null>(truck?{view:'truck',id:truck}:null);
  const [following,follow]=useState(!!truck);
  const [view,setView]=useState<HubView>(initialYard?'yard':'all');
  const orbit=useRef<CameraState | null>(null);
  const [labels,setLabels]=useState(true);
  const [comparing,setComparing]=useState(false);
  const [group,setGroup]=useState(() => jobs.map(job => job.id));
  const [heat,setHeat]=useState(false);
  const snapshot=useMemo(()=>snapshotAt(time,day),[time,day]);
  const stopped=paused || blocked;
  useEffect(()=>{
    if (stopped) {setTime(head.current); return;}
    let last=performance.now(),id=0;
    const tick=(now:number)=>{
      const was=head.current;
      const next=(was+Math.max(0,Math.min(now-last,180))*.001*speed)%duration;
      last=now;
      head.current=next;
      if (Math.floor(was*5)!==Math.floor(next*5)) setTime(next);
      id=requestAnimationFrame(tick);
    };
    id=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(id);
  },[speed,stopped]);

  function seek(next:number) {
    head.current=Math.min(duration,Math.max(0,next));
    setTime(head.current);
    setPaused(true);
  }
  function pick(target:HubTarget|null,track=false) {
    select(target);
    follow(!!target && track);
    if (track) orbit.current=null;
  }
  function followTruck(id:string,at?:number,play=false,position?:string) {
    if(at!==undefined) seek(at);
    if(play) setPaused(false);
    setComparing(false);
    setHeat(false);
    setView('yard');
    pick({view:'truck',id,position},true);
  }
  function followWork(id:WorkId,at?:number,play=false) {
    if(at!==undefined) seek(at);
    if(play) setPaused(false);
    setComparing(false);
    setHeat(false);
    setView(tasks[id].area);
    // After drop-off the return leg belongs to the empty forklift.
    const back=id==='PL-03' && at===tasks[id].cues.at(-1)?.[1];
    pick(back?{view:'equipment',id:'fl-01'}:{view:'work',id},true);
  }
  return {snapshot,time,head,speed,setSpeed,stopped,paused,seek,toggle:()=>setPaused(p=>!p),
    selection,pick,following,follow,followWork,followTruck,view,setView,orbit,labels,setLabels,heat,setHeat,
    comparing,setComparing,group,setGroup};
}
export type Hub=ReturnType<typeof useHub>;
