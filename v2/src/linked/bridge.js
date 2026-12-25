// The game page's side of the link with the OzBot hub. Active only when the page is opened inside the hub's frame
// with ?linked=1; otherwise nothing here runs and Mountainside is the standalone game.
//
// The two pages talk by postMessage:
//   page -> hub   { ms: 'ready' }                       the page has loaded and wants the company
//                 { ms: 'month-request', date }         the last day of the month is next: may the month close?
//                                                       (also sent on the first day, only to read the month's interest rates)
//                 { ms: 'month-done', state, report }   the books are closed; the country moves on a month
//                 { ms: 'state', state }                the company as it stands (answer to 'leaving')
//                 { ms: 'exit' }                        the player chose "Back to the map"
//   hub -> page   { oz: 'init', state, info }           the company to play (a packed linked game)
//                 { oz: 'month', economy }              yes: here is the economy for the month that is closing
//                 { oz: 'blocked', reason }             not yet: a decision is waiting on the map
//                 { oz: 'leaving' }                     the hub is about to close the frame
// The hub owns the save. This page keeps nothing in the browser for a linked game.
import { setEconomy, previewEconomy, nextDate, report, pack, loadCompany } from './adapter.js';

export const wantsLink = () => { try { return new URLSearchParams(location.search).has('linked') && window.parent && window.parent !== window; } catch (e) { return false; } };

/**
 * hooks: ctx() the engine, start(S) puts a game on the screen, game() the game being played,
 * pause() stops the clock, resume() steps one day (used after a "Next month" press was held up), toast(text, kind).
 */
export function createBridge(hooks) {
  let grant = null, asked = null, resumeOnGrant = false, live = false, peeking = false;
  const post = (msg) => { try { window.parent.postMessage(msg, '*'); } catch (e) { /* the hub went away */ } };
  addEventListener('message', (e) => {
    if (e.source !== window.parent) return;
    const d = e.data; if (!d || typeof d !== 'object' || !d.oz) return;
    try {
      if (d.oz === 'init') { const S = loadCompany(hooks.ctx(), d.state); live = true; grant = asked = null; peeking = false; hooks.start(S, d.info || {}); peek(S); }
      // an early look at the month's rates: show them, keep nothing (the month still asks again before it closes)
      else if (peeking && (d.oz === 'month' || d.oz === 'blocked')) { peeking = false; asked = null; const S = hooks.game(); if (d.oz === 'month' && S && previewEconomy(S, d.economy) && hooks.rates) hooks.rates(S); }
      else if (d.oz === 'month') { grant = d.economy; asked = null; if (resumeOnGrant) { resumeOnGrant = false; hooks.resume(); } }
      else if (d.oz === 'blocked') { asked = null; resumeOnGrant = false; hooks.pause(); hooks.toast(d.reason || 'The map is waiting on a decision. Go back to the map first.', 'warn'); }
      else if (d.oz === 'leaving') { const S = hooks.game(); if (S && live) { S.uiFlags = S.uiFlags || {}; S.uiFlags.leftNote = S.nextId; S.uiFlags.leftDay = S.day; } /* so the next visit can say what the manager did meanwhile */ post(S && live ? { ms: 'state', state: pack(S) } : { ms: 'state', state: null }); }
    } catch (err) { console.error(err); hooks.toast('Mountainside and the map fell out of step: ' + err.message, 'alarm'); }
  });
  // The hub knows this month's cash rate before the month closes here. Ask for it on the first day so both sides
  // show the same rate in the same month. If the map is waiting on a decision the answer is 'blocked', which is
  // ignored for an early look: the rate is not set yet.
  function peek(S) { if (!live || !S || !S.link || asked || (grant && grant.date === nextDate(S))) return; peeking = true; asked = nextDate(S); post({ ms: 'month-request', date: asked }); }
  return {
    get live() { return live; },
    ready() { post({ ms: 'ready' }); },
    /** May the clock step one more day? False while waiting for the hub at the end of a month. `manual`: a button press. */
    mayStep(S, manual) {
      if (!live || !S.link) return true;
      if ((S.day + 1) % 30 !== 0) return true;
      const date = nextDate(S);
      peeking = false; // an early look still on its way is now the real question
      if (grant && grant.date === date) { setEconomy(S, grant); grant = null; return true; }
      if (manual) resumeOnGrant = true;
      if (asked !== date) { asked = date; post({ ms: 'month-request', date }); }
      return false;
    },
    /** The month has just closed on this page: report to the hub. */
    monthDone(S) { if (!live || !S.link) return; const rep = report(S); post({ ms: 'month-done', state: pack(S), report: rep }); peek(S); },
    exit() { post({ ms: 'exit' }); },
  };
}
