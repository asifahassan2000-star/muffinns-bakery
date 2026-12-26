import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  Check,
  CheckCircle2,
  Copy,
  Info,
  Loader2,
  Lock,
  X,
} from 'lucide-react';
import { calculateCartTotals } from '../lib/cart';
import { getBrandTheme, LIVE_CHECKOUT_ENABLED } from '../lib/config';
import {
  submitCodOrder,
  validateCheckoutForm,
  type CheckoutFormValues,
} from '../lib/orderApi';
import {
  formatMoney,
  type BrandSlug,
  type CreateOrderResponse,
} from '../lib/types';
import { useCart } from '../context/CartContext';

interface CheckoutModalProps {
  isOpen: boolean;
  brandSlug: BrandSlug;
  onClose: () => void;
  onBackToCart: (brandSlug: BrandSlug) => void;
  onOpenTracking: () => void;
}

type CheckoutStep = 'details' | 'review' | 'confirmed';

const INITIAL_FORM: CheckoutFormValues = {
  customerName: '',
  customerPhone: '',
  customerEmail: '',
  deliveryAddress: '',
  deliveryCity: '',
  notes: '',
};

const STEPS: Array<{ key: CheckoutStep; label: string }> = [
  { key: 'details', label: 'Details' },
  { key: 'review', label: 'Review' },
  { key: 'confirmed', label: 'Confirmed' },
];

