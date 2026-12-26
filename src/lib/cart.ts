import {
  DELIVERY_FEE_PKR,
  isValidBrandSlug,
  MAX_DISTINCT_CART_ITEMS,
  MAX_ITEM_QUANTITY,
  ORDERING_CURRENCY,
} from './config';
import type { Brand, BrandSlug, CartItem, CartState, Product } from './types';

export const CART_STORAGE_KEY = 'muffinns_brand_carts_v1';

export type BrandCartMap = Record<BrandSlug, CartState>;

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
  currency: typeof ORDERING_CURRENCY;
}

export interface CartMutationResult {
  carts: BrandCartMap;
  error?: string;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function createEmptyCart(brand?: Pick<Brand, 'id' | 'slug' | 'name'>): CartState {
  return {
    brandId: brand?.id ?? null,
    brandSlug: brand?.slug ?? null,
    brandName: brand?.name ?? null,
    currency: ORDERING_CURRENCY,
    items: [],
  };
}

export function createEmptyBrandCartMap(): BrandCartMap {
  return {
    'muffins-sweets-bakers': createEmptyCart(),
    'muffins-cafe-grill': createEmptyCart(),
    'papas-kitchen': createEmptyCart(),
  };
}

export function calculateCartTotals(
  cart: CartState | null | undefined,
  deliveryFeePkr: number = DELIVERY_FEE_PKR
): CartTotals {
  if (!cart || cart.items.length === 0) {
    return {
      itemCount: 0,
      subtotal: 0,
      deliveryFee: 0,
      total: 0,
      currency: ORDERING_CURRENCY,
    };
  }

  let itemCount = 0;
  let subtotal = 0;

  for (const item of cart.items) {
    const qty = Math.max(0, Math.min(MAX_ITEM_QUANTITY, Math.trunc(item.quantity)));
    const price = Number.isFinite(item.unitPrice) && item.unitPrice >= 0 ? item.unitPrice : 0;
    itemCount += qty;
    subtotal = roundMoney(subtotal + roundMoney(price * qty));
  }

  const safeFee = Number.isFinite(deliveryFeePkr) && deliveryFeePkr > 0 ? roundMoney(deliveryFeePkr) : 0;
  const total = roundMoney(subtotal + safeFee);

  return {
    itemCount,
    subtotal,
    deliveryFee: safeFee,
    total,
    currency: ORDERING_CURRENCY,
  };
}

export function getTotalItemsAcrossBrands(carts: BrandCartMap): number {
  return (
    calculateCartTotals(carts['muffins-sweets-bakers']).itemCount +
    calculateCartTotals(carts['muffins-cafe-grill']).itemCount +
    calculateCartTotals(carts['papas-kitchen']).itemCount
  );
}

/**
 * Adds a product strictly to its own brand's isolated cart.
 * Rejects unavailable items, non-PKR currencies, cross-brand mismatches,
 * exceeding MAX_DISTINCT_CART_ITEMS, or exceeding MAX_ITEM_QUANTITY.
 */
export function addProductToBrandCart(
  carts: BrandCartMap,
  brand: Pick<Brand, 'id' | 'slug' | 'name'>,
  product: Pick<
    Product,
    'id' | 'brand_id' | 'name' | 'price' | 'currency' | 'image_url' | 'is_available'
  >,
  quantity: number = 1
): CartMutationResult {
  if (!isValidBrandSlug(brand.slug)) {
    return { carts, error: 'Invalid brand selection.' };
  }
  if (product.brand_id !== brand.id) {
    return {
      carts,
      error: 'Items from different brands cannot be combined in the same order.',
    };
  }
  if (!product.is_available) {
    return { carts, error: `${product.name} is currently sold out.` };
  }
  if (product.currency !== ORDERING_CURRENCY) {
    return { carts, error: 'Only PKR-priced menu items can be added to your cart.' };
  }
  if (!Number.isFinite(product.price) || product.price < 0) {
    return { carts, error: 'This item does not have a valid price.' };
  }

  const safeQty = Math.trunc(quantity);
  if (!Number.isInteger(safeQty) || safeQty < 1 || safeQty > MAX_ITEM_QUANTITY) {
    return {
      carts,
      error: `Quantity must be a whole number between 1 and ${MAX_ITEM_QUANTITY}.`,
    };
  }

  const current = carts[brand.slug] ?? createEmptyCart(brand);
  if (current.brandId && current.brandId !== brand.id && current.items.length > 0) {
    return {
      carts,
      error: 'Each brand cart can only hold items from that brand.',
    };
  }

  const existingIndex = current.items.findIndex((item) => item.productId === product.id);
  let nextItems: CartItem[];

  if (existingIndex >= 0) {
    const existing = current.items[existingIndex];
    const nextQty = existing.quantity + safeQty;
    if (nextQty > MAX_ITEM_QUANTITY) {
      return {
        carts,
        error: `Maximum quantity per item is ${MAX_ITEM_QUANTITY}.`,
      };
    }
    nextItems = current.items.map((item, idx) =>
      idx === existingIndex
        ? {
            ...item,
            name: product.name,
            unitPrice: roundMoney(product.price),
            currency: ORDERING_CURRENCY,
            imageUrl: product.image_url,
            quantity: nextQty,
          }
        : item
    );
  } else {
    if (current.items.length >= MAX_DISTINCT_CART_ITEMS) {
      return {
        carts,
        error: `A single order can include up to ${MAX_DISTINCT_CART_ITEMS} distinct items.`,
      };
    }
    nextItems = [
      ...current.items,
      {
        productId: product.id,
        brandId: brand.id,
        brandSlug: brand.slug,
        brandName: brand.name,
        name: product.name,
        unitPrice: roundMoney(product.price),
        currency: ORDERING_CURRENCY,
        quantity: safeQty,
        imageUrl: product.image_url,
      },
    ];
  }

  return {
    carts: {
      ...carts,
      [brand.slug]: {
        brandId: brand.id,
        brandSlug: brand.slug,
        brandName: brand.name,
        currency: ORDERING_CURRENCY,
        items: nextItems,
      },
    },
  };
}

export function updateCartItemQuantity(
  carts: BrandCartMap,
  brandSlug: BrandSlug,
  productId: string,
  nextQuantity: number
): CartMutationResult {
  const current = carts[brandSlug];
  if (!current) return { carts };

  const safeQty = Math.trunc(nextQuantity);
  if (safeQty <= 0) {
    return removeCartItem(carts, brandSlug, productId);
  }
  if (safeQty > MAX_ITEM_QUANTITY) {
    return {
      carts,
      error: `Maximum quantity per item is ${MAX_ITEM_QUANTITY}.`,
    };
  }

  return {
    carts: {
      ...carts,
      [brandSlug]: {
        ...current,
        items: current.items.map((item) =>
          item.productId === productId ? { ...item, quantity: safeQty } : item
        ),
      },
    },
  };
}

export function removeCartItem(
  carts: BrandCartMap,
  brandSlug: BrandSlug,
  productId: string
): CartMutationResult {
  const current = carts[brandSlug];
  if (!current) return { carts };

  const nextItems = current.items.filter((item) => item.productId !== productId);
  return {
    carts: {
      ...carts,
      [brandSlug]:
        nextItems.length === 0
          ? createEmptyCart()
          : {
              ...current,
              items: nextItems,
            },
    },
  };
}

export function clearBrandCart(carts: BrandCartMap, brandSlug: BrandSlug): BrandCartMap {
  return {
    ...carts,
    [brandSlug]: createEmptyCart(),
  };
}

function sanitizeStoredCartItem(raw: unknown, expectedSlug: BrandSlug): CartItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.productId !== 'string' ||
    typeof obj.brandId !== 'string' ||
    obj.brandSlug !== expectedSlug ||
    typeof obj.brandName !== 'string' ||
    typeof obj.name !== 'string' ||
    typeof obj.unitPrice !== 'number' ||
    !Number.isFinite(obj.unitPrice) ||
    obj.unitPrice < 0 ||
    obj.currency !== ORDERING_CURRENCY ||
    typeof obj.quantity !== 'number' ||
    !Number.isInteger(obj.quantity) ||
    obj.quantity < 1 ||
    obj.quantity > MAX_ITEM_QUANTITY
  ) {
    return null;
  }

  return {
    productId: obj.productId,
    brandId: obj.brandId,
    brandSlug: expectedSlug,
    brandName: obj.brandName,
    name: obj.name,
    unitPrice: roundMoney(obj.unitPrice),
    currency: ORDERING_CURRENCY,
    quantity: obj.quantity,
    imageUrl: typeof obj.imageUrl === 'string' ? obj.imageUrl : null,
  };
}

