import { useEffect, useState } from "react";
import { obtenerPedidosPanel, obtenerProductosPanel, obtenerMisPedidosPanel } from "../services/panel.js";
import {
  eliminarNotificacion,
  marcarNotificacionLeida,
  marcarTodasNotificacionesLeidas,
  sincronizarNotificaciones,
} from "../services/notificaciones.js";
import { formatHora } from "../utils/formatos.js";

// Genera las notificaciones de la campana a partir de datos reales:
// stock bajo y pedidos nuevos para el personal, estado de pedidos para el cliente.
export default function useNotificaciones(rol) {
  const [estado, setEstado] = useState({
    notificaciones: [],
    pedidosPendientes: 0,
    entregasActivas: 0,
    error: "",
  });

  useEffect(() => {
    let activo = true;
    let cargando = false;

    async function cargar() {
      if (cargando) return;
      cargando = true;
      try {
        let notificaciones;
        let pedidosPendientes = 0;
        let entregasActivas = 0;

        if (rol === "cliente") {
          const pedidos = await obtenerMisPedidosPanel();
          notificaciones = pedidos
            .filter((p) => ["entregado", "en_camino", "preparando"].includes(p.estado))
            .slice(0, 5)
            .map((p) => ({
              id: p.id,
              tipo: p.estado === "entregado" ? "success" : "info",
              texto:
                p.estado === "entregado"
                  ? `Tu pedido ${p.id} fue entregado`
                  : p.estado === "en_camino"
                    ? `Tu pedido ${p.id} está en camino`
                    : `Tu pedido ${p.id} está en preparación`,
              hora: formatHora(p.fechaCreacion),
              sinLeer: p.estado !== "entregado",
            }));

          notificaciones.push({
            id: "hora-limite",
            tipo: "warning",
            texto: "Recuerda: los pedidos para el mismo día cierran a las 6:00 PM",
            hora: "",
            sinLeer: false,
          });
        } else {
          const [pedidos, productos] = await Promise.all([
            ["superadmin", "admin", "panadero", "domiciliario"].includes(rol)
              ? obtenerPedidosPanel()
              : Promise.resolve([]),
            ["superadmin", "admin", "panadero"].includes(rol)
              ? obtenerProductosPanel()
              : Promise.resolve([]),
          ]);

          notificaciones = [
            ...productos
              .filter((p) => p.status === "agotado" || p.status === "stock_bajo")
              .slice(0, 4)
              .map((p) => ({
                id: `stock-${p.id}`,
                tipo: "warning",
                texto:
                  p.status === "agotado"
                    ? `${p.nombre} está agotado`
                    : `${p.nombre} en stock bajo (${p.stock} unidades)`,
                hora: "",
                sinLeer: true,
              })),
            ...pedidos
              .filter((p) => p.estado === "pendiente")
              .slice(0, 4)
              .map((p) => ({
                id: `pedido-${p.id}`,
                tipo: "info",
                texto: `Nuevo pedido ${p.id} de ${p.clienteNombre}`,
                hora: formatHora(p.fechaCreacion),
                sinLeer: true,
              })),
          ];
          pedidosPendientes = pedidos.filter((p) => p.estado === "pendiente").length;
          entregasActivas = pedidos.filter(
            (p) =>
              ["listo", "en_camino"].includes(p.estado) &&
              p.tipoEntrega === "domicilio",
          ).length;
        }

        const notificacionesGuardadas =
          await sincronizarNotificaciones(notificaciones);
        if (activo) {
          setEstado({
            notificaciones: notificacionesGuardadas,
            pedidosPendientes,
            entregasActivas,
            error: "",
          });
        }
      } catch (error) {
        console.error("No se pudieron cargar las notificaciones:", error);
        if (activo) {
          setEstado((anterior) => ({
            ...anterior,
            error: "No se pudieron actualizar las notificaciones.",
          }));
        }
      } finally {
        cargando = false;
      }
    }

    void cargar();
    const intervalo = window.setInterval(() => void cargar(), 30000);
    window.addEventListener("focus", cargar);
    return () => {
      activo = false;
      window.clearInterval(intervalo);
      window.removeEventListener("focus", cargar);
    };
  }, [rol]);

  async function marcarLeida(id) {
    try {
      await marcarNotificacionLeida(id);
      setEstado((anterior) => ({
        ...anterior,
        error: "",
        notificaciones: anterior.notificaciones.map((notificacion) =>
          notificacion.id === id
            ? { ...notificacion, sinLeer: false }
            : notificacion,
        ),
      }));
    } catch (error) {
      console.error("No se pudo marcar la notificación como leída:", error);
      setEstado((anterior) => ({
        ...anterior,
        error: "No se pudo marcar la notificación como leída.",
      }));
    }
  }

  async function marcarTodasLeidas() {
    try {
      await marcarTodasNotificacionesLeidas();
      setEstado((anterior) => ({
        ...anterior,
        error: "",
        notificaciones: anterior.notificaciones.map((notificacion) => ({
          ...notificacion,
          sinLeer: false,
        })),
      }));
    } catch (error) {
      console.error("No se pudieron marcar las notificaciones como leídas:", error);
      setEstado((anterior) => ({
        ...anterior,
        error: "No se pudieron marcar las notificaciones como leídas.",
      }));
    }
  }

  async function eliminar(id) {
    try {
      await eliminarNotificacion(id);
      setEstado((anterior) => ({
        ...anterior,
        error: "",
        notificaciones: anterior.notificaciones.filter(
          (notificacion) => notificacion.id !== id,
        ),
      }));
    } catch (error) {
      console.error("No se pudo eliminar la notificación:", error);
      setEstado((anterior) => ({
        ...anterior,
        error: "No se pudo eliminar la notificación.",
      }));
    }
  }

  return { ...estado, marcarLeida, marcarTodasLeidas, eliminar };
}
