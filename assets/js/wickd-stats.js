// wickd's downloads and GitHub stars over time, for the product page's
// expandable "Downloads & stars" section under the hero's Download button.
//
// The data is stats.json on the wickd repo's `stats` branch, written once a day
// by wickd's .github/workflows/stats-snapshot.yml. History before the first
// snapshot is backfilled: stars by the date each was given, downloads by their
// release's publish date. If the file can't be read the section stays hidden.

export const STATS_URL = 'https://raw.githubusercontent.com/EricLamphere/wickd/stats/stats.json';
const SVG_NS = 'http://www.w3.org/2000/svg';
const CHART = { width: 320, height: 96, pad: 4 };
const DAY_MS = 24 * 60 * 60 * 1000;

/** Checks the shape of stats.json; returns { totals, series, updatedAt } or throws. */
export function parseStats(data) {
  if (!data || data.version !== 1) throw new Error('unsupported stats.json version');
  const { totals, series } = data;
  const isCount = (n) => Number.isFinite(n) && n >= 0;
  if (!totals || !isCount(totals.downloads) || !isCount(totals.stars)) throw new Error('bad totals');
  if (!Array.isArray(series) || series.length === 0) throw new Error('empty series');
  const rows = series.map((r) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r?.date ?? '')) throw new Error('bad date in series');
    return { date: r.date, downloads: Number(r.downloads) || 0, stars: Number(r.stars) || 0 };
  });
  return { totals: { downloads: totals.downloads, stars: totals.stars }, series: rows, updatedAt: data.updated_at ?? null };
}

/** The rows from the last zero before the first non-zero value on, so a line starts at 0. */
export function trimLeadingZeros(series, key) {
  const first = series.findIndex((r) => r[key] > 0);
  if (first === -1) return series.slice(-1);
  return series.slice(Math.max(0, first - 1));
}

const toMs = (date) => Date.parse(`${date}T00:00:00Z`);

/**
 * SVG path data for a cumulative series: a step line (totals only change on
 * the day they're recorded) and the same shape closed to the baseline as an area.
 * The line runs on to `today` so a quiet stretch shows as flat.
 */
export function buildPaths(series, key, today, { width, height, pad } = CHART) {
  const end = Math.max(toMs(today), toMs(series[series.length - 1].date));
  const start = Math.min(toMs(series[0].date), end - DAY_MS);
  const max = Math.max(1, ...series.map((r) => r[key]));
  const x = (ms) => pad + ((ms - start) / (end - start)) * (width - 2 * pad);
  const y = (v) => height - pad - (v / max) * (height - 2 * pad);
  const f = (n) => Math.round(n * 10) / 10;

  let line = `M${f(x(toMs(series[0].date)))},${f(y(series[0][key]))}`;
  for (const r of series.slice(1)) {
    line += `H${f(x(toMs(r.date)))}V${f(y(r[key]))}`;
  }
  line += `H${f(x(end))}`;
  const area = `${line}V${f(y(0))}H${f(x(toMs(series[0].date)))}Z`;
  return { line, area, endX: f(x(end)), endY: f(y(series[series.length - 1][key])) };
}

export function formatCount(n) {
  return n.toLocaleString('en-US');
}

export function formatDate(date) {
  return new Date(toMs(date)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

function svgEl(name, attrs) {
  const el = document.createElementNS(SVG_NS, name);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
  return el;
}

function renderChart(card, stats, key, today) {
  const series = trimLeadingZeros(stats.series, key);
  const total = stats.totals[key];
  const { line, area, endX, endY } = buildPaths(series, key, today);
  const label = key === 'downloads' ? 'downloads' : 'GitHub stars';

  card.querySelector('[data-stat-total]').textContent = formatCount(total);
  card.querySelector('[data-stat-from]').textContent = formatDate(series[0].date);
  card.querySelector('[data-stat-to]').textContent = 'today';

  const svg = card.querySelector('svg');
  svg.setAttribute('viewBox', `0 0 ${CHART.width} ${CHART.height}`);
  svg.setAttribute('aria-label', `${formatCount(total)} ${label} in total, since ${formatDate(series[0].date)}`);
  svg.replaceChildren(
    svgEl('path', { d: area, class: 'stat-area' }),
    svgEl('path', { d: line, class: 'stat-line' }),
    svgEl('circle', { cx: endX, cy: endY, r: 3, class: 'stat-dot' }),
  );
}

async function start() {
  const section = document.getElementById('wickd-stats');
  if (!section || !window.fetch) return;
  try {
    const res = await fetch(STATS_URL, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`stats.json ${res.status}`);
    const stats = parseStats(await res.json());
    const today = new Date().toISOString().slice(0, 10);
    renderChart(section.querySelector('[data-stat="downloads"]'), stats, 'downloads', today);
    renderChart(section.querySelector('[data-stat="stars"]'), stats, 'stars', today);
    section.hidden = false;
  } catch (err) {
    // Leave the section hidden: the page is complete without it.
    console.warn('wickd stats unavailable:', err);
  }
}

if (typeof document !== 'undefined') start();
