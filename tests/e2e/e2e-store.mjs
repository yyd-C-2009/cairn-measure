// Cairn Measure 0.1 · 页面存储 e2e(tests/e2e/e2e-store.mjs)
// ---------------------------------------------------------
// 用 Node 内存 localStorage 替身,直接 import web/js/store.mjs(ES Module),
// 覆盖 CONTRACT §6 全部 API:createTask / loadTask / commitRevision(含冲突)/
// revisions(20 条窗口)/restoreRevision / 草稿独立 / renameTask / duplicateTask /
// exportTask / importCmeasure(含损坏 JSON、.cmeasure 样例校验、可选 runner)。
//
// 运行:node tests/e2e/e2e-store.mjs

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");

/* ---------------- localStorage 内存替身(Storage 接口) ---------------- */

class MemoryStorage {
  constructor() {
    this._m = new Map();
  }
  get length() {
    return this._m.size;
  }
  key(i) {
    const ks = Array.from(this._m.keys());
    return i >= 0 && i < ks.length ? ks[i] : null;
  }
  getItem(k) {
    k = String(k);
    return this._m.has(k) ? this._m.get(k) : null;
  }
  setItem(k, v) {
    this._m.set(String(k), String(v));
  }
  removeItem(k) {
    this._m.delete(String(k));
  }
  clear() {
    this._m.clear();
  }
}

globalThis.localStorage = new MemoryStorage();

const storeMod = await import("../../web/js/store.mjs");
const store = storeMod.store;

const sampleText = fs.readFileSync(path.join(root, "examples", "ball-density.cmeasure"), "utf8");
const sampleObj = JSON.parse(sampleText);

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log("  PASS " + name);
  } catch (e) {
    failed += 1;
    console.error("  FAIL " + name);
    console.error("    " + String((e && e.stack) || e).split("\n").join("\n    "));
  }
}

function allKeys() {
  const out = [];
  for (let i = 0; i < localStorage.length; i++) out.push(localStorage.key(i));
  return out;
}

/* --------------------------- 0. 初始状态 --------------------------- */

test("初始 listTasks() 为空数组", () => {
  assert.deepEqual(store.listTasks(), []);
});

/* --------------------------- 1. createTask --------------------------- */

let taskId = null;
const TASK_DOC = {
  title: "我的任务",
  cells: [
    { id: "a", source: "x = 2" },
    { id: "b", source: "x^3", display: { unit: "" } },
  ],
  settings: { uncertaintyDigits: 2, notation: "auto" },
  view: { cell: "b", cursor: 1, scroll: 0 },
};

test("createTask: 返回 id、修订 1、内容原样保存、索引最近优先", () => {
  taskId = store.createTask(TASK_DOC);
  assert.equal(typeof taskId, "string");
  assert.ok(taskId.length > 0);
  const lt = store.loadTask(taskId);
  assert.ok(lt, "loadTask 应返回记录");
  assert.equal(lt.revision, 1);
  assert.equal(lt.doc.title, "我的任务");
  assert.deepEqual(lt.doc.cells, TASK_DOC.cells);
  assert.deepEqual(lt.doc.settings, TASK_DOC.settings);
  assert.deepEqual(lt.doc.view, TASK_DOC.view);
  const list = store.listTasks();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, taskId);
  assert.equal(list[0].title, "我的任务");
  assert.equal(list[0].revision, 1);
  assert.equal(typeof list[0].savedAt, "number");
  // 所有 localStorage 键都在 cm: 前缀下
  assert.ok(allKeys().length > 0);
  for (const k of allKeys()) assert.ok(k.startsWith("cm:"), "键前缀应为 cm: → " + k);
  // 修订 1 已入快照
  const rv = store.revisions(taskId);
  assert.equal(rv.length, 1);
  assert.equal(rv[0].revision, 1);
  assert.equal(typeof rv[0].savedAt, "number");
});

test("createTask: 缺省 title 为未命名任务;不传 settings/view 也可用", () => {
  const id = store.createTask({ cells: [{ id: "x", source: "1 + 1" }] });
  const lt = store.loadTask(id);
  assert.equal(lt.revision, 1);
  assert.equal(lt.doc.title, "未命名任务");
  assert.deepEqual(lt.doc.settings, {});
  assert.equal(lt.doc.view, undefined);
  assert.deepEqual(lt.doc.cells, [{ id: "x", source: "1 + 1" }]);
  // 清理:不删也行,但为了后续统计直观,这里不作清理(store 无 deleteTask API)
});

test("loadTask: 不存在的 id 返回 null", () => {
  assert.equal(store.loadTask("no-such-id"), null);
});

