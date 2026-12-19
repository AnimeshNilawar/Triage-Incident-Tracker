import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

// Colours are CSS variables, so charts follow the light or dark theme. Every
// bar is also named and numbered, so colour never carries the meaning alone.
const SERIES = 'var(--chart)';
const GRID = 'var(--border)';
const INK = 'var(--muted)';
const AXIS = { stroke: GRID, tick: { fill: INK, fontSize: 12 }, tickLine: false };
const TOOLTIP = {
  contentStyle: { borderRadius: 6, border: `1px solid ${GRID}`, background: 'var(--surface)', fontSize: 13 },
  itemStyle: { color: 'var(--text)' },
};

const ROW_HEIGHT = 34;

// `data` is [{ label, count, color? }].
export function CountBars({ data, unit = 'Incidents' }) {
  return (
    <ResponsiveContainer width="100%" height={data.length * ROW_HEIGHT + 8}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 32, bottom: 0, left: 0 }}>
        <XAxis type="number" hide allowDecimals={false} domain={[0, (max) => Math.max(max, 1)]} />
        <YAxis type="category" dataKey="label" width={80} {...AXIS} axisLine={{ stroke: GRID }} />
        <Tooltip cursor={{ fill: 'var(--hover)' }} {...TOOLTIP} />
        <Bar dataKey="count" name={unit} fill={SERIES} maxBarSize={14} radius={[0, 3, 3, 0]} isAnimationActive={false}>
          {data.map((row) => (
            <Cell key={row.label} fill={row.color ?? SERIES} />
          ))}
          <LabelList dataKey="count" position="right" fill={INK} fontSize={12} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

const shortDate = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

// `data` is [{ date: 'YYYY-MM-DD', count }], one point per day.
export function TrendLine({ data, unit = 'Incidents' }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -24 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={40} {...AXIS} />
        <YAxis allowDecimals={false} {...AXIS} axisLine={false} />
        <Tooltip labelFormatter={shortDate} cursor={{ stroke: INK, strokeDasharray: '3 3' }} {...TOOLTIP} />
        <Area
          dataKey="count"
          name={unit}
          stroke={SERIES}
          strokeWidth={2}
          fill={SERIES}
          fillOpacity={0.12}
          dot={false}
          activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
