// Asset manifest. Every illustrated asset the game uses is listed here with its role, so new
// artwork (character portraits, building renders, catastrophe illustrations, scenery) can be
// added later by dropping a file in assets/ and adding one entry. Files are embedded at build
// time, so the game stays a single standalone HTML file.
import dawn from '../assets/art/01_alpine_dawn.webp';
import boardroom from '../assets/art/02_boardroom_twilight.webp';
import dusk from '../assets/art/03_alpine_dusk.webp';
import aftermath from '../assets/art/04_bushfire_aftermath.webp';
export const ART = {
  dawn: { src: dawn, w: 1672, h: 941, focus: '62% 45%', role: 'Main menu, opening of Act I, dawn lighting reference', fallback: 'linear-gradient(160deg,#c9a26a,#52768a 55%,#182b27)' },
  boardroom: { src: boardroom, w: 1672, h: 941, focus: '55% 40%', role: 'Headquarters, board meetings, annual reviews, act briefings', fallback: 'linear-gradient(160deg,#3a2a24,#1c1d24 60%,#0f1114)' },
  dusk: { src: dusk, w: 1672, h: 941, focus: '60% 45%', role: 'Milestones, act completion, 2050 epilogue', fallback: 'linear-gradient(160deg,#d0765a,#5b4a6a 55%,#182b27)' },
  aftermath: { src: aftermath, w: 1672, h: 941, focus: '58% 42%', role: 'Bushfire reports and the Act III briefing only', fallback: 'linear-gradient(160deg,#c46a2c,#5a3a2a 55%,#1e1a18)' },
};
// Slots for artwork that does not exist yet. The game uses procedural or 3D-rendered stand-ins
// until a file is supplied. See docs/ASSET_MANIFEST.md for sizes and briefs.
export const PLANNED = [
  { key: 'portrait.<character>.<mood>', size: '512×614 WebP', use: 'Dialogue, advisers, board meetings (currently procedural painted portraits)' },
  { key: 'building.<type>.<variant>', size: '800×560 WebP', use: 'Property catalogue cards (currently live 3D renders of the in-game models)' },
  { key: 'event.flood | event.storm | event.landslip', size: '1672×941 WebP', use: 'Catastrophe reports for non-fire events (currently a styled report without an illustration)' },
  { key: 'scene.winter | scene.spring', size: '1672×941 WebP', use: 'Seasonal act briefings' },
];
export const artBg = (key, grad = 'linear-gradient(90deg,rgba(14,18,17,.88),rgba(14,18,17,.35) 55%,rgba(14,18,17,0))') => { const a = ART[key]; return a ? `background:${grad},url('${a.src}') ${a.focus}/cover no-repeat,${a.fallback}` : ''; };
