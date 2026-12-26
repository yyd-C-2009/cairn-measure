// Cairn Measure · 持久化/便携文件功能验收(Node,内存 localStorage 替身)
// 运行: node tests/acceptance/store.mjs
// 覆盖: 旧文档兼容、labels/captions/refBindings 全链保留、修订/恢复/冲突副本/草稿/复制/导出/导入重放。
import fs from "node:fs";
import { ROOT, DEMO_FILE, loadKernel } from "../support/harness.mjs";

let passed = 0, failed = 0;
const failures = [];
function ok(name, cond, detail) {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; failures.push(name); console.error("  FAIL " + name + (detail === undefined ? "" : " — " + String(detail).replace(/\s+/g, " ").slice(0, 600))); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* Node 内存 localStorage 替身(store 只使用 getItem/setItem/removeItem)。 */
const map = new Map();
globalThis.localStorage = {
  getItem: (k) => (map.has(String(k)) ? map.get(String(k)) : null),
  setItem: (k, v) => { map.set(String(k), String(v)); },
  removeItem: (k) => { map.delete(String(k)); },
  clear: () => { map.clear(); },
};
const { store } = await import("../../src/web/js/store.mjs");
const kernel = loadKernel();
const demoText = fs.readFileSync(DEMO_FILE, "utf8");
const oldDoc = {
  title: "旧样例",
  cells: [
    { id: "a", source: "x = 2" },
    { id: "b", source: "x^3" },
  ],
  settings: { uncertaintyDigits: 2, notation: "auto" },
};

/* 1. 旧文档:不补新键,导出形状保持 */
const oldId = store.createTask(oldDoc);
const loadedOld = store.loadTask(oldId);
ok("旧文档 create/load:cell 与 settings 保留,不注入 labels/captions/refBindings",
  loadedOld && eq(loadedOld.doc.cells, oldDoc.cells) && loadedOld.doc.settings.uncertaintyDigits === 2 &&
  !("labels" in loadedOld.doc) && !("captions" in loadedOld.doc) && !("refBindings" in loadedOld.doc), JSON.stringify(loadedOld && loadedOld.doc));
const oldExport = JSON.parse(store.exportTask(oldId));
ok("旧文档导出字段顺序: schema,language,id,title,revision,cells,settings(无新键,view 缺省不写)",
  eq(Object.keys(oldExport), ["schema", "language", "id", "title", "revision", "cells", "settings"]) && oldExport.language === "0.1", Object.keys(oldExport).join(","));

/* 2. 演示文档 import + 真实内核重放 → 全链保留 */
const imported = store.importCmeasure(demoText, (req) => kernel.runCells(req));
ok("demo.cmeasure 导入:真实内核重放通过,新任务 id、修订 1、关系字段深保留",
  imported.ok === true && imported.replay === "passed" && imported.task && imported.task.id !== "demo" &&
  imported.task.revision === 1 && imported.task.labels.length === 9 && Object.keys(imported.task.captions).length === 5 &&
  Object.keys(imported.task.refBindings).length === 8, JSON.stringify({ ok: imported.ok, replay: imported.replay, errs: imported.errors }));
const demoId = imported.task.id;
const demoDoc = store.loadTask(demoId).doc;
ok("导入后 loadTask:labels 9 / captions 5 / refBindings 8 与源文件一致(深拷贝)",
  eq(demoDoc.labels, JSON.parse(demoText).labels) && eq(demoDoc.captions, JSON.parse(demoText).captions) && eq(demoDoc.refBindings, JSON.parse(demoText).refBindings), "field mismatch");
const exported = JSON.parse(store.exportTask(demoId));
const keys = Object.keys(exported);
ok("demo 导出字段顺序: labels/captions/refBindings 在 view 前,全部关系保留",
  eq(keys, ["schema", "language", "id", "title", "revision", "cells", "settings", "labels", "captions", "refBindings", "view"]) &&
  exported.labels.length === 9 && Object.keys(exported.captions).length === 5 && Object.keys(exported.refBindings).length === 8, keys.join(","));
ok("导出再导入(真实内核重放):新副本关系保持、字段相等",
  (() => {
    const again = store.importCmeasure(store.exportTask(demoId), (req) => kernel.runCells(req));
    return again.ok === true && again.replay === "passed" && again.task.id !== demoId && again.task.labels.length === 9 &&
      eq(again.task.captions, demoDoc.captions) && eq(again.task.refBindings, demoDoc.refBindings);
  })(), "reimport failed");

/* 3. 修订 / 恢复 / 冲突副本 / 草稿 / 复制 */
const baseRev = store.loadTask(demoId).revision;
const nextDoc = JSON.parse(JSON.stringify(demoDoc));
nextDoc.labels.push({ id: "lbl_extra", name: "加班", target: { cellId: "c_y", kind: "row" }, origin: "editor" });
nextDoc.captions.c_y = "加注";
const c1 = store.commitRevision(demoId, baseRev, nextDoc);
ok("commitRevision:新修订成功,labels/captions 追加保留", c1.ok === true && c1.revision === baseRev + 1 && store.loadTask(demoId).doc.labels.some((l) => l.id === "lbl_extra") && store.loadTask(demoId).doc.captions.c_y === "加注", JSON.stringify(c1));
const c2 = store.commitRevision(demoId, baseRev, nextDoc);
ok("过期修订提交:conflict + copyId 副本,不改服务端最新修订(含 labels/captions)",
  c2.ok === false && c2.conflict === true && typeof c2.copyId === "string" && store.loadTask(c2.copyId).doc.labels.length === nextDoc.labels.length &&
  store.loadTask(demoId).revision === baseRev + 1 && store.loadTask(demoId).doc.labels.length === nextDoc.labels.length && store.loadTask(demoId).doc.captions.c_y === "加注",
  JSON.stringify({ conflict: c2.conflict, copy: c2.copyId, rev: store.loadTask(demoId).revision, n: store.loadTask(demoId).doc.labels.length }));
const restored = store.restoreRevision(demoId, baseRev);
const afterRestore = store.loadTask(demoId).doc;
ok("restoreRevision:旧修订恢复为下一修订,关系字段随快照恢复(无 lbl_extra / 无 c_y 注)",
  restored.ok === true && restored.revision === baseRev + 2 && afterRestore.labels.length === 9 && !("c_y" in afterRestore.captions), JSON.stringify({ r: restored, l: afterRestore.labels.length }));
const dupId = store.duplicateTask(demoId);
const dupDoc = dupId ? store.loadTask(dupId).doc : null;
ok("duplicateTask:新 id、保留 cell/label id → 关系随副本", dupId && dupId !== demoId && dupDoc && eq(dupDoc.labels, afterRestore.labels) && eq(dupDoc.refBindings, afterRestore.refBindings) && eq(dupDoc.captions, afterRestore.captions), "duplicate mismatch");
store.saveDraft(demoId, { cells: afterRestore.cells, labels: afterRestore.labels, captions: afterRestore.captions, refBindings: afterRestore.refBindings, savedAt: 123 });
const draft = store.loadDraft(demoId);
ok("draft 独立保存并带 labels/captions/refBindings;不覆盖任务修订",
  draft && draft.labels.length === 9 && Object.keys(draft.captions).length === 5 && Object.keys(draft.refBindings).length === 8 && store.loadTask(demoId).revision === restored.revision, JSON.stringify(draft && { l: draft.labels && draft.labels.length }));
store.clearDraft(demoId);
ok("clearDraft 只清草稿", store.loadDraft(demoId) === null && store.loadTask(demoId) !== null);

/* 4. 导入校验:非法 labels/captions/refBindings 拒绝且不落盘;损坏但可恢复的绑定接受 */
const beforeKeys = Array.from(map.keys()).sort().join("|");
function badImport(patch) {
  const d = JSON.parse(demoText);
  Object.assign(d, patch);
  return store.importCmeasure(JSON.stringify(d), null);
}
ok("非法 labels(非数组) → file 错,不写入、不调用重放", (() => { const r = badImport({ labels: "x" }); return r.ok === false && r.errors[0].code === "file" && Array.from(map.keys()).sort().join("|") === beforeKeys; })());
ok("非法 labels 条目(id 重复/kind 未知/captions 非字符串/refBindings 非数组)→ file 错",
  badImport({ labels: [{ id: "a", name: "x", target: { cellId: "c_y", kind: "row" } }, { id: "a", name: "y", target: { cellId: "c_y", kind: "row" } }] }).ok === false &&
  badImport({ labels: [{ id: "a", name: "x", target: { cellId: "c_y", kind: "wat" } }] }).ok === false &&
  badImport({ captions: { c_y: 3 } }).ok === false &&
  badImport({ refBindings: { "caption:c_y": "x" } }).ok === false, "validation missed");
ok("损坏但可恢复:空 cellId/layerId、缺失 layerId、stale labelId、null labelId 均接受并保留",
  (() => {
    const d = JSON.parse(demoText);
    d.labels.push({ id: "lbl_l0", name: "坏图层", target: { cellId: "c_fit", kind: "layer" }, origin: "editor" });
    d.refBindings["caption:c_y"] = [{ name: "旧", labelId: "lbl_stale" }, { name: "空", labelId: null }];
    const r = store.importCmeasure(JSON.stringify(d), null);
    if (!r.ok) return false;
    const ld = store.loadTask(r.task.id).doc;
    return ld.labels.some((l) => l.id === "lbl_l0" && l.target.kind === "layer") && ld.refBindings["caption:c_y"][0].labelId === "lbl_stale" && ld.refBindings["caption:c_y"][1].labelId === null;
  })(), "permissive broken state failed");
ok("导入失败时不调用重放器、不改存储", (() => { let called = 0; const r = store.importCmeasure("{bad json", () => { called++; return "{}"; }); return r.ok === false && called === 0 && r.errors[0].code === "file"; })());
ok("导入重放失败:返回内核诊断,不写入任务", (() => {
  const before = store.listTasks().length;
  const r = store.importCmeasure(demoText, () => JSON.stringify({ ok: false, results: [], errors: [{ code: "params", cell: "c_y", line: 1, col_start: 1, col_end: 2, message: "坏", hint: "" }] }));
  return r.ok === false && r.errors[0].message === "坏" && store.listTasks().length === before;
})());

/* 5. 任务标题/重命名/最近列表 */
const oldT = store.renameTask(oldId, "新标题");
ok("renameTask 更新标题且不改修订", oldT.ok === true && store.loadTask(oldId).doc.title === "新标题" && store.loadTask(oldId).revision === 1, JSON.stringify(oldT));
ok("listTasks 包含 demo 副本与旧任务(最近优先)", store.listTasks().some((t) => t.id === demoId) && store.listTasks().some((t) => t.id === oldId));

console.log(`\n[store] passed ${passed}, failed ${failed}`);
if (failed) { console.error("failures:\n - " + failures.join("\n - ")); process.exit(1); }
