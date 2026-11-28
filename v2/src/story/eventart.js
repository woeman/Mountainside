// Which illustration a catastrophe loss report uses. Fire keeps its own painting. Hail and wind use
// the storm scene. Heavy rain uses the flood or landslip scene, whichever did more damage across the
// region in this event (acc.byCause, filled by strike()). Pure, so the Node tests can check it.
export function eventArtKey(ev, acc = {}) {
  if (ev.p === 'fire') return 'aftermath';
  if (ev.p === 'hail' || ev.p === 'wind') return 'storm';
  if (ev.p === 'rain') { const c = acc.byCause || {}; return (c.slip || 0) > (c.flood || 0) ? 'landslip' : 'flood'; }
  return null;
}
