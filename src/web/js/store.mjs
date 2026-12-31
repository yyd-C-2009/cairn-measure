/*
 * Cairn Measure 0.1 · 页面存储 store(src/web/js/store.mjs)
 * =======================================================
 * 实现 CONTRACT.md 第 6 节的 localStorage 存储 API(键前缀 cm:)。
 * 纯 ES Module;不依赖 DOM,只依赖宿主注入的 globalThis.localStorage
 * (浏览器原生,或 Node 测试里的内存替身)。读写都在调用时取 localStorage,
 * 因此可以先 polyfill 再 import。
 *
 * 数据模型
 * --------
 *   cm:index                → [{id,title,revision,savedAt}]  最近优先(数组序)
 *   cm:task:<id>            → 当前成功修订的规范化任务记录:
 *                             {schema:1, language:"0.1", id, title, revision,
 *                              savedAt, cells, settings,
 *                              labels?, captions?, refBindings?, view?}
 *   cm:rev:<id>:<revision>  → 一次成功修订的快照
 *                             {revision, savedAt, title, cells, settings,
 *                              labels?, captions?, refBindings?, view?}
 *   cm:draft:<id>           → 独立草稿 {cells, savedAt,
 *                              labels?, captions?, refBindings?, view?}
 *
 * 约定
 * --------
 *   - revision 从 1 起:createTask 即修订 1;commitRevision 成功 → +1。
 *   - 只保留最近 MAX_REVISIONS(=20) 条修订快照;更旧的快照会被删除。
 *   - revisions(id) 返回最新在前(降序):[{revision,savedAt}]。
 *   - doc 形状:{title?, cells:[{id,source,display?}], settings?,
 *              labels?, captions?, refBindings?, view?}
 *     loadTask 返回 {doc, revision};doc 里带 title 与存在的可选引用字段。
 *   - 草稿(cm:draft:<id>)与任务/修订完全分开,绝不覆盖最近成功修订。
 *   - R2.1 可选顶层字段 labels / captions / refBindings(见 docs/R2.1-CONTRACT.md §2/§9):
 *       只在调用方提供(属性存在且 !== undefined)时出现;缺省时旧记录/旧导出形状不变。
 *       即使在输入中显式给空数组/空对象也会保留(如 labels:[]、captions:{})。
 *       导出 JSON 字段顺序固定:schema,language,id,title,revision,cells,settings,
 *       labels?,captions?,refBindings?,view?;loadTask 的 doc 顺序为
 *       title,cells,settings,labels?,captions?,refBindings?,view?。
 *       写入路径(createTask/commitRevision/importCmeasure)对可选字段做严格校验;
 *       importCmeasure 的非法可选字段以 code "file" 诊断拒绝且不写存储;
 *       读取路径(loadTask/exportTask/restoreRevision/loadDraft/duplicateTask)做防御性规范化:
 *       非法形状的字段/条目被丢弃而不是让页面崩溃。
 *       草稿(saveDraft/loadDraft)不做严格拒绝,只宽容保留合法形状的可选字段。
 *       labels 校验:id 非空且唯一、name 非空、target{cellId 字符串(空串=目标缺失的
 *       损坏态,保留), kind ∈ row|formula|result|table|chart|layer,
 *       layerId? 字符串(空串按缺失处理,保留)}, origin? 字符串。
 *       captions:{cellId: 字符串}。refBindings:{blockKey: [{name: 字符串,
 *       labelId: 字符串|null}]};labelId 缺省按 null(未绑定)规范化。
 *       refBindings 的 labelId 可指向不存在的标签、labels 的 target 可指向已删除的
 *       单元格/图层(失效/孤儿是合法状态,导入不拒绝)。layer kind 缺 layerId / layerId:""
 *       也按“待修复的失效标签”接受并原样保留(轻校验;契约 §2 的“layer 必填 layerId”
 *       是语义有效性,由 refs/前端按失效原因处理;lead 已裁决不因它拒绝导入)。
 *   - commitRevision 做乐观并发检查:baseRevision ≠ 当前 revision → 返回
 *     {ok:false, conflict:true, serverRevision, serverDoc, copyId}
 *     并把提交内容另存为一份新任务副本(copyId,标题带"（冲突副本）"),
 *     服务器上的最新修订保持不动。
 *   - importCmeasure(text, runner?):
 *       1) 结构校验(schema/language/cells/id 唯一非空/source 字符串/
 *          settings/view/display 形状/display.unit 是已知单位且语法合法);
 *       2) 可选重放:runner 是 (requestJson)=>responseJson 的函数;缺省用
 *          globalThis.CairnMeasure?.runCells;取不到就跳过重放(只做结构校验),
 *          返回的 replay 字段为 "skipped"(重放通过为 "passed");
 *       3) 永远生成新的任务 id(同 id / 同名导入都是副本,不覆盖已有任务)。
 *     失败返回 {ok:false, errors:[诊断...]} 且不写入任何存储;绝不抛异常。
 *   - 错误对象形如 {code, cell, line, col_start, col_end, message, hint},
 *     code 取 syntax/undefined/params/dimension/domain/limit/solve/file。
 *
 * 返回约定
 * --------
 *   listTasks()                 → [{id,title,revision,savedAt}]
 *   createTask(doc)             → id:string
 *   loadTask(id)                → {doc, revision} | null
 *   commitRevision(id, base, doc) → {ok:true, revision} |
 *                                   {ok:false, conflict:true, serverRevision,
 *                                    serverDoc, copyId}
 *   revisions(id)               → [{revision,savedAt}] 最新在前,≤20
 *   restoreRevision(id, rev)    → {ok:true, revision} | {ok:false, error, message}
 *   saveDraft(id,draft)         → true
 *   loadDraft(id)               → {cells,view?,savedAt} | null
 *   clearDraft(id)              → true
 *   renameTask(id,title)        → {ok:true,title} | {ok:false, error,message}
 *   duplicateTask(id)           → newId:string | null(原任务不存在时)
 *   exportTask(id)              → .cmeasure 文本 | null
 *   importCmeasure(text,runner?)→ {ok:true, task, replay:"passed"|"skipped"} |
 *                                 {ok:false, errors:[…]}
 *       其中 task = {id,title,revision,cells,settings,
 *                     labels?,captions?,refBindings?,view?,replay}
 */

