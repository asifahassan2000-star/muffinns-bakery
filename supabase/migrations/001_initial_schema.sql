-- ============================================================================
-- Muffinns Multi-Brand Platform — Initial Schema (Hardened + Realtime)
-- Safe, non-destructive, idempotent PostgreSQL migration for Supabase.
-- Covers: brands, categories, products, profiles, orders, order_items,
--         order_status_history, tracking token hash, integrity triggers,
--         indexes, hardened search_path, optimized RLS policies, and
--         idempotent Realtime publication setup.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Utility Functions (Hardened search_path = '')
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = pg_catalog.now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_order_number()
RETURNS text
LANGUAGE plpgsql
VOLATILE
SET search_path = ''
AS $$
DECLARE
  suffix text;
BEGIN
  suffix := pg_catalog.upper(
    pg_catalog.substr(
      pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''),
      1,
      6
    )
  );
  RETURN 'MFN-' || pg_catalog.to_char(pg_catalog.now() AT TIME ZONE 'UTC', 'YYYYMMDD') || '-' || suffix;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Tables
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  tagline text,
  phone text,
  email text,
  address text,
  city text,
  logo_url text,
  default_currency text NOT NULL DEFAULT 'PKR' CHECK (default_currency IN ('PKR', 'USD')),
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9-]+$'),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT categories_brand_slug_unique UNIQUE (brand_id, slug),
  CONSTRAINT categories_id_brand_unique UNIQUE (id, brand_id)
);

CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  category_id uuid NOT NULL,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9-]+$'),
  name text NOT NULL CHECK (char_length(trim(name)) > 0),
  description text,
  price numeric(10, 2) NOT NULL CHECK (price >= 0),
  currency text NOT NULL DEFAULT 'PKR' CHECK (currency IN ('PKR', 'USD')),
  image_url text,
  badge text,
  calories_info text,
  is_available boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT products_brand_slug_unique UNIQUE (brand_id, slug),
  -- Composite FK guarantees a product can never be linked to another brand's category
  CONSTRAINT products_category_same_brand_fk
    FOREIGN KEY (category_id, brand_id)
    REFERENCES public.categories(id, brand_id)
    ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  phone text,
  default_address text,
  role text NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE DEFAULT public.generate_order_number(),
  -- Stores ONLY the SHA-256 hex digest of the unpredictable guest tracking token.
  -- Raw tracking tokens are generated on the server and returned once at checkout.
  tracking_token_hash text CHECK (
    tracking_token_hash IS NULL OR tracking_token_hash ~ '^[0-9a-f]{64}$'
  ),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE RESTRICT,
  customer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_name text NOT NULL CHECK (char_length(trim(customer_name)) >= 2),
  customer_phone text NOT NULL CHECK (char_length(trim(customer_phone)) >= 7),
  customer_email text,
  delivery_address text NOT NULL CHECK (char_length(trim(delivery_address)) >= 5),
  delivery_city text NOT NULL CHECK (char_length(trim(delivery_city)) >= 2),
  notes text,
  payment_method text NOT NULL DEFAULT 'cod' CHECK (payment_method = 'cod'),
  payment_status text NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'refunded')),
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'confirmed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled')
  ),
  currency text NOT NULL DEFAULT 'PKR' CHECK (currency IN ('PKR', 'USD')),
  subtotal numeric(10, 2) NOT NULL CHECK (subtotal >= 0),
  delivery_fee numeric(10, 2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  total numeric(10, 2) NOT NULL CHECK (total >= 0 AND total = round(subtotal + delivery_fee, 2)),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Non-destructive upgrade guard in case an earlier draft of `orders` already exists
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS tracking_token_hash text;

CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  product_name_snapshot text NOT NULL CHECK (char_length(trim(product_name_snapshot)) > 0),
  unit_price_snapshot numeric(10, 2) NOT NULL CHECK (unit_price_snapshot >= 0),
  currency text NOT NULL DEFAULT 'PKR' CHECK (currency IN ('PKR', 'USD')),
  quantity integer NOT NULL CHECK (quantity > 0 AND quantity <= 99),
  line_total numeric(10, 2) NOT NULL CHECK (line_total = round(unit_price_snapshot * quantity, 2)),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  previous_status text CHECK (
    previous_status IS NULL OR previous_status IN (
      'pending', 'confirmed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled'
    )
  ),
  new_status text NOT NULL CHECK (
    new_status IN ('pending', 'confirmed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled')
  ),
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 3. Indexes
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_categories_brand_sort
  ON public.categories (brand_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_products_brand_category_avail
  ON public.products (brand_id, category_id, is_available);

CREATE INDEX IF NOT EXISTS idx_products_brand_sort
  ON public.products (brand_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_orders_brand_status_created
  ON public.orders (brand_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_customer_created
  ON public.orders (customer_id, created_at DESC)
  WHERE customer_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_tracking_token_hash
  ON public.orders (tracking_token_hash)
  WHERE tracking_token_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_order_items_order_id
  ON public.order_items (order_id);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order_created
  ON public.order_status_history (order_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 4. Triggers & Integrity Guards (Hardened search_path = '')
-- ----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_brands_updated_at ON public.brands;
CREATE TRIGGER trg_brands_updated_at
  BEFORE UPDATE ON public.brands
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_categories_updated_at ON public.categories;
CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create a customer profile whenever a new auth user is added.
-- Always defaults role to 'customer'; admins must be promoted manually in SQL.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    'customer'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Prevent customers (or anyone using a client JWT) from escalating their own role.
CREATE OR REPLACE FUNCTION public.prevent_profile_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF pg_catalog.current_setting('request.jwt.claim.role', true) IS DISTINCT FROM 'service_role'
       AND (SELECT auth.uid()) IS NOT NULL THEN
      RAISE EXCEPTION 'Only server credentials or database administrators can change user roles.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_prevent_role_escalation ON public.profiles;
CREATE TRIGGER trg_profiles_prevent_role_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_role_escalation();

-- Guarantee every order_item belongs to the same brand and currency as its parent order.
CREATE OR REPLACE FUNCTION public.enforce_order_item_brand_consistency()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_order_brand uuid;
  v_order_currency text;
  v_product_brand uuid;
  v_product_currency text;
BEGIN
  SELECT o.brand_id, o.currency
    INTO v_order_brand, v_order_currency
    FROM public.orders o
   WHERE o.id = NEW.order_id;

  IF v_order_brand IS NULL THEN
    RAISE EXCEPTION 'Parent order not found.';
  END IF;

  IF NEW.currency IS DISTINCT FROM v_order_currency THEN
    RAISE EXCEPTION 'Order item currency (%) must match order currency (%).', NEW.currency, v_order_currency;
  END IF;

  IF NEW.product_id IS NOT NULL THEN
    SELECT p.brand_id, p.currency
      INTO v_product_brand, v_product_currency
      FROM public.products p
     WHERE p.id = NEW.product_id;

    IF v_product_brand IS NOT NULL AND v_product_brand IS DISTINCT FROM v_order_brand THEN
      RAISE EXCEPTION 'Cross-brand items are not allowed within a single order.';
    END IF;

    IF v_product_currency IS NOT NULL AND v_product_currency IS DISTINCT FROM v_order_currency THEN
      RAISE EXCEPTION 'Product currency must match the parent order currency.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_order_items_brand_consistency ON public.order_items;
CREATE TRIGGER trg_order_items_brand_consistency
  BEFORE INSERT OR UPDATE ON public.order_items
  FOR EACH ROW EXECUTE FUNCTION public.enforce_order_item_brand_consistency();

-- ----------------------------------------------------------------------------
-- 5. Role Helper for RLS (Hardened search_path = '' + initplan auth.uid())
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.profiles p
     WHERE p.id = (SELECT auth.uid())
       AND p.role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 6. Row Level Security (RLS) — Optimized with (select auth.uid())
-- ----------------------------------------------------------------------------

ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;

-- Brands: Public read for active brands; admin-only writes
DROP POLICY IF EXISTS brands_public_read ON public.brands;
CREATE POLICY brands_public_read ON public.brands
  FOR SELECT TO anon, authenticated
  USING (is_active = true OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS brands_admin_insert ON public.brands;
CREATE POLICY brands_admin_insert ON public.brands
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS brands_admin_update ON public.brands;
CREATE POLICY brands_admin_update ON public.brands
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS brands_admin_delete ON public.brands;
CREATE POLICY brands_admin_delete ON public.brands
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- Categories: Public read for active categories on active brands; admin-only writes
DROP POLICY IF EXISTS categories_public_read ON public.categories;
CREATE POLICY categories_public_read ON public.categories
  FOR SELECT TO anon, authenticated
  USING (
    (SELECT public.is_admin()) OR (
      is_active = true AND EXISTS (
        SELECT 1 FROM public.brands b
         WHERE b.id = categories.brand_id
           AND b.is_active = true
      )
    )
  );

DROP POLICY IF EXISTS categories_admin_insert ON public.categories;
CREATE POLICY categories_admin_insert ON public.categories
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS categories_admin_update ON public.categories;
CREATE POLICY categories_admin_update ON public.categories
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS categories_admin_delete ON public.categories;
CREATE POLICY categories_admin_delete ON public.categories
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- Products: Public read for products under active brands/categories (so sold-out
-- badges can render accurately); admin-only writes (customers can never edit prices).
DROP POLICY IF EXISTS products_public_read ON public.products;
CREATE POLICY products_public_read ON public.products
  FOR SELECT TO anon, authenticated
  USING (
    (SELECT public.is_admin()) OR EXISTS (
      SELECT 1
        FROM public.brands b
        JOIN public.categories c ON c.id = products.category_id AND c.brand_id = b.id
       WHERE b.id = products.brand_id
         AND b.is_active = true
         AND c.is_active = true
    )
  );

DROP POLICY IF EXISTS products_admin_insert ON public.products;
CREATE POLICY products_admin_insert ON public.products
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS products_admin_update ON public.products;
CREATE POLICY products_admin_update ON public.products
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS products_admin_delete ON public.products;
CREATE POLICY products_admin_delete ON public.products
  FOR DELETE TO authenticated
  USING ((SELECT public.is_admin()));

-- Profiles: Users read/update only their own profile (role locked by trigger);
-- admins can read all profiles.
DROP POLICY IF EXISTS profiles_select_own_or_admin ON public.profiles;
CREATE POLICY profiles_select_own_or_admin ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) OR (SELECT public.is_admin()))
  WITH CHECK (id = (SELECT auth.uid()) OR (SELECT public.is_admin()));

-- Orders: NO anonymous SELECT/INSERT/UPDATE/DELETE, and NO direct browser
-- INSERT/UPDATE/DELETE for authenticated users (including admins).
-- Authenticated customers can view ONLY their own orders; admins can view all.
-- Order creation happens through Express (/api/orders -> create_cod_order RPC),
-- and ALL status/payment_status updates happen through Express
-- (PATCH /api/admin/orders/:id/status), which verifies admin role, enforces
-- allowed transitions, and writes order_status_history using service_role.
DROP POLICY IF EXISTS orders_select_own_or_admin ON public.orders;
CREATE POLICY orders_select_own_or_admin ON public.orders
  FOR SELECT TO authenticated
  USING (
    (customer_id IS NOT NULL AND customer_id = (SELECT auth.uid()))
    OR (SELECT public.is_admin())
  );

-- Explicitly drop any previously created direct browser UPDATE policy
DROP POLICY IF EXISTS orders_admin_update ON public.orders;

-- Order items: Viewable only by owning customer or admin.
DROP POLICY IF EXISTS order_items_select_own_or_admin ON public.order_items;
CREATE POLICY order_items_select_own_or_admin ON public.order_items
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin()) OR EXISTS (
      SELECT 1 FROM public.orders o
       WHERE o.id = order_items.order_id
         AND o.customer_id IS NOT NULL
         AND o.customer_id = (SELECT auth.uid())
    )
  );

-- Order status history: Append-only audit trail viewable by owning customer or admin.
DROP POLICY IF EXISTS order_status_history_select_own_or_admin ON public.order_status_history;
CREATE POLICY order_status_history_select_own_or_admin ON public.order_status_history
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin()) OR EXISTS (
      SELECT 1 FROM public.orders o
       WHERE o.id = order_status_history.order_id
         AND o.customer_id IS NOT NULL
         AND o.customer_id = (SELECT auth.uid())
    )
  );

