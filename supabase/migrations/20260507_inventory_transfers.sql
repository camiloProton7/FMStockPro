-- =============================================================================
-- Inventory Transfers - Complete RLS + Inventory Adjustment
-- feat: implement inventory transfer system between warehouses
-- =============================================================================

-- 1. Add tracking columns to inventory_transfers
ALTER TABLE public.inventory_transfers
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ;

-- 2. INSERT policy: any authenticated user can create a transfer
--    (application layer validates warehouse access)
CREATE POLICY "Authenticated users can create transfers"
  ON public.inventory_transfers FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- 3. UPDATE policy: users can update transfers where they belong to
--    the source or destination warehouse (or are admin/main)
CREATE POLICY "Users can update transfers for their warehouse"
  ON public.inventory_transfers FOR UPDATE
  TO authenticated
  USING (
    public.can_access_warehouse(from_warehouse_id)
    OR public.can_access_warehouse(to_warehouse_id)
  )
  WITH CHECK (
    public.can_access_warehouse(from_warehouse_id)
    OR public.can_access_warehouse(to_warehouse_id)
  );

-- 4. DELETE policy: same as update (admin/main or involved warehouses)
CREATE POLICY "Users can delete transfers for their warehouse"
  ON public.inventory_transfers FOR DELETE
  TO authenticated
  USING (
    public.can_access_warehouse(from_warehouse_id)
    OR public.can_access_warehouse(to_warehouse_id)
  );

-- =============================================================================
-- 5. Atomic function: process transfer receipt
--    Called when a satellite confirms reception.
--    Subtracts from source warehouse, adds to destination warehouse,
--    and marks the transfer as completed.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.process_transfer_receipt(p_transfer_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_transfer    public.inventory_transfers%ROWTYPE;
  v_src_qty     INTEGER;
  v_dst_row     public.inventory%ROWTYPE;
BEGIN
  -- Lock the transfer row to prevent concurrent receipt
  SELECT * INTO v_transfer
  FROM public.inventory_transfers
  WHERE id = p_transfer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transfer not found: %', p_transfer_id;
  END IF;

  IF v_transfer.status NOT IN ('pending', 'in_transit') THEN
    RAISE EXCEPTION 'Transfer % is in status ''%'' — can only receive pending or in_transit transfers.',
      p_transfer_id, v_transfer.status;
  END IF;

  -- Check source warehouse has enough stock
  SELECT quantity INTO v_src_qty
  FROM public.inventory
  WHERE product_id = v_transfer.product_id
    AND warehouse_id = v_transfer.from_warehouse_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Source warehouse has no inventory record for this product.';
  END IF;

  IF v_src_qty < v_transfer.quantity THEN
    RAISE EXCEPTION 'Insufficient stock in source warehouse: need %, have %.',
      v_transfer.quantity, v_src_qty;
  END IF;

  -- Deduct from source
  UPDATE public.inventory
  SET quantity = quantity - v_transfer.quantity
  WHERE product_id = v_transfer.product_id
    AND warehouse_id = v_transfer.from_warehouse_id;

  -- Upsert into destination (add quantity)
  INSERT INTO public.inventory (product_id, warehouse_id, quantity, min_stock)
  VALUES (
    v_transfer.product_id,
    v_transfer.to_warehouse_id,
    v_transfer.quantity,
    5
  )
  ON CONFLICT (product_id, warehouse_id)
  DO UPDATE SET quantity = public.inventory.quantity + v_transfer.quantity;

  -- Mark transfer as completed
  UPDATE public.inventory_transfers
  SET status = 'completed',
      received_at = now()
  WHERE id = p_transfer_id;
END;
$$;

-- =============================================================================
-- 6. Validate and cancel function (restores stock if in_transit and cancelled)
--    For simplicity, we only adjust inventory on "completed".
--    Cancelling a pending/in_transit transfer does NOT adjust inventory
--    (stock was never deducted at creation — it's deducted at receipt).
-- =============================================================================
