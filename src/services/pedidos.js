import API from "./api.js";

export async function crearPedido(data) {
  const response = await API.post("/api/v1/orders", data);
  return response.data;
}

export async function actualizarEstadoPedido(idPedido, nuevoEstado, extra = {}) {
  const response = await API.patch(`/api/v1/orders/${idPedido}/status`, {
    nuevoEstado,
    ...extra,
  });

  return response.data;
}
