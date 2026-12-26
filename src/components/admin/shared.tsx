import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Package,
  Truck,
  XCircle,
} from 'lucide-react';
import { formatMoney, type OrderStatus, type PaymentStatus } from '../../lib/types';

export const ADMIN_BRAND_ACCENTS: Record<
  string,
  { color: string; bg: string; label: string; logo: string }
> = {
  all: {
    color: '#0E4749',
    bg: '#F0F7F7',
    label: 'All Brands',
    logo: '/assets/aistudio/muffinns_wordmark_transparent.png',
  },
  'muffins-sweets-bakers': {
    color: '#7A2E25',
    bg: '#FAF4E8',
    label: 'Muffinns Sweets & Bakers',
    logo: '/assets/aistudio/muffinns_bakery_basket_transparent.png',
  },
  'muffins-cafe-grill': {
    color: '#A32834',
    bg: '#FDF3F4',
    label: 'Muffinns Caffee & Grill',
    logo: '/assets/aistudio/muffinns_cafe_grill_emblem_transparent.png',
  },
  'papas-kitchen': {
    color: '#FF3B19',
    bg: '#FFF4F1',
    label: "Papa's Kitchen",
    logo: '/assets/aistudio/papas-kitchen-logo.png',
  },
};

export function formatPkr(amount: number): string {
  return formatMoney(Number(amount) || 0, 'PKR');
}

export function isSafeImageUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-PK', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-PK', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; text: string; bg: string; border: string }
> = {
  pending: { label: 'Pending', text: '#92400E', bg: '#FFFBEB', border: '#FDE68A' },
  confirmed: { label: 'Confirmed', text: '#1E40AF', bg: '#EFF6FF', border: '#BFDBFE' },
  preparing: { label: 'Preparing', text: '#9A3412', bg: '#FFF7ED', border: '#FED7AA' },
  out_for_delivery: { label: 'Dispatched', text: '#075985', bg: '#F0F9FF', border: '#BAE6FD' },
  delivered: { label: 'Delivered', text: '#166534', bg: '#F0FDF4', border: '#BBF7D0' },
  cancelled: { label: 'Cancelled', text: '#991B1B', bg: '#FEF2F2', border: '#FECACA' },
};

export const ALLOWED_ADMIN_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['pending', 'confirmed', 'preparing', 'cancelled'],
  confirmed: ['confirmed', 'preparing', 'out_for_delivery', 'cancelled'],
  preparing: ['preparing', 'out_for_delivery', 'delivered', 'cancelled'],
  out_for_delivery: ['out_for_delivery', 'delivered', 'cancelled'],
  delivered: ['delivered'],
  cancelled: ['cancelled'],
};

export function OrderStatusLabel({ status }: { status: OrderStatus }) {
  const meta = ORDER_STATUS_META[status] ?? ORDER_STATUS_META.pending;
  const Icon =
    status === 'delivered'
      ? CheckCircle2
      : status === 'cancelled'
        ? XCircle
        : status === 'out_for_delivery'
          ? Truck
          : status === 'preparing' || status === 'confirmed'
            ? Package
            : Clock;

  return (
    <span
      style={{ color: meta.text, backgroundColor: meta.bg, borderColor: meta.border }}
      className="inline-flex items-center gap-[5px] rounded-[6px] border px-[8px] py-[3px] text-[12px] font-medium whitespace-nowrap"
    >
      <Icon className="h-[13px] w-[13px] shrink-0" />
      <span>{meta.label}</span>
    </span>
  );
}

export function PaymentStatusLabel({ status }: { status: PaymentStatus }) {
  const text =
    status === 'paid' ? 'Paid' : status === 'refunded' ? 'Refunded' : 'Unpaid (COD)';
  const color =
    status === 'paid' ? '#166534' : status === 'refunded' ? '#9A3412' : '#52525B';
  return (
    <span style={{ color }} className="text-[12px] font-medium whitespace-nowrap">
      {text}
    </span>
  );
}

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-[#ECECEF]">
      {Array.from({ length: rows }).map((_, rIdx) => (
        <div key={rIdx} className="grid gap-[12px] px-[20px] py-[14px]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((__, cIdx) => (
            <div key={cIdx} className="h-[14px] animate-pulse rounded bg-[#EFEFF1]" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-[24px] py-[56px] text-center">
      <div className="mb-[12px] flex h-[44px] w-[44px] items-center justify-center rounded-[10px] border border-[#E4E4E7] bg-[#F8F8F9] text-[#52525B]">
        {icon}
      </div>
      <h3 className="m-0 text-[15px] font-semibold text-[#18181B]">{title}</h3>
      <p className="m-0 mt-[6px] max-w-[380px] text-[13px] leading-[1.5] text-[#64646E]">
        {description}
      </p>
      {action && <div className="mt-[16px]">{action}</div>}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = false,
  isBusy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  isBusy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[10500] flex items-center justify-center bg-black/45 p-[16px] backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={() => {
        if (!isBusy) onCancel();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[420px] rounded-[10px] border border-[#E4E4E7] bg-white p-[24px] shadow-[0_20px_50px_rgba(0,0,0,0.2)]"
      >
        <div className="flex items-start gap-[12px]">
          <div
            className={`flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[8px] ${
              destructive ? 'bg-[#FEF2F2] text-[#991B1B]' : 'bg-[#F0F7F7] text-[#0E4749]'
            }`}
          >
            <AlertTriangle className="h-[18px] w-[18px]" />
          </div>
          <div>
            <h3 className="m-0 text-[16px] font-semibold text-[#18181B]">{title}</h3>
            <p className="m-0 mt-[6px] text-[13px] leading-[1.5] text-[#52525B]">{message}</p>
          </div>
        </div>

        <div className="mt-[22px] flex items-center justify-end gap-[10px]">
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            className="h-[38px] rounded-[7px] border border-[#D4D4D8] bg-white px-[16px] text-[13px] font-medium text-[#18181B] hover:bg-[#F4F4F5] cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={onConfirm}
            className={`inline-flex h-[38px] items-center gap-[6px] rounded-[7px] border-0 px-[16px] text-[13px] font-semibold text-white cursor-pointer disabled:opacity-60 ${
              destructive
                ? 'bg-[#A32834] hover:bg-[#8B1F2A]'
                : 'bg-[#0E4749] hover:bg-[#0B393B]'
            }`}
          >
            {isBusy && <Loader2 className="h-[14px] w-[14px] animate-spin" />}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