const PREFIX = "cm:";
const KEY_INDEX = PREFIX + "index";
const KEY_TASK = (id) => PREFIX + "task:" + id;
const KEY_REV = (id, revision) => PREFIX + "rev:" + id + ":" + revision;
const KEY_DRAFT = (id) => PREFIX + "draft:" + id;

const SCHEMA = 1;
const LANGUAGE = "0.1";
const MAX_REVISIONS = 20;
const DEFAULT_TITLE = "未命名任务";
import { CATALOG_ITEMS } from "./catalog.mjs";

/** 已知单位(大小写精确)来自外部语言目录(单一来源);覆盖基础单位与 R4.1 扩展单位。 */
const KNOWN_UNITS = new Set((Array.isArray(CATALOG_ITEMS) ? CATALOG_ITEMS : [])
  .filter((it) => it.kind === "unit" && it.unit)
  .map((it) => it.name));

let idSeq = 0;

/* ============================ 基础工具 ============================ */

function storage() {
  const ls = typeof globalThis !== "undefined" ? globalThis.localStorage : undefined;
  if (!ls) {
    throw new Error("localStorage 不可用:store 需要宿主提供 localStorage 实现");
  }
  return ls;
}

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function has(o, k) {
  return Object.prototype.hasOwnProperty.call(o, k);
}