/* ------------------------ 2. commitRevision ------------------------ */

let rev2 = null;

test("commitRevision: baseRevision 正确 → 新修订 2,修订列表最新在前", () => {
  const doc2 = {
    cells: [{ id: "a", source: "x = 3" }],
    settings: { uncertaintyDigits: 3, notation: "scientific" },
    view: { cell: "a", cursor: 3, scroll: 120 },
  };
  rev2 = store.commitRevision(taskId, 1, doc2);
  assert.equal(rev2.ok, true);
  assert.equal(rev2.revision, 2);
  const lt = store.loadTask(taskId);
  assert.equal(lt.revision, 2);
  assert.deepEqual(lt.doc.cells, doc2.cells);
  assert.deepEqual(lt.doc.settings, doc2.settings);
  assert.deepEqual(lt.doc.view, doc2.view);
  const rv = store.revisions(taskId);
  assert.equal(rv.length, 2);
  assert.equal(rv[0].revision, 2);
  assert.equal(rv[1].revision, 1);
  assert.equal(store.listTasks().find((t) => t.id === taskId).revision, 2);
});

/* ------------------------ 3. 并发冲突 + 副本 ------------------------ */

let conflictCopyId = null;

test("冲突: 旧 baseRevision → {ok:false,conflict:true,serverRevision,serverDoc},并保留副本", () => {
  const before = store.loadTask(taskId);
  const beforeRevCount = store.revisions(taskId).length;
  const beforeListLen = store.listTasks().length;
  const res = store.commitRevision(taskId, 1, {
    cells: [{ id: "c", source: "冲突内容" }],
    settings: {},
  });
  assert.equal(res.ok, false);
  assert.equal(res.conflict, true);
  assert.equal(res.serverRevision, 2);
  assert.deepEqual(res.serverDoc, before.doc);
  assert.equal(typeof res.copyId, "string");
  assert.notEqual(res.copyId, taskId);
  // 副本是新任务,内容为本次提交,修订 1
  assert.equal(store.listTasks().length, beforeListLen + 1);
  assert.ok(store.listTasks().some((t) => t.id === res.copyId));
  const cp = store.loadTask(res.copyId);
  assert.equal(cp.revision, 1);
  assert.deepEqual(cp.doc.cells, [{ id: "c", source: "冲突内容" }]);
  assert.ok(cp.doc.title.includes("冲突副本"));
  // 服务端最新修订与修订历史完全没被冲突写入破坏
  assert.deepEqual(store.loadTask(taskId), before);
  assert.equal(store.loadTask(taskId).revision, 2);
  assert.equal(store.revisions(taskId).length, beforeRevCount);
  conflictCopyId = res.copyId;
});

/* ----------------------- 4. 草稿独立于修订 ----------------------- */

test("草稿独立: saveDraft/loadDraft 不覆盖最近成功修订;提交后草稿仍在", () => {
  const before = store.loadTask(taskId);
  assert.equal(store.loadDraft(taskId), null);
  store.saveDraft(taskId, {
    cells: [{ id: "d", source: "草稿内容" }],
    view: { cell: "d", cursor: 2, scroll: 42 },
    savedAt: 1234567890,
  });
  const d = store.loadDraft(taskId);
  assert.deepEqual(d.cells, [{ id: "d", source: "草稿内容" }]);
  assert.deepEqual(d.view, { cell: "d", cursor: 2, scroll: 42 });
  assert.equal(d.savedAt, 1234567890);
  // 草稿不动任务记录与成功修订
  assert.deepEqual(store.loadTask(taskId), before);
  assert.equal(store.loadTask(taskId).revision, 2);
  // 「恢复草稿后可继续编辑」:用最新 revision 正常提交成功
  const r3 = store.commitRevision(taskId, 2, {
    cells: [{ id: "a", source: "x = 4" }],
    settings: {},
  });
  assert.equal(r3.ok, true);
  assert.equal(r3.revision, 3);
  // 提交新修订后,草稿记录仍旧独立存在,不覆盖新修订、也不被新修订覆盖
  assert.deepEqual(store.loadDraft(taskId).cells, [{ id: "d", source: "草稿内容" }]);
  assert.equal(store.loadTask(taskId).doc.cells[0].source, "x = 4");
  // 「放弃草稿」:清除草稿不影响成功修订
  store.clearDraft(taskId);
  assert.equal(store.loadDraft(taskId), null);
  assert.equal(store.loadTask(taskId).revision, 3);
});

/* ------------------------ 5. 20 条修订窗口 ------------------------ */

