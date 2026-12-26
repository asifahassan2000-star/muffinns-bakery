import React, { useEffect, useState } from 'react';
import { PackageSearch, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import { getTotalItemsAcrossBrands } from '../lib/cart';
import { useCatalog } from '../lib/catalog';
import { getBrandTheme } from '../lib/config';
import type { BrandSlug } from '../lib/types';
import { useCart } from '../context/CartContext';
import BrandPortalModal from './BrandPortalModal';
import DynamicMenuModal from './DynamicMenuModal';
import CartDrawer from './CartDrawer';
import CheckoutModal from './CheckoutModal';
import OrderTrackingModal from './OrderTrackingModal';

type ActiveOverlay = 'none' | 'portal' | 'menu' | 'cart' | 'checkout' | 'tracking';

function detectActiveBrandFromDom(): BrandSlug | null {
  if (typeof window === 'undefined') return null;

  const path = window.location.pathname.toLowerCase();
  if (path.includes('muffins-sweets-bakers')) return 'muffins-sweets-bakers';
  if (path.includes('muffins-cafe-grill')) return 'muffins-cafe-grill';
  if (path.includes('papas-kitchen')) return 'papas-kitchen';

  // Detect embedded SPA views inside index.html
  if (document.getElementById('muffins-sweets-bakers-page')?.classList.contains('is-active')) {
    return 'muffins-sweets-bakers';
  }
  if (document.getElementById('muffins-cafe-grill-page')?.classList.contains('is-active')) {
    return 'muffins-cafe-grill';
  }
  if (document.getElementById('papas-kitchen-page')?.classList.contains('is-active')) {
    return 'papas-kitchen';
  }

  const hash = window.location.hash.toLowerCase();
  if (hash.includes('sweets')) return 'muffins-sweets-bakers';
  if (hash.includes('cafe-grill')) return 'muffins-cafe-grill';
  if (hash.includes('papas-kitchen')) return 'papas-kitchen';

  return null;
}

export default function OrderingDock() {
  const { catalog, isLoading, error, reload } = useCatalog();
  const { carts, activeCartBrandSlug } = useCart();

  const [detectedBrand, setDetectedBrand] = useState<BrandSlug | null>(() =>
    detectActiveBrandFromDom()
  );
  const [overlay, setOverlay] = useState<ActiveOverlay>('none');
  const [targetBrandSlug, setTargetBrandSlug] = useState<BrandSlug>(
    () => detectActiveBrandFromDom() ?? 'muffins-cafe-grill'
  );

  // Track which brand page is currently visible on both standalone pages and index.html
  useEffect(() => {
    const syncBrand = () => {
      const next = detectActiveBrandFromDom();
      setDetectedBrand(next);
      if (window.location.hash === '#track-order') {
        setOverlay('tracking');
      }
    };

    syncBrand();

    const observer = new MutationObserver(syncBrand);
    for (const id of [
      'muffins-cafe-grill-page',
      'muffins-sweets-bakers-page',
      'papas-kitchen-page',
    ]) {
      const el = document.getElementById(id);
      if (el) {
        observer.observe(el, { attributes: true, attributeFilter: ['class'] });
      }
    }

    window.addEventListener('hashchange', syncBrand);
    window.addEventListener('popstate', syncBrand);

    return () => {
      observer.disconnect();
      window.removeEventListener('hashchange', syncBrand);
      window.removeEventListener('popstate', syncBrand);
    };
  }, []);

  const totalItems = getTotalItemsAcrossBrands(carts);
  const dockTheme = getBrandTheme(detectedBrand);
  const defaultBrand: BrandSlug = activeCartBrandSlug ?? detectedBrand ?? 'muffins-cafe-grill';

  const handlePrimaryOrderClick = () => {
    if (detectedBrand) {
      setTargetBrandSlug(detectedBrand);
      setOverlay('menu');
    } else {
      setOverlay('portal');
    }
  };

  const openPortal = () => {
    setOverlay('portal');
  };

  const openMenu = (slug?: BrandSlug) => {
    setTargetBrandSlug(slug ?? defaultBrand);
    setOverlay('menu');
  };

  const openCart = (slug?: BrandSlug) => {
    setTargetBrandSlug(slug ?? defaultBrand);
    setOverlay('cart');
  };

  const openCheckout = (slug: BrandSlug) => {
    setTargetBrandSlug(slug);
    setOverlay('checkout');
  };

  const openTracking = () => {
    setOverlay('tracking');
  };

  return (
    <>
      {/* Preserved bottom-left ordering dock (opposite bottom-right Muffinns Chatbot) */}
      <nav
        aria-label="Order and track"
        style={{
          backgroundColor: dockTheme.surface,
          color: dockTheme.ink,
          borderColor: dockTheme.border,
          fontFamily: dockTheme.bodyFont,
          fontSize: '13px',
          lineHeight: 1.2,
          borderRadius: '6px',
          boxShadow: '0 10px 30px rgba(23, 22, 20, 0.14)',
        }}
        className="muffinns-order-ui fixed bottom-[16px] left-[12px] sm:bottom-[20px] sm:left-[20px] z-[9990] flex h-[48px] items-center border border-solid p-[5px]"
      >
        <button
          type="button"
          onClick={handlePrimaryOrderClick}
          style={{
            backgroundColor: dockTheme.accent,
            color: dockTheme.accentText,
            borderRadius: '4px',
            fontSize: '13px',
            fontWeight: 600,
            padding: '0 15px',
            height: '36px',
          }}
          className="flex items-center gap-[7px] border-0 whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <UtensilsCrossed className="h-[14px] w-[14px]" />
          <span>Order</span>
        </button>

        <div
          style={{ backgroundColor: dockTheme.border }}
          aria-hidden="true"
          className="mx-[6px] h-[20px] w-[1px] shrink-0"
        />

        <button
          type="button"
          onClick={() => openCart()}
          style={{
            color: dockTheme.ink,
            borderRadius: '4px',
            fontSize: '13px',
            fontWeight: 500,
            padding: '0 12px',
            height: '36px',
          }}
          aria-label={`Open bag (${totalItems} items)`}
          className="flex items-center gap-[6px] border-0 bg-transparent whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-black/[0.05] focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <ShoppingBag className="h-[14px] w-[14px]" />
          <span className="hidden sm:inline">Bag</span>
          <span
            style={{ color: totalItems > 0 ? dockTheme.accent : dockTheme.muted, fontWeight: 600 }}
            className="tabular-nums"
          >
            ({totalItems})
          </span>
        </button>

        <div
          style={{ backgroundColor: dockTheme.border }}
          aria-hidden="true"
          className="mx-[4px] h-[20px] w-[1px] shrink-0"
        />

        <button
          type="button"
          onClick={openTracking}
          style={{
            color: dockTheme.ink,
            borderRadius: '4px',
            fontSize: '13px',
            fontWeight: 500,
            padding: '0 12px',
            height: '36px',
          }}
          aria-label="Track order"
          className="flex items-center gap-[6px] border-0 bg-transparent whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-black/[0.05] focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <PackageSearch className="h-[14px] w-[14px]" />
          <span className="hidden sm:inline">Track</span>
        </button>
      </nav>

      <BrandPortalModal
        isOpen={overlay === 'portal'}
        catalog={catalog}
        isLoading={isLoading}
        error={error}
        onReload={() => void reload()}
        onClose={() => setOverlay('none')}
        onSelectBrand={(slug) => openMenu(slug)}
        onOpenCart={(slug) => openCart(slug)}
        onOpenTracking={openTracking}
      />

      <DynamicMenuModal
        isOpen={overlay === 'menu'}
        onClose={() => setOverlay('none')}
        initialBrandSlug={targetBrandSlug}
        catalog={catalog}
        isLoading={isLoading}
        error={error}
        onReload={() => void reload()}
        onOpenCart={openCart}
        onOpenPortal={openPortal}
        onOpenTracking={openTracking}
      />

      <CartDrawer
        isOpen={overlay === 'cart'}
        initialBrandSlug={targetBrandSlug}
        onClose={() => setOverlay('none')}
        onProceedToCheckout={openCheckout}
        onBrowseMenu={openMenu}
      />

      <CheckoutModal
        isOpen={overlay === 'checkout'}
        brandSlug={targetBrandSlug}
        onClose={() => setOverlay('none')}
        onBackToCart={openCart}
        onOpenTracking={openTracking}
      />

      <OrderTrackingModal
        isOpen={overlay === 'tracking'}
        brandSlug={detectedBrand}
        onClose={() => setOverlay('none')}
      />
    </>
  );
}
