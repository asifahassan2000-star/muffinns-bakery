import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Package,
  Search,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import {
  getBrandTheme,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../lib/config';
import { lookupGuestOrder, validateTrackingForm } from '../lib/orderApi';
import {
  formatMoney,
  type BrandSlug,
  type OrderTrackingResponse,
} from '../lib/types';

interface OrderTrackingModalProps {
  isOpen: boolean;
  brandSlug: BrandSlug | null;
  onClose: () => void;
}

const STATUS_SEQUENCE = [
  'pending',
  'confirmed',
  'preparing',
  'out_for_delivery',
  'delivered',
] as const;

function StatusIcon({ status }: { status: string }) {
  if (status === 'delivered') return <CheckCircle2 className="h-[18px] w-[18px] text-[#0f766e]" />;
  if (status === 'cancelled') return <XCircle className="h-[18px] w-[18px] text-[#8F222D]" />;
  if (status === 'out_for_delivery') return <Truck className="h-[18px] w-[18px] text-[#0E4749]" />;
  if (status === 'preparing' || status === 'confirmed') {
    return <Package className="h-[18px] w-[18px] text-[#8C4E14]" />;
  }
  return <Clock className="h-[18px] w-[18px] text-[#5E5852]" />;
}

export default function OrderTrackingModal({
  isOpen,
  brandSlug,
  onClose,
}: OrderTrackingModalProps) {
  const [orderNumber, setOrderNumber] = useState('');
  const [trackingToken, setTrackingToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    orderNumber?: string;
    trackingToken?: string;
  }>({});
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<OrderTrackingResponse | null>(null);

  const theme = getBrandTheme(brandSlug);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setLookupError(null);

    const validation = validateTrackingForm(orderNumber, trackingToken);
    if (validation.hasErrors) {
      setFieldErrors(validation.fields);
      return;
    }
    setFieldErrors({});
    setIsLoading(true);

    try {
      // Sent strictly in POST body — never in URL, query string, or console logs
      const data = await lookupGuestOrder({ orderNumber, trackingToken });
      setResult(data);
    } catch (err: unknown) {
      setResult(null);
      setLookupError(
        err instanceof Error
          ? err.message
          : 'Order not found. Check your order number and tracking token.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const resetSearch = () => {
    setResult(null);
    setLookupError(null);
    setFieldErrors({});
  };

  const inputStyle = (hasError: boolean): React.CSSProperties => ({
    backgroundColor: '#FFFFFF',
    color: theme.ink,
    borderColor: hasError ? '#8F222D' : theme.border,
    borderRadius: theme.buttonRadius,
  });

  const activeStageIndex = result
    ? STATUS_SEQUENCE.indexOf(result.status as (typeof STATUS_SEQUENCE)[number])
    : -1;

  return (
    <div
      className="muffinns-order-ui fixed inset-0 z-[10200] flex items-center justify-center bg-black/55 p-0 sm:p-[24px] backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Track Your Order"
    >
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: theme.surface,
          color: theme.ink,
          fontFamily: theme.bodyFont,
          fontSize: '14px',
          lineHeight: 1.5,
          borderColor: theme.border,
          borderRadius: theme.cardRadius,
          boxShadow: '0 24px 72px rgba(0, 0, 0, 0.26)',
        }}
        className="flex h-[100dvh] sm:h-auto sm:max-h-[88dvh] w-full max-w-[640px] flex-col overflow-hidden sm:border sm:border-solid"
      >
        <header
          style={{ borderColor: theme.border }}
          className="flex shrink-0 items-center justify-between gap-[12px] border-b border-solid px-[20px] py-[16px] sm:px-[28px] sm:py-[20px]"
        >
          <div className="min-w-0">
            <h2
              style={{
                fontFamily: theme.headingFont,
                color: theme.ink,
                fontSize: '21px',
                fontWeight: 400,
                lineHeight: 1.2,
                textTransform: 'none',
                margin: 0,
              }}
            >
              Track Your Order
            </h2>
            <p
              style={{ color: theme.muted, fontSize: '13px', lineHeight: 1.4, margin: '4px 0 0' }}
            >
              Enter your order number and private tracking token
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order tracking"
            style={{
              color: theme.ink,
              borderColor: theme.border,
              borderRadius: theme.buttonRadius,
            }}
            className="flex h-[38px] w-[38px] shrink-0 items-center justify-center border border-solid bg-transparent cursor-pointer transition-colors hover:bg-black/[0.04]"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-[20px] py-[24px] sm:px-[28px]">
          <form onSubmit={handleSubmit} noValidate className="space-y-[16px]">
            <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2">
              <div>
                <label
                  htmlFor="track-order-number"
                  className="mb-[6px] block text-[12.5px] font-semibold"
                  style={{ color: theme.ink }}
                >
                  Order number
                </label>
                <input
                  id="track-order-number"
                  type="text"
                  value={orderNumber}
                  onChange={(e) => {
                    setOrderNumber(e.target.value.toUpperCase());
                    if (fieldErrors.orderNumber) {
                      setFieldErrors((prev) => ({ ...prev, orderNumber: undefined }));
                    }
                  }}
                  placeholder="MFN-20261226-A1B2C3"
                  autoComplete="off"
                  aria-invalid={Boolean(fieldErrors.orderNumber)}
                  style={inputStyle(Boolean(fieldErrors.orderNumber))}
                  className="h-[44px] w-full border border-solid px-[12px] font-mono text-[13px] outline-none transition-colors focus:border-[#0E4749]"
                />
                {fieldErrors.orderNumber && (
                  <p className="m-0 mt-[5px] flex items-center gap-[5px] text-[12px] text-[#8F222D]">
                    <AlertCircle className="h-[13px] w-[13px] shrink-0" />
                    <span>{fieldErrors.orderNumber}</span>
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="track-token"
                  className="mb-[6px] block text-[12.5px] font-semibold"
                  style={{ color: theme.ink }}
                >
                  Tracking token
                </label>
                <div className="relative">
                  <input
                    id="track-token"
                    type={showToken ? 'text' : 'password'}
                    value={trackingToken}
                    onChange={(e) => {
                      setTrackingToken(e.target.value);
                      if (fieldErrors.trackingToken) {
                        setFieldErrors((prev) => ({ ...prev, trackingToken: undefined }));
                      }
                    }}
                    placeholder="Paste your tracking token"
                    autoComplete="off"
                    aria-invalid={Boolean(fieldErrors.trackingToken)}
                    style={inputStyle(Boolean(fieldErrors.trackingToken))}
                    className="h-[44px] w-full border border-solid pl-[12px] pr-[40px] font-mono text-[13px] outline-none transition-colors focus:border-[#0E4749]"
                  />
                  <button
                    type="button"
                    aria-label={showToken ? 'Hide tracking token' : 'Show tracking token'}
                    onClick={() => setShowToken((prev) => !prev)}
                    style={{ color: theme.muted }}
                    className="absolute right-[6px] top-1/2 -translate-y-1/2 flex h-[32px] w-[32px] items-center justify-center border-0 bg-transparent cursor-pointer"
                  >
                    {showToken ? (
                      <EyeOff className="h-[15px] w-[15px]" />
                    ) : (
                      <Eye className="h-[15px] w-[15px]" />
                    )}
                  </button>
                </div>
                {fieldErrors.trackingToken && (
                  <p className="m-0 mt-[5px] flex items-center gap-[5px] text-[12px] text-[#8F222D]">
                    <AlertCircle className="h-[13px] w-[13px] shrink-0" />
                    <span>{fieldErrors.trackingToken}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-[10px]">
              <button
                type="submit"
                disabled={isLoading}
                style={{
                  backgroundColor: theme.accent,
                  color: theme.accentText,
                  borderRadius: theme.buttonRadius,
                }}
                className="flex h-[44px] items-center justify-center gap-[8px] border-0 px-[22px] text-[13.5px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-[15px] w-[15px] animate-spin" />
                    <span>Checking...</span>
                  </>
                ) : (
                  <>
                    <Search className="h-[15px] w-[15px]" />
                    <span>Check Status</span>
                  </>
                )}
              </button>

              {result && (
                <button
                  type="button"
                  onClick={resetSearch}
                  style={{
                    color: theme.muted,
                    borderColor: theme.border,
                    borderRadius: theme.buttonRadius,
                  }}
                  className="h-[44px] border border-solid bg-transparent px-[16px] text-[13px] font-medium cursor-pointer hover:bg-black/[0.03]"
                >
                  Clear result
                </button>
              )}
            </div>

            <p className="m-0 text-[12px] leading-[1.5]" style={{ color: theme.muted }}>
              Tracking tokens are never placed in URLs, and lookup responses never expose your phone number, email, or street address.
            </p>
          </form>

          {lookupError && (
            <div className="mt-[20px] flex items-start gap-[8px] rounded-[4px] border border-[#fecaca] bg-[#fef2f2] px-[14px] py-[12px] text-[13px] text-[#8F222D]">
              <AlertCircle className="mt-[2px] h-[16px] w-[16px] shrink-0" />
              <span>{lookupError}</span>
            </div>
          )}

          {result && (
            <div className="mt-[24px] space-y-[20px]">
              {/* Status summary */}
              <div
                style={{
                  backgroundColor: theme.surfaceAlt,
                  borderColor: theme.border,
                  borderRadius: theme.cardRadius,
                }}
                className="space-y-[16px] border border-solid p-[20px]"
              >
                <div className="flex flex-wrap items-start justify-between gap-[12px]">
                  <div className="flex items-center gap-[10px]">
                    <StatusIcon status={result.status} />
                    <div>
                      <p className="m-0 text-[16px] font-semibold" style={{ color: theme.ink }}>
                        {ORDER_STATUS_LABELS[result.status] || result.status}
                      </p>
                      <p className="m-0 text-[12.5px]" style={{ color: theme.muted }}>
                        {result.brandName} · {result.deliveryCity}
                      </p>
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="m-0 font-mono text-[13px] font-semibold" style={{ color: theme.ink }}>
                      {result.orderNumber}
                    </p>
                    <p className="m-0 text-[12px]" style={{ color: theme.muted }}>
                      {PAYMENT_STATUS_LABELS[result.paymentStatus] || result.paymentStatus}
                    </p>
                  </div>
                </div>

                {/* Hairline stage progress bar */}
                {result.status !== 'cancelled' && (
                  <div className="grid grid-cols-5 gap-[6px] pt-[4px]">
                    {STATUS_SEQUENCE.map((stage, idx) => {
                      const reached = idx <= activeStageIndex;
                      return (
                        <div key={stage} className="space-y-[6px]">
                          <div
                            style={{
                              backgroundColor: reached ? theme.accent : theme.border,
                            }}
                            className="h-[3px] w-full"
                          />
                          <span
                            style={{ color: reached ? theme.ink : theme.muted }}
                            className="block truncate text-[10.5px] font-medium"
                          >
                            {ORDER_STATUS_LABELS[stage].split(' ')[0]}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Order Items */}
              <div
                style={{ borderColor: theme.border }}
                className="space-y-[10px] border-t border-solid pt-[18px] text-[13.5px]"
              >
                <h3
                  style={{ fontFamily: theme.headingFont, color: theme.ink }}
                  className="m-0 mb-[4px] text-[18px] font-normal"
                >
                  Order Items
                </h3>
                {result.items.map((item, idx) => (
                  <div
                    key={`${item.name}-${idx}`}
                    className="flex items-center justify-between gap-[10px]"
                  >
                    <span style={{ color: theme.ink }}>
                      {item.quantity} × {item.name}
                    </span>
                    <span className="tabular-nums font-medium" style={{ color: theme.ink }}>
                      {formatMoney(item.lineTotal, result.currency)}
                    </span>
                  </div>
                ))}
                <div
                  style={{ borderColor: theme.border }}
                  className="space-y-[6px] border-t border-solid pt-[12px]"
                >
                  <div className="flex justify-between" style={{ color: theme.muted }}>
                    <span>Subtotal</span>
                    <span className="tabular-nums">
                      {formatMoney(result.subtotal, result.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between" style={{ color: theme.muted }}>
                    <span>Delivery fee</span>
                    <span className="tabular-nums">
                      {result.deliveryFee === 0
                        ? 'PKR 0 (Free)'
                        : formatMoney(result.deliveryFee, result.currency)}
                    </span>
                  </div>
                  <div
                    className="flex justify-between pt-[4px] text-[15.5px] font-semibold"
                    style={{ color: theme.ink }}
                  >
                    <span>Total</span>
                    <span className="tabular-nums">
                      {formatMoney(result.total, result.currency)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Status History */}
              {result.statusHistory.length > 0 && (
                <div
                  style={{ borderColor: theme.border }}
                  className="space-y-[12px] border-t border-solid pt-[18px]"
                >
                  <h3
                    style={{ fontFamily: theme.headingFont, color: theme.ink }}
                    className="m-0 text-[18px] font-normal"
                  >
                    Status History
                  </h3>
                  <ol className="m-0 list-none space-y-[10px] p-0">
                    {result.statusHistory.map((entry, idx) => (
                      <li
                        key={`${entry.createdAt}-${idx}`}
                        style={{ borderColor: theme.border }}
                        className="flex flex-wrap items-start justify-between gap-[8px] border-b border-solid pb-[10px] last:border-b-0 last:pb-0 text-[13px]"
                      >
                        <div>
                          <p className="m-0 font-semibold" style={{ color: theme.ink }}>
                            {ORDER_STATUS_LABELS[entry.newStatus] || entry.newStatus}
                          </p>
                          {entry.note && (
                            <p className="m-0 mt-[2px] text-[12px]" style={{ color: theme.muted }}>
                              {entry.note}
                            </p>
                          )}
                        </div>
                        <span className="text-[11.5px] tabular-nums" style={{ color: theme.muted }}>
                          {new Date(entry.createdAt).toLocaleString('en-PK', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
