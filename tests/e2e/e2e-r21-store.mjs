// Cairn Measure R2.1 · 存储/持久化与演示文档 e2e(tests/e2e/e2e-r21-store.mjs)
// -------------------------------------------------------------------------
// 直接 import web/js/store.mjs(ES Module)+ Node 内存 localStorage 替身,覆盖
// docs/R2.1-CONTRACT.md §9 与 §2 的持久化要求:
//   1) 旧文档(无 labels/captions/refBindings)全链往返:一个键也不新增,导出字段
//      顺序/文本与 R2 基线一致;旧样例与旧草稿照常工作;
//   2) 新字段 create/load/commit/restore/冲突副本/duplicate/rename/export/import/
//      draft 全链深拷贝保留;显式空数组/空对象保留;修订快照独立;
//   3) export 字段顺序:schema,language,id,title,revision,cells,settings,
//      labels?,captions?,refBindings?,view?;
//   4) importCmeasure 轻校验:非法 labels/captions/refBindings → code "file" 诊断,
//      不调用 runner、不写任何存储;失效引用/孤儿标签等合法失效状态放行;
//   5) 读取损坏记录时宽容规范化(丢字段/条目而不崩);
//   6) 演示文档 examples/r2.1-*.cmeasure:结构、标签/图层/图注/绑定 token 精确对齐,
//      可导入可重放,字段深拷贝往返。
//
// 运行:node tests/e2e/e2e-r21-store.mjs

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

const { store } = await import("../../web/js/store.mjs");

const clone = (v) => JSON.parse(JSON.stringify(v));
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

function readExample(name) {
  return fs.readFileSync(path.join(root, "examples", name), "utf8");
}

function storageDump() {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    out[k] = localStorage.getItem(k);
  }
  return out;
}

function rawTask(id) {
  return JSON.parse(localStorage.getItem("cm:task:" + id));
}

function rawRev(id, rev) {
  return JSON.parse(localStorage.getItem("cm:rev:" + id + ":" + rev));
}

function rawDraft(id) {
  return JSON.parse(localStorage.getItem("cm:draft:" + id));
}

const NEW_REF_FIELDS = ["labels", "captions", "refBindings"];

function assertNoRefKeys(obj, where) {
  for (const k of NEW_REF_FIELDS) {
    assert.equal(hasOwn(obj, k), false, (where || "对象") + " 不应出现可选键 " + k);
  }
}

/* ------------------------- 测试夹具(R2.1 新字段) ------------------------- */

const CELLS = [
  { id: "c_y", source: "y = {0,1.1,3.9,_,16.2}" },
  { id: "c_it", source: "it = t in 0..4" },
  { id: "c_sq", source: "sq[t] := t^2" },
  { id: "c_obs", source: 'label["obs",table[\n  t in 0..4\n  y[t+1]\n]]' },
  { id: "c_fit", source: 'label["fit",scatter[t,y[t+1],it]]' },
  { id: "c_curve", source: '# 在 ref["fit"] 上叠加曲线\ncurve[ref["fit"],{t^2,1.01*t^2}]' },
  { id: "c_note", source: '# 数据见 ref["obs"]，拟合曲线见 ref["fit"]。' },
];

const LABELS = [
  { id: "lbl_obs", name: "obs", target: { cellId: "c_obs", kind: "table" }, origin: "expr" },
  { id: "lbl_fit", name: "fit", target: { cellId: "c_fit", kind: "chart" }, origin: "expr" },
  { id: "lbl_layer_fit", name: "拟合主曲线", target: { cellId: "c_fit", kind: "layer", layerId: "u_1" }, origin: "editor" },
  { id: "lbl_row_y", name: "数据行", target: { cellId: "c_y", kind: "row" }, origin: "editor" },
  { id: "lbl_formula_sq", name: "平方公式", target: { cellId: "c_sq", kind: "formula" }, origin: "editor" },
  { id: "lbl_result_it", name: "迭代结果", target: { cellId: "c_it", kind: "result" }, origin: "editor" },
];

const CAPTIONS = {
  c_obs: '表注：曲线见 ref["fit"]。',
  c_fit: '图注：数据见 ref["obs"]。',
};

const REF_BINDINGS = {
  "src:c_curve": [
    { name: "fit", labelId: "lbl_fit" },
    { name: "fit", labelId: "lbl_fit" },
  ],
  "src:c_note": [
    { name: "obs", labelId: "lbl_obs" },
    { name: "fit", labelId: "lbl_fit" },
  ],
  "caption:c_obs": [{ name: "fit", labelId: "lbl_fit" }],
  "caption:c_fit": [{ name: "obs", labelId: "lbl_obs" }],
};

const SETTINGS = {
  uncertaintyDigits: 2,
  notation: "auto",
  scatterUI: {
    c_fit: {
      mode: "formula",
      layers: [
        { id: "u_1", name: "拟合主曲线", expr: "1.02*t^2", color: "#1f6feb", style: "solid", hidden: false },
      ],
      legend: "",
      scatterColor: "",
      scatterMarker: "",
    },
    c_curve: {
      mode: "",
      layerOverrides: { "c_curve:curve:0": { name: "模型 A", color: "#059669", style: "dashed" } },
      legend: "",
      scatterColor: "",
      scatterMarker: "",
    },
  },
};

const VIEW = { cell: "c_obs", cursor: 3, scroll: 12 };

/** 新字段齐全的 doc(每次返回深拷贝)。 */
function baseDoc(overrides) {
  const doc = {
    title: "R2.1 存储测试",
    cells: clone(CELLS),
    settings: clone(SETTINGS),
    labels: clone(LABELS),
    captions: clone(CAPTIONS),
    refBindings: clone(REF_BINDINGS),
    view: clone(VIEW),
  };
  return Object.assign(doc, overrides || {});
}

/** 旧文档(无 R2.1 字段)。 */
function oldDoc() {
  return {
    title: "旧文档",
    cells: [
      { id: "a", source: "x = 2" },
      { id: "b", source: "x^3", display: { unit: "" } },
    ],
    settings: { uncertaintyDigits: 2, notation: "auto" },
    view: { cell: "a", cursor: 0, scroll: 0 },
  };
}

/** 导出对象的字段顺序(旧文件无新键时应与 R2 基线完全一致)。 */
const OLD_EXPORT_KEYS = ["schema", "language", "id", "title", "revision", "cells", "settings", "view"];
const R21_EXPORT_KEYS = [
  "schema",
  "language",
  "id",
  "title",
  "revision",
  "cells",
  "settings",
  "labels",
  "captions",
  "refBindings",
  "view",
];

/* --------------------------- 演示文档断言工具 --------------------------- */

/** 按出现顺序抽取文本中的 ref["名"] / ref['名'](演示文件只使用双引号)。 */
function refTokenNames(text) {
  const names = [];
  const re = /\bref\s*\[\s*(?:"([^"]*)"|'([^']*)')\s*\]/g;
  let m;
  while ((m = re.exec(text)) !== null) names.push(m[1] !== undefined ? m[1] : m[2]);
  return names;
}

function cellSource(doc, id) {
  const c = (doc.cells || []).find((x) => x.id === id);
  return c ? c.source : undefined;
}

/**
 * 每个 refBindings 块:token 名字序列必须与对应 caption/src 文本中全部 ref[...] 出现
 * 顺序一致;labelId 必须指向 labels 中存在的标签(或 null=未绑定)。演示文件不使用 null。
 */
function assertBindingsAligned(doc) {
  const ids = new Set((doc.labels || []).map((l) => l.id));
  const blocks = doc.refBindings || {};
  for (const key of Object.keys(blocks)) {
    const m = /^(caption|src):(.+)$/.exec(key);
    assert.ok(m, "绑定块键应为 caption:<cellId> 或 src:<cellId>: " + key);
    const text = m[1] === "caption" ? (doc.captions || {})[m[2]] : cellSource(doc, m[2]);
    assert.equal(typeof text, "string", key + " 应有对应文本");
    const names = refTokenNames(text);
    const binds = blocks[key];
    assert.ok(Array.isArray(binds), key + " 应为数组");
    assert.equal(binds.length, names.length, key + " 绑定条数应等于文本中 ref token 数");
    for (let i = 0; i < names.length; i++) {
      assert.equal(binds[i].name, names[i], key + "[" + i + "].name 应与文本中第 " + (i + 1) + " 个 token 同名/同序");
      assert.ok(
        binds[i].labelId === null || ids.has(binds[i].labelId),
        key + "[" + i + "].labelId 应存在或为 null: " + String(binds[i].labelId),
      );
    }
  }
}

/** 演示文件:每个出现 ref[...] 的 caption/源码都必须有绑定块,且名字序列一致(无漏绑)。 */
function assertAllTokensBound(doc) {
  const blocks = doc.refBindings || {};
  for (const [cellId, text] of Object.entries(doc.captions || {})) {
    const names = refTokenNames(text);
    if (!names.length) continue;
    const key = "caption:" + cellId;
    assert.ok(Array.isArray(blocks[key]), "缺少绑定块 " + key + "(tokens: " + names.join(",") + ")");
    assert.deepEqual(blocks[key].map((b) => b.name), names, key + " 名称顺序");
  }
  for (const c of doc.cells || []) {
    const names = refTokenNames(c.source);
    if (!names.length) continue;
    const key = "src:" + c.id;
    assert.ok(Array.isArray(blocks[key]), "缺少绑定块 " + key + "(tokens: " + names.join(",") + ")");
    assert.deepEqual(blocks[key].map((b) => b.name), names, key + " 名称顺序");
  }
}

function labelById(doc, id) {
  return (doc.labels || []).find((l) => l.id === id) || null;
}

/* ------------------------------ 测试框架 ------------------------------ */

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

/* ======================= 0. 初始状态 ======================= */

test("初始 listTasks() 为空数组", () => {
  assert.deepEqual(store.listTasks(), []);
});

/* ================= 1. 旧文档兼容:不新增任何键 ================= */

test("旧文档 create/load:doc、任务记录、修订快照都不出现 R2.1 新键", () => {
  const doc = oldDoc();
  const id = store.createTask(doc);
  const lt = store.loadTask(id);
  assert.equal(lt.revision, 1);
  assert.deepEqual(Object.keys(lt.doc), ["title", "cells", "settings", "view"]);
  assertNoRefKeys(lt.doc, "loadTask.doc");
  const rec = rawTask(id);
  assert.deepEqual(Object.keys(rec), [
    "schema",
    "language",
    "id",
    "title",
    "revision",
    "savedAt",
    "cells",
    "settings",
    "view",
  ]);
  assertNoRefKeys(rec, "任务记录");
  const snap = rawRev(id, 1);
  assert.deepEqual(Object.keys(snap), ["revision", "savedAt", "title", "cells", "settings", "view"]);
  assertNoRefKeys(snap, "修订快照");
  assert.deepEqual(lt.doc.cells, doc.cells);
  assert.deepEqual(lt.doc.settings, doc.settings);
  assert.deepEqual(lt.doc.view, doc.view);
  assert.equal(lt.doc.title, "旧文档");
});

