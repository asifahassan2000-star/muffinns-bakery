import { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from './supabase';
import type { Brand, BrandSlug, Category, Product } from './types';
import { isValidBrandSlug, ORDERING_CURRENCY } from './config';

export interface CatalogData {
  brands: Brand[];
  categories: Category[];
  products: Product[];
}

export interface BrandCatalogSlice {
  brand: Brand;
  categories: Array<Category & { products: Product[] }>;
  allProducts: Product[];
}

function normalizeProduct(raw: Product): Product {
  return {
    ...raw,
    price: Number(raw.price),
  };
}

/**
 * Fetches active brands, active categories, and products from Supabase using
 * the public browser client (RLS-filtered, read-only).
 * Never hardcodes product names, prices, or categories.
 */
export async function fetchPublicCatalog(): Promise<CatalogData> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Menu service is not connected right now. Please try again shortly.');
  }

  const [brandsRes, categoriesRes, productsRes] = await Promise.all([
    supabase
      .from('brands')
      .select(
        'id, slug, name, tagline, phone, email, address, city, logo_url, default_currency, is_active, sort_order, created_at, updated_at'
      )
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('categories')
      .select(
        'id, brand_id, slug, name, description, sort_order, is_active, created_at, updated_at'
      )
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('products')
      .select(
        'id, brand_id, category_id, slug, name, description, price, currency, image_url, badge, calories_info, is_available, sort_order, created_at, updated_at'
      )
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
  ]);

  if (brandsRes.error) {
    throw new Error('Unable to load brands right now.');
  }
  if (categoriesRes.error) {
    throw new Error('Unable to load menu categories right now.');
  }
  if (productsRes.error) {
    throw new Error('Unable to load menu items right now.');
  }

  const brands = ((brandsRes.data ?? []) as Brand[]).filter(
    (b) => b.is_active && isValidBrandSlug(b.slug)
  );
  const activeBrandIds = new Set(brands.map((b) => b.id));

  const categories = ((categoriesRes.data ?? []) as Category[]).filter(
    (c) => c.is_active && activeBrandIds.has(c.brand_id)
  );
  const activeCategoryMap = new Map(categories.map((c) => [c.id, c.brand_id]));

  const products = ((productsRes.data ?? []) as Product[])
    .map(normalizeProduct)
    .filter((p) => {
      const catBrandId = activeCategoryMap.get(p.category_id);
      return (
        catBrandId === p.brand_id &&
        activeBrandIds.has(p.brand_id) &&
        p.currency === ORDERING_CURRENCY &&
        Number.isFinite(p.price) &&
        p.price >= 0
      );
    });

  return { brands, categories, products };
}

export function buildBrandCatalogSlice(
  catalog: CatalogData | null,
  brandSlug: BrandSlug
): BrandCatalogSlice | null {
  if (!catalog) return null;
  const brand = catalog.brands.find((b) => b.slug === brandSlug && b.is_active);
  if (!brand) return null;

  const brandCategories = catalog.categories
    .filter((c) => c.brand_id === brand.id && c.is_active)
    .sort((a, b) => a.sort_order - b.sort_order);

  const brandProducts = catalog.products.filter((p) => p.brand_id === brand.id);

  const grouped = brandCategories.map((cat) => ({
    ...cat,
    products: brandProducts
      .filter((p) => p.category_id === cat.id)
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
  }));

  return {
    brand,
    categories: grouped,
    allProducts: brandProducts,
  };
}

export function useCatalog() {
  const [data, setData] = useState<CatalogData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const next = await fetchPublicCatalog();
      setData(next);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load menus right now.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { catalog: data, isLoading, error, reload };
}
