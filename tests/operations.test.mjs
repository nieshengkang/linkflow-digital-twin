import assert from 'node:assert/strict';
import test from 'node:test';
import { AGV_UNITS, BOX_CATALOG, RACK_ZONES, TRUCK_UNITS } from '../src/data/mockData.ts';
import { ISSUE_DEFINITIONS, checkTask, initialOperations, issuesFor, setIssue, taskChecks } from '../src/data/operations.ts';
import { search } from '../src/data/search.ts';

const now = new Date('2026-12-21T15:00:00+08:00').getTime();

test('箱号、订单、车牌、机器人和所有位置都能直接定位', () => {
  const first = query => search(query)[0]?.target;
  for (const box of BOX_CATALOG) {
    const target = { view: 'box', id: box.id };
    assert.deepEqual(first(box.code), target);
    assert.deepEqual(first(box.orderNo), target);
  }
  for (const truck of TRUCK_UNITS) {
    for (const q of [truck.code, truck.plate]) assert.deepEqual(first(q), { view: 'truck', id: truck.id });
    for (const slot of truck.slots) {
      assert.deepEqual(first(slot.label), { view: 'truck', id: truck.id, position: slot.label });
    }
  }
  for (const rack of RACK_ZONES) {
    assert.deepEqual(first(rack.code), { view: 'rack', id: rack.id });
    for (const bay of rack.bays) {
      assert.deepEqual(first(bay.bayCode), { view: 'rack', id: rack.id, position: bay.bayCode });
    }
  }
  for (const agv of AGV_UNITS) assert.deepEqual(first(agv.code), { view: 'agv', id: agv.id });
});

test('搜索允许省略符号、组合关键词和分类过滤', () => {
  for (const query of ['ＢＸ３１７５', 'bx 3175', 'sku mtr 5520', 'SO-20261221-0317', 'BX3175 伺服']) {
    assert.equal(search(query)[0].target.id, 'bx-3175', query);
  }
  assert.equal(search('沪a83921')[0].target.id, 'trk-01');
  assert.equal(search('bx3175', 'slot')[0].target.position, 'T1-C4');
  assert.equal(search('bx3175', 'rack')[0].target.position, 'B-2-03');
  assert.equal(search('bx3175', 'agv').length, 0);
  assert.equal(search('---').length, 0);
  assert.equal(search('xxxx0000').length, 0);
});

test('异常先按级别再按等待时间排序，关联位置和任务必须存在', () => {
  const items = issuesFor(initialOperations(now));
  assert.deepEqual(items.map(item => item.id), ['dock', 'route', 'waybill', 'replenish']);
  for (const issue of items) {
    if (issue.task) {
      const [id, task] = issue.task.split('/');
      assert.ok(TRUCK_UNITS.find(t => t.id === id)?.tasks.some(t => t.id === task && !t.done));
    }
    for (const target of issue.targets) {
      const { view, id, position } = target;
      if (view === 'agv') assert.ok(AGV_UNITS.some(a => a.id === id));
      if (view === 'box') assert.ok(BOX_CATALOG.some(b => b.id === id));
      if (view === 'truck') assert.ok(TRUCK_UNITS.some(t => t.id === id && (!position || t.slots.some(s => s.id === position))));
      if (view === 'rack') assert.ok(RACK_ZONES.some(r => r.id === id && r.bays.some(b => b.bayCode === position)));
    }
  }
});

test('处理、撤销与勾选共用任务进度，关联车辆互不影响', () => {
  let state = initialOperations(now);
  const active = () => issuesFor(state).filter(item => item.stage !== 'closed').length;
  for (const issue of ISSUE_DEFINITIONS) {
    state = setIssue(state, issue.id, 'working', now);
    assert.equal(active(), 4);
    assert.equal(Object.values(taskChecks(state)).filter(Boolean).length, 0);
    state = setIssue(state, issue.id, 'closed', now + 30000);
    assert.equal(state.events[0].issueId, issue.id);
    assert.equal(active(), 3);
    assert.equal(setIssue(state, issue.id, 'closed', now + 30000), state);
    if (issue.task) {
      assert.equal(taskChecks(state)[issue.task], true);
      assert.equal(Object.values(taskChecks(state)).filter(Boolean).length, 1);
      state = checkTask(state, issue.task, false, now + 31000);
      assert.equal(active(), 4);
      state = checkTask(state, issue.task, true, now + 32000);
      assert.equal(active(), 3);
    }
    state = setIssue(state, issue.id, 'pending', now + 33000);
    assert.equal(active(), 4);
  }
  state = checkTask(state, 'trk-01/tk4', true, now + 34000);
  assert.equal(active(), 4);
  assert.equal(taskChecks(state)['trk-01/tk4'], true);
  assert.equal(state.events[0].targetId, 'trk-01');
  assert.ok(state.events.length <= 12);
});
