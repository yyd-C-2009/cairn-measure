/*
 * Cairn Measure · 外部功能目录加载与校验(catalog.mjs)
 * --------------------------------------------------
 * 唯一数据源:src/web/config/language-catalog.json(带版本号纯数据,不执行脚本)。
 *  - 同步 API 需要立即可用的目录;模块在初始化时读取一次 JSON:
 *      Node 测试:通过 node:fs 读取同目录相对配置(不访问 DOM);
 *      静态 HTTP 浏览器:fetch ../config/language-catalog.json(不依赖构建步骤)。
 *  - 读取失败/JSON 解析失败/字段缺失/重复 id/别名冲突/无效引用都产生明确诊断
 *    (CATALOG_DIAGNOSTICS),调用方(F1/补全/详情)仍可继续工作;计算完全由内核负责。
 *  - 本模块不访问 DOM,不在顶层操作 document/window;可在 Node 直接 import 做测试。
 *  - validateCatalog(raw) 导出为纯函数,便于验收测试构造坏配置。
 */

const CATALOG_REL = "../config/language-catalog.json";
const CATALOG_DISPLAY_PATH = "src/web/config/language-catalog.json";

export const CATALOG_KINDS = Object.freeze([
  "function", "constant", "keyword", "syntax", "type", "attribute", "option", "unit",
]);

const ROOT_KEYS = new Set(["version", "language", "title", "description", "categories", "items"]);
const CATEGORY_KEYS = new Set(["id", "label", "description"]);
const ITEM_KEYS = new Set([
  "id", "category", "kind", "name", "title", "aliases", "keywords", "kindLabel", "typeLabel",
  "signatures", "params", "returns", "summary", "insert", "dependencies", "examples", "related",
  "options", "limits", "resultAttributes", "appliesTo", "unit", "shadowable",
]);
const PARAM_KEYS = new Set(["name", "type", "required", "description"]);
const EXAMPLE_KEYS = new Set(["title", "setup", "code", "result", "note", "datasets"]);
const OPTION_KEYS = new Set(["name", "signature", "type", "required", "default", "description"]);
const RESULT_ATTR_KEYS = new Set(["name", "type", "description"]);
const UNIT_KEYS = new Set(["factor", "base", "label"]);

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isStr = (v) => typeof v === "string";
const isNonEmptyStr = (v) => typeof v === "string" && v.trim() !== "";
const isStrArray = (v) => Array.isArray(v) && v.every((x) => typeof x === "string");
const tokenOf = (s) => String(s).trim().toLowerCase();

function diag(level, code, message, extra) {
  return Object.assign({ level, code, message }, extra || {});
}

function checkKeys(obj, allowed, path, errs, code = "schema") {
  for (const k of Object.keys(obj)) {
    if (!allowed.has(k)) errs.push(diag("error", code, `${path} 含未知字段「${k}」`, { path: `${path}.${k}` }));
  }
}

function validateParam(raw, path, errs) {
  if (!isObj(raw)) {
    errs.push(diag("error", "schema", `${path} 必须是对象`, { path }));
    return null;
  }
  checkKeys(raw, PARAM_KEYS, path, errs);
  if (!isNonEmptyStr(raw.name)) errs.push(diag("error", "schema", `${path}.name 必须是非空字符串`, { path: `${path}.name` }));
  if (!isNonEmptyStr(raw.description)) errs.push(diag("error", "schema", `${path}.description 必须是非空字符串`, { path: `${path}.description` }));
  if (typeof raw.required !== "boolean") errs.push(diag("error", "schema", `${path}.required 必须是布尔值`, { path: `${path}.required` }));
  if (raw.type !== undefined && !isNonEmptyStr(raw.type)) errs.push(diag("error", "schema", `${path}.type 必须是非空字符串`, { path: `${path}.type` }));
  return {
    name: String(raw.name || ""),
    type: raw.type === undefined ? "" : String(raw.type),
    required: raw.required === true,
    description: String(raw.description || ""),
  };
}

