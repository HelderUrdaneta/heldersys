/*
 * js/script.js
 *
 * Funciones globales para UI: gestión de formularios, subida de archivos y
 * post-procesos para organizaciones (firmantes, logos). Puntos a revisar
 * cuando ocurren errores: rutas API (BASE), funciones de compatibilidad
 * (apiGet/apiPut) y el manejo de respuestas JSON (espera clave 'datos').
 */

// La tabla de inventario la sirve Tablas.inventario (js/tablas.js) desde la API.
function escaparHtml(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, (caracter) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[caracter]);
}

function cargarInventarioEjemplo() {
    Tablas.inventario.cargar(Tablas.inventario.pagina || 1);
}

// Compatibilidad: wrappers por si alguna parte antigua del código usa apiGet/apiPut
window.apiGet = async (ruta) => await Api.get(ruta);
window.apiPut = async (ruta, cuerpo) => await Api.put(ruta, cuerpo);
// Upload helper that respects the API base (project may be in a subfolder) and forwards auth token
window.apiUpload = async (ruta, formData) => {
    const BASE = (window.HELDERSYS_API_BASE || new URL('api/', document.baseURI).href).replace(/\/$/, '');
    const token = sessionStorage.getItem('heldersys.token');
    const headers = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(BASE + ruta, { method: 'POST', headers, body: formData });
    return res;
};

async function postProcessOrganizacion(orgId, tipo) {
    // Refresh full organización and refill form
    try {
        console.debug('postProcessOrganizacion start', { orgId, tipo });
        // Antes de refrescar/rellenar el formulario, recolectar los valores actuales
        // del representante y firmantes que el usuario pudo haber editado en la UI.
        // Si hacemos un GET+render primero, sobreescribimos inputs y perdemos edits.
        const firmantes = [];
        for (let i = 1; i <= 4; i++) {
            const buscarId = `buscar_firmante${i}_${tipo}`;
            const cedulaId = `cedula_firmante${i}_${tipo}`;
            const cargoId = `cargo_firmante${i}_${tipo}`;
            const telefonoId = `telefono_firmante${i}_${tipo}`;

            const buscarEl = document.getElementById(buscarId);
            const cedulaEl = document.getElementById(cedulaId);
            const cargoEl = document.getElementById(cargoId);
            const telefonoEl = document.getElementById(telefonoId);

            if (!buscarEl && !cedulaEl && !cargoEl && !telefonoEl) break;

            const entry = {};
            if (buscarEl && buscarEl.dataset && buscarEl.dataset.personaId) entry.persona_id = Number(buscarEl.dataset.personaId);
            if (cedulaEl && cedulaEl.value) entry.documento = cedulaEl.value.trim();
            if (cargoEl && cargoEl.value) entry.cargo = cargoEl.value.trim();
            if (telefonoEl && telefonoEl.value) entry.telefono = telefonoEl.value.trim();
            if (buscarEl && buscarEl.value) entry.nombre = buscarEl.value.trim();
            if (Object.keys(entry).length) firmantes.push(entry);
        }
        const repHiddenTop = document.getElementById(`representante_persona_id_${tipo}`);
        const repInputTop = document.getElementById(`representante_${tipo}`);
        const repCedTop = document.getElementById(`cedula_representante_${tipo}`);
        const repTelTop = document.getElementById(`telefono_representante_${tipo}`);
        const representantePayloadTop = {
            persona_id: (function(){ if(!repHiddenTop) return undefined; if(repHiddenTop.value === '') return null; return Number(repHiddenTop.value); })(),
            nombre: repInputTop ? repInputTop.value.trim() : undefined,
            documento: repCedTop ? repCedTop.value.trim() : undefined,
            telefono: repTelTop ? repTelTop.value.trim() : undefined
        };
        try { console.log('DEBUG payload representante+firmantes (pre-GET)', { tipo, representante: representantePayloadTop, firmantes: firmantes.map(f => ({ persona_id: f.persona_id ?? null, nombre: f.nombre ?? null, documento: f.documento ?? null, cargo: f.cargo ?? null })) }); } catch (e) {}

        const res = await Api.get('/organizaciones/' + orgId);
        console.debug('postProcessOrganizacion: initial GET response', res);
        if (res) {
            rellenarFormularioOrganizacion(res, tipo, tipo === 'consejo' ? 'telefono_consejo' : 'telefono1_comercio');
            renderFirmantesEnFormulario(res, tipo);
            renderLogosEnFormulario(res, tipo);
        }

        // Upload any selected logo inputs inside the form
        const form = document.querySelector(`#form_${tipo}`);
        if (!form) return;
        const fileInputs = form.querySelectorAll('input[type=file]');
        for (const fi of fileInputs) {
            if (fi.files && fi.files.length) {
                const fd = new FormData();
                fd.append('file', fi.files[0]);
                const tiposLogo = { [`logo1_${tipo}`]: 'logo1', [`logo2_${tipo}`]: 'logo2', [`logo_fondo_${tipo}`]: 'fondo' };
                fd.append('tipo', tiposLogo[fi.id] || fi.name || 'logo');
                try {
                    const up = await apiUpload('/organizaciones/' + orgId + '/upload-logo', fd);
                    const j = await up.json();
                    console.debug('upload-logo response', j);
                    if (j && j.datos) {
                        // Append ruta to logos list via API replace
                        const logos = (await Api.get('/organizaciones/' + orgId + '/logos')) || [];
                        console.debug('current logos before append', logos);
                        logos.push({ ruta: j.datos.ruta, tipo: j.datos.tipo });
                        console.debug('putting logos', logos);
                        await Api.put('/organizaciones/' + orgId + '/logos', logos);
                        // Refresh previews
                        const full = await Api.get('/organizaciones/' + orgId);
                        console.debug('full after logos put', full);
                        renderLogosEnFormulario(full, tipo);
                    }
                } catch (e) {
                    console.error('Error subiendo logo', e);
                }
            }
        }

        
        // Always attempt to sync firmantes (even empty array) so that clearing the form
        // removes existing firmantes in the DB. The backend expects an array.
        try {
            console.debug('putting firmantes', firmantes);
            // Check permission client-side to avoid silent 403s
            if (Api.tienePermiso && !Api.tienePermiso('config.gestionar')) {
                console.warn('No tiene permiso config.gestionar: omitiendo PUT firmantes');
            } else {
                const respFirm = await Api.put('/organizaciones/' + orgId + '/firmantes', firmantes);
                console.debug('firmantes PUT response', respFirm);
            }
        } catch (err) {
            console.error('Error PUT firmantes', err);
            try {
                const msg = err.mensaje || err.message || JSON.stringify(err);
                Swal.fire('Error guardando firmantes', msg, 'error');
            } catch (e) { /* ignore */ }
        }
        try {
            const afterFirm = await Api.get('/organizaciones/' + orgId);
            console.debug('full after firmantes put', afterFirm);
        } catch (err) {
            console.error('Error fetching full after firmantes put', err);
        }
        // Última verificación/fetch para asegurar que la UI muestre el estado final.
        try {
            await new Promise(r => setTimeout(r, 200)); // pequeño retraso para evitar races con otros listeners
            const final = await Api.get('/organizaciones/' + orgId);
            if (final) {
                rellenarFormularioOrganizacion(final, tipo, tipo === 'consejo' ? 'telefono_consejo' : 'telefono1_comercio');
                renderFirmantesEnFormulario(final, tipo);
                renderLogosEnFormulario(final, tipo);

                // Asegurar que el input buscador principal refleje la organización actual
                const buscarId = tipo === 'consejo' ? 'buscar_consejo' : 'buscar_comercio';
                const buscarEl = document.getElementById(buscarId);
                if (buscarEl) {
                    buscarEl.value = final.nombre || buscarEl.value;
                    buscarEl.dataset.organizacionId = final.id;
                    // eliminar bandera de datalist seleccionado para evitar que un evento externo la reemplace
                    delete buscarEl.dataset.seleccionado;
                }
                    // También actualizar cualquier modal de detalle abierto y filas de tablas que contengan el registro
                    try {
                        const modalDet = document.getElementById('modalOrganizacionDetalle');
                        if (modalDet) {
                            modalDet.dataset.organizacionId = final.id || '';
                            modalDet.dataset.organizacionRegistro = JSON.stringify(final);
                        }
                        // Actualizar filas de tablas: buscar tr con data-id igual al id, o data-registro que contenga el id
                        const trs = document.querySelectorAll('tr[data-id], tr[data-registro]');
                        trs.forEach(tr => {
                            try {
                                if (tr.dataset.id && Number(tr.dataset.id) === Number(final.id)) {
                                    tr.dataset.registro = encodeURIComponent(JSON.stringify(final));
                                } else if (tr.dataset.registro) {
                                    // intentar parsear el registro almacenado y comparar id
                                    const parsed = JSON.parse(decodeURIComponent(tr.dataset.registro));
                                    if (parsed && Number(parsed.id) === Number(final.id)) {
                                        tr.dataset.registro = encodeURIComponent(JSON.stringify(final));
                                    }
                                }
                            } catch (e) { /* ignore per-row parse errors */ }
                        });
                    } catch (e) {
                        console.warn('No se pudo actualizar cache de filas/modales tras guardar organización', e);
                    }
            }
        } catch (e) {
            console.error('postProcessOrganizacion final fetch failed', e);
        }
    } catch (e) {
        console.error('postProcessOrganizacion', e);
    }
}

// Debug helper: solicita al backend un informe de consistencia y lo muestra en consola
async function debugOrganizacion(orgId) {
    if (!orgId) return console.warn('debugOrganizacion: id requerido');
    try {
        console.group(`Debug organización ${orgId} - inicio`);
        const before = await fetch('/api/organizaciones/' + orgId + '/debug');
        const jb = await before.json();
        console.log('DEBUG RESULT:', jb);
        if (jb && jb.datos) {
            console.table(jb.datos.checks.map(c => ({ name: c.name, ok: c.ok, value: c.value || null, note: c.note })));
            console.log('Organización:', jb.datos.org);
            console.log('Persona:', jb.datos.persona);
            console.log('Direcciones (por organización):', jb.datos.direcciones_by_organizacion);
            console.log('Direcciones (por persona):', jb.datos.direcciones_by_persona);
        }
        console.groupEnd();
    } catch (e) {
        console.error('Error debugOrganizacion', e);
    }
}

// Exponer en ventana para pruebas manuales desde consola
window.debugOrganizacion = debugOrganizacion;

// --- FUNCIÓN PARA CONFIRMAR Y ELIMINAR PRODUCTO/SERVICIO (solo demo visual) ---
function confirmarEliminarProducto(codigo) {
    const item = inventarioEjemplo.find(p => p.codigo === codigo);
    if (!item) return;

    Swal.fire({
        title: '¿Eliminar producto/servicio?',
        text: `¿Estás seguro que deseas eliminar "${item.nombre}"? Esta acción no se puede deshacer.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar',
        reverseButtons: true
    }).then((result) => {
        if (result.isConfirmed) {
            // Eliminar del array temporal
            const idx = inventarioEjemplo.findIndex(p => p.codigo === codigo);
            if (idx !== -1) {
                inventarioEjemplo.splice(idx, 1);
                cargarInventarioEjemplo();
                Swal.fire({
                    icon: 'success',
                    title: 'Eliminado',
                    text: `El producto/servicio "${item.nombre}" ha sido eliminado.`,
                    timer: 1800,
                    showConfirmButton: false
                });
            }
        }
    });
}

// --- FUNCIÓN PARA CONFIRMAR Y ELIMINAR CLIENTE (solo demo visual) ---
function confirmarEliminarCliente(codigo) {
    const item = clientesEjemplo.find(p => p.codigo === codigo);
    if (!item) return;

    Swal.fire({
        title: '¿Eliminar cliente?',
        text: `¿Estás seguro que deseas eliminar "${item.nombre}"? Esta acción no se puede deshacer.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar',
        reverseButtons: true
    }).then((result) => {
        if (result.isConfirmed) {
            // Eliminar del array temporal
            const idx = clientesEjemplo.findIndex(p => p.codigo === codigo);
            if (idx !== -1) {
                clientesEjemplo.splice(idx, 1);
                cargarClientesEjemplo();
                Swal.fire({
                    icon: 'success',
                    title: 'Eliminado',
                    text: `El cliente "${item.nombre}" ha sido eliminado.`,
                    timer: 1800,
                    showConfirmButton: false
                });
            }
        }
    });
}

// --- FUNCIÓN PARA MOSTRAR DETALLE DE CLIENTE EN MODAL ---
function mostrarDetalleCliente(codigo) {
    const item = clientesEjemplo.find(p => p.codigo === codigo);
    if (!item) return;
    document.getElementById('detalle_cliente_nombre').textContent = item.nombre || '';
    document.getElementById('detalle_cliente_cedula').textContent = item.codigo || '';
    document.getElementById('detalle_cliente_telefono').textContent = item.telefono || '';
    document.getElementById('detalle_cliente_correo').textContent = item.correo || '';
    document.getElementById('detalle_cliente_estado').textContent = item.estado || '';
    document.getElementById('detalle_cliente_direccion').textContent = item.direccion || '';
    const modal = new bootstrap.Modal(document.getElementById('detalleClienteModal'));
    modal.show();
}

// --- MULTI-MONEDA: Tasas de cambio y lógica de precios ---
let tasaUsdBs = 40.00;
let tasaUsdCop = 4000;

function setValueIfExists(id, value) {
    const el = document.getElementById(id);
    if (el) el.value = value;
}

