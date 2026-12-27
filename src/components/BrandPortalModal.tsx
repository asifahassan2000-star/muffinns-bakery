import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, ArrowRight, PackageSearch, RefreshCw, ShoppingBag, X } from 'lucide-react';
import { calculateCartTotals } from '../lib/cart';
import { buildBrandCatalogSlice, type CatalogData } from '../lib/catalog';
import { BRAND_ORDER, BRAND_THEMES, getBrandTheme, LIVE_CHECKOUT_ENABLED } from '../lib/config';
import { formatMoney, type BrandSlug } from '../lib/types';
import { useCart } from '../context/CartContext';

interface BrandPortalModalProps {
  isOpen: boolean;
  catalog: CatalogData | null;
  isLoading: boolean;
  error: string | null;
  onReload: () => void;
  onClose: () => void;
  onSelectBrand: (slug: BrandSlug) => void;
  onOpenCart: (slug: BrandSlug) => void;
  onOpenTracking: () => void;
}

function BrandHeroImage({
  src,
  alt,
  fallbackLogo,
  fallbackBg,
  brandName,
  headingFont,
  ink,
  fit = 'cover',
}: {
  src: string;
  alt: string;
  fallbackLogo: string;
  fallbackBg: string;
  brandName: string;
  headingFont: string;
  ink: string;
  fit?: 'cover' | 'contain';
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        style={{ backgroundColor: fallbackBg }}
        className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-[10px] px-[20px] text-center"
      >
        <img
          src={fallbackLogo}
          alt={brandName}
          className="h-[46px] w-auto max-w-[140px] object-contain opacity-90"
        />
        <span
          style={{ fontFamily: headingFont, color: ink }}
          className="text-[16px] leading-[1.2]"
        >
          {brandName}
        </span>
      </div>
    );
  }

  return (
    <div
      style={{ backgroundColor: fallbackBg }}
      className={`aspect-[4/3] w-full overflow-hidden ${fit === 'contain' ? 'flex items-center justify-center p-[12px]' : ''}`}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="eager"
        onError={() => setFailed(true)}
        className={`h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.035] ${
          fit === 'contain' ? 'object-contain' : 'object-cover'
        }`}
      />
    </div>
  );
}