function clone(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

function readJson(key) {
  let raw;
  try {
    raw = storage().getItem(key);
  } catch (_e) {
    return null;
  }
  if (raw === null || raw === undefined) return null;
  try {
    return JSON.parse(raw);
  } catch (_e) {
    return null;
  }
}

function writeJson(key, value) {
  storage().setItem(key, JSON.stringify(value));
}

function now() {
  return Date.now();
}

function makeDiag(code, message, hint) {
  return {
    code: code || "file",
    cell: "",
    line: 1,
    col_start: 1,
    col_end: 1,
    message: String(message),
    hint: hint === undefined ? "" : String(hint),
  };
}

/* ========================= ID 与索引 ========================= */

function freshTaskId() {
  // 时间戳 + 递增计数 + 随机尾巴,避免同毫秒/同会话碰撞。
  for (;;) {
    idSeq += 1;
    const id =
      "t" +
      now().toString(36) +
      "-" +
      idSeq.toString(36) +
      "-" +
      Math.random().toString(36).slice(2, 8);
    if (readJson(KEY_TASK(id)) === null) return id;
  }
}

function readIndex() {
  const a = readJson(KEY_INDEX);
  if (!Array.isArray(a)) return [];
  return a.filter((e) => isPlainObject(e) && typeof e.id === "string");
}

function writeIndex(index) {
  writeJson(KEY_INDEX, index);
}

function indexUpsertFront(entry) {
  const idx = readIndex().filter((e) => e.id !== entry.id);
  idx.unshift({
    id: entry.id,
    title: entry.title,
    revision: entry.revision,
    savedAt: entry.savedAt,
  });
  writeIndex(idx);
}

/* ========================= 文档规范化 ========================= */

/**
 * 把调用方给的 doc 规范化(只保留契约字段):
 *   {cells:[{id,source,display?}], settings, view?}
 * 形状非法抛 TypeError(createTask/commitRevision 的调用方应保证 doc 合法)。
 */
function normalizeDoc(doc) {
  if (!isPlainObject(doc)) throw new TypeError("doc 必须是对象");
  if (!Array.isArray(doc.cells)) throw new TypeError("doc.cells 必须是数组");
  const cells = [];
  const seen = new Set();
  for (let i = 0; i < doc.cells.length; i++) {
    const c = doc.cells[i];
    if (!isPlainObject(c)) throw new TypeError("doc.cells[" + i + "] 必须是对象");
    if (typeof c.id !== "string" || c.id === "") {
      throw new TypeError("doc.cells[" + i + "].id 必须是非空字符串");
    }
    if (seen.has(c.id)) throw new TypeError("doc.cells 中 id 重复: " + c.id);
    seen.add(c.id);
    if (typeof c.source !== "string") {
      throw new TypeError("doc.cells[" + i + "].source 必须是字符串");
    }
    const out = { id: c.id, source: c.source };
    if (c.display !== undefined) {
      if (!isPlainObject(c.display)) {
        throw new TypeError("doc.cells[" + i + "].display 必须是对象");
      }
      out.display = clone(c.display);
    }
    cells.push(out);
  }
  const settings = isPlainObject(doc.settings) ? clone(doc.settings) : {};
  const result = { cells: cells, settings: settings };
  // R2.1 可选顶层字段:严格校验后深拷贝,字段顺序 labels → captions → refBindings。
  // 调用方未提供(undefined)时一个键也不加,旧文档的规范化形状保持不变。
  const refs = strictRefFields(doc);
  if (refs.labels !== undefined) result.labels = refs.labels;
  if (refs.captions !== undefined) result.captions = refs.captions;
  if (refs.refBindings !== undefined) result.refBindings = refs.refBindings;
  if (doc.view !== undefined) {
    if (!isPlainObject(doc.view)) throw new TypeError("doc.view 必须是对象");
    result.view = clone(doc.view);
  }
  return result;
}

/** 由修订记录构造 loadTask 的 doc 形状(带 title)。 */
function docOfRecord(rec) {
  const doc = { title: rec.title, cells: clone(rec.cells), settings: clone(rec.settings || {}) };
  // 读路径宽容:旧记录无这些键 → 不出现;损坏的可选字段被规范化/丢弃。
  attachRefFields(doc, rec);
  if (rec.view !== undefined) doc.view = clone(rec.view);
  return doc;
}

/** 内部:写一条任务记录 + 修订快照 + 索引(不校验)。 */
function storeNewTask(id, title, docFields, revision, savedAt) {
  const rec = {
    schema: SCHEMA,
    language: LANGUAGE,
    id: id,
    title: title,
    revision: revision,
    savedAt: savedAt,
    cells: docFields.cells,
    settings: docFields.settings,
  };
  attachRefFields(rec, docFields);
  if (docFields.view !== undefined) rec.view = docFields.view;
  writeJson(KEY_TASK(id), rec);
  writeRevisionSnapshot(id, revision, savedAt, rec);
  indexUpsertFront({ id: id, title: title, revision: revision, savedAt: savedAt });
  return rec;
}

function writeRevisionSnapshot(id, revision, savedAt, rec) {
  const snap = {
    revision: revision,
    savedAt: savedAt,
    title: rec.title,
    cells: clone(rec.cells),
    settings: clone(rec.settings || {}),
  };
  attachRefFields(snap, rec);
  if (rec.view !== undefined) snap.view = clone(rec.view);
  writeJson(KEY_REV(id, revision), snap);
  // 只保留最近 20 条修订:修订号连续,删掉刚滑出窗口的那一条即可。
  if (revision > MAX_REVISIONS) {
    storage().removeItem(KEY_REV(id, revision - MAX_REVISIONS));
  }
  return snap;
}

/* ========================= 校验:单位 / 设置 / 视图 / 显示 ========================= */

/**
 * display.unit 语法:空串(无量纲)或 atom (("*"|"/") atom)*,
 * atom = 单位名("^" 整数次幂)?;单位名必须是首版已知单位且大小写精确。
 */
function validUnitString(unit) {
  if (typeof unit !== "string") return false;
  const s = unit.trim();
  if (s === "") return true;
  let i = 0;
  while (i < s.length) {
    const m = /^[A-Za-z]+/.exec(s.slice(i));
    if (!m) return false;
    if (!KNOWN_UNITS.has(m[0])) return false;
    i += m[0].length;
    if (s[i] === "^") {
      i += 1;
      const em = /^-?\d+/.exec(s.slice(i));
      if (!em) return false;
      i += em[0].length;
      const n = Number(em[0]);
      if (!Number.isFinite(n) || Math.abs(n) > 64) return false;
    }
    if (i < s.length) {
      const op = s[i];
      if (op !== "*" && op !== "/") return false;
      i += 1;
      if (i >= s.length) return false;
    }
  }
  return true;
}

function isNonNegInteger(v) {
  return typeof v === "number" && Number.isInteger(v) && v >= 0;
}

function isNonNegNumber(v) {
  return typeof v === "number" && Number.isFinite(v) && v >= 0;
}

/** 校验共享的显示选项字段(settings / display 公用)。返回错误消息数组。 */
function validateDisplayOptions(obj, where, errors) {
  if (has(obj, "uncertaintyDigits")) {
    const v = obj.uncertaintyDigits;
    if (!(typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 3)) {
      errors.push(makeDiag("file", where + ".uncertaintyDigits 必须是 1–3 的整数", "如 2"));
    }
  }
  for (const key of ["notation", "copyFormat", "viewMode"]) {
    if (has(obj, key)) {
      const v = obj[key];
      if (typeof v !== "string" || v === "") {
        errors.push(makeDiag("file", where + "." + key + " 必须是非空字符串", ""));
      }
    }
  }
  for (const key of ["unit", "defaultUnit", "targetUnit"]) {
    if (has(obj, key)) {
      const v = obj[key];
      if (typeof v !== "string" || !validUnitString(v)) {
        errors.push(makeDiag("undefined", where + "." + key + " 含无效单位: " + String(v), "支持 m cm mm kg g s ms 及其乘除与整数幂组合,如 g/cm^3"));
      }
    }
  }
}

function validateDisplay(display, where, errors) {
  if (!isPlainObject(display)) {
    errors.push(makeDiag("file", where + " 必须是对象", "如 {\"unit\":\"cm^3\"}"));
    return;
  }
  validateDisplayOptions(display, where, errors);
}

function validateSettings(settings, errors) {
  if (!isPlainObject(settings)) {
    errors.push(makeDiag("file", "settings 必须是对象", "可省略;如 {\"uncertaintyDigits\":2,\"notation\":\"auto\"}"));
    return;
  }
  validateDisplayOptions(settings, "settings", errors);
}

function validateView(view, errors) {
  if (!isPlainObject(view)) {
    errors.push(makeDiag("file", "view 必须是对象", "可省略;如 {\"cell\":\"c\",\"cursor\":4,\"scroll\":0}"));
    return;
  }
  // app.mjs 的 captureView() 在没有聚焦单元格时会写 cell:null;
  // null 视作「未指定」,不能因此拒绝合法导出的文件。
  if (has(view, "cell") && view.cell !== null && typeof view.cell !== "string") {
    errors.push(makeDiag("file", "view.cell 必须是字符串(单元格 id)或 null", ""));
  }
  if (has(view, "cursor") && !isNonNegInteger(view.cursor)) {
    errors.push(makeDiag("file", "view.cursor 必须是非负整数(从零起的码点偏移)", ""));
  }
  if (has(view, "scroll") && !isNonNegNumber(view.scroll)) {
    errors.push(makeDiag("file", "view.scroll 必须是非负数(像素)", ""));
  }
}

/* ============ R2.1 可选顶层字段:labels / captions / refBindings ============ */

/** 标签 kind 白名单(与 docs/R2.1-CONTRACT.md §2 一致)。 */
const LABEL_KINDS = ["row", "formula", "result", "table", "chart", "layer"];

function isNonEmptyString(v) {
  return typeof v === "string" && v !== "";
}

/** 写自有属性;不用 obj[key]= 是为了避免 JSON 中的 "__proto__" 键改写原型。 */
function setOwn(obj, key, value) {
  Object.defineProperty(obj, key, { value: value, enumerable: true, writable: true, configurable: true });
}

/**
 * 规范化单条标签(宽容):只保留契约字段,形状不对返回 null。
 * 输出字段顺序 id,name,target,origin;target.layerId 仅在非空字符串时保留。
 */
function normalizeLabelEntry(raw) {
  if (!isPlainObject(raw)) return null;
  if (!isNonEmptyString(raw.id)) return null;
  if (typeof raw.name !== "string" || raw.name.trim() === "") return null;
  const t = raw.target;
  if (!isPlainObject(t)) return null;
  // cellId 可为空串(部分/损坏 target 的保留态;由 refs 编号给“标签目标缺少 cellId”);
  // 只有非字符串才丢弃。kind 仍须是 6 类白名单之一。
  if (typeof t.cellId !== "string") return null;
  if (typeof t.kind !== "string" || LABEL_KINDS.indexOf(t.kind) < 0) return null;
  const target = { cellId: t.cellId, kind: t.kind };
  // layerId 字符串原样保留(含空串;D 最终 normalizer 也保留 target 上的字符串 layerId)。
  if (typeof t.layerId === "string") target.layerId = t.layerId;
  const out = { id: raw.id, name: raw.name, target: target };
  if (typeof raw.origin === "string") out.origin = raw.origin;
  return out;
}

/**
 * 宽容规范化 labels:非数组 → null;数组 → 只保留合法条目,重复 id 仅首次生效。
 * 空数组保留为 [];非空但没有任何合法条目 → null(调用方据此把损坏字段整个忽略)。
 */
function normalizeLabelsValue(raw) {
  if (!Array.isArray(raw)) return null;
  if (raw.length === 0) return [];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < raw.length; i++) {
    const e = normalizeLabelEntry(raw[i]);
    if (!e || seen.has(e.id)) continue;
    seen.add(e.id);
    out.push(e);
  }
  return out.length > 0 ? out : null;
}

