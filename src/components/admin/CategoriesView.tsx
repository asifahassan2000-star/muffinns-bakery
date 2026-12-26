import React, { useEffect, useState } from 'react';
import {
  FolderTree,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  createAdminCategory,
  deleteAdminCategory,
  fetchAdminBrands,
  fetchAdminCategories,
  updateAdminCategory,
  type AdminBrand,
  type AdminCategory,
} from '../../lib/adminApi';
import {
  ConfirmDialog,
  EmptyState,
  TableSkeleton,
} from './shared';

export function CategoriesView({
  brandSlug,
  onCatalogChanged,
}: {
  brandSlug: string;
  onCatalogChanged?: () => void;
}) {
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [brands, setBrands] = useState<AdminBrand[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminCategory | 'new' | null>(null);
  const [deleting, setDeleting] = useState<AdminCategory | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const [cats, brs] = await Promise.all([
        fetchAdminCategories(brandSlug),
        fetchAdminBrands(),
      ]);
      setCategories(cats);
      setBrands(brs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load categories.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandSlug]);

  async function handleToggleActive(cat: AdminCategory) {
    setTogglingId(cat.id);
    setError(null);
    try {
      const updated = await updateAdminCategory(cat.id, { isActive: !cat.is_active });
      setCategories((prev) => prev.map((c) => (c.id === cat.id ? { ...c, ...updated } : c)));
      onCatalogChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update category.');
    } finally {
      setTogglingId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setError(null);
    try {
      await deleteAdminCategory(deleting.id);
      setCategories((prev) => prev.filter((c) => c.id !== deleting.id));
      setDeleting(null);
      onCatalogChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cannot delete category.');
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="space-y-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-[12px]">
        <div>
          <h2 className="m-0 font-['DM_Serif_Text',Georgia,serif] text-[24px] font-normal tracking-[-0.01em] text-[#18181B]">
            Categories
          </h2>
          <p className="m-0 mt-[2px] text-[13px] text-[#64646E]">
            Organize menu sections per brand. Deletion is blocked while products still belong to a category.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setEditing('new')}
          disabled={brands.length === 0}
          className="inline-flex h-[38px] items-center gap-[6px] rounded-[8px] border-0 bg-[#0E4749] px-[14px] text-[13px] font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#0B393B] disabled:opacity-50"
        >
          <Plus className="h-[15px] w-[15px]" />
          <span>Add Category</span>
        </button>
      </div>

      {error && (
        <div className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-[16px] py-[12px] text-[13px] text-[#991B1B]">
          {error}
        </div>
      )}

      <div className="rounded-[10px] border border-[#E4E4E7] bg-white">
        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : categories.length === 0 ? (
          <EmptyState
            icon={<FolderTree className="h-[18px] w-[18px]" />}
            title="No categories found"
            description="Create a menu category to begin organizing products for this brand."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#ECECEF] bg-[#FAFAFB] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64646E]">
                  <th className="px-[20px] py-[11px]">Category</th>
                  <th className="px-[16px] py-[11px]">Brand</th>
                  <th className="px-[16px] py-[11px] text-right">Products</th>
                  <th className="px-[16px] py-[11px] text-right">Sort</th>
                  <th className="px-[16px] py-[11px]">Status</th>
                  <th className="px-[20px] py-[11px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECEF]">
                {categories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-[20px] py-[12px]">
                      <div className="text-[13px] font-medium text-[#18181B]">{cat.name}</div>
                      <div className="font-mono text-[11px] text-[#71717A]">{cat.slug}</div>
                      {cat.description && (
                        <div className="mt-[2px] max-w-[340px] truncate text-[12px] text-[#64646E]">
                          {cat.description}
                        </div>
                      )}
                    </td>
                    <td className="px-[16px] py-[12px] text-[13px] text-[#52525B] whitespace-nowrap">
                      {cat.brands?.name ?? '—'}
                    </td>
                    <td className="px-[16px] py-[12px] text-right font-mono text-[13px] font-medium text-[#18181B] tabular-nums">
                      {cat.product_count}
                    </td>
                    <td className="px-[16px] py-[12px] text-right font-mono text-[13px] text-[#64646E] tabular-nums">
                      {cat.sort_order}
                    </td>
                    <td className="px-[16px] py-[12px]">
                      <button
                        type="button"
                        disabled={togglingId === cat.id}
                        onClick={() => handleToggleActive(cat)}
                        className={`inline-flex h-[28px] items-center rounded-[6px] border px-[10px] text-[12px] font-medium whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                          cat.is_active
                            ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] hover:bg-[#DCFCE7]'
                            : 'border-[#E4E4E7] bg-[#F4F4F5] text-[#52525B] hover:bg-[#E4E4E7]'
                        }`}
                      >
                        {togglingId === cat.id ? 'Saving...' : cat.is_active ? 'Active' : 'Hidden'}
                      </button>
                    </td>
                    <td className="px-[20px] py-[12px] text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-[6px]">
                        <button
                          type="button"
                          onClick={() => setEditing(cat)}
                          title="Edit category"
                          aria-label={`Edit ${cat.name}`}
                          className="flex h-[30px] w-[30px] items-center justify-center rounded-[6px] border border-[#E4E4E7] bg-white text-[#3F3F46] cursor-pointer hover:bg-[#F4F4F5]"
                        >
                          <Pencil className="h-[13px] w-[13px]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(cat)}
                          title="Delete category"
                          aria-label={`Delete ${cat.name}`}
                          className="flex h-[30px] w-[30px] items-center justify-center rounded-[6px] border border-[#E4E4E7] bg-white text-[#991B1B] cursor-pointer hover:bg-[#FEF2F2] hover:border-[#FECACA]"
                        >
                          <Trash2 className="h-[13px] w-[13px]" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <CategoryModal
          category={editing === 'new' ? null : editing}
          brands={brands}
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
        title="Delete category?"
        message={
          deleting && deleting.product_count > 0
            ? `"${deleting.name}" still has ${deleting.product_count} product(s). The server will block deletion until those products are reassigned or removed.`
            : `Remove "${deleting?.name ?? ''}" from the catalog?`
        }
        confirmLabel="Delete Category"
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

function CategoryModal({
  category,
  brands,
  defaultBrandSlug,
  onClose,
  onSaved,
}: {
  category: AdminCategory | null;
  brands: AdminBrand[];
  defaultBrandSlug: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = Boolean(category);
  const initialBrand =
    category?.brand_id ??
    brands.find((b) => b.slug === defaultBrandSlug)?.id ??
    brands[0]?.id ??
    '';

  const [brandId, setBrandId] = useState(initialBrand);
  const [name, setName] = useState(category?.name ?? '');
  const [slug, setSlug] = useState(category?.slug ?? '');
  const [description, setDescription] = useState(category?.description ?? '');
  const [sortOrder, setSortOrder] = useState(String(category?.sort_order ?? 0));
  const [isActive, setIsActive] = useState(category?.is_active ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Category name is required.');
      return;
    }

    setSaving(true);
    try {
      if (isEdit && category) {
        await updateAdminCategory(category.id, {
          name: name.trim(),
          description: description.trim(),
          sortOrder: Number(sortOrder) || 0,
          isActive,
        });
      } else {
        await createAdminCategory({
          brandId,
          name: name.trim(),
          slug: slug.trim() || undefined,
          description: description.trim(),
          sortOrder: Number(sortOrder) || 0,
          isActive,
        });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save category.');
    } finally {
      setSaving(false);
    }
  }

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
        aria-label={isEdit ? 'Edit Category' : 'Add Category'}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] rounded-[10px] border border-[#E4E4E7] bg-white shadow-[0_24px_60px_rgba(0,0,0,0.2)]"
      >
        <div className="flex items-center justify-between border-b border-[#ECECEF] px-[22px] py-[16px]">
          <h3 className="m-0 text-[16px] font-semibold text-[#18181B]">
            {isEdit ? 'Edit Category' : 'Add Category'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close category modal"
            className="flex h-[32px] w-[32px] items-center justify-center rounded-[6px] border border-[#E4E4E7] bg-white text-[#52525B] cursor-pointer hover:bg-[#F4F4F5]"
          >
            <X className="h-[15px] w-[15px]" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-[14px] px-[22px] py-[18px]">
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
            <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">Name</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Signature Cakes"
              className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] px-[11px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
            />
          </label>

          {!isEdit && (
            <label className="block">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
                Slug (optional)
              </span>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="signature-cakes"
                className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] px-[11px] font-mono text-[12px] text-[#18181B] outline-none focus:border-[#0E4749]"
              />
            </label>
          )}

          <label className="block">
            <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">Description</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional description shown in menu tabs"
              className="w-full rounded-[7px] border border-[#D4D4D8] px-[11px] py-[8px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
            />
          </label>

          <div className="flex items-center justify-between gap-[16px]">
            <label className="block w-[120px]">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
                Sort order
              </span>
              <input
                type="number"
                min="0"
                step="1"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] px-[11px] font-mono text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
              />
            </label>

            <label className="mt-[18px] inline-flex cursor-pointer items-center gap-[8px]">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-[16px] w-[16px] accent-[#0E4749]"
              />
              <span className="text-[13px] font-medium text-[#18181B]">Active on menu</span>
            </label>
          </div>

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
              <span>{isEdit ? 'Save Changes' : 'Create Category'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
