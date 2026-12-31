import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import { busiestByMinute, lineSeries, minuteText, peopleSeries, waitBins } from '../lib/chartData';
import { HEAT_BANDS, densityText } from '../lib/heatBands';
import { formatCount } from '../lib/format';
import { kindOf } from '../sim/places';

Chart.register(BarController, BarElement, CategoryScale, Filler, LineController, LineElement, LinearScale, PointElement, Tooltip);

const darkQuery = () => window.matchMedia?.('(prefers-color-scheme: dark)');
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Chart colors from the page's CSS variables, so they follow light and dark mode. */
function readColors() {
  const style = getComputedStyle(document.documentElement);
  const get = (name) => style.getPropertyValue(name).trim();
  return {
    series: [get('--viz-1'), get('--viz-2'), get('--viz-3')],
    fill: get('--viz-fill'),
    grid: get('--viz-grid'),
    axis: get('--viz-axis'),
    ink: get('--viz-ink'),
    ink2: get('--viz-ink-2'),
    surface: get('--viz-surface'),
  };
}

function useColors() {
  const [colors, setColors] = useState(readColors);
  useEffect(() => {
    const query = darkQuery();
    if (!query) return undefined;
    const update = () => setColors(readColors());
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return colors;
}

/** A vertical hairline at the hovered time, so readers aim at a time, not at a 2px line. */
const crosshair = {
  id: 'crosshair',
  afterDatasetsDraw(chart, _args, options) {
    const active = chart.tooltip?.getActiveElements?.() ?? [];
    if (!active.length || chart.config.type !== 'line') return;
    const { ctx, chartArea } = chart;
    const x = active[0].element.x;
    ctx.save();
    ctx.strokeStyle = options.color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, chartArea.top);
    ctx.lineTo(x, chartArea.bottom);
    ctx.stroke();
    ctx.restore();
  },
};

/** Series names at the ends of their lines, nudged apart so they never overlap. */
const endLabels = {
  id: 'endLabels',
  afterDatasetsDraw(chart, _args, options) {
    if (!options.show) return;
    const { ctx, chartArea } = chart;
    ctx.save();
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    const labels = chart.data.datasets
      .map((dataset, i) => {
        const points = chart.getDatasetMeta(i).data;
        const last = points[points.length - 1];
        return last && { text: dataset.label, x: last.x + 6, y: last.y };
      })
      .filter(Boolean)
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 14);
    for (const label of labels) {
      ctx.fillStyle = options.color;
      ctx.fillText(label.text, Math.min(label.x, chartArea.right + 6), Math.min(label.y, chartArea.bottom));
    }
    ctx.restore();
  },
};

/** Dashed lines across the chart at given values, each named at its left end. */
const guides = {
  id: 'guides',
  afterDatasetsDraw(chart, _args, options) {
    if (!options.lines?.length) return;
    const { ctx, chartArea, scales } = chart;
    ctx.save();
    ctx.font = '12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    for (const { value, label } of options.lines) {
      const y = scales.y.getPixelForValue(value);
      if (y < chartArea.top || y > chartArea.bottom) continue;
      ctx.strokeStyle = options.color;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(chartArea.left, y);
      ctx.lineTo(chartArea.right, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = options.ink;
      ctx.fillText(label, chartArea.left + 6, y - 2);
    }
    ctx.restore();
  },
};

/** One Chart.js chart on a canvas, rebuilt when its settings change. */
function ChartCanvas({ config, label, height = '15rem' }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const chart = new Chart(canvasRef.current, config);
    return () => chart.destroy();
  }, [config]);
  return (
    <div className="relative w-full" style={{ height }}>
      <canvas ref={canvasRef} role="img" aria-label={label} />
    </div>
  );
}

/** A tick step in minutes that lands on round clock times, with at most `most` ticks. */
function clockStep(end, most) {
  return [5, 10, 15, 30, 60, 120].find((step) => (end ?? 60) / step <= most) ?? 240;
}

