import { useEffect, useRef, useState } from 'react';
import { AGV_UNITS, BOX_CATALOG, RACK_ZONES, TRUCK_UNITS } from './data/mockData';
import { checkTask, initialOperations, issuesFor, setIssue, taskChecks, type Destination, type IssueTab } from './data/operations';
import type { SearchState } from './data/search';
import { useSimulatedMetrics } from './hooks/useSimulatedMetrics';
import type { RackFilter, ViewId } from './types';
import { archive, initialTrace, type TraceState } from './data/journey';
import { Controls, PlaybackView, ReplayBar } from './replay/PlaybackView';
import { sceneSelection } from './replay/inspection';
import { usePlayback } from './replay/usePlayback';
import { bayCode, liveData, project, replayAgv, replayRack, replayTruck, shipmentId, slotCode } from './replay/projection';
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
  agv?: string;
  panel?: Panel;
  focus?: 'overview' | Destination['view'];
}

const home: Screen = {
  view: 'home', trace: initialTrace, truckId: TRUCK_UNITS[0].id, exterior: false,
  rackId: RACK_ZONES[0].id, filter: 'all', boxId: BOX_CATALOG[0].id,
};
const titles = { home: '总览', truck: '运输车辆', rack: '仓储货架', box: '货物追踪', trace: '全链路追踪' };

const code = new URLSearchParams(window.location.search).get('trace')?.toUpperCase();
const replayHome: Screen = {
  ...home, truckId: replayTruck, slot: slotCode, rackId: replayRack, bay: bayCode, boxId: shipmentId,
};
const replayStack: Screen[] = [replayHome, { ...replayHome, view: 'trace' }];

function initialScreens(): Screen[] {
  if (code === archive.code) {
    return replayStack;
  }
  const box = BOX_CATALOG.find(item => item.code === code);
  return box ? [home, { ...home, view: 'trace', boxId: box.id }] : [home];
}

