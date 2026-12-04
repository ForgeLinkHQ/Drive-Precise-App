/// <reference types="node" />
/**
 * The offline queue and the link router. Both decide what a customer sees when
 * the phone and the Control Centre disagree for a moment — a change made in a
 * car park with no signal, or an emailed link tapped on a phone with the app.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { CustomerAction, CustomerSnapshot, CustomerVehicle } from '../contract';
import { applyLocally, enqueue, isQueueable, routeForPath } from '../outbox';

const car = (over: Partial<CustomerVehicle> = {}): CustomerVehicle => ({
  id: 'v1',
  registration: 'VA15ECT',
  make: 'BMW',
  model: '320d',
  colour: 'Blue',
  fuel: 'Diesel',
  year: 2015,
  nickname: null,
  driverName: null,
  firstRegistered: '2015-03-01',
  motDue: '2027-03-01',
  taxDue: '2027-01-01',
  taxStatus: 'Taxed',
  insuranceDue: null,
  insurer: null,
  serviceIntervalMonths: 12,
  serviceIntervalMiles: 10000,
  lastServiceDate: '2026-02-01',
  lastServiceMileage: 80000,
  mileage: 84000,
  mileageRecordedOn: '2026-11-01',
  annualMileage: null,
  estimatedMileage: 84500,
  milesPerYear: 6000,
  milesPerYearBasis: 'mot',
  recallStatus: null,
  lookupAt: null,
  motHistory: [],
  reminders: [{ id: 'r1', title: 'Tyres', dueDate: '2027-05-01', repeatMonths: null, notes: null }],
  due: [
    { key: 'v1:mot', vehicleId: 'v1', kind: 'mot', title: 'MOT', dueDate: '2027-03-01', daysLeft: 88, status: 'ok', basis: 'DVSA', action: 'book', bookServices: ['pre-mot-check'] },
    { key: 'v1:custom:r1', vehicleId: 'v1', kind: 'custom', title: 'Tyres', dueDate: '2027-05-01', daysLeft: 149, status: 'ok', basis: 'Your reminder', action: 'renew', bookServices: [] },
  ],
  advisories: [],
  ...over,
});

const snapshot = (vehicles: CustomerVehicle[] = [car()]): CustomerSnapshot =>
  ({
    version: 1,
    today: '2026-12-03',
    account: { name: 'Gary', email: 'gary@example.com', phone: null, address: null, postcode: null, needsName: false },
    vehicles,
    bookings: [],
    quotes: [],
    reports: [],
    preferences: { pushEnabled: true, emailEnabled: true, marketingOptIn: false, reminderLeadDays: [30, 7] },
  }) as unknown as CustomerSnapshot;

describe('what may wait for a signal', () => {
  it('queues dates, reminders and preferences, never a booking, a decision or a redemption', () => {
    assert.equal(isQueueable({ action: 'vehicle.update', id: 'v1', patch: { mileage: 1 } }), true);
    assert.equal(isQueueable({ action: 'reminder.done', id: 'r1' }), true);
    assert.equal(isQueueable({ action: 'preferences.update', patch: { emailEnabled: false } }), true);
    // These need the live diary or the live balance.
    assert.equal(isQueueable({ action: 'booking.request', vehicleId: 'v1', services: [], date: '2026-12-10', slot: '08:00', address: 'x', postcode: 'GU15 1AA', idempotencyKey: 'k' }), false);
    assert.equal(isQueueable({ action: 'quote.decide', id: 'q1', decisions: {} }), false);
    assert.equal(isQueueable({ action: 'club.redeem', offerId: 'o1' }), false);
    assert.equal(isQueueable({ action: 'account.delete' }), false);
  });

  it('folds two edits to one car into one, newest value winning, so an older value is never sent last', () => {
    let queue: CustomerAction[] = [];
    queue = enqueue(queue, { action: 'vehicle.update', id: 'v1', patch: { mileage: 84000, insurer: 'Admiral' } });
    queue = enqueue(queue, { action: 'reminder.done', id: 'r1' });
    queue = enqueue(queue, { action: 'vehicle.update', id: 'v1', patch: { mileage: 85000 } });
    assert.equal(queue.length, 2);
    assert.deepEqual(queue[0], { action: 'vehicle.update', id: 'v1', patch: { mileage: 85000, insurer: 'Admiral' } });
  });

  it('keeps edits to different cars apart', () => {
    let queue: CustomerAction[] = [];
    queue = enqueue(queue, { action: 'vehicle.update', id: 'v1', patch: { mileage: 1 } });
    queue = enqueue(queue, { action: 'vehicle.update', id: 'v2', patch: { mileage: 2 } });
    assert.equal(queue.length, 2);
  });

  it('sends the same push token or quote view once', () => {
    let queue: CustomerAction[] = [];
    queue = enqueue(queue, { action: 'push.register', token: 't', platform: 'ios' });
    queue = enqueue(queue, { action: 'push.register', token: 't', platform: 'ios' });
    queue = enqueue(queue, { action: 'quote.view', id: 'q' });
    queue = enqueue(queue, { action: 'quote.view', id: 'q' });
    assert.equal(queue.length, 2);
  });
});

describe('showing a queued change before the server has it', () => {
  it('shows a new date on the car straight away', () => {
    const next = applyLocally(snapshot(), { action: 'vehicle.update', id: 'v1', patch: { insuranceDue: '2027-06-01', insurer: 'Admiral' } });
    assert.equal(next.vehicles[0].insuranceDue, '2027-06-01');
    assert.equal(next.vehicles[0].insurer, 'Admiral');
  });

  it('removes a deleted reminder and its due line', () => {
    const next = applyLocally(snapshot(), { action: 'reminder.delete', id: 'r1' });
    assert.equal(next.vehicles[0].reminders.length, 0);
    assert.deepEqual(
      next.vehicles[0].due.map((d) => d.key),
      ['v1:mot'],
    );
  });

  it('applies preferences', () => {
    const next = applyLocally(snapshot(), { action: 'preferences.update', patch: { reminderLeadDays: [14] } });
    assert.deepEqual(next.preferences.reminderLeadDays, [14]);
    assert.equal(next.preferences.emailEnabled, true);
  });

  it('queues "done it" on a reminder once, however often it is tapped offline', () => {
    // A repeating reminder rolls forward once per "done"; two queued would skip a whole cycle.
    const once = enqueue([], { action: 'reminder.done', id: 'r1' });
    assert.deepEqual(enqueue(once, { action: 'reminder.done', id: 'r1' }), once);
  });

  it('leaves the snapshot alone for anything it cannot honestly predict', () => {
    const before = snapshot();
    assert.equal(applyLocally(before, { action: 'reminder.done', id: 'r1' }), before);
  });
});

describe('links into the app', () => {
  it('maps the paths a push notification carries', () => {
    assert.equal(routeForPath('/bookings/1b2c'), '/booking/1b2c');
    assert.equal(routeForPath('/quotes/q-9'), '/quote/q-9');
    assert.equal(routeForPath('/reports/r1'), '/report/r1');
    assert.equal(routeForPath('/cars/v1'), '/vehicle/v1');
    assert.equal(routeForPath('/club'), '/(tabs)/club');
    assert.equal(routeForPath('/l/eyJhYmMiOiJkZWYifQ.c2lnbmF0dXJlLXNpZ25hdHVyZQ'), '/l/eyJhYmMiOiJkZWYifQ.c2lnbmF0dXJlLXNpZ25hdHVyZQ', 'a one-tap link opens the link screen');
  });

  it('maps an emailed website link the same way', () => {
    assert.equal(routeForPath('https://www.driveprecise.co.uk/account/quotes/q-9'), '/quote/q-9');
    assert.equal(routeForPath('/account/bookings/b1?utm_source=email'), '/booking/b1');
    assert.equal(routeForPath('/account/club?ref=GARY-7KQ2'), '/(tabs)/club');
    assert.equal(routeForPath('/account/settings'), '/(tabs)/me');
    assert.equal(routeForPath('/account'), '/(tabs)');
  });

  it('never builds a route from something that is not an id', () => {
    assert.equal(routeForPath('/bookings/..%2F..%2Fsign-in'), '/(tabs)/bookings');
    assert.equal(routeForPath('/nonsense'), '/(tabs)');
    assert.equal(routeForPath(''), '/(tabs)');
  });
});
