import { useEffect, useMemo, useRef, useState } from 'react';
import { coldTransferStart } from './coldTransfer';
import { duration, initialTime, jobs } from './plan';
import { journeyEnd } from '../transit/schedule';
import { snapshotAt } from './snapshot';
import type { Destination } from '../data/operations';
import type { ColdPart } from './buildings';
import type { StationId } from './equipment';
import { tasks, type WorkId, type WorkTarget } from './work';

export type HubView = 'gate' | 'outbound' | 'queue' | 'quality' | 'park' | 'cold' | 'all' | 'reserve' | 'storage' | 'intake' | 'staging' | 'shipping' | 'yard';
export type HubTarget = Destination | WorkTarget | {view:'intake'; id:string; position?:undefined}
  | {view:'equipment'; id:StationId; position?:undefined};
export type CameraState = {eye:[number,number,number]; aim:[number,number,number]};

export function useHub(blocked:boolean, initialYard?:string, at?:number, hold=false, startView:HubView='park', homeVisible=true) {
  const truck=initialYard && initialYard!=='all'?initialYard:null;
  const start=at??(truck ? 0 : initialTime);
  const [day]=useState(()=>new Date().setHours(0,0,0,0));
  const head=useRef(start);
  const [time,setTime]=useState(start);
  const [speed,setSpeed]=useState(1);
  const [paused,setPaused]=useState(hold || at===journeyEnd);
  const [selection,select]=useState<HubTarget | null>(truck?{view:'truck',id:truck}:null);
  const [following,follow]=useState(!!truck);
  const [view,setView]=useState<HubView>(truck?'yard':initialYard?'park':startView);
  const [dockLane,setDockLane]=useState(0);
  const [fixture,inspect]=useState<ColdPart|null>(null);
  const inspecting=homeVisible && view!=='park' && view!=='yard';
  const [viewRevision,refreshView]=useState(0);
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
      const end=inspecting && was<duration?duration:journeyEnd;
      const next=Math.min(end,was+Math.max(0,Math.min(now-last,180))*.001*speed);
      last=now;
      head.current=next;
      if(was<0 && next>=0) {
        // Follow the same physical load after the pre-wave hand-off.
        orbit.current=null;
        inspect(null);
        setView('all');
        select({view:'box',id:'wp-2108'});
        follow(true);
      }
      if (Math.floor(was*5)!==Math.floor(next*5)) setTime(next);
      if(next>=end) {setPaused(true);return;}
      id=requestAnimationFrame(tick);
    };
    id=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(id);
  },[speed,stopped,inspecting]);

  function seek(next:number) {
    if(head.current<0 && next>=0 || next<0 && head.current>=0) {
      orbit.current=null;
      inspect(null);
    }
    head.current=Math.min(journeyEnd,Math.max(coldTransferStart,next));
    setTime(head.current);
    setPaused(true);
  }
  function replayFrom(next:number) {
    seek(next);
    setPaused(false);
  }
  function toggle() {
    if(head.current>=journeyEnd) replayFrom(0);
    else setPaused(p=>!p);
  }
  function showArea(next:HubView,compare=false,lane?:number) {
    if(head.current<0 && next!=='cold') seek(0);
    if(lane!==undefined) setDockLane(lane);
    orbit.current=null;
    inspect(null);
    setView(next);
    refreshView(n=>n+1);
    select(null);
    follow(false);
    setHeat(false);
    setComparing(compare);
    if(compare) setLabels(true);
  }
  function pick(target:HubTarget|null,track=false) {
    if(target?.id==='wp-2108' && head.current<0) {showArea('cold');return;}
    if(target && head.current<0) seek(0);
    // A deep link or a cargo pin must never select an item behind a closed roof.
    if(target && head.current<=duration && ['cold','park','yard','gate','outbound','queue','quality'].includes(view) && target.view!=='truck') {
      setView('all');
      orbit.current=null;
    }
    inspect(null);
    select(target);
    follow(!!target && track);
    if (track) orbit.current=null;
  }
  function followTruck(id:string,at?:number,play=false,position?:string) {
    if(at!==undefined) seek(at);
    else if(head.current>duration) seek(84);
    if(play) setPaused(false);
    setComparing(false);
    setHeat(false);
    setView('yard');
    pick({view:'truck',id,position},true);
  }
  function followWork(id:WorkId,at?:number,play=false) {
    if(at===undefined && head.current>duration) at=tasks[id].cues[0][1];
    if(at!==undefined) seek(at);
    if(play) setPaused(false);
    setComparing(false);
    setHeat(false);
    setView(tasks[id].area);
    // After drop-off the return leg belongs to the empty forklift.
    const back=id==='PL-03' && at===tasks[id].cues.at(-1)?.[1];
    pick(back?{view:'equipment',id:'fl-01'}:{view:'work',id},true);
  }
  return {snapshot,yardTour:initialYard==='all',time,head,speed,setSpeed,stopped,paused,seek,toggle,replayFrom,
    dockLane,fixture,inspect,selection,pick,following,follow,followWork,followTruck,view,setView,showArea,viewRevision,orbit,labels,setLabels,heat,setHeat,
    comparing,setComparing,group,setGroup};
}
export type Hub=ReturnType<typeof useHub>;