test("旧文档 export:字段顺序与文本和 R2 基线逐字节一致(无新键)", () => {
  const id = store.createTask(oldDoc());
  const text = store.exportTask(id);
  const obj = JSON.parse(text);
  assert.deepEqual(Object.keys(obj), OLD_EXPORT_KEYS);
  assertNoRefKeys(obj, "导出对象");
  const expected =
    JSON.stringify(
      {
        schema: 1,
        language: "0.1",
        id: id,
        title: "旧文档",
        revision: 1,
        cells: oldDoc().cells,
        settings: oldDoc().settings,
        view: oldDoc().view,
      },
      null,
      2,
    ) + "\n";
  assert.equal(text, expected);
  assert.ok(text.endsWith("\n"));
  assert.equal(text.includes("savedAt"), false);
});

test("旧文档(无 settings/view)导出到 settings 为止,不补空的可选字段", () => {
  const id = store.createTask({ cells: [{ id: "a", source: "1 + 1" }] });
  const lt = store.loadTask(id);
  assert.deepEqual(lt.doc.settings, {});
  assert.equal(hasOwn(lt.doc, "view"), false);
  assertNoRefKeys(lt.doc, "loadTask.doc");
  const text = store.exportTask(id);
  const obj = JSON.parse(text);
  assert.deepEqual(Object.keys(obj), ["schema", "language", "id", "title", "revision", "cells", "settings"]);
  assert.equal(
    text,
    JSON.stringify(
      {
        schema: 1,
        language: "0.1",
        id: id,
        title: "未命名任务",
        revision: 1,
        cells: [{ id: "a", source: "1 + 1" }],
        settings: {},
      },
      null,
      2,
    ) + "\n",
  );
});

test("旧导出 → importCmeasure → 再导出:不添加新键,单元格/设置/view 保持", () => {
  const srcId = store.createTask(oldDoc());
  const text = store.exportTask(srcId);
  const res = store.importCmeasure(text);
  assert.equal(res.ok, true, JSON.stringify(res.errors));
  assert.equal(res.replay, "skipped");
  assert.notEqual(res.task.id, srcId);
  assertNoRefKeys(res.task, "import.task");
  assert.equal(res.task.revision, 1);
  assert.equal(res.task.title, "旧文档");
  assert.deepEqual(res.task.cells, oldDoc().cells);
  assert.deepEqual(res.task.settings, oldDoc().settings);
  assert.deepEqual(res.task.view, oldDoc().view);
  assert.deepEqual(Object.keys(res.task), ["id", "title", "revision", "cells", "settings", "view", "replay"]);
  const lt = store.loadTask(res.task.id);
  assert.deepEqual(Object.keys(lt.doc), ["title", "cells", "settings", "view"]);
  assertNoRefKeys(lt.doc, "导入后的 loadTask.doc");
  const out = JSON.parse(store.exportTask(res.task.id));
  assert.deepEqual(Object.keys(out), OLD_EXPORT_KEYS);
  assert.deepEqual(out.cells, oldDoc().cells);
  assert.deepEqual(out.settings, oldDoc().settings);
  assert.deepEqual(out.view, oldDoc().view);
});

test("既有样例 r2-demo / ball-density / quintic 导入后不出现新键、导出保持 R2 顺序", () => {
  for (const name of ["r2-demo.cmeasure", "ball-density.cmeasure", "quintic.cmeasure"]) {
    const text = readExample(name);
    const res = store.importCmeasure(text);
    assert.equal(res.ok, true, name + ": " + JSON.stringify(res.errors));
    assertNoRefKeys(res.task, name + " import.task");
    const lt = store.loadTask(res.task.id);
    assertNoRefKeys(lt.doc, name + " loadTask.doc");
    const out = JSON.parse(store.exportTask(res.task.id));
    // 旧导出形状:有 view 时以 view 结尾,无 view(如 quintic)时到 settings 为止;都不补新键。
    assert.deepEqual(
      Object.keys(out),
      hasOwn(out, "view") ? OLD_EXPORT_KEYS : OLD_EXPORT_KEYS.slice(0, -1),
      name + " 导出字段顺序",
    );
  }
});

test("旧草稿:saveDraft/loadDraft 不出现 R2.1 新键", () => {
  const id = store.createTask(oldDoc());
  store.saveDraft(id, {
    cells: [{ id: "d", source: "草稿内容" }],
    view: { cell: "d", cursor: 2, scroll: 42 },
    savedAt: 1234567890,
  });
  const raw = rawDraft(id);
  assert.deepEqual(Object.keys(raw), ["cells", "savedAt", "view"]);
  assertNoRefKeys(raw, "草稿记录");
  const d = store.loadDraft(id);
  assert.deepEqual(Object.keys(d), ["cells", "savedAt", "view"]);
  assertNoRefKeys(d, "loadDraft");
  assert.deepEqual(d.cells, [{ id: "d", source: "草稿内容" }]);
  assert.deepEqual(d.view, { cell: "d", cursor: 2, scroll: 42 });
  assert.equal(d.savedAt, 1234567890);
});

/* ================= 2. 新字段:create / load / 深拷贝 ================= */

let createdRefId = null;

test("新字段 create→load:labels/captions/refBindings 深拷贝保留,task 与 rev1 快照都落盘", () => {
  const doc = baseDoc();
  createdRefId = store.createTask(doc);
  const lt = store.loadTask(createdRefId);
  assert.equal(lt.revision, 1);
  assert.equal(lt.doc.title, "R2.1 存储测试");
  assert.deepEqual(lt.doc.cells, doc.cells);
  assert.deepEqual(lt.doc.settings, doc.settings);
  assert.deepEqual(lt.doc.labels, doc.labels);
  assert.deepEqual(lt.doc.captions, doc.captions);
  assert.deepEqual(lt.doc.refBindings, doc.refBindings);
  assert.deepEqual(lt.doc.view, doc.view);
  // 顺序:title,cells,settings,labels,captions,refBindings,view
  assert.deepEqual(Object.keys(lt.doc), [
    "title",
    "cells",
    "settings",
    "labels",
    "captions",
    "refBindings",
    "view",
  ]);
  const rec = rawTask(createdRefId);
  assert.deepEqual(rec.labels, doc.labels);
  assert.deepEqual(rec.captions, doc.captions);
  assert.deepEqual(rec.refBindings, doc.refBindings);
  assert.deepEqual(Object.keys(rec), [
    "schema",
    "language",
    "id",
    "title",
    "revision",
    "savedAt",
    "cells",
    "settings",
    "labels",
    "captions",
    "refBindings",
    "view",
  ]);
  const snap = rawRev(createdRefId, 1);
  assert.deepEqual(snap.labels, doc.labels);
  assert.deepEqual(snap.captions, doc.captions);
  assert.deepEqual(snap.refBindings, doc.refBindings);
  assert.deepEqual(Object.keys(snap), [
    "revision",
    "savedAt",
    "title",
    "cells",
    "settings",
    "labels",
    "captions",
    "refBindings",
    "view",
  ]);
  assert.ok(store.listTasks().some((t) => t.id === createdRefId && t.revision === 1));
});

test("新字段深拷贝:创建后改输入、加载后改返回值都不影响存储", () => {
  const doc = baseDoc();
  const id = store.createTask(doc);
  doc.labels[0].name = "被篡改";
  doc.labels[0].target.cellId = "c_changed";
  doc.captions.c_obs = "被篡改";
  doc.refBindings["caption:c_obs"][0].labelId = "lbl_changed";
  doc.settings.scatterUI.c_fit.layers[0].expr = "9*t";
  doc.cells[0].source = "被篡改";
  let lt = store.loadTask(id);
  assert.equal(lt.doc.labels[0].name, "obs");
  assert.equal(lt.doc.labels[0].target.cellId, "c_obs");
  assert.equal(lt.doc.captions.c_obs, CAPTIONS.c_obs);
  assert.equal(lt.doc.refBindings["caption:c_obs"][0].labelId, "lbl_fit");
  assert.equal(lt.doc.settings.scatterUI.c_fit.layers[0].expr, "1.02*t^2");
  assert.equal(lt.doc.cells[0].source, CELLS[0].source);
  // 改 loadTask 返回值
  lt.doc.labels[1].name = "被篡改2";
  lt.doc.captions.c_fit = "被篡改2";
  lt.doc.refBindings["caption:c_fit"][0].labelId = null;
  lt.doc.settings.scatterUI.c_curve.layerOverrides["c_curve:curve:0"].name = "被篡改2";
  lt = store.loadTask(id);
  assert.equal(lt.doc.labels[1].name, "fit");
  assert.equal(lt.doc.captions.c_fit, CAPTIONS.c_fit);
  assert.equal(lt.doc.refBindings["caption:c_fit"][0].labelId, "lbl_obs");
  assert.equal(lt.doc.settings.scatterUI.c_curve.layerOverrides["c_curve:curve:0"].name, "模型 A");
});

/* ================= 3. 新字段:commit / restore ================= */

test("commitRevision 新字段:新修订更新并保留,旧修订快照保持原值", () => {
  const id = store.createTask(baseDoc());
  const updated = baseDoc({
    cells: clone(CELLS).concat([{ id: "c_extra", source: "1 + 2" }]),
    labels: clone(LABELS).concat([
      { id: "lbl_extra", name: "extra", target: { cellId: "c_extra", kind: "result" }, origin: "editor" },
    ]),
    captions: Object.assign({}, clone(CAPTIONS), { c_extra: "新图注" }),
    refBindings: Object.assign({}, clone(REF_BINDINGS), {
      "caption:c_extra": [{ name: "obs", labelId: "lbl_obs" }],
    }),
    view: { cell: "c_extra", cursor: 5, scroll: 99 },
  });
  const r = store.commitRevision(id, 1, updated);
  assert.equal(r.ok, true);
  assert.equal(r.revision, 2);
  const lt = store.loadTask(id);
  assert.equal(lt.revision, 2);
  assert.deepEqual(lt.doc.cells, updated.cells);
  assert.deepEqual(lt.doc.labels, updated.labels);
  assert.deepEqual(lt.doc.captions, updated.captions);
  assert.deepEqual(lt.doc.refBindings, updated.refBindings);
  assert.deepEqual(lt.doc.view, updated.view);
  assert.deepEqual(lt.doc.settings, updated.settings);
  // 旧快照不动
  assert.deepEqual(rawRev(id, 1).labels, LABELS);
  assert.deepEqual(rawRev(id, 1).captions, CAPTIONS);
  assert.deepEqual(rawRev(id, 1).refBindings, REF_BINDINGS);
  assert.deepEqual(rawRev(id, 1).cells, CELLS);
  assert.deepEqual(rawRev(id, 2).labels, updated.labels);
  assert.deepEqual(rawRev(id, 2).captions, updated.captions);
  assert.deepEqual(rawRev(id, 2).refBindings, updated.refBindings);
  assert.deepEqual(rawTask(id).labels, updated.labels);
  assert.deepEqual(store.revisions(id).map((x) => x.revision), [2, 1]);
});

