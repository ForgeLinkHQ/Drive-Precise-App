/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { addMonths, daysBetween, todayISO } from '../dates';
import { estimateAnnualMileage, estimateCurrentMileage, motReadings } from '../mileage';
import {
  computeDue,
  coveringBooking,
  formatPlateForText,
  motDue,
  nextUp,
  planNotifications,
  rank,
  serviceDue,
  taxDue,
  worstStatus,
} from '../schedule';
import type { MotTest, ReminderPrefs, Vehicle } from '../types';

const TODAY = '2026-12-03';

function car(over: Partial<Vehicle> = {}): Vehicle {
  return {
    id: 'v1',
    registration: 'AB12CDE',
    make: 'FORD',
    model: 'Focus',
    driver: 'Me',
    isFamily: false,
    service: { intervalMonths: 12, intervalMiles: 10000 },
    motHistory: [],
    custom: [],
    source: 'dvla',
    addedAt: '2026-01-01',
    ...over,
  };
}

const mot = (date: string, odometer: number): MotTest => ({ date, odometer, result: 'PASSED', advisories: [], failures: [] });

describe('dates', () => {
  it('clamps month ends', () => {
    assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
    assert.equal(addMonths('2028-01-31', 1), '2028-02-29');
    assert.equal(addMonths('2026-12-15', 2), '2027-02-15');
  });
  it('counts days across DST changes', () => {
    assert.equal(daysBetween('2027-03-27', '2027-03-29'), 2);
    assert.equal(daysBetween('2027-10-30', '2027-11-01'), 2);
  });
  it('uses the local date', () => {
    assert.equal(todayISO(new Date(2026, 11, 3, 23, 59)), '2026-12-03');
  });
});

describe('mileage', () => {
  it('estimates yearly miles from MOT readings', () => {
    const e = estimateAnnualMileage({
      motHistory: [mot('2023-12-01', 30000), mot('2024-12-01', 39000), mot('2025-12-01', 48000)],
    });
    assert.equal(e.basis, 'mot');
    assert.ok(Math.abs(e.milesPerYear - 9000) <= 100);
  });
  it('ignores a clocked-back reading', () => {
    const r = motReadings([mot('2023-01-01', 50000), mot('2024-01-01', 5000), mot('2025-01-01', 60000)]);
    assert.deepEqual(r.map((x) => x.miles), [50000, 60000]);
  });
  it('falls back to the default without readings and prefers the customer figure', () => {
    assert.equal(estimateAnnualMileage({ motHistory: [] }).basis, 'default');
    assert.equal(estimateAnnualMileage({ motHistory: [], annualMileage: 15000 }).milesPerYear, 15000);
  });
  it('projects today’s mileage from the latest reading', () => {
    const now = estimateCurrentMileage(
      { motHistory: [mot('2024-12-03', 40000), mot('2025-12-03', 50000)] },
      '2026-12-03',
    );
    assert.ok(now! > 59000 && now! < 61000);
  });
});

describe('due dates', () => {
  it('uses the DVSA MOT expiry', () => {
    const d = motDue(car({ motExpiry: '2026-12-20' }), TODAY);
    assert.equal(d.daysLeft, 17);
    assert.equal(d.status, 'soon');
    assert.equal(d.action, 'book');
  });
  it('works out a first MOT from first registration', () => {
    const d = motDue(car({ firstRegistered: '2024-03-10' }), TODAY);
    assert.equal(d.title, 'First MOT');
    assert.equal(d.dueDate, '2027-03-10');
  });
  it('treats SORN as nothing to do', () => {
    const d = taxDue(car({ taxStatus: 'SORN' }), TODAY);
    assert.equal(d.status, 'ok');
    assert.equal(d.action, 'none');
  });
  it('asks for a date when one is missing', () => {
    const d = computeDue(car(), TODAY).find((i) => i.kind === 'insurance')!;
    assert.equal(d.status, 'unknown');
    assert.equal(d.action, 'set');
  });
  it('brings a service forward when the miles run out first', () => {
    const v = car({
      service: { intervalMonths: 12, intervalMiles: 10000, lastDate: '2026-06-01', lastMileage: 40000 },
      motHistory: [mot('2024-06-01', 16000), mot('2025-06-01', 28000), mot('2026-06-01', 40000)],
    });
    const d = serviceDue(v, TODAY);
    // ~12,000 mi/yr: 10,000 miles lasts ~10 months, sooner than 12 months
    assert.ok(d.dueDate! < '2027-06-01');
    assert.match(d.basis, /miles/);
  });
  it('keeps the 12-month date for low-mileage cars', () => {
    const v = car({
      service: { intervalMonths: 12, intervalMiles: 10000, lastDate: '2026-06-01', lastMileage: 40000 },
      motHistory: [mot('2024-06-01', 36000), mot('2025-06-01', 38000), mot('2026-06-01', 40000)],
    });
    assert.equal(serviceDue(v, TODAY).dueDate, '2027-06-01');
  });
});

