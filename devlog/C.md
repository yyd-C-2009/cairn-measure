# devlog · C(交互页面 / web-c)

Cairn Measure 0.1 · 本地计算页交付记录。负责文件:
`web/index.html`、`web/css/style.css`、`web/js/page.mjs`、`web/js/completion.mjs`、
`web/js/worker.mjs`、`web/js/kernel-mock.js`(均在自己名下;未改动任何他人文件)。

## 一、完成项(对照任务清单)

1. **首屏**:打开即空白计算页 + 已聚焦输入行;无注册/模板/配置。键入四行球密度示例
   即得 `(2.417 ± 0.037) g/cm^3`(mock 与真实内核协议一致)。
2. **行模型**:每行 = 稳定 id 的 cell(`c{counter}{rand}`),源码可编辑(textarea,自动增高)+
   只读结果 + 可折叠详情;宽屏 grid 两栏结果靠右,<720px 单栏结果在下;默认无行号无工具栏,
   悬停/聚焦显示行内动作(复制源码/公式/详情/↑/↓/⚙/✕)与结果动作(复制/公式/✎);
   输入区是纯 textarea + 计算纸横格背景,数学结果渲染在独立区域,不会移动光标。
3. **提交**:回车提交;括号未闭合或行尾二元运算符(含 `±`、`.`、行尾 `=`)在同一 cell 内续行;
   粘贴多行按一个事务拆成多 cell(空行忽略,续行合并,`#` 注释保留给内核处理);
   IME 组合期间回车只确认候选(`isComposing`/`compositionstart|end` 防抖)。
4. **运行**:任何变更把整页 cells 组装 `{"op":"run","language":"0.1","cells":[…]}` 调内核;
   新建行靠内核整页重放,页面只发全文。响应防御性解析(非 JSON/缺字段/未知 kind 均不崩);
   失败时出错行显示 code 徽 + 中文消息 + 修正建议 + “第 L 行 c1–c2 列”定位按钮
   (点击聚焦 textarea 并按码点列选中,不弹模态);失败后**曾有结果**的行标“旧值”徽,
   从未有结果的行只显示错误,不冒充新结果。
5. **结果交互**:点结果值复制(带单位可读文本);悬停“公式”复制本行 LaTeX(latexCells);
   双击/“详情”展开来源 sources + 误差贡献条(±方向着色)+ 单位换算(convertMeasure,带输入框)+
   “一阶传播(±1σ)”说明;测量值 ✎ 就地改中心/误差/单位,带预览,确认只替换对应字面量
   (同时匹配内核原值与换算显示值两套候选;预览不改已提交状态)。
6. **补全**(completion.mjs):键入 `so` 提示 `solve`(内置名忽略大小写,仅 ASCII 前缀);
   键入 `f[` 显示该公式形参并突出输出槽(输出槽由页面侧扫描公式体赋值推断;内置名用签名表);
   点击或 Tab 接受,Esc 收起,回车默认提交原文(引擎从不拦截回车);提示不抢焦点
   (mousedown preventDefault),放不下时翻到光标上方不遮挡编辑行;接受函数名后自动跟出形参提示;
   ±、^、[] 与 ↵提交 为聚焦行下方的点按插入条(触控目标 ≥40px)。
7. **显示定制**:误差 1–3 位有效数字(默认 2,中心对齐同末位)、普通/科学/自动记数、
   目标单位(convertMeasure,异步缓存就地刷新)、紧凑/展开;个人默认存 `cm:ui:settings`,
   项目设置存 doc.settings,行内存 cell.display,优先级 行内 > 项目 > 个人;
   顶栏“显示 ▾”可改个人默认并可“设为本项目设置/清除”;改显示只重渲染,绝不重算。
8. **持久化**(已对接 D 的真实 store.mjs,全部方法按 CONTRACT §6):
   初次输入建任务(createTask 带 title;首条有效语句自动生成可改标题);
   显式提交成功 commitRevision;输入停 500ms saveDraft;顶栏 保存中/已保存/失败 状态灯;
   重开恢复 cell/光标(view.cursor 码点偏移)/滚动;草稿与修订不一致时横幅“恢复草稿/放弃”,
   绝不覆盖最近成功修订;撤销/重做按提交批次(内存栈 + 每次恢复都产生新修订);
   任务菜单:新建/重命名/复制为新实验/最近列表/历史修订(restoreRevision)/导入/导出 .cmeasure/
   复制整页 LaTeX(align 对齐片段);导入失败只显示错误横幅,不破坏已打开任务。
