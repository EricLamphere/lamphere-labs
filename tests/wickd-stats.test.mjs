import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPaths, formatDate, parseStats, trimLeadingZeros } from '../assets/js/wickd-stats.js';

const SAMPLE = {
  version: 1,
  updated_at: '2026-12-08T06:17:00Z',
  totals: { downloads: 11, updates: 2, stars: 3 },
  series: [
    { date: '2026-07-29', downloads: 0, updates: 0, stars: 1 },
    { date: '2026-11-04', downloads: 0, updates: 0, stars: 1 },
    { date: '2026-11-11', downloads: 3, updates: 0, stars: 1 },
    { date: '2026-11-17', downloads: 11, updates: 2, stars: 3 },
  ],
};

test('parseStats keeps totals and rows', () => {
  const stats = parseStats(SAMPLE);
  assert.deepEqual(stats.totals, { downloads: 11, stars: 3 });
  assert.equal(stats.series.length, 4);
  assert.equal(stats.updatedAt, '2026-12-08T06:17:00Z');
});

test('parseStats rejects malformed files', () => {
  assert.throws(() => parseStats(null), /version/);
  assert.throws(() => parseStats({ ...SAMPLE, version: 2 }), /version/);
  assert.throws(() => parseStats({ ...SAMPLE, totals: { downloads: -1, stars: 0 } }), /totals/);
  assert.throws(() => parseStats({ ...SAMPLE, series: [] }), /empty/);
  assert.throws(() => parseStats({ ...SAMPLE, series: [{ date: 'yesterday' }] }), /date/);
});

test('trimLeadingZeros starts at the last zero before the first count', () => {
  const rows = parseStats(SAMPLE).series;
  assert.deepEqual(trimLeadingZeros(rows, 'downloads').map((r) => r.date), ['2026-11-04', '2026-11-11', '2026-11-17']);
  assert.equal(trimLeadingZeros(rows, 'stars')[0].date, '2026-07-29');
  assert.equal(trimLeadingZeros([{ date: '2026-12-01', stars: 0 }], 'stars').length, 1);
});

test('buildPaths draws a step line from the first row to today', () => {
  const series = [
    { date: '2026-12-01', stars: 0 },
    { date: '2026-12-03', stars: 2 },
  ];
  const { line, area, endX, endY } = buildPaths(series, 'stars', '2026-12-05', { width: 104, height: 54, pad: 2 });
  // x: 2 + days/4 * 100 ; y: 52 - v/2 * 50
  assert.equal(line, 'M2,52H52V2H102');
  assert.equal(area, 'M2,52H52V2H102V52H2Z');
  assert.deepEqual([endX, endY], [102, 2]);
});

test('buildPaths handles a single row and an all-zero series', () => {
  const { line } = buildPaths([{ date: '2026-12-05', stars: 0 }], 'stars', '2026-12-05', { width: 104, height: 54, pad: 2 });
  assert.equal(line, 'M102,52H102');
});

test('formatDate is in UTC', () => {
  assert.equal(formatDate('2026-07-29'), 'Jul 29, 2026');
});
