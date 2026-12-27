/**
 * Cliente HTTP de la API de HelderSys.
 * El token se guarda en sessionStorage: se descarta al cerrar la pestana.
 */
/*
 * js/api.js
 *
 * Wrapper para llamadas fetch a la API (GET/POST/PUT/DELETE). Funcional: si
 * hay errores CORS o rutas 404, revisar la construcción de la BASE URL y
 * document.baseURI. Revisa headers (Authorization) si recibes 401.
 */
const Api = (() => {
    // index.php inyecta la ruta correcta; el respaldo solo aplica si se abre el HTML suelto.
    const BASE = (window.HELDERSYS_API_BASE || new URL('api/', document.baseURI).href).replace(/\/$/, '');
    const CLAVE_TOKEN = 'heldersys.token';
    const CLAVE_USUARIO = 'heldersys.usuario';

    function guardarSesion(token, usuario, permisos) {
        sessionStorage.setItem(CLAVE_TOKEN, token);
        sessionStorage.setItem(CLAVE_USUARIO, JSON.stringify({ ...usuario, permisos }));
    }

    function limpiarSesion() {
        sessionStorage.removeItem(CLAVE_TOKEN);
        sessionStorage.removeItem(CLAVE_USUARIO);
    }

    function token() {
        return sessionStorage.getItem(CLAVE_TOKEN);
    }

    function usuarioEnSesion() {
        try {
            return JSON.parse(sessionStorage.getItem(CLAVE_USUARIO) || 'null');
        } catch {
            return null;
        }
    }

    async function peticion(metodo, ruta, cuerpo, opciones = {}) {
        const cabeceras = { 'Accept': 'application/json' };
        const formulario = cuerpo instanceof FormData;
        if (cuerpo !== undefined && !formulario) cabeceras['Content-Type'] = 'application/json';
        const t = token();
        if (t) cabeceras['Authorization'] = `Bearer ${t}`;

        let respuesta;
        try {
            respuesta = await fetch(`${BASE}${ruta}`, {
                method: metodo,
                headers: cabeceras,
                body: cuerpo === undefined ? undefined : (formulario ? cuerpo : JSON.stringify(cuerpo))
            });
        } catch {
            const motivo = location.protocol === 'file:'
                ? 'Abriste el archivo directamente. Ingresa por http://localhost/heldersys/'
                : 'Verifica que Apache y MySQL estén activos en el panel de XAMPP.';
            throw new ApiError(`No se pudo conectar con el servidor. ${motivo}`, 0);
        }

        const datos = await respuesta.json().catch(() => null);

        if (!respuesta.ok) {
            if (respuesta.status === 401) limpiarSesion();
            throw new ApiError(datos?.mensaje || 'Error en la peticion.', respuesta.status, datos?.errores || {});
        }

        // conMeta conserva la paginacion que acompana al listado.
        if (opciones.conMeta) {
            return { datos: datos?.datos ?? [], paginacion: datos?.paginacion ?? { pagina: 1, paginas: 1 } };
        }

        return datos?.datos ?? datos;
    }

    class ApiError extends Error {
        constructor(mensaje, estado, errores = {}) {
            super(mensaje);
            this.estado = estado;
            this.errores = errores;
        }
    }

    return {
        ApiError,
        get: (ruta, opciones) => peticion('GET', ruta, undefined, opciones),
        post: (ruta, cuerpo) => peticion('POST', ruta, cuerpo),
        put: (ruta, cuerpo) => peticion('PUT', ruta, cuerpo),
        delete: (ruta) => peticion('DELETE', ruta),

        estaAutenticado: () => Boolean(token()),
        usuario: usuarioEnSesion,

        tienePermiso(codigo) {
            const u = usuarioEnSesion();
            return Boolean(u && Array.isArray(u.permisos) && u.permisos.includes(codigo));
        },

        async login(usuario, clave) {
            const datos = await peticion('POST', '/auth/login', { usuario, clave });
            guardarSesion(datos.token, datos.usuario, datos.permisos);
            return datos;
        },

        async logout() {
            try {
                await peticion('POST', '/auth/logout');
            } finally {
                limpiarSesion();
            }
        },

        /** Revalida el token contra el servidor y refresca los datos locales. */
        async perfil() {
            const datos = await peticion('GET', '/auth/perfil');
            guardarSesion(token(), datos, datos.permisos);
            return datos;
        }
    };
})();