-- Explicitly drop any previously created direct browser INSERT policy;
-- status history records are written exclusively by Express via service_role.
DROP POLICY IF EXISTS order_status_history_admin_insert ON public.order_status_history;

-- ----------------------------------------------------------------------------
-- 7. Explicit Table & Column Privilege Hygiene (Least Privilege)
-- ----------------------------------------------------------------------------

-- Revoke default broad grants before granting only what each role needs
REVOKE ALL ON public.brands, public.categories, public.products FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.profiles, public.orders, public.order_items, public.order_status_history FROM PUBLIC, anon, authenticated;

-- Anonymous visitors: read-only access to active catalog tables (further filtered by RLS)
GRANT SELECT ON public.brands, public.categories, public.products TO anon;

-- Authenticated users:
--   - Catalog writes allowed only when RLS public.is_admin() is true
--   - Profiles: read own (or admin), update only non-privileged columns (role is locked)
--   - Orders: strictly read-only from browser (own orders, or all for admin).
--     No direct browser INSERT/UPDATE/DELETE — all status/payment changes go
--     exclusively through Express (/api/admin/orders/:id/status via service_role).
--   - Order items: strictly read-only after creation
--   - Status history: strictly read-only from browser (written only via service_role)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.brands, public.categories, public.products TO authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (full_name, phone, default_address) ON public.profiles TO authenticated;
GRANT SELECT ON public.orders TO authenticated;
GRANT SELECT ON public.order_items TO authenticated;
GRANT SELECT ON public.order_status_history TO authenticated;

