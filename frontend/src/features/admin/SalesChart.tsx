import { useState, type KeyboardEvent } from 'react';
import { LazyChibi } from '../../components/chibi/LazyChibi.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatDayMonth, formatMonthYear } from '../../i18n/formatDate.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { cn } from '../../components/ui/cn.ts';
import { scaleOf } from './chartScale.ts';
import type { Chart, ChartPoint } from './dashboardApi.ts';
import { formatNumber } from '../../i18n/formatNumber.ts';

const messages = esAdmin.dashboard.chart;
const ordersText = esAdmin.dashboard.sales.orders;

const WIDTH = 600;
const HEIGHT = 160;
const GAP = 4;

function periodLabel(kind: Chart, period: string): string {
  return kind === 'DAYS' ? formatDayMonth(period) : formatMonthYear(period);
}

/** Where a key moves the reading, from the bar being read; null for any other key. */
function moved(key: string, from: number, last: number): number | null {
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      return Math.max(0, from - 1);
    case 'ArrowRight':
    case 'ArrowUp':
      return Math.min(last, from + 1);
    case 'Home':
      return 0;
    case 'End':
      return last;
    default:
      return null;
  }
}

/**
 * UC-33: the sales per day or per month as bars, a hand-written SVG (no chart library in the admin chunk), over three
 * guide lines with their amounts (T-E8-43). A period without sales is a 0 bar, a thin line at the base; the last one,
 * today or this month, stands on a tinted band. The bar under the pointer, tapped, or reached with the arrow keys says
 * its day, amount and orders in a tooltip: the plot is one stop for the keyboard, a slider over the periods. Screen
 * readers also get every value from a visually hidden table. With no sale at all it shows an empty state (D-E8-12).
 * The bars grow from their base when they first show, not on a refresh.
 */
