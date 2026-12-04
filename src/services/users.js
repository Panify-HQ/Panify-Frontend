import API from "./api.js";
import { obtenerSesionActual } from "./auth.js";

const USERS_PATH = "/api/v1/users/";
const ROLES_POR_ID = {
  1: "Superadmin",
  2: "Administrador",
  3: "Panadero",
  4: "Domiciliario",
  5: "Cliente",
};
const NOMBRES_ROL = {
  superadmin: "Superadmin",
  admin: "Administrador",
  administrador: "Administrador",
  panadero: "Panadero",
  domiciliario: "Domiciliario",
  cliente: "Cliente",
};

export async function obtenerUsuarios() {
  const usuarios = [];
  let skip = 0;
  const limit = 100;
  let pagina;

  do {
    const res = await API.get(USERS_PATH, { params: { skip, limit } });
    if (!Array.isArray(res.data)) {
      throw new Error("La respuesta de usuarios no contiene una lista.");
    }

    pagina = res.data;
    usuarios.push(...pagina);
    skip += pagina.length;
  } while (pagina.length === limit);

  return usuarios;
}

export async function crearUsuario(datosUsuario) {
  const rol =
    NOMBRES_ROL[String(datosUsuario.rol ?? "").toLowerCase()] ??
    ROLES_POR_ID[Number(datosUsuario.Rol_idRol)] ??
    datosUsuario.rol ??
    "Cliente";
  const payload = {
    nombre: datosUsuario.nombre,
    apellido: datosUsuario.apellido,
    correo: datosUsuario.correo ?? datosUsuario.email,
    contrasena: datosUsuario.contrasena ?? datosUsuario.password,
    telefono: (datosUsuario.telefono ?? "").replace(/[\s-]/g, ""),
    rol,
  };

  if (rol === "Cliente") {
    payload.direccion = datosUsuario.direccion?.trim();
  } else if (rol === "Panadero") {
    payload.perfil_panadero = { estadoActividad: "Inactivo" };
  } else if (rol === "Domiciliario") {
    payload.perfil_domiciliario = { estadoDisponibilidad: "Libre" };
  }

  const res = await API.post(USERS_PATH, payload);
  return res.data;
}

export async function eliminarUsuario(id) {
  return actualizarUsuario(id, { estado: "Inactivo" });
}

export async function actualizarUsuario(id, datosActualizados) {
  if ("estado" in datosActualizados) {
    const res = await API.patch(`${USERS_PATH}${id}/status`, {
      estado: datosActualizados.estado,
    });
    return res.data;
  }

  const payload = {
    nombre: datosActualizados.nombre,
    apellido: datosActualizados.apellido,
    correo: datosActualizados.correo ?? datosActualizados.email,
    telefono: datosActualizados.telefono?.replace(/[\s-]/g, ""),
    direccion: datosActualizados.direccion,
  };
  if (datosActualizados.rol !== undefined) {
    payload.rol =
      NOMBRES_ROL[String(datosActualizados.rol).toLowerCase()] ??
      ROLES_POR_ID[Number(datosActualizados.rol)] ??
      datosActualizados.rol;
  }
  const res = await API.patch(`${USERS_PATH}${id}`, payload);
  return res.data;
}

// Obtener la información del perfil privado del usuario logueado
export async function obtenerPerfilUsuario(userId = null) {
  const usuario = await obtenerSesionActual({ sincronizar: true });
  const clienteIdActual = Number(
    userId ??
      usuario.cliente_idCliente ??
      usuario.idCliente ??
      usuario.idUsuario ??
      usuario.id ??
      1
  );
  const nombre = usuario.nombre || "";
  const apellido = usuario.apellido || "";
  const email = usuario.correo || usuario.email || "";
  const direccion = usuario.direccion || "No registrada";
  const ciudad = usuario.ciudad || "Soacha";
  const iniciales = `${(nombre || "U")[0]}${(apellido || "")[0] || ""}`.toUpperCase();

  return {
    id: clienteIdActual,
    clienteId: clienteIdActual,
    usuarioId: usuario.idUsuario ?? usuario.id,
    nombre,
    apellido,
    email,
    telefono: usuario.telefono || "",
    direccion,
    ciudad,
    avatarUrl:
      usuario.fotoPerfilUrl || usuario.avatarUrl || usuario.avatar || null,
    iniciales,
    totalPedidosRealizados: usuario.totalPedidosRealizados ?? 0,
  };
}

// Actualizar datos personales del usuario y sincronizarlos con su cliente
export async function actualizarPerfilUsuario(datosActualizados) {
  const sesion = obtenerSesionActual();
  const usuarioId = sesion?.idUsuario ?? sesion?.id;
  if (!sesion?.token || usuarioId === undefined || usuarioId === null) {
    throw new Error("Se requiere una sesión autenticada para actualizar el perfil.");
  }

  const payload = {
    nombre: datosActualizados.nombre,
    apellido: datosActualizados.apellido,
    telefono: datosActualizados.telefono?.replace(/[\s-]/g, ""),
    correo: datosActualizados.email ?? datosActualizados.correo,
  };
  if (datosActualizados.direccion !== undefined) {
    payload.direccion = datosActualizados.direccion;
  }
  if (datosActualizados.fotoPerfilUrl !== undefined) {
    payload.fotoPerfilUrl = datosActualizados.fotoPerfilUrl;
  }

  const res = await API.patch("/api/v1/auth/me", payload);
  return res.data;
}