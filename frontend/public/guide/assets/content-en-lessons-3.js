/* English — lessons 19–23 (goods in, stock on hand). */
(function () {
  var c = window.WMSGuide.content.en;
  var SA = 'SYSTEM_ADMIN', WM = 'WAREHOUSE_MANAGER', WS = 'WAREHOUSE_SUPERVISOR',
      WF = 'WAREHOUSE_STAFF', AU = 'AUDITOR';

  c.lessons = c.lessons.concat([
    {
      id: 'receiving', group: 'inbound', no: 20, status: 'live', route: '/receiving',
      roles: [SA, WM, WS, WF],
      title: 'Goods Receiving & Inspection',
      keywords: 'receiving goods receipt gr inspect qc verify discrepancy doa damaged wrong item short qty serial batch import reverse awb invoice po',
      purpose: 'Record what physically arrived, inspect it line by line, and route every unit to the right next place.',
      detail: [
        'Receiving is where stock enters the system. The screen states the flow on its own header: **Receive → Inspect → Verify → Inventory**.',
        'Creating the receipt does **not** make anything available. The receipt opens at **Awaiting Inspection** and every unit is created at Pending Receiving. Inspection then decides, per line, what happens: good stock goes to the putaway queue, DOA goes to the vendor-return queue, and damaged, wrong or incomplete goods go on hold in Quarantine with a discrepancy record.',
        'Source types are Brand Owner, Vendor, Customer Return and RTV Replacement (shown as RTV Return). A vendor receipt must point at a real vendor from Business Partners.',
        'A receipt entered by mistake can be **reversed** — but only before any of its units has moved on, only with a reason of at least five characters, and not by the person who entered it.'
      ],
      who: [
        'Warehouse Staff, Supervisor, Manager and System Admin (receiving rights)',
        'Reversal needs supervisor-level rights, and a different person from the one who received'
      ],
      cantWho: ['Requesters, approvers, auditors and viewer roles cannot receive'],
      prepare: [
        'The delivery paperwork: PO or reference number, AWB, invoice number',
        'The vendor or brand owner the goods came from',
        'For serial-tracked products: every serial number. For batch-tracked products: the lot numbers',
        'Products must already exist in Product Master and be Active'
      ],
      steps: [
        { t: 'Open **Goods Receiving** and read the KPI row', d: 'Received today, awaiting inspection, verified good, flagged issues, pending resolution.' },
        { t: 'Press **Receive Goods**', d: 'The form is grouped: Source, Product, Receiving Details, Warehouse, Reference, Notes.' },
        { t: 'Choose the **Source Type** and the reference', d: 'For a vendor receipt pick the vendor from the list — a typed name is refused.' },
        { t: 'Pick the brand, then the product', d: 'Choosing a brand narrows the product list. Products come from Product Master only, and the master information shown is read-only.' },
        { t: 'Enter quantity, and serial or batch if the product needs it', d: 'The form tells you whether a serial or batch is required. A serial line must have quantity 1 — add one line per serial.' },
        { t: 'Set the condition', d: 'New or Refurbish. Anything else is refused.' },
        { t: 'Choose the warehouse if you know it', d: 'It is optional here and can be chosen at putaway instead.' },
        { t: 'Press **Receive Goods →**', d: 'The receipt is created at Awaiting Inspection. A “Still needed: …” line appears if something is missing.' },
        { t: 'Open the receipt in the **Awaiting Inspection** tab', d: 'This is the Inspection Workspace, item by item.' },
        { t: 'For each line set the inspected quantity and the outcome', d: 'Good, Short Qty, DOA, Damaged, Wrong Item or Missing Accessories. The panel shows the Inventory Impact before you submit.' },
        { t: 'Correct a wrong serial or batch here if needed', d: 'The correction reaches the stock record; a serial that already exists in active stock is refused.' },
        { t: 'Add inspector notes for anything unusual', d: 'They are what the vendor conversation will rest on.' },
        { t: 'Press **Submit Inspection →**', d: 'Good and short lines go to the putaway queue; DOA goes to the RTV queue; damaged, wrong and incomplete go to Quarantine, each with a discrepancy record.' },
        { t: 'For a bulk delivery use **Import File** instead', d: 'Download the template, upload, review the preview and confirm. The system warns you if that file was already received.' }
      ],
      outcome: [
        'The receipt shows **Putaway Pending**, **Partial** or **Rejected** depending on the outcomes',
        'Good units appear in the Putaway queue',
        'Discrepancy records exist for everything that was not right',
        'The audit trail holds a Goods received and a Receiving inspected entry'
      ],
      cautions: [
        'A line can be inspected **once**. There is no re-inspection — get it right, or raise a discrepancy',
        'Stock that has already been put away, reserved or issued can never be routed by inspection',
        'A serial identifies one unit: quantity must be 1 on that line',
        'Serial numbers are unique in active stock and the rule cannot be relaxed',
        'Receiving against an Inactive or Discontinued product is refused',
        'Reversal is for data entry mistakes only, and it is blocked the moment any unit has moved on'
      ],
      errors: [
        { msg: 'Duplicate serial number in request: …', fix: 'The same serial appears twice in what you are submitting. Remove the duplicate line.' },
        { msg: 'Serial number already exists in active stock: …', fix: 'That serial is already in the system. Search it in Inventory; if it was received by mistake, reverse that receipt rather than receiving it again.' },
        { msg: 'Product … does not exist — pick it from Product Master', fix: 'Select the product from the list. If it is missing, a manager must add it to Product Master first.' },
        { msg: 'Product X is inactive and cannot be received', fix: 'Ask a manager to set the product Active, or receive against the correct product.' },
        { msg: 'Product X is serial-controlled — serial number is required', fix: 'Enter the serial, and set quantity to 1 on that line.' },
        { msg: 'Product X is batch-controlled — batch/lot number is required', fix: 'Enter the lot or batch number from the packaging.' },
        { msg: 'Serial … identifies one unit — quantity must be 1 (add one line per serial)', fix: 'Split the line: one line per serial number.' },
        { msg: 'Invalid condition "…" — use NEW or REFURBISH', fix: 'Pick New or Refurbish from the control.' },
        { msg: 'Vendor not found — pick it from Business Partners', fix: 'Add the vendor in Business Partners, then choose it from the list.' },
        { msg: 'Item … has already been inspected', fix: 'Someone inspected that line first. Refresh the receipt; the recorded outcome stands.' },
        { msg: 'Inspected quantity N exceeds received quantity M for item …', fix: 'You cannot inspect more than arrived. Use Short Qty if less arrived.' },
        { msg: 'A reason (at least 5 characters) is required to reverse a receipt', fix: 'Write what went wrong, for example “Entered against the wrong vendor”.' },
        { msg: '… cannot be reversed — these units have already moved on: …', fix: 'Correct them through the document that moved them (fulfillment, RTV, scrap) instead.' },
        { msg: 'Receiving record is cancelled', fix: 'The receipt was reversed. Create a new, correct receipt.' }
      ],
      next: 'Clear the **Putaway** queue — until each unit has a slot it is not available to anyone.',
      quiz: [
        { q: 'You created a goods receipt. Is the stock available now?', opts: ['Yes, immediately', 'No — it must be inspected and then put away into a slot', 'Yes, after a refresh', 'Only if the vendor is approved'], a: 1, why: 'A receipt creates units at Pending Receiving. Inspection routes them, and putaway into a slot is what makes stock Available.' },
        { q: 'Inspection finds a unit dead on arrival. Where does the unit go?', opts: ['Straight to Available', 'To the putaway queue', 'To the vendor-return queue (RTV Pending)', 'It is deleted'], a: 2, why: 'A DOA outcome routes the unit to RTV Pending so it can be returned to the vendor.' },
        { q: 'Can you inspect the same receipt line twice?', opts: ['Yes, as often as needed', 'No — a line is inspected once; a second attempt is refused', 'Only a supervisor can', 'Only within an hour'], a: 1, why: 'Each line is claimed when inspected. A repeated or concurrent inspection matches no rows and is refused.' }
      ]
    },

    {
      id: 'putaway', group: 'inbound', no: 21, status: 'live', route: '/putaway',
      roles: [SA, WM, WS, WF],
      title: 'Putaway',
      keywords: 'putaway slot rack warehouse destination fit check box size capacity available pending inspection',
      purpose: 'Give every inspected unit a physical address, which is what makes it available to the business.',
      detail: [
        'The putaway queue is every unit at **Pending Inspection** — inspected goods, and returns that have come back. Each one needs a destination **Warehouse → Rack → Slot**.',
        'This is the single step that turns stock into Available. The system enforces it: a unit cannot become Available without a bin.',
        'An optional box-size check compares your carton against the slot dimensions. It is advice, not a gate: if the slot has no dimensions recorded you get “no size on record — capacity check only”, and if the box is larger you can still press **Confirm Anyway**.'
      ],
      who: [
        'Warehouse Staff, Supervisor, Manager and System Admin (putaway rights)',
        'Scoped users see units already assigned to their warehouses, plus unassigned units still at the dock'
      ],
      prepare: ['The physical goods in front of you', 'A slot that is active and has room', 'The carton dimensions in cm if you want the fit check'],
      steps: [
        { t: 'Open **Putaway** from the Warehouse group', d: 'The list is **Pending Putaway**, oldest received first.' },
        { t: 'Pick the unit you are holding', d: 'Match the serial or the product code on the label.' },
        { t: 'Press **Confirm**', d: 'The dialog opens for that stock item.' },
        { t: 'Read the **Suggested Location** list', d: 'The system ranks where this unit fits: a location already holding the same product first, then one the box is known to fit, then an empty one, then whichever has the most room. Full, blocked and too-small locations are left out and counted, so a short list is explained. A product with no size on record still gets suggestions — **it says the size is unknown rather than guessing**.' },
        { t: 'Press **Use** on a suggestion, or choose warehouse → rack → slot yourself', d: 'The three selects still work exactly as before. The suggestions are advice; nothing is blocked if you ignore them.' },
        { t: 'Optionally enter the box size and press **Check Fit**', d: 'You get Fits, Doesn’t fit, or “no size on record — capacity check only”, with the slot usage.' },
        { t: 'Press **Confirm Putaway**', d: 'Or **Confirm Anyway** if the fit check complained but you are certain.' },
        { t: 'Read the confirmation', d: '“Putaway confirmed — stock is now Available.”' },
        { t: 'Put the physical goods in that exact slot', d: 'The system now believes the goods are there; anyone picking will be sent to it.' }
      ],
      outcome: [
        'The unit is **Available** with a warehouse, rack and slot',
        'It counts towards available quantity for requesters',
        'Warehouse Operations occupancy goes up for that slot',
        'An audit entry **Putaway confirmed** is written'
      ],
      cautions: [
        'Confirm only after the goods are physically in that slot — a confirmed putaway sends pickers there',
        'Only units in the putaway queue can be put away. Stock already available, reserved or issued is refused',
        'A slot that was deactivated will not accept stock',
        'The fit check verdict is advice. Capacity and physical sense are still your judgement'
      ],
      errors: [
        { msg: 'Choose a destination slot (Warehouse → Rack → Slot) before confirming putaway', fix: 'Pick all three levels. If the slot list is empty, the rack has no slots — ask a supervisor to generate them.' },
        { msg: 'Slot not found or inactive', fix: 'Pick an active slot, or ask for it to be reactivated in Warehouse Master.' },
        { msg: 'Slot does not belong to the selected rack', fix: 'Reselect from warehouse downwards so the three levels match.' },
        { msg: 'You do not have access to the destination warehouse', fix: 'You are scoped to other warehouses. Hand the unit to someone with access, or ask for access.' },
        { msg: 'Stock item … changed concurrently', fix: 'Somebody put that unit away first. Refresh the queue.' }
      ],
      next: 'The unit is now visible in **Inventory** and can be requested. Relocate it later with **Location Relocation** if it is in the wrong place.',
      quiz: [
        { q: 'What makes stock Available?', opts: ['Creating the goods receipt', 'Submitting the inspection', 'Confirming putaway into a slot', 'Approving a request'], a: 2, why: 'Putaway is the only transition into Available, and it requires a slot — stock never becomes available without a bin.' },
        { q: 'The fit check says the box does not fit. What can you do?', opts: ['Nothing, putaway is blocked', 'Press Confirm Anyway if you are certain it fits', 'Delete the stock item', 'Change the product dimensions'], a: 1, why: 'The check is advisory: the button becomes Confirm Anyway, because only the person holding the carton can judge the physical reality.' }
      ]
    },

    {
      id: 'inventory', group: 'stock', no: 22, status: 'readonly', route: '/inventory',
      roles: 'ALL',
      title: 'Inventory — the stock view',
      keywords: 'inventory stock list filters columns detail drawer serial aging quarantine read only no edit',
      notice: { type: 'warn', text: 'This screen is **view only** by design. It has no edit, status, transfer or adjust action: “Stock changes through Receiving, Requests and Returns.” Direct stock editing was retired and any attempt answers `410 Gone`.' },
      purpose: 'Find any unit and see its full story, without being able to change it by accident.',
      detail: [
        'Inventory lists stock rows with configurable columns — you can show, hide and reorder them, except the three that carry the row’s identity and state (SKU, quantity, status), which stay.',
        'Clicking a row opens the shared **stock detail drawer**: info, location, receiving, movement, RTV/RMA and audit for that unit in one place. The drawer is explicitly read-only.',
        'Filters cover status, warehouse, brand, item type, serialised stock only, and ageing.'
      ],
      who: ['Everyone — Inventory carries no role restriction', 'You see the warehouses your account can access'],
      cantWho: ['Nobody can edit stock here, whatever their role'],
      prepare: ['The serial, SKU or location you are looking for'],
      steps: [
        { t: 'Open **Inventory** from the Warehouse group', d: 'The KPI row summarises the stock position.' },
        { t: 'Search by SKU, part number, serial, AWB, invoice, model or description', d: '' },
        { t: 'Narrow with the filters', d: 'Status, warehouse, brand, item type, serialised only, ageing. **Clear** resets them.' },
        { t: 'Adjust the columns if you need different fields', d: 'Use the column manager to show, hide and reorder; the locked columns stay.' },
        { t: 'Click a row to open the stock detail drawer', d: 'Read it in sections: info, location, receiving, movement, RTV/RMA, audit.' },
        { t: 'Page through long results', d: 'Use Previous and Next rather than widening the filters.' },
        { t: 'If you need to change something, go to the right document', d: 'Receipt error → reverse the receipt. Wrong slot → relocation. Faulty → DOA. Write-off → scrap.' }
      ],
      outcome: ['You know exactly where a unit is and what state it is in', 'You know which document to use to change it'],
      cautions: [
        'Do not look here for a way to correct a quantity — there is none, on purpose',
        'Status values are data, not labels: `AVAILABLE`, `RESERVED` and so on are what the system stores and never change with language',
        'Quantities are scoped to your warehouses'
      ],
      errors: [
        { msg: 'No stock item found for barcode: …', fix: 'The barcode is not in active stock. Check the label, or search the serial directly.' },
        { msg: 'Stock item … not found', fix: 'The row was closed or cancelled. Look for it in Reports → Master Data, which keeps the lineage.' }
      ],
      next: 'If the unit is in the wrong slot, raise a **Location Relocation** request.',
      quiz: [
        { q: 'A quantity in Inventory is wrong. What do you do?', opts: ['Edit it on this screen', 'Use the document that caused it: reverse the receipt, relocate, or scrap', 'Ask an admin to change the database', 'Re-import the stock file'], a: 1, why: 'Inventory is view-only and stock import is retired. Stock changes only through receiving, requests and returns.' }
      ]
    },

    {
      id: 'relocation', group: 'stock', no: 23, status: 'live', route: '/relocation',
      roles: [SA, WM, WS, WF],
      title: 'Location Relocation',
      keywords: 'relocation move slot request approve confirm moved capacity warning blocked slot serial whole split count locked',
      purpose: 'Move stock between slots of one warehouse, with an approval and a physical confirmation so the record never drifts from reality.',
      detail: [
        'Relocation is a small document with three states that matter: **Pending Approval → Approved → Completed**. It can also be Rejected or Cancelled.',
        'The important rule: **stock changes only on Complete.** Approval authorises the move; Complete is somebody saying “the goods are now physically in the new slots”, and the system re-checks every line at that moment.',
        'Only stock that is on hand and uncommitted can move. Reserved, picking, packed and shipped stock stays where it is so pick tasks keep their units. A serial-numbered row moves whole; part of a bulk row splits the row.'
      ],
      who: [
        'Warehouse Staff and above can raise a request and confirm an approved move',
        'Supervisor, Manager and System Admin approve or reject',
        'Auditors can read the list'
      ],
      prepare: [
        'The warehouse — one request covers one warehouse only',
        'The part number of what you are moving — or the shelf, if you would rather start there',
        'The destination: only locations with room are offered, each with the most it can take',
        'A reason, so the approver can decide quickly'
      ],
      steps: [
        { t: 'Open **Location Relocation** from the Warehouse group', d: 'The intro says it plainly: nothing moves until the request is approved and someone confirms the goods were moved.', r: 'The list of relocation requests, with a New Relocation button at the top right.' },
        { t: 'Press **New Relocation** and choose the warehouse', d: 'Changing the warehouse later clears your lines.', r: 'An empty request, with the warehouse chosen and no lines yet.' },
        { t: 'Find what you are moving — the dialog starts from the **part number**', d: 'One box both searches and chooses: type a code or a name and the list narrows as you type. The **By shelf** tab is still there for when you arrived from the 3D view.', r: 'The list narrows as you type. Nothing is chosen until you pick a row.' },
        { t: 'Pick the part, and see where it is', d: 'Every location holding it is listed with the quantity standing there, so you choose the one you mean instead of hunting shelf by shelf.', r: 'Every location holding that part, each with the quantity standing there.' },
        { t: 'Choose the **destination** — before the quantity', d: 'Only locations that can actually take it are offered, each showing the most it can still take. Blocked locations, locations no longer in use and ones with no room are left out, and the screen says how many were hidden, so a short list is never a mystery.', r: 'Only destinations that can take it, each showing the most it can still take. Anything hidden is counted on screen.' },
        { t: 'Set the quantity', d: 'It cannot go above what that destination can take; the limit is written beside the box.', r: 'The quantity is accepted, or capped at the figure beside the box.' },
        { t: 'Press **Add line**, and repeat for other rows', d: 'Up to 50 lines per request.', r: 'The line appears in the table below, and the dialog is ready for another.' },
        { t: 'Write the reason and press **Submit for approval**', d: 'The request opens at Pending Approval and shows “Stock not moved yet”.', r: 'The request opens at **Pending Approval** and says “Stock not moved yet”. Nothing has moved.' },
        { t: 'An approver reads the capacity summary and presses **Approve**', d: 'Each destination is listed with what is free now, what this request adds and what is left afterwards. Rejection needs a reason.', r: 'The request shows **Approved**. Stock still has not moved — approval only authorises it.' },
        { t: 'Move the goods physically', d: 'This is the part the system cannot do.', r: 'Nothing changes on screen; this step happens on the floor.' },
        { t: 'Press **Confirm moved**', d: 'The dialog warns that this changes the stock location of n lines, and should only be done after the goods are in the new slots.', r: 'A dialog names how many lines are about to change location, then the request becomes **Completed**.' },
        { t: 'Check the result', d: 'The request shows Completed and “Stock moved”.', r: 'The request reads Completed and “Stock moved”, and the stock now reports the new slots.' }
      ],
      outcome: [
        'Stock sits in its new slots in the system and in reality',
        'The document records who requested, who approved and who moved',
        'Slot occupancy updates in Warehouse Operations'
      ],
      cautions: [
        '**Maker ≠ checker, with no exception** — you cannot approve your own relocation. The screen says so: “You made this request, so another approver must decide.”',
        'Only confirm after the goods are physically moved; the system trusts you',
        'One warehouse per request — this is not a transfer between warehouses',
        'A row held by an open count must wait for the count to finish',
        'A destination with no room is not offered at all, and the quantity cannot be typed above what fits. A location already holding more rows than it has places is flagged, not refused',
        '**A location with no piece ceiling entered cannot run out of pieces**, so nothing is filtered on that basis until the figures are in Warehouse Master'
      ],
      errors: [
        { msg: 'Stock row … is RESERVED and cannot be relocated', fix: 'The unit is committed to a request. Finish or cancel that fulfillment task first.' },
        { msg: 'Stock row … is not in a slot', fix: 'Only stock that already has a slot can be relocated. Put it away first.' },
        { msg: 'Stock row … has a serial number and moves whole', fix: 'Set the quantity to the whole row for a serial-numbered unit.' },
        { msg: 'Stock row … holds only N', fix: 'Reduce the quantity to what the row actually has.' },
        { msg: 'Slot … is blocked', fix: 'Choose another destination, or ask for the slot to be unblocked in Warehouse Master.' },
        { msg: 'At most 50 lines per request', fix: 'Split the move into several requests.' },
        { msg: 'Give a reason for rejecting', fix: 'The requester needs to know why. Write it in.' },
        { msg: 'A row is being counted (…). Finish the count first.', fix: 'Wait for that count to close, then relocate.' },
        { msg: 'The destination is the same slot', fix: 'Pick a different slot — there is nothing to move.' }
      ],
      next: 'The move appears in the **Audit Trail** and in the stock detail drawer’s movement section.',
      quiz: [
        { q: 'When does stock actually move in the system?', opts: ['When the request is submitted', 'When it is approved', 'When someone presses Confirm moved', 'Overnight'], a: 2, why: 'Approval only authorises the move. Stock changes on Complete, when a person confirms the goods were physically moved.' },
        { q: 'The destination slot will be over capacity. What happens?', opts: ['The request is refused', 'It is allowed, with a warning', 'Only a manager can submit it', 'The slot is blocked automatically'], a: 1, why: 'Over capacity is a warning only. A blocked or inactive slot, by contrast, is refused.' },
        { q: 'Can you approve a relocation you raised yourself?', opts: ['Yes', 'Yes, if you are a manager', 'No — another approver must decide', 'Only after 24 hours'], a: 2, why: 'Separation of duties applies with no exception: the screen tells you another approver must decide.' }
      ]
    },

    {
      id: 'containers', group: 'stock', no: 24, status: 'live', route: '/containers',
      roles: [SA, WM, WS, WF],
      title: 'Boxes — a place that moves',
      keywords: 'box boxes container carton pack unpack split merge seal retire move nested BOX code label qr',
      purpose: 'Put stock into a box, then move the box. Everything inside follows it in one go, so a pallet or a carton can travel without touching each stock row by hand.',
      detail: [
        'A box is **a place, not a document**. It has its own code (BOX-000123), it stands in a slot the way stock does, and it can sit inside another box.',
        'Moving a box rewrites the location of every stock row in it **and of every box inside it**, in one transaction. It never changes a stock status: reserved stays reserved, available stays available.',
        '“Split” means **moving whole rows into a new box**, not dividing a quantity. The new box remembers which box it was split from.'
      ],
      who: [
        'Warehouse Staff and above can create, pack, move, split, merge and retire boxes',
        'Anyone signed in can look a box up by its code',
        'Printing a box label needs the putaway right'
      ],
      prepare: [
        'Stock that is already put away — a box holds stock that has a location',
        'Stock that is not already in another box',
        'The destination slot, if you are moving the box'
      ],
      steps: [
        { t: 'Open **Boxes** from the Warehouse group', d: 'Filter by type and by status, so an open box and a sealed one are easy to tell apart.' },
        { t: 'Press **New box** and give it a name and a kind', d: 'The code is written by the system; you never type it.' },
        { t: 'Put stock in it', d: 'Open the box and use **pack what is standing here** to take the rows from the same slot, or tick the rows you want.' },
        { t: 'Move the box', d: 'Choose warehouse → rack → slot. The confirmation names how many stock rows and how many inner boxes are about to change location.' },
        { t: 'Take something out', d: 'Tick the rows and take them out. They stay where the box is standing.' },
        { t: 'Split, if part of the box goes elsewhere', d: 'Tick the rows and split them into a new box, which records where it came from.' },
        { t: 'Merge two boxes', d: 'Everything in one box moves into the other. A box cannot be merged into itself.' },
        { t: 'Seal it when it is ready to travel', d: 'A sealed box is a closed box — the status is there so the floor can tell at a glance.' },
        { t: 'Print the label and stick it on', d: 'The label carries the code big and a QR holding BOX|code. Scanning it anywhere in the system opens that box.' },
        { t: 'Retire the box when it is empty', d: 'A box holding stock or other boxes cannot be retired — the system says which to clear first.' }
      ],
      outcome: [
        'The stock inside reports the box’s location, not its old one',
        'The box’s history shows what was packed, split, merged and moved',
        'Scanning the box label finds it immediately'
      ],
      cautions: [
        '**Moving a box moves everything inside it, including boxes inside boxes.** The confirmation says how many rows — read it.',
        'A box is not a quantity split. Moving half of a row’s pieces is not what this screen does.',
        'Stock can be in one box only. Take it out of the first box before packing it into a second.',
        'Boxes cannot be nested without limit; the system refuses when they get too deep.'
      ],
      errors: [
        { msg: 'Some of this stock is already in another box — take it out first', fix: 'Open the other box, take those rows out, then pack them here.' },
        { msg: 'Take the stock out of the box first', fix: 'The box still holds stock and cannot be retired. Empty it, or move it instead.' },
        { msg: 'Take the boxes out of this one first', fix: 'There is another box inside. Move or retire the inner one first.' },
        { msg: 'A box cannot be merged into itself', fix: 'Pick a different target box.' },
        { msg: 'Containers are nested too deeply', fix: 'Flatten one level — take the inner box out and stand it in a slot.' },
        { msg: 'That would empty the box. Move the box itself, or tick “allow empty”.', fix: 'Moving the box is usually what you meant; it keeps the contents together.' }
      ],
      next: 'A box standing in a slot shows up in **Warehouse Operations** and in the stock detail, so the 3D view and the stock list agree with the floor.',
      quiz: [
        { q: 'You move a box holding 12 stock rows and one smaller box. What changes?', opts: ['Only the box record', 'The box, its 12 rows and the inner box all report the new location', 'Nothing until you confirm each row', 'The stock becomes unavailable'], a: 1, why: 'Moving a box rewrites the location of its stock and of the boxes inside it, in one transaction, and touches no status.' },
        { q: 'What does Split do here?', opts: ['Divides a quantity in half', 'Moves whole stock rows into a new box', 'Prints two labels', 'Unseals the box'], a: 1, why: 'Split moves rows, not quantities. The new box records which box it was split from.' }
      ]
    },

    {
      id: 'audit', group: 'stock', no: 25, status: 'live', route: '/audit',
      roles: [SA, WM, AU],
      title: 'Audit Trail',
      keywords: 'audit trail timeline export retention archive security entries who changed what',
      purpose: 'Answer “who changed what, when, and from what to what” for any document or unit.',
      detail: [
        'Every state change in the system writes an audit entry: the user, the action, the entity, a readable detail line and, where relevant, the before and after values.',
        'Two views: the **list**, which you filter, and the **timeline**, which follows one document end to end. Timeline search needs at least three characters of a GR, WR, FT, shipment or serial number.',
        'Old **operational** entries can be moved to an archive by an administrator, with a preview first. Nothing is removed automatically, and **security entries — logins, users, roles, settings, approvals — are never archived.**'
      ],
      who: ['System Admin, Warehouse Manager and Auditor', 'Export needs audit rights; retention archiving is administrator-only'],
      cantWho: ['Everyone else, including supervisors and warehouse staff'],
      prepare: ['The reference you are investigating, or the date range and user'],
      steps: [
        { t: 'Open **Audit Trail** from the Admin group', d: '' },
        { t: 'Filter the list', d: 'By date, user, action or entity, depending on what you know.' },
        { t: 'Switch to **Timeline** to follow one document', d: 'Type at least 3 characters of a GR, WR, FT, shipment or serial number.' },
        { t: 'Read the detail and change columns', d: 'Status changes show from → to, so you can see exactly what moved.' },
        { t: 'Export when you need evidence', d: 'The export honours your filters.' },
        { t: 'For retention, preview before archiving', d: 'The preview shows what would be archived; security entries are excluded.' }
      ],
      outcome: ['A defensible answer about any change', 'The full chain for one unit or one document in order'],
      cautions: [
        'The audit trail is evidence. Do not archive to tidy up a screen — only to manage data volume, and only with a preview',
        'Audit entries are not editable by anyone',
        'Searching with fewer than 3 characters is refused on purpose'
      ],
      errors: [
        { msg: 'Enter at least 3 characters of a GR, WR, FT, shipment or serial number', fix: 'Give the timeline search enough to work with.' },
        { msg: 'Insufficient permissions', fix: 'Only System Admin, Warehouse Manager and Auditor can open the audit trail.' }
      ],
      next: 'Move on to the outbound half: **Withdrawal Requests**.',
      quiz: [
        { q: 'Which audit entries can never be archived?', opts: ['Receiving entries', 'Security entries — logins, users, roles, settings, approvals', 'Fulfillment entries', 'All of them can be archived'], a: 1, why: 'Retention archiving covers operational entries only; security entries are always kept.' }
      ]
    }
  ]);
})();
