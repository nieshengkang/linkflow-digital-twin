import { Bell, Search, Pause, Play, Boxes, Route, LayoutGrid, Truck, Package } from 'lucide-react';
import { ViewId } from '../types';

interface TopNavProps {
  onSearch: () => void;
  onIssues: () => void;
  issueCount: number;
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
  paused: boolean;
  replay: boolean;
  onTogglePause: () => void;
  dateStr: string;
  timeStr: string;
}

const NAV_ITEMS: Array<{ id: ViewId; label: string; icon: typeof LayoutGrid }> = [
  { id: 'home', label: '运营总览', icon: LayoutGrid },
  { id: 'truck', label: '运输车辆', icon: Truck },
  { id: 'rack', label: '仓储货架', icon: Boxes },
  { id: 'box', label: '货物追踪', icon: Package },
  { id: 'trace', label: '全链路追踪', icon: Route },
];

export function TopNav({
  activeView, onSearch, onIssues, issueCount,
  onNavigate,
  paused, replay,
  onTogglePause,
  dateStr,
  timeStr,
}: TopNavProps) {
  return (
    <header className="top-nav">
      <button
        type="button"
        className="brand-group"
        onClick={() => onNavigate('home')}
        title="返回运营总览"
      >
        <div className="brand-logo" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <rect x="4" y="5" width="4" height="14" rx="2" fill="currentColor" />
            <rect x="10" y="9" width="4" height="10" rx="2" fill="currentColor" opacity="0.88" />
            <rect x="16" y="4" width="4" height="15" rx="2" fill="currentColor" opacity="0.72" />
          </svg>
        </div>
        <div className="brand-text" style={{ textAlign: 'left' }}>
          <span className="brand-name">LINKFLOW</span>
          <span className="brand-sub">智慧物流中心</span>
        </div>
      </button>

      <nav className="nav-tabs" aria-label="主导航">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`nav-tab ${activeView === id ? 'active' : ''}`}
            aria-current={activeView === id ? 'page' : undefined}
            onClick={() => onNavigate(id)}
          >
            <Icon size={14} strokeWidth={2.2} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <div className="nav-right">
        <button type="button" className="nav-search" aria-label="全局搜索" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K /"
          onClick={onSearch} title="全局搜索 (Ctrl + K)">
          <Search size={15} /><span>全局搜索</span><kbd>Ctrl K</kbd>
        </button>
        {!replay && <button type="button" aria-haspopup="dialog" className={'nav-issues' + (issueCount ? ' has-issues' : '')}
          aria-label={'异常中心，' + issueCount + ' 项待跟进'} onClick={onIssues}>
          <Bell size={15} /><span>异常</span><b>{issueCount}</b>
        </button>}
        <span className="demo-pill" title="时间与数据按模拟作业进度同步">
          <span className={`demo-dot ${paused ? 'paused' : ''}`} />
          <span className="demo-prefix">DEMO · </span>{replay ? '历史回放' : '全仓仿真'}
        </span>
        <span className="clock-text tabular">
          {dateStr} {timeStr}
        </span>
        <button
          type="button"
          className={`icon-btn ${paused ? 'paused' : ''}`}
          onClick={onTogglePause}
          title={replay ? (paused ? '恢复回放' : '暂停回放') : paused ? '恢复全仓仿真' : '暂停全仓仿真'}
          aria-label={paused ? '恢复播放' : '暂停'}
        >
          {paused ? <Play size={14} fill="currentColor" /> : <Pause size={14} fill="currentColor" />}
        </button>
      </div>
    </header>
  );
}
