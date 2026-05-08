"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  createTransfer,
  markInTransit,
  confirmReceipt,
  cancelTransfer,
} from "@/lib/transfers/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

type TransferRow = {
  id: string;
  from_warehouse_id: string;
  to_warehouse_id: string;
  product_id: string;
  quantity: number;
  status: "pending" | "in_transit" | "completed" | "cancelled";
  created_by: string | null;
  received_at: string | null;
  created_at: string;
  products?: { name: string } | null;
  from_wh?: { name: string; type: string } | null;
  to_wh?: { name: string; type: string } | null;
};

type Warehouse = {
  id: string;
  name: string;
  type: "main" | "satellite";
};

type InventoryProduct = {
  id: string;
  product_id: string;
  quantity: number;
  products: { id: string; sku: string; name: string } | null;
};

type Profile = {
  role: string;
  warehouse_id: string | null;
  warehouses?: { name: string; type: "main" | "satellite" } | null;
} | null;

const statusLabels: Record<string, string> = {
  pending: "Pendiente",
  in_transit: "En transito",
  completed: "Recibido",
  cancelled: "Cancelado",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
        status === "completed"
          ? "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300"
          : status === "in_transit"
            ? "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300"
            : status === "cancelled"
              ? "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300"
              : "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300",
      )}
    >
      {statusLabels[status] ?? status}
    </span>
  );
}

