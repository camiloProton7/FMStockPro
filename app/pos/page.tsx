"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import {
  finalizeSale,
  registerDefect,
  getWarehouseProducts,
  getTodaysSales,
  type CartItem,
  type CustomerData,
  type PaymentSplit,
} from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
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
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

// ---------- Types ----------
type Product = {
  inventoryId: string;
  productId: string;
  sku: string;
  name: string;
  price: number;
  stock: number;
};

type ActiveSale = {
  id: string;
  label: string;
  items: CartItem[];
  customer: CustomerData | null;
  paymentMethod: "cash" | "card" | "transfer" | "nequi" | "mixed" | null;
  paymentSplits: PaymentSplit[];
};

type TodaySale = {
  id: string;
  total: number;
  status: string;
  created_at: string;
  customers: { name: string; doc_type: string; doc_number: string }[] | null;
  sale_items: {
    quantity: number;
    unit_price: number;
    products: { name: string; sku: string }[] | null;
  }[];
};

let tabCounter = 1;

export default function POSPage() {
  // Products & search
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);

  // Active sales (tabs)
  const [activeSales, setActiveSales] = useState<ActiveSale[]>([
    { id: "tab-1", label: "Venta 1", items: [], customer: null, paymentMethod: null, paymentSplits: [] },
  ]);
  const [activeTabId, setActiveTabId] = useState("tab-1");

  // Dialogs
  const [showPayment, setShowPayment] = useState(false);
  const [showCustomer, setShowCustomer] = useState(false);
  const [showDefect, setShowDefect] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [defectProduct, setDefectProduct] = useState<Product | null>(null);
  const [defectReason, setDefectReason] = useState("");

  // Customer form state
  const [customerForm, setCustomerForm] = useState<CustomerData>({
    name: "", docType: "CC", docNumber: "", phone: "", email: "",
  });

  // Payment form state
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card" | "transfer" | "nequi" | "mixed">("cash");
  const [mixedSplits, setMixedSplits] = useState<PaymentSplit[]>([
    { method: "cash", amount: 0 },
    { method: "card", amount: 0 },
  ]);

  // History
  const [todaySales, setTodaySales] = useState<TodaySale[]>([]);

  // Feedback
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Current active sale
  const activeSale = activeSales.find((s) => s.id === activeTabId) ?? activeSales[0];

  // Toast helper
  const showToast = useCallback((msg: string, type: "success" | "error") => {
    setToast({ msg, type });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  }, []);

  // Search products
  const searchProducts = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const results = await getWarehouseProducts(q);
      setProducts(results);
    } catch {
      showToast("Error al buscar productos", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  // Debounced search
  const searchRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSearchChange = useCallback((val: string) => {
    setSearch(val);
    if (searchRef.current) clearTimeout(searchRef.current);
    searchRef.current = setTimeout(() => searchProducts(val), 300);
  }, [searchProducts]);

  // Initial load
  useEffect(() => { searchProducts(""); }, [searchProducts]);

  // Cart helpers
  const updateCart = (saleId: string, items: CartItem[]) => {
    setActiveSales((prev) => prev.map((s) => s.id === saleId ? { ...s, items } : s));
  };

  const addToCart = (product: Product) => {
    const items = [...activeSale.items];
    const existing = items.find((i) => i.productId === product.productId);
    if (existing) {
      if (existing.quantity < product.stock) {
        existing.quantity += 1;
      }
    } else {
      items.push({
        productId: product.productId,
        sku: product.sku,
        name: product.name,
        price: product.price,
        quantity: 1,
      });
    }
    updateCart(activeSale.id, items);
  };

  const removeFromCart = (productId: string) => {
    updateCart(activeSale.id, activeSale.items.filter((i) => i.productId !== productId));
  };

  const updateQuantity = (productId: string, delta: number) => {
    const stock = products.find((p) => p.productId === productId)?.stock ?? 999;
    updateCart(
      activeSale.id,
      activeSale.items.map((i) => {
        if (i.productId !== productId) return i;
        const qty = Math.max(1, Math.min(stock, i.quantity + delta));
        return { ...i, quantity: qty };
      }),
    );
  };

  const cartTotal = activeSale.items.reduce((s, i) => s + i.price * i.quantity, 0);
  const cartCount = activeSale.items.reduce((s, i) => s + i.quantity, 0);

  // Tab management
  const addNewSale = () => {
    tabCounter += 1;
    const newSale: ActiveSale = {
      id: `tab-${tabCounter}`,
      label: `Venta ${tabCounter}`,
      items: [],
      customer: null,
      paymentMethod: null,
      paymentSplits: [],
    };
    setActiveSales((prev) => [...prev, newSale]);
    setActiveTabId(newSale.id);
  };

  const closeSaleTab = (saleId: string) => {
    if (activeSales.length <= 1) return;
    setActiveSales((prev) => {
      const next = prev.filter((s) => s.id !== saleId);
      if (activeTabId === saleId) {
        setActiveTabId(next[0]?.id ?? "");
      }
      return next;
    });
  };

  // Checkout flow: step 1 → customer, step 2 → payment
  const startCheckout = () => {
    if (activeSale.items.length === 0) {
      showToast("Agregá productos al carrito", "error");
      return;
    }
    setCustomerForm({ name: "", docType: "CC", docNumber: "", phone: "", email: "" });
    setShowCustomer(true);
  };

  const confirmCustomer = () => {
    if (!customerForm.name.trim() || !customerForm.docNumber.trim()) {
      showToast("Nombre y documento son obligatorios", "error");
      return;
    }
    setActiveSales((prev) =>
      prev.map((s) => (s.id === activeSale.id ? { ...s, customer: { ...customerForm } } : s)),
    );
    setShowCustomer(false);
    // Reset payment form
    setPaymentMethod("cash");
    setMixedSplits([
      { method: "cash", amount: 0 },
      { method: "card", amount: 0 },
    ]);
    setShowPayment(true);
  };

  const finalizeCurrentSale = async () => {
    if (!activeSale.customer) {
      showToast("Faltan datos del cliente", "error");
      return;
    }

    if (paymentMethod === "mixed") {
      const totalSplit = mixedSplits.reduce((s, sp) => s + sp.amount, 0);
      if (Math.abs(totalSplit - cartTotal) > 0.01) {
        showToast("La suma de los pagos mixtos debe igualar el total", "error");
        return;
      }
    }

    const result = await finalizeSale(
      activeSale.items,
      activeSale.customer,
      paymentMethod,
      paymentMethod === "mixed" ? mixedSplits.filter((s) => s.amount > 0) : undefined,
    );

    if (result.success) {
      showToast(`✅ Venta #${result.saleId?.slice(0, 8)} registrada`, "success");
      // Clear current cart
      updateCart(activeSale.id, []);
      setActiveSales((prev) =>
        prev.map((s) =>
          s.id === activeSale.id
            ? { ...s, customer: null, paymentMethod: null, paymentSplits: [] }
            : s,
        ),
      );
      setShowPayment(false);
      // Refresh products
      searchProducts(search);
    } else {
      showToast(result.error ?? "Error al finalizar venta", "error");
    }
  };

  // Defect product
  const openDefect = (product: Product) => {
    setDefectProduct(product);
    setDefectReason("");
    setShowDefect(true);
  };

  const confirmDefect = async () => {
    if (!defectProduct || !defectReason.trim()) {
      showToast("Describí la novedad", "error");
      return;
    }
    const result = await registerDefect(defectProduct.productId, defectReason);
    if (result.success) {
      showToast("Producto registrado como novedad", "success");
      setShowDefect(false);
      searchProducts(search);
    } else {
      showToast(result.error ?? "Error al registrar novedad", "error");
    }
  };

  // Load sales history
  const loadHistory = async () => {
    const sales = await getTodaysSales();
    setTodaySales(sales);
    setShowHistory(true);
  };

  // ===================================================================
  //  RENDER
  // ===================================================================
  return (
    <div className="flex h-full flex-col">
      {/* Toast */}
      {toast && (
        <div
          className={cn(
            "fixed top-16 right-4 z-50 rounded-lg px-4 py-3 text-sm font-medium shadow-lg animate-in fade-in slide-in-from-top-2",
            toast.type === "success"
              ? "bg-green-600 text-white"
              : "bg-red-600 text-white",
          )}
        >
          {toast.msg}
        </div>
      )}

      {/* Active sales tabs */}
      <div className="flex shrink-0 items-center border-b bg-white px-4 dark:border-gray-800 dark:bg-gray-900">
        <div className="flex flex-1 items-center gap-1 overflow-x-auto py-1">
          {activeSales.map((sale) => (
            <div
              key={sale.id}
              className={cn(
                "group flex shrink-0 items-center gap-1.5 rounded-t-lg border border-b-0 px-3 py-1.5 text-sm font-medium transition cursor-pointer",
                sale.id === activeTabId
                  ? "border-gray-200 bg-gray-50 text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
                  : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200",
              )}
              onClick={() => setActiveTabId(sale.id)}
            >
              <span>{sale.label}</span>
              {sale.items.length > 0 && (
                <Badge variant="secondary" className="h-5 px-1 text-[10px]">
                  {sale.items.reduce((s, i) => s + i.quantity, 0)}
                </Badge>
              )}
              {activeSales.length > 1 && (
                <button
                  className="ml-1 rounded-full p-0.5 opacity-0 hover:bg-gray-200 group-hover:opacity-100 dark:hover:bg-gray-700"
                  onClick={(e) => { e.stopPropagation(); closeSaleTab(sale.id); }}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
        <Button variant="ghost" size="sm" onClick={addNewSale} className="ml-2 shrink-0">
          + Nueva venta
        </Button>
      </div>

      {/* Main content: 2-column layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: product search + list */}
        <div className="flex w-[45%] flex-col border-r dark:border-gray-800">
          <div className="shrink-0 border-b p-3 dark:border-gray-800">
            <Input
              placeholder="Buscar por nombre o SKU..."
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full"
            />
          </div>
          <ScrollArea className="flex-1">
            <div className="p-2 space-y-1">
              {loading && <p className="p-4 text-center text-sm text-gray-500">Buscando...</p>}
              {!loading && products.length === 0 && (
                <p className="p-4 text-center text-sm text-gray-500">
                  {search ? "No se encontraron productos" : "No hay productos con stock"}
                </p>
              )}
              {products.map((p) => (
                <div
                  key={p.productId}
                  className="flex items-center justify-between rounded-lg border p-3 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-900"
                >
                  <div className="flex-1 min-w-0 mr-2">
                    <p className="text-sm font-medium truncate">{p.name}</p>
                    <p className="text-xs text-gray-500">SKU: {p.sku} · Stock: {p.stock}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-semibold">${p.price.toLocaleString("es-CO")}</span>
                    <Button size="sm" variant="outline" onClick={() => addToCart(p)}>+</Button>
                    <Button size="sm" variant="ghost" className="text-red-500 hover:text-red-700" onClick={() => openDefect(p)} title="Producto con novedad">⚠</Button>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>

        {/* Right: cart */}
        <div className="flex w-[55%] flex-col">
          <div className="flex items-center justify-between border-b p-3 dark:border-gray-800">
            <h2 className="font-semibold text-lg">{activeSale.label}</h2>
            {activeSale.customer && (
              <Badge variant="outline" className="text-xs">
                {activeSale.customer.name} · {activeSale.customer.docType} {activeSale.customer.docNumber}
              </Badge>
            )}
          </div>
          <ScrollArea className="flex-1">
            <div className="p-3 space-y-2">
              {activeSale.items.length === 0 ? (
                <p className="py-12 text-center text-sm text-gray-400">
                  El carrito está vacío. Buscá productos y agregalos.
                </p>
              ) : (
                activeSale.items.map((item) => {
                  const stock = products.find((p) => p.productId === item.productId)?.stock ?? 0;
                  return (
                    <div key={item.productId} className="flex items-center justify-between rounded-lg border p-3 dark:border-gray-800">
                      <div className="flex-1 min-w-0 mr-2">
                        <p className="text-sm font-medium truncate">{item.name}</p>
                        <p className="text-xs text-gray-500">SKU: {item.sku}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => updateQuantity(item.productId, -1)}>−</Button>
                        <span className="w-8 text-center text-sm font-mono tabular-nums">{item.quantity}</span>
                        <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => updateQuantity(item.productId, 1)} disabled={item.quantity >= stock}>+</Button>
                        <span className="w-20 text-right text-sm font-semibold">${(item.price * item.quantity).toLocaleString("es-CO")}</span>
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-red-400 hover:text-red-600" onClick={() => removeFromCart(item.productId)}>✕</Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </ScrollArea>
          <div className="shrink-0 border-t p-4 space-y-3 dark:border-gray-800">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Ítems:</span>
              <span className="font-mono font-medium">{cartCount}</span>
            </div>
            <div className="flex justify-between text-lg font-bold">
              <span>Total:</span>
              <span className="font-mono">${cartTotal.toLocaleString("es-CO")}</span>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={loadHistory}>📋 Historial del día</Button>
              <Button className="flex-1" size="lg" disabled={activeSale.items.length === 0} onClick={startCheckout}>
                💰 Cobrar (${cartTotal.toLocaleString("es-CO")})
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* =========== DIALOGS =========== */}

      {/* Customer data dialog */}
      <Dialog open={showCustomer} onOpenChange={setShowCustomer}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Datos del cliente</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="c-name">Nombre completo *</Label>
              <Input id="c-name" value={customerForm.name} onChange={(e) => setCustomerForm((f) => ({ ...f, name: e.target.value }))} placeholder="Nombre del cliente" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label htmlFor="c-doctype">Tipo doc</Label>
                <Select value={customerForm.docType} onValueChange={(v) => setCustomerForm((f) => ({ ...f, docType: v ?? "CC" }))}>
                  <SelectTrigger id="c-doctype"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CC">CC</SelectItem>
                    <SelectItem value="NIT">NIT</SelectItem>
                    <SelectItem value="CE">CE</SelectItem>
                    <SelectItem value="PP">PP</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="c-docnum">Número *</Label>
                <Input id="c-docnum" value={customerForm.docNumber} onChange={(e) => setCustomerForm((f) => ({ ...f, docNumber: e.target.value }))} placeholder="123456789" />
              </div>
            </div>
            <div>
              <Label htmlFor="c-phone">Teléfono</Label>
              <Input id="c-phone" value={customerForm.phone} onChange={(e) => setCustomerForm((f) => ({ ...f, phone: e.target.value }))} placeholder="3001234567" />
            </div>
            <div>
              <Label htmlFor="c-email">Correo</Label>
              <Input id="c-email" type="email" value={customerForm.email} onChange={(e) => setCustomerForm((f) => ({ ...f, email: e.target.value }))} placeholder="cliente@correo.com" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCustomer(false)}>Cancelar</Button>
            <Button onClick={confirmCustomer}>Continuar al pago</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Defect product dialog */}
      <Dialog open={showDefect} onOpenChange={setShowDefect}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Producto con novedad</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {defectProduct && (
              <p className="text-sm">
                <span className="font-medium">{defectProduct.name}</span> (SKU: {defectProduct.sku})
              </p>
            )}
            <div>
              <Label htmlFor="defect-reason">Motivo de la novedad *</Label>
              <Textarea id="defect-reason" value={defectReason} onChange={(e) => setDefectReason(e.target.value)} placeholder="Describí el problema: dañado, vencido, averiado, etc." rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDefect(false)}>Cancelar</Button>
            <Button variant="destructive" onClick={confirmDefect}>Registrar novedad</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Sales history dialog */}
      <Dialog open={showHistory} onOpenChange={setShowHistory}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>📋 Historial de ventas del día</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh]">
            {todaySales.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-400">No hay ventas registradas hoy.</p>
            ) : (
              <div className="space-y-3">
                {todaySales.map((sale) => (
                  <Card key={sale.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-sm">{sale.customers?.[0]?.name ?? "Sin cliente"}</CardTitle>
                        <Badge variant={sale.status === "paid" ? "default" : "secondary"}>
                          {sale.status === "paid" ? "Pagada" : sale.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-gray-500">
                        {new Date(sale.created_at).toLocaleTimeString("es-CO")} · {sale.customers?.[0]?.doc_type} {sale.customers?.[0]?.doc_number}
                      </p>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-1">
                        {sale.sale_items?.map((si, i) => (
                          <li key={i} className="flex justify-between text-xs">
                            <span>{si.quantity}x {si.products?.[0]?.name ?? "—"}</span>
                            <span className="font-mono">${(si.unit_price * si.quantity).toLocaleString("es-CO")}</span>
                          </li>
                        ))}
                      </ul>
                      <Separator className="my-2" />
                      <p className="text-right text-sm font-bold">Total: ${sale.total.toLocaleString("es-CO")}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* Payment dialog */}
      <Dialog open={showPayment} onOpenChange={setShowPayment}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Método de pago</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-gray-500">
              Total a pagar: <span className="font-bold text-gray-900 dark:text-gray-100">${cartTotal.toLocaleString("es-CO")}</span>
            </p>
            <div>
              <Label>Método</Label>
              <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as typeof paymentMethod)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">💵 Efectivo</SelectItem>
                  <SelectItem value="transfer">🏦 Transferencia</SelectItem>
                  <SelectItem value="card">💳 Tarjeta</SelectItem>
                  <SelectItem value="nequi">📱 Nequi</SelectItem>
                  <SelectItem value="mixed">🔀 Mixto</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {paymentMethod === "mixed" && (
              <div className="space-y-3 rounded-lg border p-3 dark:border-gray-700">
                <p className="text-sm font-medium">Dividir pago</p>
                {mixedSplits.map((split, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Select value={split.method} onValueChange={(v) => {
                      const next = [...mixedSplits];
                      next[idx] = { ...next[idx], method: v as PaymentSplit["method"] };
                      setMixedSplits(next);
                    }}>
                      <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cash">Efectivo</SelectItem>
                        <SelectItem value="card">Tarjeta</SelectItem>
                        <SelectItem value="transfer">Transferencia</SelectItem>
                        <SelectItem value="nequi">Nequi</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input type="number" className="flex-1" placeholder="Monto" value={split.amount || ""} onChange={(e) => {
                      const next = [...mixedSplits];
                      next[idx] = { ...next[idx], amount: Number(e.target.value) };
                      setMixedSplits(next);
                    }} />
                    {mixedSplits.length > 1 && (
                      <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0 text-red-400" onClick={() => setMixedSplits(mixedSplits.filter((_, i) => i !== idx))}>✕</Button>
                    )}
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={() => setMixedSplits([...mixedSplits, { method: "cash", amount: 0 }])}>
                  + Agregar método
                </Button>
                <p className="text-xs text-gray-500">
                  Suma parcial: ${mixedSplits.reduce((s, sp) => s + sp.amount, 0).toLocaleString("es-CO")}
                  {" / "}Total: ${cartTotal.toLocaleString("es-CO")}
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPayment(false)}>Cancelar</Button>
            <Button onClick={finalizeCurrentSale}>Confirmar pago</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
