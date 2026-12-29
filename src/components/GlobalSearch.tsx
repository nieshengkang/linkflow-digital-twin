import type { Projection } from '../replay/projection';
import type { Snapshot } from '../hub/snapshot';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { ArrowUpRight, Boxes, Bot, Grid2X2, Package, Search, SearchX, Truck, X } from 'lucide-react';
import { groups, search, type Group, type SearchState, type SearchItem } from '../data/search';
import { Modal } from './Modal';

interface Props {
  projection?: Projection | Snapshot;
  state: SearchState;
  onChange: (next: SearchState) => void;
  onGo: (target: SearchItem['target']) => void;
  onClose: () => void;
}

const icons = { box: Package, truck: Truck, rack: Boxes, slot: Grid2X2, agv: Bot, work:ArrowUpRight };

export function GlobalSearch({ projection, state, onChange, onGo, onClose }: Props) {
  const { query, group, index } = state;
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => search(query, group, projection), [query, group, projection]);
  const list = useRef<HTMLDivElement>(null);
  const recommended = !query.trim() && group === 'all';
  const change = (patch: Partial<SearchState>) => onChange({ ...state, ...patch });
  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  useLayoutEffect(() => {
    list.current?.children[index]?.scrollIntoView({ block: 'nearest' });
  }, [index, results]);

  return (
    <Modal label="全局搜索" className="ops-modal search-modal" onClose={onClose}>
      <div className="search-line">
        <Search size={22} color="#2563eb" />
        <input type="text" ref={input} value={query} autoComplete="off" spellCheck={false}
          role="combobox" aria-label="全局搜索" aria-expanded="true" aria-autocomplete="list" aria-controls="search-results"
          aria-activedescendant={results[index] ? 'result-' + index : undefined}
          placeholder="搜索箱号、订单、车牌、库位、SKU 或设备编号"
          onChange={event => change({ query: event.target.value, index: 0 })}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing || !results.length) return;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              const step = event.key === 'ArrowDown' ? 1 : -1;
              change({ index: (index + results.length + step) % results.length });
            }
            if (event.key === 'Enter' && results[index]) {
              event.preventDefault();
              onGo(results[index].target);
            }
          }} />
        {query && <button type="button" className="search-clear" aria-label="清空关键词"
          onClick={() => { change({ query: '', index: 0 }); input.current?.focus(); }}><X size={16} /></button>}
        <button type="button" className="key-close" onClick={onClose} aria-label="关闭搜索">Esc</button>
      </div>
      <div className="search-groups">
        {(Object.keys(groups) as Group[]).filter(key=>key!=='work'||(projection && 'work' in projection)).map(key => (
          <button key={key} type="button" className={'filter-chip' + (key === group ? ' active' : '')}
            aria-pressed={key === group}
            onClick={() => { change({ group: key, index: 0 }); input.current?.focus(); }}>
            {groups[key]}
          </button>
        ))}
      </div>
      <div className="search-summary" aria-live="polite">{recommended ? '常用对象' : '找到 ' + results.length + ' 条结果'}</div>
      <div className="search-list" id="search-results" ref={list} role="listbox" aria-label="搜索结果">
        {results.map((result, i) => {
          const Icon = icons[result.group];
          return (
            <button type="button" role="option" tabIndex={-1} key={result.group + result.title}
              aria-selected={i === index} className="search-result" id={'result-' + i}
              onMouseDown={e => e.preventDefault()}
              onClick={() => { change({ index: i }); onGo(result.target); }}>
              <span className={'object-icon type-' + result.group}><Icon size={18} /></span>
              <span className="result-main"><strong>{result.title}</strong><small>{result.subtitle}</small></span>
              <span className="result-path">{result.location}</span>
              <ArrowUpRight className="result-arrow" size={15} />
            </button>
          );
        })}
      </div>
      {!results.length && <div className="ops-empty">
        <SearchX size={30} /><strong>没有匹配的对象</strong>
        <p>试试箱号 BX-3175 或车牌沪A·83921，也可以切换到其他分类。</p>
        <button className="btn-ghost" onClick={() => { change({ query: '', group: 'all', index: 0 }); input.current?.focus(); }}>重置搜索</button>
      </div>}
      <div className="search-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> 选择</span><span><kbd>Enter</kbd> 定位</span>
        <span>支持部分编号和组合关键词</span></div>
    </Modal>
  );
}
