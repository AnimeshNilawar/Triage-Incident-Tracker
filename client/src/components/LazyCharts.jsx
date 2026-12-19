import { lazy, Suspense } from 'react';

// Recharts is loaded on demand, so only the dashboard downloads it.
const Bars = lazy(() => import('./Charts').then((m) => ({ default: m.CountBars })));
const Trend = lazy(() => import('./Charts').then((m) => ({ default: m.TrendLine })));

const withFallback = (Chart) =>
  function LazyChart(props) {
    return (
      <Suspense fallback={<p className="muted">Loading chart…</p>}>
        <Chart {...props} />
      </Suspense>
    );
  };

export const CountBars = withFallback(Bars);
export const TrendLine = withFallback(Trend);
