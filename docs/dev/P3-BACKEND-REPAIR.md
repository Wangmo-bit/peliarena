# P3后端有限修复 · Lead裁决

## 锚点与范围

冷审3c15c25（P3 WIP0a3f351代码），业务蓝图D6/D8/D10/D16不变。两个P1采纳，四个P2在本轮低成本收敛。UI另一个dev只写前端，后端在独立worktree修，最终Lead合流同HEAD验收。

允许写：`server/catalog.mjs`、`server/http.mjs`；`test/catalog.test.mjs`、`test/api.test.mjs`、`test/share.test.mjs`；`package.json`、`package-lock.json`仅新增已批准 `@xmldom/xmldom@0.9.12`。其余禁写，不改评分/事务/share结构/前端/默认数据/旧tests/文档台账。无新生成/上传系统。

## 闭合修复清单

1. **P1 SVG门**：借成熟XML DOM解析，不靠全文正则猜属性。正例BOM、XML声明、根前注释、无外部/实体的简单DOCTYPE可验证，原字节不改写。**拒绝外部DTD(SYSTEM/PUBLIC)、ENTITY/内部子集**，不要为“兼容”剥掉恶意DTD后放行原文。无引号属性是非法XML，应明确拒绝，不必支持。属性单双引号、xlink:href与XML实体解码后的资源引用都检查；SMIL改href/xlink:href保守拒绝或验证所有from/to/values为本地引用，不能动画切到外网。style/CDATAs取真实内容、去CSS/XML注释后判动画/reduce声明，不允许注释冒充；保留demo严格分支。全画布rect的百分比/数值尺寸、根内联background明显不透明要拒，不能把解析完成宣称为任意SVG净化/透明度证明；不做自动改图。
2. **P1可选字段**：live来源/版本/日期/耗时以及music可选字段的undefined归一null，未知不能猜。0耗时仍是0、非法类型/日期照拒。demo不能填真实来源的原负例保留。music.status缺省沿既有意图planned；完全未配仍用内置已核许可默认音乐。自定义src缺title等不假套Fupi署名。
3. **P2版本基数**：发布目录每个参赛版本>=2条，明确错误，而非200 meta让前端全站失败。此目录不是未采完的草稿工作流，不新增草稿管理。
4. **P2音乐src**：与前端本地资源合同一致，非空src只允许站内绝对路径（不是`//外站`、反斜线或http(s)），错误在后端配置校验。未知元数据仍null。
5. **P2 NEW字段**：movement为new时对外baselineRank=null；不改变内部基准排序/已有条目的delta计算。
6. **P2 root一致性**：factory的root用于catalog/DB/实际艺术文件；context保存该数据根，所有匿名art/entry art/数据静态路径使用正确根并保持realpath边界。**web应用/字体/vendor资源仍来自当前checkout代码根**，不能因隔离数据根没有web而全页404；不开放HTTP参数指定root。非仓库临时目录中的live SVG必须能原样取回，字节hash一致。

## 验收

- 新正负用例覆盖冷审的XML前导/注释假动画/单双或无引号外链/SMIL href/100%白背景/缺省元数据/缺省music元数据/单条版本/外链music/NEW baseline/null/隔离root art。
- 原31测试与原demo安全/同版去重/真实来源禁止伪填负例保留，不为换绿删松。`npm run check`、`npm test`全绿，聚焦真HTTP/SQLite而非mock。
- 原作GET字节不变，CSP只SVG允许自身style、HTML仍严格，source受控目录不越界。
- 只修上述6项；完成commit+文件/实际门/偏差报告，停止。Lead裁决复验后再统一集成。
