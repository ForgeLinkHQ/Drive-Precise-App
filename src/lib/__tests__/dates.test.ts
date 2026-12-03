/// <reference types="node" />
/**
 * Calendar dates as the customer reads them. The Control Centre works out what
 * is due; these only move the date pickers and write the words, so a slip here
 * shows the wrong day next to the right reminder.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { addDays, addMonths, daysBetween, fmtDate, fmtDay, isValidISO, relDays, shortDays, todayISO } from '../dates';

describe('calendar arithmetic', () => {
  it('clamps to the end of a shorter month', () => {
    assert.equal(addMonths('2027-01-31', 1), '2027-02-28');
    assert.equal(addMonths('2028-01-31', 1), '2028-02-29');
    assert.equal(addMonths('2026-12-03', -23), '2025-01-03');
  });

  it('counts whole days across a clock change', () => {
    assert.equal(daysBetween('2027-03-27', '2027-03-29'), 2);
    assert.equal(addDays('2027-10-30', 2), '2027-11-01');
  });

  it("takes today's date from the phone's own calendar, not UTC", () => {
    assert.equal(todayISO(new Date(2026, 11, 3, 0, 30)), '2026-12-03');
  });

  it('rejects dates that do not exist', () => {
    assert.equal(isValidISO('2027-02-30'), false);
    assert.equal(isValidISO('2027-02-28'), true);
    assert.equal(isValidISO(null), false);
  });
});

describe('words', () => {
  it('writes dates the British way', () => {
    assert.equal(fmtDate('2027-03-12'), '12 Mar 2027');
    assert.equal(fmtDate(null), 'Not set');
    assert.equal(fmtDay('2026-12-03'), 'Thu 3 Dec');
    assert.equal(fmtDay('2026-12-03', true), 'Thursday 3 December');
  });

  it('says how long is left', () => {
    assert.equal(relDays(0), 'Today');
    assert.equal(relDays(1), 'Tomorrow');
    assert.equal(relDays(-4), '4 days overdue');
    assert.equal(relDays(12), 'In 12 days');
    assert.equal(relDays(120), 'In 4 months');
    assert.equal(shortDays(-4), '4d late');
    assert.equal(shortDays(null), 'Set');
  });
});
