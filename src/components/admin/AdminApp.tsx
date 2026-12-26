import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  FolderTree,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Store,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  AdminApiError,
  fetchAdminDashboard,
  fetchAdminSession,
  type AdminNotification,
  type AdminProfile,
} from '../../lib/adminApi';
import { ADMIN_BRAND_ACCENTS, ORDER_STATUS_META } from './shared';
import { DashboardView } from './DashboardView';
import { OrdersView } from './OrdersView';
import { ProductsView } from './ProductsView';
import { CategoriesView } from './CategoriesView';
import { BrandsView } from './BrandsView';
import { CustomersView } from './CustomersView';
import { NotificationsView, type RealtimeState } from './NotificationsView';
import { SettingsView } from './SettingsView';
import type { OrderStatus } from '../../lib/types';

type AdminTab =
  | 'dashboard'
  | 'orders'
  | 'products'
  | 'categories'
  | 'brands'
  | 'customers'
  | 'notifications'
  | 'settings';

const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'products', label: 'Products', icon: UtensilsCrossed },
  { id: 'categories', label: 'Categories', icon: FolderTree },
  { id: 'brands', label: 'Brands', icon: Store },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const BRAND_SELECTOR_OPTIONS = [
  { slug: 'all', label: 'All brands' },
  { slug: 'muffins-sweets-bakers', label: 'Muffinns Sweets & Bakers' },
  { slug: 'muffins-cafe-grill', label: 'Muffinns Caffee & Grill' },
  { slug: 'papas-kitchen', label: "Papa's Kitchen" },
];

function playSubtleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // Ignore autoplay restriction errors
  }
}

function readStoredPref(key: string, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return fallback;
  } catch {
    return fallback;
  }
}

