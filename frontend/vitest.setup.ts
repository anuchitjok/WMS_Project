import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// React Testing Library leaves mounted trees in the document between tests
// unless they are torn down, so one test's DOM can answer the next test's
// query and hide a real failure.
afterEach(() => cleanup());