let windowTaskId = null;

test("20 条修订窗口: 超过 20 条后淘汰最旧;restoreRevision 产生新修订", () => {
  windowTaskId = store.createTask({ cells: [{ id: "a", source: "x = 0" }] });
  assert.equal(store.loadTask(windowTaskId).revision, 1);
  for (let i = 1; i <= 24; i++) {
    const r = store.commitRevision(windowTaskId, i, {
      cells: [{ id: "a", source: "x = " + i }],
    });
    assert.equal(r.ok, true, "提交 " + i + " 应成功");
    assert.equal(r.revision, i + 1);
  }
  const rv = store.revisions(windowTaskId);
  assert.equal(rv.length, 20);
  assert.equal(rv[0].revision, 25);
  assert.equal(rv[19].revision, 6);
  // 已滑出窗口的旧修订无法恢复
  const gone = store.restoreRevision(windowTaskId, 5);
  assert.equal(gone.ok, false);
  assert.equal(store.loadTask(windowTaskId).revision, 25);
  // 窗口内最早一条仍可恢复 → 产生新修订 26,内容来自修订 6(当时 source="x = 5")
  const restored = store.restoreRevision(windowTaskId, 6);
  assert.equal(restored.ok, true);
  assert.equal(restored.revision, 26);
  const lt = store.loadTask(windowTaskId);
  assert.equal(lt.revision, 26);
  assert.equal(lt.doc.cells[0].source, "x = 5");
  const rv2 = store.revisions(windowTaskId);
  assert.equal(rv2.length, 20);
  assert.equal(rv2[0].revision, 26);
  assert.equal(rv2[19].revision, 7);
});

test("restoreRevision: 不存在的 / 非法修订号返回 ok:false,不改任务", () => {
  const before = store.loadTask(windowTaskId);
  const a = store.restoreRevision(windowTaskId, 9999);
  assert.equal(a.ok, false);
  assert.equal(store.loadTask(windowTaskId).revision, before.revision);
  const b = store.restoreRevision("no-such-id", 1);
  assert.equal(b.ok, false);
});

/* ----------------------- 6. renameTask / duplicateTask ----------------------- */

test("renameTask: 改标题、revision 不变、最近列表更新", () => {
  const beforeRev = store.loadTask(windowTaskId).revision;
  const res = store.renameTask(windowTaskId, "改名后的实验");
  assert.equal(res.ok, true);
  const lt = store.loadTask(windowTaskId);
  assert.equal(lt.revision, beforeRev);
  assert.equal(lt.doc.title, "改名后的实验");
  const entry = store.listTasks().find((t) => t.id === windowTaskId);
  assert.equal(entry.title, "改名后的实验");
  assert.equal(entry.revision, beforeRev);
  // 重命名不产生新修订
  assert.equal(store.revisions(windowTaskId)[0].revision, beforeRev);
});

let dupId = null;

test("duplicateTask: 更换任务 ID、保留原任务、内容一致、修订从 1 开始", () => {
  const orig = store.loadTask(windowTaskId);
  const beforeCount = store.listTasks().length;
  dupId = store.duplicateTask(windowTaskId);
  assert.equal(typeof dupId, "string");
  assert.notEqual(dupId, windowTaskId);
  const cp = store.loadTask(dupId);
  assert.equal(cp.revision, 1);
  assert.deepEqual(cp.doc.cells, orig.doc.cells);
  assert.deepEqual(cp.doc.settings, orig.doc.settings);
  assert.equal(cp.doc.title, orig.doc.title + "（副本）");
  assert.equal(cp.doc.view, orig.doc.view);
  // 原任务完好
  assert.deepEqual(store.loadTask(windowTaskId), orig);
  assert.equal(store.listTasks().length, beforeCount + 1);
  // 原任务与新副本各占一条索引
  assert.ok(store.listTasks().some((t) => t.id === windowTaskId));
  assert.ok(store.listTasks().some((t) => t.id === dupId));
});

/* ----------------------- 7. exportTask → importCmeasure ----------------------- */

