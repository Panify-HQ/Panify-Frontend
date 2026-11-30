import API from "./api";
import { codigoPedido } from "../utils/formatos.js";

const DELIVERIES_PATH = "/api/v1/deliveries";

// Estados activos de la cola (valores exactos de OrderState en el backend).
const ESTADOS_ACTIVOS = { "En camino": "en_camino" };

export async function obtenerColaEntregas({ estadoPedido, page = 1, pageSize = 20 } = {}) {
  const params = { page, page_size: pageSize };
  if (estadoPedido) params.estadoPedido = estadoPedido;
  const { data } = await API.get(`${DELIVERIES_PATH}/queue`, { params });
  return {
    total: data.total,
    pagina: data.pagina,
    tamanoPagina: data.tamanoPagina,
    conteoPorEstado: data.conteoPorEstado,
    items: data.items.map((item) => ({
      idPedido: item.idPedido,
      fechaCreacion: new Date(item.fechaHoraCreacion),
      nombreCliente: item.nombreCliente,
      telefonoCelular: item.telefonoCelular,
      nombreDomiciliario: item.nombreDomiciliario,
      totalPedido: Number(item.totalPedido),
      estadoPedido: item.estadoPedido,
    })),
  };
}

export async function obtenerDetallePedido(idPedido) {
  const { data } = await API.get(`${DELIVERIES_PATH}/${idPedido}/details`);
  return {
    idPedido: data.idPedido,
    nombreCliente: data.nombreCliente,
    telefonoCelular: data.telefonoCelular,
    direccion: data.direccion,
    productos: data.productos.map((p) => ({
      nombreProducto: p.nombreProducto,
      cantidad: p.cantidad,
      precioFijo: Number(p.precioFijo),
      subtotal: Number(p.subtotal),
    })),
    totalPedido: Number(data.totalPedido),
  };
}

export async function cambiarEstadoEntrega(idPedido, estadoPedido) {
  const { data } = await API.patch(`${DELIVERIES_PATH}/${idPedido}/status`, {
    estadoPedido,
  });
  return data;
}

// Entregas activas desde la cola priorizada por antigüedad.
// No incluye dirección ni productos: el detalle se pide con obtenerDetallePedido.
export async function obtenerEntregasActivas() {
  const colas = await Promise.all(
    Object.keys(ESTADOS_ACTIVOS).map((estadoPedido) =>
      obtenerColaEntregas({ estadoPedido, pageSize: 100 }),
    ),
  );
  return colas
    .flatMap((cola) => cola.items)
    .map((item) => ({
      idApi: item.idPedido,
      id: codigoPedido(item.idPedido),
      fechaCreacion: item.fechaCreacion,
      clienteNombre: item.nombreCliente ?? "Cliente no registrado",
      clienteTelefono: item.telefonoCelular ?? "N/A",
      domiciliarioNombre: item.nombreDomiciliario ?? undefined,
      total: item.totalPedido,
      estado: ESTADOS_ACTIVOS[item.estadoPedido],
    }))
    .sort((a, b) => a.fechaCreacion - b.fechaCreacion);
}

// Pedidos entregados en una fecha o en un rango, desde /deliveries/history.
export async function obtenerHistorialEntregas({ fechaInicio, fechaFin, limite = 100 }) {
  const params = {
    fechaInicio,
    limiteRegistros: limite,
    estadoPedido: "Entregado",
  };
  if (fechaFin) params.fechaFin = fechaFin;
  const { data } = await API.get(`${DELIVERIES_PATH}/history`, { params });
  return {
    total: data.total,
    items: data.items.map((item) => ({
      idApi: item.idPedido,
      id: codigoPedido(item.idPedido),
      fechaCreacion: new Date(item.fechaHoraCreacion),
      clienteNombre: item.nombreCliente ?? "Cliente no registrado",
      domiciliarioNombre: item.nombreDomiciliario ?? undefined,
      total: Number(item.totalPedido),
      estado: "entregado",
    })),
  };
}

export async function obtenerDomiciliariosEntregas() {
  const { data } = await API.get(`${DELIVERIES_PATH}/couriers`);
  return data.items.map((item) => ({
    id: item.idDomiciliario,
    nombre: item.nombreDomiciliario,
    telefono: item.telefonoCelular,
    estado: item.estadoDisponibilidad,
    activo: item.estadoDisponibilidad !== "Inactivo",
    entregasAsignadas: item.entregasAsignadas,
    entregasCompletadas: item.entregasCompletadas,
  }));
}