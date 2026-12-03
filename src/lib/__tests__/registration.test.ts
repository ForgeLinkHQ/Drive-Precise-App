/// <reference types="node" />
/** A plate typed on a phone keyboard, in any case and with any spacing, is one registration. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isPlausibleReg, normaliseReg } from '../registration';

describe('registrations', () => {
  it('normalises what people type', () => {
    assert.equal(normaliseReg('va15 ect'), 'VA15ECT');
    assert.equal(normaliseReg(' PJ65-WJL '), 'PJ65WJL');
  });

  it('accepts current, prefix, suffix and dateless plates and leaves the real check to the DVLA', () => {
    for (const reg of ['YO15ZBE', 'A123BCD', 'ABC123D', '1ABC', 'AB1']) assert.equal(isPlausibleReg(reg), true, reg);
  });

  it('refuses what cannot be a plate', () => {
    for (const reg of ['', 'A', 'ABCDEFG', 'TOOLONG12']) assert.equal(isPlausibleReg(reg), false, reg);
  });
});
