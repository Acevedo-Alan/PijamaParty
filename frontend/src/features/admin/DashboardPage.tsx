import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  PackageX,
  Plus,
  RefreshCw,
  Settings,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { FIELD_CONTROL } from '../../components/ui/Field.tsx';
import { LazyChibi } from '../../components/chibi/LazyChibi.tsx';
import { StatusBadge } from '../../components/ui/StatusBadge.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card.tsx';
import { cn } from '../../components/ui/cn.ts';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { SegmentedControl } from '../../components/ui/SegmentedControl.tsx';
import { Switch } from '../../components/ui/Switch.tsx';
import { es } from '../../i18n/es.ts';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { ORDER_TONE, STOCK_TONE } from './statusTone.ts';
import { ListEmpty } from './ListEmpty.tsx';
import { ScreenTitle } from './ScreenTitle.tsx';
import { formatDateTime, formatDayMonth, formatTime, storeDay } from '../../i18n/formatDate.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { fetchActivity } from './activityApi.ts';
import { subjectLabel } from './activitySubjects.ts';
import { useAutoRefresh } from './autoRefresh.ts';
import {
  AUTO_REFRESH_MS,
  useDashboard,
  type Chart,
  type Dashboard,
  type PeriodChoice,
  type SalesPeriod,
} from './dashboardApi.ts';
import { fetchOrders } from './ordersApi.ts';
import { rise } from './rise.ts';
import { SalesChart } from './SalesChart.tsx';
import { SetupGuideCard } from './SetupGuideCard.tsx';
import { SETUP_GUIDE_KEY } from './setupGuideApi.ts';
import { OPENING_KEY } from './useOpeningChecklist.ts';
import { useStoreDay } from './useStoreDay.ts';
import { formatNumber } from '../../i18n/formatNumber.ts';

const messages = esAdmin.dashboard;

type Level = keyof typeof messages.todo.levels;

interface TodoEntry {
  id: string;
  /** Where the count leads, already filtered. */
  to: string;
  count: (dashboard: Dashboard, awaiting: Awaiting) => number;
  label: (dashboard: Dashboard) => string;
}

/** T-E8-43: the orders waiting for their payment, from the first page of the order list; more when it is not the last. */
interface Awaiting {
  count: number;
  more: boolean;
}

/** An entry counted by "Para hacer hoy" itself. */
function todo(key: Exclude<keyof Dashboard['todo'], 'paymentAlerts'>, to: string): TodoEntry {
  return { id: key, to, count: (dashboard) => dashboard.todo[key], label: () => messages.todo[key] };
}

/**
 * UC-33 (decided on 2026-11-04): the sold-out and low-stock variants lead to the Stock screen filtered the same way
 * (UC-07, T-E8-09). Its figures can differ from the summary's: the summary counts variants of published products only,
 * and its low stock includes the sold-out ones, which the Stock screen lists under OUT.
 */
const SOLD_OUT_VARIANTS = '/admin/stock?filtro=OUT';
const LOW_STOCK_VARIANTS = '/admin/stock?filtro=LOW';
const AWAITING_PAYMENT = 'awaitingPayment';

/**
 * "Para hacer hoy" in its three levels (D-E8-12), most urgent first. The email alerts lead to the order list (it has
 * no filter for them yet); the sold-out and low-stock variants to the Stock screen. The low-stock count is the
 * low-stock block's (T-E8-20).
 */