test("commit 显式移除新字段后,可恢复带字段的旧修订(字段属于修订内容)", () => {
  const id = store.createTask(baseDoc());
  const r2 = store.commitRevision(id, 1, {
    cells: clone(CELLS),
    settings: clone(SETTINGS),
    view: clone(VIEW),
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.revision, 2);
  let lt = store.loadTask(id);
  assertNoRefKeys(lt.doc, "移除后的 loadTask.doc");
  assert.deepEqual(Object.keys(lt.doc), ["title", "cells", "settings", "view"]);
  assertNoRefKeys(rawTask(id), "移除后的任务记录");
  assertNoRefKeys(rawRev(id, 2), "移除后的 rev2 快照");
  // 恢复到修订 1(带新字段)→ 新修订 3
  const rst = store.restoreRevision(id, 1);
  assert.equal(rst.ok, true);
  assert.equal(rst.revision, 3);
  lt = store.loadTask(id);
  assert.equal(lt.revision, 3);
  assert.deepEqual(lt.doc.labels, LABELS);
  assert.deepEqual(lt.doc.captions, CAPTIONS);
  assert.deepEqual(lt.doc.refBindings, REF_BINDINGS);
  assert.deepEqual(lt.doc.cells, CELLS);
  assert.deepEqual(lt.doc.view, VIEW);
  assert.deepEqual(rawRev(id, 3).labels, LABELS);
  assert.deepEqual(rawRev(id, 3).captions, CAPTIONS);
  assert.deepEqual(rawRev(id, 3).refBindings, REF_BINDINGS);
  // 恢复到修订 2(无新字段)→ 新修订 4,新字段不再出现
  const rst2 = store.restoreRevision(id, 2);
  assert.equal(rst2.ok, true);
  assert.equal(rst2.revision, 4);
  lt = store.loadTask(id);
  assertNoRefKeys(lt.doc, "恢复到无字段修订后的 doc");
  assertNoRefKeys(rawTask(id), "恢复到无字段修订后的任务记录");
  assertNoRefKeys(rawRev(id, 4), "恢复到无字段修订后的 rev4 快照");
});

test("显式空的 labels/captions/refBindings 也保留:create、commit、restore、export 全程不丢", () => {
  const emptyDoc = baseDoc({
    cells: [{ id: "a", source: "1 + 1" }],
    settings: {},
    labels: [],
    captions: {},
    refBindings: {},
    view: undefined,
  });
  delete emptyDoc.view;
  const id = store.createTask(emptyDoc);
  let lt = store.loadTask(id);
  assert.deepEqual(lt.doc.labels, []);
  assert.deepEqual(lt.doc.captions, {});
  assert.deepEqual(lt.doc.refBindings, {});
  assert.equal(hasOwn(lt.doc, "view"), false);
  let out = JSON.parse(store.exportTask(id));
  assert.deepEqual(Object.keys(out), [
    "schema",
    "language",
    "id",
    "title",
    "revision",
    "cells",
    "settings",
    "labels",
    "captions",
    "refBindings",
  ]);
  assert.deepEqual(out.labels, []);
  assert.deepEqual(out.captions, {});
  assert.deepEqual(out.refBindings, {});
  // 提交为空 → 恢复回显式空字段
  const r2 = store.commitRevision(id, 1, { cells: [{ id: "a", source: "2" }], settings: {} });
  assert.equal(r2.ok, true);
  lt = store.loadTask(id);
  assertNoRefKeys(lt.doc, "空字段被移除后的 doc");
  const rst = store.restoreRevision(id, 1);
  assert.equal(rst.ok, true);
  lt = store.loadTask(id);
  assert.deepEqual(lt.doc.labels, []);
  assert.deepEqual(lt.doc.captions, {});
  assert.deepEqual(lt.doc.refBindings, {});
  // 恢复的是显式空字段的修订 → 任务记录里也应出现空字段(不是缺省)
  const rec = rawTask(id);
  assert.deepEqual(rec.labels, []);
  assert.deepEqual(rec.captions, {});
  assert.deepEqual(rec.refBindings, {});
  assert.deepEqual(rawRev(id, 3).labels, []);
  assert.deepEqual(rawRev(id, 3).captions, {});
  assert.deepEqual(rawRev(id, 3).refBindings, {});
});

test("冲突副本:serverDoc 保留旧字段,副本带本次提交的新字段,原任务不动", () => {
  const id = store.createTask(baseDoc());
  const before = store.loadTask(id);
  const incoming = baseDoc({
    title: "冲突提交",
    cells: [{ id: "c_conflict", source: "冲突内容" }],
    settings: {},
    labels: [
      { id: "lbl_conflict", name: "冲突", target: { cellId: "c_conflict", kind: "row" }, origin: "editor" },
    ],
    captions: { c_conflict: "冲突图注" },
    refBindings: { "src:c_conflict": [{ name: "冲突", labelId: "lbl_conflict" }] },
    view: { cell: "c_conflict", cursor: 0, scroll: 0 },
  });
  const res = store.commitRevision(id, 0, incoming); // baseRevision 过期
  assert.equal(res.ok, false);
  assert.equal(res.conflict, true);
  assert.equal(typeof res.copyId, "string");
  assert.notEqual(res.copyId, id);
  assert.deepEqual(res.serverDoc, before.doc);
  assert.deepEqual(res.serverDoc.labels, LABELS);
  assert.deepEqual(res.serverDoc.captions, CAPTIONS);
  assert.deepEqual(res.serverDoc.refBindings, REF_BINDINGS);
  const cp = store.loadTask(res.copyId);
  assert.equal(cp.revision, 1);
  assert.deepEqual(cp.doc.cells, incoming.cells);
  assert.deepEqual(cp.doc.labels, incoming.labels);
  assert.deepEqual(cp.doc.captions, incoming.captions);
  assert.deepEqual(cp.doc.refBindings, incoming.refBindings);
  assert.deepEqual(cp.doc.view, incoming.view);
  assert.ok(cp.doc.title.includes("冲突副本"));
  assert.deepEqual(rawRev(res.copyId, 1).labels, incoming.labels);
  assert.deepEqual(rawRev(res.copyId, 1).refBindings, incoming.refBindings);
  assert.deepEqual(store.loadTask(id), before);
  assert.deepEqual(store.revisions(id).map((x) => x.revision), [1]);
});

test("20 条修订窗口内:带新字段的修订仍可恢复;滑出窗口后不可恢复且不影响当前态", () => {
  const id = store.createTask({ cells: [{ id: "a", source: "x = 0" }], settings: {} });
  assert.equal(
    store.commitRevision(id, 1, { cells: [{ id: "a", source: "x = 1" }], settings: {} }).revision,
    2,
  );
  const fieldDoc = {
    cells: [{ id: "a", source: "x = 2" }],
    settings: {},
    labels: clone(LABELS),
    captions: clone(CAPTIONS),
    refBindings: clone(REF_BINDINGS),
  };
  assert.equal(store.commitRevision(id, 2, fieldDoc).revision, 3);
  for (let r = 3; r < 22; r++) {
    const res = store.commitRevision(id, r, { cells: [{ id: "a", source: "x = " + (r + 1) }], settings: {} });
    assert.equal(res.ok, true, "提交 " + r + " 应成功");
    assert.equal(res.revision, r + 1);
  }
  const rv = store.revisions(id);
  assert.equal(rv.length, 20);
  assert.equal(rv[0].revision, 22);
  assert.equal(rv[19].revision, 3);
  // 修订 1、2 已滑出窗口;修订 3(带新字段)仍在窗口内
  assert.equal(store.restoreRevision(id, 1).ok, false);
  assert.equal(store.restoreRevision(id, 2).ok, false);
  assert.equal(store.loadTask(id).revision, 22);
  const rst = store.restoreRevision(id, 3);
  assert.equal(rst.ok, true);
  assert.equal(rst.revision, 23);
  const lt = store.loadTask(id);
  assert.equal(lt.revision, 23);
  assert.equal(lt.doc.cells[0].source, "x = 2");
  assert.deepEqual(lt.doc.labels, LABELS);
  assert.deepEqual(lt.doc.captions, CAPTIONS);
  assert.deepEqual(lt.doc.refBindings, REF_BINDINGS);
  assert.deepEqual(rawRev(id, 23).labels, LABELS);
  assert.deepEqual(rawRev(id, 23).captions, CAPTIONS);
  assert.deepEqual(rawRev(id, 23).refBindings, REF_BINDINGS);
  // 恢复产生的新修订 23 又把修订 3 挤出窗口 → 再次恢复失败,当前态保持不变
  assert.equal(store.revisions(id).length, 20);
  assert.equal(store.restoreRevision(id, 3).ok, false);
  assert.equal(store.loadTask(id).revision, 23);
  assert.deepEqual(store.loadTask(id).doc.labels, LABELS);
});

/* ================= 4. duplicate / rename ================= */

test("duplicateTask:保留 label/cell id 与全部新字段,后续修改互不影响", () => {
  const id = store.createTask(baseDoc());
  const orig = store.loadTask(id);
  const dupId = store.duplicateTask(id);
  assert.equal(typeof dupId, "string");
  assert.notEqual(dupId, id);
  const cp = store.loadTask(dupId);
  assert.equal(cp.revision, 1);
  assert.equal(cp.doc.title, orig.doc.title + "（副本）");
  assert.deepEqual(cp.doc.cells, orig.doc.cells);
  assert.deepEqual(cp.doc.settings, orig.doc.settings);
  assert.deepEqual(cp.doc.labels, orig.doc.labels);
  assert.deepEqual(cp.doc.captions, orig.doc.captions);
  assert.deepEqual(cp.doc.refBindings, orig.doc.refBindings);
  assert.deepEqual(cp.doc.view, orig.doc.view);
  // 所有 id 原样保留 → 关系跟随副本
  assert.deepEqual(cp.doc.cells.map((c) => c.id), CELLS.map((c) => c.id));
  assert.deepEqual(cp.doc.labels.map((l) => l.id), LABELS.map((l) => l.id));
  const labelIds = new Set(cp.doc.labels.map((l) => l.id));
  for (const binds of Object.values(cp.doc.refBindings)) {
    for (const b of binds) assert.ok(labelIds.has(b.labelId), "副本绑定应仍解析到副本内标签: " + b.labelId);
  }
  for (const l of cp.doc.labels) {
    assert.ok(cp.doc.cells.some((c) => c.id === l.target.cellId), "副本标签应仍指向副本内单元格: " + l.target.cellId);
  }
  // 原任务提交更新后,副本不受影响
  const r = store.commitRevision(id, 1, {
    cells: [{ id: "c_other", source: "其他内容" }],
    settings: {},
    labels: [{ id: "lbl_other", name: "other", target: { cellId: "c_other", kind: "row" } }],
    captions: { c_other: "其他图注" },
    refBindings: { "caption:c_other": [{ name: "x", labelId: "lbl_other" }] },
  });
  assert.equal(r.ok, true);
  assert.deepEqual(store.loadTask(dupId).doc.labels, LABELS);
  assert.deepEqual(store.loadTask(dupId).doc.captions, CAPTIONS);
  assert.deepEqual(store.loadTask(dupId).doc.refBindings, REF_BINDINGS);
  assert.deepEqual(store.loadTask(dupId).doc.cells, CELLS);
  assert.deepEqual(store.loadTask(dupId).doc.settings, SETTINGS);
  // 改副本的返回值也不影响原任务
  const cp2 = store.loadTask(dupId);
  cp2.doc.labels[0].name = "改副本";
  assert.equal(store.loadTask(dupId).doc.labels[0].name, "obs");
  assert.equal(store.loadTask(id).doc.labels[0].name, "other");
  // 副本自己的修订 1 快照带字段
  assert.deepEqual(rawRev(dupId, 1).labels, LABELS);
  assert.deepEqual(rawRev(dupId, 1).captions, CAPTIONS);
  assert.deepEqual(rawRev(dupId, 1).refBindings, REF_BINDINGS);
  assert.deepEqual(Object.keys(rawTask(dupId)), [
    "schema",
    "language",
    "id",
    "title",
    "revision",
    "savedAt",
    "cells",
    "settings",
    "labels",
    "captions",
    "refBindings",
    "view",
  ]);
});

test("renameTask:只改标题,不丢 labels/captions/refBindings,不产生新修订", () => {
  const id = store.createTask(baseDoc());
  const res = store.renameTask(id, "改名后的 R2.1 任务");
  assert.equal(res.ok, true);
  const lt = store.loadTask(id);
  assert.equal(lt.revision, 1);
  assert.equal(lt.doc.title, "改名后的 R2.1 任务");
  assert.deepEqual(lt.doc.labels, LABELS);
  assert.deepEqual(lt.doc.captions, CAPTIONS);
  assert.deepEqual(lt.doc.refBindings, REF_BINDINGS);
  assert.equal(store.revisions(id).length, 1);
});

/* ================= 5. export 字段顺序 ================= */

test("export 字段顺序:全字段 + view 时严格为契约建议顺序", () => {
  const id = store.createTask(baseDoc());
  const text = store.exportTask(id);
  assert.ok(text.endsWith("\n"));
  const obj = JSON.parse(text);
  assert.deepEqual(Object.keys(obj), R21_EXPORT_KEYS);
  assert.deepEqual(obj.labels, LABELS);
  assert.deepEqual(obj.captions, CAPTIONS);
  assert.deepEqual(obj.refBindings, REF_BINDINGS);
  assert.deepEqual(obj.cells, CELLS);
  assert.deepEqual(obj.settings, SETTINGS);
  assert.deepEqual(obj.view, VIEW);
  // 文本中的出现顺序同样正确(不是对象键序的假象)
  const order = ['"schema"', '"language"', '"id"', '"title"', '"revision"', '"cells"', '"settings"', '"labels"', '"captions"', '"refBindings"', '"view"'].map(
    (k) => text.indexOf(k),
  );
  for (let i = 1; i < order.length; i++) assert.ok(order[i - 1] < order[i], "字段出现顺序应在 " + R21_EXPORT_KEYS[i - 1] + " 之后");
  // 末尾的 view 是顶层键(且不夹带 savedAt)
  assert.ok(text.lastIndexOf('"view": {') > text.lastIndexOf('"refBindings": {'));
  assert.equal(text.includes("savedAt"), false);
  assert.equal(store.exportTask("no-such-id"), null);
});

test("export 无可选字段/无 view/部分字段时:缺省不补键,顺序保持 schema…settings,[labels],[captions],[refBindings],[view]", () => {
  const cases = [
    { name: "仅 labels + view", doc: { cells: [{ id: "a", source: "1" }], labels: clone(LABELS), view: clone(VIEW) }, keys: ["schema", "language", "id", "title", "revision", "cells", "settings", "labels", "view"] },
    { name: "仅 captions(无 view)", doc: { cells: [{ id: "a", source: "1" }], captions: clone(CAPTIONS) }, keys: ["schema", "language", "id", "title", "revision", "cells", "settings", "captions"] },
    { name: "仅 refBindings", doc: { cells: [{ id: "a", source: "1" }], refBindings: clone(REF_BINDINGS) }, keys: ["schema", "language", "id", "title", "revision", "cells", "settings", "refBindings"] },
    {
      name: "labels + refBindings(无 captions) + view",
      doc: { cells: [{ id: "a", source: "1" }], labels: clone(LABELS), refBindings: clone(REF_BINDINGS), view: clone(VIEW) },
      keys: ["schema", "language", "id", "title", "revision", "cells", "settings", "labels", "refBindings", "view"],
    },
    {
      name: "captions + refBindings(无 labels) + view",
      doc: { cells: [{ id: "a", source: "1" }], captions: clone(CAPTIONS), refBindings: clone(REF_BINDINGS), view: clone(VIEW) },
      keys: ["schema", "language", "id", "title", "revision", "cells", "settings", "captions", "refBindings", "view"],
    },
  ];
  for (const c of cases) {
    const id = store.createTask(c.doc);
    const obj = JSON.parse(store.exportTask(id));
    assert.deepEqual(Object.keys(obj), c.keys, c.name);
    // 未提供的可选字段不得被补空
    for (const k of NEW_REF_FIELDS) {
      assert.equal(hasOwn(obj, k), c.keys.indexOf(k) >= 0, c.name + " → " + k);
    }
    const lt = store.loadTask(id);
    for (const k of NEW_REF_FIELDS) {
      assert.equal(hasOwn(lt.doc, k), c.keys.indexOf(k) >= 0, c.name + " loadTask → " + k);
    }
  }
});

/* ================= 6. importCmeasure:新字段 + 重放 ================= */

test("export→import:新字段完整保留、新任务 id、cell/label id 原样保留关系、replay=skipped", () => {
  const srcId = store.createTask(baseDoc({ title: "导入往返" }));
  const text = store.exportTask(srcId);
  const beforeCount = store.listTasks().length;
  const res = store.importCmeasure(text);
  assert.equal(res.ok, true, JSON.stringify(res.errors));
  assert.equal(res.replay, "skipped");
  assert.equal(res.task.replay, "skipped");
  assert.notEqual(res.task.id, srcId);
  assert.equal(res.task.title, "导入往返");
  assert.equal(res.task.revision, 1);
  assert.deepEqual(res.task.cells, CELLS);
  assert.deepEqual(res.task.settings, SETTINGS);
  assert.deepEqual(res.task.labels, LABELS);
  assert.deepEqual(res.task.captions, CAPTIONS);
  assert.deepEqual(res.task.refBindings, REF_BINDINGS);
  assert.deepEqual(res.task.view, VIEW);
  // cellId / labelId 不被重映射
  assert.deepEqual(res.task.labels.map((l) => l.id), [
    "lbl_obs",
    "lbl_fit",
    "lbl_layer_fit",
    "lbl_row_y",
    "lbl_formula_sq",
    "lbl_result_it",
  ]);
  assert.deepEqual(res.task.cells.map((c) => c.id), CELLS.map((c) => c.id));
  for (const binds of Object.values(res.task.refBindings)) {
    for (const b of binds) assert.ok(res.task.labels.some((l) => l.id === b.labelId), "绑定应仍解析到导入副本内标签: " + b.labelId);
  }
  const lt = store.loadTask(res.task.id);
  assert.equal(lt.revision, 1);
  assert.deepEqual(lt.doc.labels, LABELS);
  assert.deepEqual(lt.doc.captions, CAPTIONS);
  assert.deepEqual(lt.doc.refBindings, REF_BINDINGS);
  assert.deepEqual(lt.doc.settings, SETTINGS);
  assert.deepEqual(lt.doc.view, VIEW);
  assert.equal(store.listTasks().length, beforeCount + 1);
  assert.equal(store.loadTask(srcId).revision, 1); // 原任务没有被导入覆盖
  const out = JSON.parse(store.exportTask(res.task.id));
  assert.deepEqual(Object.keys(out), R21_EXPORT_KEYS);
  assert.deepEqual(out.labels, LABELS);
  assert.deepEqual(out.captions, CAPTIONS);
  assert.deepEqual(out.refBindings, REF_BINDINGS);
});

test("importCmeasure + runner 通过:replay=passed,请求仍只含 cells,新字段原样保留", () => {
  const srcId = store.createTask(baseDoc());
  const text = store.exportTask(srcId);
  const calls = [];
  const okRunner = (req) => {
    calls.push(req);
    return JSON.stringify({ ok: true, results: [] });
  };
  const res = store.importCmeasure(text, okRunner);
  assert.equal(res.ok, true, JSON.stringify(res.errors));
  assert.equal(res.replay, "passed");
  assert.equal(res.task.replay, "passed");
  assert.equal(calls.length, 1);
  const req = JSON.parse(calls[0]);
  assert.deepEqual(Object.keys(req), ["op", "language", "cells"]);
  assert.equal(req.op, "run");
  assert.equal(req.language, "0.1");
  assert.deepEqual(req.cells, CELLS.map((c) => ({ id: c.id, source: c.source })));
  for (const k of ["labels", "captions", "refBindings", "settings", "view"]) {
    assert.equal(hasOwn(req, k), false, "重放请求不应夹带 " + k);
  }
  assert.deepEqual(res.task.labels, LABELS);
  assert.deepEqual(res.task.captions, CAPTIONS);
  assert.deepEqual(res.task.refBindings, REF_BINDINGS);
  assert.deepEqual(res.task.settings, SETTINGS);
  assert.deepEqual(res.task.view, VIEW);
  const lt = store.loadTask(res.task.id);
  assert.deepEqual(lt.doc.labels, LABELS);
  assert.deepEqual(lt.doc.captions, CAPTIONS);
  assert.deepEqual(lt.doc.refBindings, REF_BINDINGS);
  assert.deepEqual(rawRev(res.task.id, 1).labels, LABELS);
});

test("importCmeasure + runner 失败:即使新字段齐全也不写存储、不新增任务", () => {
  const srcId = store.createTask(baseDoc());
  const text = store.exportTask(srcId);
  const before = storageDump();
  const beforeList = store.listTasks().length;
  const failRunner = () =>
    JSON.stringify({ ok: false, errors: [{ code: "params", cell: "c_curve", message: "重放失败", hint: "" }] });
  const res = store.importCmeasure(text, failRunner);
  assert.equal(res.ok, false);
  assert.equal(res.errors[0].code, "params");
  assert.equal(res.errors[0].cell, "c_curve");
  assert.deepEqual(storageDump(), before);
  assert.equal(store.listTasks().length, beforeList);
});

test("默认 runner(globalThis.CairnMeasure.runCells)路径也保留新字段", () => {
  const srcId = store.createTask(baseDoc());
  const text = store.exportTask(srcId);
  let called = 0;
  globalThis.CairnMeasure = {
    runCells(req) {
      called += 1;
      const o = JSON.parse(req);
      assert.equal(o.op, "run");
      assert.equal(hasOwn(o, "labels"), false);
      return JSON.stringify({ ok: true, results: [] });
    },
  };
  try {
    const res = store.importCmeasure(text);
    assert.equal(res.ok, true, JSON.stringify(res.errors));
    assert.equal(res.replay, "passed");
    assert.equal(called, 1);
    assert.deepEqual(res.task.labels, LABELS);
    assert.deepEqual(res.task.captions, CAPTIONS);
    assert.deepEqual(res.task.refBindings, REF_BINDINGS);
  } finally {
    delete globalThis.CairnMeasure;
  }
});

test("写路径严格校验:createTask/commitRevision 的可选字段非法抛 TypeError 且不落盘/不改修订", () => {
  const before = storageDump();
  const beforeList = store.listTasks().length;
  const cells = [{ id: "a", source: "1 + 1" }];
  assert.throws(() => store.createTask({ cells, labels: "oops" }), TypeError);
  assert.throws(() => store.createTask({ cells, captions: { a: 7 } }), TypeError);
  assert.throws(() => store.createTask({ cells, refBindings: { "caption:a": [{ name: 7 }] } }), TypeError);
  assert.throws(() => store.createTask({ cells, labels: [{ id: "", name: "x", target: { cellId: "a", kind: "row" } }] }), TypeError);
  assert.deepEqual(storageDump(), before);
  assert.equal(store.listTasks().length, beforeList);
  const id = store.createTask({ cells });
  const afterCreate = storageDump();
  assert.throws(
    () =>
      store.commitRevision(id, 1, {
        cells,
        labels: [{ id: "lbl_x", name: "x", target: { cellId: "a", kind: "nope" } }],
      }),
    TypeError,
  );
  assert.throws(
    () => store.commitRevision(id, 1, { cells, refBindings: { "caption:a": "fit" } }),
    TypeError,
  );
  assert.equal(store.loadTask(id).revision, 1);
  assert.equal(store.loadTask(id).doc.cells[0].source, "1 + 1");
  assert.deepEqual(storageDump(), afterCreate);
});

/* ================= 7. 校验:非法 labels / captions / refBindings ================= */

const GOOD_LABEL = { id: "lbl_x", name: "x", target: { cellId: "c_y", kind: "row" }, origin: "editor" };

function expectImportRejected(label, doc, field, runner) {
  // 夹具缺省只关心可选字段:补上顶层必需字段,避免出现无关的 schema/language 诊断。
  if (doc.schema === undefined) doc.schema = 1;
  if (doc.language === undefined) doc.language = "0.1";
  const before = storageDump();
  let runnerCalls = 0;
  const wrapped = runner || (() => {
    runnerCalls += 1;
    return JSON.stringify({ ok: true, results: [] });
  });
  const res = store.importCmeasure(JSON.stringify(doc), wrapped);
  assert.equal(res.ok, false, label + " 应被拒绝");
  assert.ok(Array.isArray(res.errors) && res.errors.length > 0, label + " 应返回诊断");
  assert.ok(res.errors.every((e) => e.code === "file"), label + " 诊断 code 应均为 file: " + JSON.stringify(res.errors));
  assert.ok(
    res.errors.some((e) => typeof e.message === "string" && e.message.includes(field)),
    label + " 诊断应指向 " + field + ": " + JSON.stringify(res.errors),
  );
  assert.equal(typeof res.errors[0].message, "string");
  assert.equal(runnerCalls, 0, label + " 校验失败时不应调用重放 runner");
  assert.deepEqual(storageDump(), before, label + " 失败时不得改动存储");
}

test("非法 labels(结构/字段/类型/重复 id)全部以 file 诊断拒绝且不落盘", () => {
  const cases = [
    ["labels 非数组(字符串)", "oops"],
    ["labels 非数组(null)", null],
    ["labels 非数组(对象)", { lbl_x: GOOD_LABEL }],
    ["条目为 null", [null]],
    ["条目为空对象", [{}]],
    ["id 空串", [Object.assign({}, GOOD_LABEL, { id: "" })]],
    ["id 非字符串", [Object.assign({}, GOOD_LABEL, { id: 7 })]],
    ["id 缺失", [{ name: "x", target: { cellId: "c_y", kind: "row" } }]],
    ["id 重复", [GOOD_LABEL, Object.assign({}, GOOD_LABEL, { name: "x2" })]],
    ["name 空串", [Object.assign({}, GOOD_LABEL, { name: "" })]],
    ["name 纯空白", [Object.assign({}, GOOD_LABEL, { name: "   " })]],
    ["name 非字符串", [Object.assign({}, GOOD_LABEL, { name: 7 })]],
    ["name 缺失", [{ id: "lbl_x", target: { cellId: "c_y", kind: "row" } }]],
    ["缺 target", [{ id: "lbl_x", name: "x" }]],
    ["target 非对象", [{ id: "lbl_x", name: "x", target: "c_y" }]],
    ["target.cellId 缺失", [{ id: "lbl_x", name: "x", target: { kind: "row" } }]],
    ["target.cellId 非字符串", [{ id: "lbl_x", name: "x", target: { cellId: 7, kind: "row" } }]],
    ["target.kind 非法", [{ id: "lbl_x", name: "x", target: { cellId: "c_y", kind: "bogus" } }]],
    ["target.kind 缺失", [{ id: "lbl_x", name: "x", target: { cellId: "c_y" } }]],
    ["target.kind 非字符串", [{ id: "lbl_x", name: "x", target: { cellId: "c_y", kind: 7 } }]],
    ["target.layerId 非字符串", [{ id: "lbl_x", name: "x", target: { cellId: "c_y", kind: "layer", layerId: 7 } }]],
    ["origin 非字符串", [Object.assign({}, GOOD_LABEL, { origin: 7 })]],
  ];
  for (const [name, labels] of cases) {
    const doc = baseDoc();
    doc.labels = labels;
    expectImportRejected("labels → " + name, doc, "labels");
  }
});

test("非法 captions(非对象/非字符串值)全部以 file 诊断拒绝且不落盘", () => {
  const cases = [
    ["captions 非对象(数组)", []],
    ["captions 非对象(字符串)", "oops"],
    ["captions 非对象(null)", null],
    ["captions 非对象(数字)", 5],
    ["值为数字", { c_obs: 3 }],
    ["值为 null", { c_obs: null }],
    ["值为对象", { c_obs: {} }],
    ["值为数组", { c_obs: ["x"] }],
    ["值为布尔", { c_obs: true }],
  ];
  for (const [name, captions] of cases) {
    const doc = baseDoc();
    doc.captions = captions;
    expectImportRejected("captions → " + name, doc, "captions");
  }
});

test("非法 refBindings(非对象/非数组/坏 token/labelId 类型)全部以 file 诊断拒绝且不落盘", () => {
  const cases = [
    ["refBindings 非对象(数组)", []],
    ["refBindings 非对象(字符串)", "oops"],
    ["refBindings 非对象(null)", null],
    ["块值非数组(对象)", { "caption:c_obs": { name: "fit" } }],
    ["块值非数组(字符串)", { "caption:c_obs": "fit" }],
    ["块值非数组(null)", { "caption:c_obs": null }],
    ["token 为 null", { "caption:c_obs": [null] }],
    ["token 为非对象(数组)", { "caption:c_obs": [["fit"]] }],
    ["token 非对象(字符串)", { "caption:c_obs": ["fit"] }],
    ["token.name 缺失", { "caption:c_obs": [{ labelId: "lbl_fit" }] }],
    ["token.name 非字符串", { "caption:c_obs": [{ name: 7, labelId: "lbl_fit" }] }],
    ["token.labelId 为数字", { "caption:c_obs": [{ name: "fit", labelId: 7 }] }],
    ["token.labelId 为对象", { "caption:c_obs": [{ name: "fit", labelId: {} }] }],
    ["token.labelId 为布尔", { "caption:c_obs": [{ name: "fit", labelId: true }] }],
    ["token.labelId 为数组", { "caption:c_obs": [{ name: "fit", labelId: [] }] }],
    ["混合坏 token", { "caption:c_obs": [{ name: "fit", labelId: "lbl_fit" }, null] }],
  ];
  for (const [name, refBindings] of cases) {
    const doc = baseDoc();
    doc.refBindings = refBindings;
    expectImportRejected("refBindings → " + name, doc, "refBindings");
  }
});

test("多个可选字段同时非法:一次报告全部,均为 file 诊断,不调用 runner、不写存储", () => {
  const doc = baseDoc();
  doc.labels = "oops";
  doc.captions = { c_obs: 3 };
  doc.refBindings = { "caption:c_obs": "bad" };
  const before = storageDump();
  const res = store.importCmeasure(JSON.stringify(doc), () => {
    throw new Error("校验失败时不应调用 runner");
  });
  assert.equal(res.ok, false);
  assert.ok(res.errors.length >= 3, "应至少报告 3 个错误: " + JSON.stringify(res.errors));
  assert.ok(res.errors.every((e) => e.code === "file"));
  const all = res.errors.map((e) => e.message).join("\n");
  assert.ok(all.includes("labels"));
  assert.ok(all.includes("captions"));
  assert.ok(all.includes("refBindings"));
  assert.deepEqual(storageDump(), before);
});

/* ================= 8. 合法失效/孤儿状态 + 读取容错 ================= */

test("失效状态合法:缺省/null/指向不存在标签的 labelId、已删目标、layer 缺 layerId、空 layerId/空 cellId、空绑定块都接受并保留", () => {
  const orphanDoc = {
    schema: 1,
    language: "0.1",
    id: "r21-orphan-state",
    title: "失效与孤儿状态",
    revision: 1,
    cells: [{ id: "c1", source: "1 + 1" }],
    labels: [
      { id: "lbl_alive", name: "alive", target: { cellId: "c1", kind: "result" }, origin: "editor" },
      { id: "lbl_gone_cell", name: "gone", target: { cellId: "c_deleted", kind: "row" }, origin: "editor" },
      { id: "lbl_layer_orphan", name: "孤立图层", target: { cellId: "c_deleted", kind: "layer", layerId: "u_9" }, origin: "editor" },
      { id: "lbl_layer_no_id", name: "无图层ID", target: { cellId: "c1", kind: "layer" }, origin: "editor" },
      { id: "lbl_layer_empty_id", name: "空图层ID", target: { cellId: "c1", kind: "layer", layerId: "" }, origin: "editor" },
      { id: "lbl_empty_cell", name: "缺目标", target: { cellId: "", kind: "row" }, origin: "editor" },
      { id: "lbl_formula_gone", name: "旧公式", target: { cellId: "c_deleted", kind: "formula" } },
    ],
    captions: {
      c_deleted: '已删除行的表注 ref["alive"]',
      c1: "",
    },
    refBindings: {
      "caption:c_deleted": [{ name: "alive", labelId: "lbl_alive" }],
      "src:c1": [
        { name: "missing", labelId: "lbl_missing" },
        { name: "unbound", labelId: null },
        { name: "omitted" },
        { name: "emptystr", labelId: "" },
      ],
      "caption:c_unknown": [],
    },
  };
  const res = store.importCmeasure(JSON.stringify(orphanDoc));
  assert.equal(res.ok, true, JSON.stringify(res.errors));
  assert.deepEqual(res.task.labels, orphanDoc.labels);
  assert.deepEqual(res.task.captions, orphanDoc.captions);
  assert.deepEqual(res.task.refBindings["caption:c_deleted"], [{ name: "alive", labelId: "lbl_alive" }]);
  // 缺省 labelId 规范化为 null(未绑定);空字符串/坏 labelId 原样保留(失效绑定)
  assert.deepEqual(res.task.refBindings["src:c1"], [
    { name: "missing", labelId: "lbl_missing" },
    { name: "unbound", labelId: null },
    { name: "omitted", labelId: null },
    { name: "emptystr", labelId: "" },
  ]);
  assert.deepEqual(res.task.refBindings["caption:c_unknown"], []);
  // 落盘后 loadTask/export 仍保留这些失效状态(不被"修复"或丢弃)
  const lt = store.loadTask(res.task.id);
  assert.deepEqual(lt.doc.labels, orphanDoc.labels);
  assert.deepEqual(lt.doc.refBindings, res.task.refBindings);
  const out = JSON.parse(store.exportTask(res.task.id));
  assert.deepEqual(out.labels, orphanDoc.labels);
  assert.deepEqual(out.refBindings, res.task.refBindings);
  // 失效绑定再导入仍接受
  const res2 = store.importCmeasure(store.exportTask(res.task.id));
  assert.equal(res2.ok, true, JSON.stringify(res2.errors));
  assert.deepEqual(res2.task.refBindings["src:c1"], res.task.refBindings["src:c1"]);
});

test("读取损坏记录:非法形状的可选字段被丢弃、坏条目被过滤,load/export/duplicate 不崩", () => {
  const base = {
    schema: 1,
    language: "0.1",
    id: "corrupt-A",
    title: "损坏记录",
    revision: 1,
    savedAt: 0,
    cells: [{ id: "c1", source: "1 + 1" }],
    settings: {},
  };
  localStorage.setItem(
    "cm:task:corrupt-A",
    JSON.stringify(
      Object.assign({}, base, {
        labels: "oops",
        captions: [1, 2],
        refBindings: { "caption:c1": "fit" },
        view: { cell: "c1", cursor: 0, scroll: 0 },
      }),
    ),
  );
  let lt = store.loadTask("corrupt-A");
  assert.ok(lt, "loadTask 不应因可选字段损坏而返回 null");
  assertNoRefKeys(lt.doc, "损坏记录的可选字段应被忽略");
  assert.deepEqual(lt.doc.cells, base.cells);
  let out = JSON.parse(store.exportTask("corrupt-A"));
  assert.deepEqual(Object.keys(out), OLD_EXPORT_KEYS);
  assertNoRefKeys(out, "损坏记录导出");
  assert.equal(store.duplicateTask("corrupt-A") !== null, true);

  // 部分有效:过滤坏条目,保留可用的
  const validLabel = { id: "lbl_a", name: "a", target: { cellId: "c1", kind: "row" } };
  const dupLabel = { id: "lbl_a", name: "a2", target: { cellId: "c1", kind: "row" } };
  const badLabel = { id: "lbl_bad", name: "bad", target: { cellId: "c1", kind: "bogus" } };
  localStorage.setItem(
    "cm:task:corrupt-B",
    JSON.stringify(
      Object.assign({}, base, {
        id: "corrupt-B",
        labels: [validLabel, null, badLabel, dupLabel, 7],
        captions: { c1: "ok", c2: 7, c3: null, c4: "ok2" },
        refBindings: {
          "src:c1": [{ name: "x", labelId: "lbl_a" }, null, { name: "y", labelId: 5 }, { name: "z" }],
          "caption:c1": "bad",
          "caption:c2": [],
        },
        view: { cell: "c1", cursor: 0, scroll: 0 },
      }),
    ),
  );
  lt = store.loadTask("corrupt-B");
  assert.deepEqual(lt.doc.labels, [validLabel]);
  assert.deepEqual(lt.doc.captions, { c1: "ok", c4: "ok2" });
  assert.deepEqual(lt.doc.refBindings, {
    "src:c1": [
      { name: "x", labelId: "lbl_a" },
      { name: "z", labelId: null },
    ],
    "caption:c2": [],
  });
  out = JSON.parse(store.exportTask("corrupt-B"));
  assert.deepEqual(out.labels, [validLabel]);
  assert.deepEqual(out.captions, { c1: "ok", c4: "ok2" });
  assert.deepEqual(out.refBindings, {
    "src:c1": [
      { name: "x", labelId: "lbl_a" },
      { name: "z", labelId: null },
    ],
    "caption:c2": [],
  });
  // 带损坏字段的副本也能复制(规范化后写入,不再包含坏数据)
  const dupId = store.duplicateTask("corrupt-B");
  assert.equal(typeof dupId, "string");
  assert.deepEqual(store.loadTask(dupId).doc.labels, [validLabel]);
  assert.deepEqual(store.loadTask(dupId).doc.captions, { c1: "ok", c4: "ok2" });
  assert.deepEqual(store.loadTask(dupId).doc.refBindings, lt.doc.refBindings);
});

/* ================= 9. 草稿(draft)保留新字段 ================= */

test("草稿保留 labels/captions/refBindings:与任务/修订相互独立,可清理", () => {
  const id = store.createTask(baseDoc());
  const taskBefore = store.loadTask(id);
  const revsBefore = store.revisions(id);
  const draft = {
    cells: [{ id: "c_d", source: "草稿内容" }],
    labels: clone(LABELS),
    captions: Object.assign({}, clone(CAPTIONS), { c_d: "草稿图注" }),
    refBindings: Object.assign({}, clone(REF_BINDINGS), {
      "caption:c_d": [{ name: "fit", labelId: "lbl_fit" }],
    }),
    view: { cell: "c_d", cursor: 2, scroll: 7 },
    savedAt: 123456789,
  };
  store.saveDraft(id, draft);
  const raw = rawDraft(id);
  assert.deepEqual(Object.keys(raw), ["cells", "savedAt", "labels", "captions", "refBindings", "view"]);
  assert.deepEqual(raw.labels, draft.labels);
  assert.deepEqual(raw.captions, draft.captions);
  assert.deepEqual(raw.refBindings, draft.refBindings);
  const d = store.loadDraft(id);
  assert.deepEqual(Object.keys(d), ["cells", "savedAt", "labels", "captions", "refBindings", "view"]);
  assert.deepEqual(d.cells, draft.cells);
  assert.deepEqual(d.labels, draft.labels);
  assert.deepEqual(d.captions, draft.captions);
  assert.deepEqual(d.refBindings, draft.refBindings);
  assert.deepEqual(d.view, draft.view);
  assert.equal(d.savedAt, 123456789);
  // 草稿不触碰任务与修订
  assert.deepEqual(store.loadTask(id), taskBefore);
  assert.deepEqual(store.revisions(id), revsBefore);
  // 修改 loadDraft 返回值不影响存储
  d.labels[0].name = "被篡改";
  d.captions.c_d = "被篡改";
  d.refBindings["caption:c_d"][0].labelId = null;
  const d2 = store.loadDraft(id);
  assert.equal(d2.labels[0].name, "obs");
  assert.equal(d2.captions.c_d, "草稿图注");
  assert.equal(d2.refBindings["caption:c_d"][0].labelId, "lbl_fit");
  // 成功修订后草稿仍在;清理草稿不影响修订
  const r2 = store.commitRevision(id, 1, { cells: [{ id: "a", source: "2" }], settings: {} });
  assert.equal(r2.ok, true);
  assert.deepEqual(store.loadDraft(id).labels, LABELS);
  assert.equal(store.loadTask(id).revision, 2);
  store.clearDraft(id);
  assert.equal(store.loadDraft(id), null);
  assert.equal(store.loadTask(id).revision, 2);
});

test("草稿:缺省可选字段不补键;坏形状宽容丢弃;显式空字段保留", () => {
  const id = store.createTask(oldDoc());
  store.saveDraft(id, { cells: [{ id: "a", source: "草稿" }], savedAt: 5 });
  let raw = rawDraft(id);
  assert.deepEqual(Object.keys(raw), ["cells", "savedAt"]);
  assertNoRefKeys(raw, "无字段草稿");
  let d = store.loadDraft(id);
  assert.deepEqual(Object.keys(d), ["cells", "savedAt"]);
  assertNoRefKeys(d, "无字段 loadDraft");
  // 坏形状:宽容丢弃该可选字段,其余照常
  store.saveDraft(id, {
    cells: [{ id: "a", source: "草稿" }],
    labels: "oops",
    captions: { a: 7 },
    refBindings: [],
    view: { cell: "a", cursor: 0, scroll: 0 },
  });
  d = store.loadDraft(id);
  assertNoRefKeys(d, "坏形状草稿");
  assert.deepEqual(d.cells, [{ id: "a", source: "草稿" }]);
  assert.deepEqual(d.view, { cell: "a", cursor: 0, scroll: 0 });
  // 显式空字段保留
  store.saveDraft(id, {
    cells: [{ id: "a", source: "草稿" }],
    labels: [],
    captions: {},
    refBindings: {},
    savedAt: 6,
  });
  raw = rawDraft(id);
  assert.deepEqual(Object.keys(raw), ["cells", "savedAt", "labels", "captions", "refBindings"]);
  d = store.loadDraft(id);
  assert.deepEqual(d.labels, []);
  assert.deepEqual(d.captions, {});
  assert.deepEqual(d.refBindings, {});
});

/* ================= 10. 演示文档 ================= */

test("r2.1-demo:结构/首例 5 行/标签(6 类目标)/图注/UI 图层/覆盖 全部符合契约", () => {
  const demo = JSON.parse(readExample("r2.1-demo.cmeasure"));
  assert.equal(demo.schema, 1);
  assert.equal(demo.language, "0.1");
  assert.equal(demo.id, "r21-demo");
  assert.equal(demo.revision, 1);
  assert.equal(typeof demo.title, "string");
  assert.ok(demo.title.length > 0);
  assert.deepEqual(
    demo.cells.map((c) => c.id),
    ["c_y", "c_it", "c_note_data", "c_obs", "c_fit", "c_fitline", "c_model", "c_plot", "c_poles", "c_note_method"],
  );
  assert.equal(new Set(demo.cells.map((c) => c.id)).size, demo.cells.length);
  assert.equal(cellSource(demo, "c_y"), "y = {0,1.1,3.9,_,16.2}");
  assert.equal(cellSource(demo, "c_it"), "it = t in 0..4");
  // 表 label["obs", table[...]](表格标签 obs)
  const obs = cellSource(demo, "c_obs");
  assert.ok(obs.startsWith('label["obs",table[\n'));
  assert.ok(obs.includes("t in 0..4"));
  assert.ok(obs.includes("y[t+1]"));
  // 图 label["fit", scatter[t,y[t+1],it]](图表标签 fit)
  assert.equal(cellSource(demo, "c_fit"), 'label["fit",scatter[t,y[t+1],it]]');
  // 派生曲线:两条曲线覆盖 [0,4]
  assert.equal(cellSource(demo, "c_model"), '# 在 ref["fit"] 的散点上叠加两条连续模型曲线。\nlabel["model",curve[ref["fit"],{t^2,1.01*t^2}]]');
  assert.ok(cellSource(demo, "c_model").includes('curve[ref["fit"],{t^2,1.01*t^2}]'));
  // 独立绘图(选集 0,0.3,1.4,3.14,自适应采样)
  assert.ok(cellSource(demo, "c_plot").includes("plot[{sin[t],cos[t]},t in {0,0.3,1.4,3.14}]"));
  // 1/t 跨零极点
  assert.ok(cellSource(demo, "c_poles").includes("plot[1/t,t in -1..1]"));
  // 纯注释正文 cell
  for (const id of ["c_note_data", "c_note_method"]) {
    const src = cellSource(demo, id).trim();
    assert.ok(src.startsWith("#"), id + " 应为纯注释正文");
    assert.ok(refTokenNames(src).length >= 2, id + " 应含正文引用");
  }
  // 标签:6 类目标齐全,expr 标签与源文 label["名", 一致,层标签指向真实 UI 图层
  assert.equal(demo.labels.length, 9);
  const expectTargets = {
    lbl_obs: { name: "obs", target: { cellId: "c_obs", kind: "table" }, origin: "expr" },
    lbl_fit: { name: "fit", target: { cellId: "c_fit", kind: "chart" }, origin: "expr" },
    lbl_model: { name: "model", target: { cellId: "c_model", kind: "chart" }, origin: "expr" },
    lbl_wave: { name: "wave", target: { cellId: "c_plot", kind: "chart" }, origin: "expr" },
    lbl_pole: { name: "pole", target: { cellId: "c_poles", kind: "chart" }, origin: "expr" },
    lbl_fitline: { name: "fitline", target: { cellId: "c_fitline", kind: "formula" }, origin: "editor" },
    lbl_layer_fit: {
      name: "拟合主曲线",
      target: { cellId: "c_fit", kind: "layer", layerId: "u_1" },
      origin: "editor",
    },
    lbl_row_y: { name: "数据行", target: { cellId: "c_y", kind: "row" }, origin: "editor" },
    lbl_result_it: { name: "迭代结果", target: { cellId: "c_it", kind: "result" }, origin: "editor" },
  };
  assert.deepEqual(demo.labels.map((l) => l.id), Object.keys(expectTargets));
  for (const l of demo.labels) {
    const exp = expectTargets[l.id];
    assert.ok(exp, "未知标签 " + l.id);
    assert.deepEqual(l, Object.assign({ id: l.id }, exp), "标签字段 " + l.id);
    assert.ok(demo.cells.some((c) => c.id === l.target.cellId), "标签目标 cell 应存在: " + l.id);
    if (l.origin === "expr") {
      const targetSrc = cellSource(demo, l.target.cellId);
      assert.ok(
        targetSrc.includes('label["' + l.name + '",'),
        "expr 标签 " + l.name + " 应在 " + l.target.cellId + " 源文有 label 定义",
      );
    }
  }
  // 6 类 target.kind 都有覆盖(row/formula/result/table/chart/layer)
  assert.deepEqual(
    Array.from(new Set(demo.labels.map((l) => l.target.kind))).sort(),
    ["chart", "formula", "layer", "result", "row", "table"],
  );
  // 图注/表注互引:表注引 fit、图注引 obs(接收者原文包含)
  assert.ok(demo.captions.c_obs.includes('曲线见 ref["fit"]'));
  assert.ok(demo.captions.c_fit.includes('数据见 ref["obs"]'));
  assert.ok(demo.captions.c_model.includes('ref["obs"]'));
  assert.ok(demo.captions.c_model.includes('ref["fit"]'));
  assert.ok(demo.captions.c_plot.includes('ref["fit"]'));
  assert.ok(demo.captions.c_poles.includes('ref["obs"]'));
  // scatterUI:fit 的预置 UI 图层 + c_model 的核心层 override(override 必须放在同一 cell 的条目下)
  const fitUI = demo.settings.scatterUI.c_fit;
  assert.equal(fitUI.mode, "formula");
  assert.equal(fitUI.layers.length, 1);
  assert.deepEqual(fitUI.layers[0], {
    id: "u_1",
    name: "拟合主曲线",
    expr: "1.02*t^2",
    color: "#1f6feb",
    style: "solid",
    hidden: false,
  });
  assert.match(fitUI.layers[0].id, /^u_\d+$/);
  assert.equal(demo.settings.scatterUI.c_model.mode, "");
  assert.deepEqual(demo.settings.scatterUI.c_model.layerOverrides, {
    "c_model:curve:0": { name: "模型 A", color: "#059669", style: "dashed" },
  });
  assert.ok(Object.keys(demo.settings.scatterUI.c_model.layerOverrides)[0].startsWith("c_model:curve:"));
  assert.equal(hasOwn(fitUI, "layerOverrides"), false, "核心层 override 不应挂在 fit 条目下");
  for (const cellId of Object.keys(demo.settings.scatterUI)) {
    assert.ok(demo.cells.some((c) => c.id === cellId), "scatterUI 键应为现存 cell: " + cellId);
  }
  assert.deepEqual(demo.view, { cell: null, cursor: 0, scroll: 0 });
  // 所有 captions 键都是现存单元格
  for (const cellId of Object.keys(demo.captions)) {
    assert.ok(demo.cells.some((c) => c.id === cellId), "captions 键应为现存 cell: " + cellId);
  }
});

test("r2.1-demo:refBindings 与文本中全部 ref[...] 精确对齐(顺序、数量、labelId、无漏绑)", () => {
  const demo = JSON.parse(readExample("r2.1-demo.cmeasure"));
  assertBindingsAligned(demo);
  assertAllTokensBound(demo);
  // 明确核对关键块(索引/顺序最容易错的地方)
  assert.deepEqual(
    demo.refBindings["src:c_model"].map((b) => [b.name, b.labelId]),
    [
      ["fit", "lbl_fit"], // 注释里的 ref["fit"]
      ["fit", "lbl_fit"], // 表达式位置 curve[ref["fit"], ...]
    ],
    "c_model 源文的注释与计算引用都按出现顺序绑定",
  );
  assert.deepEqual(
    demo.refBindings["src:c_note_data"].map((b) => [b.name, b.labelId]),
    [
      ["obs", "lbl_obs"],
      ["fit", "lbl_fit"],
      ["model", "lbl_model"],
    ],
  );
  assert.deepEqual(
    demo.refBindings["src:c_note_method"].map((b) => [b.name, b.labelId]),
    [
      ["fitline", "lbl_fitline"],
      ["拟合主曲线", "lbl_layer_fit"],
      ["wave", "lbl_wave"],
      ["pole", "lbl_pole"],
    ],
  );
  assert.deepEqual(
    demo.refBindings["caption:c_obs"].map((b) => [b.name, b.labelId]),
    [
      ["fit", "lbl_fit"],
      ["model", "lbl_model"],
    ],
  );
  assert.deepEqual(
    demo.refBindings["caption:c_fit"].map((b) => [b.name, b.labelId]),
    [
      ["obs", "lbl_obs"],
      ["fitline", "lbl_fitline"],
      ["拟合主曲线", "lbl_layer_fit"],
    ],
  );
  assert.deepEqual(
    demo.refBindings["caption:c_model"].map((b) => [b.name, b.labelId]),
    [
      ["obs", "lbl_obs"],
      ["fit", "lbl_fit"],
      ["wave", "lbl_wave"],
    ],
  );
  assert.deepEqual(demo.refBindings["caption:c_plot"].map((b) => [b.name, b.labelId]), [["fit", "lbl_fit"]]);
  assert.deepEqual(demo.refBindings["caption:c_poles"].map((b) => [b.name, b.labelId]), [["obs", "lbl_obs"]]);
  // 演示文件的每个绑定都解析到现有标签(没有失效绑定)
  for (const binds of Object.values(demo.refBindings)) {
    for (const b of binds) assert.ok(labelById(demo, b.labelId) !== null, "demo 绑定应可解析: " + b.labelId);
  }
  // 每个有 ref token 的文本都有块,且块数恰为有 token 的文本数(8)
  const expectedBlocks = 8;
  assert.equal(Object.keys(demo.refBindings).length, expectedBlocks);
  const textsWithRefs = Object.entries(demo.captions).filter(([, t]) => refTokenNames(t).length > 0).length +
    demo.cells.filter((c) => refTokenNames(c.source).length > 0).length;
  assert.equal(textsWithRefs, expectedBlocks);
});

test("r2.1-demo:runner 重放通过后字段完整往返,导出顺序/绑定保持,可再次导入", () => {
  const text = readExample("r2.1-demo.cmeasure");
  const demo = JSON.parse(text);
  const calls = [];
  const res = store.importCmeasure(text, (req) => {
    calls.push(req);
    return JSON.stringify({ ok: true, results: [] });
  });
  assert.equal(res.ok, true, JSON.stringify(res.errors));
  assert.equal(res.replay, "passed");
  assert.equal(calls.length, 1);
  const req = JSON.parse(calls[0]);
  assert.deepEqual(Object.keys(req), ["op", "language", "cells"]);
  assert.deepEqual(req.cells, demo.cells.map((c) => ({ id: c.id, source: c.source })));
  assert.equal(hasOwn(req, "labels"), false);
  assert.notEqual(res.task.id, demo.id);
  assert.equal(res.task.revision, 1);
  assert.deepEqual(res.task.cells, demo.cells);
  assert.deepEqual(res.task.settings, demo.settings);
  assert.deepEqual(res.task.labels, demo.labels);
  assert.deepEqual(res.task.captions, demo.captions);
  assert.deepEqual(res.task.refBindings, demo.refBindings);
  assert.deepEqual(res.task.view, demo.view);
  // 落盘记录
  const rec = rawTask(res.task.id);
  assert.deepEqual(rec.labels, demo.labels);
  assert.deepEqual(rec.captions, demo.captions);
  assert.deepEqual(rec.refBindings, demo.refBindings);
  assert.deepEqual(rawRev(res.task.id, 1).labels, demo.labels);
  // 导出:字段顺序、内容、绑定对齐全部保持
  const exportedText = store.exportTask(res.task.id);
  const out = JSON.parse(exportedText);
  assert.deepEqual(Object.keys(out), R21_EXPORT_KEYS);
  assert.deepEqual(out.labels, demo.labels);
  assert.deepEqual(out.captions, demo.captions);
  assert.deepEqual(out.refBindings, demo.refBindings);
  assert.deepEqual(out.settings, demo.settings);
  assertBindingsAligned(out);
  assertAllTokensBound(out);
  // 再导入仍为新副本且字段不丢
  const res2 = store.importCmeasure(exportedText);
  assert.equal(res2.ok, true, JSON.stringify(res2.errors));
  assert.equal(res2.replay, "skipped");
  assert.notEqual(res2.task.id, res.task.id);
  assert.deepEqual(res2.task.labels, demo.labels);
  assert.deepEqual(res2.task.captions, demo.captions);
  assert.deepEqual(res2.task.refBindings, demo.refBindings);
  assert.deepEqual(res2.task.settings, demo.settings);
});

test("r2.1-poles:1/t 跨零断线示例文件结构合法、绑定对齐、可导入", () => {
  const text = readExample("r2.1-poles.cmeasure");
  const doc = JSON.parse(text);
  assert.equal(doc.schema, 1);
  assert.equal(doc.language, "0.1");
  assert.equal(doc.id, "r21-poles");
  assert.deepEqual(doc.cells.map((c) => c.id), ["c_g", "c_note_pole", "c_plot_g", "c_plot_mix", "c_note_mix"]);
  assert.equal(cellSource(doc, "c_g"), "g[t] := 1/t");
  assert.ok(cellSource(doc, "c_plot_g").includes("plot[g[t],t in -1..1]"));
  assert.ok(cellSource(doc, "c_plot_mix").includes("plot[{1/t,sin[t]},t in -1..1]"));
  assert.ok(cellSource(doc, "c_plot_g").startsWith('label["g_pole",'));
  assert.ok(cellSource(doc, "c_plot_mix").startsWith('label["mix",'));
  assertBindingsAligned(doc);
  assertAllTokensBound(doc);
  assert.deepEqual(
    doc.refBindings["src:c_note_mix"].map((b) => b.labelId),
    ["lbl_mix"],
  );
  assert.deepEqual(
    doc.refBindings["caption:c_plot_g"].map((b) => b.labelId),
    ["lbl_mix"],
  );
  const res = store.importCmeasure(text, () => JSON.stringify({ ok: true, results: [] }));
  assert.equal(res.ok, true, JSON.stringify(res.errors));
  assert.equal(res.replay, "passed");
  assert.deepEqual(res.task.labels, doc.labels);
  assert.deepEqual(res.task.captions, doc.captions);
  assert.deepEqual(res.task.refBindings, doc.refBindings);
});

test("r2.1-t2-axis:含横轴 t^2 的不可叠加散点,无错误 curve 单元格,可导入", () => {
  const text = readExample("r2.1-t2-axis.cmeasure");
  const doc = JSON.parse(text);
  assert.equal(doc.schema, 1);
  assert.equal(doc.language, "0.1");
  assert.equal(doc.id, "r21-t2-axis");
  assert.equal(cellSource(doc, "c_bad"), 'label["bad",scatter[t^2,y[t+1],it]]');
  assert.equal(cellSource(doc, "c_ok"), 'label["ok",scatter[t,y[t+1],it]]');
  assert.equal(cellSource(doc, "c_curve_ok"), 'label["okcurve",curve[ref["ok"],{t^2}]]');
  // 主 demo 的 bad 单元不叠加曲线(横轴非直接参数 → 文本入口应报 params;演示文件保持无错)
  for (const c of doc.cells) {
    if (c.id === "c_note" || c.id === "c_note_ok") assert.ok(c.source.trim().startsWith("#"));
    else assert.equal(c.source.includes("curve[ref[\"bad\"]"), false, c.id + " 不应真的尝试对 t^2 横轴叠加");
  }
  assertBindingsAligned(doc);
  assertAllTokensBound(doc);
  assert.deepEqual(
    doc.refBindings["caption:c_bad"].map((b) => [b.name, b.labelId]),
    [["ok", "lbl_ok"]],
  );
  const res = store.importCmeasure(text, () => JSON.stringify({ ok: true, results: [] }));
  assert.equal(res.ok, true, JSON.stringify(res.errors));
  assert.deepEqual(res.task.labels, doc.labels);
  assert.deepEqual(res.task.captions, doc.captions);
  assert.deepEqual(res.task.refBindings, doc.refBindings);
});

test("r2.1-bindings:收录 t、(t)、x[t]、t^2、2*t、t+0、cos[t] 与手动点集等 can_curve 变体,可导入", () => {
  const text = readExample("r2.1-bindings.cmeasure");
  const doc = JSON.parse(text);
  assert.equal(doc.schema, 1);
  assert.equal(doc.language, "0.1");
  assert.equal(doc.id, "r21-bindings");
  const sources = Object.fromEntries(doc.cells.map((c) => [c.id, c.source]));
  assert.equal(sources.c_valid, 'label["valid",scatter[t,y[t+1],it]]');
  assert.equal(sources.c_paren, 'label["paren",scatter[(t),y[t+1],it]]');
  assert.equal(sources.c_xindex, 'label["xindex",scatter[x[t],y[t+1],it]]');
  assert.equal(sources.c_square, 'label["square",scatter[t^2,y[t+1],it]]');
  assert.equal(sources.c_twot, 'label["twot",scatter[2*t,y[t+1],it]]');
  assert.equal(sources.c_pluszero, 'label["pluszero",scatter[t+0,y[t+1],it]]');
  assert.equal(sources.c_trig, 'label["trig",scatter[cos[t],sin[t],it]]');
  assert.equal(sources.c_manual, 'label["manual",scatter[{{1, 2}, {2, 4}, {3, 9}}]]');
  assert.equal(sources.c_validcurve, 'label["validcurve",curve[ref["valid"],{0.5*t^2}]]');
  assertBindingsAligned(doc);
  assertAllTokensBound(doc);
  assert.deepEqual(
    doc.refBindings["src:c_validcurve"].map((b) => [b.name, b.labelId]),
    [["valid", "lbl_valid"]],
  );
  const res = store.importCmeasure(text, () => JSON.stringify({ ok: true, results: [] }));
  assert.equal(res.ok, true, JSON.stringify(res.errors));
  assert.deepEqual(res.task.labels, doc.labels);
  assert.deepEqual(res.task.captions, doc.captions);
  assert.deepEqual(res.task.refBindings, doc.refBindings);
});

test("examples/ 下全部 .cmeasure 都能通过结构校验并导入为新副本(旧文件无新键)", () => {
  const dir = path.join(root, "examples");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".cmeasure")).sort();
  assert.ok(files.includes("r2.1-demo.cmeasure"));
  assert.ok(files.includes("r2.1-poles.cmeasure"));
  assert.ok(files.includes("r2.1-t2-axis.cmeasure"));
  assert.ok(files.includes("r2.1-bindings.cmeasure"));
  assert.ok(files.length >= 7, "examples 应含旧样例与 R2.1 新样例: " + files.join(","));
  for (const f of files) {
    const text = fs.readFileSync(path.join(dir, f), "utf8");
    const obj = JSON.parse(text);
    const before = store.listTasks().length;
    const res = store.importCmeasure(text);
    assert.equal(res.ok, true, f + ": " + JSON.stringify(res.errors));
    assert.equal(res.replay, "skipped");
    assert.equal(store.listTasks().length, before + 1);
    assert.notEqual(res.task.id, obj.id);
    for (const k of NEW_REF_FIELDS) {
      assert.equal(hasOwn(res.task, k), hasOwn(obj, k), f + " → " + k + " 存在性应一致");
    }
  }
});

/* ------------------------------ 汇总 ------------------------------ */

console.log(`\ne2e-r21-store 汇总: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
