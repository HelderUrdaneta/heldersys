/*
 * js/script.js
 *
 * Funciones globales para UI: gestión de formularios, subida de archivos y
 * post-procesos para organizaciones (firmantes, logos). Puntos a revisar
 * cuando ocurren errores: rutas API (BASE), funciones de compatibilidad
 * (apiGet/apiPut) y el manejo de respuestas JSON (espera clave 'datos').
 */

// La tabla de inventario la sirve Tablas.inventario (js/tablas.js) desde la API.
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
                fd.append('tipo', fi.name || 'logo');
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

// Guardar y cargar tasas desde localStorage
function cargarTasas() {
    tasaUsdBs = parseFloat(localStorage.getItem('tasaUsdBs')) || 40.00;
    tasaUsdCop = parseFloat(localStorage.getItem('tasaUsdCop')) || 4000;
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
function guardarTasas() {
    localStorage.setItem('tasaUsdBs', tasaUsdBs);
    localStorage.setItem('tasaUsdCop', tasaUsdCop);
}

// Actualizar tasas desde el panel
document.addEventListener('DOMContentLoaded', function() {
    cargarTasas();

    function aplicarActualizacionTasas(origen = 'inventario') {
        if (origen === 'config') {
            tasaUsdBs = parseFloat(document.getElementById('cfg_tasa_usd_bs')?.value) || 0;
            tasaUsdCop = parseFloat(document.getElementById('cfg_tasa_usd_cop')?.value) || 0;
        } else {
            tasaUsdBs = parseFloat(document.getElementById('tasa_usd_bs')?.value) || 0;
            tasaUsdCop = parseFloat(document.getElementById('tasa_usd_cop')?.value) || 0;
        }
        guardarTasas();
        cargarTasas();
        refrescarPreciosInventario();
        refrescarPreciosFormularios();
        Swal.fire({ icon: 'success', title: 'Tasas actualizadas', timer: 1200, showConfirmButton: false });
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
            <strong>${proveedor.nombre}</strong><br>
            RIF: ${proveedor.rif}<br>
            Teléfono: ${proveedor.telefono || '-'}<br>
            Dirección: ${proveedor.direccion || '-'}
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
            <strong>${proveedor.nombre}</strong><br>
            RIF: ${proveedor.rif || proveedor.documento || '-'}<br>
            Teléfono: ${proveedor.telefono || '-'}<br>
            Dirección: ${proveedor.direccion || '-'}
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
        const resultados = await Api.get(`/buscar?tipo=proveedor&q=${encodeURIComponent(termino)}`);
        renderDatosProveedorFacturaCompra(resultados[0] ? { ...resultados[0], rif: resultados[0].documento } : null);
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

// Array temporal para productos del pedido
let productosPedido = [];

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

// Agregar producto al pedido
document.getElementById('agregar_producto_pedido').addEventListener('click', function() {
    const nombre = document.getElementById('producto_pedido').value.trim();
    const cantidad = parseInt(document.getElementById('cantidad_pedido').value) || 1;
    const observaciones = document.getElementById('observaciones_pedido').value.trim();

    if (!nombre) {
        Swal.fire('Faltan datos', 'Debes ingresar el nombre del producto.', 'warning');
        return;
    }

    const productoExistente = inventarioEjemplo.find(p => p.nombre.toLowerCase() === nombre.toLowerCase());
    const idxEdit = this.getAttribute('data-edit-idx');

    if (idxEdit !== null && idxEdit !== '') {
        // Editar producto existente
        productosPedido[idxEdit] = {
            nombre: nombre,
            cantidad: cantidad,
            observaciones: observaciones,
            codigo: productoExistente ? productoExistente.codigo : null,
            esNuevo: !productoExistente
        };
        this.removeAttribute('data-edit-idx');
    } else {
        // Agregar nuevo producto
        productosPedido.push({
            nombre: nombre,
            cantidad: cantidad,
            observaciones: observaciones,
            codigo: productoExistente ? productoExistente.codigo : null,
            esNuevo: !productoExistente
        });
    }

    cargarTablaProductosPedido();
    document.getElementById('producto_pedido').value = '';
    document.getElementById('cantidad_pedido').value = 1;
    document.getElementById('observaciones_pedido').value = '';
});

// Cargar productos en la tabla del pedido
function cargarTablaProductosPedido() {
    const tbody = document.getElementById('tbody_productos_pedido');
    tbody.innerHTML = '';
    productosPedido.forEach((p, idx) => {
        tbody.innerHTML += `
            <tr>
                <td>${p.nombre}${p.esNuevo ? ' <span class="badge bg-warning text-dark">Nuevo</span>' : ''}</td>
                <td>${p.cantidad}</td>
                <td>${p.observaciones}</td>
                <td>
                    <button type="button" class="btn btn-sm btn-info" onclick="verDetalleProductoPedido(${idx})"><i class="fas fa-eye"></i></button>
                    <button type="button" class="btn btn-sm btn-warning" onclick="editarProductoPedido(${idx})"><i class="fas fa-edit"></i></button>
                    <button type="button" class="btn btn-sm btn-danger" onclick="eliminarProductoPedido(${idx})"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `;
    });
}

// Ver detalle producto (usa el modal de inventario)
window.verDetalleProductoPedido = function(idx) {
    const p = productosPedido[idx];
    if (p.esNuevo) {
        // Producto nuevo: solo muestra nombre y mensaje
        document.getElementById('detalle_nombre').textContent = p.nombre;
        document.getElementById('detalle_descripcion').textContent = 'Producto nuevo, aún no registrado en inventario.';
        document.getElementById('detalle_codigo').textContent = '-';
        document.getElementById('detalle_stock').textContent = '-';
        document.getElementById('detalle_proveedor').textContent = '-';
        document.getElementById('detalle_categoria').textContent = '-';
        document.getElementById('detalle_barras').textContent = '-';
        document.getElementById('detalle_observaciones').textContent = p.observaciones || '-';
        document.getElementById('detalle_img').src = '';
        // Precios en 0
        ['detalle_precio_detal_usd','detalle_precio_detal_bs','detalle_precio_detal_cop',
         'detalle_precio_mayor_usd','detalle_precio_mayor_bs','detalle_precio_mayor_cop',
         'detalle_precio_mmayor_usd','detalle_precio_mmayor_bs','detalle_precio_mmayor_cop'
        ].forEach(id => document.getElementById(id).textContent = '$0.00');
        // Mostrar el modal
        const modal = new bootstrap.Modal(document.getElementById('detalleProductoModal'));
        modal.show();
    } else if (p.codigo) {
        // Producto existente: llama a la función de inventario
        mostrarDetalleProducto(p.codigo);
    } else {
        // Si no hay código, muestra mensaje de error
        Swal.fire('Error', 'No se encontró información del producto.', 'warning');
    }
    // Mostrar el modal
    const modal = new bootstrap.Modal(document.getElementById('detalleProductoModal'));
    modal.show();
};

window.editarProductoPedido = function(idx) {
    const p = productosPedido[idx];
    // Rellenar los campos del formulario con los datos del producto seleccionado
    document.getElementById('producto_pedido').value = p.nombre;
    document.getElementById('cantidad_pedido').value = p.cantidad;
    document.getElementById('observaciones_pedido').value = p.observaciones || '';
    // Guardar el índice en un atributo temporal
    document.getElementById('agregar_producto_pedido').setAttribute('data-edit-idx', idx);
};


window.eliminarProductoPedido = function(idx) {
    const p = productosPedido[idx];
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
            productosPedido.splice(idx, 1);
            cargarTablaProductosPedido();
            Swal.fire({
                icon: 'success',
                title: 'Eliminado',
                text: `El producto "${p.nombre}" ha sido eliminado del pedido.`,
                timer: 1500,
                showConfirmButton: false
            });
        }
    });
};

// Array temporal para productos agregados a la factura de compra
let productosFacturaCompra = [];

// Autogenerar código de producto según departamento
function generarCodigoProducto(departamento) {
    // Busca el último código usado en la lista temporal
    let maxNum = 0;
    productosFacturaCompra.forEach(p => {
        if (p.codigo.startsWith(departamento)) {
            const num = parseInt(p.codigo.slice(1), 10);
            if (num > maxNum) maxNum = num;
        }
    });
    // Suma 1 al último número encontrado
    const nuevoNum = (maxNum + 1).toString().padStart(3, '0');
    return departamento + nuevoNum;
}

// Actualiza el campo de código automáticamente al cambiar el departamento
document.getElementById('fc_departamento_producto').addEventListener('change', function() {
    const codigo = generarCodigoProducto(this.value);
    document.getElementById('fc_codigo_producto').value = codigo;
});

// Al hacer click en "Agregar Producto"
document.getElementById('agregar_producto_factura_compra').addEventListener('click', function() {
    const departamento = document.getElementById('fc_departamento_producto').value;
    let codigo = document.getElementById('fc_codigo_producto').value;
    if (!codigo) {
        codigo = generarCodigoProducto(departamento);
        document.getElementById('fc_codigo_producto').value = codigo;
    }
    const nombre = document.getElementById('fc_nombre_producto').value;
    const cantidad = parseFloat(document.getElementById('fc_cantidad_producto').value);
    const precioCompra = parseFloat(document.getElementById('fc_precio_compra_producto').value);
    const impuestoCompra = document.getElementById('fc_exento_compra_producto').checked
        ? 'Exento'
        : parseFloat(document.getElementById('fc_impuesto_compra_producto').value) || 0;
    const precioDetal = parseFloat(document.getElementById('fc_precio_detal_producto').value);
    const precioMayor = parseFloat(document.getElementById('fc_precio_mayor_producto').value) || 0;
    const precioMmayor = parseFloat(document.getElementById('fc_precio_mmayor_producto').value) || 0;
    const codigoBarras = document.getElementById('fc_codigo_barras_producto').value.trim();
    const impuestoVenta = parseFloat(document.getElementById('fc_impuesto_venta_producto').value) || 0;

    if (!departamento || !nombre || !cantidad || !precioCompra || !precioDetal) {
        Swal.fire('Faltan datos', 'Completa todos los campos obligatorios.', 'warning');
        return;
    }

    // Si es exento, agrega (E) al nombre
    let nombreFinal = nombre;
    if (impuestoCompra === 'Exento' && !nombre.endsWith('(E)')) {
        nombreFinal += ' (E)';
    }

    productosFacturaCompra.push({
        codigo,
        nombre: nombreFinal,
        cantidad,
        precioCompra,
        impuestoCompra,
        precioDetal,
        precioMayor,
        precioMmayor,
        codigoBarras,
        impuestoVenta
    });


    cargarTablaProductosFacturaCompra();
    limpiarCamposProducto();
});

// Cargar productos en la tabla
function cargarTablaProductosFacturaCompra() {
    const tbody = document.getElementById('tbody_productos_factura_compra');
    tbody.innerHTML = '';
    productosFacturaCompra.forEach((p, idx) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${p.codigo}</td>
            <td>${p.nombre}</td>
            <td>${p.cantidad}</td>
            <td>$${p.precioCompra.toFixed(2)}</td>
            <td>${p.impuestoCompra === 'Exento' ? 'Exento' : p.impuestoCompra + '%'}</td>
            <td>$${p.precioDetal.toFixed(2)}</td>
            <td>$${p.precioMayor.toFixed(2)}</td>
            <td>$${p.precioMmayor.toFixed(2)}</td>
            <td>${p.codigoBarras || '-'}</td>
            <td>${p.impuestoVenta}%</td>
            <td>
                <button class="btn btn-sm btn-danger" onclick="eliminarProductoFacturaCompra(${idx})"><i class="fas fa-trash"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// Limpiar campos del formulario de producto
function limpiarCamposProducto() {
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
    // Regenerar código para el siguiente producto
    const departamento = document.getElementById('fc_departamento_producto').value;
    document.getElementById('fc_codigo_producto').value = generarCodigoProducto(departamento);
}

// Eliminar producto de la factura
function eliminarProductoFacturaCompra(idx) {
    productosFacturaCompra.splice(idx, 1);
    cargarTablaProductosFacturaCompra();
}

// Inicializar código al cargar la página
document.addEventListener('DOMContentLoaded', function() {
    const departamento = document.getElementById('fc_departamento_producto').value;
    document.getElementById('fc_codigo_producto').value = generarCodigoProducto(departamento);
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
    const nombre = document.getElementById('producto_nota').value.trim();
    const cantidad = parseInt(document.getElementById('cantidad_nota').value) || 1;
    const precioUnitario = parseFloat(document.getElementById('precio_unitario_nota').value) || 0;
    const iva = parseFloat(document.getElementById('iva_nota').value) || 0;

    if (!nombre || cantidad < 1 || precioUnitario <= 0) {
        Swal.fire('Faltan datos', 'Completa todos los campos obligatorios.', 'warning');
        return;
    }

    // Buscar si el producto existe en inventario
    const productoExistente = inventarioEjemplo.find(p => p.nombre.toLowerCase() === nombre.toLowerCase());

    productosNotaEntrega.push({
        nombre: nombre,
        cantidad: cantidad,
        precioUnitario: precioUnitario,
        iva: iva,
        codigo: productoExistente ? productoExistente.codigo : null,
        esNuevo: !productoExistente
    });

    cargarTablaProductosNotaEntrega();
    document.getElementById('producto_nota').value = '';
    document.getElementById('cantidad_nota').value = 1;
    document.getElementById('precio_unitario_nota').value = '';
    document.getElementById('iva_nota').value = 16;
});

// Cargar productos en la tabla de la nota
function cargarTablaProductosNotaEntrega() {
    const tbody = document.getElementById('tbody_productos_nota');
    tbody.innerHTML = '';
    productosNotaEntrega.forEach((p, idx) => {
        const subtotal = p.cantidad * p.precioUnitario;
        const ivaMonto = subtotal * (p.iva / 100);
        tbody.innerHTML += `
            <tr>
                <td>${p.nombre}${p.esNuevo ? ' <span class="badge bg-warning text-dark">Nuevo</span>' : ''}</td>
                <td>${p.cantidad}</td>
                <td>USD ${p.precioUnitario.toFixed(2)}</td>
                <td>${p.iva}%</td>
                <td>USD ${(subtotal + ivaMonto).toFixed(2)}</td>
                <td>
                    <button type="button" class="btn btn-sm btn-danger" onclick="eliminarProductoNotaEntrega(${idx})"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `;
    });
}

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
    const nombre = document.getElementById('producto_factura').value.trim();
    const cantidad = parseInt(document.getElementById('cantidad_factura').value) || 1;
    const precioUnitario = parseFloat(document.getElementById('precio_unitario_factura').value) || 0;
    const iva = parseFloat(document.getElementById('iva_factura').value) || 0;

    if (!nombre || cantidad < 1 || precioUnitario <= 0) {
        Swal.fire('Faltan datos', 'Completa todos los campos obligatorios.', 'warning');
        return;
    }

    // Buscar si el producto existe en inventario
    const productoExistente = inventarioEjemplo.find(p => p.nombre.toLowerCase() === nombre.toLowerCase());

    productosFacturaVenta.push({
        nombre: nombre,
        cantidad: cantidad,
        precioUnitario: precioUnitario,
        iva: iva,
        codigo: productoExistente ? productoExistente.codigo : null,
        esNuevo: !productoExistente
    });

    cargarTablaProductosFacturaVenta();
    document.getElementById('producto_factura').value = '';
    document.getElementById('cantidad_factura').value = 1;
    document.getElementById('precio_unitario_factura').value = '';
    document.getElementById('iva_factura').value = 16;
});

function cargarTablaProductosFacturaVenta() {
    const tbody = document.getElementById('tbody_productos_factura_venta');
    tbody.innerHTML = '';
    productosFacturaVenta.forEach((p, idx) => {
        const subtotal = p.cantidad * p.precioUnitario;
        const ivaMonto = subtotal * (p.iva / 100);
        tbody.innerHTML += `
            <tr>
                <td>${p.nombre}${p.esNuevo ? ' <span class="badge bg-warning text-dark">Nuevo</span>' : ''}</td>
                <td>${p.cantidad}</td>
                <td>USD ${p.precioUnitario.toFixed(2)}</td>
                <td>${p.iva}%</td>
                <td>USD ${(subtotal + ivaMonto).toFixed(2)}</td>
                <td>
                    <button type="button" class="btn btn-sm btn-danger" onclick="eliminarProductoFacturaVenta(${idx})"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `;
    });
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

    // Certificate dynamic fields
    const certificateFields = {
        residencia: `
            <div class="form-group mb-3">
                <label class="form-label required-field">Tiempo de Residencia</label>
                <div class="input-group">
                    <input type="number" class="form-control" min="1" value="1">
                    <select class="form-select">
                        <option value="años">Años</option>
                        <option value="meses">Meses</option>
                    </select>
                </div>
            </div>
            <div class="form-group mb-3">
                <label class="form-label required-field">Dirección de Residencia</label>
                <textarea class="form-control" rows="3"></textarea>
            </div>
        `,
        solteria: `
            <div class="form-group mb-3">
                <label class="form-label">Testigo 1</label>
                <input type="text" class="form-control" placeholder="Nombre del testigo">
            </div>
            <div class="form-group mb-3">
                <label class="form-label">Cédula del Testigo 1</label>
                <input type="text" class="form-control" placeholder="V-00000000">
            </div>
            <div class="form-group mb-3">
                <label class="form-label">Testigo 2</label>
                <input type="text" class="form-control" placeholder="Nombre del testigo">
            </div>
            <div class="form-group mb-3">
                <label class="form-label">Cédula del Testigo 2</label>
                <input type="text" class="form-control" placeholder="V-00000000">
            </div>
        `,
        concubinato: `
            <div class="form-group mb-3">
                <label class="form-label required-field">Nombre de la Pareja</label>
                <input type="text" class="form-control">
            </div>
            <div class="form-group mb-3">
                <label class="form-label required-field">Cédula de la Pareja</label>
                <input type="text" class="form-control" placeholder="V-00000000">
            </div>
            <div class="form-group mb-3">
                <label class="form-label required-field">Tiempo de Concubinato</label>
                <div class="input-group">
                    <input type="number" class="form-control" min="1" value="1">
                    <select class="form-select">
                        <option value="años">Años</option>
                        <option value="meses">Meses</option>
                    </select>
                </div>
            </div>
        `,
        aval: `
            <div class="form-group mb-3">
                <label class="form-label required-field">Propósito de la Carta Aval</label>
                <textarea class="form-control" rows="3"></textarea>
            </div>
            <div class="form-group mb-3">
                <label class="form-label">Institución Destino</label>
                <input type="text" class="form-control">
            </div>
            <div class="form-group mb-3">
                <label class="form-label">Observaciones Adicionales</label>
                <textarea class="form-control" rows="2"></textarea>
            </div>
        `,
        abierta: `
            <div class="form-group mb-3">
                <label class="form-label required-field">Contenido de la Constancia</label>
                <textarea class="form-control" rows="8" placeholder="Escriba el contenido completo de la constancia..."></textarea>
            </div>
        `
    };

let usuarioEditandoIdx = null;

// Eliminar usuario (con tooltip)
function eliminarUsuario(idx) {
    Swal.fire({
        title: '¿Seguro que desea eliminar este usuario?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar'
    }).then((result) => {
        if (result.isConfirmed) {
            usuarios.splice(idx, 1);
            renderUsuarios();
            Swal.fire({
                icon: 'success',
                title: 'Usuario eliminado',
                timer: 1200,
                showConfirmButton: false
            });
        }
    });
}

// Editar usuario (carga datos en el formulario)
// --- Imagen de perfil usuario ---
document.getElementById('imagen_usuario').addEventListener('change', function(e) {
    const file = e.target.files[0];
    const preview = document.getElementById('preview_imagen_usuario');
    if (file) {
        const reader = new FileReader();
        reader.onload = function(evt) {
            preview.src = evt.target.result;
            preview.dataset.base64 = evt.target.result;
        };
        reader.readAsDataURL(file);
    } else {
        preview.src = "https://ui-avatars.com/api/?name=Usuario";
        preview.dataset.base64 = "";
    }
});

// --- Editar usuario ---
function editarUsuario(idx) {
    const u = usuarios[idx];
    usuarioEditandoIdx = idx;
    document.getElementById('usuario_nombre').value = u.nombre_usuario;
    document.getElementById('usuario_completo').value = u.nombre_completo;
    document.getElementById('usuario_email').value = u.correo;
    document.getElementById('usuario_telefono').value = u.telefono || '';
    document.getElementById('usuario_rol').value = u.id_rol === 'auditor' ? 'consulta' : u.id_rol;
    document.getElementById('usuario_estado').value = u.estado || 'activo';
    document.getElementById('usuario_observaciones').value = u.observaciones || '';
    document.getElementById('usuario_contrasena').value = u.hash_contrasena || '';
    document.getElementById('btn_guardar_usuario').textContent = 'Actualizar Usuario';
    document.getElementById('btn_cancelar_edicion_usuario').classList.remove('d-none');
    // Imagen de perfil
    const preview = document.getElementById('preview_imagen_usuario');
    preview.src = u.imagen_perfil || "https://ui-avatars.com/api/?name=" + encodeURIComponent(u.nombre_completo || u.nombre_usuario);
    preview.dataset.base64 = u.imagen_perfil || "";
}

// --- Cancelar edición ---
document.getElementById('btn_cancelar_edicion_usuario').addEventListener('click', function() {
    usuarioEditandoIdx = null;
    document.getElementById('form_usuario').reset();
    document.getElementById('btn_guardar_usuario').textContent = 'Guardar Usuario';
    this.classList.add('d-none');
    // Reset preview
    const preview = document.getElementById('preview_imagen_usuario');
    preview.src = "https://ui-avatars.com/api/?name=Usuario";
    preview.dataset.base64 = "";
});

// --- Guardar o actualizar usuario ---
document.getElementById('form_usuario').addEventListener('submit', function(e) {
    e.preventDefault();
    const nombre_usuario = document.getElementById('usuario_nombre').value.trim();
    const nombre_completo = document.getElementById('usuario_completo').value.trim();
    const correo = document.getElementById('usuario_email').value.trim();
    const telefono = document.getElementById('usuario_telefono')?.value.trim() || '';
    let id_rol = document.getElementById('usuario_rol').value;
    if (id_rol === 'consulta') id_rol = 'auditor';
    const estado = document.getElementById('usuario_estado').value;
    const observaciones = document.getElementById('usuario_observaciones')?.value.trim() || '';
    const hash_contrasena = document.getElementById('usuario_contrasena').value.trim();
    const imagen_perfil = document.getElementById('preview_imagen_usuario').dataset.base64 || "";

    if (!nombre_usuario || !nombre_completo || !correo || !id_rol || !hash_contrasena) {
        Swal.fire('Faltan datos', 'Completa todos los campos obligatorios.', 'warning');
        return;
    }

    const nuevoUsuario = {
        nombre_usuario,
        hash_contrasena,
        id_rol,
        nombre_completo,
        correo,
        telefono,
        estado,
        observaciones,
        imagen_perfil
    };

    if (usuarioEditandoIdx !== null) {
        usuarios[usuarioEditandoIdx] = nuevoUsuario;
        usuarioEditandoIdx = null;
        document.getElementById('btn_guardar_usuario').textContent = 'Guardar Usuario';
        document.getElementById('btn_cancelar_edicion_usuario').classList.add('d-none');
        Swal.fire({
            icon: 'success',
            title: 'Usuario actualizado',
            timer: 1200,
            showConfirmButton: false
        });
    } else {
        usuarios.push(nuevoUsuario);
        Swal.fire({
            icon: 'success',
            title: 'Usuario guardado',
            timer: 1200,
            showConfirmButton: false
        });
    }
    renderUsuarios();
    this.reset();
    // Reset preview
    const preview = document.getElementById('preview_imagen_usuario');
    preview.src = "https://ui-avatars.com/api/?name=Usuario";
    preview.dataset.base64 = "";
    document.getElementById('btn_cancelar_edicion_usuario').classList.add('d-none');
});

// --- Renderizar tabla de usuarios (agrega imagen de perfil) ---
function renderUsuarios() {
    const tbody = document.querySelector('#usuarios-page tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    usuarios.forEach((u, idx) => {
        let rolMostrar = '';
        switch (u.id_rol) {
            case 'administrador': rolMostrar = 'Administrador'; break;
            case 'cajero': rolMostrar = 'Cajero'; break;
            case 'vendedor': rolMostrar = 'Vendedor'; break;
            case 'auditor': rolMostrar = 'Consulta/Auditor'; break;
            default: rolMostrar = u.id_rol;
        }
        const imgSrc = u.imagen_perfil || "https://ui-avatars.com/api/?name=" + encodeURIComponent(u.nombre_completo || u.nombre_usuario);
        tbody.innerHTML += `
            <tr>
                <td>
                    <img src="${imgSrc}" alt="perfil" style="width:32px;height:32px;border-radius:50%;object-fit:cover;margin-right:6px;">
                    ${u.nombre_usuario}
                </td>
                <td>${u.nombre_completo}</td>
                <td>${u.correo}</td>
                <td>${rolMostrar}</td>
                <td>${u.estado || ''}</td>
                <td>
                    <button class="btn btn-sm btn-outline-primary" title="Editar usuario" onclick="editarUsuario(${idx})" data-bs-toggle="tooltip" data-bs-placement="top">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn btn-sm btn-outline-danger" title="Eliminar usuario" onclick="eliminarUsuario(${idx})" data-bs-toggle="tooltip" data-bs-placement="top">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `;
    });
    // Inicializar tooltips Bootstrap
    const tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
    tooltipTriggerList.forEach(function (tooltipTriggerEl) {
        new bootstrap.Tooltip(tooltipTriggerEl);
    });
}

// Cambiar texto del botón al limpiar el formulario
document.getElementById('form_usuario').addEventListener('reset', function() {
    usuarioEditandoIdx = null;
    document.getElementById('btn_guardar_usuario').textContent = 'Guardar Usuario';
});

// Asegúrate de que el botón tenga el id btn_guardar_usuario en tu HTML:
// 
    // Render inicial
    renderUsuarios();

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

        // Certificate type selection
        const tipoConstanciaComunal = document.getElementById('tipo_constancia_comunal');
        if (tipoConstanciaComunal) tipoConstanciaComunal.addEventListener('change', updateCertificateFields);

        // Product form submission
        const formProducto = document.getElementById('form_producto') || document.getElementById('form-producto');
        if (formProducto) {
            formProducto.addEventListener('submit', handleProductSubmit);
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

    // Complete login after password change (if needed)
    function completeLogin() {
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
            'menu-configuracion': 'config.gestionar',
            'menu-cuentas_cobrar': 'cxc.ver'
        };

        Object.entries(menus).forEach(([id, permiso]) => {
            document.getElementById(id)?.classList.toggle('d-none', !Api.tienePermiso(permiso));
        });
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

    // Update certificate fields based on selected type
    function updateCertificateFields() {
        const tipo_constancia = document.getElementById('tipo_constancia_comunal')?.value;
        const datos_constancia = document.getElementById('datos_constancia_comunal');
        if (!datos_constancia) return;
        
        if (tipo_constancia && certificateFields[tipo_constancia]) {
            datos_constancia.innerHTML = certificateFields[tipo_constancia];
        } else {
            datos_constancia.innerHTML = '<p class="text-muted">Seleccione un tipo de constancia para ver los campos correspondientes.</p>';
        }
    }

    // Handle product form submission
    function handleProductSubmit(event) {
        event.preventDefault();
        
        showLoading();
        
        setTimeout(() => {
            hideLoading();
            Swal.fire({
                icon: 'success',
                title: 'Producto Guardado',
                text: 'El producto se ha registrado correctamente.',
                confirmButtonText: 'Aceptar'
            }).then(() => {
                // Navigate back to inventory
                const inventoryPage = document.getElementById('inventario-page');
                document.querySelectorAll('.page').forEach(page => {
                    page.classList.remove('active');
                });
                inventoryPage.classList.add('active');
            });
        }, 1000);           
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

// --- FUNCIÓN GLOBAL PARA EDITAR PRODUCTO DESDE INVENTARIO ---
function editarProducto(codigo) {
  // Buscar el producto/servicio por código
  const item = inventarioEjemplo.find(p => p.codigo === codigo);
  if (!item) return;
  // Mostrar el modal de edición
  const modal = new bootstrap.Modal(document.getElementById('editarProductoModal'));
  // Rellenar los campos del formulario del modal
  document.getElementById('edit_codigo_producto').value = item.codigo || '';
  document.getElementById('edit_nombre_producto').value = item.nombre || '';
  document.getElementById('edit_descripcion_producto').value = item.descripcion || '';
  document.getElementById('edit_stock_producto').value = item.stock !== 'N/A' ? item.stock : '';
  document.getElementById('edit_proveedor_producto').value = item.proveedor || '';
  document.getElementById('edit_categoria_producto').value = item.categoria || '';
  document.getElementById('edit_barras_producto').value = item.barras || '';
  document.getElementById('edit_precio_detal_producto').value = item.detal || '';
  document.getElementById('edit_precio_mayor_producto').value = item.mayor || '';
  document.getElementById('edit_precio_mmayor_producto').value = item.mayormayor || '';
  document.getElementById('edit_observaciones_producto').value = item.observaciones || '';
  // Imagen actual: mostrar preview y setear input oculto
  const imgPreview = document.getElementById('edit_img_preview');
  if (imgPreview) imgPreview.src = item.img || '';
  const imgInput = document.getElementById('edit_img_producto');
  if (imgInput) imgInput.value = '';
  // Guardar la url actual en un input oculto (para saber si no se cambia)
  const imgUrlInput = document.getElementById('edit_img_url_producto');
  if (imgUrlInput) imgUrlInput.value = item.img || '';
  // Mostrar el modal
  modal.show();
}

function mostrarDetalleProducto(codigo) {
  // Buscar producto/servicio por código
  const item = inventarioEjemplo.find(p => p.codigo === codigo);
  if (!item) return;
  document.getElementById('detalle_img').src = item.img || '';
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

// Ejemplo de documentos generados (simulación)
let documentosVentas = [
    {
        tipo: "factura",
        numero: "F-0001",
        cliente: "Juan Pérez",
        usuario: "admin",
        fecha: "2025-07-31",
        hora: "10:15",
        tipo_pago: "credito",   
        monto: 120.00,
        detalle: [
            { producto: "Bolígrafo Azul", cantidad: 2, precio: 0.5 },
            { producto: "Resma de Papel Carta", cantidad: 1, precio: 5.0 }
        ]
    },
    {
        tipo: "nota_entrega",
        numero: "N-0020",
        cliente: "Empresa XYZ",
        usuario: "vendedor1",
        fecha: "2025-07-30",
        hora: "16:40",
        tipo_pago: "contado",  
        monto: 350.00,
        detalle: [
            { producto: "Lápiz HB", cantidad: 10, precio: 0.35 },
            { producto: "Escaneo de Documentos", cantidad: 5, precio: 0.2 }
        ]
    },
    {
        tipo: "presupuesto",
        numero: "P-0012",
        cliente: "María González",
        usuario: "cajero1",
        fecha: "2025-07-29",
        hora: "09:05",
        monto: 80.00,
        detalle: [
            { producto: "Impresión B/N", cantidad: 100, precio: 0.1 }
        ]
    }
];

// Renderizar documentos en la tabla
function renderDocumentosVentas(filtroDesde = null, filtroHasta = null, tipo = "") {
    const tbody = document.getElementById('tbody_documentos_ventas');
    if (!tbody) return;
    tbody.innerHTML = '';
    let docs = documentosVentas;
    if (filtroDesde || filtroHasta || tipo) {
        docs = documentosVentas.filter(d => {
            const cumpleFecha = (!filtroDesde || d.fecha >= filtroDesde) && (!filtroHasta || d.fecha <= filtroHasta);
            const cumpleTipo = !tipo || d.tipo === tipo;
            return cumpleFecha && cumpleTipo;
        });
    }
    docs.forEach((d, idx) => {
        let tipoMostrar = '';
        switch (d.tipo) {
            case 'factura': tipoMostrar = 'Factura'; break;
            case 'nota_entrega': tipoMostrar = 'Nota de Entrega'; break;
            case 'presupuesto': tipoMostrar = 'Presupuesto'; break;
            default: tipoMostrar = d.tipo;
        }
        tbody.innerHTML += `
            <tr>
                <td>${tipoMostrar}</td>
                <td>${d.numero}</td>
                <td>${d.cliente}</td>
                <td>${d.usuario}</td>
                <td>${d.fecha}</td>
                <td>${d.hora}</td>
                <td>$${d.monto.toFixed(2)}</td>
                <td>
                    <button class="btn btn-sm btn-outline-info" onclick="verDetalleDocumento(${idx})" title="Ver Detalle"><i class="fas fa-eye"></i></button>
                </td>
            </tr>
        `;
    });
}

// Mostrar detalle del documento en modal
window.verDetalleDocumento = function(idx) {
    const d = documentosVentas[idx];
    if (!d) return;
    const btnReimprimir = document.getElementById('btn_reimprimir_documento');
    if (btnReimprimir) btnReimprimir.setAttribute('data-idx', String(idx));
    let tipoMostrar = '';
    switch (d.tipo) {
        case 'factura': tipoMostrar = 'Factura'; break;
        case 'nota_entrega': tipoMostrar = 'Nota de Entrega'; break;
        case 'presupuesto': tipoMostrar = 'Presupuesto'; break;
        default: tipoMostrar = d.tipo;
    }
    let detalleHtml = `
        <div class="mb-2"><strong>Tipo:</strong> ${tipoMostrar}</div>
        <div class="mb-2"><strong>Número:</strong> ${d.numero}</div>
        <div class="mb-2"><strong>Cliente:</strong> ${d.cliente}</div>
        <div class="mb-2"><strong>Usuario:</strong> ${d.usuario}</div>
        <div class="mb-2"><strong>Fecha:</strong> ${d.fecha} <strong>Hora:</strong> ${d.hora}</div>
        <div class="mb-2"><strong>Monto Total:</strong> $${d.monto.toFixed(2)}</div>
        <div class="mb-2"><strong>Detalle:</strong></div>
        <div class="table-responsive">
            <table class="table table-sm table-bordered">
                <thead>
                    <tr>
                        <th>Producto/Servicio</th>
                        <th>Cantidad</th>
                        <th>Precio Unitario</th>
                        <th>Subtotal</th>
                    </tr>
                </thead>
                <tbody>
                    ${d.detalle.map(item => `
                        <tr>
                            <td>${item.producto}</td>
                            <td>${item.cantidad}</td>
                            <td>$${item.precio.toFixed(2)}</td>
                            <td>$${(item.cantidad * item.precio).toFixed(2)}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
    document.getElementById('detalle_documento_body').innerHTML = detalleHtml;
    const modal = new bootstrap.Modal(document.getElementById('modalDetalleDocumento'));
    modal.show();
};

document.getElementById('btn_reimprimir_documento')?.addEventListener('click', function() {
    const idx = parseInt(this.getAttribute('data-idx') || '-1', 10);
    const d = documentosVentas[idx];
    if (!d) {
        Swal.fire('Sin documento', 'No hay documento seleccionado para reimprimir.', 'warning');
        return;
    }

    const detalleRows = (d.detalle || []).map(item => `
        <tr>
            <td>${item.producto}</td>
            <td>${item.cantidad}</td>
            <td>$${item.precio.toFixed(2)}</td>
            <td>$${(item.cantidad * item.precio).toFixed(2)}</td>
        </tr>
    `).join('');

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`
        <html>
        <head>
            <title>Reimpresión ${d.numero}</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 20px; }
                table { width: 100%; border-collapse: collapse; margin-top: 10px; }
                th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
                th { background: #f2f2f2; }
            </style>
        </head>
        <body>
            <h2>Reimpresión de Documento</h2>
            <p><strong>Tipo:</strong> ${d.tipo}</p>
            <p><strong>Número:</strong> ${d.numero}</p>
            <p><strong>Cliente:</strong> ${d.cliente}</p>
            <p><strong>Fecha:</strong> ${d.fecha} ${d.hora || ''}</p>
            <p><strong>Total:</strong> $${d.monto.toFixed(2)} USD</p>
            <table>
                <thead><tr><th>Producto/Servicio</th><th>Cantidad</th><th>Precio Unitario</th><th>Subtotal</th></tr></thead>
                <tbody>${detalleRows}</tbody>
            </table>
        </body>
        </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
});

// Filtros
document.getElementById('filtro_documentos_form').addEventListener('submit', function(e) {
    e.preventDefault();
    const desde = document.getElementById('filtro_doc_desde').value;
    const hasta = document.getElementById('filtro_doc_hasta').value;
    const tipo = document.getElementById('filtro_doc_tipo').value;
    renderDocumentosVentas(desde, hasta, tipo);
});

// Inicializar al cargar
document.addEventListener('DOMContentLoaded', function() {
    renderDocumentosVentas();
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

// --- Finanzas: Libro Diario y Mayor ---
let asientos = [];
let numeroAsiento = 1;

// Registrar asiento
document.getElementById('form_asiento').addEventListener('submit', function(e) {
    e.preventDefault();
    const fecha = document.getElementById('asiento_fecha').value;
    const tipo = document.getElementById('asiento_tipo').value;
    const descripcion = document.getElementById('asiento_descripcion').value.trim();
    const monto = parseFloat(document.getElementById('asiento_monto').value);
    if (!fecha || !tipo || !descripcion || isNaN(monto) || monto <= 0) {
        Swal.fire('Faltan datos', 'Completa todos los campos correctamente.', 'warning');
        return;
    }
    asientos.push({
        numero: numeroAsiento++,
        fecha,
        usuario: usuarioActual ? usuarioActual.nombre_usuario : 'admin',
        tipo,
        descripcion,
        monto
    });
    renderLibroDiario();
    renderLibroMayor();
    this.reset();
});

// Renderizar libro diario
function renderLibroDiario(filtroDesde = null, filtroHasta = null) {
    const tbody = document.getElementById('tbody_libro_diario');
    if (!tbody) return;
    tbody.innerHTML = '';
    let asientosFiltrados = asientos;
    if (filtroDesde || filtroHasta) {
        asientosFiltrados = asientos.filter(a => {
            return (!filtroDesde || a.fecha >= filtroDesde) && (!filtroHasta || a.fecha <= filtroHasta);
        });
    }
    asientosFiltrados.forEach(a => {
        tbody.innerHTML += `
            <tr>
                <td>${a.numero}</td>
                <td>${a.fecha}</td>
                <td>${a.usuario}</td>
                <td>${a.tipo}</td>
                <td>${a.descripcion}</td>
                <td>$${a.monto.toFixed(2)}</td>
                <td>
                    <button class="btn btn-sm btn-outline-primary me-1" onclick="editarAsiento(${a.numero})" title="Editar"><i class="fas fa-edit"></i></button>
                    <button class="btn btn-sm btn-outline-danger" onclick="eliminarAsiento(${a.numero})" title="Eliminar"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `;
    });
}

// Renderizar libro mayor (resumen)
function renderLibroMayor(filtroDesde = null, filtroHasta = null) {
    let asientosFiltrados = asientos;
    if (filtroDesde || filtroHasta) {
        asientosFiltrados = asientos.filter(a => {
            return (!filtroDesde || a.fecha >= filtroDesde) && (!filtroHasta || a.fecha <= filtroHasta);
        });
    }
    const debitos = asientosFiltrados.filter(a => a.tipo === 'DEBITO').reduce((sum, a) => sum + a.monto, 0);
    const creditos = asientosFiltrados.filter(a => a.tipo === 'CREDITO').reduce((sum, a) => sum + a.monto, 0);
    const saldo = debitos - creditos;
    document.getElementById('mayor_debitos').textContent = `$${debitos.toFixed(2)}`;
    document.getElementById('mayor_creditos').textContent = `$${creditos.toFixed(2)}`;
    document.getElementById('mayor_saldo').textContent = `$${saldo.toFixed(2)}`;
}

// Filtros libro diario
document.getElementById('filtro_diario_form').addEventListener('submit', function(e) {
    e.preventDefault();
    const desde = document.getElementById('filtro_diario_desde').value;
    const hasta = document.getElementById('filtro_diario_hasta').value;
    renderLibroDiario(desde, hasta);
});

// Filtros libro mayor
document.getElementById('filtro_mayor_form').addEventListener('submit', function(e) {
    e.preventDefault();
    const desde = document.getElementById('filtro_mayor_desde').value;
    const hasta = document.getElementById('filtro_mayor_hasta').value;
    renderLibroMayor(desde, hasta);
});

// Exportar a PDF (demo visual)
document.getElementById('exportar_diario_pdf').addEventListener('click', function() {
    Swal.fire('Exportar PDF', 'Funcionalidad de exportar a PDF en desarrollo.', 'info');
});
document.getElementById('exportar_mayor_pdf').addEventListener('click', function() {
    Swal.fire('Exportar PDF', 'Funcionalidad de exportar a PDF en desarrollo.', 'info');
});

// Inicializar tablas al cargar
document.addEventListener('DOMContentLoaded', function() {
    renderLibroDiario();
    renderLibroMayor();
});


window.eliminarAsiento = function(numero) {
    Swal.fire({
        title: '¿Eliminar asiento?',
        text: 'Esta acción no se puede deshacer.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar'
    }).then((result) => {
        if (result.isConfirmed) {
            asientos = asientos.filter(a => a.numero !== numero);
            renderLibroDiario();
            renderLibroMayor();
            Swal.fire({
                icon: 'success',
                title: 'Asiento eliminado',
                timer: 1200,
                showConfirmButton: false
            });
        }
    });
};

window.editarAsiento = function(numero) {
    const asiento = asientos.find(a => a.numero === numero);
    if (!asiento) return;
    document.getElementById('editar_numero_asiento').value = asiento.numero;
    document.getElementById('editar_asiento_fecha').value = asiento.fecha;
    document.getElementById('editar_asiento_tipo').value = asiento.tipo;
    document.getElementById('editar_asiento_descripcion').value = asiento.descripcion;
    document.getElementById('editar_asiento_monto').value = asiento.monto;
    const modal = new bootstrap.Modal(document.getElementById('modalEditarAsiento'));
    modal.show();
};

document.getElementById('form_editar_asiento').addEventListener('submit', function(e) {
    e.preventDefault();
    const numero = parseInt(document.getElementById('editar_numero_asiento').value);
    const fecha = document.getElementById('editar_asiento_fecha').value;
    const tipo = document.getElementById('editar_asiento_tipo').value;
    const descripcion = document.getElementById('editar_asiento_descripcion').value.trim();
    const monto = parseFloat(document.getElementById('editar_asiento_monto').value);
    const idx = asientos.findIndex(a => a.numero === numero);
    if (idx !== -1) {
        asientos[idx].fecha = fecha;
        asientos[idx].tipo = tipo;
        asientos[idx].descripcion = descripcion;
        asientos[idx].monto = monto;
        renderLibroDiario();
        renderLibroMayor();
        bootstrap.Modal.getInstance(document.getElementById('modalEditarAsiento')).hide();
        Swal.fire({
            icon: 'success',
            title: 'Asiento actualizado',
            timer: 1200,
            showConfirmButton: false
        });
    }
});

// --- Cuentas por Cobrar (Cobrar Factura) ---

// Simulación de facturas a crédito o pendientes


let cuentasCobrar = [
    {
        tipo: "factura",
        numero: "F-0002",
        cliente: "Carlos López",
        usuario: "admin",
        fecha: "2025-07-30",
        monto: 200.00,
        estatus: "pendiente",
        seguimiento: [
            { fecha: "2025-07-31", observaciones: "Llamada, prometió pagar el viernes", nuevo_plazo: "2025-08-02" }
        ]
    },
    {
        tipo: "nota_entrega",
        numero: "N-0021",
        cliente: "Empresa ABC",
        usuario: "vendedor1",
        fecha: "2025-07-29",
        monto: 150.00,
        estatus: "pagada",
        seguimiento: [
            { fecha: "2025-07-30", observaciones: "Pagada en efectivo", nuevo_plazo: "" }
        ]
    }
];

// Renderizar tabla de cuentas por cobrar
function renderCuentasCobrar(filtroDesde = null, filtroHasta = null, estatus = "") {
    const tbody = document.getElementById('tbody_cuentas_cobrar');
    if (!tbody) return;
    tbody.innerHTML = '';
    let docs = cuentasCobrar;
    if (filtroDesde || filtroHasta || estatus) {
        docs = cuentasCobrar.filter(d => {
            const cumpleFecha = (!filtroDesde || d.fecha >= filtroDesde) && (!filtroHasta || d.fecha <= filtroHasta);
            const cumpleEstatus = !estatus || d.estatus === estatus;
            return cumpleFecha && cumpleEstatus;
        });
    }
    docs.forEach((d, idx) => {
        let tipoMostrar = '';
        switch (d.tipo) {
            case 'factura': tipoMostrar = 'Factura'; break;
            case 'nota_entrega': tipoMostrar = 'Nota de Entrega'; break;
            default: tipoMostrar = d.tipo;
        }
        let badge = d.estatus === 'pagada'
            ? '<span class="badge bg-success">Pagada</span>'
            : '<span class="badge bg-warning text-dark">Pendiente</span>';
        let seguimientoBtn = `<button class="btn btn-sm btn-outline-info" onclick="abrirSeguimientoCobro(${idx})" title="Ver/Agregar Seguimiento"><i class="fas fa-phone"></i></button>`;
        let acciones = '';
        if (d.estatus === 'pendiente') {
            acciones = `
                <button class="btn btn-sm btn-outline-success" onclick="marcarFacturaPagada(${idx})" title="Marcar como Pagada"><i class="fas fa-check"></i></button>
            `;
        }
        tbody.innerHTML += `
            <tr>
                <td>${tipoMostrar}</td>
                <td>${d.numero}</td>
                <td>${d.cliente}</td>
                <td>${d.usuario}</td>
                <td>${d.fecha}</td>
                <td>$${d.monto.toFixed(2)}</td>
                <td>${badge}</td>
                <td>${seguimientoBtn}</td>
                <td>${acciones}</td>
            </tr>
        `;
    });
}

// Abrir modal de seguimiento
window.abrirSeguimientoCobro = function(idx) {
    const doc = cuentasCobrar[idx];
    if (!doc) return;
    document.getElementById('seguimiento_idx').value = idx;
    document.getElementById('seguimiento_fecha').value = new Date().toISOString().slice(0,10);
    document.getElementById('seguimiento_observaciones').value = '';
    document.getElementById('seguimiento_nuevo_plazo').value = '';
    // Mostrar historial de seguimiento (puedes mejorar el diseño)
    let historial = '';
    if (doc.seguimiento && doc.seguimiento.length > 0) {
        historial = '<div class="mb-2"><strong>Historial de Seguimiento:</strong><ul>';
        doc.seguimiento.forEach(s => {
            historial += `<li>${s.fecha}: ${s.observaciones}${s.nuevo_plazo ? ' (Nuevo plazo: ' + s.nuevo_plazo + ')' : ''}</li>`;
        });
        historial += '</ul></div>';
    }
    document.getElementById('modalSeguimientoCobro').querySelector('.modal-body').insertAdjacentHTML('afterbegin', historial);
    const modal = new bootstrap.Modal(document.getElementById('modalSeguimientoCobro'));
    modal.show();
};

// Guardar seguimiento
document.getElementById('form_seguimiento_cobro').addEventListener('submit', function(e) {
    e.preventDefault();
    const idx = parseInt(document.getElementById('seguimiento_idx').value);
    const fecha = document.getElementById('seguimiento_fecha').value;
    const observaciones = document.getElementById('seguimiento_observaciones').value.trim();
    const nuevo_plazo = document.getElementById('seguimiento_nuevo_plazo').value;
    if (!fecha || !observaciones) {
        Swal.fire('Faltan datos', 'Completa la fecha y observaciones.', 'warning');
        return;
    }
    cuentasCobrar[idx].seguimiento = cuentasCobrar[idx].seguimiento || [];
    cuentasCobrar[idx].seguimiento.push({ fecha, observaciones, nuevo_plazo });
    renderCuentasCobrar();
    bootstrap.Modal.getInstance(document.getElementById('modalSeguimientoCobro')).hide();
});

// Marcar factura como pagada
window.marcarFacturaPagada = function(idx) {
    cuentasCobrar[idx].estatus = 'pagada';
    renderCuentasCobrar();
    Swal.fire({
        icon: 'success',
        title: 'Factura marcada como pagada',
        timer: 1200,
        showConfirmButton: false
    });
};

// Filtros
document.getElementById('filtro_cobros_form').addEventListener('submit', function(e) {
    e.preventDefault();
    const desde = document.getElementById('filtro_cobro_desde').value;
    const hasta = document.getElementById('filtro_cobro_hasta').value;
    const estatus = document.getElementById('filtro_cobro_estatus').value;
    renderCuentasCobrar(desde, hasta, estatus);
});

// Inicializar al cargar
document.addEventListener('DOMContentLoaded', function() {
    renderCuentasCobrar();
});

document.getElementById('btn_cargar_factura_pendiente').addEventListener('click', function() {
    renderBuscarFacturaCobro();
    const modal = new bootstrap.Modal(document.getElementById('modalBuscarFacturaCobro'));
    modal.show();
});

function renderBuscarFacturaCobro(desde = null, hasta = null) {
    const tbody = document.getElementById('tbody_buscar_factura_cobro');
    if (!tbody) return;
    tbody.innerHTML = '';
    // Solo facturas y notas de entrega que NO estén ya en cuentasCobrar
    let docs = documentosVentas.filter(d =>
        (d.tipo === 'factura' || d.tipo === 'nota_entrega') &&
        (!cuentasCobrar.some(c => c.numero === d.numero && c.tipo === d.tipo))
    );
    if (desde || hasta) {
        docs = docs.filter(d => (!desde || d.fecha >= desde) && (!hasta || d.fecha <= hasta));
    }
    docs.forEach((d, idx) => {
        let tipoMostrar = d.tipo === 'factura' ? 'Factura' : 'Nota de Entrega';
        tbody.innerHTML += `
            <tr>
                <td>${tipoMostrar}</td>
                <td>${d.numero}</td>
                <td>${d.cliente}</td>
                <td>${d.usuario}</td>
                <td>${d.fecha}</td>
                <td>$${d.monto.toFixed(2)}</td>
                <td>
                    <button class="btn btn-sm btn-success" onclick="agregarFacturaACobranza('${d.tipo}','${d.numero}')">Cargar</button>
                </td>
            </tr>
        `;
    });
}

document.getElementById('form_buscar_factura_cobro').addEventListener('submit', function(e) {
    e.preventDefault();
    const desde = document.getElementById('buscar_cobro_desde').value;
    const hasta = document.getElementById('buscar_cobro_hasta').value;
    renderBuscarFacturaCobro(desde, hasta);
});

window.agregarFacturaACobranza = function(tipo, numero) {
    const doc = documentosVentas.find(d => d.tipo === tipo && d.numero === numero);
    if (!doc) return;
    cuentasCobrar.push({
        tipo: doc.tipo,
        numero: doc.numero,
        cliente: doc.cliente,
        usuario: doc.usuario,
        fecha: doc.fecha,
        monto: doc.monto,
        estatus: "pendiente",
        seguimiento: []
    });
    renderCuentasCobrar();
    bootstrap.Modal.getInstance(document.getElementById('modalBuscarFacturaCobro')).hide();
    Swal.fire({
        icon: 'success',
        title: 'Factura/Nota cargada a cobranza',
        timer: 1200,
        showConfirmButton: false
    });
};

// Autocompletado de organizaciones: acepta nombre o RIF y consulta la base de datos.
function mostrarDatosOrganizacion(registro, prefijo) {
    setTextIfExists(`nombre_${prefijo}`, registro?.nombre || 'Sin seleccionar');
    setTextIfExists(`rif_${prefijo}`, registro?.documento || '-');
    setTextIfExists(`direccion_${prefijo}`, registro?.direccion || '-');
    setTextIfExists(`firmantes_${prefijo}`, '-');
}

function configurarBuscadoresOrganizaciones() {
    Buscador.conectar({
        input: 'nombre_empresa_datalist',
        datalist: 'datalist_empresas_comerciales',
        tipo: 'empresa',
        alSeleccionar: (registro) => {
            document.getElementById('nombre_empresa_datalist').dataset.organizacionId = registro.id;
            mostrarDatosOrganizacion(registro, 'empresa_comercial');
        },
        alLimpiar: (campo) => {
            delete campo.dataset.organizacionId;
            mostrarDatosOrganizacion(null, 'empresa_comercial');
        }
    });

    Buscador.conectar({
        input: 'nombre_consejo_datalist',
        datalist: 'datalist_consejos_comunales',
        tipo: 'consejo_comunal',
        alSeleccionar: (registro) => {
            document.getElementById('nombre_consejo_datalist').dataset.organizacionId = registro.id;
            mostrarDatosOrganizacion(registro, 'consejo_comunal');
        },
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
}

/** Conecta un campo de cliente; el mismo campo acepta nombre, cédula o RIF. */
function configurarBuscadorCliente(inputId, sufijoDatos) {
    Buscador.conectar({
        input: inputId,
        tipo: 'cliente',
        alSeleccionar: (cliente, campo) => {
            campo.dataset.clienteId = cliente.rol_id;
            campo.dataset.personaId = cliente.persona_id;
            if (sufijoDatos) mostrarDatosCliente(cliente, sufijoDatos);
        },
        alLimpiar: (campo) => {
            delete campo.dataset.clienteId;
            delete campo.dataset.personaId;
            if (sufijoDatos) mostrarDatosCliente(null, sufijoDatos);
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
        const wantedKeys = ['logo1', 'logo2', 'fondo'];
        const map = { logo1: null, logo2: null, fondo: null };
        const unused = [];
        const seen = new Set();

        registro.logos.forEach(l => {
            if (!l || !l.ruta) return;
            if (seen.has(l.ruta)) return; // ignorar duplicados exactos
            seen.add(l.ruta);
            const tipo = (l.tipo === 'fondo') ? 'fondo' : (l.tipo === 'logo2' ? 'logo2' : (l.tipo === 'logo1' ? 'logo1' : null));
            if (tipo && map[tipo] === null) {
                map[tipo] = l.ruta;
            } else {
                unused.push(l.ruta);
            }
        });

        // Asignar logos sin tipo a keys vacías en orden
        wantedKeys.forEach(k => {
            if (map[k] === null && unused.length) {
                map[k] = unused.shift();
            }
        });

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
        tipo: 'proveedor',
        alSeleccionar: (proveedor, campo) => {
            campo.dataset.proveedorId = proveedor.rol_id;
            renderDatosProveedorFacturaCompra({ ...proveedor, rif: proveedor.documento });
        },
        alLimpiar: (campo) => delete campo.dataset.proveedorId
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

    // Conectar buscador para el pedido a proveedor (input + datalist)
    Buscador.conectar({
        input: 'buscar_proveedor_pedido',
        datalist: 'datalist_proveedores',
        tipo: 'proveedor',
        alSeleccionar: (prov, campo) => { campo.dataset.proveedorId = prov.rol_id; },
        alLimpiar: (campo) => delete campo.dataset.proveedorId
    });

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
        datalist: 'datalist_proveedores',
        tipo: 'proveedor',
        alSeleccionar: (prov, campo) => {
            campo.dataset.proveedorId = prov.rol_id;
            renderDatosProveedor({ ...prov, rif: prov.documento }, 'datos_proveedor_pedido');
        },
        alLimpiar: (campo) => {
            delete campo.dataset.proveedorId;
            renderDatosProveedor(null, 'datos_proveedor_pedido');
        }
    });

    // Clientes
    configurarBuscadorCliente('cedula_cliente_nota', null);
    configurarBuscadorCliente('cedula_cliente_factura', 'factura');
    configurarBuscadorCliente('cedula_cliente_comunal', 'comunal');
    configurarBuscadorCliente('cedula_cliente_comercial', 'comercial');
    configurarBuscadorCliente('cedula_cliente_personal1', null);
    configurarBuscadorCliente('cedula_cliente_personal2', null);
    // El campo de búsqueda principal de clientes ahora controla la tabla (no usar datalist aquí)

    // Artículos
    configurarBuscadorArticulo('producto_pedido', 'datalist_productos_pedido');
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
        notas: notas || null
    };

    try {
        const creado = await Api.post('/clientes', payload);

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
                    const campoNombre = document.getElementById('nombre_consejo_datalist') || document.getElementById('buscar_consejo');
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
                    const campoNombre = document.getElementById('nombre_empresa_datalist') || document.getElementById('buscar_comercio');
                    if (campoNombre) campoNombre.dataset.organizacionId = creado.id;
                    await postProcessOrganizacion(creado.id || creado, 'comercio');
                }
            } catch (err) {
                Swal.fire('Error', err.message || 'No se pudo guardar el comercio.', 'error');
            }
        });
    }

});