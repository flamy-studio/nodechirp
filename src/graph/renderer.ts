// SPDX-License-Identifier: Apache-2.0
import { ChartJSNodeCanvas } from 'chartjs-node-canvas';
import { ChartConfiguration, Chart, TimeScale, LinearScale, LineElement, PointElement, Title, Tooltip, Legend } from 'chart.js';
import { getAllServers } from '../storage/servers';
import { getMetrics } from '../storage/metrics';
import { bucketize, MetricKey } from './buckets';
export type { MetricKey } from './buckets';
import { AppConfig } from '../config/schema';


const CHART_FONT_FAMILY = 'Noto Sans, DejaVu Sans, Arial, sans-serif';
const CHART_WIDTH = 1200;
const CHART_HEIGHT = 600;
const chartCanvas = new ChartJSNodeCanvas({
  width: CHART_WIDTH,
  height: CHART_HEIGHT,
  backgroundColour: '#1a1a2e',
});

Chart.defaults.font.family = CHART_FONT_FAMILY;
Chart.defaults.color = '#ccc';

const COLORS = [
  '#4e79a7', '#f28e2b', '#e15759', '#76b7b2',
  '#59a14f', '#edc948', '#b07aa1', '#ff9da7',
];

function formatTimeTick(value: number | string): string {
  const tsMs = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(tsMs)) return '';

  const d = new Date(tsMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');

  // На смене суток показываем дату + время, иначе только время.
  if (d.getHours() === 0 && d.getMinutes() === 0) {
    return `${dd}.${mo} ${hh}:${mm}`;
  }

  return `${hh}:${mm}`;
}

export async function renderGraph(metricKey: MetricKey, config: AppConfig): Promise<Buffer> {
  const now = Math.floor(Date.now() / 1000);
  const windowHours = Math.min(config.metrics.retention_hours, config.metrics.graph_request_window_hours);
  const fromTs = now - windowHours * 3600;
  const bucketSec = config.metrics.graph_bucket_sec;

  const servers = getAllServers().filter(s => s.enabled);
  const datasets: any[] = [];
  let totalRows = 0;

  for (let i = 0; i < servers.length; i++) {
    const server = servers[i];
    const rows = getMetrics(server.id, fromTs, now);
    totalRows += rows.length;
    if (totalRows > 100000) throw new Error("Graph raw sample budget exceeded");
    const points = bucketize(rows, metricKey, bucketSec, fromTs, now);

    datasets.push({
      label: server.name,
      data: points.map(p => ({ x: p.ts * 1000, y: p.value })),
      borderColor: COLORS[i % COLORS.length],
      backgroundColor: 'transparent',
      borderWidth: 2,
      pointRadius: 0,
      spanGaps: false,
    });
  }

  const labels = {
    cpu: 'CPU %',
    ram: 'RAM %',
    disk: 'Disk %',
    net_rx: 'Net RX (B/s)',
    net_tx: 'Net TX (B/s)',
  };

  const chartConfig: ChartConfiguration = {
    type: 'line',
    data: { datasets },
    options: {
      animation: false,
      responsive: false,
      scales: {
        x: {
          type: 'linear',
          title: { display: true, text: 'Time', color: '#ccc' },
          ticks: {
            color: '#ccc',
            callback: (val) => formatTimeTick(val),
            maxTicksLimit: 8,
          },
          grid: { color: '#333' },
        },
        y: {
          title: { display: true, text: labels[metricKey], color: '#ccc' },
          ticks: { color: '#ccc' },
          grid: { color: '#333' },
          min: 0,
        },
      },
      plugins: {
        legend: {
          labels: {
            color: '#ccc',
            font: { family: CHART_FONT_FAMILY },
          },
        },
        title: {
          display: true,
          text: `${labels[metricKey]} — last ${windowHours}h`,
          color: '#fff',
          font: { family: CHART_FONT_FAMILY },
        },
      },
    },
    plugins: [
      {
        id: 'background',
        beforeDraw(chart: any) {
          const ctx = chart.canvas.getContext('2d');
          ctx.save();
          ctx.fillStyle = '#1a1a2e';
          ctx.fillRect(0, 0, chart.width, chart.height);
          ctx.restore();
        },
      },
    ],
  };

  return chartCanvas.renderToBuffer(chartConfig);
}
