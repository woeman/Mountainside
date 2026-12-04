// OzBot polish, the parts on the screen: the shared look (oz-ui.js), the goal banner, the radio, and the season
// and weather chip. Also the daily link between the game's calendar and events and the 3D season and weather.
// Nothing here writes to the game state.
import { OzUI } from '../oz-ui.js';
import { goalOf } from '../story/goal.js';
import { seasonAt, weatherAt, WX } from '../render/seasons.js';
import { MONTHS, monthOf, seasonOf } from '../core/util.js';
import { ASSET_BASE } from '../assetbase.js';
import { AUDIO } from '../audio.js';

const $ = s => document.querySelector(s);
const SEASON_ICON = { Summer: '☀', Autumn: '🍂', Winter: '❄', Spring: '🌼' };
// Alpine Country: the standalone game's station (the hub has its own stations, and its radio is used when it frames us)
const M = ASSET_BASE + 'audio/music/', AMB = ASSET_BASE + 'audio/ambience/';
export const STATIONS = [{ id: 'alpine', name: 'Alpine Country', blurb: 'Slow country for the high plains and the lake', tracks: [
  { title: 'Long Paddock', src: M + 'long-paddock.mp3' }, { title: 'Seasons', src: M + 'seasons.mp3' }, { title: 'First Rain', src: M + 'first-rain.mp3' },
  { title: 'Empty Country', src: M + 'empty-country.mp3' }, { title: 'Kurrajong Downs (theme)', src: M + 'title.mp3' }] }];
const AMBIENCE = { rain: AMB + 'rain-glass.mp3', storm: AMB + 'city-rain.mp3', fire: AMB + 'fire.mp3' };

export function initPolish(A) {
  OzUI.theme();
  const P = A.polish = { goal: null, wx: null, wxEvent: null, lastDay: -1, lastGoal: '', OzUI };
  // ---- the radio: one music source. The game's own generated chords stay off; its wind, birds, building-site
  // sounds and effects (audio.js) carry on under the radio.
  AUDIO.radioOwnsMusic = true;
  const radio = OzUI.radio;
  if (!OzUI.framedByHub) { radio.configure({ stations: STATIONS }); radio.setAmbienceSources?.(AMBIENCE); }
  if (/[?&]mute=1/.test(location.search)) radio.mute?.(true);
  /* framed by the hub, the weather bed plays on the hub's radio: hand it back clean when this page goes */
  if (OzUI.framedByHub) addEventListener('pagehide', () => { try { radio.ambience(null); } catch (e) { } });
  const rh = document.createElement('div'); rh.id = 'ozradio'; rh.hidden = true; document.body.appendChild(rh); P.radioMount = radio.mount(rh);
  // ---- the goal banner
  const gh = document.createElement('div'); gh.id = 'ozgoal'; gh.hidden = true; $('#app').appendChild(gh);
  P.goal = OzUI.goal(gh, { kicker: 'Your goal', title: '', why: '' });
  let collapsed = false; try { collapsed = localStorage.getItem('msv2-goal-min') === '1'; } catch (e) { }
  P.goal.el.classList.toggle('is-collapsed', collapsed);
  P.goal.el.addEventListener('click', () => { try { localStorage.setItem('msv2-goal-min', P.goal.el.classList.contains('is-collapsed') ? '1' : '0'); } catch (e) { } });
  P.goal.el.addEventListener('pointerdown', e => e.stopPropagation());

  // the banner and radio show whenever a game is on screen (not on the title screen or in a full-screen scene)
  P.visible = () => { const on = !!A.S && $('#menu').classList.contains('off') && !A.inScene; gh.hidden = !on; document.body.classList.toggle('has-ozgoal', on); rh.hidden = !$('#loading').classList.contains('off'); };
  setInterval(P.visible, 400);

  P.refreshGoal = () => { const S = A.S; if (!S) return; let g; try { g = goalOf(S); } catch (e) { return; }
    const key = JSON.stringify(g); if (key === P.lastGoal) return; P.lastGoal = key;
    P.goal.set({ kicker: g.kicker, title: g.title, why: g.why, icon: g.icon }); P.goal.update({ value: g.value, label: g.label, status: g.status }); P.goalNow = g; };

  // ---- seasons and weather: once per game day
  P.eventWeather = (kind, ms = 9000) => { P.wxEvent = { kind, until: performance.now() + ms }; P.lastDay = -1; P.daily(); };
  P.daily = () => { const S = A.S, W = A.world; if (!S || !W) return; const ev = P.wxEvent && performance.now() < P.wxEvent.until ? P.wxEvent.kind : null;
    if (S.day === P.lastDay && !ev && !P.hadEv && !!W.fireActive === !!P.hadFire) return; P.lastDay = S.day; P.hadEv = !!ev; P.hadFire = !!W.fireActive;
    W.setSeason(seasonAt(S.day, S.econ?.snowQ?.q));
    const warned = (S.events || []).find(e => e.state === 'warned');
    const wx = weatherAt(S.day, { seed: S.seed | 0, enso: S.enso === 'nino' ? 1 : S.enso === 'nina' ? -1 : 0, snowQ: S.econ?.snowQ?.q, event: W.fireActive ? 'fire' : ev, warned: warned ? warned.p : null });
    if (!P.wx || P.wx.kind !== wx.kind) { P.wx = wx; if (!W.fireActive) W.setWeather(wx.kind === 'fire' ? 'smoke' : wx.kind); try { radio.ambience(wx.amb || null, wx.level || 0); } catch (e) { } P.chip(); } };
  // for screenshots and tests: hold a kind of weather until the next game day
  P.debugWeather = kind => { const W = A.world; P.wx = { kind, amb: null, level: 0, ...WX[kind] }; W.setWeather(kind); try { radio.ambience(P.wx.amb, P.wx.level); } catch (e) { } P.chip(); };
  // the chip in the top bar: season, month, today's weather
  P.chipHTML = S => { const sea = seasonOf(S.day), wx = P.wx || { kind: 'clear', label: 'Clear', icon: '☀' };
    const m = monthOf(S.day), q = S.econ?.snowQ?.q ?? 1, ski = m >= 5 && m <= 8 ? ` · ⛷ ${q > 1.1 ? 'Bumper ski season' : q < 0.8 ? 'Thin ski season' : 'Ski season'}` : '';
    return `<div class="tb wxchip hide-sm"><span class="oz-chip" id="wxChip" data-wx="${wx.kind}" title="${sea} in the Snowy Mountains. Today: ${wx.label}. The land, the snow line and the town's trees follow the calendar.">${SEASON_ICON[sea] || ''} <b>${sea}</b> · ${MONTHS[monthOf(S.day)]}${ski} · ${wx.icon} ${wx.label}</span></div>`; };
  P.chip = () => { const c = $('#wxChip'), S = A.S; if (c && S) c.parentElement.outerHTML = P.chipHTML(S); };
  // on the title screen the land shows the season of the real calendar month (June to September: snow on the range)
  P.menuSeason = () => { const W = A.world; if (!W) return; const now = new Date(), day = now.getMonth() * 30 + Math.min(29, now.getDate() - 1); W.setSeason(seasonAt(day, 1)); W.setWeather(null); try { radio.ambience(null); } catch (e) { } P.wx = null; P.lastDay = -1; };
  return P;
}
