import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Eye, MapPin, Phone, Clock, Truck } from "lucide-react";
import { Button, Badge, SearchInput, Modal, Select, PageHeader, Toast } from "../../components/common/ui.jsx";
import { obtenerPedidosPanel, obtenerDomiciliariosPanel, cambiarEstadoPedidoPanel } from "../../services/panel.js";
import { obtenerColaEntregas, obtenerDetallePedido, cambiarEstadoEntrega } from "../../services/entregas.js";
import { formatCOP, formatFecha, formatHora } from "../../utils/formatos.js";
const POR_PAGINA = 10;
const tabs = [
    { id: "todos", label: "Todos" },
    { id: "pendiente", label: "Pendientes" },
    { id: "preparando", label: "Preparando" },
    { id: "listo", label: "Listos" },
    { id: "en_camino", label: "En camino" },
    { id: "entregado", label: "Entregados" },
    { id: "cancelado", label: "Cancelados" },
];
const estadoBadge = {
    pendiente: { variant: "warning", label: "Pendiente" },
    preparando: { variant: "info", label: "Preparando" },
    listo: { variant: "gold", label: "Listo" },
    en_camino: { variant: "info", label: "En camino" },
    entregado: { variant: "success", label: "Entregado" },
    cancelado: { variant: "danger", label: "Cancelado" },
};
const claveEstado = {
    "Pendiente": "pendiente",
    "En preparación": "preparando",
    "Listo": "listo",
    "En camino": "en_camino",
    "Entregado": "entregado",
    "Cancelado": "cancelado",
};
const estadoApi = {
    pendiente: "Pendiente",
    preparando: "En preparación",
    listo: "Listo",
    en_camino: "En camino",
    entregado: "Entregado",
    cancelado: "Cancelado",
};
const siguienteEstado = {
    pendiente: "preparando",
    preparando: "listo",
    listo: "en_camino",
    en_camino: "entregado",
};
const accionLabel = {
    pendiente: "Iniciar preparación",
    preparando: "Marcar listo",
    listo: "Marcar en camino",
    en_camino: "Confirmar entrega",
};
function adaptarPedido(item) {
    return {
        ...item,
        codigo: `ORD-${String(item.idPedido).padStart(3, "0")}`,
        estado: claveEstado[item.estadoPedido],
    };
}
export default function AdminPedidos() {
    const [searchParams, setSearchParams] = useSearchParams();
    const pedidoObjetivo = searchParams.get("pedidoId");
    const [pedidos, setPedidos] = useState([]);
    const [domiciliarios, setDomiciliarios] = useState([]);
    async function cargar() {
        const [ped, dom] = await Promise.allSettled([obtenerPedidosPanel(), obtenerDomiciliariosPanel()]);
        if (ped.status === "fulfilled") setPedidos(ped.value);
        else {
            console.error("Error al cargar los pedidos:", ped.reason);
            showToast(ped.reason?.response?.data?.detail || "No se pudieron cargar los pedidos", "error");
        }
        if (dom.status === "fulfilled") setDomiciliarios(dom.value);
    }
    useEffect(() => { cargar(); }, []);
    const [cola, setCola] = useState([]);
    const [total, setTotal] = useState(0);
    const [conteo, setConteo] = useState({});
    const [pagina, setPagina] = useState(1);
    const [tabActivo, setTabActivo] = useState("todos");
    const [busqueda, setBusqueda] = useState(pedidoObjetivo ?? "");
    const [busquedaAplicada, setBusquedaAplicada] = useState(pedidoObjetivo ?? "");
    const [pedidoSel, setPedidoSel] = useState(null);
    const [detalle, setDetalle] = useState(null);
    const [pedidoDetalle, setPedidoDetalle] = useState(null);
    const [toast, setToast] = useState(null);
    const [domiciliarioAsignado, setDomiciliarioAsignado] = useState("");
    function showToast(msg, type = "success") {
        setToast({ msg, type });
        setTimeout(() => setToast(null), 3000);
    }
    async function cargarCola() {
        try {
            const data = await obtenerColaEntregas({
                estadoPedido: tabActivo === "todos" ? undefined : estadoApi[tabActivo],
                buscar: busquedaAplicada,
                page: pagina,
                pageSize: POR_PAGINA,
            });
            if (data.items.length === 0 && pagina > 1) {
                setPagina(pagina - 1);
                return;
            }
            setCola(data.items.map(adaptarPedido));
            setTotal(data.total);
            setConteo(data.conteoPorEstado);
        }
        catch (error) {
            console.error("Error al cargar la cola de despacho:", error);
            showToast(error.response?.data?.detail || "No se pudieron cargar los pedidos", "error");
        }
    }
    useEffect(() => {
        const espera = setTimeout(() => {
            setBusquedaAplicada(busqueda.trim());
            setPagina(1);
        }, 300);
        return () => clearTimeout(espera);
    }, [busqueda]);
    useEffect(() => { cargarCola(); }, [tabActivo, pagina, busquedaAplicada]);
    useEffect(() => {
        if (!pedidoObjetivo) return;
        const pedido = cola.find(
            (item) => String(item.idPedido) === pedidoObjetivo,
        );
        if (!pedido) return;
        void verDetalle(pedido);
        setSearchParams((actuales) => {
            const siguientes = new URLSearchParams(actuales);
            siguientes.delete("pedidoId");
            return siguientes;
        }, { replace: true });
    }, [cola, pedidoObjetivo, setSearchParams]);
    const pedidosFiltrados = cola;
    const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
    async function avanzarEstado(pedidoId) {
        const pedido = pedidos.find(p => p.id === pedidoId);
        const next = pedido && siguienteEstado[pedido.estado];
        if (!next)
            return;
        const extra = {};
        if (next === "en_camino" && domiciliarioAsignado)
            extra.domiciliario_idDomiciliario = Number(domiciliarioAsignado);
        if (next === "entregado")
            extra.fechaHoraEntrega = new Date().toISOString();
        try {
            await cambiarEstadoPedidoPanel(pedido.idApi, next, extra);
            showToast(`Pedido actualizado: ${accionLabel[pedido.estado]}`);
            setPedidoDetalle(prev => prev ? { ...prev, estado: next } : null);
            await cargar();
        }
        catch (error) {
            console.error("Error al actualizar el pedido:", error);
            showToast("No se pudo actualizar el estado del pedido", "error");
        }
    }
    function countByTab(tab) {
        if (tab === "todos")
            return Object.values(conteo).reduce((suma, n) => suma + n, 0);
        return conteo[estadoApi[tab]] ?? 0;
    }
    function elegirTab(id) {
        setTabActivo(id);
        setPagina(1);
    }
    async function verDetalle(p) {
        setPedidoSel(p);
        setDetalle(null);
        try {
            setDetalle(await obtenerDetallePedido(p.idPedido));
        }
        catch (error) {
            console.error("Error al cargar la información del cliente:", error);
            setPedidoSel(null);
            showToast("No se pudo cargar la información del cliente", "error");
        }
    }
    function cerrarDetalle() {
        setPedidoSel(null);
        setDetalle(null);
    }
    async function cambiarEstado(p, nuevaClave) {
        try {
            await cambiarEstadoEntrega(p.idPedido, estadoApi[nuevaClave]);
            showToast(`Pedido ${p.codigo}: ${estadoBadge[nuevaClave].label}`);
            await cargarCola();
        }
        catch (error) {
            console.error("Error al actualizar el pedido:", error);
            const codigo = error.response?.status;
            if (codigo === 403)
                showToast("No tienes permiso para cambiar este pedido", "error");
            else if (codigo === 409)
                showToast("El pedido no puede pasar a ese estado", "error");
            else
                showToast("No se pudo actualizar el estado del pedido", "error");
        }
    }
    const activos = ["pendiente", "preparando", "listo", "en_camino"].reduce((suma, k) => suma + (conteo[estadoApi[k]] ?? 0), 0);
    return (<div className="max-w-7xl mx-auto">
      <PageHeader title="Pedidos" subtitle={`${activos} pedidos activos hoy`}/>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto pb-2 mb-5">
        {tabs.map(t => {
            const count = countByTab(t.id);
            const active = tabActivo === t.id;
            return (<button key={t.id} onClick={() => elegirTab(t.id)} className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all min-h-[40px] ${active ? "bg-oro-dark text-oro-cream shadow-sm" : "bg-white text-oro-brown border border-oro-light hover:border-oro-gold hover:text-oro-dark"}`}>
              {t.label}
              {count > 0 && (<span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${active ? "bg-white/20 text-oro-cream" : "bg-oro-cream text-oro-brown"}`}>
                  {count}
                </span>)}
            </button>);
        })}
      </div>

      {/* Search */}
      <div className="mb-4 max-w-xs">
        <SearchInput value={busqueda} onChange={setBusqueda} placeholder="Buscar por pedido o cliente..."/>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-oro-light/50 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-oro-cream/60 border-b border-oro-light">
                <th className="text-left px-6 py-3.5 text-[10px] font-semibold text-oro-brown uppercase tracking-wider">Pedido</th>
                <th className="text-left px-4 py-3.5 text-[10px] font-semibold text-oro-brown uppercase tracking-wider">Cliente</th>
                <th className="text-left px-4 py-3.5 text-[10px] font-semibold text-oro-brown uppercase tracking-wider hidden md:table-cell">Teléfono</th>
                <th className="text-left px-4 py-3.5 text-[10px] font-semibold text-oro-brown uppercase tracking-wider hidden md:table-cell">Domiciliario</th>
                <th className="text-right px-4 py-3.5 text-[10px] font-semibold text-oro-brown uppercase tracking-wider">Total</th>
                <th className="text-left px-4 py-3.5 text-[10px] font-semibold text-oro-brown uppercase tracking-wider">Estado</th>
                <th className="text-center px-4 py-3.5 text-[10px] font-semibold text-oro-brown uppercase tracking-wider">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-oro-cream">
              {pedidosFiltrados.length === 0 ? (<tr><td colSpan={7} className="py-12 text-center text-sm text-oro-brown">No hay pedidos para mostrar</td></tr>) : (pedidosFiltrados.map((p, i) => {
            const estado = estadoBadge[p.estado];
            const sigEst = siguienteEstado[p.estado];
            return (<tr key={p.idPedido} className={`${i % 2 === 1 ? "bg-oro-cream/20" : ""} hover:bg-oro-cream/50 transition-colors`}>
                      <td className="px-6 py-3.5">
                        <p className="text-sm font-semibold text-oro-gold">{p.codigo}</p>
                        <p className="text-[10px] text-oro-brown flex items-center gap-1">
                          <Clock size={10}/>{formatFecha(p.fechaCreacion)} · {formatHora(p.fechaCreacion)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-sm font-medium text-oro-dark">{p.nombreCliente ?? "—"}</td>
                      <td className="px-4 py-3.5 text-xs text-oro-brown hidden md:table-cell">{p.telefonoCelular ?? "—"}</td>
                      <td className="px-4 py-3.5 text-xs text-oro-brown hidden md:table-cell">{p.nombreDomiciliario ? `🚴 ${p.nombreDomiciliario}` : "Sin asignar"}</td>
                      <td className="px-4 py-3.5 text-right">
                        <span className="text-sm font-bold text-oro-dark">{formatCOP(p.totalPedido)}</span>
                      </td>
                      <td className="px-4 py-3.5">
                        {estado && <Badge variant={estado.variant} size="sm" dot>{estado.label}</Badge>}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-center gap-1.5">
                          <Button variant="ghost" size="sm" onClick={() => verDetalle(p)}>
                            <Eye size={14}/>
                          </Button>
                          {sigEst && (<Button variant="primary" size="sm" onClick={() => cambiarEstado(p, sigEst)}>
                              {accionLabel[p.estado]}
                            </Button>)}
                        </div>
                      </td>
                    </tr>);
        }))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between px-6 py-3 border-t border-oro-light/50">
          <p className="text-xs text-oro-brown">
            Página {pagina} de {totalPaginas} · {total} pedidos
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Anterior</Button>
            <Button variant="ghost" size="sm" disabled={pagina >= totalPaginas} onClick={() => setPagina(pagina + 1)}>Siguiente</Button>
          </div>
        </div>
      </div>

      {/* Detail Modal */}
      {pedidoSel && (<Modal isOpen={!!pedidoSel} onClose={cerrarDetalle} title={`Pedido ${pedidoSel.codigo}`} size="lg" footer={<div className="flex justify-end">
              <Button variant="ghost" onClick={cerrarDetalle}>Cerrar</Button>
            </div>}>
          {!detalle ? (<p className="text-sm text-oro-brown text-center py-8">Cargando información...</p>) : (<div className="space-y-5">
              {/* Status + info */}
              <div className="flex flex-wrap gap-3 items-center">
                <Badge variant={estadoBadge[pedidoSel.estado].variant} dot>
                  {estadoBadge[pedidoSel.estado].label}
                </Badge>
                <span className="text-xs text-oro-brown flex items-center gap-1">
                  <Clock size={12}/>{formatFecha(pedidoSel.fechaCreacion)} · {formatHora(pedidoSel.fechaCreacion)}
                </span>
              </div>

              {/* Client */}
              <div className="bg-oro-cream/50 rounded-xl p-4 grid sm:grid-cols-2 gap-3">
                <div>
                  <p className="text-[10px] font-semibold text-oro-brown uppercase tracking-wider mb-1">Cliente</p>
                  <p className="text-sm font-semibold text-oro-dark">{detalle.nombreCliente}</p>
                  <p className="text-xs text-oro-brown flex items-center gap-1 mt-1">
                    <Phone size={11}/>{detalle.telefonoCelular ?? "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold text-oro-brown uppercase tracking-wider mb-1">Dirección</p>
                  <p className="text-xs text-oro-dark flex items-start gap-1">
                    <MapPin size={12} className="mt-0.5 flex-shrink-0 text-oro-gold"/>{detalle.direccion ?? "Sin dirección"}
                  </p>
                </div>
              </div>

              {/* Items */}
              <div>
                <p className="text-[10px] font-semibold text-oro-brown uppercase tracking-wider mb-2">Productos del pedido</p>
                <div className="border border-oro-light rounded-xl overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-oro-cream/70">
                        <th className="text-left px-4 py-2 text-[10px] font-semibold text-oro-brown uppercase">Producto</th>
                        <th className="text-center px-4 py-2 text-[10px] font-semibold text-oro-brown uppercase">Cant.</th>
                        <th className="text-right px-4 py-2 text-[10px] font-semibold text-oro-brown uppercase">P. Unit.</th>
                        <th className="text-right px-4 py-2 text-[10px] font-semibold text-oro-brown uppercase">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-oro-cream">
                      {detalle.productos.map((item, i) => (<tr key={i}>
                          <td className="px-4 py-2.5 font-medium text-oro-dark">{item.nombreProducto}</td>
                          <td className="px-4 py-2.5 text-center text-oro-brown">{item.cantidad}</td>
                          <td className="px-4 py-2.5 text-right text-oro-brown">{formatCOP(item.precioFijo)}</td>
                          <td className="px-4 py-2.5 text-right font-semibold text-oro-dark">{formatCOP(item.subtotal)}</td>
                        </tr>))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-oro-cream/40">
                        <td colSpan={3} className="px-4 py-3 text-right font-semibold text-oro-dark">Total</td>
                        <td className="px-4 py-3 text-right font-bold text-oro-gold font-display text-base">{formatCOP(detalle.totalPedido)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>)}
        </Modal>)}

      {toast && <Toast message={toast.msg} type={toast.type} onClose={() => setToast(null)}/>}
    </div>);
}