/**
 * 宽容规范化 captions:{cellId: string};非对象 → null;非字符串值丢弃。
 * 空对象保留为 {};有键但没有任何字符串值 → null(损坏字段忽略)。
 */
function normalizeCaptionsValue(raw) {
  if (!isPlainObject(raw)) return null;
  const keys = Object.keys(raw);
  if (keys.length === 0) return {};
  const out = {};
  let kept = 0;
  for (const k of keys) {
    if (typeof raw[k] === "string") {
      setOwn(out, k, raw[k]);
      kept += 1;
    }
  }
  return kept > 0 ? out : null;
}

/** 规范化单个引用绑定 token:name 字符串;labelId 字符串|null;缺省 labelId 记为 null。 */
function normalizeRefToken(raw) {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.name !== "string") return null;
  if (raw.labelId === undefined || raw.labelId === null) return { name: raw.name, labelId: null };
  if (typeof raw.labelId === "string") return { name: raw.name, labelId: raw.labelId };
  return null;
}

/**
 * 宽容规范化 refBindings:{blockKey: [{name,labelId}]};非对象 → null;坏条目丢弃。
 * 空对象保留为 {};有键但没有任何数组值的块 → null(损坏字段忽略);
 * 合法数组块内的坏 token 被过滤(可能留下空数组,保留块键)。
 */
function normalizeRefBindingsValue(raw) {
  if (!isPlainObject(raw)) return null;
  const keys = Object.keys(raw);
  if (keys.length === 0) return {};
  const out = {};
  let keptBlocks = 0;
  for (const k of keys) {
    const list = raw[k];
    if (!Array.isArray(list)) continue;
    keptBlocks += 1;
    const arr = [];
    for (let i = 0; i < list.length; i++) {
      const tok = normalizeRefToken(list[i]);
      if (tok) arr.push(tok);
    }
    setOwn(out, k, arr);
  }
  return keptBlocks > 0 ? out : null;
}

