import assert from 'node:assert/strict';
import test from 'node:test';
import { checkTask, initialOperations, issuesFor, operationsAt, setIssue, taskChecks } from '../src/data/operations.ts';

const start = new Date(2026, 11, 22, 15, 14).getTime();
const at = seconds => start + seconds * 1000;
const linked = 'trk-01/tk3';
const dock = state => issuesFor(state).find(issue => issue.id === 'dock');

test('回拖到异常处理前，勾选、异常阶段和操作动态同时恢复', () => {
  let state = setIssue(initialOperations(start), 'dock', 'working', at(10));
  state = checkTask(state, linked, true, at(20));
  state = checkTask(state, linked, false, at(30));

  for (const [time, stage, checked, count] of [
    [30, 'pending', false, 3], [20, 'closed', true, 2], [19.999, 'working', false, 1],
    [10, 'working', false, 1], [9, 'pending', false, 0], [25, 'closed', true, 2],
  ]) {
    const view = operationsAt(state, at(time));
    assert.equal(dock(view).stage, stage);
    assert.equal(taskChecks(view)[linked], checked);
    assert.equal(view.events.length, count);
    assert.ok(view.events.every(event => event.issueId === 'dock' && event.at <= at(time)));
    assert.equal(view.started, start);
  }
  assert.equal(dock(operationsAt(state, at(25))).updated, at(20));
  assert.equal(operationsAt(state, at(9)).updates.dock, undefined);
});

test('在过去追加操作按当时状态判重，之后的决定仍按业务时间生效', () => {
  const future = setIssue(initialOperations(start), 'dock', 'closed', at(60));
  const before = structuredClone(future);
  assert.equal(setIssue(future, 'dock', 'pending', at(10)), future);
  let state = checkTask(future, linked, true, at(15));
  assert.equal(checkTask(state, linked, true, at(20)), state);
  state = setIssue(state, 'dock', 'working', at(30));
  const middle = operationsAt(state, at(45));
  assert.equal(dock(middle).stage, 'working');
  assert.equal(taskChecks(middle)[linked], false);
  assert.equal(dock(operationsAt(middle, at(60))).stage, 'closed');
  assert.equal(dock(operationsAt(state, at(15))).updated, at(15));
  assert.deepEqual(operationsAt(state, at(60)).events.map(e => e.id),
    ['operation-0', 'operation-2', 'operation-1']);
  assert.deepEqual(future, before);
});

test('独立车辆任务保留原始完成值，回拖后可以重新勾选或撤销', () => {
  const finished = 'trk-01/tk1', pending = 'trk-01/tk4';
  let state = checkTask(initialOperations(start), finished, false, at(40));
  state = checkTask(state, pending, true, at(50));
  assert.equal(checkTask(state, finished, true, at(10)), state);
  assert.equal(checkTask(state, pending, false, at(10)), state);
  state = checkTask(state, finished, false, at(10));
  state = checkTask(state, pending, true, at(10));
  state = checkTask(state, finished, true, at(20));
  state = checkTask(state, pending, false, at(20));
  const read = seconds => {
    const checks = taskChecks(operationsAt(state, at(seconds)));
    return [checks[finished], checks[pending], checks[linked]];
  };
  assert.deepEqual(read(5), [undefined, undefined, false]);
  assert.deepEqual(read(10), [false, true, false]);
  assert.deepEqual(read(25), [true, false, false]);
  assert.deepEqual(read(50), [false, true, false]);
  assert.equal(operationsAt(state, at(10)).events[0].targetId, 'trk-01');
});

test('同秒操作按新增序号倒序展示，超过 12 条后仍可还原早期历史', () => {
  let state = setIssue(initialOperations(start), 'waybill', 'closed', at(1));
  for (let i = 0; i < 16; i++) state = checkTask(state, linked, i % 2 === 0, at(20));
  assert.equal(state.events.length, 12);
  const view = operationsAt(state, at(20));
  assert.deepEqual(view.events.map(e => e.id),
    Array.from({ length: 17 }, (_, index) => 'operation-' + (16 - index)));
  assert.equal(taskChecks(view)[linked], false);
  const rewound = operationsAt(state, at(5));
  assert.deepEqual(rewound.events.map(e => e.id), ['operation-0']);
  assert.equal(taskChecks(rewound)['trk-02/tk3'], true);
  const edited = setIssue(rewound, 'route', 'working', at(5));
  const replayed = operationsAt(edited, at(20));
  assert.equal(replayed.events[0].id, 'operation-16');
  assert.equal(replayed.events.at(-2).id, 'operation-17');
  assert.equal(replayed.updates.route.stage, 'working');
  assert.equal(operationsAt(view, at(5)).updates.route, undefined);
});
