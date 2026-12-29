/*
 * R3.1 CSV/TSV 导入预览与列映射对话框(零依赖 DOM)。
 * 由 app.mjs 在用户选择数据文件后调用;真正解析由内核 import_preview 完成。
 */
import { el } from "./shared/dom.mjs";
import { defaultColumnMapping, makeDatasetSpec, isIdent } from "./r31-data.mjs";

function inferFormat(fileName) {
  const n = String(fileName || "").toLowerCase();
  if (n.endsWith(".tsv") || n.endsWith(".tab")) return "tsv";
  if (n.endsWith(".csv")) return "csv";
  return "auto";
}

function baseName(fileName) {
  const n = String(fileName || "").replace(/^.*[\\/]/, "");
  const k = n.lastIndexOf(".");
  const base = k > 0 ? n.slice(0, k) : n;
  return base.trim() || "sample";
}

export async function openImportDialog(opts) {
  const o = opts || {};
  const kernelRequest = o.kernelRequest;
  const text = String(o.text == null ? "" : o.text);
  const fileName = String(o.fileName || "data.csv");
  const existingNames = Array.isArray(o.existingNames) ? o.existingNames.slice() : [];
  const existingDatasets = (o.datasets && typeof o.datasets === "object") ? o.datasets : {};
  const forceName = typeof o.forceName === "string" && o.forceName ? o.forceName : "";
  const onConfirm = typeof o.onConfirm === "function" ? o.onConfirm : async () => ({ ok: true });
  const toast = typeof o.toast === "function" ? o.toast : () => {};

  // ---- 先请求内核预览 ----
  let preview = null;
  let previewError = "";
  async function fetchPreview(missingTokens) {
    let res;
    try {
      res = await kernelRequest("import_preview", {
        op: "import_preview",
        format: inferFormat(fileName),
        text,
        hasHeader: true,
        missing: missingTokens,
        maxRows: 25,
      });
    } catch (e) {
      previewError = String((e && e.message) || e);
      return null;
    }
    let data = null;
    try { data = JSON.parse(res.response); } catch (e) { data = null; }
    if (!data || data.ok !== true || !data.preview) {
      const errs = data && Array.isArray(data.errors) ? data.errors : [];
      previewError = errs.length
        ? errs.map((x) => x.message || "").join("; ")
        : ((res && res.error) || "导入预览失败");
      return null;
    }
    previewError = "";
    return data.preview;
  }

  const initialMissing = splitTokens(o.missingText || "");
  preview = await fetchPreview(initialMissing);
  if (!preview) {
    toast("导入预览失败:" + previewError);
    return { ok: false, error: previewError };
  }
  const defName = forceName || baseName(fileName);
  let mapping = defaultColumnMapping(preview);
  let curPreview = preview;
  let mappingDatasetName = "";

  /** 替换已有数据集时沿用其列名/单位/误差列/忽略设置(按源表头或列名匹配)。 */
  function mergeExistingMapping(name) {
    const old = existingDatasets && existingDatasets[name];
    if (!old || !Array.isArray(old.columns) || !old.columns.length) {
      mappingDatasetName = "";
      return;
    }
    const base = defaultColumnMapping(curPreview);
    const oldCols = old.columns;
    for (let i = 0; i < base.length; i++) {
      const pc = curPreview.columns[i] || {};
      let oc = oldCols.find((c) => c && (c.source === base[i].source || (pc.header && c.source === pc.header)));
      if (!oc) oc = oldCols.find((c) => c && c.name && c.name === base[i].name);
      if (!oc && i < oldCols.length && oldCols[i]) oc = oldCols[i];
      if (oc) {
        base[i].include = !oc.ignore;
        if (oc.name) base[i].name = oc.name;
        base[i].unit = oc.unit || "";
        base[i].errorOf = oc.errorOf || "";
      }
    }
    mapping = base;
    mappingDatasetName = name;
  }
  mergeExistingMapping(defName);

  const overlay = el("div", "r31-import-overlay");
  const dialog = el("div", "r31-import-dialog");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-label", "导入 CSV/TSV 数据");
  dialog.id = "r31ImportDialog";

  const head = el("div", "r31-import-head");
  head.appendChild(el("h3", "r31-import-title", "导入 CSV/TSV 数据"));
  const closeBtn = el("button", "mini-btn r31-import-close", "✕");
  closeBtn.type = "button";
  closeBtn.title = "取消导入";
  closeBtn.addEventListener("click", () => finish(false));
  head.appendChild(closeBtn);
  dialog.appendChild(head);

  // 文件名 + 数据集名
  const formTop = el("div", "r31-import-top");
  const nameWrap = el("label", "r31-field");
  nameWrap.appendChild(el("span", "r31-field-label", "数据集名称"));
  const nameIn = document.createElement("input");
  nameIn.type = "text";
  nameIn.id = "r31DatasetName";
  nameIn.className = "r31-import-name";
  nameIn.value = defName;
  nameIn.placeholder = "例如 sample";
  nameWrap.appendChild(nameIn);
  formTop.appendChild(nameWrap);
  const replaceHint = el("div", "r31-replace-hint");
  formTop.appendChild(replaceHint);

  const missWrap = el("label", "r31-field");
  missWrap.appendChild(el("span", "r31-field-label", "缺测标记(逗号分隔,空=默认)"));
  const missIn = document.createElement("input");
  missIn.type = "text";
  missIn.id = "r31MissingTokens";
  missIn.className = "r31-missing-input";
  missIn.value = (o.missingText || "");
  missIn.placeholder = "默认: 空, NA, N/A, NaN, null, —, -";
  missWrap.appendChild(missIn);
  formTop.appendChild(missWrap);
  const refreshBtn = el("button", "mini-btn", "刷新预览");
  refreshBtn.type = "button";
  refreshBtn.id = "r31RefreshPreview";
  formTop.appendChild(refreshBtn);
  dialog.appendChild(formTop);

  const summary = el("div", "r31-import-summary");
  dialog.appendChild(summary);
  const warnBox = el("div", "r31-import-warnings");
  dialog.appendChild(warnBox);

  // 映射表
  const mapTitle = el("div", "r31-section-title", "列名与单位映射(映射写入数据集定义,可随时改表达式)");
  dialog.appendChild(mapTitle);
  const mapWrap = el("div", "r31-mapping-wrap");
  const mapTable = document.createElement("table");
  mapTable.className = "r31-mapping";
  const mapHead = document.createElement("thead");
  mapHead.innerHTML = "<tr><th>导入</th><th>原始列</th><th>类型</th><th>目标列名</th><th>单位</th><th>作为误差列(1σ)</th><th>缺测/样本</th></tr>";
  mapTable.appendChild(mapHead);
  const mapBody = document.createElement("tbody");
  mapTable.appendChild(mapBody);
  mapWrap.appendChild(mapTable);
  dialog.appendChild(mapWrap);

  // 预览表
  const pvTitle = el("div", "r31-section-title", "数据预览(保留原始行号;缺测显示 —)");
  dialog.appendChild(pvTitle);
  const pvWrap = el("div", "r31-preview-wrap");
  dialog.appendChild(pvWrap);

  const errBox = el("div", "r31-import-error");
  dialog.appendChild(errBox);

  // 底部操作
  const foot = el("div", "r31-import-foot");
  const chartLab = el("label", "r31-check");
  const chartCb = document.createElement("input");
  chartCb.type = "checkbox";
  chartCb.id = "r31CreateChart";
  chartCb.checked = true;
  chartLab.appendChild(chartCb);
  chartLab.appendChild(el("span", "", "同时生成散点图(需至少两个数值列)"));
  foot.appendChild(chartLab);
  const footBtns = el("div", "r31-import-btns");
  const cancelBtn = el("button", "mini-btn", "取消");
  cancelBtn.type = "button";
  cancelBtn.id = "r31CancelImport";
  cancelBtn.addEventListener("click", () => finish(false));
  const okBtn = el("button", "mini-btn primary", "创建数据集并运行");
  okBtn.type = "button";
  okBtn.id = "r31ConfirmImport";
  footBtns.appendChild(cancelBtn);
  footBtns.appendChild(okBtn);
  foot.appendChild(footBtns);
  dialog.appendChild(foot);

  overlay.appendChild(dialog);
  document.body.appendChild(overlay);

  function splitTokens(s) {
    return String(s || "").split(/[,，]/).map((x) => x.trim()).filter((x) => x !== "");
  }

  function updateReplaceUI() {
    const nm = nameIn.value.trim();
    const isRep = existingNames.indexOf(nm) >= 0;
    replaceHint.textContent = isRep
      ? "将替换已有数据集「" + nm + "」的原始文本并自动重算全部引用单元格(列映射按当前设置保存)"
      : "";
    replaceHint.classList.toggle("is-replace", isRep);
    okBtn.textContent = isRep ? "替换数据并重算" : "创建数据集并运行";
    chartCb.disabled = isRep;
    chartLab.classList.toggle("is-disabled", isRep);
  }
  nameIn.addEventListener("input", () => {
    const nm = nameIn.value.trim();
    if (existingNames.indexOf(nm) >= 0 && mappingDatasetName !== nm) {
      mergeExistingMapping(nm);
      renderPreview();
    }
    updateReplaceUI();
  });
  updateReplaceUI();

  function rebuildMapping() {
    mapBody.textContent = "";
    for (let i = 0; i < mapping.length; i++) {
      const m = mapping[i];
      const col = curPreview.columns[i] || {};
      const tr = document.createElement("tr");
      tr.setAttribute("data-col-index", String(i));
      tr.className = "r31-map-row";
      const tdUse = document.createElement("td");
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "r31-col-include";
      cb.checked = m.include !== false;
      cb.addEventListener("change", () => { m.include = cb.checked; });
      tdUse.appendChild(cb);
      tr.appendChild(tdUse);

      const tdRaw = el("td", "r31-map-raw", col.header || m.source || "");
      tdRaw.title = "原始表头:" + String(col.header || "");
      tr.appendChild(tdRaw);
      tr.appendChild(el("td", "r31-map-kind", String(col.kind || "")));

      const tdName = document.createElement("td");
      const nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.className = "r31-col-name";
      nameInput.value = m.name || "";
      nameInput.addEventListener("input", () => { m.name = nameInput.value; });
      tdName.appendChild(nameInput);
      tr.appendChild(tdName);

      const tdUnit = document.createElement("td");
      const unitInput = document.createElement("input");
      unitInput.type = "text";
      unitInput.className = "r31-col-unit";
      unitInput.value = m.unit || "";
      unitInput.placeholder = "无量纲";
      unitInput.addEventListener("input", () => { m.unit = unitInput.value; });
      tdUnit.appendChild(unitInput);
      tr.appendChild(tdUnit);

      const tdErr = document.createElement("td");
      const sel = document.createElement("select");
      sel.className = "r31-col-error";
      const opt0 = document.createElement("option");
      opt0.value = "";
      opt0.textContent = "无";
      sel.appendChild(opt0);
      for (let j = 0; j < mapping.length; j++) {
        if (j === i || mapping[j].include === false) continue;
        const op = document.createElement("option");
        op.value = mapping[j].name || "";
        op.textContent = mapping[j].name || "";
        sel.appendChild(op);
      }
      sel.value = m.errorOf || "";
      sel.addEventListener("change", () => { m.errorOf = sel.value; });
      tdErr.appendChild(sel);
      tr.appendChild(tdErr);

      const info = "缺测 " + Number(col.missing || 0) + "/" + Number(col.nonMissing || 0);
      const samples = Array.isArray(col.samples) && col.samples.length ? " · 样本 " + col.samples.slice(0, 3).join(", ") : "";
      const tdInfo = el("td", "r31-map-info", info + samples);
      if (col.min !== null && col.min !== undefined && col.max !== null && col.max !== undefined) {
        tdInfo.title = "范围 " + col.min + " .. " + col.max;
      }
      tr.appendChild(tdInfo);
      mapBody.appendChild(tr);
    }
  }

  function renderPreview() {
    const dname = curPreview.delimiterName === "tab" ? "TAB" : (curPreview.delimiterName === "semicolon" ? "分号" : "逗号");
    summary.textContent = "格式 " + String(curPreview.format || "").toUpperCase() + " · 分隔符 " + dname +
      " · 数据 " + Number(curPreview.dataRows || 0) + " 行 · 列 " + (curPreview.columns || []).length +
      " · 预览前 " + (curPreview.rows || []).length + " 行";
    warnBox.textContent = "";
    const warns = Array.isArray(curPreview.warnings) ? curPreview.warnings : [];
    if (warns.length) {
      warnBox.textContent = "提示:" + warns.join(";");
    }
    // 映射
    rebuildMapping();
    // 预览表
    pvWrap.textContent = "";
    const table = document.createElement("table");
    table.className = "r31-preview-table";
    const thead = document.createElement("thead");
    const htr = document.createElement("tr");
    const thLine = document.createElement("th");
    thLine.textContent = "原始行号";
    htr.appendChild(thLine);
    for (const c of (curPreview.columns || [])) {
      const th = document.createElement("th");
      th.textContent = c.header || c.name || "";
      if (c.headerUnit) th.appendChild(el("span", "r31-th-unit", " [" + c.headerUnit + "]"));
      htr.appendChild(th);
    }
    thead.appendChild(htr);
    table.appendChild(thead);
    const tbody = document.createElement("tbody");
    for (const row of (curPreview.rows || [])) {
      const tr = document.createElement("tr");
      tr.setAttribute("data-line", String(row.line));
      const tdL = document.createElement("td");
      tdL.className = "r31-preview-line";
      tdL.textContent = String(row.line);
      tr.appendChild(tdL);
      for (let j = 0; j < (curPreview.columns || []).length; j++) {
        const cell = row.cells && row.cells[j] ? row.cells[j] : { raw: "", missing: true };
        const td = document.createElement("td");
        td.setAttribute("data-state", cell.missing ? "missing" : (cell.numeric ? "number" : "text"));
        td.className = "r31-preview-cell state-" + (cell.missing ? "missing" : (cell.numeric ? "number" : "text"));
        td.textContent = cell.missing ? "—" : String(cell.raw);
        if (cell.missing) td.title = "缺测";
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    pvWrap.appendChild(table);
    // 根据数值列数更新生成图表可用性
    const numCols = (curPreview.columns || []).filter((c) => c.kind === "number" || c.kind === "mixed").length;
    chartCb.disabled = existingNames.indexOf(nameIn.value.trim()) >= 0 || numCols < 2;
    if (numCols < 2 && existingNames.indexOf(nameIn.value.trim()) < 0) {
      chartLab.classList.add("is-disabled");
    } else if (existingNames.indexOf(nameIn.value.trim()) < 0) {
      chartLab.classList.remove("is-disabled");
    }
  }
  renderPreview();

  refreshBtn.addEventListener("click", async () => {
    const tokens = splitTokens(missIn.value);
    const pv = await fetchPreview(tokens);
    if (!pv) {
      errBox.textContent = previewError;
      return;
    }
    curPreview = pv;
    mapping = defaultColumnMapping(pv);
    mappingDatasetName = "";
    if (existingNames.indexOf(nameIn.value.trim()) >= 0) mergeExistingMapping(nameIn.value.trim());
    errBox.textContent = "";
    renderPreview();
  });

  okBtn.addEventListener("click", async () => {
    errBox.textContent = "";
    const nm = nameIn.value.trim();
    if (!nm) { errBox.textContent = "数据集名称不能为空"; return; }
    const included = mapping.filter((m) => m.include !== false);
    if (!included.length) { errBox.textContent = "至少保留一列"; return; }
    const names = new Set(included.map((m) => String(m.name || "").trim()));
    for (const m of included) {
      if (!isIdent(String(m.name || "").trim())) {
        errBox.textContent = "目标列名必须是合法标识符(字母/中文/数字/下划线,不以数字开头):" + String(m.name || "");
        return;
      }
      if (m.errorOf && !names.has(m.errorOf)) {
        errBox.textContent = "误差列 " + m.name + " 的目标列 " + m.errorOf + " 不存在或未导入";
        return;
      }
    }
    const missingTokens = splitTokens(missIn.value);
    const spec = makeDatasetSpec(nm, curPreview, mapping, text, missingTokens);
    let r;
    try {
      r = await onConfirm({
        name: nm,
        spec,
        preview: curPreview,
        mapping: mapping.map((m) => Object.assign({}, m)),
        isReplace: existingNames.indexOf(nm) >= 0,
        createChart: chartCb.checked && !chartCb.disabled,
        rawText: text,
      });
    } catch (e) {
      r = { ok: false, error: String((e && e.message) || e) };
    }
    if (r && r.ok === false) {
      errBox.textContent = r.error || "导入失败";
      return;
    }
    finish(true);
  });

  function onKey(e) {
    if (e.key === "Escape") { e.preventDefault(); finish(false); }
  }
  document.addEventListener("keydown", onKey);
  function onOverlayClick(e) { if (e.target === overlay) finish(false); }
  overlay.addEventListener("mousedown", onOverlayClick);

  function finish(ok) {
    document.removeEventListener("keydown", onKey);
    overlay.remove();
    if (finished) return;
    finished = true;
    if (ok) toast("数据集已保存");
  }
  let finished = false;
  return { ok: true, preview: curPreview };
}