function validateLabels(labels, errors) {
  if (!Array.isArray(labels)) {
    errors.push(
      makeDiag(
        "file",
        "labels 必须是数组",
        "如 [{\"id\":\"lbl_obs\",\"name\":\"obs\",\"target\":{\"cellId\":\"c1\",\"kind\":\"table\"}}]",
      ),
    );
    return;
  }
  const seen = new Set();
  for (let i = 0; i < labels.length; i++) {
    const raw = labels[i];
    const where = "labels[" + i + "]";
    if (!isPlainObject(raw)) {
      errors.push(makeDiag("file", where + " 必须是对象 {id,name,target}", ""));
      continue;
    }
    if (!isNonEmptyString(raw.id)) {
      errors.push(makeDiag("file", where + ".id 必须是非空字符串", ""));
    } else if (seen.has(raw.id)) {
      errors.push(makeDiag("file", "labels 中标签 id 重复: " + raw.id, "labels 内 id 必须唯一;引用靠 labelId 解析"));
    } else {
      seen.add(raw.id);
    }
    if (typeof raw.name !== "string" || raw.name.trim() === "") {
      errors.push(makeDiag("file", where + ".name 必须是非空字符串", "标签名支持中文、字母、数字、-、_"));
    }
    if (!isPlainObject(raw.target)) {
      errors.push(makeDiag("file", where + ".target 必须是对象 {cellId,kind[,layerId]}", ""));
    } else {
      if (typeof raw.target.cellId !== "string") {
        errors.push(
          makeDiag(
            "file",
            where + ".target.cellId 必须是字符串",
            "空串=目标缺失的损坏/待修复态,保留;指向已删除行的孤儿标签也是合法状态",
          ),
        );
      }
      if (typeof raw.target.kind !== "string" || LABEL_KINDS.indexOf(raw.target.kind) < 0) {
        errors.push(makeDiag("file", where + ".target.kind 必须是 " + LABEL_KINDS.join("|") + " 之一", ""));
      }
      if (raw.target.layerId !== undefined && typeof raw.target.layerId !== "string") {
        errors.push(makeDiag("file", where + ".target.layerId 必须是字符串(可省略;空串按缺失处理并保留)", ""));
      }
    }
    if (raw.origin !== undefined && typeof raw.origin !== "string") {
      errors.push(makeDiag("file", where + ".origin 必须是字符串(expr|editor,可省略)", ""));
    }
  }
}

function validateCaptions(captions, errors) {
  if (!isPlainObject(captions)) {
    errors.push(makeDiag("file", "captions 必须是对象 {cellId: 文本}", "如 {\"c1\":\"图注：数据见 ref[\\\"obs\\\"]\"}"));
    return;
  }
  for (const k of Object.keys(captions)) {
    if (typeof captions[k] !== "string") {
      errors.push(makeDiag("file", "captions[" + JSON.stringify(k) + "] 必须是字符串", ""));
    }
  }
}

function validateRefBindings(refBindings, errors) {
  if (!isPlainObject(refBindings)) {
    errors.push(makeDiag("file", "refBindings 必须是对象 {blockKey: [{name,labelId}]}", ""));
    return;
  }
  for (const k of Object.keys(refBindings)) {
    const list = refBindings[k];
    const where = "refBindings[" + JSON.stringify(k) + "]";
    if (!Array.isArray(list)) {
      errors.push(makeDiag("file", where + " 必须是数组 [{name,labelId}]", "与对应文本中 ref[...] 出现顺序一一对应"));
      continue;
    }
    for (let i = 0; i < list.length; i++) {
      const tok = list[i];
      const tw = where + "[" + i + "]";
      if (!isPlainObject(tok)) {
        errors.push(makeDiag("file", tw + " 必须是对象 {name,labelId}", ""));
        continue;
      }
      if (typeof tok.name !== "string") {
        errors.push(makeDiag("file", tw + ".name 必须是字符串", ""));
      }
      if (tok.labelId !== undefined && tok.labelId !== null && typeof tok.labelId !== "string") {
        errors.push(
          makeDiag("file", tw + ".labelId 必须是字符串或 null(可省略=未绑定)", "指向不存在的标签是合法失效状态,不拒绝"),
        );
      }
    }
  }
}

/**
 * 写路径(createTask/commitRevision/importCmeasure):严格校验可选引用字段,
 * 非法抛 TypeError(与 cells/view 一致;调用方应在写入前完成校验)。
 * 字段缺省(undefined)时不出现在返回对象上;显式空数组/空对象保留。
 */
function strictRefFields(doc) {
  const errors = [];
  if (doc.labels !== undefined) validateLabels(doc.labels, errors);
  if (doc.captions !== undefined) validateCaptions(doc.captions, errors);
  if (doc.refBindings !== undefined) validateRefBindings(doc.refBindings, errors);
  if (errors.length > 0) throw new TypeError(errors.map((e) => e.message).join("；"));
  const out = {};
  if (doc.labels !== undefined) out.labels = normalizeLabelsValue(doc.labels);
  if (doc.captions !== undefined) out.captions = normalizeCaptionsValue(doc.captions);
  if (doc.refBindings !== undefined) out.refBindings = normalizeRefBindingsValue(doc.refBindings);
  return out;
}

/**
 * 读/恢复路径(loadTask/exportTask/restoreRevision/loadDraft):宽容规范化,
 * 非法形状丢弃字段或条目,不抛异常、不让页面崩。字段缺省时不出现在 out 上。
 */
function lenientRefFields(src) {
  const out = {};
  if (!isPlainObject(src)) return out;
  if (src.labels !== undefined) {
    const v = normalizeLabelsValue(src.labels);
    if (v !== null) out.labels = v;
  }
  if (src.captions !== undefined) {
    const v = normalizeCaptionsValue(src.captions);
    if (v !== null) out.captions = v;
  }
  if (src.refBindings !== undefined) {
    const v = normalizeRefBindingsValue(src.refBindings);
    if (v !== null) out.refBindings = v;
  }
  return out;
}

/** 把 src 的 labels/captions/refBindings(若存在)按固定顺序附到 target(深拷贝)。 */
function attachRefFields(target, src) {
  const f = lenientRefFields(src);
  if (f.labels !== undefined) target.labels = f.labels;
  if (f.captions !== undefined) target.captions = f.captions;
  if (f.refBindings !== undefined) target.refBindings = f.refBindings;
  return target;
}

/* ========================= 导入:校验 ========================= */

/**
 * 结构校验。成功返回 null(无错误),失败返回错误数组(≥1)。
 * 任何错误都不改变存储。
 */
