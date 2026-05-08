"use client";

import { useState, useEffect, useCallback } from "react";
import { getDefects, repairDefect, discardDefect, type DefectRow } from "@/app/pos/actions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

const statusLabels: Record<string, string> = {
  pending: "Pendiente", repaired: "Reparado", discarded: "Descartado",
};
const statusColors: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300",
  repaired: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
  discarded: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
};

export default function DefectsPage() {
  const [defects, setDefects] = useState<DefectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("pending");
  const [repairTarget, setRepairTarget] = useState<DefectRow | null>(null);
  const [discardTarget, setDiscardTarget] = useState<DefectRow | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [toast, setToast] = useState<{msg:string;type:"success"|"error"}|null>(null);

  const showToast = useCallback((msg: string, type: "success"|"error") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const loadDefects = useCallback(async () => {
    setLoading(true);
    try {
      const status = activeTab === "all" ? undefined : (activeTab as any);
      setDefects(await getDefects(status));
    } catch { showToast("Error al cargar novedades", "error"); }
    finally { setLoading(false); }
  }, [activeTab, showToast]);

  useEffect(() => { loadDefects(); }, [loadDefects]);

  const handleRepair = async () => {
    if (!repairTarget) return;
    setActionLoading(true);
    const r = await repairDefect(repairTarget.id);
    setActionLoading(false); setRepairTarget(null);
    if (r.success) { showToast(`✅ "${repairTarget.product_name}" reparado y reintegrado al stock`, "success"); loadDefects(); }
    else { showToast(r.error ?? "Error al reparar", "error"); }
  };

  const handleDiscard = async () => {
    if (!discardTarget) return;
    setActionLoading(true);
    const r = await discardDefect(discardTarget.id);
    setActionLoading(false); setDiscardTarget(null);
    if (r.success) { showToast(`🗑️ "${discardTarget.product_name}" descartado`, "success"); loadDefects(); }
    else { showToast(r.error ?? "Error al descartar", "error"); }
  };

  const pendingCount = defects.filter(d => d.status === "pending").length;
  const showWarehouse = defects.length > 0 && new Set(defects.map(d => d.warehouse_name)).size > 1;
  const cols = showWarehouse ? 5 : 4;

  const renderTable = (pendingOnly: boolean) => {
    const rows = pendingOnly ? defects.filter(d => d.status === "pending") : defects;
    return (
      <div className="rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-800">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Producto</th>
                {showWarehouse && <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Bodega</th>}
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Motivo</th>
                {!pendingOnly && <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Estado</th>}
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Fecha</th>
                {pendingOnly && <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-800 bg-white dark:bg-gray-900">
              {loading ? (
                <tr><td colSpan={cols} className="px-6 py-12 text-center text-sm text-gray-400">Cargando...</td></tr>
              ) : rows.length > 0 ? (
                rows.map(d => (
                  <tr key={d.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <p className="font-medium text-gray-900 dark:text-gray-100">{d.product_name}</p>
                      <p className="text-xs text-gray-500">SKU: {d.product_sku}</p>
                    </td>
                    {showWarehouse && (
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {d.warehouse_name}{d.warehouse_type === "main" && <span className="ml-1 text-[10px] text-purple-600 dark:text-purple-400">(Principal)</span>}
                      </td>
                    )}
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400 max-w-xs truncate">{d.reason}</td>
                    {!pendingOnly && (
                      <td className="px-6 py-4 whitespace-nowrap text-center">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusColors[d.status] ?? ""}`}>{statusLabels[d.status] ?? d.status}</span>
                        {d.status === "repaired" && d.repaired_at && <p className="mt-1 text-[10px] text-gray-400">{new Date(d.repaired_at).toLocaleDateString("es-CO")}</p>}
                        {d.status === "discarded" && d.discarded_at && <p className="mt-1 text-[10px] text-gray-400">{new Date(d.discarded_at).toLocaleDateString("es-CO")}</p>}
                      </td>
                    )}
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                      {new Date(d.created_at).toLocaleDateString("es-CO", { day:"2-digit", month:"2-digit", year:"2-digit", hour:"2-digit", minute:"2-digit" })}
                    </td>
                    {pendingOnly && (
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                        <div className="flex items-center justify-end gap-2">
                          <Button size="sm" variant="outline" className="text-green-600 border-green-200 hover:bg-green-50 dark:text-green-400 dark:border-green-800 dark:hover:bg-green-950" onClick={() => setRepairTarget(d)} disabled={actionLoading}>🔧 Reparar</Button>
                          <Button size="sm" variant="outline" className="text-red-600 border-red-200 hover:bg-red-50 dark:text-red-400 dark:border-red-800 dark:hover:bg-red-950" onClick={() => setDiscardTarget(d)} disabled={actionLoading}>🗑️ Descartar</Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              ) : (
                <tr><td colSpan={cols} className="px-6 py-12 text-center text-sm text-gray-400">{pendingOnly ? "✅ No hay novedades pendientes." : "No hay novedades registradas."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div className={"fixed top-16 right-4 z-50 rounded-lg px-4 py-3 text-sm font-medium shadow-lg animate-in fade-in slide-in-from-top-2 " + (toast.type === "success" ? "bg-green-600 text-white" : "bg-red-600 text-white")}>
          {toast.msg}
        </div>
      )}
      <div>
        <h2 className="text-2xl font-semibold text-gray-900 dark:text-gray-100">⚠️ Novedades</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Productos con defectos reportados desde el POS.{" "}
          {showWarehouse ? "Ves novedades de todas las bodegas (acceso principal)." : "Solo ves novedades de tu bodega."}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-yellow-600 dark:text-yellow-400">⏳ Pendientes</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold text-gray-900 dark:text-gray-100">{pendingCount}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-green-600 dark:text-green-400">🔧 Reparados</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold text-gray-900 dark:text-gray-100">{defects.filter(d => d.status === "repaired").length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-red-600 dark:text-red-400">🗑️ Descartados</CardTitle></CardHeader><CardContent><p className="text-3xl font-bold text-gray-900 dark:text-gray-100">{defects.filter(d => d.status === "discarded").length}</p></CardContent></Card>
      </div>
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v ?? "pending")}>
        <TabsList>
          <TabsTrigger value="pending">Pendientes ({defects.filter(d => d.status === "pending").length})</TabsTrigger>
          <TabsTrigger value="all">Historial ({defects.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="pending" className="mt-4">{renderTable(true)}</TabsContent>
        <TabsContent value="all" className="mt-4">{renderTable(false)}</TabsContent>
      </Tabs>

      <Dialog open={!!repairTarget} onOpenChange={open => !open && setRepairTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>🔧 Confirmar reparación</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-gray-600 dark:text-gray-400">¿Confirmás que <span className="font-medium">{repairTarget?.product_name}</span> (SKU: {repairTarget?.product_sku}) fue reparado?</p>
            <p className="text-xs text-gray-500">Se reintegrará +1 unidad al stock de <span className="font-medium">{repairTarget?.warehouse_name}</span>.</p>
            <Separator />
            <p className="text-sm italic text-gray-500">&ldquo;{repairTarget?.reason}&rdquo;</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRepairTarget(null)} disabled={actionLoading}>Cancelar</Button>
            <Button onClick={handleRepair} disabled={actionLoading}>{actionLoading ? "Reparando..." : "✅ Confirmar reparación"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!discardTarget} onOpenChange={open => !open && setDiscardTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>🗑️ Confirmar descarte</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-gray-600 dark:text-gray-400">¿Estás seguro de descartar <span className="font-medium">{discardTarget?.product_name}</span> (SKU: {discardTarget?.product_sku})?</p>
            <p className="text-xs text-red-600 dark:text-red-400 font-medium">⚠️ Esta acción es permanente. El producto quedará en el historial como descartado y no volverá al inventario.</p>
            <Separator />
            <p className="text-sm italic text-gray-500">&ldquo;{discardTarget?.reason}&rdquo;</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDiscardTarget(null)} disabled={actionLoading}>Cancelar</Button>
            <Button variant="destructive" onClick={handleDiscard} disabled={actionLoading}>{actionLoading ? "Descartando..." : "🗑️ Confirmar descarte"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
