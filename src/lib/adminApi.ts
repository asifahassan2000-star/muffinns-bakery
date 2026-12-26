import { supabase } from './supabase';
import type { Brand, Category, OrderStatus, PaymentStatus, Product } from './types';

export interface AdminProfile {
  id: string;
  email: string | null;
  full_name: string;
  phone: string;
  default_address: string;
  role: 'admin';
  created_at: string;
  updated_at: string;
}

export interface AdminBrand extends Brand {
  category_count: number;
  product_count: number;
  available_product_count: number;
}

export interface AdminCategory extends Category {
  product_count: number;
  brands?: { id: string; slug: string; name: string } | null;
}

export interface AdminOrderItem {
  id: string;
  product_id: string | null;
  product_name_snapshot: string;
  unit_price_snapshot: number;
  currency: string;
  quantity: number;
  line_total: number;
  created_at: string;
}

export interface AdminOrderStatusHistory {
  id: string;
  previous_status: OrderStatus | null;
  new_status: OrderStatus;
  changed_by: string | null;
  note: string | null;
  created_at: string;
}

export interface AdminOrder {
  id: string;
  order_number: string;
  brand_id: string;
  customer_id: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  delivery_address: string;
  delivery_city: string;
  notes: string | null;
  payment_method: string;
  payment_status: PaymentStatus;
  status: OrderStatus;
  currency: string;
  subtotal: number;
  delivery_fee: number;
  total: number;
  created_at: string;
  updated_at: string;
  brands?: { id: string; slug: string; name: string } | null;
  order_items?: AdminOrderItem[];
  order_status_history?: AdminOrderStatusHistory[];
}

export interface AdminActivityRecord {
  id: string;
  order_id: string;
  previous_status: OrderStatus | null;
  new_status: OrderStatus;
  note: string | null;
  created_at: string;
  orders?: {
    id: string;
    order_number: string;
    brand_id: string;
    brands?: { slug: string; name: string } | null;
  } | null;
}

export interface AdminDashboardData {
  range: 'today' | '7d' | '30d' | 'all';
  brandSlug: string;
  orders: {
    total: number;
    pending: number;
    confirmed: number;
    preparing: number;
    out_for_delivery: number;
    delivered: number;
    cancelled: number;
  };
  products: {
    total: number;
    available: number;
    unavailable: number;
  };
  sales: {
    currency: 'PKR';
    grossSales: number;
    collectedSales: number;
    averageOrderValue: number;
  };
  brandSummary: Array<{
    brandId: string;
    slug: string;
    name: string;
    orders: number;
    pending: number;
    salesPkr: number;
    products: number;
  }>;
  recentOrders: AdminOrder[];
  recentActivity: AdminActivityRecord[];
}

export interface AdminCustomer {
  key: string;
  name: string;
  phone: string;
  email: string | null;
  city: string;
  isRegistered: boolean;
  orderCount: number;
  totalSpentPkr: number;
  lastOrderAt: string;
  orders: Array<{
    id: string;
    order_number: string;
    brand_name: string;
    status: OrderStatus;
    payment_status: PaymentStatus;
    total: number;
    currency: string;
    created_at: string;
  }>;
}

export interface AdminNotification {
  id: string;
  type: 'new_order' | 'status_change';
  title: string;
  message: string;
  orderId?: string;
  orderNumber?: string;
  brandSlug?: string;
  createdAt: string;
  read: boolean;
}

export class AdminApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function getAccessToken(): Promise<string> {
  if (!supabase) {
    throw new AdminApiError('Supabase client is not configured.', 503);
  }
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new AdminApiError('Please sign in to continue.', 401);
  }
  return token;
}

async function adminFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init.headers ?? {}),
    },
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new AdminApiError(
      data?.error || 'Request failed. Please try again.',
      res.status
    );
  }
  return data;
}

export async function fetchAdminSession(): Promise<AdminProfile> {
  const res = await adminFetch<{ admin: AdminProfile }>('/api/admin/session');
  return res.admin;
}

