import API from "./api.js";

export async function actualizarEstadoPedido(idPedido, nuevoEstado, extra = {}) {
  const response = await API.patch(`/api/v1/orders/${idPedido}/status`, {
    nuevoEstado,
    ...extra,
  });

  return response.data;
}
