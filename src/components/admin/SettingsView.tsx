import React, { useEffect, useState } from 'react';
import { ArrowRight, Loader2, ShieldCheck } from 'lucide-react';
import { updateAdminProfile, type AdminProfile } from '../../lib/adminApi';
import { DELIVERY_FEE_PKR, LIVE_CHECKOUT_ENABLED } from '../../lib/config';
import { formatPkr } from './shared';

export function SettingsView({
  admin,
  onProfileUpdated,
  toastEnabled,
  soundEnabled,
  onToggleToast,
  onToggleSound,
  onGoToBrands,
}: {
  admin: AdminProfile;
  onProfileUpdated: (updated: AdminProfile) => void;
  toastEnabled: boolean;
  soundEnabled: boolean;
  onToggleToast: (val: boolean) => void;
  onToggleSound: (val: boolean) => void;
  onGoToBrands: () => void;
}) {
  const [fullName, setFullName] = useState(admin.full_name ?? '');
  const [phone, setPhone] = useState(admin.phone ?? '');
  const [defaultAddress, setDefaultAddress] = useState(admin.default_address ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setFullName(admin.full_name ?? '');
    setPhone(admin.phone ?? '');
    setDefaultAddress(admin.default_address ?? '');
  }, [admin]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await updateAdminProfile({
        full_name: fullName.trim(),
        phone: phone.trim(),
        default_address: defaultAddress.trim(),
      });
      onProfileUpdated(updated);
      setSuccess('Profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-[20px]">
      <div>
        <h2 className="m-0 font-['DM_Serif_Text',Georgia,serif] text-[24px] font-normal tracking-[-0.01em] text-[#18181B]">
          Settings
        </h2>
        <p className="m-0 mt-[2px] text-[13px] text-[#64646E]">
          Administrator profile, notification preferences, and read-only platform safeguards.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-[18px] xl:grid-cols-2">
        {/* Profile form */}
        <section className="rounded-[10px] border border-[#E4E4E7] bg-white p-[22px]">
          <h3 className="m-0 text-[15px] font-semibold text-[#18181B]">Admin Profile</h3>
          <p className="m-0 mt-[4px] text-[12px] text-[#71717A]">
            Only contact details can be edited here. Account role changes are blocked in the browser and API.
          </p>

          <form onSubmit={handleSaveProfile} className="mt-[18px] space-y-[14px]">
            <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2">
              <label className="block">
                <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
                  Email (read-only)
                </span>
                <input
                  type="text"
                  value={admin.email ?? '—'}
                  disabled
                  className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] bg-[#F4F4F5] px-[11px] text-[13px] text-[#52525B]"
                />
              </label>

              <label className="block">
                <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
                  Role (read-only)
                </span>
                <input
                  type="text"
                  value={admin.role}
                  disabled
                  className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] bg-[#F4F4F5] px-[11px] font-mono text-[13px] text-[#52525B]"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
                Full name
              </span>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="h-[38px] w-full rounded-[7px] border border-[#D4D4D8] px-[11px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
              />
            </label>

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
              <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
                Default office / branch address
              </span>
              <textarea
                rows={2}
                value={defaultAddress}
                onChange={(e) => setDefaultAddress(e.target.value)}
                className="w-full rounded-[7px] border border-[#D4D4D8] px-[11px] py-[8px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
              />
            </label>

            {error && (
              <div className="rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] px-[12px] py-[9px] text-[12px] text-[#991B1B]">
                {error}
              </div>
            )}
            {success && (
              <div className="rounded-[6px] border border-[#BBF7D0] bg-[#F0FDF4] px-[12px] py-[9px] text-[12px] text-[#166534]">
                {success}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-[38px] items-center gap-[6px] rounded-[7px] border-0 bg-[#0E4749] px-[16px] text-[13px] font-semibold text-white cursor-pointer hover:bg-[#0B393B] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-[14px] w-[14px] animate-spin" />}
              <span>Save Profile</span>
            </button>
          </form>
        </section>

        {/* System configuration & notifications */}
        <div className="space-y-[18px]">
          <section className="rounded-[10px] border border-[#E4E4E7] bg-white p-[22px]">
            <div className="flex items-center gap-[8px]">
              <ShieldCheck className="h-[17px] w-[17px] text-[#0E4749]" />
              <h3 className="m-0 text-[15px] font-semibold text-[#18181B]">
                Platform Configuration (Read-Only)
              </h3>
            </div>

            <div className="mt-[16px] divide-y divide-[#ECECEF]">
              <div className="flex items-center justify-between gap-[12px] py-[11px] text-[13px]">
                <div>
                  <div className="font-medium text-[#18181B]">Standard delivery fee</div>
                  <div className="text-[12px] text-[#71717A]">
                    Matches server-side order pricing calculation
                  </div>
                </div>
                <span className="font-mono font-semibold text-[#18181B] tabular-nums">
                  {formatPkr(DELIVERY_FEE_PKR)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-[12px] py-[11px] text-[13px]">
                <div>
                  <div className="font-medium text-[#18181B]">Ordering currency</div>
                  <div className="text-[12px] text-[#71717A]">
                    Enforced across database, backend, and checkout
                  </div>
                </div>
                <span className="font-mono font-semibold text-[#18181B]">PKR</span>
              </div>

              <div className="flex items-center justify-between gap-[12px] py-[11px] text-[13px]">
                <div>
                  <div className="font-medium text-[#18181B]">Live checkout flag</div>
                  <div className="font-mono text-[11px] text-[#71717A]">
                    VITE_ENABLE_LIVE_CHECKOUT
                  </div>
                </div>
                <span
                  className={`rounded-[6px] border px-[8px] py-[2px] font-mono text-[12px] font-medium ${
                    LIVE_CHECKOUT_ENABLED
                      ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                      : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                  }`}
                >
                  {LIVE_CHECKOUT_ENABLED ? 'enabled (true)' : 'disabled (false)'}
                </span>
              </div>
            </div>
          </section>

          <section className="rounded-[10px] border border-[#E4E4E7] bg-white p-[22px]">
            <h3 className="m-0 text-[15px] font-semibold text-[#18181B]">
              Notification Preferences
            </h3>
            <div className="mt-[14px] space-y-[12px] text-[13px] text-[#18181B]">
              <label className="flex cursor-pointer items-center justify-between gap-[12px]">
                <span>Show toast popups for new orders & status changes</span>
                <input
                  type="checkbox"
                  checked={toastEnabled}
                  onChange={(e) => onToggleToast(e.target.checked)}
                  className="h-[16px] w-[16px] accent-[#0E4749]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-[12px]">
                <span>Play a subtle chime when a new order arrives</span>
                <input
                  type="checkbox"
                  checked={soundEnabled}
                  onChange={(e) => onToggleSound(e.target.checked)}
                  className="h-[16px] w-[16px] accent-[#0E4749]"
                />
              </label>
            </div>
          </section>

          <section className="flex items-center justify-between gap-[12px] rounded-[10px] border border-[#E4E4E7] bg-white px-[22px] py-[16px]">
            <div>
              <div className="text-[14px] font-semibold text-[#18181B]">Brand contact details</div>
              <div className="text-[12px] text-[#71717A]">
                Update phones, emails, addresses, and active status for all 3 brands.
              </div>
            </div>
            <button
              type="button"
              onClick={onGoToBrands}
              className="inline-flex h-[34px] shrink-0 items-center gap-[5px] rounded-[7px] border border-[#D4D4D8] bg-white px-[12px] text-[12px] font-medium text-[#18181B] cursor-pointer hover:bg-[#F4F4F5]"
            >
              <span>Open Brands</span>
              <ArrowRight className="h-[13px] w-[13px]" />
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