function validateOption(raw, path, errs) {
  if (!isObj(raw)) {
    errs.push(diag("error", "schema", `${path} 必须是对象`, { path }));
    return null;
  }
  checkKeys(raw, OPTION_KEYS, path, errs);
  if (!isNonEmptyStr(raw.name)) errs.push(diag("error", "schema", `${path}.name 必须是非空字符串`, { path: `${path}.name` }));
  if (!isNonEmptyStr(raw.description)) errs.push(diag("error", "schema", `${path}.description 必须是非空字符串`, { path: `${path}.description` }));
  for (const k of ["signature", "type", "default"]) {
    if (raw[k] !== undefined && !isStr(raw[k])) errs.push(diag("error", "schema", `${path}.${k} 必须是字符串`, { path: `${path}.${k}` }));
  }
  if (raw.required !== undefined && typeof raw.required !== "boolean") {
    errs.push(diag("error", "schema", `${path}.required 必须是布尔值`, { path: `${path}.required` }));
  }
  const out = { name: String(raw.name || ""), description: String(raw.description || "") };
  for (const k of ["signature", "type", "default"]) if (raw[k] !== undefined) out[k] = String(raw[k]);
  if (raw.required !== undefined) out.required = raw.required === true;
  return out;
}

function validateResultAttr(raw, path, errs) {
  if (!isObj(raw)) {
    errs.push(diag("error", "schema", `${path} 必须是对象`, { path }));
    return null;
  }
  checkKeys(raw, RESULT_ATTR_KEYS, path, errs);
  if (!isNonEmptyStr(raw.name)) errs.push(diag("error", "schema", `${path}.name 必须是非空字符串`, { path: `${path}.name` }));
  if (!isNonEmptyStr(raw.description)) errs.push(diag("error", "schema", `${path}.description 必须是非空字符串`, { path: `${path}.description` }));
  if (raw.type !== undefined && !isStr(raw.type)) errs.push(diag("error", "schema", `${path}.type 必须是字符串`, { path: `${path}.type` }));
  const out = { name: String(raw.name || ""), description: String(raw.description || "") };
  if (raw.type !== undefined) out.type = String(raw.type);
  return out;
}

function validateExample(raw, path, errs) {
  if (!isObj(raw)) {
    errs.push(diag("error", "schema", `${path} 必须是对象`, { path }));
    return null;
  }
  checkKeys(raw, EXAMPLE_KEYS, path, errs);
  if (!isNonEmptyStr(raw.code)) errs.push(diag("error", "schema", `${path}.code 必须是非空字符串`, { path: `${path}.code` }));
  for (const k of ["title", "result", "note"]) {
    if (raw[k] !== undefined && !isStr(raw[k])) errs.push(diag("error", "schema", `${path}.${k} 必须是字符串`, { path: `${path}.${k}` }));
  }
  if (raw.setup !== undefined && !isStrArray(raw.setup)) {
    errs.push(diag("error", "schema", `${path}.setup 必须是字符串数组`, { path: `${path}.setup` }));
  }
  if (raw.datasets !== undefined && !isObj(raw.datasets)) {
    errs.push(diag("error", "schema", `${path}.datasets 必须是对象`, { path: `${path}.datasets` }));
  }
  const out = { code: String(raw.code || "") };
  for (const k of ["title", "result", "note"]) if (raw[k] !== undefined) out[k] = String(raw[k]);
  if (raw.setup !== undefined) out.setup = raw.setup.map((x) => String(x));
  if (raw.datasets !== undefined) out.datasets = raw.datasets;
  return out;
}