function validarImagenArticulo(archivo) {
    if (!archivo) return '';
    if (archivo.size === 0 || archivo.size > 5 * 1024 * 1024) return 'La imagen debe contener datos y pesar como máximo 5 MB.';
    if (archivo.type && !['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(archivo.type)) {
        return 'Seleccione una imagen JPEG, PNG, GIF o WebP.';
    }
    return '';
}

function empaquetarImagenes(datos, archivos) {
    const adjuntos = archivos.filter(([, archivo]) => archivo);
    if (!adjuntos.length) return datos;
    const formulario = new FormData();
    formulario.append('datos', JSON.stringify(datos));
    adjuntos.forEach(([campo, archivo]) => formulario.append(campo, archivo));
    return formulario;
}

function mostrarImagenArticulo(elemento, ruta) {
    elemento.hidden = !ruta;
    if (ruta) elemento.src = ruta;
    else elemento.removeAttribute('src');
}

function obtenerLogosOrganizacion(logos) {
    const mapa = { logo1: null, logo2: null, fondo: null };
    const sinTipo = [];
    const vistas = new Set();
    (Array.isArray(logos) ? logos : []).forEach(logo => {
        if (!logo?.ruta || vistas.has(logo.ruta)) return;
        vistas.add(logo.ruta);
        const tipo = logo.tipo === 'logo_fondo' ? 'fondo' : logo.tipo;
        if (Object.hasOwn(mapa, tipo)) mapa[tipo] = logo.ruta;
        else sinTipo.push(logo.ruta);
    });
    Object.keys(mapa).forEach(tipo => {
        if (!mapa[tipo] && sinTipo.length) mapa[tipo] = sinTipo.shift();
    });
    return mapa;
}

/** Normaliza una ruta pública de logo a una URL absoluta usable en el navegador.
 * - Si la ruta ya es absoluta (http/https) la devuelve tal cual.
 * - Si comienza con '/' la convierte en origin + ruta.
 * - Si es relativa (p.ej. 'uploads/...') la antepone el root del sitio (primer segmento de la ruta actual).
 */
function resolvePublicUrl(ruta) {
    if (!ruta) return ruta;
    try {
        if (/^https?:\/\//i.test(ruta)) return ruta;
        // ruta absoluta en servidor (empieza con /)
        if (ruta.startsWith('/')) return window.location.origin + ruta;

        // Construir root del sitio: /<primer-segmento>
        const parts = window.location.pathname.split('/').filter(Boolean);
        const root = parts.length ? '/' + parts[0] : '';
        return window.location.origin + root + '/' + ruta.replace(/^\/+/, '');
    } catch (e) {
        return ruta;
    }
}

function setTextIfExists(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

function actualizarEtiquetasTasas() {
    setTextIfExists('header_tasa_bs', Number(tasaUsdBs).toFixed(2));
    setTextIfExists('header_tasa_cop', Number(tasaUsdCop).toFixed(0));
    setTextIfExists('rel_tasa_bs', Number(tasaUsdBs).toFixed(2));
    setTextIfExists('rel_tasa_cop', Number(tasaUsdCop).toFixed(0));
    setTextIfExists('cfg_rel_tasa_bs', Number(tasaUsdBs).toFixed(2));
    setTextIfExists('cfg_rel_tasa_cop', Number(tasaUsdCop).toFixed(0));
}

function actualizarHintMoneda(inputId, hintId) {
    const value = parseFloat(document.getElementById(inputId)?.value) || 0;
    const bs = (value * tasaUsdBs).toFixed(2);
    const cop = (value * tasaUsdCop).toFixed(0);
    setTextIfExists(hintId, `Equivalente: Bs. ${bs} | COP ${cop}`);
}

function aplicarTasasGuardadas(tasas) {
    const bs = Number(tasas.find(t => t.codigo === 'VES')?.tasa);
    const cop = Number(tasas.find(t => t.codigo === 'COP')?.tasa);
    if (!Number.isFinite(bs) || bs <= 0 || !Number.isFinite(cop) || cop <= 0) throw new Error('Faltan tasas vigentes de VES o COP.');
    tasaUsdBs = bs;
    tasaUsdCop = cop;
    setValueIfExists('tasa_usd_bs', tasaUsdBs);
    setValueIfExists('tasa_usd_cop', tasaUsdCop);
    setValueIfExists('cfg_tasa_usd_bs', tasaUsdBs);
    setValueIfExists('cfg_tasa_usd_cop', tasaUsdCop);
    // También refresca tasas en formularios de producto y servicio
    const prodBs = document.getElementById('tasa_usd_bs_producto');
    const prodCop = document.getElementById('tasa_usd_cop_producto');
    if (prodBs) prodBs.value = tasaUsdBs;
    if (prodCop) prodCop.value = tasaUsdCop;
    const servBs = document.getElementById('tasa_usd_bs_servicio');
    const servCop = document.getElementById('tasa_usd_cop_servicio');
    if (servBs) servBs.value = tasaUsdBs;
    if (servCop) servCop.value = tasaUsdCop;
    actualizarEtiquetasTasas();
}
async function cargarTasas() {
    try {
        aplicarTasasGuardadas(await Api.get('/tasas'));
        refrescarPreciosInventario();
        refrescarPreciosFormularios();
    } catch (error) {
        Swal.fire('No se pudieron cargar las tasas', error.message, 'error');
    }
}

// Actualizar tasas desde el panel
document.addEventListener('DOMContentLoaded', function() {
    cargarTasas();

    async function aplicarActualizacionTasas(origen = 'inventario') {
        const boton = document.getElementById(origen === 'config' ? 'actualizar_tasas_global' : 'actualizar_tasas');
        if (boton.disabled) return;
        boton.disabled = true;
        try {
            const prefijo = origen === 'config' ? 'cfg_' : '';
            aplicarTasasGuardadas(await Api.post('/tasas', { tasas: [
                { codigo: 'VES', tasa: document.getElementById(`${prefijo}tasa_usd_bs`).value },
                { codigo: 'COP', tasa: document.getElementById(`${prefijo}tasa_usd_cop`).value }
            ] }));
            refrescarPreciosInventario();
            refrescarPreciosFormularios();
            Swal.fire({ icon: 'success', title: 'Tasas guardadas', timer: 1200, showConfirmButton: false });
        } catch (error) { Swal.fire('No se pudieron guardar las tasas', error.message, 'error'); }
        finally { boton.disabled = false; }
    }

    document.getElementById('actualizar_tasas')?.addEventListener('click', function() {
        aplicarActualizacionTasas('inventario');
    });

    document.getElementById('actualizar_tasas_global')?.addEventListener('click', function() {
        aplicarActualizacionTasas('config');
    });
});

// --- Lógica para refrescar precios en inventario (tabla dinámica) ---
function refrescarPreciosInventario() {
    const tbody = document.getElementById('tbody_inventario');
    if (!tbody) return;
    // Suponiendo que cada fila tiene dataset con precioUsd
    Array.from(tbody.querySelectorAll('tr')).forEach(tr => {
        const precioUsd = parseFloat(tr.dataset.preciousd) || 0;
        const tdBs = tr.querySelector('.precio-bs');
        const tdCop = tr.querySelector('.precio-cop');
        if (tdBs) tdBs.textContent = (precioUsd * tasaUsdBs).toLocaleString('es-VE', { style: 'currency', currency: 'VES', minimumFractionDigits: 2 });
        if (tdCop) tdCop.textContent = (precioUsd * tasaUsdCop).toLocaleString('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 2 });
    });
}

// --- Lógica para mostrar precios multi-moneda en formularios de producto y servicio ---
function refrescarPreciosFormularios() {
    // PRODUCTO
    const precioUsd = parseFloat(document.getElementById('precio_producto')?.value) || 0;
    document.getElementById('precio_producto_bs')?.setAttribute('value', (precioUsd * tasaUsdBs).toFixed(2));
    document.getElementById('precio_producto_cop')?.setAttribute('value', (precioUsd * tasaUsdCop).toFixed(2));
    // Detal, Mayor, Mayor-Mayor (si existen)
    const detal = parseFloat(document.getElementById('precio_detal_producto')?.value) || 0;
    const mayor = parseFloat(document.getElementById('precio_mayor_producto')?.value) || 0;
    const mayormayor = parseFloat(document.getElementById('precio_mayor_mayor_producto')?.value) || 0;
    document.getElementById('precio_detal_producto_bs')?.setAttribute('value', (detal * tasaUsdBs).toFixed(2));
    document.getElementById('precio_mayor_producto_bs')?.setAttribute('value', (mayor * tasaUsdBs).toFixed(2));
    document.getElementById('precio_mayor_mayor_producto_bs')?.setAttribute('value', (mayormayor * tasaUsdBs).toFixed(2));
    document.getElementById('precio_detal_producto_cop')?.setAttribute('value', (detal * tasaUsdCop).toFixed(2));
    document.getElementById('precio_mayor_producto_cop')?.setAttribute('value', (mayor * tasaUsdCop).toFixed(2));
    document.getElementById('precio_mayor_mayor_producto_cop')?.setAttribute('value', (mayormayor * tasaUsdCop).toFixed(2));
    // SERVICIO
    const detalS = parseFloat(document.getElementById('precio_detal_servicio')?.value) || 0;
    const mayorS = parseFloat(document.getElementById('precio_mayor_servicio')?.value) || 0;
    const mayormayorS = parseFloat(document.getElementById('precio_mayor_mayor_servicio')?.value) || 0;
    document.getElementById('precio_detal_servicio_bs')?.setAttribute('value', (detalS * tasaUsdBs).toFixed(2));
    document.getElementById('precio_mayor_servicio_bs')?.setAttribute('value', (mayorS * tasaUsdBs).toFixed(2));
    document.getElementById('precio_mayor_mayor_servicio_bs')?.setAttribute('value', (mayormayorS * tasaUsdBs).toFixed(2));
    document.getElementById('precio_detal_servicio_cop')?.setAttribute('value', (detalS * tasaUsdCop).toFixed(2));
    document.getElementById('precio_mayor_servicio_cop')?.setAttribute('value', (mayorS * tasaUsdCop).toFixed(2));
    document.getElementById('precio_mayor_mayor_servicio_cop')?.setAttribute('value', (mayormayorS * tasaUsdCop).toFixed(2));

    // Factura de compra
    const fcCompra = parseFloat(document.getElementById('fc_precio_compra_producto')?.value) || 0;
    const fcDetal = parseFloat(document.getElementById('fc_precio_detal_producto')?.value) || 0;
    const fcMayor = parseFloat(document.getElementById('fc_precio_mayor_producto')?.value) || 0;
    const fcMMayor = parseFloat(document.getElementById('fc_precio_mmayor_producto')?.value) || 0;

    setTextIfExists('hint_fc_precio_compra_producto', `Equivalente: Bs. ${(fcCompra * tasaUsdBs).toFixed(2)} | COP ${(fcCompra * tasaUsdCop).toFixed(0)}`);
    setTextIfExists('hint_fc_precio_detal_producto', `Equivalente: Bs. ${(fcDetal * tasaUsdBs).toFixed(2)} | COP ${(fcDetal * tasaUsdCop).toFixed(0)}`);
    setTextIfExists('hint_fc_precio_mayor_producto', `Equivalente: Bs. ${(fcMayor * tasaUsdBs).toFixed(2)} | COP ${(fcMayor * tasaUsdCop).toFixed(0)}`);
    setTextIfExists('hint_fc_precio_mmayor_producto', `Equivalente: Bs. ${(fcMMayor * tasaUsdBs).toFixed(2)} | COP ${(fcMMayor * tasaUsdCop).toFixed(0)}`);

    // Nota / Factura venta
    actualizarHintMoneda('precio_unitario_nota', 'hint_precio_unitario_nota');
    actualizarHintMoneda('precio_unitario_factura', 'hint_precio_unitario_factura');

    // Producto y servicio
    actualizarHintMoneda('precio_detal_producto', 'hint_precio_detal_producto');
    actualizarHintMoneda('precio_mayor_producto', 'hint_precio_mayor_producto');
    actualizarHintMoneda('precio_mayor_mayor_producto', 'hint_precio_mayor_mayor_producto');
    actualizarHintMoneda('precio_detal_servicio', 'hint_precio_detal_servicio');
    actualizarHintMoneda('precio_mayor_servicio', 'hint_precio_mayor_servicio');
    actualizarHintMoneda('precio_mayor_mayor_servicio', 'hint_precio_mayor_mayor_servicio');
}

// Eventos para actualizar precios en tiempo real
document.addEventListener('input', function(e) {
  if ([
    'precio_producto', 'precio_detal_producto', 'precio_mayor_producto', 'precio_mayor_mayor_producto',
        'precio_detal_servicio', 'precio_mayor_servicio', 'precio_mayor_mayor_servicio',
        'fc_precio_compra_producto', 'fc_precio_detal_producto', 'fc_precio_mayor_producto', 'fc_precio_mmayor_producto',
        'precio_unitario_nota', 'precio_unitario_factura'
  ].includes(e.target.id)) {
    refrescarPreciosFormularios();
  }
});

// Al cargar, refrescar precios en formularios
document.addEventListener('DOMContentLoaded', refrescarPreciosFormularios);

// --- NAVEGACIÓN CENTRALIZADA ENTRE PÁGINAS PRINCIPALES ---
function showPage(pageId) {
  // Oculta todas las páginas
  document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
  // Muestra la página seleccionada
  const page = document.getElementById(pageId + '-page');
  if (page) page.style.display = '';
}

// Asigna eventos a los enlaces del menú lateral
// document.addEventListener('DOMContentLoaded', function() {
//   document.querySelectorAll('[data-page]').forEach(link => {
//     link.addEventListener('click', function(e) {
//       const page = this.getAttribute('data-page');
//       if (page) {
//         showPage(page);
//         // Quitar clase activa de todos los menús
//         document.querySelectorAll('.sidebar-menu li').forEach(li => li.classList.remove('active'));
//         // Agregar clase activa al menú actual
//         if (this.parentElement) this.parentElement.classList.add('active');
//       }
//     });
//   });
//   // Mostrar dashboard por defecto al cargar
//   showPage('dashboard');
// });
// --- CLIENTES EN MEMORIA Y LÓGICA DE FIRMANTES ---

// Proveedores mostrados en la factura de compra; se llenan al buscarlos en la API.
const proveedoresFacturaCompra = [];

function renderDatosProveedorFacturaCompra(proveedor) {
    const box = document.getElementById('datos_proveedor');
    if (!box) return;
    if (!proveedor) {
        box.innerHTML = '<div class="alert alert-warning mb-0">Proveedor no encontrado. Puedes agregarlo con el botón <strong>+</strong>.</div>';
        return;
    }
    box.innerHTML = `
        <div class="alert alert-success mb-0">
            <strong>${escaparHtml(proveedor.nombre)}</strong><br>
            RIF: ${escaparHtml(proveedor.rif)}<br>
            Teléfono: ${escaparHtml(proveedor.telefono || '-')}<br>
            Dirección: ${escaparHtml(proveedor.direccion || '-')}
        </div>
    `;
}

/** Render provider info into a target container (defaults to #datos_proveedor). */
function renderDatosProveedor(proveedor, targetId = 'datos_proveedor') {
    const box = document.getElementById(targetId);
    if (!box) return;
    if (!proveedor) {
        box.innerHTML = '<div class="alert alert-warning mb-0">Proveedor no encontrado. Puedes agregarlo con el botón <strong>+</strong>.</div>';
        return;
    }
    box.innerHTML = `
        <div class="alert alert-success mb-0">
            <strong>${escaparHtml(proveedor.nombre)}</strong><br>
            RIF: ${escaparHtml(proveedor.rif || proveedor.documento || '-')}<br>
            Teléfono: ${escaparHtml(proveedor.telefono || '-')}<br>
            Dirección: ${escaparHtml(proveedor.direccion || '-')}
        </div>
    `;
}

document.getElementById('buscar_proveedor')?.addEventListener('click', async function() {
    const termino = document.getElementById('rif_proveedor')?.value.trim();
    if (!termino) {
        Swal.fire('Dato requerido', 'Ingrese el nombre o RIF del proveedor.', 'warning');
        return;
    }

    try {
        const resultados = await Api.get(`/buscar?tipo=cliente_proveedor&q=${encodeURIComponent(termino)}`);
        const proveedor = resultados[0];
        const campo = document.getElementById('rif_proveedor');
        if (proveedor) {
            campo.value = proveedor.etiqueta;
            campo.dataset.seleccionado = '1';
            guardarSeleccionProveedor(proveedor, campo);
        } else {
            delete campo.dataset.seleccionado;
            limpiarSeleccionProveedor(campo);
        }
        renderDatosProveedorFacturaCompra(proveedor ? { ...proveedor, rif: proveedor.documento } : null);
    } catch (error) {
        Swal.fire('Error de búsqueda', error.message, 'error');
    }
});

document.getElementById('guardar_proveedor')?.addEventListener('click', function() {
    (async () => {
        const rifRaw = document.getElementById('proveedor_rif')?.value.trim();
        const nombre = document.getElementById('proveedor_nombre')?.value.trim();
        const telefono = document.getElementById('proveedor_telefono')?.value.trim();
        const direccion = document.getElementById('proveedor_direccion')?.value.trim();

        if (!rifRaw || !nombre) {
            Swal.fire('Faltan datos', 'RIF y Nombre son obligatorios.', 'warning');
            return;
        }

        // Parse RIF into tipo and numero (e.g. J-12345678-9 or J12345678)
        function parseDocumento(r) {
            let s = (r || '').toUpperCase().replace(/\s+/g, '');
            let tipo = 'J';
            let num = s;
            if (s.includes('-')) {
                const parts = s.split('-').filter(Boolean);
                if (parts.length >= 2) {
                    tipo = parts[0];
                    // conservar guiones en la parte restante (p.ej. 12345678-9)
                    num = parts.slice(1).join('-');
                }
            } else if (/^[A-Z]/.test(s)) {
                tipo = s.charAt(0);
                num = s.slice(1);
            }
            // conservar dígitos y guiones, eliminar otros caracteres
            num = num.replace(/[^0-9-]/g, '').replace(/\s+/g, '');
            return { tipo_documento: tipo, numero_documento: num };
        }

        const doc = parseDocumento(rifRaw);

        try {
            const payload = {
                tipo_documento: doc.tipo_documento,
                numero_documento: doc.numero_documento,
                nombre,
                telefono,
                direccion
            };

            const creado = await Api.post('/proveedores', payload);

            // Push to local array for invoice flow and display
            const proveedorLocal = { rif: creado.documento || `${doc.tipo_documento}-${doc.numero_documento}`, nombre: creado.nombre || nombre, telefono: creado.telefono || telefono, direccion: creado.direccion || direccion, rol_id: creado.rol_id };
            proveedoresFacturaCompra.push(proveedorLocal);
            document.getElementById('rif_proveedor').value = proveedorLocal.rif;
            renderDatosProveedorFacturaCompra(proveedorLocal);

            const modal = bootstrap.Modal.getInstance(document.getElementById('proveedorModal'));
            if (modal) modal.hide();
            document.getElementById('form_proveedor')?.reset();

            // Refrescar listas/datalists que muestran proveedores
            if (typeof window.cargarProveedores === 'function') window.cargarProveedores();

            Swal.fire({ icon: 'success', title: 'Proveedor agregado', timer: 1300, showConfirmButton: false });
        } catch (error) {
            const detalle = Object.values(error.errores || {}).join(' ');
            Swal.fire('No se pudo guardar', detalle || error.message || String(error), 'error');
        }
    })();
});

let productosPedido = [];
let pedidoGuardado = null;

function nombrePresentacionPedido(presentacion) {
    return presentacion ? presentacion[0].toUpperCase() + presentacion.slice(1) : '-';
}

// Autocompletar productos al escribir en el input
function configurarBuscadorArticulo(inputId, datalistId, campos = {}) {
    return Buscador.conectar({
        input: inputId,
        datalist: datalistId,
        tipo: 'articulo',
        alSeleccionar: (articulo, campo) => {
            campo.dataset.articuloId = articulo.id;
            campo.dataset.codigo = articulo.codigo;
            if (campos.precio) setValueIfExists(campos.precio, articulo.precio_detal ?? '');
            if (campos.iva) setValueIfExists(campos.iva, articulo.exento == 1 ? 0 : articulo.tasa_iva_venta);
        },
        alLimpiar: (campo) => {
            delete campo.dataset.articuloId;
            delete campo.dataset.codigo;
        }
    });
}

function limpiarFormularioProductoPedido() {
    const campo = document.getElementById('producto_pedido');
    campo.value = '';
    delete campo.dataset.articuloId;
    delete campo.dataset.codigo;
    delete campo.dataset.seleccionado;
    document.getElementById('cantidad_pedido').value = '1';
    document.getElementById('presentacion_pedido').value = 'unidad';
    document.getElementById('observaciones_pedido').value = '';
    const boton = document.getElementById('agregar_producto_pedido');
    delete boton.dataset.editIdx;
    boton.textContent = 'Agregar';
    document.getElementById('cancelar_edicion_pedido').classList.add('d-none');
}

document.getElementById('cancelar_edicion_pedido').addEventListener('click', limpiarFormularioProductoPedido);

document.getElementById('agregar_producto_pedido').addEventListener('click', function() {
    const campo = document.getElementById('producto_pedido');
    const nombre = campo.value.trim();
    const cantidadInput = document.getElementById('cantidad_pedido');
    const cantidad = Number(cantidadInput.value);
    const presentacion = document.getElementById('presentacion_pedido').value;
    const observaciones = document.getElementById('observaciones_pedido').value.trim();

    if (!nombre || nombre.length > 150) {
        Swal.fire('Producto requerido', 'Indique un nombre de hasta 150 caracteres.', 'warning');
        return;
    }
    if (!cantidadInput.value || !cantidadInput.validity.valid || !Number.isFinite(cantidad) || cantidad <= 0) {
        Swal.fire('Cantidad inválida', 'Indique una cantidad mayor que cero, con hasta tres decimales.', 'warning');
        return;
    }
    const producto = {
        articulo_id: campo.dataset.articuloId ? Number(campo.dataset.articuloId) : null,
        codigo: campo.dataset.codigo || null,
        nombre, cantidad, presentacion, observaciones
    };
    const idxEdit = this.dataset.editIdx;
    if (idxEdit !== undefined) productosPedido[Number(idxEdit)] = producto;
    else productosPedido.push(producto);
    cargarTablaProductosPedido();
    limpiarFormularioProductoPedido();
});

function cargarTablaProductosPedido() {
    const tbody = document.getElementById('tbody_productos_pedido');
    tbody.innerHTML = productosPedido.map((p, idx) => `
            <tr>
                <td>${escaparHtml(p.nombre)}${p.articulo_id ? ` <small class="text-muted">${escaparHtml(p.codigo)}</small>` : ' <span class="badge bg-warning text-dark">Nuevo</span>'}</td>
                <td>${p.cantidad}</td>
                <td>${escaparHtml(nombrePresentacionPedido(p.presentacion))}</td>
                <td>${escaparHtml(p.observaciones)}</td>
                <td>
                    <button type="button" class="btn btn-sm btn-info" title="Ver detalle" aria-label="Ver detalle" onclick="verDetalleProductoPedido(${idx})"><i class="fas fa-eye"></i></button>
                    <button type="button" class="btn btn-sm btn-warning" title="Editar" aria-label="Editar" onclick="editarProductoPedido(${idx})"><i class="fas fa-edit"></i></button>
                    <button type="button" class="btn btn-sm btn-danger" title="Eliminar" aria-label="Eliminar" onclick="eliminarProductoPedido(${idx})"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `).join('');
}

window.verDetalleProductoPedido = async function(idx) {
    const p = productosPedido[idx];
    if (!p) return;
    try {
        const articulo = p.articulo_id ? await Api.get(`/articulos/${p.articulo_id}`) : null;
        const detalles = [
            ['Producto', p.nombre],
            ['Código', p.codigo || 'Producto nuevo'],
            ['Cantidad solicitada', p.cantidad],
            ['Presentación', nombrePresentacionPedido(p.presentacion)],
            ['Observaciones', p.observaciones || '-']
        ];
        if (articulo) {
            detalles.push(['Descripción', articulo.descripcion || '-'], ['Existencias actuales', articulo.stock_actual]);
        }
        Swal.fire({
            title: 'Detalle del producto',
            html: detalles.map(([etiqueta, valor]) => `<p><strong>${escaparHtml(etiqueta)}:</strong> ${escaparHtml(String(valor))}</p>`).join(''),
            icon: 'info'
        });
    } catch (error) {
        Swal.fire('No se pudo cargar el detalle', error.message || 'Ocurrió un error.', 'error');
    }
};

window.editarProductoPedido = function(idx) {
    const p = productosPedido[idx];
    if (!p) return;
    const campo = document.getElementById('producto_pedido');
    campo.value = p.nombre;
    if (p.articulo_id) {
        campo.dataset.articuloId = p.articulo_id;
        campo.dataset.codigo = p.codigo;
        campo.dataset.seleccionado = '1';
    } else {
        delete campo.dataset.articuloId;
        delete campo.dataset.codigo;
        delete campo.dataset.seleccionado;
    }
    document.getElementById('cantidad_pedido').value = p.cantidad;
    document.getElementById('presentacion_pedido').value = p.presentacion;
    document.getElementById('observaciones_pedido').value = p.observaciones || '';
    const boton = document.getElementById('agregar_producto_pedido');
    boton.dataset.editIdx = idx;
    boton.textContent = 'Actualizar';
    document.getElementById('cancelar_edicion_pedido').classList.remove('d-none');
    campo.focus();
};

window.eliminarProductoPedido = function(idx) {
    const p = productosPedido[idx];
    if (!p) return;
    Swal.fire({
        title: '¿Eliminar producto del pedido?',
        text: `¿Estás seguro que deseas eliminar "${p.nombre}" del pedido?`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar',
        reverseButtons: true
    }).then((result) => {
        if (result.isConfirmed) {
            const boton = document.getElementById('agregar_producto_pedido');
            if (boton.dataset.editIdx !== undefined) {
                const editIdx = Number(boton.dataset.editIdx);
                if (editIdx === idx) limpiarFormularioProductoPedido();
                else if (editIdx > idx) boton.dataset.editIdx = editIdx - 1;
            }
            productosPedido.splice(idx, 1);
            cargarTablaProductosPedido();
        }
    });
};

function descargarPedidoPdf(pedido) {
    if (!window.jspdf?.jsPDF) throw new Error('No se pudo cargar la biblioteca para generar el PDF.');
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'letter' });
    const ancho = doc.internal.pageSize.getWidth() - 30;
    const limite = doc.internal.pageSize.getHeight() - 18;
    let y = 18;
    function escribir(texto, negrita = false) {
        doc.setFont('helvetica', negrita ? 'bold' : 'normal');
        const lineas = doc.splitTextToSize(String(texto), ancho);
        for (const linea of lineas) {
            if (y > limite) { doc.addPage(); y = 18; }
            doc.text(linea, 15, y);
            y += 6;
        }
    }
    doc.setFontSize(15);
    escribir('ORDEN DE PEDIDO A PROVEEDOR', true);
    doc.setFontSize(10);
    escribir(`Número: ${pedido.numero}    Fecha: ${pedido.fecha}`);
    escribir(`Proveedor: ${pedido.proveedor_nombre}`, true);
    escribir(`Documento: ${pedido.proveedor_documento}`);
    escribir(`Teléfono: ${pedido.proveedor_telefono || '-'}    Correo: ${pedido.proveedor_correo || '-'}`);
    escribir(`Dirección: ${pedido.proveedor_direccion || '-'}`);
    y += 5;
    escribir('PRODUCTOS SOLICITADOS', true);
    const columnas = [10, 62, 22, 32, ancho - 126];
    const titulos = ['N°', 'Producto', 'Cantidad', 'Presentación', 'Observaciones'];
    const altoLinea = 5;
    function filaTabla(celdas, altura, negrita = false) {
        let x = 15;
        doc.setFont('helvetica', negrita ? 'bold' : 'normal');
        celdas.forEach((lineas, i) => {
            doc.rect(x, y, columnas[i], altura);
            lineas.forEach((linea, j) => doc.text(linea, x + 2, y + 4.5 + j * altoLinea));
            x += columnas[i];
        });
        y += altura;
    }
    function encabezadoTabla() {
        if (y + 8 > limite) { doc.addPage(); y = 18; }
        filaTabla(titulos.map(titulo => [titulo]), 8, true);
    }
    doc.setFontSize(9);
    encabezadoTabla();
    pedido.productos.forEach((p, i) => {
        const valores = [
            String(i + 1),
            `${p.nombre}${p.codigo ? ` (${p.codigo})` : ' (producto nuevo)'}`,
            String(Number(p.cantidad)),
            nombrePresentacionPedido(p.presentacion),
            p.observaciones || '-'
        ];
        doc.setFont('helvetica', 'normal');
        const lineas = valores.map((valor, indice) => doc.splitTextToSize(valor, columnas[indice] - 4));
        const totalLineas = Math.max(...lineas.map(celda => celda.length));
        let inicio = 0;
        while (inicio < totalLineas) {
            let disponibles = Math.floor((limite - y - 3) / altoLinea);
            if (disponibles < 1) {
                doc.addPage();
                y = 18;
                encabezadoTabla();
                disponibles = Math.floor((limite - y - 3) / altoLinea);
            }
            const cantidad = Math.min(disponibles, totalLineas - inicio);
            filaTabla(lineas.map(celda => celda.slice(inicio, inicio + cantidad)), cantidad * altoLinea + 3);
            inicio += cantidad;
        }
    });
    doc.save(`Pedido-${pedido.numero}.pdf`);
}

document.getElementById('descargar_ultimo_pedido').addEventListener('click', async function() {
    if (!pedidoGuardado) return;
    this.disabled = true;
    try {
        descargarPedidoPdf(await Api.get(`/pedidos-proveedor/${pedidoGuardado.id}`));
    } catch (error) {
        Swal.fire('No se pudo descargar el pedido', error.message || 'Ocurrió un error.', 'error');
    } finally {
        this.disabled = false;
    }
});

document.getElementById('form_pedido_proveedor').addEventListener('submit', async function(event) {
    event.preventDefault();
    const proveedor = document.getElementById('buscar_proveedor_pedido');
    const boton = document.getElementById('generar_pdf_pedido');
    if (boton.disabled) return;
    if (!proveedor.dataset.personaId) {
        Swal.fire('Seleccione un proveedor', 'Seleccione un cliente o proveedor de los resultados de búsqueda.', 'warning');
        return;
    }
    if (document.getElementById('agregar_producto_pedido').dataset.editIdx !== undefined) {
        Swal.fire('Edición pendiente', 'Actualice o cancele la edición del producto antes de guardar.', 'warning');
        return;
    }
    if (document.getElementById('producto_pedido').value.trim()) {
        Swal.fire('Producto pendiente', 'Agregue o limpie el producto escrito antes de guardar.', 'warning');
        return;
    }
    if (!productosPedido.length) {
        Swal.fire('Faltan productos', 'Agregue al menos un producto al pedido.', 'warning');
        return;
    }
    if (!window.jspdf?.jsPDF) {
        Swal.fire('PDF no disponible', 'No se pudo cargar la biblioteca para generar el PDF. Recargue la página.', 'error');
        return;
    }
    boton.disabled = true;
    try {
        const pedido = await Api.post('/pedidos-proveedor', {
            persona_id: Number(proveedor.dataset.personaId),
            fecha: document.getElementById('fecha_pedido').value,
            productos: productosPedido
        });
        pedidoGuardado = pedido;
        document.getElementById('descargar_ultimo_pedido').classList.remove('d-none');
        productosPedido = [];
        cargarTablaProductosPedido();
        this.reset();
        limpiarSeleccionProveedor(proveedor);
        delete proveedor.dataset.seleccionado;
        document.getElementById('datos_proveedor_pedido').innerHTML = '';
        limpiarFormularioProductoPedido();
        establecerFechaPedido();
        try {
            descargarPedidoPdf(pedido);
            Swal.fire('Pedido guardado', `Pedido ${pedido.numero} guardado. El PDF se descargó para enviarlo manualmente.`, 'success');
        } catch (error) {
            Swal.fire('Pedido guardado', `El pedido ${pedido.numero} se guardó, pero no se pudo descargar el PDF: ${error.message}. Use «Descargar último pedido» para reintentar.`, 'warning');
        }
    } catch (error) {
        const detalle = Object.values(error.errores || {}).join(' ');
        Swal.fire('No se pudo guardar el pedido', detalle || error.message || 'Ocurrió un error.', 'error');
    } finally {
        boton.disabled = false;
    }
});

function establecerFechaPedido() {
    const ahora = new Date();
    document.getElementById('fecha_pedido').value = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(ahora.getDate()).padStart(2, '0')}`;
}
establecerFechaPedido();

// Array temporal para productos agregados a la factura de compra
let productosFacturaCompra = [];

// Al hacer click en "Agregar Producto"
document.getElementById('agregar_producto_factura_compra').addEventListener('click', function() {
    const departamento = document.getElementById('fc_departamento_producto').value;
    const buscador = document.getElementById('fc_nombre_producto');
    const codigo = document.getElementById('fc_codigo_producto').value;
    const nombre = document.getElementById('fc_nombre_producto').value.trim();
    const cantidad = parseFloat(document.getElementById('fc_cantidad_producto').value);
    const precioCompra = parseFloat(document.getElementById('fc_precio_compra_producto').value);
    const impuestoCompra = document.getElementById('fc_exento_compra_producto').checked
        ? 'Exento'
        : parseFloat(document.getElementById('fc_impuesto_compra_producto').value) || 0;
    const precioDetal = parseFloat(document.getElementById('fc_precio_detal_producto').value);
    const mayor = document.getElementById('fc_precio_mayor_producto').value;
    const mmayor = document.getElementById('fc_precio_mmayor_producto').value;
    const precioMayor = mayor === '' ? null : Number(mayor);
    const precioMmayor = mmayor === '' ? null : Number(mmayor);
    const codigoBarras = document.getElementById('fc_codigo_barras_producto').value.trim();
    const impuestoVenta = parseFloat(document.getElementById('fc_impuesto_venta_producto').value) || 0;
    const imagen = document.getElementById('fc_imagen_producto').files[0] || null;
    const errorImagen = validarImagenArticulo(imagen);
    if (errorImagen) {
        Swal.fire('Imagen no válida', errorImagen, 'warning');
        return;
    }

    const campos = ['fc_nombre_producto', 'fc_cantidad_producto', 'fc_precio_compra_producto',
        'fc_impuesto_compra_producto', 'fc_precio_detal_producto', 'fc_precio_mayor_producto',
        'fc_precio_mmayor_producto', 'fc_impuesto_venta_producto'];
    const invalido = campos.map(id => document.getElementById(id)).find(campo => !campo.checkValidity());
    if (invalido) {
        invalido.reportValidity();
        return;
    }
    if (nombre.length < 2) {
        Swal.fire('Nombre inválido', 'El nombre del producto debe tener al menos dos caracteres.', 'warning');
        return;
    }
    if (!buscador.dataset.articuloId && nombre.length > (impuestoCompra === 'Exento' && !nombre.endsWith('(E)') ? 146 : 150)) {
        Swal.fire('Nombre inválido', 'El nombre del producto es demasiado largo.', 'warning');
        return;
    }

    // Si es exento, agrega (E) al nombre
    let nombreFinal = nombre;
    if (impuestoCompra === 'Exento' && !nombre.endsWith('(E)')) {
        nombreFinal += ' (E)';
    }

    productosFacturaCompra.push({
        codigo,
        articuloId: buscador.dataset.articuloId ? Number(buscador.dataset.articuloId) : null,
        departamento,
        nombre: nombreFinal,
        cantidad,
        precioCompra,
        impuestoCompra,
        precioDetal,
        precioMayor,
        precioMmayor,
        codigoBarras,
        impuestoVenta,
        imagen
    });


    cargarTablaProductosFacturaCompra();
    limpiarCamposProducto();
});

// Cargar productos en la tabla
function cargarTablaProductosFacturaCompra() {
    const tbody = document.getElementById('tbody_productos_factura_compra');
    tbody.innerHTML = '';
    const precio = valor => valor.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
    productosFacturaCompra.forEach((p, idx) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${escaparHtml(p.codigo || 'Al guardar')}</td>
            <td>${escaparHtml(p.nombre)}</td>
            <td>${p.imagen ? escaparHtml(p.imagen.name) : '-'}</td>
            <td>${p.cantidad}</td>
            <td>$${precio(p.precioCompra)}</td>
            <td>${p.impuestoCompra === 'Exento' ? 'Exento' : p.impuestoCompra + '%'}</td>
            <td>$${precio(p.precioDetal)}</td>
            <td>${p.precioMayor === null ? '-' : '$' + precio(p.precioMayor)}</td>
            <td>${p.precioMmayor === null ? '-' : '$' + precio(p.precioMmayor)}</td>
            <td>${escaparHtml(p.codigoBarras || '-')}</td>
            <td>${p.impuestoVenta}%</td>
            <td>
                <button type="button" class="btn btn-sm btn-danger" onclick="eliminarProductoFacturaCompra(${idx})"><i class="fas fa-trash"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// Limpiar campos del formulario de producto
function limpiarCamposProducto() {
    const buscador = document.getElementById('fc_nombre_producto');
    buscador.value = '';
    buscador.dispatchEvent(new Event('input', { bubbles: true }));
    delete buscador.dataset.articuloId;
    delete buscador.dataset.seleccionado;
    document.getElementById('fc_departamento_producto').disabled = false;
    document.getElementById('fc_codigo_producto').value = '';
    document.getElementById('fc_nombre_producto').value = '';
    document.getElementById('fc_cantidad_producto').value = '';
    document.getElementById('fc_precio_compra_producto').value = '';
    document.getElementById('fc_impuesto_compra_producto').value = '';
    document.getElementById('fc_exento_compra_producto').checked = false;
    document.getElementById('fc_precio_detal_producto').value = '';
    document.getElementById('fc_precio_mayor_producto').value = '';
    document.getElementById('fc_precio_mmayor_producto').value = '';
    document.getElementById('fc_codigo_barras_producto').value = '';
    document.getElementById('fc_impuesto_venta_producto').value = '';
    document.getElementById('fc_imagen_producto').value = '';
    refrescarPreciosFormularios();
}

// Eliminar producto de la factura
function eliminarProductoFacturaCompra(idx) {
    productosFacturaCompra.splice(idx, 1);
    cargarTablaProductosFacturaCompra();
}

document.getElementById('form_factura_compra').addEventListener('submit', async function(event) {
    event.preventDefault();
    for (const id of ['rif_proveedor', 'numero_factura_compra', 'fecha_factura_compra']) {
        const campo = document.getElementById(id);
        if (!campo.reportValidity()) return;
        if (!campo.value.trim()) {
            Swal.fire('Faltan datos', 'Complete los datos de la factura.', 'warning');
            campo.focus();
            return;
        }
    }
    const personaId = Number(document.getElementById('rif_proveedor').dataset.personaId);
    if (!Number.isInteger(personaId) || personaId < 1) {
        Swal.fire('Seleccione el proveedor', 'Seleccione un cliente o proveedor de los resultados de búsqueda.', 'warning');
        return;
    }
    if (!productosFacturaCompra.length) {
        Swal.fire('Faltan productos', 'Agregue al menos un producto a la factura.', 'warning');
        return;
    }
    const pendientes = ['fc_nombre_producto', 'fc_cantidad_producto', 'fc_precio_compra_producto',
        'fc_impuesto_compra_producto', 'fc_precio_detal_producto', 'fc_precio_mayor_producto',
        'fc_precio_mmayor_producto', 'fc_codigo_barras_producto', 'fc_impuesto_venta_producto'];
    if (pendientes.some(id => document.getElementById(id).value.trim())
        || document.getElementById('fc_exento_compra_producto').checked
        || document.getElementById('fc_imagen_producto').files.length) {
        Swal.fire('Producto pendiente', 'Agregue el producto en edición o limpie sus campos antes de guardar la factura.', 'warning');
        return;
    }
    const boton = document.getElementById('guardar_factura_compra');
    boton.disabled = true;
    let compra;
    try {
        const datos = {
            persona_id: personaId,
            numero_factura: document.getElementById('numero_factura_compra').value.trim(),
            fecha: document.getElementById('fecha_factura_compra').value,
            productos: productosFacturaCompra.map(p => ({
                articulo_id: p.articuloId,
                departamento: p.departamento,
                nombre: p.nombre,
                cantidad: p.cantidad,
                costo_unitario: p.precioCompra,
                exento: p.impuestoCompra === 'Exento' ? 1 : 0,
                tasa_iva_compra: p.impuestoCompra === 'Exento' ? 0 : p.impuestoCompra,
                tasa_iva_venta: p.impuestoVenta,
                codigo_barras: p.codigoBarras || null,
                precios: { detal: p.precioDetal, mayor: p.precioMayor, mayor_mayor: p.precioMmayor },
                imagen_adjunta: Boolean(p.imagen)
            }))
        };
        compra = await Api.post('/compras', empaquetarImagenes(datos, productosFacturaCompra.map((p, i) => [`imagen_${i}`, p.imagen])));
    } catch (error) {
        const detalles = Object.values(error.errores || {}).join(' ');
        Swal.fire('No se pudo guardar la factura', detalles || error.message || 'Ocurrió un error.', 'error');
        return;
    } finally {
        boton.disabled = false;
    }
    productosFacturaCompra = [];
    cargarTablaProductosFacturaCompra();
    this.reset();
    limpiarCamposProducto();
    const proveedor = document.getElementById('rif_proveedor');
    proveedor.dispatchEvent(new Event('input', { bubbles: true }));
    delete proveedor.dataset.seleccionado;
    limpiarSeleccionProveedor(proveedor);
    document.getElementById('datos_proveedor').textContent = '';
    if (window.Tablas && Api.tienePermiso('inventario.ver')) Tablas.inventario.cargar(1);
    Swal.fire('Factura registrada', `Factura ${compra.numero_factura} guardada correctamente.`, 'success');
});


// Datos de la pagina mostrada actualmente; los alimenta Tablas.clientes desde la API.
let clientesEjemplo = [];

// Función para cargar clientes en la tabla
function cargarClientesEjemplo() {
  Tablas.clientes.cargar(Tablas.clientes.pagina || 1);
}

let productosNotaEntrega = [];

// El autocompletado de la nota se configura en configurarBuscadoresUnificados().

// Agregar producto a la nota de entrega/presupuesto
document.getElementById('agregar_producto_nota').addEventListener('click', function() {
    const campoProducto = document.getElementById('producto_nota');
    const nombre = campoProducto.value.trim();
    const cantidadInput = document.getElementById('cantidad_nota');
    const precioInput = document.getElementById('precio_unitario_nota');
    const ivaInput = document.getElementById('iva_nota');
    const cantidad = Number(cantidadInput.value);
    const precioUnitario = Number(precioInput.value);
    const iva = ivaInput.value === '' ? 0 : Number(ivaInput.value);

    if (!nombre || (!campoProducto.dataset.articuloId && nombre.length > 150)
        || !cantidadInput.value || !cantidadInput.validity.valid || !Number.isSafeInteger(cantidad)
        || !precioInput.value || !precioInput.validity.valid || !Number.isFinite(precioUnitario) || precioUnitario <= 0
        || !ivaInput.validity.valid || !Number.isFinite(iva)) {
        Swal.fire('Datos inválidos', 'Indique un producto válido, cantidad y precio dentro de los límites, e IVA entre 0 y 100.', 'warning');
        return;
    }

    productosNotaEntrega.push({
        nombre: nombre,
        cantidad: cantidad,
        precioUnitario: precioUnitario,
        iva: iva,
        articulo_id: campoProducto.dataset.articuloId ? Number(campoProducto.dataset.articuloId) : null,
        codigo: campoProducto.dataset.codigo || null,
        esNuevo: !campoProducto.dataset.articuloId
    });

    cargarTablaProductosNotaEntrega();
    campoProducto.value = '';
    delete campoProducto.dataset.articuloId;
    delete campoProducto.dataset.codigo;
    delete campoProducto.dataset.seleccionado;
    document.getElementById('cantidad_nota').value = 1;
    document.getElementById('precio_unitario_nota').value = '';
    document.getElementById('iva_nota').value = 16;
});

// Cargar productos en la tabla de la nota
function cargarTablaProductosNotaEntrega() {
    const tbody = document.getElementById('tbody_productos_nota');
    tbody.innerHTML = '';
    let subtotalCentavos = 0;
    let ivaCentavos = 0;
    productosNotaEntrega.forEach((p, idx) => {
        const subtotal = Math.round(p.cantidad * Math.round(p.precioUnitario * 10000) / 100);
        const ivaMonto = Math.round(subtotal * Math.round(p.iva * 100) / 10000);
        subtotalCentavos += subtotal;
        ivaCentavos += ivaMonto;
        tbody.innerHTML += `
            <tr>
                <td>${escaparHtml(p.nombre)}${p.esNuevo ? ' <span class="badge bg-warning text-dark">Nuevo</span>' : ''}</td>
                <td><input type="number" class="form-control form-control-sm cantidad-producto-nota" min="1" max="10000000" step="1" value="${p.cantidad}" data-indice="${idx}" aria-label="Cantidad de ${escaparHtml(p.nombre)}"></td>
                <td>USD ${p.precioUnitario.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</td>
                <td>${p.iva}%</td>
                <td>USD ${((subtotal + ivaMonto) / 100).toFixed(2)}</td>
                <td>
                    <button type="button" class="btn btn-sm btn-danger" onclick="eliminarProductoNotaEntrega(${idx})"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `;
    });
    const mostrarMonto = centavos => `USD ${(centavos / 100).toLocaleString('es-VE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;
    setTextIfExists('subtotal_nota', mostrarMonto(subtotalCentavos));
    setTextIfExists('iva_total_nota', mostrarMonto(ivaCentavos));
    setTextIfExists('total_nota', mostrarMonto(subtotalCentavos + ivaCentavos));
}

document.getElementById('tbody_productos_nota').addEventListener('change', function(event) {
    const campo = event.target;
    if (!campo.matches('.cantidad-producto-nota')) return;
    const producto = productosNotaEntrega[Number(campo.dataset.indice)];
    if (!producto) return;
    const cantidad = Number(campo.value);
    if (!campo.value || !campo.validity.valid || !Number.isSafeInteger(cantidad)) {
        campo.value = producto.cantidad;
        Swal.fire('Cantidad inválida', 'Indique una cantidad entera entre 1 y 10.000.000.', 'warning');
        return;
    }
    producto.cantidad = cantidad;
    cargarTablaProductosNotaEntrega();
});

// Eliminar producto de la nota con advertencia
window.eliminarProductoNotaEntrega = function(idx) {
    const p = productosNotaEntrega[idx];
    Swal.fire({
        title: '¿Eliminar producto?',
        text: `¿Estás seguro que deseas eliminar "${p.nombre}"?`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar',
        reverseButtons: true
    }).then((result) => {
        if (result.isConfirmed) {
            productosNotaEntrega.splice(idx, 1);
            cargarTablaProductosNotaEntrega();
        }
    });
};

const CLAVE_NOTA_PENDIENTE = 'heldersys.nota.pendiente';
const CLAVE_ULTIMA_NOTA = 'heldersys.nota.ultima';
let vistaNotaActual = null;
let documentoNotaEmitido = null;

function fechaActualNota() {
    const hoy = new Date();
    return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
}

document.getElementById('fecha_nota').value = fechaActualNota();

async function cargarCajasNota() {
    const select = document.getElementById('caja_nota');
    const error = document.getElementById('error_cajas_nota');
    select.disabled = true;
    error.hidden = true;
    try {
        const catalogos = await Api.get('/catalogos');
        if (!Array.isArray(catalogos.cajas) || !catalogos.cajas.length) {
            throw new Error('No hay cajas activas configuradas.');
        }
        select.replaceChildren(...catalogos.cajas.map(caja => new Option(caja.nombre, String(caja.id))));
        select.disabled = false;
    } catch (problema) {
        console.error('No se pudieron cargar las cajas:', problema);
        select.replaceChildren(new Option('Cajas no disponibles', ''));
        error.hidden = false;
    }
}

document.getElementById('reintentar_cajas_nota').addEventListener('click', cargarCajasNota);

function htmlDocumentoNota(documento, vistaPrevia) {
    const moneda = valor => Number(valor).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const precio = valor => Number(valor).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
    const titulo = documento.tipo === 'nota_entrega' ? 'Nota de entrega' : 'Presupuesto';
    const divisa = escaparHtml(documento.moneda || 'USD');
    const filas = documento.productos.map(p => `<tr>
        <td>${escaparHtml(p.codigo || '-')}</td><td>${escaparHtml(p.descripcion)}</td>
        <td class="numero">${escaparHtml(Number(p.cantidad))}</td><td class="numero">${precio(p.precio_unitario)}</td>
        <td class="numero">${escaparHtml(p.tasa_iva)}%</td><td class="numero">${moneda(p.total)}</td>
    </tr>`).join('');
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escaparHtml(titulo)}</title>
    <style>
        @page { size: 216mm 145mm; margin: 10mm; }
        body { font: 9pt Arial, sans-serif; color: #111; margin: 0; }
        h1 { font-size: 15pt; margin: 0 0 8px; }
        .cabecera { display: flex; justify-content: space-between; gap: 12px; }
        .datos { line-height: 1.4; margin: 8px 0; overflow-wrap: anywhere; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #444; padding: 3px; vertical-align: top; overflow-wrap: anywhere; }
        thead { display: table-header-group; } tr { break-inside: avoid; }
        .numero { text-align: right; white-space: nowrap; }
        .totales { margin: 8px 0 0 auto; width: 55mm; break-inside: avoid; }
        .totales div { display: flex; justify-content: space-between; gap: 8px; }
        .nota { white-space: pre-wrap; overflow-wrap: anywhere; margin-top: 8px; }
        .aviso { color: #a22; margin-bottom: 8px; }
        @media screen { body { max-width: 196mm; margin: 8px auto; } }
    </style></head><body>
    ${vistaPrevia ? '<div class="aviso">VISTA PREVIA — DOCUMENTO AÚN NO EMITIDO</div>' : ''}
    <div class="cabecera"><h1>${escaparHtml(titulo)}</h1><div>N.º: ${escaparHtml(documento.numero || 'Asignado al imprimir')}<br>Fecha: ${escaparHtml(String(documento.fecha).slice(0, 10))}</div></div>
    <div class="datos"><strong>Cliente:</strong> ${escaparHtml(documento.cliente_nombre)}<br>
    <strong>C.I. / RIF:</strong> ${escaparHtml(documento.cliente_documento)}<br>
    <strong>Dirección:</strong> ${escaparHtml(documento.cliente_direccion || '-')}<br>
    <strong>Teléfono:</strong> ${escaparHtml(documento.cliente_telefono || '-')}<br>
    <strong>Vendedor:</strong> ${escaparHtml(documento.usuario_nombre)} &nbsp; <strong>Caja:</strong> ${escaparHtml(documento.caja)} &nbsp;
    <strong>Pago:</strong> ${escaparHtml(documento.condicion_pago)}</div>
    <table><thead><tr><th>Código</th><th>Descripción</th><th>Cantidad</th><th>Precio ${divisa}</th><th>IVA</th><th>Total ${divisa}</th></tr></thead><tbody>${filas}</tbody></table>
    <div class="totales"><div><span>Subtotal:</span><span>${divisa} ${moneda(documento.subtotal)}</span></div>
    <div><span>IVA:</span><span>${divisa} ${moneda(documento.monto_iva)}</span></div>
    <div><strong>Total:</strong><strong>${divisa} ${moneda(documento.total)}</strong></div></div>
    ${documento.observaciones ? `<div class="nota"><strong>Observaciones:</strong> ${escaparHtml(documento.observaciones)}</div>` : ''}
    </body></html>`;
}

function mostrarVistaNota(documento, emitido) {
    document.getElementById('vista_previa_nota').srcdoc = htmlDocumentoNota(documento, !emitido);
    document.getElementById('estado_vista_previa_nota').textContent = emitido
        ? `Documento ${documento.numero} emitido. Puede reimprimirlo.`
        : 'El documento se guardará al pulsar Imprimir. Si cancela el diálogo de impresión, seguirá emitido.';
    document.getElementById('imprimir_nota').textContent = emitido ? 'Reimprimir' : 'Imprimir';
    bootstrap.Modal.getOrCreateInstance(document.getElementById('vista_previa_nota_modal')).show();
}

function claveNotaUsuario(clave) {
    const usuario = Api.usuario();
    if (!usuario?.id) throw new Error('Debe iniciar sesión para emitir documentos.');
    return `${clave}.${usuario.id}`;
}

function leerNotaPendiente() {
    const guardado = sessionStorage.getItem(claveNotaUsuario(CLAVE_NOTA_PENDIENTE));
    return guardado ? JSON.parse(guardado) : null;
}

document.getElementById('form_nota_entrega').addEventListener('submit', function(event) {
    event.preventDefault();
    try {
        const pendiente = leerNotaPendiente();
        if (pendiente) {
            vistaNotaActual = pendiente;
            documentoNotaEmitido = null;
            mostrarVistaNota(pendiente.vista, false);
            Swal.fire('Emisión pendiente', 'Reintente imprimir el documento anterior antes de generar otro.', 'warning');
            return;
        }
        const cliente = document.getElementById('cedula_cliente_nota');
        const tipo = document.getElementById('tipo_documento_nota').value;
        if (!cliente.dataset.clienteId) {
            Swal.fire('Seleccione un cliente', 'Seleccione un cliente de los resultados de búsqueda.', 'warning');
            return;
        }
        if (!productosNotaEntrega.length || productosNotaEntrega.length > 500) {
            Swal.fire('Productos inválidos', 'Agregue entre 1 y 500 productos.', 'warning');
            return;
        }
        if (tipo === 'nota_entrega' && productosNotaEntrega.some(p => !p.articulo_id)) {
            Swal.fire('Seleccione los artículos', 'Para una nota de entrega, todos los productos deben seleccionarse del catálogo.', 'warning');
            return;
        }
        if (document.getElementById('producto_nota').value.trim()) {
            Swal.fire('Producto pendiente', 'Agregue o limpie el producto escrito antes de continuar.', 'warning');
            return;
        }
        if (!window.crypto?.randomUUID) {
            throw new Error('No se pudo generar el identificador de emisión. Use localhost o una conexión segura.');
        }
        const fecha = document.getElementById('fecha_nota').value;
        const caja = document.getElementById('caja_nota');
        if (caja.disabled || !caja.value) {
            Swal.fire('Caja no disponible', 'Cargue y seleccione una caja activa antes de continuar.', 'warning');
            return;
        }
        const condicion = document.querySelector('input[name="tipo_pago_nota"]:checked').value;
        const observaciones = document.getElementById('observaciones_nota').value.trim();
        const productos = productosNotaEntrega.map(p => ({
            articulo_id: p.articulo_id, nombre: p.articulo_id ? null : p.nombre, cantidad: p.cantidad, precio_unitario: p.precioUnitario, iva: p.iva
        }));
        const filas = productosNotaEntrega.map(p => {
            const subtotal = Math.round(p.cantidad * Math.round(p.precioUnitario * 10000) / 100);
            const iva = Math.round(subtotal * Math.round(p.iva * 100) / 10000);
            return { descripcion: p.nombre, codigo: p.codigo, cantidad: p.cantidad, precio_unitario: p.precioUnitario, tasa_iva: p.iva, subtotal: subtotal / 100, monto_iva: iva / 100, total: (subtotal + iva) / 100 };
        });
        const subtotal = filas.reduce((suma, p) => suma + Math.round(p.subtotal * 100), 0);
        const iva = filas.reduce((suma, p) => suma + Math.round(p.monto_iva * 100), 0);
        vistaNotaActual = {
            payload: { solicitud_id: window.crypto.randomUUID(), tipo, cliente_id: Number(cliente.dataset.clienteId), fecha, caja_id: Number(caja.value), condicion_pago: condicion, observaciones, productos },
            vista: { tipo, fecha, cliente_nombre: cliente.dataset.nombre, cliente_documento: cliente.dataset.documento,
                cliente_direccion: document.getElementById('direccion_cliente_nota').textContent,
                cliente_telefono: document.getElementById('telefono_cliente_nota').textContent,
                usuario_nombre: document.getElementById('usuario_nota').value, caja: caja.selectedOptions[0].textContent,
                condicion_pago: condicion, observaciones, productos: filas, subtotal: subtotal / 100, monto_iva: iva / 100, total: (subtotal + iva) / 100 }
        };
        documentoNotaEmitido = null;
        mostrarVistaNota(vistaNotaActual.vista, false);
    } catch (error) {
        Swal.fire('No se pudo mostrar la vista previa', error.message || 'Ocurrió un error.', 'error');
    }
});

document.getElementById('imprimir_nota').addEventListener('click', async function() {
    if (this.disabled) return;
    const ventana = window.open('', '_blank');
    if (!ventana) {
        Swal.fire('Ventana bloqueada', 'Permita las ventanas emergentes para imprimir el documento.', 'error');
        return;
    }
    ventana.document.write('<!doctype html><title>Preparando impresión</title><p>Preparando documento...</p>');
    ventana.document.close();
    this.disabled = true;
    document.getElementById('cerrar_vista_previa_nota').disabled = true;
    try {
        if (!documentoNotaEmitido) {
            sessionStorage.setItem(claveNotaUsuario(CLAVE_NOTA_PENDIENTE), JSON.stringify(vistaNotaActual));
            let documento;
            try {
                documento = await Api.post('/documentos-venta', vistaNotaActual.payload);
            } catch (error) {
                if (error.estado >= 400 && error.estado < 500 && error.estado !== 408 && error.estado !== 429) {
                    sessionStorage.removeItem(claveNotaUsuario(CLAVE_NOTA_PENDIENTE));
                }
                throw error;
            }
            documentoNotaEmitido = documento;
            try {
                sessionStorage.setItem(claveNotaUsuario(CLAVE_ULTIMA_NOTA), String(documento.id));
                sessionStorage.removeItem(claveNotaUsuario(CLAVE_NOTA_PENDIENTE));
                document.getElementById('reimprimir_ultima_nota').classList.remove('d-none');
            } catch (error) {
                console.error('No se pudo guardar el acceso de recuperación:', error);
                Swal.fire('Documento emitido', 'No se pudo guardar el acceso de recuperación. Mantenga esta página abierta para reimprimir.', 'warning');
            }
            productosNotaEntrega = [];
            cargarTablaProductosNotaEntrega();
            const formulario = document.getElementById('form_nota_entrega');
            formulario.reset();
            const cliente = document.getElementById('cedula_cliente_nota');
            ['clienteId', 'personaId', 'nombre', 'documento', 'genero', 'estadoCivil', 'seleccionado'].forEach(clave => delete cliente.dataset[clave]);
            mostrarDatosCliente(null, 'nota');
            document.getElementById('fecha_nota').value = fechaActualNota();
            mostrarVistaNota(documento, true);
        }
        ventana.document.open();
        ventana.document.write(htmlDocumentoNota(documentoNotaEmitido, false));
        ventana.document.close();
        ventana.focus();
        ventana.print();
    } catch (error) {
        ventana.close();
        const detalle = Object.values(error.errores || {}).join(' ');
        Swal.fire('No se pudo completar la impresión', detalle || error.message || 'Ocurrió un error.', 'error');
    } finally {
        this.disabled = false;
        document.getElementById('cerrar_vista_previa_nota').disabled = false;
    }
});

document.getElementById('reimprimir_ultima_nota').addEventListener('click', async function() {
    this.disabled = true;
    try {
        const id = sessionStorage.getItem(claveNotaUsuario(CLAVE_ULTIMA_NOTA));
        if (!id) throw new Error('No hay un documento disponible para reimprimir.');
        documentoNotaEmitido = await Api.get(`/documentos-venta/${encodeURIComponent(id)}`);
        mostrarVistaNota(documentoNotaEmitido, true);
    } catch (error) {
        Swal.fire('No se pudo recuperar el documento', error.message || 'Ocurrió un error.', 'error');
    } finally {
        this.disabled = false;
    }
});

function actualizarBotonUltimaNota() {
    const boton = document.getElementById('reimprimir_ultima_nota');
    const usuario = Api.usuario();
    boton.classList.toggle('d-none', !usuario?.id || !sessionStorage.getItem(claveNotaUsuario(CLAVE_ULTIMA_NOTA)));
}

// document.querySelectorAll('[data-page]').forEach(link => {
//     link.addEventListener('click', function() {
//         const page = this.getAttribute('data-page');
//         document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
//         const target = document.getElementById(page + '-page');
//         if (target) target.style.display = 'block';
//     });
// });

// Al cargar, puedes ocultar todas las páginas menos el dashboard
document.addEventListener('DOMContentLoaded', function() {
    document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
    const dashboard = document.getElementById('dashboard-page');
    if (dashboard) dashboard.style.display = 'block';
});
// --- Búsqueda dinámica y agregado de productos a la factura ---

// Array temporal para productos agregados a la factura
let productosFacturaVenta = [];

document.getElementById('agregar_producto_factura_venta').addEventListener('click', function() {
    const campo = document.getElementById('producto_factura');
    const nombre = campo.value.trim();
    const cantidad = Number(document.getElementById('cantidad_factura').value);
    const precioUnitario = Number(document.getElementById('precio_unitario_factura').value);
    const iva = Number(document.getElementById('iva_factura').value);

    if (!nombre || !campo.dataset.articuloId || !Number.isSafeInteger(cantidad) || cantidad < 1 || cantidad > 10000000
        || !Number.isFinite(precioUnitario) || precioUnitario <= 0 || precioUnitario > 100000000
        || !Number.isFinite(iva) || iva < 0 || iva > 100) {
        Swal.fire('Datos inválidos', 'Seleccione un artículo y verifique la cantidad, el precio y el IVA.', 'warning');
        return;
    }

    productosFacturaVenta.push({
        nombre: nombre,
        cantidad: cantidad,
        precioUnitario: precioUnitario,
        iva: iva,
        articulo_id: Number(campo.dataset.articuloId),
        codigo: campo.dataset.codigo
    });

    cargarTablaProductosFacturaVenta();
    campo.value = '';
    delete campo.dataset.articuloId;
    delete campo.dataset.codigo;
    delete campo.dataset.seleccionado;
    document.getElementById('cantidad_factura').value = 1;
    document.getElementById('precio_unitario_factura').value = '';
    document.getElementById('iva_factura').value = 16;
});

function cargarTablaProductosFacturaVenta() {
    const tbody = document.getElementById('tbody_productos_factura_venta');
    tbody.innerHTML = '';
    let subtotalCentavos = 0;
    let ivaCentavos = 0;
    productosFacturaVenta.forEach((p, idx) => {
        const subtotal = Math.round(p.cantidad * Math.round(p.precioUnitario * 10000) / 100);
        const ivaMonto = Math.round(subtotal * Math.round(p.iva * 100) / 10000);
        subtotalCentavos += subtotal;
        ivaCentavos += ivaMonto;
        tbody.innerHTML += `
            <tr>
                <td>${escaparHtml(p.nombre)}</td>
                <td>${p.cantidad}</td>
                <td>USD ${p.precioUnitario.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</td>
                <td>${p.iva}%</td>
                <td>USD ${((subtotal + ivaMonto) / 100).toFixed(2)}</td>
                <td>
                    <button type="button" class="btn btn-sm btn-danger" onclick="eliminarProductoFacturaVenta(${idx})"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `;
    });
    const mostrarMonto = centavos => `USD ${(centavos / 100).toLocaleString('es-VE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;
    setTextIfExists('subtotal_factura_venta', mostrarMonto(subtotalCentavos));
    setTextIfExists('iva_total_factura_venta', mostrarMonto(ivaCentavos));
    setTextIfExists('total_factura_venta', mostrarMonto(subtotalCentavos + ivaCentavos));
}

// El autocompletado de la factura se configura en configurarBuscadoresUnificados().
// Eliminar producto de la factura con advertencia
window.eliminarProductoFacturaVenta = function(idx) {
    const p = productosFacturaVenta[idx];
    Swal.fire({
        title: '¿Eliminar producto de la factura?',
        text: `¿Estás seguro que deseas eliminar "${p.nombre}"?`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar',
        reverseButtons: true
    }).then((result) => {
        if (result.isConfirmed) {
            productosFacturaVenta.splice(idx, 1);
            cargarTablaProductosFacturaVenta();
        }
    });
};

function actualizarTipoFactura() {
    const credito = document.getElementById('pago_credito_factura').checked;
    document.getElementById('procesar_pago_factura').classList.toggle('d-none', credito);
    document.getElementById('emitir_factura_credito').classList.toggle('d-none', !credito);
}

document.querySelectorAll('input[name="tipo_pago_factura"]').forEach(radio => {
    radio.addEventListener('change', actualizarTipoFactura);
});

async function cargarCajasFactura() {
    const select = document.getElementById('caja_factura_venta');
    select.disabled = true;
    try {
        const catalogos = await Api.get('/catalogos');
        if (!Array.isArray(catalogos.cajas) || !catalogos.cajas.length) {
            throw new Error('No hay cajas activas configuradas.');
        }
        select.replaceChildren(...catalogos.cajas.map(caja => new Option(caja.nombre, String(caja.id))));
        select.disabled = false;
    } catch (error) {
        select.replaceChildren(new Option('Cajas no disponibles', ''));
        Swal.fire('No se pudieron cargar las cajas', error.message || 'Ocurrió un error.', 'error');
    }
}

function claveOperacionVenta(nombre, id = '') {
    const usuario = Api.usuario();
    if (!usuario?.id) throw new Error('Debe iniciar sesión para realizar esta operación.');
    return `heldersys.${nombre}.${usuario.id}${id ? '.' + id : ''}`;
}

document.getElementById('emitir_factura_credito').addEventListener('click', async function() {
    if (this.disabled) return;
    this.disabled = true;
    try {
        const clave = claveOperacionVenta('factura.pendiente');
        const guardada = sessionStorage.getItem(clave);
        let datos = guardada ? JSON.parse(guardada) : null;
        if (datos) {
            const confirmacion = await Swal.fire({
                title: 'Emisión pendiente',
                text: 'Se reintentará la factura anterior, sin generar otro número si ya fue emitida.',
                icon: 'warning', showCancelButton: true, confirmButtonText: 'Reintentar', cancelButtonText: 'Cancelar'
            });
            if (!confirmacion.isConfirmed) return;
        }
        if (!datos) {
            const cliente = document.getElementById('cedula_cliente_factura');
            const fecha = document.getElementById('fecha_factura_venta').value;
            const vencimiento = document.getElementById('vencimiento_factura_venta').value;
            const control = document.getElementById('control_factura_venta').value.trim();
            const caja = document.getElementById('caja_factura_venta');
            const validaciones = {
                cliente_seleccionado: Number.isSafeInteger(Number(cliente.dataset.clienteId)) && Number(cliente.dataset.clienteId) > 0,
                fecha_emision: Boolean(fecha),
                fecha_vencimiento: Boolean(vencimiento),
                vencimiento_no_anterior: !fecha || !vencimiento || vencimiento >= fecha,
                numero_control: Boolean(control),
                caja_seleccionada: Number.isSafeInteger(Number(caja.value)) && Number(caja.value) > 0,
                cajas_disponibles: !caja.disabled,
                productos_agregados: productosFacturaVenta.length > 0,
                limite_productos: productosFacturaVenta.length <= 500,
                producto_pendiente: !document.getElementById('producto_factura').value.trim()
            };
            const mensajes = {
                cliente_seleccionado: 'Seleccione el cliente de la lista de resultados; escribir su nombre no confirma la selección.',
                fecha_emision: 'Indique la fecha de emisión.',
                fecha_vencimiento: 'Indique la fecha de vencimiento del crédito.',
                vencimiento_no_anterior: 'El vencimiento no puede ser anterior a la fecha de emisión.',
                numero_control: 'Indique el número de control.',
                caja_seleccionada: 'Seleccione una caja.',
                cajas_disponibles: 'Espere a que se carguen las cajas o vuelva a abrir Generar Factura.',
                productos_agregados: 'Agregue al menos un producto a la tabla mediante el botón Agregar.',
                limite_productos: 'La factura admite hasta 500 productos.',
                producto_pendiente: 'Agregue o limpie el producto pendiente antes de emitir.'
            };
            const fallidas = Object.keys(validaciones).filter(clave => !validaciones[clave]);
            console.debug('[Factura a crédito] Validación del formulario', {
                validaciones, fallidas, cantidad_productos: productosFacturaVenta.length
            });
            if (fallidas.length) {
                console.warn('[Factura a crédito] Emisión bloqueada por validación', fallidas);
                throw new Error(fallidas.map(clave => mensajes[clave]).join('\n'));
            }
            if (!window.crypto?.randomUUID) throw new Error('Use localhost o una conexión segura para emitir facturas.');
            datos = {
                solicitud_id: window.crypto.randomUUID(), tipo: 'factura', condicion_pago: 'credito',
                cliente_id: Number(cliente.dataset.clienteId), fecha, fecha_vencimiento: vencimiento,
                numero_control: control, caja_id: Number(caja.value),
                productos: productosFacturaVenta.map(p => ({
                    articulo_id: p.articulo_id, cantidad: p.cantidad, precio_unitario: p.precioUnitario, iva: p.iva
                }))
            };
            const confirmacion = await Swal.fire({
                title: '¿Emitir factura a crédito?',
                text: 'Se asignará un número y se descontará el inventario.',
                icon: 'question', showCancelButton: true, confirmButtonText: 'Emitir', cancelButtonText: 'Cancelar'
            });
            if (!confirmacion.isConfirmed) return;
            sessionStorage.setItem(clave, JSON.stringify(datos));
        }
        let documento;
        try {
            console.debug('[Factura a crédito] Enviando solicitud', {
                cantidad_productos: datos.productos.length, reintento: Boolean(guardada)
            });
            documento = await Api.post('/documentos-venta', datos);
        } catch (error) {
            if (error.estado >= 400 && error.estado < 500 && error.estado !== 408 && error.estado !== 429) {
                sessionStorage.removeItem(clave);
            }
            throw error;
        }
        sessionStorage.removeItem(clave);
        productosFacturaVenta = [];
        cargarTablaProductosFacturaVenta();
        document.getElementById('control_factura_venta').value = '';
        document.getElementById('vencimiento_factura_venta').value = '';
        Swal.fire('Factura emitida', `Factura ${documento.numero} registrada a crédito.`, 'success');
        if (Api.tienePermiso('ventas.ver')) await window.verDetalleDocumento(documento.id);
    } catch (error) {
        console.error('[Factura a crédito] No se pudo emitir', {
            estado_http: error.estado ?? null, mensaje: error.message, errores: error.errores || {}
        });
        const detalle = Object.values(error.errores || {}).join(' ');
        Swal.fire('No se pudo emitir la factura', detalle || error.message || 'Ocurrió un error.', 'error');
    } finally {
        this.disabled = false;
    }
});



function editarCliente(codigo) {
    const item = clientesEjemplo.find(p => p.codigo === codigo);
    if (!item) return;

    const [tipo, ...resto] = String(item.codigo).split('-');
    document.getElementById('edit_cliente_tipo').value = tipo || 'V';
    document.getElementById('edit_cliente_cedula').value = resto.join('-');
    document.getElementById('edit_cliente_nombre').value = item.nombre || '';
    document.getElementById('edit_cliente_telefono').value = item.telefono || '';
    document.getElementById('edit_cliente_correo').value = item.correo || '';
    document.getElementById('edit_cliente_estado').value = item.estado || '';
    const genero = ['femenino', 'masculino'].includes(item.genero) ? item.genero : '';
    document.querySelectorAll('input[name="edit_genero_cliente"]').forEach((radio) => {
        radio.checked = radio.value === genero;
    });
    document.getElementById('edit_cliente_direccion').value = item.direccion || '';
    document.getElementById('edit_cliente_notas').value = item.notas || '';

    // El id identifica al cliente en la base de datos al guardar.
    const formulario = document.getElementById('formEditarCliente');
    formulario.dataset.id = item.id;
    formulario.dataset.codigo = item.codigo;

    const modal = new bootstrap.Modal(document.getElementById('editarClienteModal'));
    modal.show();
}

document.getElementById('formEditarCliente').addEventListener('submit', async function(e) {
    e.preventDefault();

    const id = this.dataset.id;
    if (!id) {
        Swal.fire('No se pudo guardar', 'No se identificó el cliente a modificar.', 'error');
        return;
    }

    const boton = this.querySelector('button[type="submit"]');
    boton.disabled = true;

    const datos = {
        tipo_documento: document.getElementById('edit_cliente_tipo').value,
        numero_documento: document.getElementById('edit_cliente_cedula').value.trim(),
        nombre: document.getElementById('edit_cliente_nombre').value.trim(),
        telefono: document.getElementById('edit_cliente_telefono').value.trim(),
        correo: document.getElementById('edit_cliente_correo').value.trim(),
        estado_civil: document.getElementById('edit_cliente_estado').value || null,
        genero: document.querySelector('input[name="edit_genero_cliente"]:checked')?.value || null,
        direccion: document.getElementById('edit_cliente_direccion').value.trim(),
        notas: document.getElementById('edit_cliente_notas').value.trim()
    };

    try {
        await Api.put(`/clientes/${id}`, datos);
        bootstrap.Modal.getInstance(document.getElementById('editarClienteModal'))?.hide();
        await Tablas.clientes.cargar(Tablas.clientes.pagina);

        Swal.fire({
            icon: 'success',
            title: 'Cliente actualizado',
            showConfirmButton: false,
            timer: 1200
        });
    } catch (error) {
        const detalle = Object.values(error.errores || {}).join(' ');
        Swal.fire('No se pudo actualizar', detalle || error.message, 'error');
    } finally {
        boton.disabled = false;
    }
});

// Los firmantes se buscan en la tabla de clientes con un unico campo por firmante.
const camposFirmantes = [
  { ambito: 'comercio', numero: 1 },
  { ambito: 'comercio', numero: 2 },
  { ambito: 'consejo', numero: 1 },
  { ambito: 'consejo', numero: 2 },
  { ambito: 'consejo', numero: 3 },
  { ambito: 'consejo', numero: 4 },
  { ambito: 'consejo', numero: 5 }
];

function limpiarDatosFirmante(ambito, numero) {
  setValueIfExists(`cedula_firmante${numero}_${ambito}`, '');
  setValueIfExists(`telefono_firmante${numero}_${ambito}`, '');
}

    // Listado de la pantalla de gestion de usuarios. La autenticacion NO usa este arreglo:
    // se valida en el servidor contra la tabla `usuarios`. Nunca guardar contrasenas aqui.
    let usuarios = [];

    // Shortcuts options for each role
    const roleShortcuts = {
        administrador: [
            { id: 'nueva-factura', icon: 'fa-solid fa-file-invoice-dollar', title: 'Nueva Factura', page: 'factura' },
            { id: 'consultar-inventario', icon: 'fa-solid fa-boxes-stacked', title: 'Consultar Inventario', page: 'inventario' },
            { id: 'registrar-producto', icon: 'fa-solid fa-box-open', title: 'Registrar Producto', page: 'registrar_producto' },
            { id: 'gestionar-clientes', icon: 'fa-solid fa-users', title: 'Gestionar Clientes', page: 'clientes' },
            { id: 'generar-constancia', icon: 'fa-solid fa-file-signature', title: 'Generar Constancia', page: 'constancia_comunal' },
            { id: 'reportes', icon: 'fa-solid fa-chart-line', title: 'Reportes', page: 'reportes' }
        ],
        cajero: [
            { id: 'nueva-factura', icon: 'fa-solid fa-file-invoice-dollar', title: 'Nueva Factura', page: 'factura' },
            { id: 'nota-entrega', icon: 'fa-solid fa-file-lines', title: 'Nota de Entrega', page: 'nota_entrega' },
            { id: 'registrar-cliente', icon: 'fa-solid fa-user-plus', title: 'Registrar Cliente', page: 'clientes' },
            { id: 'generar-constancia', icon: 'fa-solid fa-file-signature', title: 'Generar Constancia', page: 'constancia_comunal' }
        ],
        vendedor: [
            { id: 'nota-entrega', icon: 'fa-solid fa-file-lines', title: 'Nota de Entrega', page: 'nota_entrega' },
            { id: 'registrar-cliente', icon: 'fa-solid fa-user-plus', title: 'Registrar Cliente', page: 'clientes' },
            { id: 'generar-constancia', icon: 'fa-solid fa-file-signature', title: 'Generar Constancia', page: 'constancia_comunal' }
        ]
    };

    const SHORTCUTS_STORAGE_KEY = 'heldersys.shortcuts.v1';

    function getShortcutOwner() {
        const owner = usuarioActual?.nombre_usuario || 'invitado';
        return String(owner).toLowerCase();
    }

    function getShortcutPrefs() {
        try {
            const raw = localStorage.getItem(SHORTCUTS_STORAGE_KEY);
            return raw ? JSON.parse(raw) : {};
        } catch {
            return {};
        }
    }

    function saveShortcutPrefs(prefs) {
        localStorage.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(prefs || {}));
    }

    function getRoleShortcutOptions() {
        const rol = usuarioActual?.id_rol;
        return roleShortcuts[rol] || [];
    }

    function normalizeIconClass(iconClass) {
        if (!iconClass || typeof iconClass !== 'string') return 'fa-solid fa-bolt';
        return iconClass.replace(/\bfas\b/g, 'fa-solid');
    }

    function getSelectedShortcutIds() {
        const disponibles = getRoleShortcutOptions();
        const porDefecto = disponibles.map(s => s.id);
        const prefs = getShortcutPrefs();
        const owner = getShortcutOwner();
        const guardados = Array.isArray(prefs[owner]) ? prefs[owner] : porDefecto;
        const validos = guardados.filter(id => disponibles.some(s => s.id === id));
        return validos.length ? validos : porDefecto;
    }

    function setSelectedShortcutIds(ids) {
        const prefs = getShortcutPrefs();
        prefs[getShortcutOwner()] = ids;
        saveShortcutPrefs(prefs);
    }

    function renderShortcutOptionsModal() {
        const container = document.getElementById('shortcuts-options-container');
        if (!container) return;

        const disponibles = getRoleShortcutOptions();
        const selectedSet = new Set(getSelectedShortcutIds());

        container.innerHTML = '';
        disponibles.forEach(shortcut => {
            const item = document.createElement('label');
            item.className = 'shortcut-item d-flex align-items-center gap-2 p-2 border rounded';
            item.innerHTML = `
                <input type="checkbox" class="form-check-input shortcut-option-check" value="${shortcut.id}" ${selectedSet.has(shortcut.id) ? 'checked' : ''}>
                <i class="${shortcut.icon}"></i>
                <span>${shortcut.title}</span>
            `;
            container.appendChild(item);
        });
    }

    const localidadComunal = 'Casigua El Cubo';
    const cierreDireccionComunal = `${localidadComunal}, Parroquia y Municipio Jesús María Semprum del Estado Zulia`;
    const camposIdentificacionComunal = `
        <div class="form-group mb-3">
            <label class="form-label" for="comunal_nacionalidad">Nacionalidad del solicitante</label>
            <input id="comunal_nacionalidad" data-constancia-field="nacionalidad" class="form-control" maxlength="80" placeholder="Ej.: venezolana, colombiano" required>
        </div>
        <div class="form-check mb-3">
            <input id="comunal_mayor_edad" data-constancia-field="mayor_edad" type="checkbox" value="si" class="form-check-input" required>
            <label class="form-check-label" for="comunal_mayor_edad">Confirmo que el solicitante es mayor de edad</label>
        </div>
        <div class="form-group mb-3">
            <label class="form-label" for="comunal_localidad">Localidad de expedición</label>
            <input id="comunal_localidad" data-constancia-field="localidad" class="form-control" value="${localidadComunal}" readonly>
        </div>`;

    function camposTiempoComunal(descripcion) {
        return `<div class="form-group mb-3">
            <label class="form-label" for="comunal_tiempo">Tiempo de ${descripcion}</label>
            <div class="input-group">
                <input id="comunal_tiempo" data-constancia-field="tiempo" type="number" class="form-control" min="1" step="1" required>
                <select id="comunal_tiempo_unidad" data-constancia-field="unidad" class="form-select" required>
                    <option value="años">Años</option><option value="meses">Meses</option>
                </select>
            </div>
        </div>`;
    }

    function camposDireccionComunal(descripcion) {
        return `<div class="form-group mb-3">
            <label class="form-label" for="comunal_direccion_residencia">${descripcion}</label>
            <textarea id="comunal_direccion_residencia" data-constancia-field="direccion" class="form-control" rows="3" maxlength="600" placeholder="Sector, calle y casa" required></textarea>
            <small class="text-muted">Se agrega al final: ${cierreDireccionComunal}.</small>
        </div>`;
    }

    // Certificate dynamic fields
    const certificateFields = {
        comunal: {
            residencia: camposIdentificacionComunal + camposTiempoComunal('residencia') + camposDireccionComunal('Dirección completa de residencia'),
            solteria: camposIdentificacionComunal + camposTiempoComunal('residencia') + camposDireccionComunal('Dirección completa de residencia'),
            concubinato: `
                ${camposIdentificacionComunal}
                <div class="form-group mb-3">
                    <label class="form-label" for="comunal_pareja">Nombre de la pareja</label>
                    <input id="comunal_pareja" data-constancia-field="pareja" class="form-control" maxlength="150" required>
                </div>
                <div class="form-group mb-3">
                    <label class="form-label" for="comunal_documento_pareja">Cédula de la pareja</label>
                    <input id="comunal_documento_pareja" data-constancia-field="documento_pareja" class="form-control" maxlength="25" placeholder="V-00000000" required>
                </div>
                <div class="form-group mb-3">
                    <label class="form-label" for="comunal_nacionalidad_pareja">Nacionalidad de la pareja</label>
                    <input id="comunal_nacionalidad_pareja" data-constancia-field="nacionalidad_pareja" class="form-control" maxlength="80" required>
                </div>
                <div class="form-group mb-3">
                    <label class="form-label" for="comunal_genero_pareja">Género para redacción de la pareja (opcional)</label>
                    <select id="comunal_genero_pareja" data-constancia-field="genero_pareja" class="form-select">
                        <option value="">Redacción neutra</option><option value="femenino">Femenino</option><option value="masculino">Masculino</option>
                    </select>
                </div>
                <div class="form-check mb-3">
                    <input id="comunal_pareja_mayor_edad" data-constancia-field="pareja_mayor_edad" type="checkbox" value="si" class="form-check-input" required>
                    <label class="form-check-label" for="comunal_pareja_mayor_edad">Confirmo que la pareja es mayor de edad</label>
                </div>
                ${camposTiempoComunal('convivencia')}
                ${camposDireccionComunal('Dirección completa de convivencia')}
            `,
            aval: `
                ${camposIdentificacionComunal}
                ${camposTiempoComunal('propiedad de las bienhechurías')}
                ${camposDireccionComunal('Dirección completa de las bienhechurías / terreno')}
                <div class="row">
                    <div class="col-md-6 mb-3">
                        <label class="form-label" for="comunal_area">Área del terreno (m²)</label>
                        <input id="comunal_area" data-constancia-field="area" type="number" min="0.001" step="0.001" class="form-control" required>
                    </div>
                    <div class="col-md-6 mb-3">
                        <label class="form-label" for="comunal_perimetro">Perímetro (m)</label>
                        <input id="comunal_perimetro" data-constancia-field="perimetro" type="number" min="0.001" step="0.001" class="form-control" required>
                    </div>
                </div>
                ${['norte', 'sur', 'este', 'oeste'].map(lindero => `
                    <div class="form-group mb-3">
                        <label class="form-label" for="comunal_lindero_${lindero}">Lindero ${lindero}</label>
                        <input id="comunal_lindero_${lindero}" data-constancia-field="${lindero}" class="form-control" maxlength="300" required>
                    </div>`).join('')}
            `,
            abierta: `
                <div class="form-group mb-3">
                    <label class="form-label" for="comunal_contenido">Contenido de la constancia</label>
                    <textarea id="comunal_contenido" data-constancia-field="contenido" class="form-control" rows="8" placeholder="Escriba el contenido completo. Puede usar {{persona}}, {{documento}} y {{consejo}}." required></textarea>
                </div>
            `
        },
        comercial: {
            comercial: `
                <div class="form-group mb-3">
                    <label class="form-label" for="comercial_destinatario">Dirigida a</label>
                    <input id="comercial_destinatario" data-constancia-field="destinatario" class="form-control" placeholder="Persona o institución">
                </div>
                <div class="form-group mb-3">
                    <label class="form-label" for="comercial_actividad">Actividad o relación comercial</label>
                    <textarea id="comercial_actividad" data-constancia-field="actividad" class="form-control" rows="3" required></textarea>
                </div>
                <div class="form-group mb-3">
                    <label class="form-label" for="comercial_desde">Relación desde</label>
                    <input id="comercial_desde" data-constancia-field="desde" type="date" class="form-control">
                </div>
            `,
            trabajo: `
                <div class="form-group mb-3">
                    <label class="form-label" for="comercial_cargo">Cargo</label>
                    <input id="comercial_cargo" data-constancia-field="cargo" class="form-control" required>
                </div>
                <div class="form-group mb-3">
                    <label class="form-label" for="comercial_fecha_ingreso">Fecha de ingreso</label>
                    <input id="comercial_fecha_ingreso" data-constancia-field="fecha_ingreso" type="date" class="form-control" required>
                </div>
                <div class="form-group mb-3">
                    <label class="form-label" for="comercial_salario">Sueldo (opcional)</label>
                    <input id="comercial_salario" data-constancia-field="salario" type="number" min="0" step="0.01" class="form-control">
                </div>
            `,
            referencia: `
                <div class="form-group mb-3">
                    <label class="form-label" for="comercial_destinatario">Dirigida a</label>
                    <input id="comercial_destinatario" data-constancia-field="destinatario" class="form-control">
                </div>
                <div class="form-group mb-3">
                    <label class="form-label" for="comercial_relacion">Relación comercial</label>
                    <textarea id="comercial_relacion" data-constancia-field="relacion" class="form-control" rows="3" required></textarea>
                </div>
                <div class="form-group mb-3">
                    <label class="form-label" for="comercial_antiguedad">Tiempo de relación</label>
                    <input id="comercial_antiguedad" data-constancia-field="antiguedad" class="form-control" placeholder="Ej.: tres años">
                </div>
            `
        },
        personal: {
            personal: `
                <div class="form-group mb-3">
                    <label class="form-label" for="personal_destinatario">Dirigida a</label>
                    <input id="personal_destinatario" data-constancia-field="destinatario" class="form-control">
                </div>
                <div class="form-group mb-3">
                    <label class="form-label" for="personal_relacion">Relación con la persona recomendada</label>
                    <input id="personal_relacion" data-constancia-field="relacion" class="form-control" required>
                </div>
                <div class="form-group mb-3">
                    <label class="form-label" for="personal_antiguedad">Tiempo de conocerla</label>
                    <input id="personal_antiguedad" data-constancia-field="antiguedad" class="form-control" placeholder="Ej.: cinco años">
                </div>
                <div class="form-group mb-3">
                    <label class="form-label" for="personal_cualidades">Cualidades u observaciones</label>
                    <textarea id="personal_cualidades" data-constancia-field="cualidades" class="form-control" rows="3"></textarea>
                </div>
            `,
            buena_conducta: `
                <div class="form-group mb-3">
                    <label class="form-label" for="personal_periodo">Período que se hace constar</label>
                    <input id="personal_periodo" data-constancia-field="periodo" class="form-control">
                </div>
                <div class="form-group mb-3">
                    <label class="form-label" for="personal_observaciones">Observaciones</label>
                    <textarea id="personal_observaciones" data-constancia-field="observaciones" class="form-control" rows="3"></textarea>
                </div>
            `,
            trabajo: `
                <div class="form-group mb-3">
                    <label class="form-label" for="personal_cargo">Cargo o actividad</label>
                    <input id="personal_cargo" data-constancia-field="cargo" class="form-control" required>
                </div>
                <div class="form-group mb-3">
                    <label class="form-label" for="personal_periodo">Período trabajado</label>
                    <input id="personal_periodo" data-constancia-field="periodo" class="form-control" placeholder="Ej.: enero de 2022 a diciembre de 2025">
                </div>
                <div class="form-group mb-3">
                    <label class="form-label" for="personal_observaciones">Observaciones</label>
                    <textarea id="personal_observaciones" data-constancia-field="observaciones" class="form-control" rows="3"></textarea>
                </div>
            `
        }
    };

let usuarioEditandoId = null;
let solicitudUsuarios = 0;

async function cargarUsuarios() {
    const tbody = document.querySelector('#usuarios-page tbody');
    const solicitud = ++solicitudUsuarios;
    tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Cargando usuarios…</td></tr>';
    document.getElementById('btn_guardar_usuario').disabled = true;
    try {
        if (!Api.tienePermiso('config.gestionar')) throw new Error('Solo usuarios autorizados pueden gestionar cuentas.');
        const [filas, roles] = await Promise.all([Api.get('/usuarios'), Api.get('/usuarios/roles')]);
        if (solicitud !== solicitudUsuarios) return;
        usuarios = filas.map(u => ({ ...u, nombre_usuario: u.usuario, id_rol: u.rol }));
        const select = document.getElementById('usuario_rol');
        const seleccionado = select.value;
        select.innerHTML = '<option value="">Seleccione un rol</option>';
        roles.forEach(rol => select.add(new Option(rol.nombre, rol.codigo)));
        select.value = seleccionado;
        renderUsuarios();
        document.getElementById('btn_guardar_usuario').disabled = false;
        return true;
    } catch (error) {
        if (solicitud !== solicitudUsuarios) return;
        usuarios = [];
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-danger">No se pudieron cargar los usuarios. Pulse Actualizar.</td></tr>';
        Swal.fire('No se pudieron cargar los usuarios', error.message, 'error');
        return false;
    }
}

function eliminarUsuario(id) {
    return cambiarEstadoUsuario(id, false);
}

function activarUsuario(id) {
    return cambiarEstadoUsuario(id, true);
}

async function cambiarEstadoUsuario(id, activar) {
    const accion = activar ? 'Activar' : 'Desactivar';
    const confirmacion = await Swal.fire({
        title: `¿${accion} este usuario?`,
        text: activar ? 'Podrá iniciar sesión con su contraseña actual.' : 'Se conserva su historial y se cierran sus sesiones.',
        icon: activar ? 'question' : 'warning', showCancelButton: true, confirmButtonText: accion, cancelButtonText: 'Cancelar'
    });
    if (!confirmacion.isConfirmed) return;
    try {
        if (activar) await Api.post(`/usuarios/${id}/activar`);
        else await Api.delete(`/usuarios/${id}`);
        if (usuarioEditandoId === id) document.getElementById('form_usuario').reset();
        if (!await cargarUsuarios()) return;
        Swal.fire(activar ? 'Usuario activado' : 'Usuario desactivado',
            activar ? 'Puede iniciar sesión con su contraseña actual.' : 'Se conservó su historial.', 'success');
    } catch (error) { Swal.fire(`No se pudo ${accion.toLowerCase()}`, error.message, 'error'); }
}

function editarUsuario(id) {
    const u = usuarios.find(usuario => Number(usuario.id) === id);
    if (!u) { Swal.fire('Usuario no disponible', 'Actualice la lista antes de editar.', 'warning'); return; }
    usuarioEditandoId = id;
    setValueIfExists('usuario_nombre', u.usuario);
    setValueIfExists('usuario_completo', u.nombre_completo);
    setValueIfExists('usuario_email', u.correo);
    setValueIfExists('usuario_telefono', u.telefono || '');
    setValueIfExists('usuario_rol', u.rol);
    setValueIfExists('usuario_estado', u.activo ? 'activo' : 'inactivo');
    setValueIfExists('usuario_observaciones', u.observaciones || '');
    const clave = document.getElementById('usuario_contrasena');
    clave.value = '';
    clave.required = false;
    clave.placeholder = 'Vacía para conservar la contraseña';
    document.getElementById('btn_guardar_usuario').textContent = 'Actualizar Usuario';
    document.getElementById('btn_cancelar_edicion_usuario').classList.remove('d-none');
}

document.getElementById('btn_cancelar_edicion_usuario').addEventListener('click', () => document.getElementById('form_usuario').reset());
document.getElementById('btn_actualizar_usuarios').addEventListener('click', cargarUsuarios);
document.getElementById('form_usuario').addEventListener('reset', () => {
    usuarioEditandoId = null;
    document.getElementById('btn_guardar_usuario').textContent = 'Guardar Usuario';
    document.getElementById('btn_cancelar_edicion_usuario').classList.add('d-none');
    document.getElementById('usuario_contrasena').required = true;
    document.getElementById('usuario_contrasena').placeholder = '';
});

document.getElementById('form_usuario').addEventListener('submit', async function(e) {
    e.preventDefault();
    const boton = document.getElementById('btn_guardar_usuario');
    if (boton.disabled) return;
    if (!Api.tienePermiso('config.gestionar')) { Swal.fire('Sin permiso', 'No puede gestionar usuarios.', 'error'); return; }
    const datos = {
        usuario: document.getElementById('usuario_nombre').value.trim(),
        nombre_completo: document.getElementById('usuario_completo').value.trim(),
        correo: document.getElementById('usuario_email').value.trim(),
        telefono: document.getElementById('usuario_telefono').value.trim(),
        rol: document.getElementById('usuario_rol').value,
        activo: document.getElementById('usuario_estado').value === 'activo' ? 1 : 0,
        observaciones: document.getElementById('usuario_observaciones').value.trim(),
        clave: document.getElementById('usuario_contrasena').value
    };
    boton.disabled = true;
    try {
        if (usuarioEditandoId === null) await Api.post('/usuarios', datos);
        else await Api.put(`/usuarios/${usuarioEditandoId}`, datos);
        this.reset();
        if (!await cargarUsuarios()) return;
        Swal.fire('Usuario guardado', 'Los datos se registraron en la base de datos.', 'success');
    } catch (error) {
        boton.disabled = false;
        Swal.fire('No se pudo guardar el usuario', error.message, 'error');
    }
});

function renderUsuarios() {
    const tbody = document.querySelector('#usuarios-page tbody');
    if (!tbody) return;
    tbody.innerHTML = usuarios.map(u => `<tr>
        <td>${escaparHtml(u.usuario)}</td><td>${escaparHtml(u.nombre_completo)}</td>
        <td>${escaparHtml(u.correo || '')}</td><td>${escaparHtml(u.rol_nombre)}</td><td>${u.activo ? 'Activo' : 'Inactivo'}</td>
        <td><button type="button" class="btn btn-sm btn-outline-primary" title="Editar usuario" onclick="editarUsuario(${Number(u.id)})"><i class="fas fa-edit"></i></button>
            ${u.activo ? `<button type="button" class="btn btn-sm btn-outline-danger" title="Desactivar usuario" onclick="eliminarUsuario(${Number(u.id)})"><i class="fas fa-user-slash"></i></button>`
                : `<button type="button" class="btn btn-sm btn-outline-success" title="Activar usuario" onclick="activarUsuario(${Number(u.id)})"><i class="fas fa-user-check"></i></button>`}</td>
    </tr>`).join('') || '<tr><td colspan="6" class="text-center text-muted">No hay usuarios registrados.</td></tr>';
}

    // Current user data
    let usuarioActual = null;
    let esPrimerLogin = false;

    // Document Ready
    document.addEventListener('DOMContentLoaded', () => {
        restaurarSesion();

        // Login form submission
        const formLoginUsuario = document.getElementById('form-login-usuario');
        if (formLoginUsuario) formLoginUsuario.addEventListener('submit', handleLogin);

        const verContrasena = document.getElementById('ver_contrasena');
        if (verContrasena) {
            verContrasena.addEventListener('click', () => {
                const campo = document.getElementById('contrasena');
                const oculta = campo.type === 'password';
                campo.type = oculta ? 'text' : 'password';
                verContrasena.querySelector('i').className = oculta ? 'fas fa-eye-slash' : 'fas fa-eye';
            });
        }

        // Logout button
        const logoutBtn = document.getElementById('cerrar_sesion') || document.getElementById('logout');
        if (logoutBtn) logoutBtn.addEventListener('click', handleLogout);

        const abrirCambiarClave = document.getElementById('abrir_cambiar_clave');
        if (abrirCambiarClave) {
            abrirCambiarClave.addEventListener('click', () => {
                document.getElementById('form_cambiar_clave')?.reset();
                document.getElementById('clave-error')?.classList.add('d-none');
                new bootstrap.Modal(document.getElementById('modalCambiarClave')).show();
            });
        }

        const formCambiarClave = document.getElementById('form_cambiar_clave');
        if (formCambiarClave) formCambiarClave.addEventListener('submit', handleCambiarClave);

// ...existing code...

        // Edit shortcuts button
        const editShortcutsBtn = document.getElementById('edit-shortcuts');
        if (editShortcutsBtn) {
            editShortcutsBtn.addEventListener('click', () => {
                renderShortcutOptionsModal();
                const shortcutsModal = new bootstrap.Modal(document.getElementById('editShortcutsModal'));
                shortcutsModal.show();
            });
        }

        const saveShortcutsBtn = document.getElementById('save-shortcuts-btn');
        if (saveShortcutsBtn) {
            saveShortcutsBtn.addEventListener('click', () => {
                const checks = document.querySelectorAll('.shortcut-option-check:checked');
                const selected = Array.from(checks).map(c => c.value);
                if (!selected.length) {
                    Swal.fire('Atención', 'Selecciona al menos un atajo.', 'warning');
                    return;
                }

                setSelectedShortcutIds(selected);
                loadShortcuts();

                const modalEl = document.getElementById('editShortcutsModal');
                const modal = bootstrap.Modal.getInstance(modalEl);
                if (modal) modal.hide();

                Swal.fire({ icon: 'success', title: 'Atajos actualizados', timer: 1200, showConfirmButton: false });
            });
        }

        // Certificate types and actions
        ['comunal', 'comercial', 'personal'].forEach((categoria) => {
            const tipo = document.getElementById(`tipo_constancia_${categoria}`);
            if (tipo) tipo.addEventListener('change', () => updateCertificateFields(categoria));

            const vistaPrevia = document.getElementById(`vista_previa_constancia_${categoria}`);
            if (vistaPrevia) vistaPrevia.addEventListener('click', () => procesarConstancia(categoria, false));

            const generar = document.getElementById(`generar_constancia_${categoria}`);
            if (generar) generar.addEventListener('click', () => procesarConstancia(categoria, true));
        });
        configurarConsultaConstancias();

        // Product form submission
        const formProducto = document.getElementById('form_producto') || document.getElementById('form-producto');
        if (formProducto) {
            formProducto.addEventListener('submit', handleProductSubmit);
        }
        const formServicio = document.getElementById('form_servicio');
        if (formServicio) {
            formServicio.addEventListener('submit', handleServiceSubmit);
        }

        // Save password button
        const guardarContrasenaBtn = document.getElementById('guardar-contrasena');
        if (guardarContrasenaBtn) guardarContrasenaBtn.addEventListener('click', saveNewPassword);

        // Password strength meter
        const nuevaContrasena = document.getElementById('nueva-contrasena');
        if (nuevaContrasena) {
            nuevaContrasena.addEventListener('input', updatePasswordStrength);
        }

        // Help button
        const helpButton = document.getElementById('help-button');
        if (helpButton) helpButton.addEventListener('click', showHelp);

        // Set Tooltips for all elements with data-bs-toggle="tooltip"
        initTooltips();
    });

    async function handleCambiarClave(event) {
        event.preventDefault();

        const actual = document.getElementById('clave_actual').value;
        const nueva = document.getElementById('clave_nueva').value;
        const confirmar = document.getElementById('clave_confirmar').value;
        const cajaError = document.getElementById('clave-error');
        const boton = document.getElementById('btn_guardar_clave');

        const mostrarError = (mensaje) => {
            cajaError.textContent = mensaje;
            cajaError.classList.remove('d-none');
        };

        cajaError.classList.add('d-none');

        if (nueva.length < 8) {
            mostrarError('La nueva contraseña debe tener al menos 8 caracteres.');
            return;
        }

        if (nueva !== confirmar) {
            mostrarError('La nueva contraseña y su confirmación no coinciden.');
            return;
        }

        boton.disabled = true;

        try {
            await Api.post('/auth/clave', { clave_actual: actual, clave_nueva: nueva });
            bootstrap.Modal.getInstance(document.getElementById('modalCambiarClave'))?.hide();
            Swal.fire({
                icon: 'success',
                title: 'Contraseña actualizada',
                text: 'Las demás sesiones abiertas fueron cerradas.'
            });
        } catch (error) {
            mostrarError(error.message);
        } finally {
            boton.disabled = false;
        }
    }

    /** Reentra a la app si el token de sessionStorage sigue siendo valido en el servidor. */
    async function restaurarSesion() {
        if (!Api.estaAutenticado()) return;

        try {
            const perfil = await Api.perfil();
            usuarioActual = mapearUsuarioSesion(perfil, perfil.permisos);
            actualizarUsuarioNota();
            actualizarBotonUltimaNota();
            cargarCajasNota();
            setTextIfExists('nombre_completo', usuarioActual.nombre_completo);
            setTextIfExists('iniciales_usuario', usuarioActual.nombre_completo.charAt(0));
            setTextIfExists('bienvenida_usuario', usuarioActual.nombre_completo);
            aplicarPermisosMenu();
            configurarBuscadoresUnificados();
            Tablas.iniciar();
            loadShortcuts();
            document.getElementById('login-screen')?.classList.add('d-none');
            document.getElementById('app-container')?.classList.remove('d-none');
        } catch {
            // Token vencido o invalido: se queda en la pantalla de login.
        }
    }

    // Handle login form submission
    async function handleLogin(event) {
        event.preventDefault();

        const nombre_usuario = document.getElementById('nombre_usuario').value.trim();
        const contrasena = document.getElementById('contrasena').value;
        const cajaError = document.getElementById('login-error');
        const boton = document.getElementById('btn_iniciar_sesion');

        if (cajaError) cajaError.classList.add('d-none');
        if (!nombre_usuario || !contrasena) {
            mostrarErrorLogin('Ingresa tu usuario y contraseña.');
            return;
        }

        if (boton) boton.disabled = true;
        showLoading();

        try {
            const sesion = await Api.login(nombre_usuario, contrasena);
            usuarioActual = mapearUsuarioSesion(sesion.usuario, sesion.permisos);
            setValueIfExists('contrasena', '');
            completeLogin();
        } catch (error) {
            hideLoading();
            mostrarErrorLogin(error.mensaje || error.message);
        } finally {
            if (boton) boton.disabled = false;
        }
    }

    function mostrarErrorLogin(mensaje) {
        const cajaError = document.getElementById('login-error');
        if (cajaError) {
            cajaError.textContent = mensaje;
            cajaError.classList.remove('d-none');
        } else {
            Swal.fire({ icon: 'error', title: 'Error de autenticación', text: mensaje });
        }
    }

    /** Adapta la respuesta de la API a la forma que ya usa la interfaz. */
    function mapearUsuarioSesion(usuario, permisos) {
        return {
            id_usuario: usuario.id,
            nombre_usuario: usuario.usuario,
            nombre_completo: usuario.nombre_completo,
            correo: usuario.correo,
            id_rol: usuario.rol,
            permisos: permisos || usuario.permisos || []
        };
    }

    function actualizarUsuarioNota() {
        const campo = document.getElementById('usuario_nota');
        if (campo) {
            campo.value = usuarioActual?.nombre_completo || '';
            campo.defaultValue = campo.value;
        }
    }

    // Complete login after password change (if needed)
    function completeLogin() {
        actualizarUsuarioNota();
        actualizarBotonUltimaNota();
        cargarCajasNota();
        // Update UI with user info
        setTextIfExists('nombre_completo', usuarioActual.nombre_completo);
        setTextIfExists('iniciales_usuario', usuarioActual.nombre_completo.charAt(0));
        setTextIfExists('bienvenida_usuario', usuarioActual.nombre_completo);

        aplicarPermisosMenu();
        configurarBuscadoresUnificados();
        Tablas.iniciar();

        // Load user shortcuts
        loadShortcuts();
        
        // Switch from login to app view
        document.getElementById('login-screen')?.classList.add('d-none');
        document.getElementById('app-container')?.classList.remove('d-none');
        
        // Hide loading
        hideLoading();
        
        // Show welcome message
        Swal.fire({
            icon: 'success',
            title: '¡Bienvenido!',
            text: `Has iniciado sesión como ${usuarioActual.nombre_completo}`,
            timer: 2000,
            timerProgressBar: true,
            showConfirmButton: false
        });
    }

    /** Muestra cada menu solo si el usuario tiene el permiso correspondiente. */
    function aplicarPermisosMenu() {
        const menus = {
            'menu-inventario': 'inventario.ver',
            'menu-consulta-documentos': 'ventas.ver',
            'menu-cuentas_cobrar': 'cxc.ver'
        };

        Object.entries(menus).forEach(([id, permiso]) => {
            document.getElementById(id)?.classList.toggle('d-none', !Api.tienePermiso(permiso));
        });
        const paginas = { datos_negocio: 'config.gestionar', usuarios: 'config.gestionar', monedas: 'config.gestionar',
            reportes: 'reportes.ver', finanzas: 'finanzas.ver' };
        Object.entries(paginas).forEach(([pagina, permiso]) => {
            document.querySelector(`#config-submenu [data-page="${pagina}"]`)?.closest('li')?.classList.toggle('d-none', !Api.tienePermiso(permiso));
        });
        document.getElementById('menu-configuracion')?.classList.toggle('d-none',
            !Object.values(paginas).some(permiso => Api.tienePermiso(permiso)));
    }

    // Handle logout
    function handleLogout() {
        Swal.fire({
            title: '¿Cerrar Sesión?',
            text: '¿Estás seguro que deseas salir del sistema?',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Sí, cerrar sesión',
            cancelButtonText: 'Cancelar'
        }).then(async (result) => {
            if (result.isConfirmed) {
                showLoading();
                await Api.logout();
                usuarioActual = null;
                actualizarUsuarioNota();
                actualizarBotonUltimaNota();
                document.getElementById('app-container')?.classList.add('d-none');
                document.getElementById('login-screen')?.classList.remove('d-none');
                setValueIfExists('nombre_usuario', '');
                setValueIfExists('contrasena', '');
                hideLoading();
            }
        });
    }


    // Navigate to page
    // --- Navegación global entre páginas ---
    function navigateToPage(e) {
    // Prevenir comportamiento por defecto si es un evento
    if (e && e.preventDefault) e.preventDefault();
    
    // Obtener la página objetivo
    const page = this.getAttribute('data-page');
    if (!page) return;
    
    // Debug: mostrar qué página se está intentando cargar
    console.log('Intentando navegar a:', page);
    
    // Ocultar todas las páginas
    document.querySelectorAll('.page').forEach(p => {
        p.style.display = 'none';
        p.classList.remove('active'); // Asegurar que ninguna tenga clase active
    });
    
    // Mostrar la página seleccionada
    const pageDiv = document.getElementById(page + '-page');
    if (pageDiv) {
        pageDiv.style.display = '';
        pageDiv.classList.add('active'); // Marcar como activa
        console.log('Página mostrada:', page);
        if (page === 'dashboard' && typeof loadShortcuts === 'function') {
            loadShortcuts();
        }
            // Si navegamos a Clientes, recargar la tabla para reflejar el filtro activo
            if (page === 'clientes' && window.Tablas && Tablas.clientes) {
                try {
                    Tablas.clientes.conectarFiltros();
                    Tablas.clientes.cargar(1);
                } catch (e) {
                    console.error('Error al iniciar tabla de clientes:', e);
                }
            }
            if (page === 'usuarios') cargarUsuarios();
            if (page === 'datos_negocio') cargarDatosNegocio();
            if (page === 'monedas') cargarTasas();
            if (page === 'reportes') cargarReportes(1);
            if (page === 'finanzas') cargarFinanzas();
            if (page === 'consulta_documentos') {
                cargarDocumentosVentas(1);
            }
            if (page === 'consulta_constancias') {
                cargarConstancias(1);
            }
            if (page === 'cuentas_cobrar') {
                cargarCuentasCobrar(1);
            }
            if (page === 'factura') {
                if (!document.getElementById('fecha_factura_venta').value) {
                    document.getElementById('fecha_factura_venta').value = fechaActualNota();
                }
                cargarCajasFactura();
            }
    } else {
        console.error('No se encontró la página:', page + '-page');
    }
    
    // Actualizar menú activo
    document.querySelectorAll('.sidebar-menu li').forEach(li => {
        li.classList.remove('active');
    });
    
    // Marcar el elemento del menú como activo
    let li = this.closest('li');
    if (li) {
        li.classList.add('active');
        console.log('Menú activado:', li);
    }
    
    // Manejar submenús
    const submenu = this.closest('.sidebar-submenu');
    if (submenu) {
        submenu.classList.add('show');
        const parentLi = submenu.closest('li.has-submenu');
        if (parentLi) parentLi.classList.add('active');
    }
    
    // Cerrar otros submenús
    document.querySelectorAll('.sidebar-submenu').forEach(ul => {
        if (ul !== submenu) ul.classList.remove('show');
    });
    
    // Cerrar sidebar en móvil
    if (window.innerWidth <= 991) {
        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('sidebarOverlay');
        if (sidebar) sidebar.classList.remove('open');
        if (overlay) overlay.classList.remove('active');
    }
}

// Asignar eventos después de que el DOM esté completamente cargado
document.addEventListener('DOMContentLoaded', function() {
    console.log('DOM cargado - Configurando navegación');
    
    // Asignar evento a todos los enlaces de navegación
    const pageLinks = document.querySelectorAll('[data-page]');
    console.log('Encontrados', pageLinks.length, 'enlaces de navegación');
    
    pageLinks.forEach(link => {
        link.addEventListener('click', navigateToPage);
    });
    
    // Mostrar solo la página dashboard al inicio
    document.querySelectorAll('.page').forEach(p => {
        p.style.display = 'none';
        p.classList.remove('active');
    });
    
    const dashboardDiv = document.getElementById('dashboard-page');
    if (dashboardDiv) {
        dashboardDiv.style.display = '';
        dashboardDiv.classList.add('active');
        console.log('Dashboard mostrado');
    }
    
    // Marcar dashboard como activo en el menú
    const dashboardLink = document.querySelector('[data-page="dashboard"]');
    if (dashboardLink && dashboardLink.closest('li')) {
        dashboardLink.closest('li').classList.add('active');
        console.log('Menú dashboard activado');
    }

    // Asegurar carga de atajos en el dashboard inicial
    if (typeof loadShortcuts === 'function') {
        loadShortcuts();
    }
});

// Hacer la función accesible globalmente si es necesario
window.navigateToPage = navigateToPage;
    

    // Load user shortcuts
    function loadShortcuts() {
        const shortcutsContainer = document.getElementById('shortcuts-container');
        if (!shortcutsContainer) return;
        shortcutsContainer.innerHTML = '';

        // Get shortcuts for current user role
        if (!usuarioActual || !usuarioActual.id_rol) {
            // No hay usuario logueado, no cargar atajos
            shortcutsContainer.innerHTML = '<p class="text-muted mb-0">No hay sesión activa para mostrar atajos.</p>';
            return;
        }
        const disponibles = roleShortcuts[usuarioActual.id_rol] || [];
        const selectedIds = new Set(getSelectedShortcutIds());
        const shortcuts = disponibles.filter(s => selectedIds.has(s.id));

        if (!shortcuts.length) {
            shortcutsContainer.innerHTML = '<p class="text-muted mb-0">No hay atajos seleccionados.</p>';
            return;
        }
        
        // Add shortcut cards to container
        shortcuts.forEach(shortcut => {
            const iconClass = normalizeIconClass(shortcut.icon);
            const shortcutCard = document.createElement('div');
            shortcutCard.className = 'shortcut-card';
            shortcutCard.setAttribute('data-page', shortcut.page);
            shortcutCard.innerHTML = `
                <div class="shortcut-icon">
                    <i class="${iconClass}"></i>
                </div>
                <p class="shortcut-title">${shortcut.title}</p>
                <button class="btn btn-sm btn-outline-secondary btn-edit" title="Editar">
                    <i class="fas fa-cog"></i>
                </button>
            `;
            
            shortcutCard.addEventListener('click', navigateToPage);
            shortcutsContainer.appendChild(shortcutCard);
        });
    }

    const certificateTypeCodes = {
        comunal: {
            residencia: 'residencia',
            solteria: 'solteria',
            concubinato: 'concubinato',
            aval: 'aval_propiedad',
            abierta: 'libre'
        },
        comercial: {
            comercial: 'constancia_comercial',
            trabajo: 'constancia_trabajo',
            referencia: 'referencia_comercial'
        },
        personal: {
            personal: 'constancia_personal',
            buena_conducta: 'buena_conducta',
            trabajo: 'constancia_trabajo_personal'
        }
    };

    function updateCertificateFields(categoria) {
        const tipo = document.getElementById(`tipo_constancia_${categoria}`)?.value;
        const campos = document.getElementById(`datos_constancia_${categoria}`);
        if (!campos) return;

        const plantilla = certificateFields[categoria]?.[tipo];
        campos.innerHTML = plantilla || '<p class="text-muted">Seleccione un tipo de constancia para ver los campos correspondientes.</p>';
        if (categoria === 'comunal') {
            setValueIfExists('comunal_direccion_residencia', document.getElementById('cedula_cliente_comunal')?.dataset.direccion || '');
        }
    }

    function obtenerPersonaConstancia(inputId) {
        const input = document.getElementById(inputId);
        const personaId = Number(input?.dataset.personaId);
        if (!input || !Number.isInteger(personaId) || personaId < 1) return null;

        return {
            id: personaId,
            nombre: input.dataset.nombre || input.value.trim(),
            documento: input.dataset.documento || '',
            genero: input.dataset.genero || '',
            estadoCivil: input.dataset.estadoCivil || '',
            direccion: input.dataset.direccion || ''
        };
    }

    function obtenerCamposConstancia(categoria) {
        const campos = document.getElementById(`datos_constancia_${categoria}`);
        if (!campos) return {};
        return Array.from(campos.querySelectorAll('[data-constancia-field]')).reduce((resultado, input) => {
            resultado[input.dataset.constanciaField] = input.type === 'checkbox' ? (input.checked ? input.value : '') : input.value.trim();
            return resultado;
        }, {});
    }

    function fechaLegible(fecha) {
        if (!fecha) return '';
        const fechaLocal = new Date(`${fecha.slice(0, 10)}T12:00:00`);
        return Number.isNaN(fechaLocal.getTime())
            ? fecha
            : fechaLocal.toLocaleDateString('es-VE', { day: 'numeric', month: 'long', year: 'numeric' });
    }

    function fechaActualISO() {
        const fecha = new Date();
        return [
            fecha.getFullYear(),
            String(fecha.getMonth() + 1).padStart(2, '0'),
            String(fecha.getDate()).padStart(2, '0')
        ].join('-');
    }

    function construirContenidoConstancia(categoria, tipo, datos, fecha) {
        if (categoria === 'comunal' && tipo !== 'abierta') {
            return construirContenidoComunal(tipo, datos, fecha);
        }
        const fechaTexto = fechaLegible(fecha);
        const persona = datos.persona || datos.referente;
        const sujeto = persona?.genero === 'femenino'
            ? 'la ciudadana'
            : persona?.genero === 'masculino' ? 'el ciudadano' : 'la persona';
        const nombre = persona?.nombre || '';
        const documento = persona?.documento ? `, titular de la cédula ${persona.documento}` : '';
        const campos = datos.campos;
        const organizacion = datos.organizacion;
        const nombreOrganizacion = organizacion?.nombre || 'la organización emisora';
        let parrafos = [];

        if (categoria === 'comunal') {
            const contenido = (campos.contenido || '')
                .replace(/\{\{persona\}\}/g, nombre)
                .replace(/\{\{documento\}\}/g, persona?.documento || '')
                .replace(/\{\{consejo\}\}/g, nombreOrganizacion);
            parrafos = [contenido];
        } else if (categoria === 'comercial') {
            if (tipo === 'comercial') {
                parrafos = [`${nombreOrganizacion} hace constar que ${sujeto} ${nombre}${documento} mantiene la siguiente actividad o relación comercial: ${campos.actividad}.${campos.desde ? ` La relación se mantiene desde el ${fechaLegible(campos.desde)}.` : ''}${campos.destinatario ? ` Dirigida a: ${campos.destinatario}.` : ''}`];
            } else if (tipo === 'trabajo') {
                parrafos = [`${nombreOrganizacion} hace constar que ${sujeto} ${nombre}${documento} trabaja en esta empresa en el cargo de ${campos.cargo}, desde el ${fechaLegible(campos.fecha_ingreso)}.${campos.salario ? ` Su sueldo mensual es de ${campos.salario}.` : ''}`];
            } else {
                parrafos = [`${nombreOrganizacion} certifica que ha mantenido la siguiente relación comercial con ${sujeto} ${nombre}${documento}: ${campos.relacion}.${campos.antiguedad ? ` Tiempo de relación: ${campos.antiguedad}.` : ''}${campos.destinatario ? ` Dirigida a: ${campos.destinatario}.` : ''}`];
            }
        } else if (tipo === 'personal') {
            parrafos = [`Yo, ${datos.emisor.nombre}${datos.emisor.documento ? `, cédula ${datos.emisor.documento}` : ''}, hago constar que conozco a ${sujeto} ${nombre}${documento}${campos.relacion ? ` en calidad de ${campos.relacion}` : ''}.${campos.antiguedad ? ` Le conozco desde hace ${campos.antiguedad}.` : ''}${campos.cualidades ? ` ${campos.cualidades}` : ''}`];
        } else if (tipo === 'buena_conducta') {
            parrafos = [`Se hace constar que ${sujeto} ${nombre}${documento} ha mantenido buena conducta${campos.periodo ? ` durante ${campos.periodo}` : ''}.${campos.observaciones ? ` ${campos.observaciones}` : ''}`];
        } else {
            parrafos = [`Yo, ${datos.emisor.nombre}${datos.emisor.documento ? `, cédula ${datos.emisor.documento}` : ''}, hago constar que ${sujeto} ${nombre}${documento} se desempeñó como ${campos.cargo}${campos.periodo ? ` durante ${campos.periodo}` : ''}.${campos.observaciones ? ` ${campos.observaciones}` : ''}`];
        }

        parrafos.push(`Se expide la presente constancia en ${categoria === 'comunal' ? localidadComunal : organizacion?.municipio || 'la localidad'}, a los ${fechaTexto}.`);
        return parrafos.join('\n\n');
    }

    function construirContenidoComunal(tipo, { persona, campos, organizacion }, fecha, formatoHtml = false) {
        const dato = valor => formatoHtml ? `<strong>${escaparHtml(valor)}</strong>` : valor;
        const faltantes = ['nombre', 'documento', 'direccion', 'parroquia', 'municipio', 'estado'].filter(campo => !organizacion?.[campo]?.trim());
        if (faltantes.length) {
            throw new Error(`Complete la configuración del consejo comunal: ${faltantes.join(', ')}.`);
        }
        if (!persona?.nombre || !persona.documento || !campos.nacionalidad || campos.mayor_edad !== 'si'
            || !campos.direccion?.trim() || !Number.isSafeInteger(Number(campos.tiempo))
            || Number(campos.tiempo) < 1 || !['años', 'meses'].includes(campos.unidad)) {
            throw new Error('Complete identificación, nacionalidad, mayoría de edad, dirección y tiempo de la carta.');
        }
        if (tipo === 'solteria' && persona.estadoCivil && persona.estadoCivil !== 'soltero') {
            throw new Error('El estado civil registrado del solicitante no es soltero. Verifique los datos del cliente antes de emitir.');
        }
        const nombreConsejo = organizacion.nombre.replace(/^consejo\s+comunal\s+/i, '');
        const ubicacion = `${organizacion.direccion}, Parroquia ${organizacion.parroquia}, Municipio ${organizacion.municipio} del Estado ${organizacion.estado}`;
        const sujeto = persona.genero === 'femenino' ? 'la ciudadana' : persona.genero === 'masculino' ? 'el ciudadano' : 'la persona';
        const tipoDocumento = persona.documento.startsWith('P-') ? 'pasaporte' : 'cédula de identidad';
        const identificacion = `${sujeto} ${dato(persona.nombre)}, ${dato(campos.nacionalidad)}, mayor de edad, titular ${tipoDocumento === 'pasaporte' ? 'del pasaporte' : 'de la cédula de identidad'} ${dato(persona.documento)}`;
        const tiempo = `${dato(`${Number(campos.tiempo)} ${campos.unidad}`)} aproximadamente`;
        const direccionBase = campos.direccion.trim().replace(/[.,;\s]+$/, '');
        const direccion = direccionBase.endsWith(cierreDireccionComunal)
            ? direccionBase : `${direccionBase}, ${cierreDireccionComunal}`;
        const parrafos = [
            `Quienes suscriben, voceros del Consejo Comunal «${dato(nombreConsejo)}», ubicado en ${dato(ubicacion)}, por medio de la presente:`,
            'HACEMOS CONSTAR'
        ];
        if (tipo === 'residencia' || tipo === 'solteria') {
            let declaracion = `Que ${identificacion}, reside desde hace ${tiempo} en ${dato(direccion)}, y nosotros, los miembros del consejo comunal, avalamos que es una persona responsable y de buena conducta.`;
            if (tipo === 'solteria') {
                const estado = persona.genero === 'femenino' ? 'es SOLTERA' : persona.genero === 'masculino' ? 'es SOLTERO' : 'mantiene estado civil de SOLTERÍA';
                declaracion += ` De igual manera avalamos que ${sujeto} antes ${persona.genero === 'masculino' ? 'identificado' : 'identificada'} ${dato(estado)}.`;
            }
            parrafos.push(declaracion);
        } else if (tipo === 'concubinato') {
            if (!campos.pareja || !campos.documento_pareja || !campos.nacionalidad_pareja || campos.pareja_mayor_edad !== 'si') {
                throw new Error('Complete nombre, cédula, nacionalidad y mayoría de edad de la pareja.');
            }
            const pareja = campos.genero_pareja === 'femenino' ? 'la ciudadana' : campos.genero_pareja === 'masculino' ? 'el ciudadano' : 'la persona';
            parrafos.push(`Que ${identificacion}, vive en CONCUBINATO con ${pareja} ${dato(campos.pareja)}, ${dato(campos.nacionalidad_pareja)}, mayor de edad, titular de la cédula de identidad ${dato(campos.documento_pareja)}, desde hace ${tiempo}, en ${dato(direccion)}, dentro de nuestro ámbito espacial, y han observado buena conducta y alta moral con los miembros del consejo comunal en general.`);
        } else if (tipo === 'aval') {
            if (![campos.area, campos.perimetro].every(valor => Number.isFinite(Number(valor)) && Number(valor) > 0)
                || !['norte', 'sur', 'este', 'oeste'].every(lindero => campos[lindero]?.trim())) {
                throw new Error('Indique área, perímetro y los cuatro linderos del terreno.');
            }
            const medida = valor => Number(valor).toLocaleString('es-VE', { useGrouping: false, maximumFractionDigits: 3 });
            const propietario = persona.genero === 'femenino' ? 'propietaria' : persona.genero === 'masculino' ? 'propietario' : 'titular';
            parrafos.push(`Que ${identificacion}, es ${propietario} desde hace ${tiempo} de unas bienhechurías ubicadas dentro de un terreno con un área de ${dato(`${medida(campos.area)} m²`)} y un perímetro de ${dato(`${medida(campos.perimetro)} m`)}, ubicado en ${dato(direccion)}, dentro de nuestro ámbito espacial, el cual se encuentra dentro de los siguientes linderos:`);
            parrafos.push(['norte', 'sur', 'este', 'oeste'].map(lindero => `${lindero.toUpperCase()}: ${dato(campos[lindero])}`).join('\n'));
        } else {
            throw new Error('El modelo de carta comunal no está disponible.');
        }
        const fechaLocal = new Date(`${fecha.slice(0, 10)}T12:00:00`);
        if (Number.isNaN(fechaLocal.getTime())) throw new Error('La fecha de la carta no es válida.');
        const mes = fechaLocal.toLocaleDateString('es-VE', { month: 'long' });
        parrafos.push(`Constancia que se expide a petición verbal de parte interesada, en ${dato(localidadComunal)}, a los ${dato(fechaLocal.getDate())} días del mes de ${dato(mes)} de ${dato(fechaLocal.getFullYear())}.`);
        parrafos.push(`Por el Consejo Comunal ${dato(nombreConsejo)}:`);
        return parrafos.join('\n\n');
    }

    function resaltarDatosConstancia(texto, datos, fecha) {
        const valores = [];
        const agregar = valor => {
            if (valor !== null && valor !== undefined && String(valor).trim()) valores.push(String(valor).trim());
        };
        [datos?.persona, datos?.emisor, datos?.organizacion].forEach(registro => {
            ['nombre', 'documento', 'direccion', 'telefono', 'parroquia', 'municipio', 'estado'].forEach(clave => agregar(registro?.[clave]));
        });
        const campos = datos?.campos || {};
        Object.entries(campos).forEach(([clave, valor]) => {
            if (!['contenido', 'mayor_edad', 'pareja_mayor_edad', 'genero_pareja', 'unidad'].includes(clave)) agregar(valor);
            if (['desde', 'fecha_ingreso'].includes(clave) && valor) agregar(fechaLegible(valor));
        });
        if (campos.tiempo && campos.unidad) agregar(`${campos.tiempo} ${campos.unidad}`);
        ['area', 'perimetro'].forEach(clave => {
            if (campos[clave] && Number.isFinite(Number(campos[clave]))) {
                agregar(Number(campos[clave]).toLocaleString('es-VE', { useGrouping: false, maximumFractionDigits: 3 }));
            }
        });
        agregar(fechaLegible(fecha));
        agregar(fecha?.slice(0, 10));
        const literales = [...new Set(valores)].sort((a, b) => b.length - a.length)
            .map(valor => valor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        const patrones = [
            '\\*\\*([\\s\\S]+?)\\*\\*',
            '\\b\\d{1,2}\\s+(?:días del mes de|de)\\s+[a-záéíóúñ]+\\s+de\\s+\\d{4}\\b',
            '\\b\\d{4}-\\d{2}-\\d{2}\\b',
            '\\b\\d+(?:[.,]\\d+)*\\s*(?:m²|m2|metros cuadrados|metros|m|años|meses|días)(?![\\p{L}\\p{N}])',
            ...literales,
            '\\b[VEJGP]\\s*-\\s*\\d[\\d.-]*\\b'
        ];
        const expresion = new RegExp(patrones.join('|'), 'giu');
        let html = '';
        let cursor = 0;
        for (const match of texto.matchAll(expresion)) {
            const inicio = match.index;
            const fin = inicio + match[0].length;
            const limite = /[\p{L}\p{N}]/u;
            if (match[1] === undefined && (limite.test(texto[inicio - 1] || '') || limite.test(texto[fin] || ''))) continue;
            html += escaparHtml(texto.slice(cursor, inicio));
            html += `<strong>${escaparHtml(match[1] ?? match[0])}</strong>`;
            cursor = fin;
        }
        return html + escaparHtml(texto.slice(cursor));
    }

    function htmlLogoConstancia(logoRuta, organizacion, clase = 'logo') {
        if (logoRuta) {
            try {
                const logoUrl = new URL(logoRuta.replace(/\\/g, '/'), document.baseURI).href;
                if (!['http:', 'https:'].includes(new URL(logoUrl).protocol)) {
                    throw new Error('El protocolo del logo no está permitido.');
                }
                return `<img class="${clase}" src="${escaparHtml(logoUrl)}" alt="Logo de ${escaparHtml(organizacion.nombre || 'la organización')}">`;
            } catch (error) {
                console.warn('Se omitió un logo de constancia con ruta inválida.', error);
            }
        }
        return '';
    }

    function construirDocumentoComunal({ tipo, contenido, fecha, referencia, organizacion, borrador, datos }) {
        const titulos = { residencia: 'Constancia de Residencia', solteria: 'Carta de Soltería', concubinato: 'Carta de Concubinato', aval: 'Carta Aval' };
        const firmantes = organizacion.firmantes || [];
        if (!firmantes.length || firmantes.length > 5 || firmantes.some(f => !f.nombre || !f.documento || !f.cargo || !f.telefono)) {
            throw new Error('Configure entre uno y cinco voceros del consejo, con nombre, cédula, cargo y teléfono.');
        }
        const logos = obtenerLogosOrganizacion(organizacion.logos);
        const logo = tipoLogo => htmlLogoConstancia(logos[tipoLogo], organizacion);
        const fondo = htmlLogoConstancia(logos.fondo, organizacion, 'marca-agua');
        const nombreConsejo = organizacion.nombre.replace(/^consejo\s+comunal\s+/i, '');
        const usarCampos = datos?.campos && construirContenidoComunal(tipo, { ...datos, organizacion }, fecha) === contenido;
        const contenidoImprimible = usarCampos ? construirContenidoComunal(tipo, { ...datos, organizacion }, fecha, true) : contenido;
        const textoHtml = texto => usarCampos ? texto : resaltarDatosConstancia(texto, { ...datos, organizacion }, fecha);
        const cuerpo = contenidoImprimible.split('\n\n').map(parrafo => {
            if (parrafo === 'HACEMOS CONSTAR') return '<h2>HACEMOS CONSTAR</h2>';
            if (tipo === 'aval' && parrafo.startsWith('NORTE:')) {
                return `<ul class="linderos">${parrafo.split('\n').map(linea => `<li>${textoHtml(linea)}</li>`).join('')}</ul>`;
            }
            return `<p>${textoHtml(parrafo)}</p>`;
        }).join('');
        const firmas = firmantes.map(f => `<div class="firma">
            <div class="linea"></div><strong>${escaparHtml(f.nombre)}</strong>
            <div>C.I. <strong>${escaparHtml(f.documento)}</strong></div><div><strong>${escaparHtml(f.cargo)}</strong></div>
            <div>TELF.: <strong>${escaparHtml(f.telefono)}</strong></div>
        </div>`).join('');
        return `<!doctype html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escaparHtml(titulos[tipo])}</title>
    <style>
        @page { size: letter; margin: 25mm 20mm 20mm 30mm; }
        * { box-sizing: border-box; }
        body { color: #000; font: ${tipo === 'residencia' ? '14' : '12'}pt/1.4 Calibri, Arial, sans-serif; margin: 0 auto; max-width: 166mm; min-height: 279.4mm; padding: 25mm 0; display: flex; flex-direction: column; }
        body > * { flex-shrink: 0; }
        strong { font-weight: bold; }
        header { display: grid; grid-template-columns: 22mm minmax(0, 1fr) 22mm; gap: 3mm; align-items: start; text-align: center; font-size: ${tipo === 'residencia' ? '14' : '12'}pt; font-weight: bold; line-height: 1.35; }
        .logo { width: 22mm; height: 22mm; object-fit: contain; }
        .marca-agua { position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 125mm; height: 125mm; object-fit: contain; opacity: .12; z-index: -1; pointer-events: none; }
        body { isolation: isolate; }
        img { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        .meta { text-align: right; font-size: 9pt; margin-top: 3mm; font-weight: bold; }
        h1 { text-align: center; font-size: ${tipo === 'residencia' ? '22' : '20'}pt; margin: 8mm 0; text-transform: uppercase; }
        h2 { text-align: center; font-size: ${tipo === 'residencia' ? '20' : '18'}pt; margin: 5mm 0; }
        p { text-align: justify; white-space: pre-wrap; margin: 0 0 ${tipo === 'aval' ? '4' : '5'}mm; }
        .linderos { margin: 0 0 4mm; padding-left: 10mm; }
        .cierre { margin-top: auto; padding-top: 10mm; break-inside: avoid; }
        .firmas { display: grid; grid-template-columns: repeat(${Math.max(3, firmantes.length)}, minmax(0, 1fr)); gap: ${firmantes.length > 3 ? '3' : '6'}mm; text-align: center; break-inside: avoid; align-items: end; }
        .firma { font-size: ${firmantes.length > 3 ? '10' : tipo === 'residencia' ? '12' : '11'}pt; line-height: 1.3; overflow-wrap: anywhere; }
        .linea { border-top: 1px solid #000; margin-bottom: 2mm; }
        .borrador { position: fixed; top: 45%; left: 10%; right: 10%; text-align: center; color: #a33; opacity: .18; font: bold 30pt Arial, sans-serif; transform: rotate(-25deg); pointer-events: none; }
        footer { color: #666; font: 9pt Arial, sans-serif; margin-top: 8mm; text-align: center; }
        @media print { body { max-width: none; min-height: 234mm; padding: 0; } .marca-agua { left: calc(50% - 5mm); top: calc(50% - 2.5mm); } }
    </style>
</head>
<body>
    ${fondo}
    <header><div>${logo('logo1')}</div><div>REPÚBLICA BOLIVARIANA DE VENEZUELA<br>MUNICIPIO ${escaparHtml(organizacion.municipio.toUpperCase())}<br>CONSEJO COMUNAL ${escaparHtml(nombreConsejo.toUpperCase())}<br>RIF: ${escaparHtml(organizacion.documento)}</div><div>${logo('logo2')}</div></header>
    ${referencia ? `<div class="meta">Referencia: ${escaparHtml(referencia)}</div>` : ''}
    ${borrador ? '<div class="borrador">BORRADOR — SIN VALIDEZ</div>' : ''}
    <h1>${escaparHtml(titulos[tipo])}</h1>
    <main>${cuerpo}</main>
    <div class="cierre">
        <div class="firmas">${firmas}</div>
        <footer>Realizado en Helder's · Emitido por ${escaparHtml(organizacion.nombre)}</footer>
    </div>
    <script>window.addEventListener('load', function () {
        const fallidas = Array.from(document.images).filter(function (img) { return !img.naturalWidth; });
        if (fallidas.length) {
            console.error('No se pudieron cargar los logos de la carta.', fallidas.map(function (img) { return img.src; }));
            window.alert('No se pudieron cargar los logos de la carta. Revise los archivos en la configuración del consejo antes de imprimir.');
            return;
        }
        window.setTimeout(function () { window.print(); }, 250);
    });<\/script>
</body>
</html>`;
    }

    function construirDocumentoImprimible({ categoria, tipo, titulo, contenido, fecha, referencia, organizacion, emisor, borrador, datos }) {
        if (categoria === 'comunal' && tipo !== 'abierta') {
            return construirDocumentoComunal({ tipo, contenido, fecha, referencia, organizacion, borrador, datos });
        }
        const logos = organizacion?.logos || [];
        const logo = htmlLogoConstancia(logos.find(logo => logo.ruta)?.ruta, organizacion);

        const firmantes = organizacion?.firmantes?.length
            ? organizacion.firmantes.map((firmante) => `
                <div class="firma"><div class="linea"></div><strong>${escaparHtml(firmante.nombre || '')}</strong><br><strong>${escaparHtml(firmante.cargo || 'Firmante')}</strong></div>
            `).join('')
            : emisor ? `<div class="firma"><div class="linea"></div><strong>${escaparHtml(emisor.nombre)}</strong><br>Recomendante</div>` : '';

        return `<!doctype html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escaparHtml(titulo)}</title>
    <style>
        @page { size: letter; margin: 22mm 20mm; }
        body { color: #20252b; font: 12pt/1.65 Georgia, "Times New Roman", serif; margin: 0 auto; max-width: 760px; padding: 28px; }
        header { align-items: center; border-bottom: 2px solid #264653; display: flex; gap: 18px; margin-bottom: 28px; padding-bottom: 14px; }
        .logo { max-height: 76px; max-width: 100px; object-fit: contain; }
        .emisor { font-size: 10pt; line-height: 1.4; }
        h1 { font-size: 16pt; margin: 20px 0 6px; text-align: center; text-transform: uppercase; }
        .meta { font-size: 10pt; text-align: right; font-weight: bold; }
        strong { font-weight: bold; }
        .borrador { border: 2px solid #a33; color: #a33; font: bold 16pt Arial, sans-serif; margin: 12px auto; padding: 6px; text-align: center; transform: rotate(-2deg); width: fit-content; }
        .contenido { margin-top: 30px; text-align: justify; white-space: pre-wrap; }
        .firmas { display: flex; flex-wrap: wrap; gap: 38px 28px; justify-content: center; margin-top: 76px; text-align: center; }
        .firma { min-width: 190px; }
        .linea { border-top: 1px solid #333; margin-bottom: 8px; }
        footer { border-top: 1px solid #aaa; color: #666; font: 9pt Arial, sans-serif; margin-top: 50px; padding-top: 8px; text-align: center; }
        @media print { body { max-width: none; padding: 0; } }
    </style>
</head>
<body>
    <header>${logo}<div class="emisor"><strong>${escaparHtml(organizacion?.nombre || emisor?.nombre || 'Constancias')}</strong><br>
        <strong>${escaparHtml(organizacion?.documento || emisor?.documento || '')}</strong><br>
        <strong>${escaparHtml(organizacion?.direccion || '')}</strong><br>
        <strong>${escaparHtml(organizacion?.telefono || '')}</strong></div></header>
    <div class="meta">${referencia ? `Referencia: ${escaparHtml(referencia)}<br>` : ''}Fecha: ${escaparHtml(fechaLegible(fecha))}</div>
    ${borrador ? '<div class="borrador">BORRADOR — SIN VALIDEZ</div>' : ''}
    <h1>${escaparHtml(titulo)}</h1>
    <main class="contenido">${resaltarDatosConstancia(contenido, { ...datos, organizacion, emisor }, fecha)}</main>
    <div class="firmas">${firmantes}</div>
    <footer>Realizado en Helder's${categoria === 'personal' ? '' : ` · Emitido por ${escaparHtml(organizacion?.nombre || 'la organización')}`}</footer>
    <script>window.addEventListener('load', function () { window.setTimeout(function () { window.print(); }, 250); });<\/script>
</body>
</html>`;
    }

    const constanciasEnEdicion = { comunal: null, comercial: null, personal: null };
    const consultaConstancias = { pagina: 1, filtros: {}, secuencia: 0, detalle: null };

    function configurarConsultaConstancias() {
        const form = document.getElementById('form_consulta_constancias');
        if (!form) return;
        const actualizarTipos = () => {
            const categoria = form.elements.categoria.value;
            const select = form.elements.tipo_codigo;
            select.innerHTML = '<option value="">Todos</option>';
            Object.entries(certificateTypeCodes).forEach(([grupo, tipos]) => {
                if (categoria && categoria !== grupo) return;
                const opciones = document.getElementById(`tipo_constancia_${grupo}`).options;
                Object.entries(tipos).forEach(([tipo, codigo]) => {
                    const opcion = Array.from(opciones).find(o => o.value === tipo);
                    select.add(new Option(opcion.textContent, codigo));
                });
            });
        };
        actualizarTipos();
        form.elements.categoria.addEventListener('change', actualizarTipos);
        form.addEventListener('submit', e => {
            e.preventDefault();
            consultaConstancias.filtros = Object.fromEntries(new FormData(form));
            cargarConstancias(1);
        });
        form.addEventListener('reset', () => {
            setTimeout(() => { actualizarTipos(); consultaConstancias.filtros = {}; cargarConstancias(1); }, 0);
        });
        document.getElementById('tbody_constancias').addEventListener('click', async e => {
            const boton = e.target.closest('[data-carta-id]');
            if (!boton) return;
            if (boton.dataset.accion === 'imprimir') return reimprimirConstancia(Number(boton.dataset.cartaId));
            try {
                boton.disabled = true;
                const carta = await Api.get(`/constancias/${boton.dataset.cartaId}`);
                if (boton.dataset.accion === 'editar') cargarCartaEnFormulario(carta);
                else mostrarDetalleConstancia(carta);
            } catch (error) {
                Swal.fire('No se pudo abrir la carta', error.message, 'error');
            } finally { boton.disabled = false; }
        });
        document.getElementById('editar_constancia_consulta').addEventListener('click', () => {
            if (consultaConstancias.detalle) cargarCartaEnFormulario(consultaConstancias.detalle);
        });
        document.getElementById('reimprimir_constancia_consulta').addEventListener('click', () => {
            if (consultaConstancias.detalle) reimprimirConstancia(consultaConstancias.detalle.id);
        });
    }

    async function cargarConstancias(pagina = 1) {
        const tbody = document.getElementById('tbody_constancias');
        if (!tbody) return;
        const secuencia = ++consultaConstancias.secuencia;
        consultaConstancias.pagina = pagina;
        tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted">Cargando cartas…</td></tr>';
        try {
            if (!Api.tienePermiso('constancias.ver')) throw new Error('No tiene permiso para consultar constancias.');
            const query = new URLSearchParams({ pagina: String(pagina), por_pagina: '20' });
            Object.entries(consultaConstancias.filtros).forEach(([clave, valor]) => { if (valor) query.set(clave, valor); });
            const respuesta = await Api.get(`/constancias?${query}`, { conMeta: true });
            if (secuencia !== consultaConstancias.secuencia) return;
            const categorias = { comunal: 'Consejo Comunal', comercial: 'Comercial', personal: 'Personal' };
            tbody.innerHTML = respuesta.datos.map(carta => `<tr>
                <td>${escaparHtml(carta.numero_referencia)}</td><td>${escaparHtml(categorias[carta.categoria])}</td>
                <td>${escaparHtml(carta.tipo_nombre)}</td><td>${escaparHtml(carta.cliente_nombre)}<br><small>${escaparHtml(carta.cliente_documento)}</small></td>
                <td>${escaparHtml(carta.organizacion_nombre || 'Personal')}</td><td>${escaparHtml(String(carta.fecha_emision).slice(0, 16))}</td>
                <td>${escaparHtml(carta.usuario_nombre)}</td><td>${escaparHtml(carta.estado)}</td>
                <td class="text-nowrap">
                    <button type="button" class="btn btn-sm btn-outline-info" data-carta-id="${carta.id}" data-accion="ver" title="Ver detalle"><i class="fas fa-eye"></i></button>
                    ${carta.estado === 'emitida' && Api.tienePermiso('constancias.emitir') ? `<button type="button" class="btn btn-sm btn-outline-primary" data-carta-id="${carta.id}" data-accion="editar" title="Editar en formulario"><i class="fas fa-edit"></i></button>` : ''}
                    ${carta.estado === 'emitida' ? `<button type="button" class="btn btn-sm btn-outline-secondary" data-carta-id="${carta.id}" data-accion="imprimir" title="Reimprimir"><i class="fas fa-print"></i></button>` : ''}
                </td></tr>`).join('') || '<tr><td colspan="9" class="text-center text-muted">No se encontraron cartas.</td></tr>';
            const total = respuesta.paginacion.total;
            document.getElementById('constancias_resumen').textContent = `Mostrando ${total ? (pagina - 1) * 20 + 1 : 0}-${Math.min(pagina * 20, total)} de ${total}`;
            renderPaginacionVentas(respuesta.paginacion, 'paginacion_constancias', cargarConstancias);
        } catch (error) {
            if (secuencia !== consultaConstancias.secuencia) return;
            tbody.innerHTML = '<tr><td colspan="9" class="text-center text-danger">No se pudieron cargar las cartas. Vuelva a consultar.</td></tr>';
            document.getElementById('constancias_resumen').textContent = '';
            document.getElementById('paginacion_constancias').replaceChildren();
            Swal.fire('Error en la consulta de cartas', error.message, 'error');
        }
    }

    function mostrarDetalleConstancia(carta) {
        consultaConstancias.detalle = carta;
        document.getElementById('detalleConstanciaModalLabel').textContent = `${carta.tipo_nombre} · ${carta.numero_referencia}`;
        document.getElementById('detalle_constancia_datos').textContent =
            `Emisión: ${carta.fecha_emision} · Estado: ${carta.estado} · Usuario: ${carta.usuario_nombre} · Versión: ${carta.version}`;
        document.getElementById('detalle_constancia_contenido').textContent = carta.contenido;
        document.getElementById('detalle_constancia_aviso').textContent = carta.datos_formulario.campos === null && !carta.tiene_datos_guardados
            ? 'Carta anterior al registro de campos: puede editar su texto en el formulario correspondiente. La reimpresión usa la configuración actual del emisor hasta guardar una edición.'
            : 'La reimpresión conserva los datos y firmantes guardados con la carta.';
        document.getElementById('editar_constancia_consulta').hidden = carta.estado !== 'emitida' || !Api.tienePermiso('constancias.emitir');
        document.getElementById('reimprimir_constancia_consulta').hidden = carta.estado !== 'emitida';
        bootstrap.Modal.getOrCreateInstance(document.getElementById('detalleConstanciaModal')).show();
    }
    window.mostrarDetalleConstancia = mostrarDetalleConstancia;

    function rellenarPersonaCarta(inputId, persona, sufijo) {
        const input = document.getElementById(inputId);
        input.value = persona?.nombre || '';
        delete input.dataset.clienteId;
        if (persona) input.dataset.seleccionado = '1';
        else delete input.dataset.seleccionado;
        ['personaId', 'nombre', 'documento', 'genero', 'estadoCivil', 'direccion'].forEach(clave => {
            if (persona) input.dataset[clave] = String(clave === 'personaId' ? persona.id : persona[clave] || '');
            else delete input.dataset[clave];
        });
        mostrarDatosCliente(persona ? { ...persona, estado_civil: persona.estadoCivil } : null, sufijo);
    }

    function actualizarAvisoEdicion(categoria) {
        const carta = constanciasEnEdicion[categoria];
        let aviso = document.getElementById(`edicion_constancia_${categoria}`);
        if (!aviso) {
            aviso = document.createElement('div');
            aviso.id = `edicion_constancia_${categoria}`;
            aviso.className = 'alert alert-info';
            document.querySelector(`#constancia_${categoria}-page .card-body`).prepend(aviso);
        }
        aviso.hidden = !carta;
        if (!carta) return;
        aviso.innerHTML = `<div>Editando <strong>${escaparHtml(carta.numero_referencia)}</strong> · Emisión ${escaparHtml(String(carta.fecha_emision).slice(0, 10))}.
            Guardar conserva esta referencia y fecha.</div><button type="button" class="btn btn-sm btn-outline-primary mt-2">Nueva constancia / salir de edición</button>`;
        aviso.querySelector('button').addEventListener('click', () => limpiarEdicionCarta(categoria));
    }

    function limpiarEdicionCarta(categoria) {
        constanciasEnEdicion[categoria] = null;
        const tipo = document.getElementById(`tipo_constancia_${categoria}`);
        tipo.disabled = false;
        tipo.value = '';
        const inputs = categoria === 'personal' ? [['cedula_cliente_personal1', 'personal_emisor'], ['cedula_cliente_personal2', 'personal_receptor']]
            : [[`cedula_cliente_${categoria}`, categoria]];
        inputs.forEach(([id, sufijo]) => { rellenarPersonaCarta(id, null, sufijo); document.getElementById(id).disabled = false; });
        const org = document.getElementById(categoria === 'comunal' ? 'nombre_consejo_datalist' : 'nombre_empresa_datalist');
        if (categoria !== 'personal') {
            org.value = ''; org.disabled = false; delete org.dataset.organizacionId; delete org.dataset.seleccionado;
            mostrarDatosOrganizacion(null, categoria === 'comunal' ? 'consejo_comunal' : 'empresa_comercial');
        }
        updateCertificateFields(categoria);
        document.getElementById(`generar_constancia_${categoria}`).textContent = 'Generar Constancia';
        actualizarAvisoEdicion(categoria);
    }

    function cargarCartaEnFormulario(carta) {
        if (carta.estado !== 'emitida' || !Api.tienePermiso('constancias.emitir') || !Api.tienePermiso('constancias.ver')) {
            Swal.fire('No se puede editar', 'La carta debe estar emitida y requiere permisos de consulta y emisión.', 'warning');
            return;
        }
        const categoria = carta.categoria;
        const tipo = Object.entries(certificateTypeCodes[categoria] || {}).find(([, codigo]) => codigo === carta.tipo_codigo)?.[0];
        if (!tipo) throw new Error('El tipo de esta carta no está disponible en los formularios.');
        const datos = carta.datos_formulario;
        constanciasEnEdicion[categoria] = carta;
        document.getElementById(`tipo_constancia_${categoria}`).value = tipo;
        document.getElementById(`tipo_constancia_${categoria}`).disabled = true;
        const personal = categoria === 'personal';
        rellenarPersonaCarta(personal ? 'cedula_cliente_personal2' : `cedula_cliente_${categoria}`, datos.persona, personal ? 'personal_receptor' : categoria);
        if (personal) rellenarPersonaCarta('cedula_cliente_personal1', datos.emisor, 'personal_emisor');
        else {
            const org = document.getElementById(categoria === 'comunal' ? 'nombre_consejo_datalist' : 'nombre_empresa_datalist');
            org.value = datos.organizacion.nombre;
            org.dataset.organizacionId = datos.organizacion.id;
            org.dataset.seleccionado = '1';
            org.disabled = datos.campos === null;
            mostrarDatosOrganizacion(datos.organizacion, categoria === 'comunal' ? 'consejo_comunal' : 'empresa_comercial');
        }
        updateCertificateFields(categoria);
        const campos = document.getElementById(`datos_constancia_${categoria}`);
        if (datos.campos === null) {
            campos.innerHTML = `<p class="text-muted">Esta carta antigua no conserva sus campos originales. Edite el texto sin cambiar las personas ni el emisor.</p>
                <label class="form-label" for="contenido_constancia_guardada_${categoria}">Contenido de la carta</label>
                <textarea id="contenido_constancia_guardada_${categoria}" class="form-control" rows="16" minlength="20" maxlength="10000" required>${escaparHtml(carta.contenido)}</textarea>
                <small class="text-muted">Los datos conocidos, documentos, fechas y medidas se resaltan automáticamente. Para otros datos del texto use **dato en negrita**.</small>`;
        } else {
            campos.querySelectorAll('[data-constancia-field]').forEach(input => {
                const valor = datos.campos[input.dataset.constanciaField] || '';
                if (input.type === 'checkbox') input.checked = valor === input.value;
                else if (input.dataset.constanciaField !== 'localidad') input.value = valor;
            });
        }
        [personal ? 'cedula_cliente_personal2' : `cedula_cliente_${categoria}`, ...(personal ? ['cedula_cliente_personal1'] : [])]
            .forEach(id => { document.getElementById(id).disabled = datos.campos === null; });
        document.getElementById(`generar_constancia_${categoria}`).textContent = 'Guardar cambios';
        actualizarAvisoEdicion(categoria);
        bootstrap.Modal.getInstance(document.getElementById('detalleConstanciaModal'))?.hide();
        document.querySelector(`.sidebar-menu [data-page="constancia_${categoria}"]`).click();
    }

    function documentoCartaGuardada(carta) {
        const datos = carta.datos_formulario;
        const tipo = Object.entries(certificateTypeCodes[carta.categoria] || {}).find(([, codigo]) => codigo === carta.tipo_codigo)?.[0];
        if (!tipo) throw new Error('El tipo de esta carta no está disponible para imprimir.');
        return construirDocumentoImprimible({
            categoria: carta.categoria, tipo, titulo: carta.tipo_nombre, contenido: carta.contenido,
            fecha: String(carta.fecha_emision).slice(0, 10), referencia: carta.numero_referencia,
            organizacion: datos.organizacion, emisor: datos.emisor,
            datos, borrador: false
        });
    }

    async function reimprimirConstancia(id) {
        const popup = window.open('', '_blank');
        if (!popup) { Swal.fire('Ventana bloqueada', 'Permita las ventanas emergentes para reimprimir.', 'warning'); return; }
        try {
            const carta = await Api.get(`/constancias/${id}`);
            if (carta.estado !== 'emitida') throw new Error('No se puede reimprimir una carta anulada.');
            popup.document.open(); popup.document.write(documentoCartaGuardada(carta)); popup.document.close();
        } catch (error) {
            popup.close();
            Swal.fire('No se pudo reimprimir la carta', error.message, 'error');
        }
    }

    async function procesarConstancia(categoria, generar) {
        const edicion = constanciasEnEdicion[categoria];
        const tipo = document.getElementById(`tipo_constancia_${categoria}`)?.value;
        const camposEl = document.getElementById(`datos_constancia_${categoria}`);
        const inputCliente = categoria === 'personal' ? 'cedula_cliente_personal2' : `cedula_cliente_${categoria}`;
        const persona = categoria === 'personal' ? obtenerPersonaConstancia('cedula_cliente_personal2') : obtenerPersonaConstancia(inputCliente);
        const emisor = categoria === 'personal' ? obtenerPersonaConstancia('cedula_cliente_personal1') : null;
        const inputOrganizacion = categoria === 'comunal' ? 'nombre_consejo_datalist' : 'nombre_empresa_datalist';
        const organizacionInput = categoria === 'personal' ? null : document.getElementById(inputOrganizacion);
        const organizacionId = organizacionInput?.dataset.organizacionId ? Number(organizacionInput.dataset.organizacionId) : null;
        const boton = document.getElementById(`${generar ? 'generar' : 'vista_previa'}_constancia_${categoria}`);
        if (boton?.disabled) return;

        if (!tipo || !certificateTypeCodes[categoria]?.[tipo]) {
            Swal.fire('Seleccione el tipo', 'Seleccione un tipo de constancia antes de continuar.', 'warning');
            return;
        }
        if (camposEl?.querySelector(':invalid')) {
            camposEl.querySelector(':invalid').reportValidity();
            return;
        }
        if (!persona || (categoria === 'personal' && !emisor)) {
            Swal.fire('Falta seleccionar personas', categoria === 'personal'
                ? 'Seleccione el cliente emisor y el cliente receptor/recomendado desde los resultados de búsqueda.'
                : 'Seleccione un cliente desde los resultados de búsqueda.', 'warning');
            return;
        }
        if (categoria !== 'personal' && (!Number.isInteger(organizacionId) || organizacionId < 1)) {
            Swal.fire('Falta seleccionar la organización', 'Seleccione una organización emisora desde los resultados de búsqueda.', 'warning');
            return;
        }
        if (generar && (!Api.tienePermiso('constancias.emitir') || (edicion && !Api.tienePermiso('constancias.ver')))) {
            Swal.fire('Sin permiso', 'Su usuario no tiene permiso para generar constancias.', 'error');
            return;
        }

        const popup = window.open('', '_blank');
        if (!popup) {
            Swal.fire('Ventana bloqueada', 'Permita las ventanas emergentes para abrir e imprimir la constancia.', 'warning');
            return;
        }
        if (boton) boton.disabled = true;
        popup.document.write('<!doctype html><title>Preparando constancia</title><p style="font:16px Arial;padding:24px">Preparando documento…</p>');
        popup.document.close();

        try {
            const campos = edicion?.datos_formulario.campos === null ? null : obtenerCamposConstancia(categoria);
            const datos = { persona, emisor, referente: persona, campos };
            const organizacionGuardada = edicion?.datos_formulario.organizacion;
            const organizacion = categoria === 'personal' ? null
                : Number(organizacionGuardada?.id) === organizacionId ? organizacionGuardada : await Api.get(`/organizaciones/${organizacionId}`);
            datos.organizacion = organizacion;
            const fecha = edicion ? String(edicion.fecha_emision).slice(0, 10) : fechaActualISO();
            const contenido = campos === null ? document.getElementById(`contenido_constancia_guardada_${categoria}`).value.trim()
                : construirContenidoConstancia(categoria, tipo, datos, fecha);
            const opcion = document.getElementById(`tipo_constancia_${categoria}`).selectedOptions[0];
            let referencia = edicion?.numero_referencia || '';
            let html = construirDocumentoImprimible({
                categoria, tipo, titulo: opcion.textContent.trim(), contenido, fecha, referencia,
                organizacion, emisor, datos, borrador: !generar
            });
            if (generar) {
                const payload = {
                    categoria,
                    tipo_codigo: certificateTypeCodes[categoria][tipo],
                    solicitante_id: categoria === 'personal' ? emisor.id : persona.id,
                    organizacion_id: organizacionId,
                    referente_id: categoria === 'personal' ? persona.id : undefined,
                    contenido,
                    datos_formulario: { campos, persona, emisor, organizacion },
                    ...(edicion ? { version: edicion.version } : {})
                };
                const registro = edicion ? await Api.put(`/constancias/${edicion.id}`, payload) : await Api.post('/constancias', payload);
                referencia = registro.numero_referencia;
                const carta = edicion ? registro : {
                    ...registro, categoria, tipo_codigo: certificateTypeCodes[categoria][tipo], tipo_nombre: opcion.textContent.trim(),
                    contenido, estado: 'emitida', datos_formulario: payload.datos_formulario
                };
                html = documentoCartaGuardada(carta);
                if (Api.tienePermiso('constancias.ver')) {
                    cargarCartaEnFormulario(carta);
                    cargarConstancias(consultaConstancias.pagina);
                }
            }
            popup.document.open();
            popup.document.write(html);
            popup.document.close();
            if (generar) {
                Swal.fire(edicion ? 'Carta actualizada' : 'Constancia generada', edicion
                    ? `Se conservaron la referencia ${referencia} y la fecha de emisión.`
                    : `Se registró con la referencia ${referencia}.${Api.tienePermiso('constancias.ver') ? ' Use «Nueva constancia» para emitir otra.' : ''}`, 'success');
            }
        } catch (error) {
            popup.close();
            Swal.fire('No se pudo generar la constancia', error.message || 'Ocurrió un error al preparar el documento.', 'error');
        } finally {
            if (boton) boton.disabled = false;
        }
    }

    async function handleServiceSubmit(event) {
        event.preventDefault();
        const form = event.currentTarget;
        const nombre = document.getElementById('nombre_servicio').value.trim();
        if (nombre.length < 2) {
            Swal.fire('Nombre inválido', 'El nombre del servicio debe tener al menos dos caracteres.', 'warning');
            return;
        }
        const boton = form.querySelector('button[type="submit"]');
        boton.disabled = true;
        try {
            const precio = id => document.getElementById(id).value === '' ? null : Number(document.getElementById(id).value);
            const servicio = await Api.post('/articulos', {
                tipo: 'servicio',
                departamento_id: Number(document.getElementById('departamento_servicio').value),
                nombre,
                descripcion: document.getElementById('observaciones_servicio').value.trim() || null,
                precios: {
                    detal: precio('precio_detal_servicio'),
                    mayor: precio('precio_mayor_servicio'),
                    mayor_mayor: precio('precio_mayor_mayor_servicio')
                }
            });
            form.reset();
            refrescarPreciosFormularios();
            const enlaceInventario = document.querySelector('[data-page="inventario"]');
            if (enlaceInventario) navigateToPage.call(enlaceInventario);
            else showPage('inventario');
            if (window.Tablas && Api.tienePermiso('inventario.ver')) Tablas.inventario.cargar(1);
            Swal.fire('Servicio guardado', `Se registró el servicio ${servicio.codigo}.`, 'success');
        } catch (error) {
            const detalles = Object.values(error.errores || {}).join(' ');
            Swal.fire('No se pudo guardar el servicio', detalles || error.message || 'Ocurrió un error.', 'error');
        } finally {
            boton.disabled = false;
        }
    }

    // Handle product form submission
    async function handleProductSubmit(event) {
        event.preventDefault();
        const form = event.currentTarget;
        const proveedor = document.getElementById('proveedor_producto');
        if (proveedor.value.trim() && !proveedor.dataset.personaId) {
            Swal.fire('Seleccione el proveedor', 'Elija un cliente o proveedor de los resultados de búsqueda.', 'warning');
            return;
        }
        const imagen = document.getElementById('imagen_producto').files[0] || null;
        const errorImagen = validarImagenArticulo(imagen);
        if (errorImagen) {
            Swal.fire('Imagen no válida', errorImagen, 'warning');
            return;
        }
        const boton = form.querySelector('button[type="submit"]');
        boton.disabled = true;
        try {
            const catalogos = await Api.get('/catalogos');
            const departamento = catalogos.departamentos.find(d => d.letra === document.getElementById('categoria_producto').value);
            if (!departamento) throw new Error('El departamento seleccionado no está disponible.');
            const precio = id => document.getElementById(id).value === '' ? null : Number(document.getElementById(id).value);
            const barras = document.getElementById('codigo_barras').value.trim();
            const datos = {
                tipo: 'producto',
                departamento_id: Number(departamento.id),
                nombre: document.getElementById('nombre_producto').value.trim(),
                descripcion: document.getElementById('descripcion_producto').value.trim() || null,
                costo: Number(document.getElementById('costo_producto').value),
                stock_inicial: Number(document.getElementById('stock_inicial').value),
                proveedor_persona_id: proveedor.dataset.personaId ? Number(proveedor.dataset.personaId) : null,
                codigos_barra: barras ? [barras] : [],
                imagen_adjunta: Boolean(imagen),
                precios: {
                    detal: precio('precio_detal_producto'),
                    mayor: precio('precio_mayor_producto'),
                    mayor_mayor: precio('precio_mayor_mayor_producto')
                }
            };
            const articulo = await Api.post('/articulos', empaquetarImagenes(datos, [['imagen', imagen]]));
            form.reset();
            refrescarPreciosFormularios();
            proveedor.dispatchEvent(new Event('input', { bubbles: true }));
            limpiarSeleccionProveedor(proveedor);
            delete proveedor.dataset.seleccionado;
            const enlaceInventario = document.querySelector('[data-page="inventario"]');
            if (enlaceInventario) navigateToPage.call(enlaceInventario);
            else showPage('inventario');
            if (window.Tablas && Api.tienePermiso('inventario.ver')) Tablas.inventario.cargar(1);
            Swal.fire('Producto guardado', `Se registró el producto ${articulo.codigo}.`, 'success');
        } catch (error) {
            const detalles = Object.values(error.errores || {}).join(' ');
            Swal.fire('No se pudo guardar el producto', detalles || error.message || 'Ocurrió un error.', 'error');
        } finally {
            boton.disabled = false;
        }
    }

    // Save new password
    function saveNewPassword() {
        const contrasena_actual = document.getElementById('contrasena-actual').value;
        const nueva_contrasena = document.getElementById('nueva-contrasena').value;
        const confirmar_contrasena = document.getElementById('confirmar-contrasena').value;
        
        // Validate inputs
        if (!contrasena_actual || !nueva_contrasena || !confirmar_contrasena) {
            Swal.fire({
                icon: 'error',
                title: 'Campos Incompletos',
                text: 'Por favor complete todos los campos.',
                confirmButtonText: 'Aceptar'
            });
            return;
        }
        
        // Check if current password is correct
        if (esPrimerLogin && contrasena_actual !== 'Admin123') {
            Swal.fire({
                icon: 'error',
                title: 'Contraseña Incorrecta',
                text: 'La contraseña actual no es correcta.',
                confirmButtonText: 'Aceptar'
            });
            return;
        }
        
        // Check if passwords match
        if (nueva_contrasena !== confirmar_contrasena) {
            Swal.fire({
                icon: 'error',
                title: 'Las Contraseñas No Coinciden',
                text: 'La nueva contraseña y la confirmación deben ser iguales.',
                confirmButtonText: 'Aceptar'
            });
            return;
        }
        
        // Check password strength
        if (nueva_contrasena.length < 8) {
            Swal.fire({
                icon: 'error',
                title: 'Contraseña Débil',
                text: 'La contraseña debe tener al menos 8 caracteres.',
                confirmButtonText: 'Aceptar'
            });
            return;
        }
        
        showLoading();
        
        // Simulate API call
        setTimeout(() => {
            // Update user password
            const userIndex = usuarios.findIndex(u => u.nombre_usuario === usuarioActual.nombre_usuario);
            usuarios[userIndex].hash_contrasena = nueva_contrasena;
            
            hideLoading();
            
            // Close modal
            const resetModal = bootstrap.Modal.getInstance(document.getElementById('resetPasswordModal'));
            resetModal.hide();
            
            Swal.fire({
                icon: 'success',
                title: 'Contraseña Actualizada',
                text: 'Su contraseña ha sido actualizada exitosamente.',
                confirmButtonText: 'Aceptar'
            }).then(() => {
                if (esPrimerLogin) {
                    esPrimerLogin = false;
                    completeLogin();
                }
            });
        }, 1000);
    }

    // Update password strength indicator
    function updatePasswordStrength() {
        const password = document.getElementById('nueva-contrasena').value;
        const strengthBar = document.getElementById('barra-fuerza-contrasena');
        
        let strength = 0;
        
        if (password.length > 6) strength += 25;
        if (password.length > 8) strength += 25;
        if (password.match(/[A-Z]/)) strength += 25;
        if (password.match(/[0-9]/)) strength += 25;
        
        strengthBar.style.width = `${strength}%`;
        
        if (strength < 50) {
            strengthBar.className = 'progress-bar bg-danger';
        } else if (strength < 75) {
            strengthBar.className = 'progress-bar bg-warning';
        } else {
            strengthBar.className = 'progress-bar bg-success';
        }
    }

    // Show help dialog
    function showHelp() {
        Swal.fire({
            title: 'Ayuda del Sistema',
            html: `
                <div class="text-start">
                    <h5>Navegación Rápida</h5>
                    <p>Usa los atajos del dashboard para acceder rápidamente a las funciones más utilizadas.</p>
                    
                    <h5>Menú Lateral</h5>
                    <p>El menú lateral contiene todas las funciones disponibles según tu rol de usuario.</p>
                    
                    <h5>Personalización</h5>
                    <p>Puedes personalizar tus atajos haciendo clic en "Editar Atajos".</p>
                </div>
            `,
            confirmButtonText: 'Entendido'
        });
    }

    // Initialize Bootstrap tooltips
    function initTooltips() {
        const tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
        tooltipTriggerList.map(function (tooltipTriggerEl) {
            return new bootstrap.Tooltip(tooltipTriggerEl);
        });
    }

    // Show loading overlay
    function showLoading() {
        document.getElementById('loading-overlay').classList.remove('d-none');
    }

    // Hide loading overlay
    function hideLoading() {
        document.getElementById('loading-overlay').classList.add('d-none');
    }
/*
    // PDF Generator function for purchase orders
    document.getElementById('generate-pdf-order').addEventListener('click', async function() {
        try {
            showLoading();
            
            // Get order data
            const provider = document.getElementById('order-provider').options[document.getElementById('order-provider').selectedIndex].text;
            const orderDate = document.getElementById('order-date').value;
            
            // Get items from table
            const itemRows = document.querySelectorAll('#order-items tbody tr');
            const items = [];
            
            itemRows.forEach(row => {
                const code = row.querySelector('td:nth-child(1) input').value;
                const description = row.querySelector('td:nth-child(2) input').value;
                const qty = row.querySelector('td:nth-child(3) input').value;
                
                if (code && description && qty) {
                    items.push({
                        code: code,
                        description: description,
                        qty: parseInt(qty),
                        unitPrice: 0 // Price will be filled by supplier
                    });
                }
            });
            
            // Prepare data for PDF Loop
            const orderData = {
                template: "invoice",
                fields: {
                    invoiceNumber: "ORDER-" + new Date().getTime(),
                    date: orderDate || new Date().toISOString().split('T')[0],
                    customer: {
                        name: provider || "Proveedor no especificado",
                        address: "Dirección del proveedor"
                    },
                    items: items,
                    total: 0 // Total will be calculated by supplier
                },
                footer: "Realizado en Helder's",
                qrCodeUrl: "https://example.com/qr/ORD-" + new Date().getTime()
            };
            
            // Call the PDF Loop API
            const response = await fetch('https://magicloops.dev/api/loop/2f48bb3f-30a8-4df9-a2b4-e62b3ae2dc1c/run', {
                method: 'POST',
                body: JSON.stringify(orderData),
            });
            
            const responseData = await response.json();
            
            hideLoading();
            
            if (responseData.pdf) {
                // Open PDF in new tab or download it
                const pdfWindow = window.open();
                pdfWindow.document.write('<iframe width="100%" height="100%" src="data:application/pdf;base64,' + responseData.pdf + '"></iframe>');
            } else {
                Swal.fire({
                    icon: 'error',
                    title: 'Error',
                    text: 'No se pudo generar el PDF. Intente nuevamente.',
                });
            }
        } catch (error) {
            hideLoading();
            Swal.fire({
                icon: 'error',
                title: 'Error',
                text: 'Ocurrió un error al generar el PDF: ' + error.message,
            });
        }
    });*/

// --- Mostrar detalle de producto/servicio en modal ---
// Datos de la pagina mostrada actualmente; los alimenta Tablas.inventario desde la API.
let inventarioEjemplo = [];

let productoEnEdicion = null;
let solicitudProductoEdicion = 0;
let vistaPreviaProducto = null;
function limpiarVistaPreviaProducto() {
  if (vistaPreviaProducto) URL.revokeObjectURL(vistaPreviaProducto);
  vistaPreviaProducto = null;
}

async function editarProducto(codigo) {
  const item = inventarioEjemplo.find(p => p.codigo === codigo);
  if (!item) return;
  const solicitud = ++solicitudProductoEdicion;
  let detalle;
  try {
    detalle = await Api.get(`/articulos/${item.id}`);
  } catch (error) {
    if (solicitud === solicitudProductoEdicion) Swal.fire('No se pudo cargar el producto', error.message, 'error');
    return;
  }
  if (solicitud !== solicitudProductoEdicion) return;
  productoEnEdicion = detalle;
  const modal = new bootstrap.Modal(document.getElementById('editarProductoModal'));
  document.getElementById('edit_codigo_producto').value = item.codigo || '';
  document.getElementById('edit_nombre_producto').value = detalle.nombre || '';
  document.getElementById('edit_descripcion_producto').value = detalle.descripcion || '';
  document.getElementById('edit_stock_producto').value = detalle.tipo === 'servicio' ? '' : detalle.stock_actual;
  const proveedor = document.getElementById('edit_proveedor_producto');
  proveedor.value = detalle.proveedor_nombre || '';
  limpiarSeleccionProveedor(proveedor);
  if (detalle.proveedor_persona_id) proveedor.dataset.personaId = detalle.proveedor_persona_id;
  delete proveedor.dataset.seleccionado;
  document.getElementById('edit_categoria_producto').value = item.categoria || '';
  document.getElementById('edit_barras_producto').value = detalle.codigos_barra[0] || '';
  document.getElementById('edit_precio_detal_producto').value = detalle.precio_detal ?? '';
  document.getElementById('edit_precio_mayor_producto').value = detalle.precio_mayor ?? '';
  document.getElementById('edit_precio_mmayor_producto').value = detalle.precio_mayor_mayor ?? '';
  document.getElementById('edit_observaciones_producto').value = '';
  const imgPreview = document.getElementById('edit_img_preview');
  limpiarVistaPreviaProducto();
  mostrarImagenArticulo(imgPreview, resolvePublicUrl(detalle.imagen));
  const imgInput = document.getElementById('edit_img_producto');
  if (imgInput) imgInput.value = '';
  const imgUrlInput = document.getElementById('edit_img_url_producto');
  if (imgUrlInput) imgUrlInput.value = detalle.imagen || '';
  modal.show();
}

document.getElementById('edit_img_producto').addEventListener('change', function() {
  limpiarVistaPreviaProducto();
  const imagen = this.files[0];
  const errorImagen = validarImagenArticulo(imagen);
  if (errorImagen) {
    this.value = '';
    Swal.fire('Imagen no válida', errorImagen, 'warning');
  } else if (imagen) {
    vistaPreviaProducto = URL.createObjectURL(imagen);
  }
  mostrarImagenArticulo(document.getElementById('edit_img_preview'),
    vistaPreviaProducto || resolvePublicUrl(productoEnEdicion?.imagen));
});

document.getElementById('editarProductoModal').addEventListener('hidden.bs.modal', limpiarVistaPreviaProducto);

document.getElementById('edit_proveedor_producto').addEventListener('input', function() {
  if (this.dataset.personaId && this.dataset.seleccionado !== '1' && this.value !== productoEnEdicion?.proveedor_nombre) {
    limpiarSeleccionProveedor(this);
  }
});

document.getElementById('form_editar_producto').addEventListener('submit', async function(event) {
  event.preventDefault();
  if (!productoEnEdicion) return;
  const proveedor = document.getElementById('edit_proveedor_producto');
  if (proveedor.value.trim() && !proveedor.dataset.personaId) {
    Swal.fire('Seleccione el proveedor', 'Elija un cliente o proveedor de los resultados de búsqueda.', 'warning');
    return;
  }
  const precio = id => document.getElementById(id).value === '' ? null : Number(document.getElementById(id).value);
  const barras = document.getElementById('edit_barras_producto').value.trim();
  const imagen = document.getElementById('edit_img_producto').files[0] || null;
  const errorImagen = validarImagenArticulo(imagen);
  if (errorImagen) {
    Swal.fire('Imagen no válida', errorImagen, 'warning');
    return;
  }
  const boton = this.querySelector('button[type="submit"]');
  boton.disabled = true;
  try {
    const datos = {
      tipo: productoEnEdicion.tipo,
      departamento_id: Number(productoEnEdicion.departamento_id),
      nombre: document.getElementById('edit_nombre_producto').value.trim(),
      descripcion: document.getElementById('edit_descripcion_producto').value.trim() || null,
      unidad_id: productoEnEdicion.unidad_id,
      exento: productoEnEdicion.exento,
      tasa_iva_compra: productoEnEdicion.tasa_iva_compra,
      tasa_iva_venta: productoEnEdicion.tasa_iva_venta,
      stock_critico: productoEnEdicion.stock_critico,
      proveedor_persona_id: proveedor.dataset.personaId ? Number(proveedor.dataset.personaId) : null,
      imagen_adjunta: Boolean(imagen),
      codigos_barra: [barras, ...productoEnEdicion.codigos_barra.slice(1)].filter(Boolean),
      precios: {
        detal: precio('edit_precio_detal_producto'),
        mayor: precio('edit_precio_mayor_producto'),
        mayor_mayor: precio('edit_precio_mmayor_producto')
      }
    };
    const ruta = `/articulos/${productoEnEdicion.id}`;
    if (imagen) await Api.post(ruta, empaquetarImagenes(datos, [['imagen', imagen]]));
    else await Api.put(ruta, datos);
    bootstrap.Modal.getInstance(document.getElementById('editarProductoModal'))?.hide();
    productoEnEdicion = null;
    if (window.Tablas && Api.tienePermiso('inventario.ver')) Tablas.inventario.cargar(Tablas.inventario.pagina || 1);
    Swal.fire('Producto actualizado', 'Los cambios se guardaron correctamente.', 'success');
  } catch (error) {
    const detalles = Object.values(error.errores || {}).join(' ');
    Swal.fire('No se pudo actualizar el producto', detalles || error.message || 'Ocurrió un error.', 'error');
  } finally {
    boton.disabled = false;
  }
});

function mostrarDetalleProducto(codigo) {
  // Buscar producto/servicio por código
  const item = inventarioEjemplo.find(p => p.codigo === codigo);
  if (!item) return;
  mostrarImagenArticulo(document.getElementById('detalle_img'), resolvePublicUrl(item.img));
  document.getElementById('detalle_nombre').textContent = item.nombre || '';
  document.getElementById('detalle_descripcion').textContent = item.descripcion || '';
  document.getElementById('detalle_codigo').textContent = item.codigo || '';
  document.getElementById('detalle_stock').textContent = item.stock || '';
  // Extras para demo (puedes mapear a tus datos reales)
  document.getElementById('detalle_proveedor').textContent = item.proveedor || '-';
  document.getElementById('detalle_categoria').textContent = item.categoria || '-';
  document.getElementById('detalle_barras').textContent = item.barras || '-';
  document.getElementById('detalle_observaciones').textContent = item.observaciones || '-';
  // Precios Detal
  document.getElementById('detalle_precio_detal_usd').textContent = `$${item.detal.toFixed(2)}`;
  document.getElementById('detalle_precio_detal_bs').textContent = `Bs. ${(item.detal * tasaUsdBs).toLocaleString('es-VE', {minimumFractionDigits:2})}`;
  document.getElementById('detalle_precio_detal_cop').textContent = `COP ${(item.detal * tasaUsdCop).toLocaleString('es-CO', {minimumFractionDigits:2})}`;
  // Precios Mayor
  document.getElementById('detalle_precio_mayor_usd').textContent = `$${item.mayor.toFixed(2)}`;
  document.getElementById('detalle_precio_mayor_bs').textContent = `Bs. ${(item.mayor * tasaUsdBs).toLocaleString('es-VE', {minimumFractionDigits:2})}`;
  document.getElementById('detalle_precio_mayor_cop').textContent = `COP ${(item.mayor * tasaUsdCop).toLocaleString('es-CO', {minimumFractionDigits:2})}`;
  // Precios Mayor-Mayor
  document.getElementById('detalle_precio_mmayor_usd').textContent = `$${item.mayormayor.toFixed(2)}`;
  document.getElementById('detalle_precio_mmayor_bs').textContent = `Bs. ${(item.mayormayor * tasaUsdBs).toLocaleString('es-VE', {minimumFractionDigits:2})}`;
  document.getElementById('detalle_precio_mmayor_cop').textContent = `COP ${(item.mayormayor * tasaUsdCop).toLocaleString('es-CO', {minimumFractionDigits:2})}`;
}

document.addEventListener('hidden.bs.modal', function () {
  // Elimina cualquier backdrop que quede visible
  document.querySelectorAll('.modal-backdrop').forEach(el => el.remove());
  // Elimina la clase 'modal-open' del body si existe
  document.body.classList.remove('modal-open');
});

document.getElementById('toggle_contrasena').addEventListener('click', function() {
    const input = document.getElementById('usuario_contrasena');
    const icon = document.getElementById('icono_ojo_contrasena');
    if (input.type === 'password') {
        input.type = 'text';
        icon.classList.remove('fa-eye');
        icon.classList.add('fa-eye-slash');
    } else {
        input.type = 'password';
        icon.classList.remove('fa-eye-slash');
        icon.classList.add('fa-eye');
    }
});



// --- Consulta de Documentos de Ventas ---

const documentosConsultaVentas = {
    pagina: 1,
    filtros: { desde: '', hasta: '', tipo: '' },
    paginacion: { total: 0, pagina: 1, paginas: 1 },
    seleccionado: null,
    desdeCobros: false
};

function tipoDocumentoVenta(tipo) {
    return ({
        factura: 'Factura',
        nota_entrega: 'Nota de Entrega',
        presupuesto: 'Presupuesto'
    })[tipo] || tipo;
}

function valorMonetario(valor) {
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero.toFixed(2) : '0.00';
}

function estadoPagoFactura(documento) {
    if (documento.tipo !== 'factura') return '—';
    if (documento.estado === 'anulado') return 'Anulada';
    const estados = { pendiente: 'Pendiente', parcial: 'Pago parcial', pagada: 'Pagada', vencida: 'Vencida', incobrable: 'Incobrable' };
    if (documento.estado_cobro) return estados[documento.estado_cobro] || documento.estado_cobro;
    return documento.estado === 'pagado' ? 'Pagada' : 'Sin información de pago';
}

async function cargarDocumentosVentas(pagina = 1) {
    const tbody = document.getElementById('tbody_documentos_ventas');
    if (!tbody) return;
    documentosConsultaVentas.pagina = pagina;
    tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted py-4">Cargando documentos...</td></tr>';

    try {
        const consulta = new URLSearchParams({
            pagina: String(pagina),
            por_pagina: '20'
        });
        Object.entries(documentosConsultaVentas.filtros).forEach(([clave, valor]) => {
            if (valor) consulta.set(clave, valor);
        });
        const respuesta = await Api.get(`/documentos-venta?${consulta}`, { conMeta: true });
        documentosConsultaVentas.paginacion = respuesta.paginacion;
        if (!respuesta.datos.length) {
            tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted py-4">No se encontraron documentos de venta.</td></tr>';
        } else {
            tbody.innerHTML = respuesta.datos.map(documento => {
                const fecha = String(documento.fecha || '');
                return `
                    <tr>
                        <td>${escaparHtml(tipoDocumentoVenta(documento.tipo))}</td>
                        <td>${escaparHtml(documento.numero || 'Sin número')}</td>
                        <td>${escaparHtml(documento.cliente_nombre || '')}</td>
                        <td>${escaparHtml(documento.usuario_nombre || '')}</td>
                        <td>${escaparHtml(fecha.slice(0, 10))}</td>
                        <td>${escaparHtml(fecha.slice(11, 16))}</td>
                        <td>${escaparHtml(documento.moneda || 'USD')} ${valorMonetario(documento.total)}</td>
                        <td>${documento.tipo === 'factura' && documento.condicion_pago === 'credito' ? 'Crédito · ' : ''}${escaparHtml(estadoPagoFactura(documento))}</td>
                        <td>
                            <button type="button" class="btn btn-sm btn-outline-info" data-documento-id="${escaparHtml(documento.id)}" title="Ver detalle">
                                <i class="fas fa-eye"></i>
                            </button>
                        </td>
                    </tr>`;
            }).join('');
        }
        const inicio = respuesta.paginacion.total ? (pagina - 1) * 20 + 1 : 0;
        const fin = Math.min(pagina * 20, respuesta.paginacion.total);
        document.getElementById('documentos_ventas_resumen').textContent =
            `Mostrando ${inicio}-${fin} de ${respuesta.paginacion.total}`;
        renderPaginacionVentas(documentosConsultaVentas.paginacion, 'paginacion_documentos_ventas', cargarDocumentosVentas);
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="9" class="text-center text-danger py-4">No se pudieron cargar los documentos.</td></tr>';
        document.getElementById('documentos_ventas_resumen').textContent = '';
        document.getElementById('paginacion_documentos_ventas').replaceChildren();
        Swal.fire('No se pudieron cargar los documentos', error.message || 'Ocurrió un error.', 'error');
    }
}

function renderPaginacionVentas(paginacion, listaId, cargarPagina) {
    const lista = document.getElementById(listaId);
    const { pagina, paginas } = paginacion;
    lista.replaceChildren();
    if (paginas <= 1) return;

    const agregar = (etiqueta, destino, desactivado = false, activo = false) => {
        const elemento = document.createElement('li');
        elemento.className = `page-item${desactivado ? ' disabled' : ''}${activo ? ' active' : ''}`;
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'page-link';
        boton.textContent = etiqueta;
        boton.disabled = desactivado || activo;
        boton.addEventListener('click', () => cargarPagina(destino));
        elemento.appendChild(boton);
        lista.appendChild(elemento);
    };

    agregar('Anterior', pagina - 1, pagina <= 1);
    const desde = Math.max(1, Math.min(pagina - 2, paginas - 4));
    const hasta = Math.min(paginas, desde + 4);
    for (let numero = desde; numero <= hasta; numero++) {
        agregar(String(numero), numero, false, numero === pagina);
    }
    agregar('Siguiente', pagina + 1, pagina >= paginas);
}

window.verDetalleDocumento = async function(id, desdeCobros = false) {
    const cuerpo = document.getElementById('detalle_documento_body');
    const botonReimprimir = document.getElementById('btn_reimprimir_documento');
    const formularioAbono = document.getElementById('form_abono_factura');
    documentosConsultaVentas.seleccionado = null;
    documentosConsultaVentas.desdeCobros = desdeCobros;
    botonReimprimir.disabled = true;
    formularioAbono.classList.add('d-none');
    cuerpo.textContent = 'Cargando detalle...';
    bootstrap.Modal.getOrCreateInstance(document.getElementById('modalDetalleDocumento')).show();
    try {
        const documento = await Api.get(`/${desdeCobros ? 'cuentas-por-cobrar' : 'documentos-venta'}/${encodeURIComponent(id)}`);
        documentosConsultaVentas.seleccionado = documento;
        const fecha = String(documento.fecha || '');
        const moneda = escaparHtml(documento.moneda || 'USD');
        const filas = (documento.productos || []).map(item => `
            <tr>
                <td>${escaparHtml(item.descripcion || '')}</td>
                <td>${escaparHtml(item.cantidad)}</td>
                <td>${moneda} ${valorMonetario(item.precio_unitario)}</td>
                <td>${moneda} ${valorMonetario(item.subtotal)}</td>
            </tr>`).join('');
        cuerpo.innerHTML = `
            <div class="mb-2"><strong>Tipo:</strong> ${escaparHtml(tipoDocumentoVenta(documento.tipo))}</div>
            <div class="mb-2"><strong>Número:</strong> ${escaparHtml(documento.numero || 'Sin número')}</div>
            <div class="mb-2"><strong>Cliente:</strong> ${escaparHtml(documento.cliente_nombre || '')}</div>
            <div class="mb-2"><strong>Documento:</strong> ${escaparHtml(documento.cliente_documento || '-')}</div>
            <div class="mb-2"><strong>Usuario:</strong> ${escaparHtml(documento.usuario_nombre || '')}</div>
            <div class="mb-2"><strong>Fecha:</strong> ${escaparHtml(fecha.slice(0, 10))}
                <strong>Hora:</strong> ${escaparHtml(fecha.slice(11, 16))}</div>
            <div class="mb-2"><strong>Estado:</strong> ${escaparHtml(documento.estado || '')}</div>
            ${documento.tipo === 'factura' ? `
                <div class="mb-2"><strong>Condición:</strong> ${escaparHtml(documento.condicion_pago || '')}</div>
                <div class="mb-2"><strong>Estado de pago:</strong> ${escaparHtml(estadoPagoFactura(documento))}</div>
                ${documento.saldo !== null ? `<div class="mb-2"><strong>Saldo:</strong> ${moneda} ${valorMonetario(documento.saldo)}</div>` : ''}
                ${documento.fecha_vencimiento ? `<div class="mb-2"><strong>Vencimiento:</strong> ${escaparHtml(documento.fecha_vencimiento)}</div>` : ''}
                ${documento.numero_control ? `<div class="mb-2"><strong>N° de control:</strong> ${escaparHtml(documento.numero_control)}</div>` : ''}
            ` : ''}
            <div class="mb-2"><strong>Detalle:</strong></div>
            <div class="table-responsive">
                <table class="table table-sm table-bordered">
                    <thead><tr><th>Producto/Servicio</th><th>Cantidad</th><th>Precio Unitario</th><th>Subtotal</th></tr></thead>
                    <tbody>${filas || '<tr><td colspan="4" class="text-center text-muted">Sin productos registrados.</td></tr>'}</tbody>
                </table>
            </div>
            <div class="text-end">
                <div><strong>Subtotal:</strong> ${moneda} ${valorMonetario(documento.subtotal)}</div>
                <div><strong>IVA:</strong> ${moneda} ${valorMonetario(documento.monto_iva)}</div>
                <div><strong>Total:</strong> ${moneda} ${valorMonetario(documento.total)}</div>
            </div>
            ${documento.observaciones ? `<div class="mt-2"><strong>Observaciones:</strong> ${escaparHtml(documento.observaciones)}</div>` : ''}
            ${documento.tipo === 'factura' && documento.pagos?.length ? `
                <div class="mt-3"><strong>Pagos registrados:</strong><ul>
                ${documento.pagos.map(p => `<li>${escaparHtml(p.fecha)} · ${escaparHtml(p.forma_pago)} · ${escaparHtml(p.moneda)} ${valorMonetario(p.monto)}${p.referencia ? ` · Ref. ${escaparHtml(p.referencia)}` : ''}</li>`).join('')}
                </ul></div>` : ''}`;
        botonReimprimir.disabled = false;
        if (documento.tipo === 'factura' && documento.condicion_pago === 'credito'
            && Api.tienePermiso(desdeCobros ? 'cxc.gestionar' : 'ventas.cobrar')) {
            const pendiente = sessionStorage.getItem(claveOperacionVenta('abono.pendiente', documento.id));
            if (pendiente || (documento.estado === 'emitido' && ['pendiente', 'parcial', 'vencida'].includes(documento.estado_cobro))) {
                const catalogos = await Api.get('/catalogos');
                const forma = document.getElementById('abono_forma');
                if (!catalogos.formas_pago?.length) throw new Error('No hay formas de pago activas.');
                forma.replaceChildren(...catalogos.formas_pago.map(p => {
                    const opcion = new Option(p.nombre, String(p.id));
                    opcion.dataset.referencia = String(p.requiere_referencia);
                    return opcion;
                }));
                formularioAbono.reset();
                const monto = document.getElementById('abono_monto');
                const referencia = document.getElementById('abono_referencia');
                if (pendiente) {
                    const abono = JSON.parse(pendiente);
                    monto.value = abono.monto;
                    forma.value = String(abono.forma_pago_id);
                    referencia.value = abono.referencia || '';
                }
                [monto, forma, referencia].forEach(campo => { campo.disabled = Boolean(pendiente); });
                document.getElementById('guardar_abono').textContent = pendiente ? 'Reintentar abono' : 'Abonar';
                actualizarReferenciaAbono();
                formularioAbono.classList.remove('d-none');
            }
        }
    } catch (error) {
        cuerpo.textContent = 'No se pudo cargar el detalle del documento.';
        Swal.fire('No se pudo cargar el detalle', error.message || 'Ocurrió un error.', 'error');
    }
};

function actualizarReferenciaAbono() {
    const forma = document.getElementById('abono_forma');
    document.getElementById('abono_referencia').required = forma.selectedOptions[0]?.dataset.referencia === '1';
}

document.getElementById('abono_forma').addEventListener('change', actualizarReferenciaAbono);

document.getElementById('form_abono_factura').addEventListener('submit', async function(event) {
    event.preventDefault();
    const documento = documentosConsultaVentas.seleccionado;
    const desdeCobros = documentosConsultaVentas.desdeCobros;
    const boton = document.getElementById('guardar_abono');
    if (!documento || boton.disabled) return;
    boton.disabled = true;
    let clave = null;
    try {
        clave = claveOperacionVenta('abono.pendiente', documento.id);
        const guardado = sessionStorage.getItem(clave);
        let datos = guardado ? JSON.parse(guardado) : null;
        if (!datos) {
            const monto = Number(document.getElementById('abono_monto').value);
            if (!Number.isFinite(monto) || monto <= 0 || monto > Number(documento.saldo) || Math.round(monto * 100) / 100 !== monto) {
                throw new Error('Indique un monto válido en USD que no supere el saldo.');
            }
            if (!window.crypto?.randomUUID) throw new Error('Use localhost o una conexión segura para registrar abonos.');
            datos = {
                solicitud_id: window.crypto.randomUUID(),
                monto,
                forma_pago_id: Number(document.getElementById('abono_forma').value),
                referencia: document.getElementById('abono_referencia').value.trim() || null
            };
            const confirmacion = await Swal.fire({
                title: '¿Registrar abono?', text: `Se aplicarán USD ${valorMonetario(monto)} al saldo.`,
                icon: 'question', showCancelButton: true, confirmButtonText: 'Registrar', cancelButtonText: 'Cancelar'
            });
            if (!confirmacion.isConfirmed) return;
            sessionStorage.setItem(clave, JSON.stringify(datos));
        }
        try {
            await Api.post(`/${desdeCobros ? 'cuentas-por-cobrar' : 'documentos-venta'}/${encodeURIComponent(documento.id)}/abonos`, datos);
        } catch (error) {
            if (error.estado >= 400 && error.estado < 500 && error.estado !== 408 && error.estado !== 429) {
                sessionStorage.removeItem(clave);
            }
            throw error;
        }
        sessionStorage.removeItem(clave);
        await window.verDetalleDocumento(documento.id, desdeCobros);
        if (Api.tienePermiso('ventas.ver')) await cargarDocumentosVentas(documentosConsultaVentas.pagina);
        if (Api.tienePermiso('cxc.ver')) await cargarCuentasCobrar(cuentasCobrar.pagina);
        Swal.fire('Abono registrado', 'El saldo de la factura fue actualizado.', 'success');
    } catch (error) {
        const pendiente = clave && sessionStorage.getItem(clave);
        ['abono_monto', 'abono_forma', 'abono_referencia'].forEach(id => { document.getElementById(id).disabled = Boolean(pendiente); });
        boton.textContent = pendiente ? 'Reintentar abono' : 'Abonar';
        Swal.fire('No se pudo confirmar el abono', pendiente
            ? 'El resultado es incierto. Reintente este mismo abono antes de registrar otro.'
            : (error.message || 'Ocurrió un error.'), 'error');
    } finally {
        boton.disabled = false;
    }
});

document.getElementById('tbody_documentos_ventas').addEventListener('click', function(event) {
    const boton = event.target.closest('[data-documento-id]');
    if (boton) window.verDetalleDocumento(boton.dataset.documentoId);
});

function htmlFacturaCredito(documento) {
    const tasa = Number(documento.tasa_ves);
    if (!Number.isFinite(tasa) || tasa <= 0 || !documento.tasa_ves_vigente_desde) {
        throw new Error('Esta factura no tiene una tasa de emisión guardada; no se puede reproducir su impresión en bolívares.');
    }
    const bs = valor => (Number(valor) * tasa).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const filas = documento.productos.map(p => `<tr>
        <td>${escaparHtml(p.codigo || '-')}</td><td>${escaparHtml(p.descripcion)}</td>
        <td class="numero">${escaparHtml(p.cantidad)}</td><td class="numero">${bs(p.precio_unitario)}</td>
        <td class="numero">${bs(p.subtotal)}</td></tr>`).join('');
    return `<!doctype html><html lang="es"><head><meta charset="utf-8">
    <title>Factura ${escaparHtml(documento.numero)}</title>
    <style>
        @page { size: 216mm 145mm; margin: 30mm 5mm 15mm; }
        body { font: 9pt Arial, sans-serif; margin: 0; color: #000; }
        .cabecera { display: flex; justify-content: space-between; gap: 8mm; }
        .datos { line-height: 1.25; overflow-wrap: anywhere; }
        table { width: 100%; border-collapse: collapse; margin-top: 3mm; }
        th, td { padding: 1mm; vertical-align: top; }
        thead { display: table-header-group; } tr { break-inside: avoid; }
        .numero { text-align: right; white-space: nowrap; }
        .totales { width: 65mm; margin: 3mm 0 0 auto; break-inside: avoid; }
        .totales div { display: flex; justify-content: space-between; gap: 4mm; }
        .nota { font-size: 8pt; margin-top: 2mm; }
    </style></head><body>
    <div class="cabecera"><div class="datos">
        <strong>Cliente:</strong> ${escaparHtml(documento.cliente_nombre)}<br>
        <strong>Dirección:</strong> ${escaparHtml(documento.cliente_direccion || '-')}<br>
        <strong>C.I. o RIF:</strong> ${escaparHtml(documento.cliente_documento)}<br>
        <strong>Teléfono:</strong> ${escaparHtml(documento.cliente_telefono || '-')}
    </div><div><strong>FACTURA Nro. ${escaparHtml(documento.numero)}</strong><br>
        Fecha: ${escaparHtml(String(documento.fecha).slice(0, 10))}<br>
        Control: ${escaparHtml(documento.numero_control || '-')}<br>
        <strong>CRÉDITO</strong><br>Vence: ${escaparHtml(documento.fecha_vencimiento || '-')}
    </div></div>
    <table><thead><tr><th>Código</th><th>Descripción</th><th>Cantidad</th><th>Precio Bs.</th><th>Total Bs.</th></tr></thead>
    <tbody>${filas}</tbody></table>
    <div class="totales"><div><span>Subtotal:</span><span>Bs. ${bs(documento.subtotal)}</span></div>
        <div><span>IVA:</span><span>Bs. ${bs(documento.monto_iva)}</span></div>
        <div><strong>Total:</strong><strong>Bs. ${bs(documento.total)}</strong></div></div>
    <div class="nota">Tasa USD/Bs: ${escaparHtml(documento.tasa_ves)} · Vigente desde ${escaparHtml(documento.tasa_ves_vigente_desde)}</div>
    </body></html>`;
}

document.getElementById('btn_reimprimir_documento')?.addEventListener('click', function() {
    const documento = documentosConsultaVentas.seleccionado;
    if (!documento) return;
    if (documento.tipo === 'factura') {
        try {
            const html = htmlFacturaCredito(documento);
            const ventana = window.open('', '_blank');
            if (!ventana) throw new Error('Permita las ventanas emergentes para imprimir el documento.');
            ventana.document.write(html);
            ventana.document.close();
            ventana.focus();
            ventana.print();
        } catch (error) {
            Swal.fire('No se pudo imprimir la factura', error.message || 'Ocurrió un error.', 'error');
        }
        return;
    }
    const escapar = escaparHtml;
    const moneda = escapar(documento.moneda || 'USD');
    const filas = (documento.productos || []).map(item => `
        <tr>
            <td>${escapar(item.descripcion || '')}</td>
            <td>${escapar(item.cantidad)}</td>
            <td>${moneda} ${valorMonetario(item.precio_unitario)}</td>
            <td>${moneda} ${valorMonetario(item.subtotal)}</td>
        </tr>`).join('');
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
        Swal.fire('Ventana bloqueada', 'Permita las ventanas emergentes para imprimir el documento.', 'error');
        return;
    }
    printWindow.document.write(`
        <!doctype html><html><head><meta charset="utf-8">
            <title>Reimpresión ${escapar(documento.numero || '')}</title>
            <style>body{font-family:Arial,sans-serif;padding:20px}table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border:1px solid #ddd;padding:8px;text-align:left}th{background:#f2f2f2}</style>
        </head><body>
            <h2>Reimpresión de Documento</h2>
            <p><strong>Tipo:</strong> ${escapar(tipoDocumentoVenta(documento.tipo))}</p>
            <p><strong>Número:</strong> ${escapar(documento.numero || 'Sin número')}</p>
            <p><strong>Cliente:</strong> ${escapar(documento.cliente_nombre || '')}</p>
            <p><strong>Fecha:</strong> ${escapar(documento.fecha || '')}</p>
            <table><thead><tr><th>Producto/Servicio</th><th>Cantidad</th><th>Precio Unitario</th><th>Subtotal</th></tr></thead>
                <tbody>${filas}</tbody></table>
            <p><strong>Subtotal:</strong> ${moneda} ${valorMonetario(documento.subtotal)}</p>
            <p><strong>IVA:</strong> ${moneda} ${valorMonetario(documento.monto_iva)}</p>
            <p><strong>Total:</strong> ${moneda} ${valorMonetario(documento.total)}</p>
        </body></html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
});

document.getElementById('filtro_documentos_form').addEventListener('submit', function(event) {
    event.preventDefault();
    const desde = document.getElementById('filtro_doc_desde').value;
    const hasta = document.getElementById('filtro_doc_hasta').value;
    if (desde && hasta && desde > hasta) {
        Swal.fire('Rango de fechas inválido', 'La fecha Desde no puede ser posterior a Hasta.', 'warning');
        return;
    }
    documentosConsultaVentas.filtros = {
        desde,
        hasta,
        tipo: document.getElementById('filtro_doc_tipo').value
    };
    cargarDocumentosVentas(1);
});


// --- Kanban Gestor de Tareas Mejorado ---
let tareas = [
    {
        nombre: "Ejemplo de tarea",
        detalle: "Puedes editar este texto.",
        fecha_limite: "2025-08-01",
        asignados: ["admin"],
        estado: "pendiente",
        pausada: false,
        motivo_pausa: ""
    }
];
let tareaEditandoIdx = null;

// Estados y columnas Kanban
const estadosKanban = ["pendiente", "en_progreso", "completada"];
const nombresColumnas = {
    pendiente: "Pendiente",
    en_progreso: "En Progreso",
    completada: "Completada"
};

// Renderizar usuarios en select múltiple
function renderUsuariosTarea() {
    const select = document.getElementById('tarea_asignados');
    if (!select) return;
    select.innerHTML = '';
    usuarios.forEach(u => {
        const opt = document.createElement('option');
        opt.value = u.nombre_usuario;
        opt.textContent = u.nombre_completo + " (" + u.nombre_usuario + ")";
        select.appendChild(opt);
    });
}

// Renderizar tareas en el tablero Kanban
function renderTareasKanban() {
    estadosKanban.forEach(estado => {
        const cont = document.getElementById('kanban-' + estado);
        if (!cont) return;
        cont.innerHTML = '';

        // Filtra tareas por estado
        tareas.filter(t => t.estado === estado).forEach((t) => {
            // Borde naranja si está pausada
            const borde = t.pausada ? 'border border-3 border-warning' : '';
            // Botones de avance/retroceso usando id único
            let btnRetroceder = '', btnAvanzar = '';
            if (!t.pausada) {
                if (estado !== "pendiente") {
                    btnRetroceder = `<button class="btn btn-sm btn-outline-secondary me-1" onclick="moverTarea(${t.id},-1)" title="Retroceder"><i class="fas fa-arrow-left"></i></button>`;
                }
                if (estado !== "completada") {
                    btnAvanzar = `<button class="btn btn-sm btn-outline-success me-1" onclick="moverTarea(${t.id},1)" title="Avanzar"><i class="fas fa-arrow-right"></i></button>`;
                }
            }
            // Botón de pausa
            let btnPausa = '';
            if (!t.pausada) {
                btnPausa = `<button class="btn btn-sm btn-outline-warning me-1" onclick="pausarTarea(${t.id})" title="Pausar"><i class="fas fa-pause"></i></button>`;
            } else {
                btnPausa = `<button class="btn btn-sm btn-outline-info me-1" onclick="quitarPausaTarea(${t.id})" title="Quitar Pausa"><i class="fas fa-play"></i></button>`;
            }
            // Motivo de pausa
            let motivoPausa = '';
            if (t.pausada) {
                motivoPausa = `
                    <div class="mb-2">
                        <label class="form-label text-warning fw-bold">Motivo de Pausa:</label>
                        <textarea class="form-control form-control-sm" rows="2" onblur="guardarMotivoPausaPorId(${t.id}, this.value)">${t.motivo_pausa || ''}</textarea>
                    </div>
                `;
            }
            cont.innerHTML += `
                <div class="kanban-task card mb-2 ${borde}" draggable="true" data-id="${t.id}">
                    <div class="card-body">
                        <div class="kanban-task-title editable" contenteditable="true" data-id="${t.id}" data-field="nombre">${t.nombre}</div>
                        <div class="kanban-task-detail editable" contenteditable="true" data-id="${t.id}" data-field="detalle">${t.detalle}</div>
                        <div class="small text-muted mb-1">Fecha límite: <span class="editable" contenteditable="true" data-id="${t.id}" data-field="fecha_limite">${t.fecha_limite || '-'}</span></div>
                        <div class="mb-2">Asignados: ${t.asignados.map(u => `<span class="badge bg-info text-dark">${u}</span>`).join(' ')}</div>
                        ${motivoPausa}
                        <div class="d-flex">
                            ${btnRetroceder}
                            ${btnAvanzar}
                            ${btnPausa}
                            <button class="btn btn-sm btn-outline-secondary me-1" onclick="editarTareaPorId(${t.id})" title="Editar"><i class="fas fa-edit"></i></button>
                            <button class="btn btn-sm btn-outline-danger" onclick="eliminarTareaPorId(${t.id})" title="Eliminar"><i class="fas fa-trash"></i></button>
                        </div>
                    </div>
                </div>
            `;
        });
    });
    // Editables
    document.querySelectorAll('.kanban-task .editable').forEach(el => {
        el.addEventListener('blur', function() {
            const id = parseInt(this.dataset.id);
            const field = this.dataset.field;
            const idx = tareas.findIndex(t => t.id === id);
            if (idx !== -1 && field) {
                tareas[idx][field] = this.textContent.trim();
                renderTareasKanban();
            }
        });
    });
    document.querySelectorAll('.kanban-column-header.editable').forEach(el => {
        el.addEventListener('blur', function() {
            this.textContent = this.textContent.trim() || "Sin nombre";
        });
    });
}

// Funciones auxiliares para trabajar por id
window.moverTarea = function(id, dir) {
    const idx = tareas.findIndex(t => t.id === id);
    if (idx === -1 || tareas[idx].pausada) return;
    const actual = estadosKanban.indexOf(tareas[idx].estado);
    const nuevo = actual + dir;
    if (nuevo >= 0 && nuevo < estadosKanban.length) {
        tareas[idx].estado = estadosKanban[nuevo];
        renderTareasKanban();
    }
};
window.pausarTarea = function(id) {
    const idx = tareas.findIndex(t => t.id === id);
    if (idx === -1) return;
    tareas[idx].pausada = true;
    tareas[idx].motivo_pausa = "";
    renderTareasKanban();
};
window.quitarPausaTarea = function(id) {
    const idx = tareas.findIndex(t => t.id === id);
    if (idx === -1) return;
    tareas[idx].pausada = false;
    tareas[idx].motivo_pausa = "";
    renderTareasKanban();
};
window.guardarMotivoPausaPorId = function(id, valor) {
    const idx = tareas.findIndex(t => t.id === id);
    if (idx !== -1) tareas[idx].motivo_pausa = valor;
};
window.editarTareaPorId = function(id) {
    const idx = tareas.findIndex(t => t.id === id);
    if (idx !== -1) editarTarea(idx);
};
window.renderTareasKanban = renderTareasKanban;

// Función para mover tarea:
function moverTarea(id, dir) {
    const idx = tareas.findIndex(t => t.id === id);
    if (idx === -1 || tareas[idx].pausada) return;
    const actual = estadosKanban.indexOf(tareas[idx].estado);
    const nuevo = actual + dir;
    if (nuevo >= 0 && nuevo < estadosKanban.length) {
        tareas[idx].estado = estadosKanban[nuevo];
        renderTareasKanban();
    }
}
window.moverTarea = moverTarea;

// Pausar tarea
function pausarTarea(idx) {
    tareas[idx].pausada = true;
    tareas[idx].motivo_pausa = "";
    renderTareasKanban();
}
window.pausarTarea = pausarTarea;

// Quitar pausa
function quitarPausaTarea(idx) {
    tareas[idx].pausada = false;
    tareas[idx].motivo_pausa = "";
    renderTareasKanban();
}
window.quitarPausaTarea = quitarPausaTarea;

// Guardar motivo de pausa
function guardarMotivoPausa(idx, valor) {
    tareas[idx].motivo_pausa = valor;
}

// Abrir modal para nueva tarea
document.getElementById('btn_nueva_tarea').addEventListener('click', function() {
    tareaEditandoIdx = null;
    document.getElementById('form_tarea').reset();
    renderUsuariosTarea();
    document.getElementById('modalTareaLabel').textContent = "Nueva Tarea";
    const modal = new bootstrap.Modal(document.getElementById('modalTarea'));
    modal.show();
});

// Guardar tarea (nueva o editar)
document.getElementById('form_tarea').addEventListener('submit', function(e) {
    e.preventDefault();
    const nombre = document.getElementById('tarea_nombre').value.trim();
    const detalle = document.getElementById('tarea_detalle').value.trim();
    const fecha_limite = document.getElementById('tarea_fecha_limite').value;
    const asignados = Array.from(document.getElementById('tarea_asignados').selectedOptions).map(opt => opt.value);
    if (!nombre) {
        Swal.fire('Faltan datos', 'El nombre de la tarea es obligatorio.', 'warning');
        return;
    }
    const tarea = {
        id: Date.now(), // o usa un contador global
        nombre,
        detalle,
        fecha_limite,
        asignados,
        estado: "pendiente",
        pausada: false,
        motivo_pausa: ""
    };
    if (tareaEditandoIdx !== null) {
        tareas[tareaEditandoIdx] = { ...tarea, estado: tareas[tareaEditandoIdx].estado, pausada: tareas[tareaEditandoIdx].pausada, motivo_pausa: tareas[tareaEditandoIdx].motivo_pausa };
    } else {
        tareas.push(tarea);
    }
    renderTareasKanban();
    bootstrap.Modal.getInstance(document.getElementById('modalTarea')).hide();
});

// Editar tarea
function editarTarea(idx) {
    const t = tareas[idx];
    tareaEditandoIdx = idx;
    document.getElementById('tarea_nombre').value = t.nombre;
    document.getElementById('tarea_detalle').value = t.detalle;
    document.getElementById('tarea_fecha_limite').value = t.fecha_limite;
    renderUsuariosTarea();
    Array.from(document.getElementById('tarea_asignados').options).forEach(opt => {
        opt.selected = t.asignados.includes(opt.value);
    });
    document.getElementById('modalTareaLabel').textContent = "Editar Tarea";
    const modal = new bootstrap.Modal(document.getElementById('modalTarea'));
    modal.show();
}
window.editarTarea = editarTarea;

// Inicializar Kanban al cargar
document.addEventListener('DOMContentLoaded', function() {
    renderUsuariosTarea();
    renderTareasKanban();
});

window.eliminarTareaPorId = function(id) {
    const idx = tareas.findIndex(t => t.id === id);
    if (idx === -1) return;
    Swal.fire({
        title: '¿Eliminar tarea?',
        text: 'Esta acción no se puede deshacer.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar'
    }).then((result) => {
        if (result.isConfirmed) {
            tareas.splice(idx, 1);
            renderTareasKanban();
            Swal.fire({
                icon: 'success',
                title: 'Tarea eliminada',
                timer: 1200,
                showConfirmButton: false
            });
        }
    });
};

// --- Cuentas por Cobrar (Cobrar Factura) ---

const cuentasCobrar = { pagina: 1, datos: [], filtros: {}, peticion: 0 };

async function cargarCuentasCobrar(pagina = 1) {
    const tbody = document.getElementById('tbody_cuentas_cobrar');
    const peticion = ++cuentasCobrar.peticion;
    cuentasCobrar.pagina = pagina;
    cuentasCobrar.datos = [];
    tbody.innerHTML = '<tr><td colspan="11" class="text-center py-4">Cargando facturas...</td></tr>';
    document.getElementById('paginacion_cobros').replaceChildren();
    document.getElementById('cobros_resumen').textContent = '';
    try {
        const consulta = new URLSearchParams({ pagina: String(pagina), por_pagina: '20' });
        Object.entries(cuentasCobrar.filtros).forEach(([clave, valor]) => { if (valor) consulta.set(clave, valor); });
        const respuesta = await Api.get(`/cuentas-por-cobrar?${consulta}`, { conMeta: true });
        if (peticion !== cuentasCobrar.peticion) return;
        if (!respuesta.datos.length && pagina > 1 && respuesta.paginacion.total) {
            return cargarCuentasCobrar(Math.max(1, respuesta.paginacion.paginas));
        }
        cuentasCobrar.datos = respuesta.datos;
        tbody.innerHTML = respuesta.datos.map(d => `
            <tr>
                <td>Factura</td>
                <td>${escaparHtml(d.numero)}</td>
                <td>${escaparHtml(d.cliente_nombre)}</td>
                <td>${escaparHtml(d.usuario_nombre)}</td>
                <td>${escaparHtml(d.fecha_emision)}</td>
                <td>${escaparHtml(d.fecha_vencimiento)}</td>
                <td>${valorMonetario(d.total)}</td>
                <td>${valorMonetario(d.saldo)}</td>
                <td><span class="badge ${d.estado_cobro === 'pagada' ? 'bg-success' : 'bg-warning text-dark'}">${escaparHtml(estadoPagoFactura(d))}</span></td>
                <td>
                    <button type="button" class="btn btn-sm btn-outline-info" data-seguimiento-id="${escaparHtml(d.id)}" title="Ver seguimiento"><i class="fas fa-phone"></i></button>
                    ${d.ultimo_seguimiento ? `<small class="d-block">${escaparHtml(d.ultimo_seguimiento.slice(0, 10))}</small>` : ''}
                </td>
                <td><button type="button" class="btn btn-sm btn-outline-primary" data-cobro-id="${escaparHtml(d.id)}">Detalle / Cobrar</button></td>
            </tr>`).join('') || '<tr><td colspan="11" class="text-center py-4">No se encontraron facturas a crédito.</td></tr>';
        const total = respuesta.paginacion.total;
        document.getElementById('cobros_resumen').textContent =
            `Mostrando ${total ? (pagina - 1) * 20 + 1 : 0}-${Math.min(pagina * 20, total)} de ${total}`;
        renderPaginacionVentas(respuesta.paginacion, 'paginacion_cobros', cargarCuentasCobrar);
    } catch (error) {
        if (peticion !== cuentasCobrar.peticion) return;
        tbody.innerHTML = '<tr><td colspan="11" class="text-center text-danger py-4">No se pudieron cargar las cuentas por cobrar.</td></tr>';
        Swal.fire('Error al cargar cobros', error.message || 'Ocurrió un error.', 'error');
    }
}

function mostrarHistorialCobro(historial) {
    document.getElementById('seguimiento_historial').innerHTML = historial.length
        ? `<strong>Historial de seguimiento</strong><ul class="mt-2">${historial.map(s => `
            <li class="mb-2">${escaparHtml(s.fecha.slice(0, 10))} · ${escaparHtml(s.usuario_nombre)}
                <div class="text-break" style="white-space:pre-wrap">${escaparHtml(s.observacion)}</div>
                ${s.nuevo_plazo ? `<div>Promesa de pago: ${escaparHtml(s.nuevo_plazo)}</div>` : ''}
            </li>`).join('')}</ul>`
        : '<span class="text-muted">Sin seguimientos registrados.</span>';
}

window.abrirSeguimientoCobro = async function(id) {
    const documento = cuentasCobrar.datos.find(d => String(d.id) === String(id));
    if (!documento) {
        Swal.fire('Factura no disponible', 'Actualice la lista de cobros e intente nuevamente.', 'warning');
        return;
    }
    const formulario = document.getElementById('form_seguimiento_cobro');
    const campos = document.getElementById('seguimiento_campos');
    const boton = document.getElementById('guardar_seguimiento_cobro');
    formulario.reset();
    document.getElementById('seguimiento_documento_id').value = id;
    document.getElementById('seguimiento_fecha').value = fechaActualNota();
    document.getElementById('seguimiento_factura').textContent = `Factura ${documento.numero} · Saldo USD ${valorMonetario(documento.saldo)}`;
    document.getElementById('seguimiento_historial').textContent = 'Cargando historial...';
    campos.disabled = true;
    boton.disabled = true;
    boton.textContent = 'Guardar Seguimiento';
    bootstrap.Modal.getOrCreateInstance(document.getElementById('modalSeguimientoCobro')).show();
    try {
        const historial = await Api.get(`/cuentas-por-cobrar/${encodeURIComponent(id)}/seguimientos`);
        if (document.getElementById('seguimiento_documento_id').value !== String(id)) return;
        mostrarHistorialCobro(historial);
        const pendiente = sessionStorage.getItem(claveOperacionVenta('seguimiento.pendiente', id));
        const gestionar = Api.tienePermiso('cxc.gestionar');
        if (pendiente && gestionar) {
            const datos = JSON.parse(pendiente);
            document.getElementById('seguimiento_fecha').value = datos.fecha;
            document.getElementById('seguimiento_observaciones').value = datos.observacion;
            document.getElementById('seguimiento_nuevo_plazo').value = datos.nuevo_plazo || '';
            boton.textContent = 'Reintentar seguimiento';
        }
        const admite = gestionar && documento.estado === 'emitido'
            && ['pendiente', 'parcial', 'vencida'].includes(documento.estado_cobro) && Number(documento.saldo) > 0;
        campos.disabled = !admite || Boolean(pendiente);
        boton.disabled = !gestionar || (!admite && !pendiente);
    } catch (error) {
        document.getElementById('seguimiento_historial').textContent = 'No se pudo cargar el historial.';
        Swal.fire('Error al cargar seguimiento', error.message || 'Ocurrió un error.', 'error');
    }
};

document.getElementById('form_seguimiento_cobro').addEventListener('submit', async function(event) {
    event.preventDefault();
    const boton = document.getElementById('guardar_seguimiento_cobro');
    if (boton.disabled) return;
    boton.disabled = true;
    const id = document.getElementById('seguimiento_documento_id').value;
    let clave = null;
    try {
        clave = claveOperacionVenta('seguimiento.pendiente', id);
        const guardado = sessionStorage.getItem(clave);
        let datos = guardado ? JSON.parse(guardado) : null;
        if (!datos) {
            const fecha = document.getElementById('seguimiento_fecha').value;
            const observacion = document.getElementById('seguimiento_observaciones').value.trim();
            const nuevoPlazo = document.getElementById('seguimiento_nuevo_plazo').value;
            if (!fecha || !observacion || observacion.length > 5000 || (nuevoPlazo && nuevoPlazo < fecha)) {
                throw new Error('Indique fecha y observaciones; la promesa no puede ser anterior al seguimiento.');
            }
            if (!window.crypto?.randomUUID) throw new Error('Use localhost o una conexión segura para registrar seguimientos.');
            datos = { solicitud_id: window.crypto.randomUUID(), fecha, observacion, nuevo_plazo: nuevoPlazo || null };
            sessionStorage.setItem(clave, JSON.stringify(datos));
        }
        let historial;
        try {
            historial = await Api.post(`/cuentas-por-cobrar/${encodeURIComponent(id)}/seguimientos`, datos);
        } catch (error) {
            if (error.estado >= 400 && error.estado < 500 && error.estado !== 408 && error.estado !== 429) {
                sessionStorage.removeItem(clave);
            }
            throw error;
        }
        sessionStorage.removeItem(clave);
        mostrarHistorialCobro(historial);
        document.getElementById('seguimiento_observaciones').value = '';
        document.getElementById('seguimiento_nuevo_plazo').value = '';
        document.getElementById('seguimiento_campos').disabled = false;
        boton.textContent = 'Guardar Seguimiento';
        await cargarCuentasCobrar(cuentasCobrar.pagina);
        Swal.fire('Seguimiento registrado', 'La promesa quedó en el historial; el vencimiento original no cambió.', 'success');
    } catch (error) {
        const pendiente = clave && sessionStorage.getItem(clave);
        document.getElementById('seguimiento_campos').disabled = Boolean(pendiente);
        boton.textContent = pendiente ? 'Reintentar seguimiento' : 'Guardar Seguimiento';
        Swal.fire('No se pudo confirmar el seguimiento', pendiente
            ? 'El resultado es incierto. Reintente el mismo seguimiento antes de registrar otro.'
            : (Object.values(error.errores || {}).join(' ') || error.message || 'Ocurrió un error.'), 'error');
    } finally {
        boton.disabled = false;
    }
});

document.getElementById('tbody_cuentas_cobrar').addEventListener('click', function(event) {
    const seguimiento = event.target.closest('[data-seguimiento-id]');
    const detalle = event.target.closest('[data-cobro-id]');
    if (seguimiento) window.abrirSeguimientoCobro(seguimiento.dataset.seguimientoId);
    if (detalle) window.verDetalleDocumento(detalle.dataset.cobroId, true);
});

document.getElementById('filtro_cobros_form').addEventListener('submit', function(event) {
    event.preventDefault();
    cuentasCobrar.filtros = {
        desde: document.getElementById('filtro_cobro_desde').value,
        hasta: document.getElementById('filtro_cobro_hasta').value,
        estado: document.getElementById('filtro_cobro_estatus').value,
        q: document.getElementById('filtro_cobro_busqueda').value.trim()
    };
    cargarCuentasCobrar(1);
});

document.getElementById('btn_actualizar_cobros').addEventListener('click', () => cargarCuentasCobrar(cuentasCobrar.pagina));

// Autocompletado de organizaciones: acepta nombre o RIF y consulta la base de datos.
function mostrarDatosOrganizacion(registro, prefijo) {
    setTextIfExists(`nombre_${prefijo}`, registro?.nombre || 'Sin seleccionar');
    setTextIfExists(`rif_${prefijo}`, registro?.documento || '-');
    setTextIfExists(`direccion_${prefijo}`, registro?.direccion || '-');
    const firmantes = registro?.firmantes || [];
    setTextIfExists(`firmantes_${prefijo}`, firmantes.length
        ? firmantes.map(firmante => [firmante.nombre, firmante.cargo].filter(Boolean).join(' — ')).join(', ')
        : 'Sin firmantes registrados');
}

async function seleccionarOrganizacionConstancia(registro, campo, prefijo) {
    campo.dataset.organizacionId = registro.id;
    mostrarDatosOrganizacion(registro, prefijo);
    setTextIfExists(`firmantes_${prefijo}`, 'Cargando...');

    try {
        const detalle = await Api.get(`/organizaciones/${registro.id}`);
        if (campo.dataset.organizacionId === String(registro.id)) {
            mostrarDatosOrganizacion(detalle, prefijo);
        }
    } catch (error) {
        if (campo.dataset.organizacionId === String(registro.id)) {
            setTextIfExists(`firmantes_${prefijo}`, 'Error al cargar firmantes');
            Swal.fire('Error al cargar organización', error.message || 'No se pudieron cargar los firmantes.', 'error');
        }
    }
}

function configurarBuscadoresOrganizaciones() {
    Buscador.conectar({
        input: 'nombre_empresa_datalist',
        datalist: 'datalist_empresas_comerciales',
        tipo: 'empresa',
        alSeleccionar: (registro, campo) => seleccionarOrganizacionConstancia(registro, campo, 'empresa_comercial'),
        alLimpiar: (campo) => {
            delete campo.dataset.organizacionId;
            mostrarDatosOrganizacion(null, 'empresa_comercial');
        }
    });

    Buscador.conectar({
        input: 'nombre_consejo_datalist',
        datalist: 'datalist_consejos_comunales',
        tipo: 'consejo_comunal',
        alSeleccionar: (registro, campo) => seleccionarOrganizacionConstancia(registro, campo, 'consejo_comunal'),
        alLimpiar: (campo) => {
            delete campo.dataset.organizacionId;
            mostrarDatosOrganizacion(null, 'consejo_comunal');
        }
    });
}

function mostrarDatosCliente(registro, sufijo) {
    setTextIfExists(`nombre_cliente_${sufijo}`, registro?.nombre || 'Sin seleccionar');
    setTextIfExists(`direccion_cliente_${sufijo}`, registro?.direccion || '-');
    setTextIfExists(`telefono_cliente_${sufijo}`, registro?.telefono || '-');
    const estadosCiviles = {
        soltero: 'Soltero/a',
        casado: 'Casado/a',
        divorciado: 'Divorciado/a',
        viudo: 'Viudo/a',
        concubinato: 'Concubinato'
    };
    setTextIfExists(`estado_civil_cliente_${sufijo}`, estadosCiviles[registro?.estado_civil] || 'Sin especificar');
    const genero = registro?.genero;
    setTextIfExists(
        `genero_cliente_${sufijo}`,
        genero === 'femenino' ? 'Femenino' : genero === 'masculino' ? 'Masculino' : 'Sin especificar'
    );
}

/** Conecta un campo de cliente; el mismo campo acepta nombre, cédula o RIF. */
function configurarBuscadorCliente(inputId, sufijoDatos) {
    Buscador.conectar({
        input: inputId,
        tipo: 'cliente',
        alSeleccionar: (cliente, campo) => {
            campo.dataset.clienteId = cliente.rol_id;
            campo.dataset.personaId = cliente.persona_id;
            campo.dataset.nombre = cliente.nombre || '';
            campo.dataset.documento = cliente.documento || '';
            campo.dataset.genero = cliente.genero || '';
            campo.dataset.estadoCivil = cliente.estado_civil || '';
            campo.dataset.direccion = cliente.direccion || '';
            if (sufijoDatos) mostrarDatosCliente(cliente, sufijoDatos);
            if (sufijoDatos === 'comunal') setValueIfExists('comunal_direccion_residencia', cliente.direccion || '');
        },
        alLimpiar: (campo) => {
            ['clienteId', 'personaId', 'nombre', 'documento', 'genero', 'estadoCivil', 'direccion'].forEach((key) => {
                delete campo.dataset[key];
            });
            if (sufijoDatos) mostrarDatosCliente(null, sufijoDatos);
            if (sufijoDatos === 'comunal') setValueIfExists('comunal_direccion_residencia', '');
        }
    });
}

/** Un solo campo por firmante: busca en la tabla de clientes por nombre, C.I. o RIF. */
function configurarBuscadorFirmante(ambito, numero) {
    const cargoId = `cargo_firmante${numero}_${ambito}`;

    Buscador.conectar({
        input: `buscar_firmante${numero}_${ambito}`,
        datalist: `datalist_firmante${numero}_${ambito}`,
        // Buscar firmantes entre todas las personas (no solo clientes) para permitir usar
        // personas que no necesariamente estén registradas como cliente.
        tipo: 'persona',
        alSeleccionar: (cliente, campo) => {
            campo.dataset.personaId = cliente.persona_id;
            campo.dataset.clienteId = cliente.rol_id;
            setValueIfExists(`cedula_firmante${numero}_${ambito}`, cliente.documento);
            setValueIfExists(`telefono_firmante${numero}_${ambito}`, cliente.telefono || '');
            const cargo = document.getElementById(cargoId);
            if (cargo && !cargo.value) cargo.focus();
        },
        alLimpiar: (campo) => {
            delete campo.dataset.personaId;
            delete campo.dataset.clienteId;
            limpiarDatosFirmante(ambito, numero);
        }
    });
}

/** Rellena el formulario de configuración con la organización elegida. */
function rellenarFormularioOrganizacion(registro, sufijo, campoTelefono) {
    // El campo RIF del formulario debe contener SOLO la parte numérica (numero_documento).
    // Si el backend devuelve numero_documento lo usamos directamente; en caso contrario
    // extraemos la parte numérica de registro.documento evitando repetir la letra tipo.
    let rifValor = '';
    if (registro.numero_documento) rifValor = registro.numero_documento;
    else if (registro.documento) {
        const d = registro.documento.toString();
        if (d.indexOf('-') !== -1) rifValor = d.split('-', 2).slice(1).join('-');
        else rifValor = d.substring(1);
    }
    setValueIfExists(`rif_${sufijo}`, rifValor || '');
    // if registro.documento tiene formato T-12345678, rellenar el select de tipo si existe
    const doc = registro.documento || '';
    const tipoSel = document.getElementById(`tipo_rif_${sufijo}`);
    if (tipoSel) {
        let tipo = '';
        if (doc && doc.indexOf('-') !== -1) {
            tipo = doc.split('-', 1)[0];
        } else if (doc) {
            tipo = doc.charAt(0);
        }
        if (tipo) tipoSel.value = tipo;
    }
    setValueIfExists(`nombre_${sufijo}`, registro.nombre || '');
    setValueIfExists(`direccion_${sufijo}`, registro.direccion || '');
    setValueIfExists(campoTelefono, registro.telefono || '');
    // Campos adicionales
    setValueIfExists(`correo_${sufijo}`, registro.correo || '');
    setValueIfExists(`parroquia_${sufijo}`, registro.parroquia || '');
    setValueIfExists(`municipio_${sufijo}`, registro.municipio || '');
    setValueIfExists(`estado_${sufijo}`, registro.estado || '');
    // Representante legal (texto libre o persona). If tenemos persona completa, preferir su nombre.
    if (registro.representante_persona && registro.representante_persona.nombre) {
        setValueIfExists(`representante_${sufijo}`, registro.representante_persona.nombre);
    } else {
        setValueIfExists(`representante_${sufijo}`, registro.representante || '');
    }
    // hidden persona id
    const hid = document.getElementById(`representante_persona_id_${sufijo}`);
    if (hid) hid.value = registro.representante_persona_id ?? '';
    // Rellenar cédula y teléfono del representante si el detalle lo incluye
    if (registro.representante_persona) {
        setValueIfExists(`cedula_representante_${sufijo}`, registro.representante_persona.documento || registro.representante_persona.numero_documento || '');
        setValueIfExists(`telefono_representante_${sufijo}`, registro.representante_persona.telefono || '');
    } else {
        setValueIfExists(`cedula_representante_${sufijo}`, '');
        setValueIfExists(`telefono_representante_${sufijo}`, '');
    }
}

/**
 * Carga detalle completo (si es necesario) y rellena formulario, firmantes y logos.
 * No bloqueante: devuelve una promesa que se resuelve cuando terminó.
 */
async function cargarYRellenarOrganizacion(registro, sufijo, campoTelefono) {
    try {
        let detalle = registro;
        if (registro && registro.id) {
            // Intentar obtener el detalle completo desde el endpoint de organizaciones
            try {
                detalle = await Api.get(`/organizaciones/${registro.id}`) || registro;
            } catch (err) {
                // Fallback al registro recibido
                detalle = registro;
            }
        }

        rellenarFormularioOrganizacion(detalle, sufijo, campoTelefono);
        renderFirmantesEnFormulario(detalle, sufijo);
        renderLogosEnFormulario(detalle, sufijo);
    } catch (err) {
        console.error('cargarYRellenarOrganizacion', err);
    }
}

/**
 * Rellena los campos de firmantes en el formulario correspondiente.
 * Busca los inputs por convención de ids: buscar_firmante{N}_{sufijo}, cedula_firmante{N}_{sufijo}, cargo_firmante{N}_{sufijo}, telefono_firmante{N}_{sufijo}
 */
function renderFirmantesEnFormulario(registro, sufijo) {
    try {
        const posiciones = camposFirmantes.filter(c => c.ambito === sufijo);
        // Limpiar todos primero
        posiciones.forEach(({ numero }) => {
            const buscarId = document.getElementById(`buscar_firmante${numero}_${sufijo}`);
            const cedulaId = document.getElementById(`cedula_firmante${numero}_${sufijo}`);
            const cargoId = document.getElementById(`cargo_firmante${numero}_${sufijo}`);
            const telId = document.getElementById(`telefono_firmante${numero}_${sufijo}`);
            if (buscarId) { buscarId.value = ''; delete buscarId.dataset.personaId; }
            if (cedulaId) cedulaId.value = '';
            if (cargoId) cargoId.value = '';
            if (telId) telId.value = '';
        });

        if (!Array.isArray(registro.firmantes)) return;

        registro.firmantes.forEach((f, idx) => {
            if (idx >= posiciones.length) return; // no hay más campos definidos
            const numero = posiciones[idx].numero;
            const buscarEl = document.getElementById(`buscar_firmante${numero}_${sufijo}`);
            const cedulaEl = document.getElementById(`cedula_firmante${numero}_${sufijo}`);
            const cargoEl = document.getElementById(`cargo_firmante${numero}_${sufijo}`);
            const telEl = document.getElementById(`telefono_firmante${numero}_${sufijo}`);

            if (buscarEl) {
                buscarEl.value = f.nombre || f.documento || '';
                if (f.persona_id) buscarEl.dataset.personaId = f.persona_id;
            }
            if (cedulaEl) cedulaEl.value = f.documento || '';
            if (cargoEl) cargoEl.value = f.cargo || '';
            if (telEl) telEl.value = f.telefono || '';
        });
    } catch (err) {
        console.error('renderFirmantesEnFormulario', err);
    }
}

/**
 * Renderiza vistas previas de logos en los formularios.
 * Inserta imágenes junto a los inputs file con ids: logo1_{sufijo}, logo2_{sufijo}, logo_fondo_{sufijo}
 */
function renderLogosEnFormulario(registro, sufijo) {
    try {
        const tipos = { logo1: `logo1_${sufijo}`, logo2: `logo2_${sufijo}`, fondo: `logo_fondo_${sufijo}` };
        // Eliminar previas existentes
        Object.values(tipos).forEach(id => {
            const input = document.getElementById(id);
            if (!input) return;
            // eliminar todas las previas existentes en caso de múltiples llamadas
            const prevs = input.parentNode.querySelectorAll('.logo-preview');
            prevs.forEach(p => p.remove());
        });

        if (!Array.isArray(registro.logos)) return;

        // Normalizar y eliminar duplicados: preferimos una sola preview por tipo (logo1, logo2, fondo).
        const map = obtenerLogosOrganizacion(registro.logos);
        const wantedKeys = Object.keys(map);

        // Renderizar una única preview por cada tipo si existe
        wantedKeys.forEach(key => {
            const rutaOriginal = map[key];
            if (!rutaOriginal) return;
            const inputId = tipos[key];
            const input = document.getElementById(inputId);
            if (!input) return;

            const url = resolvePublicUrl(rutaOriginal);
            const img = document.createElement('img');
            img.src = url;
            img.alt = key;
            img.className = 'logo-preview';
            img.style.maxHeight = '60px';
            img.style.maxWidth = '180px';
            img.style.objectFit = 'contain';
            img.style.display = 'block';
            img.style.marginTop = '6px';
            img.title = rutaOriginal || '';

            img.onerror = function() {
                console.warn('No se pudo cargar la imagen de logo desde:', rutaOriginal, '=> intentada URL:', url);
                img.src = 'images/logo.png';
                img.style.opacity = '0.6';
            };

            input.parentNode.appendChild(img);
            input.dataset.existingRuta = url;

            // Manejador de cambio único
            input.onchange = function(ev) {
                const file = ev.target.files && ev.target.files[0];
                const existingPrev = input.parentNode.querySelector('.logo-preview');
                if (file) {
                    const reader = new FileReader();
                    reader.onload = function(e) {
                        if (existingPrev) existingPrev.src = e.target.result;
                        else {
                            const p = document.createElement('img');
                            p.className = 'logo-preview';
                            p.src = e.target.result;
                            p.style.maxHeight = '60px';
                            p.style.maxWidth = '180px';
                            p.style.objectFit = 'contain';
                            p.style.display = 'block';
                            p.style.marginTop = '6px';
                            input.parentNode.appendChild(p);
                        }
                    };
                    reader.readAsDataURL(file);
                } else if (input.dataset.existingRuta) {
                    const prevs = input.parentNode.querySelectorAll('.logo-preview');
                    prevs.forEach(p => p.remove());
                    const p = document.createElement('img');
                    p.className = 'logo-preview';
                    p.src = input.dataset.existingRuta;
                    p.style.maxHeight = '60px';
                    p.style.maxWidth = '180px';
                    p.style.objectFit = 'contain';
                    p.style.display = 'block';
                    p.style.marginTop = '6px';
                    input.parentNode.appendChild(p);
                }
            };
        });
    } catch (err) {
        console.error('renderLogosEnFormulario', err);
    }
}

function parseDocumentoCampos(sufijo) {
    const rifInput = document.getElementById(`rif_${sufijo}`);
    const tipoSelect = document.getElementById(`tipo_rif_${sufijo}`);
    const raw = rifInput ? rifInput.value.trim() : '';
    if (tipoSelect && raw) {
        // si el usuario escribió con o sin guion, extraemos la parte numérica preservando guiones
        const tipo = tipoSelect.value || '';
        let numero = '';
        if (raw.includes('-')) {
            // Si el usuario incluyó el prefijo de tipo (p.ej. 'J-1234'), lo removemos;
            // si no (p.ej. '22222222-2') mantenemos la cadena tal cual.
            if (/^[A-Z]-/i.test(raw)) {
                const parts = raw.split('-');
                parts.shift();
                numero = parts.join('-');
            } else {
                numero = raw;
            }
        } else {
            numero = raw.slice(0);
        }
        numero = numero.replace(/[^0-9-]/g, '').replace(/\s+/g, '');
        // Si el usuario ya escribió el tipo en el campo (p.ej. 'J-1234' o 'J1234'), respetarlo
        const startsWithTipo = raw.toUpperCase().startsWith(tipo + '-') || raw.toUpperCase().startsWith(tipo);
        return { documento: (startsWithTipo ? raw : (tipo ? tipo + '-' + numero : raw)), tipo_documento: tipo, numero_documento: numero };
    }

    // si no hay select, intentar parsear del campo combinado
    if (raw) {
        let tipo = '';
        let numero = '';
        if (raw.indexOf('-') !== -1) {
            const parts = raw.split('-');
            tipo = parts.shift().toUpperCase();
            numero = parts.join('-');
            numero = numero.replace(/[^0-9-]/g, '').replace(/\s+/g, '');
        } else {
            tipo = raw.charAt(0).toUpperCase();
            numero = raw.slice(1).replace(/[^0-9-]/g, '').replace(/\s+/g, '');
        }
        return { documento: raw, tipo_documento: tipo, numero_documento: numero };
    }

    return { documento: '', tipo_documento: '', numero_documento: '' };
}

function configurarBuscadoresConfiguracionConstancias() {
    Buscador.conectar({
        input: 'buscar_comercio',
        datalist: 'datalist_buscar_comercio',
        tipo: 'empresa',
        alSeleccionar: (registro, campo) => {
            campo.dataset.organizacionId = registro.id;
            // Cargar detalle completo y rellenar formulario (incluye firmantes y logos)
            cargarYRellenarOrganizacion(registro, 'comercio', 'telefono1_comercio');
        },
        alLimpiar: (campo) => delete campo.dataset.organizacionId
    });

    Buscador.conectar({
        input: 'buscar_consejo',
        datalist: 'datalist_buscar_consejo',
        tipo: 'consejo_comunal',
        alSeleccionar: (registro, campo) => {
            campo.dataset.organizacionId = registro.id;
            // Cargar detalle completo y rellenar formulario (incluye firmantes y logos)
            cargarYRellenarOrganizacion(registro, 'consejo', 'telefono_consejo');
        },
        alLimpiar: (campo) => delete campo.dataset.organizacionId
    });

    // Representante legal (buscador dinámico similar a firmantes)
    Buscador.conectar({
        input: 'representante_comercio',
        datalist: 'datalist_representante_comercio',
        tipo: 'persona',
        alSeleccionar: (persona, campo) => {
            campo.dataset.personaId = persona.persona_id;
            // rellenar nombre visible y guardar persona_id en hidden
            campo.value = persona.nombre || campo.value;
            const hid = document.getElementById('representante_persona_id_comercio');
            if (hid) hid.value = persona.persona_id;
            // rellenar cédula y teléfono del representante (sin cargo)
            setValueIfExists('cedula_representante_comercio', persona.documento || '');
            setValueIfExists('telefono_representante_comercio', persona.telefono || '');
        },
        alLimpiar: (campo) => {
            delete campo.dataset.personaId;
            const hid = document.getElementById('representante_persona_id_comercio');
            if (hid) hid.value = '';
            setValueIfExists('cedula_representante_comercio', '');
            setValueIfExists('telefono_representante_comercio', '');
        }
    });

    Buscador.conectar({
        input: 'representante_consejo',
        datalist: 'datalist_representante_consejo',
        tipo: 'persona',
        alSeleccionar: (persona, campo) => {
            campo.dataset.personaId = persona.persona_id;
            campo.value = persona.nombre || campo.value;
            const hid = document.getElementById('representante_persona_id_consejo');
            if (hid) hid.value = persona.persona_id;
            setValueIfExists('cedula_representante_consejo', persona.documento || '');
            setValueIfExists('telefono_representante_consejo', persona.telefono || '');
        },
        alLimpiar: (campo) => {
            delete campo.dataset.personaId;
            const hid = document.getElementById('representante_persona_id_consejo');
            if (hid) hid.value = '';
            setValueIfExists('cedula_representante_consejo', '');
            setValueIfExists('telefono_representante_consejo', '');
        }
    });
}

function configurarBuscadoresUnificados() {
    configurarBuscadoresOrganizaciones();
    configurarBuscadoresConfiguracionConstancias();

    // Proveedor de la factura de compra
    Buscador.conectar({
        input: 'rif_proveedor',
        tipo: 'cliente_proveedor',
        alSeleccionar: (proveedor, campo) => {
            guardarSeleccionProveedor(proveedor, campo);
            renderDatosProveedorFacturaCompra({ ...proveedor, rif: proveedor.documento });
        },
        alLimpiar: (campo) => {
            limpiarSeleccionProveedor(campo);
            renderDatosProveedorFacturaCompra(null);
        }
    });

    Buscador.conectar({
        input: 'proveedor_producto',
        datalist: 'datalist_proveedores',
        tipo: 'cliente_proveedor',
        alSeleccionar: guardarSeleccionProveedor,
        alLimpiar: limpiarSeleccionProveedor
    });
    Buscador.conectar({
        input: 'edit_proveedor_producto',
        datalist: 'datalist_edit_proveedores',
        tipo: 'cliente_proveedor',
        alSeleccionar: guardarSeleccionProveedor,
        alLimpiar: limpiarSeleccionProveedor
    });

    // Cargar proveedores para selects/datalists
    async function cargarProveedores() {
        try {
            const lista = await Api.get('/proveedores');
            const select = document.getElementById('proveedor_producto');
            const datalist = document.getElementById('datalist_proveedores');

            if (select) {
                // If it's still an input (we converted select to input), skip select population
                if (select.tagName.toLowerCase() === 'select') {
                    select.innerHTML = '<option value="">Seleccione un proveedor</option>' + (lista.map(p => `<option value="${p.rol_id}">${p.nombre}</option>`).join(''));
                }
            }

            if (datalist) {
                datalist.innerHTML = '';
                lista.forEach(p => {
                    const opt = document.createElement('option');
                    opt.value = (p.documento || '') + ' - ' + p.nombre;
                    datalist.appendChild(opt);
                });
            }
        } catch (error) {
            console.error('No se pudieron cargar proveedores:', error.message || error);
        }
    }

    // Exponer para uso en otras funciones
    window.cargarProveedores = cargarProveedores;

    // Cargar lista inicial de proveedores (solo si el usuario tiene permiso)
    try {
        if (typeof Api !== 'undefined' && Api.tienePermiso && Api.tienePermiso('proveedores.ver')) {
            cargarProveedores();
        } else {
            // No intentar cargar si no hay permiso; evita 403 en la consola
            console.debug('Omitiendo carga de proveedores: sin permiso proveedores.ver');
        }
    } catch (e) {
        // En caso de error con Api.tienePermiso, evitar romper la carga de la app
        console.warn('Error verificando permiso proveedores.ver:', e);
    }

    // Limpieza de datos de demo alojados en localStorage y memoria
    function limpiarDatosLocales() {
        try {
            // Elimina claves que puedan haber sido usadas por demos antiguas
            ['proveedoresFacturaCompra', 'clientesEjemplo', 'inventarioEjemplo'].forEach(k => localStorage.removeItem(k));
        } catch (e) {
            console.warn('No se pudo limpiar localStorage demo:', e);
        }

        // Limpiar arrays en memoria
        if (Array.isArray(window.proveedoresFacturaCompra)) window.proveedoresFacturaCompra.length = 0;
        if (Array.isArray(window.clientesEjemplo)) window.clientesEjemplo.length = 0;
        if (Array.isArray(window.inventarioEjemplo)) window.inventarioEjemplo.length = 0;
    }

    limpiarDatosLocales();

    // Cuando se selecciona proveedor en el pedido, mostrar datos en el panel del pedido
    // Reconectar con comportamiento de renderizado
    Buscador.conectar({
        input: 'buscar_proveedor_pedido',
        datalist: 'datalist_proveedores_pedido',
        tipo: 'cliente_proveedor',
        alSeleccionar: (prov, campo) => {
            guardarSeleccionProveedor(prov, campo);
            renderDatosProveedor({ ...prov, rif: prov.documento }, 'datos_proveedor_pedido');
        },
        alLimpiar: (campo) => {
            limpiarSeleccionProveedor(campo);
            renderDatosProveedor(null, 'datos_proveedor_pedido');
        }
    });

    // Clientes
    configurarBuscadorCliente('cedula_cliente_nota', 'nota');
    configurarBuscadorCliente('cedula_cliente_factura', 'factura');
    configurarBuscadorCliente('cedula_cliente_comunal', 'comunal');
    configurarBuscadorCliente('cedula_cliente_comercial', 'comercial');
    configurarBuscadorCliente('cedula_cliente_personal1', 'personal_emisor');
    configurarBuscadorCliente('cedula_cliente_personal2', 'personal_receptor');
    // El campo de búsqueda principal de clientes ahora controla la tabla (no usar datalist aquí)

    // Artículos
    Buscador.conectar({
        input: 'producto_pedido',
        datalist: 'datalist_productos_pedido',
        tipo: 'articulo',
        alSeleccionar: (articulo, campo) => {
            if (articulo.tipo !== 'producto') {
                campo.value = '';
                campo.dispatchEvent(new Event('input', { bubbles: true }));
                Swal.fire('Artículo no válido', 'Seleccione un producto, no un servicio.', 'warning');
                return;
            }
            campo.dataset.articuloId = articulo.id;
            campo.dataset.codigo = articulo.codigo;
            campo.value = articulo.nombre;
        },
        alLimpiar: (campo) => {
            delete campo.dataset.articuloId;
            delete campo.dataset.codigo;
        }
    });
    Buscador.conectar({
        input: 'fc_nombre_producto',
        datalist: 'datalist_fc_productos',
        tipo: 'articulo',
        alSeleccionar: (articulo, campo) => {
            if (articulo.tipo !== 'producto' || Number(articulo.maneja_stock) !== 1) {
                campo.value = '';
                campo.dispatchEvent(new Event('input', { bubbles: true }));
                Swal.fire('Artículo no válido', 'Seleccione un producto que maneje existencias.', 'warning');
                return;
            }
            campo.dataset.articuloId = articulo.id;
            campo.value = articulo.nombre;
            setValueIfExists('fc_codigo_producto', articulo.codigo);
            setValueIfExists('fc_departamento_producto', articulo.departamento);
            setValueIfExists('fc_precio_compra_producto', articulo.costo_promedio);
            setValueIfExists('fc_impuesto_compra_producto', articulo.tasa_iva_compra);
            setValueIfExists('fc_impuesto_venta_producto', articulo.tasa_iva_venta);
            setValueIfExists('fc_precio_detal_producto', articulo.precio_detal ?? '');
            setValueIfExists('fc_precio_mayor_producto', articulo.precio_mayor ?? '');
            setValueIfExists('fc_precio_mmayor_producto', articulo.precio_mayor_mayor ?? '');
            setValueIfExists('fc_codigo_barras_producto', articulo.codigo_barras ?? '');
            document.getElementById('fc_exento_compra_producto').checked = Number(articulo.exento) === 1;
            document.getElementById('fc_departamento_producto').disabled = true;
        },
        alLimpiar: (campo) => {
            delete campo.dataset.articuloId;
            ['fc_codigo_producto', 'fc_precio_compra_producto',
                'fc_impuesto_compra_producto', 'fc_impuesto_venta_producto', 'fc_precio_detal_producto',
                'fc_precio_mayor_producto', 'fc_precio_mmayor_producto', 'fc_codigo_barras_producto'].forEach(id => setValueIfExists(id, ''));
            document.getElementById('fc_exento_compra_producto').checked = false;
            document.getElementById('fc_departamento_producto').disabled = false;
        }
    });
    configurarBuscadorArticulo('producto_nota', 'datalist_productos_nota', {
        precio: 'precio_unitario_nota',
        iva: 'iva_nota'
    });
    configurarBuscadorArticulo('producto_factura', 'datalist_productos_factura', {
        precio: 'precio_unitario_factura',
        iva: 'iva_factura'
    });

    // Firmantes de constancias
    camposFirmantes.forEach(({ ambito, numero }) => configurarBuscadorFirmante(ambito, numero));
}

// Modifica cargarClientesEjemplo para aceptar una lista opcional:
function cargarClientesEjemplo(lista = clientesEjemplo) {
    const tbody = document.getElementById('tbody_clientes');
    if (!tbody) return;
    tbody.innerHTML = '';
    lista.forEach(item => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${item.codigo}</td>
            <td>${item.nombre}</td>
            <td>${item.telefono}</td>
            <td>${item.correo}</td>
            <td>
                <button class="btn btn-sm btn-info btn-action" title="Ver Detalle" data-bs-toggle="modal" data-bs-target="#detalleClienteModal" onclick="mostrarDetalleCliente('${item.codigo}')"><i class="fas fa-eye"></i></button>
                <button class="btn btn-sm btn-primary btn-action" title="Editar" onclick="editarCliente('${item.codigo}')"><i class="fas fa-edit"></i></button>
                <button class="btn btn-sm btn-danger btn-action btn-eliminar-cliente" title="Eliminar" data-codigo="${item.codigo}"><i class="fas fa-trash"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
    });
    // Asignar evento a los botones de eliminar
    tbody.querySelectorAll('.btn-eliminar-cliente').forEach(btn => {
        btn.addEventListener('click', function() {
            const codigo = this.getAttribute('data-codigo');
            confirmarEliminarCliente(codigo);
        });
    });
}

// Unified client search: use a single input to search by name or document via API.
// El tablero de tablas (Tablas.clientes) ahora gestiona la búsqueda dinámica del cliente.

// Supón que tienes un array global de clientes
window.clientesEjemplo = window.clientesEjemplo || [];

function limpiarSeleccionProveedor(campo) {
    delete campo.dataset.personaId;
    delete campo.dataset.clienteId;
    delete campo.dataset.proveedorId;
}

function guardarSeleccionProveedor(registro, campo) {
    limpiarSeleccionProveedor(campo);
    if (registro.persona_id) campo.dataset.personaId = registro.persona_id;
    if (registro.cliente_id) campo.dataset.clienteId = registro.cliente_id;
    if (registro.proveedor_id) campo.dataset.proveedorId = registro.proveedor_id;
}

let origenClienteProveedor = null;
document.getElementById('clientModal')?.addEventListener('show.bs.modal', (event) => {
    const campos = {
        btn_nuevo_proveedor_fc: 'rif_proveedor',
        btn_nuevo_proveedor_pedido: 'buscar_proveedor_pedido'
    };
    origenClienteProveedor = campos[event.relatedTarget?.id] || null;
});

// Evento para guardar cliente desde el modal — ahora persiste en backend vía API
const btnGuardarClienteModal = document.querySelector('#clientModal .btn.btn-primary');
if (btnGuardarClienteModal) btnGuardarClienteModal.addEventListener('click', async function() {
    const tipo = document.getElementById('tipo_id_cliente').value;
    const cedula = document.getElementById('numero_id_cliente').value.trim();
    const nombre = document.getElementById('nombre_cliente').value.trim();
    const direccion = document.getElementById('direccion_cliente').value.trim();
    const telefono = document.getElementById('telefono_cliente').value.trim();
    const correo = document.getElementById('correo_cliente').value.trim();
    const estado = document.getElementById('estado_cliente').value;
    const genero = document.querySelector('input[name="genero_cliente"]:checked')?.value || null;
    const notas = document.getElementById('notas_cliente').value.trim();

    if (!tipo || !cedula || !nombre) {
        Swal.fire('Faltan datos', 'Completa los campos obligatorios.', 'warning');
        return;
    }

    const payload = {
        tipo_documento: tipo,
        numero_documento: cedula,
        nombre,
        direccion: direccion || null,
        telefono: telefono || null,
        correo: correo || null,
        estado_civil: estado || null,
        genero,
        notas: notas || null
    };

    try {
        const creado = await Api.post('/clientes', payload);

        if (origenClienteProveedor) {
            const campo = document.getElementById(origenClienteProveedor);
            const proveedor = { ...creado, cliente_id: creado.id };
            campo.value = `${creado.documento} - ${creado.nombre}`;
            campo.dataset.seleccionado = '1';
            guardarSeleccionProveedor(proveedor, campo);
            if (origenClienteProveedor === 'rif_proveedor') {
                renderDatosProveedorFacturaCompra({ ...proveedor, rif: creado.documento });
            } else {
                renderDatosProveedor(proveedor, 'datos_proveedor_pedido');
            }
        }

        // Cierra el modal
        const modal = bootstrap.Modal.getInstance(document.getElementById('clientModal'));
        if (modal) modal.hide();

        // Limpia el formulario
        document.getElementById('cliente-form').reset();

        // Refrescar tabla de clientes si existe
        if (window.Tablas && typeof window.Tablas.clientes?.cargar === 'function') {
            Tablas.clientes.cargar(1);
        }

        Swal.fire({ icon: 'success', title: 'Cliente registrado', timer: 1200, showConfirmButton: false });
    } catch (err) {
        console.error('Error guardando cliente', err);
        // Mostrar errores de validación si vienen del servidor
        let mensaje = err.message || 'No se pudo guardar el cliente.';
        if (err && err.errores && typeof err.errores === 'object') {
            const detalles = Object.entries(err.errores).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('\n');
            mensaje += '\n' + detalles;
        }
        Swal.fire({ icon: 'error', title: 'Error', text: mensaje, customClass: { popup: 'swal-long-text' } });
    }
});

// Configurar el botón de alternar sidebar
document.addEventListener('DOMContentLoaded', function() {
    const sidebarToggle = document.getElementById('sidebarToggle');
    const sidebar = document.getElementById('sidebar');
    const sidebarOverlay = document.getElementById('sidebarOverlay');
    if (!sidebarToggle || !sidebar || !sidebarOverlay) return;

    // Toggle sidebar en móvil
    sidebarToggle.addEventListener('click', function() {
        if (window.innerWidth <= 767.98) {
            sidebar.classList.remove('d-none'); // <-- Quita d-none
            sidebar.classList.add('open');
            sidebarOverlay.classList.add('active');
            document.body.classList.add('sidebar-open');
        }
    });

    // Cerrar al hacer clic en overlay
    sidebarOverlay.addEventListener('click', function() {
        sidebar.classList.remove('open');
        sidebarOverlay.classList.remove('active');
        document.body.classList.remove('sidebar-open');
        if (window.innerWidth <= 767.98) {
            sidebar.classList.add('d-none'); // <-- Vuelve a poner d-none
        }
    });

    // Re-evaluar al cambiar tamaño de pantalla
    window.addEventListener('resize', function() {
        if (window.innerWidth > 767.98) {
            sidebar.classList.remove('open');
            sidebarOverlay.classList.remove('active');
            document.body.classList.remove('sidebar-open');
            sidebar.classList.remove('d-none');
        } else {
            sidebar.classList.add('d-none');
        }
    });
    // Guardar Consejo Comunal desde la pantalla de Configuración de Constancias
    const formConsejo = document.getElementById('form_consejo');
    if (formConsejo) {
        formConsejo.addEventListener('submit', async (e) => {
            e.preventDefault();
            const documento = document.getElementById('rif_consejo')?.value.trim() || '';
            const nombre = document.getElementById('nombre_consejo')?.value.trim() || '';
            const direccion = document.getElementById('direccion_consejo')?.value.trim() || '';
            const telefono = document.getElementById('telefono_consejo')?.value.trim() || '';
            const correo = document.getElementById('correo_consejo')?.value.trim() || '';

            // Si el buscador tiene dataset.organizacionId, actualizamos en lugar de crear
            const buscador = document.getElementById('buscar_consejo');
            const existenteId = buscador?.dataset.organizacionId ? Number(buscador.dataset.organizacionId) : null;

            if (!documento || !nombre) {
                Swal.fire('Faltan datos', 'Complete RIF y Nombre del consejo.', 'warning');
                return;
            }

            try {
                const docData = parseDocumentoCampos('consejo');
                const payload = {
                    documento: docData.documento || documento,
                    tipo_documento: docData.tipo_documento || undefined,
                    numero_documento: docData.numero_documento || undefined,
                    parroquia: document.getElementById('parroquia_consejo')?.value.trim() || undefined,
                    municipio: document.getElementById('municipio_consejo')?.value.trim() || undefined,
                    estado: document.getElementById('estado_consejo')?.value.trim() || undefined,
                    // Solo enviar el id de la persona representante; el backend resolverá los datos desde la tabla personas.
                    representante_persona_id: (function(){ const h = document.getElementById('representante_persona_id_consejo'); if(!h) return undefined; if(h.value === '') return null; return Number(h.value); })(),
                    nombre,
                    direccion,
                    telefono,
                    correo,
                    tipo: 'consejo_comunal'
                };

                let creado;
                if (existenteId) {
                    console.debug('Updating organizacion (consejo) payload', { existenteId, payload });
                    creado = await Api.put(`/organizaciones/${existenteId}`, payload);
                    console.debug('Update response (consejo)', creado);
                    Swal.fire({ icon: 'success', title: 'Consejo actualizado', timer: 1200, showConfirmButton: false });
                } else {
                    console.debug('Creating organizacion (consejo) payload', payload);
                    creado = await Api.post('/organizaciones', payload);
                    console.debug('Create response (consejo)', creado);
                    Swal.fire({ icon: 'success', title: 'Consejo guardado', timer: 1200, showConfirmButton: false });
                }

                // Rellenar formulario con los datos devueltos
                if (creado) {
                    const campoNombre = document.getElementById('buscar_consejo');
                    if (campoNombre) campoNombre.dataset.organizacionId = creado.id;
                    await postProcessOrganizacion(creado.id || creado, 'consejo');
                }
            } catch (err) {
                Swal.fire('Error', err.message || 'No se pudo guardar el consejo.', 'error');
            }
        });
    }

    // Guardar/actualizar Comercio desde la pantalla de Configuración de Constancias
    const formComercio = document.getElementById('form_comercio');
    if (formComercio) {
        formComercio.addEventListener('submit', async (e) => {
            e.preventDefault();
            const documento = document.getElementById('rif_comercio')?.value.trim() || '';
            const nombre = document.getElementById('nombre_comercio')?.value.trim() || '';
            const direccion = document.getElementById('direccion_comercio')?.value.trim() || '';
            const telefono = document.getElementById('telefono1_comercio')?.value.trim() || '';
            const correo = document.getElementById('correo_comercio')?.value.trim() || '';

            if (!documento || !nombre) {
                Swal.fire('Faltan datos', 'Complete RIF y Nombre del comercio.', 'warning');
                return;
            }

            const buscador = document.getElementById('buscar_comercio');
            const existenteId = buscador?.dataset.organizacionId ? Number(buscador.dataset.organizacionId) : null;

            try {
                const docData = parseDocumentoCampos('comercio');
                const payload = {
                    documento: docData.documento || documento,
                    tipo_documento: docData.tipo_documento || undefined,
                    numero_documento: docData.numero_documento || undefined,
                    parroquia: document.getElementById('parroquia_comercio')?.value.trim() || undefined,
                    municipio: document.getElementById('municipio_comercio')?.value.trim() || undefined,
                    estado: document.getElementById('estado_comercio')?.value.trim() || undefined,
                    // Enviar únicamente el id del representante; no se debe enviar nombre/telefono manualmente.
                    representante_persona_id: (function(){ const h = document.getElementById('representante_persona_id_comercio'); if(!h) return undefined; if(h.value === '') return null; return Number(h.value); })(),
                    nombre,
                    direccion,
                    telefono,
                    correo,
                    tipo: 'empresa'
                };
                let creado;
                if (existenteId) {
                    console.debug('Updating organizacion (comercio) payload', { existenteId, payload });
                    creado = await Api.put(`/organizaciones/${existenteId}`, payload);
                    console.debug('Update response (comercio)', creado);
                    Swal.fire({ icon: 'success', title: 'Comercio actualizado', timer: 1200, showConfirmButton: false });
                } else {
                    console.debug('Creating organizacion (comercio) payload', payload);
                    creado = await Api.post('/organizaciones', payload);
                    console.debug('Create response (comercio)', creado);
                    Swal.fire({ icon: 'success', title: 'Comercio guardado', timer: 1200, showConfirmButton: false });
                }

                if (creado) {
                    const campoNombre = document.getElementById('buscar_comercio');
                    if (campoNombre) campoNombre.dataset.organizacionId = creado.id;
                    await postProcessOrganizacion(creado.id || creado, 'comercio');
                }
            } catch (err) {
                Swal.fire('Error', err.message || 'No se pudo guardar el comercio.', 'error');
            }
        });
    }

});