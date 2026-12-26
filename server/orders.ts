import type { Express, Request, Response } from "express";
import { getOptionalVerifiedUser, requireAdmin, type AuthenticatedRequest } from "./auth.ts";
import {
  constantTimeHashEqual,
  createRateLimiter,
  generateTrackingToken,
  getClientIp,
  hashTrackingToken,
  isSafeImageUrl,
  isValidEmail,
  isValidOrderNumber,
  isValidPhone,
  isValidSlug,
  isValidUuid,
  roundMoney,
  sanitizeText,
} from "./security.ts";
import {
  getServerJwksUrl,
  getServerSupabaseConfigStatus,
  getSupabaseAdmin,
} from "./supabaseAdmin.ts";

const ALLOWED_ORDER_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "out_for_delivery",
  "delivered",
  "cancelled",
] as const;

const ALLOWED_PAYMENT_STATUSES = ["unpaid", "paid", "refunded"] as const;
const ALLOWED_CURRENCIES = ["PKR", "USD"] as const;

type OrderStatus = (typeof ALLOWED_ORDER_STATUSES)[number];
type PaymentStatus = (typeof ALLOWED_PAYMENT_STATUSES)[number];
type CurrencyCode = (typeof ALLOWED_CURRENCIES)[number];

const ALLOWED_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["pending", "confirmed", "preparing", "cancelled"],
  confirmed: ["confirmed", "preparing", "out_for_delivery", "cancelled"],
  preparing: ["preparing", "out_for_delivery", "delivered", "cancelled"],
  out_for_delivery: ["out_for_delivery", "delivered", "cancelled"],
  delivered: ["delivered"],
  cancelled: ["cancelled"],
};

const MAX_DISTINCT_ITEMS = 30;
const MAX_QUANTITY_PER_ITEM = 99;
const SERVER_DELIVERY_FEE_PKR = 0;
const SERVER_DELIVERY_FEE_USD = 0;

// Rate limits
const createOrderIpLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, maxRequests: 15 });
const lookupIpLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, maxRequests: 12 });
const lookupOrderLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, maxRequests: 8 });
const adminWriteLimiter = createRateLimiter({ windowMs: 60 * 1000, maxRequests: 60 });
const healthLimiter = createRateLimiter({ windowMs: 60 * 1000, maxRequests: 20 });

function sendRateLimited(res: Response, retryAfterSec: number) {
  res.setHeader("Retry-After", String(retryAfterSec));
  res.status(429).json({
    error: "Too many requests. Please wait a moment and try again.",
  });
}

function requireConfiguredDb(res: Response) {
  const db = getSupabaseAdmin();
  if (!db) {
    res.status(503).json({
      error: "Order system is not yet connected to the server database credentials.",
    });
    return null;
  }
  return db;
}

