import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ListSkeleton } from '../../components/ui/Skeleton.tsx';
import { esAdmin } from '../../i18n/esAdmin.ts';
import { formatMoney } from '../../i18n/formatMoney.ts';
import { scaleOf } from './chartScale.ts';
import { SalesChart } from './SalesChart.tsx';

const messages = esAdmin.dashboard.chart;
const points = [
  { period: '2026-10-14', amountCents: 500_000, orders: 1 },
  { period: '2026-10-15', amountCents: 1_200_000, orders: 3 },
];

describe('the sales chart (UC-33, T-E8-26)', () => {
  it('given sales, when the chart shows, then three guide lines carry round amounts, the top one above the best day, and today is marked (T-E8-43)', () => {
    const { container } = render(<SalesChart kind="DAYS" points={points} />);

    expect(scaleOf(1_200_000)).toEqual({ top: 1_200_000, lines: [400_000, 800_000, 1_200_000] });
    expect(container.querySelectorAll('line')).toHaveLength(3);
    for (const amount of [400_000, 800_000, 1_200_000]) {
      expect(container.textContent).toContain(formatMoney(amount));
    }
    expect(screen.getByText(messages.today)).toBeInTheDocument();
    expect(container.querySelector('[data-today]')).toBeInTheDocument();
  });

  it('given any highest amount, when the scale is worked out, then its top is at or above it', () => {
    for (const highest of [1, 99_999, 1_234_567, 8_910_111, 99_999_999]) {
      expect(scaleOf(highest).top).toBeGreaterThanOrEqual(highest);
    }
  });

  it('given the table for screen readers, when the chart shows, then the box around it is what hides it, caption included (T-E8-43)', () => {
    render(<SalesChart kind="DAYS" points={points} />);

    const table = screen.getByRole('table', { name: messages.tableCaption('DAYS') });
    expect(table).not.toHaveClass('visually-hidden');
    expect(table.parentElement).toHaveClass('visually-hidden');
  });

  it('given a day hovered or tapped, when the pointer is on its column, then a tooltip says its day, amount and orders, and leaves with the mouse (T-E8-43)', async () => {
    const { container } = render(<SalesChart kind="DAYS" points={points} />);
    const tooltip = () => container.querySelector('[data-tooltip]');
    expect(tooltip()).toBeNull();

    await userEvent.hover(container.querySelectorAll('[data-column]')[1] as Element);

    expect(tooltip()?.textContent).toBe(`15 oct${formatMoney(1_200_000)}3 pedidos`);
    fireEvent.pointerLeave(screen.getByRole('slider'), { pointerType: 'mouse' });
    expect(tooltip()).toBeNull();
  });

  it('given the keyboard, when it reaches the chart and moves with the arrows, then each day is read; Escape closes the tooltip (T-E8-43)', async () => {
    const { container } = render(<SalesChart kind="DAYS" points={points} />);

    await userEvent.tab();
    const plot = screen.getByRole('slider', { name: messages.tableCaption('DAYS') });
    expect(plot).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');

    expect(plot).toHaveAttribute('aria-valuetext', messages.reading('14 oct', formatMoney(500_000), '1 pedido'));
    expect(container.querySelector('[data-tooltip]')).toHaveTextContent('14 oct');
    await userEvent.keyboard('{Escape}');
    expect(container.querySelector('[data-tooltip]')).toBeNull();
  });

  it('given no sale, when the chart shows, then there is no scale, only the empty state', () => {
    render(<SalesChart kind="DAYS" points={points.map((point) => ({ ...point, amountCents: 0 }))} />);

    expect(screen.getByText(messages.empty)).toBeInTheDocument();
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
  });
});

describe('the list skeleton (T-E8-26)', () => {
  it('given a list loading, when it shows, then screen readers get the loading status and the blocks are hidden', () => {
    const { container } = render(<ListSkeleton rows={3} />);

    expect(screen.getByRole('status')).toHaveTextContent(esAdmin.loading);
    expect(container.querySelectorAll('li')).toHaveLength(3);
    expect(container.querySelector('ul')).toHaveAttribute('aria-hidden', 'true');
  });
});