export function parseStoredBrandCarts(rawJson: string | null): BrandCartMap {
  const empty = createEmptyBrandCartMap();
  if (!rawJson) return empty;

  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return empty;

    const slugs: BrandSlug[] = [
      'muffins-sweets-bakers',
      'muffins-cafe-grill',
      'papas-kitchen',
    ];

    const next = createEmptyBrandCartMap();
    for (const slug of slugs) {
      const entry = parsed[slug];
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const rawItems = Array.isArray(obj.items) ? obj.items : [];
      const validItems = rawItems
        .map((item) => sanitizeStoredCartItem(item, slug))
        .filter((item): item is CartItem => item !== null)
        .slice(0, MAX_DISTINCT_CART_ITEMS);

      if (validItems.length === 0) continue;
      const firstBrandId = validItems[0].brandId;
      const sameBrandItems = validItems.filter((item) => item.brandId === firstBrandId);

      next[slug] = {
        brandId: firstBrandId,
        brandSlug: slug,
        brandName: sameBrandItems[0].brandName,
        currency: ORDERING_CURRENCY,
        items: sameBrandItems,
      };
    }

    return next;
  } catch {
    return empty;
  }
}

export function loadBrandCarts(): BrandCartMap {
  if (typeof window === 'undefined') return createEmptyBrandCartMap();
  try {
    return parseStoredBrandCarts(window.localStorage.getItem(CART_STORAGE_KEY));
  } catch {
    return createEmptyBrandCartMap();
  }
}

export function saveBrandCarts(carts: BrandCartMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(carts));
  } catch {
    // Ignore storage quota or private-mode errors safely
  }
}
