/// <reference types="node" />
/** A friend's code has to survive being typed, pasted from WhatsApp or carried in a link. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { cleanReferralCode, inviteLink, inviteMessage } from '../referral';

describe('referral codes', () => {
  it('cleans a code the way the Control Centre does', () => {
    assert.equal(cleanReferralCode(' gary-7kq2 '), 'GARY-7KQ2');
    assert.equal(cleanReferralCode('GARY 7KQ2!'), 'GARY7KQ2');
  });

  it('links to the website, where the code fills itself in', () => {
    assert.equal(inviteLink('https://www.driveprecise.co.uk/', 'gary-7kq2'), 'https://www.driveprecise.co.uk/account/club?ref=GARY-7KQ2');
  });

  it("reads naturally without a friend's name or a sender", () => {
    assert.match(inviteMessage({ code: 'A-1', websiteUrl: 'https://x.test', refereePoints: 50 }), /^I use Drive Precise/);
    assert.match(inviteMessage({ from: 'Gary', code: 'A-1', websiteUrl: 'https://x.test', refereePoints: 50 }), /^It's Gary\. I use/);
  });

  it('writes a message with the code, the reward and the link', () => {
    const msg = inviteMessage({ friend: 'Sam', from: 'Gary Grant', code: 'GARY-7KQ2', websiteUrl: 'https://www.driveprecise.co.uk', refereePoints: 100 });
    assert.match(msg, /^Hi Sam — it's Gary\. I use Drive Precise/);
    assert.match(msg, /GARY-7KQ2/);
    assert.match(msg, /100 points/);
    assert.match(msg, /https:\/\/www\.driveprecise\.co\.uk\/account\/club\?ref=GARY-7KQ2$/);
  });
});