export function AdminApp() {
  const [authState, setAuthState] = useState<'loading' | 'unauthenticated' | 'forbidden' | 'authenticated'>('loading');
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [brandSlug, setBrandSlug] = useState<string>('all');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const [refreshKey, setRefreshKey] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [toasts, setToasts] = useState<AdminNotification[]>([]);
  const [realtimeState, setRealtimeState] = useState<RealtimeState>('connecting');
  const [reconnectTick, setReconnectTick] = useState(0);
  const [toastEnabled, setToastEnabled] = useState(() => readStoredPref('muffinns_admin_toast', true));
  const [soundEnabled, setSoundEnabled] = useState(() => readStoredPref('muffinns_admin_sound', false));

  const seenEventIdsRef = useRef<Set<string>>(new Set());
  const toastEnabledRef = useRef(toastEnabled);
  const soundEnabledRef = useRef(soundEnabled);

  useEffect(() => {
    toastEnabledRef.current = toastEnabled;
    try {
      window.localStorage.setItem('muffinns_admin_toast', String(toastEnabled));
    } catch {
      // ignore
    }
  }, [toastEnabled]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    try {
      window.localStorage.setItem('muffinns_admin_sound', String(soundEnabled));
    } catch {
      // ignore
    }
  }, [soundEnabled]);

  const verifyServerAdmin = useCallback(async () => {
    if (!supabase) {
      setAuthMessage('Supabase public configuration is missing.');
      setAuthState('unauthenticated');
      return;
    }

    const { data } = await supabase.auth.getSession();
    if (!data.session?.access_token) {
      setAdmin(null);
      setAuthState('unauthenticated');
      return;
    }

    try {
      const profile = await fetchAdminSession();
      setAdmin(profile);
      setAuthMessage(null);
      setAuthState('authenticated');
    } catch (err) {
      setAdmin(null);
      if (err instanceof AdminApiError && err.status === 403) {
        setAuthMessage(err.message || 'This account does not have administrator permissions.');
        setAuthState('forbidden');
      } else {
        setAuthMessage(err instanceof Error ? err.message : 'Session could not be verified.');
        setAuthState('unauthenticated');
      }
    }
  }, []);

  useEffect(() => {
    verifyServerAdmin();
    if (!supabase) return;

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setAdmin(null);
        setAuthState('unauthenticated');
        setNotifications([]);
        setToasts([]);
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        verifyServerAdmin();
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [verifyServerAdmin]);

  // Keep pending order count accurate
  const refreshPendingCount = useCallback(async () => {
    if (authState !== 'authenticated') return;
    try {
      const data = await fetchAdminDashboard(brandSlug, 'all');
      setPendingCount(data.orders.pending);
    } catch {
      // Ignore transient polling errors
    }
  }, [authState, brandSlug]);

  useEffect(() => {
    refreshPendingCount();
  }, [refreshPendingCount, refreshKey]);

  // Gentle 60s fallback polling when authenticated
  useEffect(() => {
    if (authState !== 'authenticated') return;
    const timer = window.setInterval(() => {
      setRefreshKey((k) => k + 1);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [authState]);

  const pushNotification = useCallback((item: AdminNotification, playAudio: boolean) => {
    if (seenEventIdsRef.current.has(item.id)) return;
    seenEventIdsRef.current.add(item.id);
    if (seenEventIdsRef.current.size > 500) {
      const first = seenEventIdsRef.current.values().next().value;
      if (first) seenEventIdsRef.current.delete(first);
    }

    setNotifications((prev) => [item, ...prev].slice(0, 60));

    if (toastEnabledRef.current) {
      setToasts((prev) => [item, ...prev].slice(0, 3));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, 6500);
    }

    if (playAudio && soundEnabledRef.current) {
      playSubtleChime();
    }
  }, []);

  // Supabase Realtime subscription on orders & order_status_history (respects RLS)
  useEffect(() => {
    if (authState !== 'authenticated' || !supabase) return;

    setRealtimeState('connecting');
    const channel = supabase
      .channel(`muffinns-admin-live-${reconnectTick}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'orders' },
        (payload) => {
          const row = payload.new as {
            id?: string;
            order_number?: string;
            customer_name?: string;
            total?: number;
            created_at?: string;
          };
          if (!row?.id) return;
          pushNotification(
            {
              id: `order-insert-${row.id}`,
              type: 'new_order',
              title: `New order ${row.order_number ?? ''}`.trim(),
              message: row.customer_name
                ? `${row.customer_name} placed a Cash on Delivery order.`
                : 'A new Cash on Delivery order arrived.',
              orderId: row.id,
              orderNumber: row.order_number,
              createdAt: row.created_at ?? new Date().toISOString(),
              read: false,
            },
            true
          );
          setRefreshKey((k) => k + 1);
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders' },
        () => {
          setRefreshKey((k) => k + 1);
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'order_status_history' },
        (payload) => {
          const row = payload.new as {
            id?: string;
            order_id?: string;
            new_status?: OrderStatus;
            note?: string | null;
            created_at?: string;
          };
          if (!row?.id || !row.new_status) return;
          const label = ORDER_STATUS_META[row.new_status]?.label ?? row.new_status;
          pushNotification(
            {
              id: `history-${row.id}`,
              type: 'status_change',
              title: `Status updated: ${label}`,
              message: row.note?.trim() || 'Order status changed and logged.',
              orderId: row.order_id,
              createdAt: row.created_at ?? new Date().toISOString(),
              read: false,
            },
            false
          );
          setRefreshKey((k) => k + 1);
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeState('connected');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setRealtimeState('error');
        } else if (status === 'CLOSED') {
          setRealtimeState('disconnected');
        }
      });

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [authState, reconnectTick, pushNotification]);

  async function handleSignOut() {
    setProfileMenuOpen(false);
    await supabase?.auth.signOut();
    setAdmin(null);
    setAuthState('unauthenticated');
  }

  function handleJumpToOrder(orderId: string) {
    setSelectedOrderId(orderId);
    setActiveTab('orders');
    setMobileMenuOpen(false);
  }

  function handleOpenNotification(n: AdminNotification) {
    setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    setToasts((prev) => prev.filter((t) => t.id !== n.id));
    if (n.orderId) {
      handleJumpToOrder(n.orderId);
    }
  }

  if (authState === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F6F7] font-['DM_Sans',sans-serif] text-[#18181B]">
        <div className="flex flex-col items-center gap-[12px]">
          <img
            src={ADMIN_BRAND_ACCENTS.all.logo}
            alt="Muffinns"
            className="h-[34px] w-auto object-contain"
          />
          <div className="inline-flex items-center gap-[8px] text-[13px] text-[#64646E]">
            <Loader2 className="h-[15px] w-[15px] animate-spin text-[#0E4749]" />
            <span>Verifying administrator session...</span>
          </div>
        </div>
      </div>
    );
  }

  if (authState === 'unauthenticated') {
    return <AdminLoginScreen initialError={authMessage} onSignedIn={verifyServerAdmin} />;
  }

  if (authState === 'forbidden' || !admin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F6F7] p-[20px] font-['DM_Sans',sans-serif]">
        <div className="w-full max-w-[440px] rounded-[12px] border border-[#E4E4E7] bg-white p-[32px] text-center shadow-[0_8px_30px_rgba(0,0,0,0.06)]">
          <img
            src={ADMIN_BRAND_ACCENTS.all.logo}
            alt="Muffinns"
            className="mx-auto mb-[18px] h-[30px] w-auto object-contain"
          />
          <div className="mx-auto mb-[12px] flex h-[44px] w-[44px] items-center justify-center rounded-[10px] bg-[#FEF2F2] text-[#991B1B]">
            <ShieldAlert className="h-[20px] w-[20px]" />
          </div>
          <h1 className="m-0 font-['DM_Serif_Text',Georgia,serif] text-[22px] font-normal text-[#18181B]">
            Administrator access required
          </h1>
          <p className="m-0 mt-[8px] text-[13px] leading-[1.55] text-[#64646E]">
            {authMessage || 'Your account is signed in, but it does not have admin privileges.'}
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="mt-[22px] inline-flex h-[40px] w-full items-center justify-center gap-[8px] rounded-[8px] border-0 bg-[#0E4749] px-[18px] text-[13px] font-semibold text-white cursor-pointer hover:bg-[#0B393B]"
          >
            <LogOut className="h-[15px] w-[15px]" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  const unreadNotifications = notifications.filter((n) => !n.read).length;
  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#F6F6F7] font-['DM_Sans',-apple-system,BlinkMacSystemFont,'Segoe_UI',sans-serif] text-[#18181B]">
      {/* Desktop Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-[#E4E4E7] bg-white transition-[width] duration-200 lg:flex ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        <div className="flex h-[64px] items-center justify-between border-b border-[#ECECEF] px-[16px]">
          {sidebarCollapsed ? (
            <img
              src={ADMIN_BRAND_ACCENTS['muffins-cafe-grill'].logo}
              alt="Muffinns"
              className="mx-auto h-[32px] w-[32px] object-contain"
            />
          ) : (
            <div className="min-w-0">
              <img
                src={ADMIN_BRAND_ACCENTS.all.logo}
                alt="Muffinns"
                className="h-[26px] w-auto object-contain"
              />
              <div className="mt-[2px] text-[10px] font-semibold uppercase tracking-[0.12em] text-[#71717A]">
                Admin Console
              </div>
            </div>
          )}
        </div>

        <nav className="flex-1 space-y-[2px] overflow-y-auto p-[10px]" aria-label="Admin navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badge =
              item.id === 'orders' && pendingCount > 0
                ? pendingCount
                : item.id === 'notifications' && unreadNotifications > 0
                  ? unreadNotifications
                  : 0;

            return (
              <button
                key={item.id}
                type="button"
                title={sidebarCollapsed ? item.label : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`flex h-[40px] w-full items-center gap-[10px] rounded-[8px] border-0 px-[12px] text-[13px] font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0E4749] text-white'
                    : 'bg-transparent text-[#3F3F46] hover:bg-[#F4F4F5] hover:text-[#18181B]'
                } ${sidebarCollapsed ? 'justify-center px-0' : 'justify-between'}`}
              >
                <span className="flex items-center gap-[10px] min-w-0">
                  <Icon className="h-[17px] w-[17px] shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!sidebarCollapsed && badge > 0 && (
                  <span
                    className={`rounded-[5px] px-[6px] py-[1px] font-mono text-[11px] font-semibold tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-[#FFFBEB] text-[#92400E]'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#ECECEF] p-[10px]">
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="flex h-[36px] w-full items-center justify-center gap-[6px] rounded-[7px] border border-[#E4E4E7] bg-white text-[12px] font-medium text-[#52525B] cursor-pointer hover:bg-[#F4F4F5]"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-[15px] w-[15px]" />
            ) : (
              <>
                <ChevronLeft className="h-[15px] w-[15px]" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-[260px] flex-col bg-white shadow-xl"
          >
            <div className="flex h-[64px] items-center justify-between border-b border-[#ECECEF] px-[16px]">
              <img
                src={ADMIN_BRAND_ACCENTS.all.logo}
                alt="Muffinns"
                className="h-[24px] w-auto object-contain"
              />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="flex h-[32px] w-[32px] items-center justify-center rounded-[6px] border border-[#E4E4E7] bg-white text-[#52525B]"
              >
                <X className="h-[16px] w-[16px]" />
              </button>
            </div>
            <nav className="flex-1 space-y-[2px] p-[10px]">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex h-[42px] w-full items-center gap-[10px] rounded-[8px] border-0 px-[12px] text-[14px] font-medium cursor-pointer ${
                      active ? 'bg-[#0E4749] text-white' : 'bg-transparent text-[#3F3F46]'
                    }`}
                  >
                    <Icon className="h-[17px] w-[17px] shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-[#ECECEF] p-[12px]">
              <button
                type="button"
                onClick={handleSignOut}
                className="flex h-[38px] w-full items-center justify-center gap-[8px] rounded-[7px] border border-[#E4E4E7] bg-white text-[13px] font-medium text-[#991B1B]"
              >
                <LogOut className="h-[15px] w-[15px]" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div
        className={`flex min-h-screen flex-col transition-[padding] duration-200 ${
          sidebarCollapsed ? 'lg:pl-[72px]' : 'lg:pl-[248px]'
        }`}
      >
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-[64px] items-center justify-between gap-[12px] border-b border-[#E4E4E7] bg-white/95 px-[16px] backdrop-blur-sm sm:px-[24px]">
          <div className="flex min-w-0 items-center gap-[12px]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="flex h-[36px] w-[36px] items-center justify-center rounded-[7px] border border-[#E4E4E7] bg-white text-[#18181B] lg:hidden"
            >
              <Menu className="h-[18px] w-[18px]" />
            </button>
            <div className="flex min-w-0 items-center gap-[10px]">
              <h1 className="m-0 truncate text-[16px] font-semibold text-[#18181B]">
                {activeNavMeta.label}
              </h1>
              <span
                title={`Realtime status: ${realtimeState}`}
                className="hidden h-[7px] w-[7px] shrink-0 rounded-full sm:inline-block"
                style={{
                  backgroundColor:
                    realtimeState === 'connected'
                      ? '#16A34A'
                      : realtimeState === 'connecting'
                        ? '#D97706'
                        : '#DC2626',
                }}
              />
            </div>
          </div>

          <div className="flex items-center gap-[8px] sm:gap-[12px]">
            <select
              value={brandSlug}
              onChange={(e) => setBrandSlug(e.target.value)}
              aria-label="Select brand scope"
              className="h-[36px] max-w-[180px] rounded-[7px] border border-[#D4D4D8] bg-white px-[10px] text-[12px] font-medium text-[#18181B] outline-none focus:border-[#0E4749] sm:max-w-[220px] sm:text-[13px]"
            >
              {BRAND_SELECTOR_OPTIONS.map((b) => (
                <option key={b.slug} value={b.slug}>
                  {b.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              aria-label="Notifications"
              className="relative flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[7px] border border-[#E4E4E7] bg-white text-[#3F3F46] cursor-pointer hover:bg-[#F4F4F5]"
            >
              <Bell className="h-[16px] w-[16px]" />
              {unreadNotifications > 0 && (
                <span className="absolute -right-[4px] -top-[4px] flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#A32834] px-[4px] font-mono text-[10px] font-semibold text-white">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((o) => !o)}
                className="flex h-[36px] items-center gap-[8px] rounded-[7px] border border-[#E4E4E7] bg-white px-[10px] text-[13px] font-medium text-[#18181B] whitespace-nowrap shrink-0 cursor-pointer hover:bg-[#F4F4F5]"
              >
                <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#0E4749] text-[11px] font-semibold text-white">
                  {(admin.full_name || admin.email || 'A').charAt(0).toUpperCase()}
                </span>
                <span className="hidden max-w-[130px] truncate sm:inline">
                  {admin.full_name || admin.email || 'Admin'}
                </span>
              </button>

              {profileMenuOpen && (
                <div
                  className="absolute right-0 mt-[6px] w-[220px] rounded-[9px] border border-[#E4E4E7] bg-white p-[6px] shadow-[0_12px_30px_rgba(0,0,0,0.12)]"
                  onMouseLeave={() => setProfileMenuOpen(false)}
                >
                  <div className="border-b border-[#ECECEF] px-[10px] py-[8px]">
                    <div className="truncate text-[13px] font-semibold text-[#18181B]">
                      {admin.full_name || 'Administrator'}
                    </div>
                    <div className="truncate text-[11px] text-[#71717A]">{admin.email}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('settings');
                      setProfileMenuOpen(false);
                    }}
                    className="mt-[4px] flex h-[34px] w-full items-center gap-[8px] rounded-[6px] border-0 bg-transparent px-[10px] text-[13px] text-[#3F3F46] cursor-pointer hover:bg-[#F4F4F5]"
                  >
                    <Settings className="h-[14px] w-[14px]" />
                    <span>Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="flex h-[34px] w-full items-center gap-[8px] rounded-[6px] border-0 bg-transparent px-[10px] text-[13px] text-[#991B1B] cursor-pointer hover:bg-[#FEF2F2]"
                  >
                    <LogOut className="h-[14px] w-[14px]" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Active View */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-[16px] sm:p-[24px]">
          {activeTab === 'dashboard' && (
            <DashboardView
              brandSlug={brandSlug}
              refreshKey={refreshKey}
              onSelectOrder={handleJumpToOrder}
              onNavigate={(tab) => setActiveTab(tab)}
              onSelectBrand={(slug) => setBrandSlug(slug)}
            />
          )}
          {activeTab === 'orders' && (
            <OrdersView
              brandSlug={brandSlug}
              refreshKey={refreshKey}
              initialSelectedOrderId={selectedOrderId}
              onClearSelectedOrderId={() => setSelectedOrderId(null)}
              onOrderUpdated={() => setRefreshKey((k) => k + 1)}
            />
          )}
          {activeTab === 'products' && (
            <ProductsView
              brandSlug={brandSlug}
              onCatalogChanged={() => setRefreshKey((k) => k + 1)}
            />
          )}
          {activeTab === 'categories' && (
            <CategoriesView
              brandSlug={brandSlug}
              onCatalogChanged={() => setRefreshKey((k) => k + 1)}
            />
          )}
          {activeTab === 'brands' && (
            <BrandsView
              onSelectBrandAndNavigate={(slug, tab) => {
                setBrandSlug(slug);
                setActiveTab(tab);
              }}
              onBrandsChanged={() => setRefreshKey((k) => k + 1)}
            />
          )}
          {activeTab === 'customers' && (
            <CustomersView
              brandSlug={brandSlug}
              refreshKey={refreshKey}
              onSelectOrder={handleJumpToOrder}
            />
          )}
          {activeTab === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              realtimeState={realtimeState}
              toastEnabled={toastEnabled}
              soundEnabled={soundEnabled}
              onToggleToast={setToastEnabled}
              onToggleSound={setSoundEnabled}
              onMarkAllRead={() =>
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
              }
              onOpenNotification={handleOpenNotification}
              onReconnect={() => setReconnectTick((t) => t + 1)}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsView
              admin={admin}
              onProfileUpdated={(updated) => setAdmin(updated)}
              toastEnabled={toastEnabled}
              soundEnabled={soundEnabled}
              onToggleToast={setToastEnabled}
              onToggleSound={setSoundEnabled}
              onGoToBrands={() => setActiveTab('brands')}
            />
          )}
        </main>
      </div>

      {/* Unobtrusive Realtime Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed right-[16px] top-[76px] z-[10600] flex w-[320px] max-w-[calc(100vw-32px)] flex-col gap-[8px]">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="rounded-[9px] border border-[#E4E4E7] bg-white p-[14px] shadow-[0_12px_30px_rgba(0,0,0,0.12)]"
            >
              <div className="flex items-start justify-between gap-[8px]">
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#18181B]">{toast.title}</div>
                  <div className="mt-[2px] text-[12px] text-[#52525B]">{toast.message}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                  aria-label="Dismiss notification"
                  className="border-0 bg-transparent p-0 text-[#71717A] cursor-pointer hover:text-[#18181B]"
                >
                  <X className="h-[14px] w-[14px]" />
                </button>
              </div>
              {toast.orderId && (
                <button
                  type="button"
                  onClick={() => handleOpenNotification(toast)}
                  className="mt-[8px] border-0 bg-transparent p-0 text-[12px] font-semibold text-[#0E4749] cursor-pointer hover:underline"
                >
                  View order →
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AdminLoginScreen({
  initialError,
  onSignedIn,
}: {
  initialError: string | null;
  onSignedIn: () => Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  useEffect(() => {
    setError(initialError);
  }, [initialError]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) {
      setError('Supabase client is not configured.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInErr) {
        setError('Invalid email or password.');
        setSubmitting(false);
        return;
      }
      await onSignedIn();
    } catch {
      setError('Unable to sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F6F7] p-[20px] font-['DM_Sans',-apple-system,BlinkMacSystemFont,'Segoe_UI',sans-serif]">
      <div className="w-full max-w-[420px] rounded-[12px] border border-[#E4E4E7] bg-white p-[32px] shadow-[0_12px_36px_rgba(0,0,0,0.06)]">
        <div className="mb-[24px] text-center">
          <img
            src={ADMIN_BRAND_ACCENTS.all.logo}
            alt="Muffinns"
            className="mx-auto h-[34px] w-auto object-contain"
          />
          <h1 className="m-0 mt-[14px] font-['DM_Serif_Text',Georgia,serif] text-[24px] font-normal text-[#18181B]">
            Admin Sign In
          </h1>
          <p className="m-0 mt-[4px] text-[13px] text-[#64646E]">
            Authorized staff access for Muffinns Sweets & Bakers, Caffee & Grill, and Papa&apos;s Kitchen.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-[14px]">
          <label className="block">
            <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">
              Email address
            </span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@muffinns.com"
              className="h-[40px] w-full rounded-[7px] border border-[#D4D4D8] px-[12px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
            />
          </label>

          <label className="block">
            <span className="mb-[5px] block text-[12px] font-medium text-[#3F3F46]">Password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="h-[40px] w-full rounded-[7px] border border-[#D4D4D8] px-[12px] text-[13px] text-[#18181B] outline-none focus:border-[#0E4749]"
            />
          </label>

          {error && (
            <div className="rounded-[7px] border border-[#FECACA] bg-[#FEF2F2] px-[12px] py-[9px] text-[12px] text-[#991B1B]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-[42px] w-full items-center justify-center gap-[8px] rounded-[8px] border-0 bg-[#0E4749] px-[16px] text-[13px] font-semibold text-white cursor-pointer hover:bg-[#0B393B] disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-[15px] w-[15px] animate-spin" />}
            <span>Sign In</span>
          </button>
        </form>

        <div className="mt-[22px] flex items-center justify-center gap-[14px] border-t border-[#ECECEF] pt-[16px]">
          <img
            src={ADMIN_BRAND_ACCENTS['muffins-sweets-bakers'].logo}
            alt="Muffinns Sweets & Bakers"
            className="h-[22px] w-auto object-contain opacity-80"
          />
          <img
            src={ADMIN_BRAND_ACCENTS['muffins-cafe-grill'].logo}
            alt="Muffinns Caffee & Grill"
            className="h-[22px] w-auto object-contain opacity-80"
          />
          <img
            src={ADMIN_BRAND_ACCENTS['papas-kitchen'].logo}
            alt="Papa's Kitchen"
            className="h-[22px] w-auto object-contain opacity-80"
          />
        </div>
        <p className="m-0 mt-[12px] text-center text-[11px] text-[#71717A]">
          Public signup is disabled. Accounts must be provisioned and promoted by the system owner.
        </p>
      </div>
    </div>
  );
}

export default AdminApp;
