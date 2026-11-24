/* English — lessons 1–9 (Getting started, and the first set-up lessons). */
(function () {
  var c = window.WMSGuide.content.en;
  var SA = 'SYSTEM_ADMIN', WM = 'WAREHOUSE_MANAGER', WS = 'WAREHOUSE_SUPERVISOR',
      WF = 'WAREHOUSE_STAFF', DA = 'DEPT_APPROVER', RMA = 'RMA_TEAM', RTV = 'RTV_OFFICER',
      // the read-only roles, needed by the Postal codes lesson, which has no role gate
      RQ = 'REQUESTER', FV = 'FINANCE_VIEWER', BV = 'BRAND_VIEWER',
      MV = 'MGMT_VIEWER', AU = 'AUDITOR';

  c.lessons = c.lessons.concat([
    {
      id: 'getting-started', group: 'start', no: 1, status: 'live', route: '/login', roles: 'ALL',
      title: 'Getting started & signing in',
      keywords: 'login password locked inactive language sidebar sign out',
      purpose: 'Sign in safely, find your way around the screen, and switch the system to your own language.',
      detail: [
        'Every action in the warehouse is recorded against the person who did it, so the first rule is simple: sign in as yourself and never share an account.',
        'Accounts are created by a system administrator or a warehouse manager. There is no self-service sign-up and no “forgot password” link — the login screen says so: passwords are reset by your administrator.'
      ],
      who: ['Everyone with an account, whatever their role'],
      prepare: [
        'Your username (not your e-mail) and the password your administrator gave you',
        'The system address your administrator gave you'
      ],
      steps: [
        { t: 'Open the system and enter your username and password', d: 'Use the eye icon to check what you typed before pressing Sign In.' },
        { t: 'Press **Sign In**', d: 'A greeting appears and you land on the Dashboard.' },
        { t: 'Change your password if you are asked to', d: 'A first-time or reset password is marked for change. Your new password must meet the password rules and must be different from the current one.' },
        { t: 'Set your language', d: 'Use the language control in the top bar: English, ไทย or 简体中文. The choice is remembered for you.' },
        { t: 'Read your name and role at the bottom of the sidebar', d: 'The role shown there is what decides which menus you see.' },
        { t: 'Look through the menu groups', d: 'Overview, Master Data, Warehouse, Planning, Requester, Use & Return — RTV, Admin. You only see the groups your role allows.' },
        { t: 'Open the bell icon once', d: 'Notifications tell you about submitted requests, approvals, picking tasks, goods ready for pickup, overdue RTV and low stock.' },
        { t: 'Find **Sign out** at the bottom of the sidebar', d: 'Always sign out on a shared warehouse terminal.' }
      ],
      outcome: [
        'You are on the Dashboard with your name and role in the sidebar',
        'The menu shows only the areas your role is allowed to open',
        'The interface is in your language'
      ],
      cautions: [
        'Never work under someone else’s login — the audit trail will blame them for your actions',
        'Repeated wrong passwords lock the account for a while',
        'Seeing a menu item does not guarantee the server will let you save: permissions are checked separately',
        'Switching language changes labels only. Codes and reference numbers such as `AVAILABLE` or `GR-2026-ABC123` never change'
      ],
      errors: [
        { msg: 'Invalid credentials', fix: 'The username or password is wrong. Check the username spelling; ask your administrator for a reset — there is no self-service reset.' },
        { msg: 'Account temporarily locked. Try again later.', fix: 'Too many failed attempts. Wait and try again, or ask your administrator to unlock the account.' },
        { msg: 'Account is inactive', fix: 'The account has been switched off. Only an administrator can re-enable it on the Users screen.' },
        { msg: 'Current password is incorrect', fix: 'On the change-password screen, re-enter the password you signed in with.' },
        { msg: 'New password must differ from the current password', fix: 'Choose a genuinely new password that also satisfies the password rules shown on screen.' }
      ],
      next: 'Open the **Role guide** and pick your role, so you know which lessons apply to you. Then work through the **Workflow** screen once to see where your job fits.',
      quiz: [
        { q: 'You see a menu item but the server refuses your action with “Insufficient permissions”. What is going on?', opts: ['The menu is filtered by role name, while saving is checked against your permissions', 'The system is broken and must be restarted', 'You need to sign out and in again', 'The menu item is always wrong'], a: 0, why: 'Menu visibility comes from your role name; the server decides writes from your permissions. The two can disagree, and the server always wins.' },
        { q: 'You have forgotten your password. What do you do?', opts: ['Use the “Forgot password” link to reset it yourself', 'Ask your system administrator to reset it', 'Create a second account', 'Borrow a colleague’s login'], a: 1, why: 'The login screen states that passwords are reset by your system administrator. There is no self-service reset, and sharing accounts breaks the audit trail.' }
      ]
    },

    {
      id: 'dashboard', group: 'start', no: 2, status: 'live', route: '/dashboard',
      roles: 'ALL',
      title: 'Dashboard — Operations Control Tower',
      keywords: 'dashboard kpi alerts trend inventory distribution warehouse space capacity low stock',
      purpose: 'See the state of the whole operation at a glance: what is flowing, what is stuck, and how much space is left.',
      detail: [
        'The Dashboard has two tabs. **Operations Control Tower** covers receiving, putaway, fulfillment, shipment and stock alerts. **Warehouse Space** shows area, slots and capacity per warehouse, and how much space you still have to offer.',
        'Everything on it is read-only. It is a place to decide where to go next, not a place to change anything.'
      ],
      who: ['Everyone — the Dashboard carries no role restriction', 'What you see is limited to the warehouses your account can access'],
      prepare: ['Nothing. It is the screen you land on after signing in.'],
      steps: [
        { t: 'Read the alert area first', d: 'The Critical Alert Center lists what needs attention now.' },
        { t: 'Check the KPI row', d: 'Volumes for the selected period, and stock on hand as it is right now.' },
        { t: 'Choose a period and granularity', d: 'The Operations Trend chart shows transactions per day, week or month. Only the ranges the system offers are accepted.' },
        { t: 'Read Inventory Distribution', d: 'Units on hand by status — a quick way to spot too much Quarantine or RTV Pending.' },
        { t: 'Open Operations Control Center', d: 'What needs attention now, grouped by stage. Use it to jump into the right screen.' },
        { t: 'Scan Top Low Stock Items', d: 'Products under their minimum. A product with its own Min Stock uses that; others use the system low-stock threshold.' },
        { t: 'Switch to the **Warehouse Space** tab', d: 'Floor space used by racks, rack storage space, per-warehouse area and slots, and the space available to offer.' },
        { t: 'Follow anything unusual into its own screen', d: 'Use Work Queue or the module menu rather than acting from the dashboard.' }
      ],
      outcome: [
        'You know the volumes for the period and the stock position now',
        'You know which stage is holding work up',
        'You know how much warehouse space is free'
      ],
      cautions: [
        'Figures are scoped to the warehouses your account can access, so two people can see different numbers legitimately',
        'Rack storage space is an estimate from slot share × rack area, not the physical area goods take up — the screen says so',
        'Low stock depends on the configured threshold and each product’s own Min Stock. Ask an administrator before reading too much into it'
      ],
      errors: [
        { msg: 'range must be one of …', fix: 'Pick one of the offered periods rather than editing the address bar.' },
        { msg: 'granularity must be one of …', fix: 'Pick day, week or month from the control provided.' }
      ],
      next: 'Open **Work Queue** to turn what the dashboard shows into a list of jobs you can actually work through.',
      quiz: [
        { q: 'Two colleagues see different totals on the same dashboard. Why is that normal?', opts: ['The dashboard is cached and unreliable', 'Figures are limited to the warehouses each account can access', 'One of them has an older browser', 'Dashboards always show random samples'], a: 1, why: 'Dashboard data is warehouse-scoped. Users assigned to different warehouses legitimately see different totals.' }
      ]
    },

    {
      id: 'work-queue', group: 'start', no: 3, status: 'live', route: '/work-queue',
      roles: [SA, WM, WS, WF, DA, RTV, RMA],
      title: 'Work Queue',
      keywords: 'work queue waiting next action owner oldest first receive putaway approve allocate fulfil return scrap',
      purpose: 'One list of everything in the warehouse that is waiting for somebody, oldest first, with the next action spelled out.',
      detail: [
        'The Work Queue is built from live documents, not from a to-do list someone maintains. Each row says the stage, the reference, a short summary, the next action, who owns it and how long it has been waiting.',
        'Stages you will see: **Receive** (inspect a receipt, or resolve a QC hold), **Putaway** (put a unit away to a slot), **Approve** (approve or reject a request), **Allocate** (allocate an approved request), **Fulfil** (continue a task), **Return** (create an RTV, or continue one) and **Scrap** (approve, or dispose).'
      ],
      who: ['System Admin, Warehouse Manager, Warehouse Supervisor, Warehouse Staff, Department Approver, RTV Officer, RMA Team'],
      cantWho: ['Requester, Auditor, Management Viewer, Finance Viewer and Brand Viewer do not get this menu item'],
      prepare: ['Nothing — but know which stages are yours, so you do not pick up someone else’s job'],
      steps: [
        { t: 'Open **Work Queue** from the Overview group', d: '' },
        { t: 'Read the counts per stage', d: 'They tell you where the backlog is.' },
        { t: 'Start at the top of the list', d: 'Rows are sorted by how long they have been waiting, oldest first.' },
        { t: 'Read the Next action column', d: 'It tells you exactly what the system expects next for that document.' },
        { t: 'Check the Owner column', d: 'If it names someone else, speak to them before taking the job over.' },
        { t: 'Click the row to open the right screen', d: 'Each row links to the screen that can complete the step.' },
        { t: 'Come back and refresh', d: 'Completed work disappears from the queue by itself.' }
      ],
      outcome: ['The oldest waiting work is done first', 'Nothing sits in a stage unnoticed'],
      cautions: [
        'The queue only shows warehouses your account can access',
        '“Resolve QC hold” appears for a receipt on hold; no screen in the current system puts a receipt into that state, so treat it as a data question for your administrator',
        'Taking over another person’s task can break separation of duties — check who owns it first'
      ],
      errors: [],
      next: 'Pick the lesson for the stage you are working: **Goods Receiving**, **Putaway**, **Approval Workspace**, **Fulfillment Board**, **DOA / RTV** or **Scrap**.',
      quiz: [
        { q: 'How is the Work Queue ordered?', opts: ['Alphabetically by reference', 'Newest first', 'Oldest waiting first', 'By who is logged in'], a: 2, why: 'Rows are sorted by how long each item has been waiting, so the oldest work surfaces first.' }
      ]
    },

    {
      id: 'reports', group: 'start', no: 4, status: 'live', route: '/reports',
      roles: 'ALL',
      title: 'Reports',
      keywords: 'reports master data balance receive export sla doa rate open rtv low stock stock detail drawer',
      purpose: 'Get the numbers out: full stock lineage, on-hand balances, every receiving line, and the KPI summary — with exports.',
      detail: [
        'Reports is the place to answer “what do we actually have, and what happened to it”. Three tabs: **Master Data** (the full lineage of every stock item), **Balance** (on-hand stock with last in/out dates) and **Receive** (every goods-receiving line).',
        'It is also where you land when a retired screen sends you to look at history: the retirement notice points at **Reports → Balance**.'
      ],
      who: ['Everyone — Reports carries no role restriction', 'Figures are limited to the warehouses your account can access'],
      prepare: ['The period you need, and the warehouse, brand, SKU or serial you are chasing'],
      steps: [
        { t: 'Open **Reports** and read the KPI row', d: 'Request SLA (completed within target), DOA rate, open RTV cases and low-stock count.' },
        { t: 'Choose the tab you need', d: 'Master Data for lineage, Balance for what is on hand, Receive for inbound lines.' },
        { t: 'Set the filters', d: 'Warehouse, From, To, and a free-text search over brand, SKU or serial. Press **Apply**.' },
        { t: 'Read the row count', d: 'If it says no data, widen the dates or clear the search.' },
        { t: 'Click a row to open the stock detail drawer', d: 'Info, location, receiving, movement, RTV/RMA and audit for that unit in one place. It is read-only.' },
        { t: 'Export when you need the file', d: 'The export covers the filters you applied.' }
      ],
      outcome: [
        'A figure you can defend, with the filters that produced it',
        'For any single unit, its whole history in one drawer'
      ],
      cautions: [
        'The drawer is read-only on purpose: “Stock changes through Receiving, Requests and Returns”',
        'Balance is what is on hand now; it is not an as-at-date snapshot of the past',
        'Two people with different warehouse access will get different totals from the same filters'
      ],
      errors: [
        { msg: 'Unknown report: …', fix: 'Use the tabs and buttons rather than editing the address. Only the published report names are accepted.' },
        { msg: 'Failed to load report', fix: 'Narrow the date range and try again; if it keeps failing, tell your administrator which filters you used.' }
      ],
      next: 'If a figure looks wrong, follow the document chain in **Audit Trail → Timeline**.',
      quiz: [
        { q: 'A retired screen tells you to view balances somewhere else. Where?', opts: ['Dashboard', 'Reports → Balance', 'Inventory → Edit', 'Audit Trail'], a: 1, why: 'The retirement message points at Reports → Balance, which is where on-hand stock and last in/out dates live.' }
      ]
    },

    {
      id: 'notifications', group: 'start', no: 5, status: 'live', route: '/notifications',
      roles: 'ALL',
      title: 'Notifications',
      keywords: 'notifications bell unread mark read templates in-app email low stock sla overdue',
      purpose: 'Know when something needs you, without watching every screen.',
      detail: [
        'Notifications are raised by the system when a document reaches a point that needs a person: a request was submitted, a request was approved or rejected, a picking task appeared, goods are ready for pickup, usage needs confirming, a unit was declared DOA, an RTV case is overdue, unused goods are coming back, stock is low, or an SLA has been missed.',
        'Each type has its own template, which a system administrator can edit. Delivery is in-app, by e-mail, or both, depending on the channel configured for it.'
      ],
      who: ['Everyone receives their own notifications', 'Only a System Admin can edit the templates or see delivery status'],
      prepare: ['Nothing'],
      steps: [
        { t: 'Watch the bell in the top bar', d: 'The count shows unread notifications.' },
        { t: 'Open the bell for the newest items', d: 'Click any item to open the document it refers to.' },
        { t: 'Open **Notifications** for the full list', d: 'Everything you have been sent, newest first.' },
        { t: 'Mark items read as you deal with them', d: 'Single items, or all at once.' },
        { t: 'Act on the document, not on the message', d: 'The notification is a pointer; the screen it links to is where the work happens.' }
      ],
      outcome: ['Nothing waits for you unnoticed', 'Your unread count reflects real outstanding work'],
      cautions: [
        'A notification is a signal, not permission: you still need the right role and permissions to act',
        'E-mail delivery depends on the channel configured for that notification type — this guide does not promise an e-mail will arrive',
        'Deleting or marking read does not undo anything in the warehouse'
      ],
      errors: [
        { msg: 'Unknown notification type: …', fix: 'Only an administrator editing templates sees this. Use the types the system lists.' }
      ],
      next: 'If notifications are not reaching the right people, a System Admin should check **Notification Templates** and the delivery status screen.',
      quiz: []
    },

    {
      id: 'setup-checklist', group: 'setup', no: 6, status: 'live', route: '/setup-checklist',
      roles: [SA, WM],
      title: 'Setup Checklist',
      keywords: 'setup checklist ready not started needs fix company codes partners warehouse products access approvals settings',
      purpose: 'See what is set up, what is missing and where to fix it — checked against the live data every time you open it.',
      detail: [
        'The checklist has eight steps: **Company profile**, **Units of measure, departments and reason codes**, **Brands and vendors**, **Warehouse structure**, **Products**, **Roles, users and warehouse access**, **Approval rules** and **System settings**.',
        'Each step is recomputed from the database when the screen loads, so it cannot drift out of date. A step is Ready, In progress, Not started, Needs fix or Review, and each one has an **Open** button that takes you to the screen that fixes it.'
      ],
      who: ['System Admin and Warehouse Manager'],
      prepare: ['The company details, the list of warehouses, your product list and who needs an account'],
      steps: [
        { t: 'Open **Setup Checklist** from Master Data', d: 'Read the summary line: how many steps are ready.' },
        { t: 'Work top to bottom', d: 'The order is deliberate — later steps depend on earlier ones.' },
        { t: 'Fix **Company profile** first', d: 'It is what appears on printed documents.' },
        { t: 'Add units of measure, departments and reason codes', d: 'Receiving, scrap and DOA all ask for a reason code once codes exist.' },
        { t: 'Add brands and vendors', d: 'Receiving needs a real vendor; products are grouped by brand.' },
        { t: 'Build the warehouse structure', d: 'Warehouse → rack → slot. Without slots nothing can be put away.' },
        { t: 'Load the products', d: 'Only products in Product Master can be received.' },
        { t: 'Set up roles, users and warehouse access', d: 'Give each person the smallest role that lets them work.' },
        { t: 'Review approval rules and system settings', d: 'Then press **Check again** and confirm every step is Ready.' }
      ],
      outcome: [
        '“Setup is complete. Nothing left to do.”',
        'Receiving, requests and fulfillment can run end to end without blocking on missing master data'
      ],
      cautions: [
        'Do not start receiving goods before the warehouse structure has slots — units will pile up in the putaway queue',
        'A step marked **Needs fix** means existing data is wrong, not just missing. Read the issue line before changing anything',
        'The summaries and issue lines come from the server and are shown as sent'
      ],
      errors: [],
      next: 'Work through lessons 7 to 18 in order — they follow the checklist steps exactly.',
      quiz: [
        { q: 'Why does the Setup Checklist never go stale?', opts: ['An administrator ticks each step by hand', 'It is recomputed from the live data every time it is opened', 'It refreshes once a month', 'It is copied from the project plan'], a: 1, why: 'Each step is checked against the data when the screen loads — nobody maintains it manually.' }
      ]
    },

    {
      id: 'company-profile', group: 'setup', no: 7, status: 'live', route: '/company-profile',
      roles: [SA],
      title: 'Company Profile',
      keywords: 'company profile logo address email website branding documents',
      purpose: 'Record the company details and logo that appear on documents the system produces.',
      detail: [
        'The company profile is a single record: name, address, contact details and a logo image. It is what makes printed and exported documents look like your company rather than a blank template.'
      ],
      who: ['System Admin only (settings permission)'],
      cantWho: ['Warehouse Manager and everyone below cannot open this screen'],
      prepare: ['Legal company name and address', 'A contact e-mail address and website', 'A logo image file'],
      steps: [
        { t: 'Open **Company Profile** from Master Data', d: '' },
        { t: 'Fill in the company details', d: 'Name, address and contact information.' },
        { t: 'Enter a valid e-mail address and website', d: 'Both are validated before saving.' },
        { t: 'Upload the logo', d: 'It must be an image file. You can replace or remove it later.' },
        { t: 'Save and check a printed document', d: 'Print a picking slip or cover sheet to see the result.' }
      ],
      outcome: ['Documents carry your company name, details and logo', 'The Setup Checklist step **Company profile** turns Ready'],
      cautions: [
        'An empty profile is not an error, but documents will look unfinished',
        'Only a System Admin can change this, so plan the content before asking for the change'
      ],
      errors: [
        { msg: 'Enter a valid e-mail address', fix: 'Correct the address format before saving.' },
        { msg: 'Enter a valid website address', fix: 'Use a complete web address.' },
        { msg: 'Choose an image file to upload', fix: 'The logo must be an image. Pick a PNG or JPG file.' }
      ],
      next: 'Continue with **Lists & Codes** so reason codes, departments and units of measure are in place.',
      quiz: []
    },

    {
      id: 'lists-codes', group: 'setup', no: 8, status: 'live', route: '/system-master',
      roles: [SA, WM],
      title: 'Lists & Codes — reason codes, departments, units of measure',
      keywords: 'master data reason codes categories departments uom unit of measure scrap doa',
      purpose: 'Maintain the small lists the rest of the system picks from: reason codes, departments and units of measure.',
      detail: [
        'These lists keep data consistent. A reason code turns free text into something you can report on: once DOA or scrap codes exist, those screens ask for a managed code instead of a sentence.',
        'Departments are used on withdrawal requests and in approval routing. Units of measure are what quantities are counted in.'
      ],
      who: ['System Admin and Warehouse Manager (master-data permission)'],
      prepare: ['An agreed list of reason codes per category', 'Your department list', 'The units you actually use'],
      steps: [
        { t: 'Open **Lists & Codes** from Master Data', d: '' },
        { t: 'Review reason-code categories', d: 'Codes are grouped by category, for example DOA and SCRAP.' },
        { t: 'Add the reason codes you need', d: 'Keep them short and unambiguous — warehouse staff will choose from them under time pressure.' },
        { t: 'Add your departments', d: 'A department code must be unique.' },
        { t: 'Add your units of measure', d: 'A unit code must be unique and cannot be blank.' },
        { t: 'Deactivate rather than delete', d: 'An inactive department is refused on new records but existing records keep their value.' }
      ],
      outcome: [
        'DOA, scrap and other screens offer a proper code list',
        'Requests carry a real department',
        'Products and quantities use agreed units'
      ],
      cautions: [
        'Adding a code changes what other screens require — once DOA codes exist, a DOA declaration expects one',
        'An unknown or inactive department is refused on a new record',
        'Field lengths are validated; very long codes are rejected'
      ],
      errors: [
        { msg: 'Department DEPT already exists', fix: 'Use the existing department, or choose a different code.' },
        { msg: 'Unit UNIT already exists', fix: 'Unit codes are unique. Reuse the existing one.' },
        { msg: 'Unit of measure cannot be blank', fix: 'Enter a code before saving.' },
        { msg: 'Unknown or inactive department: …', fix: 'Reactivate the department here, or choose an active one on the record.' },
        { msg: 'reason is required', fix: 'A reason code needs its text. Fill it in before saving.' }
      ],
      next: 'Add your **Business Partners** — brands and vendors — so receiving has something to point at.',
      quiz: [
        { q: 'What happens once DOA reason codes exist in Lists & Codes?', opts: ['Nothing changes', 'A DOA declaration asks for a managed code instead of free text', 'DOA declarations are blocked', 'All existing DOA records are rewritten'], a: 1, why: 'Reason resolution prefers a managed code once codes exist for that category, which is what makes DOA reporting consistent.' }
      ]
    },

    {
      id: 'postal-codes', group: 'setup', no: 9, status: 'live', route: '/postal-codes',
      roles: [SA, WM, WS, WF, RQ, DA, RMA, RTV, FV, BV, MV, AU],
      title: 'Postal codes — the Thai Post address book',
      keywords: 'postal code postcode zipcode tambon district province thai post address search copy 10500',
      purpose: 'Look a Thai postal code up without leaving the system, and copy the address line straight into whatever you are filling in.',
      detail: [
        'The whole published list is held here: **7,436 tambons, 928 districts, 77 provinces and 965 postal codes**, in Thai and in English.',
        'One box does both jobs. **Digits are read as a postal code** and match from the start, so half a code is enough; **anything else is read as a place name** and is searched at all three levels, in either language.',
        'It is reference data and nothing on the screen writes anything, so everybody signed in can use it.'
      ],
      who: [
        'Anyone signed in — there is no role gate on this screen',
        'Most useful to whoever fills in a delivery address',
        'Nobody can edit the list from here; it is loaded with the system'
      ],
      prepare: [
        'A postal code, or any part of one',
        'Or a place name — tambon, district or province, Thai or English',
        'Nothing else: the screen reads no data of yours'
      ],
      steps: [
        { t: 'Open **Postal codes** from the sidebar', d: 'It sits with the master data, below Lists & Codes.' },
        { t: 'Type what you know', d: '10500, บางรัก, or Chiang Mai — the box works out which you meant.' },
        { t: 'Read the result', d: 'Tambon, district, province and region, with the postal code beside each row.' },
        { t: 'Watch for the amber note', d: '97 tambons may use more than one code. Those rows show every code and Thai Post’s own sentence saying when the other one applies.' },
        { t: 'Press **Copy** to take the whole line', d: 'Tambon, district, province and code, ready to paste into an address field or a message.' },
        { t: 'Narrow it down if the list is long', d: 'The header says how many of the total are shown; add a word and it shrinks.' }
      ],
      outcome: [
        'The right postal code, without opening another website',
        'An address line that is spelled the same way every time',
        'The multi-code cases flagged instead of guessed'
      ],
      cautions: [
        '**The system does not choose between two codes for you.** Where a tambon has several, the note from Thai Post is the only thing that can decide it — read it.',
        'The list is a copy of what Thai Post published; if an area is re-coded, the list has to be reloaded.',
        'Searching “Chiang Mai” leads with the province, not with Si Chiang Mai in Nong Khai — the nearer match wins, but check the province column anyway.'
      ],
      errors: [
        { msg: 'Nothing matches “…”', fix: 'Check the spelling, or try the district instead of the tambon. English and Thai both work.' },
        { msg: 'Could not reach the address book', fix: 'The screen could not call the server. Reload; if it keeps happening the API is down, not your search.' },
        { msg: 'Could not copy to the clipboard', fix: 'Some browsers refuse clipboard access. Select the line and copy it by hand.' }
      ],
      next: 'The same search is built into the withdrawal request: choose **Ship** and the address box there behaves exactly like this screen.',
      quiz: [
        { q: 'You type 102 into the box. What happens?', opts: ['Nothing until you type five digits', 'It matches every code starting 102', 'It searches place names called 102', 'It shows an error'], a: 1, why: 'Digits are read as a postal code and match from the start, so part of a code is enough to begin.' },
        { q: 'A tambon shows two postal codes and an amber note. What should you do?', opts: ['Use the first one', 'Read the note — it says which code applies where', 'Use the lower number', 'Ask an administrator'], a: 1, why: 'The system deliberately does not guess. Thai Post’s note is the only thing that decides it.' }
      ]
    },

    {
      id: 'business-partners', group: 'setup', no: 10, status: 'live', route: '/business-partners',
      roles: [SA, WM, WS],
      title: 'Business Partners — brands and vendors',
      keywords: 'brands vendors suppliers rtv counts product counts deactivate',
      purpose: 'Keep the brands you stock and the vendors you buy from and return to.',
      detail: [
        'Brands group your products: the receiving form narrows the product list by brand, and reports roll inventory up per brand.',
        'Vendors are who you receive from and who you send RTV cases to. A receipt that names a vendor must name a real one.'
      ],
      who: ['System Admin, Warehouse Manager, Warehouse Supervisor'],
      prepare: ['Your brand list', 'Vendor names and contact details'],
      steps: [
        { t: 'Open **Business Partners** from Master Data', d: 'Brands show their product counts; vendors show their RTV counts.' },
        { t: 'Add each brand you stock', d: '' },
        { t: 'Add each vendor', d: 'Include the detail your RTV officer will need when returning goods.' },
        { t: 'Edit rather than duplicate', d: 'A second record for the same vendor splits its RTV history.' },
        { t: 'Deactivate what you no longer use', d: 'Deactivating keeps history; deleting is not the way to retire a partner.' }
      ],
      outcome: [
        'Receiving can pick a brand and a vendor from a list',
        'Inventory by brand and RTV counts per vendor are meaningful'
      ],
      cautions: [
        'Receiving refuses a vendor reference that is not a real vendor',
        'Deactivating a brand does not hide existing stock — it stops new use',
        'Check the product and RTV counts before retiring a partner'
      ],
      errors: [
        { msg: 'Vendor not found — pick it from Business Partners', fix: 'Raised by receiving. Add the vendor here first, then pick it from the list rather than typing a name.' }
      ],
      next: 'Load your **Product Master** — only products that exist there can be received.',
      quiz: []
    }
  ]);
})();
