import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { calculateCartTotals } from '../lib/cart';
import { getBrandTheme, LIVE_CHECKOUT_ENABLED } from '../lib/config';
import { formatMoney, type BrandSlug } from '../lib/types';
import { useCart } from '../context/CartContext';

interface CartDrawerProps {
  isOpen: boolean;
  initialBrandSlug: BrandSlug;
  onClose: () => void;
  onProceedToCheckout: (brandSlug: BrandSlug) => void;
  onBrowseMenu: (brandSlug: BrandSlug) => void;
}

function CartItemThumb({
  src,
  alt,
  fallbackLogo,
  fallbackBg,
  logoBg,
  logoPadding,
}: {
  src: string | null;
  alt: string;
  fallbackLogo: string;
  fallbackBg: string;
  logoBg: string;
  logoPadding: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        style={{ backgroundColor: logoBg !== 'transparent' ? logoBg : fallbackBg, padding: logoBg !== 'transparent' ? logoPadding : '8px' }}
        className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-[4px]"
      >
        <img src={fallbackLogo} alt={alt} className="max-h-[38px] w-auto object-contain opacity-95" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-[72px] w-[72px] shrink-0 rounded-[4px] object-cover"
    />
  );
}

export default function CartDrawer({
  isOpen,
  initialBrandSlug,
  onClose,
  onProceedToCheckout,
  onBrowseMenu,
}: CartDrawerProps) {
  const { carts, activeCartBrandSlug, setQuantity, removeItem, clearCart } = useCart();
  const [activeBrandSlug, setActiveBrandSlug] = useState<BrandSlug>(initialBrandSlug);
  const [confirmingClear, setConfirmingClear] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveBrandSlug(initialBrandSlug);
      setConfirmingClear(false);
    }
  }, [isOpen, initialBrandSlug]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const theme = getBrandTheme(activeBrandSlug);
  const currentCart = carts[activeBrandSlug];
  const totals = calculateCartTotals(currentCart);
  const otherActiveSlug =
    activeCartBrandSlug && activeCartBrandSlug !== activeBrandSlug ? activeCartBrandSlug : null;
  const otherBrandTheme = otherActiveSlug ? getBrandTheme(otherActiveSlug) : null;
  const otherTotals = otherActiveSlug ? calculateCartTotals(carts[otherActiveSlug]) : null;

  const handleClearConfirm = () => {
    clearCart(activeBrandSlug);
    setConfirmingClear(false);
  };

  return (
    <div
      className="muffinns-order-ui fixed inset-0 z-[10100] flex items-end sm:items-stretch justify-end bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Your Order"
    >
      <motion.aside
        initial={{ y: 40, opacity: 0.9 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: theme.surface,
          color: theme.ink,
          fontFamily: theme.bodyFont,
          fontSize: '14px',
          lineHeight: 1.5,
          borderColor: theme.border,
          boxShadow: '-12px 0 48px rgba(0, 0, 0, 0.18)',
        }}
        className="flex h-[90dvh] sm:h-full w-full max-w-[440px] flex-col rounded-t-[14px] sm:rounded-none sm:border-l sm:border-solid"
      >
        {/* Subtle mobile bottom-sheet handle */}
        <div className="flex justify-center pt-[8px] sm:hidden">
          <div style={{ backgroundColor: theme.border }} className="h-[4px] w-[36px] rounded-full" />
        </div>

        {/* Header */}
        <header
          style={{ borderColor: theme.border }}
          className="flex shrink-0 items-start justify-between gap-[12px] border-b border-solid px-[20px] py-[16px] sm:px-[24px] sm:py-[20px]"
        >
          <div className="min-w-0">
            <h2
              style={{
                fontFamily: theme.headingFont,
                color: theme.ink,
                fontSize: '22px',
                fontWeight: 400,
                lineHeight: 1.2,
                textTransform: 'none',
                margin: 0,
              }}
            >
              Your Order
            </h2>
            <p
              style={{ color: theme.muted, fontSize: '13px', lineHeight: 1.4, margin: '4px 0 0' }}
              className="tabular-nums"
            >
              {theme.displayName}
              {totals.itemCount > 0
                ? ` · ${totals.itemCount} ${totals.itemCount === 1 ? 'item' : 'items'}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            style={{
              borderColor: theme.border,
              color: theme.ink,
              borderRadius: theme.buttonRadius,
            }}
            className="flex h-[38px] w-[38px] shrink-0 items-center justify-center border border-solid bg-transparent cursor-pointer transition-colors hover:bg-black/[0.04]"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </header>

        {/* Scrollable item list */}
        <div className="flex-1 overflow-y-auto px-[20px] py-[8px] sm:px-[24px]">
          {currentCart.items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-[40px] text-center">
              <ShoppingBag
                style={{ color: theme.muted }}
                className="mb-[14px] h-[30px] w-[30px] stroke-[1.5]"
              />
              <p
                style={{ fontFamily: theme.headingFont, color: theme.ink }}
                className="m-0 text-[21px] font-normal"
              >
                Your bag is empty
              </p>
              <p
                style={{ color: theme.muted }}
                className="m-0 mt-[6px] max-w-[280px] text-[13.5px] leading-[1.5]"
              >
                Add items from {theme.displayName} to begin your Cash on Delivery order.
              </p>

              <button
                type="button"
                onClick={() => onBrowseMenu(activeBrandSlug)}
                style={{
                  backgroundColor: theme.accent,
                  color: theme.accentText,
                  borderRadius: theme.buttonRadius,
                }}
                className="mt-[22px] inline-flex h-[44px] items-center justify-center gap-[8px] border-0 px-[22px] text-[13.5px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
              >
                <span>Browse Menu</span>
              </button>

              {otherActiveSlug && otherBrandTheme && otherTotals && otherTotals.itemCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveBrandSlug(otherActiveSlug);
                    setConfirmingClear(false);
                  }}
                  style={{ color: theme.ink }}
                  className="mt-[18px] border-0 bg-transparent text-[13px] font-medium underline underline-offset-4 decoration-black/25 cursor-pointer hover:opacity-75"
                >
                  View active bag from {otherBrandTheme.displayName} ({otherTotals.itemCount})
                </button>
              )}
            </div>
          ) : (
            <div>
              {currentCart.items.map((item) => (
                <div
                  key={item.productId}
                  style={{ borderColor: theme.border }}
                  className="flex gap-[14px] border-b border-solid py-[18px]"
                >
                  <CartItemThumb
                    src={item.imageUrl}
                    alt={item.name}
                    fallbackLogo={theme.fallbackLogo}
                    fallbackBg={theme.surfaceAlt}
                    logoBg={theme.logoBg}
                    logoPadding={theme.logoPadding}
                  />

                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-[8px]">
                      <div className="min-w-0">
                        <p
                          style={{ color: theme.ink }}
                          className="m-0 text-[14.5px] font-semibold leading-[1.3]"
                        >
                          {item.name}
                        </p>
                        <p
                          style={{ color: theme.muted }}
                          className="m-0 mt-[3px] text-[12.5px] tabular-nums"
                        >
                          {formatMoney(item.unitPrice, item.currency)} each
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => removeItem(activeBrandSlug, item.productId)}
                        style={{ color: theme.muted }}
                        className="flex h-[28px] w-[28px] shrink-0 items-center justify-center border-0 bg-transparent cursor-pointer transition-colors hover:text-[#8F222D]"
                      >
                        <Trash2 className="h-[15px] w-[15px]" />
                      </button>
                    </div>

                    <div className="mt-auto flex items-center justify-between gap-[10px] pt-[12px]">
                      <div
                        style={{ borderColor: theme.border, borderRadius: theme.buttonRadius }}
                        className="inline-flex h-[34px] items-center border border-solid"
                      >
                        <button
                          type="button"
                          aria-label={`Decrease quantity of ${item.name}`}
                          onClick={() =>
                            setQuantity(activeBrandSlug, item.productId, item.quantity - 1)
                          }
                          style={{ color: theme.ink }}
                          className="flex h-full w-[32px] items-center justify-center border-0 bg-transparent cursor-pointer transition-colors hover:bg-black/[0.05]"
                        >
                          <Minus className="h-[13px] w-[13px]" />
                        </button>
                        <span className="min-w-[26px] text-center text-[13px] font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase quantity of ${item.name}`}
                          onClick={() =>
                            setQuantity(activeBrandSlug, item.productId, item.quantity + 1)
                          }
                          style={{ color: theme.ink }}
                          className="flex h-full w-[32px] items-center justify-center border-0 bg-transparent cursor-pointer transition-colors hover:bg-black/[0.05]"
                        >
                          <Plus className="h-[13px] w-[13px]" />
                        </button>
                      </div>

                      <span
                        style={{ color: theme.ink }}
                        className="text-[14px] font-semibold tabular-nums"
                      >
                        {formatMoney(item.unitPrice * item.quantity, item.currency)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}

              {/* Secondary actions: Add more & Clear bag (2-step inline confirmation) */}
              <div className="flex flex-wrap items-center justify-between gap-[10px] py-[16px]">
                <button
                  type="button"
                  onClick={() => onBrowseMenu(activeBrandSlug)}
                  style={{ color: theme.accent }}
                  className="inline-flex items-center gap-[5px] border-0 bg-transparent p-0 text-[13px] font-semibold cursor-pointer hover:opacity-80"
                >
                  <Plus className="h-[14px] w-[14px]" />
                  <span>Add more items</span>
                </button>

                {confirmingClear ? (
                  <div className="flex items-center gap-[12px] text-[12.5px]">
                    <span style={{ color: theme.muted }}>Clear all items?</span>
                    <button
                      type="button"
                      onClick={handleClearConfirm}
                      className="border-0 bg-transparent p-0 font-semibold text-[#8F222D] cursor-pointer underline underline-offset-2"
                    >
                      Confirm clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingClear(false)}
                      style={{ color: theme.muted }}
                      className="border-0 bg-transparent p-0 font-medium cursor-pointer hover:opacity-80"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingClear(true)}
                    style={{ color: theme.muted }}
                    className="border-0 bg-transparent p-0 text-[12.5px] font-medium cursor-pointer hover:text-[#8F222D]"
                  >
                    Clear bag
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sticky summary footer */}
        {currentCart.items.length > 0 && (
          <footer
            style={{ borderColor: theme.border, backgroundColor: theme.surfaceAlt }}
            className="shrink-0 space-y-[14px] border-t border-solid px-[20px] py-[18px] sm:px-[24px] sm:py-[20px]"
          >
            <div className="space-y-[7px] text-[13.5px]">
              <div className="flex justify-between" style={{ color: theme.muted }}>
                <span>Subtotal</span>
                <span className="tabular-nums font-medium" style={{ color: theme.ink }}>
                  {formatMoney(totals.subtotal, totals.currency)}
                </span>
              </div>
              <div className="flex justify-between" style={{ color: theme.muted }}>
                <span>Delivery fee</span>
                <span className="tabular-nums font-medium" style={{ color: theme.ink }}>
                  {totals.deliveryFee === 0
                    ? 'PKR 0 (Free)'
                    : formatMoney(totals.deliveryFee, totals.currency)}
                </span>
              </div>
              <div
                style={{ borderColor: theme.border }}
                className="flex items-baseline justify-between border-t border-solid pt-[10px]"
              >
                <div>
                  <span style={{ color: theme.ink }} className="text-[15.5px] font-semibold">
                    Total
                  </span>
                  <span style={{ color: theme.muted }} className="ml-[8px] text-[12px]">
                    Cash on Delivery
                  </span>
                </div>
                <span
                  style={{ color: theme.ink }}
                  className="text-[18px] font-bold tabular-nums"
                >
                  {formatMoney(totals.total, totals.currency)}
                </span>
              </div>
            </div>

            {!LIVE_CHECKOUT_ENABLED && (
              <p className="m-0 text-[12px] leading-[1.45]" style={{ color: theme.muted }}>
                Checkout preview only — order submission is paused until final menu pricing is confirmed.
              </p>
            )}

            <button
              type="button"
              onClick={() => onProceedToCheckout(activeBrandSlug)}
              style={{
                backgroundColor: theme.accent,
                color: theme.accentText,
                borderRadius: theme.buttonRadius,
              }}
              className="flex h-[48px] w-full items-center justify-center gap-[8px] border-0 px-[18px] text-[14px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
            >
              <span>Proceed to Checkout</span>
              <ArrowRight className="h-[16px] w-[16px]" />
            </button>
          </footer>
        )}
      </motion.aside>
    </div>
  );
}
