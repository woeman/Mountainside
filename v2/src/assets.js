// Asset manifest. Every illustrated asset the game uses is listed here with its role, so new
// artwork (character portraits, building renders, catastrophe illustrations, scenery) can be
// added later by dropping a file in assets/ and adding one entry. Files are embedded at build
// time, so the game stays a single standalone HTML file.
import dawn from '../assets/art/01_alpine_dawn.webp';
import boardroom from '../assets/art/02_boardroom_twilight.webp';
import dusk from '../assets/art/03_alpine_dusk.webp';
import aftermath from '../assets/art/04_bushfire_aftermath.webp';
import flood from '../assets/art/event/flood.webp';
import storm from '../assets/art/event/storm.webp';
import landslip from '../assets/art/event/landslip.webp';
import p_harry from '../assets/art/portraits/harry.webp';
import f_harry from '../assets/art/portraits/harry_face.webp';
import p_ollie from '../assets/art/portraits/ollie.webp';
import f_ollie from '../assets/art/portraits/ollie_face.webp';
import p_rhys from '../assets/art/portraits/rhys.webp';
import f_rhys from '../assets/art/portraits/rhys_face.webp';
import p_liam from '../assets/art/portraits/liam.webp';
import f_liam from '../assets/art/portraits/liam_face.webp';
import p_chris from '../assets/art/portraits/chris.webp';
import f_chris from '../assets/art/portraits/chris_face.webp';
import p_jon from '../assets/art/portraits/jon.webp';
import f_jon from '../assets/art/portraits/jon_face.webp';
import p_roxanne from '../assets/art/portraits/roxanne.webp';
import f_roxanne from '../assets/art/portraits/roxanne_face.webp';
import p_leila from '../assets/art/portraits/leila.webp';
import f_leila from '../assets/art/portraits/leila_face.webp';
import p_ralph from '../assets/art/portraits/ralph.webp';
import f_ralph from '../assets/art/portraits/ralph_face.webp';
import p_tim from '../assets/art/portraits/tim.webp';
import f_tim from '../assets/art/portraits/tim_face.webp';
import p_alex from '../assets/art/portraits/alex.webp';
import f_alex from '../assets/art/portraits/alex_face.webp';
import p_kristine from '../assets/art/portraits/kristine.webp';
import f_kristine from '../assets/art/portraits/kristine_face.webp';
// Painted portraits (art pack, 28 Nov 2026), used for every mood; the mood shows as a tinted ring (ui/kit.js face()).
export const ART = {
  dawn: { src: dawn, w: 1672, h: 941, focus: '62% 45%', role: 'Main menu, opening of Act I, dawn lighting reference', fallback: 'linear-gradient(160deg,#c9a26a,#52768a 55%,#182b27)' },
  boardroom: { src: boardroom, w: 1672, h: 941, focus: '55% 40%', role: 'Headquarters, board meetings, annual reviews, act briefings', fallback: 'linear-gradient(160deg,#3a2a24,#1c1d24 60%,#0f1114)' },
  dusk: { src: dusk, w: 1672, h: 941, focus: '60% 45%', role: 'Milestones, act completion, 2050 epilogue', fallback: 'linear-gradient(160deg,#d0765a,#5b4a6a 55%,#182b27)' },
  aftermath: { src: aftermath, w: 1672, h: 941, focus: '58% 42%', role: 'Bushfire reports and the Act III briefing only', fallback: 'linear-gradient(160deg,#c46a2c,#5a3a2a 55%,#1e1a18)' },
  // event illustrations: each only for its own kind of loss report, always captioned as an illustration
  flood: { src: flood, w: 1672, h: 941, focus: '40% 55%', role: 'Loss reports for heavy-rain events where flood did most of the damage', caption: 'A difficult morning along the lake road.', fallback: 'linear-gradient(160deg,#5b6f78,#2c3b42 55%,#141a1d)' },
  landslip: { src: landslip, w: 1672, h: 941, focus: '62% 50%', role: 'Loss reports for heavy-rain events where landslip did most of the damage', caption: 'The hill has left its mark on the road.', fallback: 'linear-gradient(160deg,#7a6650,#3a3a34 55%,#161816)' },
  storm: { src: storm, w: 1672, h: 941, focus: '55% 45%', role: 'Loss reports for hailstorms and severe wind', caption: 'The ranges disappear behind the weather.', fallback: 'linear-gradient(160deg,#4a5560,#262c33 55%,#111417)' },
};
export { eventArtKey } from './story/eventart.js';
export const PORTRAITS = { harry: { card: p_harry, face: f_harry }, ollie: { card: p_ollie, face: f_ollie }, rhys: { card: p_rhys, face: f_rhys }, liam: { card: p_liam, face: f_liam }, chris: { card: p_chris, face: f_chris }, jon: { card: p_jon, face: f_jon }, roxanne: { card: p_roxanne, face: f_roxanne }, leila: { card: p_leila, face: f_leila }, ralph: { card: p_ralph, face: f_ralph }, tim: { card: p_tim, face: f_tim }, alex: { card: p_alex, face: f_alex }, kristine: { card: p_kristine, face: f_kristine } };
// Slots for artwork that does not exist yet. The game uses procedural or 3D-rendered stand-ins
// until a file is supplied. See docs/ASSET_MANIFEST.md for sizes and briefs.
export const PLANNED = [
  { key: 'portrait.<character>.<mood>', size: '512×614 WebP', use: 'Optional painted mood expressions (today every mood uses the one painting with a tinted ring)' },
  { key: 'building.<type>.<variant>', size: '800×560 WebP', use: 'Property catalogue cards (currently live 3D renders of the in-game models)' },
  { key: 'scene.winter | scene.spring', size: '1672×941 WebP', use: 'Seasonal act briefings' },
];
export const artBg = (key, grad = 'linear-gradient(90deg,rgba(14,18,17,.88),rgba(14,18,17,.35) 55%,rgba(14,18,17,0))') => { const a = ART[key]; return a ? `background:${grad},url('${a.src}') ${a.focus}/cover no-repeat,${a.fallback}` : ''; };
