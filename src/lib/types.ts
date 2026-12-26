export type BrandSlug =
  | 'muffins-sweets-bakers'
  | 'muffins-cafe-grill'
  | 'papas-kitchen';

export type CurrencyCode = 'PKR' | 'USD';

export type UserRole = 'customer' | 'admin';

export type PaymentMethod = 'cod';

export type PaymentStatus = 'unpaid' | 'paid' | 'refunded';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface Brand {
  id: string;
  slug: BrandSlug;
  name: string;
  tagline: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  logo_url: string | null;
  default_currency: CurrencyCode;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  brand_id: string;
  slug: string;
  name: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  brand_id: string;
  category_id: string;
  slug: string;
  name: string;
  description: string | null;
  price: number;
  currency: CurrencyCode;
  image_url: string | null;
  badge: string | null;
  calories_info: string | null;
  is_available: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  full_name: string | null;
  phone: string | null;
  default_address: string | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface Order {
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
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  status: OrderStatus;
  currency: CurrencyCode;
  subtotal: number;
  delivery_fee: number;
  total: number;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name_snapshot: string;
  unit_price_snapshot: number;
  currency: CurrencyCode;
  quantity: number;
  line_total: number;
  created_at: string;
}

export interface OrderStatusHistory {
  id: string;
  order_id: string;
  previous_status: OrderStatus | null;
  new_status: OrderStatus;
  changed_by: string | null;
  note: string | null;
  created_at: string;
}

export interface OrderWithDetails extends Order {
  brand?: Pick<Brand, 'id' | 'slug' | 'name'>;
  items: OrderItem[];
  status_history: OrderStatusHistory[];
}

/**
 * Single-brand cart state: all items in a cart must share the same brandId
 * and currency so each checkout creates one cleanly scoped brand order.
 */
export interface CartItem {
  productId: string;
  brandId: string;
  brandSlug: BrandSlug;
  brandName: string;
  name: string;
  unitPrice: number;
  currency: CurrencyCode;
  quantity: number;
  imageUrl: string | null;
}

export interface CartState {
  brandId: string | null;
  brandSlug: BrandSlug | null;
  brandName: string | null;
  currency: CurrencyCode | null;
  items: CartItem[];
}

/**
 * Payload accepted by POST /api/orders.
 * Notice prices, totals, status, and payment_status are intentionally omitted:
 * the server always derives authoritative values from the database.
 */
export interface CreateOrderRequest {
  brandId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  deliveryAddress: string;
  deliveryCity: string;
  notes?: string;
  items: Array<{
    productId: string;
    quantity: number;
  }>;
}

export interface CreateOrderResponse {
  orderNumber: string;
  /** Unpredictable token returned ONCE at order creation for guest status tracking. */
  trackingToken: string;
  brandName: string;
  currency: CurrencyCode;
  subtotal: number;
  deliveryFee: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  items: Array<{
    productId: string;
    name: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }>;
  createdAt: string;
}

export interface OrderLookupRequest {
  orderNumber: string;
  trackingToken: string;
}

export interface OrderTrackingResponse {
  orderNumber: string;
  brandName: string;
  deliveryCity: string;
  currency: CurrencyCode;
  subtotal: number;
  deliveryFee: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  items: Array<{
    name: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }>;
  statusHistory: Array<{
    previousStatus: OrderStatus | null;
    newStatus: OrderStatus;
    note: string | null;
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export function formatMoney(amount: number, currency: CurrencyCode = 'PKR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (currency === 'PKR') {
    const hasFraction = Math.abs(safe - Math.round(safe)) > 0.0001;
    const formatted = hasFraction
      ? safe.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : Math.round(safe).toLocaleString('en-PK');
    return `PKR ${formatted}`;
  }
  return `PKR ${safe.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