-- Lock down internal helper/trigger functions from direct RPC execution
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_order_number() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_profile_role_escalation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_order_item_brand_consistency() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 8. Transactional Order Creation RPC (Strictly service_role Only)
-- ----------------------------------------------------------------------------
-- Runs order + order_items + initial order_status_history in a single atomic
-- PostgreSQL transaction. Not callable by anon or authenticated clients —
-- invoked exclusively by the Express backend (/api/orders).

CREATE OR REPLACE FUNCTION public.create_cod_order(
  p_brand_id uuid,
  p_customer_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_delivery_address text,
  p_delivery_city text,
  p_notes text,
  p_tracking_token_hash text,
  p_delivery_fee_pkr numeric,
  p_delivery_fee_usd numeric,
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_brand_name text;
  v_brand_active boolean;
  v_item jsonb;
  v_product_id uuid;
  v_quantity integer;
  v_product record;
  v_order_currency text := NULL;
  v_subtotal numeric(10, 2) := 0;
  v_delivery_fee numeric(10, 2) := 0;
  v_total numeric(10, 2) := 0;
  v_order public.orders%ROWTYPE;
  v_prepared_items jsonb := '[]'::jsonb;
  v_response_items jsonb := '[]'::jsonb;
  v_line_total numeric(10, 2);
BEGIN
  IF p_items IS NULL OR pg_catalog.jsonb_typeof(p_items) <> 'array' OR pg_catalog.jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'CART_EMPTY: Your cart is empty.' USING ERRCODE = 'P0001';
  END IF;

  IF pg_catalog.jsonb_array_length(p_items) > 30 THEN
    RAISE EXCEPTION 'TOO_MANY_ITEMS: A single order can include up to 30 distinct items.' USING ERRCODE = 'P0001';
  END IF;

  IF p_tracking_token_hash IS NULL OR p_tracking_token_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'INVALID_TRACKING_TOKEN: Invalid tracking token hash.' USING ERRCODE = 'P0001';
  END IF;

  SELECT b.name, b.is_active
    INTO v_brand_name, v_brand_active
    FROM public.brands b
   WHERE b.id = p_brand_id;

  IF NOT FOUND OR NOT v_brand_active THEN
    RAISE EXCEPTION 'BRAND_UNAVAILABLE: Selected brand is currently unavailable for orders.' USING ERRCODE = 'P0001';
  END IF;

  -- Validate every line item against authoritative DB prices, brand, category, and availability
  FOR v_item IN SELECT value FROM pg_catalog.jsonb_array_elements(p_items)
  LOOP
    v_product_id := (v_item ->> 'product_id')::uuid;
    v_quantity := (v_item ->> 'quantity')::integer;

    IF v_quantity IS NULL OR v_quantity < 1 OR v_quantity > 99 THEN
      RAISE EXCEPTION 'INVALID_QUANTITY: Quantity must be between 1 and 99.' USING ERRCODE = 'P0001';
    END IF;

    SELECT p.id, p.brand_id, p.name, p.price, p.currency, p.is_available, c.is_active AS category_active
      INTO v_product
      FROM public.products p
      JOIN public.categories c ON c.id = p.category_id AND c.brand_id = p.brand_id
     WHERE p.id = v_product_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'PRODUCT_NOT_FOUND: One or more items are no longer available.' USING ERRCODE = 'P0001';
    END IF;

    IF v_product.brand_id IS DISTINCT FROM p_brand_id THEN
      RAISE EXCEPTION 'CROSS_BRAND_ITEM: Each order can only include items from one brand.' USING ERRCODE = 'P0001';
    END IF;

    IF NOT v_product.category_active THEN
      RAISE EXCEPTION 'CATEGORY_INACTIVE: "%" is currently unavailable.', v_product.name USING ERRCODE = 'P0001';
    END IF;

    IF NOT v_product.is_available THEN
      RAISE EXCEPTION 'SOLD_OUT: "%" is currently sold out.', v_product.name USING ERRCODE = 'P0001';
    END IF;

    IF v_order_currency IS NULL THEN
      v_order_currency := v_product.currency;
    ELSIF v_order_currency IS DISTINCT FROM v_product.currency THEN
      RAISE EXCEPTION 'MIXED_CURRENCY: Items with different currencies cannot be combined.' USING ERRCODE = 'P0001';
    END IF;

    v_line_total := pg_catalog.round(v_product.price * v_quantity, 2);
    v_subtotal := pg_catalog.round(v_subtotal + v_line_total, 2);

    v_prepared_items := v_prepared_items || pg_catalog.jsonb_build_object(
      'product_id', v_product.id,
      'product_name_snapshot', v_product.name,
      'unit_price_snapshot', v_product.price,
      'currency', v_product.currency,
      'quantity', v_quantity,
      'line_total', v_line_total
    );

    v_response_items := v_response_items || pg_catalog.jsonb_build_object(
      'productId', v_product.id,
      'name', v_product.name,
      'unitPrice', v_product.price,
      'quantity', v_quantity,
      'lineTotal', v_line_total
    );
  END LOOP;

  IF v_order_currency = 'PKR' THEN
    v_delivery_fee := GREATEST(COALESCE(p_delivery_fee_pkr, 0), 0);
  ELSE
    v_delivery_fee := GREATEST(COALESCE(p_delivery_fee_usd, 0), 0);
  END IF;

  v_delivery_fee := pg_catalog.round(v_delivery_fee, 2);
  v_total := pg_catalog.round(v_subtotal + v_delivery_fee, 2);

  INSERT INTO public.orders (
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
    tracking_token_hash
  )
  VALUES (
    p_brand_id,
    p_customer_id,
    pg_catalog.btrim(p_customer_name),
    pg_catalog.btrim(p_customer_phone),
    NULLIF(pg_catalog.btrim(COALESCE(p_customer_email, '')), ''),
    pg_catalog.btrim(p_delivery_address),
    pg_catalog.btrim(p_delivery_city),
    NULLIF(pg_catalog.btrim(COALESCE(p_notes, '')), ''),
    'cod',
    'unpaid',
    'pending',
    v_order_currency,
    v_subtotal,
    v_delivery_fee,
    v_total,
    p_tracking_token_hash
  )
  RETURNING * INTO v_order;

  INSERT INTO public.order_items (
    order_id,
    product_id,
    product_name_snapshot,
    unit_price_snapshot,
    currency,
    quantity,
    line_total
  )
  SELECT
    v_order.id,
    (elem ->> 'product_id')::uuid,
    elem ->> 'product_name_snapshot',
    (elem ->> 'unit_price_snapshot')::numeric(10, 2),
    elem ->> 'currency',
    (elem ->> 'quantity')::integer,
    (elem ->> 'line_total')::numeric(10, 2)
  FROM pg_catalog.jsonb_array_elements(v_prepared_items) AS elem;

  INSERT INTO public.order_status_history (
    order_id,
    previous_status,
    new_status,
    changed_by,
    note
  )
  VALUES (
    v_order.id,
    NULL,
    'pending',
    p_customer_id,
    'Order placed (Cash on Delivery).'
  );

  RETURN pg_catalog.jsonb_build_object(
    'orderNumber', v_order.order_number,
    'brandName', v_brand_name,
    'currency', v_order.currency,
    'subtotal', v_order.subtotal,
    'deliveryFee', v_order.delivery_fee,
    'total', v_order.total,
    'paymentMethod', v_order.payment_method,
    'paymentStatus', v_order.payment_status,
    'status', v_order.status,
    'items', v_response_items,
    'createdAt', v_order.created_at
  );
END;
$$;

-- Strictly private RPC: NOT callable by anon or authenticated clients
REVOKE ALL ON FUNCTION public.create_cod_order(uuid, uuid, text, text, text, text, text, text, text, numeric, numeric, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_cod_order(uuid, uuid, text, text, text, text, text, text, text, numeric, numeric, jsonb) TO service_role;

-- ----------------------------------------------------------------------------
-- 9. Supabase Realtime Publication (Idempotent & RLS-Protected)
-- ----------------------------------------------------------------------------
-- Because RLS is enabled on both tables, Realtime postgres_changes events are
-- delivered only to authorized admins (and authenticated customers for their
-- own orders). Anonymous users never receive private order events.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_publication WHERE pubname = 'supabase_realtime'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = 'orders'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = 'order_status_history'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.order_status_history;
    END IF;
  END IF;
END;
$$;

COMMIT;
