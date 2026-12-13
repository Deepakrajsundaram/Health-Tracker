import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractLabDocument, extractReportMetadata, normaliseDate } from '../js/parsers/lab-parser.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const inputPath = process.argv[2] || path.join(here, 'fixtures', 'apollo-panel-sample.txt');
const text = fs.readFileSync(inputPath, 'utf8');
const parsed = extractLabDocument(text);
const rows = parsed.results;
const byId = id => rows.filter(row => row.markerId === id);
const first = id => byId(id)[0];

assert.equal(normaliseDate('29/Mar/2026'), '2026-03-29');
assert.equal(normaliseDate('29-03-2026'), '2026-03-29');
assert.equal(normaliseDate('2026-03-29'), '2026-03-29');
assert.equal(normaliseDate('29 Mar 2026'), '2026-03-29');
assert.equal(normaliseDate('Mar 29, 2026'), '2026-03-29');
assert.equal(normaliseDate('29.03.2026'), '2026-03-29');
assert.equal(extractReportMetadata('Collection Date: 29 Mar 2026').reportDate, '2026-03-29');
assert.equal(extractReportMetadata('Report Date: Mar 29, 2026').reportDate, '2026-03-29');
assert.equal(parsed.metadata.collectionDate, '2026-03-29', 'collection date must be preferred');
assert.equal(parsed.metadata.reportDate, '2026-03-29', 'timeline date must use collection date');
assert.ok(first('hba1c') && Number(first('hba1c').value) === 5.5 && first('hba1c').unit === '%');
assert.ok(first('fasting-glucose') && Number(first('fasting-glucose').value) === 91);
assert.ok(first('ldl') && Number(first('ldl').value) === 128.6);
assert.ok(first('vldl-cholesterol') && Number(first('vldl-cholesterol').value) === 25.4);
assert.ok(first('vitamin-d') && Number(first('vitamin-d').value) === 28.8);
assert.ok(first('vitamin-b12') && Number(first('vitamin-b12').value) === 435);
assert.ok(first('alt') && Number(first('alt').value) === 21.7);
assert.ok(first('crp') && Number(first('crp').value) === 6.45);
assert.equal(rows.some(row => row.sourceLine.includes('above 126 mg/dL')), false, 'comment text must not be mistaken for a result');

console.log(`Parser regression passed: ${rows.length} rows, collection date ${parsed.metadata.collectionDate}.`);
console.log(`Detected markers: ${[...new Set(rows.map(row => row.markerName))].length} unique.`);