function validateItem(raw, index, catIds, seenIds, seenNames, errs) {
  const path = `items[${index}]`;
  if (!isObj(raw)) {
    errs.push(diag("error", "schema", `${path} 必须是对象`, { path }));
    return null;
  }
  checkKeys(raw, ITEM_KEYS, path, errs);
  const id = isNonEmptyStr(raw.id) ? raw.id.trim() : "";
  if (!id) {
    errs.push(diag("error", "schema", `${path}.id 必须是非空字符串`, { path: `${path}.id` }));
  } else if (seenIds.has(id)) {
    errs.push(diag("error", "duplicate-id", `功能目录存在重复 id「${id}」，后一项已忽略`, { path: `${path}.id`, itemId: id }));
    return null;
  }
  const itemPath = id ? `项目 ${id}` : path;
  if (id) seenIds.set(id, index);

  if (!isNonEmptyStr(raw.category)) errs.push(diag("error", "schema", `${itemPath}: category 必须是非空字符串`, { path: `${path}.category`, itemId: id }));
  else if (!catIds.has(raw.category)) errs.push(diag("error", "unknown-category", `${itemPath}: 分类「${raw.category}」未在 categories 中声明`, { path: `${path}.category`, itemId: id }));

  if (!CATALOG_KINDS.includes(raw.kind)) {
    errs.push(diag("error", "invalid-kind", `${itemPath}: kind「${String(raw.kind)}」不受支持（允许：${CATALOG_KINDS.join(" / ")}）`, { path: `${path}.kind`, itemId: id }));
  }
  if (!isNonEmptyStr(raw.name)) errs.push(diag("error", "schema", `${itemPath}: name 必须是非空字符串`, { path: `${path}.name`, itemId: id }));
  const name = isStr(raw.name) ? raw.name.trim() : "";
  if (name) {
    const nk = (raw.kind === "type" ? "type:" : "") + tokenOf(name);
    if (seenNames.has(nk) && seenNames.get(nk) !== id) {
      errs.push(diag("error", "alias-conflict", `${itemPath}: 名称「${name}」与项目「${seenNames.get(nk)}」冲突`, { path: `${path}.name`, itemId: id }));
    } else {
      seenNames.set(nk, id);
    }
  }
  if (raw.title !== undefined && !isNonEmptyStr(raw.title)) errs.push(diag("error", "schema", `${itemPath}: title 必须是非空字符串`, { path: `${path}.title`, itemId: id }));
  if (raw.kindLabel !== undefined && !isNonEmptyStr(raw.kindLabel)) errs.push(diag("error", "schema", `${itemPath}: kindLabel 必须是非空字符串`, { path: `${path}.kindLabel`, itemId: id }));
  if (raw.typeLabel !== undefined && !isNonEmptyStr(raw.typeLabel)) errs.push(diag("error", "schema", `${itemPath}: typeLabel 必须是非空字符串`, { path: `${path}.typeLabel`, itemId: id }));
  if (raw.shadowable !== undefined && typeof raw.shadowable !== "boolean") errs.push(diag("error", "schema", `${itemPath}: shadowable 必须是布尔值`, { path: `${path}.shadowable`, itemId: id }));

  if (!isStrArray(raw.aliases)) errs.push(diag("error", "schema", `${itemPath}: aliases 必须是字符串数组`, { path: `${path}.aliases`, itemId: id }));
  const aliases = isStrArray(raw.aliases) ? raw.aliases.map((x) => x.trim()).filter(Boolean) : [];
  if (Array.isArray(raw.aliases) && aliases.length !== raw.aliases.length) errs.push(diag("error", "schema", `${itemPath}: aliases 不能包含空字符串`, { path: `${path}.aliases`, itemId: id }));
  if (raw.keywords !== undefined && !isStrArray(raw.keywords)) errs.push(diag("error", "schema", `${itemPath}: keywords 必须是字符串数组`, { path: `${path}.keywords`, itemId: id }));
  const keywords = isStrArray(raw.keywords) ? raw.keywords.map((x) => x.trim()).filter(Boolean) : [];

  if (!isStrArray(raw.signatures) || raw.signatures.length === 0 || raw.signatures.some((x) => !isNonEmptyStr(x))) {
    errs.push(diag("error", "schema", `${itemPath}: signatures 必须是非空字符串数组且至少一项`, { path: `${path}.signatures`, itemId: id }));
  }
  const signatures = isStrArray(raw.signatures) ? raw.signatures.map((x) => String(x)) : [];

  if (!Array.isArray(raw.params)) errs.push(diag("error", "schema", `${itemPath}: params 必须是数组（无参数写 []）`, { path: `${path}.params`, itemId: id }));
  const params = Array.isArray(raw.params) ? raw.params.map((p, i) => validateParam(p, `${path}.params[${i}]`, errs)).filter(Boolean) : [];
  if (!isNonEmptyStr(raw.returns)) errs.push(diag("error", "schema", `${itemPath}: returns 必须是非空字符串`, { path: `${path}.returns`, itemId: id }));
  if (!isNonEmptyStr(raw.summary)) errs.push(diag("error", "schema", `${itemPath}: summary 必须是非空字符串`, { path: `${path}.summary`, itemId: id }));
  if (!isStr(raw.insert) || (raw.insert.length === 0 && raw.kind !== "function" && raw.kind !== "syntax" && raw.kind !== "attribute" && raw.kind !== "option" && raw.kind !== "unit" && raw.kind !== "type" && raw.kind !== "constant" && raw.kind !== "keyword")) {
    if (!isStr(raw.insert)) errs.push(diag("error", "schema", `${itemPath}: insert 必须是字符串`, { path: `${path}.insert`, itemId: id }));
  }
  if (!isStrArray(raw.dependencies)) errs.push(diag("error", "schema", `${itemPath}: dependencies 必须是字符串数组（无依赖写 []）`, { path: `${path}.dependencies`, itemId: id }));
  if (!isStrArray(raw.related)) errs.push(diag("error", "schema", `${itemPath}: related 必须是字符串数组`, { path: `${path}.related`, itemId: id }));

  if (!Array.isArray(raw.examples) || raw.examples.length === 0) {
    errs.push(diag("error", "schema", `${itemPath}: examples 必须是非空数组且至少包含一个可重放示例`, { path: `${path}.examples`, itemId: id }));
  }
  const examples = Array.isArray(raw.examples) ? raw.examples.map((e, i) => validateExample(e, `${path}.examples[${i}]`, errs)).filter(Boolean) : [];

  let options;
  if (raw.options !== undefined) {
    if (!Array.isArray(raw.options)) errs.push(diag("error", "schema", `${itemPath}: options 必须是数组`, { path: `${path}.options`, itemId: id }));
    else {
      options = raw.options.map((o, i) => validateOption(o, `${path}.options[${i}]`, errs)).filter(Boolean);
      const seenOpt = new Set();
      for (const o of options) {
        if (seenOpt.has(o.name)) errs.push(diag("error", "schema", `${itemPath}: options 名称重复「${o.name}」`, { path: `${path}.options`, itemId: id }));
        seenOpt.add(o.name);
      }
    }
  }
  let limits;
  if (raw.limits !== undefined) {
    if (!isStrArray(raw.limits)) errs.push(diag("error", "schema", `${itemPath}: limits 必须是字符串数组`, { path: `${path}.limits`, itemId: id }));
    else limits = raw.limits.map((x) => String(x));
  }
  let resultAttributes;
  if (raw.resultAttributes !== undefined) {
    if (!Array.isArray(raw.resultAttributes)) errs.push(diag("error", "schema", `${itemPath}: resultAttributes 必须是数组`, { path: `${path}.resultAttributes`, itemId: id }));
    else {
      resultAttributes = raw.resultAttributes.map((r, i) => validateResultAttr(r, `${path}.resultAttributes[${i}]`, errs)).filter(Boolean);
      const seenAttr = new Set();
      for (const r of resultAttributes) {
        if (seenAttr.has(r.name)) errs.push(diag("error", "schema", `${itemPath}: resultAttributes 名称重复「${r.name}」`, { path: `${path}.resultAttributes`, itemId: id }));
        seenAttr.add(r.name);
      }
    }
  }
  if (raw.appliesTo !== undefined && !isStrArray(raw.appliesTo)) errs.push(diag("error", "schema", `${itemPath}: appliesTo 必须是字符串数组`, { path: `${path}.appliesTo`, itemId: id }));
  let unit;
  if (raw.unit !== undefined) {
    if (!isObj(raw.unit)) errs.push(diag("error", "schema", `${itemPath}: unit 必须是对象`, { path: `${path}.unit`, itemId: id }));
    else {
      checkKeys(raw.unit, UNIT_KEYS, `${path}.unit`, errs);
      if (!(typeof raw.unit.factor === "number" && Number.isFinite(raw.unit.factor) && raw.unit.factor > 0)) {
        errs.push(diag("error", "schema", `${itemPath}: unit.factor 必须是正有限数`, { path: `${path}.unit.factor`, itemId: id }));
      }
      if (!isNonEmptyStr(raw.unit.base)) errs.push(diag("error", "schema", `${itemPath}: unit.base 必须是非空字符串`, { path: `${path}.unit.base`, itemId: id }));
      if (!isNonEmptyStr(raw.unit.label)) errs.push(diag("error", "schema", `${itemPath}: unit.label 必须是非空字符串`, { path: `${path}.unit.label`, itemId: id }));
      if (isObj(raw.unit)) unit = { factor: Number(raw.unit.factor), base: String(raw.unit.base || ""), label: String(raw.unit.label || "") };
    }
  }
  if (raw.kind === "unit" && !unit) errs.push(diag("error", "schema", `${itemPath}: unit 类项目必须提供 unit {factor, base, label}`, { path: `${path}.unit`, itemId: id }));

  const out = {
    id, category: String(raw.category || ""), kind: String(raw.kind || ""), name,
    title: isStr(raw.title) ? raw.title : "",
    aliases, keywords,
    kindLabel: isStr(raw.kindLabel) ? raw.kindLabel : "",
    typeLabel: isStr(raw.typeLabel) ? raw.typeLabel : "",
    signatures, params,
    returns: String(raw.returns || ""),
    summary: String(raw.summary || ""),
    insert: isStr(raw.insert) ? raw.insert : name,
    dependencies: isStrArray(raw.dependencies) ? raw.dependencies.slice() : [],
    examples, related: isStrArray(raw.related) ? raw.related.slice() : [],
  };
  if (options !== undefined) out.options = options;
  if (limits !== undefined) out.limits = limits;
  if (resultAttributes !== undefined) out.resultAttributes = resultAttributes;
  if (raw.appliesTo !== undefined) out.appliesTo = isStrArray(raw.appliesTo) ? raw.appliesTo.slice() : [];
  if (unit !== undefined) out.unit = unit;
  if (raw.shadowable === true) out.shadowable = true;
  return out;
}