function validateCmeasure(data) {
  const errors = [];
  if (!isPlainObject(data)) {
    return [makeDiag("file", "导入内容的顶层必须是 JSON 对象", "")];
  }
  if (data.schema !== SCHEMA) {
    errors.push(makeDiag("file", "不支持的 schema: " + String(data.schema) + "(本版本只支持 schema === 1)", "请使用 Cairn Measure 0.1 导出的 .cmeasure 文件"));
  }
  if (data.language !== LANGUAGE) {
    errors.push(makeDiag("file", "不支持的语言版本 language: " + String(data.language) + "(本版本只支持 \"0.1\")", "新版本文件请只读查看并取回源码"));
  }
  if (typeof data.id !== "undefined" && (typeof data.id !== "string" || data.id === "")) {
    errors.push(makeDiag("file", "顶层 id 必须是非空字符串", ""));
  }
  if (typeof data.title !== "undefined" && typeof data.title !== "string") {
    errors.push(makeDiag("file", "title 必须是字符串", ""));
  }
  if (typeof data.revision !== "undefined" && !isNonNegInteger(data.revision)) {
    errors.push(makeDiag("file", "revision 必须是非负整数", ""));
  }
  if (!Array.isArray(data.cells)) {
    errors.push(makeDiag("file", "缺少 cells 数组", "cells 是单元格数组,决定顺序"));
    // cells 都不存在时后续校验没有意义,但其它字段仍可继续报错
  } else {
    const seen = new Set();
    for (let i = 0; i < data.cells.length; i++) {
      const c = data.cells[i];
      const where = "cells[" + i + "]";
      if (!isPlainObject(c)) {
        errors.push(makeDiag("file", where + " 必须是对象 {id,source}", ""));
        continue;
      }
      if (typeof c.id !== "string" || c.id === "") {
        errors.push(makeDiag("file", where + ".id 必须是非空字符串", ""));
      } else if (seen.has(c.id)) {
        errors.push(makeDiag("file", "单元格 id 重复: " + c.id, "任务内 id 必须唯一"));
      } else {
        seen.add(c.id);
      }
      if (typeof c.source !== "string") {
        errors.push(makeDiag("file", where + ".source 必须是字符串", ""));
      }
      if (has(c, "display")) validateDisplay(c.display, where + ".display", errors);
    }
  }
  if (has(data, "settings")) validateSettings(data.settings, errors);
  if (has(data, "view")) validateView(data.view, errors);
  // R2.1 可选顶层字段:轻校验;任何错误都是 code "file",且调用方在写入前返回。
  // 引用指向不存在的标签 / 标签指向已删除的单元格或图层 → 合法失效状态,不拒绝。
  if (has(data, "labels")) validateLabels(data.labels, errors);
  if (has(data, "captions")) validateCaptions(data.captions, errors);
  if (has(data, "refBindings")) validateRefBindings(data.refBindings, errors);
  return errors.length > 0 ? errors : null;
}

/** 把内核/响应里的 errors 规范成诊断对象数组(导入失败时返回)。 */
function normalizeErrors(errors) {
  const out = [];
  if (!Array.isArray(errors)) return out;
  for (const e of errors) {
    if (isPlainObject(e)) {
      out.push({
        code: typeof e.code === "string" ? e.code : "file",
        cell: typeof e.cell === "string" ? e.cell : "",
        line: typeof e.line === "number" ? e.line : 1,
        col_start: typeof e.col_start === "number" ? e.col_start : 1,
        col_end: typeof e.col_end === "number" ? e.col_end : 1,
        message: typeof e.message === "string" ? e.message : "重放失败",
        hint: typeof e.hint === "string" ? e.hint : "",
      });
    } else {
      out.push(makeDiag("file", String(e), ""));
    }
  }
  return out;
}

/** 取重放函数:显式传入优先;否则 window.CairnMeasure?.runCells;没有则 null。 */
function resolveRunner(runner) {
  let chosen = runner;
  if (chosen === undefined) {
    const g = typeof globalThis !== "undefined" ? globalThis : undefined;
    const cm = g && g.CairnMeasure;
    chosen = cm && typeof cm.runCells === "function" ? cm.runCells : undefined;
  }
  if (typeof chosen !== "function") return null;
  if (runner !== undefined) return chosen;
  // 取的是 window.CairnMeasure.runCells:用 CairnMeasure 作为 this 调用更安全
  return (req) => chosen.call(globalThis.CairnMeasure, req);
}

/* ========================= store 实现 ========================= */

