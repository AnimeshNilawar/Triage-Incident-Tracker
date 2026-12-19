import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

// One hue everywhere: each chart has a single series, so length or height
// carries the number and the axis labels carry identity.
const SERIES = '#2f5bea';
const GRID = '#e6e9ee';
const INK = '#5f6b7a';
const AXIS = { stroke: GRID, tick: { fill: INK, fontSize: 12 }, tickLine: false };
const TOOLTIP = {
  contentStyle: { borderRadius: 8, border: `1px solid ${GRID}`, fontSize: 13 },
  itemStyle: { color: '#1c2430' },
};

const ROW_HEIGHT = 36;

// `data` is [{ label, count }]. Every bar is labelled, so it reads without
// hovering.
export function CountBars({ data, unit = 'Incidents' }) {
  return (
    <ResponsiveContainer width="100%" height={data.length * ROW_HEIGHT + 8}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 32, bottom: 0, left: 0 }}>
        <XAxis type="number" hide allowDecimals={false} domain={[0, (max) => Math.max(max, 1)]} />
        <YAxis type="category" dataKey="label" width={130} {...AXIS} axisLine={{ stroke: GRID }} />
        <Tooltip cursor={{ fill: '#f2f4f8' }} {...TOOLTIP} />
        <Bar dataKey="count" name={unit} fill={SERIES} maxBarSize={18} radius={[0, 4, 4, 0]} isAnimationActive={false}>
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
      <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -24 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={40} {...AXIS} />
        <YAxis allowDecimals={false} {...AXIS} axisLine={false} />
        <Tooltip labelFormatter={shortDate} cursor={{ stroke: INK, strokeDasharray: '3 3' }} {...TOOLTIP} />
        <Line
          dataKey="count"
          name={unit}
          stroke={SERIES}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