/**
 * 纯校验函数:输入解析后的原始目录对象,返回 {ok, catalog, diagnostics}。
 * 仅使用错误级别诊断判断 ok;任何错误都会让 ok=false,但有效条目仍保留供页面降级显示。
 */
export function validateCatalog(raw) {
  const errs = [];
  if (!isObj(raw)) {
    errs.push(diag("error", "catalog-schema", "功能目录根必须是 JSON 对象"));
    return { ok: false, catalog: { version: 0, language: "", title: "", description: "", categories: [], items: [] }, diagnostics: errs };
  }
  checkKeys(raw, ROOT_KEYS, "根", errs);
  if (!Number.isInteger(raw.version)) errs.push(diag("error", "catalog-schema", "功能目录缺少整数 version", { path: "version" }));
  else if (raw.version !== 1) errs.push(diag("error", "catalog-version", `不支持的功能目录版本 ${raw.version}（当前支持 1）`, { path: "version" }));
  if (raw.language !== undefined && !isStr(raw.language)) errs.push(diag("error", "catalog-schema", "language 必须是字符串", { path: "language" }));
  if (raw.title !== undefined && !isStr(raw.title)) errs.push(diag("error", "catalog-schema", "title 必须是字符串", { path: "title" }));
  if (raw.description !== undefined && !isStr(raw.description)) errs.push(diag("error", "catalog-schema", "description 必须是字符串", { path: "description" }));

  const categories = [];
  const catIds = new Set();
  if (!Array.isArray(raw.categories) || raw.categories.length === 0) {
    errs.push(diag("error", "catalog-schema", "功能目录缺少非空 categories 数组", { path: "categories" }));
  } else {
    raw.categories.forEach((c, i) => {
      const path = `categories[${i}]`;
      if (!isObj(c)) {
        errs.push(diag("error", "schema", `${path} 必须是对象`, { path }));
        return;
      }
      checkKeys(c, CATEGORY_KEYS, path, errs);
      if (!isNonEmptyStr(c.id)) errs.push(diag("error", "schema", `${path}.id 必须是非空字符串`, { path: `${path}.id` }));
      if (!isNonEmptyStr(c.label)) errs.push(diag("error", "schema", `${path}.label 必须是非空字符串`, { path: `${path}.label` }));
      if (c.description !== undefined && !isStr(c.description)) errs.push(diag("error", "schema", `${path}.description 必须是字符串`, { path: `${path}.description` }));
      if (isNonEmptyStr(c.id)) {
        if (catIds.has(c.id)) errs.push(diag("error", "duplicate-category", `categories 存在重复 id「${c.id}」`, { path: `${path}.id` }));
        else {
          catIds.add(c.id);
          categories.push({ id: c.id, label: String(c.label || c.id), description: isStr(c.description) ? c.description : "" });
        }
      }
    });
  }

  const seenIds = new Map();
  const seenNames = new Map();
  const items0 = [];
  if (!Array.isArray(raw.items) || raw.items.length === 0) {
    errs.push(diag("error", "catalog-schema", "功能目录缺少非空 items 数组", { path: "items" }));
    return { ok: false, catalog: { version: isInt(raw.version) ? raw.version : 0, language: isStr(raw.language) ? raw.language : "", title: isStr(raw.title) ? raw.title : "", description: isStr(raw.description) ? raw.description : "", categories, items: [] }, diagnostics: errs };
  }
  raw.items.forEach((rawItem, i) => {
    const before = errs.length;
    const item = validateItem(rawItem, i, catIds, seenIds, seenNames, errs);
    if (item && errs.length === before) items0.push(item);
    else if (item) {
      // 条目有错误时仍不进入可用目录,但保留已收集错误;避免坏项目在页面显示为可用。
    }
  });

  // 别名冲突:与任意其他项目的名称或别名冲突都报错(同一项目内重复别名也报错)。
  const accepted = [];
  const tokenOwner = new Map();
  for (const item of items0) {
    let conflict = false;
    const ownTokens = new Map();
    const entries = [["name", item.name], ...item.aliases.map((a) => ["alias", a])];
    for (const [kind, rawTok] of entries) {
      const tok = (kind === "name" && item.kind === "type" ? "type:" : "") + tokenOf(rawTok);
      if (!tok) {
        errs.push(diag("error", "alias-conflict", `项目 ${item.id} 含空别名`, { itemId: item.id }));
        conflict = true;
        continue;
      }
      if (ownTokens.has(tok)) {
        if (kind === "alias" && ownTokens.get(tok) === "alias") {
          errs.push(diag("error", "alias-conflict", `项目 ${item.id} 别名重复「${rawTok}」`, { itemId: item.id }));
          conflict = true;
        }
        continue;
      }
      ownTokens.set(tok, kind);
      if (tokenOwner.has(tok)) {
        const owner = tokenOwner.get(tok);
        if (owner !== item.id) {
          errs.push(diag("error", "alias-conflict", `项目 ${item.id} 的${kind === "name" ? "名称" : "别名"}「${rawTok}」与项目 ${owner} 冲突`, { itemId: item.id }));
          conflict = true;
        }
      } else {
        tokenOwner.set(tok, item.id);
      }
    }
    if (!conflict) accepted.push(item);
  }

  // 引用完整性 & 重复项检查
  const validIds = new Set(accepted.map((x) => x.id));
  const items = [];
  for (const item of accepted) {
    let bad = false;
    for (const field of ["dependencies", "related"]) {
      const seenRef = new Set();
      for (const ref of item[field] || []) {
        if (!isNonEmptyStr(ref)) {
          errs.push(diag("error", "invalid-reference", `项目 ${item.id} 的 ${field} 含空引用`, { itemId: item.id }));
          bad = true;
          continue;
        }
        if (ref === item.id) {
          errs.push(diag("error", "invalid-reference", `项目 ${item.id} 的 ${field} 不能引用自身`, { itemId: item.id }));
          bad = true;
        } else if (!validIds.has(ref)) {
          errs.push(diag("error", "invalid-reference", `项目 ${item.id} 的 ${field} 引用了不存在的项目「${ref}」`, { itemId: item.id }));
          bad = true;
        }
        if (seenRef.has(ref)) {
          errs.push(diag("error", "invalid-reference", `项目 ${item.id} 的 ${field} 重复引用「${ref}」`, { itemId: item.id }));
          bad = true;
        }
        seenRef.add(ref);
      }
    }
    if (!bad) items.push(item);
  }

  // 分类必须存在且非空(缺项提示)
  for (const cat of categories) {
    if (!items.some((it) => it.category === cat.id)) {
      errs.push(diag("error", "empty-category", `分类「${cat.id}」(${cat.label}) 没有任何功能项`, { categoryId: cat.id }));
    }
  }

  const catalog = {
    version: Number.isInteger(raw.version) ? raw.version : 0,
    language: isStr(raw.language) ? raw.language : "",
    title: isStr(raw.title) ? raw.title : "",
    description: isStr(raw.description) ? raw.description : "",
    categories,
    items,
  };
  return { ok: errs.length === 0, catalog, diagnostics: errs };
}

