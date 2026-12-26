import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, RefreshCw, Search, Users } from 'lucide-react';
import { fetchAdminCustomers, type AdminCustomer } from '../../lib/adminApi';
import {
  EmptyState,
  OrderStatusLabel,
  PaymentStatusLabel,
  TableSkeleton,
  formatDateTime,
  formatPkr,
  formatShortDate,
} from './shared';

export function CustomersView({
  brandSlug,
  refreshKey,
  onSelectOrder,
}: {
  brandSlug: string;
  refreshKey: number;
  onSelectOrder: (orderId: string) => void;
}) {
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [manualReload, setManualReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetchAdminCustomers(brandSlug)
      .then((rows) => {
        if (!active) return;
        setCustomers(rows);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load customers.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [brandSlug, refreshKey, manualReload]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.email ?? '').toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
    );
  }, [customers, search]);

  return (
    <div className="space-y-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-[12px]">
        <div>
          <h2 className="m-0 font-['DM_Serif_Text',Georgia,serif] text-[24px] font-normal tracking-[-0.01em] text-[#18181B]">
            Customers
          </h2>
          <p className="m-0 mt-[2px] text-[13px] text-[#64646E]">
            Aggregated strictly from order records. No authentication credentials, tracking tokens, or role controls are exposed.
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

      <div className="flex flex-wrap items-center gap-[10px] rounded-[10px] border border-[#E4E4E7] bg-white p-[12px]">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-[11px] top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-[#71717A]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, email, or city..."
            className="h-[36px] w-full rounded-[7px] border border-[#D4D4D8] bg-[#FAFAFB] pl-[34px] pr-[12px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749] focus:bg-white"
          />
        </div>
        <span className="font-mono text-[12px] text-[#71717A] whitespace-nowrap px-[4px] tabular-nums">
          {filtered.length} customers
        </span>
      </div>

      {error && (
        <div className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-[16px] py-[12px] text-[13px] text-[#991B1B]">
          {error}
        </div>
      )}

      <div className="rounded-[10px] border border-[#E4E4E7] bg-white">
        {loading && customers.length === 0 ? (
          <TableSkeleton rows={5} cols={6} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Users className="h-[18px] w-[18px]" />}
            title="No customer records yet"
            description="Customer summaries are generated automatically as orders are placed."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#ECECEF] bg-[#FAFAFB] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64646E]">
                  <th className="w-[36px] px-[12px] py-[11px]" />
                  <th className="px-[12px] py-[11px]">Customer</th>
                  <th className="px-[16px] py-[11px]">Contact</th>
                  <th className="px-[16px] py-[11px]">City</th>
                  <th className="px-[16px] py-[11px] text-right">Orders</th>
                  <th className="px-[16px] py-[11px] text-right">Total Spent</th>
                  <th className="px-[20px] py-[11px] text-right">Last Order</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECEF]">
                {filtered.map((customer) => {
                  const isOpen = expandedKey === customer.key;
                  return (
                    <React.Fragment key={customer.key}>
                      <tr
                        onClick={() => setExpandedKey(isOpen ? null : customer.key)}
                        className="cursor-pointer hover:bg-[#FAFAFB]"
                      >
                        <td className="px-[12px] py-[12px] text-[#71717A]">
                          {isOpen ? (
                            <ChevronDown className="h-[15px] w-[15px]" />
                          ) : (
                            <ChevronRight className="h-[15px] w-[15px]" />
                          )}
                        </td>
                        <td className="px-[12px] py-[12px]">
                          <div className="text-[13px] font-medium text-[#18181B]">
                            {customer.name}
                          </div>
                          <div className="text-[11px] text-[#71717A]">
                            {customer.isRegistered ? 'Registered account' : 'Guest checkout'}
                          </div>
                        </td>
                        <td className="px-[16px] py-[12px]">
                          <div className="font-mono text-[12px] text-[#18181B]">
                            {customer.phone}
                          </div>
                          {customer.email && (
                            <div className="text-[11px] text-[#71717A]">{customer.email}</div>
                          )}
                        </td>
                        <td className="px-[16px] py-[12px] text-[13px] text-[#52525B]">
                          {customer.city || '—'}
                        </td>
                        <td className="px-[16px] py-[12px] text-right font-mono text-[13px] text-[#18181B] tabular-nums">
                          {customer.orderCount}
                        </td>
                        <td className="px-[16px] py-[12px] text-right font-mono text-[13px] font-semibold text-[#18181B] tabular-nums whitespace-nowrap">
                          {formatPkr(customer.totalSpentPkr)}
                        </td>
                        <td className="px-[20px] py-[12px] text-right font-mono text-[12px] text-[#64646E] whitespace-nowrap">
                          {formatShortDate(customer.lastOrderAt)}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-[#FAFAFB]">
                          <td colSpan={7} className="px-[24px] py-[14px]">
                            <div className="mb-[8px] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64646E]">
                              Order History ({customer.orders.length})
                            </div>
                            <div className="divide-y divide-[#E4E4E7] rounded-[8px] border border-[#E4E4E7] bg-white">
                              {customer.orders.map((ord) => (
                                <button
                                  key={ord.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectOrder(ord.id);
                                  }}
                                  className="flex w-full flex-wrap items-center justify-between gap-[10px] border-0 bg-transparent px-[14px] py-[10px] text-left cursor-pointer hover:bg-[#F8F8F9]"
                                >
                                  <div className="flex flex-wrap items-center gap-[10px]">
                                    <span className="font-mono text-[12px] font-semibold text-[#18181B]">
                                      {ord.order_number}
                                    </span>
                                    <span className="text-[12px] text-[#64646E]">
                                      {ord.brand_name}
                                    </span>
                                    <OrderStatusLabel status={ord.status} />
                                    <PaymentStatusLabel status={ord.payment_status} />
                                  </div>
                                  <div className="flex items-center gap-[14px]">
                                    <span className="font-mono text-[12px] font-semibold text-[#18181B] tabular-nums">
                                      {formatPkr(ord.total)}
                                    </span>
                                    <span className="font-mono text-[11px] text-[#71717A]">
                                      {formatDateTime(ord.created_at)}
                                    </span>
                                  </div>
                                </button>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
