/* HSNT WMS 学习中心 — 简体中文内容
   术语与系统实际显示保持一致（frontend/src/i18n/messages/zh-CN）。 */
(function () {
  window.WMSGuide = window.WMSGuide || { content: {} };

  window.WMSGuide.content.zh = {
    meta: { docTitle: 'HSNT WMS — 交互式用户指南' },

    ui: {
      skipToContent: '跳到正文',
      brandSub: '学习中心',
      searchPlaceholder: '搜索指南…',
      progressLabel: '学习进度',
      resetProgress: '清除我的进度',
      resetConfirm: '清除本设备上已勾选的步骤和测验成绩？',
      resumeTitle: '从上次停下的地方继续',
      resumeBody: '你在 **{title}** 中途停下 — 已勾选 {done} / {total} 步。',
      resumeBtn: '继续',
      stepsDone: '已勾选 {done} / {total}',
      lessonComplete: '课程完成',
      lessonCompleteBody: '**{title}** 的每一步都已勾选。',
      /* ── the v2 shell ──────────────────────────────────────── */
      g2HomeTitle: '你要做什么？',
      g2HomeLead: '找到任务，按步骤操作，看看应该出现什么结果。仓库系统的每一个页面，一次一个任务。',
      g2FindPh: '搜索任务 — “移库”“收货”“邮政编码”…',
      g2ByArea: '按工作分类',
      g2ByAreaSub: '按实际作业顺序排列',
      g2NLessons: '{n} 个课程',
      g2NDone: '已完成 {n}',
      g2Recent: '最近打开',
      g2Home: '首页',
      g2NotFound: '未找到。',
      g2LessonN: '第 {n} 课 / 共 {total} 课',
      g2Steps: '步骤',
      g2StepN: '第 {n} 步',
      g2StepOf: '第 {n} 步 / 共 {total} 步',
      g2Result: '应该出现的结果',
      g2Ticked: '这一步我做完了',
      g2Prev: '上一步',
      g2Next: '下一步',
      g2Progress: '已完成 {done} / {total}',
      g2Who: '谁可以操作',
      g2Prepare: '请先准备好',
      g2Outcome: '完成之后',
      g2Errors: '如果出现错误提示',
      g2Next2: '接下来',
      g2ShotAlt: '{screen} 的界面截图',
      g2ShotMissing: '截图待补充',
      g2ShotMissingHow: '编号标记已按该页面放好',
      g2ResumeTitle: '从上次停下的地方继续',
      g2ResumeBody: '**{title}** — 已完成 {done} / {total} 步。',
      g2ResumeBtn: '继续',
      g2FindStart: '请至少输入两个字符。',
      g2FindNone: '没有与“{q}”匹配的结果。',
      g2FindHits: '匹配到 {n} 个课程',
      g2Chips: [{ q: '移库', t: '移库' }, { q: '收货', t: '收货' }, { q: '上架', t: '上架' }, { q: '领用', t: '领用申请' }, { q: '发运', t: '发运' }, { q: '邮政', t: '邮政编码' }],
      g2Blurbs: {
        start: '登录、首页，以及这个系统是做什么的',
        setup: '其他一切都依赖的主数据',
        inbound: '收货与上架',
        stock: '有多少、在哪里，以及移库',
        outbound: '申请、审批、拣货、打包与发运',
        after: '使用、退回、不良品与报废',
        planning: '项目规划',
        other: '已关闭的功能与边界情况',
      },
      print: '打印',
      toggleMenu: '打开菜单',
      footer: 'HSNT WMS 学习中心 — 依据本仓库的实际实现编写。仅为文档：不读取任何数据，也不改动 WMS。',

      navSectionGuide: '指南',
      navHome: '首页',
      navWorkflow: '业务流程',
      navRoles: '角色指南',
      navModules: '课程',
      navGlossary: '术语表',
      navFaq: '常见问题与排错',
      navCoverage: '覆盖范围与限制',

      eyebrowHome: '总览',
      eyebrowWorkflow: '端到端流程',
      eyebrowRoles: '谁做什么',
      eyebrowModules: '全部课程',
      eyebrowGlossary: '你会遇到的词',
      eyebrowFaq: '出问题的时候',
      eyebrowCoverage: '本指南覆盖了什么',
      eyebrowSearch: '搜索',

      whatIsTitle: '这套系统做什么',
      bigPictureTitle: '仓库流程一览',
      bigPictureLead: '货物要经过九个阶段。点击任一阶段，查看由谁执行、系统记录什么。',
      openWorkflow: '打开交互式流程图',
      flowHint: '点击某个阶段查看详情，然后直接跳到对应课程。',
      flowPick: '请在上方选择一个阶段，查看该阶段发生了什么。',
      flowWhat: '发生了什么',
      flowWho: '由谁执行',
      flowSystem: '系统记录什么',
      flowNext: '下一阶段',
      branchesTitle: '你会遇到的分支路径',
      openLesson: '打开课程',

      quickStartTitle: '新用户快速上手',
      startLesson1: '从第 1 课开始',
      pickMyRole: '查找我的角色',
      audienceTitle: '谁在使用这套系统',
      colRole: '角色',
      colTypicalDay: '一天的典型工作',
      progressTitle: '你的学习进度',
      progressBody: '你已完成 **{total} 课中的 {done} 课**（{pct}%）。勾选完一课清单中的全部步骤，该课即计为完成。进度只保存在本浏览器中，不会上传到任何地方。',

      modulesTitle: '课程',
      modulesLead: '系统中的每个页面对应一课。按业务领域或你的角色筛选，然后逐步练习。',
      filterByGroup: '按领域筛选',
      filterByRole: '按角色筛选',
      allGroups: '全部领域',
      allRoles: '任意角色',
      showing: '显示 {total} 课中的 {count} 课',
      noResults: '没有匹配项。换个更短的词试试。',
      notFound: '该课程不存在。',
      completed: '已完成',

      lessonN: '第 {n} 课，共 {total} 课',
      expandAll: '全部展开',
      collapseAll: '全部收起',
      secPurpose: '这一步的目的',
      secWho: '谁可以使用',
      secWhoNot: '谁不可以',
      secPrepare: '需要先准备什么',
      secSteps: '操作步骤',
      secOutcome: '完成后应看到什么',
      secCautions: '需要注意',
      secErrors: '常见错误及处理',
      secNext: '流程的下一步',
      stepsHint: '做完一步就勾选一步。勾选结果保存在本设备上。',
      markStepDone: '标记该步骤已完成',
      noSteps: '本课没有可勾选的步骤 — 请阅读上面的说明。',
      noErrors: '该页面不会给出特定的错误提示。',

      quizTitle: '检验你的理解',
      quizHint: '全部作答后点击“检查答案”。答错的题会显示原因。',
      quizCheck: '检查答案',
      quizRetry: '再试一次',
      quizScore: '得分：{correct}/{total}。',
      quizPass: '全部正确，很好。',
      quizFail: '请阅读解释后再试一次。',
      quizUnanswered: '还有 {n} 题未作答。',
      quizLast: '本设备上次成绩：{correct}/{total}。',

      glossaryLead: '系统中出现的词语和状态值的通俗解释。',
      faqLead: '系统真实给出的提示，以及对应的处理办法。',

      rbacCaveat: '**重要。** 你看到的菜单按角色名筛选；你实际能否保存由服务器根据权限判定。如果某个账号已改用基于权限的角色，菜单可能显示服务器仍会拒绝的项，反之亦然。若按钮报“Insufficient permissions”，请让管理员检查权限，而不只是角色名。',
      rolePick: '请在上方选择角色，查看其菜单、日常工作和限制。',
      roleCan: '可以做',
      roleCant: '不能做',
      roleDaily: '一天的正常工作',
      roleWorkflow: '该角色参与的流程',
      roleMenus: '该角色能看到的菜单',
      roleMenusHint: '取自系统中真实的菜单规则。服务器端权限仍会在此之上生效。',

      legendTitle: '标签含义',
      coverageTableTitle: '功能覆盖情况',
      colFeature: '功能',
      colStatus: '状态',
      colNote: '说明',
      pendingTitle: '无法确认的部分',
      pendingLead: '以下内容 **不会** 被当作可用功能来讲解。它们要么系统中没有，要么已关闭，要么取决于服务器配置。',

      searchTitle: '“{q}” 的搜索结果',
      searchShort: '请至少输入两个字符。',
      hits: '共 {n} 条结果',
      kindLesson: '课程',
      kindGlossary: '术语',
      kindFaq: '常见问题',
      kindRole: '角色'
    },

    statusLabels: {
      live: '可用', readonly: '仅查看', hidden: '已关闭',
      retired: '已停用', demo: '示例数据', absent: '系统中没有'
    },
    statusHelp: {
      live: '在菜单中且可正常使用。权限允许时可以保存更改。',
      readonly: '页面可以打开，但不再改变库存。其写入操作已被停用。',
      hidden: '代码和数据仍在，但模块被关闭，因此不在菜单中。只有系统管理员可在 系统设置 → 模块 中开启。',
      retired: '仍可查看历史；任何保存都会返回 `410 Gone`，提示“… is retired. Stock now changes only through receiving, requests and returns.”',
      demo: '只显示示例数据。不要当作真实仓库来看。',
      absent: '未找到对应页面或接口。本指南不会讲解它。'
    },

    groupOrder: ['start', 'setup', 'inbound', 'stock', 'outbound', 'after', 'planning', 'other'],
    groups: {
      start: '入门',
      setup: '设置与主数据',
      inbound: '入库',
      stock: '在库库存',
      outbound: '出库',
      after: '使用、退回与报废',
      planning: '计划',
      other: '需要知道的事'
    },

    home: {
      title: 'HSNT WMS 学习中心',
      lead: '让你独立使用这套仓库系统所需的全部内容 — 每个页面一课，顺序与实际作业一致。内容依据系统今天的真实实现编写，而不是依据计划书。',
      stats: [
        { k: '37', l: '课程' },
        { k: '12', l: '用户角色' },
        { k: '9', l: '流程阶段' },
        { k: '3', l: '语言' }
      ],
      notices: [
        { type: 'info', text: '本指南 **仅为文档**。可直接从文件打开，勾选记录保存在你自己的浏览器中，不会触碰仓库系统及其数据。' },
        { type: 'warn', text: '部分功能 **已关闭**（保修、物料计划、二维平面图编辑器），部分功能 **已停用**（循环盘点、库存调整、库存调拨、条码扫描页、直接编辑库存）。在围绕这些功能安排工作前，请先阅读 **覆盖范围与限制**。' }
      ],
      intro: [
        'HSNT WMS 为仓库中的每一个单件保留一条记录：它在哪里、处于什么状态、谁申请的、最终发生了什么。每一次变化都是一份单据 — 收货单、领料申请、履约任务、退回、RTV 案例 — 而每份单据都会留下审计记录。',
        '要记住的规则很简单：**库存不会自己变化，也不能手工更改。** 它之所以变化，是因为你在某份单据上完成了一个步骤。收货把货带进来，上架给它一个库位，申请与审批把它锁定，发运把它发出去，退回再把它带回来。那些过去可以直接改库存的页面，是被有意停用的。',
        '正因为如此，学会这套系统最快的办法就是跟着货走。按顺序学完这些课程，你就等于陪着一个单件，从收货门口一直走到使用它的人手上。'
      ],
      quickStart: [
        { t: '登录', d: '使用管理员给你的用户名。如果系统要求你修改密码，请先完成 — 见第 1 课。' },
        { t: '找到你的角色', d: '打开 **角色指南** 选择你的角色。那里列出你能看到的菜单、可以做什么、不可以做什么。' },
        { t: '了解整体流程', d: '打开 **业务流程**，把九个阶段都点一遍，弄清你的工作处在链条的哪个位置。' },
        { t: '学自己的课程', d: '在 **课程** 页面按你的角色筛选。实际操作时逐步勾选。' },
        { t: '把常见问题放在手边', d: '系统拒绝某个操作时，在 **常见问题与排错** 中搜索确切的提示文字。大多数拒绝都是在保护库存记录的规则。' }
      ],
      audience: [
        { role: '仓库员工 / 拣货员', d: '打开 **工作队列**，清空上架队列，在履约看板上拣货打包，交接货物，并接收退回的货物。' },
        { role: '仓库主管', d: '分配已审批的申请，推动看板上的任务，审批移位和报废，处理收货与冲销，维护仓库结构。' },
        { role: '仓库经理', d: '审批申请，关注仪表板与 SLA，维护产品与业务伙伴主数据、用户和导入导出。' },
        { role: '申请人', d: '提交领料申请，跟踪到发货，然后确认货物的去向 — 已使用、故障，或要退回。' },
        { role: '部门审批人', d: '在审批工作台处理：检查库存，审批或驳回，需要时批量处理。' },
        { role: 'RMA 团队 / RTV 专员', d: '声明 DOA 单件，开 RTV 案例，跟进到换货或贷项通知单，并报废无法退回的货物。' },
        { role: '审计员 / 管理层 / 财务', d: '查看仪表板、报表、计划数据和审计记录。任何地方都没有写入权限。' },
        { role: '系统管理员', d: '完成公司设置，定义仓库、角色、用户、审批规则、系统设置和各类代码；并维护审计记录。' }
      ]
    },

    flow: {
      title: '端到端的仓库流程',
      lead: '九个阶段，顺序由系统强制执行。阶段不能跳过：每一步都是单据上的一步，服务器会先校验，才允许记录下一步。',
      stages: [
        {
          id: 'receive', name: '1. 收货', sub: '货物抵达门口', lesson: 'receiving',
          detail: {
            what: '按实际到货逐行建立收货单（GR），需要序列号或批号的产品要填写对应号码。',
            who: '仓库员工、主管、经理或系统管理员（`receiving.manage`）。',
            system: '收货单以 **待检验**（`QC_PENDING`）开始，所有单件创建为 `PENDING_RECEIVING`。此时任何人都不能使用。',
            next: '检验。'
          }
        },
        {
          id: 'inspect', name: '2. 检验', sub: '质检逐行判定', lesson: 'receiving',
          detail: {
            what: '每一行给出结论：合格、数量短缺、DOA、损坏、错货或配件缺失。序列号和批号可以在此更正。',
            who: '同样是上述仓库角色 — 但已经流转出去的单件不能再次检验。',
            system: '合格与短缺的行进入 **上架队列**（`PENDING_INSPECTION`）。DOA 进入 `RTV_PENDING`。损坏、错货和配件缺失进入 `QUARANTINE`，并生成差异记录。',
            next: '合格行进入上架；其余进入 RTV 或隔离处理。'
          }
        },
        {
          id: 'putaway', name: '3. 上架', sub: '给每个单件一个库位', lesson: 'putaway',
          detail: {
            what: '选择目标 仓库 → 货架 → 库位 并确认。可选的箱体尺寸检查会告诉你纸箱是否放得下。',
            who: '仓库员工及以上（`putaway.manage`）。',
            system: '单件由 `PENDING_INSPECTION → AVAILABLE`，**并带有库位**。库存绝不会在没有库位的情况下变为可用。',
            next: '该单件现已在库，可被申请。'
          }
        },
        {
          id: 'available', name: '4. 可用库存', sub: '在库，未被占用', lesson: 'inventory',
          detail: {
            what: '单件位于库位中，状态为 **可用**，出现在库存、报表以及申请人看到的可用数量里。',
            who: '所有人都能查看。没有人能手工修改 — 直接编辑库存已被停用。',
            system: '按单件保存余额与流转历史；库存详情抽屉展示该单件的收货、流转、RTV/RMA 和审计信息。',
            next: '一张领料申请，或移位到更合适的库位。'
          }
        },
        {
          id: 'request', name: '5. 领料申请', sub: '有人申请货物', lesson: 'requests',
          detail: {
            what: '申请人填写：RMA 案例号、按品牌和 SKU 选择物料、数量、领取方式（自取或配送）、备注。提交之前都是 **草稿**。',
            who: '任何已登录用户，为自己提交。',
            system: '提交后状态由 `DRAFT` → `SUBMITTED`，并通知审批人。只有申请人本人能提交，且只有草稿可以提交。',
            next: '审批。'
          }
        },
        {
          id: 'approve', name: '6. 审批', sub: '核对并决定', lesson: 'approvals',
          detail: {
            what: '审批人看到每张申请及实时库存校验（充足 / 短缺 n），然后逐张或批量审批、驳回。驳回必须填写原因。',
            who: '系统管理员、仓库经理、部门审批人（`request.approve`）。主管也能看到该工作台。',
            system: '状态变为 `APPROVED` 或 `REJECTED`。申请人永远不能审批自己的申请。启用多级规则时，申请会保持 **待审批** 直到所有环节都通过。',
            next: '在履约看板上进行分配。'
          }
        },
        {
          id: 'fulfil', name: '7. 分配、拣货、打包', sub: '仓库开始备货', lesson: 'fulfillment',
          detail: {
            what: '分配把已审批的申请转成履约任务，并按 **先进先出** 预留单件。随后逐行拣货并装箱打包。',
            who: '仓库员工及以上（`fulfillment.manage`）。',
            system: '任务按 `ALLOCATED → PICKING → PICKED → PACKING → PACKED` 推进。一张申请同时只能有一个有效任务；同一行只能拣一次。',
            next: '创建发运单并确认发运。'
          }
        },
        {
          id: 'issue', name: '8. 发货出库', sub: '发运或交接', lesson: 'fulfillment',
          detail: {
            what: '创建发运单（承运商、运单号、收货人）并确认发运。自取时，交接页面记录实际领走货物的人。',
            who: '仓库员工及以上（`fulfillment.manage`）。',
            system: '**确认发运就是发货出库** — 这一步才真正扣减库存。它不能跳过：在已打包任务上点“下一步”会被拒绝并提示 “Goods issue cannot be skipped”。',
            next: '确认送达，然后由申请人结清货物去向。'
          }
        },
        {
          id: 'settle', name: '9. 使用与退回', sub: '闭环', lesson: 'issued-items',
          detail: {
            what: '申请人按需逐件记录：已使用、DOA、故障、未使用或错货。',
            who: '申请人；RMA 团队、主管或经理可代为记录。',
            system: '已使用 → `CONSUMED`。DOA 或故障 → `RTV_PENDING` 并自动开 RTV 案例。未使用或错货 → 单件保持已发出状态，直到仓库实际收回，然后重新走上架流程。',
            next: '当所有已发出的单件都结清、且没有待退回的货物时，申请关闭。'
          }
        }
      ],
      branches: [
        { t: '检验时发现 DOA', d: '单件直接进入 `RTV_PENDING`。在 **DOA / 故障品** 页面开 RTV 案例并退回供应商。' },
        { t: '检验时发现损坏或错货', d: '单件被置于 `QUARANTINE` 并生成差异记录。与供应商处理完后，再声明 DOA 或报废。' },
        { t: '未使用的货物要退回', d: '申请人标记“未使用”或“错货”，仓库在 **退货入库** 核验，单件随后回到上架队列且不带库位。' },
        { t: '使用后发现故障', d: '在已发出单件上记录 DOA 或故障会自动开 RTV 案例，无需单独声明。' },
        { t: '供应商换货', d: '换货品 **通过收货入库**，因此要像普通收货一样检验并上架。每个案例只能收一次换货。' },
        { t: '没有可退回的东西', d: '既不能用又不能退的货物走 **报废管理**：申请 → 审批 → 处置。只有处置时库存才减少。' },
        { t: '放错库位', d: '使用 **库位移位**：申请 → 审批 → 确认已移动。只有有人确认货物实际移动后，库存才会变化。' },
        { t: '收货单录错', d: '在收货页面冲销该收货单并填写原因，必须在任何单件流转之前，且不能由录入者本人操作。' }
      ]
    },

    coverage: {
      title: '覆盖范围与限制',
      lead: '本指南覆盖了什么，以及有意不作出哪些承诺。凡是无法从系统中确认的内容，都会如实标注，而不会写成可用功能。',
      rows: [
        { item: '收货与检验', status: 'live', note: '完整流程，含文件导入与收货冲销。', lesson: 'receiving' },
        { item: '上架', status: 'live', note: '必须选择目标库位；可选的箱体尺寸检查。', lesson: 'putaway' },
        { item: '库存', status: 'readonly', note: '库存列表与详情抽屉。没有编辑、改状态、调拨或调整操作。', lesson: 'inventory' },
        { item: '库位移位', status: 'live', note: '申请 → 审批 → 确认已移动，限同一仓库，最多 50 行。', lesson: 'relocation' },
        { item: '领料申请', status: 'live', note: '草稿 → 提交 → 审批；自取或配送。', lesson: 'requests' },
        { item: '审批工作台与审批规则', status: 'live', note: '支持单张与批量决定；多级规则需开启审批引擎。', lesson: 'approvals' },
        { item: '履约 — 分配、拣货、打包、发运', status: 'live', note: '一张申请一个任务；确认发运即发货出库。', lesson: 'fulfillment' },
        { item: '交接', status: 'live', note: '确认收货人并发给 RMA。', lesson: 'handover' },
        { item: '使用确认与退回', status: 'live', note: '可逐件记录：已使用 / DOA / 故障 / 未使用 / 错货。', lesson: 'issued-items' },
        { item: 'DOA、RTV、换货、贷项通知单', status: 'live', note: '每个单件只能有一个未结案例；换货通过收货入库。', lesson: 'rtv' },
        { item: '报废管理', status: 'live', note: '处置才是减少库存的步骤，并且必须填写处置方式。', lesson: 'scrap' },
        { item: '仓库、货架与库位主数据', status: 'live', note: '货架模板、批量生成库位、删除前的影响检查。', lesson: 'warehouse-master' },
        { item: '仓库作业与三维视图', status: 'live', note: '货架与库位占用情况及三维视图，均来自真实库存位置。', lesson: 'warehouse-operations' },
        { item: '交互式三维仓库（`/warehouse-layout/smart-3d`）', status: 'demo', note: '仅示例数据 — 页面本身已说明。', lesson: 'warehouse-operations' },
        { item: '用户、角色与权限', status: 'live', note: '传统角色与基于权限的角色并行。', lesson: 'roles' },
        { item: '系统设置、设置清单、列表与代码、公司资料', status: 'live', note: '九项设置；八个清单步骤依据实时数据计算。', lesson: 'system-settings' },
        { item: '导入 / 导出', status: 'live', note: '可导入产品、用户和仓库库位；四种导出类型。', lesson: 'import-export' },
        { item: '库存与序列号导入', status: 'retired', note: '返回 410。期初库存现在来自收货单。', lesson: 'import-export' },
        { item: '报表、仪表板、工作队列、通知、审计记录', status: 'live', note: '仪表板含作业控制塔与仓库空间两个标签；报表有三个标签。', lesson: 'dashboard' },
        { item: '项目计划', status: 'live', note: '模板、项目、方案、计算结果、提交 → 审批。', lesson: 'planning' },
        { item: '保修', status: 'hidden', note: '后端完整；模块默认关闭。', lesson: 'switched-off' },
        { item: '物料计划（MRP）', status: 'hidden', note: '后端完整；模块默认关闭。', lesson: 'switched-off' },
        { item: '二维平面图编辑器', status: 'hidden', note: '编辑标签默认隐藏；三维视图不受影响。', lesson: 'switched-off' },
        { item: '循环盘点', status: 'retired', note: '仅保留历史。所有写入返回 410。', lesson: 'switched-off' },
        { item: '库存调整', status: 'retired', note: '仅保留历史。', lesson: 'switched-off' },
        { item: '库存调拨', status: 'retired', note: '仅保留历史。库位之间的移动请用库位移位。', lesson: 'switched-off' },
        { item: '条码扫描页', status: 'retired', note: '请在收货、上架、拣货、发运或 RTV 页面内扫描。', lesson: 'switched-off' },
        { item: '手工选择拣货库位', status: 'absent', note: '未找到页面或接口。单件与库位由先进先出的分配决定，并打印在拣货单上。', lesson: 'fulfillment' },
        { item: '独立的“库存发出”页面', status: 'absent', note: '发货出库就是履约看板上的确认发运步骤。', lesson: 'fulfillment' }
      ],
      pending: [
        '**手工选择拣货库位** — 系统中完全没有实现。',
        '**通知的邮件发送** 以及发送状态页面 — 代码存在，但编写本指南时未实际发送或观察过。',
        '**打印输出**（标签、拣货单、封面页、二维码）— 已说明接口及其限制，但未核对纸面效果。',
        '**公开的申请引用页 `/r`**（用于二维码确认收货）— 依据代码说明，未实际操作。',
        '**任何被关闭模块背后的内容**（保修、MRP、二维平面图）— 不作逐步讲解，因为未在开启该模块的实例上验证过。',
        '**库存在何时预留** 取决于服务器开关：审批时（默认）或分配时。请在 系统设置 → *Stock reservation and release rule* 中查看你所在实例的情况。',
        '**多级审批** 只有在服务器开启审批引擎时才生效。未开启时，一次审批即决定整张申请。',
        '数据模型中存在、但没有任何按钮会设置的状态：收货单上的 `QC_HOLD`，以及作为独立操作的 `RTV_REQUIRED`、`PENDING_SHIPMENT`、`CREDIT_NOTE_PENDING`，还有作为库位状态的 `RTV`。'
      ]
    },

    roles: { title: '角色指南', lead: '选择你的角色，查看你会得到哪些菜单、可以做什么、系统会拒绝什么，以及一天的正常工作是什么样子。', items: [] },
    glossary: [],
    faq: [],
    lessons: []
  };
})();