export default function TransfersPage() {
  const supabase = createClient();

  const [transfers, setTransfers] = useState<TransferRow[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [profile, setProfile] = useState<Profile>(null);
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [fromWh, setFromWh] = useState("");
  const [toWh, setToWh] = useState("");
  const [selectedProduct, setSelectedProduct] = useState("");
  const [quantity, setQuantity] = useState("");
  const [srcProducts, setSrcProducts] = useState<InventoryProduct[]>([]);

  const [toast, setToast] = useState<{
    msg: string;
    type: "success" | "error";
  } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string, type: "success" | "error") => {
    setToast({ msg, type });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    let profile: Profile = null;
    if (user) {
      const { data: p } = await supabase
        .from("profiles")
        .select("role, warehouse_id, warehouses(name, type)")
        .eq("id", user.id)
        .single();
      profile = (p as unknown as Profile) ?? null;
    }
    setProfile(profile);
    const { data: whs } = await supabase
      .from("warehouses").select("*").order("type", { ascending: false });
    setWarehouses((whs ?? []) as unknown as Warehouse[]);
    const { data: trs } = await supabase
      .from("inventory_transfers")
      .select("*, products(name), from_wh:warehouses!inventory_transfers_from_warehouse_id_fkey(name, type), to_wh:warehouses!inventory_transfers_to_warehouse_id_fkey(name, type)")
      .order("created_at", { ascending: false }).limit(50);
    setTransfers((trs ?? []) as unknown as TransferRow[]);
    setLoading(false);
  }, [supabase]);

  useEffect(() => { loadData(); }, [loadData]);

  const loadSourceProducts = useCallback(async (warehouseId: string) => {
    if (!warehouseId) { setSrcProducts([]); return; }
    const { data } = await supabase
      .from("inventory")
      .select("id, product_id, quantity, products(id, sku, name)")
      .eq("warehouse_id", warehouseId).gt("quantity", 0)
      .order("quantity", { ascending: false });
    setSrcProducts((data ?? []).map((row: any) => ({
      id: row.id, product_id: row.product_id, quantity: row.quantity,
      products: row.products
        ? { id: row.products.id, sku: row.products.sku, name: row.products.name }
        : null,
    })));
  }, [supabase]);

  useEffect(() => { loadSourceProducts(fromWh); }, [fromWh, loadSourceProducts]);

  const handleCreate = async () => {
    if (!fromWh || !toWh || !selectedProduct || !quantity) {
      showToast("Todos los campos son obligatorios", "error"); return;
    }
    if (fromWh === toWh) {
      showToast("Origen y destino no pueden ser iguales", "error"); return;
    }
    const formData = new FormData();
    formData.append("from_warehouse_id", fromWh);
    formData.append("to_warehouse_id", toWh);
    formData.append("product_id", selectedProduct);
    formData.append("quantity", quantity);
    const result = await createTransfer(formData);
    if (result.error) {
      showToast(result.error, "error");
    } else {
      showToast("Traslado creado exitosamente", "success");
      setShowCreate(false);
      setFromWh(""); setToWh(""); setSelectedProduct(""); setQuantity("");
      setSrcProducts([]);
      await loadData();
    }
  };

  const handleMarkInTransit = async (id: string) => {
    const result = await markInTransit(id);
    if (result.error) showToast(result.error, "error");
    else { showToast("Traslado en transito", "success"); await loadData(); }
  };

  const handleConfirmReceipt = async (id: string) => {
    const result = await confirmReceipt(id);
    if (result.error) showToast(result.error, "error");
    else { showToast("Recepcion confirmada. Inventario actualizado.", "success"); await loadData(); }
  };

  const handleCancel = async (id: string) => {
    const result = await cancelTransfer(id);
    if (result.error) showToast(result.error, "error");
    else { showToast("Traslado cancelado", "success"); await loadData(); }
  };

  const isMainOrAdmin = profile?.role === "admin" || profile?.warehouses?.type === "main";
  const canCreateTransfer = isMainOrAdmin && !!profile?.warehouse_id;

  const canMarkInTransit = (t: TransferRow) =>
    isMainOrAdmin && t.status === "pending" && t.from_warehouse_id === profile?.warehouse_id;

  const canConfirmReceipt = (t: TransferRow) =>
    (t.status === "pending" || t.status === "in_transit") && t.to_warehouse_id === profile?.warehouse_id;

  const canCancel = (t: TransferRow) =>
    (isMainOrAdmin || t.to_warehouse_id === profile?.warehouse_id) &&
    t.status !== "completed" && t.status !== "cancelled";

  return (
    <div className="space-y-6">
      {toast && (
        <div className={cn(
          "fixed top-16 right-4 z-50 rounded-lg px-4 py-3 text-sm font-medium shadow-lg",
          toast.type === "success" ? "bg-green-600 text-white" : "bg-red-600 text-white"
        )}>
          {toast.msg}
        </div>
      )}

      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold text-gray-900 dark:text-gray-100">Traslados</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {isMainOrAdmin
              ? "Vista completa de todos los traslados entre bodegas."
              : "Ves solo traslados de tu bodega satelite."}
          </p>
        </div>
        {canCreateTransfer && (
          <Button onClick={() => setShowCreate(true)}>+ Nuevo traslado</Button>
        )}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-800">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Producto</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Origen</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Destino</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Cantidad</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Estado</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-800 bg-white dark:bg-gray-900">
              {loading ? (
                <tr><td colSpan={6} className="px-6 py-12 text-center text-sm text-gray-500">Cargando traslados...</td></tr>
              ) : transfers.length === 0 ? (
                <tr><td colSpan={6} className="px-6 py-12 text-center text-sm text-gray-500">No hay traslados registrados.</td></tr>
              ) : (
                transfers.map((t) => (
                  <tr key={t.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-gray-100">{t.products?.name ?? "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                      {t.from_wh?.name ?? "—"}
                      {t.from_wh?.type === "main" && <span className="ml-1 text-[10px] text-purple-600">(Principal)</span>}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                      {t.to_wh?.name ?? "—"}
                      {t.to_wh?.type === "satellite" && <span className="ml-1 text-[10px] text-blue-600">(Satelite)</span>}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-right font-mono text-gray-900 dark:text-gray-100">{t.quantity}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-center"><StatusBadge status={t.status} /></td>
                    <td className="px-4 py-3 whitespace-nowrap text-center">
                      <div className="flex items-center justify-center gap-1">
                        {canMarkInTransit(t) && (
                          <Button size="sm" variant="outline" className="text-xs h-7" onClick={() => handleMarkInTransit(t.id)}>En transito</Button>
                        )}
                        {canConfirmReceipt(t) && (
                          <Button size="sm" variant="default" className="text-xs h-7 bg-green-600 hover:bg-green-700" onClick={() => handleConfirmReceipt(t.id)}>Recibir</Button>
                        )}
                        {canCancel(t) && (
                          <Button size="sm" variant="ghost" className="text-xs h-7 text-red-500 hover:text-red-700" onClick={() => handleCancel(t.id)}>Cancelar</Button>
                        )}
                        {t.status === "completed" && t.received_at && (
                          <span className="text-[10px] text-gray-400">
                            {new Date(t.received_at).toLocaleDateString("es-CO", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nuevo traslado</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Bodega origen</Label>
              <Select value={fromWh} onValueChange={(v) => setFromWh(v ?? "")}>
                <SelectTrigger><SelectValue placeholder="Selecciona origen..." /></SelectTrigger>
                <SelectContent>
                  {warehouses.filter(w => w.type === "main").map(w => (
                    <SelectItem key={w.id} value={w.id}>{w.name} (Principal)</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Bodega destino</Label>
              <Select value={toWh} onValueChange={(v) => setToWh(v ?? "")}>
                <SelectTrigger><SelectValue placeholder="Selecciona destino..." /></SelectTrigger>
                <SelectContent>
                  {warehouses.filter(w => w.type === "satellite").map(w => (
                    <SelectItem key={w.id} value={w.id}>{w.name} (Satelite)</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Producto</Label>
              <Select value={selectedProduct} onValueChange={(v) => setSelectedProduct(v ?? "")} disabled={!fromWh || srcProducts.length === 0}>
                <SelectTrigger>
                  <SelectValue placeholder={!fromWh ? "Primero elige origen" : srcProducts.length === 0 ? "Sin stock disponible" : "Selecciona producto..."} />
                </SelectTrigger>
                <SelectContent>
                  {srcProducts.map(p => (
                    <SelectItem key={p.product_id} value={p.product_id}>
                      {p.products?.name ?? "—"} ({p.products?.sku ?? "—"}) — {p.quantity} uds
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedProduct && (
                <p className="mt-1 text-xs text-gray-500">
                  Stock disponible: {srcProducts.find(p => p.product_id === selectedProduct)?.quantity ?? 0} uds
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="tr-qty">Cantidad a trasladar</Label>
              <Input id="tr-qty" type="number" min={1} value={quantity} onChange={e => setQuantity(e.target.value)} placeholder="Ingresa cantidad..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowCreate(false); setFromWh(""); setToWh(""); setSelectedProduct(""); setQuantity(""); }}>Cancelar</Button>
            <Button onClick={handleCreate}>Crear traslado</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