9. **长任务**:运行超过 1.2s 在顶栏出现“取消”;Worker 模式 terminate + 自动重建,
   中断后横幅提供“重新运行”;取消不产生半成品(代数计数器丢弃迟到响应)。
10. **移动端**:断点 <720px 单栏、字号 16px 防 iOS 缩放、`pointer:coarse` 下触控目标 ≥40px。
11. **内核 Worker**(worker.mjs):模块 Worker 内 fetch 探测 `kernel.js` → 动态 import
    (`self.window = self` 垫片兼容 window 全局);主线程只传 JSON 字符串;
    kernel.js 缺失时回退主线程 `window.CairnMeasure`(direct),再退 mock(角落 MOCK 徽标)。

## 二、自测结果(全部通过)

命令(在 `C:\workspace\Projects\Cairn Measure` 下,node v24.24.0):

```
node --check web/js/page.mjs completion.mjs worker.mjs kernel-mock.js store.mjs kernel.js   # 全部 OK
node check-mock.cjs            # mock 内核:45 通过 / 0 失败(五种 kind、诊断、协议、单位、solve、回写)
node check-page-fn.cjs         # 页面纯函数抽取:30 通过 / 0 失败(修约/续行/列换算/字面量替换)
node check-completion.cjs      # 补全引擎:12 通过 / 0 失败(so→solve、Tab、形参提示、Esc、回车不拦截)
node check-page-smoke.cjs      # 端到端冒烟(node+DOM 桩,真实 store.mjs):38 通过 / 0 失败
node check-real-kernel.cjs     # 真实 kernel.js 对接:15 通过 / 0 失败(见"已知缺口")
node check-web-assets.cjs      # 资源引用完整性:全部通过
python -m http.server --directory <repo>/web 8765 + Invoke-WebRequest:
  / /css/style.css /js/page.mjs /js/completion.mjs /js/kernel-mock.js /js/worker.mjs /js/kernel.js → 全部 200
```

端到端冒烟覆盖:boot→mock 回退、键入四行示例→整页运行→结果渲染路径、除零→诊断+旧值、
坏响应→防御保留、buildDoc 形状、真实 store 建任务/提交/草稿(独立记录)/乐观并发冲突/导出导入副本/
openTask 切换/撤销重做产生新修订。测试脚本位于需求工作区 `C:\workspace\Projects\Cairn Measure\check-*.cjs`,
不占用仓库文件。

## 三、降级策略

- **store.mjs 缺失**:先 fetch HEAD 探测再动态 import(避免控制台 404);加载失败或任一方法
  不存在时跳过对应持久化动作,状态栏显示“未持久化”,页面计算/显示功能完整可用。
  所有 store 调用经 `storeCall` 包装,异常吞入 `lastStoreError` 并显示在状态栏。
- **kernel.js 缺失**(当前状态,集成期生成):worker fetch 探测失败 → 主线程检查
  `window.CairnMeasure` → 动态加载 `kernel-mock.js`,右下角显示 MOCK 徽标,关于菜单显示内核版本。