test("exportTask → importCmeasure: 内容一致、新 id 副本、修订 1、replay=skipped", () => {
  const text = store.exportTask(dupId);
  assert.equal(typeof text, "string");
  const obj = JSON.parse(text);
  assert.equal(obj.schema, 1);
  assert.equal(obj.language, "0.1");
  assert.equal(obj.id, dupId);
  assert.equal(obj.title, "改名后的实验（副本）");
  assert.ok(Array.isArray(obj.cells));
  assert.deepEqual(obj.cells, store.loadTask(dupId).doc.cells);
  assert.deepEqual(obj.settings, store.loadTask(dupId).doc.settings);
  const res = store.importCmeasure(text);
  assert.equal(res.ok, true, JSON.stringify(res.errors));
  assert.equal(res.replay, "skipped"); // Node 下无 window.CairnMeasure
  assert.equal(res.task.replay, "skipped");
  assert.notEqual(res.task.id, dupId);
  assert.equal(res.task.title, obj.title);
  assert.deepEqual(res.task.cells, obj.cells);
  assert.deepEqual(res.task.settings, obj.settings);
  assert.equal(res.task.revision, 1);
  if (obj.view !== undefined) assert.deepEqual(res.task.view, obj.view);
  else assert.equal(res.task.view, undefined);
  const lt = store.loadTask(res.task.id);
  assert.equal(lt.revision, 1);
  assert.equal(lt.doc.title, obj.title);
  assert.deepEqual(lt.doc.cells, obj.cells);
});

/* ----------------------- 8. 损坏 JSON 与样例校验 ----------------------- */

test("损坏 JSON 导入返回 {ok:false} 且不抛异常、不改存储", () => {
  const before = store.listTasks().length;
  const badInputs = ["{", "", "not json", '{"schema":1', "\u0000", "[1,2,3]"];
  for (const bad of badInputs) {
    let res = null;
    assert.doesNotThrow(() => {
      res = store.importCmeasure(bad);
    });
    assert.equal(res.ok, false);
    assert.ok(Array.isArray(res.errors) && res.errors.length > 0);
    assert.equal(typeof res.errors[0].code, "string");
    assert.equal(typeof res.errors[0].message, "string");
  }
  assert.equal(store.listTasks().length, before);
});

test("examples/ball-density.cmeasure 样例: 结构合法,可导入为新 id 副本", () => {
  assert.equal(sampleObj.schema, 1);
  assert.equal(sampleObj.language, "0.1");
  assert.equal(sampleObj.id, "ball-01");
  assert.equal(sampleObj.title, "球体积");
  assert.equal(sampleObj.revision, 3);
  assert.deepEqual(sampleObj.cells, [
    { id: "a", source: "r = 2 +/- 0.01 cm" },
    { id: "b", source: "v[r] := 4*pi*r^3/3" },
    { id: "c", source: "v[r]", display: { unit: "cm^3" } },
  ]);
  assert.deepEqual(sampleObj.settings, { uncertaintyDigits: 2, notation: "auto" });
  assert.deepEqual(sampleObj.view, { cell: "c", cursor: 4, scroll: 0 });
  const before = store.listTasks().length;
  const res = store.importCmeasure(sampleText);
  assert.equal(res.ok, true, JSON.stringify(res.errors));
  assert.equal(res.replay, "skipped");
  assert.notEqual(res.task.id, "ball-01"); // 同 id 默认生成副本
  assert.equal(res.task.title, "球体积");
  assert.equal(res.task.revision, 1);
  assert.deepEqual(res.task.cells, sampleObj.cells);
  assert.deepEqual(res.task.settings, sampleObj.settings);
  assert.deepEqual(res.task.view, sampleObj.view);
  assert.equal(store.listTasks().length, before + 1);
  assert.equal(store.loadTask("ball-01"), null); // 原文件 id 没有被占用
  // 再导入一次仍是新副本,互不覆盖
  const res2 = store.importCmeasure(sampleText);
  assert.equal(res2.ok, true);
  assert.notEqual(res2.task.id, res.task.id);
  assert.deepEqual(store.loadTask(res.task.id).doc.cells, sampleObj.cells);
});

test(".cmeasure 校验: 重复 id → {ok:false}", () => {
  const obj = JSON.parse(sampleText);
  obj.cells[1].id = "a";
  const res = store.importCmeasure(JSON.stringify(obj));
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.message.includes("重复")), JSON.stringify(res.errors));
});

test(".cmeasure 校验: 未知单位(display.unit) → {ok:false}", () => {
  const obj = JSON.parse(sampleText);
  obj.cells[2].display.unit = "km^3";
  const before = store.listTasks().length;
  const res = store.importCmeasure(JSON.stringify(obj));
  assert.equal(res.ok, false);
  assert.ok(
    res.errors.some((e) => e.code === "undefined" || e.message.includes("无效单位")),
    JSON.stringify(res.errors),
  );
  assert.equal(store.listTasks().length, before);
});

test(".cmeasure 校验: language 错 → {ok:false}", () => {
  const obj = JSON.parse(sampleText);
  obj.language = "0.2";
  const res = store.importCmeasure(JSON.stringify(obj));
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.code === "file" && e.message.includes("language")), JSON.stringify(res.errors));
});