export const store = {
  /** 本地最近列表:最近优先(数组序),只含摘要字段。 */
  listTasks() {
    return readIndex().map((e) => ({
      id: e.id,
      title: typeof e.title === "string" ? e.title : DEFAULT_TITLE,
      revision: typeof e.revision === "number" ? e.revision : 0,
      savedAt: typeof e.savedAt === "number" ? e.savedAt : 0,
    }));
  },

  /**
   * 建任务:写入修订 1 及首条修订快照。
   * doc={cells:[{id,source,display?}],settings?,view?,title?};返回新 id。
   */
  createTask(doc) {
    const nd = normalizeDoc(doc);
    const id = freshTaskId();
    const title =
      isPlainObject(doc) && typeof doc.title === "string" && doc.title.trim() !== ""
        ? doc.title
        : DEFAULT_TITLE;
    const t = now();
    storeNewTask(id, title, nd, 1, t);
    return id;
  },

  /** 读当前成功修订:{doc:{title,cells,settings,view?}, revision} | null。 */
  loadTask(id) {
    const rec = readJson(KEY_TASK(id));
    if (!isPlainObject(rec)) return null;
    if (!Array.isArray(rec.cells)) return null;
    return {
      doc: docOfRecord(rec),
      revision: rec.revision,
    };
  },

  /**
   * 提交一次成功修订(乐观并发检查)。
   * baseRevision === 当前 revision → 写入新修订并返回 {ok:true, revision}。
   * 否则 → {ok:false, conflict:true, serverRevision, serverDoc, copyId},
   * 并把这批内容另存为独立的新任务副本 copyId(不改动服务端最新修订)。
   */
  commitRevision(id, baseRevision, doc) {
    const rec = readJson(KEY_TASK(id));
    if (!isPlainObject(rec) || !Array.isArray(rec.cells)) {
      return { ok: false, conflict: false, error: "not_found", message: "任务不存在: " + id };
    }
    if (Number(baseRevision) !== rec.revision) {
      // 冲突:保留副本。副本是一份全新的任务(新 id,修订 1),原任务与最新修订不动。
      const nd = normalizeDoc(doc);
      const copyId = freshTaskId();
      const title = (rec.title || DEFAULT_TITLE) + "（冲突副本）";
      const t = now();
      storeNewTask(copyId, title, nd, 1, t);
      return {
        ok: false,
        conflict: true,
        serverRevision: rec.revision,
        serverDoc: docOfRecord(rec),
        copyId: copyId,
        message: "基础修订 " + String(baseRevision) + " 已过期,当前为 " + String(rec.revision) + ";你的内容已保存为副本 " + copyId,
      };
    }
    const nd = normalizeDoc(doc);
    const next = rec.revision + 1;
    const t = now();
    const newRec = {
      schema: SCHEMA,
      language: LANGUAGE,
      id: rec.id,
      title: rec.title,
      revision: next,
      savedAt: t,
      cells: nd.cells,
      settings: nd.settings,
    };
    attachRefFields(newRec, nd);
    if (nd.view !== undefined) newRec.view = nd.view;
    writeJson(KEY_TASK(id), newRec);
    writeRevisionSnapshot(id, next, t, newRec);
    indexUpsertFront({ id: id, title: rec.title, revision: next, savedAt: t });
    return { ok: true, revision: next };
  },

  /** 修订列表(最多 20 条,最新在前):[{revision,savedAt}]。 */
  revisions(id) {
    const rec = readJson(KEY_TASK(id));
    if (!isPlainObject(rec) || typeof rec.revision !== "number") return [];
    const out = [];
    for (let r = rec.revision; r >= 1 && r > rec.revision - MAX_REVISIONS; r--) {
      const snap = readJson(KEY_REV(id, r));
      if (isPlainObject(snap)) {
        out.push({ revision: snap.revision, savedAt: snap.savedAt });
      }
    }
    return out;
  },

  /**
   * 恢复旧版:读取旧修订快照的内容,作为当前最新修订的下一个修订提交
   * (revision = 当前 + 1,而不是回到旧编号)。返回 {ok:true, revision}。
   */
  restoreRevision(id, revision) {
    const rec = readJson(KEY_TASK(id));
    if (!isPlainObject(rec) || !Array.isArray(rec.cells)) {
      return { ok: false, error: "not_found", message: "任务不存在: " + id };
    }
    const snap = readJson(KEY_REV(id, revision));
    if (!isPlainObject(snap) || !Array.isArray(snap.cells)) {
      return { ok: false, error: "revision_not_found", message: "修订不存在: " + id + " #" + revision };
    }
    const next = rec.revision + 1;
    const t = now();
    const newRec = {
      schema: SCHEMA,
      language: LANGUAGE,
      id: rec.id,
      title: rec.title,
      revision: next,
      savedAt: t,
      cells: clone(snap.cells),
      settings: clone(isPlainObject(snap.settings) ? snap.settings : {}),
    };
    // 旧快照没有这些键 → 恢复后也不出现(字段是修订内容的一部分,不是当前态的粘滞项)。
    attachRefFields(newRec, snap);
    if (snap.view !== undefined) newRec.view = clone(snap.view);
    writeJson(KEY_TASK(id), newRec);
    writeRevisionSnapshot(id, next, t, newRec);
    indexUpsertFront({ id: id, title: rec.title, revision: next, savedAt: t });
    return { ok: true, revision: next };
  },

  /**
   * 草稿:独立键 cm:draft:<id>,绝不触碰任务记录或修订快照。
   * draft={cells,view?,savedAt?};savedAt 缺省补 now()。
   */
  saveDraft(id, draft) {
    if (!isPlainObject(draft)) throw new TypeError("draft 必须是对象");
    const stored = {
      cells: Array.isArray(draft.cells) ? clone(draft.cells) : [],
      savedAt: typeof draft.savedAt === "number" ? draft.savedAt : now(),
    };
    // R2.1:草稿也保留 labels/captions/refBindings(可选;宽容规范化,坏形状丢弃该字段)。
    attachRefFields(stored, draft);
    if (draft.view !== undefined) stored.view = clone(draft.view);
    writeJson(KEY_DRAFT(id), stored);
    return true;
  },

  /** 读草稿:{cells,view?,savedAt} | null。 */
  loadDraft(id) {
    const d = readJson(KEY_DRAFT(id));
    if (!isPlainObject(d) || !Array.isArray(d.cells)) return null;
    const out = { cells: clone(d.cells), savedAt: d.savedAt };
    attachRefFields(out, d);
    if (d.view !== undefined) out.view = clone(d.view);
    return out;
  },

  /** 放弃草稿(删除草稿记录);成功修订不受影响。 */
  clearDraft(id) {
    storage().removeItem(KEY_DRAFT(id));
    return true;
  },

  /** 重命名任务(只改元数据;不改 revision,更新 savedAt 并移到最近列表最前)。 */
  renameTask(id, title) {
    const rec = readJson(KEY_TASK(id));
    if (!isPlainObject(rec)) {
      return { ok: false, error: "not_found", message: "任务不存在: " + id };
    }
    const t = typeof title === "string" && title.trim() !== "" ? title.trim() : DEFAULT_TITLE;
    rec.title = t;
    rec.savedAt = now();
    writeJson(KEY_TASK(id), rec);
    indexUpsertFront({ id: id, title: t, revision: rec.revision, savedAt: rec.savedAt });
    return { ok: true, title: t };
  },

  /**
   * 复制为新实验:换新 id、标题加 "（副本）"、修订从 1 重新开始;
   * 原任务及其修订保留不变。返回新 id(原任务不存在时返回 null)。
   */
  duplicateTask(id) {
    const rec = readJson(KEY_TASK(id));
    if (!isPlainObject(rec) || !Array.isArray(rec.cells)) return null;
    const nd = normalizeDoc(docOfRecord(rec));
    const newId = freshTaskId();
    const t = now();
    storeNewTask(newId, (rec.title || DEFAULT_TITLE) + "（副本）", nd, 1, t);
    return newId;
  },

  /**
   * 导出 .cmeasure 文本:UTF-8 JSON(2 空格缩进)。
   * 字段:schema,language,id,title,revision,cells,settings,view?;
   * 不含 savedAt、令牌、路径或任何运行时对象。
   */
  exportTask(id) {
    const rec = readJson(KEY_TASK(id));
    if (!isPlainObject(rec) || !Array.isArray(rec.cells)) return null;
    const out = {
      schema: SCHEMA,
      language: LANGUAGE,
      id: rec.id,
      title: rec.title || DEFAULT_TITLE,
      revision: rec.revision,
      cells: rec.cells,
      settings: isPlainObject(rec.settings) ? rec.settings : {},
    };
    // 字段顺序:schema,language,id,title,revision,cells,settings,
    //          labels?,captions?,refBindings?,view?。
    attachRefFields(out, rec);
    if (rec.view !== undefined) out.view = rec.view;
    return JSON.stringify(out, null, 2) + "\n";
  },

  /**
   * 导入 .cmeasure 文本:先校验再(可选)重放,成功后作为新任务副本加入本地。
   * 失败不写入任何数据、不破坏已打开任务;任何输入都不抛出异常。
   * runner 可选:(requestJson)=>responseJson;默认 window.CairnMeasure.runCells。
   */
  importCmeasure(text, runner) {
    try {
      return importCmeasureInternal(text, runner);
    } catch (e) {
      return {
        ok: false,
        errors: [makeDiag("file", "导入失败: " + (e && e.message ? e.message : String(e)), "")],
      };
    }
  },
};