export async function updateAdminProfile(payload: {
  full_name?: string;
  phone?: string;
  default_address?: string;
}): Promise<AdminProfile> {
  const res = await adminFetch<{ admin: AdminProfile }>('/api/admin/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.admin;
}

export async function fetchAdminDashboard(
  brandSlug: string,
  range: 'today' | '7d' | '30d' | 'all'
): Promise<AdminDashboardData> {
  const params = new URLSearchParams({ range });
  if (brandSlug && brandSlug !== 'all') params.set('brandSlug', brandSlug);
  return adminFetch<AdminDashboardData>(`/api/admin/dashboard?${params.toString()}`);
}

export async function fetchAdminOrders(filters: {
  brandSlug?: string;
  status?: string;
  limit?: number;
}): Promise<AdminOrder[]> {
  const params = new URLSearchParams();
  if (filters.brandSlug && filters.brandSlug !== 'all') params.set('brandSlug', filters.brandSlug);
  if (filters.status && filters.status !== 'all') params.set('status', filters.status);
  if (filters.limit) params.set('limit', String(filters.limit));
  const res = await adminFetch<{ orders: AdminOrder[] }>(`/api/admin/orders?${params.toString()}`);
  return res.orders ?? [];
}

export async function updateAdminOrderStatus(
  orderId: string,
  payload: { status: OrderStatus; paymentStatus?: PaymentStatus; note?: string }
): Promise<AdminOrder> {
  const res = await adminFetch<{ order: AdminOrder }>(`/api/admin/orders/${orderId}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.order;
}

export async function fetchAdminBrands(): Promise<AdminBrand[]> {
  const res = await adminFetch<{ brands: AdminBrand[] }>('/api/admin/brands');
  return res.brands ?? [];
}

export async function updateAdminBrand(
  brandId: string,
  payload: Partial<Pick<Brand, 'name' | 'tagline' | 'phone' | 'email' | 'address' | 'city' | 'is_active'>>
): Promise<Brand> {
  const res = await adminFetch<{ brand: Brand }>(`/api/admin/brands/${brandId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.brand;
}

export async function fetchAdminCategories(brandSlug?: string): Promise<AdminCategory[]> {
  const params = new URLSearchParams();
  if (brandSlug && brandSlug !== 'all') params.set('brandSlug', brandSlug);
  const res = await adminFetch<{ categories: AdminCategory[] }>(
    `/api/admin/categories?${params.toString()}`
  );
  return res.categories ?? [];
}

export async function createAdminCategory(payload: {
  brandId: string;
  name: string;
  slug?: string;
  description?: string;
  sortOrder?: number;
  isActive?: boolean;
}): Promise<Category> {
  const res = await adminFetch<{ category: Category }>('/api/admin/categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.category;
}

export async function updateAdminCategory(
  categoryId: string,
  payload: {
    name?: string;
    description?: string;
    sortOrder?: number;
    isActive?: boolean;
  }
): Promise<Category> {
  const res = await adminFetch<{ category: Category }>(`/api/admin/categories/${categoryId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.category;
}

export async function deleteAdminCategory(categoryId: string): Promise<void> {
  await adminFetch<void>(`/api/admin/categories/${categoryId}`, { method: 'DELETE' });
}

export async function fetchAdminProducts(brandSlug?: string): Promise<Product[]> {
  const params = new URLSearchParams();
  if (brandSlug && brandSlug !== 'all') params.set('brandSlug', brandSlug);
  const res = await adminFetch<{ products: Product[] }>(`/api/admin/products?${params.toString()}`);
  return (res.products ?? []).map((p) => ({ ...p, price: Number(p.price) }));
}

export async function createAdminProduct(payload: {
  brandId: string;
  categoryId: string;
  slug: string;
  name: string;
  description?: string;
  price: number;
  currency: 'PKR';
  imageUrl?: string | null;
  badge?: string | null;
  caloriesInfo?: string | null;
  isAvailable: boolean;
  sortOrder?: number;
}): Promise<Product> {
  const res = await adminFetch<{ product: Product }>('/api/admin/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.product;
}

export async function updateAdminProduct(
  productId: string,
  payload: {
    name?: string;
    description?: string;
    price?: number;
    currency?: 'PKR';
    categoryId?: string;
    imageUrl?: string | null;
    badge?: string | null;
    caloriesInfo?: string | null;
    isAvailable?: boolean;
    sortOrder?: number;
  }
): Promise<Product> {
  const res = await adminFetch<{ product: Product }>(`/api/admin/products/${productId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.product;
}

export async function deleteAdminProduct(productId: string): Promise<void> {
  await adminFetch<void>(`/api/admin/products/${productId}`, { method: 'DELETE' });
}

export async function fetchAdminCustomers(brandSlug?: string): Promise<AdminCustomer[]> {
  const params = new URLSearchParams();
  if (brandSlug && brandSlug !== 'all') params.set('brandSlug', brandSlug);
  const res = await adminFetch<{ customers: AdminCustomer[] }>(
    `/api/admin/customers?${params.toString()}`
  );
  return res.customers ?? [];
}
