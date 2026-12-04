// English is the source of truth for the key structure: the Thai and Chinese
// files are typed against it, so a missing or extra key fails `tsc`.
//
// Only display text lives here. Codes, SKUs, serials, refNumbers and the enum
// values sent to the API are never translated.

export const common = {
  app: 'WMS',
  ok: 'OK',
  cancel: 'Cancel',
  close: 'Close',
  back: 'Back',
  next: 'Next',
  done: 'Done',
  save: 'Save',
  retry: 'RETRY',
  tryAgain: 'TRY AGAIN',
  refresh: 'Refresh',
  search: 'Search',
  clear: 'Clear',
  confirm: 'Confirm',
  discard: 'Discard',
  all: 'All',
  none: '—',
  of: 'of',
  qty: 'Qty',
  quantity: 'Quantity',
  unit: 'Unit',
  product: 'Product',
  location: 'Location',
  warehouse: 'Warehouse',
  serial: 'Serial',
  batch: 'Batch',
  status: 'Status',
  reason: 'Reason',
  notes: 'Notes',
  optional: 'optional',
  required: 'required',
  loading: 'Loading…',
  saving: 'Saving…',
  sending: 'Sending…',
  working: 'Working…',
  pullToRefresh: 'Pull down to refresh',
  signOut: 'Sign out',
  signedInAs: 'Signed in as {name}',
  language: 'Language',
  selectLanguage: 'Language',
};

export const nav = {
  home: 'Home',
  tasks: 'Tasks',
  scan: 'Scan',
  inventory: 'Inventory',
  more: 'More',
};

export const errors = {
  // describeError() titles and details, keyed by what went wrong.
  unreachable: { title: 'Cannot reach the server', detail: 'Check the device network, then try again.' },
  rejected: { title: 'The server rejected this', detail: 'Some of the values sent are not valid.' },
  signedOut: { title: 'Signed out', detail: 'Sign in again to continue.' },
  forbidden: { title: 'Not permitted', detail: 'Your account may not cover this warehouse.' },
  notFound: { title: 'Not found', detail: 'It may have been moved or removed.' },
  conflict: { title: 'Someone changed this first', detail: 'Reload to see the current state.' },
  retired: { title: 'This feature is retired', detail: 'Stock now changes through other workflows.' },
  throttled: { title: 'Too many attempts', detail: 'Wait a moment and try again.' },
  server: { title: 'The server had a problem', detail: 'HTTP {status}.' },
  unknown: { title: 'Request failed ({status})', detail: '' },
  // Shared screen states.
  staleData: '{title} — showing saved data.',
  offlineTitle: 'No connection',
  offlineHint: 'This will load when the device is back on the network.',
  noAccessTitle: 'Not permitted',
  noAccessHint: 'Your account does not have access to {what}. Ask a supervisor if you need it.',
  nothingHere: 'Nothing here',
};

export const auth = {
  title: 'Sign in',
  subtitle: 'Warehouse Management System',
  username: 'Username',
  password: 'Password',
  signIn: 'SIGN IN',
  signingIn: 'SIGNING IN…',
  usernameRequired: 'Enter your username.',
  passwordRequired: 'Enter your password.',
  failed: 'Sign-in failed',
  badCredentials: 'That username and password do not match.',
  throttled: 'Too many attempts. Wait a minute and try again.',
  serverLabel: 'Server',
};

/** Relative time, built by hand: Hermes has no Intl.RelativeTimeFormat. */
export const relative = {
  now: 'just now',
  inSeconds: 'in {n}s',
  secondsAgo: '{n}s ago',
  inMinutes: 'in {n} min',
  minutesAgo: '{n} min ago',
  inHours: 'in {n} h',
  hoursAgo: '{n} h ago',
  inDays: 'in {n} d',
  daysAgo: '{n} d ago',
};
