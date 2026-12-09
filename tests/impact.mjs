// Run after npm run build: node tests/impact.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { POST } = require('../.next/server/app/api/impact/route.js').routeModule.userland;
const brief = { type: 'College workshop', date: '2028-04-15', budget: 30000, guests: 100 };
const draft = {
  schedule: [
    { activity: 'Registration', start: '09:00', end: '09:30', resource: 'Lobby' },
    { activity: 'Projector setup', start: '09:10', end: '09:40', resource: 'Main hall' },
  ],
  budget: [
    { item: 'Venue', pricing: 'fixed', quantity: 1, unitCost: 13000 },
    { item: 'Refreshments', pricing: 'per-guest', quantity: 1, unitCost: 150 },
  ],
  checklist: [{ task: 'Book venue', owner: 'Organizer', dueDate: '2028-04-14' }],
};
const response = await POST(new Request('http://localhost/api/impact', {
  method: 'POST', body: JSON.stringify({ brief, draft, guests: 120 }),
}));
assert.equal(response.status, 200);
const result = await response.json();
assert.equal(result.addedGuests, 20);
assert.equal(result.addedCost, 3000);
assert.equal(result.draft.total, 31000);
assert.equal(result.draft.remaining, -1000);
assert.deepEqual(result.issues, ['Budget: ₹31000.00 exceeds ₹30000.00 by ₹1000.00.']);
console.log('Guest impact and separate-room overlap checks passed.');
