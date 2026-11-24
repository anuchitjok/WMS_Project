/* English — roles, glossary, FAQ. */
(function () {
  var c = window.WMSGuide.content.en;

  c.roles.items = [
    {
      id: 'sysadmin', name: 'System Admin', legacy: 'SYSTEM_ADMIN',
      summary: 'Sets the system up and keeps it healthy: company, warehouses, codes, users, roles, approval rules, settings and the audit trail. Also has every warehouse operation available.',
      can: [
        'Every menu, including Roles & Permissions, System Settings, Company Profile, Approval Rules, Notification Templates and Lists & Codes',
        'Create and edit users, reset passwords, force a password change, grant warehouse access',
        'Switch optional modules on or off (System Settings → Modules)',
        'All warehouse operations: receiving, inspection, putaway, relocation, fulfillment, handover, returns',
        'Approve requests, relocations and scrap cases (raised by someone else)',
        'Reverse a goods receipt, release a stuck reservation, recover a stalled request',
        'Read and export the audit trail, archive old audit entries'
      ],
      cant: [
        'Grant a permission they do not hold themselves',
        'Revoke the SUPER_ADMIN role, unless they hold it',
        'Disable SUPER_ADMIN or change its permissions — it is immutable',
        'Delete a system role, or any role that still has users',
        'Approve their own request, scrap case or relocation request',
        'Reverse a receipt they entered themselves',
        'Use a retired feature (Cycle Count, Stock Adjustment, Stock Transfer, direct stock edits) — they answer 410',
        'Edit stock quantity or status by hand anywhere'
      ],
      daily: [
        'Open **Setup Checklist** and clear anything that is not Ready.',
        'Check **Dashboard → Operations Control Tower** for alerts and the SLA figures.',
        'Work any administration items in **Work Queue**.',
        'Handle user requests: new accounts, password resets, warehouse access.',
        'Review **Audit Trail** for unusual activity, and archive entries past the retention window.'
      ],
      workflow: ['Set-up and master data', 'Approvals', 'Every warehouse workflow', 'Audit and retention']
    },
    {
      id: 'manager', name: 'Warehouse Manager', legacy: 'WAREHOUSE_MANAGER',
      summary: 'Runs the warehouse day to day: approves requests, owns product and partner master data, manages users and watches the numbers.',
      can: [
        'Approve or reject withdrawal requests, including bulk decisions',
        'Approve relocation requests and scrap cases',
        'All warehouse operations: receiving, inspection, putaway, fulfillment, handover, returns inbound',
        'Product Master, Business Partners, Warehouse Master, Lists & Codes, Setup Checklist',
        'Users (create, edit, reset password, warehouse access)',
        'Import / Export, Reports, Audit Trail, Project Planning',
        'DOA declaration, RTV cases, scrap; reverse a goods receipt'
      ],
      cant: [
        'Roles & Permissions, System Settings, Company Profile, Approval Rules, Notification Templates — these are System Admin only',
        'Approve their own request, scrap case or relocation',
        'Reverse a receipt they entered',
        'Edit stock by hand or use any retired feature'
      ],
      daily: [
        'Check the **Dashboard** alerts, SLA risk and low-stock list.',
        'Clear **Approval Workspace** — check the stock column before approving.',
        'Look at **Work Queue** for anything waiting too long.',
        'Keep **Product Master** and **Business Partners** correct — bad master data blocks receiving.',
        'Review open **RTV Cases** against the RTV aging SLA.'
      ],
      workflow: ['Approval', 'Receiving and putaway', 'Fulfillment', 'Returns, RTV and scrap', 'Master data']
    },
    {
      id: 'supervisor', name: 'Warehouse Supervisor', legacy: 'WAREHOUSE_SUPERVISOR',
      summary: 'Keeps the floor moving: allocates approved requests, supervises pick/pack/ship, approves relocations and scrap, corrects receipts.',
      can: [
        'Goods Receiving, inspection and receipt reversal',
        'Putaway, Fulfillment Board, Handover, Returns — Inbound',
        'Raise **and approve** relocation requests (not their own)',
        'Create and approve scrap cases (not their own)',
        'Product Master, Business Partners, Warehouse Master, Import / Export',
        'Approval Workspace, Project Planning, Reports',
        'Release a stuck reservation; recover a stalled request'
      ],
      cant: [
        'Users, Roles & Permissions, System Settings, Company Profile, Lists & Codes, Approval Rules, Notification Templates',
        'DOA / Defective and RTV Cases (not in their menu)',
        'Audit Trail',
        'Approve their own relocation or scrap case',
        'Edit stock by hand'
      ],
      daily: [
        'Clear **Work Queue** items in the Receive, Putaway and Allocate stages.',
        'Allocate approved requests on the **Fulfillment Board** and assign the work.',
        'Watch SLA colours on the board — over 8 hours shows as SLA Risk.',
        'Decide pending **Location Relocation** requests.',
        'Verify returned goods in **Returns — Inbound** so they re-enter putaway.'
      ],
      workflow: ['Receiving', 'Putaway', 'Allocation and fulfillment', 'Relocation approval', 'Returns']
    },
    {
      id: 'staff', name: 'Warehouse Staff / Picker', legacy: 'WAREHOUSE_STAFF',
      summary: 'Does the physical work: receives, inspects, puts away, picks, packs, ships, hands over and receives returns.',
      can: [
        'Work Queue — the list of what is waiting, oldest first',
        'Goods Receiving and inspection',
        'Putaway, including the box-fit check',
        'Fulfillment Board: pick, pack, create the shipment, confirm dispatch',
        'Handover, Returns — Inbound',
        'Raise a relocation request and confirm an approved move',
        'Read Inventory, Reports, Warehouse Operations and Warehouse Master',
        'Raise their own withdrawal requests and confirm usage of their own issued goods'
      ],
      cant: [
        'Approve anything — requests, relocations or scrap cases',
        'Product Master, Business Partners, Users, Roles, Settings, Lists & Codes',
        'DOA / Defective, RTV Cases, Scrap Management',
        'Import / Export, Audit Trail, Project Planning',
        'Reverse a receipt, release a reservation or recover a request',
        'Edit stock quantity, status or location outside a document step'
      ],
      daily: [
        'Open **Work Queue** and start at the top — it is sorted by how long the item has waited.',
        'Receive deliveries, then inspect line by line and submit the outcome.',
        'Clear the **Putaway** queue: every unit needs a slot before it counts as available.',
        'On the **Fulfillment Board**, pick your tasks, pack them and ship or hand them over.',
        'Receive returned goods in **Returns — Inbound** so they re-enter putaway.'
      ],
      workflow: ['Receiving and inspection', 'Putaway', 'Picking, packing, shipping', 'Handover', 'Returns inbound']
    },
    {
      id: 'requester', name: 'Requester', legacy: 'REQUESTER',
      summary: 'Asks the warehouse for goods and then tells the system what happened to them. This is the default role for a new account.',
      can: [
        'Create, submit and cancel their **own** withdrawal requests',
        'See the available quantity per product while building a request',
        'Choose the delivery method: Collect or Ship',
        'Confirm usage of their own issued goods — Used, DOA, Defective, Unused, Wrong item — for the whole request or per unit',
        'See their own Pending Returns, Notifications, Dashboard, Reports and Inventory (read only)'
      ],
      cant: [
        'Approve anything, including their own request',
        'Any warehouse operation: receiving, putaway, picking, packing, shipping, returns verification',
        'Any master data, user, role or settings screen',
        'Work Queue, Audit Trail, DOA, RTV, Scrap, Import / Export',
        'Cancel a request once the goods have been issued',
        'Confirm usage for someone else'
      ],
      daily: [
        'Raise a **New Request**: RMA case number, brand, SKU, quantity, delivery method.',
        'Press **Submit for Approval** — a draft that is never submitted goes nowhere.',
        'Follow the request: Pending Approval → Approved → In Fulfillment → Issued.',
        'Collect or receive the goods and sign for them at handover.',
        'Open **My Issued Items** and record what happened — use **Per unit** when only part was used.',
        'Hand anything marked Unused or Wrong item back to the warehouse.'
      ],
      workflow: ['Withdrawal request', 'Usage confirmation', 'Returns']
    },
    {
      id: 'approver', name: 'Department Approver', legacy: 'DEPT_APPROVER',
      summary: 'Decides withdrawal requests for their department, with the stock position in front of them.',
      can: [
        'Approval Workspace: approve or reject requests, singly or in bulk',
        'See each request in detail, with items and a live stock check',
        'See Work Queue items waiting for an approval decision',
        'Dashboard, Reports, Inventory (read only), their own requests'
      ],
      cant: [
        'Approve their own request',
        'Any execution step: receiving, putaway, picking, packing, shipping',
        'Allocate a request to fulfillment',
        'Master data, users, roles, settings',
        'DOA, RTV, Scrap, Audit Trail, Import / Export'
      ],
      daily: [
        'Open **Approval Workspace** and read the Stock check column first — Short n means the warehouse cannot cover it yet.',
        'Open **View details** on anything unusual before deciding.',
        'Approve what is correct; reject with a clear reason — the requester sees that text.',
        'Use **Approve selected** for a batch of routine requests; anything that cannot be approved is listed afterwards.'
      ],
      workflow: ['Approval']
    },
    {
      id: 'rma', name: 'RMA Team', legacy: 'RMA_TEAM',
      summary: 'Handles defective units: declares DOA, opens the vendor return, and records usage on behalf of requesters.',
      can: [
        'DOA / Defective: declare a unit DOA with a reason, and create its RTV case',
        'Confirm usage on behalf of a requester',
        'Warranty (when the module is switched on)',
        'Work Queue, Dashboard, Reports, Inventory (read only), own requests'
      ],
      cant: [
        'RTV case management (status changes, replacement, credit note) — that is the RTV Officer',
        'Scrap Management',
        'Receiving, putaway, fulfillment, returns verification',
        'Approve requests; master data; settings'
      ],
      daily: [
        'Check **Work Queue → Return** items.',
        'In **DOA / Defective**, declare units DOA with a clear reason, then press **Create RTV**.',
        'Where a requester cannot do it, record usage for issued units on their behalf.'
      ],
      workflow: ['DOA declaration', 'RTV creation', 'Usage confirmation on behalf']
    },
    {
      id: 'rtv', name: 'RTV Officer', legacy: 'RTV_OFFICER',
      summary: 'Owns the vendor-return loop end to end, and disposes of what cannot be returned.',
      can: [
        'DOA / Defective and full RTV Cases management',
        'Move a case through Pending Review → Approved → Shipped to Vendor → Vendor Received',
        'Receive the vendor replacement (it comes in through Goods Receiving) or record a credit note',
        'Scrap Management: create cases and move them to Approved / Disposed',
        'Warranty (when the module is switched on)',
        'Work Queue, Dashboard, Reports, Inventory (read only)'
      ],
      cant: [
        'Receiving, putaway, fulfillment, handover, returns verification',
        'Approve withdrawal requests',
        'Product, partner, user, role or settings master data',
        'Audit Trail',
        'Close a replacement case by hand — the replacement must be received',
        'Approve a scrap case they raised themselves'
      ],
      daily: [
        'Review open **RTV Cases**; anything past the RTV aging SLA is flagged overdue.',
        'Mark cases shipped once the unit physically leaves, and record what the vendor confirms.',
        'Receive replacements through **RTV → Receive replacement**, then inspect and put them away from Goods Receiving.',
        'Raise **Scrap** cases for what cannot go back, and dispose with a method and evidence reference.'
      ],
      workflow: ['DOA', 'RTV', 'Replacement receiving', 'Scrap']
    },
    {
      id: 'auditor', name: 'Auditor', legacy: 'AUDITOR',
      summary: 'Reads everything, changes nothing. The permission-based Auditor role holds read permissions only.',
      can: [
        'Audit Trail: list, timeline and export',
        'Reports and all three report tabs',
        'Inventory (read only) and the stock detail drawer',
        'Dashboard, Notifications',
        'Project Planning (read) and the relocation list (read)'
      ],
      cant: [
        'Any write anywhere — no receiving, putaway, picking, approval, relocation, DOA, RTV or scrap',
        'Master data, users, roles, settings',
        'Work Queue'
      ],
      daily: [
        'Open **Audit Trail** and filter by date, user, action or entity.',
        'Use the **Timeline** search with at least 3 characters of a GR, WR, FT, shipment or serial number to follow one document end to end.',
        'Export what you need as evidence.',
        'Cross-check **Reports → Balance** against physical counts.'
      ],
      workflow: ['Audit and evidence']
    },
    {
      id: 'mgmt', name: 'Management Viewer', legacy: 'MGMT_VIEWER',
      summary: 'Reads the numbers: dashboards, reports, planning and capacity. No operational access.',
      can: [
        'Dashboard — Operations Control Tower and Warehouse Space',
        'Reports and exports',
        'Project Planning, including cost figures',
        'Material Planning (read) when the module is switched on',
        'Inventory (read only), Notifications'
      ],
      cant: [
        'Work Queue and every warehouse operation',
        'Approvals',
        'Master data, users, roles, settings',
        'Audit Trail'
      ],
      daily: [
        'Look at **Dashboard → Operations Control Tower** for throughput and what needs attention.',
        'Open the **Warehouse Space** tab to see how much area, slots and capacity are free.',
        'Review **Project Planning** summaries before committing to new work.'
      ],
      workflow: ['Reporting and planning (read)']
    },
    {
      id: 'finance', name: 'Finance Viewer', legacy: 'FINANCE_VIEWER',
      summary: 'Reads the money side: planning costs, unit costs and supplier prices. No operational access.',
      can: [
        'Project Planning, including unit costs, labour rates and cost estimates',
        'MRP cost figures (unit cost, supplier and PO prices) when the module is switched on',
        'Reports and exports, Dashboard, Inventory (read only), Notifications'
      ],
      cant: [
        'Work Queue and every warehouse operation',
        'Approvals (including planning approval)',
        'Master data, users, roles, settings',
        'Audit Trail'
      ],
      daily: [
        'Review cost estimates on **Project Planning** scenarios and calculation runs.',
        'Check **Reports** for the period, and export what finance needs.'
      ],
      workflow: ['Cost reporting (read)']
    },
    {
      id: 'brand', name: 'Brand Viewer', legacy: 'BRAND_VIEWER',
      summary: 'A read-only account with the smallest footprint: only the screens that carry no role restriction.',
      can: [
        'Dashboard, Reports, Inventory (read only), Notifications',
        'Withdrawal Requests, My Issued Items and Pending Returns — for their own records'
      ],
      cant: [
        'Every screen that carries a role list: Work Queue, all warehouse operations, approvals, master data, users, roles, settings, DOA, RTV, scrap, import/export, audit trail, planning',
        'Any guarded write — no access rule in the system names this role, so the server refuses every protected action'
      ],
      daily: [
        'Open **Reports** or **Inventory** to check stock positions for the brands you follow.',
        'Use **Inventory** filters (brand, status, warehouse) and open a row for its full history.'
      ],
      workflow: ['Read-only reporting']
    }
  ];

  c.glossary = [
    { t: 'Available', x: 'AVAILABLE', d: 'On hand in a slot, nothing committed against it. Only stock that has been put away can be Available — it is also the quantity a requester sees.' },
    { t: 'Reserved', x: 'RESERVED', d: 'Still physically in the warehouse, but promised to a request. It cannot be relocated, scrapped or promised again.' },
    { t: 'Pending Receiving', x: 'PENDING_RECEIVING', d: 'Just entered on a goods receipt and not inspected yet. Nobody can use it.' },
    { t: 'Pending Inspection', x: 'PENDING_INSPECTION', d: 'The putaway queue. Inspection passed it (or a return brought it back) and it is waiting for a slot.' },
    { t: 'Picking / Picked', x: 'PICKING / PICKED', d: 'Being taken off the shelf, or already taken and waiting to be packed, for a specific fulfillment task.' },
    { t: 'Packed', x: 'PACKED', d: 'In its carton, ready for a shipment to be created. Stock has not left yet.' },
    { t: 'Shipped', x: 'SHIPPED', d: 'The goods issue happened — the unit has left the warehouse.' },
    { t: 'Issued to RMA', x: 'ISSUED_TO_RMA', d: 'Handed over to the requester or the RMA team; the system is now waiting to hear what happened to it.' },
    { t: 'Consumed', x: 'CONSUMED', d: 'The requester confirmed the unit was used. It is gone from stock for good.' },
    { t: 'Returned Unused', x: 'RETURNED_UNUSED', d: 'Came back unused. It still has to pass inbound verification and putaway before it counts as Available again.' },
    { t: 'Quarantine', x: 'QUARANTINE', d: 'On hold and not usable: damaged, the wrong item, or missing accessories. Someone must decide what happens to it.' },
    { t: 'DOA', x: 'DOA', d: 'Dead on arrival — faulty from the moment it was received or issued. The next step is a vendor return.' },
    { t: 'RTV', x: 'RTV_PENDING / RTV_SHIPPED', d: 'Return to Vendor. Pending = waiting to go back; Shipped = physically sent, so it is no longer on-hand stock.' },
    { t: 'Scrapped / Disposed', x: 'CLOSED', d: 'Destroyed or disposed of with a recorded method. Stock leaves at disposal, not when the case is approved.' },
    { t: 'Closed / Cancelled', x: 'CLOSED / CANCELLED', d: 'The unit record is finished. Cancelled also covers units written off by reversing a receipt entered in error.' },
    { t: 'FIFO', x: '', d: 'First in, first out. When stock is committed to a request, the system takes the oldest received units first — you do not choose them.' },
    { t: 'Relocation', x: '', d: 'Moving stock from one slot to another inside the same warehouse, through a request that is approved and then confirmed as physically moved.' },
    { t: 'Putaway', x: '', d: 'Giving an inspected unit its Warehouse → Rack → Slot address. This is the step that makes stock available.' },
    { t: 'Goods issue', x: '', d: 'The moment stock leaves the warehouse: confirming dispatch of a shipment. It cannot be skipped and cannot be undone by cancelling.' },
    { t: 'GR', x: 'GR-…', d: 'Goods Receiving document — one delivery and everything that came with it.' },
    { t: 'WR', x: 'WR-…', d: 'Withdrawal Request — someone asking the warehouse for goods.' },
    { t: 'FT', x: 'FT-…', d: 'Fulfillment Task — the warehouse work order created when an approved request is allocated.' },
    { t: 'Stage', x: '', d: 'The business-facing status of a request (Draft, Pending Approval, Approved, In Fulfillment, Issued, Closed, Rejected, Cancelled). It is worked out from the request and its task together.' },
    { t: 'Allocation', x: '', d: 'Turning an approved request into a fulfillment task and committing specific units to it, FIFO.' },
    { t: 'Short pick', x: 'SHORT_PICK', d: 'Less was picked than the line asked for. The task is flagged so it is not treated as complete.' },
    { t: 'Discrepancy', x: '', d: 'A record filed at inspection when the delivery did not match: short quantity, damaged, wrong item or missing accessories.' },
    { t: 'Serial-controlled', x: '', d: 'A product whose units are tracked one by one. A serial number is required and one serial means one unit.' },
    { t: 'Batch-controlled', x: '', d: 'A product tracked by lot. A batch or lot number is required on receipt.' },
    { t: 'Ownership', x: 'OWN / CONSIGNMENT / RMA / CUSTOMER', d: 'Who the goods belong to while they sit in your warehouse. It does not change how they are handled, but it does appear on reports.' },
    { t: 'Slot capacity', x: '', d: 'How many stock rows a slot is meant to hold. Going over it is allowed in a relocation but is flagged as a warning.' },
    { t: 'Maker ≠ checker', x: '', d: 'Separation of duties: whoever raises something cannot approve it. Applies to requests, scrap cases, relocations and receipt reversals.' },
    { t: 'Warehouse scope', x: '', d: 'If your account is tied to particular warehouses, you only see and change those. Unassigned stock still at the dock is visible for putaway.' },
    { t: 'Audit trail', x: '', d: 'The permanent record of who changed what, when, and from which value to which. Security entries are never archived.' },
    { t: 'Retired feature', x: '410 Gone', d: 'A screen whose saving was switched off on purpose. History still opens; any attempt to save answers “… is retired. Stock now changes only through receiving, requests and returns.”' },
    { t: 'Switched-off module', x: '', d: 'An optional module hidden from the menu by a system setting. Its data is kept and it can be switched back on at any time.' },
    { t: 'SLA risk', x: '', d: 'On the Fulfillment Board: under 4 hours is OK, 4–8 hours is a warning, over 8 hours shows as SLA Risk.' }
  ];

  c.faq = [
    {
      q: 'I cannot sign in — what should I check?',
      a: [
        '“Invalid credentials” means the username or password is wrong. Passwords are **reset by your system administrator** — there is no self-service reset link.',
        '“Account temporarily locked. Try again later.” appears after repeated failed attempts. Wait, then try again, or ask your administrator.',
        '“Account is inactive” means your account was switched off. Only an administrator can re-enable it.'
      ]
    },
    {
      q: 'The system says “Insufficient permissions” but I can see the menu.',
      a: [
        'The menu is filtered by your role name; what you may **save** is decided by your permissions. If your account was moved to a permission-based role, the menu and the server can disagree.',
        'Send your administrator the screen name and the exact action. They can check your role and permissions on Roles & Permissions and Users.'
      ]
    },
    {
      q: 'Why can I not approve my own request?',
      a: [
        'Separation of duties is enforced in the system: whoever raises something cannot approve it. The same rule applies to scrap cases, relocation requests and receipt reversals.',
        'Rejecting your own request is allowed — it is only approval that is blocked. Ask another approver to decide it.'
      ]
    },
    {
      q: 'My stock is not showing as Available after receiving it.',
      a: [
        'Receiving alone never makes stock available. The unit must be **inspected** and then **put away into a slot**.',
        'Check Goods Receiving for the receipt status, then look in the Putaway queue. A unit with no slot stays in Pending Inspection.'
      ]
    },
    {
      q: 'Putaway refuses with “Choose a destination slot (Warehouse → Rack → Slot) before confirming putaway”.',
      a: [
        'You must pick all three levels. The slot has to be active, belong to the rack you chose, and that rack to the warehouse you chose.',
        'If the slot list is empty, the rack has no slots yet — ask a supervisor to generate slots in Warehouse Master.'
      ]
    },
    {
      q: 'The box-fit check says “Doesn’t fit”. Can I still store it there?',
      a: [
        'Yes. The check is advice, not a block: the button changes to **Confirm Anyway**.',
        'If the slot has no dimensions recorded you get “This slot has no size on record — capacity check only”. That is not a refusal either.'
      ]
    },
    {
      q: 'Receiving refuses my line with “serial-controlled — serial number is required”.',
      a: [
        'The product is set up to track every unit individually. Enter the serial, and keep the quantity at 1 — one serial is one unit. Add a separate line per serial.',
        'A batch-controlled product needs a lot or batch number in the same way.'
      ]
    },
    {
      q: '“Serial number already exists in active stock”.',
      a: [
        'That serial is already in the system and has not been consumed, shipped, closed or cancelled. Serial numbers must be unique in active stock, and this rule cannot be relaxed.',
        'Search the serial in Inventory. If it was received by mistake, reverse that receipt instead of receiving it again.'
      ]
    },
    {
      q: '“Product X is inactive and cannot be received”.',
      a: [
        'The product status in Product Master is Inactive or Discontinued, so no new receipts are allowed. Existing stock is unaffected.',
        'Ask a manager to set the product back to Active, or receive against the correct product.'
      ]
    },
    {
      q: 'I pressed Next on a packed task and it refused.',
      a: [
        '“Goods issue cannot be skipped — create the shipment and confirm dispatch (Ship)”. A packed task has to go out through **Ship**: fill in carrier, tracking and receiver, then confirm dispatch.',
        'Dispatch is the goods issue — it is the step that takes the units out of stock.'
      ]
    },
    {
      q: '“Item already picked (double-pick prevented)”.',
      a: [
        'That line has already been confirmed, probably by a double click or by a colleague. Refresh the task; the quantity already recorded stands.',
        'If the quantity is wrong, use an exception (Short Pick) rather than trying to pick again.'
      ]
    },
    {
      q: 'I need to cancel a request but the system refuses.',
      a: [
        '“Goods already issued on FT-… — the request cannot be cancelled.” Once stock has left the warehouse, cancelling would hide the movement.',
        'Use the returns route instead: the requester records Unused or Wrong item, and the warehouse receives the goods back.'
      ]
    },
    {
      q: 'A request is stuck and cannot be allocated again.',
      a: [
        'Only a **cancelled** fulfillment task frees the request. A returned task already issued its goods.',
        'If a legacy request sits at Picking with no cancelled task, use **request recovery** (supervisor or above, with a reason of at least 5 characters) rather than allocating a second time.'
      ]
    },
    {
      q: 'Relocation says “Stock row … is RESERVED and cannot be relocated”.',
      a: [
        'Only stock that is on hand and uncommitted can be moved. Reserved, picking, packed or shipped stock stays where it is so the pick task keeps its units.',
        'Finish or cancel the task that holds the stock, then relocate.'
      ]
    },
    {
      q: 'The relocation destination is over capacity. Is that a problem?',
      a: [
        'It is a warning, not a refusal: “{slot} will hold n stock rows (capacity c).” You can still submit.',
        'A **blocked** slot is a refusal: “Slot … is blocked.” Pick another slot.'
      ]
    },
    {
      q: 'Cycle Count / Stock Adjustment / Stock Transfer / the Scanner page will not save.',
      a: [
        'These are retired on purpose. Saving answers: “… is retired. Stock now changes only through receiving, requests and returns — view balances and history in Reports.”',
        'Their pages still open so you can read history. For a slot move use **Location Relocation**; for balances use **Reports → Balance**.'
      ]
    },
    {
      q: 'Warranty or Material Planning is missing from my menu.',
      a: [
        'Those modules are switched off by default. Their data and code are kept.',
        'A system administrator can switch them on in **System Settings → Modules**. Until then the page shows “… is not enabled”.'
      ]
    },
    {
      q: '“… was changed by someone else — reload and retry”.',
      a: [
        'Someone else (or your own second click) changed the record first. The system refuses rather than applying the same change twice.',
        'Reload the screen, check the current state, and only repeat the step if it is still needed.'
      ]
    },
    {
      q: 'Scrap will not let me dispose a case.',
      a: [
        '“Disposal method is required to mark a scrap case as disposed.” Disposal is what removes the stock, so it must say how the goods were disposed of.',
        'Also check the path: only Pending Review → Approved → Disposed is allowed, and a case you raised yourself cannot be approved by you.'
      ]
    },
    {
      q: 'An RTV case will not complete.',
      a: [
        '“Receive the replacement unit to complete this case (RTV → Receive replacement).” A case waiting for a replacement closes by receiving it, not by setting a status.',
        'The replacement comes in through Goods Receiving, so inspect and put it away like any delivery. One replacement per case.'
      ]
    },
    {
      q: 'Where do I see what happened to one serial number?',
      a: [
        'Open **Inventory** or **Reports → Balance**, find the row and open the stock detail drawer: info, location, receiving, movement, RTV/RMA and audit in one place.',
        'For the full document chain use **Audit Trail → Timeline** and type at least 3 characters of a GR, WR, FT, shipment or serial number.'
      ]
    },
    {
      q: 'My import says the file was already imported.',
      a: [
        'The system recognises a file it has seen before and warns you, because importing it again repeats every row.',
        'Upload a corrected file, or tick the confirmation if this really is a new delivery of the same content.'
      ]
    },
    {
      q: 'Can I edit a quantity directly in Inventory?',
      a: [
        'No. Inventory is view-only by design: “Stock changes through Receiving, Requests and Returns.” There is no edit, status, transfer or adjust action.',
        'Correct a wrong receipt by reversing it; move stock with a relocation; write stock off through scrap.'
      ]
    },
    {
      q: 'Does this guide change anything in the WMS?',
      a: [
        'No. It is a set of local files. It makes no network calls, reads no warehouse data and writes nothing back.',
        'Your ticked steps and quiz scores are kept in your own browser and can be cleared with **Reset my progress**.'
      ]
    }
  ];
})();
