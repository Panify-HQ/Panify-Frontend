const ROLES_INVENTARIO = ["superadmin", "admin", "administrador", "panadero"];
const ROLES_PEDIDOS = ["superadmin", "admin", "administrador", "panadero"];

export function rutaNotificacion(id, rol) {
  const clave = String(id ?? "");

  if (rol === "cliente") {
    const esPedido = /^(?:ORD-\d+|\d+)$/i.test(clave);
    if (!esPedido) return null;

    const codigo = /^\d+$/.test(clave)
      ? `ORD-${clave.padStart(3, "0")}`
      : clave.toUpperCase();
    return `/cliente/pedidos?pedido=${encodeURIComponent(codigo)}`;
  }

  const producto = /^stock-(\d+)$/i.exec(clave);
  if (producto && ROLES_INVENTARIO.includes(rol)) {
    return `/admin/inventario?productoId=${producto[1]}`;
  }

  const pedido = /^pedido-(?:ORD-)?(\d+)$/i.exec(clave);
  if (pedido && ROLES_PEDIDOS.includes(rol)) {
    return `/admin/pedidos?pedidoId=${Number(pedido[1])}`;
  }

  return null;
}