export default function App() {
  const [screens, setScreens] = useState<Screen[]>(initialScreens);
  const [paused, setPaused] = useState(false);
  const playhead = useRef(0);
  const screen = screens[screens.length - 1];
  const savedScreens = useRef<Screen[]>([home, { ...home, view: 'trace' }]);
  const player = usePlayback(code === archive.code, !!screen.panel);
  const projection = player.active ? project(player.frame) : undefined;
  const data = projection ?? liveData;
  const metrics = useSimulatedMetrics(paused || player.active);
  const dashboard = projection?.dashboard ?? metrics;
  const stopped = player.active ? !player.playing || player.blocked : paused;
  const [operations, setOperations] = useState(() => initialOperations(metrics.nowMs));
  const savedOperations = useRef(operations);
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
  const issues = issuesFor(operations);
  const active = issues.filter(issue => issue.stage !== 'closed');
  const checked = taskChecks(operations);
  const pending = data.trucks.flatMap(truck => truck.tasks
    .filter(task => !(checked[truck.id + '/' + task.id] ?? task.done))
    .map(() => truck.id));
  const events = [...operations.events, ...metrics.events].sort((a, b) => b.at! - a.at!).slice(0, 12);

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
      next.boxId = id ?? screen.boxId;
      if (view === 'trace' || next.boxId !== screen.boxId) next.trace = initialTrace;
    }
    setScreens(stack => [...stack.slice(-15), next]);
  };
  const go = ({ view, id, position }: Destination) => open(view, id, position);
  const navigate = (view: ViewId) => {
    if (player.active) {
      setScreens(view === 'home' ? [replayHome] : [replayHome, { ...replayHome, view }]);
      return;
    }
    if (view === screen.view) return;
    if (view === 'trace') {
      let id = screen.boxId;
      if (screen.view === 'rack') {
        const zone = RACK_ZONES.find(r => r.id === screen.rackId);
        id = zone?.bays.find(b => b.bayCode === screen.bay)?.boxId ?? zone?.bays.find(b => b.boxId)?.boxId ?? id;
      }
      if (screen.view === 'truck') {
        const slots = TRUCK_UNITS.find(t => t.id === screen.truckId)!.slots;
        id = slots.find(slot => slot.id === screen.slot)?.boxId ?? slots.find(slot => slot.state === 'reserved')?.boxId
          ?? slots.find(slot => slot.state === 'priority')?.boxId ?? slots.find(slot => slot.boxId)?.boxId ?? id;
      }
      open('trace', id);
      return;
    }
    const base = { ...screen, panel: undefined, agv: undefined, view: 'home' as const };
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
    : screen.view === 'box' ? { view:'box', id:screen.boxId }
    : screen.view === 'truck' ? { view:'truck', id:screen.truckId } : undefined;
  const model = projection && inspected && sceneSelection(inspected, projection);
  const locateModel = model ? () => {
    player.showModel(model);
    navigate('trace');
  } : undefined;
  const anchored = panel?.kind === 'issues' && issues.find(issue => issue.id === panel.anchor);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat || panel) return;
      if (event.key === 'Escape' && screen.view === 'home' && !screen.agv && focus) {
        event.preventDefault();
        update({ focus: focus === 'overview' ? undefined : 'overview' });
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
  }, [screen]);

  return (
    <IssueContext.Provider value={{ items: issues, open: showIssues }}>
      <div className="app-shell">
        <TopNav activeView={screen.view} onNavigate={navigate} paused={stopped} replay={player.active}
          onSearch={showSearch} onIssues={() => showIssues()} issueCount={active.length}
          onTogglePause={player.active ? player.toggle : () => setPaused(v => !v)} dateStr={dashboard.dateStr} timeStr={dashboard.timeStr} />
        {player.active && screen.view !== 'trace' && (
          <ReplayBar player={player} onLocate={screen.agv ? undefined : locateModel} onReturn={() => navigate('trace')} onExit={exitReplay} />
        )}
        <main className="main-stage">
          {screen.view === 'home' && (
            <HomeView playhead={playhead} paused={stopped} {...metrics} {...projection?.dashboard} projection={projection}
              events={projection?.events ?? events} pendingTasks={pending.length} pendingTruckId={pending[0]}
              focus={focus} onFocus={next => update({ focus: next })} onGo={go}
              onOpenRack={id => open('rack', id)} onOpenTruck={id => open('truck', id)}
              onOpenBox={id => open('box', id)} onOpenAgv={openAgv} onNavigate={open} />
          )}
          {screen.view === 'truck' && (
            <TruckDetailView {...back} onTrace={openTrace} trucks={data.trucks} selectedTruckId={screen.truckId}
              onSelectTruck={truckId => update({ truckId, slot: undefined })}
              selectedSlotId={screen.slot} onSelectSlot={slot => update({ slot })}
              showCutaway={!screen.exterior} onToggleCutaway={() => update({ exterior: !screen.exterior })}
              checkedTasks={checked} onCheck={(id, value) => setOperations(prev => checkTask(prev, id, value, metrics.nowMs))}
              onOpenBox={openBox} />
          )}
          {screen.view === 'rack' && (
            <RackDetailView {...back} racks={data.racks} selectedRackId={screen.rackId}
              selectedBayCode={screen.bay} filter={screen.filter}
              onSelectRack={rackId => update({ rackId, bay: undefined })}
              onSelectBay={bay => update({ bay })} onFilter={filter => update({ filter, bay: undefined })}
              onOpenBox={openBox} />
          )}
          {screen.view === 'box' && (
            <BoxDetailView {...back} onTrace={openTrace} boxes={data.boxes} units={data.units} selectedBoxId={screen.boxId}
              onSelectBox={boxId => update({ boxId, trace: initialTrace })}
              onOpenAgv={id => open('agv', id)}
              onOpenRack={(id, bay) => open('rack', id, bay)}
              onOpenTruck={(id, slot) => open('truck', id, slot)} />
          )}
          {screen.view === 'trace' && projection && (
            <PlaybackView {...back} player={player} snapshot={projection} onExit={exitReplay} onGo={go} onHome={() => navigate('home')} />
          )}
          {screen.view === 'trace' && !projection && (
            <TraceView {...back} state={screen.trace} boxId={screen.boxId} onGo={go} events={operations.events}
              onUpdate={(trace, boxId) => update({ trace, boxId: boxId ?? screen.boxId })}
              onStart={startReplay} />
          )}
        </main>
        {screen.agv && !panel && (
          <AgvDrawer onLocate={locateModel} replayControls={player.active && <Controls player={player} mini />}
            onTrace={openTrace} units={data.units} selectedId={screen.agv} onSelect={agv => update({ agv })}
            liveBattery={metrics.agvBattery} onClose={onBack} onOpenBox={openBox} onSearch={showSearch} />
        )}
        {panel?.kind === 'search' && (
          <GlobalSearch projection={projection} state={panel.search} onChange={search => update({ panel: { kind: 'search', search } })}
            onGo={target => !projection && screen.view === 'trace' && target.view === 'box' ? openTrace(target.id) : go(target)}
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
