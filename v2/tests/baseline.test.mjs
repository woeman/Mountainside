// V2 must reproduce V1's simulation results for identical seeds and actions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fingerprint } from './fingerprint.mjs';
const base = JSON.parse(readFileSync(new URL('./baseline_v1.json', import.meta.url)));
for (const s of Object.keys(base.seeds)) test(`simulation matches the V1 baseline (seed ${s})`, () => assert.deepEqual(JSON.parse(JSON.stringify(fingerprint(+s))), base.seeds[s]));
