import { fingerprint } from '../tests/fingerprint.mjs';
import { writeFileSync } from 'node:fs';
const out = { seeds: {} }; for (const s of [11, 23, 2027]) out.seeds[s] = fingerprint(s);
writeFileSync(process.argv[2] || 'tests/baseline_v1.json', JSON.stringify(out, null, 1)); console.log('written');
