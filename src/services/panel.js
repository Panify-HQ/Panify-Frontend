// Solicitudes usadas por las vistas del panel y adaptación de sus respuestas.

import API from "./api.js";
import { obtenerSesionActual } from "./auth.js";
import { obtenerUsuarios } from "./users.js";
import {
  listarProductos,
  crearProducto,
  actualizarProducto,
  inactivarProducto,
} from "./inventario.js";
import { actualizarEstadoPedido } from "./pedidos.js";
import { obtenerColaEntregas } from "./entregas.js";
import { obtenerRecibos, obtenerRecibo } from "./recibos.js";
import {
  ESTADO_API,
  adaptarPedido,
  adaptarRecibo,
  adaptarUsuario,
  estadoDeStock,
} from "../utils/adaptadores.js";
import { codigoPedido } from "../utils/formatos.js";

const datos = (respuesta) => (Array.isArray(respuesta.data) ? respuesta.data : []);

/* ─── Productos e inventario ────────────────────────────────────────────── */

// Convierte ProductoOut del backend al formato que usa la vista
function adaptarProductoApi(p) {
  const stock = Number(p.stock ?? 0);
  const minStock = Number(p.stockMinimo ?? 0);
  return {
    id: p.id,
    nombre: p.nombre ?? "",
    categoria: p.categoria ?? "General",
    precio: Number(p.precio ?? 0),
    stock,
    minStock,
    unidad: "unidad",
    descripcion: p.descripcion ?? "",
    emoji: "🍞",
    status: estadoDeStock(stock, minStock),
    activo: p.estado === "ACTIVO",
  };
}

export async function obtenerProductosPanel() {
  const productos = await listarProductos();
  return productos.map(adaptarProductoApi);
}

export async function guardarProductoPanel({
  id,
  nombre,
  categoria,
  descripcion,
  precio,
  stock,
  minStock,
}) {
  if (id) {
    await actualizarProducto(id, {
      nombre,
      categoria: categoria || "General",
      precio: Number(precio),
      stock: Number(stock),
      stockMinimo: Number(minStock),
    });
  } else {
    await crearProducto({
      nombre,
      categoria: categoria || "General",
      descripcion,
      precio: Number(precio),
      stockInicial: Number(stock),
    });
  }
  return { stockActualizado: true };
}

export async function eliminarProductoPanel(id) {
  await inactivarProducto(id);
}

/* ─── Pedidos ───────────────────────────────────────────────────────────── */

async function cargarBasePedidos() {
  const [pedidos, usuarios, detalles, productos] = await Promise.all([
    API.get("/pedidos"),
    obtenerUsuarios(),
    API.get("/detalle_pedidos"),
    API.get("/productos"),
  ]);

  return {
    pedidos: datos(pedidos),
    contexto: {
      clientes: usuarios
        .filter((usuario) => Number(usuario.Rol_idRol) === 5)
        .map((usuario) => ({
          idCliente: usuario.cliente_idCliente ?? usuario.idUsuario,
          direccion: usuario.direccion,
          telefono: usuario.telefono,
        })),
      usuarios,
      detalles: datos(detalles),
      productos: datos(productos),
    },
  };
}

export async function obtenerPedidosPanel() {
  const { pedidos, contexto } = await cargarBasePedidos();
  return pedidos.map((pedido) => adaptarPedido(pedido, contexto));
}

// Traducción de los valores de OrderState a las claves que usan las vistas.
const ESTADO_CLAVE_BACKEND = {
  Pendiente: "pendiente",
  "En preparación": "preparando",
  Listo: "listo",
  "En camino": "en_camino",
  Entregado: "entregado",
  Cancelado: "cancelado",
};

// Pedidos pendientes de cerrar, por hora de llegada (cola de despacho).
export async function obtenerPrioridadesPedidos({ limite = 6 } = {}) {
  const cola = await obtenerColaEntregas({ pageSize: 50 });
  const activos = ["pendiente", "preparando", "listo", "en_camino"];
  return cola.items
    .map((item) => ({ ...item, estadoClave: ESTADO_CLAVE_BACKEND[item.estadoPedido] }))
    .filter((item) => activos.includes(item.estadoClave))
    .slice(0, limite)
    .map((item) => ({
      idApi: item.idPedido,
      id: codigoPedido(item.idPedido),
      fechaCreacion: item.fechaCreacion,
      clienteNombre: item.nombreCliente ?? "Cliente no registrado",
      domiciliarioNombre: item.nombreDomiciliario ?? undefined,
      total: item.totalPedido,
      estado: item.estadoClave,
    }));
}

function clienteIdSesion() {
  const usuario = obtenerSesionActual();
  const id = usuario?.cliente_idCliente ?? usuario?.idCliente ?? usuario?.clienteId;
  return id === null || id === undefined ? null : String(id);
}

export async function obtenerMisPedidosPanel() {
  const clienteId = clienteIdSesion();
  const pedidos = await obtenerPedidosPanel();
  return pedidos
    .filter((p) => String(p.clienteId) === clienteId)
    .sort((a, b) => b.fechaCreacion - a.fechaCreacion);
}

export async function cambiarEstadoPedidoPanel(idApi, estadoClave, extra = {}) {
  if (Object.keys(extra).length === 0) {
    return actualizarEstadoPedido(idApi, ESTADO_API[estadoClave]);
  }

  const { data } = await API.patch(`/pedidos/${idApi}`, {
    estadoPedido: ESTADO_API[estadoClave],
    ...extra,
  });
  return data;
}

/* ─── Recibos ───────────────────────────────────────────────────────────── */

export async function obtenerRecibosPanel() {
  const recibos = [];
  let pagina = 1;
  let total = Number.POSITIVE_INFINITY;

  while (recibos.length < total) {
    const respuesta = await obtenerRecibos({ page: pagina, pageSize: 20 });
    if (!Array.isArray(respuesta.items)) {
      throw new Error("La respuesta de recibos no contiene una lista de items.");
    }

    recibos.push(...respuesta.items);
    const totalRespuesta = Number(respuesta.total);
    total = Number.isFinite(totalRespuesta) ? totalRespuesta : recibos.length;

    if (respuesta.items.length === 0) break;
    pagina += 1;
  }

  return recibos
    .map((recibo) => adaptarRecibo(recibo, []))
    .sort((a, b) => b.fecha - a.fecha);
}

export async function obtenerReciboDetallePanel(idRecibo) {
  const recibo = await obtenerRecibo(idRecibo);
  return adaptarRecibo(recibo, []);
}

export async function obtenerMisRecibosPanel() {
  const [recibos, misPedidos] = await Promise.all([
    obtenerRecibosPanel(),
    obtenerMisPedidosPanel(),
  ]);
  const ids = new Set(misPedidos.map((p) => String(p.idApi)));
  return recibos.filter((r) => ids.has(String(r.pedidoIdApi)));
}

/* ─── Usuarios y domiciliarios ──────────────────────────────────────────── */

export async function obtenerUsuariosPanel() {
  const usuarios = await obtenerUsuarios();
  return usuarios.map((usuario) => adaptarUsuario(usuario, []));
}

export async function obtenerDomiciliariosPanel() {
  const usuarios = await obtenerUsuarios();

  return usuarios
    .filter((u) => Number(u.Rol_idRol) === 4)
    .map((u) => {
      const panel = adaptarUsuario(u, []);
      return {
        id: u.domiciliario_idDomiciliario ?? u.idUsuario ?? u.id,
        nombre: panel.nombre,
        telefono: panel.telefono,
        activo: panel.activo,
      };
    });
}