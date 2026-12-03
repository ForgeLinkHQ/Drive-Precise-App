import { deepStrictEqual as assertEquals } from 'node:assert';

import { merge, toMiles } from './index.ts';

Deno.test('merges DVLA and DVSA records into the app shape', () => {
  const v = merge(
    'DP19FCS',
    { make: 'FORD', colour: 'BLUE', fuelType: 'PETROL', yearOfManufacture: 2019, taxStatus: 'Taxed', taxDueDate: '2027-01-01', motStatus: 'Valid', motExpiry: '2027-04-11' },
    {
      model: 'FOCUS',
      firstUsedDate: '2019-04-12',
      motTests: [
        { completedDate: '2025-04-10T10:00:00.000Z', testResult: 'PASSED', expiryDate: '2026-04-11', odometerValue: '42000', odometerUnit: 'MI', defects: [] },
        {
          completedDate: '2026-04-10T10:00:00.000Z',
          testResult: 'PASSED',
          expiryDate: '2027-04-11',
          odometerValue: '51800',
          odometerUnit: 'MI',
          defects: [{ type: 'ADVISORY', text: 'Nearside front tyre worn close to legal limit' }, { type: 'MAJOR', text: 'Brake pad worn' }],
        },
      ],
    },
  );
  assertEquals(v.make, 'FORD');
  assertEquals(v.model, 'FOCUS');
  assertEquals(v.colour, 'Blue');
  assertEquals(v.motExpiry, '2027-04-11');
  assertEquals(v.firstRegistered, '2019-04-12');
  assertEquals(v.motHistory[0].date, '2026-04-10');
  assertEquals(v.motHistory[0].odometer, 51800);
  assertEquals(v.motHistory[0].advisories.length, 1);
  assertEquals(v.motHistory[0].failures, ['Brake pad worn']);
});

Deno.test('converts kilometres and ignores junk readings', () => {
  assertEquals(toMiles('10000', 'KM'), 6214);
  assertEquals(toMiles('', 'MI'), undefined);
});

Deno.test('works with DVLA only (no MOT yet)', () => {
  const v = merge('AB24CDE', { make: 'KIA', yearOfFirstRegistration: 2024, monthOfFirstRegistration: 3, taxStatus: 'Taxed' }, null);
  assertEquals(v.firstRegistered, '2024-03-01');
  assertEquals(v.motHistory.length, 0);
});