function isInt(v) {
  return Number.isInteger(v);
}

function deepFreeze(v) {
  if (v === null || typeof v !== "object") return v;
  if (Object.isFrozen(v)) return v;
  Object.freeze(v);
  for (const k of Object.keys(v)) deepFreeze(v[k]);
  return v;
}

async function loadRawText() {
  const isNode = typeof process !== "undefined" && process.versions && !!process.versions.node && typeof window === "undefined";
  if (isNode) {
    const [{ readFileSync }, { fileURLToPath }] = await Promise.all([import("node:fs"), import("node:url")]);
    const p = fileURLToPath(new URL(CATALOG_REL, import.meta.url));
    return { source: p, text: readFileSync(p, "utf8") };
  }
  const url = new URL(CATALOG_REL, import.meta.url);
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return { source: url.href, text: await res.text() };
}

const boot = { source: "", diagnostics: [] };
let parsed = null;
try {
  const loaded = await loadRawText();
  boot.source = loaded.source;
  try {
    parsed = JSON.parse(loaded.text);
  } catch (e) {
    boot.diagnostics.push(diag("error", "catalog-json", `功能目录 JSON 解析失败（${CATALOG_DISPLAY_PATH}）：${String((e && e.message) || e)}`, { path: CATALOG_DISPLAY_PATH }));
  }
} catch (e) {
  boot.diagnostics.push(diag("error", "catalog-missing", `无法读取功能目录配置 ${CATALOG_DISPLAY_PATH}：${String((e && e.message) || e)}。编辑与计算不受影响，但 F1/补全/目录不可用直至配置修复。`, { path: CATALOG_DISPLAY_PATH }));
}

