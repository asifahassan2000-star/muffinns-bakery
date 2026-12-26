import type { Express, Response } from "express";
import { requireAdmin, type AuthenticatedRequest } from "./auth.ts";
import {
  createRateLimiter,
  isValidEmail,
  isValidPhone,
  isValidSlug,
  isValidUuid,
  roundMoney,
  sanitizeText,
} from "./security.ts";
import { getSupabaseAdmin } from "./supabaseAdmin.ts";

const adminReadLimiter = createRateLimiter({ windowMs: 60 * 1000, maxRequests: 120 });
const adminMutateLimiter = createRateLimiter({ windowMs: 60 * 1000, maxRequests: 60 });

const DATE_RANGES = new Set(["today", "7d", "30d", "all"]);
const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "out_for_delivery",
  "delivered",
  "cancelled",
] as const;

function sendRateLimited(res: Response, retryAfterSec: number) {
  res.setHeader("Retry-After", String(retryAfterSec));
  res.status(429).json({ error: "Too many requests. Please wait a moment and try again." });
}

function getDbOrFail(res: Response) {
  const db = getSupabaseAdmin();
  if (!db) {
    res.status(503).json({ error: "Database connection is not configured on the server." });
    return null;
  }
  return db;
}

function computeRangeStartIso(range: string): string | null {
  const now = new Date();
  if (range === "today") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return start.toISOString();
  }
  if (range === "7d") {
    return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  }
  if (range === "30d") {
    return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  }
  return null;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function registerAdminManagementRoutes(app: Express): void {
  // --------------------------------------------------------------------------
  // 1. Admin Session Verification & Profile (server-verified role === 'admin')
  // --------------------------------------------------------------------------
  app.get("/api/admin/session", requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const db = getDbOrFail(res);
    if (!db || !req.authUser) return;

    const { data: profile, error } = await db
      .from("profiles")
      .select("id, full_name, phone, default_address, role, created_at, updated_at")
      .eq("id", req.authUser.id)
      .maybeSingle();

    if (error || !profile || profile.role !== "admin") {
      res.status(403).json({ error: "Administrator access required." });
      return;
    }

    res.json({
      admin: {
        id: profile.id,
        email: req.authUser.email,
        full_name: profile.full_name ?? "",
        phone: profile.phone ?? "",
        default_address: profile.default_address ?? "",
        role: profile.role,
        created_at: profile.created_at,
        updated_at: profile.updated_at,
      },
    });
  });

  app.patch("/api/admin/profile", requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const limit = adminMutateLimiter(`admin-profile:${req.authUser?.id ?? "unknown"}`);
    if (!limit.allowed) {
      sendRateLimited(res, limit.retryAfterSec);
      return;
    }

    const db = getDbOrFail(res);
    if (!db || !req.authUser) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const updates: Record<string, unknown> = {};

    if (body.full_name !== undefined) {
      updates.full_name = sanitizeText(body.full_name, 120);
    }
    if (body.phone !== undefined) {
      const phone = sanitizeText(body.phone, 24);
      if (phone && !isValidPhone(phone)) {
        res.status(400).json({ error: "Please enter a valid phone number." });
        return;
      }
      updates.phone = phone || null;
    }
    if (body.default_address !== undefined) {
      updates.default_address = sanitizeText(body.default_address, 300) || null;
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: "No valid profile fields provided." });
      return;
    }

    // Role is intentionally never writable from this endpoint
    const { data, error } = await db
      .from("profiles")
      .update(updates)
      .eq("id", req.authUser.id)
      .select("id, full_name, phone, default_address, role, created_at, updated_at")
      .single();

    if (error || !data) {
      res.status(500).json({ error: "Unable to update profile." });
      return;
    }

    res.json({
      admin: {
        ...data,
        email: req.authUser.email,
      },
    });
  });

  // --------------------------------------------------------------------------
  // 2. Dashboard Overview (strictly real DB records, zero fabricated metrics)
  // --------------------------------------------------------------------------
  app.get("/api/admin/dashboard", requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const limit = adminReadLimiter(`admin-dash:${req.authUser?.id ?? "unknown"}`);
    if (!limit.allowed) {
      sendRateLimited(res, limit.retryAfterSec);
      return;
    }

    const db = getDbOrFail(res);
    if (!db) return;

    const brandSlug = typeof req.query.brandSlug === "string" ? req.query.brandSlug.trim() : "";
    const rawRange = typeof req.query.range === "string" ? req.query.range.trim().toLowerCase() : "all";
    const range = DATE_RANGES.has(rawRange) ? rawRange : "all";
    const rangeStart = computeRangeStartIso(range);

    const { data: allBrands, error: brandsErr } = await db
      .from("brands")
      .select("id, slug, name, logo_url, default_currency, is_active, sort_order")
      .order("sort_order", { ascending: true });

    if (brandsErr) {
      res.status(500).json({ error: "Unable to load brand summary." });
      return;
    }

    const brands = allBrands ?? [];
    let selectedBrandId: string | null = null;
    if (brandSlug && brandSlug !== "all") {
      if (!isValidSlug(brandSlug)) {
        res.status(400).json({ error: "Invalid brand filter." });
        return;
      }
      const match = brands.find((b) => b.slug === brandSlug);
      if (!match) {
        res.status(404).json({ error: "Selected brand was not found." });
        return;
      }
      selectedBrandId = match.id;
    }

    let ordersQuery = db
      .from("orders")
      .select(
        "id, order_number, brand_id, customer_name, customer_phone, status, payment_method, payment_status, currency, subtotal, delivery_fee, total, created_at, brands ( id, slug, name )"
      )
      .order("created_at", { ascending: false })
      .limit(1000);

    let productsQuery = db.from("products").select("id, brand_id, is_available");
    let activityQuery = db
      .from("order_status_history")
      .select(
        "id, order_id, previous_status, new_status, note, created_at, orders!inner ( id, order_number, brand_id, brands ( slug, name ) )"
      )
      .order("created_at", { ascending: false })
      .limit(12);

    if (selectedBrandId) {
      ordersQuery = ordersQuery.eq("brand_id", selectedBrandId);
      productsQuery = productsQuery.eq("brand_id", selectedBrandId);
      activityQuery = activityQuery.eq("orders.brand_id", selectedBrandId);
    }
    if (rangeStart) {
      ordersQuery = ordersQuery.gte("created_at", rangeStart);
      activityQuery = activityQuery.gte("created_at", rangeStart);
    }

    const [ordersRes, productsRes, activityRes] = await Promise.all([
      ordersQuery,
      productsQuery,
      activityQuery,
    ]);

    if (ordersRes.error || productsRes.error) {
      res.status(500).json({ error: "Unable to compute dashboard overview." });
      return;
    }

    const orders = ordersRes.data ?? [];
    const products = productsRes.data ?? [];

    const statusCounts: Record<string, number> = {
      pending: 0,
      confirmed: 0,
      preparing: 0,
      out_for_delivery: 0,
      delivered: 0,
      cancelled: 0,
    };

    let grossSalesPkr = 0;
    let collectedSalesPkr = 0;
    const brandMap = new Map<
      string,
      { brandId: string; slug: string; name: string; orders: number; pending: number; salesPkr: number; products: number }
    >();

    for (const b of brands) {
      if (selectedBrandId && b.id !== selectedBrandId) continue;
      brandMap.set(b.id, {
        brandId: b.id,
        slug: b.slug,
        name: b.name,
        orders: 0,
        pending: 0,
        salesPkr: 0,
        products: 0,
      });
    }

    for (const p of products) {
      const entry = brandMap.get(p.brand_id);
      if (entry) entry.products += 1;
    }

    for (const o of orders) {
      if (ORDER_STATUSES.includes(o.status as (typeof ORDER_STATUSES)[number])) {
        statusCounts[o.status] = (statusCounts[o.status] ?? 0) + 1;
      }
      const orderTotal = Number(o.total) || 0;
      const entry = brandMap.get(o.brand_id);
      if (entry) {
        entry.orders += 1;
        if (o.status === "pending") entry.pending += 1;
        if (o.status !== "cancelled") {
          entry.salesPkr = roundMoney(entry.salesPkr + orderTotal);
        }
      }
      if (o.status !== "cancelled") {
        grossSalesPkr = roundMoney(grossSalesPkr + orderTotal);
      }
      if (o.payment_status === "paid" && o.status !== "cancelled") {
        collectedSalesPkr = roundMoney(collectedSalesPkr + orderTotal);
      }
    }

    const availableProducts = products.filter((p) => p.is_available).length;
    const unavailableProducts = products.length - availableProducts;

    res.json({
      range,
      brandSlug: brandSlug && brandSlug !== "all" ? brandSlug : "all",
      orders: {
        total: orders.length,
        pending: statusCounts.pending,
        confirmed: statusCounts.confirmed,
        preparing: statusCounts.preparing,
        out_for_delivery: statusCounts.out_for_delivery,
        delivered: statusCounts.delivered,
        cancelled: statusCounts.cancelled,
      },
      products: {
        total: products.length,
        available: availableProducts,
        unavailable: unavailableProducts,
      },
      sales: {
        currency: "PKR",
        grossSales: grossSalesPkr,
        collectedSales: collectedSalesPkr,
        averageOrderValue:
          orders.length - statusCounts.cancelled > 0
            ? roundMoney(grossSalesPkr / (orders.length - statusCounts.cancelled))
            : 0,
      },
      brandSummary: Array.from(brandMap.values()),
      recentOrders: orders.slice(0, 8),
      recentActivity: activityRes.error ? [] : (activityRes.data ?? []),
    });
  });

  // --------------------------------------------------------------------------
  // 3. Brand Management
  // --------------------------------------------------------------------------
  app.get("/api/admin/brands", requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const db = getDbOrFail(res);
    if (!db) return;

    const [brandsRes, categoriesRes, productsRes] = await Promise.all([
      db
        .from("brands")
        .select(
          "id, slug, name, tagline, phone, email, address, city, logo_url, default_currency, is_active, sort_order, created_at, updated_at"
        )
        .order("sort_order", { ascending: true }),
      db.from("categories").select("id, brand_id"),
      db.from("products").select("id, brand_id, is_available"),
    ]);

    if (brandsRes.error) {
      res.status(500).json({ error: "Unable to load brands." });
      return;
    }

    const catCount = new Map<string, number>();
    const prodCount = new Map<string, number>();
    const availCount = new Map<string, number>();

    for (const c of categoriesRes.data ?? []) {
      catCount.set(c.brand_id, (catCount.get(c.brand_id) ?? 0) + 1);
    }
    for (const p of productsRes.data ?? []) {
      prodCount.set(p.brand_id, (prodCount.get(p.brand_id) ?? 0) + 1);
      if (p.is_available) {
        availCount.set(p.brand_id, (availCount.get(p.brand_id) ?? 0) + 1);
      }
    }

    res.json({
      brands: (brandsRes.data ?? []).map((b) => ({
        ...b,
        category_count: catCount.get(b.id) ?? 0,
        product_count: prodCount.get(b.id) ?? 0,
        available_product_count: availCount.get(b.id) ?? 0,
      })),
    });
  });

  app.patch("/api/admin/brands/:id", requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const limit = adminMutateLimiter(`admin-brand:${req.authUser?.id ?? "unknown"}`);
    if (!limit.allowed) {
      sendRateLimited(res, limit.retryAfterSec);
      return;
    }

    const db = getDbOrFail(res);
    if (!db) return;

    const brandId = req.params.id;
    if (!isValidUuid(brandId)) {
      res.status(400).json({ error: "Invalid brand ID." });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const updates: Record<string, unknown> = {};

    if (body.name !== undefined) {
      const name = sanitizeText(body.name, 120);
      if (name.length < 2) {
        res.status(400).json({ error: "Brand name must be at least 2 characters." });
        return;
      }
      updates.name = name;
    }
    if (body.tagline !== undefined) {
      updates.tagline = sanitizeText(body.tagline, 300) || null;
    }
    if (body.phone !== undefined) {
      updates.phone = sanitizeText(body.phone, 60) || null;
    }
    if (body.email !== undefined) {
      const email = sanitizeText(body.email, 254);
      if (email && !isValidEmail(email)) {
        res.status(400).json({ error: "Please enter a valid brand email address." });
        return;
      }
      updates.email = email || null;
    }
    if (body.address !== undefined) {
      updates.address = sanitizeText(body.address, 300) || null;
    }
    if (body.city !== undefined) {
      updates.city = sanitizeText(body.city, 80) || null;
    }
    if (body.is_active !== undefined) {
      if (typeof body.is_active !== "boolean") {
        res.status(400).json({ error: "is_active must be a boolean." });
        return;
      }
      updates.is_active = body.is_active;
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: "No valid fields provided for update." });
      return;
    }

    // Currency stays locked to PKR and slug stays immutable
    const { data, error } = await db
      .from("brands")
      .update(updates)
      .eq("id", brandId)
      .select()
      .maybeSingle();

    if (error) {
      res.status(500).json({ error: "Unable to update brand." });
      return;
    }
    if (!data) {
      res.status(404).json({ error: "Brand not found." });
      return;
    }

    res.json({ brand: data });
  });

  // --------------------------------------------------------------------------
  // 4. Category Management (safeguarded delete when products exist)
  // --------------------------------------------------------------------------
  app.get("/api/admin/categories", requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const db = getDbOrFail(res);
    if (!db) return;

    const brandSlug = typeof req.query.brandSlug === "string" ? req.query.brandSlug.trim() : "";

    let query = db
      .from("categories")
      .select("id, brand_id, slug, name, description, sort_order, is_active, created_at, updated_at, brands ( id, slug, name )")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });

    if (brandSlug && brandSlug !== "all") {
      if (!isValidSlug(brandSlug)) {
        res.status(400).json({ error: "Invalid brand filter." });
        return;
      }
      const { data: brand } = await db.from("brands").select("id").eq("slug", brandSlug).maybeSingle();
      if (!brand) {
        res.json({ categories: [] });
        return;
      }
      query = query.eq("brand_id", brand.id);
    }

    const [catRes, prodRes] = await Promise.all([
      query,
      db.from("products").select("category_id"),
    ]);

    if (catRes.error) {
      res.status(500).json({ error: "Unable to load categories." });
      return;
    }

    const countByCat = new Map<string, number>();
    for (const p of prodRes.data ?? []) {
      countByCat.set(p.category_id, (countByCat.get(p.category_id) ?? 0) + 1);
    }

    res.json({
      categories: (catRes.data ?? []).map((c) => ({
        ...c,
        product_count: countByCat.get(c.id) ?? 0,
      })),
    });
  });

  app.post("/api/admin/categories", requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const limit = adminMutateLimiter(`admin-cat:${req.authUser?.id ?? "unknown"}`);
    if (!limit.allowed) {
      sendRateLimited(res, limit.retryAfterSec);
      return;
    }

    const db = getDbOrFail(res);
    if (!db) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const brandId = typeof body.brandId === "string" ? body.brandId.trim() : "";
    const name = sanitizeText(body.name, 120);
    const rawSlug = sanitizeText(body.slug, 120);
    const slug = rawSlug ? slugify(rawSlug) : slugify(name);
    const description = sanitizeText(body.description, 500) || null;
    const sortOrder =
      typeof body.sortOrder === "number" && Number.isInteger(body.sortOrder) ? body.sortOrder : 0;
    const isActive = typeof body.isActive === "boolean" ? body.isActive : true;

    if (!isValidUuid(brandId)) {
      res.status(400).json({ error: "Please select a valid brand." });
      return;
    }
    if (name.length < 2) {
      res.status(400).json({ error: "Category name must be at least 2 characters." });
      return;
    }
    if (!isValidSlug(slug)) {
      res.status(400).json({ error: "Slug may contain only lowercase letters, numbers, and hyphens." });
      return;
    }

    const { data, error } = await db
      .from("categories")
      .insert({
        brand_id: brandId,
        slug,
        name,
        description,
        sort_order: sortOrder,
        is_active: isActive,
      })
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        res.status(409).json({ error: "A category with this slug already exists for that brand." });
        return;
      }
      if (error.code === "23503") {
        res.status(400).json({ error: "Selected brand does not exist." });
        return;
      }
      res.status(500).json({ error: "Unable to create category." });
      return;
    }

    res.status(201).json({ category: data });
  });

  app.patch("/api/admin/categories/:id", requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const limit = adminMutateLimiter(`admin-cat:${req.authUser?.id ?? "unknown"}`);
    if (!limit.allowed) {
      sendRateLimited(res, limit.retryAfterSec);
      return;
    }

    const db = getDbOrFail(res);
    if (!db) return;

    const categoryId = req.params.id;
    if (!isValidUuid(categoryId)) {
      res.status(400).json({ error: "Invalid category ID." });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const updates: Record<string, unknown> = {};

    if (body.name !== undefined) {
      const name = sanitizeText(body.name, 120);
      if (name.length < 2) {
        res.status(400).json({ error: "Category name must be at least 2 characters." });
        return;
      }
      updates.name = name;
    }
    if (body.description !== undefined) {
      updates.description = sanitizeText(body.description, 500) || null;
    }
    if (body.sortOrder !== undefined) {
      if (typeof body.sortOrder !== "number" || !Number.isInteger(body.sortOrder)) {
        res.status(400).json({ error: "Sort order must be an integer." });
        return;
      }
      updates.sort_order = body.sortOrder;
    }
    if (body.isActive !== undefined) {
      if (typeof body.isActive !== "boolean") {
        res.status(400).json({ error: "isActive must be a boolean." });
        return;
      }
      updates.is_active = body.isActive;
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: "No valid fields provided for update." });
      return;
    }

    const { data, error } = await db
      .from("categories")
      .update(updates)
      .eq("id", categoryId)
      .select()
      .maybeSingle();

    if (error) {
      res.status(500).json({ error: "Unable to update category." });
      return;
    }
    if (!data) {
      res.status(404).json({ error: "Category not found." });
      return;
    }

    res.json({ category: data });
  });

  app.delete("/api/admin/categories/:id", requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const limit = adminMutateLimiter(`admin-cat:${req.authUser?.id ?? "unknown"}`);
    if (!limit.allowed) {
      sendRateLimited(res, limit.retryAfterSec);
      return;
    }

    const db = getDbOrFail(res);
    if (!db) return;

    const categoryId = req.params.id;
    if (!isValidUuid(categoryId)) {
      res.status(400).json({ error: "Invalid category ID." });
      return;
    }

    // Safeguard: block deletion while products still belong to this category
    const { count, error: countErr } = await db
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("category_id", categoryId);

    if (countErr) {
      res.status(500).json({ error: "Unable to check category usage." });
      return;
    }
    if ((count ?? 0) > 0) {
      res.status(409).json({
        error: `Cannot delete this category because ${count} ${count === 1 ? "product belongs" : "products belong"} to it. Reassign or remove those products first.`,
      });
      return;
    }

    const { error } = await db.from("categories").delete().eq("id", categoryId);
    if (error) {
      if (error.code === "23503") {
        res.status(409).json({
          error: "Cannot delete this category because products still reference it.",
        });
        return;
      }
      res.status(500).json({ error: "Unable to delete category." });
      return;
    }

    res.status(204).end();
  });

  // --------------------------------------------------------------------------
  // 5. Customer Directory (aggregated strictly from orders — zero tokens/secrets)
  // --------------------------------------------------------------------------
  app.get("/api/admin/customers", requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const limit = adminReadLimiter(`admin-cust:${req.authUser?.id ?? "unknown"}`);
    if (!limit.allowed) {
      sendRateLimited(res, limit.retryAfterSec);
      return;
    }

    const db = getDbOrFail(res);
    if (!db) return;

    const brandSlug = typeof req.query.brandSlug === "string" ? req.query.brandSlug.trim() : "";

    let query = db
      .from("orders")
      .select(
        "id, order_number, brand_id, customer_id, customer_name, customer_phone, customer_email, delivery_city, status, payment_status, currency, total, created_at, brands ( slug, name )"
      )
      .order("created_at", { ascending: false })
      .limit(1000);

    if (brandSlug && brandSlug !== "all") {
      if (!isValidSlug(brandSlug)) {
        res.status(400).json({ error: "Invalid brand filter." });
        return;
      }
      const { data: brand } = await db.from("brands").select("id").eq("slug", brandSlug).maybeSingle();
      if (!brand) {
        res.json({ customers: [] });
        return;
      }
      query = query.eq("brand_id", brand.id);
    }

    const { data, error } = await query;
    if (error) {
      res.status(500).json({ error: "Unable to load customers." });
      return;
    }

    const grouped = new Map<
      string,
      {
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
          status: string;
          payment_status: string;
          total: number;
          currency: string;
          created_at: string;
        }>;
      }
    >();

    for (const order of data ?? []) {
      const normalizedPhone = (order.customer_phone || "").replace(/\D+/g, "") || order.customer_name.toLowerCase();
      const brandObj = order.brands as { name?: string } | { name?: string }[] | null;
      const brandName = Array.isArray(brandObj)
        ? brandObj[0]?.name ?? "Muffinns"
        : brandObj?.name ?? "Muffinns";

      const existing = grouped.get(normalizedPhone);
      const orderTotal = Number(order.total) || 0;
      const summary = {
        id: order.id,
        order_number: order.order_number,
        brand_name: brandName,
        status: order.status,
        payment_status: order.payment_status,
        total: orderTotal,
        currency: order.currency,
        created_at: order.created_at,
      };

      if (!existing) {
        grouped.set(normalizedPhone, {
          key: normalizedPhone,
          name: order.customer_name,
          phone: order.customer_phone,
          email: order.customer_email ?? null,
          city: order.delivery_city,
          isRegistered: Boolean(order.customer_id),
          orderCount: 1,
          totalSpentPkr: order.status !== "cancelled" ? orderTotal : 0,
          lastOrderAt: order.created_at,
          orders: [summary],
        });
      } else {
        existing.orderCount += 1;
        if (order.status !== "cancelled") {
          existing.totalSpentPkr = roundMoney(existing.totalSpentPkr + orderTotal);
        }
        if (!existing.email && order.customer_email) {
          existing.email = order.customer_email;
        }
        if (order.customer_id) existing.isRegistered = true;
        existing.orders.push(summary);
      }
    }

    res.json({
      customers: Array.from(grouped.values()).sort((a, b) =>
        b.lastOrderAt.localeCompare(a.lastOrderAt)
      ),
    });
  });
}