/** importCmeasure 的实现体(所有校验在写入之前完成)。 */
function importCmeasureInternal(text, runner) {
  if (typeof text !== "string") {
    return { ok: false, errors: [makeDiag("file", "导入内容必须是字符串", "")] };
  }
  // 容忍 UTF-8 BOM
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  let data;
  try {
    data = JSON.parse(body);
  } catch (e) {
    return {
      ok: false,
      errors: [makeDiag("file", "导入内容不是有效的 JSON: " + (e && e.message ? e.message : String(e)), "请检查文件是否损坏或被截断")],
    };
  }
  const errors = validateCmeasure(data);
  if (errors) return { ok: false, errors };

  // 可选重放:不可用则跳过(仅结构校验),返回时标注 replay:"skipped"。
  const run = resolveRunner(runner);
  let replay = "skipped";
  if (run) {
    const req = {
      op: "run",
      language: LANGUAGE,
      cells: data.cells.map((c) => ({ id: c.id, source: c.source })),
    };
    // R3.1:文档 settings.datasets 随重放请求发送,自定义数据集文档导入时能真实重放
    if (data.settings && isPlainObject(data.settings.datasets) && Object.keys(data.settings.datasets).length > 0) {
      req.datasets = clone(data.settings.datasets);
    }
    let responseText;
    try {
      responseText = run(JSON.stringify(req));
    } catch (e) {
      return {
        ok: false,
        errors: [makeDiag("file", "重放校验执行失败: " + (e && e.message ? e.message : String(e)), "")],
      };
    }
    let response;
    try {
      response = JSON.parse(responseText);
    } catch (_e) {
      return { ok: false, errors: [makeDiag("file", "重放校验的响应不是合法 JSON", "")] };
    }
    if (!isPlainObject(response) || response.ok !== true) {
      const errs = normalizeErrors(response && response.errors);
      return {
        ok: false,
        errors: errs.length > 0 ? errs : [makeDiag("file", "重放校验失败", "导入内容在内核中无法通过")],
      };
    }
    replay = "passed";
  }

  // 校验与重放都通过后才写入:一律新建任务 id(同 id / 同名均是副本)。
  const id = freshTaskId();
  const title =
    typeof data.title === "string" && data.title.trim() !== "" ? data.title : DEFAULT_TITLE;
  // R2.1:可选引用字段原样保留;重放请求仍只发 cells(与旧行为一致),
  // 新任务保留 cellId / labelId 所以关系继续指向副本内的同一对象。
  const ndInput = {
    cells: data.cells,
    settings: isPlainObject(data.settings) ? data.settings : {},
    view: data.view,
  };
  if (data.labels !== undefined) ndInput.labels = data.labels;
  if (data.captions !== undefined) ndInput.captions = data.captions;
  if (data.refBindings !== undefined) ndInput.refBindings = data.refBindings;
  const nd = normalizeDoc(ndInput);
  const t = now();
  const rec = storeNewTask(id, title, nd, 1, t);
  const task = {
    id: id,
    title: title,
    revision: rec.revision,
    cells: clone(nd.cells),
    settings: clone(nd.settings),
  };
  attachRefFields(task, nd);
  if (nd.view !== undefined) task.view = clone(nd.view);
  task.replay = replay;
  return { ok: true, task: task, replay: replay };
}
