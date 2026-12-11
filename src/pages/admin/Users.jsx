import { useEffect, useState } from "react";
import useSesion from "../../hooks/useSesion.js";
import { obtenerUsuariosPanel, obtenerPedidosPanel } from "../../services/panel.js";
import { crearUsuario, actualizarUsuario } from "../../services/users.js";
import { Users, Phone, MapPin, ShoppingBag, Mail, UserPlus, Pencil, UserCheck, UserX, ShieldCheck } from "lucide-react";
import { SearchInput, PageHeader, Badge, Button, Input, Modal, Select, Toast } from "../../components/common/ui.jsx";
import { formatCOP } from "../../utils/formatos.js";
const rolLabel = {
    superadmin: "Superadministrador",
    admin: "Administrador",
    panadero: "Panadero",
    domiciliario: "Domiciliario",
    cliente: "Cliente",
};
const FORM_VACIO = { nombre: "", apellido: "", email: "", telefono: "", direccion: "", rol: "cliente", password: "" };
const normalizarBusqueda = (valor) =>
    String(valor ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
function AvatarUsuario({ usuario }) {
    const [imagenFallida, setImagenFallida] = useState(false);
    const iniciales = usuario.nombre
        .split(/\s+/)
        .filter(Boolean)
        .map((parte) => parte[0])
        .join("")
        .slice(0, 2)
        .toUpperCase() || "U";

    return (
        <div className="w-11 h-11 rounded-xl bg-oro-cream flex items-center justify-center flex-shrink-0 overflow-hidden text-sm font-semibold text-oro-brown">
            {usuario.fotoPerfilUrl && !imagenFallida ? (
                <img
                    src={usuario.fotoPerfilUrl}
                    alt={`Foto de ${usuario.nombre}`}
                    loading="lazy"
                    className="w-full h-full object-cover"
                    onError={() => setImagenFallida(true)}
                />
            ) : (
                iniciales
            )}
        </div>
    );
}
export default function Usuarios() {
    const sesion = useSesion();
    const currentRole = sesion?.rol ?? "admin";
    const [usuarios, setUsuarios] = useState([]);
    const [pedidos, setPedidos] = useState([]);
    const [guardando, setGuardando] = useState(false);
    async function cargar() {
        const [usr, ped] = await Promise.allSettled([obtenerUsuariosPanel(), obtenerPedidosPanel()]);
        if (usr.status === "fulfilled") setUsuarios(usr.value);
        else {
            console.error("Error al cargar usuarios:", usr.reason);
            setToast({ message: "No se pudieron cargar los usuarios", type: "error" });
        }
        if (ped.status === "fulfilled") setPedidos(ped.value);
    }
    useEffect(() => { cargar(); }, []);
    const [busqueda, setBusqueda] = useState("");
    const [modalAbierto, setModalAbierto] = useState(false);
    const [usuarioEditandoId, setUsuarioEditandoId] = useState(null);
    const [toast, setToast] = useState(null);
    const [nuevoUsuario, setNuevoUsuario] = useState(FORM_VACIO);
    const consulta = normalizarBusqueda(busqueda);
    const usuariosFiltrados = usuarios.filter((usuario) =>
        [
            usuario.nombre,
            usuario.email,
            usuario.telefono,
            usuario.direccion,
            usuario.barrio,
        ].some((campo) => normalizarBusqueda(campo).includes(consulta)),
    );
    const rolesAsignables = currentRole === "superadmin"
        ? ["cliente", "panadero", "domiciliario", "admin"]
        : ["cliente", "panadero", "domiciliario"];
    const rolesDelFormulario =
        currentRole === "admin" && usuarioEditandoId !== null && nuevoUsuario.rol === "admin"
            ? [...rolesAsignables, "admin"]
            : rolesAsignables;
    function puedeEditar(usuario) {
        if (usuario.rol === "superadmin")
            return false;
        if (currentRole === "superadmin")
            return true;
        if (currentRole !== "admin")
            return false;
        return usuario.rol !== "admin" ||
            String(usuario.id) === String(sesion?.usuario?.idUsuario ?? sesion?.usuario?.id);
    }
    function puedeCambiarEstado(usuario) {
        const usuarioActualId = sesion?.usuario?.idUsuario ?? sesion?.usuario?.id;
        if (String(usuario.id) === String(usuarioActualId) || usuario.rol === "superadmin")
            return false;
        if (currentRole === "superadmin")
            return true;
        return currentRole === "admin" && usuario.rol !== "admin";
    }
    function totalComprasCliente(clienteId) {
        return pedidos.filter(p => p.clienteId === clienteId && p.estado === "entregado").reduce((s, p) => s + p.total, 0);
    }
    function pedidosActivosCliente(clienteId) {
        return pedidos.filter(p => p.clienteId === clienteId && !["entregado", "cancelado"].includes(p.estado)).length;
    }
    function abrirCrearUsuario() {
        setUsuarioEditandoId(null);
        setNuevoUsuario(FORM_VACIO);
        setModalAbierto(true);
    }
    function abrirEditarUsuario(usuario) {
        if (!puedeEditar(usuario)) {
            setToast({ message: "No tienes permisos para editar esta cuenta", type: "error" });
            return;
        }
        setUsuarioEditandoId(usuario.id);
        setNuevoUsuario({
            nombre: usuario.nombrePila,
            apellido: usuario.apellido,
            password: "",
            email: usuario.email,
            telefono: usuario.telefono,
            direccion: usuario.direccion ?? "",
            rol: usuario.rol,
        });
        setModalAbierto(true);
    }
    function cerrarModal() {
        setModalAbierto(false);
        setUsuarioEditandoId(null);
        setNuevoUsuario(FORM_VACIO);
    }
    async function guardarUsuario() {
        if (!nuevoUsuario.nombre.trim() || !nuevoUsuario.apellido.trim() || !nuevoUsuario.email.trim() || !nuevoUsuario.telefono.trim()) {
            setToast({ message: "Completa todos los campos para guardar el usuario", type: "error" });
            return;
        }
        if (!/^(?:\+?57)?3\d{9}$/.test(nuevoUsuario.telefono.trim().replace(/[\s-]/g, ""))) {
            setToast({ message: "Ingresa un celular colombiano válido", type: "error" });
            return;
        }
        if (usuarioEditandoId === null && nuevoUsuario.password.trim().length < 8) {
            setToast({ message: "La contraseña debe tener al menos 8 caracteres", type: "error" });
            return;
        }
        if (nuevoUsuario.rol === "cliente" && !nuevoUsuario.direccion.trim()) {
            setToast({ message: "La dirección de entrega es obligatoria para clientes", type: "error" });
            return;
        }
        setGuardando(true);
        try {
            const datos = {
                nombre: nuevoUsuario.nombre.trim(),
                apellido: nuevoUsuario.apellido.trim(),
                correo: nuevoUsuario.email.trim(),
                email: nuevoUsuario.email.trim(),
                telefono: nuevoUsuario.telefono.trim(),
            };
            if (usuarioEditandoId !== null) {
                await actualizarUsuario(usuarioEditandoId, {
                    ...datos,
                    rol: nuevoUsuario.rol,
                    ...(nuevoUsuario.rol === "cliente" ? { direccion: nuevoUsuario.direccion.trim() } : {}),
                });
                setToast({ message: "Datos del usuario actualizados", type: "success" });
            }
            else {
                await crearUsuario({
                    ...datos,
                    password: nuevoUsuario.password,
                    rol: nuevoUsuario.rol,
                    direccion: nuevoUsuario.direccion.trim(),
                });
                setToast({ message: "Usuario creado correctamente", type: "success" });
            }
            await cargar();
            cerrarModal();
        }
        catch (error) {
            console.error("Error al guardar el usuario:", error);
            setToast({ message: "No se pudo guardar el usuario", type: "error" });
        }
        finally {
            setGuardando(false);
        }
    }
    async function cambiarEstadoUsuario(usuario) {
        if (!puedeCambiarEstado(usuario)) {
            setToast({ message: "Esta cuenta está protegida por la jerarquía de roles", type: "error" });
            return;
        }
        try {
            await actualizarUsuario(usuario.id, { estado: usuario.activo ? "Inactivo" : "Activo" });
            setToast({
                message: usuario.activo
                    ? `La cuenta de ${usuario.nombre} fue desactivada`
                    : `La cuenta de ${usuario.nombre} fue activada`,
                type: "success",
            });
            await cargar();
        }
        catch (error) {
            console.error("Error al cambiar el estado del usuario:", error);
            setToast({ message: "No se pudo cambiar el estado de la cuenta", type: "error" });
        }
    }
    return (<div className="max-w-7xl mx-auto">
      <PageHeader title="Usuarios" subtitle={`${usuarios.length} usuarios registrados`} action={["admin", "superadmin"].includes(currentRole) ? <Button variant="primary" onClick={abrirCrearUsuario}>
            <UserPlus size={16}/>
            Crear usuario
          </Button> : null}/>

      <div className="mb-5 max-w-sm">
        <SearchInput value={busqueda} onChange={setBusqueda} placeholder="Buscar usuario..."/>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {usuariosFiltrados.map(usuario => {
            const activos = usuario.clienteId ? pedidosActivosCliente(usuario.clienteId) : 0;
            const totalCompras = usuario.clienteId ? totalComprasCliente(usuario.clienteId) : 0;
            const editable = puedeEditar(usuario);
            const puedeCambiarEstadoUsuario = puedeCambiarEstado(usuario);
            return (<div key={usuario.id} className={`bg-white rounded-2xl border shadow-sm p-5 transition-all ${usuario.activo ? "border-oro-light/50 hover:shadow-md" : "border-oro-red/20 opacity-70"}`}>
              <div className="flex items-start gap-3 mb-4">
                <AvatarUsuario key={`${usuario.id}-${usuario.fotoPerfilUrl ?? ""}`} usuario={usuario}/>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-oro-dark truncate">{usuario.nombre}</p>
                  <p className="text-xs text-oro-brown flex items-center gap-1 mt-0.5">
                    <Phone size={11}/>{usuario.telefono}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge variant={usuario.rol === "admin" ? "gold" : "neutral"} size="sm">
                    {rolLabel[usuario.rol]}
                  </Badge>
                  <Badge variant={usuario.activo ? "success" : "danger"} size="sm" dot>
                    {usuario.activo ? "Activo" : "Desactivado"}
                  </Badge>
                </div>
              </div>

              <div className="flex items-center gap-1.5 mb-2 text-xs text-oro-brown">
                <Mail size={12} className="text-oro-gold flex-shrink-0"/>
                <span className="truncate">{usuario.email}</span>
              </div>
              {usuario.direccion && (<div className="flex items-center gap-1.5 mb-3 text-xs text-oro-brown">
                  <MapPin size={12} className="text-oro-gold flex-shrink-0"/>
                  <span className="truncate">
                    {usuario.direccion}{usuario.barrio ? ` · ${usuario.barrio}` : ""}
                  </span>
                </div>)}

              {usuario.rol === "cliente" && (<div className="grid grid-cols-2 gap-2">
                  <div className="bg-oro-cream/60 rounded-xl px-3 py-2">
                    <p className="text-[10px] text-oro-brown">Total pedidos</p>
                    <p className="text-base font-bold text-oro-dark flex items-center gap-1">
                      <ShoppingBag size={13} className="text-oro-gold"/>{usuario.pedidosTotal ?? 0}
                    </p>
                  </div>
                  <div className="bg-oro-cream/60 rounded-xl px-3 py-2">
                    <p className="text-[10px] text-oro-brown">{activos > 0 ? `${activos} activos` : "Compras"}</p>
                    <p className="text-sm font-bold text-oro-green">{formatCOP(totalCompras)}</p>
                  </div>
                </div>)}

              {editable || puedeCambiarEstadoUsuario ? (<div className={`mt-3 grid ${editable && puedeCambiarEstadoUsuario ? "grid-cols-2" : "grid-cols-1"} gap-2`}>
                  {editable && <Button variant="ghost" size="sm" fullWidth onClick={() => abrirEditarUsuario(usuario)}>
                    <Pencil size={14}/>
                    Editar
                  </Button>}
                  {puedeCambiarEstadoUsuario && <Button variant={usuario.activo ? "danger" : "outline"} size="sm" fullWidth onClick={() => cambiarEstadoUsuario(usuario)}>
                    {usuario.activo ? <UserX size={14}/> : <UserCheck size={14}/>}
                    {usuario.activo ? "Desactivar" : "Activar"}
                  </Button>}
                </div>) : (<div className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-oro-cream px-3 py-2 text-xs font-medium text-oro-brown">
                  <ShieldCheck size={14} className="text-oro-gold"/>
                  Cuenta protegida
                </div>)}
            </div>);
        })}
      </div>

      {usuariosFiltrados.length === 0 && (<div className="text-center py-12">
          <Users size={40} className="text-oro-light mx-auto mb-3"/>
          <p className="text-sm text-oro-brown">No se encontraron usuarios</p>
        </div>)}

      <Modal isOpen={modalAbierto} onClose={cerrarModal} title={usuarioEditandoId !== null ? "Editar usuario" : "Crear usuario"} footer={<div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={cerrarModal}>Cancelar</Button>
            <Button variant="primary" onClick={guardarUsuario}>
              {usuarioEditandoId !== null ? <Pencil size={16}/> : <UserPlus size={16}/>}
              {usuarioEditandoId !== null ? "Guardar cambios" : "Crear usuario"}
            </Button>
          </div>}>
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Nombre" value={nuevoUsuario.nombre} onChange={event => setNuevoUsuario(actual => ({ ...actual, nombre: event.target.value }))} placeholder="Ej. Laura"/>
            <Input label="Apellido" value={nuevoUsuario.apellido} onChange={event => setNuevoUsuario(actual => ({ ...actual, apellido: event.target.value }))} placeholder="Ej. Gómez"/>
          </div>
          <Input type="email" label="Correo electrónico" value={nuevoUsuario.email} onChange={event => setNuevoUsuario(actual => ({ ...actual, email: event.target.value }))} placeholder="usuario@panify.co"/>
          <Input type="tel" label="Teléfono" value={nuevoUsuario.telefono} onChange={event => setNuevoUsuario(actual => ({ ...actual, telefono: event.target.value }))} placeholder="300 000 0000"/>
          {usuarioEditandoId === null && (<Input type="password" label="Contraseña" value={nuevoUsuario.password} onChange={event => setNuevoUsuario(actual => ({ ...actual, password: event.target.value }))} autoComplete="new-password" placeholder="Contraseña de acceso"/>)}
          <Select label="Rol" value={nuevoUsuario.rol} onChange={event => setNuevoUsuario(actual => ({ ...actual, rol: event.target.value }))} options={[
            ...rolesDelFormulario.map(rol => ({ value: rol, label: rolLabel[rol] })),
        ]}/>
          {usuarioEditandoId !== null && currentRole === "admin" && (<p className="text-xs text-oro-brown">
              Solo puedes asignar roles de Cliente, Panadero o Domiciliario.
            </p>)}
          {currentRole !== "superadmin" && usuarioEditandoId === null && (<p className="text-xs text-oro-brown">
              Solo el Superadministrador puede crear cuentas con rol Administrador.
            </p>)}
          {nuevoUsuario.rol === "cliente" && (<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Dirección de entrega" value={nuevoUsuario.direccion} onChange={event => setNuevoUsuario(actual => ({ ...actual, direccion: event.target.value }))} placeholder="Cra. 15 #42-18"/>
            </div>)}
        </div>
      </Modal>

      {toast && (<Toast message={toast.message} type={toast.type} onClose={() => setToast(null)}/>)}
    </div>);
}