export default function BrandPortalModal({
  isOpen,
  catalog,
  isLoading,
  error,
  onReload,
  onClose,
  onSelectBrand,
  onOpenCart,
  onOpenTracking,
}: BrandPortalModalProps) {
  const { carts, activeCartBrandSlug } = useCart();
  const portalTheme = BRAND_THEMES.portal;

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeCartTotals = activeCartBrandSlug
    ? calculateCartTotals(carts[activeCartBrandSlug])
    : null;
  const activeCartBrandTheme = activeCartBrandSlug
    ? getBrandTheme(activeCartBrandSlug)
    : null;

  const orderedSlugs: BrandSlug[] = catalog
    ? [
        ...BRAND_ORDER.filter((slug) =>
          catalog.brands.some((b) => b.slug === slug && b.is_active)
        ),
        ...catalog.brands
          .filter((b) => b.is_active && !BRAND_ORDER.includes(b.slug))
          .map((b) => b.slug),
      ]
    : BRAND_ORDER;

  return (
    <div
      className="muffinns-order-ui fixed inset-0 z-[10000] flex items-center justify-center bg-black/55 p-0 sm:p-[20px] backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Order from Muffinns"
    >
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: portalTheme.surface,
          color: portalTheme.ink,
          fontFamily: portalTheme.bodyFont,
          fontSize: '14px',
          lineHeight: 1.5,
          borderColor: portalTheme.border,
          borderRadius: portalTheme.cardRadius,
          boxShadow: '0 24px 72px rgba(0, 0, 0, 0.26)',
        }}
        className="flex h-[100dvh] sm:h-auto sm:max-h-[90dvh] w-full max-w-[1080px] flex-col overflow-hidden sm:border sm:border-solid"
      >
        {/* Single-row editorial header */}
        <header
          style={{ borderColor: portalTheme.border, backgroundColor: portalTheme.surface }}
          className="flex shrink-0 items-center justify-between gap-[16px] border-b border-solid px-[20px] py-[16px] sm:px-[32px] sm:py-[20px]"
        >
          <div className="flex min-w-0 items-center gap-[14px]">
            <div
              style={{
                backgroundColor: portalTheme.logoBg,
                padding: portalTheme.logoPadding,
                borderRadius: '5px',
              }}
              className="flex shrink-0 items-center justify-center"
            >
              <img
                src={portalTheme.fallbackLogo}
                alt="Patashay Muffinns"
                className="h-[34px] sm:h-[38px] w-auto max-w-[130px] object-contain"
              />
            </div>
            <div className="min-w-0">
              <h2
                style={{
                  fontFamily: portalTheme.headingFont,
                  color: portalTheme.ink,
                  fontSize: '21px',
                  fontWeight: 400,
                  lineHeight: 1.2,
                  letterSpacing: '-0.01em',
                  textTransform: 'none',
                  margin: 0,
                }}
              >
                Order from Muffinns
              </h2>
              <p
                style={{
                  color: portalTheme.muted,
                  fontSize: '13px',
                  lineHeight: 1.4,
                  margin: '3px 0 0',
                }}
                className="hidden sm:block"
              >
                Select one of our three kitchens to browse its menu. Orders are prepared separately per kitchen.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-[10px]">
            {activeCartBrandSlug && activeCartTotals && activeCartTotals.itemCount > 0 && (
              <button
                type="button"
                onClick={() => onOpenCart(activeCartBrandSlug)}
                style={{
                  borderColor: portalTheme.border,
                  color: portalTheme.ink,
                  borderRadius: portalTheme.buttonRadius,
                }}
                className="hidden sm:inline-flex h-[40px] items-center gap-[7px] border border-solid bg-transparent px-[14px] text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-black/[0.04] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E4749]"
              >
                <ShoppingBag className="h-[15px] w-[15px]" />
                <span>{activeCartBrandTheme?.shortLabel}</span>
                <span style={{ color: portalTheme.muted }} className="tabular-nums">
                  {activeCartTotals.itemCount} · {formatMoney(activeCartTotals.subtotal, 'PKR')}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ordering portal"
              style={{
                borderColor: portalTheme.border,
                color: portalTheme.ink,
                borderRadius: portalTheme.buttonRadius,
              }}
              className="flex h-[40px] w-[40px] shrink-0 items-center justify-center border border-solid bg-transparent cursor-pointer transition-colors hover:bg-black/[0.04] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E4749]"
            >
              <X className="h-[18px] w-[18px]" />
            </button>
          </div>
        </header>

        {/* Scrollable brand grid */}
        <div className="flex-1 overflow-y-auto px-[20px] py-[24px] sm:px-[32px] sm:py-[28px]">
          {!LIVE_CHECKOUT_ENABLED && (
            <p
              style={{
                color: portalTheme.muted,
                borderColor: portalTheme.border,
                fontSize: '13px',
                lineHeight: 1.5,
                margin: '0 0 22px',
                paddingBottom: '14px',
              }}
              className="border-b border-solid"
            >
              Menu preview mode — you can explore live menus and build your bag in PKR. Order submission is temporarily paused while final prices are confirmed.
            </p>
          )}

          {isLoading && (
            <div className="grid grid-cols-1 gap-[24px] sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="space-y-[12px]">
                  <div
                    style={{ backgroundColor: portalTheme.surfaceAlt }}
                    className="aspect-[4/3] w-full animate-pulse rounded-[4px]"
                  />
                  <div
                    style={{ backgroundColor: portalTheme.surfaceAlt }}
                    className="h-[22px] w-2/3 animate-pulse rounded-[3px]"
                  />
                  <div
                    style={{ backgroundColor: portalTheme.surfaceAlt }}
                    className="h-[34px] w-full animate-pulse rounded-[3px]"
                  />
                </div>
              ))}
            </div>
          )}

          {!isLoading && error && (
            <div
              style={{ borderColor: portalTheme.border, backgroundColor: portalTheme.surfaceAlt }}
              className="flex flex-col items-center justify-center gap-[14px] rounded-[6px] border border-solid px-[24px] py-[44px] text-center"
            >
              <AlertCircle className="h-[26px] w-[26px] text-[#8F222D]" />
              <p className="m-0 max-w-[420px] text-[14px] leading-[1.5]" style={{ color: portalTheme.ink }}>
                {error}
              </p>
              <button
                type="button"
                onClick={onReload}
                style={{
                  backgroundColor: portalTheme.accent,
                  color: portalTheme.accentText,
                  borderRadius: portalTheme.buttonRadius,
                }}
                className="inline-flex h-[42px] items-center gap-[8px] border-0 px-[18px] text-[13px] font-medium cursor-pointer hover:opacity-90"
              >
                <RefreshCw className="h-[15px] w-[15px]" />
                <span>Try again</span>
              </button>
            </div>
          )}

          {!isLoading && !error && (
            <div className="grid grid-cols-1 gap-x-[24px] gap-y-[32px] sm:grid-cols-2 lg:grid-cols-3">
              {orderedSlugs.map((slug) => {
                const slice = buildBrandCatalogSlice(catalog, slug);
                const theme = getBrandTheme(slug);
                const brandName = slice?.brand.name || theme.displayName;
                const tagline = slice?.brand.tagline || theme.portalSummary;
                const city = slice?.brand.city || null;
                const categoryCount = slice?.categories.length ?? 0;
                const productCount = slice?.allProducts.length ?? 0;
                const cartTotals = calculateCartTotals(carts[slug]);

                const metaParts: string[] = [];
                if (city) metaParts.push(city);
                if (categoryCount > 0) {
                  metaParts.push(`${categoryCount} ${categoryCount === 1 ? 'section' : 'sections'}`);
                }
                if (productCount > 0) {
                  metaParts.push(`${productCount} items`);
                }

                return (
                  <article
                    key={slug}
                    style={{
                      borderColor: portalTheme.border,
                      backgroundColor: portalTheme.surface,
                      borderRadius: portalTheme.cardRadius,
                    }}
                    className="group flex flex-col overflow-hidden border border-solid transition-shadow duration-200 hover:shadow-[0_10px_28px_rgba(23,22,20,0.09)]"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectBrand(slug)}
                      className="flex flex-1 flex-col border-0 bg-transparent p-0 text-left cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#0E4749]"
                    >
                      <BrandHeroImage
                        src={theme.heroImage}
                        alt={brandName}
                        fallbackLogo={slice?.brand.logo_url || theme.fallbackLogo}
                        fallbackBg={theme.surfaceAlt}
                        brandName={brandName}
                        headingFont={theme.headingFont}
                        ink={theme.ink}
                        fit={theme.heroFit}
                      />

                      <div className="flex flex-1 flex-col p-[20px]">
                        <div className="mb-[14px] flex h-[44px] items-center">
                          <div
                            style={{
                              backgroundColor: theme.logoBg,
                              padding: theme.logoPadding,
                              borderRadius: theme.logoBg !== 'transparent' ? '5px' : '0',
                            }}
                            className="inline-flex h-[44px] items-center justify-center"
                          >
                            <img
                              src={theme.fallbackLogo}
                              alt={`${brandName} logo`}
                              className="h-[36px] w-auto max-w-[144px] object-contain"
                            />
                          </div>
                        </div>

                        <h3
                          style={{
                            fontFamily: theme.headingFont,
                            color: portalTheme.ink,
                            fontSize: '20px',
                            fontWeight: 400,
                            lineHeight: 1.25,
                            letterSpacing: '-0.01em',
                            textTransform: 'none',
                            margin: 0,
                          }}
                        >
                          {brandName}
                        </h3>

                        <p
                          style={{
                            color: portalTheme.muted,
                            fontSize: '13.5px',
                            lineHeight: 1.55,
                            margin: '8px 0 0',
                          }}
                          className="line-clamp-2"
                        >
                          {tagline}
                        </p>

                        {(metaParts.length > 0 || cartTotals.itemCount > 0) && (
                          <p
                            style={{
                              color: portalTheme.muted,
                              fontSize: '12px',
                              lineHeight: 1.4,
                              margin: '12px 0 16px',
                            }}
                            className="tabular-nums"
                          >
                            {metaParts.join(' · ')}
                            {cartTotals.itemCount > 0 && (
                              <span style={{ color: theme.accent, fontWeight: 600 }}>
                                {metaParts.length > 0 ? ' · ' : ''}
                                {cartTotals.itemCount} in bag
                              </span>
                            )}
                          </p>
                        )}

                        <div
                          style={{
                            borderColor: portalTheme.border,
                            paddingTop: '14px',
                            marginTop: 'auto',
                            fontSize: '13px',
                            fontWeight: 600,
                          }}
                          className="flex items-center justify-between border-t border-solid"
                        >
                          <span style={{ color: theme.accent }}>View Menu</span>
                          <ArrowRight
                            style={{ color: theme.accent }}
                            className="h-[16px] w-[16px] transition-transform duration-200 group-hover:translate-x-[3px]"
                          />
                        </div>
                      </div>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Quiet footer strip */}
        <footer
          style={{ borderColor: portalTheme.border, backgroundColor: portalTheme.surfaceAlt }}
          className="flex shrink-0 flex-wrap items-center justify-between gap-[12px] border-t border-solid px-[20px] py-[13px] sm:px-[32px]"
        >
          <p style={{ color: portalTheme.muted }} className="m-0 text-[12px] leading-[1.4]">
            Cash on Delivery · Prices in PKR · One kitchen per order
          </p>
          <button
            type="button"
            onClick={onOpenTracking}
            style={{ color: portalTheme.ink }}
            className="inline-flex h-[34px] items-center gap-[6px] border-0 bg-transparent px-[4px] text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer underline underline-offset-4 decoration-[#0E4749]/40 transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E4749]"
          >
            <PackageSearch className="h-[15px] w-[15px]" />
            <span>Track an order</span>
          </button>
        </footer>
      </motion.div>
    </div>
  );
}