let validated = { ok: false, catalog: { version: 0, language: "", title: "", description: "", categories: [], items: [] }, diagnostics: [] };
if (parsed !== null) {
  validated = validateCatalog(parsed);
  boot.diagnostics.push(...validated.diagnostics);
}
const catalogData = deepFreeze(validated.catalog);

export const CATALOG = catalogData;
export const CATALOG_VERSION = catalogData.version;
export const CATALOG_LANGUAGE = catalogData.language;
export const CATALOG_TITLE = catalogData.title;
export const CATALOG_CATEGORIES = catalogData.categories;
export const CATALOG_ITEMS = catalogData.items;
export const CATALOG_DIAGNOSTICS = Object.freeze(boot.diagnostics.map((d) => Object.freeze(Object.assign({}, d))));
export const CATALOG_OK = CATALOG_DIAGNOSTICS.every((d) => d.level !== "error");
export const CATALOG_LOADED_FROM = boot.source;

const byId = new Map(CATALOG_ITEMS.map((it) => [it.id, it]));
const byCategory = new Map(CATEGORIES_INIT(CATALOG_CATEGORIES, CATALOG_ITEMS));
function CATEGORIES_INIT(cats, items) {
  return cats.map((c) => [c.id, items.filter((it) => it.category === c.id)]);
}

