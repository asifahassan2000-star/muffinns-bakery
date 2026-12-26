import React, { useEffect, useState } from 'react';
import {
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Store,
  X,
} from 'lucide-react';
import {
  fetchAdminBrands,
  updateAdminBrand,
  type AdminBrand,
} from '../../lib/adminApi';
import {
  ADMIN_BRAND_ACCENTS,
  EmptyState,
  TableSkeleton,
} from './shared';

export function BrandsView({
  onSelectBrandAndNavigate,
  onBrandsChanged,
}: {
  onSelectBrandAndNavigate: (slug: string, tab: 'dashboard' | 'orders' | 'products') => void;
  onBrandsChanged?: () => void;
}) {
  const [brands, setBrands] = useState<AdminBrand[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminBrand | null>(null);

  async function loadBrands() {
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchAdminBrands();
      setBrands(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load brands.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBrands();
  }, []);

  return (
    <div className="space-y-[18px]">
      <div>
        <h2 className="m-0 font-['DM_Serif_Text',Georgia,serif] text-[24px] font-normal tracking-[-0.01em] text-[#18181B]">
          Brands
        </h2>
        <p className="m-0 mt-[2px] text-[13px] text-[#64646E]">
          Manage business contact details and active status for all three Muffinns storefronts. Currency is locked to PKR and slugs are immutable.
        </p>
      </div>

      {error && (
        <div className="rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] px-[16px] py-[12px] text-[13px] text-[#991B1B]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-[10px] border border-[#E4E4E7] bg-white">
          <TableSkeleton rows={3} cols={4} />
        </div>
      ) : brands.length === 0 ? (
        <div className="rounded-[10px] border border-[#E4E4E7] bg-white">
          <EmptyState
            icon={<Store className="h-[18px] w-[18px]" />}
            title="No brands configured"
            description="Seeded brands will appear here once loaded from Supabase."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-[16px] lg:grid-cols-3">
          {brands.map((brand) => {
            const accent = ADMIN_BRAND_ACCENTS[brand.slug];
            return (
              <div
                key={brand.id}
                className="flex flex-col rounded-[10px] border border-[#E4E4E7] bg-white overflow-hidden"
              >
                <div
                  className="flex items-center justify-between gap-[12px] border-b border-[#ECECEF] px-[20px] py-[16px]"
                  style={{ backgroundColor: accent?.bg ?? '#FAFAFB' }}
                >
                  <div className="flex min-w-0 items-center gap-[12px]">
                    <div className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[8px] bg-white/90 p-[6px] border border-black/5">
                      {accent?.logo ? (
                        <img
                          src={accent.logo}
                          alt={brand.name}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <Store className="h-[18px] w-[18px] text-[#52525B]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="m-0 truncate text-[15px] font-semibold text-[#18181B]">
                        {brand.name}
                      </h3>
                      <div className="truncate font-mono text-[11px] text-[#64646E]">
                        {brand.slug}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-[6px] border px-[8px] py-[2px] text-[11px] font-medium ${
                      brand.is_active
                        ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                        : 'border-[#E4E4E7] bg-white text-[#52525B]'
                    }`}
                  >
                    {brand.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-[20px] space-y-[16px]">
                  <div className="space-y-[12px]">
                    {brand.tagline && (
                      <p className="m-0 text-[13px] leading-[1.45] text-[#52525B]">
                        {brand.tagline}
                      </p>
                    )}

                    <div className="grid grid-cols-3 divide-x divide-[#ECECEF] rounded-[8px] bg-[#FAFAFB] py-[10px] text-center">
                      <div>
                        <div className="font-mono text-[16px] font-semibold text-[#18181B] tabular-nums">
                          {brand.category_count}
                        </div>
                        <div className="text-[11px] text-[#71717A]">Categories</div>
                      </div>
                      <div>
                        <div className="font-mono text-[16px] font-semibold text-[#18181B] tabular-nums">
                          {brand.product_count}
                        </div>
                        <div className="text-[11px] text-[#71717A]">Products</div>
                      </div>
                      <div>
                        <div className="font-mono text-[16px] font-semibold text-[#166534] tabular-nums">
                          {brand.available_product_count}
                        </div>
                        <div className="text-[11px] text-[#71717A]">Available</div>
                      </div>
                    </div>

                    <div className="space-y-[6px] text-[12px] text-[#52525B]">
                      <div className="flex items-center gap-[8px]">
                        <Phone className="h-[13px] w-[13px] shrink-0 text-[#71717A]" />
                        <span className="font-mono">{brand.phone || 'Not set'}</span>
                      </div>
                      <div className="flex items-center gap-[8px]">
                        <Mail className="h-[13px] w-[13px] shrink-0 text-[#71717A]" />
                        <span className="truncate">{brand.email || 'Not set'}</span>
                      </div>
                      <div className="flex items-start gap-[8px]">
                        <MapPin className="mt-[2px] h-[13px] w-[13px] shrink-0 text-[#71717A]" />
                        <span>
                          {[brand.address, brand.city].filter(Boolean).join(', ') || 'Not set'}
                        </span>
                      </div>
                      <div className="pt-[2px] font-mono text-[11px] text-[#71717A]">
                        Currency: {brand.default_currency} (locked)
                      </div>
                    </div>
                  </div>

                  <div className="space-y-[8px] border-t border-[#ECECEF] pt-[14px]">
                    <div className="flex flex-wrap gap-[6px]">
                      <button
                        type="button"
                        onClick={() => onSelectBrandAndNavigate(brand.slug, 'dashboard')}
                        className="h-[30px] rounded-[6px] border border-[#E4E4E7] bg-white px-[10px] text-[12px] font-medium text-[#3F3F46] cursor-pointer hover:bg-[#F4F4F5]"
                      >
                        Dashboard
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectBrandAndNavigate(brand.slug, 'orders')}
                        className="h-[30px] rounded-[6px] border border-[#E4E4E7] bg-white px-[10px] text-[12px] font-medium text-[#3F3F46] cursor-pointer hover:bg-[#F4F4F5]"
                      >
                        Orders
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectBrandAndNavigate(brand.slug, 'products')}
                        className="h-[30px] rounded-[6px] border border-[#E4E4E7] bg-white px-[10px] text-[12px] font-medium text-[#3F3F46] cursor-pointer hover:bg-[#F4F4F5]"
                      >
                        Products
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditing(brand)}
                      className="inline-flex h-[36px] w-full items-center justify-center gap-[6px] rounded-[7px] border border-[#D4D4D8] bg-white px-[12px] text-[13px] font-medium text-[#18181B] cursor-pointer hover:bg-[#F4F4F5]"
                    >
                      <Pencil className="h-[13px] w-[13px]" />
                      <span>Edit Brand Details</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <BrandEditModal
          brand={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            loadBrands();
            onBrandsChanged?.();
          }}
        />
      )}
    </div>
  );
}

function BrandEditModal({
  brand,
  onClose,
  onSaved,
}: {
  brand: AdminBrand;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(brand.name);
  const [tagline, setTagline] = useState(brand.tagline ?? '');
  const [phone, setPhone] = useState(brand.phone ?? '');
  const [email, setEmail] = useState(brand.email ?? '');
  const [address, setAddress] = useState(brand.address ?? '');
  const [city, setCity] = useState(brand.city ?? '');
  const [isActive, setIsActive] = useState(brand.is_active);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Brand name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateAdminBrand(brand.id, {
        name: name.trim(),
        tagline: tagline.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || null,
        address: address.trim() || null,
        city: city.trim() || null,
        is_active: isActive,
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save brand details.');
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
        aria-label={`Edit ${brand.name}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[500px] rounded-[10px] border border-[#E4E4E7] bg-white shadow-[0_24px_60px_rgba(0,0,0,0.2)]"
      >
        <div className="flex items-center justify-between border-b border-[#ECECEF] px-[22px] py-[16px]">
          <div>
            <h3 className="m-0 text-[16px] font-semibold text-[#18181B]">Edit Brand</h3>
            <div className="font-mono text-[11px] text-[#71717A]">{brand.slug}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close brand modal"
            className="flex h-[32px] w-[32px] items-center justify-center rounded-[6px] border border-[#E4E4E7] bg-white text-[#52525B] cursor-pointer hover:bg-[#F4F4F5]"
          >
            <X className="h-[15px] w-[15px]" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-[13px] px-[22px] py-[18px]">
          <label className="block">
            <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
              Brand name
            </span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] px-[11px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
            />
          </label>

          <label className="block">
            <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">Tagline</span>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] px-[11px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
            />
          </label>

          <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2">
            <label className="block">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">Phone</span>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] px-[11px] font-mono text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
              />
            </label>
            <label className="block">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] px-[11px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-3">
            <label className="block sm:col-span-2">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">Address</span>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] px-[11px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
              />
            </label>
            <label className="block">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">City</span>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] px-[11px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
              />
            </label>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-[8px] pt-[2px]">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-[16px] w-[16px] accent-[#0E4749]"
            />
            <span className="text-[13px] font-medium text-[#18181B]">Brand active</span>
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
              <span>Save Changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
