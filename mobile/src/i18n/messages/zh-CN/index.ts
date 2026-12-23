import type { Messages } from '../en';
import { common, nav, errors, auth, relative } from './common';
import { dashboard, tasks, inventory, more, settings, outbox, banner } from './shell';
import {
  receiving, putaway, picking, packing, handover, approval, doa, relocate, notifications, cycleCount,
} from './ops';
import { scan, entityType } from './scan';

export const zhCN: Messages = {
  common, nav, errors, auth, relative,
  dashboard, tasks, inventory, more, settings, outbox, banner,
  receiving, putaway, picking, packing, handover, approval, doa, relocate, notifications, cycleCount,
  scan, entityType,
};