- **Worker 不可用**(file:// 直开、旧浏览器):回退主线程 direct/mock;file:// 下 ES Module
  页面本身不可用,会显示“请通过 http.server 托管”横幅。
- **mock 行为**:默认 25ms 延迟模拟异步;`localStorage.cm:mockDelay=<ms>` 可调,
  `cm:mockSlow=1` 时 8s 延迟,用于手工演练“取消长任务”分支(mock 是同步执行,取消=丢弃结果)。
- **换算失败/目标单位非法**:保留原单位显示,详情面板与结果旁给出提示,不影响其它行。

## 四、语义裁决记录(供主代理复核)

- **单位名作变量名**:需求 §01 示例 `m = 81 +/- 0.3 g`、`r = 2 +/- 0.01 cm` 要求 m/r 可赋值;
  契约 §3“单位名保留不可定义”。页面 mock 的裁决:**赋值允许、`:=` 定义保留名报 syntax**
  (消息“X 是保留的单位名,请换一个名称”)。请与内核 A/B 对齐同一口径,否则验收 01 会失败。
- **预览 vs 提交**:输入去抖 350ms 触发“预览运行”(更新显示,不产生修订);
  显式提交(回车/粘贴事务/增删移行/显示设置写入/撤销重做/测量值确认)成功后 commitRevision。
  若主代理认为预览运行也该入库,可改 `scheduleRun` 一处。
- **旧值语义**:失败 run 后,只有“本次运行前已有显示结果”的行标旧值(含出错行自身);
  从未有结果的行只显示错误。需求 §07“失败时标记后续结果为旧值”按此实现。
- **撤销栈范围**:内存栈按会话;跨会话的历史恢复入口在 任务 ▾ → 历史修订
  (store.revisions + restoreRevision,恢复产生新修订)。

## 五、需人工验收清单(浏览器交互,自动化未覆盖)

1. 键入手感:四行示例逐行回车;行尾 `+`/未闭合 `[` 回车续行;`2 +/- 0.3 g` 后直接回车提交。
2. 粘贴多行(含空行、注释行、续行)拆分为多 cell 且一次重算。
3. 补全:`so`→Tab→`solve[` 形参提示;`f3[` 输出槽高亮;Esc/回车行为;± ^ [] 插入条。
4. 结果点击复制、双击/详情展开、误差贡献条、单位换算输入 `mm^3` 回车。
5. 测量值 ✎:改中心/误差/单位,预览显示,确认后源码字面量被精确替换。
6. 显示菜单:位数 1/2/3、科学记数、目标单位、紧凑/展开;“设为本项目设置”后新行生效;
   行内 ⚙ 覆盖项目。
7. 持久化:输入后 500ms 状态变“已保存”;关开页面回到原行/光标/滚动;草稿横幅恢复/放弃;
   重命名、复制、最近列表切换、历史修订恢复;导入 §07 的球体积示例 JSON(可手工构造文件)
   → 副本任务;导出下载 .cmeasure。
8. 长任务取消:真实内核下用大范围遍历(如 `each[i,i,9999]` ×多行)触发取消按钮;
   或 mock 下 `localStorage.cm:mockSlow=1` 演练。
9. 移动端(或 DevTools 设备模拟):窄屏布局、触控目标、虚拟键盘下的输入条。
10. IME:中文输入法组合期间回车只确认候选,不触发提交。

## 六、已知缺口

- ~~`web/js/kernel.js` 未接入~~ **已接入并验证**:集成期主代理生成 kernel.js 后,页面无需改动;
  用页面真实请求形状对真实内核做了对接测试(`check-real-kernel.cjs`,15/15 通过):
  球密度 ≈ 2.417 ± 0.037 g/cm^3、五种 kind、f[2,3] params 列 5–6 且部分结果保留、
  latex/convert 协议、language 防线、空行注释无输出。mock 自动降级为回退路径。
  整页 LaTeX 导出中数值侧由页面 teXify(源码侧来自内核 latex),格式为可读级。
- mock 为教学级解释器:覆盖 UI 所需子集(五 kind、七类诊断、solve 一至五次、回写、单位换算),
  数值精度/诊断文案以真实内核为准;mock 的 LaTeX 转换较简陋(仅回退时使用)。
- 并发冲突 UI 提供“载入已保存版本/以当前内容覆盖”两个动作;store 已自动把被拒内容存为副本
  (copyId 在横幅中展示),不做字段级合并。
- 无真实浏览器自动化测试(环境限制);已用 node+DOM 桩端到端冒烟替代,交互项见上清单。
- 撤销栈仅会话内;`Ctrl+Z` 在 textarea 聚焦时走浏览器原生文本撤销(页面级批次撤销用顶栏 ⟲)。
- 显示设置的自由文本单位若非法,导出→导入会被 store 校验拒绝(符合契约“无效单位不得导入”),
  页面在详情/菜单里未预校验单位合法性(真实内核 convert 会报错并显示)。

## 七、给主代理的集成说明

- 内核只需按 CONTRACT §5 提供 `web/js/kernel.js`(挂 `window.CairnMeasure` 或 `globalThis.CairnMeasure`,
  version/runCells/latexCells/convertMeasure);worker.mjs 会垫 `self.window=self`。
  页面启动即探测,无需改 index.html 加 script 标签(加了也兼容,走 direct 分支)。
- store.mjs(D)已交付并全量对接;页面额外消费了 `doc.title`、`createTask(doc.title)`、
  冲突返回的 `copyId/message` —— 均在契约字段范围内。
- 我未修改 `web/js/store.mjs` 及其它任何非名下文件;`devlog/接口变更.md` 无需登记。
