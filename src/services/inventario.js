import API from "./api";

const BASE = "/api/v1/inventory";

export async function listarProductos({ categoria, buscar } = {}) {
  const { data } = await API.get(`${BASE}/products`, {
    params: { categoria, buscar },
  });
  return data;
}

export async function obtenerProducto(id) {
  const { data } = await API.get(`${BASE}/products/${id}`);
  return data;
}

export async function crearProducto(datos) {
  const { data } = await API.post(`${BASE}/products`, datos);
  return data;
}

export async function actualizarProducto(id, datos) {
  const { data } = await API.patch(`${BASE}/products/${id}`, datos);
  return data;
}

export async function inactivarProducto(id) {
  await API.patch(`${BASE}/products/${id}/deactivate`);
}

export async function validarDisponibilidad(id, cantidad) {
  const { data } = await API.get(`${BASE}/products/${id}/availability`, {
    params: { cantidad },
  });
  return data;
}

export async function listarAlertas(umbral) {
  const { data } = await API.get(`${BASE}/alerts`, { params: { umbral } });
  return data;
}

// Alias para que las vistas que usan los nombres anteriores sigan funcionando
export const obtenerProductos = listarProductos;
export const eliminarProducto = inactivarProducto;