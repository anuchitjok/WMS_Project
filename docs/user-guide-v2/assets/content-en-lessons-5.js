/* English — lessons 30–35 (returns inbound, DOA, RTV, scrap, planning, switched-off features). */
(function () {
  var c = window.WMSGuide.content.en;
  var SA = 'SYSTEM_ADMIN', WM = 'WAREHOUSE_MANAGER', WS = 'WAREHOUSE_SUPERVISOR',
      WF = 'WAREHOUSE_STAFF', RMA = 'RMA_TEAM', RTV = 'RTV_OFFICER',
      MV = 'MGMT_VIEWER', FV = 'FINANCE_VIEWER', AU = 'AUDITOR';

  c.lessons = c.lessons.concat([
    {
      id: 'returns-inbound', group: 'after', no: 32, status: 'live', route: '/warehouse/returns',
      roles: [SA, WM, WS, WF],
      title: 'Returns — Inbound Verification',
      keywords: 'returns inbound verification receive back putaway mark doa rtv unused wrong item dock',
      purpose: 'Physically take back goods a requester is returning, and decide whether they rejoin stock or go to the vendor.',
      detail: [
        'This is the warehouse side of a return. The queue lists requests with units flagged **Unused** or **Wrong item** that have not been received back yet. You can act on selected units, or on everything listed.',
        'Two outcomes. **Receive back → Putaway** means the goods arrived and passed your check: the unit goes into the putaway queue **with no slot** — back on the dock — and becomes Available only after putaway. **Mark DOA** means the goods came back defective: the unit is routed to RTV.',
        'The request closes by itself once every issued unit is settled and nothing is still waiting to come back.'
      ],
      who: ['Warehouse Staff, Supervisor, Manager and System Admin (receiving rights)'],
      cantWho: ['The requester cannot clear their own return — that is the point of the verification'],
      prepare: ['The returned goods in front of you', 'The request reference the requester quoted'],
      steps: [
        { t: 'Open **Returns — Inbound** from the Warehouse group', d: 'Rows show the request, the units, and whether each was flagged unused or wrong item.' },
        { t: 'Find the request the goods belong to', d: '' },
        { t: 'Check the goods physically', d: 'Count them, and look for damage.' },
        { t: 'Select the units you are acting on', d: 'Selecting none means all the units listed.' },
        { t: 'If the goods are good, press **Receive back → Putaway**', d: '“Received back — now waiting in the Putaway queue.”' },
        { t: 'If the goods are defective, press **Mark DOA**', d: 'The dialog warns this routes them to RTV as defective and cannot be undone.' },
        { t: 'Confirm', d: '' },
        { t: 'Put the received goods away', d: 'They are not Available until they have a slot again.' }
      ],
      outcome: [
        'Received units wait in the Putaway queue with no slot',
        'DOA units show **RTV Pending** and the vendor-return process starts',
        'The requester’s Pending Returns row clears',
        'The request closes once nothing is outstanding'
      ],
      cautions: [
        'Receiving back does **not** make stock available — putaway does. A returned unit on the dock is not pickable',
        'Mark DOA cannot be undone. Only use it for goods that really are damaged or dead on arrival',
        'A return is processed once: a second attempt answers “This return has already been processed”',
        'Only units actually awaiting return on that request can be processed'
      ],
      errors: [
        { msg: 'This return has already been processed', fix: 'Somebody received it first. Refresh the queue.' },
        { msg: 'Unit(s) not awaiting return on WR-…: …', fix: 'Those units are not flagged for return on this request. Check the serials with the requester.' },
        { msg: 'Request is …; only issued requests can be returned', fix: 'The goods were never issued, so there is nothing to take back.' },
        { msg: 'No items on this request are flagged as unused or wrong item', fix: 'The requester has not recorded a return. Ask them to do it on My Issued Items.' },
        { msg: 'This request was confirmed as a whole; return it as a whole', fix: 'An older request cannot be returned unit by unit — process the whole return.' }
      ],
      next: 'Received goods go through **Putaway**. Goods marked DOA appear in **DOA / Defective**.',
      quiz: [
        { q: 'You press “Receive back → Putaway”. What state is the unit in?', opts: ['Available in its old slot', 'In the putaway queue with no slot', 'Consumed', 'RTV Pending'], a: 1, why: 'A returned unit is back on the dock: it waits in the putaway queue with no slot and becomes Available only after putaway.' }
      ]
    },

    {
      id: 'doa', group: 'after', no: 33, status: 'live', route: '/doa',
      roles: [SA, WM, RTV, RMA],
      title: 'DOA / Defective Management',
      keywords: 'doa defective declare reason create rtv quarantine damaged rtv pending',
      purpose: 'Take a faulty unit out of circulation with a recorded reason, and start its vendor return.',
      detail: [
        'The screen lists units that are DOA, damaged, in quarantine or already pending return. Two actions: **Declare DOA** on a unit, and **Create RTV** to open the vendor-return case.',
        'A declaration always needs a reason. Once DOA reason codes exist in Lists & Codes, the system expects a managed code rather than free text, which is what makes DOA reporting comparable.',
        'A unit can be declared DOA from Available, Quarantine, Damaged, Pending Inspection or Returned Unused — in other words while it is on hand and not committed to an outbound task.'
      ],
      who: ['System Admin, Warehouse Manager, RTV Officer and RMA Team'],
      cantWho: ['Warehouse supervisors and staff do not get this menu item', 'Requesters declare a fault through usage confirmation instead, which opens the case automatically'],
      prepare: ['The unit, with its serial number', 'A clear reason, or the agreed DOA reason code', 'The vendor the unit should go back to'],
      steps: [
        { t: 'Open **DOA / Defective** from the Use & Return group', d: '' },
        { t: 'Press **Declare DOA**', d: '' },
        { t: 'Pick the stock unit', d: 'Required. Find it by serial or product.' },
        { t: 'Enter the reason', d: 'For example “Dead on arrival — no power”. Use the reason code if your site has them.' },
        { t: 'Save', d: 'The hint on the dialog is accurate: the unit stops being available, and the next step is Create RTV.' },
        { t: 'Press **Create RTV** on the row', d: 'Choose the vendor. One open case per unit.' },
        { t: 'Note the case reference', d: '“RTV case RTV-… created.”' }
      ],
      outcome: [
        'The unit shows **DOA** and is not available to anyone',
        'An RTV case exists and the unit moves to **RTV Pending**',
        'An audit entry **DOA declared** records who and why'
      ],
      cautions: [
        'A unit that is reserved, picking, packed or shipped cannot be declared DOA — settle that task first',
        'One open RTV case per unit; a second attempt names the existing case',
        'A reason is not optional. It is what the vendor conversation and the DOA rate report rest on',
        'Declaring DOA does not return the goods — the RTV case does'
      ],
      errors: [
        { msg: 'Pick a stock unit and give a reason', fix: 'Both are required before saving.' },
        { msg: 'Stock item not found', fix: 'The unit reference is wrong, or the row was closed. Search it in Inventory.' },
        { msg: 'Stock item already has an open RTV case: RTV-…', fix: 'Open the existing case instead of creating a second one.' },
        { msg: 'You do not have access to this stock item', fix: 'The unit is in a warehouse your account cannot access.' }
      ],
      next: 'Work the case through in **RTV Cases**.',
      quiz: [
        { q: 'How many open RTV cases can one unit have?', opts: ['As many as needed', 'Exactly one', 'One per vendor', 'None — RTV is per request'], a: 1, why: 'The system allows one open case per unit and refuses a second, naming the existing case.' }
      ]
    },

    {
      id: 'rtv', group: 'after', no: 34, status: 'live', route: '/rtv',
      roles: [SA, WM, RTV],
      title: 'RTV Cases — return to vendor, replacement, credit note',
      keywords: 'rtv case vendor return shipped vendor received replacement pending credit note completed rejected aging sla overdue',
      purpose: 'Get value back for a faulty unit: send it to the vendor and close the case with a replacement or a credit note.',
      detail: [
        'An RTV case moves through: **RTV Required / Pending Review → Approved → Pending Shipment → Shipped to Vendor → Vendor Received → Replacement Pending or Credit Note Pending → Completed**. It can also end as Rejected by Vendor or Cancelled, which are closed states.',
        'Two status changes have a real stock effect. **Shipped to Vendor** moves the unit from RTV Pending to RTV Shipped — it has physically left, so it is no longer on-hand stock. **Cancelled** before shipping puts the unit back to DOA.',
        'A case waiting for a replacement cannot be completed by hand: the replacement must be received. It comes in **through Goods Receiving**, so it is inspected and put away like any delivery, and it is linked to the case and the original serial. One replacement per case.',
        'Open cases older than the RTV aging SLA (a system setting, in days) are flagged overdue on the list and on the dashboard.'
      ],
      who: ['System Admin, Warehouse Manager and RTV Officer'],
      cantWho: ['The RMA team can declare DOA and create a case but does not get this screen', 'Supervisors and staff have no access'],
      prepare: ['The vendor’s RMA or return authorisation, if they require one', 'The shipping details for sending the unit back', 'The credit note reference, when that is the outcome'],
      steps: [
        { t: 'Open **RTV Cases** from the Use & Return group', d: 'Each row shows the case, reason, item, vendor and status; overdue cases are flagged.' },
        { t: 'Review the case and move it to Approved', d: 'Use the status control on the row.' },
        { t: 'Send the unit to the vendor, then press **Mark shipped**', d: 'The shipped date is stamped and the unit leaves on-hand stock.' },
        { t: 'Record **Vendor Received** when the vendor confirms', d: '' },
        { t: 'If the vendor will replace, set **Replacement Pending**', d: 'The row shows “Vendor will replace”.' },
        { t: 'When the replacement arrives, press **Receive replacement…**', d: 'Enter the new serial number — it is required. A goods receipt is created for it.' },
        { t: 'Inspect and put the replacement away from Goods Receiving', d: 'It becomes available only after inspection and putaway.' },
        { t: 'If the vendor will credit instead, press **Record credit note…**', d: 'Enter the credit note reference and complete the case.' },
        { t: 'If the vendor refuses the return, set **Rejected by Vendor**', d: 'That closes the case. Consider scrap for the unit.' }
      ],
      outcome: [
        'The faulty unit is out of stock and accounted for',
        'Either a replacement unit has been received, inspected and put away, or a credit note reference is on the case',
        'The case shows Completed and the audit trail holds every status change'
      ],
      cautions: [
        'Do not mark a case shipped before the unit physically leaves — it stops being on-hand stock at that moment',
        'A closed case (Completed, Rejected by Vendor, Cancelled) cannot be moved again',
        'A Replacement Pending case closes only by receiving the replacement',
        'One replacement per case: a second receipt is refused and nothing is received',
        'Cancelling before shipping returns the unit to DOA, not to Available'
      ],
      errors: [
        { msg: 'Receive the replacement unit to complete this case (RTV → Receive replacement)', fix: 'Use Receive replacement rather than setting the status to Completed.' },
        { msg: 'RTV case is … and closed', fix: 'Closed cases are final. Open a new case if the unit is still in the warehouse.' },
        { msg: 'RTV case is already …', fix: 'The status you chose is the one it already has.' },
        { msg: 'RTV-… already has a replacement received', fix: 'One replacement per case. Receive any further unit as a normal goods receipt.' },
        { msg: 'RTV-… is …; a replacement can be received once the vendor has received the unit', fix: 'Record Vendor Received first.' },
        { msg: 'RTV case was changed by someone else — reload and retry', fix: 'Reload, check the current status, and only repeat the step if it is still needed.' },
        { msg: 'A reason is required', fix: 'Give the reason when creating the case.' },
        { msg: 'Still needed: new serial number', fix: 'The replacement needs its serial before the receipt can be created.' }
      ],
      next: 'If the unit cannot go back and cannot be used, write it off through **Scrap Management**.',
      quiz: [
        { q: 'How does a Replacement Pending case get completed?', opts: ['By setting the status to Completed', 'By receiving the replacement unit, which comes in through Goods Receiving', 'By a manager override', 'It closes automatically after 30 days'], a: 1, why: 'The system refuses a manual completion and tells you to use RTV → Receive replacement; the replacement is received, inspected and put away like any delivery.' },
        { q: 'What happens to the unit when you mark a case Shipped to Vendor?', opts: ['It stays on hand', 'It moves to RTV Shipped and is no longer on-hand stock', 'It is consumed', 'It returns to Available'], a: 1, why: 'Shipping to the vendor is when the unit physically leaves, so the system moves it from RTV Pending to RTV Shipped.' }
      ]
    },

    {
      id: 'scrap', group: 'after', no: 35, status: 'live', route: '/scrap',
      roles: [SA, WM, RTV, WS],
      title: 'Scrap Management',
      keywords: 'scrap case pending review approved disposed rejected cancelled disposal method evidence quantity stock removed',
      purpose: 'Write off goods that cannot be used or returned, with an approval and a recorded disposal method.',
      detail: [
        'A scrap case runs **Pending Review → Approved → Disposed**, and can be Rejected or Cancelled. The path is enforced: you cannot jump from Pending Review to Disposed.',
        'The stock effect is deliberately late and is shown on screen: at Pending Review “Stock unchanged”, at Approved “Stock not yet deducted”, at Disposed “Stock removed”. **Disposal is the step that removes stock** — and it requires a disposal method (Destroy, Shred, Recycle, Donate or Other).',
        'Only stock that is on hand and uncommitted can be scrapped, the quantity must be a whole number from 1 to the row quantity, and there can be one open case per unit. Part of a bulk row leaves the row; a row with nothing left is closed.'
      ],
      who: ['System Admin, Warehouse Manager, RTV Officer and Warehouse Supervisor'],
      cantWho: ['Warehouse staff, requesters, auditors and viewer roles cannot raise or decide scrap cases'],
      prepare: [
        'The unit and the quantity to write off',
        'The reason, or the agreed scrap reason code',
        'The disposal method, and the certificate or evidence reference if you have one'
      ],
      steps: [
        { t: 'Open **Scrap Management** from the Use & Return group', d: '' },
        { t: 'Press **New Scrap Case**', d: '' },
        { t: 'Pick the stock unit and give the reason', d: 'For example physical damage or end of life. Both are required.' },
        { t: 'Enter the quantity', d: 'A whole number from 1 to the quantity on the row.' },
        { t: 'Add a description and, if known, the disposal method', d: 'The method can also be given at disposal.' },
        { t: 'Press **Create**', d: 'The case opens at Pending Review, and stock is unchanged.' },
        { t: 'A different person approves it', d: 'Maker ≠ checker — you cannot approve your own case. Stock is still not deducted.' },
        { t: 'Dispose of the goods physically', d: '' },
        { t: 'Press **Dispose…**, choose the method and add the evidence reference', d: 'The dialog warns that disposing removes the quantity from stock and cannot be undone.' },
        { t: 'Press **Dispose**', d: '“… disposed — stock removed.”' }
      ],
      outcome: [
        'The case shows **Disposed** with the method and who did it',
        'The quantity has left the stock row, or the row is closed if nothing remains',
        'The audit trail holds a **Stock scrapped** entry'
      ],
      cautions: [
        '**Only disposal removes stock.** Approving a case changes nothing in inventory',
        'You cannot approve a case you raised yourself',
        'A disposal method is compulsory at disposal — the step has to say how the goods were dealt with',
        'A unit held by an open count cannot be disposed until the count finishes',
        'Stock that is reserved, picking, packed or shipped cannot be scrapped'
      ],
      errors: [
        { msg: 'Disposal method is required to mark a scrap case as disposed', fix: 'Choose Destroy, Shred, Recycle, Donate or Other.' },
        { msg: 'Cannot transition from … to …', fix: 'Follow the path: Pending Review → Approved → Disposed.' },
        { msg: 'quantity must be a whole number between 1 and N', fix: 'Scrap no more than the row holds.' },
        { msg: 'Stock in status … cannot be scrapped', fix: 'The unit is committed to a task. Settle it first.' },
        { msg: 'Stock item already has an open scrap case: SC-…', fix: 'Use the existing case.' },
        { msg: 'Scrap case was changed by someone else — reload and retry', fix: 'Reload and check whether the step is still needed.' }
      ],
      next: 'Check the write-off in **Reports** and in the **Audit Trail**.',
      quiz: [
        { q: 'At which point does scrap actually remove stock?', opts: ['When the case is created', 'When it is approved', 'When it is disposed, with a disposal method', 'At month end'], a: 2, why: 'The screen states it: Pending Review = stock unchanged, Approved = not yet deducted, Disposed = stock removed. Disposal needs a method.' },
        { q: 'You raised a scrap case. Can you approve it?', opts: ['Yes', 'Yes, if you are a manager', 'No — someone else must approve it', 'Only for quantity 1'], a: 2, why: 'Separation of duties applies to scrap approval as it does to requests and relocations.' }
      ]
    },

    {
      id: 'planning', group: 'planning', no: 36, status: 'live', route: '/planning',
      roles: [SA, WM, WS, MV, FV, AU],
      title: 'Project Planning',
      keywords: 'project planning templates scenarios calculation run compare submit approve reject reopen archive cost customer summary',
      purpose: 'Plan warehouse work and cost for a project, compare options, and get the plan approved — without touching stock.',
      detail: [
        'Project Planning is a planning tool only: it never changes stock and never creates purchasing documents. It works with **company templates** (the agreed basis for a calculation), **projects**, **scenarios** inside a project, and **calculation runs** you can compare and verify.',
        'A template is a draft until it is **confirmed**; a confirmed template can start projects and can later be **retired**. Only a draft can be deleted, and only its author or an approver can delete it.',
        'A project is submitted, then approved or rejected with a reason, and can be reopened or archived.',
        'Cost figures (unit costs, labour rates, estimates) are a separate right — finance and management roles can read them.'
      ],
      who: [
        'System Admin, Warehouse Manager and Warehouse Supervisor can create and change plans',
        'System Admin and Warehouse Manager approve or reject',
        'Management Viewer, Finance Viewer and Auditor can read, including cost where their rights allow'
      ],
      prepare: ['A confirmed company template to work from', 'The warehouse the project applies to', 'The products and volumes involved'],
      steps: [
        { t: 'Open **Project Planning** from the Overview group', d: '' },
        { t: 'Check the company templates', d: 'Only a confirmed template can start a project.' },
        { t: 'Create the project', d: 'An operational project needs a warehouse — choose it.' },
        { t: 'Add scenarios', d: 'The baseline scenario cannot be deleted; add alternatives next to it.' },
        { t: 'Run the calculation for a scenario', d: 'Each run is kept, so you can compare runs later.' },
        { t: 'Compare runs and read the customer summary', d: 'Use **verify** to recalculate a run from its stored inputs and see any difference.' },
        { t: 'Submit the project', d: 'It then waits for an approver.' },
        { t: 'Approve or reject it', d: 'Rejection needs a reason.' },
        { t: 'Reopen or archive when the work is over', d: 'An archived project is read-only.' }
      ],
      outcome: ['An approved plan with the runs and assumptions behind it', 'A comparison you can show, and a verifiable calculation'],
      cautions: [
        'Nothing here reserves stock, moves stock or raises a purchase — it is planning only',
        'Only a confirmed template can start a project; replacing a template retires the old one',
        'An archived project cannot be changed',
        'All-warehouse figures need a planner without warehouse restrictions',
        'Cost fields need the cost right — ask your administrator rather than assuming the screen is broken'
      ],
      errors: [
        { msg: 'Only a confirmed template can start a project', fix: 'Confirm the template first, or pick one that is already confirmed.' },
        { msg: 'Choose the warehouse for this project / An operational project needs a warehouse', fix: 'Select the warehouse before saving.' },
        { msg: 'Template is …, not a draft', fix: 'Only a draft can be edited. Create a new version instead.' },
        { msg: 'Only a draft can be deleted — retire a confirmed template instead', fix: 'Use Retire on a confirmed template.' },
        { msg: 'Only its author or an approver can delete this draft', fix: 'Ask the author or an approver.' },
        { msg: 'The baseline scenario cannot be deleted', fix: 'Edit it, or delete one of the alternative scenarios.' },
        { msg: 'Give a reason for rejecting the plan', fix: 'Write the reason — the planner needs it.' },
        { msg: 'The project is archived', fix: 'Reopen it first if changes are genuinely needed.' },
        { msg: 'The template was changed by someone else — reload and try again', fix: 'Reload and reapply only what is still needed.' }
      ],
      next: 'Finish with **Switched-off and retired features**, so you know what is deliberately not available.',
      quiz: [
        { q: 'Does Project Planning change stock or raise purchase orders?', opts: ['Yes, it reserves stock', 'Yes, it creates purchase orders', 'No — it is planning only', 'Only when approved'], a: 2, why: 'Planning never touches stock or purchasing. It produces plans, scenarios and calculation runs.' }
      ]
    },

    {
      id: 'switched-off', group: 'other', no: 37, status: 'hidden', route: '—',
      roles: 'ALL',
      title: 'Switched-off and retired features',
      keywords: 'retired 410 gone cycle count stock adjustment stock transfer scanner warranty mrp material planning floor plan 2d hidden modules demo 3d',
      notice: { type: 'danger', text: 'Read this lesson before you plan work around a feature. Some screens exist but will **never** save, and some modules are **not in the menu at all** on a default installation.' },
      purpose: 'Know exactly which features are switched off, which are retired, and what to use instead — so nobody wastes a shift on a screen that cannot save.',
      detail: [
        '**Retired features** still open so you can read history, but every save answers an error: *“… is retired. Stock now changes only through receiving, requests and returns — view balances and history in Reports.”* The retired list is: **Cycle Count**, **Stock Adjustment**, **Stock Transfer**, the **Barcode Scanner** page, **direct stock editing in Inventory**, the **Inventory and Serial Numbers imports**, and the Transfer / Count / Adjust scan workflows.',
        'This is a design decision, not a fault. Stock has to have a document behind it, so it changes only through receiving, requests, fulfillment, returns, RTV and scrap.',
        '**Switched-off modules** are hidden from the menu by a system setting, and their pages show “… is not enabled”. On a default installation that is **Warranty**, **Material Planning (MRP)** and the **2D floor-plan editor**. Their code and data are kept, and a system administrator can switch them on in System Settings → Modules.',
        '**Interactive 3D** (reached from Warehouse Operations) is a demonstration built on sample data. The real 3D view is the **3D view** tab on Warehouse Operations, which is built from your actual stock placement.'
      ],
      who: ['Everyone should read this lesson', 'Only a System Admin can switch a hidden module on'],
      prepare: ['Nothing'],
      steps: [
        { t: 'Learn the retired list', d: 'Cycle Count, Stock Adjustment, Stock Transfer, Scanner page, direct stock editing, Inventory and Serials import.' },
        { t: 'Learn what replaces each one', d: 'Slot move → **Location Relocation**. Balances and history → **Reports → Balance**. Opening stock → a **goods receipt**. Scanning → scan inside receiving, putaway, picking, shipping or RTV.' },
        { t: 'Recognise the retirement message', d: 'If a save answers “… is retired”, stop: that is final unless your administrator re-opens it as a deployment rollback.' },
        { t: 'Check which optional modules your site has on', d: 'If Warranty or Material Planning is missing from your menu, it is switched off, not broken.' },
        { t: 'Ask an administrator if the business needs one switched on', d: 'System Settings → Modules. Nothing is lost while it is off.' },
        { t: 'Never quote **Interactive 3D** as your warehouse', d: 'It is sample data. Use the 3D view tab for real occupancy.' }
      ],
      outcome: [
        'You know which screens can save and which cannot',
        'You use the replacement route rather than fighting a retired screen',
        'Nobody promises a customer a feature that is switched off'
      ],
      cautions: [
        'A retired screen still opens and still shows data — that is history, not a working feature',
        'Cycle count frequency can still be set in System Settings, but counts are never created automatically and the count writes are retired',
        'Switching a module on changes what everyone sees — agree it with the business first',
        'Never treat demo data as real'
      ],
      errors: [
        { msg: 'Cycle Count is retired. Stock now changes only through receiving, requests and returns — view balances and history in Reports.', fix: 'Use Reports → Balance for balances. There is no replacement counting workflow in the current system.' },
        { msg: 'Stock Transfer is retired. …', fix: 'For a slot move inside one warehouse use Location Relocation.' },
        { msg: 'Stock Adjustment is retired. …', fix: 'Correct a wrong receipt by reversing it; write stock off through Scrap.' },
        { msg: 'Direct stock editing (Inventory) is retired. …', fix: 'Use the document that owns the change: receipt reversal, relocation, scrap.' },
        { msg: 'Stock import (Inventory / Serials) is retired. …', fix: 'Create a goods receipt instead, so the stock has a document behind it.' },
        { msg: '… is retired — scan within receiving, putaway, picking, shipping or RTV instead', fix: 'Scan from inside the workflow screen rather than the standalone scanner.' },
        { msg: '… is not enabled. This module is switched off for now. Its data is kept and nothing has been deleted.', fix: 'Ask a system administrator to switch it on in System Settings → Modules, if the business needs it.' }
      ],
      next: 'You have reached the end of the lessons. Review the **Coverage & limits** screen for the full feature list, and keep **FAQ & troubleshooting** open while you work.',
      quiz: [
        { q: 'Stock Transfer will not save. What should you use for a slot move?', opts: ['Inventory → edit', 'Location Relocation', 'Stock Adjustment', 'Cycle Count'], a: 1, why: 'Transfer is retired. Moving stock between slots of one warehouse is done with a Location Relocation request.' },
        { q: 'Warranty is missing from your menu. What is the most likely reason?', opts: ['It was deleted', 'The module is switched off by a system setting', 'You need to clear your browser cache', 'It only works on mobile'], a: 1, why: 'Warranty, MRP and the 2D floor-plan editor are hidden by default. The data is kept and an administrator can switch them on.' },
        { q: 'What is the status of the Interactive 3D page?', opts: ['Live view of your warehouse', 'A demo on sample data', 'Retired', 'Admin only'], a: 1, why: 'The page itself says it is a demo with sample data. Real occupancy is the 3D view tab on Warehouse Operations.' }
      ]
    }
  ]);
})();