export default function CheckoutModal({
  isOpen,
  brandSlug,
  onClose,
  onBackToCart,
  onOpenTracking,
}: CheckoutModalProps) {
  const { carts, clearCart } = useCart();
  const [step, setStep] = useState<CheckoutStep>('details');
  const [form, setForm] = useState<CheckoutFormValues>(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof CheckoutFormValues, string>>
  >({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [previewConfirmed, setPreviewConfirmed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderConfirmation, setOrderConfirmation] =
    useState<CreateOrderResponse | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const inFlightRef = useRef(false);

  const theme = getBrandTheme(brandSlug);
  const cart = carts[brandSlug];
  const totals = calculateCartTotals(cart);

  useEffect(() => {
    if (isOpen) {
      setStep('details');
      setSubmitError(null);
      setFieldErrors({});
      setPreviewConfirmed(false);
      setOrderConfirmation(null);
      setCopiedToken(false);
      inFlightRef.current = false;
    }
  }, [isOpen, brandSlug]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const updateField = <K extends keyof CheckoutFormValues>(
    field: K,
    value: string
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (submitError) setSubmitError(null);
    if (previewConfirmed) setPreviewConfirmed(false);
  };

  const handleContinueToReview = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setPreviewConfirmed(false);

    if (!cart.brandId || cart.items.length === 0) {
      setSubmitError('Your bag is empty. Add items before checking out.');
      return;
    }

    const validation = validateCheckoutForm(form);
    if (validation.hasErrors) {
      setFieldErrors(validation.fields);
      return;
    }
    setFieldErrors({});
    setStep('review');
  };

  const handlePlaceOrder = async () => {
    if (inFlightRef.current || isSubmitting) return;
    setSubmitError(null);

    if (!LIVE_CHECKOUT_ENABLED) {
      setPreviewConfirmed(true);
      return;
    }

    if (!cart.brandId || cart.items.length === 0) {
      setSubmitError('Your bag is empty. Add items before placing an order.');
      return;
    }

    const validation = validateCheckoutForm(form);
    if (validation.hasErrors) {
      setFieldErrors(validation.fields);
      setStep('details');
      return;
    }

    inFlightRef.current = true;
    setIsSubmitting(true);

    try {
      const response = await submitCodOrder({
        brandId: cart.brandId,
        customerName: form.customerName.trim(),
        customerPhone: form.customerPhone.trim(),
        customerEmail: form.customerEmail.trim() || undefined,
        deliveryAddress: form.deliveryAddress.trim(),
        deliveryCity: form.deliveryCity.trim(),
        notes: form.notes.trim() || undefined,
        items: cart.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
      });

      setOrderConfirmation(response);
      setStep('confirmed');
      clearCart(brandSlug);
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Could not place your order. Please try again.'
      );
    } finally {
      inFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleCopyToken = async () => {
    if (!orderConfirmation?.trackingToken) return;
    try {
      await navigator.clipboard.writeText(orderConfirmation.trackingToken);
      setCopiedToken(true);
      window.setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      // Clipboard API may be blocked in restricted iframes
    }
  };

  const inputBaseClass =
    'h-[44px] w-full border border-solid bg-white px-[13px] text-[14px] outline-none transition-colors focus:border-[#0E4749]';

  const getFieldStyle = (hasError: boolean): React.CSSProperties => ({
    color: theme.ink,
    borderColor: hasError ? '#8F222D' : theme.border,
    borderRadius: theme.buttonRadius,
  });

  const stepIndex = STEPS.findIndex((s) => s.key === step);

  return (
    <div
      className="muffinns-order-ui fixed inset-0 z-[10150] flex items-center justify-center bg-black/55 p-0 sm:p-[20px] backdrop-blur-[2px]"
      onClick={isSubmitting ? undefined : onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Checkout — ${theme.displayName}`}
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
        className="flex h-[100dvh] sm:h-auto sm:max-h-[90dvh] w-full max-w-[980px] flex-col overflow-hidden sm:border sm:border-solid"
      >
        {/* Header with calm hairline step indicator */}
        <header
          style={{ borderColor: theme.border, backgroundColor: theme.surface }}
          className="flex shrink-0 items-center justify-between gap-[16px] border-b border-solid px-[20px] py-[16px] sm:px-[32px]"
        >
          <div className="flex min-w-0 items-center gap-[12px]">
            {step === 'details' && (
              <button
                type="button"
                onClick={() => onBackToCart(brandSlug)}
                aria-label="Back to bag"
                style={{
                  borderColor: theme.border,
                  color: theme.ink,
                  borderRadius: theme.buttonRadius,
                }}
                className="flex h-[38px] w-[38px] shrink-0 items-center justify-center border border-solid bg-transparent cursor-pointer transition-colors hover:bg-black/[0.04]"
              >
                <ArrowLeft className="h-[16px] w-[16px]" />
              </button>
            )}
            {step === 'review' && (
              <button
                type="button"
                onClick={() => {
                  setPreviewConfirmed(false);
                  setStep('details');
                }}
                aria-label="Edit delivery details"
                style={{
                  borderColor: theme.border,
                  color: theme.ink,
                  borderRadius: theme.buttonRadius,
                }}
                className="flex h-[38px] w-[38px] shrink-0 items-center justify-center border border-solid bg-transparent cursor-pointer transition-colors hover:bg-black/[0.04]"
              >
                <ArrowLeft className="h-[16px] w-[16px]" />
              </button>
            )}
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
                className="truncate"
              >
                {step === 'confirmed' ? 'Order Confirmed' : 'Checkout'}
              </h2>
              <p
                style={{ color: theme.muted, fontSize: '12.5px', lineHeight: 1.4, margin: '3px 0 0' }}
                className="truncate"
              >
                {theme.displayName} · Cash on Delivery (PKR)
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close checkout"
            style={{
              borderColor: theme.border,
              color: theme.ink,
              borderRadius: theme.buttonRadius,
            }}
            className="flex h-[38px] w-[38px] shrink-0 items-center justify-center border border-solid bg-transparent cursor-pointer transition-colors hover:bg-black/[0.04] disabled:opacity-50"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </header>

        {/* Quiet 3-step hairline progress strip */}
        <div
          style={{ borderColor: theme.border, backgroundColor: theme.surfaceAlt }}
          className="grid shrink-0 grid-cols-3 border-b border-solid"
          aria-label="Checkout progress"
        >
          {STEPS.map((s, idx) => {
            const isCurrent = idx === stepIndex;
            const isComplete = idx < stepIndex;
            return (
              <div
                key={s.key}
                style={{
                  borderBottomColor: isCurrent ? theme.accent : 'transparent',
                  color: isCurrent || isComplete ? theme.ink : theme.muted,
                }}
                className="flex items-center justify-center gap-[6px] border-b-2 border-solid px-[10px] py-[10px] text-[12.5px] font-medium"
              >
                <span className="tabular-nums opacity-65">{idx + 1}.</span>
                <span>{s.label}</span>
              </div>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-[20px] py-[24px] sm:px-[32px] sm:py-[28px]">
          {/* STEP 3: CONFIRMED (Only shown after real server-verified POST /api/orders) */}
          {step === 'confirmed' && orderConfirmation && (
            <div className="mx-auto max-w-[580px] space-y-[22px]">
              <div className="flex items-start gap-[12px]">
                <CheckCircle2 className="mt-[2px] h-[24px] w-[24px] shrink-0 text-[#0f766e]" />
                <div>
                  <h3
                    style={{ fontFamily: theme.headingFont, color: theme.ink }}
                    className="m-0 text-[24px] font-normal leading-[1.2]"
                  >
                    Thank you for your order
                  </h3>
                  <p
                    style={{ color: theme.muted }}
                    className="m-0 mt-[6px] text-[14px] leading-[1.5]"
                  >
                    Your Cash on Delivery order has been received by{' '}
                    {orderConfirmation.brandName}.
                  </p>
                </div>
              </div>

              <div
                style={{
                  borderColor: theme.border,
                  backgroundColor: theme.surfaceAlt,
                  borderRadius: theme.cardRadius,
                }}
                className="space-y-[16px] border border-solid p-[20px]"
              >
                <div>
                  <span
                    style={{ color: theme.muted }}
                    className="block text-[11.5px] font-medium uppercase tracking-[0.06em]"
                  >
                    Order Number
                  </span>
                  <span
                    style={{ color: theme.ink }}
                    className="mt-[3px] block font-mono text-[19px] font-semibold"
                  >
                    {orderConfirmation.orderNumber}
                  </span>
                </div>

                <div
                  style={{ borderColor: theme.border }}
                  className="border-t border-solid pt-[14px]"
                >
                  <div className="flex items-center justify-between gap-[10px]">
                    <span
                      style={{ color: theme.muted }}
                      className="text-[11.5px] font-medium uppercase tracking-[0.06em]"
                    >
                      Private Tracking Token (shown once)
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyToken()}
                      style={{ color: theme.accent }}
                      className="inline-flex items-center gap-[5px] border-0 bg-transparent p-0 text-[12.5px] font-semibold cursor-pointer hover:opacity-80"
                    >
                      {copiedToken ? (
                        <Check className="h-[13px] w-[13px]" />
                      ) : (
                        <Copy className="h-[13px] w-[13px]" />
                      )}
                      <span>{copiedToken ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <code
                    style={{ color: theme.ink, borderColor: theme.border }}
                    className="mt-[6px] block break-all rounded-[4px] border border-solid bg-white px-[12px] py-[10px] font-mono text-[12.5px]"
                  >
                    {orderConfirmation.trackingToken}
                  </code>
                  <p
                    style={{ color: theme.muted }}
                    className="m-0 mt-[6px] text-[12px] leading-[1.45]"
                  >
                    Save this token securely. You will need it together with your order number to check your delivery status.
                  </p>
                </div>
              </div>

              <div
                style={{ borderColor: theme.border }}
                className="space-y-[8px] border-t border-solid pt-[18px] text-[14px]"
              >
                {orderConfirmation.items.map((item) => (
                  <div
                    key={item.productId}
                    className="flex items-center justify-between gap-[10px]"
                  >
                    <span style={{ color: theme.ink }}>
                      {item.quantity} × {item.name}
                    </span>
                    <span className="tabular-nums font-medium">
                      {formatMoney(item.lineTotal, orderConfirmation.currency)}
                    </span>
                  </div>
                ))}
                <div
                  style={{ borderColor: theme.border }}
                  className="flex items-center justify-between border-t border-solid pt-[10px] text-[16px] font-semibold"
                >
                  <span>Total due on delivery</span>
                  <span className="tabular-nums">
                    {formatMoney(orderConfirmation.total, orderConfirmation.currency)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-[12px] pt-[6px]">
                <button
                  type="button"
                  onClick={onOpenTracking}
                  style={{
                    backgroundColor: theme.accent,
                    color: theme.accentText,
                    borderRadius: theme.buttonRadius,
                  }}
                  className="h-[46px] flex-1 min-w-[160px] border-0 px-[20px] text-[14px] font-semibold cursor-pointer hover:opacity-90"
                >
                  Track Order
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    borderColor: theme.border,
                    color: theme.ink,
                    borderRadius: theme.buttonRadius,
                  }}
                  className="h-[46px] flex-1 min-w-[140px] border border-solid bg-transparent px-[20px] text-[14px] font-medium cursor-pointer hover:bg-black/[0.04]"
                >
                  Done
                </button>
              </div>
            </div>
          )}

          {/* STEPS 1 & 2: 12-COLUMN SPLIT (Form/Review + Sticky Summary) */}
          {step !== 'confirmed' && (
            <div className="grid grid-cols-1 gap-[32px] lg:grid-cols-12">
              {/* Left Column (7 cols) */}
              <div className="lg:col-span-7">
                {!LIVE_CHECKOUT_ENABLED && (
                  <div
                    style={{
                      borderColor: theme.border,
                      backgroundColor: theme.surfaceAlt,
                      borderRadius: theme.buttonRadius,
                    }}
                    className="mb-[22px] flex items-start gap-[10px] border border-solid px-[14px] py-[12px] text-[13px] leading-[1.5]"
                  >
                    <Lock
                      style={{ color: theme.muted }}
                      className="mt-[2px] h-[15px] w-[15px] shrink-0"
                    />
                    <span style={{ color: theme.ink }}>
                      <strong>Preview mode:</strong> Online order submission is temporarily paused while final menu items and PKR prices are confirmed. You can complete this checkout preview without placing a real order.
                    </span>
                  </div>
                )}

                {step === 'details' && (
                  <form
                    id="muffinns-checkout-form"
                    onSubmit={handleContinueToReview}
                    noValidate
                    className="space-y-[18px]"
                  >
                    <div>
                      <h3
                        style={{ fontFamily: theme.headingFont, color: theme.ink }}
                        className="m-0 text-[21px] font-normal"
                      >
                        Delivery details
                      </h3>
                      <p
                        style={{ color: theme.muted }}
                        className="m-0 mt-[3px] text-[13px]"
                      >
                        Enter where your order should be delivered.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-[16px] sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="co-name"
                          className="mb-[6px] block text-[12.5px] font-semibold"
                          style={{ color: theme.ink }}
                        >
                          Full name *
                        </label>
                        <input
                          id="co-name"
                          type="text"
                          value={form.customerName}
                          onChange={(e) => updateField('customerName', e.target.value)}
                          placeholder="Your full name"
                          autoComplete="name"
                          aria-invalid={Boolean(fieldErrors.customerName)}
                          style={getFieldStyle(Boolean(fieldErrors.customerName))}
                          className={inputBaseClass}
                        />
                        {fieldErrors.customerName && (
                          <p className="m-0 mt-[5px] flex items-center gap-[5px] text-[12px] text-[#8F222D]">
                            <AlertCircle className="h-[13px] w-[13px] shrink-0" />
                            <span>{fieldErrors.customerName}</span>
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="co-phone"
                          className="mb-[6px] block text-[12.5px] font-semibold"
                          style={{ color: theme.ink }}
                        >
                          Phone number *
                        </label>
                        <input
                          id="co-phone"
                          type="tel"
                          value={form.customerPhone}
                          onChange={(e) => updateField('customerPhone', e.target.value)}
                          placeholder="03XX XXXXXXX"
                          autoComplete="tel"
                          aria-invalid={Boolean(fieldErrors.customerPhone)}
                          style={getFieldStyle(Boolean(fieldErrors.customerPhone))}
                          className={inputBaseClass}
                        />
                        {fieldErrors.customerPhone && (
                          <p className="m-0 mt-[5px] flex items-center gap-[5px] text-[12px] text-[#8F222D]">
                            <AlertCircle className="h-[13px] w-[13px] shrink-0" />
                            <span>{fieldErrors.customerPhone}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-[16px] sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="co-city"
                          className="mb-[6px] block text-[12.5px] font-semibold"
                          style={{ color: theme.ink }}
                        >
                          City *
                        </label>
                        <input
                          id="co-city"
                          type="text"
                          value={form.deliveryCity}
                          onChange={(e) => updateField('deliveryCity', e.target.value)}
                          placeholder="Bahawalpur"
                          autoComplete="address-level2"
                          aria-invalid={Boolean(fieldErrors.deliveryCity)}
                          style={getFieldStyle(Boolean(fieldErrors.deliveryCity))}
                          className={inputBaseClass}
                        />
                        {fieldErrors.deliveryCity && (
                          <p className="m-0 mt-[5px] flex items-center gap-[5px] text-[12px] text-[#8F222D]">
                            <AlertCircle className="h-[13px] w-[13px] shrink-0" />
                            <span>{fieldErrors.deliveryCity}</span>
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="co-email"
                          className="mb-[6px] block text-[12.5px] font-semibold"
                          style={{ color: theme.ink }}
                        >
                          Email <span style={{ color: theme.muted }} className="font-normal">(optional)</span>
                        </label>
                        <input
                          id="co-email"
                          type="email"
                          value={form.customerEmail}
                          onChange={(e) => updateField('customerEmail', e.target.value)}
                          placeholder="you@example.com"
                          autoComplete="email"
                          aria-invalid={Boolean(fieldErrors.customerEmail)}
                          style={getFieldStyle(Boolean(fieldErrors.customerEmail))}
                          className={inputBaseClass}
                        />
                        {fieldErrors.customerEmail && (
                          <p className="m-0 mt-[5px] flex items-center gap-[5px] text-[12px] text-[#8F222D]">
                            <AlertCircle className="h-[13px] w-[13px] shrink-0" />
                            <span>{fieldErrors.customerEmail}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="co-address"
                        className="mb-[6px] block text-[12.5px] font-semibold"
                        style={{ color: theme.ink }}
                      >
                        Street address *
                      </label>
                      <textarea
                        id="co-address"
                        rows={2}
                        value={form.deliveryAddress}
                        onChange={(e) => updateField('deliveryAddress', e.target.value)}
                        placeholder="House / street, sector or neighborhood, nearest landmark"
                        autoComplete="street-address"
                        aria-invalid={Boolean(fieldErrors.deliveryAddress)}
                        style={{
                          ...getFieldStyle(Boolean(fieldErrors.deliveryAddress)),
                          resize: 'vertical',
                        }}
                        className="w-full border border-solid bg-white px-[13px] py-[11px] text-[14px] outline-none transition-colors focus:border-[#0E4749]"
                      />
                      {fieldErrors.deliveryAddress && (
                        <p className="m-0 mt-[5px] flex items-center gap-[5px] text-[12px] text-[#8F222D]">
                          <AlertCircle className="h-[13px] w-[13px] shrink-0" />
                          <span>{fieldErrors.deliveryAddress}</span>
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="co-notes"
                        className="mb-[6px] block text-[12.5px] font-semibold"
                        style={{ color: theme.ink }}
                      >
                        Delivery instructions{' '}
                        <span style={{ color: theme.muted }} className="font-normal">
                          (optional)
                        </span>
                      </label>
                      <textarea
                        id="co-notes"
                        rows={2}
                        value={form.notes}
                        onChange={(e) => updateField('notes', e.target.value)}
                        placeholder="Gate code, dietary note, or preferred drop-off detail"
                        style={{
                          ...getFieldStyle(Boolean(fieldErrors.notes)),
                          resize: 'vertical',
                        }}
                        className="w-full border border-solid bg-white px-[13px] py-[11px] text-[14px] outline-none transition-colors focus:border-[#0E4749]"
                      />
                      {fieldErrors.notes && (
                        <p className="m-0 mt-[5px] flex items-center gap-[5px] text-[12px] text-[#8F222D]">
                          <AlertCircle className="h-[13px] w-[13px] shrink-0" />
                          <span>{fieldErrors.notes}</span>
                        </p>
                      )}
                    </div>

                    {/* Payment method note (no fake card fields) */}
                    <div
                      style={{
                        borderColor: theme.border,
                        borderRadius: theme.buttonRadius,
                      }}
                      className="flex items-start gap-[12px] border border-solid bg-white px-[15px] py-[13px]"
                    >
                      <Banknote
                        style={{ color: theme.accent }}
                        className="mt-[2px] h-[19px] w-[19px] shrink-0"
                      />
                      <div className="text-[13.5px]">
                        <p className="m-0 font-semibold" style={{ color: theme.ink }}>
                          Cash on Delivery (PKR)
                        </p>
                        <p className="m-0 mt-[2px] text-[12.5px]" style={{ color: theme.muted }}>
                          Pay in cash when your order arrives at your doorstep.
                        </p>
                      </div>
                    </div>

                    {submitError && (
                      <div className="flex items-start gap-[8px] rounded-[4px] border border-[#fecaca] bg-[#fef2f2] px-[13px] py-[10px] text-[13px] text-[#8F222D]">
                        <AlertCircle className="mt-[2px] h-[15px] w-[15px] shrink-0" />
                        <span>{submitError}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      style={{
                        backgroundColor: theme.accent,
                        color: theme.accentText,
                        borderRadius: theme.buttonRadius,
                      }}
                      className="flex h-[48px] w-full items-center justify-center gap-[8px] border-0 px-[20px] text-[14px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
                    >
                      <span>Review Order</span>
                      <ArrowRight className="h-[16px] w-[16px]" />
                    </button>
                  </form>
                )}

                {step === 'review' && (
                  <div className="space-y-[22px]">
                    <div className="flex items-baseline justify-between gap-[12px]">
                      <h3
                        style={{ fontFamily: theme.headingFont, color: theme.ink }}
                        className="m-0 text-[21px] font-normal"
                      >
                        Review your order
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewConfirmed(false);
                          setStep('details');
                        }}
                        style={{ color: theme.accent }}
                        className="border-0 bg-transparent p-0 text-[13px] font-semibold cursor-pointer underline underline-offset-4"
                      >
                        Edit details
                      </button>
                    </div>

                    {/* Read-only delivery summary */}
                    <dl
                      style={{
                        borderColor: theme.border,
                        borderRadius: theme.cardRadius,
                      }}
                      className="m-0 grid grid-cols-1 gap-[14px] border border-solid bg-white p-[18px] text-[13.5px] sm:grid-cols-2"
                    >
                      <div>
                        <dt style={{ color: theme.muted }} className="text-[11.5px] uppercase tracking-[0.05em]">
                          Customer
                        </dt>
                        <dd className="m-0 mt-[3px] font-medium" style={{ color: theme.ink }}>
                          {form.customerName.trim()}
                        </dd>
                      </div>
                      <div>
                        <dt style={{ color: theme.muted }} className="text-[11.5px] uppercase tracking-[0.05em]">
                          Phone
                        </dt>
                        <dd className="m-0 mt-[3px] font-medium tabular-nums" style={{ color: theme.ink }}>
                          {form.customerPhone.trim()}
                        </dd>
                      </div>
                      {form.customerEmail.trim() && (
                        <div className="sm:col-span-2">
                          <dt style={{ color: theme.muted }} className="text-[11.5px] uppercase tracking-[0.05em]">
                            Email
                          </dt>
                          <dd className="m-0 mt-[3px]" style={{ color: theme.ink }}>
                            {form.customerEmail.trim()}
                          </dd>
                        </div>
                      )}
                      <div className="sm:col-span-2">
                        <dt style={{ color: theme.muted }} className="text-[11.5px] uppercase tracking-[0.05em]">
                          Delivery address
                        </dt>
                        <dd className="m-0 mt-[3px] leading-[1.45]" style={{ color: theme.ink }}>
                          {form.deliveryAddress.trim()}, {form.deliveryCity.trim()}
                        </dd>
                      </div>
                      {form.notes.trim() && (
                        <div className="sm:col-span-2">
                          <dt style={{ color: theme.muted }} className="text-[11.5px] uppercase tracking-[0.05em]">
                            Instructions
                          </dt>
                          <dd className="m-0 mt-[3px] leading-[1.45]" style={{ color: theme.ink }}>
                            {form.notes.trim()}
                          </dd>
                        </div>
                      )}
                      <div
                        style={{ borderColor: theme.border }}
                        className="border-t border-solid pt-[12px] sm:col-span-2"
                      >
                        <dt style={{ color: theme.muted }} className="text-[11.5px] uppercase tracking-[0.05em]">
                          Payment method
                        </dt>
                        <dd className="m-0 mt-[3px] flex items-center gap-[7px] font-medium" style={{ color: theme.ink }}>
                          <Banknote style={{ color: theme.accent }} className="h-[16px] w-[16px]" />
                          <span>Cash on Delivery ({formatMoney(totals.total, totals.currency)})</span>
                        </dd>
                      </div>
                    </dl>

                    {submitError && (
                      <div className="flex items-start gap-[8px] rounded-[4px] border border-[#fecaca] bg-[#fef2f2] px-[13px] py-[10px] text-[13px] text-[#8F222D]">
                        <AlertCircle className="mt-[2px] h-[15px] w-[15px] shrink-0" />
                        <span>{submitError}</span>
                      </div>
                    )}

                    {previewConfirmed && !LIVE_CHECKOUT_ENABLED && (
                      <div
                        style={{
                          borderColor: theme.accent,
                          backgroundColor: theme.surfaceAlt,
                          borderRadius: theme.buttonRadius,
                        }}
                        className="flex items-start gap-[10px] border border-solid px-[14px] py-[12px] text-[13.5px] leading-[1.5]"
                      >
                        <Info
                          style={{ color: theme.accent }}
                          className="mt-[2px] h-[16px] w-[16px] shrink-0"
                        />
                        <div>
                          <p className="m-0 font-semibold" style={{ color: theme.ink }}>
                            Checkout preview validated — no order was submitted.
                          </p>
                          <p className="m-0 mt-[3px] text-[12.5px]" style={{ color: theme.muted }}>
                            Live order submission is currently paused while final menu items and PKR prices are confirmed.
                          </p>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={isSubmitting || cart.items.length === 0}
                      onClick={() => void handlePlaceOrder()}
                      style={{
                        backgroundColor: theme.accent,
                        color: theme.accentText,
                        borderRadius: theme.buttonRadius,
                      }}
                      className="flex h-[48px] w-full items-center justify-center gap-[8px] border-0 px-[20px] text-[14px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="h-[16px] w-[16px] animate-spin" />
                          <span>Placing order...</span>
                        </>
                      ) : !LIVE_CHECKOUT_ENABLED ? (
                        <>
                          <Lock className="h-[15px] w-[15px]" />
                          <span>Confirm Preview (Ordering Paused)</span>
                        </>
                      ) : (
                        <span>
                          Place Order · {formatMoney(totals.total, totals.currency)}
                        </span>
                      )}
                    </button>

                    <p
                      style={{ color: theme.muted }}
                      className="m-0 text-center text-[12px] leading-[1.45]"
                    >
                      {LIVE_CHECKOUT_ENABLED
                        ? 'Final prices and totals are verified securely by the server when your order is placed.'
                        : 'No order will be sent to the kitchen while preview mode is active.'}
                    </p>
                  </div>
                )}
              </div>

              {/* Right Column (5 cols): Sticky Order Summary */}
              <aside className="lg:col-span-5">
                <div
                  style={{
                    borderColor: theme.border,
                    backgroundColor: theme.surfaceAlt,
                    borderRadius: theme.cardRadius,
                  }}
                  className="lg:sticky lg:top-0 space-y-[14px] border border-solid p-[20px]"
                >
                  <div className="flex items-baseline justify-between gap-[10px]">
                    <h3
                      style={{ fontFamily: theme.headingFont, color: theme.ink }}
                      className="m-0 text-[19px] font-normal"
                    >
                      Order Summary
                    </h3>
                    <button
                      type="button"
                      onClick={() => onBackToCart(brandSlug)}
                      style={{ color: theme.accent }}
                      className="border-0 bg-transparent p-0 text-[12.5px] font-semibold cursor-pointer underline underline-offset-4"
                    >
                      Edit bag
                    </button>
                  </div>

                  <p
                    style={{ color: theme.muted }}
                    className="m-0 text-[12.5px] tabular-nums"
                  >
                    {theme.displayName} · {totals.itemCount}{' '}
                    {totals.itemCount === 1 ? 'item' : 'items'}
                  </p>

                  <div
                    style={{ borderColor: theme.border }}
                    className="max-h-[260px] space-y-[10px] overflow-y-auto border-t border-solid pt-[14px] text-[13.5px]"
                  >
                    {cart.items.map((item) => (
                      <div
                        key={item.productId}
                        className="flex items-start justify-between gap-[10px]"
                      >
                        <div className="min-w-0">
                          <span style={{ color: theme.ink }} className="font-medium">
                            {item.quantity} × {item.name}
                          </span>
                        </div>
                        <span
                          style={{ color: theme.ink }}
                          className="shrink-0 tabular-nums"
                        >
                          {formatMoney(item.unitPrice * item.quantity, item.currency)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div
                    style={{ borderColor: theme.border }}
                    className="space-y-[7px] border-t border-solid pt-[14px] text-[13.5px]"
                  >
                    <div className="flex justify-between" style={{ color: theme.muted }}>
                      <span>Subtotal</span>
                      <span className="tabular-nums" style={{ color: theme.ink }}>
                        {formatMoney(totals.subtotal, totals.currency)}
                      </span>
                    </div>
                    <div className="flex justify-between" style={{ color: theme.muted }}>
                      <span>Delivery fee</span>
                      <span className="tabular-nums" style={{ color: theme.ink }}>
                        {totals.deliveryFee === 0
                          ? 'PKR 0 (Free)'
                          : formatMoney(totals.deliveryFee, totals.currency)}
                      </span>
                    </div>
                    <div
                      style={{ borderColor: theme.border, color: theme.ink }}
                      className="flex items-baseline justify-between border-t border-solid pt-[10px]"
                    >
                      <span className="text-[15px] font-semibold">Total</span>
                      <span className="text-[18px] font-bold tabular-nums">
                        {formatMoney(totals.total, totals.currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </aside>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