export function catalogItemById(id) {
  return byId.get(String(id || "")) || null;
}

export function catalogCategoryById(id) {
  return CATALOG_CATEGORIES.find((c) => c.id === id) || null;
}

export function catalogItemsByCategory(categoryId) {
  return byCategory.get(String(categoryId || "")) || [];
}

export function catalogCategoryLabel(id) {
  const c = catalogCategoryById(id);
  return c ? c.label : String(id || "");
}

function haystackOf(item) {
  const cat = catalogCategoryById(item.category);
  const parts = [
    item.id, item.name, item.title, item.summary, item.returns,
    ...(item.aliases || []), ...(item.keywords || []),
    ...(item.signatures || []),
    ...(item.params || []).flatMap((p) => [p.name, p.type, p.description]),
    ...(item.options || []).flatMap((o) => [o.name, o.signature, o.type, o.default, o.description]),
    ...(item.limits || []),
    ...(item.resultAttributes || []).flatMap((r) => [r.name, r.type, r.description]),
    cat ? cat.label : "",
  ];
  return parts.filter((x) => typeof x === "string" && x !== "").join("\n").toLowerCase();
}

/** 按函数名、别名、中文关键词、签名/选项/限制/结果属性筛选(多个词为 AND)。 */
export function searchCatalog(query, items) {
  const list = Array.isArray(items) ? items : CATALOG_ITEMS;
  const q = String(query === undefined || query === null ? "" : query).trim().toLowerCase();
  if (!q) return list.slice();
  const terms = q.split(/\s+/).filter(Boolean);
  return list.filter((item) => {
    const hay = haystackOf(item);
    return terms.every((t) => hay.includes(t));
  });
}

/** 供页面诊断/测试使用的目录概要。 */
export function catalogSummary() {
  return {
    ok: CATALOG_OK,
    version: CATALOG_VERSION,
    title: CATALOG_TITLE,
    categoryCount: CATALOG_CATEGORIES.length,
    itemCount: CATALOG_ITEMS.length,
    diagnostics: CATALOG_DIAGNOSTICS.slice(),
    source: CATALOG_LOADED_FROM,
  };
}