export function SalesChart({ kind, points }: { kind: Chart; points: ChartPoint[] }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const empty = points.every((point) => point.amountCents === 0);
  return (
    <>
      {empty ? (
        <EmptyState picture={<LazyChibi mood="asleep" pose="cart" className="block size-20" />} title={messages.empty}>
          {messages.emptyHint}
        </EmptyState>
      ) : (
        <Plot kind={kind} points={points} chosen={chosen} onChoose={setChosen} />
      )}
      {/* In a box of its own: a table draws its caption outside its clipped size, over the chart (T-E8-43). */}
      <div className="visually-hidden">
        <table>
          <caption>{messages.tableCaption(kind)}</caption>
          <thead>
            <tr>
              <th scope="col">{messages.period}</th>
              <th scope="col">{messages.amount}</th>
              <th scope="col">{messages.orders}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.period}>
                <th scope="row">{periodLabel(kind, point.period)}</th>
                <td>{formatMoney(point.amountCents)}</td>
                <td>{formatNumber(point.orders)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

interface PlotProps {
  kind: Chart;
  points: ChartPoint[];
  chosen: string | null;
  onChoose: (period: string | null) => void;
}

function Plot({ kind, points, chosen, onChoose }: PlotProps) {
  const { top, lines } = scaleOf(Math.max(...points.map((point) => point.amountCents)));
  const slot = (WIDTH + GAP) / points.length;
  const barWidth = slot - GAP;
  const last = points.length - 1;
  const reading = points.findIndex((point) => point.period === chosen);
  const read = points[reading];
  // The keyboard starts on today, the bar at the end.
  const current = points[reading === -1 ? last : reading];
  const spoken = (point: ChartPoint) =>
    messages.reading(periodLabel(kind, point.period), formatMoney(point.amountCents), ordersText(point.orders));

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      onChoose(null);
      return;
    }
    const next = moved(event.key, reading === -1 ? last : reading, last);
    if (next !== null) {
      event.preventDefault();
      onChoose(points[next]?.period ?? null);
    }
  }

  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 pt-2">
      <div aria-hidden="true" className="relative h-40 min-[860px]:h-60 text-right text-[11px] tabular-nums text-muted-foreground">
        {/* The widest amount gives the column its width; the ones that show sit on their lines. */}
        <span className="invisible">{formatMoney(top)}</span>
        {lines.map((amount) => (
          <span
            key={amount}
            className="absolute right-0 -translate-y-1/2 whitespace-nowrap"
            style={{ top: `${String(100 - (amount / top) * 100)}%` }}
          >
            {formatMoney(amount)}
          </span>
        ))}
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label={messages.tableCaption(kind)}
        aria-valuemin={1}
        aria-valuemax={points.length}
        aria-valuenow={(reading === -1 ? last : reading) + 1}
        aria-valuetext={current === undefined ? '' : spoken(current)}
        className="relative h-40 min-[860px]:h-60 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        onKeyDown={onKeyDown}
        onFocus={(event) => {
          if (chosen === null && event.currentTarget.matches(':focus-visible')) {
            onChoose(points[last]?.period ?? null);
          }
        }}
        onBlur={() => {
          onChoose(null);
        }}
        onPointerLeave={(event) => {
          // A finger lifted also leaves; what it tapped stays until it taps elsewhere.
          if (event.pointerType === 'mouse') {
            onChoose(null);
          }
        }}
      >
        <svg
          className="block h-full w-full"
          viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <rect data-today="" className="fill-accent" x={last * slot - GAP / 2} y={0} width={slot} height={HEIGHT} />
          {lines.map((amount) => (
            <line
              key={amount}
              className="stroke-border"
              vectorEffect="non-scaling-stroke"
              strokeDasharray="4 4"
              x1={0}
              x2={WIDTH}
              y1={HEIGHT - (amount / top) * HEIGHT}
              y2={HEIGHT - (amount / top) * HEIGHT}
            />
          ))}
          {points.map((point, index) => {
            const height = Math.max(2, (point.amountCents / top) * HEIGHT);
            return (
              <g key={point.period}>
                <rect
                  data-bar=""
                  className={cn(
                    point.amountCents === 0 ? 'fill-input' : 'fill-primary',
                    point.period === chosen && point.amountCents > 0 && 'fill-primary-hover',
                    'origin-bottom [transform-box:fill-box] motion-safe:animate-grow',
                  )}
                  style={{ animationDelay: `${String(index * 12)}ms` }}
                  x={index * slot}
                  y={HEIGHT - height}
                  width={barWidth}
                  height={height}
                  rx={Math.min(3, barWidth / 2)}
                />
                {/* The whole column answers, so a day without sales is as easy to read as the best one. */}
                <rect
                  data-column=""
                  fill="transparent"
                  x={index * slot - GAP / 2}
                  y={0}
                  width={slot}
                  height={HEIGHT}
                  onPointerEnter={() => {
                    onChoose(point.period);
                  }}
                  onPointerDown={() => {
                    onChoose(point.period);
                  }}
                />
              </g>
            );
          })}
        </svg>
        {read !== undefined && <Tooltip kind={kind} point={read} at={((reading + 0.5) / points.length) * 100} />}
      </div>
      <p aria-hidden="true" className="col-start-2 m-0 flex justify-between pt-1.5 text-xs text-muted-foreground">
        <span>{periodLabel(kind, points[0]?.period ?? '')}</span>
        <span className="font-bold text-primary-text">
          {kind === 'DAYS' ? messages.today : periodLabel(kind, points[last]?.period ?? '')}
        </span>
      </p>
    </div>
  );
}

/** Over its bar, moved by as much of its own width as the bar is along the chart, so it never leaves the card. */
function Tooltip({ kind, point, at }: { kind: Chart; point: ChartPoint; at: number }) {
  return (
    <div
      data-tooltip=""
      aria-hidden="true"
      className="pointer-events-none absolute bottom-full z-[2] mb-1 rounded-md border border-border bg-card px-3 py-1.5 text-[13px] whitespace-nowrap shadow-raised"
      style={{ left: `${String(at)}%`, transform: `translateX(-${String(at)}%)` }}
    >
      <span className="block text-muted-foreground">{periodLabel(kind, point.period)}</span>
      <span className="block font-bold tabular-nums">{formatMoney(point.amountCents)}</span>
      <span className="block text-muted-foreground">{ordersText(point.orders)}</span>
    </div>
  );
}
