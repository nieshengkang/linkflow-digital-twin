import { useEffect, useRef, useState } from 'react';
import { AGV_UNITS, BOX_CATALOG, RACK_ZONES, TRUCK_UNITS } from './data/mockData';
import { checkTask, initialOperations, issuesFor, setIssue, taskChecks, type Destination, type IssueTab } from './data/operations';
import type { SearchState } from './data/search';
import { useHub } from './hub/useHub';
import { WorkTrace } from './hub/WorkTrace';
import { isWorkId, taskOf, type WorkId } from './hub/work';
import type { RackFilter, ViewId } from './types';
import { archive, initialTrace, type TraceState } from './data/journey';
import { Controls, PlaybackView, ReplayBar } from './replay/PlaybackView';
import { sceneSelection } from './replay/inspection';
import { usePlayback } from './replay/usePlayback';
import { bayCode, project, replayAgv, replayRack, replayTruck, shipmentId, slotCode } from './replay/projection';
import { TraceView } from './components/TraceView';
import { TopNav } from './components/TopNav';
import { HomeView } from './components/HomeView';
import { TruckDetailView } from './components/TruckDetailView';
import { RackDetailView } from './components/RackDetailView';
import { BoxDetailView } from './components/BoxDetailView';
import { AgvDrawer } from './components/AgvDrawer';
import { GlobalSearch } from './components/GlobalSearch';
import { IssueCenter, IssueContext } from './components/IssueCenter';
import './operations.css';

type Panel = { kind: 'search'; search: SearchState } | { kind: 'issues'; tab: IssueTab; anchor?: string };

interface Screen {
  view: ViewId;
  truckId: string;
  slot?: string;
  exterior: boolean;
  rackId: string;
  bay?: string;
  filter: RackFilter;
  boxId: string;
  trace: TraceState;
  workId?: WorkId;
  agv?: string;
  panel?: Panel;
  focus?: boolean;
}

const home: Screen = {
  view: 'home', trace: initialTrace, truckId: TRUCK_UNITS[0].id, exterior: false,
  rackId: RACK_ZONES[0].id, filter: 'all', boxId: BOX_CATALOG[0].id,
};
const titles = { home: '总览', truck: '运输车辆', rack: '仓储货架', box: '货物追踪', trace: '全链路追踪' };

const code = new URLSearchParams(window.location.search).get('trace')?.toUpperCase();
const yardQuery = new URLSearchParams(window.location.search).get('yard')?.toLowerCase();
const initialYard = !code && (yardQuery==='all' || TRUCK_UNITS.some(t=>t.id===yardQuery)) ? yardQuery : undefined;
const replayHome: Screen = {
  ...home, truckId: replayTruck, slot: slotCode, rackId: replayRack, bay: bayCode, boxId: shipmentId,
};
const replayStack: Screen[] = [replayHome, { ...replayHome, view: 'trace' }];

function initialScreens(): Screen[] {
  if (code === archive.code) {
    return replayStack;
  }
  if(isWorkId(code)) return [home,{...home,view:'trace',workId:code}];
  const box = BOX_CATALOG.find(item => item.code === code);
  if(initialYard) return [{...home,focus:true,truckId:initialYard==='all'?home.truckId:initialYard}];
  return box ? [home, { ...home, view: 'trace', boxId: box.id }] : [home];
}

