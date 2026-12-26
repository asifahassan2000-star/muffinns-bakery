import React, { useEffect, useMemo, useState } from 'react';
import {
  Loader2,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import {
  fetchAdminOrders,
  updateAdminOrderStatus,
  type AdminOrder,
} from '../../lib/adminApi';
import type { OrderStatus, PaymentStatus } from '../../lib/types';
import {
  ADMIN_BRAND_ACCENTS,
  ALLOWED_ADMIN_TRANSITIONS,
  EmptyState,
  ORDER_STATUS_META,
  OrderStatusLabel,
  PaymentStatusLabel,
  TableSkeleton,
  formatDateTime,
  formatPkr,
} from './shared';

const STATUS_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All statuses' },
  { id: 'pending', label: 'Pending' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'preparing', label: 'Preparing' },
  { id: 'out_for_delivery', label: 'Dispatched' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
];

const DATE_FILTERS = [
  { id: 'all', label: 'All dates' },
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
] as const;

export function OrdersView({
  brandSlug,
  refreshKey,
  initialSelectedOrderId,
  onClearSelectedOrderId,
  onOrderUpdated,
}: {
  brandSlug: string;
  refreshKey: number;
  initialSelectedOrderId?: string | null;
  onClearSelectedOrderId?: () => void;
  onOrderUpdated?: () => void;
}) {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [manualReload, setManualReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetchAdminOrders({ brandSlug, status: statusFilter, limit: 250 })
      .then((rows) => {
        if (!active) return;
        setOrders(rows);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Could not load orders.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [brandSlug, statusFilter, refreshKey, manualReload]);

  useEffect(() => {
    if (initialSelectedOrderId) {
      setSelectedId(initialSelectedOrderId);
      onClearSelectedOrderId?.();
    }
  }, [initialSelectedOrderId, onClearSelectedOrderId]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    const cutoff =
      dateFilter === 'today'
        ? (() => {
            const d = new Date();
            d.setHours(0, 0, 0, 0);
            return d.getTime();
          })()
        : dateFilter === '7d'
          ? now - 7 * 86400_000
          : dateFilter === '30d'
            ? now - 30 * 86400_000
            : null;

    return orders.filter((order) => {
      if (cutoff !== null) {
        const ts = new Date(order.created_at).getTime();
        if (Number.isNaN(ts) || ts < cutoff) return false;
      }
      if (!q) return true;
      return (
        order.order_number.toLowerCase().includes(q) ||
        order.customer_name.toLowerCase().includes(q) ||
        order.customer_phone.toLowerCase().includes(q)
      );
    });
  }, [orders, search, dateFilter]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedId) ?? null,
    [orders, selectedId]
  );

  function handleUpdated(updated: AdminOrder) {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)));
    onOrderUpdated?.();
  }

  return (
    <div className="space-y-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-[12px]">
        <div>
          <h2 className="m-0 font-['DM_Serif_Text',Georgia,serif] text-[24px] font-normal tracking-[-0.01em] text-[#18181B]">
            Orders
          </h2>
          <p className="m-0 mt-[2px] text-[13px] text-[#64646E]">
            Review customer orders, inspect delivery notes, and apply verified status updates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setManualReload((n) => n + 1)}
          className="inline-flex h-[36px] items-center gap-[6px] rounded-[8px] border border-[#E4E4E7] bg-white px-[12px] text-[12px] font-medium text-[#3F3F46] whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#F4F4F5]"
        >
          <RefreshCw className={`h-[14px] w-[14px] ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filters toolbar */}
      <div className="flex flex-wrap items-center gap-[10px] rounded-[10px] border border-[#E4E4E7] bg-white p-[12px]">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-[11px] top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-[#71717A]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order number or customer name..."
            className="h-[36px] w-full rounded-[7px] border border-[#D4D4D8] bg-[#FAFAFB] pl-[34px] pr-[12px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749] focus:bg-white"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter orders by status"
          className="h-[36px] rounded-[7px] border border-[#D4D4D8] bg-white px-[10px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
        >
          {STATUS_FILTERS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>

        <select
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value as 'all' | 'today' | '7d' | '30d')}
          aria-label="Filter orders by date"
          className="h-[36px] rounded-[7px] border border-[#D4D4D8] bg-white px-[10px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
        >
          {DATE_FILTERS.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>

        <span className="font-mono text-[12px] text-[#71717A] whitespace-nowrap px-[4px] tabular-nums">
          {filteredOrders.length} shown
        </span>
      </div>

      {error && (
        <div className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-[16px] py-[12px] text-[13px] text-[#991B1B]">
          {error}
        </div>
      )}

      {/* Orders table */}
      <div className="rounded-[10px] border border-[#E4E4E7] bg-white">
        {loading && orders.length === 0 ? (
          <TableSkeleton rows={6} cols={7} />
        ) : filteredOrders.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="h-[18px] w-[18px]" />}
            title="No matching orders"
            description="Orders placed across Muffinns brands will appear here once they match your current filters."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#ECECEF] bg-[#FAFAFB] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64646E]">
                  <th className="px-[20px] py-[11px]">Order</th>
                  <th className="px-[16px] py-[11px]">Customer</th>
                  <th className="px-[16px] py-[11px]">Brand</th>
                  <th className="px-[16px] py-[11px]">Payment</th>
                  <th className="px-[16px] py-[11px]">Status</th>
                  <th className="px-[16px] py-[11px] text-right">Total</th>
                  <th className="px-[20px] py-[11px] text-right">Placed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECEF]">
                {filteredOrders.map((order) => {
                  const active = order.id === selectedId;
                  return (
                    <tr
                      key={order.id}
                      onClick={() => setSelectedId(order.id)}
                      className={`cursor-pointer transition-colors ${
                        active ? 'bg-[#F0F7F7]' : 'hover:bg-[#FAFAFB]'
                      }`}
                    >
                      <td className="px-[20px] py-[12px] font-mono text-[13px] font-semibold text-[#18181B] whitespace-nowrap">
                        {order.order_number}
                      </td>
                      <td className="px-[16px] py-[12px]">
                        <div className="text-[13px] font-medium text-[#18181B]">
                          {order.customer_name}
                        </div>
                        <div className="font-mono text-[11px] text-[#71717A]">
                          {order.customer_phone}
                        </div>
                      </td>
                      <td className="px-[16px] py-[12px] text-[13px] text-[#52525B] whitespace-nowrap">
                        {order.brands?.name ?? '—'}
                      </td>
                      <td className="px-[16px] py-[12px]">
                        <PaymentStatusLabel status={order.payment_status} />
                      </td>
                      <td className="px-[16px] py-[12px]">
                        <OrderStatusLabel status={order.status} />
                      </td>
                      <td className="px-[16px] py-[12px] text-right font-mono text-[13px] font-semibold text-[#18181B] tabular-nums whitespace-nowrap">
                        {formatPkr(order.total)}
                      </td>
                      <td className="px-[20px] py-[12px] text-right font-mono text-[12px] text-[#64646E] whitespace-nowrap">
                        {formatDateTime(order.created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Slide-over detail drawer */}
      {selectedOrder && (
        <OrderDetailDrawer
          order={selectedOrder}
          onClose={() => setSelectedId(null)}
          onUpdated={handleUpdated}
        />
      )}
    </div>
  );
}

function OrderDetailDrawer({
  order,
  onClose,
  onUpdated,
}: {
  order: AdminOrder;
  onClose: () => void;
  onUpdated: (order: AdminOrder) => void;
}) {
  const allowedNext = ALLOWED_ADMIN_TRANSITIONS[order.status] ?? [order.status];
  const [nextStatus, setNextStatus] = useState<OrderStatus>(order.status);
  const [nextPayment, setNextPayment] = useState<PaymentStatus>(order.payment_status);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setNextStatus(order.status);
    setNextPayment(order.payment_status);
    setNote('');
    setError(null);
    setSuccess(null);
  }, [order.id, order.status, order.payment_status]);

  const brandAccent = ADMIN_BRAND_ACCENTS[order.brands?.slug ?? 'all'];
  const history = [...(order.order_status_history ?? [])].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await updateAdminOrderStatus(order.id, {
        status: nextStatus,
        paymentStatus: nextPayment,
        note: note.trim() || undefined,
      });
      onUpdated(updated);
      setNote('');
      setSuccess('Order updated and audit history recorded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update order.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[10200] flex justify-end bg-black/40 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Order ${order.order_number}`}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-[520px] flex-col bg-white shadow-[-10px_0_40px_rgba(0,0,0,0.16)]"
      >
        <div className="flex items-start justify-between gap-[12px] border-b border-[#E4E4E7] px-[24px] py-[18px]">
          <div>
            <div className="flex flex-wrap items-center gap-[10px]">
              <h3 className="m-0 font-mono text-[18px] font-semibold text-[#18181B]">
                {order.order_number}
              </h3>
              <OrderStatusLabel status={order.status} />
            </div>
            <div className="mt-[4px] flex flex-wrap items-center gap-[8px] text-[12px] text-[#64646E]">
              <span style={{ color: brandAccent?.color ?? '#52525B' }} className="font-medium">
                {order.brands?.name ?? 'Muffinns'}
              </span>
              <span>·</span>
              <span className="font-mono">{formatDateTime(order.created_at)}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order details"
            className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[7px] border border-[#E4E4E7] bg-white text-[#52525B] cursor-pointer hover:bg-[#F4F4F5]"
          >
            <X className="h-[16px] w-[16px]" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-[24px] py-[20px] space-y-[22px]">
          {/* Customer details */}
          <section>
            <h4 className="m-0 mb-[10px] text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64646E]">
              Customer & Delivery
            </h4>
            <div className="space-y-[8px] rounded-[8px] border border-[#E4E4E7] bg-[#FAFAFB] p-[14px] text-[13px]">
              <div className="font-semibold text-[#18181B]">{order.customer_name}</div>
              <div className="flex items-center gap-[8px] text-[#3F3F46]">
                <Phone className="h-[14px] w-[14px] shrink-0 text-[#71717A]" />
                <span className="font-mono">{order.customer_phone}</span>
              </div>
              {order.customer_email && (
                <div className="text-[#52525B]">{order.customer_email}</div>
              )}
              <div className="flex items-start gap-[8px] text-[#3F3F46]">
                <MapPin className="mt-[2px] h-[14px] w-[14px] shrink-0 text-[#71717A]" />
                <span>
                  {order.delivery_address}
                  {order.delivery_city ? `, ${order.delivery_city}` : ''}
                </span>
              </div>
              {order.notes && (
                <div className="mt-[8px] border-t border-[#E4E4E7] pt-[8px] text-[12px] text-[#52525B]">
                  <span className="font-medium text-[#18181B]">Note:</span> {order.notes}
                </div>
              )}
            </div>
          </section>

          {/* Items */}
          <section>
            <h4 className="m-0 mb-[10px] text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64646E]">
              Ordered Items
            </h4>
            <div className="divide-y divide-[#ECECEF] rounded-[8px] border border-[#E4E4E7]">
              {(order.order_items ?? []).map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-[12px] px-[14px] py-[10px] text-[13px]">
                  <div className="min-w-0">
                    <div className="font-medium text-[#18181B]">
                      {item.quantity} × {item.product_name_snapshot}
                    </div>
                    <div className="font-mono text-[11px] text-[#71717A]">
                      {formatPkr(item.unit_price_snapshot)} each
                    </div>
                  </div>
                  <div className="shrink-0 font-mono font-medium text-[#18181B] tabular-nums">
                    {formatPkr(item.line_total)}
                  </div>
                </div>
              ))}
              <div className="space-y-[4px] bg-[#FAFAFB] px-[14px] py-[12px] text-[13px]">
                <div className="flex justify-between text-[#52525B]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatPkr(order.subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#52525B]">
                  <span>Delivery fee</span>
                  <span className="font-mono tabular-nums">{formatPkr(order.delivery_fee)}</span>
                </div>
                <div className="flex justify-between border-t border-[#E4E4E7] pt-[6px] text-[14px] font-semibold text-[#18181B]">
                  <span>Total (Cash on Delivery)</span>
                  <span className="font-mono tabular-nums">{formatPkr(order.total)}</span>
                </div>
              </div>
            </div>
          </section>

          {/* Status update form (Express-only) */}
          <section>
            <h4 className="m-0 mb-[10px] text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64646E]">
              Update Order Status
            </h4>
            <form onSubmit={handleSave} className="space-y-[12px] rounded-[8px] border border-[#E4E4E7] p-[14px]">
              <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2">
                <label className="block">
                  <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
                    Order status
                  </span>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                    className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] bg-white px-[10px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
                  >
                    {allowedNext.map((st) => (
                      <option key={st} value={st}>
                        {ORDER_STATUS_META[st]?.label ?? st}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
                    Payment status
                  </span>
                  <select
                    value={nextPayment}
                    onChange={(e) => setNextPayment(e.target.value as PaymentStatus)}
                    className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] bg-white px-[10px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
                  >
                    <option value="unpaid">Unpaid (COD)</option>
                    <option value="paid">Paid</option>
                    <option value="refunded">Refunded</option>
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
                  Status note (optional)
                </span>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={300}
                  placeholder="e.g. Dispatched with rider, or cash collected at doorstep"
                  className="w-full rounded-[7px] border border-[#D4D4D8] px-[10px] py-[8px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
                />
              </label>

              {error && (
                <div className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-[10px] py-[8px] text-[12px] text-[#991B1B]">
                  {error}
                </div>
              )}
              {success && (
                <div className="rounded-[6px] border border-[#BBF7D0] bg-[#F0FDF4] px-[10px] py-[8px] text-[12px] text-[#166534]">
                  {success}
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-[38px] w-full items-center justify-center gap-[8px] rounded-[7px] border-0 bg-[#0E4749] px-[16px] text-[13px] font-semibold text-white cursor-pointer hover:bg-[#0B393B] disabled:opacity-60"
              >
                {saving && <Loader2 className="h-[14px] w-[14px] animate-spin" />}
                <span>Save Status Update</span>
              </button>
              <p className="m-0 text-[11px] text-[#71717A]">
                All status transitions and payment changes are verified by the Express backend and logged in audit history.
              </p>
            </form>
          </section>

          {/* Status history */}
          <section>
            <h4 className="m-0 mb-[10px] text-[12px] font-semibold uppercase tracking-[0.04em] text-[#64646E]">
              Status History
            </h4>
            {history.length === 0 ? (
              <p className="m-0 text-[13px] text-[#71717A]">No history records found.</p>
            ) : (
              <div className="divide-y divide-[#ECECEF] rounded-[8px] border border-[#E4E4E7]">
                {history.map((entry) => (
                  <div key={entry.id} className="px-[14px] py-[10px]">
                    <div className="flex items-center justify-between gap-[8px]">
                      <span className="text-[13px] font-medium text-[#18181B]">
                        {entry.previous_status
                          ? `${ORDER_STATUS_META[entry.previous_status]?.label ?? entry.previous_status} → `
                          : ''}
                        {ORDER_STATUS_META[entry.new_status]?.label ?? entry.new_status}
                      </span>
                      <span className="font-mono text-[11px] text-[#71717A]">
                        {formatDateTime(entry.created_at)}
                      </span>
                    </div>
                    {entry.note && (
                      <div className="mt-[3px] text-[12px] text-[#52525B]">{entry.note}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
