import type { BrandSlug } from './types';

/**
 * LAUNCH SAFETY FEATURE FLAG
 * --------------------------------------------------------------------------
 * Controls whether customers can submit real Cash on Delivery orders to
 * POST /api/orders.
 *
 * Kept FALSE by default while temporary placeholder menu items and prices
 * are in the database. To enable live checkout after entering and approving
 * all final menu items and PKR prices, set:
 *   VITE_ENABLE_LIVE_CHECKOUT=true
 * in your environment and rebuild the frontend.
 */
export const LIVE_CHECKOUT_ENABLED: boolean =
  import.meta.env?.VITE_ENABLE_LIVE_CHECKOUT === 'true';

/**
 * Client display constant matching SERVER_DELIVERY_FEE_PKR in server/orders.ts.
 * Authoritative totals are always recomputed by PostgreSQL on submission.
 */
export const DELIVERY_FEE_PKR = 0;

export const ORDERING_CURRENCY = 'PKR' as const;

export const MAX_DISTINCT_CART_ITEMS = 30;
export const MAX_ITEM_QUANTITY = 99;

export interface BrandTheme {
  slug: BrandSlug | 'portal';
  displayName: string;
  shortLabel: string;
  portalSummary: string;
  surface: string;
  surfaceAlt: string;
  ink: string;
  muted: string;
  accent: string;
  accentHover: string;
  accentText: string;
  border: string;
  headingFont: string;
  bodyFont: string;
  cardShadow: string;
  cardRadius: string;
  buttonRadius: string;
  borderWidth: string;
  fallbackLogo: string;
  logoBg: string;
  logoPadding: string;
  heroImage: string;
  heroFit?: 'cover' | 'contain';
}

export const BRAND_THEMES: Record<BrandSlug | 'portal', BrandTheme> = {
  portal: {
    slug: 'portal',
    displayName: 'Muffinns',
    shortLabel: 'Muffinns',
    portalSummary: 'Choose one of our three kitchens to browse the menu and order.',
    surface: '#FFFFFF',
    surfaceAlt: '#F6F4F0',
    ink: '#171614',
    muted: '#5E5852',
    accent: '#0E4749',
    accentHover: '#0A3537',
    accentText: '#FFFFFF',
    border: '#E6E1D9',
    headingFont: '"DM Serif Text", Georgia, serif',
    bodyFont: '"DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    cardShadow: '0 8px 28px rgba(23, 22, 20, 0.08)',
    cardRadius: '6px',
    buttonRadius: '4px',
    borderWidth: '1px',
    fallbackLogo: '/assets/aistudio/Patashay_Bakery_Basket_Logo_afa6cf2b.png',
    logoBg: '#0E4749',
    logoPadding: '6px 12px',
    heroImage: '/assets/aistudio/muffinns-chocolate-muffin.webp',
    heroFit: 'contain',
  },
  'muffins-sweets-bakers': {
    slug: 'muffins-sweets-bakers',
    displayName: 'Muffinns Sweets & Bakers',
    shortLabel: 'Sweets & Bakers',
    portalSummary: 'Slow-fermented loaves, flaky viennoiserie, celebration cakes, and daily bakes.',
    surface: '#FAF6EE',
    surfaceAlt: '#F1E8D8',
    ink: '#2C1E14',
    muted: '#695748',
    accent: '#8C4E14',
    accentHover: '#713E0E',
    accentText: '#FFFFFF',
    border: '#E2D4BD',
    headingFont: '"DM Serif Text", Georgia, serif',
    bodyFont: '"DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    cardShadow: '0 6px 20px rgba(44, 30, 20, 0.07)',
    cardRadius: '6px',
    buttonRadius: '4px',
    borderWidth: '1px',
    fallbackLogo: '/assets/aistudio/muffinns-bakery-basket-dark.webp',
    logoBg: 'transparent',
    logoPadding: '0',
    heroImage: '/assets/aistudio/muffinns-chocolate-muffin.webp',
    heroFit: 'contain',
  },
  'muffins-cafe-grill': {
    slug: 'muffins-cafe-grill',
    displayName: 'Muffinns Caffee & Grill',
    shortLabel: 'Caffee & Grill',
    portalSummary: 'Flame-seared steaks, pastas, stone-baked pizza, and freshly baked muffins.',
    surface: '#FFFFFF',
    surfaceAlt: '#F5F3F0',
    ink: '#1E1C1A',
    muted: '#5D5853',
    accent: '#8F222D',
    accentHover: '#721A23',
    accentText: '#FFFFFF',
    border: '#E5E0DA',
    headingFont: '"DM Serif Text", Georgia, serif',
    bodyFont: '"DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    cardShadow: '0 6px 20px rgba(30, 28, 26, 0.07)',
    cardRadius: '6px',
    buttonRadius: '4px',
    borderWidth: '1px',
    fallbackLogo: '/assets/aistudio/muffinns_cafe_grill_emblem_transparent.png',
    logoBg: 'transparent',
    logoPadding: '0',
    heroImage: 'https://framerusercontent.com/assets/1t74gjaXHavEke3w6hwnhdnmM7M.png',
  },
  'papas-kitchen': {
    slug: 'papas-kitchen',
    displayName: "Papa's Kitchen",
    shortLabel: "Papa's Kitchen",
    portalSummary: 'Lacy-edge smashburgers, crisp tenders, loaded waffle fries, and craft shakes.',
    surface: '#FAF6ED',
    surfaceAlt: '#EFE8D8',
    ink: '#141312',
    muted: '#534C43',
    accent: '#C92F14',
    accentHover: '#A82610',
    accentText: '#FFFFFF',
    border: '#D8CEBC',
    headingFont: '"Outfit", "Oswald", "DM Sans", sans-serif',
    bodyFont: '"DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    cardShadow: '0 6px 20px rgba(20, 19, 18, 0.08)',
    cardRadius: '6px',
    buttonRadius: '4px',
    borderWidth: '1px',
    fallbackLogo: '/assets/aistudio/papas-kitchen-logo.png',
    logoBg: '#141312',
    logoPadding: '4px 9px',
    heroImage: 'https://framerusercontent.com/assets/A0ism05yAdFN1FTEE8H9UaybXhE.jpg',
  },
};

export const BRAND_ORDER: BrandSlug[] = [
  'muffins-cafe-grill',
  'muffins-sweets-bakers',
  'papas-kitchen',
];

export function getBrandTheme(slug: BrandSlug | null | undefined): BrandTheme {
  if (!slug) return BRAND_THEMES.portal;
  return BRAND_THEMES[slug] ?? BRAND_THEMES.portal;
}

export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: 'Pending confirmation',
  confirmed: 'Order confirmed',
  preparing: 'Being prepared',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  unpaid: 'Cash due on delivery',
  paid: 'Paid',
  refunded: 'Refunded',
};

export function isValidBrandSlug(value: string | null | undefined): value is BrandSlug {
  return (
    value === 'muffins-sweets-bakers' ||
    value === 'muffins-cafe-grill' ||
    value === 'papas-kitchen'
  );
}
