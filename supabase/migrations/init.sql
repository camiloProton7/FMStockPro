-- =============================================================================
-- FMStockPro — Initial Database Schema
-- Inventory & Stock Management System
-- =============================================================================

-- ── Extensions ────────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ── Enums ─────────────────────────────────────────────────────────────────────
CREATE TYPE user_role AS ENUM ('admin', 'manager', 'operator', 'viewer');
CREATE TYPE movement_type AS ENUM ('in', 'out', 'adjustment', 'transfer');
CREATE TYPE order_status AS ENUM ('draft', 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled');
CREATE TYPE order_type AS ENUM ('purchase', 'sale');

-- ── Profiles (extends auth.users) ─────────────────────────────────────────────
CREATE TABLE public.profiles (
    id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name   TEXT NOT NULL,
    avatar_url  TEXT,
    role        user_role NOT NULL DEFAULT 'viewer',
    phone       TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Categories ────────────────────────────────────────────────────────────────
CREATE TABLE public.categories (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name        TEXT NOT NULL UNIQUE,
    description TEXT,
    parent_id   UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Suppliers ─────────────────────────────────────────────────────────────────
CREATE TABLE public.suppliers (
    id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name         TEXT NOT NULL,
    contact_name TEXT,
    email        TEXT,
    phone        TEXT,
    address      TEXT,
    tax_id       TEXT,
    notes        TEXT,
    is_active    BOOLEAN NOT NULL DEFAULT true,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Warehouses / Locations ────────────────────────────────────────────────────
CREATE TABLE public.warehouses (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name        TEXT NOT NULL UNIQUE,
    code        TEXT NOT NULL UNIQUE,
    address     TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT true,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Products ──────────────────────────────────────────────────────────────────
CREATE TABLE public.products (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sku             TEXT NOT NULL UNIQUE,
    name            TEXT NOT NULL,
    description     TEXT,
    category_id     UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    supplier_id     UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
    unit            TEXT NOT NULL DEFAULT 'unit',
    unit_price      NUMERIC(12, 4) NOT NULL DEFAULT 0,
    cost_price      NUMERIC(12, 4) NOT NULL DEFAULT 0,
    min_stock       INTEGER NOT NULL DEFAULT 0,
    max_stock       INTEGER NOT NULL DEFAULT 0,
    barcode         TEXT UNIQUE,
    image_url       TEXT,
    is_active       BOOLEAN NOT NULL DEFAULT true,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_products_category ON public.products(category_id);
CREATE INDEX idx_products_supplier ON public.products(supplier_id);
CREATE INDEX idx_products_sku ON public.products(sku);
CREATE INDEX idx_products_barcode ON public.products(barcode);

-- ── Inventory (current stock per product + warehouse) ─────────────────────────
CREATE TABLE public.inventory (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id      UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    warehouse_id    UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
    quantity        INTEGER NOT NULL DEFAULT 0,
    reserved        INTEGER NOT NULL DEFAULT 0,
    available       INTEGER GENERATED ALWAYS AS (quantity - reserved) STORED,
    last_counted_at TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE(product_id, warehouse_id)
);

CREATE INDEX idx_inventory_product ON public.inventory(product_id);
CREATE INDEX idx_inventory_warehouse ON public.inventory(warehouse_id);

-- ── Stock Movements (audit trail) ─────────────────────────────────────────────
CREATE TABLE public.stock_movements (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id      UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    warehouse_id    UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
    movement_type   movement_type NOT NULL,
    quantity        INTEGER NOT NULL,
    reference_type  TEXT,
    reference_id    UUID,
    notes           TEXT,
    performed_by    UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_movements_product ON public.stock_movements(product_id);
CREATE INDEX idx_movements_warehouse ON public.stock_movements(warehouse_id);
CREATE INDEX idx_movements_date ON public.stock_movements(created_at);

-- ── Customers ─────────────────────────────────────────────────────────────────
CREATE TABLE public.customers (
    id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name         TEXT NOT NULL,
    contact_name TEXT,
    email        TEXT,
    phone        TEXT,
    address      TEXT,
    tax_id       TEXT,
    notes        TEXT,
    is_active    BOOLEAN NOT NULL DEFAULT true,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── Orders ────────────────────────────────────────────────────────────────────
CREATE TABLE public.orders (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_number    TEXT NOT NULL UNIQUE,
    order_type      order_type NOT NULL,
    status          order_status NOT NULL DEFAULT 'draft',
    customer_id     UUID REFERENCES public.customers(id) ON DELETE SET NULL,
    supplier_id     UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
    warehouse_id    UUID REFERENCES public.warehouses(id) ON DELETE SET NULL,
    total_amount    NUMERIC(14, 4) NOT NULL DEFAULT 0,
    notes           TEXT,
    created_by      UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    confirmed_at    TIMESTAMPTZ,
    shipped_at      TIMESTAMPTZ,
    delivered_at    TIMESTAMPTZ,
    cancelled_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT chk_order_type_customer CHECK (
        (order_type = 'sale' AND customer_id IS NOT NULL) OR
        (order_type = 'purchase')
    ),
    CONSTRAINT chk_order_type_supplier CHECK (
        (order_type = 'purchase' AND supplier_id IS NOT NULL) OR
        (order_type = 'sale')
    )
);

CREATE INDEX idx_orders_customer ON public.orders(customer_id);
CREATE INDEX idx_orders_supplier ON public.orders(supplier_id);
CREATE INDEX idx_orders_status ON public.orders(status);
CREATE INDEX idx_orders_date ON public.orders(created_at);

-- ── Order Items ───────────────────────────────────────────────────────────────
CREATE TABLE public.order_items (
    id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id     UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    product_id   UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
    quantity     INTEGER NOT NULL CHECK (quantity > 0),
    unit_price   NUMERIC(12, 4) NOT NULL,
    total_price  NUMERIC(14, 4) GENERATED ALWAYS AS (quantity * unit_price) STORED,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_order_items_order ON public.order_items(order_id);
CREATE INDEX idx_order_items_product ON public.order_items(product_id);

-- =============================================================================
-- RLS (Row Level Security)
-- =============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

-- Profiles: users can read all, but only update their own
CREATE POLICY "Profiles are viewable by authenticated users"
    ON public.profiles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can update their own profile"
    ON public.profiles FOR UPDATE TO authenticated
    USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Categories: all authenticated users can read
CREATE POLICY "Categories are viewable by authenticated users"
    ON public.categories FOR SELECT TO authenticated USING (true);

-- Suppliers: all authenticated users can read
CREATE POLICY "Suppliers are viewable by authenticated users"
    ON public.suppliers FOR SELECT TO authenticated USING (true);

-- Warehouses: all authenticated users can read
CREATE POLICY "Warehouses are viewable by authenticated users"
    ON public.warehouses FOR SELECT TO authenticated USING (true);

-- Products: all authenticated users can read
CREATE POLICY "Products are viewable by authenticated users"
    ON public.products FOR SELECT TO authenticated USING (true);

-- Inventory: all authenticated users can read
CREATE POLICY "Inventory is viewable by authenticated users"
    ON public.inventory FOR SELECT TO authenticated USING (true);

-- Stock Movements: all authenticated users can read
CREATE POLICY "Stock movements are viewable by authenticated users"
    ON public.stock_movements FOR SELECT TO authenticated USING (true);

-- Customers: all authenticated users can read
CREATE POLICY "Customers are viewable by authenticated users"
    ON public.customers FOR SELECT TO authenticated USING (true);

-- Orders: all authenticated users can read
CREATE POLICY "Orders are viewable by authenticated users"
    ON public.orders FOR SELECT TO authenticated USING (true);

-- Order Items: all authenticated users can read
CREATE POLICY "Order items are viewable by authenticated users"
    ON public.order_items FOR SELECT TO authenticated USING (true);

-- =============================================================================
-- Triggers: auto-update updated_at
-- =============================================================================
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_categories_updated_at
    BEFORE UPDATE ON public.categories
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_suppliers_updated_at
    BEFORE UPDATE ON public.suppliers
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_warehouses_updated_at
    BEFORE UPDATE ON public.warehouses
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_products_updated_at
    BEFORE UPDATE ON public.products
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_inventory_updated_at
    BEFORE UPDATE ON public.inventory
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_customers_updated_at
    BEFORE UPDATE ON public.customers
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_orders_updated_at
    BEFORE UPDATE ON public.orders
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =============================================================================
-- Trigger: auto-insert profile on signup
-- =============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, avatar_url)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.email),
        NEW.raw_user_meta_data ->> 'avatar_url'
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();