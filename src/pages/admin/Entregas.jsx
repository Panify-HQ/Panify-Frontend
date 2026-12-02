import { useEffect, useState } from "react";
import { Truck, MapPin, Phone, Clock, CheckCircle, User, Eye, CalendarDays, Filter, RotateCcw } from "lucide-react";
import { Button, Badge, Input, Select, PageHeader, Toast, Modal } from "../../components/common/ui.jsx";
import { obtenerPedidosPanel, obtenerDomiciliariosPanel } from "../../services/panel.js";
import { obtenerDomiciliariosEntregas, obtenerEntregasActivas, obtenerDetallePedido, cambiarEstadoEntrega, obtenerHistorialEntregas, obtenerListosParaAsignar, asignarDomiciliario } from "../../services/entregas.js";
import { formatCOP, formatHora } from "../../utils/formatos.js";
import { conConteoDeEntregas } from "../../utils/adaptadores.js";
const estadoEntregaBadge = {
    listo: { variant: "gold", label: "Listo para envío" },
    en_camino: { variant: "info", label: "En camino" },
    entregado: { variant: "success", label: "Entregado" },
};
// Valores del enum estadoDisponibilidad de la tabla domiciliarios.
const estadoDomiciliarioBadge = {
    Libre: { variant: "success" },
    Ocupado: { variant: "warning" },
    Inactivo: { variant: "neutral" },
};
function toDateInputValue(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}
function hoyISO() {
    return toDateInputValue(new Date());
}
export default function Entregas() {
    const [pedidos, setPedidos] = useState([]);
    const [domiciliariosBase, setDomiciliarios] = useState([]);
    const domiciliarios = conConteoDeEntregas(domiciliariosBase, pedidos);
    const [couriers, setCouriers] = useState([]);
    const [listos, setListos] = useState([]);
    const [asignaciones, setAsignaciones] = useState({});
    const [activas, setActivas] = useState([]);
    const [detalleSel, setDetalleSel] = useState(null);
    const [detalle, setDetalle] = useState(null);
    const [historial, setHistorial] = useState({ total: 0, items: [] });
    const [tipoFiltroFecha, setTipoFiltroFecha] = useState("fecha");
    const [fechaDesde, setFechaDesde] = useState(hoyISO());
    const [fechaHasta, setFechaHasta] = useState("");
    const [filtroAplicado, setFiltroAplicado] = useState({ tipo: "fecha", desde: hoyISO(), hasta: hoyISO() });
    async function cargarHistorial(filtro) {
        try {
            setHistorial(await obtenerHistorialEntregas({
                fechaInicio: filtro.desde,
                fechaFin: filtro.tipo === "rango" ? filtro.hasta : undefined,
            }));
        }
        catch (error) {
            console.error("Error al cargar las entregas completadas:", error);
            setHistorial({ total: 0, items: [] });
            avisar("No se pudieron cargar las entregas completadas", "error");
        }
    }
    function aplicarFiltroFecha() {
        if (!fechaDesde || (tipoFiltroFecha === "rango" && !fechaHasta)) {
            avisar(tipoFiltroFecha === "fecha"
                ? "Selecciona una fecha para filtrar"
                : "Selecciona la fecha inicial y la fecha final", "error");
            return;
        }
        if (tipoFiltroFecha === "rango" && fechaDesde > fechaHasta) {
            avisar("La fecha inicial no puede ser posterior a la fecha final", "error");
            return;
        }
        const nuevo = {
            tipo: tipoFiltroFecha,
            desde: fechaDesde,
            hasta: tipoFiltroFecha === "rango" ? fechaHasta : fechaDesde,
        };
        setFiltroAplicado(nuevo);
        cargarHistorial(nuevo);
    }
    function volverAHoy() {
        const hoy = hoyISO();
        const nuevo = { tipo: "fecha", desde: hoy, hasta: hoy };
        setTipoFiltroFecha("fecha");
        setFechaDesde(hoy);
        setFechaHasta("");
        setFiltroAplicado(nuevo);
        cargarHistorial(nuevo);
    }
    async function cargarActivas() {
        try {
            setActivas(await obtenerEntregasActivas());
        }
        catch (error) {
            console.error("Error al cargar las entregas activas:", error);
            setActivas([]);
        }
    }
    async function cargarCouriers() {
        try {
            const lista = await obtenerDomiciliariosEntregas();
            setCouriers(Array.isArray(lista) ? lista : []);
        }
        catch (error) {
            console.error("Error al cargar los domiciliarios:", error);
            setCouriers([]);
        }
    }
    async function cargarListos() {
        try {
            setListos(await obtenerListosParaAsignar());
        }
        catch (error) {
            console.error("Error al cargar los pedidos listos:", error);
            setListos([]);
        }
    }
    async function asignarYEnviar(p) {
        const idDomiciliario = asignaciones[p.idApi];
        if (!idDomiciliario) {
            avisar("Selecciona un domiciliario libre", "error");
            return;
        }
        try {
            await asignarDomiciliario(p.idApi, Number(idDomiciliario));
        }
        catch (error) {
            console.error("Error al asignar el domiciliario:", error.response?.status, error.response?.data, error);
            avisar(error.response?.data?.detail || "No se pudo asignar el domiciliario", "error");
            cargar();
            return;
        }
        avisar(`Pedido ${p.id} asignado y en camino`);
        setAsignaciones(prev => {
            const nuevo = { ...prev };
            delete nuevo[p.idApi];
            return nuevo;
        });
        cargar();
    }
    async function cargar() {
        cargarCouriers();
        cargarListos();
        cargarActivas();
        cargarHistorial(filtroAplicado);
        const [ped, dom] = await Promise.allSettled([obtenerPedidosPanel(), obtenerDomiciliariosPanel()]);
        if (ped.status === "fulfilled") setPedidos(ped.value);
        else console.error("Error al cargar las entregas:", ped.reason);
        if (dom.status === "fulfilled") setDomiciliarios(dom.value);
    }
    useEffect(() => { cargar(); }, []);
    const [toast, setToast] = useState(null);
    const entregasActivas = activas;
    const entregasCompletadas = historial.items;
    function avisar(msg, type = "success") {
        setToast({ msg, type });
        setTimeout(() => setToast(null), 3000);
    }
    async function confirmarEntrega(p) {
        try {
            await cambiarEstadoEntrega(p.idApi, "Entregado");
        }
        catch (error) {
            console.error("Error al marcar el pedido como entregado:", error.response?.status, error.response?.data, error);
            const codigo = error.response?.status;
            if (codigo === 403)
                avisar("No tienes permiso para entregar este pedido", "error");
            else if (codigo === 409)
                avisar("El pedido ya no está en camino; la lista se actualizó", "error");
            else
                avisar("No se pudo marcar el pedido como entregado", "error");
            // Refresca siempre: así la tarjeta refleja el estado real del pedido.
            cargar();
            return;
        }
        avisar(`Pedido ${p.id} marcado como entregado`);
        cargar();
    }
    async function verDetalle(p) {
        setDetalleSel(p);
        setDetalle(null);
        try {
            setDetalle(await obtenerDetallePedido(p.idApi));
        }
        catch (error) {
            console.error("Error al cargar el detalle del pedido:", error);
            setDetalleSel(null);
            avisar("No se pudo cargar el detalle del pedido", "error");
        }
    }
    function cerrarDetalle() {
        setDetalleSel(null);
        setDetalle(null);
    }
    return (<div className="max-w-7xl mx-auto">
      <PageHeader title="Entregas"/>

      {/* Domiciliarios summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        {couriers.map(d => (<div key={d.id} className={`bg-white rounded-2xl border shadow-sm p-4 ${d.estado !== "Inactivo" ? "border-oro-light/50" : "border-oro-light/30 opacity-60"}`}>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-oro-cream flex items-center justify-center flex-shrink-0">
                <span className="text-lg">🚴</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-oro-dark truncate">{d.nombre}</p>
                <p className="text-xs text-oro-brown">{d.telefono}</p>
              </div>
              <Badge variant={estadoDomiciliarioBadge[d.estado]?.variant ?? "neutral"} size="sm">{d.estado}</Badge>
            </div>
            <div className="flex gap-3 text-center">
              <div className="flex-1 bg-oro-cream rounded-lg py-2">
                <p className="text-lg font-bold text-oro-dark">{d.entregasAsignadas}</p>
                <p className="text-[10px] text-oro-brown">Asignadas</p>
              </div>
              <div className="flex-1 bg-oro-green-bg rounded-lg py-2">
                <p className="text-lg font-bold text-oro-green">{d.entregasCompletadas}</p>
                <p className="text-[10px] text-oro-brown">Completadas</p>
              </div>
            </div>
          </div>))}
      </div>

      {/* Pedidos listos para asignar */}
      <div className="mb-6">
        <h2 className="font-semibold text-oro-dark mb-3">Listos para asignar</h2>
        {listos.length === 0 ? (<div className="bg-white rounded-2xl border border-oro-light/50 shadow-sm p-6 text-center">
            <p className="text-sm text-oro-brown">No hay pedidos listos para asignar</p>
          </div>) : (<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {listos.map(p => {
                const libres = couriers.filter(d => d.estado === "Libre");
                return (<div key={p.idApi} className="bg-white rounded-2xl border border-oro-amber/30 shadow-sm p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-oro-gold">{p.id}</p>
                      <p className="text-xs text-oro-dark">{p.clienteNombre}</p>
                    </div>
                    <p className="text-sm font-bold text-oro-dark">{formatCOP(p.total)}</p>
                  </div>
                  <div className="flex gap-2 items-end">
                    <div className="flex-1">
                      <Select label="Domiciliario" value={asignaciones[p.idApi] ?? ""} onChange={event => setAsignaciones(prev => ({ ...prev, [p.idApi]: event.target.value }))} options={[
                          { value: "", label: libres.length ? "Seleccionar domiciliario" : "No hay domiciliarios libres" },
                          ...libres.map(d => ({ value: String(d.id), label: d.nombre })),
                        ]}/>
                    </div>
                    <Button variant="primary" size="sm" onClick={() => asignarYEnviar(p)}>
                      <Truck size={13}/>
                      Asignar
                    </Button>
                  </div>
                </div>);
            })}
          </div>)}
      </div>

      {/* Active deliveries */}
      <div className="mb-6">
        <h2 className="font-semibold text-oro-dark mb-3">Entregas activas</h2>
        {entregasActivas.length === 0 ? (<div className="bg-white rounded-2xl border border-oro-light/50 shadow-sm p-8 text-center">
            <Truck size={40} className="text-oro-light mx-auto mb-3"/>
            <p className="text-sm text-oro-brown">No hay entregas activas en este momento</p>
          </div>) : (<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {entregasActivas.map(p => {
                const estado = estadoEntregaBadge[p.estado];
                return (<div key={p.id} className={`bg-white rounded-2xl border shadow-sm overflow-hidden ${p.estado === "en_camino" ? "border-oro-blue/30" : "border-oro-amber/30"}`}>
                  {/* Header */}
                  <div className={`px-5 py-3 flex items-center justify-between ${p.estado === "en_camino" ? "bg-oro-blue-bg/50" : "bg-oro-amber-bg/50"}`}>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-oro-gold">{p.id}</span>
                      <span className="text-oro-brown/40">·</span>
                      <span className="text-xs text-oro-brown flex items-center gap-1">
                        <Clock size={11}/>{formatHora(p.fechaCreacion)}
                      </span>
                    </div>
                    <Badge variant={estado.variant} size="sm" dot>{estado.label}</Badge>
                  </div>

                  <div className="px-5 py-4 space-y-3">
                    {/* Client info */}
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-oro-cream flex items-center justify-center flex-shrink-0 mt-0.5">
                        <User size={14} className="text-oro-brown"/>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-oro-dark">{p.clienteNombre}</p>
                        <p className="text-xs text-oro-brown flex items-center gap-1">
                          <Phone size={10}/>{p.clienteTelefono}
                        </p>
                      </div>
                      <button type="button" onClick={() => verDetalle(p)} title="Ver detalle del pedido" className="text-oro-blue bg-oro-blue-bg p-2 rounded-lg hover:bg-oro-blue/20 transition-colors">
                        <Eye size={14}/>
                      </button>
                    </div>

                    {/* Total */}
                    <div className="text-xs text-oro-brown">
                      Total: <strong className="text-oro-dark">{formatCOP(p.total)}</strong>
                    </div>

                    {/* Domiciliario assigned */}
                    {p.estado === "en_camino" && p.domiciliarioNombre && (<div className="flex items-center gap-2 bg-oro-blue-bg rounded-lg px-3 py-2">
                        <span className="text-base">🚴</span>
                        <div className="flex-1">
                          <p className="text-xs font-semibold text-oro-blue">{p.domiciliarioNombre}</p>
                          <p className="text-[10px] text-oro-brown">En camino</p>
                        </div>
                        <Button variant="primary" size="sm" onClick={() => confirmarEntrega(p)}>
                          <CheckCircle size={13}/>
                          Marcar como entregado
                        </Button>
                      </div>)}
                  </div>
                </div>);
            })}
          </div>)}
      </div>

      {/* Completed deliveries */}
      {(<div>
          <h2 className="font-semibold text-oro-dark mb-3">Entregas completadas</h2>

          <div className="pan-card p-4 mb-4">
            <div className="flex items-center gap-2 mb-3">
              <div className="p-2 rounded-lg bg-oro-cream text-oro-gold">
                <CalendarDays size={17}/>
              </div>
              <div>
                <p className="text-sm font-semibold text-oro-dark">Consultar entregas por fecha</p>
                <p className="text-xs text-oro-brown">Por defecto se muestran las de hoy.</p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-3 items-end">
              <Select label="Tipo de filtro" value={tipoFiltroFecha} onChange={event => {
                    const tipo = event.target.value;
                    setTipoFiltroFecha(tipo);
                    if (tipo === "fecha")
                        setFechaHasta("");
                }} options={[
                    { value: "fecha", label: "Fecha específica" },
                    { value: "rango", label: "Rango de fechas" },
                ]}/>
              <Input type="date" label={tipoFiltroFecha === "fecha" ? "Fecha" : "Desde"} value={fechaDesde} onChange={event => setFechaDesde(event.target.value)}/>
              {tipoFiltroFecha === "rango" && (<Input type="date" label="Hasta" value={fechaHasta} min={fechaDesde || undefined} onChange={event => setFechaHasta(event.target.value)}/>)}
              <div className="flex gap-2 sm:col-span-2 lg:col-span-1">
                <Button variant="primary" onClick={aplicarFiltroFecha}>
                  <Filter size={15}/>
                  Filtrar
                </Button>
                <Button variant="ghost" onClick={volverAHoy} className="px-3">
                  <RotateCcw size={15}/>
                  Hoy
                </Button>
              </div>
            </div>
          </div>

          {historial.total > historial.items.length && (<p className="text-xs text-oro-brown mb-2">Mostrando {historial.items.length} de {historial.total} entregas.</p>)}
          {historial.items.length === 0 && (<p className="text-sm text-oro-brown mb-2">No hay entregas completadas en este período.</p>)}

          <div className="bg-white rounded-2xl border border-oro-light/50 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-oro-cream/60 border-b border-oro-light">
                    <th className="text-left px-6 py-3 text-[10px] font-semibold text-oro-brown uppercase tracking-wider">Pedido</th>
                    <th className="text-left px-4 py-3 text-[10px] font-semibold text-oro-brown uppercase tracking-wider">Cliente</th>
                    <th className="text-left px-4 py-3 text-[10px] font-semibold text-oro-brown uppercase tracking-wider hidden md:table-cell">Domiciliario</th>
                    <th className="text-right px-4 py-3 text-[10px] font-semibold text-oro-brown uppercase tracking-wider">Total</th>
                    <th className="text-left px-4 py-3 text-[10px] font-semibold text-oro-brown uppercase tracking-wider">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-oro-cream">
                  {entregasCompletadas.map((p, i) => (<tr key={p.id} className={`${i % 2 === 1 ? "bg-oro-cream/20" : ""}`}>
                      <td className="px-6 py-3">
                        <p className="text-sm font-semibold text-oro-gold">{p.id}</p>
                        <p className="text-[10px] text-oro-brown">{formatHora(p.fechaCreacion)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-sm text-oro-dark">{p.clienteNombre}</p>
                      </td>
                      <td className="px-4 py-3 hidden md:table-cell">
                        <p className="text-xs text-oro-brown"> {p.domiciliarioNombre || "—"}</p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <p className="text-sm font-bold text-oro-dark">{formatCOP(p.total)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="success" size="sm" dot>Entregado</Badge>
                      </td>
                    </tr>))}
                </tbody>
              </table>
            </div>
          </div>
        </div>)}

      {/* Detail Modal */}
      {detalleSel && (<Modal isOpen={!!detalleSel} onClose={cerrarDetalle} title={`Pedido ${detalleSel.id}`} size="lg" footer={<div className="flex justify-end">
              <Button variant="ghost" onClick={cerrarDetalle}>Cerrar</Button>
            </div>}>
          {!detalle ? (<p className="text-sm text-oro-brown text-center py-8">Cargando información...</p>) : (<div className="space-y-5">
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