describe('ranking', () => {
  it('puts overdue first, then soonest', () => {
    const items = computeDue(
      car({ motExpiry: '2026-11-30', taxDue: '2026-12-10', insuranceRenewal: '2027-05-01' }),
      TODAY,
    );
    const r = rank(items);
    assert.equal(r[0].kind, 'mot');
    assert.equal(r[1].kind, 'tax');
    assert.equal(nextUp(items)!.kind, 'mot');
    assert.equal(worstStatus(items), 'overdue');
  });
});

describe('reminder plan', () => {
  const prefs: ReminderPrefs = {
    enabled: true,
    leadDays: [30, 7, 1],
    hour: 9,
    kinds: { mot: true, tax: true, insurance: true, service: true, custom: true },
  };
  it('schedules only future reminders at the chosen hour', () => {
    const plan = planNotifications(
      [car({ motExpiry: '2026-12-10' })],
      prefs,
      new Date(2026, 11, 3, 8, 0),
      TODAY,
    );
    const motPlan = plan.filter((p) => p.id.includes(':mot:'));
    // 30 days before is in the past; 7 days before is today at 09:00, still ahead of 08:00
    assert.deepEqual(motPlan.map((p) => p.id.split(':').pop()), ['7', '1']);
    const later = planNotifications([car({ motExpiry: '2026-12-10' })], prefs, new Date(2026, 11, 3, 12, 0), TODAY);
    assert.deepEqual(later.filter((p) => p.id.includes(':mot:')).map((p) => p.id.split(':').pop()), ['1']);
    assert.equal(motPlan[0].fireAt.getHours(), 9);
    assert.match(motPlan[0].url, /booking\/new/);
  });
  it('respects switched-off kinds and the iOS cap', () => {
    const many = Array.from({ length: 40 }, (_, i) =>
      car({ id: `v${i}`, motExpiry: '2027-06-01', taxDue: '2027-06-01', insuranceRenewal: '2027-06-01' }),
    );
    const plan = planNotifications(many, { ...prefs, kinds: { ...prefs.kinds, tax: false } }, new Date(2026, 11, 3), TODAY);
    assert.ok(plan.length <= 60);
    assert.ok(plan.every((p) => !p.id.includes(':tax:')));
  });
  it('skips reminders for jobs already booked in', () => {
    const v = car({ motExpiry: '2026-12-20', service: { intervalMonths: 12, intervalMiles: 10000, lastDate: '2025-12-20' } });
    const booking = {
      id: 'b1', vehicleId: 'v1', service: 'full-service' as const, date: '2026-12-15', slot: 'AM' as const,
      location: 'Home' as const, status: 'confirmed' as const, createdAt: TODAY,
    };
    const svc = computeDue(v, TODAY).find((i) => i.kind === 'service')!;
    assert.equal(coveringBooking(svc, [booking], TODAY)?.id, 'b1');
    const plan = planNotifications([v], prefs, new Date(2026, 11, 3, 8), TODAY, [booking]);
    assert.ok(plan.every((p) => !p.id.includes(':service:')));
    assert.ok(plan.some((p) => p.id.includes(':mot:')));
  });
  it('formats plates for text', () => {
    assert.equal(formatPlateForText('ab12cde'), 'AB12 CDE');
    assert.equal(formatPlateForText('A123BCD'), 'A123BCD');
  });
});
