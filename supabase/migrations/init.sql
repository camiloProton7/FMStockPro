-- =============================================================================
-- StockPro - Complete Database Schema (POS + Inventory)
-- feat: add complete database schema for StockPro
-- =============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
CREATE TYPE user_role      AS ENUM ('admin', 'manager', 'operator', 'viewer');
CREATE TYPE warehouse_type AS ENUM ('main', 'satellite');
CREATE TYPE sale_status    AS ENUM ('pending', 'paid', 'credit');
CREATE TYPE payment_method AS ENUM ('cash', 'card', 'transfer', 'nequi', 'mixed');
CREATE TYPE credit_status  AS ENUM ('active', 'paid');
CREATE TYPE transfer_status AS ENUM ('pending', 'in_transit', 'completed', 'cancelled');
CREATE TYPE defect_status  AS ENUM ('pending', 'repaired', 'discarded');

-- 1. Warehouses
CREATE TABLE public.warehouses (
    id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name       TEXT NOT NULL UNIQUE,
    type       warehouse_type NOT NULL DEFAULT 'satellite',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Profiles (extends auth.users, references warehouses)
CREATE TABLE public.profiles (
    id           UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name    TEXT NOT NULL,
    avatar_url   TEXT,
    role         user_role NOT NULL DEFAULT 'viewer',
    phone        TEXT,
    warehouse_id UUID REFERENCES public.warehouses(id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Categories
CREATE TABLE public.categories (
    id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name         TEXT NOT NULL,
    warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE(name, warehouse_id)
);

CREATE INDEX idx_categories_warehouse ON public.categories(warehouse_id);

-- 3. Products
CREATE TABLE public.products (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sku         TEXT NOT NULL UNIQUE,
    name        TEXT NOT NULL,
    description TEXT,
    price       NUMERIC(12, 2) NOT NULL DEFAULT 0,
    cost        NUMERIC(12, 2) NOT NULL DEFAULT 0,
    category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_products_category ON public.products(category_id);
CREATE INDEX idx_products_sku      ON public.products(sku);

-- 4. Inventory (stock per product + warehouse)
CREATE TABLE public.inventory (
    id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id   UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
    quantity     INTEGER NOT NULL DEFAULT 0,
    min_stock    INTEGER NOT NULL DEFAULT 5,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE(product_id, warehouse_id)
);

CREATE INDEX idx_inventory_product   ON public.inventory(product_id);
CREATE INDEX idx_inventory_warehouse ON public.inventory(warehouse_id);

-- 5. Customers
CREATE TABLE public.customers (
    id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name       TEXT NOT NULL,
    doc_type   TEXT NOT NULL DEFAULT 'CC',
    doc_number TEXT NOT NULL,
    phone      TEXT,
    email      TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE(doc_type, doc_number)
);

CREATE INDEX idx_customers_doc ON public.customers(doc_type, doc_number);

-- 6. Sales (POS transactions)
CREATE TABLE public.sales (
    id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    pos_warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
    customer_id      UUID REFERENCES public.customers(id) ON DELETE SET NULL,
    total            NUMERIC(14, 2) NOT NULL DEFAULT 0,
    status           sale_status NOT NULL DEFAULT 'pending',
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_sales_warehouse ON public.sales(pos_warehouse_id);
CREATE INDEX idx_sales_customer  ON public.sales(customer_id);
CREATE INDEX idx_sales_status    ON public.sales(status);
CREATE INDEX idx_sales_date      ON public.sales(created_at);

-- 7. Sale Items
CREATE TABLE public.sale_items (
    id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sale_id    UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
    quantity   INTEGER NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(12, 2) NOT NULL,
    subtotal   NUMERIC(14, 2) GENERATED ALWAYS AS (quantity * unit_price) STORED
);

CREATE INDEX idx_sale_items_sale    ON public.sale_items(sale_id);
CREATE INDEX idx_sale_items_product ON public.sale_items(product_id);

-- 8. Payments
CREATE TABLE public.payments (
    id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sale_id    UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
    method     payment_method NOT NULL,
    amount     NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    reference  TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_payments_sale ON public.payments(sale_id);

-- 9. Payment Splits (for mixed payments)
CREATE TABLE public.payment_splits (
    id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
    method     payment_method NOT NULL,
    amount     NUMERIC(14, 2) NOT NULL CHECK (amount > 0),

    CONSTRAINT chk_split_not_mixed CHECK (method != 'mixed')
);

CREATE INDEX idx_payment_splits_payment ON public.payment_splits(payment_id);

-- 10. Credits
CREATE TABLE public.credits (
    id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sale_id      UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
    customer_id  UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
    total_amount NUMERIC(14, 2) NOT NULL CHECK (total_amount > 0),
    remaining    NUMERIC(14, 2) NOT NULL,
    status       credit_status NOT NULL DEFAULT 'active',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_credits_sale     ON public.credits(sale_id);
CREATE INDEX idx_credits_customer ON public.credits(customer_id);
CREATE INDEX idx_credits_status   ON public.credits(status);

-- 11. Credit Payments
CREATE TABLE public.credit_payments (
    id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    credit_id  UUID NOT NULL REFERENCES public.credits(id) ON DELETE CASCADE,
    amount     NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    method     payment_method NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_credit_payments_credit ON public.credit_payments(credit_id);

-- 12. Inventory Transfers (between warehouses)
CREATE TABLE public.inventory_transfers (
    id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    from_warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
    to_warehouse_id   UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
    product_id        UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
    quantity          INTEGER NOT NULL CHECK (quantity > 0),
    status            transfer_status NOT NULL DEFAULT 'pending',
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT chk_different_warehouses CHECK (from_warehouse_id != to_warehouse_id)
);

CREATE INDEX idx_transfers_from    ON public.inventory_transfers(from_warehouse_id);
CREATE INDEX idx_transfers_to      ON public.inventory_transfers(to_warehouse_id);
CREATE INDEX idx_transfers_product ON public.inventory_transfers(product_id);
CREATE INDEX idx_transfers_status  ON public.inventory_transfers(status);

-- 13. Defect Products
CREATE TABLE public.defect_products (
    id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    product_id   UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
    warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
    reason       TEXT NOT NULL,
    status       defect_status NOT NULL DEFAULT 'pending',
    repaired_at  TIMESTAMPTZ,
    discarded_at TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_defect_product   ON public.defect_products(product_id);
CREATE INDEX idx_defect_warehouse ON public.defect_products(warehouse_id);
CREATE INDEX idx_defect_status    ON public.defect_products(status);

-- =============================================================================
-- RLS Helper Functions
-- =============================================================================

-- Returns the warehouse_id associated with the authenticated user
CREATE OR REPLACE FUNCTION public.get_user_warehouse_id()
RETURNS UUID
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT warehouse_id
    FROM public.profiles
    WHERE id = auth.uid()
    LIMIT 1;
$$;

-- Returns true if the user belongs to a main warehouse (can see all data)
CREATE OR REPLACE FUNCTION public.is_main_warehouse_user()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles p
        JOIN public.warehouses w ON w.id = p.warehouse_id
        WHERE p.id = auth.uid()
          AND w.type = 'main'
    );
$$;

-- Helper: checks if the user can access a given warehouse_id
CREATE OR REPLACE FUNCTION public.can_access_warehouse(wid UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT public.is_main_warehouse_user()
        OR (public.get_user_warehouse_id() = wid);
$$;

-- =============================================================================
-- RLS Enable (all tables)
-- =============================================================================
ALTER TABLE public.profiles            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouses          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_splits      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credits             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_payments     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.defect_products     ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- RLS Policies
-- =============================================================================

-- Profiles: users can read all, but only update their own
CREATE POLICY "Profiles are viewable by authenticated users"
    ON public.profiles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users can update their own profile"
    ON public.profiles FOR UPDATE TO authenticated
    USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Warehouses: all authenticated users can see all warehouses
CREATE POLICY "Warehouses are viewable by authenticated users"
    ON public.warehouses FOR SELECT TO authenticated USING (true);

-- Categories: main sees all; satellite sees its own
CREATE POLICY "Categories visibility by warehouse"
    ON public.categories FOR SELECT TO authenticated
    USING (public.can_access_warehouse(warehouse_id));

-- Products: global visibility (shared catalog)
CREATE POLICY "Products are viewable by authenticated users"
    ON public.products FOR SELECT TO authenticated USING (true);

-- Inventory: main sees all; satellite sees its own
CREATE POLICY "Inventory visibility by warehouse"
    ON public.inventory FOR SELECT TO authenticated
    USING (public.can_access_warehouse(warehouse_id));

-- Customers: shared customer base
CREATE POLICY "Customers are viewable by authenticated users"
    ON public.customers FOR SELECT TO authenticated USING (true);

-- Sales: main sees all; satellite sees its own
CREATE POLICY "Sales visibility by warehouse"
    ON public.sales FOR SELECT TO authenticated
    USING (public.can_access_warehouse(pos_warehouse_id));

-- Sale Items: visibility follows parent sale
CREATE POLICY "Sale items visibility via parent sale"
    ON public.sale_items FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.id = sale_items.sale_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

-- Payments: visibility follows parent sale
CREATE POLICY "Payments visibility via parent sale"
    ON public.payments FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.id = payments.sale_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

-- Payment Splits: visibility follows parent payment
CREATE POLICY "Payment splits visibility via parent payment"
    ON public.payment_splits FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.payments p
            JOIN public.sales s ON s.id = p.sale_id
            WHERE p.id = payment_splits.payment_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

-- Credits: visibility follows parent sale
CREATE POLICY "Credits visibility via parent sale"
    ON public.credits FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.id = credits.sale_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

-- Credit Payments: visibility follows parent credit
CREATE POLICY "Credit payments visibility via parent credit"
    ON public.credit_payments FOR SELECT TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.credits c
            JOIN public.sales s ON s.id = c.sale_id
            WHERE c.id = credit_payments.credit_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

-- Inventory Transfers: satellite sees transfers to/from its warehouse
CREATE POLICY "Transfers visibility by warehouse"
    ON public.inventory_transfers FOR SELECT TO authenticated
    USING (
        public.can_access_warehouse(from_warehouse_id)
        OR public.can_access_warehouse(to_warehouse_id)
    );

-- Defect Products: main sees all; satellite sees its own
CREATE POLICY "Defect products visibility by warehouse"
    ON public.defect_products FOR SELECT TO authenticated
    USING (public.can_access_warehouse(warehouse_id));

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

-- =============================================================================
-- Trigger: update credit remaining & status on credit payment
-- =============================================================================
CREATE OR REPLACE FUNCTION public.update_credit_on_payment()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE public.credits
    SET remaining = remaining - NEW.amount,
        status    = CASE WHEN (remaining - NEW.amount) <= 0
                         THEN 'paid'::credit_status
                         ELSE status
                    END
    WHERE id = NEW.credit_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER trg_credit_payment_insert
    AFTER INSERT ON public.credit_payments
    FOR EACH ROW EXECUTE FUNCTION public.update_credit_on_payment();

-- =============================================================================
-- Trigger: auto-update inventory.updated_at on quantity/min_stock change
-- =============================================================================
CREATE OR REPLACE FUNCTION public.touch_inventory_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER trg_inventory_touch
    BEFORE UPDATE OF quantity, min_stock ON public.inventory
    FOR EACH ROW EXECUTE FUNCTION public.touch_inventory_updated_at();

-- =============================================================================
-- Seed Data: default main warehouse
-- =============================================================================
INSERT INTO public.warehouses (name, type)
VALUES ('Bodega Principal', 'main')
ON CONFLICT (name) DO NOTHING;
