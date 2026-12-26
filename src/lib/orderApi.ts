import { LIVE_CHECKOUT_ENABLED } from './config';
import type {
  CreateOrderRequest,
  CreateOrderResponse,
  OrderLookupRequest,
  OrderTrackingResponse,
} from './types';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[0-9+\-\s()]{7,24}$/;
const ORDER_NUMBER_REGEX = /^MFN-\d{8}-[A-F0-9]{6}$/;

export interface CheckoutFormValues {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  deliveryAddress: string;
  deliveryCity: string;
  notes: string;
}

export interface ValidationErrors<T extends string> {
  hasErrors: boolean;
  fields: Partial<Record<T, string>>;
}

export function validateCheckoutForm(
  values: CheckoutFormValues
): ValidationErrors<keyof CheckoutFormValues> {
  const fields: Partial<Record<keyof CheckoutFormValues, string>> = {};
  const name = values.customerName.trim();
  const phone = values.customerPhone.trim();
  const email = values.customerEmail.trim();
  const address = values.deliveryAddress.trim();
  const city = values.deliveryCity.trim();
  const notes = values.notes.trim();

  if (name.length < 2) {
    fields.customerName = 'Please enter your full name.';
  } else if (name.length > 120) {
    fields.customerName = 'Name must be 120 characters or fewer.';
  }

  if (!PHONE_REGEX.test(phone)) {
    fields.customerPhone = 'Please enter a valid phone number (at least 7 digits).';
  }

  if (email && (!EMAIL_REGEX.test(email) || email.length > 254)) {
    fields.customerEmail = 'Please enter a valid email address or leave it blank.';
  }

  if (address.length < 5) {
    fields.deliveryAddress = 'Please enter your complete delivery address.';
  } else if (address.length > 400) {
    fields.deliveryAddress = 'Address must be 400 characters or fewer.';
  }

  if (city.length < 2) {
    fields.deliveryCity = 'Please enter your city.';
  } else if (city.length > 80) {
    fields.deliveryCity = 'City must be 80 characters or fewer.';
  }

  if (notes.length > 500) {
    fields.notes = 'Delivery notes must be 500 characters or fewer.';
  }

  return {
    hasErrors: Object.keys(fields).length > 0,
    fields,
  };
}

export function validateTrackingForm(
  orderNumber: string,
  trackingToken: string
): ValidationErrors<'orderNumber' | 'trackingToken'> {
  const fields: Partial<Record<'orderNumber' | 'trackingToken', string>> = {};
  const cleanOrder = orderNumber.trim().toUpperCase();
  const cleanToken = trackingToken.trim();

  if (!ORDER_NUMBER_REGEX.test(cleanOrder)) {
    fields.orderNumber = 'Enter a valid order number (e.g., MFN-20261226-A1B2C3).';
  }
  if (cleanToken.length < 20 || cleanToken.length > 128) {
    fields.trackingToken = 'Enter the tracking token provided at checkout.';
  }

  return {
    hasErrors: Object.keys(fields).length > 0,
    fields,
  };
}

export async function submitCodOrder(
  payload: CreateOrderRequest,
  signal?: AbortSignal
): Promise<CreateOrderResponse> {
  if (!LIVE_CHECKOUT_ENABLED) {
    throw new Error(
      'Online ordering is temporarily paused while final menu items and PKR prices are being confirmed.'
    );
  }

  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  const data = (await res.json().catch(() => ({}))) as Partial<CreateOrderResponse> & {
    error?: string;
  };

  if (!res.ok || !data.orderNumber || !data.trackingToken) {
    throw new Error(data.error || 'Could not place your order. Please try again.');
  }

  return data as CreateOrderResponse;
}

/**
 * Looks up guest order status strictly via POST body so tracking tokens never
 * appear in URLs, query strings, browser history, or server access logs.
 */
export async function lookupGuestOrder(
  request: OrderLookupRequest,
  signal?: AbortSignal
): Promise<OrderTrackingResponse> {
  const res = await fetch('/api/orders/lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      orderNumber: request.orderNumber.trim().toUpperCase(),
      trackingToken: request.trackingToken.trim(),
    }),
    signal,
  });

  const data = (await res.json().catch(() => ({}))) as Partial<OrderTrackingResponse> & {
    error?: string;
  };

  if (!res.ok || !data.orderNumber || !data.status) {
    throw new Error(
      data.error || 'Order not found. Check your order number and tracking token.'
    );
  }

  return data as OrderTrackingResponse;
}