const LEVELS: readonly { level: Level; icon: LucideIcon; entries: readonly TodoEntry[] }[] = [
  {
    level: 'urgent',
    icon: CircleAlert,
    entries: [
      todo('emailAlerts', '/admin/pedidos?vista=todos'),
      todo('receivedWithdrawals', '/admin/arrepentimientos?estado=RECEIVED'),
    ],
  },
  {
    level: 'operational',
    icon: ClipboardList,
    entries: [
      todo('paidOrders', '/admin/pedidos?estado=PAID'),
      todo('preparingOrders', '/admin/pedidos?estado=PREPARING'),
      {
        id: AWAITING_PAYMENT,
        to: '/admin/pedidos?estado=AWAITING_PAYMENT',
        count: (_dashboard, awaiting) => awaiting.count,
        label: () => messages.todo.awaitingPayment,
      },
      todo('pendingReviews', '/admin/resenas'),
    ],
  },
  {
    level: 'inventory',
    icon: PackageX,
    entries: [
      todo('soldOutVariants', SOLD_OUT_VARIANTS),
      {
        id: 'lowStock',
        to: LOW_STOCK_VARIANTS,
        count: (dashboard) => dashboard.lowStock.count,
        label: (dashboard) => messages.todo.lowStock(dashboard.lowStock.threshold),
      },
    ],
  },
];

/** T-E3-42: first of "Urgente", one entry per order, which leads to it: the list cannot filter them. */
function paymentAlerts(dashboard: Dashboard): TodoEntry[] {
  return dashboard.todo.paymentAlerts.map(({ orderId, orderNumber }) => ({
    id: orderId,
    to: `/admin/pedidos/${orderId}`,
    count: () => 1,
    label: () => messages.todo.paymentAlert(orderNumber),
  }));
}

/** Each level by tone and weight, not by color alone: its titled group, and a count above 0 tinted in its tone. */
const LEVEL_TONE: Record<Level, { title: string; row: string }> = {
  urgent: { title: 'text-destructive-strong', row: 'bg-destructive-soft text-destructive-strong' },
  operational: { title: 'text-primary-text', row: 'bg-secondary text-primary-text' },
  inventory: { title: 'text-warning', row: 'bg-warning-soft text-warning' },
};

const ROW = 'flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-sm no-underline';

/** T-E8-43: first on the page, with only what waits: a count of 0 is left out, and so is a level without any. */
function Todo({ dashboard, awaiting }: { dashboard: Dashboard; awaiting: Awaiting }) {
  const titleId = useId();
  const { className, style } = rise(0);
  const waiting = LEVELS.map((group) => ({
    ...group,
    entries: [
      ...(group.level === 'urgent' ? paymentAlerts(dashboard) : []),
      ...group.entries.filter((entry) => entry.count(dashboard, awaiting) > 0),
    ],
  })).filter((group) => group.entries.length > 0);
  return (
    <Card aria-labelledby={titleId} className={className} style={style}>
      <CardHeader>
        <CardTitle id={titleId}>{messages.todo.title}</CardTitle>
      </CardHeader>
      {waiting.length === 0 ? (
        <div className="flex items-center gap-3">
          <LazyChibi mood="asleep" pose="cart" className="block size-16 shrink-0" />
          <p className="m-0 text-sm font-semibold">{messages.todo.nothing}</p>
        </div>
      ) : (
        <CardContent className="grid gap-4 min-[860px]:auto-cols-fr min-[860px]:grid-flow-col">
          {waiting.map(({ level, icon, entries }) => (
            <TodoLevel key={level} level={level} icon={icon} entries={entries} dashboard={dashboard} awaiting={awaiting} />
          ))}
        </CardContent>
      )}
    </Card>
  );
}

