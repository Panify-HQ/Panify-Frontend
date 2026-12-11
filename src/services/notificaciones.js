import API from "./api.js";

const NOTIFICATIONS_PATH = "/api/v1/notifications";

export async function sincronizarNotificaciones(notificaciones) {
  const { data } = await API.post(`${NOTIFICATIONS_PATH}/sync`, {
    notificaciones,
  });
  return data;
}

export async function marcarNotificacionLeida(id) {
  const { data } = await API.patch(
    `${NOTIFICATIONS_PATH}/${encodeURIComponent(id)}/read`,
  );
  return data;
}

export async function marcarTodasNotificacionesLeidas() {
  await API.patch(`${NOTIFICATIONS_PATH}/read-all`);
}

export async function eliminarNotificacion(id) {
  await API.delete(`${NOTIFICATIONS_PATH}/${encodeURIComponent(id)}`);
}
