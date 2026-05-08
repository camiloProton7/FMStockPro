-- =============================================================================
-- StockPro - Auth & RBAC Migration
-- feat: add auth system with role-based access control
-- =============================================================================

-- 1. Add pos_operator to user_role enum
DO $$
BEGIN
    ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'pos_operator';
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- 2. Update handle_new_user to set default role as 'pos_operator'
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, avatar_url, role)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.email),
        NEW.raw_user_meta_data ->> 'avatar_url',
        COALESCE(
            (NEW.raw_user_meta_data ->> 'role')::user_role,
            'pos_operator'::user_role
        )
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Helper: Returns the user_role of the authenticated user
CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS user_role
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

-- 4. Helper: Returns true if the user has admin role
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'admin'
    );
$$;

-- =============================================================================
-- INSERT policies
-- =============================================================================

CREATE POLICY "Categories insert by warehouse"
    ON public.categories FOR INSERT TO authenticated
    WITH CHECK (public.can_access_warehouse(warehouse_id));

CREATE POLICY "Products insert for authenticated"
    ON public.products FOR INSERT TO authenticated
    WITH CHECK (true);

CREATE POLICY "Inventory insert by warehouse"
    ON public.inventory FOR INSERT TO authenticated
    WITH CHECK (public.can_access_warehouse(warehouse_id));

CREATE POLICY "Customers insert for authenticated"
    ON public.customers FOR INSERT TO authenticated
    WITH CHECK (true);

CREATE POLICY "Sales insert by warehouse"
    ON public.sales FOR INSERT TO authenticated
    WITH CHECK (public.can_access_warehouse(pos_warehouse_id));

CREATE POLICY "Sale items insert via parent sale"
    ON public.sale_items FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.id = sale_items.sale_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

CREATE POLICY "Payments insert via parent sale"
    ON public.payments FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.id = payments.sale_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

CREATE POLICY "Payment splits insert via parent payment"
    ON public.payment_splits FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.payments p
            JOIN public.sales s ON s.id = p.sale_id
            WHERE p.id = payment_splits.payment_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

CREATE POLICY "Credits insert via parent sale"
    ON public.credits FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.id = credits.sale_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

CREATE POLICY "Credit payments insert via parent credit"
    ON public.credit_payments FOR INSERT TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.credits c
            JOIN public.sales s ON s.id = c.sale_id
            WHERE c.id = credit_payments.credit_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

CREATE POLICY "Transfers insert from accessible warehouse"
    ON public.inventory_transfers FOR INSERT TO authenticated
    WITH CHECK (public.can_access_warehouse(from_warehouse_id));

CREATE POLICY "Defect products insert by warehouse"
    ON public.defect_products FOR INSERT TO authenticated
    WITH CHECK (public.can_access_warehouse(warehouse_id));

-- =============================================================================
-- UPDATE policies
-- =============================================================================

CREATE POLICY "Admins can update any profile"
    ON public.profiles FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

CREATE POLICY "Categories update by warehouse"
    ON public.categories FOR UPDATE TO authenticated
    USING (public.can_access_warehouse(warehouse_id))
    WITH CHECK (public.can_access_warehouse(warehouse_id));

CREATE POLICY "Products update for authenticated"
    ON public.products FOR UPDATE TO authenticated
    USING (true) WITH CHECK (true);

CREATE POLICY "Inventory update by warehouse"
    ON public.inventory FOR UPDATE TO authenticated
    USING (public.can_access_warehouse(warehouse_id))
    WITH CHECK (public.can_access_warehouse(warehouse_id));

CREATE POLICY "Customers update for authenticated"
    ON public.customers FOR UPDATE TO authenticated
    USING (true) WITH CHECK (true);

CREATE POLICY "Sales update by warehouse"
    ON public.sales FOR UPDATE TO authenticated
    USING (public.can_access_warehouse(pos_warehouse_id))
    WITH CHECK (public.can_access_warehouse(pos_warehouse_id));

CREATE POLICY "Sale items update via parent sale"
    ON public.sale_items FOR UPDATE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.id = sale_items.sale_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.id = sale_items.sale_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

CREATE POLICY "Payments update via parent sale"
    ON public.payments FOR UPDATE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.id = payments.sale_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.id = payments.sale_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

CREATE POLICY "Credits update via parent sale"
    ON public.credits FOR UPDATE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.id = credits.sale_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.id = credits.sale_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

CREATE POLICY "Transfers update by accessible warehouse"
    ON public.inventory_transfers FOR UPDATE TO authenticated
    USING (
        public.can_access_warehouse(from_warehouse_id)
        OR public.can_access_warehouse(to_warehouse_id)
    )
    WITH CHECK (
        public.can_access_warehouse(from_warehouse_id)
        OR public.can_access_warehouse(to_warehouse_id)
    );

CREATE POLICY "Defect products update by warehouse"
    ON public.defect_products FOR UPDATE TO authenticated
    USING (public.can_access_warehouse(warehouse_id))
    WITH CHECK (public.can_access_warehouse(warehouse_id));

-- =============================================================================
-- DELETE policies
-- =============================================================================

CREATE POLICY "Admins can delete profiles"
    ON public.profiles FOR DELETE TO authenticated
    USING (public.is_admin());

CREATE POLICY "Categories delete by warehouse"
    ON public.categories FOR DELETE TO authenticated
    USING (public.can_access_warehouse(warehouse_id));

CREATE POLICY "Products delete for admins"
    ON public.products FOR DELETE TO authenticated
    USING (public.is_admin());

CREATE POLICY "Inventory delete by warehouse"
    ON public.inventory FOR DELETE TO authenticated
    USING (public.can_access_warehouse(warehouse_id));

CREATE POLICY "Customers delete for admins"
    ON public.customers FOR DELETE TO authenticated
    USING (public.is_admin());

CREATE POLICY "Sales delete by warehouse"
    ON public.sales FOR DELETE TO authenticated
    USING (public.can_access_warehouse(pos_warehouse_id));

CREATE POLICY "Sale items delete via parent sale"
    ON public.sale_items FOR DELETE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.id = sale_items.sale_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

CREATE POLICY "Payments delete via parent sale"
    ON public.payments FOR DELETE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.id = payments.sale_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

CREATE POLICY "Payment splits delete via parent payment"
    ON public.payment_splits FOR DELETE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.payments p
            JOIN public.sales s ON s.id = p.sale_id
            WHERE p.id = payment_splits.payment_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

CREATE POLICY "Credits delete via parent sale"
    ON public.credits FOR DELETE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.sales s
            WHERE s.id = credits.sale_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

CREATE POLICY "Credit payments delete via parent credit"
    ON public.credit_payments FOR DELETE TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.credits c
            JOIN public.sales s ON s.id = c.sale_id
            WHERE c.id = credit_payments.credit_id
              AND public.can_access_warehouse(s.pos_warehouse_id)
        )
    );

CREATE POLICY "Transfers delete by accessible warehouse"
    ON public.inventory_transfers FOR DELETE TO authenticated
    USING (
        public.can_access_warehouse(from_warehouse_id)
        OR public.can_access_warehouse(to_warehouse_id)
    );

CREATE POLICY "Defect products delete by warehouse"
    ON public.defect_products FOR DELETE TO authenticated
    USING (public.can_access_warehouse(warehouse_id));

-- =============================================================================
-- Seed: satellite warehouses
-- =============================================================================
INSERT INTO public.warehouses (name, type)
VALUES
    ('Satélite Norte', 'satellite'),
    ('Satélite Sur', 'satellite')
ON CONFLICT (name) DO NOTHING;