test(".cmeasure 校验: schema 错 / cells 非数组 / view.cursor 负数 / settings 非对象 → {ok:false}", () => {
  const a = JSON.parse(sampleText);
  a.schema = 2;
  assert.equal(store.importCmeasure(JSON.stringify(a)).ok, false);

  const b = JSON.parse(sampleText);
  b.cells = "oops";
  assert.equal(store.importCmeasure(JSON.stringify(b)).ok, false);

  const c = JSON.parse(sampleText);
  c.view.cursor = -1;
  assert.equal(store.importCmeasure(JSON.stringify(c)).ok, false);

  const d = JSON.parse(sampleText);
  d.settings = "oops";
  assert.equal(store.importCmeasure(JSON.stringify(d)).ok, false);

  const e = JSON.parse(sampleText);
  e.cells[0].source = 42;
  assert.equal(store.importCmeasure(JSON.stringify(e)).ok, false);

  const f = JSON.parse(sampleText);
  f.cells[0].id = "";
  assert.equal(store.importCmeasure(JSON.stringify(f)).ok, false);
});

test(".cmeasure 校验: 接受 page.mjs 风格 settings(notation='sci'/targetUnit/view)与 view.cell=null", () => {
  const obj = JSON.parse(sampleText);
  // C 的 page.mjs:settings 用 notation:"sci"、targetUnit、view:"compact"|"expanded";
  // captureView() 无聚焦单元格时 cell 为 null。
  obj.settings = { uncertaintyDigits: 2, notation: "sci", targetUnit: "cm^3", view: "expanded" };
  obj.cells[2].display = { view: "expanded", notation: "sci", uncertaintyDigits: 3 };
  obj.view = { cell: null, cursor: 0, scroll: 0 };
  const res = store.importCmeasure(JSON.stringify(obj));
  assert.equal(res.ok, true, JSON.stringify(res.errors));
  assert.equal(res.task.settings.notation, "sci");
  assert.equal(res.task.view.cell, null);
});

/* ----------------------- 9. 可选 runner 重放校验 ----------------------- */

test("可选 runner: 重放通过 → replay='passed';收到的 run 请求不含 display", () => {
  const calls = [];
  const okRunner = (req) => {
    calls.push(req);
    return JSON.stringify({ ok: true, results: [] });
  };
  const res = store.importCmeasure(sampleText, okRunner);
  assert.equal(res.ok, true);
  assert.equal(res.replay, "passed");
  assert.equal(res.task.replay, "passed");
  assert.equal(calls.length, 1);
  const req = JSON.parse(calls[0]);
  assert.equal(req.op, "run");
  assert.equal(req.language, "0.1");
  assert.deepEqual(
    req.cells,
    sampleObj.cells.map((c) => ({ id: c.id, source: c.source })),
  );
});

test("可选 runner: 重放失败 → {ok:false, errors},不写存储", () => {
  const before = store.listTasks().length;
  const failRunner = () =>
    JSON.stringify({
      ok: false,
      errors: [
        {
          code: "undefined",
          cell: "b",
          line: 1,
          col_start: 1,
          col_end: 2,
          message: "未定义的名称 x",
          hint: "",
        },
      ],
    });
  const res = store.importCmeasure(sampleText, failRunner);
  assert.equal(res.ok, false);
  assert.equal(res.errors[0].code, "undefined");
  assert.equal(res.errors[0].cell, "b");
  assert.equal(store.listTasks().length, before);
});

test("默认 runner: globalThis.CairnMeasure.runCells 可用时自动重放", () => {
  let called = 0;
  globalThis.CairnMeasure = {
    runCells(req) {
      called += 1;
      assert.equal(JSON.parse(req).op, "run");
      return JSON.stringify({ ok: true, results: [] });
    },
  };
  try {
    const res = store.importCmeasure(sampleText);
    assert.equal(res.ok, true);
    assert.equal(res.replay, "passed");
    assert.equal(called, 1);
  } finally {
    delete globalThis.CairnMeasure;
  }
});

test("可选 runner 抛异常: importCmeasure 不抛,返回 {ok:false}", () => {
  let res = null;
  assert.doesNotThrow(() => {
    res = store.importCmeasure(sampleText, () => {
      throw new Error("runner 炸了");
    });
  });
  assert.equal(res.ok, false);
  assert.ok(res.errors.length > 0);
});

/* ------------------------------ 汇总 ------------------------------ */

console.log(`\ne2e-store 汇总: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