export default function App() {
  const [screens, setScreens] = useState<Screen[]>(initialScreens);
  const screen = screens[screens.length - 1];
  const savedScreens = useRef<Screen[]>([home, { ...home, view: 'trace' }]);
  const player = usePlayback(code === archive.code, !!screen.panel);
  const projection = player.active ? project(player.frame) : undefined;
  const hub=useHub(player.active || !!screen.panel,initialYard);
  const data = projection ?? hub.snapshot;
  const metrics = hub.snapshot.dashboard;
  const dashboard = projection?.dashboard ?? metrics;
  const stopped = player.active ? !player.playing || player.blocked : hub.stopped;
  const [operations, setOperations] = useState(() => initialOperations(metrics.nowMs));
  const savedOperations = useRef(operations);
  // The URL represents the visible shipment, including after closing a deep-linked replay.
  const traceCode = player.active ? archive.code : screen.view === 'trace' ? screen.workId ?? screen.boxId.toUpperCase() : null;
  const yardCode = !traceCode && screen.view==='home' && hub.view==='yard' ?
    (hub.selection?.view==='truck'?hub.selection.id.toUpperCase():'all') : null;
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('trace') === traceCode && url.searchParams.get('yard')===yardCode) return;
    if(yardCode) url.searchParams.set('yard',yardCode);
    else url.searchParams.delete('yard');
    if (traceCode) url.searchParams.set('trace', traceCode);
    else url.searchParams.delete('trace');
    window.history.replaceState(window.history.state, '', url);
  }, [traceCode,yardCode]);
  const startReplay = () => {
    savedScreens.current = screens;
    savedOperations.current = operations;
    setScreens(replayStack);
    player.start();
  };
  const exitReplay = () => {
    player.exit();
    setOperations(savedOperations.current);
    setScreens(savedScreens.current);
  };
  const issues = issuesFor(operations).map(issue=>{
    if (player.active) return issue;
    const truck=data.trucks[0], reserved=truck.slots.filter(s=>s.state==='reserved').length;
    if(issue.id==='dock') return {...issue,description:truck.code+' 当前预留 '+reserved+' 位，已装 '+truck.palletCount+' 位。请核对接驳安排。'};
    if(issue.id==='replenish') return {...issue,description:'C 区空托盘待安排下一波补货，当前 TRK-03 执行返空器具卸货与预装货物发运。'};
    if(issue.id==='route') return {...issue,description:'BX-4092 当前位于 '+data.boxes[0].locationLabel+'。请复核 1 号装卸口与目标位 T1-B2。'};
    return issue;
  });
  const active = issues.filter(issue => issue.stage !== 'closed');
  const checked = taskChecks(operations);
  const pending = data.trucks.flatMap(truck => truck.tasks
    .filter(task => !(checked[truck.id + '/' + task.id] ?? task.done))
    .map(() => truck.id));
  const visibleActions = operations.events.filter(event => event.at! <= metrics.nowMs);
  const events = [...visibleActions, ...metrics.events].sort((a, b) => b.at! - a.at!).slice(0, 12);

  const previous = screens[screens.length - 2] ?? home;
  const { panel, focus } = screen;
  const update = (changes: Partial<Screen>) => setScreens(stack => [
    ...stack.slice(0, -1), { ...stack[stack.length - 1], ...changes },
  ]);

  // Leave the originating query, selected row, filters and scene on the previous screen.
  const open = (view: ViewId | 'agv', id?: string, position?: string) => {
    if (player.active && view === 'trace' && id && id !== shipmentId) {
      exitReplay();
      setScreens([home, { ...home, view: 'trace', boxId: id }]);
      return;
    }
    if (player.active && view === 'rack' && id === replayRack) position ??= bayCode;
    if (player.active && view === 'truck' && id === replayTruck) position ??= slotCode;
    const next: Screen = { ...screen, view: view === 'agv' ? screen.view : view, agv: undefined, panel: undefined };
    if (view === 'agv') next.agv = id ?? (player.active ? replayAgv : AGV_UNITS[0].id);
    if (view === 'truck') Object.assign(next, { truckId: id ?? screen.truckId, slot: position, exterior: false });
    if (view === 'rack') Object.assign(next, { rackId: id ?? screen.rackId, bay: position, filter: 'all' });
    if (view === 'box' || view === 'trace') {
      next.workId = view==='trace' && isWorkId(id) ? id : undefined;
      next.boxId = next.workId ? screen.boxId : id ?? screen.boxId;
      if (view === 'trace' || next.boxId !== screen.boxId) next.trace = initialTrace;
    }
    setScreens(stack => [...stack.slice(-15), next]);
  };
  const go = ({ view, id, position }: Destination) => open(view, id, position);
  function locateYard(truckId:string,at?:number) {
    const transfer=hub.snapshot.trucks.find(v=>v.id===truckId)?.yard?.steps.find(step=>step.at===at);
    if(transfer && BOX_CATALOG.some(b=>b.id===transfer.key)) {
      hub.seek(transfer.at);
      hub.setComparing(false);
      hub.setHeat(false);
      hub.setView('yard');
      hub.pick({view:'box',id:transfer.key},true);
    } else hub.followTruck(truckId,at,false,transfer?.key==='rt-03'?'RT-03':undefined);
    setScreens(stack=>[...stack.slice(-15),{...home,focus:true,truckId,boxId:screen.boxId}]);
  }
  function locateWork(id:WorkId,at?:number) {
    hub.followWork(id,at);
    setScreens(stack=>[...stack.slice(-15),{...home,focus:true,boxId:screen.boxId}]);
  }
  const navigate = (view: ViewId) => {
    if (player.active) {
      setScreens(view === 'home' ? [replayHome] : [replayHome, { ...replayHome, view }]);
      return;
    }
    if (view === screen.view && !(view === 'home' && screen.focus)) return;
    if (view === 'trace') {
      let id = screen.boxId;
      const selected = screen.view === 'home' && hub.selection;
      if (selected) {
        const work=taskOf(selected);
        if(work) return open('trace',work);
        if (selected.view === 'box') id = selected.id;
        if (selected.view === 'agv') id = data.units.find(u => u.id === selected.id)?.linkedBoxId ?? id;
        if (selected.view === 'rack') {
          const bays = data.racks.find(r => r.id === selected.id)?.bays;
          id = bays?.find(b => b.bayCode === selected.position)?.boxId ?? bays?.find(b => b.boxId)?.boxId ?? id;
        }
        if (selected.view === 'truck') {
          const slots = data.trucks.find(t => t.id === selected.id)?.slots;
          id = slots?.find(s => s.id === selected.position)?.boxId ?? slots?.find(s => s.boxId)?.boxId ?? id;
        }
      }
      if (screen.view === 'rack') {
        const zone = data.racks.find(r => r.id === screen.rackId);
        id = zone?.bays.find(b => b.bayCode === screen.bay)?.boxId ?? zone?.bays.find(b => b.boxId)?.boxId ?? id;
      }
      if (screen.view === 'truck') {
        const slots = data.trucks.find(t => t.id === screen.truckId)!.slots;
        id = slots.find(slot => slot.id === screen.slot)?.boxId ?? slots.find(slot => slot.state === 'reserved')?.boxId
          ?? slots.find(slot => slot.state === 'priority')?.boxId ?? slots.find(slot => slot.boxId)?.boxId ?? id;
      }
      open('trace', id);
      return;
    }
    if(view==='truck' && screen.view==='home' && hub.selection?.view==='truck') return open('truck',hub.selection.id);
    const base = { ...screen, panel: undefined, agv: undefined, focus: false, view: 'home' as const };
    setScreens(view === 'home' ? [base] : [base, { ...base, view }]);
  };
  const onBack = () => setScreens(stack => stack.length > 1 ? stack.slice(0, -1) : [home]);
  const back = {
    onBack,
    backTitle: '返回' + (previous.panel ? previous.panel.kind === 'search' ? '搜索结果' : '异常中心'
      : previous.agv ? '搬运机器人' : titles[previous.view]),
  };
  const openBox = (id: string) => open('box', id);
  const openTrace = (id: string) => open('trace', id);
  const openAgv = () => open('agv');
  const showSearch = () => update({ panel: { kind: 'search', search: { query: '', group: 'all', index: 0 } } });
  const showIssues = (anchor?: string) => update({ panel: { kind: 'issues', tab: 'active', anchor } });
  const closePanel = () => update({ panel: undefined });
  const inspected: Destination | undefined = screen.agv ? { view:'agv', id:screen.agv }
    : screen.view === 'rack' ? { view:'rack', id:screen.rackId, position:screen.bay }
    : screen.view === 'box' || (!projection && screen.view === 'trace') ? { view:'box', id:screen.boxId }
    : screen.view === 'truck' ? { view:'truck', id:screen.truckId, position:screen.slot } : undefined;
  const locateLive = !projection && inspected ? () => {
    if(inspected.view==='truck') hub.followTruck(inspected.id,undefined,false,inspected.position);
    else hub.pick(inspected,true);
    setScreens(stack => [...stack.slice(-15), { ...home, boxId:screen.boxId,truckId:screen.truckId, focus:true }]);
  } : undefined;
  const model = projection && inspected && sceneSelection(inspected, projection);
  const locateModel = model ? () => {
    player.showModel(model);
    navigate('trace');
  } : undefined;
  const anchored = panel?.kind === 'issues' && issues.find(issue => issue.id === panel.anchor);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat || panel) return;
      if (event.key === 'Escape' && screen.view === 'home' && !screen.agv && !projection && hub.selection) {
        event.preventDefault();
        hub.pick(null);
        hub.orbit.current=null;
        return;
      }
      if (event.key === 'Escape' && screen.view === 'home' && !screen.agv && focus) {
        event.preventDefault();
        update({ focus: false });
        return;
      }
      const typing = event.target instanceof HTMLElement && event.target.closest('input,select,textarea,[contenteditable]');
      if (((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') || (event.key === '/' && !typing)) {
        event.preventDefault();
        showSearch();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [screen,hub.selection,player.active]);

  return (
    <IssueContext.Provider value={{ items: issues, open: showIssues }}>
      <div className="app-shell">
        <TopNav activeView={screen.view} onNavigate={navigate} paused={stopped} replay={player.active}
          onSearch={showSearch} onIssues={() => showIssues()} issueCount={active.length}
          onTogglePause={player.active ? player.toggle : hub.toggle} dateStr={dashboard.dateStr} timeStr={dashboard.timeStr} />
        {player.active && screen.view !== 'trace' && (
          <ReplayBar player={player} onLocate={screen.agv ? undefined : locateModel} onReturn={() => navigate('trace')} onExit={exitReplay} />
        )}
        <main className="main-stage">
          {screen.view === 'home' && (
            <HomeView hub={hub} player={player} paused={stopped} {...metrics} {...projection?.dashboard} projection={projection}
              events={projection?.events ?? events} pendingTasks={pending.length} pendingTruckId={pending[0]}
              focus={focus} onFocus={next => update({ focus: next })} onGo={go}
              origin={focus && (previous.view !== 'home' || previous.agv || previous.panel) ? back : undefined}
              onOpenTruck={id => open('truck', id)}
              onOpenAgv={openAgv} onNavigate={open} />
          )}
          {screen.view === 'truck' && (
            <TruckDetailView {...back} boxes={data.boxes} onYard={projection?undefined:locateYard}
              onSeek={projection?undefined:hub.seek} onLocate={locateLive} onTrace={openTrace} trucks={data.trucks} selectedTruckId={screen.truckId}
              onSelectTruck={truckId => update({ truckId, slot: undefined })}
              selectedSlotId={screen.slot} onSelectSlot={slot => update({ slot })}
              showCutaway={!screen.exterior} onToggleCutaway={() => update({ exterior: !screen.exterior })}
              checkedTasks={checked} onCheck={(id, value) => setOperations(prev => checkTask(prev, id, value, metrics.nowMs))}
              onOpenBox={openBox} />
          )}
          {screen.view === 'rack' && (
            <RackDetailView {...back} onLocate={locateLive} racks={data.racks} selectedRackId={screen.rackId}
              selectedBayCode={screen.bay} filter={screen.filter}
              onSelectRack={rackId => update({ rackId, bay: undefined })}
              onSelectBay={bay => update({ bay })} onFilter={filter => update({ filter, bay: undefined })}
              onOpenBox={openBox} />
          )}
          {screen.view === 'box' && (
            <BoxDetailView {...back} onLocate={locateLive} onTrace={openTrace} boxes={data.boxes} trucks={data.trucks} units={data.units} selectedBoxId={screen.boxId}
              onSelectBox={boxId => update({ boxId, trace: initialTrace })}
              onOpenAgv={id => open('agv', id)}
              onOpenRack={(id, bay) => open('rack', id, bay)}
              onOpenTruck={(id, slot) => open('truck', id, slot)} />
          )}
          {screen.view === 'trace' && projection && (
            <PlaybackView {...back} player={player} snapshot={projection} onExit={exitReplay} onGo={go} onHome={() => navigate('home')} />
          )}
          {screen.view === 'trace' && !projection && screen.workId && (
            <WorkTrace {...back} hub={hub} active={screen.workId} select={workId=>update({workId})}
              locate={locateWork} orders={()=>update({workId:undefined})}/>
          )}
          {screen.view === 'trace' && !projection && !screen.workId && (
            <TraceView {...back} snapshot={hub.snapshot} onLocate={locateLive!} dateStr={dashboard.dateStr} state={screen.trace} boxId={screen.boxId} onGo={go} events={visibleActions}
              onWork={()=>update({workId:taskOf(hub.selection) ?? 'PL-03'})}
              onUpdate={(trace, boxId) => update({ trace, boxId: boxId ?? screen.boxId })}
              onStart={startReplay} />
          )}
        </main>
        {screen.agv && !panel && (
          <AgvDrawer onLocate={locateModel ?? locateLive} replayControls={player.active && <Controls player={player} mini />}
            onTrace={openTrace} units={data.units} selectedId={screen.agv} onSelect={agv => update({ agv })}
            liveBattery={metrics.agvBattery} onClose={onBack} onOpenBox={openBox} onSearch={showSearch} />
        )}
        {panel?.kind === 'search' && (
          <GlobalSearch projection={data} state={panel.search} onChange={search => update({ panel: { kind: 'search', search } })}
            onGo={target => target.view==='work' ? locateWork(target.id)
              : !projection && screen.view === 'trace' && target.view === 'box' ? openTrace(target.id) : go(target)}
            onClose={closePanel} />
        )}
        {panel?.kind === 'issues' && (
          <IssueCenter items={issues} now={metrics.nowMs} anchor={panel.anchor}
            tab={anchored ? (anchored.stage === 'closed' ? 'closed' : 'active') : panel.tab}
            onSelect={(tab, anchor) => update({ panel: { kind: 'issues', tab, anchor } })}
            onStage={(id, stage) => setOperations(prev => setIssue(prev, id, stage, metrics.nowMs))}
            onGo={go} onClose={closePanel} />
        )}
      </div>
    </IssueContext.Provider>
  );
}
