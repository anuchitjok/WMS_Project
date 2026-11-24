/* English — lessons 24–29 (goods out, and the start of use & return). */
(function () {
  var c = window.WMSGuide.content.en;
  var SA = 'SYSTEM_ADMIN', WM = 'WAREHOUSE_MANAGER', WS = 'WAREHOUSE_SUPERVISOR',
      WF = 'WAREHOUSE_STAFF', DA = 'DEPT_APPROVER';

  c.lessons = c.lessons.concat([
    {
      id: 'requests', group: 'outbound', no: 26, status: 'live', route: '/requests',
      roles: 'ALL',
      title: 'Withdrawal Requests',
      keywords: 'withdrawal request draft submit cancel rma case brand sku quantity available delivery collect ship stage timeline',
      purpose: 'Ask the warehouse for goods, and follow the request until the goods are in your hands.',
      detail: [
        'A withdrawal request is how anything leaves the warehouse. You build it with an RMA case number, one line per item (brand, SKU, quantity) and a delivery method — **Collect** (you pick it up yourself) or **Ship** (send via logistics).',
        'A new request is a **Draft** and does nothing at all until you press **Submit for Approval**. The screen reminds you of this.',
        'From then on, what you follow is the **stage**: Draft → Pending Approval → Approved → In Fulfillment → Issued → Closed, or Rejected / Cancelled. The stage is worked out from the request and its fulfillment task together, so it always reflects where the goods really are.'
      ],
      who: ['Any signed-in user, for their own requests', 'Only the requester can submit their request', 'Cancelling someone else’s request needs approver rights'],
      prepare: [
        'The RMA case number — it is required',
        'Brand and SKU for every item; the form shows the available quantity',
        'Whether you will collect the goods or need them shipped',
        'Anything the approver needs to know, for the remarks'
      ],
      steps: [
        { t: 'Open **Withdrawal Requests** from the Requester group', d: '' },
        { t: 'Press **New Request**', d: '' },
        { t: 'Enter the **RMA Case Number**', d: 'Required — the request cannot be created without it.' },
        { t: 'Add an item: brand first, then SKU', d: 'Choosing the brand narrows the SKU list. Pick the SKU before the quantity.' },
        { t: 'Enter the quantity', d: 'The form shows available stock and refuses more than that: “Quantity exceeds available stock.”' },
        { t: 'Press **Add Item** for each further line', d: '' },
        { t: 'Choose the delivery method', d: '**Collect** — you pick the items up yourself. **Ship** — send via logistics, and the delivery address appears underneath.' },
        { t: 'If you chose Ship, fill in where it goes', d: 'Receiver and phone, the street address, then one box for tambon / district / province / postcode — type a postal code or a place name, in Thai or English, and picking a row fills all four. Add a note for the carrier if there is one. **Nothing here is required**: an incomplete address warns you and the request still goes through, because the warehouse can finish it later.' },
        { t: 'Write remarks and press **Create Request**', d: 'It is saved as a Draft. A “Still needed: …” line lists anything missing.' },
        { t: 'Press **Submit for Approval**', d: 'This is the step people forget. A draft that is never submitted goes nowhere.' },
        { t: 'Follow the stage on the list and the timeline', d: 'Created → Submitted → Approved → Fulfillment → Issued.' },
        { t: 'Cancel while you still can', d: 'You can cancel your own request before the goods are issued — afterwards, use returns instead.' },
        { t: 'Collect or receive the goods and sign at handover', d: 'The warehouse records the receiver name.' }
      ],
      outcome: [
        'The request shows **Pending Approval** and the approvers have been notified',
        'Once approved it shows **Approved**, then **In Fulfillment** when the warehouse allocates it',
        'When it shows **Issued**, the goods have left the warehouse and you owe the system a usage answer'
      ],
      cautions: [
        'A Draft is invisible to approvers. Submit it',
        'You cannot approve your own request, whatever your role',
        'Available quantity moves: by the time your request is approved, stock may have gone to someone else. The approver sees a live stock check',
        'Once the goods are issued the request can no longer be cancelled — that would hide a real movement',
        'Resubmitting is not possible: only a Draft can be submitted'
      ],
      errors: [
        { msg: 'RMA Case Number is required', fix: 'Fill it in before creating the request.' },
        { msg: 'Please select a Brand for all items / Please select an SKU for all items', fix: 'Every line needs a brand and an SKU. Remove empty lines.' },
        { msg: 'Quantity must be at least 1', fix: 'Enter a real quantity on every line.' },
        { msg: '…: Quantity exceeds available stock (N)', fix: 'Reduce the quantity, or ask the warehouse when more will be available.' },
        { msg: 'Only the requester can submit this request', fix: 'The person who created it must submit it.' },
        { msg: 'Only a DRAFT request can be submitted (current: …)', fix: 'It has already been submitted or decided. Check the stage on the list.' },
        { msg: 'You can only cancel your own requests', fix: 'Ask an approver or manager to cancel it for you.' },
        { msg: 'Goods already issued on FT-… — the request cannot be cancelled', fix: 'Use the returns route: record Unused or Wrong item on My Issued Items and hand the goods back.' },
        { msg: 'deliveryMethod must be COLLECT or SHIP', fix: 'Choose one of the two options on the form.' }
      ],
      next: 'An approver decides it in the **Approval Workspace**.',
      quiz: [
        { q: 'You created a request but nothing happens. What is the most likely reason?', opts: ['The approver is away', 'It is still a Draft and was never submitted', 'Stock is short', 'The RMA case is wrong'], a: 1, why: 'A Draft is not visible to approvers. Pressing Submit for Approval is what sends it on.' },
        { q: 'The goods have been issued and you no longer need them. What do you do?', opts: ['Cancel the request', 'Delete the request', 'Record Unused on My Issued Items and return the goods', 'Nothing'], a: 2, why: 'Cancelling after issue is refused. The returns route records Unused or Wrong item and the warehouse receives the goods back.' }
      ]
    },

    {
      id: 'approvals', group: 'outbound', no: 27, status: 'live', route: '/approvals',
      roles: [SA, WM, WS, DA],
      title: 'Approval Workspace',
      keywords: 'approval workspace approve reject bulk stock check short reason details delivery method separation of duties',
      purpose: 'Decide withdrawal requests with the stock position in front of you, one at a time or in bulk.',
      detail: [
        'The workspace is the single queue of requests waiting for a decision. Each row shows the request, the requester, the RMA case, a live **stock check** (available, or short by n), the status and the delivery method.',
        'You can approve or reject a single request, or select several and decide them together. In a bulk decision each request is still decided on its own: anything that cannot be approved is listed afterwards and the rest still go through.',
        'Rejection always needs a reason, and the requester sees that exact text.'
      ],
      who: [
        'System Admin, Warehouse Manager and Department Approver can decide (request-approve rights)',
        'Warehouse Supervisors see the workspace'
      ],
      cantWho: ['A requester can never approve their own request', 'Warehouse staff, auditors and viewer roles cannot decide'],
      prepare: ['Your department’s rules on what may be withdrawn', 'A clear reason for anything you are going to reject'],
      steps: [
        { t: 'Open **Approval Workspace** from the Warehouse group', d: '' },
        { t: 'Read the **Stock check** column first', d: '“Stock available”, or “Short n item(s)” with the shortfall per line: need x, have y.' },
        { t: 'Open **View details** for anything unusual', d: 'Requester, department, RMA case, purpose, remarks, delivery method, created date and every item with SKU, description, brand, quantity and availability.' },
        { t: 'Press **Approve** on a request that is correct', d: 'The requester is notified.' },
        { t: 'Or press **Reject** and write the reason', d: 'For example insufficient stock, duplicate request, wrong RMA reference. The requester reads it.' },
        { t: 'For a batch, tick the rows and press **Approve selected**', d: 'Each request is approved on its own; failures are listed at the end.' },
        { t: 'For a batch rejection, press **Reject selected**', d: 'The same reason is recorded on every selected request.' },
        { t: 'Read the bulk result panel', d: 'How many approved, rejected, moved to the next step and failed, with the failures named.' }
      ],
      outcome: [
        'Approved requests show **Approved** and appear on the Fulfillment Board as awaiting allocation',
        'Rejected requests show **Rejected** with your reason',
        'With multi-step rules in force, the request stays **Pending Approval** until every step has approved'
      ],
      cautions: [
        'Approving a request that is short does not create stock — it will stall at allocation',
        'You cannot approve your own request. Rejecting your own is allowed',
        'Where stock is actually reserved depends on your server: at approval (default) or at allocation. Check System Settings → *Stock reservation and release rule* before promising anyone that stock is held',
        'A bulk rejection writes the same reason on every request — make it one that fits all of them',
        'There is a maximum number of requests per bulk decision; split a very large batch'
      ],
      errors: [
        { msg: 'Request is not in a reviewable state', fix: 'It is not Submitted or Pending Approval any more. Refresh the queue.' },
        { msg: 'Request was already decided', fix: 'Someone decided it first — or you double-clicked. Refresh; the recorded decision stands.' },
        { msg: 'A reason is required to reject requests', fix: 'Write the reason; the requester will see it.' },
        { msg: 'at most N requests per bulk decision', fix: 'Select fewer rows and repeat.' },
        { msg: 'Separation of duties: you already approved an earlier step of this item', fix: 'A different approver must decide this step.' },
        { msg: 'Insufficient permissions', fix: 'Deciding needs request-approve rights. Supervisors can see the queue without being able to decide.' }
      ],
      next: 'The warehouse allocates the approved request on the **Fulfillment Board**.',
      quiz: [
        { q: 'A request shows “Short 2 item(s)”. What does approving it achieve?', opts: ['The stock is created', 'Nothing useful — it will stall at allocation because the units are not there', 'The request is split automatically', 'The shortfall is purchased'], a: 1, why: 'The stock check is live information. Approval is a governance decision and does not conjure units; the task cannot be fully allocated without stock.' },
        { q: 'In a bulk approval, one request cannot be approved. What happens to the others?', opts: ['The whole batch fails', 'The others are still approved, and the failure is listed afterwards', 'They are left as drafts', 'They are rejected'], a: 1, why: 'Each request is approved on its own; the result panel lists anything that was not processed.' }
      ]
    },

    {
      id: 'fulfillment', group: 'outbound', no: 28, status: 'live', route: '/outbound/fulfillment',
      roles: [SA, WM, WS, WF],
      title: 'Fulfillment Board — allocate, pick, pack, ship',
      keywords: 'fulfillment board allocate fifo pick pack carton shipment dispatch goods issue exception short pick hold sla picking slip',
      purpose: 'Turn an approved request into goods that physically leave the warehouse, in the order the system enforces.',
      detail: [
        'The board is the warehouse execution screen. Lanes: **Awaiting Allocation**, **All Active**, **Pending Inventory** (allocated), **Picking**, **Packing / Label**, **Ready / Shipped** and **Exception**. Default sort is oldest request first.',
        'A task walks a fixed pipeline: **Allocated → Picking → Picked → Packing → Packed →** (create shipment) **→ Shipped → Delivered → Closed**. The **Next** button advances one step, and each step runs through the service that owns it, so nothing can be skipped.',
        'Allocation reserves units **FIFO** — oldest received first. You do not choose which units or which locations; the picking slip prints what allocation chose.',
        '**Dispatch is the goods issue.** It is the step that takes stock out, and it cannot be skipped: pressing Next on a packed task refuses with “Goods issue cannot be skipped — create the shipment and confirm dispatch (Ship)”.',
        'SLA colours: under 4 hours OK, 4–8 hours warning, over 8 hours SLA Risk.'
      ],
      who: ['Warehouse Staff, Supervisor, Manager and System Admin (fulfillment rights)'],
      cantWho: ['Requesters, approvers, auditors and viewer roles cannot run the board'],
      prepare: [
        'An approved request with stock behind it',
        'Printed picking slip if your team works on paper',
        'For shipping: carrier, tracking number and receiver name'
      ],
      steps: [
        { t: 'Open **Fulfillment Board** from the Warehouse group', d: 'Read the lane counts and the awaiting-allocation panel.' },
        { t: 'Press **+ Allocate** and choose an approved request', d: 'You search by request number, requester or department — you do not need to know the reference.' },
        { t: 'Let allocation reserve the units', d: 'FIFO, oldest first, row by row. A task is created at **Allocated**.' },
        { t: 'Print the picking slip if you need it', d: 'It carries the locations allocation chose.' },
        { t: 'Press **Next** to move the task to **Picking**', d: '' },
        { t: 'Confirm each line as you pick it', d: 'Scanning is validated against the reserved unit. A line can be picked once only.' },
        { t: 'Or use **Next** at Picking to confirm every remaining line at once', d: 'Use this only when you really have picked everything.' },
        { t: 'Press **Pack**, enter carton count, weight and notes, then **Complete Packing**', d: 'The task reaches **Packed**.' },
        { t: 'Press **Ship**', d: 'Enter carrier, tracking number and receiver — and the carrier’s own numbers if you have them: **AWB**, the brand it trades under, and the number the carrier gives the consignment. The dialog warns: confirming dispatch will trigger Goods Issue and stock will be deducted.' },
        { t: 'Print the **shipping label**', d: 'On the shipment’s detail page, the Shipping details card prints a 100 × 150 mm label: carrier and numbers, the delivery address from the request, and a QR of the shipment reference that the scanner reads straight back. Fields nobody filled in print as a dash, so the gap is visible on paper. The same card has **Edit**, so the numbers can be filled in later — until the shipment is delivered, and every change is written to the audit trail.' },
        { t: 'Press **Dispatch & Issue Stock**', d: 'This is the goods issue. The task becomes **Shipped**.' },
        { t: 'Confirm delivery when the goods arrive', d: 'Press Next at Shipped, or Mark Delivered on the shipment. Then Next again closes the task.' },
        { t: 'Use **Mark Exception** when something is wrong', d: 'Short Pick, Damaged, Hold, Cancelled or Returned, each with a reason.' }
      ],
      outcome: [
        'Stock has left the warehouse with a shipment record, carrier and tracking number',
        'The request stage shows **Issued**',
        'The task timeline shows every step with who did it',
        'The requester is asked to confirm what happens to the goods'
      ],
      cautions: [
        'There is **no manual pick location**. Units and their slots are chosen by FIFO allocation and printed on the slip — this guide does not teach a step that does not exist',
        'One live task per request. A second allocation is refused and names the existing task',
        'Only a **cancelled** task frees a request for re-allocation; a returned task already issued its goods',
        'Dispatch cannot be undone by cancelling. After issue, use the returns route',
        'Cancelling a task releases the reserved and picked stock — it is not just a status change',
        'A zero pick leaves the unit reserved until the task is dispatched or cancelled'
      ],
      errors: [
        { msg: 'Goods issue cannot be skipped — create the shipment and confirm dispatch (Ship)', fix: 'A packed task goes out through Ship. Fill in carrier, tracking and receiver, then confirm dispatch.' },
        { msg: 'Request must be APPROVED to allocate (current: …)', fix: 'Only approved requests can be allocated. Check the Approval Workspace.' },
        { msg: 'FulfillmentTask already exists for this request: FT-…', fix: 'The request already has a live task. Open that task instead of allocating again.' },
        { msg: 'Request … is at PICKING without a cancelled task — use request recovery instead of re-allocating', fix: 'Ask a supervisor to run request recovery, with a reason of at least 5 characters.' },
        { msg: 'Item already picked (double-pick prevented)', fix: 'The line is already confirmed. Refresh; if the quantity is wrong, raise a Short Pick exception.' },
        { msg: 'Task is …; picking is not allowed in this status', fix: 'Advance or correct the task status first.' },
        { msg: 'All items are already picked', fix: 'Move the task on to packing.' },
        { msg: 'Task must be PICKED before packing', fix: 'Finish picking every line first.' },
        { msg: 'Task must be PACKED to create shipment', fix: 'Complete packing first.' },
        { msg: 'Shipment already exists for this task / Shipment already dispatched', fix: 'Open the existing shipment. A dispatch cannot be repeated.' },
        { msg: 'Shipment must be dispatched before delivery confirmation', fix: 'Confirm dispatch first — delivery comes after the goods issue.' },
        { msg: 'Goods already issued — use RETURNED instead', fix: 'Hold-type exceptions only apply while the stock is still in the warehouse.' },
        { msg: 'Scanned barcode … does not match the reserved unit', fix: 'You are holding a different unit. Pick the one on the slip, or raise an exception.' },
        { msg: 'Task is …; expected …', fix: 'Someone moved the task first. Refresh the board.' }
      ],
      next: 'For a collection, record who took the goods in **Handover**. Then the requester settles the goods in **My Issued Items**.',
      quiz: [
        { q: 'Which step actually takes the stock out of the warehouse?', opts: ['Allocation', 'Picking', 'Completing packing', 'Confirming dispatch of the shipment'], a: 3, why: 'Dispatch is the goods issue. The dialog warns you that stock will be deducted, and the pipeline refuses to skip it.' },
        { q: 'How are the units and locations for a pick chosen?', opts: ['The picker chooses them on screen', 'FIFO allocation chooses them and they print on the slip', 'By the requester', 'At random'], a: 1, why: 'Allocation reserves oldest-received units FIFO. There is no manual pick-location screen in the system.' },
        { q: 'A request needs to be allocated again. When is that possible?', opts: ['Any time', 'Only if the previous task was cancelled', 'Only if it was returned', 'Never'], a: 1, why: 'Only a cancelled task frees the request. A returned task already issued its goods, so re-allocating would issue twice.' }
      ]
    },

    {
      id: 'handover', group: 'outbound', no: 29, status: 'live', route: '/handover',
      roles: [SA, WM, WS, WF],
      title: 'Handover',
      keywords: 'handover receiver confirmation issue to rma collect ship qr request reference',
      purpose: 'Record who physically took the goods, so the chain of custody is complete.',
      detail: [
        'The handover queue lists tasks that are ready to be given out — Ready to Ship and Shipped — with the receiver, the item count, the status and the delivery method (Collect or Ship) taken from the request.',
        'Confirming a handover records the receiver name and issues the goods to RMA. If the task is still Ready to Ship, the system creates and dispatches the shipment in the same action, because **goods cannot leave without a goods issue**.'
      ],
      who: ['Warehouse Staff, Supervisor, Manager and System Admin (fulfillment rights)'],
      prepare: ['The packed goods', 'The name of the person collecting them', 'The request reference or its QR code'],
      steps: [
        { t: 'Open **Handover** from the Warehouse group', d: 'The list shows what is awaiting handover.' },
        { t: 'Find the request', d: 'Check the delivery method: Collect means someone is coming for it.' },
        { t: 'Check the person in front of you against the receiver shown', d: '' },
        { t: 'Press **Confirm Handover**', d: 'The dialog says how many items are being issued to RMA and that it cannot be undone.' },
        { t: 'Type the receiver name', d: 'Required — the confirmation is refused without it.' },
        { t: 'Press **Confirm handover**', d: 'The goods are issued and the request moves to Issued to RMA.' },
        { t: 'Hand over the goods', d: '' }
      ],
      outcome: [
        '“Handover confirmed — issued to RMA”',
        'The request stage shows **Issued** and the receiver name is on the record',
        'The requester is now expected to confirm what happened to the goods'
      ],
      cautions: [
        'This cannot be undone. Confirm only with the goods and the right person in front of you',
        'A handover from Ready to Ship dispatches the shipment too — the goods issue happens at that moment',
        'The task must be Ready to Ship, Shipped or Delivered; anything earlier is refused'
      ],
      errors: [
        { msg: 'Please enter the receiver name', fix: 'Type the name of the person taking the goods.' },
        { msg: 'Task must be READY_TO_SHIP, SHIPPED, or DELIVERED for RMA handover (current: …)', fix: 'Finish picking and packing first; the board shows what the task still needs.' },
        { msg: 'Only the requester can confirm receipt', fix: 'On the request-reference page, only the requester themselves can confirm receipt.' },
        { msg: 'Items are not ready for handover yet', fix: 'The task has not reached a handover state. Check the Fulfillment Board.' }
      ],
      next: 'The requester records what happened in **My Issued Items**.',
      quiz: [
        { q: 'You confirm a handover for a task that is still Ready to Ship. What else happens?', opts: ['Nothing else', 'The shipment is created and dispatched in the same action', 'The task is cancelled', 'The request is reopened'], a: 1, why: 'Goods cannot leave without a goods issue, so the system dispatches the shipment inside the same transaction.' }
      ]
    },

    {
      id: 'issued-items', group: 'after', no: 30, status: 'live', route: '/issued-items',
      roles: 'ALL',
      title: 'My Issued Items — confirming usage',
      keywords: 'issued items usage used doa defective unused wrong item per unit consumed rtv return pending',
      purpose: 'Tell the system what actually happened to the goods you were given — the step that closes the loop.',
      detail: [
        'Once goods are issued the system is waiting for an answer. You record, for the whole request or **per unit**: **Used**, **DOA**, **Defective**, **Unused — returning** or **Wrong item — returning**.',
        'Each answer has a real consequence. Used consumes the unit. DOA or Defective sends it to the vendor-return queue and opens an RTV case automatically. Unused or Wrong item leaves the unit issued until the warehouse physically receives it back — the screen says so: returned units count as stock again only after the warehouse receives and puts them away.',
        'Each unit is recorded once. You can record some units now and the rest later; what you leave as “Not yet” stays open.'
      ],
      who: [
        'The requester, for their own request',
        'The RMA team, a supervisor or a manager can record usage on someone’s behalf'
      ],
      prepare: ['The goods, and the knowledge of what happened to each unit', 'The serial numbers if only some units were used'],
      steps: [
        { t: 'Open **My Issued Items** from the Requester group', d: 'It lists requests awaiting a usage answer.' },
        { t: 'If everything was used, press **Used**', d: 'That records every unit not yet recorded on the request.' },
        { t: 'If a unit was faulty, press **DOA**', d: 'Or Defective. An RTV case is opened for it automatically.' },
        { t: 'If goods are coming back, press **Unused**', d: 'The unit stays issued until the warehouse receives it.' },
        { t: 'For a mixed outcome, press **Per unit…**', d: 'Pick what happened to each unit; leave the rest as “Not yet”.' },
        { t: 'Press **Record n unit(s)**', d: 'The counter shows how many of the open units you selected.' },
        { t: 'Physically return anything marked Unused or Wrong item', d: 'Take it to the warehouse; it will be verified in Returns — Inbound.' },
        { t: 'Watch **Pending Returns** until the warehouse confirms', d: '' }
      ],
      outcome: [
        'Used units show **Consumed** and are gone from stock',
        'DOA and Defective units show **RTV Pending** with an RTV case',
        'Unused and Wrong-item units appear in your Pending Returns and in the warehouse returns queue',
        'The request closes once every issued unit is settled and nothing is waiting to come back'
      ],
      cautions: [
        'A unit can be recorded only once — the answer is final for that unit',
        'You cannot mix a whole-request answer and per-unit answers in the same action',
        'Recording Unused does **not** put stock back. Only inbound verification plus putaway does',
        'Requests confirmed before per-unit usage existed keep their single answer and must be returned as a whole'
      ],
      errors: [
        { msg: 'Usage can only be confirmed for issued goods (current: …)', fix: 'The goods have not been issued yet. Follow the request on the Fulfillment Board.' },
        { msg: 'You can only confirm usage for your own requests', fix: 'Ask the requester to do it, or someone with on-behalf rights.' },
        { msg: 'Usage has already been recorded for unit …', fix: 'That unit is settled. Record the remaining units only.' },
        { msg: 'Usage has already been confirmed for this request', fix: 'Everything on the request is already answered.' },
        { msg: 'Give either a usage for the whole request or per-unit usages, not both', fix: 'Choose one route: the quick buttons, or Per unit.' },
        { msg: 'Unit … was not issued on WR-…', fix: 'The unit does not belong to this request. Check the serial.' },
        { msg: 'No issued units were found for this request', fix: 'Nothing was issued against it. Check the request stage.' },
        { msg: 'This request was confirmed as a whole; return it as a whole', fix: 'An older request cannot be returned unit by unit.' }
      ],
      next: 'Track what you are sending back in **Pending Returns**; the warehouse verifies it in **Returns — Inbound**.',
      quiz: [
        { q: 'You record Unused on an issued unit. Is it back in stock?', opts: ['Yes, immediately', 'No — the warehouse must receive it and put it away first', 'Yes, after approval', 'Only if it is serial tracked'], a: 1, why: 'The unit stays issued with a pending return. Inbound verification puts it in the putaway queue, and putaway makes it Available again.' },
        { q: 'You record Defective on a unit. What does the system do?', opts: ['Nothing until an officer acts', 'Moves it to RTV Pending and opens an RTV case', 'Scraps it', 'Puts it back in stock'], a: 1, why: 'DOA and Defective route the unit to RTV Pending and open the vendor-return case automatically.' }
      ]
    },

    {
      id: 'pending-returns', group: 'after', no: 31, status: 'live', route: '/returns',
      roles: 'ALL',
      title: 'Pending Returns (requester view)',
      keywords: 'pending returns awaiting warehouse verification requester unused wrong item',
      purpose: 'See what you have promised to send back and whether the warehouse has taken it yet.',
      detail: [
        'When you record Unused or Wrong item, that unit appears here as awaiting warehouse verification. It stays until the warehouse confirms it physically has the goods.',
        'This list is your reminder: until the goods are back, they are still issued against you.'
      ],
      who: ['Every user, for their own returns'],
      prepare: ['The goods you marked as coming back'],
      steps: [
        { t: 'Open **Pending Returns** from the Requester group', d: 'Each row shows the request, items and return status.' },
        { t: 'Take the goods to the warehouse', d: 'The system cannot move them for you.' },
        { t: 'Check back until the row disappears', d: 'It clears once the warehouse verifies the return.' },
        { t: 'If a row sits for too long, ask the warehouse team', d: 'They verify returns in Returns — Inbound.' }
      ],
      outcome: ['An accurate list of what you still owe the warehouse', 'Nothing left open against your name once the goods are handed back'],
      cautions: [
        'Items stay on this list until the warehouse acts — it is not something you can clear yourself',
        'Goods marked Unused but never handed back keep the request open'
      ],
      errors: [],
      next: 'The warehouse receives the goods in **Returns — Inbound Verification**.',
      quiz: []
    }
  ]);
})();
