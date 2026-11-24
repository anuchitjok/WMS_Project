/* English — lessons 10–18 (master data, warehouse structure, users, settings, import/export). */
(function () {
  var c = window.WMSGuide.content.en;
  var SA = 'SYSTEM_ADMIN', WM = 'WAREHOUSE_MANAGER', WS = 'WAREHOUSE_SUPERVISOR',
      WF = 'WAREHOUSE_STAFF';

  c.lessons = c.lessons.concat([
    {
      id: 'product-master', group: 'setup', no: 11, status: 'live', route: '/products',
      roles: [SA, WM, WS],
      title: 'Product Master',
      keywords: 'products sku inventory id part number serial controlled batch controlled min stock item status active inactive discontinued stock register import',
      purpose: 'Define every product the warehouse may handle, including whether its units are tracked by serial or by batch.',
      detail: [
        'Nothing can be received that is not in Product Master, so this screen decides what the warehouse is able to accept. Each product carries its identity (**Inventory ID / SKU**, description, brand, model, internal part number), its inventory context (item type, unit of measure, current cost, default price, minimum stock) and its traceability settings (serial tracked, batch tracked).',
        'Two things on this screen change behaviour elsewhere. **Item Status** decides whether a product can be received at all: Active can be received and requested, Inactive is temporarily not offered, Discontinued is end of life. **Serial tracked / Batch tracked** make the receiving form demand a serial or a batch number.',
        'The screen has two tabs: **Product Master** and **Stock Register**, which has its own list, export, template and import.'
      ],
      who: [
        'System Admin and Warehouse Manager can create, edit and import products',
        'Warehouse Supervisor can open the screen — it shows “Read-only — creating, editing and importing products needs the Warehouse Manager or System Admin role.”'
      ],
      prepare: [
        'The SKU list with descriptions, brands and models',
        'For each product: unit of measure, minimum stock, and whether it is serial or batch tracked',
        'Box dimensions in cm if you want the putaway fit check and the space simulator to work'
      ],
      steps: [
        { t: 'Open **Product Master** from Master Data', d: 'The KPI row shows total SKUs, Active, Inactive, Discontinued, serial tracked, batch tracked and low stock.' },
        { t: 'Press **New Product**', d: '' },
        { t: 'Fill in the identity fields', d: '**Inventory ID / SKU** and **Description** are both required. Part number must be unique if you use one.' },
        { t: 'Set the item type and unit of measure', d: 'Spare Parts or Finished Goods; the unit comes from your units of measure list.' },
        { t: 'Put it in a **product family**', d: 'The group a product belongs to is chosen from a managed list instead of typed as free text, so the same group is never spelled two ways. Families can sit inside one another, and a family still holding products cannot be closed.' },
        { t: 'Decide traceability', d: 'Serial tracked makes a serial compulsory on receiving, and one serial means one unit. Batch tracked makes a lot/batch number compulsory.' },
        { t: 'Set minimum stock', d: 'A product with its own Min Stock uses it for low-stock alerts; others fall back to the system threshold.' },
        { t: 'Enter box size in cm if you have it', d: 'Length, width and height feed the putaway fit check and the space simulator.' },
        { t: 'Save, then set **Item Status**', d: 'Active to allow receiving; Inactive or Discontinued to stop new receipts without touching existing stock.' },
        { t: 'For a long list, use Import', d: 'Download the template, fill it, preview it and only then commit.' }
      ],
      outcome: [
        'Receiving can find the product and knows what it must ask for',
        'Requesters can see and request it',
        'Low-stock reporting is meaningful'
      ],
      cautions: [
        'Turning on serial tracking does not retrofit serials onto stock already received — only new receipts are affected',
        'Setting a product Inactive or Discontinued blocks new receipts immediately; existing stock stays and is still managed',
        'SKU and part number are unique. Reuse the existing product instead of creating a near-duplicate',
        'Import and export column headers are fixed and are never translated — use the template as it is'
      ],
      errors: [
        { msg: 'Inventory ID / SKU is required', fix: 'Enter the SKU. It is the product’s identity everywhere else in the system.' },
        { msg: 'Description is required', fix: 'Enter a description — it is what warehouse staff read on every list.' },
        { msg: 'Product code already exists: …', fix: 'That SKU is taken. Open the existing product instead of creating a second one.' },
        { msg: 'Part number already exists: …', fix: 'Internal part numbers are unique. Check the existing product.' },
        { msg: 'CSV has no data rows / Empty workbook', fix: 'The uploaded file has headers only. Fill in rows and upload again.' }
      ],
      next: 'Build the **Warehouse Master** structure so there are slots to put these products into.',
      quiz: [
        { q: 'A product is set to Discontinued. What happens?', opts: ['Existing stock is deleted', 'No new receipts are allowed, existing stock is still managed', 'Nothing changes', 'The product disappears from reports'], a: 1, why: 'Discontinued means end of life: receiving refuses it, but the stock already on hand remains and is managed normally.' },
        { q: 'You mark a product serial tracked. What does receiving now demand?', opts: ['A batch number', 'A serial number, with quantity 1 per line', 'Nothing extra', 'A vendor invoice'], a: 1, why: 'Serial-controlled products need a serial per unit; a serial line must have quantity 1, so you add one line per serial.' }
      ]
    },

    {
      id: 'warehouse-master', group: 'setup', no: 12, status: 'live', route: '/warehouse-master',
      roles: [SA, WM, WS, WF],
      title: 'Warehouse Master — warehouses, racks and slots',
      keywords: 'warehouse master structure rack types slots generate bulk simulator space planner impact check activate deactivate',
      purpose: 'Build the physical structure stock lives in: warehouse → rack → slot, plus the rack-size templates and a space simulator.',
      detail: [
        'A unit cannot become Available without a slot, so this screen is the foundation of everything. It has three tabs: **Structure** (the warehouse → rack → slot tree), **Rack Types** (size templates used when creating racks — the system keeps two categories, Standard Rack and Pallet on Floor) and **Space Simulator**.',
        'Slots do not have to be created one by one: a rack can **generate slots** in bulk, and a warehouse has a **setup wizard** for its racks. Slot types available are Standard, Pallet, Bulk, Cold, Hazmat and Oversize; slot statuses are Empty, Occupied, Reserved, Quarantine, RTV and Blocked.',
        'The **Space Simulator** is read-only: it answers “how many more racks of this template would fit”, and nothing it shows is saved.'
      ],
      who: [
        'System Admin and Warehouse Manager create and change warehouses and rack types',
        'Supervisors take part in rack and slot work',
        'Warehouse Staff can open the screen to look things up'
      ],
      prepare: [
        'The real layout: how many racks, how many levels and positions each has',
        'Rack and slot code conventions — staff will read these on labels',
        'Rack and slot dimensions in cm if you want capacity and fit checks to mean something'
      ],
      steps: [
        { t: 'Open **Warehouse Master** from Master Data', d: 'The KPI row shows warehouses, active warehouses, racks and slots.' },
        { t: 'Create the warehouse', d: 'Type the name — **the system writes the code** (WH-NAME-001) and shows it read only. It is the key printed inside every location QR, so it can never be changed afterwards; renaming the warehouse does not move it.' },
        { t: 'Set up **Rack Types** first', d: 'A size template saves repeating dimensions. A rack picks one up from the capacity planner’s **Create rack like this** or from the setup wizard — the rack form itself no longer asks, because Category already asks it.' },
        { t: 'Add racks', d: 'One at a time, or with the **Setup wizard** for a whole warehouse. Sizes are entered in **metres** by default; the m / cm / mm switch is next to the fields and is remembered for you.' },
        { t: 'Generate slots for each rack', d: 'Bulk generation is the normal route. Check the resulting codes before you print labels.' },
        { t: 'Set slot type, places and the piece ceiling', d: '**Places** is how many stock rows a slot is meant to hold. **Maximum quantity** is how many pieces — relocation will not offer a destination that has no pieces left, so a slot with no ceiling entered never counts as full.' },
        { t: 'Check the space figures', d: 'Space summary per warehouse, per-rack storage space, and the space planner.' },
        { t: 'Try the **Space Simulator**', d: 'Read-only — it answers “how many more racks fit” and saves nothing.' },
        { t: 'Use **Deactivate**, not delete', d: 'Run the impact check first: it tells you what depends on the warehouse, rack or slot.' }
      ],
      outcome: [
        'Every rack has slots, so putaway has somewhere to go',
        'Occupancy, capacity and space figures are real',
        'The Setup Checklist step **Warehouse structure** turns Ready'
      ],
      cautions: [
        'Do not start receiving before slots exist — units will queue in Pending Inspection with nowhere to go',
        'Slot codes end up on physical labels. Fix the convention before bulk generating thousands of them',
        'A **Blocked** slot is refused as a relocation destination',
        'Deactivating hides structure from new work; always read the impact check before deleting anything'
      ],
      errors: [
        { msg: 'Slot not found or inactive', fix: 'The slot was deactivated or deleted. Pick an active slot, or reactivate it here.' },
        { msg: 'Slot does not belong to the selected rack', fix: 'Choose warehouse, rack and slot in order so the three match.' },
        { msg: 'Rack does not belong to the selected warehouse', fix: 'Reselect from the top of the tree.' },
        { msg: 'Warehouse not found or inactive', fix: 'Reactivate the warehouse or pick an active one.' }
      ],
      next: 'Open **Warehouse Operations** to see the same structure as live occupancy, in a list and in 3D.',
      quiz: [
        { q: 'Why must slots exist before you receive goods?', opts: ['Receiving will not open without them', 'Stock cannot become Available without a slot, so units would pile up in the putaway queue', 'Slots are only for reporting', 'They are optional'], a: 1, why: 'Putaway is the step that makes stock available and it requires a Warehouse → Rack → Slot destination. Without slots nothing can be put away.' }
      ]
    },

    {
      id: 'warehouse-operations', group: 'setup', no: 13, status: 'live', route: '/warehouse-layout',
      roles: [SA, WM, WS, WF],
      title: 'Warehouse Operations & the 3D view',
      keywords: 'warehouse operations occupancy racks slots 3d view floor plan stock age zone minimap webgl interactive 3d demo',
      purpose: 'See how full the warehouse really is — as a list of racks and slots, and as a 3D picture built from actual stock placement.',
      detail: [
        'This is the operational view of the structure you built in Warehouse Master. One warehouse selector, one KPI strip (locations, in use, available, blocked, occupancy) and tabs: **Racks & slots**, **3D view**, and **Floor plan** — which only appears when the 2D floor-plan module is switched on.',
        'Occupancy is derived from real stock placement, not from a figure anyone types. The 3D view arranges racks from the saved floor plan where positions exist, and by zone where they do not — it tells you which of the two it used.',
        'A separate page, reached as **Interactive 3D**, is a demonstration built on sample data. It is clearly marked in the system and must not be read as your warehouse.'
      ],
      who: ['System Admin, Warehouse Manager, Warehouse Supervisor, Warehouse Staff', 'You only see warehouses your account can access'],
      prepare: ['Nothing to prepare — but racks need slots, and rack positions make the 3D view match reality'],
      steps: [
        { t: 'Open **Warehouse Operations** from the Warehouse group', d: 'If it says no warehouses are available to you, ask an administrator to assign one.' },
        { t: 'Pick the warehouse', d: 'The chip shows slots in use out of total, and how many stock rows are in it.' },
        { t: 'Read the KPI strip', d: 'Locations, in use, available, blocked and occupancy, with Normal / Warning / Critical levels.' },
        { t: 'Work the **Racks & slots** tab', d: 'Rack by rack occupancy. Open a slot to see the stock rows in it.' },
        { t: 'Switch to the **3D view**', d: 'Filter by zone or rack, click a rack sign to filter, use the minimap and Reset View.' },
        { t: 'Read the position notice', d: 'It says whether racks came from the saved floor plan, partly, or were arranged by zone.' },
        { t: 'Use the stock-age view to spot old stock', d: 'It shows the oldest received date per occupied slot.' },
        { t: 'If 3D will not load', d: 'The page says WebGL is off or unsupported and points you at Racks & slots, which shows the same data.' }
      ],
      outcome: [
        'You know which racks are full, which are empty and which are blocked',
        'You can see where old stock is sitting',
        'Occupancy figures match the stock record because they come from it'
      ],
      cautions: [
        '**Interactive 3D** is sample data only — never quote it as your warehouse',
        'The **Floor plan** tab is hidden unless an administrator switches the 2D editor module on. Saved layouts and rack positions are kept either way',
        'When rack positions are saved from the floor plan, **every active rack must be placed** — a partial save is refused',
        'If someone else edits the layout while you are in it, saving is refused with “This layout changed elsewhere. Reload before saving.”'
      ],
      errors: [
        { msg: 'Every active rack must be placed; missing: …', fix: 'Place the racks the message names before saving rack positions.' },
        { msg: 'This layout changed elsewhere. Reload before saving.', fix: 'Someone saved first. Reload, check what changed and reapply only what is still needed.' },
        { msg: 'This warehouse has no layout', fix: 'Create the layout for the warehouse before saving positions into it.' },
        { msg: 'Rack … is not an active rack of this warehouse', fix: 'The rack was deactivated or belongs elsewhere. Refresh the rack list.' }
      ],
      next: 'With structure and products in place, set up the people: **Users**, then **Roles & Permissions**.',
      quiz: [
        { q: 'Where does the occupancy shown on this screen come from?', opts: ['A number an administrator types in monthly', 'Actual stock placement in slots', 'The 3D model', 'The import file'], a: 1, why: 'The page states that occupancy is derived from actual stock placement, which is why it always agrees with the stock record.' },
        { q: 'What is the Interactive 3D page?', opts: ['A live view of your warehouse', 'A demonstration using sample data only', 'The floor plan editor', 'A report export'], a: 1, why: 'The page itself says it is a demo with sample data, so it must not be read as your real warehouse.' }
      ]
    },

    {
      id: 'users', group: 'setup', no: 14, status: 'live', route: '/users',
      roles: [SA, WM],
      title: 'Users',
      keywords: 'users create edit toggle active reset password force change warehouse access role assignment login history soft delete export',
      purpose: 'Create accounts, give each person the right role and the right warehouses, and keep access tidy.',
      detail: [
        'Every account has a **legacy role** (the role name that filters the menu) and may also have one or more **permission-based roles** that decide what the server will actually allow. Both are managed from here.',
        'An account is also tied to warehouses. A user with warehouses assigned sees and changes only those; stock still at the dock with no warehouse is visible for putaway.',
        'Accounts are switched off or soft-deleted rather than removed, so history keeps its author.'
      ],
      who: ['System Admin and Warehouse Manager', 'Only a SUPER_ADMIN can revoke the SUPER_ADMIN role'],
      prepare: ['The person’s full name, username and department', 'The role they need — the smallest one that lets them work', 'The warehouses they are responsible for'],
      steps: [
        { t: 'Open **Users** from Master Data', d: '' },
        { t: 'Press new user and fill in the details', d: 'Username must be unique; so must an e-mail if you enter one.' },
        { t: 'Set the role', d: 'Use the Role guide in this learning center to pick the smallest role that covers the job.' },
        { t: 'Assign warehouses', d: 'You can only grant warehouses you have access to yourself.' },
        { t: 'Hand over the first password and force a change', d: 'The account is then required to set its own password at first sign-in.' },
        { t: 'Add permission-based role assignments if your site uses them', d: 'Remember that once a user has one, the server judges them on permissions only.' },
        { t: 'Use **Toggle** to suspend, not delete', d: 'An inactive account cannot sign in but keeps its history.' },
        { t: 'Check login history when something looks odd', d: 'Each user has their own login history.' },
        { t: 'Export the user list when you need an access review', d: '' }
      ],
      outcome: [
        'Each person signs in as themselves, with the menus their job needs',
        'Warehouse access matches responsibility',
        'The Setup Checklist step **Roles, users and warehouse access** turns Ready'
      ],
      cautions: [
        'Giving a user a permission-based role **changes how the server judges them** — the menu follows the legacy role, the server follows the permissions',
        'You cannot grant warehouse access you do not have yourself',
        'Do not reuse one shared login for a team: approvals and separation of duties depend on knowing who acted',
        'Resetting a password does not notify the user automatically — tell them'
      ],
      errors: [
        { msg: 'Username already exists', fix: 'Pick another username, or reactivate the existing account instead of creating a second one.' },
        { msg: 'Username or email already exists', fix: 'Search for the existing account first.' },
        { msg: 'You can only add or remove warehouses you have access to', fix: 'Ask someone with wider warehouse access to make the change.' },
        { msg: 'Only SUPER_ADMIN can revoke the SUPER_ADMIN role', fix: 'Ask a SUPER_ADMIN to do it.' },
        { msg: 'Role not found', fix: 'The role was deleted or renamed. Refresh the list and pick an existing role.' },
        { msg: 'Password must contain: …', fix: 'Follow the password rules the message lists.' }
      ],
      next: 'Open **Roles & Permissions** to see exactly what each role may do, and to build a role of your own if the standard ones do not fit.',
      quiz: [
        { q: 'A user has been given a permission-based role. How does the server decide what they may save?', opts: ['From their legacy role name', 'From their permissions only', 'From the menu they can see', 'From their department'], a: 1, why: 'Once a user holds a permission-based role, authorisation uses permission codes only and the legacy role name is ignored by the server.' }
      ]
    },

    {
      id: 'roles', group: 'setup', no: 15, status: 'live', route: '/roles',
      roles: [SA],
      title: 'Roles & Permissions',
      keywords: 'roles permissions matrix clone toggle super admin system role escalation catalogue',
      purpose: 'See and shape what each role may do, using the permission catalogue and the role-permission matrix.',
      detail: [
        'Permissions are written as `module.action` — for example `receiving.manage`, `request.approve`, `inventory.read`, `relocation.approve`. A role is a named set of them.',
        'The system ships with roles you can read and clone: SUPER_ADMIN (everything, and it bypasses every rule), ADMIN (everything except managing roles), WAREHOUSE_MANAGER, PICKER (receiving, putaway, fulfillment, relocation requests), REQUESTER, AUDITOR (read-only) and INVENTORY_CONTROL.',
        'The matrix view is the fastest way to answer “who can do X”.'
      ],
      who: ['System Admin only'],
      cantWho: ['Warehouse Manager and below cannot open this screen'],
      prepare: ['A clear statement of the job you are building the role for', 'The existing role closest to it, to clone'],
      steps: [
        { t: 'Open **Roles & Permissions** from Master Data', d: '' },
        { t: 'Read the **matrix** first', d: 'Roles against permissions — it shows what already exists before you add anything.' },
        { t: 'Clone the closest existing role', d: 'Cloning is safer than building from nothing.' },
        { t: 'Edit the permission set', d: 'Grant the least that lets the job be done.' },
        { t: 'Save and test with a real account', d: 'Sign in as a test user and try the actual task.' },
        { t: 'Use **Toggle** to retire a role', d: 'Disabling is reversible; deleting is not.' },
        { t: 'Keep the catalogue tidy', d: 'New permission codes arrive with system updates; do not invent codes the server does not check.' }
      ],
      outcome: ['Roles match real jobs', 'You can answer “who is allowed to do this” from the matrix'],
      cautions: [
        'You cannot grant a permission you do not hold yourself — the system refuses privilege escalation',
        'SUPER_ADMIN cannot be disabled and its permissions cannot be changed',
        'System roles cannot be deleted, and no role with users assigned can be deleted',
        'Changing a role changes it for every user who holds it — check the user count first'
      ],
      errors: [
        { msg: 'Cannot grant permissions you do not hold: …', fix: 'Ask someone who holds those permissions to make the change.' },
        { msg: 'SUPER_ADMIN permissions are immutable', fix: 'Build a separate role instead.' },
        { msg: 'SUPER_ADMIN cannot be disabled', fix: 'Leave it alone; restrict individual accounts instead.' },
        { msg: 'System roles cannot be deleted', fix: 'Disable it, or clone it and change the copy.' },
        { msg: 'Cannot delete role with assigned users', fix: 'Move the users to another role first.' },
        { msg: 'Role key already exists: …', fix: 'Choose a different key for the new role.' }
      ],
      next: 'Finish the administration set with **System Settings**, **Approval Rules** and **Notification Templates**.',
      quiz: [
        { q: 'You try to grant a permission you do not hold. What happens?', opts: ['It is granted', 'It is refused — you cannot grant what you do not hold', 'It is granted but flagged', 'The role is deleted'], a: 1, why: 'The system blocks privilege escalation: an actor can only grant permissions they already hold.' }
      ]
    },

    {
      id: 'system-settings', group: 'setup', no: 16, status: 'live', route: '/settings',
      roles: [SA],
      title: 'System Settings',
      keywords: 'settings low stock threshold rtv aging sla serial duplicate audit retention cycle count frequency hidden modules capacity rule reservation',
      purpose: 'Tune the handful of system-wide rules, and switch optional modules on or off.',
      detail: [
        'The screen lists every setting with what it accepts and what it actually does. Some are **enforced** by the server; others are **informational**, meaning the real switch lives in the server configuration and the setting only explains the current behaviour.',
        'Enforced: **Low stock threshold** (default minimum for products with no Min Stock of their own), **RTV aging SLA (days)** (when an open RTV case is marked overdue), **Serial number duplicate control** (locked to strict — a serial may exist only once in active stock, and this cannot be relaxed), **Audit log retention (days)** (how old an operational entry must be before an administrator may archive it), **Cycle count frequency**, and **Hidden modules**.',
        'Informational: **Approval workflow by role and department** (multi-step rules apply only when the approval engine is enabled on the server), **Stock reservation and release rule** (whether stock is reserved at approval or at allocation — a deployment decision), **Notification template** (managed on its own screen) and **Warehouse capacity rule** (putaway always checks slot capacity; not switchable).'
      ],
      who: ['System Admin only'],
      prepare: ['Agreement on the thresholds with the warehouse manager', 'A decision on which optional modules your site wants visible'],
      steps: [
        { t: 'Open **System Settings** from Master Data', d: 'Read each setting’s description and what it accepts.' },
        { t: 'Set the **Low stock threshold**', d: 'A whole number of units, or disabled. Products with their own Min Stock always use theirs.' },
        { t: 'Set the **RTV aging SLA**', d: 'Days from case creation before an open case is flagged overdue.' },
        { t: 'Check **Audit log retention**', d: 'Nothing is deleted automatically, and security entries are never archived.' },
        { t: 'Set **Cycle count frequency** if you still track it', d: 'It drives the due/overdue status only — counts are never created automatically, and the count writes themselves are retired.' },
        { t: 'Open the **Modules** section', d: 'Warranty, Material Planning (MRP) and the 2D floor-plan editor. All three are hidden by default.' },
        { t: 'Switch a module on only when the business is ready', d: 'A hidden module keeps its data; switching it on puts it back in the menu.' },
        { t: 'Read the informational settings', d: 'They tell you how your server is configured — in particular where stock is reserved.' }
      ],
      outcome: [
        'Alerts and SLA flags reflect your business',
        'Everyone can see which optional modules are available',
        'The Setup Checklist step **System settings** turns Ready'
      ],
      cautions: [
        'Serial duplicate control is locked to strict by requirement. Do not promise anyone it can be relaxed',
        'Changing the reservation model is **not** a runtime setting — it is a deployment decision',
        'Switching a module off removes it from menus but deletes nothing',
        'Lowering audit retention does not delete anything on its own; archiving is a deliberate admin action'
      ],
      errors: [
        { msg: 'Unknown setting: …', fix: 'Use the settings listed on the screen.' },
        { msg: '… is not configurable here: …', fix: 'That setting is informational. The message says what actually controls it.' },
        { msg: 'value must be a string', fix: 'Use the input the screen provides rather than editing the request.' }
      ],
      next: 'Define who approves what in **Approval Rules**.',
      quiz: [
        { q: 'Can the serial-duplicate rule be relaxed in System Settings?', opts: ['Yes, to “warn only”', 'No — it is locked to strict', 'Only for imports', 'Only for serial-tracked products'], a: 1, why: 'The setting accepts only “strict”: a serial may exist once in active stock and the rule cannot be relaxed.' },
        { q: 'Which three modules are hidden by default?', opts: ['Receiving, Putaway, Inventory', 'Warranty, Material Planning (MRP), 2D floor-plan editor', 'Reports, Dashboard, Audit', 'Scrap, RTV, DOA'], a: 1, why: 'The default hidden-modules list is warranty, mrp and floorPlan2d. Their data is kept and an administrator can switch them on.' }
      ]
    },

    {
      id: 'approval-rules', group: 'setup', no: 17, status: 'live', route: '/approval-rules',
      roles: [SA],
      title: 'Approval Rules',
      keywords: 'approval rules steps engine separation of duties multi-step department role',
      purpose: 'Decide who approves what, and in what order, when more than one signature is needed.',
      detail: [
        'A rule describes the approval steps an item must pass. The engine then enforces step order, records each decision, and refuses a step to anyone who already approved an earlier step of the same item.',
        'Important: multi-step rules apply **only when the approval engine is switched on for your server**. Without it, a single approval decides a withdrawal request, which is the default behaviour.'
      ],
      who: ['System Admin only'],
      prepare: ['Which documents need more than one approval', 'The order of steps and who may decide each one', 'Confirmation from your administrator that the approval engine is enabled'],
      steps: [
        { t: 'Open **Approval Rules** from Master Data', d: '' },
        { t: 'Read the existing rules and the rule metadata', d: 'It tells you what the engine can route.' },
        { t: 'Create a rule for the document type', d: 'Give the steps in the order they must happen.' },
        { t: 'Name who may decide each step', d: 'By role and department, as your organisation requires.' },
        { t: 'Activate the rule', d: 'A rule can be switched active or inactive without deleting it.' },
        { t: 'Test with a real request', d: 'Submit one and watch it stay **Pending Approval** until every step has approved.' }
      ],
      outcome: [
        'Requests route to the right approvers in the right order',
        'The Setup Checklist step **Approval rules** turns Ready'
      ],
      cautions: [
        'With no rule, approval falls back to a single default step — the legacy single-click behaviour. That is not a fault',
        'Approvals for a document type that owns its own workflow must be decided on that document, not started here',
        'An inactive approver account is refused as a decision-maker',
        'Separation of duties still applies on top of any rule you write'
      ],
      errors: [
        { msg: 'Approval rule not found', fix: 'Refresh the list; the rule may have been deleted.' },
        { msg: '… approvals start from their own workflow endpoint', fix: 'Start that approval from the document itself (for example the request), not from the generic rules screen.' },
        { msg: 'Step N (…) must be decided first', fix: 'Steps are ordered. The earlier step has to be decided before this one.' },
        { msg: 'Separation of duties: you already approved an earlier step of this item', fix: 'A different approver must decide this step.' },
        { msg: 'Approver account is not active', fix: 'Reactivate the account on Users, or route the step to someone else.' }
      ],
      next: 'Set the wording users receive in **Notification Templates**.',
      quiz: [
        { q: 'Multi-step approval rules do nothing on your server. What is the most likely reason?', opts: ['The rules are badly written', 'The approval engine is not switched on for that server', 'There are no requests', 'The approvers are inactive'], a: 1, why: 'Multi-step routing only applies when the approval engine is enabled. Otherwise a single approval decides the request.' }
      ]
    },

    {
      id: 'notification-templates', group: 'setup', no: 18, status: 'live', route: '/notification-templates',
      roles: [SA],
      title: 'Notification Templates',
      keywords: 'notification templates placeholders email subject body in-app delivery status',
      purpose: 'Control the wording of every automatic message the system sends.',
      detail: [
        'Each notification type has its own template: an in-app title and body, and optionally an e-mail subject and body. Templates support `{{variable}}` placeholders that the system fills in — a reference number, a name, a quantity.',
        'Types include request submitted, request approved, picking task, ready for pickup, usage required, DOA declared, RTV overdue, unused return, low stock and SLA overdue.'
      ],
      who: ['System Admin only'],
      prepare: ['Agreed wording, in the languages your staff read', 'Which types should also go out by e-mail'],
      steps: [
        { t: 'Open **Notification Templates** from Master Data', d: '' },
        { t: 'Pick the notification type to edit', d: '' },
        { t: 'Write the in-app title and body', d: 'Keep the placeholders — removing one removes the detail it inserts.' },
        { t: 'Fill in the e-mail subject and body if that type is sent by e-mail', d: '' },
        { t: 'Save and switch the template active', d: 'An inactive template falls back to the built-in default.' },
        { t: 'Check the delivery-status screen', d: 'It shows whether messages are going out.' }
      ],
      outcome: ['Users get messages they understand', 'Nobody has to guess what a notification refers to'],
      cautions: [
        'Only use the placeholders the system defines for that type — an unknown placeholder stays as literal text',
        'Editing a template does not resend old notifications',
        'Whether e-mail actually leaves the server depends on configuration outside this screen'
      ],
      errors: [
        { msg: 'Unknown notification type: …', fix: 'Edit one of the types the system lists.' }
      ],
      next: 'Load existing data in bulk with **Import / Export**.',
      quiz: []
    },

    {
      id: 'import-export', group: 'setup', no: 19, status: 'live', route: '/data-io',
      roles: [SA, WM, WS],
      title: 'Import / Export',
      keywords: 'import export excel csv template preview commit batch duplicate file products users warehouse locations serials inventory retired',
      purpose: 'Load master data from a spreadsheet, and export data out — with a preview you must read before anything is written.',
      detail: [
        'Import always runs in two steps: **preview** validates every row and shows you what is valid and what has issues, then **commit** writes only what passed. Nothing is written by uploading a file.',
        'You can import **Products**, **Users** and **Warehouse Locations**. **Inventory** and **Serial Numbers** import are **retired** and answer an error: opening stock now comes from a goods receipt, not from a spreadsheet.',
        'Exports available: Inventory, Audit Logs, Requests and a Reports Summary.',
        'The system remembers files it has already imported and warns you, because importing the same file again repeats every row.'
      ],
      who: ['System Admin, Warehouse Manager, Warehouse Supervisor (data-io permission)', 'Product import additionally needs the product-master rights'],
      prepare: ['The official template for that data type — download it from this screen', 'A file of .xlsx or .csv, at most 10 MB', 'Time to read the preview properly'],
      steps: [
        { t: 'Open **Import / Export** from the Admin group', d: '' },
        { t: 'Choose the data type', d: 'Products, Users or Warehouse Locations.' },
        { t: 'Press **Download Template**', d: 'Column headers are fixed and are never translated — do not rename them.' },
        { t: 'Fill the template and upload it', d: 'Drag and drop, or browse. Only .xlsx and .csv are accepted.' },
        { t: 'Read the preview', d: 'Total rows, valid rows, rows with issues, and the error for each bad row.' },
        { t: 'Deal with the duplicate-file warning if it appears', d: 'It tells you the batch, date and who imported it. Upload a corrected file, or tick the confirmation if this really is new.' },
        { t: 'Press **Confirm Import**', d: 'Only valid rows are written; the result shows the batch reference, how many were imported and how many skipped.' },
        { t: 'Export from the Export tab', d: 'Pick the export type and download the file.' }
      ],
      outcome: [
        'Master data loaded with a batch reference you can trace',
        'Bad rows reported row by row instead of silently dropped'
      ],
      cautions: [
        '**Never rename template columns** — they must match the template exactly',
        'Importing the same file twice repeats every row. Read the duplicate warning',
        'Inventory and Serials import are retired: receive goods through Goods Receiving instead',
        'Files over 10 MB or with too many rows are refused; split them',
        'Export respects your warehouse access, so your file may not match a colleague’s'
      ],
      errors: [
        { msg: 'Unsupported file format. Use .xlsx or .csv', fix: 'Save the file in one of those formats and upload again.' },
        { msg: 'No file uploaded', fix: 'Pick a file before pressing the button.' },
        { msg: 'Could not read worksheet', fix: 'The workbook is empty or corrupt. Re-save from the template.' },
        { msg: 'File too large: N rows (max M)', fix: 'Split the file into smaller batches.' },
        { msg: 'No valid rows to import. Fix the highlighted errors and retry.', fix: 'Every row failed validation. Correct the rows the preview flagged and upload again.' },
        { msg: 'Stock import (Inventory / Serials) is retired…', fix: 'Opening stock comes from a goods receipt now. Create a receipt in Goods Receiving instead.' },
        { msg: 'Unknown import type / Unknown export type', fix: 'Use the types the screen lists.' }
      ],
      next: 'Set-up is done. Move to the operational half of the guide, starting with **Goods Receiving**.',
      quiz: [
        { q: 'What does uploading an import file do by itself?', opts: ['It writes every row immediately', 'Nothing is written — it produces a preview you must confirm', 'It deletes existing data', 'It creates a draft document'], a: 1, why: 'Import is preview-then-commit. The upload validates rows; only Confirm Import writes the valid ones.' },
        { q: 'Why is Inventory import retired?', opts: ['It was too slow', 'Opening stock now comes from a goods receipt, so stock has a document behind it', 'Nobody used it', 'It only worked with CSV'], a: 1, why: 'Stock now changes only through receiving, requests and returns, so opening balances are entered as a goods receipt instead of a spreadsheet override.' }
      ]
    }
  ]);
})();
