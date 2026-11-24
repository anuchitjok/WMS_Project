/* HSNT WMS Learning Center — English content.
   Every statement here was traced to the implementation in this repository. */
(function () {
  window.WMSGuide = window.WMSGuide || { content: {} };

  var SA = 'SYSTEM_ADMIN', WM = 'WAREHOUSE_MANAGER', WS = 'WAREHOUSE_SUPERVISOR',
      WF = 'WAREHOUSE_STAFF', RQ = 'REQUESTER', DA = 'DEPT_APPROVER',
      RMA = 'RMA_TEAM', RTV = 'RTV_OFFICER', FV = 'FINANCE_VIEWER',
      BV = 'BRAND_VIEWER', MV = 'MGMT_VIEWER', AU = 'AUDITOR';

  var OPERATORS = [SA, WM, WS, WF];

  window.WMSGuide.content.en = {
    meta: { docTitle: 'HSNT WMS — Interactive User Guide' },

    ui: {
      skipToContent: 'Skip to content',
      brandSub: 'Learning Center',
      searchPlaceholder: 'Search the guide…',
      progressLabel: 'Your progress',
      resetProgress: 'Reset my progress',
      resetConfirm: 'Clear all ticked steps and quiz scores on this device?',
      resumeTitle: 'Carry on where you stopped',
      resumeBody: 'You were part way through **{title}** — {done} of {total} steps ticked.',
      resumeBtn: 'Carry on',
      stepsDone: '{done} of {total} ticked',
      lessonComplete: 'Lesson finished',
      lessonCompleteBody: 'Every step of **{title}** is ticked.',
      /* ── the v2 shell ──────────────────────────────────────── */
      g2HomeTitle: 'What do you need to do?',
      g2HomeLead: 'Find the job, follow the steps, see what should happen. Every screen in the warehouse system, one task at a time.',
      g2FindPh: 'Search for a task — "move stock", "receive goods", "postal code"…',
      g2ByArea: 'By area of work',
      g2ByAreaSub: 'in the order the work happens',
      g2NLessons: '{n} lessons',
      g2NDone: '{n} finished',
      g2Recent: 'Recently opened',
      g2Home: 'Home',
      g2NotFound: 'Not found.',
      g2LessonN: 'Lesson {n} of {total}',
      g2Steps: 'Steps',
      g2StepN: 'Step {n}',
      g2StepOf: 'Step {n} of {total}',
      g2Result: 'What should happen',
      g2Ticked: 'I have done this step',
      g2Prev: 'Back',
      g2Next: 'Next step',
      g2Progress: '{done} of {total} done',
      g2Who: 'Who can do this',
      g2Prepare: 'Have this ready',
      g2Outcome: 'When it is finished',
      g2Errors: 'If you see an error',
      g2Next2: 'After this',
      g2ShotAlt: 'Screenshot of {screen}',
      g2ShotMissing: 'Screenshot to be added',
      g2ShotMissingHow: 'The numbered markers are already placed for the screen',
      g2ResumeTitle: 'Carry on where you stopped',
      g2ResumeBody: '**{title}** — {done} of {total} steps done.',
      g2ResumeBtn: 'Carry on',
      g2FindStart: 'Type at least two characters.',
      g2FindNone: 'Nothing matches “{q}”.',
      g2FindHits: '{n} lessons match',
      g2Chips: [{ q: 'move stock', t: 'Move stock' }, { q: 'receive', t: 'Receive goods' }, { q: 'putaway', t: 'Put away' }, { q: 'withdrawal', t: 'Request items' }, { q: 'ship', t: 'Ship an order' }, { q: 'postal', t: 'Postal code' }],
      g2Blurbs: {
        start: 'Signing in, the dashboard, and what the system is for',
        setup: 'The master data everything else is built on',
        inbound: 'Receiving goods and putting them away',
        stock: 'What is on hand, where it is, and moving it',
        outbound: 'Requests, approval, picking, packing and shipping',
        after: 'Usage, returns, defects and disposal',
        planning: 'Project planning',
        other: 'Switched-off features and the edges',
      },
      print: 'Print',
      toggleMenu: 'Open menu',
      footer: 'HSNT WMS Learning Center — built from the implementation in this repository. Documentation only: it reads no data and changes nothing in the WMS.',

      navSectionGuide: 'Guide',
      navHome: 'Home',
      navWorkflow: 'Workflow',
      navRoles: 'Role guide',
      navModules: 'Lessons',
      navGlossary: 'Glossary',
      navFaq: 'FAQ & troubleshooting',
      navCoverage: 'Coverage & limits',

      eyebrowHome: 'Overview',
      eyebrowWorkflow: 'End-to-end process',
      eyebrowRoles: 'Who does what',
      eyebrowModules: 'All lessons',
      eyebrowGlossary: 'Words you will meet',
      eyebrowFaq: 'When something goes wrong',
      eyebrowCoverage: 'What this guide covers',
      eyebrowSearch: 'Search',

      whatIsTitle: 'What this system does',
      bigPictureTitle: 'The warehouse flow at a glance',
      bigPictureLead: 'Goods move through nine stages. Click any stage to see who does it and what the system records.',
      openWorkflow: 'Open the interactive workflow',
      flowHint: 'Click a stage to open its details, then jump straight to the lesson.',
      flowPick: 'Pick a stage above to see what happens there.',
      flowWhat: 'What happens',
      flowWho: 'Who does it',
      flowSystem: 'What the system records',
      flowNext: 'Next stage',
      branchesTitle: 'Side routes you will meet',
      openLesson: 'Open lesson',

      quickStartTitle: 'Quick start for a new user',
      startLesson1: 'Start with lesson 1',
      pickMyRole: 'Find my role',
      audienceTitle: 'Who uses the system',
      colRole: 'Role',
      colTypicalDay: 'What a typical day looks like',
      progressTitle: 'Your learning progress',
      progressBody: 'You have finished **{done} of {total}** lessons ({pct}%). A lesson counts as finished when every step in its checklist is ticked. Progress is saved in this browser only — nothing is sent anywhere.',

      modulesTitle: 'Lessons',
      modulesLead: 'One lesson per screen in the system. Filter by area or by your role, then work through the steps.',
      filterByGroup: 'Filter by area',
      filterByRole: 'Filter by role',
      allGroups: 'All areas',
      allRoles: 'Any role',
      showing: 'Showing {count} of {total} lessons',
      noResults: 'Nothing matches. Try a shorter word.',
      notFound: 'That lesson does not exist.',
      completed: 'Completed',

      lessonN: 'Lesson {n} of {total}',
      expandAll: 'Expand all',
      collapseAll: 'Collapse all',
      secPurpose: 'What this is for',
      secWho: 'Who can use it',
      secWhoNot: 'Who cannot',
      secPrepare: 'What to prepare first',
      secSteps: 'Step by step',
      secOutcome: 'What you should see afterwards',
      secCautions: 'Watch out for',
      secErrors: 'Common errors and what to do',
      secNext: 'What happens next',
      stepsHint: 'Tick each step as you do it. Your ticks are saved on this device.',
      markStepDone: 'Mark this step done',
      noSteps: 'This lesson has no clickable steps — read the notes above.',
      noErrors: 'No specific error messages are raised by this screen.',

      quizTitle: 'Check your understanding',
      quizHint: 'Answer every question, then press Check. Wrong answers show the reason.',
      quizCheck: 'Check answers',
      quizRetry: 'Try again',
      quizScore: 'Score: {correct}/{total}.',
      quizPass: 'All correct — well done.',
      quizFail: 'Read the explanations and try again.',
      quizUnanswered: '{n} question(s) not answered.',
      quizLast: 'Last attempt on this device: {correct}/{total}.',

      glossaryLead: 'Plain-language meaning of the words and status values the system shows you.',
      faqLead: 'The real messages the system shows, and what to do about each one.',

      rbacCaveat: '**Important.** The menu you see is filtered by your role name. What you are actually allowed to save is decided by the server from your permissions. If a user has been moved to a permission-based role, the menu can show an item the server still refuses — and the reverse. If a button fails with “Insufficient permissions”, ask your administrator to check your permissions, not just your role name.',
      rolePick: 'Pick a role above to see its menus, its daily routine and its limits.',
      roleCan: 'Can do',
      roleCant: 'Cannot do',
      roleDaily: 'A normal working day',
      roleWorkflow: 'Workflows this role takes part in',
      roleMenus: 'Menus this role sees',
      roleMenusHint: 'Taken from the real menu rules in the application. Server permissions still apply on top of this.',

      legendTitle: 'What the labels mean',
      coverageTableTitle: 'Feature coverage',
      colFeature: 'Feature',
      colStatus: 'Status',
      colNote: 'Note',
      pendingTitle: 'Could not be confirmed',
      pendingLead: 'These are **not** taught as working features. They were either not found in the system, are switched off, or depend on server configuration.',

      searchTitle: 'Results for “{q}”',
      searchShort: 'Type at least two characters.',
      hits: '{n} result(s)',
      kindLesson: 'Lesson',
      kindGlossary: 'Glossary',
      kindFaq: 'FAQ',
      kindRole: 'Role'
    },

    statusLabels: {
      live: 'Live', readonly: 'View only', hidden: 'Switched off',
      retired: 'Retired', demo: 'Demo data', absent: 'Not in the system'
    },
    statusHelp: {
      live: 'In the menu and working. You can save changes if your permissions allow it.',
      readonly: 'The screen works, but it no longer changes stock. Its write actions were retired.',
      hidden: 'The code and data exist, but the module is switched off, so it is not in the menu. Only a system administrator can switch it on in System Settings → Modules.',
      retired: 'Reading history still works; every save answers `410 Gone` with the message “… is retired. Stock now changes only through receiving, requests and returns.”',
      demo: 'Shows sample data only. Do not read it as your real warehouse.',
      absent: 'No screen or endpoint for this was found. This guide does not teach it.'
    },

    groupOrder: ['start', 'setup', 'inbound', 'stock', 'outbound', 'after', 'planning', 'other'],
    groups: {
      start: 'Getting started',
      setup: 'Set-up & master data',
      inbound: 'Goods in',
      stock: 'Stock on hand',
      outbound: 'Goods out',
      after: 'Use, return & disposal',
      planning: 'Planning',
      other: 'Good to know'
    },

    home: {
      title: 'HSNT WMS Learning Center',
      lead: 'Everything you need to run the warehouse system on your own — one lesson per screen, in the order the work actually happens. Written from the system as it is built today, not from a plan.',
      stats: [
        { k: '37', l: 'lessons' },
        { k: '12', l: 'user roles' },
        { k: '9', l: 'workflow stages' },
        { k: '3', l: 'languages' }
      ],
      notices: [
        { type: 'info', text: 'This guide is **documentation only**. It opens straight from a file, keeps your ticks in your own browser, and never touches the warehouse system or its data.' },
        { type: 'warn', text: 'Some features are **switched off** (Warranty, Material Planning, the 2D floor-plan editor) and some are **retired** (Cycle Count, Stock Adjustment, Stock Transfer, the Barcode Scanner page, direct stock editing). See **Coverage & limits** before you plan work around them.' }
      ],
      intro: [
        'HSNT WMS keeps one record of every unit in the warehouse: where it is, what state it is in, who asked for it and what finally happened to it. Every change is a document — a receipt, a request, a fulfillment task, a return, an RTV case — and every document leaves an audit entry.',
        'That is the rule to remember: **stock never changes by itself and never changes by hand.** It changes because you completed a step on a document. Receiving brings units in, putaway gives them a bin, a request and its approval commit them, dispatch issues them out, and returns bring them back. Screens that used to let you edit stock directly have been retired on purpose.',
        'Because of that, the fastest way to learn the system is to follow the goods. Work through the lessons in order and you will have walked a unit from the delivery door to the person who used it.'
      ],
      quickStart: [
        { t: 'Sign in', d: 'Use the username your administrator gave you. If you are asked to change your password, do it before anything else — see lesson 1.' },
        { t: 'Find your role', d: 'Open **Role guide** and pick your role. It lists the menus you will see, what you may do and what you may not.' },
        { t: 'Learn the flow', d: 'Open **Workflow** and click through the nine stages so you know where your job sits in the chain.' },
        { t: 'Do your own lessons', d: 'On the **Lessons** screen, filter by your role. Tick each step as you practise it.' },
        { t: 'Keep the FAQ handy', d: 'When the system refuses something, search the exact message in **FAQ & troubleshooting** — most refusals are a rule protecting the stock record.' }
      ],
      audience: [
        { role: 'Warehouse staff / picker', d: 'Open **Work Queue**, clear the putaway queue, pick and pack the tasks on the Fulfillment Board, hand goods over, receive returns back in.' },
        { role: 'Warehouse supervisor', d: 'Allocate approved requests, keep the board moving, approve relocations and scrap, run receipts and reversals, keep the warehouse structure tidy.' },
        { role: 'Warehouse manager', d: 'Approve requests, watch the dashboard and SLA, manage product and partner master data, users and import/export.' },
        { role: 'Requester', d: 'Raise a withdrawal request, follow it to issue, then confirm what happened to the goods — used, defective or coming back.' },
        { role: 'Department approver', d: 'Work the Approval Workspace: check stock, approve or reject, in bulk when needed.' },
        { role: 'RMA team / RTV officer', d: 'Declare DOA units, open RTV cases, follow them to replacement or credit note, dispose of what cannot be returned.' },
        { role: 'Auditor / management / finance', d: 'Read dashboards, reports, planning figures and the audit trail. No write access anywhere.' },
        { role: 'System administrator', d: 'Set the company up, define warehouses, roles, users, approval rules, settings and codes; keep the audit trail healthy.' }
      ]
    },

    flow: {
      title: 'The end-to-end warehouse flow',
      lead: 'Nine stages, in the order the system enforces them. A stage cannot be skipped: each one is a document step that the server checks before it will record the next.',
      stages: [
        {
          id: 'receive', name: '1. Goods Receiving', sub: 'Goods arrive at the door', lesson: 'receiving',
          detail: {
            what: 'A receipt (GR) is created for what physically arrived, line by line, with serial or batch numbers where the product needs them.',
            who: 'Warehouse staff, supervisor, manager or system admin (`receiving.manage`).',
            system: 'The receipt opens at **Awaiting Inspection** (`QC_PENDING`) and every unit is created at `PENDING_RECEIVING`. Nothing is available to anyone yet.',
            next: 'Inspection.'
          }
        },
        {
          id: 'inspect', name: '2. Inspection', sub: 'QC decides line by line', lesson: 'receiving',
          detail: {
            what: 'Each line gets an outcome: good, short quantity, DOA, damaged, wrong item or missing accessories. Serial and batch numbers can be corrected here.',
            who: 'The same warehouse roles — but a unit that already moved on can never be re-inspected.',
            system: 'Good and short lines go to the **putaway queue** (`PENDING_INSPECTION`). DOA goes to `RTV_PENDING`. Damaged, wrong item and missing accessories go to `QUARANTINE`, and a discrepancy record is filed.',
            next: 'Putaway for the good lines; RTV or quarantine handling for the rest.'
          }
        },
        {
          id: 'putaway', name: '3. Putaway', sub: 'Give every unit a bin', lesson: 'putaway',
          detail: {
            what: 'Pick the destination Warehouse → Rack → Slot and confirm. An optional box-size check tells you whether the carton fits the slot.',
            who: 'Warehouse staff and above (`putaway.manage`).',
            system: 'The unit moves `PENDING_INSPECTION → AVAILABLE` **with a slot**. Stock never becomes available without a bin.',
            next: 'The unit is now on hand and can be requested.'
          }
        },
        {
          id: 'available', name: '4. Available stock', sub: 'On hand, nothing committed', lesson: 'inventory',
          detail: {
            what: 'The unit sits in its slot at **Available** and shows up in Inventory, Reports and the available quantity requesters see.',
            who: 'Everyone can read it. Nobody can edit it by hand — direct stock editing was retired.',
            system: 'Balance and movement history are kept per unit; the stock detail drawer shows receiving, movement, RTV/RMA and audit for that unit.',
            next: 'A withdrawal request, or a relocation to a better slot.'
          }
        },
        {
          id: 'request', name: '5. Withdrawal Request', sub: 'Someone asks for goods', lesson: 'requests',
          detail: {
            what: 'The requester builds a request: RMA case number, items by brand and SKU, quantity, delivery method Collect or Ship, remarks. It is a **Draft** until submitted.',
            who: 'Any signed-in user, for themselves.',
            system: 'Status `DRAFT` → `SUBMITTED` on submit. Approvers are notified. Only the requester can submit, and only a draft can be submitted.',
            next: 'Approval.'
          }
        },
        {
          id: 'approve', name: '6. Approval', sub: 'Check and decide', lesson: 'approvals',
          detail: {
            what: 'The approver sees each request with a live stock check (enough / short by n) and approves or rejects, singly or in bulk. Rejection needs a reason.',
            who: 'System admin, warehouse manager, department approver (`request.approve`). Supervisors see the workspace too.',
            system: 'Status becomes `APPROVED` or `REJECTED`. A requester can never approve their own request. With multi-step rules switched on, the request stays **Pending Approval** until every step has approved.',
            next: 'Allocation on the Fulfillment Board.'
          }
        },
        {
          id: 'fulfil', name: '7. Allocate, pick, pack', sub: 'The warehouse prepares it', lesson: 'fulfillment',
          detail: {
            what: 'Allocation turns an approved request into a fulfillment task and reserves units **FIFO**. Then the task is picked line by line and packed into cartons.',
            who: 'Warehouse staff and above (`fulfillment.manage`).',
            system: 'Task runs `ALLOCATED → PICKING → PICKED → PACKING → PACKED`. One live task per request; a line can be picked once only.',
            next: 'Shipment and dispatch.'
          }
        },
        {
          id: 'issue', name: '8. Goods issue', sub: 'Dispatch or hand over', lesson: 'fulfillment',
          detail: {
            what: 'Create the shipment (carrier, tracking, receiver) and confirm dispatch. For a collection, Handover records who physically took the goods.',
            who: 'Warehouse staff and above (`fulfillment.manage`).',
            system: '**Dispatch is the goods issue** — this is the step that takes the units out of stock. It cannot be skipped: pressing Next on a packed task refuses with “Goods issue cannot be skipped”.',
            next: 'Delivery confirmation, then the requester settles what happened.'
          }
        },
        {
          id: 'settle', name: '9. Use & return', sub: 'Close the loop', lesson: 'issued-items',
          detail: {
            what: 'The requester records, per unit if needed: Used, DOA, Defective, Unused or Wrong item.',
            who: 'The requester; the RMA team, a supervisor or a manager can do it on their behalf.',
            system: 'Used → `CONSUMED`. DOA or Defective → `RTV_PENDING` plus an RTV case. Unused or Wrong item → the unit stays issued until the warehouse receives it back, then it goes through putaway again.',
            next: 'The request closes once every issued unit is settled and nothing is waiting to come back.'
          }
        }
      ],
      branches: [
        { t: 'DOA found at inspection', d: 'The unit goes straight to `RTV_PENDING`. Open an RTV case from **DOA / Defective** and return it to the vendor.' },
        { t: 'Damaged or wrong item at inspection', d: 'The unit is put on hold in `QUARANTINE` with a discrepancy record. Resolve it with the vendor, then declare DOA or scrap it.' },
        { t: 'Unused goods coming back', d: 'The requester flags Unused or Wrong item, the warehouse verifies the goods in **Returns — Inbound**, and the unit re-enters the putaway queue with no slot.' },
        { t: 'Defective after use', d: 'Recording DOA or Defective on an issued unit opens an RTV case automatically — no separate declaration needed.' },
        { t: 'Vendor replacement', d: 'A replacement is received **through Goods Receiving**, so it is inspected and put away like any other receipt. One replacement per case.' },
        { t: 'Nothing to return', d: 'Goods that cannot be used or returned go through **Scrap**: request → approve → dispose. Stock leaves only at disposal.' },
        { t: 'Wrong slot', d: 'Use **Location Relocation**: request → approve → confirm moved. Stock changes only when someone confirms the goods were physically moved.' },
        { t: 'Receipt entered by mistake', d: 'Reverse the receipt from Goods Receiving, with a reason, before any unit has moved on. Not by the person who entered it.' }
      ]
    },

    coverage: {
      title: 'Coverage & limits',
      lead: 'What this guide covers, and what it deliberately does not claim. Anything that could not be confirmed in the system is listed as such instead of being written up as a feature.',
      rows: [
        { item: 'Goods Receiving & inspection', status: 'live', note: 'Full lifecycle incl. file import and receipt reversal.', lesson: 'receiving' },
        { item: 'Putaway', status: 'live', note: 'Destination slot required; optional box-fit check.', lesson: 'putaway' },
        { item: 'Inventory', status: 'readonly', note: 'Stock list and detail drawer. No edit, status, transfer or adjust actions.', lesson: 'inventory' },
        { item: 'Location Relocation', status: 'live', note: 'Request → approve → confirm moved, one warehouse, max 50 lines.', lesson: 'relocation' },
        { item: 'Withdrawal Requests', status: 'live', note: 'Draft → submit → approve; Collect or Ship.', lesson: 'requests' },
        { item: 'Approval Workspace & rules', status: 'live', note: 'Single and bulk decisions; multi-step rules need the approval engine switched on.', lesson: 'approvals' },
        { item: 'Fulfillment — allocate, pick, pack, ship', status: 'live', note: 'One task per request; dispatch is the goods issue.', lesson: 'fulfillment' },
        { item: 'Handover', status: 'live', note: 'Receiver confirmation and issue to RMA.', lesson: 'handover' },
        { item: 'Usage confirmation & returns', status: 'live', note: 'Per-unit Used / DOA / Defective / Unused / Wrong item.', lesson: 'issued-items' },
        { item: 'DOA, RTV, replacement, credit note', status: 'live', note: 'One open case per unit; replacement comes in through receiving.', lesson: 'rtv' },
        { item: 'Scrap', status: 'live', note: 'Disposal is the step that removes stock, and needs a disposal method.', lesson: 'scrap' },
        { item: 'Warehouse, rack & slot master', status: 'live', note: 'Rack types, bulk slot generation, impact check before delete.', lesson: 'warehouse-master' },
        { item: 'Warehouse Operations & 3D view', status: 'live', note: 'Racks & slots occupancy plus the 3D view, from real stock placement.', lesson: 'warehouse-operations' },
        { item: 'Interactive 3D warehouse (`/warehouse-layout/smart-3d`)', status: 'demo', note: 'Sample data only — stated in the page itself.', lesson: 'warehouse-operations' },
        { item: 'Users, roles & permissions', status: 'live', note: 'Legacy role plus permission-based roles side by side.', lesson: 'roles' },
        { item: 'System Settings, Setup Checklist, Lists & Codes, Company Profile', status: 'live', note: 'Nine settings; eight checklist steps computed from live data.', lesson: 'system-settings' },
        { item: 'Import / Export', status: 'live', note: 'Products, Users and Warehouse Locations import; four export types.', lesson: 'import-export' },
        { item: 'Inventory & Serials import', status: 'retired', note: 'Answers 410. Opening stock now comes from a goods receipt.', lesson: 'import-export' },
        { item: 'Reports, Dashboard, Work Queue, Notifications, Audit Trail', status: 'live', note: 'Operations Control Tower and Warehouse Space tabs; three report tabs.', lesson: 'dashboard' },
        { item: 'Project Planning', status: 'live', note: 'Templates, projects, scenarios, calculation runs, submit → approve.', lesson: 'planning' },
        { item: 'Warranty', status: 'hidden', note: 'Backend complete; module hidden by default.', lesson: 'switched-off' },
        { item: 'Material Planning (MRP)', status: 'hidden', note: 'Backend complete; module hidden by default.', lesson: 'switched-off' },
        { item: '2D Floor Plan editor', status: 'hidden', note: 'Editor tab hidden by default; the 3D view is unaffected.', lesson: 'switched-off' },
        { item: 'Cycle Count', status: 'retired', note: 'History only. Every write answers 410.', lesson: 'switched-off' },
        { item: 'Stock Adjustment', status: 'retired', note: 'History only.', lesson: 'switched-off' },
        { item: 'Stock Transfer', status: 'retired', note: 'History only. Use Location Relocation for slot moves.', lesson: 'switched-off' },
        { item: 'Barcode Scanner page', status: 'retired', note: 'Scan inside receiving, putaway, picking, shipping or RTV instead.', lesson: 'switched-off' },
        { item: 'Manual Pick Location', status: 'absent', note: 'No screen or endpoint found. Units and locations are chosen by FIFO allocation and printed on the picking slip.', lesson: 'fulfillment' },
        { item: 'A separate “Stock Issue” screen', status: 'absent', note: 'The goods issue is the dispatch step on the Fulfillment Board.', lesson: 'fulfillment' }
      ],
      pending: [
        '**Manual Pick Location** — not implemented anywhere in the system.',
        '**E-mail delivery** of notifications and the delivery-status screen — the code exists, but no mail was sent or observed while writing this guide.',
        '**Printed output** (labels, picking slip, cover sheet, QR codes) — the endpoints and their limits are described; the printed result was not checked on paper.',
        '**The public request page `/r`** used for QR confirm-receipt — described from the code, not exercised.',
        '**Anything behind a switched-off module** (Warranty, MRP, 2D floor plan) — not taught step by step, because its behaviour on a switched-on instance was not exercised here.',
        '**Where stock is reserved** depends on a server flag: at approval (default) or at allocation. Check System Settings → *Stock reservation and release rule* for your instance.',
        '**Multi-step approval** applies only when the approval engine is switched on for your server. Without it, one approval decides the request.',
        'Statuses that exist in the data model but that no button sets: `QC_HOLD` on a receipt, `RTV_REQUIRED`, `PENDING_SHIPMENT`, `CREDIT_NOTE_PENDING` as dedicated actions, and `RTV` as a slot status.'
      ]
    },

    roles: { title: 'Role guide', lead: 'Pick your role to see exactly which menus you get, what you may do, what the system will refuse, and what a normal day looks like.', items: [] },
    glossary: [],
    faq: [],
    lessons: []
  };
})();
