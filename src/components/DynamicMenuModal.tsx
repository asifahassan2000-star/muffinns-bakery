import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Minus,
  PackageSearch,
  Plus,
  RefreshCw,
  ShoppingBag,
  X,
} from 'lucide-react';
import { calculateCartTotals } from '../lib/cart';
import { buildBrandCatalogSlice, type CatalogData } from '../lib/catalog';
import { getBrandTheme, LIVE_CHECKOUT_ENABLED } from '../lib/config';
import { formatMoney, type BrandSlug, type Product } from '../lib/types';
import { useCart } from '../context/CartContext';

interface DynamicMenuModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialBrandSlug: BrandSlug;
  catalog: CatalogData | null;
  isLoading: boolean;
  error: string | null;
  onReload: () => void;
  onOpenCart: (brandSlug: BrandSlug) => void;
  onOpenPortal: () => void;
  onOpenTracking: () => void;
}

function ProductImage({
  src,
  alt,
  fallbackLogo,
  fallbackBg,
  logoBg,
  logoPadding,
  headingFont,
  ink,
  unavailable,
}: {
  src: string | null;
  alt: string;
  fallbackLogo: string;
  fallbackBg: string;
  logoBg: string;
  logoPadding: string;
  headingFont: string;
  ink: string;
  unavailable?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        style={{ backgroundColor: fallbackBg }}
        className={`flex aspect-[4/3] w-full flex-col items-center justify-center gap-[10px] px-[18px] text-center ${
          unavailable ? 'opacity-60 grayscale' : ''
        }`}
      >
        <div
          style={{
            backgroundColor: logoBg,
            padding: logoPadding,
            borderRadius: logoBg !== 'transparent' ? '5px' : '0',
          }}
          className="inline-flex items-center justify-center"
        >
          <img
            src={fallbackLogo}
            alt={alt}
            className="h-[40px] w-auto max-w-[120px] object-contain opacity-95"
          />
        </div>
        <span
          style={{
            fontFamily: headingFont,
            color: ink,
            fontSize: '13.5px',
            lineHeight: 1.3,
          }}
          className="line-clamp-2 opacity-75"
        >
          {alt}
        </span>
      </div>
    );
  }

  return (
    <div style={{ backgroundColor: fallbackBg }} className="aspect-[4/3] w-full overflow-hidden">
      <img
        src={src}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover transition-transform duration-500 ease-out ${
          unavailable ? 'opacity-55 grayscale' : 'group-hover:scale-[1.03]'
        }`}
      />
    </div>
  );
}

export default function DynamicMenuModal({
  isOpen,
  onClose,
  initialBrandSlug,
  catalog,
  isLoading,
  error,
  onReload,
  onOpenCart,
  onOpenPortal,
  onOpenTracking,
}: DynamicMenuModalProps) {
  const {
    carts,
    addItem,
    setQuantity,
    lastError,
    clearError,
    pendingConflict,
    resolveBrandConflict,
  } = useCart();

  const [selectedBrandSlug, setSelectedBrandSlug] = useState<BrandSlug>(initialBrandSlug);
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  const isManualScrollRef = useRef<boolean>(false);
  const manualScrollTimerRef = useRef<number | null>(null);
  const addedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedBrandSlug(initialBrandSlug);
      setActiveCategoryId('all');
      clearError();
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    }
  }, [isOpen, initialBrandSlug, clearError]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingConflict) {
          resolveBrandConflict(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, pendingConflict, resolveBrandConflict]);

  useEffect(() => {
    return () => {
      if (manualScrollTimerRef.current) window.clearTimeout(manualScrollTimerRef.current);
      if (addedTimerRef.current) window.clearTimeout(addedTimerRef.current);
    };
  }, []);

  const theme = getBrandTheme(selectedBrandSlug);
  const slice = useMemo(
    () => buildBrandCatalogSlice(catalog, selectedBrandSlug),
    [catalog, selectedBrandSlug]
  );

  const nonEmptyCategories = useMemo(
    () => (slice ? slice.categories.filter((c) => c.products.length > 0) : []),
    [slice]
  );

  // Scroll-spy keeps active category underline synchronized with scroll position
  useEffect(() => {
    if (!isOpen || nonEmptyCategories.length === 0) return;
    const container = scrollContainerRef.current;
    if (!container) return;

    const handleScroll = () => {
      if (isManualScrollRef.current) return;
      const containerTop = container.getBoundingClientRect().top;
      if (container.scrollTop < 120) {
        setActiveCategoryId('all');
        return;
      }

      let currentId = nonEmptyCategories[0].id;
      for (const cat of nonEmptyCategories) {
        const el = sectionRefs.current[cat.id];
        if (!el) continue;
        const offset = el.getBoundingClientRect().top - containerTop;
        if (offset <= 165) {
          currentId = cat.id;
        }
      }
      setActiveCategoryId(currentId);
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, [isOpen, nonEmptyCategories]);

  if (!isOpen) return null;

  const brandCart = carts[selectedBrandSlug];
  const brandTotals = calculateCartTotals(brandCart);

  const getProductQty = (productId: string): number =>
    brandCart?.items.find((item) => item.productId === productId)?.quantity ?? 0;

  const handleCategoryClick = (categoryId: string) => {
    setActiveCategoryId(categoryId);
    const container = scrollContainerRef.current;
    if (!container) return;

    isManualScrollRef.current = true;
    if (manualScrollTimerRef.current) window.clearTimeout(manualScrollTimerRef.current);

    if (categoryId === 'all') {
      container.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      const target = sectionRefs.current[categoryId];
      if (target) {
        const containerRect = container.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const stickyOffset = 72;
        const nextTop = container.scrollTop + (targetRect.top - containerRect.top) - stickyOffset;
        container.scrollTo({ top: Math.max(0, nextTop), behavior: 'smooth' });
      }
    }

    manualScrollTimerRef.current = window.setTimeout(() => {
      isManualScrollRef.current = false;
    }, 650);
  };

  const triggerAddedFeedback = (productId: string) => {
    setJustAddedId(productId);
    if (addedTimerRef.current) window.clearTimeout(addedTimerRef.current);
    addedTimerRef.current = window.setTimeout(() => setJustAddedId(null), 950);
  };

  const handleAddProduct = (product: Product) => {
    if (!slice || !product.is_available) return;
    const ok = addItem(
      { id: slice.brand.id, slug: slice.brand.slug, name: slice.brand.name },
      product,
      1
    );
    if (ok) {
      triggerAddedFeedback(product.id);
    }
  };

  const handleConfirmReplace = () => {
    const productId = pendingConflict?.product.id;
    const ok = resolveBrandConflict(true);
    if (ok && productId) {
      triggerAddedFeedback(productId);
    }
  };

  const displayBrandName = slice?.brand.name || theme.displayName;
  const introMeta: string[] = [];
  if (slice?.brand.city) introMeta.push(slice.brand.city);
  if (nonEmptyCategories.length > 0) {
    introMeta.push(
      `${nonEmptyCategories.length} ${nonEmptyCategories.length === 1 ? 'category' : 'categories'}`
    );
  }
  if (slice && slice.allProducts.length > 0) {
    introMeta.push(`${slice.allProducts.length} items`);
  }

  return (
    <div
      className="muffinns-order-ui fixed inset-0 z-[10000] flex items-center justify-center bg-black/55 p-0 sm:p-[18px] backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${displayBrandName} Menu`}
    >
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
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
        className="relative flex h-[100dvh] sm:h-[min(92dvh,920px)] w-full max-w-[1240px] flex-col overflow-hidden sm:border sm:border-solid"
      >
        {/* Single-row 3-zone header */}
        <header
          style={{ borderColor: theme.border, backgroundColor: theme.surface }}
          className="flex shrink-0 items-center justify-between gap-[12px] border-b border-solid px-[16px] py-[12px] sm:px-[28px] sm:py-[14px]"
        >
          {/* Left zone: Back to brands + logo + title */}
          <div className="flex min-w-0 items-center gap-[12px] sm:gap-[14px]">
            <button
              type="button"
              onClick={onOpenPortal}
              style={{
                borderColor: theme.border,
                color: theme.ink,
                borderRadius: theme.buttonRadius,
                fontSize: '13px',
                fontWeight: 500,
              }}
              className="inline-flex h-[38px] items-center gap-[6px] border border-solid bg-transparent px-[10px] sm:px-[12px] whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-black/[0.04] focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <ArrowLeft className="h-[15px] w-[15px]" />
              <span className="hidden sm:inline">All brands</span>
            </button>

            <div className="flex min-w-0 items-center gap-[10px]">
              <div
                style={{
                  backgroundColor: theme.logoBg,
                  padding: theme.logoBg !== 'transparent' ? '3px 7px' : '0',
                  borderRadius: theme.logoBg !== 'transparent' ? '4px' : '0',
                }}
                className="hidden sm:inline-flex shrink-0 items-center justify-center"
              >
                <img
                  src={theme.fallbackLogo}
                  alt={displayBrandName}
                  className="h-[28px] w-auto max-w-[116px] object-contain"
                />
              </div>
              <span
                style={{
                  fontFamily: theme.headingFont,
                  color: theme.ink,
                  fontSize: '18px',
                  fontWeight: 400,
                  lineHeight: 1.2,
                  textTransform: 'none',
                }}
                className="truncate"
              >
                {displayBrandName}
              </span>
            </div>
          </div>

          {/* Right zone: Track + Bag + Close */}
          <div className="flex shrink-0 items-center gap-[8px]">
            <button
              type="button"
              onClick={onOpenTracking}
              style={{ color: theme.muted }}
              className="hidden md:inline-flex h-[38px] items-center gap-[6px] border-0 bg-transparent px-[10px] text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-black focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <PackageSearch className="h-[15px] w-[15px]" />
              <span>Track</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenCart(selectedBrandSlug)}
              style={{
                backgroundColor: theme.accent,
                color: theme.accentText,
                borderRadius: theme.buttonRadius,
              }}
              aria-label={`Open bag (${brandTotals.itemCount} items)`}
              className="inline-flex h-[38px] items-center gap-[7px] border-0 px-[12px] sm:px-[16px] text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <ShoppingBag className="h-[15px] w-[15px]" />
              <span>Bag</span>
              <span className="tabular-nums opacity-90">({brandTotals.itemCount})</span>
              {brandTotals.itemCount > 0 && (
                <span className="hidden sm:inline tabular-nums opacity-90">
                  · {formatMoney(brandTotals.subtotal, 'PKR')}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              style={{
                borderColor: theme.border,
                color: theme.ink,
                borderRadius: theme.buttonRadius,
              }}
              className="flex h-[38px] w-[38px] shrink-0 items-center justify-center border border-solid bg-transparent cursor-pointer transition-colors hover:bg-black/[0.04] focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <X className="h-[18px] w-[18px]" />
            </button>
          </div>
        </header>

        {/* Scrollable editorial menu canvas */}
        <div ref={scrollContainerRef} className="relative flex-1 overflow-y-auto">
          {/* Editorial menu intro */}
          <div className="px-[16px] pt-[24px] pb-[20px] sm:px-[32px] sm:pt-[28px] sm:pb-[22px]">
            <div className="flex flex-wrap items-center gap-[16px]">
              <div
                style={{
                  backgroundColor: theme.logoBg,
                  padding: theme.logoPadding,
                  borderRadius: theme.logoBg !== 'transparent' ? '6px' : '0',
                }}
                className="inline-flex shrink-0 items-center justify-center"
              >
                <img
                  src={theme.fallbackLogo}
                  alt={displayBrandName}
                  className="h-[44px] sm:h-[50px] w-auto max-w-[160px] object-contain"
                />
              </div>
              <div className="min-w-0 max-w-[680px]">
                <h1
                  style={{
                    fontFamily: theme.headingFont,
                    color: theme.ink,
                    fontSize: '28px',
                    fontWeight: 400,
                    lineHeight: 1.15,
                    letterSpacing: '-0.01em',
                    textTransform: 'none',
                    margin: 0,
                  }}
                >
                  {displayBrandName}
                </h1>
                <p
                  style={{
                    color: theme.muted,
                    fontSize: '14px',
                    lineHeight: 1.5,
                    margin: '6px 0 0',
                  }}
                >
                  {slice?.brand.tagline || theme.portalSummary}
                </p>
                {introMeta.length > 0 && (
                  <p
                    style={{
                      color: theme.muted,
                      fontSize: '12px',
                      lineHeight: 1.4,
                      margin: '8px 0 0',
                    }}
                    className="tabular-nums"
                  >
                    {introMeta.join(' · ')}
                    {' · '}Cash on Delivery in PKR
                  </p>
                )}
              </div>
            </div>

            {!LIVE_CHECKOUT_ENABLED && (
              <p
                style={{
                  color: theme.muted,
                  borderColor: theme.border,
                  fontSize: '12.5px',
                  lineHeight: 1.5,
                  margin: '16px 0 0',
                  paddingTop: '12px',
                }}
                className="border-t border-solid"
              >
                Live preview menu — order submission is temporarily paused while final items and PKR prices are confirmed.
              </p>
            )}

            {lastError && (
              <div className="mt-[14px] flex items-center justify-between gap-[10px] rounded-[4px] border border-[#fecaca] bg-[#fef2f2] px-[14px] py-[10px] text-[13px] text-[#991b1b]">
                <span className="flex items-center gap-[8px]">
                  <AlertCircle className="h-[15px] w-[15px] shrink-0" />
                  {lastError}
                </span>
                <button
                  type="button"
                  onClick={clearError}
                  aria-label="Dismiss error"
                  className="border-0 bg-transparent text-[#991b1b] cursor-pointer p-[2px]"
                >
                  <X className="h-[14px] w-[14px]" />
                </button>
              </div>
            )}
          </div>

          {/* Sticky underline category navigation */}
          {!isLoading && !error && nonEmptyCategories.length > 0 && (
            <nav
              aria-label="Menu categories"
              style={{ backgroundColor: theme.surface, borderColor: theme.border }}
              className="sticky top-0 z-[20] flex items-center gap-[22px] overflow-x-auto border-y border-solid px-[16px] sm:px-[32px]"
            >
              <button
                type="button"
                onClick={() => handleCategoryClick('all')}
                style={{
                  color: activeCategoryId === 'all' ? theme.ink : theme.muted,
                  borderBottomColor:
                    activeCategoryId === 'all' ? theme.accent : 'transparent',
                }}
                className="h-[46px] shrink-0 border-0 border-b-2 border-solid bg-transparent px-[2px] text-[13px] font-medium whitespace-nowrap cursor-pointer transition-colors hover:opacity-80 focus-visible:outline-2 focus-visible:-outline-offset-2"
              >
                All ({slice?.allProducts.length ?? 0})
              </button>
              {nonEmptyCategories.map((cat) => {
                const isActive = activeCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleCategoryClick(cat.id)}
                    style={{
                      color: isActive ? theme.ink : theme.muted,
                      borderBottomColor: isActive ? theme.accent : 'transparent',
                    }}
                    className="h-[46px] shrink-0 border-0 border-b-2 border-solid bg-transparent px-[2px] text-[13px] font-medium whitespace-nowrap cursor-pointer transition-colors hover:opacity-80 focus-visible:outline-2 focus-visible:-outline-offset-2"
                  >
                    {cat.name}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Main content */}
          <div className="px-[16px] pt-[28px] pb-[96px] sm:px-[32px] sm:pb-[44px]">
            {isLoading && (
              <div className="grid grid-cols-1 gap-x-[28px] gap-y-[36px] md:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="space-y-[12px]">
                    <div
                      style={{ backgroundColor: theme.surfaceAlt }}
                      className="aspect-[4/3] w-full animate-pulse rounded-[4px]"
                    />
                    <div
                      style={{ backgroundColor: theme.surfaceAlt }}
                      className="h-[18px] w-3/5 animate-pulse rounded-[3px]"
                    />
                    <div
                      style={{ backgroundColor: theme.surfaceAlt }}
                      className="h-[34px] w-full animate-pulse rounded-[3px]"
                    />
                    <div
                      style={{ backgroundColor: theme.surfaceAlt }}
                      className="h-[36px] w-full animate-pulse rounded-[3px]"
                    />
                  </div>
                ))}
              </div>
            )}

            {!isLoading && error && (
              <div
                style={{ borderColor: theme.border, backgroundColor: theme.surfaceAlt }}
                className="flex flex-col items-center justify-center gap-[14px] rounded-[6px] border border-solid px-[24px] py-[48px] text-center"
              >
                <AlertCircle className="h-[26px] w-[26px] text-[#8F222D]" />
                <p className="m-0 max-w-[420px] text-[14px] leading-[1.5]" style={{ color: theme.ink }}>
                  {error}
                </p>
                <button
                  type="button"
                  onClick={onReload}
                  style={{
                    backgroundColor: theme.accent,
                    color: theme.accentText,
                    borderRadius: theme.buttonRadius,
                  }}
                  className="inline-flex h-[42px] items-center gap-[8px] border-0 px-[18px] text-[13px] font-medium cursor-pointer hover:opacity-90"
                >
                  <RefreshCw className="h-[15px] w-[15px]" />
                  <span>Try again</span>
                </button>
              </div>
            )}

            {!isLoading && !error && slice && nonEmptyCategories.length === 0 && (
              <div
                style={{ borderColor: theme.border, backgroundColor: theme.surfaceAlt }}
                className="rounded-[6px] border border-solid px-[24px] py-[48px] text-center"
              >
                <p
                  style={{ fontFamily: theme.headingFont, color: theme.ink }}
                  className="m-0 text-[20px]"
                >
                  No menu items published yet
                </p>
                <p style={{ color: theme.muted }} className="m-0 mt-[6px] text-[14px]">
                  Please check back soon or choose another Muffinns kitchen.
                </p>
              </div>
            )}

            {!isLoading && !error && slice && (
              <div className="space-y-[44px]">
                {nonEmptyCategories.map((cat) => (
                  <section
                    key={cat.id}
                    id={`menu-cat-${cat.id}`}
                    ref={(el) => {
                      sectionRefs.current[cat.id] = el;
                    }}
                    aria-labelledby={`menu-heading-${cat.id}`}
                  >
                    <header
                      style={{ borderColor: theme.border }}
                      className="mb-[22px] flex flex-wrap items-baseline justify-between gap-[10px] border-b border-solid pb-[12px]"
                    >
                      <div>
                        <h2
                          id={`menu-heading-${cat.id}`}
                          style={{
                            fontFamily: theme.headingFont,
                            color: theme.ink,
                            fontSize: '22px',
                            fontWeight: 400,
                            lineHeight: 1.25,
                            letterSpacing: '-0.01em',
                            textTransform: 'none',
                            margin: 0,
                          }}
                        >
                          {cat.name}
                        </h2>
                        {cat.description && (
                          <p
                            style={{
                              color: theme.muted,
                              fontSize: '13.5px',
                              lineHeight: 1.5,
                              margin: '5px 0 0',
                            }}
                            className="max-w-[640px]"
                          >
                            {cat.description}
                          </p>
                        )}
                      </div>
                      <span
                        style={{ color: theme.muted, fontSize: '12px' }}
                        className="tabular-nums"
                      >
                        {cat.products.length} {cat.products.length === 1 ? 'item' : 'items'}
                      </span>
                    </header>

                    <div className="grid grid-cols-1 gap-x-[28px] gap-y-[36px] md:grid-cols-2 lg:grid-cols-3">
                      {cat.products.map((product) => {
                        const qty = getProductQty(product.id);
                        const wasJustAdded = justAddedId === product.id;

                        const kickerParts: string[] = [];
                        if (!product.is_available) kickerParts.push('Sold out');
                        if (product.badge) kickerParts.push(product.badge);
                        if (product.calories_info) kickerParts.push(product.calories_info);

                        return (
                          <article key={product.id} className="group flex flex-col">
                            <div
                              style={{ borderRadius: '4px' }}
                              className="overflow-hidden"
                            >
                              <ProductImage
                                src={product.image_url}
                                alt={product.name}
                                fallbackLogo={theme.fallbackLogo}
                                fallbackBg={theme.surfaceAlt}
                                logoBg={theme.logoBg}
                                logoPadding={theme.logoPadding}
                                headingFont={theme.headingFont}
                                ink={theme.ink}
                                unavailable={!product.is_available}
                              />
                            </div>

                            <div className="flex flex-1 flex-col pt-[14px]">
                              {kickerParts.length > 0 && (
                                <p
                                  style={{
                                    color: !product.is_available ? '#8F222D' : theme.muted,
                                    fontSize: '11.5px',
                                    fontWeight: 500,
                                    lineHeight: 1.35,
                                    margin: '0 0 6px',
                                  }}
                                >
                                  {kickerParts.join(' · ')}
                                </p>
                              )}

                              <h3
                                style={{
                                  fontFamily: theme.headingFont,
                                  color: theme.ink,
                                  fontSize: '17px',
                                  fontWeight: 400,
                                  lineHeight: 1.3,
                                  letterSpacing: '-0.005em',
                                  textTransform: 'none',
                                  margin: 0,
                                }}
                              >
                                {product.name}
                              </h3>

                              {product.description && (
                                <p
                                  style={{
                                    color: theme.muted,
                                    fontSize: '13.5px',
                                    lineHeight: 1.5,
                                    margin: '6px 0 16px',
                                  }}
                                  className="line-clamp-2"
                                >
                                  {product.description}
                                </p>
                              )}

                              {/* Baseline hairline price + action row */}
                              <div
                                style={{ borderColor: theme.border }}
                                className="mt-auto flex items-center justify-between gap-[12px] border-t border-solid pt-[12px]"
                              >
                                <span
                                  style={{ color: theme.ink }}
                                  className="text-[15px] font-semibold tabular-nums"
                                >
                                  {formatMoney(product.price, product.currency)}
                                </span>

                                {!product.is_available ? (
                                  <button
                                    type="button"
                                    disabled
                                    style={{
                                      borderColor: theme.border,
                                      color: theme.muted,
                                      borderRadius: theme.buttonRadius,
                                    }}
                                    className="h-[36px] border border-solid bg-transparent px-[14px] text-[12.5px] font-medium whitespace-nowrap shrink-0 opacity-70 cursor-not-allowed"
                                  >
                                    Unavailable
                                  </button>
                                ) : qty > 0 ? (
                                  <div
                                    style={{
                                      borderColor: theme.accent,
                                      borderRadius: theme.buttonRadius,
                                      color: theme.ink,
                                    }}
                                    className="inline-flex h-[36px] items-center border border-solid"
                                  >
                                    <button
                                      type="button"
                                      aria-label={`Decrease quantity of ${product.name}`}
                                      onClick={() =>
                                        setQuantity(selectedBrandSlug, product.id, qty - 1)
                                      }
                                      style={{ color: theme.ink }}
                                      className="flex h-full w-[34px] items-center justify-center border-0 bg-transparent cursor-pointer transition-colors hover:bg-black/[0.05]"
                                    >
                                      <Minus className="h-[14px] w-[14px]" />
                                    </button>
                                    <span className="min-w-[26px] text-center text-[13px] font-semibold tabular-nums">
                                      {qty}
                                    </span>
                                    <button
                                      type="button"
                                      aria-label={`Increase quantity of ${product.name}`}
                                      onClick={() =>
                                        setQuantity(selectedBrandSlug, product.id, qty + 1)
                                      }
                                      style={{ color: theme.ink }}
                                      className="flex h-full w-[34px] items-center justify-center border-0 bg-transparent cursor-pointer transition-colors hover:bg-black/[0.05]"
                                    >
                                      <Plus className="h-[14px] w-[14px]" />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleAddProduct(product)}
                                    style={{
                                      backgroundColor: wasJustAdded ? theme.accent : 'transparent',
                                      borderColor: theme.accent,
                                      color: wasJustAdded ? theme.accentText : theme.accent,
                                      borderRadius: theme.buttonRadius,
                                    }}
                                    className="inline-flex h-[36px] items-center gap-[5px] border border-solid px-[16px] text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-black/[0.04] focus-visible:outline-2 focus-visible:outline-offset-2"
                                  >
                                    {wasJustAdded ? (
                                      <>
                                        <Check className="h-[14px] w-[14px]" />
                                        <span>Added</span>
                                      </>
                                    ) : (
                                      <>
                                        <Plus className="h-[14px] w-[14px]" />
                                        <span>Add</span>
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Mobile sticky bag bar */}
        {brandTotals.itemCount > 0 && (
          <div
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.border,
            }}
            className="sm:hidden shrink-0 border-t border-solid px-[16px] py-[12px]"
          >
            <button
              type="button"
              onClick={() => onOpenCart(selectedBrandSlug)}
              style={{
                backgroundColor: theme.accent,
                color: theme.accentText,
                borderRadius: theme.buttonRadius,
              }}
              className="flex h-[46px] w-full items-center justify-between border-0 px-[18px] text-[14px] font-semibold cursor-pointer"
            >
              <span>
                View bag ({brandTotals.itemCount})
              </span>
              <span className="tabular-nums">
                {formatMoney(brandTotals.subtotal, 'PKR')}
              </span>
            </button>
          </div>
        )}

        {/* Brand Conflict Confirmation Dialog */}
        {pendingConflict && (
          <div
            className="absolute inset-0 z-[50] flex items-center justify-center bg-black/50 p-[20px] backdrop-blur-[2px]"
            onClick={() => resolveBrandConflict(false)}
            role="alertdialog"
            aria-modal="true"
            aria-label="Start a new order"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: theme.surface,
                color: theme.ink,
                borderColor: theme.border,
                borderRadius: theme.cardRadius,
                boxShadow: '0 20px 56px rgba(0, 0, 0, 0.28)',
              }}
              className="w-full max-w-[440px] border border-solid p-[24px] sm:p-[28px]"
            >
              <h3
                style={{
                  fontFamily: theme.headingFont,
                  color: theme.ink,
                  fontSize: '20px',
                  fontWeight: 400,
                  lineHeight: 1.25,
                  textTransform: 'none',
                  margin: 0,
                }}
              >
                Start a new bag?
              </h3>
              <p
                style={{
                  color: theme.muted,
                  fontSize: '14px',
                  lineHeight: 1.55,
                  margin: '10px 0 0',
                }}
              >
                Your current bag is from{' '}
                <strong style={{ color: theme.ink }}>{pendingConflict.existingBrandName}</strong> (
                {pendingConflict.existingItemCount}{' '}
                {pendingConflict.existingItemCount === 1 ? 'item' : 'items'}). Adding{' '}
                <strong style={{ color: theme.ink }}>{pendingConflict.product.name}</strong> from{' '}
                <strong style={{ color: theme.ink }}>{pendingConflict.targetBrand.name}</strong> will
                replace your current items.
              </p>

              <div className="mt-[22px] flex flex-col-reverse gap-[10px] sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => resolveBrandConflict(false)}
                  style={{
                    borderColor: theme.border,
                    color: theme.ink,
                    borderRadius: theme.buttonRadius,
                  }}
                  className="h-[42px] border border-solid bg-transparent px-[16px] text-[13px] font-medium whitespace-nowrap cursor-pointer hover:bg-black/[0.04]"
                >
                  Keep {pendingConflict.existingBrandName}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReplace}
                  style={{
                    backgroundColor: theme.accent,
                    color: theme.accentText,
                    borderRadius: theme.buttonRadius,
                  }}
                  className="h-[42px] border-0 px-[18px] text-[13px] font-semibold whitespace-nowrap cursor-pointer hover:opacity-90"
                >
                  Replace bag
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
