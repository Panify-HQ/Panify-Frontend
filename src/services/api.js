import axios from "axios";

export const API_BASE_URL = import.meta.env.DEV
  ? ""
  : (import.meta.env.VITE_API_URL).replace(/\/$/, "");

const API = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

let redirigiendoPorSesionExpirada = false;

API.interceptors.request.use((config) => {
  try {
    const usuario = JSON.parse(localStorage.getItem("usuario") || "null");
    const token = usuario?.token;

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Continua sin token si el usuario guardado no es valido.
  }

  return config;
});

API.interceptors.response.use(
  (response) => response,
  (error) => {
    const config = error.config;
    const authorization =
      config?.headers?.Authorization ??
      config?.headers?.authorization ??
      config?.headers?.get?.("Authorization");
    const tokenSolicitado = authorization?.replace(/^Bearer\s+/i, "");
    const esSolicitudLogin = config?.url?.includes("/auth/login");

    if (
      error.response?.status === 401 &&
      tokenSolicitado &&
      !esSolicitudLogin &&
      !redirigiendoPorSesionExpirada
    ) {
      const usuario = JSON.parse(localStorage.getItem("usuario") || "null");
      if (usuario?.token === tokenSolicitado) {
        redirigiendoPorSesionExpirada = true;
        localStorage.removeItem("usuario");
        window.dispatchEvent(new Event("usuarioActualizado"));
        window.location.replace("/ingresar?sesion=expirada");
      }
    }

    return Promise.reject(error);
  },
);

export default API;