function baseOptions(colors, { xTitle, yTitle, yMax, stepped = false, end = undefined }) {
  const tick = { color: colors.ink2, font: { size: 12 } };
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: reducedMotion() ? false : { duration: 250 },
    interaction: { mode: 'index', intersect: false },
    layout: { padding: { right: 8 } },
    scales: {
      x: {
        type: 'linear',
        min: 0,
        max: end,
        title: { display: Boolean(xTitle), text: xTitle, color: colors.ink2 },
        grid: { display: false },
        border: { color: colors.axis },
        ticks: { ...tick, stepSize: clockStep(end, 7), callback: (v) => minuteText(v) },
      },
      y: {
        beginAtZero: true,
        suggestedMax: yMax,
        title: { display: Boolean(yTitle), text: yTitle, color: colors.ink2 },
        grid: { color: colors.grid },
        border: { display: false },
        ticks: { ...tick, maxTicksLimit: 5, precision: stepped ? 0 : undefined },
      },
    },
    plugins: {
      legend: { display: false },
      crosshair: { color: colors.axis },
      tooltip: {
        backgroundColor: colors.surface,
        titleColor: colors.ink2,
        bodyColor: colors.ink,
        borderColor: colors.axis,
        borderWidth: 1,
        padding: 10,
        boxWidth: 12,
        boxHeight: 2,
        usePointStyle: false,
        titleFont: { weight: 'normal' },
        bodyFont: { weight: '600' },
        callbacks: { title: (items) => `At ${minuteText(items[0].parsed.x)}` },
      },
    },
  };
}

const lineDataset = (label, data, color, extra = {}) => ({
  label,
  data,
  borderColor: color,
  backgroundColor: color,
  borderWidth: 2,
  pointRadius: 0,
  pointHoverRadius: 4,
  pointHitRadius: 12,
  tension: 0,
  ...extra,
});

/**
 * The results dashboard: lines at each place, how long people waited, people
 * over time and the busiest spot, filtered by visitor group.
 */
