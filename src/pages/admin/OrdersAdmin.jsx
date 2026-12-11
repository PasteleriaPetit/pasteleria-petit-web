import React, { useEffect, useState, useMemo } from "react";
import { db } from "../../lib/firebase";
import { useAuth } from "../../auth/AuthProvider";
import { Link } from "react-router-dom";
import {
  collection,
  onSnapshot,
  doc,
  updateDoc,
  orderBy,
  query,
  limit,
  serverTimestamp,
} from "firebase/firestore";
import { toast } from "react-toastify";
import { mxn } from "../../utils/money";

const STATUS_OPTIONS = [
  { value: "paid", label: "Pagado (Confirmado)" },
  { value: "preparing", label: "En preparación" },
  { value: "delivered", label: "Entregado" },
  { value: "pending_payment", label: "Pendiente de pago" },
  { value: "cancelled", label: "Cancelado" },
];

export default function OrdersAdmin() {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);

  // Filtros y paginación
  const [filterMode, setFilterMode] = useState("paid_or_alert"); // Por defecto muestra los pagados y alertas
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const ORDERS_PER_PAGE = 10;

  useEffect(() => {
    const colRef = collection(db, "orders");
    const q = query(colRef, orderBy("createdAt", "desc"), limit(50));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setOrders(docs);
        setLoading(false);
      },
      (err) => {
        console.error("Error cargando órdenes:", err);
        toast.error("No se pudieron cargar las órdenes");
        setLoading(false);
      }
    );

    return () => unsub();
  }, []);

  // Contadores rápidos para alertas
  const alertCount = useMemo(() => {
    return orders.filter(
      (o) =>
        (o.status === "paid" || o.payment?.status === "paid") &&
        o.shipday?.status !== "created"
    ).length;
  }, [orders]);

  // Cambiar estado interno del pedido
  const handleStatusChange = async (orderId, newStatus) => {
    try {
      await updateDoc(doc(db, "orders", orderId), {
        status: newStatus,
        updatedAt: serverTimestamp(),
      });
      toast.success("Estado actualizado");
    } catch (err) {
      console.error(err);
      toast.error("No se pudo actualizar el estado");
    }
  };

  // BARRERA OPERATIVA: Confirmar pago manual y/o reintentar envío a Shipday
  const handleForceConfirmAndShipday = async (order, isManualConfirm = false) => {
    try {
      setProcessingId(order.id);
      let idToken = "";
      if (user) {
        idToken = await user.getIdToken(true);
      }

      const payload = {
        orderId: order.id,
        netpayOrderId:
          order.payment?.netpayOrderId ||
          order.payment?.transactionId ||
          `MANUAL-${Date.now()}`,
        transactionTokenId:
          order.payment?.transactionTokenId || `ADMIN-${order.orderNumber || order.id}`,
        responseCode: "00",
        authCode: order.payment?.authCode || "MANUAL",
        rawStatus: isManualConfirm ? "manual_admin_confirm" : "retry_shipday",
      };

      const res = await fetch("/api/netpay/confirm-payment", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: idToken ? `Bearer ${idToken}` : "",
        },
        body: JSON.stringify(payload),
      });

      const result = await res.json();

      if (!res.ok || !result.ok) {
        throw new Error(result.message || result.error || "No se pudo procesar la orden.");
      }

      if (result.shipday?.status === "created") {
        toast.success(`✅ Orden enviada a Shipday (ID: ${result.shipday.orderId})`);
      } else {
        toast.warning(
          `⚠️ Pago marcado, pero Shipday reportó: ${result.shipday?.error || "Error de conexión"}`
        );
      }
    } catch (err) {
      console.error("Error en acción manual:", err);
      toast.error(`❌ ${err.message}`);
    } finally {
      setProcessingId(null);
    }
  };

  const formatDate = (ts) => {
    try {
      if (!ts) return "-";
      const d = ts.toDate ? ts.toDate() : new Date(ts);
      return d.toLocaleString("es-MX", {
        dateStyle: "short",
        timeStyle: "short",
      });
    } catch {
      return "-";
    }
  };

  // Filtrado combinado
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const isPaid = o.status === "paid" || o.payment?.status === "paid";
      const isActiveStatus = ["paid", "preparing", "delivered"].includes(o.status);
      const hasShipdayIssue = isPaid && o.shipday?.status !== "created";

      // 1. Filtro por pestaña
      if (filterMode === "shipday_alert" && !hasShipdayIssue) return false;
      if (filterMode === "paid_or_alert" && !isActiveStatus && !isPaid) return false;
      if (filterMode === "unpaid" && (isActiveStatus || isPaid)) return false;

      // 2. Filtro por buscador
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const matchOrderNum = (o.orderNumber || o.id || "").toLowerCase().includes(q);
        const matchName = (o.customer?.name || "").toLowerCase().includes(q);
        const matchPhone = (o.customer?.phone || "").toLowerCase().includes(q);
        return matchOrderNum || matchName || matchPhone;
      }

      return true;
    });
  }, [orders, filterMode, searchTerm]);

  const totalPages = Math.ceil(filteredOrders.length / ORDERS_PER_PAGE);
  const paginatedOrders = filteredOrders.slice(
    (currentPage - 1) * ORDERS_PER_PAGE,
    currentPage * ORDERS_PER_PAGE
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [filterMode, searchTerm]);

  return (
    <main className="bg-cream min-h-[calc(100vh-80px)] pt-[96px] px-4 sm:px-6 lg:px-12 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-3xl text-wine">
            Monitor de Pedidos · Admin
          </h1>
          <p className="text-sm text-wineDark/70">
            Control de entregas a domicilio, pagos NetPay y despacho a Shipday.
          </p>
        </div>

        {alertCount > 0 && (
          <button
            type="button"
            onClick={() => setFilterMode("shipday_alert")}
            className="bg-red text-white px-4 py-2 rounded-xl text-sm font-bold shadow-md animate-pulse flex items-center gap-2 self-start"
          >
            <span>⚠️ {alertCount} pedido(s) pagado(s) sin Shipday</span>
          </button>
        )}
      </div>

      <section className="bg-white border border-rose/30 rounded-2xl p-4 sm:p-6 shadow-sm">
        {/* CONTROLES: Pestañas + Buscador */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 pb-4 border-b border-rose/20">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setFilterMode("paid_or_alert")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                filterMode === "paid_or_alert"
                  ? "bg-wine text-cream"
                  : "bg-cream text-wine hover:bg-rose/20"
              }`}
            >
              Pagados y Activos
            </button>

            <button
              type="button"
              onClick={() => setFilterMode("shipday_alert")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                filterMode === "shipday_alert"
                  ? "bg-red text-white"
                  : "bg-red/10 text-red hover:bg-red/20"
              }`}
            >
              <span>⚠️ Sin Shipday</span>
              {alertCount > 0 && (
                <span className="bg-white text-red px-1.5 py-0.2 rounded-full text-[10px] font-bold">
                  {alertCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setFilterMode("unpaid")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                filterMode === "unpaid"
                  ? "bg-amber-600 text-white"
                  : "bg-amber-50 text-amber-800 hover:bg-amber-100"
              }`}
            >
              Intentos No Pagados
            </button>

            <button
              type="button"
              onClick={() => setFilterMode("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                filterMode === "all"
                  ? "bg-wineDark text-white"
                  : "bg-stone-100 text-wineDark hover:bg-stone-200"
              }`}
            >
              Todos ({orders.length})
            </button>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="text"
              placeholder="Buscar PET-..., cliente o teléfono..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="border border-rose/40 rounded-lg px-3 py-1.5 text-sm w-full sm:w-64 focus:outline-none focus:border-wine"
            />
          </div>
        </div>

        {loading ? (
          <p className="text-wineDark/70 py-8 text-center">Cargando pedidos…</p>
        ) : paginatedOrders.length === 0 ? (
          <p className="text-wineDark/70 py-8 text-center">
            No hay pedidos que coincidan con este filtro.
          </p>
        ) : (
          <>
            <p className="text-xs text-wineDark/60 mb-4">
              Mostrando {paginatedOrders.length} de {filteredOrders.length} pedidos
            </p>

            {/* LISTA DE PEDIDOS */}
            <div className="space-y-4">
              {paginatedOrders.map((o) => {
                const isPaid = o.status === "paid" || o.payment?.status === "paid";
                const shipdayOk = o.shipday?.status === "created";
                const needsShipdayRescue = isPaid && !shipdayOk;

                return (
                  <div
                    key={o.id}
                    className={`border rounded-xl p-4 flex flex-col gap-4 lg:flex-row lg:items-start transition ${
                      needsShipdayRescue
                        ? "border-red bg-red/5"
                        : "border-rose/30 bg-white"
                    }`}
                  >
                    {/* COLUMNA IZQUIERDA: Datos generales y cliente */}
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-wine text-base">
                          {o.orderNumber || `#${o.id.slice(0, 8)}`}
                        </span>

                        {/* Badge Estado de Pago */}
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                            isPaid
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {isPaid ? "Pagado" : "Sin pago"}
                        </span>

                        {/* Badge Estado Shipday */}
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                            shipdayOk
                              ? "bg-blue-100 text-blue-800"
                              : isPaid
                              ? "bg-red text-white"
                              : "bg-stone-100 text-stone-600"
                          }`}
                        >
                          {shipdayOk
                            ? `Shipday #${o.shipday.orderId}`
                            : isPaid
                            ? "⚠️ Falta Shipday"
                            : "Sin envío"}
                        </span>

                        <span className="text-xs text-wineDark/50 ml-auto">
                          Creado: {formatDate(o.createdAt)}
                        </span>
                      </div>

                      {/* Error de Shipday si existe */}
                      {needsShipdayRescue && o.shipday?.error && (
                        <p className="text-xs text-red font-medium bg-white px-2.5 py-1 rounded border border-red/30">
                          Motivo fallo Shipday: {o.shipday.error}
                        </p>
                      )}

                      {/* Datos de Entrega y Cliente */}
                      <div className="grid sm:grid-cols-2 gap-2 text-xs text-wineDark/80 bg-cream/60 p-3 rounded-lg">
                        <div>
                          <p>
                            <strong>Cliente:</strong> {o.customer?.name || "—"}
                          </p>
                          <p>
                            <strong>Teléfono:</strong> {o.customer?.phone || "—"}
                          </p>
                          <p>
                            <strong>Correo:</strong> {o.customer?.email || "—"}
                          </p>
                        </div>

                        <div>
                          <p>
                            <strong>Entrega:</strong> {o.delivery?.date || "—"}{" "}
                            ({o.delivery?.window || "—"})
                          </p>
                          <p>
                            <strong>Sucursal:</strong>{" "}
                            {o.delivery?.branchName || "—"}
                          </p>
                          {o.address && (
                            <p className="truncate" title={`${o.address.street} ${o.address.extNumber}, ${o.address.neighborhood}`}>
                              <strong>Dir:</strong> {o.address.street}{" "}
                              {o.address.extNumber}, {o.address.neighborhood}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Productos */}
                      <ul className="text-xs text-wineDark/80 space-y-1 max-h-28 overflow-y-auto pr-1 pt-1">
                        {(o.items || []).map((item, idx) => (
                          <li key={idx}>
                            • <strong>{item.qty}x</strong> {item.title}{" "}
                            {item.options?.variantLabel || item.options?.size
                              ? `(${item.options.variantLabel || item.options.size})`
                              : ""}{" "}
                            — {mxn(Number(item.price || 0) * Number(item.qty || 0))}
                          </li>
                        ))}
                      </ul>

                      {/* Totales */}
                      <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-rose/20 text-xs">
                        <span>Subtotal: {mxn(o.totals?.subtotal || 0)}</span>
                        <span>Envío: {mxn(o.totals?.shipping || 0)}</span>
                        <span className="font-bold text-wine text-sm">
                          Total: {mxn(o.totals?.total || 0)}
                        </span>

                        <Link
                          to={`/order-success/${o.id}`}
                          target="_blank"
                          className="ml-auto text-wine underline hover:text-red font-medium"
                        >
                          🖨️ Ver Ticket
                        </Link>
                      </div>
                    </div>

                    {/* COLUMNA DERECHA: Controles y Barrera de Rescate */}
                    <div className="lg:w-56 flex flex-col gap-2.5 border-t lg:border-t-0 lg:border-l border-rose/20 pt-3 lg:pt-0 lg:pl-4">
                      <div>
                        <label className="text-[11px] font-semibold text-wineDark/70 block mb-1">
                          Estado del pedido
                        </label>
                        <select
                          className="border border-rose/40 rounded-lg px-2 py-1.5 text-xs w-full bg-white"
                          value={o.status || "pending_payment"}
                          onChange={(e) =>
                            handleStatusChange(o.id, e.target.value)
                          }
                        >
                          {STATUS_OPTIONS.map((st) => (
                            <option key={st.value} value={st.value}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* BOTÓN 1: Reintentar envío a Shipday (si ya está pagado pero falló Shipday) */}
                      {needsShipdayRescue && (
                        <button
                          type="button"
                          disabled={processingId === o.id}
                          onClick={() => handleForceConfirmAndShipday(o, false)}
                          className="w-full bg-red text-white text-xs font-bold py-2 px-3 rounded-lg hover:opacity-90 transition shadow-sm disabled:opacity-50"
                        >
                          {processingId === o.id
                            ? "Enviando..."
                            : "🚀 Enviar a Shipday ahora"}
                        </button>
                      )}

                      {/* BOTÓN 2: Confirmar pago manual (si en NetPay sí pasó el cobro pero quedó pending_payment) */}
                      {!isPaid && (
                        <button
                          type="button"
                          disabled={processingId === o.id}
                          onClick={() => {
                            if (
                              window.confirm(
                                `¿Confirmas que el pago de ${
                                  o.orderNumber || o.id
                                } sí aparece aprobado en NetPay? Esto lo marcará como pagado y lo enviará a Shipday.`
                              )
                            ) {
                              handleForceConfirmAndShipday(o, true);
                            }
                          }}
                          className="w-full bg-emerald-600 text-white text-xs font-semibold py-2 px-3 rounded-lg hover:bg-emerald-700 transition shadow-sm disabled:opacity-50"
                        >
                          {processingId === o.id
                            ? "Procesando..."
                            : "✓ Confirmar pago y Shipday"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* PAGINACIÓN */}
            {totalPages > 1 && (
              <div className="flex justify-center items-center gap-2 mt-6">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-1 rounded-lg border text-sm disabled:opacity-40"
                >
                  ←
                </button>

                {Array.from({ length: totalPages }).map((_, i) => {
                  const page = i + 1;
                  return (
                    <button
                      key={page}
                      onClick={() => setCurrentPage(page)}
                      className={`px-3 py-1 rounded-lg border text-sm ${
                        currentPage === page
                          ? "bg-red text-white border-red"
                          : "border-rose/40 text-wine"
                      }`}
                    >
                      {page}
                    </button>
                  );
                })}

                <button
                  onClick={() =>
                    setCurrentPage((p) => Math.min(p + 1, totalPages))
                  }
                  disabled={currentPage === totalPages}
                  className="px-3 py-1 rounded-lg border text-sm disabled:opacity-40"
                >
                  →
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}