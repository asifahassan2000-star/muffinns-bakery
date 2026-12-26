import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Clock,
  RefreshCw,
  ShoppingBag,
  UtensilsCrossed,
} from 'lucide-react';
import {
  fetchAdminDashboard,
  type AdminDashboardData,
} from '../../lib/adminApi';
import {
  ADMIN_BRAND_ACCENTS,
  EmptyState,
  OrderStatusLabel,
  ORDER_STATUS_META,
  TableSkeleton,
  formatDateTime,
  formatPkr,
} from './shared';
import type { OrderStatus } from '../../lib/types';

type DateRange = 'today' | '7d' | '30d' | 'all';

const RANGE_OPTIONS: Array<{ id: DateRange; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'all', label: 'All time' },
];

const STATUS_ORDER: OrderStatus[] = [
  'pending',
  'confirmed',
  'preparing',
  'out_for_delivery',
  'delivered',
  'cancelled',
];

export function DashboardView({
  brandSlug,
  refreshKey,
  onSelectOrder,
  onNavigate,
  onSelectBrand,
}: {
  brandSlug: string;
  refreshKey: number;
  onSelectOrder: (orderId: string) => void;
  onNavigate: (tab: 'orders' | 'products' | 'brands') => void;
  onSelectBrand: (slug: string) => void;
}) {
  const [range, setRange] = useState<DateRange>('30d');
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [manualReload, setManualReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetchAdminDashboard(brandSlug, range)
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load dashboard metrics.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [brandSlug, range, refreshKey, manualReload]);

  const activeBrandLabel = ADMIN_BRAND_ACCENTS[brandSlug]?.label ?? 'All Brands';

  return (
    <div className="space-y-[20px]">
      <div className="flex flex-wrap items-center justify-between gap-[12px]">
        <div>
          <h2 className="m-0 font-['DM_Serif_Text',Georgia,serif] text-[24px] font-normal tracking-[-0.01em] text-[#18181B]">
            Overview
          </h2>
          <p className="m-0 mt-[2px] text-[13px] text-[#64646E]">
            Live orders, menu availability, and PKR revenue for {activeBrandLabel}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-[8px]">
          <div className="inline-flex rounded-[8px] border border-[#E4E4E7] bg-white p-[3px]">
            {RANGE_OPTIONS.map((opt) => {
              const active = range === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRange(opt.id)}
                  className={`h-[30px] rounded-[6px] border-0 px-[12px] text-[12px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#0E4749] text-white'
                      : 'bg-transparent text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setManualReload((n) => n + 1)}
            title="Refresh metrics"
            className="inline-flex h-[36px] items-center gap-[6px] rounded-[8px] border border-[#E4E4E7] bg-white px-[12px] text-[12px] font-medium text-[#3F3F46] whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#F4F4F5]"
          >
            <RefreshCw className={`h-[14px] w-[14px] ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-[16px] py-[12px] text-[13px] text-[#991B1B]">
          {error}
        </div>
      )}

      {/* Sales summary & primary counts */}
      <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-[10px] border border-[#E4E4E7] bg-white p-[18px]">
          <div className="text-[12px] font-medium text-[#64646E]">Gross Sales (excl. cancelled)</div>
          <div className="mt-[8px] font-mono text-[24px] font-semibold tracking-[-0.02em] text-[#18181B] tabular-nums">
            {loading && !data ? '—' : formatPkr(data?.sales.grossSales ?? 0)}
          </div>
          <div className="mt-[6px] text-[12px] text-[#71717A]">
            {loading && !data ? 'Loading...' : `${data?.orders.total ?? 0} total orders in period`}
          </div>
        </div>

        <div className="rounded-[10px] border border-[#E4E4E7] bg-white p-[18px]">
          <div className="text-[12px] font-medium text-[#64646E]">Collected Revenue (Paid)</div>
          <div className="mt-[8px] font-mono text-[24px] font-semibold tracking-[-0.02em] text-[#166534] tabular-nums">
            {loading && !data ? '—' : formatPkr(data?.sales.collectedSales ?? 0)}
          </div>
          <div className="mt-[6px] text-[12px] text-[#71717A]">
            Average order: <span className="font-mono tabular-nums">{loading && !data ? '—' : formatPkr(data?.sales.averageOrderValue ?? 0)}</span>
          </div>
        </div>

        <div className="rounded-[10px] border border-[#E4E4E7] bg-white p-[18px]">
          <div className="text-[12px] font-medium text-[#64646E]">Pending Orders</div>
          <div className="mt-[8px] font-mono text-[24px] font-semibold tracking-[-0.02em] text-[#92400E] tabular-nums">
            {loading && !data ? '—' : (data?.orders.pending ?? 0)}
          </div>
          <div className="mt-[6px] text-[12px] text-[#71717A]">
            {loading && !data ? 'Loading...' : `${data?.orders.preparing ?? 0} preparing · ${data?.orders.out_for_delivery ?? 0} dispatched`}
          </div>
        </div>

        <div className="rounded-[10px] border border-[#E4E4E7] bg-white p-[18px]">
          <div className="text-[12px] font-medium text-[#64646E]">Menu Catalog</div>
          <div className="mt-[8px] font-mono text-[24px] font-semibold tracking-[-0.02em] text-[#18181B] tabular-nums">
            {loading && !data ? '—' : (data?.products.total ?? 0)}
          </div>
          <div className="mt-[6px] text-[12px] text-[#71717A]">
            {loading && !data
              ? 'Loading...'
              : `${data?.products.available ?? 0} available · ${data?.products.unavailable ?? 0} unavailable`}
          </div>
        </div>
      </div>

      {/* Order status strip */}
      <div className="rounded-[10px] border border-[#E4E4E7] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-[8px] border-b border-[#ECECEF] px-[20px] py-[14px]">
          <h3 className="m-0 text-[14px] font-semibold text-[#18181B]">Orders by Status</h3>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="inline-flex items-center gap-[4px] border-0 bg-transparent p-0 text-[12px] font-medium text-[#0E4749] cursor-pointer hover:underline"
          >
            <span>Open orders queue</span>
            <ArrowRight className="h-[13px] w-[13px]" />
          </button>
        </div>
        <div className="grid grid-cols-2 divide-y divide-[#ECECEF] sm:grid-cols-3 sm:divide-y-0 lg:grid-cols-6 lg:divide-x">
          {STATUS_ORDER.map((status) => {
            const meta = ORDER_STATUS_META[status];
            const count = data?.orders[status] ?? 0;
            const total = data?.orders.total ?? 0;
            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            return (
              <div key={status} className="px-[18px] py-[16px]">
                <div className="flex items-center justify-between gap-[6px]">
                  <span className="text-[12px] font-medium" style={{ color: meta.text }}>
                    {meta.label}
                  </span>
                  <span className="font-mono text-[11px] text-[#71717A] tabular-nums">{pct}%</span>
                </div>
                <div className="mt-[6px] font-mono text-[22px] font-semibold text-[#18181B] tabular-nums">
                  {loading && !data ? '—' : count}
                </div>
                <div className="mt-[8px] h-[4px] w-full overflow-hidden rounded-full bg-[#EFEFF1]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${pct}%`, backgroundColor: meta.text }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Brand-wise summary & Recent Activity */}
      <div className="grid grid-cols-1 gap-[18px] xl:grid-cols-3">
        <div className="rounded-[10px] border border-[#E4E4E7] bg-white xl:col-span-2">
          <div className="flex items-center justify-between border-b border-[#ECECEF] px-[20px] py-[14px]">
            <h3 className="m-0 text-[14px] font-semibold text-[#18181B]">Brand Summary</h3>
            <button
              type="button"
              onClick={() => onNavigate('brands')}
              className="inline-flex items-center gap-[4px] border-0 bg-transparent p-0 text-[12px] font-medium text-[#0E4749] cursor-pointer hover:underline"
            >
              <span>Manage brands</span>
              <ArrowRight className="h-[13px] w-[13px]" />
            </button>
          </div>

          {loading && !data ? (
            <TableSkeleton rows={3} cols={5} />
          ) : !data || data.brandSummary.length === 0 ? (
            <EmptyState
              icon={<UtensilsCrossed className="h-[18px] w-[18px]" />}
              title="No brand data available"
              description="Active brands will appear here once configured in the database."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#ECECEF] bg-[#FAFAFB] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64646E]">
                    <th className="px-[20px] py-[10px]">Brand</th>
                    <th className="px-[16px] py-[10px] text-right">Orders</th>
                    <th className="px-[16px] py-[10px] text-right">Pending</th>
                    <th className="px-[16px] py-[10px] text-right">Products</th>
                    <th className="px-[20px] py-[10px] text-right">Sales (PKR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECECEF]">
                  {data.brandSummary.map((b) => {
                    const accent = ADMIN_BRAND_ACCENTS[b.slug];
                    return (
                      <tr
                        key={b.brandId}
                        onClick={() => onSelectBrand(b.slug)}
                        className="cursor-pointer transition-colors hover:bg-[#FAFAFB]"
                      >
                        <td className="px-[20px] py-[12px]">
                          <div className="flex items-center gap-[10px]">
                            <div
                              className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[6px] p-[4px]"
                              style={{ backgroundColor: accent?.bg ?? '#F4F4F5' }}
                            >
                              {accent?.logo && (
                                <img
                                  src={accent.logo}
                                  alt={b.name}
                                  className="h-full w-full object-contain"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-[13px] font-medium text-[#18181B]">
                                {b.name}
                              </div>
                              <div className="truncate text-[11px] text-[#71717A]">{b.slug}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-[16px] py-[12px] text-right font-mono text-[13px] text-[#18181B] tabular-nums">
                          {b.orders}
                        </td>
                        <td className="px-[16px] py-[12px] text-right font-mono text-[13px] tabular-nums">
                          <span className={b.pending > 0 ? 'font-semibold text-[#92400E]' : 'text-[#71717A]'}>
                            {b.pending}
                          </span>
                        </td>
                        <td className="px-[16px] py-[12px] text-right font-mono text-[13px] text-[#52525B] tabular-nums">
                          {b.products}
                        </td>
                        <td className="px-[20px] py-[12px] text-right font-mono text-[13px] font-medium text-[#18181B] tabular-nums">
                          {formatPkr(b.salesPkr)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-[10px] border border-[#E4E4E7] bg-white">
          <div className="border-b border-[#ECECEF] px-[20px] py-[14px]">
            <h3 className="m-0 text-[14px] font-semibold text-[#18181B]">Recent Activity</h3>
          </div>
          {loading && !data ? (
            <TableSkeleton rows={4} cols={2} />
          ) : !data || data.recentActivity.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-[18px] w-[18px]" />}
              title="No status updates yet"
              description="Order status changes recorded by Express will appear here."
            />
          ) : (
            <div className="divide-y divide-[#ECECEF]">
              {data.recentActivity.slice(0, 7).map((item) => {
                const orderNum = item.orders?.order_number ?? 'Order';
                const statusMeta = ORDER_STATUS_META[item.new_status] ?? ORDER_STATUS_META.pending;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectOrder(item.order_id)}
                    className="block w-full border-0 bg-transparent px-[20px] py-[12px] text-left cursor-pointer hover:bg-[#FAFAFB]"
                  >
                    <div className="flex items-center justify-between gap-[8px]">
                      <span className="font-mono text-[12px] font-semibold text-[#18181B]">
                        {orderNum}
                      </span>
                      <span
                        className="text-[11px] font-medium whitespace-nowrap"
                        style={{ color: statusMeta.text }}
                      >
                        {statusMeta.label}
                      </span>
                    </div>
                    {item.note && (
                      <div className="mt-[2px] truncate text-[12px] text-[#52525B]">{item.note}</div>
                    )}
                    <div className="mt-[3px] flex items-center justify-between gap-[8px] text-[11px] text-[#71717A]">
                      <span className="truncate">{item.orders?.brands?.name ?? 'Muffinns'}</span>
                      <span className="shrink-0 font-mono">{formatDateTime(item.created_at)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recent orders table */}
      <div className="rounded-[10px] border border-[#E4E4E7] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-[8px] border-b border-[#ECECEF] px-[20px] py-[14px]">
          <h3 className="m-0 text-[14px] font-semibold text-[#18181B]">Recent Orders</h3>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="inline-flex items-center gap-[4px] border-0 bg-transparent p-0 text-[12px] font-medium text-[#0E4749] cursor-pointer hover:underline"
          >
            <span>View all orders</span>
            <ArrowRight className="h-[13px] w-[13px]" />
          </button>
        </div>

        {loading && !data ? (
          <TableSkeleton rows={5} cols={6} />
        ) : !data || data.recentOrders.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="h-[18px] w-[18px]" />}
            title="No orders in this period"
            description="When customers submit Cash on Delivery orders, they will show up here immediately."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#ECECEF] bg-[#FAFAFB] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64646E]">
                  <th className="px-[20px] py-[10px]">Order</th>
                  <th className="px-[16px] py-[10px]">Customer</th>
                  <th className="px-[16px] py-[10px]">Brand</th>
                  <th className="px-[16px] py-[10px]">Status</th>
                  <th className="px-[16px] py-[10px] text-right">Total</th>
                  <th className="px-[20px] py-[10px] text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECEF]">
                {data.recentOrders.map((order) => (
                  <tr
                    key={order.id}
                    onClick={() => onSelectOrder(order.id)}
                    className="cursor-pointer transition-colors hover:bg-[#FAFAFB]"
                  >
                    <td className="px-[20px] py-[12px] font-mono text-[13px] font-medium text-[#18181B] whitespace-nowrap">
                      {order.order_number}
                    </td>
                    <td className="px-[16px] py-[12px]">
                      <div className="text-[13px] font-medium text-[#18181B]">{order.customer_name}</div>
                      <div className="font-mono text-[11px] text-[#71717A]">{order.customer_phone}</div>
                    </td>
                    <td className="px-[16px] py-[12px] text-[13px] text-[#52525B] whitespace-nowrap">
                      {order.brands?.name ?? '—'}
                    </td>
                    <td className="px-[16px] py-[12px]">
                      <OrderStatusLabel status={order.status} />
                    </td>
                    <td className="px-[16px] py-[12px] text-right font-mono text-[13px] font-medium text-[#18181B] tabular-nums whitespace-nowrap">
                      {formatPkr(order.total)}
                    </td>
                    <td className="px-[20px] py-[12px] text-right font-mono text-[12px] text-[#64646E] whitespace-nowrap">
                      {formatDateTime(order.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
