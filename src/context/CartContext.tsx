import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  addProductToBrandCart,
  CART_STORAGE_KEY,
  clearBrandCart,
  loadBrandCarts,
  removeCartItem,
  saveBrandCarts,
  updateCartItemQuantity,
  type BrandCartMap,
} from '../lib/cart';
import type { Brand, BrandSlug, Product } from '../lib/types';

export interface PendingBrandConflict {
  targetBrand: Pick<Brand, 'id' | 'slug' | 'name'>;
  product: Pick<
    Product,
    'id' | 'brand_id' | 'name' | 'price' | 'currency' | 'image_url' | 'is_available'
  >;
  quantity: number;
  existingBrandSlug: BrandSlug;
  existingBrandName: string;
  existingItemCount: number;
}

interface CartContextValue {
  carts: BrandCartMap;
  activeCartBrandSlug: BrandSlug | null;
  pendingConflict: PendingBrandConflict | null;
  lastError: string | null;
  clearError: () => void;
  addItem: (
    brand: Pick<Brand, 'id' | 'slug' | 'name'>,
    product: Pick<
      Product,
      'id' | 'brand_id' | 'name' | 'price' | 'currency' | 'image_url' | 'is_available'
    >,
    quantity?: number
  ) => boolean;
  resolveBrandConflict: (replaceExistingCart: boolean) => boolean;
  setQuantity: (brandSlug: BrandSlug, productId: string, quantity: number) => boolean;
  removeItem: (brandSlug: BrandSlug, productId: string) => void;
  clearCart: (brandSlug: BrandSlug) => void;
}

const BRAND_SLUGS: BrandSlug[] = [
  'muffins-cafe-grill',
  'muffins-sweets-bakers',
  'papas-kitchen',
];

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [carts, setCarts] = useState<BrandCartMap>(() => loadBrandCarts());
  const [pendingConflict, setPendingConflict] = useState<PendingBrandConflict | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  // Persist guest carts to localStorage safely
  useEffect(() => {
    saveBrandCarts(carts);
  }, [carts]);

  // Synchronize across open tabs on the same browser
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === CART_STORAGE_KEY) {
        setCarts(loadBrandCarts());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const clearError = useCallback(() => setLastError(null), []);

  const activeCartBrandSlug: BrandSlug | null =
    BRAND_SLUGS.find((slug) => (carts[slug]?.items.length ?? 0) > 0) ?? null;

  const addItem = useCallback(
    (
      brand: Pick<Brand, 'id' | 'slug' | 'name'>,
      product: Pick<
        Product,
        'id' | 'brand_id' | 'name' | 'price' | 'currency' | 'image_url' | 'is_available'
      >,
      quantity: number = 1
    ): boolean => {
      let succeeded = false;
      const conflictingSlug = BRAND_SLUGS.find(
        (slug) => slug !== brand.slug && (carts[slug]?.items.length ?? 0) > 0
      );

      if (conflictingSlug) {
        const existingCart = carts[conflictingSlug];
        const existingCount = existingCart.items.reduce((sum, item) => sum + item.quantity, 0);
        setPendingConflict({
          targetBrand: brand,
          product,
          quantity,
          existingBrandSlug: conflictingSlug,
          existingBrandName: existingCart.brandName || conflictingSlug,
          existingItemCount: existingCount,
        });
        setLastError(null);
        return false;
      }

      setCarts((prev) => {
        const result = addProductToBrandCart(prev, brand, product, quantity);
        if (result.error) {
          setLastError(result.error);
          return prev;
        }
        setLastError(null);
        succeeded = true;
        return result.carts;
      });
      return succeeded;
    },
    [carts]
  );

  const resolveBrandConflict = useCallback(
    (replaceExistingCart: boolean): boolean => {
      if (!pendingConflict) return false;
      const conflict = pendingConflict;
      setPendingConflict(null);

      if (!replaceExistingCart) {
        return false;
      }

      let succeeded = false;
      setCarts((prev) => {
        let cleared = prev;
        for (const slug of BRAND_SLUGS) {
          if (slug !== conflict.targetBrand.slug) {
            cleared = clearBrandCart(cleared, slug);
          }
        }
        const result = addProductToBrandCart(
          cleared,
          conflict.targetBrand,
          conflict.product,
          conflict.quantity
        );
        if (result.error) {
          setLastError(result.error);
          return prev;
        }
        setLastError(null);
        succeeded = true;
        return result.carts;
      });
      return succeeded;
    },
    [pendingConflict]
  );

  const setQuantity = useCallback(
    (brandSlug: BrandSlug, productId: string, quantity: number): boolean => {
      let succeeded = false;
      setCarts((prev) => {
        const result = updateCartItemQuantity(prev, brandSlug, productId, quantity);
        if (result.error) {
          setLastError(result.error);
          return prev;
        }
        setLastError(null);
        succeeded = true;
        return result.carts;
      });
      return succeeded;
    },
    []
  );

  const removeItem = useCallback((brandSlug: BrandSlug, productId: string) => {
    setLastError(null);
    setCarts((prev) => removeCartItem(prev, brandSlug, productId).carts);
  }, []);

  const clearCart = useCallback((brandSlug: BrandSlug) => {
    setLastError(null);
    setCarts((prev) => clearBrandCart(prev, brandSlug));
  }, []);

  return (
    <CartContext.Provider
      value={{
        carts,
        activeCartBrandSlug,
        pendingConflict,
        lastError,
        clearError,
        addItem,
        resolveBrandConflict,
        setQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within a CartProvider.');
  }
  return ctx;
}