export default function ResultsCharts({ settings, run }) {
  const colors = useColors();
  const filterId = useId();
  const groups = settings.visitorGroups ?? [];
  const [group, setGroup] = useState(null);
  const chosen = group !== null && group < groups.length ? group : null;
  const { samples, waits, busiest } = run;
  const end = settings.durationMinutes;
  const places = useMemo(
    () => settings.stations.map((station, index) => ({ station, index })).filter(({ station }) => kindOf(station) !== 'scheduled'),
    [settings.stations],
  );

  return (
    <section className="mt-5" aria-labelledby={`${filterId}-heading`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h3 id={`${filterId}-heading`} className="text-base font-semibold">
          Charts
        </h3>
        {groups.length > 1 && (
          <label className="flex items-center gap-2 text-sm" htmlFor={filterId}>
            Show
            <select
              id={filterId}
              className="field w-auto min-w-48"
              value={chosen ?? ''}
              onChange={(e) => setGroup(e.target.value === '' ? null : Number(e.target.value))}
            >
              <option value="">Everyone</option>
              {groups.map((g, i) => (
                <option key={g.id ?? i} value={i}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {chosen !== null && (
        <p className="mt-1 text-sm text-neutral-600">
          Lines, waits and people below count only {groups[chosen].name}. The busiest spot counts everyone.
        </p>
      )}
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <LinesChart colors={colors} places={places} samples={samples} group={chosen} end={end} />
        <WaitsChart colors={colors} waits={waits} group={chosen} />
        <PeopleChart colors={colors} samples={samples} group={chosen} total={settings.attendance} end={end} />
        {busiest && <BusiestChart colors={colors} busiest={busiest} end={end} />}
      </div>
    </section>
  );
}

function ChartCard({ title, children, note, table, wide = false }) {
  return (
    <figure className={`rounded-lg border border-neutral-300 bg-white p-3 ${wide ? 'lg:col-span-2' : ''}`}>
      <figcaption className="text-sm font-semibold">{title}</figcaption>
      {note && <p className="text-sm text-neutral-600">{note}</p>}
      <div className="mt-2">{children}</div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-neutral-700">Show the numbers</summary>
        <div className="mt-2 max-h-64 overflow-auto">{table}</div>
      </details>
    </figure>
  );
}

function NumberTable({ head, rows }) {
  return (
    <table className="w-full text-left text-sm tabular-nums">
      <thead>
        <tr className="border-b border-neutral-300">
          {head.map((h) => (
            <th key={h} scope="col" className="py-1 pr-3 font-semibold">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row[0]} className="border-b border-neutral-200">
            {row.map((cell, i) => (
              <td key={i} className="py-1 pr-3">
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Every tenth sample, plus the last, for tables that stay short. */
const everyTen = (list) => list.filter((_, i) => i % 10 === 0 || i === list.length - 1);

/** Small charts, one per place, on the same scale so they compare at a glance. */
function LinesChart({ colors, places, samples, group, end }) {
  const series = useMemo(() => places.map(({ index }) => lineSeries(samples, index, group)), [places, samples, group]);
  const top = Math.max(4, ...series.flat().map((p) => p.y));
  if (!places.length) return null;
  return (
    <ChartCard
      wide
      title="People in line at each place"
      note="Counted every minute. Every place uses the same scale."
      table={
        <NumberTable
          head={['Time', ...places.map(({ station }) => station.name)]}
          rows={everyTen(samples.map((s, i) => [minuteText(s.time / 60), ...series.map((list) => formatCount(list[i].y))]))}
        />
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {places.map(({ station }, i) => (
          <SmallLine key={station.id} name={station.name} data={series[i]} top={top} colors={colors} end={end} />
        ))}
      </div>
    </ChartCard>
  );
}

function SmallLine({ name, data, top, colors, end }) {
  const peak = data.reduce((best, p) => (p.y > best.y ? p : best), data[0] ?? { x: 0, y: 0 });
  const config = useMemo(() => {
    const options = baseOptions(colors, { yMax: top, stepped: true, end });
    options.scales.x.ticks.stepSize = clockStep(end, 3);
    options.plugins.tooltip.callbacks.label = (item) => ` ${formatCount(item.parsed.y)} in line`;
    return {
      type: 'line',
      data: { datasets: [lineDataset(name, data, colors.series[0], { fill: 'origin', backgroundColor: colors.fill })] },
      options,
      plugins: [crosshair],
    };
  }, [name, data, top, colors, end]);
  return (
    <div>
      <p className="flex items-baseline justify-between gap-2 text-sm">
        <span className="truncate font-medium">{name}</span>
        <span className="shrink-0 text-neutral-600 tabular-nums">
          {peak.y > 0 ? `Longest ${formatCount(peak.y)} at ${minuteText(peak.x)}` : 'No line'}
        </span>
      </p>
      <ChartCanvas
        config={config}
        height="7.5rem"
        label={`People in line at ${name}: longest ${formatCount(peak.y)} at ${minuteText(peak.x)}.`}
      />
    </div>
  );
}

function WaitsChart({ colors, waits, group }) {
  const { bins } = useMemo(() => waitBins(waits, group), [waits, group]);
  const labels = bins.map((b) => (b.open ? `${b.from}+` : `${b.from}–${b.to}`));
  const config = useMemo(() => {
    const options = baseOptions(colors, { xTitle: 'Minutes waiting in line', yTitle: 'People', stepped: true });
    options.scales.x = {
      type: 'category',
      title: { display: true, text: 'Minutes waiting in line', color: colors.ink2 },
      grid: { display: false },
      border: { color: colors.axis },
      ticks: { color: colors.ink2, font: { size: 12 }, autoSkip: true, maxRotation: 0 },
    };
    options.interaction = { mode: 'index', intersect: false };
    options.plugins.tooltip.callbacks = {
      title: (items) => `${labels[items[0].dataIndex]} minutes`,
      label: (item) => ` ${formatCount(item.parsed.y)} people`,
    };
    return {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'People',
            data: bins.map((b) => b.count),
            backgroundColor: colors.series[0],
            hoverBackgroundColor: colors.series[0],
            borderRadius: { topLeft: 4, topRight: 4 },
            borderSkipped: 'bottom',
            borderWidth: 0,
            categoryPercentage: 1,
            barPercentage: 0.92,
          },
        ],
      },
      options,
    };
  }, [bins, labels, colors]);
  const people = bins.reduce((n, b) => n + b.count, 0);
  return (
    <ChartCard
      title="How long people waited"
      note={`Total time in line per person, for ${formatCount(people)} people who came in.`}
      table={<NumberTable head={['Minutes in line', 'People']} rows={bins.map((b, i) => [labels[i], formatCount(b.count)])} />}
    >
      {people ? (
        <ChartCanvas config={config} label={`How long people waited, in ${bins.length} groups of minutes.`} />
      ) : (
        <p className="text-sm">Nobody came in.</p>
      )}
    </ChartCard>
  );
}

function PeopleChart({ colors, samples, group, total, end }) {
  const series = useMemo(() => peopleSeries(samples, group), [samples, group]);
  const names = [
    ['arrived', 'Arrived', colors.series[0]],
    ['leftEarly', 'Left early', colors.series[1]],
    ['finished', 'Finished', colors.series[2]],
  ];
  const config = useMemo(() => {
    const options = baseOptions(colors, { yTitle: 'People', stepped: true, end });
    options.layout.padding.right = 76;
    options.plugins.endLabels = { show: true, color: colors.ink };
    options.plugins.tooltip.callbacks.label = (item) => ` ${formatCount(item.parsed.y)} ${item.dataset.label.toLowerCase()}`;
    return {
      type: 'line',
      data: { datasets: names.map(([key, label, color]) => lineDataset(label, series[key], color)) },
      options,
      plugins: [crosshair, endLabels],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `names` follows `colors`.
  }, [series, colors, end]);
  const last = samples.at(-1);
  return (
    <ChartCard
      title="People over time"
      note={group === null ? `Running totals, out of ${formatCount(total)} expected.` : 'Running totals.'}
      table={
        <NumberTable
          head={['Time', 'Arrived', 'Left early', 'Finished']}
          rows={everyTen(samples.map((s, i) => [minuteText(s.time / 60), ...names.map(([key]) => formatCount(series[key][i].y))]))}
        />
      }
    >
      <ul className="mb-1 flex flex-wrap gap-x-4 text-sm" aria-label="Lines">
        {names.map(([key, label, color]) => (
          <li key={key} className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full" style={{ background: color }} aria-hidden="true" />
            {label}
            {last && <span className="text-neutral-600 tabular-nums">{formatCount(series[key].at(-1).y)}</span>}
          </li>
        ))}
      </ul>
      <ChartCanvas config={config} label="People who had arrived, left early and finished, over the event." />
    </ChartCard>
  );
}

function BusiestChart({ colors, busiest, end }) {
  const data = useMemo(() => busiestByMinute(busiest.timeline), [busiest]);
  const config = useMemo(() => {
    const options = baseOptions(colors, { yTitle: 'People per m²', yMax: 4, end });
    options.plugins.guides = {
      color: colors.axis,
      ink: colors.ink2,
      lines: HEAT_BANDS.slice(0, -1).map((band) => ({ value: band.below, label: `${band.name} below ${band.below}` })),
    };
    options.plugins.tooltip.callbacks.label = (item) => ` ${densityText(item.parsed.y)}`;
    return {
      type: 'line',
      data: { datasets: [lineDataset('Busiest spot', data, colors.series[0])] },
      options,
      plugins: [crosshair, guides],
    };
  }, [data, colors, end]);
  return (
    <ChartCard
      title="Busiest spot over time"
      note={`The most crowded square meter at each minute, averaged over a minute. Highest: ${densityText(busiest.density)}${
        busiest.near ? ` near ${busiest.near}` : ''
      }, at ${minuteText(busiest.time / 60)}. Colors on the heat map are display settings, not safety limits.`}
      table={<NumberTable head={['Time', 'People per m²']} rows={everyTen(data.map((p) => [minuteText(p.x), p.y.toFixed(1)]))} />}
    >
      <ChartCanvas config={config} label={`Busiest spot over time, highest ${densityText(busiest.density)}.`} />
    </ChartCard>
  );
}
