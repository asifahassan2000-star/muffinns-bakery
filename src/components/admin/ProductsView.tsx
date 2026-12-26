import React, { useEffect, useMemo, useState } from 'react';
import {
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  createAdminProduct,
  deleteAdminProduct,
  fetchAdminBrands,
  fetchAdminCategories,
  fetchAdminProducts,
  updateAdminProduct,
  type AdminBrand,
  type AdminCategory,
} from '../../lib/adminApi';
import type { Product } from '../../lib/types';
import {
  ADMIN_BRAND_ACCENTS,
  ConfirmDialog,
  EmptyState,
  TableSkeleton,
  formatPkr,
  isSafeImageUrl,
} from './shared';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function ProductsView({
  brandSlug,
  onCatalogChanged,
}: {
  brandSlug: string;
  onCatalogChanged?: () => void;
}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [brands, setBrands] = useState<AdminBrand[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'unavailable'>('all');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Product | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const [prods, cats, brs] = await Promise.all([
        fetchAdminProducts(brandSlug),
        fetchAdminCategories(brandSlug),
        fetchAdminBrands(),
      ]);
      setProducts(prods);
      setCategories(cats);
      setBrands(brs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load products.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setCategoryFilter('all');
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandSlug]);

  const brandById = useMemo(() => new Map(brands.map((b) => [b.id, b])), [brands]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category_id !== categoryFilter) return false;
      if (availabilityFilter === 'available' && !p.is_available) return false;
      if (availabilityFilter === 'unavailable' && p.is_available) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [products, categoryFilter, availabilityFilter, search]);

  async function handleToggleAvailability(product: Product) {
    setTogglingId(product.id);
    setError(null);
    try {
      const updated = await updateAdminProduct(product.id, {
        isAvailable: !product.is_available,
      });
      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id ? { ...p, ...updated, price: Number(updated.price) } : p
        )
      );
      onCatalogChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update availability.');
    } finally {
      setTogglingId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setError(null);
    try {
      await deleteAdminProduct(deleting.id);
      setProducts((prev) => prev.filter((p) => p.id !== deleting.id));
      setDeleting(null);
      onCatalogChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete product.');
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="space-y-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-[12px]">
        <div>
          <h2 className="m-0 font-['DM_Serif_Text',Georgia,serif] text-[24px] font-normal tracking-[-0.01em] text-[#18181B]">
            Products
          </h2>
          <p className="m-0 mt-[2px] text-[13px] text-[#64646E]">
            Manage menu items, PKR pricing, safe image URLs, and live availability.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setEditing('new')}
          disabled={brands.length === 0 || categories.length === 0}
          className="inline-flex h-[38px] items-center gap-[6px] rounded-[8px] border-0 bg-[#0E4749] px-[14px] text-[13px] font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#0B393B] disabled:opacity-50"
        >
          <Plus className="h-[15px] w-[15px]" />
          <span>Add Product</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-[10px] rounded-[10px] border border-[#E4E4E7] bg-white p-[12px]">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-[11px] top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-[#71717A]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name or slug..."
            className="h-[36px] w-full rounded-[7px] border border-[#D4D4D8] bg-[#FAFAFB] pl-[34px] pr-[12px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749] focus:bg-white"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter products by category"
          className="h-[36px] rounded-[7px] border border-[#D4D4D8] bg-white px-[10px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
        >
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={availabilityFilter}
          onChange={(e) => setAvailabilityFilter(e.target.value as 'all' | 'available' | 'unavailable')}
          aria-label="Filter products by availability"
          className="h-[36px] rounded-[7px] border border-[#D4D4D8] bg-white px-[10px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
        >
          <option value="all">All availability</option>
          <option value="available">Available</option>
          <option value="unavailable">Unavailable</option>
        </select>

        <span className="font-mono text-[12px] text-[#71717A] whitespace-nowrap px-[4px] tabular-nums">
          {filteredProducts.length} items
        </span>
      </div>

      {error && (
        <div className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-[16px] py-[12px] text-[13px] text-[#991B1B]">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="rounded-[10px] border border-[#E4E4E7] bg-white">
        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : filteredProducts.length === 0 ? (
          <EmptyState
            icon={<UtensilsCrossed className="h-[18px] w-[18px]" />}
            title="No matching products"
            description="Adjust your search filters or add a new menu item."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#ECECEF] bg-[#FAFAFB] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64646E]">
                  <th className="px-[20px] py-[11px]">Product</th>
                  <th className="px-[16px] py-[11px]">Brand</th>
                  <th className="px-[16px] py-[11px]">Category</th>
                  <th className="px-[16px] py-[11px] text-right">Price (PKR)</th>
                  <th className="px-[16px] py-[11px]">Availability</th>
                  <th className="px-[20px] py-[11px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECEF]">
                {filteredProducts.map((p) => {
                  const brand = brandById.get(p.brand_id);
                  const category = categoryById.get(p.category_id);
                  const accent = ADMIN_BRAND_ACCENTS[brand?.slug ?? 'all'];
                  const safeImg = isSafeImageUrl(p.image_url) ? p.image_url! : null;

                  return (
                    <tr key={p.id} className="hover:bg-[#FAFAFB]">
                      <td className="px-[20px] py-[12px]">
                        <div className="flex items-center gap-[12px]">
                          <ProductThumb src={safeImg} fallback={accent?.logo} alt={p.name} />
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-medium text-[#18181B]">
                              {p.name}
                            </div>
                            <div className="truncate font-mono text-[11px] text-[#71717A]">
                              {p.slug}
                              {p.badge ? ` · ${p.badge}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-[16px] py-[12px] text-[13px] text-[#52525B] whitespace-nowrap">
                        {brand?.name ?? '—'}
                      </td>
                      <td className="px-[16px] py-[12px] text-[13px] text-[#52525B] whitespace-nowrap">
                        {category?.name ?? '—'}
                      </td>
                      <td className="px-[16px] py-[12px] text-right font-mono text-[13px] font-semibold text-[#18181B] tabular-nums whitespace-nowrap">
                        {formatPkr(p.price)}
                      </td>
                      <td className="px-[16px] py-[12px]">
                        <button
                          type="button"
                          disabled={togglingId === p.id}
                          onClick={() => handleToggleAvailability(p)}
                          className={`inline-flex h-[28px] items-center rounded-[6px] border px-[10px] text-[12px] font-medium whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                            p.is_available
                              ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] hover:bg-[#DCFCE7]'
                              : 'border-[#E4E4E7] bg-[#F4F4F5] text-[#52525B] hover:bg-[#E4E4E7]'
                          }`}
                        >
                          {togglingId === p.id ? 'Saving...' : p.is_available ? 'Available' : 'Unavailable'}
                        </button>
                      </td>
                      <td className="px-[20px] py-[12px] text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-[6px]">
                          <button
                            type="button"
                            onClick={() => setEditing(p)}
                            title="Edit product"
                            aria-label={`Edit ${p.name}`}
                            className="flex h-[30px] w-[30px] items-center justify-center rounded-[6px] border border-[#E4E4E7] bg-white text-[#3F3F46] cursor-pointer hover:bg-[#F4F4F5]"
                          >
                            <Pencil className="h-[13px] w-[13px]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleting(p)}
                            title="Delete product"
                            aria-label={`Delete ${p.name}`}
                            className="flex h-[30px] w-[30px] items-center justify-center rounded-[6px] border border-[#E4E4E7] bg-white text-[#991B1B] cursor-pointer hover:bg-[#FEF2F2] hover:border-[#FECACA]"
                          >
                            <Trash2 className="h-[13px] w-[13px]" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <ProductModal
          product={editing === 'new' ? null : editing}
          brands={brands}
          allCategories={categories}
          defaultBrandSlug={brandSlug}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            loadAll();
            onCatalogChanged?.();
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete product?"
        message={`This will permanently remove "${deleting?.name ?? ''}" from the active catalog. Historical order snapshots will not be affected.`}
        confirmLabel="Delete Product"
        destructive
        isBusy={deleteBusy}
        onCancel={() => {
          if (!deleteBusy) setDeleting(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

function ProductThumb({ src, fallback, alt }: { src: string | null; fallback?: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  const effectiveSrc = !failed && src ? src : fallback;

  return (
    <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center overflow-hidden rounded-[7px] border border-[#E4E4E7] bg-[#F4F4F5]">
      {effectiveSrc ? (
        <img
          src={effectiveSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={src && !failed ? 'h-full w-full object-cover' : 'h-[26px] w-[26px] object-contain opacity-70'}
        />
      ) : (
        <UtensilsCrossed className="h-[15px] w-[15px] text-[#A1A1AA]" />
      )}
    </div>
  );
}

function ProductModal({
  product,
  brands,
  allCategories,
  defaultBrandSlug,
  onClose,
  onSaved,
}: {
  product: Product | null;
  brands: AdminBrand[];
  allCategories: AdminCategory[];
  defaultBrandSlug: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = Boolean(product);
  const initialBrand =
    product?.brand_id ??
    brands.find((b) => b.slug === defaultBrandSlug)?.id ??
    brands[0]?.id ??
    '';

  const [brandId, setBrandId] = useState(initialBrand);
  const [allCats, setAllCats] = useState<AdminCategory[]>(allCategories);
  const [categoryId, setCategoryId] = useState(product?.category_id ?? '');
  const [name, setName] = useState(product?.name ?? '');
  const [slug, setSlug] = useState(product?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(isEdit);
  const [description, setDescription] = useState(product?.description ?? '');
  const [price, setPrice] = useState(product ? String(product.price) : '');
  const [imageUrl, setImageUrl] = useState(product?.image_url ?? '');
  const [badge, setBadge] = useState(product?.badge ?? '');
  const [caloriesInfo, setCaloriesInfo] = useState(product?.calories_info ?? '');
  const [sortOrder, setSortOrder] = useState(String(product?.sort_order ?? 0));
  const [isAvailable, setIsAvailable] = useState(product?.is_available ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);

  // Ensure categories for all brands are available when creating under "all" or switching brand
  useEffect(() => {
    if (!isEdit && allCategories.every((c) => c.brand_id === allCategories[0]?.brand_id) && brands.length > 1) {
      fetchAdminCategories('all')
        .then(setAllCats)
        .catch(() => {});
    }
  }, [isEdit, allCategories, brands.length]);

  const brandCategories = useMemo(
    () => allCats.filter((c) => c.brand_id === brandId),
    [allCats, brandId]
  );

  useEffect(() => {
    if (!brandCategories.some((c) => c.id === categoryId)) {
      setCategoryId(brandCategories[0]?.id ?? '');
    }
  }, [brandCategories, categoryId]);

  useEffect(() => {
    if (!isEdit && !slugTouched) {
      setSlug(slugify(name));
    }
  }, [name, isEdit, slugTouched]);

  useEffect(() => {
    setPreviewFailed(false);
  }, [imageUrl]);

  const trimmedImg = imageUrl.trim();
  const imgIsValid = trimmedImg === '' || isSafeImageUrl(trimmedImg);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsedPrice = Number(price);
    if (!name.trim()) {
      setError('Product name is required.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Enter a valid PKR price (0 or greater).');
      return;
    }
    if (!imgIsValid) {
      setError('Image URL must start with https://, http://, or /.');
      return;
    }
    if (!categoryId) {
      setError('Select a category for this brand.');
      return;
    }

    setSaving(true);
    try {
      if (isEdit && product) {
        await updateAdminProduct(product.id, {
          name: name.trim(),
          description: description.trim(),
          price: parsedPrice,
          currency: 'PKR',
          categoryId,
          imageUrl: trimmedImg || null,
          badge: badge.trim() || null,
          caloriesInfo: caloriesInfo.trim() || null,
          isAvailable,
          sortOrder: Number(sortOrder) || 0,
        });
      } else {
        const finalSlug = slugify(slug || name);
        if (!finalSlug) {
          setError('A valid URL slug is required.');
          setSaving(false);
          return;
        }
        await createAdminProduct({
          brandId,
          categoryId,
          slug: finalSlug,
          name: name.trim(),
          description: description.trim(),
          price: parsedPrice,
          currency: 'PKR',
          imageUrl: trimmedImg || null,
          badge: badge.trim() || null,
          caloriesInfo: caloriesInfo.trim() || null,
          isAvailable,
          sortOrder: Number(sortOrder) || 0,
        });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  }

  const brandSlugForPreview = brands.find((b) => b.id === brandId)?.slug ?? 'all';
  const fallbackLogo = ADMIN_BRAND_ACCENTS[brandSlugForPreview]?.logo;

  return (
    <div
      className="fixed inset-0 z-[10300] flex items-center justify-center bg-black/45 p-[16px] backdrop-blur-[1px]"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? 'Edit Product' : 'Add Product'}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-[600px] flex-col rounded-[10px] border border-[#E4E4E7] bg-white shadow-[0_24px_60px_rgba(0,0,0,0.2)]"
      >
        <div className="flex items-center justify-between border-b border-[#ECECEF] px-[22px] py-[16px]">
          <h3 className="m-0 text-[16px] font-semibold text-[#18181B]">
            {isEdit ? 'Edit Product' : 'Add New Product'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product modal"
            className="flex h-[32px] w-[32px] items-center justify-center rounded-[6px] border border-[#E4E4E7] bg-white text-[#52525B] cursor-pointer hover:bg-[#F4F4F5]"
          >
            <X className="h-[15px] w-[15px]" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-[22px] py-[18px] space-y-[14px]">
          <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2">
            <label className="block">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">Brand</span>
              <select
                value={brandId}
                disabled={isEdit}
                onChange={(e) => setBrandId(e.target.value)}
                className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] bg-white px-[10px] text-[13px] text-[#18181B] outline-none disabled:bg-[#F4F4F5] disabled:text-[#71717A]"
              >
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">Category</span>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] bg-white px-[10px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
              >
                {brandCategories.length === 0 ? (
                  <option value="">No categories for this brand</option>
                ) : (
                  brandCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2">
            <label className="block">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
                Product name
              </span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Smoked Beef Burger"
                className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] px-[11px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
              />
            </label>

            <label className="block">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
                Slug {isEdit ? '(read-only)' : ''}
              </span>
              <input
                type="text"
                value={slug}
                disabled={isEdit}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                placeholder="smoked-beef-burger"
                className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] px-[11px] font-mono text-[12px] text-[#18181B] outline-none focus:border-[#0E4749] disabled:bg-[#F4F4F5] disabled:text-[#71717A]"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">Description</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description shown on the ordering menu"
              className="w-full rounded-[7px] border border-[#D4D4D8] px-[11px] py-[8px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
            />
          </label>

          <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-3">
            <label className="block">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">Price</span>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0"
                className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] px-[11px] font-mono text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
              />
            </label>

            <label className="block">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
                Currency (locked)
              </span>
              <input
                type="text"
                value="PKR"
                disabled
                className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] bg-[#F4F4F5] px-[11px] font-mono text-[13px] font-medium text-[#52525B]"
              />
            </label>

            <label className="block">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">Sort order</span>
              <input
                type="number"
                min="0"
                step="1"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] px-[11px] font-mono text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2">
            <label className="block">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
                Badge (optional)
              </span>
              <input
                type="text"
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                placeholder="e.g. Signature, Bestseller"
                className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] px-[11px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
              />
            </label>
            <label className="block">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
                Calories / serving info (optional)
              </span>
              <input
                type="text"
                value={caloriesInfo}
                onChange={(e) => setCaloriesInfo(e.target.value)}
                placeholder="e.g. Serves 2, 480 kcal"
                className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] px-[11px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
              />
            </label>
          </div>

          <div className="flex items-start gap-[12px]">
            <label className="block flex-1">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
                Image URL or local path
              </span>
              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="/assets/aistudio/... or https://..."
                className={`h-[38px] w-full rounded-[7px] border px-[11px] font-mono text-[12px] text-[#18181B] outline-none ${
                  imgIsValid ? 'border-[#D4D4D8] focus:border-[#0E4749]' : 'border-[#DC2626]'
                }`}
              />
              <span className="mt-[4px] block text-[11px] text-[#71717A]">
                Storage bucket uploads are not configured yet. Use an existing local asset path or HTTPS image URL.
              </span>
            </label>
            <div className="mt-[22px] flex h-[48px] w-[48px] shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-[#E4E4E7] bg-[#F4F4F5]">
              {trimmedImg && imgIsValid && !previewFailed ? (
                <img
                  src={trimmedImg}
                  alt="Preview"
                  referrerPolicy="no-referrer"
                  onError={() => setPreviewFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : fallbackLogo ? (
                <img src={fallbackLogo} alt="Fallback" className="h-[28px] w-[28px] object-contain opacity-65" />
              ) : (
                <UtensilsCrossed className="h-[16px] w-[16px] text-[#A1A1AA]" />
              )}
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-[8px] pt-[2px]">
            <input
              type="checkbox"
              checked={isAvailable}
              onChange={(e) => setIsAvailable(e.target.checked)}
              className="h-[16px] w-[16px] accent-[#0E4749]"
            />
            <span className="text-[13px] font-medium text-[#18181B]">Available for ordering</span>
          </label>

          {error && (
            <div className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-[12px] py-[9px] text-[12px] text-[#991B1B]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-[10px] border-t border-[#ECECEF] pt-[14px]">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="h-[38px] rounded-[7px] border border-[#D4D4D8] bg-white px-[16px] text-[13px] font-medium text-[#18181B] cursor-pointer hover:bg-[#F4F4F5]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-[38px] items-center gap-[6px] rounded-[7px] border-0 bg-[#0E4749] px-[16px] text-[13px] font-semibold text-white cursor-pointer hover:bg-[#0B393B] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-[14px] w-[14px] animate-spin" />}
              <span>{isEdit ? 'Save Changes' : 'Create Product'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
