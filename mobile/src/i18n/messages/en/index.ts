import { common, nav, errors, auth, relative } from './common';
import { dashboard, tasks, inventory, more, settings, outbox, banner } from './shell';
import {
  receiving, putaway, picking, packing, handover, approval, doa, relocate, notifications, cycleCount,
} from './ops';
import { scan, entityType } from './scan';

export const en = {
  common, nav, errors, auth, relative,
  dashboard, tasks, inventory, more, settings, outbox, banner,
  receiving, putaway, picking, packing, handover, approval, doa, relocate, notifications, cycleCount,
  scan, entityType,
};

/**
 * The shape every other language is typed against. `tsc` therefore fails on a
 * missing or extra key, which is the only reliable way to keep three languages
 * in step as screens change.
 */
export type Messages = typeof en;