export function registerOrderAndAdminRoutes(app: Express): void {
  // --------------------------------------------------------------------------
  // 0. Read-Only Supabase Connectivity Health Check (zero secrets / zero PII)
  // --------------------------------------------------------------------------
  app.get("/api/health/supabase", async (req: Request, res: Response) => {
    const ipLimit = healthLimiter(`health:${getClientIp(req)}`);
    if (!ipLimit.allowed) {
      sendRateLimited(res, ipLimit.retryAfterSec);
      return;
    }

    const config = getServerSupabaseConfigStatus();
    const db = getSupabaseAdmin();
    const jwksUrl = getServerJwksUrl();

    if (!db) {
      res.status(503).json({
        ok: false,
        config,
        clientInitialized: false,
        database: {
          reachable: false,
          brandsCount: null,
          categoriesCount: null,
          productsCount: null,
          activeBrandSlugs: [],
          error: "Supabase server credentials are missing or invalid.",
        },
        jwks: {
          reachable: false,
          keyCount: null,
        },
      });
      return;
    }

    const [brandsRes, categoriesRes, productsRes, jwksRes] = await Promise.all([
      db
        .from("brands")
        .select("slug, is_active", { count: "exact" })
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      db.from("categories").select("id", { count: "exact", head: true }),
      db.from("products").select("id", { count: "exact", head: true }),
      jwksUrl
        ? fetch(jwksUrl, {
            method: "GET",
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(5000),
          })
            .then(async (r) => {
              if (!r.ok) return { reachable: false, keyCount: null };
              const payload = (await r.json()) as { keys?: unknown[] };
              return {
                reachable: Array.isArray(payload?.keys),
                keyCount: Array.isArray(payload?.keys) ? payload.keys.length : null,
              };
            })
            .catch(() => ({ reachable: false, keyCount: null }))
        : Promise.resolve({ reachable: false, keyCount: null }),
    ]);

    const dbReachable = !brandsRes.error && !categoriesRes.error && !productsRes.error;
    const activeBrandSlugs = !brandsRes.error
      ? (brandsRes.data ?? [])
          .map((row) => (typeof row.slug === "string" ? row.slug : ""))
          .filter(Boolean)
      : [];
    const ok = dbReachable && jwksRes.reachable;

    res.status(ok ? 200 : 503).json({
      ok,
      config,
      clientInitialized: true,
      database: {
        reachable: dbReachable,
        brandsCount: !brandsRes.error ? (brandsRes.count ?? activeBrandSlugs.length) : null,
        categoriesCount: !categoriesRes.error ? (categoriesRes.count ?? null) : null,
        productsCount: !productsRes.error ? (productsRes.count ?? null) : null,
        activeBrandSlugs,
        ...(dbReachable ? {} : { error: "Unable to read catalog tables from Supabase." }),
      },
      jwks: jwksRes,
    });
  });

  // --------------------------------------------------------------------------
  // 1. Public/Guest + Optional-Auth Single-Brand Cash on Delivery Order API
  // --------------------------------------------------------------------------
  app.post("/api/orders", async (req: Request, res: Response) => {
    const ipLimit = createOrderIpLimiter(`order:${getClientIp(req)}`);
    if (!ipLimit.allowed) {
      sendRateLimited(res, ipLimit.retryAfterSec);
      return;
    }

    const db = requireConfiguredDb(res);
    if (!db) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const brandId = typeof body.brandId === "string" ? body.brandId.trim() : "";
    const customerName = sanitizeText(body.customerName, 120);
    const customerPhone = sanitizeText(body.customerPhone, 24);
    const rawEmail = sanitizeText(body.customerEmail, 254);
    const deliveryAddress = sanitizeText(body.deliveryAddress, 400);
    const deliveryCity = sanitizeText(body.deliveryCity, 80);
    const notes = sanitizeText(body.notes, 500);
    const rawItems = body.items;

    if (!isValidUuid(brandId)) {
      res.status(400).json({ error: "Please select a valid brand." });
      return;
    }
    if (customerName.length < 2) {
      res.status(400).json({ error: "Please enter your full name." });
      return;
    }
    if (!isValidPhone(customerPhone)) {
      res.status(400).json({ error: "Please enter a valid phone number." });
      return;
    }
    if (rawEmail && !isValidEmail(rawEmail)) {
      res.status(400).json({ error: "Please enter a valid email address." });
      return;
    }
    if (deliveryAddress.length < 5) {
      res.status(400).json({ error: "Please enter a complete delivery address." });
      return;
    }
    if (deliveryCity.length < 2) {
      res.status(400).json({ error: "Please enter your city." });
      return;
    }
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      res.status(400).json({ error: "Your cart is empty." });
      return;
    }
    if (rawItems.length > MAX_DISTINCT_ITEMS) {
      res.status(400).json({ error: `A single order can include up to ${MAX_DISTINCT_ITEMS} items.` });
      return;
    }

    // Aggregate quantities by productId and reject invalid shapes/quantities
    const qtyByProductId = new Map<string, number>();
    for (const entry of rawItems) {
      if (!entry || typeof entry !== "object") {
        res.status(400).json({ error: "Invalid cart item format." });
        return;
      }
      const itemObj = entry as Record<string, unknown>;
      const productId = typeof itemObj.productId === "string" ? itemObj.productId.trim() : "";
      const qty = itemObj.quantity;

      if (!isValidUuid(productId)) {
        res.status(400).json({ error: "Invalid product identifier in cart." });
        return;
      }
      if (typeof qty !== "number" || !Number.isInteger(qty) || qty < 1 || qty > MAX_QUANTITY_PER_ITEM) {
        res.status(400).json({
          error: `Item quantity must be a whole number between 1 and ${MAX_QUANTITY_PER_ITEM}.`,
        });
        return;
      }

      const nextQty = (qtyByProductId.get(productId) ?? 0) + qty;
      if (nextQty > MAX_QUANTITY_PER_ITEM) {
        res.status(400).json({
          error: `Maximum quantity per item is ${MAX_QUANTITY_PER_ITEM}.`,
        });
        return;
      }
      qtyByProductId.set(productId, nextQty);
    }

    // Optional signed-in customer linkage (never trusts client-supplied customerId)
    const verifiedUser = await getOptionalVerifiedUser(req);

    // Unpredictable token returned ONCE to customer; only SHA-256 hash stored in DB
    const { token: trackingToken, hash: trackingTokenHash } = generateTrackingToken();

    // 1. Atomic single-transaction order creation inside PostgreSQL
    //    (service_role-only RPC re-validates brand, active categories, product
    //    availability, single-brand rule, currency consistency, prices & totals).
    const rpcItems = Array.from(qtyByProductId.entries()).map(([product_id, quantity]) => ({
      product_id,
      quantity,
    }));

    const { data: orderPayload, error: rpcErr } = await db.rpc("create_cod_order", {
      p_brand_id: brandId,
      p_customer_id: verifiedUser?.id ?? null,
      p_customer_name: customerName,
      p_customer_phone: customerPhone,
      p_customer_email: rawEmail || null,
      p_delivery_address: deliveryAddress,
      p_delivery_city: deliveryCity,
      p_notes: notes || null,
      p_tracking_token_hash: trackingTokenHash,
      p_delivery_fee_pkr: SERVER_DELIVERY_FEE_PKR,
      p_delivery_fee_usd: SERVER_DELIVERY_FEE_USD,
      p_items: rpcItems,
    });

    if (rpcErr || !orderPayload) {
      const msg = rpcErr?.message ?? "";
      if (msg.startsWith("SOLD_OUT:")) {
        res.status(409).json({ error: msg.replace("SOLD_OUT:", "").trim() });
        return;
      }
      if (
        msg.startsWith("CART_EMPTY:") ||
        msg.startsWith("TOO_MANY_ITEMS:") ||
        msg.startsWith("BRAND_UNAVAILABLE:") ||
        msg.startsWith("INVALID_QUANTITY:") ||
        msg.startsWith("PRODUCT_NOT_FOUND:") ||
        msg.startsWith("CROSS_BRAND_ITEM:") ||
        msg.startsWith("CATEGORY_INACTIVE:") ||
        msg.startsWith("MIXED_CURRENCY:")
      ) {
        res.status(400).json({ error: msg.split(":").slice(1).join(":").trim() });
        return;
      }
      res.status(500).json({ error: "Could not place your order. Please try again." });
      return;
    }

    const created = orderPayload as {
      orderNumber: string;
      brandName: string;
      currency: CurrencyCode;
      subtotal: number;
      deliveryFee: number;
      total: number;
      paymentMethod: string;
      paymentStatus: string;
      status: string;
      items: Array<{
        productId: string;
        name: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
      }>;
      createdAt: string;
    };

    res.status(201).json({
      orderNumber: created.orderNumber,
      trackingToken,
      brandName: created.brandName,
      currency: created.currency,
      subtotal: Number(created.subtotal),
      deliveryFee: Number(created.deliveryFee),
      total: Number(created.total),
      paymentMethod: created.paymentMethod,
      paymentStatus: created.paymentStatus,
      status: created.status,
      items: (created.items ?? []).map((item) => ({
        productId: item.productId,
        name: item.name,
        unitPrice: Number(item.unitPrice),
        quantity: item.quantity,
        lineTotal: Number(item.lineTotal),
      })),
      createdAt: created.createdAt,
    });
  });

  // --------------------------------------------------------------------------
  // 2. Rate-Limited Guest Order Tracking (requires orderNumber + trackingToken)
  // --------------------------------------------------------------------------
  app.post("/api/orders/lookup", async (req: Request, res: Response) => {
    const ipLimit = lookupIpLimiter(`lookup-ip:${getClientIp(req)}`);
    if (!ipLimit.allowed) {
      sendRateLimited(res, ipLimit.retryAfterSec);
      return;
    }

    const db = requireConfiguredDb(res);
    if (!db) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const orderNumber = typeof body.orderNumber === "string" ? body.orderNumber.trim().toUpperCase() : "";
    const trackingToken = typeof body.trackingToken === "string" ? body.trackingToken.trim() : "";

    if (!isValidOrderNumber(orderNumber) || trackingToken.length < 20 || trackingToken.length > 128) {
      res.status(400).json({ error: "Please enter a valid order number and tracking token." });
      return;
    }

    const orderLimit = lookupOrderLimiter(`lookup-order:${orderNumber}`);
    if (!orderLimit.allowed) {
      sendRateLimited(res, orderLimit.retryAfterSec);
      return;
    }

    const suppliedHash = hashTrackingToken(trackingToken);

    const { data: order, error: orderErr } = await db
      .from("orders")
      .select(
        `
        id,
        order_number,
        tracking_token_hash,
        brand_id,
        delivery_city,
        currency,
        subtotal,
        delivery_fee,
        total,
        payment_method,
        payment_status,
        status,
        created_at,
        updated_at,
        brands ( name )
        `
      )
      .eq("order_number", orderNumber)
      .maybeSingle();

    if (orderErr) {
      res.status(500).json({ error: "Unable to look up order right now." });
      return;
    }

    if (
      !order ||
      !order.tracking_token_hash ||
      !constantTimeHashEqual(order.tracking_token_hash, suppliedHash)
    ) {
      // Generic 404 prevents order number enumeration
      res.status(404).json({ error: "Order not found. Check your order number and tracking token." });
      return;
    }

    const [{ data: items }, { data: history }] = await Promise.all([
      db
        .from("order_items")
        .select("product_name_snapshot, unit_price_snapshot, quantity, line_total")
        .eq("order_id", order.id)
        .order("created_at", { ascending: true }),
      db
        .from("order_status_history")
        .select("previous_status, new_status, note, created_at")
        .eq("order_id", order.id)
        .order("created_at", { ascending: false }),
    ]);

    const brandRecord = order.brands as { name?: string } | { name?: string }[] | null;
    const brandName = Array.isArray(brandRecord)
      ? brandRecord[0]?.name ?? "Muffinns"
      : brandRecord?.name ?? "Muffinns";

    // Omits private customer_phone, customer_email, and full delivery_address
    res.json({
      orderNumber: order.order_number,
      brandName,
      deliveryCity: order.delivery_city,
      currency: order.currency,
      subtotal: Number(order.subtotal),
      deliveryFee: Number(order.delivery_fee),
      total: Number(order.total),
      paymentMethod: order.payment_method,
      paymentStatus: order.payment_status,
      status: order.status,
      items: (items ?? []).map((item) => ({
        name: item.product_name_snapshot,
        unitPrice: Number(item.unit_price_snapshot),
        quantity: item.quantity,
        lineTotal: Number(item.line_total),
      })),
      statusHistory: (history ?? []).map((h) => ({
        previousStatus: h.previous_status,
        newStatus: h.new_status,
        note: h.note,
        createdAt: h.created_at,
      })),
      createdAt: order.created_at,
      updatedAt: order.updated_at,
    });
  });

  // --------------------------------------------------------------------------
  // 3. Admin Orders API (JWKS-verified JWT + profiles.role === 'admin')
  // --------------------------------------------------------------------------
  app.get("/api/admin/orders", requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const db = requireConfiguredDb(res);
    if (!db) return;

    const brandSlug = typeof req.query.brandSlug === "string" ? req.query.brandSlug.trim() : "";
    const statusFilter = typeof req.query.status === "string" ? req.query.status.trim() : "";
    const rawLimit = Number(req.query.limit ?? 100);
    const limit = Number.isInteger(rawLimit) ? Math.min(Math.max(rawLimit, 1), 250) : 100;

    let query = db
      .from("orders")
      .select(
        `
        id,
        order_number,
        brand_id,
        customer_id,
        customer_name,
        customer_phone,
        customer_email,
        delivery_address,
        delivery_city,
        notes,
        payment_method,
        payment_status,
        status,
        currency,
        subtotal,
        delivery_fee,
        total,
        created_at,
        updated_at,
        brands ( id, slug, name ),
        order_items ( id, product_id, product_name_snapshot, unit_price_snapshot, currency, quantity, line_total, created_at ),
        order_status_history ( id, previous_status, new_status, changed_by, note, created_at )
        `
      )
      .order("created_at", { ascending: false })
      .limit(limit);

    if (brandSlug && isValidSlug(brandSlug)) {
      const { data: brand } = await db
        .from("brands")
        .select("id")
        .eq("slug", brandSlug)
        .maybeSingle();
      if (!brand) {
        res.json({ orders: [] });
        return;
      }
      query = query.eq("brand_id", brand.id);
    }

    if (statusFilter && ALLOWED_ORDER_STATUSES.includes(statusFilter as OrderStatus)) {
      query = query.eq("status", statusFilter);
    }

    const { data, error } = await query;
    if (error) {
      res.status(500).json({ error: "Unable to load orders right now." });
      return;
    }

    res.json({ orders: data ?? [] });
  });

  app.patch(
    "/api/admin/orders/:id/status",
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const limit = adminWriteLimiter(`admin:${req.authUser?.id ?? "unknown"}`);
      if (!limit.allowed) {
        sendRateLimited(res, limit.retryAfterSec);
        return;
      }

      const db = requireConfiguredDb(res);
      if (!db) return;

      const orderId = req.params.id;
      if (!isValidUuid(orderId)) {
        res.status(400).json({ error: "Invalid order ID." });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const nextStatus = typeof body.status === "string" ? body.status.trim() : "";
      const nextPaymentStatus =
        typeof body.paymentStatus === "string" ? body.paymentStatus.trim() : undefined;
      const note = sanitizeText(body.note, 300);

      if (!ALLOWED_ORDER_STATUSES.includes(nextStatus as OrderStatus)) {
        res.status(400).json({ error: "Invalid order status." });
        return;
      }
      if (
        nextPaymentStatus !== undefined &&
        !ALLOWED_PAYMENT_STATUSES.includes(nextPaymentStatus as PaymentStatus)
      ) {
        res.status(400).json({ error: "Invalid payment status." });
        return;
      }

      const { data: existing, error: fetchErr } = await db
        .from("orders")
        .select("id, status, payment_status")
        .eq("id", orderId)
        .maybeSingle();

      if (fetchErr) {
        res.status(500).json({ error: "Unable to load order." });
        return;
      }
      if (!existing) {
        res.status(404).json({ error: "Order not found." });
        return;
      }

      const currentStatus = existing.status as OrderStatus;
      const allowedNext = ALLOWED_STATUS_TRANSITIONS[currentStatus] ?? [];
      if (!allowedNext.includes(nextStatus as OrderStatus)) {
        res.status(409).json({
          error: `Cannot transition order status from "${currentStatus}" to "${nextStatus}".`,
        });
        return;
      }

      const updateFields: Record<string, unknown> = { status: nextStatus };
      if (nextPaymentStatus !== undefined) {
        updateFields.payment_status = nextPaymentStatus;
      }

      // Explicitly never allows modifying subtotal, delivery_fee, total, or prices
      const { data: updated, error: updateErr } = await db
        .from("orders")
        .update(updateFields)
        .eq("id", orderId)
        .select(
          "id, order_number, status, payment_status, currency, subtotal, delivery_fee, total, updated_at"
        )
        .single();

      if (updateErr || !updated) {
        res.status(500).json({ error: "Unable to update order status." });
        return;
      }

      if (currentStatus !== nextStatus || note || nextPaymentStatus !== undefined) {
        const auditNote =
          note ||
          (nextPaymentStatus && nextPaymentStatus !== existing.payment_status
            ? `Status set to ${nextStatus}; payment marked ${nextPaymentStatus}.`
            : `Status updated from ${currentStatus} to ${nextStatus}.`);

        await db.from("order_status_history").insert({
          order_id: orderId,
          previous_status: currentStatus,
          new_status: nextStatus,
          changed_by: req.authUser?.id ?? null,
          note: auditNote,
        });
      }

      res.json({ order: updated });
    }
  );

  // --------------------------------------------------------------------------
  // 4. Admin Products API (CRUD with strict validation & URL safety checks)
  // --------------------------------------------------------------------------
  app.get("/api/admin/products", requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const db = requireConfiguredDb(res);
    if (!db) return;

    const brandSlug = typeof req.query.brandSlug === "string" ? req.query.brandSlug.trim() : "";

    let query = db
      .from("products")
      .select(
        "id, brand_id, category_id, slug, name, description, price, currency, image_url, badge, calories_info, is_available, sort_order, created_at, updated_at"
      )
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });

    if (brandSlug && isValidSlug(brandSlug)) {
      const { data: brand } = await db
        .from("brands")
        .select("id")
        .eq("slug", brandSlug)
        .maybeSingle();
      if (!brand) {
        res.json({ products: [] });
        return;
      }
      query = query.eq("brand_id", brand.id);
    }

    const { data, error } = await query;
    if (error) {
      res.status(500).json({ error: "Unable to load products." });
      return;
    }

    res.json({ products: data ?? [] });
  });

  app.post("/api/admin/products", requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const limit = adminWriteLimiter(`admin:${req.authUser?.id ?? "unknown"}`);
    if (!limit.allowed) {
      sendRateLimited(res, limit.retryAfterSec);
      return;
    }

    const db = requireConfiguredDb(res);
    if (!db) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const brandId = typeof body.brandId === "string" ? body.brandId.trim() : "";
    const categoryId = typeof body.categoryId === "string" ? body.categoryId.trim() : "";
    const slug = sanitizeText(body.slug, 120).toLowerCase();
    const name = sanitizeText(body.name, 160);
    const description = sanitizeText(body.description, 1000) || null;
    const price = typeof body.price === "number" ? roundMoney(body.price) : NaN;
    const currency = typeof body.currency === "string" ? body.currency.trim().toUpperCase() : "PKR";
    const imageUrl = sanitizeText(body.imageUrl, 1000) || null;
    const badge = sanitizeText(body.badge, 40) || null;
    const caloriesInfo = sanitizeText(body.caloriesInfo, 80) || null;
    const isAvailable = typeof body.isAvailable === "boolean" ? body.isAvailable : true;
    const sortOrder =
      typeof body.sortOrder === "number" && Number.isInteger(body.sortOrder) ? body.sortOrder : 0;

    if (!isValidUuid(brandId) || !isValidUuid(categoryId)) {
      res.status(400).json({ error: "Valid brandId and categoryId are required." });
      return;
    }
    if (!isValidSlug(slug)) {
      res.status(400).json({ error: "Slug may contain only lowercase letters, numbers, and hyphens." });
      return;
    }
    if (name.length < 2) {
      res.status(400).json({ error: "Product name is required." });
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      res.status(400).json({ error: "Product price must be a non-negative number." });
      return;
    }
    if (currency !== "PKR") {
      res.status(400).json({ error: "All products must use PKR currency." });
      return;
    }
    if (!isSafeImageUrl(imageUrl)) {
      res.status(400).json({ error: "Image URL must be a safe http/https URL or local asset path." });
      return;
    }

    const { data, error } = await db
      .from("products")
      .insert({
        brand_id: brandId,
        category_id: categoryId,
        slug,
        name,
        description,
        price,
        currency,
        image_url: imageUrl,
        badge,
        calories_info: caloriesInfo,
        is_available: isAvailable,
        sort_order: sortOrder,
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        res.status(409).json({ error: "A product with this slug already exists for that brand." });
        return;
      }
      if (error.code === "23503") {
        res.status(400).json({ error: "Category does not belong to the selected brand." });
        return;
      }
      res.status(500).json({ error: "Unable to create product." });
      return;
    }

    res.status(201).json({ product: data });
  });

  app.patch(
    "/api/admin/products/:id",
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const limit = adminWriteLimiter(`admin:${req.authUser?.id ?? "unknown"}`);
      if (!limit.allowed) {
        sendRateLimited(res, limit.retryAfterSec);
        return;
      }

      const db = requireConfiguredDb(res);
      if (!db) return;

      const productId = req.params.id;
      if (!isValidUuid(productId)) {
        res.status(400).json({ error: "Invalid product ID." });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const updates: Record<string, unknown> = {};

      if (body.name !== undefined) {
        const name = sanitizeText(body.name, 160);
        if (name.length < 2) {
          res.status(400).json({ error: "Product name must be at least 2 characters." });
          return;
        }
        updates.name = name;
      }
      if (body.description !== undefined) {
        updates.description = sanitizeText(body.description, 1000) || null;
      }
      if (body.price !== undefined) {
        const price = typeof body.price === "number" ? roundMoney(body.price) : NaN;
        if (!Number.isFinite(price) || price < 0) {
          res.status(400).json({ error: "Product price must be a non-negative number." });
          return;
        }
        updates.price = price;
      }
      if (body.currency !== undefined) {
        const currency = typeof body.currency === "string" ? body.currency.trim().toUpperCase() : "";
        if (currency !== "PKR") {
          res.status(400).json({ error: "All products must use PKR currency." });
          return;
        }
        updates.currency = currency;
      }
      if (body.categoryId !== undefined) {
        if (!isValidUuid(body.categoryId)) {
          res.status(400).json({ error: "Invalid category ID." });
          return;
        }
        updates.category_id = body.categoryId.trim();
      }
      if (body.imageUrl !== undefined) {
        const imageUrl = sanitizeText(body.imageUrl, 1000) || null;
        if (!isSafeImageUrl(imageUrl)) {
          res.status(400).json({ error: "Image URL must be a safe http/https URL or local asset path." });
          return;
        }
        updates.image_url = imageUrl;
      }
      if (body.badge !== undefined) {
        updates.badge = sanitizeText(body.badge, 40) || null;
      }
      if (body.caloriesInfo !== undefined) {
        updates.calories_info = sanitizeText(body.caloriesInfo, 80) || null;
      }
      if (body.isAvailable !== undefined) {
        if (typeof body.isAvailable !== "boolean") {
          res.status(400).json({ error: "isAvailable must be a boolean." });
          return;
        }
        updates.is_available = body.isAvailable;
      }
      if (body.sortOrder !== undefined) {
        if (typeof body.sortOrder !== "number" || !Number.isInteger(body.sortOrder)) {
          res.status(400).json({ error: "sortOrder must be an integer." });
          return;
        }
        updates.sort_order = body.sortOrder;
      }

      if (Object.keys(updates).length === 0) {
        res.status(400).json({ error: "No valid fields provided for update." });
        return;
      }

      const { data, error } = await db
        .from("products")
        .update(updates)
        .eq("id", productId)
        .select()
        .maybeSingle();

      if (error) {
        if (error.code === "23503") {
          res.status(400).json({ error: "Category does not belong to the product's brand." });
          return;
        }
        res.status(500).json({ error: "Unable to update product." });
        return;
      }
      if (!data) {
        res.status(404).json({ error: "Product not found." });
        return;
      }

      res.json({ product: data });
    }
  );

  app.delete(
    "/api/admin/products/:id",
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const limit = adminWriteLimiter(`admin:${req.authUser?.id ?? "unknown"}`);
      if (!limit.allowed) {
        sendRateLimited(res, limit.retryAfterSec);
        return;
      }

      const db = requireConfiguredDb(res);
      if (!db) return;

      const productId = req.params.id;
      if (!isValidUuid(productId)) {
        res.status(400).json({ error: "Invalid product ID." });
        return;
      }

      const { error } = await db.from("products").delete().eq("id", productId);
      if (error) {
        res.status(500).json({ error: "Unable to delete product." });
        return;
      }

      res.status(204).end();
    }
  );
}