function TodoLevel({ level, icon: Icon, entries, dashboard, awaiting }: {
  level: Level;
  icon: LucideIcon;
  entries: readonly TodoEntry[];
  dashboard: Dashboard;
  awaiting: Awaiting;
}) {
  const titleId = useId();
  const tone = LEVEL_TONE[level];
  return (
    <div className="flex flex-col gap-1.5">
      <h3 id={titleId} className={cn('m-0 flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase', tone.title)}>
        <Icon aria-hidden="true" className="size-4" />
        {messages.todo.levels[level]}
      </h3>
      <ul aria-labelledby={titleId} className="m-0 flex list-none flex-col gap-1 p-0">
        {entries.map(({ id, to, count: countOf, label }) => {
          const count = countOf(dashboard, awaiting);
          const shown = id === AWAITING_PAYMENT && awaiting.more ? messages.todo.atLeast(count) : formatNumber(count);
          return (
            <li key={id}>
              <Link
                to={to}
                className={cn(ROW, tone.row, 'hover:brightness-[0.97] motion-safe:transition-transform motion-safe:active:scale-[0.99]')}
              >
                <span className="min-w-7 text-xl font-bold tabular-nums">{shown}</span>{' '}
                <span className="font-medium">{label(dashboard)}</span>
                <ChevronRight aria-hidden="true" className="ml-auto size-4 shrink-0" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Variation({ variation, versus, none }: { variation: number | null; versus: string; none: string }) {
  if (variation === null) {
    return <span className="text-muted-foreground">{none}</span>;
  }
  const Icon = variation > 0 ? TrendingUp : variation < 0 ? TrendingDown : null;
  const tone = variation > 0 ? 'text-success' : variation < 0 ? 'text-destructive-strong' : 'text-muted-foreground';
  return (
    <span className="inline-flex items-center gap-1">
      {Icon !== null && <Icon aria-hidden="true" className={cn('size-3.5', tone)} />}
      <span className={cn('font-semibold whitespace-nowrap', tone)}>{messages.sales.variation(variation)}</span>
      <span className="text-muted-foreground">{versus}</span>
    </span>
  );
}

/** The figure of a block, the largest thing in it (D-E8-12); a new value fades into place. */
function Figure({ value, className }: { value: string; className?: string }) {
  return (
    <p key={value} className={cn('m-0 text-[26px] leading-tight font-bold tabular-nums motion-safe:animate-fade', className)}>
      {value}
    </p>
  );
}

const PERIODS: readonly SalesPeriod[] = ['TODAY', 'LAST_7_DAYS', 'MONTH', 'CUSTOM'];

/** The custom period's dates as typed, yyyy-mm-dd, empty while not chosen. */
interface DatesDraft {
  from: string;
  to: string;
}

type DatesProblem = keyof typeof messages.sales.invalid;

/** Days from one store date to another, both included. */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

/** UC-33's custom period rules, checked before asking (the API answers 400 to the same). */
function datesProblem({ from, to }: DatesDraft, today: string): DatesProblem | null {
  if (from === '' || to === '') {
    return 'missing';
  }
  if (from > to) {
    return 'order';
  }
  if (to > today) {
    return 'future';
  }
  return daysBetween(from, to) > 366 ? 'tooLong' : null;
}

function versusOf(sales: Dashboard['sales']): string {
  return sales.period === 'CUSTOM'
    ? messages.sales.versus.CUSTOM(daysBetween(sales.from, sales.to))
    : messages.sales.versus[sales.period];
}

const FIELD = cn(FIELD_CONTROL, 'w-auto text-sm');

function CustomDates({ draft, onDraft, problem, today }: {
  draft: DatesDraft;
  onDraft: (draft: DatesDraft) => void;
  problem: DatesProblem | null;
  today: string;
}) {
  const problemId = useId();
  const invalid = problem !== null;
  const described = invalid ? { 'aria-describedby': problemId, 'aria-invalid': true } : {};
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-muted-foreground">
          {messages.sales.from}
          <input
            name="from"
            type="date"
            autoComplete="off"
            className={FIELD}
            value={draft.from}
            max={today}
            onChange={(event) => {
              onDraft({ ...draft, from: event.target.value });
            }}
            {...described}
          />
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-muted-foreground">
          {messages.sales.to}
          <input
            name="to"
            type="date"
            autoComplete="off"
            className={FIELD}
            value={draft.to}
            max={today}
            onChange={(event) => {
              onDraft({ ...draft, to: event.target.value });
            }}
            {...described}
          />
        </label>
      </div>
      {/* Polite: it speaks once the dates are typed, not on every key */}
      <p id={problemId} aria-live="polite" className="m-0 min-h-5 text-[13px] font-semibold text-destructive-strong">
        {problem === null ? '' : messages.sales.invalid[problem]}
      </p>
    </div>
  );
}

interface SalesProps {
  sales: Dashboard['sales'];
  /** The period chosen on screen: while its figures load, the ones shown are still the previous period's. */
  period: SalesPeriod;
  onPeriod: (period: SalesPeriod) => void;
  draft: DatesDraft;
  onDraft: (draft: DatesDraft) => void;
  problem: DatesProblem | null;
  today: string;
  loading: boolean;
  order: number;
}

function Sales({ sales, period, onPeriod, draft, onDraft, problem, today, loading, order }: SalesProps) {
  const titleId = useId();
  const { className, style } = rise(order);
  return (
    <Card
      aria-labelledby={titleId}
      aria-busy={loading}
      className={cn('min-[860px]:col-span-3', className)}
      style={style}
    >
      <CardHeader>
        <div className="flex flex-col gap-0.5">
          <CardTitle id={titleId}>{messages.sales.title}</CardTitle>
          <CardDescription>
            {messages.sales.dates(formatDayMonth(sales.from), formatDayMonth(sales.to))}
          </CardDescription>
        </div>
        <SegmentedControl
          label={messages.sales.periodLabel}
          options={PERIODS.map((value) => ({
            value,
            label: messages.sales.periods[value],
            // "Fechas" opens a range, not a preset: the calendar says so
            ...(value === 'CUSTOM' ? { icon: <CalendarDays aria-hidden="true" className="size-3.5" /> } : {}),
          }))}
          value={period}
          onValueChange={onPeriod}
          className="w-full min-[640px]:w-auto"
        />
      </CardHeader>
      {period === 'CUSTOM' && <CustomDates draft={draft} onDraft={onDraft} problem={problem} today={today} />}
      <CardContent
        className={cn('grid gap-3 transition-opacity min-[640px]:grid-cols-2', loading && 'opacity-60')}
      >
        <div className="flex flex-col gap-1 rounded-lg border border-border p-4">
          <p className="m-0 text-[13px] font-semibold text-muted-foreground">{messages.sales.periods[sales.period]}</p>
          <Figure value={formatMoney(sales.amountCents)} />
          <p className="m-0 flex flex-wrap gap-x-1.5 text-[13px]">
            <span className="text-muted-foreground">{messages.sales.orders(sales.orders)} ·</span>
            <Variation variation={sales.variation} versus={versusOf(sales)} none={messages.sales.noVariation[sales.period]} />
          </p>
        </div>
        {/* The period's average ticket, on the same neutral surface as the sales: a tint is for status (2026-11-06) */}
        <div className="flex flex-col gap-1 rounded-lg border border-border p-4">
          <p className="m-0 text-[13px] font-semibold text-muted-foreground">{messages.sales.averageTicket}</p>
          <Figure
            value={sales.averageTicketCents === null ? messages.sales.none : formatMoney(sales.averageTicketCents)}
          />
        </div>
      </CardContent>
    </Card>
  );
}

interface ChartBlockProps {
  chart: Dashboard['chart'];
  /** The chart asked for: while it loads, the one on screen is still the other. */
  requested: Chart;
  loading: boolean;
  onKind: (kind: Chart) => void;
  order: number;
}

function ChartBlock({ chart, requested, loading, onKind, order }: ChartBlockProps) {
  const titleId = useId();
  const { className, style } = rise(order);
  return (
    <Card aria-labelledby={titleId} aria-busy={loading} className={cn('min-[860px]:col-span-2', className)} style={style}>
      <CardHeader>
        <div className="flex flex-col gap-0.5">
          <CardTitle id={titleId}>{messages.chart.title}</CardTitle>
          <CardDescription>{messages.chart.tableCaption(requested)}</CardDescription>
        </div>
        <SegmentedControl
          label={messages.chart.kindLabel}
          options={[
            { value: 'DAYS', label: messages.chart.days },
            { value: 'MONTHS', label: messages.chart.months },
          ]}
          value={requested}
          onValueChange={onKind}
        />
      </CardHeader>
      <CardContent className={cn('transition-opacity', loading && 'opacity-60')}>
        <SalesChart kind={chart.kind} points={chart.points} />
      </CardContent>
    </Card>
  );
}

/** The screen's one primary action and its two secondary ones, in the top row (D-E8-12, UC-33 2026-11-06). */
function QuickActions() {
  return (
    <Button asChild variant="primary">
      <Link to="/admin/productos/nuevo">
        <Plus aria-hidden="true" />
        {messages.quick.newProduct}
      </Link>
    </Button>
  );
}

const ROWS = 'm-0 flex list-none flex-col p-0 [&>li]:flex [&>li]:min-h-11 [&>li]:items-center [&>li]:justify-between [&>li]:gap-3 [&>li]:border-b [&>li]:border-border [&>li]:py-2 [&>li:last-child]:border-b-0';

function RecentOrders({ orders, order }: { orders: Dashboard['recentOrders']; order: number }) {
  const titleId = useId();
  const { className, style } = rise(order);
  return (
    <Card aria-labelledby={titleId} className={cn('min-[860px]:col-span-2', className)} style={style}>
      <CardHeader>
        <CardTitle id={titleId}>{messages.recentOrders.title}</CardTitle>
        {orders.length > 0 && (
          <Button asChild variant="link" size="sm">
            <Link to="/admin/pedidos?vista=todos">{messages.recentOrders.seeAll}</Link>
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {orders.length === 0 ? (
          <EmptyText>{messages.recentOrders.none}</EmptyText>
        ) : (
          <ul className={ROWS}>
            {orders.map((recent) => (
              <li key={recent.id}>
                <span className="flex min-w-0 flex-col">
                  <Link
                    to={`/admin/pedidos/${recent.id}`}
                    className="self-start font-semibold text-primary-text no-underline hover:underline"
                  >
                    #{recent.number}
                  </Link>
                  <span className="truncate text-[13px] text-muted-foreground">
                    {`${recent.buyerName} · ${formatDateTime(recent.createdAt)}`}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-sm font-semibold tabular-nums">{formatMoney(recent.totalCents)}</span>
                  <StatusBadge tone={ORDER_TONE[recent.status]}>{es.tracking.statuses[recent.status]}</StatusBadge>
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function EmptyText({ children }: { children: string }) {
  return <ListEmpty>{children}</ListEmpty>;
}

function BestSellers({ bestSellers, order }: { bestSellers: Dashboard['bestSellers']; order: number }) {
  const titleId = useId();
  const { className, style } = rise(order);
  return (
    <Card aria-labelledby={titleId} className={className} style={style}>
      <CardHeader>
        <div className="flex flex-col gap-0.5">
          <CardTitle id={titleId}>{messages.bestSellers.title}</CardTitle>
          <CardDescription>{messages.bestSellers.subtitle}</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        {bestSellers.length === 0 ? (
          <EmptyText>{messages.bestSellers.none}</EmptyText>
        ) : (
          <ol className={ROWS}>
            {bestSellers.map((sold, index) => (
              <li key={sold.productSlug}>
                <span className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-bold text-muted-foreground"
                  >
                    {index + 1}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-sm font-semibold">{sold.productName}</span>
                    <span className="text-[13px] text-muted-foreground">
                      {messages.bestSellers.units(sold.units)} · {formatMoney(sold.amountCents)}
                    </span>
                  </span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}

function LowStock({ lowStock, order }: { lowStock: Dashboard['lowStock']; order: number }) {
  const titleId = useId();
  const { className, style } = rise(order);
  return (
    <Card aria-labelledby={titleId} className={cn('min-[860px]:col-span-2', className)} style={style}>
      <CardHeader>
        <div className="flex flex-col gap-0.5">
          <CardTitle id={titleId}>{messages.lowStock.title}</CardTitle>
          <CardDescription>{messages.lowStock.threshold(lowStock.threshold)}</CardDescription>
        </div>
        {lowStock.items.length > 0 && (
          <Button asChild variant="link" size="sm">
            <Link to={LOW_STOCK_VARIANTS}>{messages.lowStock.seeAll}</Link>
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {lowStock.items.length === 0 ? (
          <EmptyText>{messages.lowStock.none}</EmptyText>
        ) : (
          <ul className={ROWS}>
            {lowStock.items.map((item) => (
              <li key={item.variantId}>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold">{item.productName}</span>
                  <span className="text-[13px] text-muted-foreground">{`${item.size} · ${item.color}`}</span>
                </span>
                <StatusBadge tone={STOCK_TONE[item.available === 0 ? 'OUT' : 'LOW']}>
                  {item.available === 0 ? messages.lowStock.soldOut : messages.lowStock.available(item.available)}
                </StatusBadge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** The 5 newest entries of the activity log, its own read (UC-37); `Actualizar` and the auto-refresh read it too. */
const RECENT_ACTIVITY = 5;
const RECENT_ACTIVITY_KEY = ['admin', 'activity', 'recent'] as const;

function useRecentActivity(autoRefresh: boolean) {
  return useQuery({
    queryKey: RECENT_ACTIVITY_KEY,
    queryFn: async ({ signal }) => {
      const page = await fetchActivity({ area: null, from: null, to: null }, 0, signal);
      return page.items.slice(0, RECENT_ACTIVITY);
    },
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchInterval: autoRefresh ? AUTO_REFRESH_MS : false,
  });
}

/**
 * T-E8-43: the orders waiting for their payment. The summary does not count them, so it is the first page of the order
 * list with that status; only how many there are is kept. If it fails the entry just does not show.
 */
function useAwaitingPayment(autoRefresh: boolean) {
  return useQuery({
    queryKey: ['admin', 'orders', 'awaiting-count'],
    queryFn: async ({ signal }): Promise<Awaiting> => {
      const page = await fetchOrders({ status: 'AWAITING_PAYMENT', q: null, from: null, to: null }, 0, signal);
      return { count: page.items.length, more: page.hasMore };
    },
    retry: false,
    staleTime: 0,
    refetchInterval: autoRefresh ? AUTO_REFRESH_MS : false,
  });
}

/** Today's entries by their time; older ones by day and time. */
function whenOf(occurredAt: Date, today: string): string {
  return storeDay(occurredAt) === today ? formatTime(occurredAt) : formatDateTime(occurredAt);
}

function RecentActivity({ activity, today, order }: {
  activity: ReturnType<typeof useRecentActivity>;
  today: string;
  order: number;
}) {
  const titleId = useId();
  const { className, style } = rise(order);
  return (
    <Card aria-labelledby={titleId} aria-busy={activity.isFetching} className={className} style={style}>
      <CardHeader>
        <CardTitle id={titleId}>{messages.activity.title}</CardTitle>
        {activity.data !== undefined && activity.data.length > 0 && (
          <Button asChild variant="link" size="sm">
            <Link to="/admin/actividad">{messages.activity.seeAll}</Link>
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {activity.isPending && <p className="m-0 text-sm text-muted-foreground">{messages.loading}</p>}
        {/* Only this block says so: the rest of the summary is another read (UC-33) */}
        {activity.isError && (
          <div className="flex flex-col items-start gap-2">
            <p className="m-0 text-sm">{messages.activity.loadError}</p>
            <Button size="sm" onClick={() => void activity.refetch()}>
              {esAdmin.retry}
            </Button>
          </div>
        )}
        {activity.data?.length === 0 && (
          <EmptyState picture={<LazyChibi mood="asleep" pose="cart" className="block size-20" />} title={messages.activity.none} />
        )}
        {activity.data !== undefined && activity.data.length > 0 && (
          <ul className={ROWS}>
            {activity.data.map((entry) => {
              const label = subjectLabel(entry.subject);
              return (
                <li key={entry.id}>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-sm font-semibold">{esAdmin.activityList.actions[entry.action]}</span>
                    {label !== null && <span className="text-[13px] text-muted-foreground">{label}</span>}
                  </span>
                  <time
                    dateTime={entry.occurredAt.toISOString()}
                    className="shrink-0 text-[13px] text-muted-foreground tabular-nums"
                  >
                    {whenOf(entry.occurredAt, today)}
                  </time>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function Totals({ totals, order }: { totals: Dashboard['totals']; order: number }) {
  const titleId = useId();
  const { className, style } = rise(order);
  return (
    <Card aria-labelledby={titleId} className={className} style={style}>
      <CardHeader>
        <CardTitle id={titleId}>{messages.totals.title}</CardTitle>
      </CardHeader>
      {/* UC-33: the published products and the registered customers, with how many joined this month. */}
      <CardContent className="grid grid-cols-2 gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <Figure value={formatNumber(totals.publishedProducts)} />
          <p className="m-0 text-[13px] text-muted-foreground">{messages.totals.publishedProducts}</p>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <Figure value={formatNumber(totals.customers)} />
          <p className="m-0 text-[13px] text-muted-foreground">{messages.totals.customers}</p>
          <p className="m-0 text-[13px] text-muted-foreground">
            {messages.totals.newCustomers(totals.newCustomersThisMonth)}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

/** The options menu attached to "Actualizar": a native disclosure that also closes with Escape and a tap outside it. */
function RefreshOptions({ autoRefresh, onAutoRefresh }: { autoRefresh: boolean; onAutoRefresh: (on: boolean) => void }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  const switchId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    function close() {
      if (menu.current !== null) {
        menu.current.open = false;
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        close();
        menu.current?.querySelector('summary')?.focus();
      }
    }
    function onPointer(event: PointerEvent) {
      if (event.target instanceof Node && menu.current?.contains(event.target) !== true) {
        close();
      }
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return (
    <details
      ref={menu}
      className="relative"
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
      }}
    >
      <summary
        aria-label={messages.refreshOptions}
        title={messages.refreshOptions}
        className="grid size-11 cursor-pointer list-none place-items-center rounded-md border border-input bg-card text-muted-foreground marker:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden"
      >
        <Settings aria-hidden="true" className="size-4" />
      </summary>
      <div className="absolute right-0 z-10 mt-1 w-64 rounded-md border border-border bg-card p-3 shadow-raised">
        <label htmlFor={switchId} className="flex min-h-11 cursor-pointer items-center gap-2 text-[13px] font-semibold">
          <Switch id={switchId} checked={autoRefresh} onCheckedChange={onAutoRefresh} />
          {messages.autoRefresh}
        </label>
      </div>
    </details>
  );
}

/**
 * UC-33 at /admin: the summary the back office opens on, in the look of D-E8-12. The figures are read when the page
 * opens, when the chart or the sales period changes, with "Actualizar", and every 5 minutes if the administrator
 * turned that on. One column at 360 px, three from 860 px (RNF-26).
 */
export function DashboardPage() {
  const today = useStoreDay();
  const [chart, setChart] = useState<Chart>('DAYS');
  const [period, setPeriod] = useState<SalesPeriod>('MONTH');
  const [draft, setDraft] = useState<DatesDraft>({ from: `${today.slice(0, 8)}01`, to: today });
  // The period asked for: a custom one only once its dates are valid, so a half-typed date never reaches the API.
  const [choice, setChoice] = useState<PeriodChoice>({ period: 'MONTH' });
  const [autoRefresh, setAutoRefresh] = useAutoRefresh();
  const dashboard = useDashboard(chart, choice, autoRefresh);
  const activity = useRecentActivity(autoRefresh);
  // UC-46: the card reads it on its own; "Actualizar" reads it again with the rest.
  const queryClient = useQueryClient();
  const awaiting = useAwaitingPayment(autoRefresh);
  const problem = period === 'CUSTOM' ? datesProblem(draft, today) : null;

  const choosePeriod = (next: SalesPeriod) => {
    setPeriod(next);
    if (next !== 'CUSTOM') {
      setChoice({ period: next });
    } else if (datesProblem(draft, today) === null) {
      setChoice({ period: 'CUSTOM', ...draft });
    }
  };
  const changeDates = (next: DatesDraft) => {
    setDraft(next);
    if (datesProblem(next, today) === null) {
      setChoice({ period: 'CUSTOM', ...next });
    }
  };
  const fetching = dashboard.isFetching || activity.isFetching;

  return (
    <>
      <title>{`${messages.title} · ${esAdmin.title}`}</title>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <ScreenTitle screen="summary">{messages.title}</ScreenTitle>
          <p className="m-0 text-sm text-muted-foreground">{messages.intro}</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <QuickActions />
          {/* T-E8-32: the time on the row, before "Actualizar", so the row keeps one height. */}
          <div className="flex items-center gap-2">
            {dashboard.data !== undefined && (
              <p className="m-0 text-xs text-muted-foreground tabular-nums">
                {messages.updatedAt(formatTime(new Date(dashboard.dataUpdatedAt)))}
              </p>
            )}
            <div className="flex items-center gap-1">
              {/* Focusable while it reads (aria-disabled), so a keyboard does not lose its place. */}
              <Button
                variant="secondary"
                aria-disabled={fetching}
                onClick={() => {
                  if (!fetching) {
                    void dashboard.refetch();
                    void activity.refetch();
                    void awaiting.refetch();
                    void queryClient.invalidateQueries({ queryKey: SETUP_GUIDE_KEY });
                    void queryClient.invalidateQueries({ queryKey: OPENING_KEY });
                  }
                }}
              >
                <RefreshCw aria-hidden="true" className={cn(fetching && 'motion-safe:animate-spin')} />
                {messages.refresh}
              </Button>
              {/* The 5-minute interval tucked into an options menu attached to the button (2026-11-06) */}
              <RefreshOptions autoRefresh={autoRefresh} onAutoRefresh={setAutoRefresh} />
            </div>
          </div>
        </div>
      </div>
      {/* Always mounted, so screen readers hear each change: loading, refreshing, and back to quiet. */}
      <p className="visually-hidden" role="status">
        {dashboard.isPending ? messages.loading : dashboard.isFetching ? messages.refreshing : ''}
      </p>
      {dashboard.isPending && (
        <p className="m-0 text-sm text-muted-foreground" aria-hidden="true">
          {messages.loading}
        </p>
      )}
      {dashboard.isError && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="m-0">{messages.loadError}</p>
          <Button variant="primary" onClick={() => void dashboard.refetch()}>
            {esAdmin.retry}
          </Button>
        </div>
      )}
      {dashboard.data !== undefined && (
        <Todo dashboard={dashboard.data} awaiting={awaiting.data ?? { count: 0, more: false }} />
      )}
      {/* UC-46: its own reads, so it shows and fails apart from the summary. */}
      <SetupGuideCard
        publishedProducts={dashboard.data?.totals.publishedProducts ?? (dashboard.isError ? null : undefined)}
      />
      {/* Words wrap whole here: the back office's overflow-wrap: anywhere would split figures and labels in narrow cards */}
      {dashboard.data !== undefined && (
        <div className="grid gap-4 wrap-break-word min-[860px]:grid-cols-3">
          <Sales
            sales={dashboard.data.sales}
            period={period}
            onPeriod={choosePeriod}
            draft={draft}
            onDraft={changeDates}
            problem={problem}
            today={today}
            loading={dashboard.isPlaceholderData}
            order={1}
          />
          <ChartBlock
            chart={dashboard.data.chart}
            requested={chart}
            loading={dashboard.isPlaceholderData}
            onKind={setChart}
            order={2}
          />
          {/* T-E8-43: beside the chart, over the same 30 days */}
          <BestSellers bestSellers={dashboard.data.bestSellers} order={3} />
          <RecentOrders orders={dashboard.data.recentOrders} order={4} />
          <RecentActivity activity={activity} today={today} order={5} />
          <LowStock lowStock={dashboard.data.lowStock} order={6} />
          <Totals totals={dashboard.data.totals} order={7} />
        </div>
      )}
    </>
  );
}
