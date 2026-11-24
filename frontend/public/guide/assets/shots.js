/* ═══════════════════════════════════════════════════════════════════════════
   Where the pictures are, and where the numbers go on them.

   One screenshot per screen, not one per step. The numbers 1, 2, 3 … are drawn
   ON TOP of that picture at the position given here, and the number for the
   step you are on lights up while the others fade back. So a twelve-step
   lesson needs one picture, a position can be corrected without opening an
   image editor, and the same picture serves Thai, English and Chinese.

   x and y are percentages of the picture, from its top-left corner, so they
   hold at any screen size.

   file   — a file under shots/
   w, h   — the picture's own pixel size, so the frame reserves the right space
   screen — the route it was taken on
   marks  — one entry per step, in step order. `null` where that step has no
            place in this picture: it happens on the floor, on a screen of its
            own, or on a button that only appears once a row is ticked. A null
            is deliberate, not a gap waiting to be filled.

   Most of these positions were MEASURED, not eyeballed: for every step whose
   title names its control in bold, Playwright opened the screen in the state
   the picture was taken in, found that control, and turned the centre of its
   box into a percentage. The rest were placed by hand.

   Captured 24 Nov 2026 from the local stack with demo data, in Thai, at
   1440x900, by scratchpad/shotter/capture-all.js; positions by measure-all.js.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  window.WMSGuide = window.WMSGuide || { content: {} };

  window.WMSGuide.shots = {
    'getting-started': {
      file: 'getting-started.png', w: 1440, h: 900, screen: '/login',
      marks: [
        { x: 84, y: 50 },
        { x: 84, y: 73.1 },
        null,
        { x: 96.7, y: 3.8 },
        null,
        null,
        null,
        null
      ]
    },
    'dashboard': {
      file: 'dashboard.png', w: 1440, h: 900, screen: '/dashboard',
      marks: [
        null,
        { x: 58.9, y: 38.5 },
        { x: 81.7, y: 22.4 },
        { x: 75.3, y: 73.7 },
        { x: 32.4, y: 12.6 },
        { x: 85.6, y: 58.9 },
        { x: 59.1, y: 11.5 },
        null
      ]
    },
    'work-queue': {
      file: 'work-queue.png', w: 1440, h: 900, screen: '/work-queue',
      marks: [
        { x: 8.9, y: 18.8 },
        { x: 22.3, y: 19.7 },
        { x: 23, y: 32.2 },
        { x: 67.9, y: 26.1 },
        { x: 82.7, y: 26.1 },
        { x: 50.6, y: 32.2 },
        { x: 95.6, y: 11.6 }
      ]
    },
    'reports': {
      file: 'reports.png', w: 1440, h: 900, screen: '/reports',
      marks: [
        { x: 8.9, y: 22.9 },
        { x: 27.1, y: 38.9 },
        { x: 58.9, y: 51.9 },
        null,
        { x: 58.9, y: 71.5 },
        { x: 89.2, y: 53.2 }
      ]
    },
    'notifications': {
      file: 'notifications.png', w: 1440, h: 900, screen: '/notifications',
      marks: [
        { x: 81.3, y: 3.6 },
        { x: 81.3, y: 3.6 },
        { x: 81.4, y: 3.5 },
        null,
        null
      ]
    },
    'setup-checklist': {
      file: 'setup-checklist.png', w: 1440, h: 900, screen: '/setup-checklist',
      marks: [
        { x: 8.9, y: 35.5 },
        { x: 48.9, y: 35.8 },
        { x: 8.9, y: 64.5 },
        { x: 48.9, y: 52.9 },
        { x: 48.9, y: 66.6 },
        { x: 48.9, y: 76 },
        { x: 48.9, y: 85.4 },
        { x: 48.9, y: 93.8 },
        null
      ]
    },
    'company-profile': {
      file: 'company-profile.png', w: 1440, h: 900, screen: '/company-profile',
      marks: [
        { x: 8.9, y: 48.3 },
        { x: 36.8, y: 70.1 },
        { x: 69.9, y: 90.2 },
        { x: 25.1, y: 54.1 },
        null
      ]
    },
    'lists-codes': {
      file: 'lists-codes.png', w: 1440, h: 900, screen: '/system-master',
      marks: [
        { x: 8.9, y: 48.2 },
        { x: 25.2, y: 34.1 },
        { x: 94.6, y: 34.1 },
        { x: 32, y: 20.1 },
        { x: 40.9, y: 20.1 },
        null
      ]
    },
    'postal-codes': {
      file: 'postal-codes.png', w: 1440, h: 900, screen: '/postal-codes',
      marks: [
        { x: 8.9, y: 48.2 },
        { x: 58.9, y: 24.3 },
        { x: 58.9, y: 38.8 },
        null,
        null,
        null
      ]
    },
    'business-partners': {
      file: 'business-partners.png', w: 1440, h: 900, screen: '/business-partners',
      marks: [
        { x: 8.9, y: 43.8 },
        { x: 94.6, y: 26.2 },
        { x: 40.6, y: 20.1 },
        { x: 92.6, y: 31.7 },
        { x: 82.1, y: 31.7 }
      ]
    },
    'product-master': {
      file: 'product-master.png', w: 1440, h: 900, screen: '/products',
      marks: [
        { x: 8.9, y: 39.7 },
        { x: 95.6, y: 32.7 },
        null,
        null,
        null,
        null,
        null,
        null,
        { x: 62.1, y: 41.6 },
        { x: 84.3, y: 32.7 }
      ]
    },
    'warehouse-master': {
      file: 'warehouse-master.png', w: 1440, h: 900, screen: '/warehouse-master',
      marks: [
        { x: 8.9, y: 47.9 },
        { x: 89.4, y: 11.3 },
        { x: 28, y: 21.2 },
        { x: 84.2, y: 46.6 },
        { x: 53.8, y: 64.5 },
        null,
        { x: 72.3, y: 83.8 },
        { x: 34.5, y: 21.2 },
        { x: 68.5, y: 46.6 }
      ]
    },
    'warehouse-operations': {
      file: 'warehouse-operations.png', w: 1440, h: 900, screen: '/warehouse-layout',
      marks: [
        { x: 8.9, y: 48.2 },
        { x: 30.6, y: 18.8 },
        { x: 58.9, y: 26.4 },
        { x: 24.2, y: 34 },
        { x: 32, y: 34 },
        { x: 85.6, y: 45.2 },
        null,
        null
      ]
    },
    'users': {
      file: 'users.png', w: 1440, h: 900, screen: '/users',
      marks: [
        { x: 8.9, y: 48.2 },
        { x: 95.4, y: 11.6 },
        { x: 51.5, y: 20.4 },
        { x: 63.5, y: 20.4 },
        null,
        null,
        { x: 83, y: 20.4 },
        { x: 74.9, y: 20.4 },
        { x: 89, y: 11.6 }
      ]
    },
    'roles': {
      file: 'roles.png', w: 1440, h: 900, screen: '/roles',
      marks: [
        { x: 8.9, y: 48.2 },
        { x: 58.9, y: 60 },
        { x: 95.3, y: 11.6 },
        { x: 30.6, y: 50.3 },
        { x: 55.5, y: 93.7 },
        null,
        null
      ]
    },
    'system-settings': {
      file: 'system-settings.png', w: 1440, h: 900, screen: '/settings',
      marks: [
        { x: 8.9, y: 48.2 },
        { x: 30.2, y: 34.1 },
        { x: 56.9, y: 56 },
        { x: 30.2, y: 81.5 },
        { x: 56.9, y: 34.1 },
        null,
        null,
        { x: 85.6, y: 29.1 }
      ]
    },
    'approval-rules': {
      file: 'approval-rules.png', w: 1440, h: 900, screen: '/approval-rules',
      marks: [
        { x: 8.9, y: 48.2 },
        { x: 58.9, y: 34.3 },
        { x: 94.7, y: 11.6 },
        { x: 55.6, y: 28.7 },
        { x: 85, y: 28.7 },
        null
      ]
    },
    'notification-templates': {
      file: 'notification-templates.png', w: 1440, h: 900, screen: '/notification-templates',
      marks: [
        { x: 8.9, y: 48.3 },
        { x: 30.2, y: 26.9 },
        { x: 57.4, y: 26.9 },
        { x: 80.2, y: 26.9 },
        { x: 95.1, y: 32.1 },
        null
      ]
    },
    'import-export': {
      file: 'import-export.png', w: 1440, h: 900, screen: '/data-io',
      marks: [
        { x: 8.9, y: 75.8 },
        { x: 26.7, y: 28.9 },
        { x: 39.9, y: 29.3 },
        { x: 58.9, y: 42.2 },
        null,
        null,
        null,
        { x: 26.9, y: 20.1 }
      ]
    },
    'receiving': {
      file: 'receiving.png', w: 1440, h: 900, screen: '/receiving',
      marks: [
        { x: 95.3, y: 11.6 },
        { x: 95.3, y: 11.6 },
        null,
        null,
        null,
        null,
        null,
        null,
        { x: 41.9, y: 28.6 },
        { x: 58.9, y: 47.2 },
        null,
        null,
        null,
        { x: 88.2, y: 11.6 }
      ]
    },
    'putaway': {
      file: 'putaway.png', w: 1440, h: 900, screen: '/putaway',
      marks: [
        { x: 9, y: 48.2 },
        { x: 26.7, y: 26.7 },
        { x: 92.9, y: 26.7 },
        { x: 69.9, y: 20.6 },
        { x: 50, y: 51.4 },
        { x: 46.6, y: 55.6 },
        { x: 58.5, y: 69.7 },
        null,
        null
      ]
    },
    'inventory': {
      file: 'inventory.png', w: 1440, h: 900, screen: '/inventory',
      marks: [
        { x: 8.9, y: 48.2 },
        { x: 54.7, y: 10.4 },
        { x: 41.3, y: 45.1 },
        { x: 95.1, y: 10.4 },
        { x: 58.9, y: 74.7 },
        { x: 96.1, y: 95.4 },
        null
      ]
    },
    'relocation': {
      file: 'relocation.png', w: 1440, h: 900, screen: '/relocation',
      marks: [
        { x: 9, y: 48.2 },
        null,
        { x: 31.2, y: 38.7 },
        { x: 37, y: 55.9 },
        null,
        { x: 62.7, y: 50.9 },
        { x: 62.8, y: 55.4 },
        { x: 72.1, y: 79.5 },
        null,
        null,
        null,
        { x: 24, y: 26 }
      ]
    },
    'containers': {
      file: 'containers.png', w: 1440, h: 900, screen: '/containers',
      marks: [
        { x: 9, y: 48.3 },
        { x: 95.2, y: 20 },
        { x: 95.6, y: 31.7 },
        null,
        null,
        null,
        null,
        null,
        null,
        null
      ]
    },
    'audit': {
      file: 'audit.png', w: 1440, h: 900, screen: '/audit',
      marks: [
        { x: 8.9, y: 84.1 },
        { x: 58.9, y: 32.6 },
        { x: 31, y: 20.3 },
        { x: 72.1, y: 49.8 },
        null,
        null
      ]
    },
    'requests': {
      file: 'requests.png', w: 1440, h: 900, screen: '/requests',
      marks: [
        { x: 9, y: 48.2 },
        { x: 74.6, y: 91.4 },
        null,
        { x: 25.7, y: 58.6 },
        { x: 35.6, y: 67.4 },
        { x: 76.1, y: 41 },
        { x: 35, y: 32.2 },
        null,
        { x: 94, y: 12.9 },
        null,
        { x: 65, y: 26 },
        null,
        null
      ]
    },
    'approvals': {
      file: 'approvals.png', w: 1440, h: 900, screen: '/approvals',
      marks: [
        { x: 8.9, y: 48.2 },
        { x: 62.9, y: 20.6 },
        { x: 78.4, y: 27.7 },
        { x: 83.9, y: 27.9 },
        { x: 95, y: 27.9 },
        null,
        null,
        null
      ]
    },
    'fulfillment': {
      file: 'fulfillment.png', w: 1440, h: 900, screen: '/outbound/fulfillment',
      marks: [
        { x: 8.9, y: 48.3 },
        { x: 96.4, y: 10.2 },
        { x: 87.9, y: 10.2 },
        null,
        { x: 72.6, y: 40.5 },
        { x: 72.6, y: 40.5 },
        { x: 72.6, y: 40.5 },
        { x: 53.9, y: 20.3 },
        { x: 63.9, y: 20.3 },
        null,
        null,
        null,
        { x: 74, y: 20.3 }
      ]
    },
    'handover': {
      file: 'handover.png', w: 1440, h: 900, screen: '/handover',
      marks: [
        { x: 8.9, y: 48.2 },
        { x: 35, y: 3.5 },
        { x: 42, y: 20.6 },
        { x: 81.5, y: 26.2 },
        null,
        { x: 81.5, y: 26.2 },
        null
      ]
    },
    'issued-items': {
      file: 'issued-items.png', w: 1440, h: 900, screen: '/issued-items',
      marks: [
        { x: 8.9, y: 48.3 },
        { x: 86.7, y: 20.6 },
        null,
        null,
        null,
        null,
        null,
        { x: 8.9, y: 52.4 }
      ]
    },
    'pending-returns': {
      file: 'pending-returns.png', w: 1440, h: 900, screen: '/returns',
      marks: [
        { x: 8.9, y: 50.6 },
        null,
        { x: 85.5, y: 20.6 },
        null
      ]
    },
    'returns-inbound': {
      file: 'returns-inbound.png', w: 1440, h: 900, screen: '/warehouse/returns',
      marks: [
        { x: 8.9, y: 48.2 },
        null,
        null,
        { x: 82.1, y: 20.6 },
        null,
        null,
        null,
        null
      ]
    },
    'doa': {
      file: 'doa.png', w: 1440, h: 900, screen: '/doa',
      marks: [
        { x: 8.9, y: 59.1 },
        { x: 94.8, y: 11.6 },
        null,
        null,
        null,
        { x: 90.3, y: 62.8 },
        { x: 25.1, y: 20.6 }
      ]
    },
    'rtv': {
      file: 'rtv.png', w: 1440, h: 900, screen: '/rtv',
      marks: [
        { x: 8.9, y: 63.2 },
        { x: 87, y: 26.7 },
        null,
        null,
        null,
        null,
        null,
        null,
        null
      ]
    },
    'scrap': {
      file: 'scrap.png', w: 1440, h: 900, screen: '/scrap',
      marks: [
        { x: 8.9, y: 67.4 },
        { x: 93.7, y: 20.2 },
        null,
        null,
        null,
        null,
        { x: 78.8, y: 27.1 },
        null,
        { x: 90.8, y: 27.1 },
        null
      ]
    },
    'planning': {
      file: 'planning.png', w: 1440, h: 900, screen: '/planning',
      marks: [
        { x: 8.9, y: 27 },
        null,
        { x: 83, y: 16.4 },
        null,
        null,
        null,
        null,
        null,
        { x: 64.1, y: 23.9 }
      ]
    }
  };
})();
