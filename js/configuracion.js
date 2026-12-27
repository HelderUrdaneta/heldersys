const reportesEstado = { pagina: 1, filtros: {}, peticion: 0, datos: null };
const finanzasEstado = { pagina: 1, cuentas: [], filas: [], editando: null, peticion: 0, lista: false };
const camposNegocio = { rif: 'rif_negocio', nombre: 'nombre_negocio', direccion: 'direccion_negocio',
    representante: 'representante_negocio', telefono: 'telefono_negocio', correo: 'correo_negocio', observaciones: 'observaciones_negocio' };

function mostrarErrorConfiguracion(id, error) {
    const aviso = document.getElementById(id);
    aviso.textContent = error.message;
    aviso.hidden = false;
}

function ponerDatosNegocio(datos) {
    Object.entries(camposNegocio).forEach(([campo, id]) => setValueIfExists(id, datos[campo] || ''));
    mostrarImagenArticulo(document.getElementById('preview_logo_negocio'), datos.logo);
    document.getElementById('logo_negocio').value = '';
}

async function cargarDatosNegocio() {
    const boton = document.querySelector('#form_datos_negocio button[type="submit"]');
    boton.disabled = true;
    try {
        ponerDatosNegocio(await Api.get('/configuracion/negocio'));
        boton.disabled = false;
    } catch (error) { Swal.fire('No se pudieron cargar los datos del negocio', error.message, 'error'); }
}

function consultaConfiguracion(filtros, pagina = 1, exportar = false) {
    const parametros = new URLSearchParams({ pagina: String(pagina) });
    Object.entries(filtros).forEach(([k, v]) => { if (v) parametros.set(k, v); });
    if (exportar) parametros.set('exportar', '1');
    return parametros;
}

function formatoReporte(valor, columna) {
    if (valor === null || valor === undefined) return '—';
    if (columna.formato === 'moneda') return valorMonetario(valor);
    if (columna.formato === 'numero') return Number(valor).toLocaleString('es-VE', { maximumFractionDigits: 3 });
    return String(valor);
}

function tablaReporte(columnas, filas) {
    return `<thead><tr>${columnas.map(c => `<th>${escaparHtml(c.titulo)}</th>`).join('')}</tr></thead>
        <tbody>${filas.map(f => `<tr>${columnas.map(c => `<td>${escaparHtml(formatoReporte(f[c.clave], c))}</td>`).join('')}</tr>`).join('')
            || `<tr><td colspan="${columnas.length}">No hay registros en esta consulta.</td></tr>`}</tbody>`;
}

function filtrosReporte() {
    const tipo = document.getElementById('reporte_tipo').value;
    return { tipo, desde: tipo === 'inventario' ? '' : document.getElementById('filtro_fecha_desde').value,
        hasta: tipo === 'inventario' ? '' : document.getElementById('filtro_fecha_hasta').value,
        documento: tipo === 'documentos' ? document.getElementById('filtro_tipo_documento').value : '',
        buscar: tipo === 'financiero' ? '' : document.getElementById('reporte_buscar').value.trim() };
}

async function cargarReportes(pagina = 1) {
    const peticion = ++reportesEstado.peticion;
    reportesEstado.pagina = pagina;
    if (pagina === 1) reportesEstado.filtros = filtrosReporte();
    reportesEstado.datos = null;
    document.getElementById('reportes_error').hidden = true;
    document.getElementById('reportes_resumen').hidden = true;
    document.getElementById('tbody_reportes').innerHTML = '<tr><td>Cargando reporte...</td></tr>';
    ['exportar_reporte_csv', 'exportar_reporte_pdf'].forEach(id => { document.getElementById(id).disabled = true; });
    document.getElementById('paginacion_reportes').replaceChildren();
    ['reporte_total_dia', 'reporte_total_mes', 'reporte_total_anio'].forEach(id => setTextIfExists(id, '—'));
    try {
        const [datos, resumen] = await Promise.all([
            Api.get(`/reportes?${consultaConfiguracion(reportesEstado.filtros, pagina)}`), Api.get('/reportes/resumen')
        ]);
        if (peticion !== reportesEstado.peticion) return;
        if (!datos.filas.length && pagina > 1 && datos.paginacion.total) return cargarReportes(datos.paginacion.paginas);
        reportesEstado.datos = datos;
        document.getElementById('thead_reportes').innerHTML = `<tr>${datos.columnas.map(c => `<th>${escaparHtml(c.titulo)}</th>`).join('')}</tr>`;
        const tabla = document.createElement('table');
        tabla.innerHTML = tablaReporte(datos.columnas, datos.filas);
        document.getElementById('tbody_reportes').innerHTML = tabla.querySelector('tbody').innerHTML;
        if (datos.filas.some(f => (f.origen === 'venta' && Api.tienePermiso('ventas.ver'))
            || (f.origen === 'constancia' && Api.tienePermiso('constancias.ver')))) {
            document.getElementById('thead_reportes').querySelector('tr').insertAdjacentHTML('beforeend', '<th>Acciones</th>');
            Array.from(document.querySelectorAll('#tbody_reportes > tr')).forEach((tr, i) => {
                const f = datos.filas[i];
                const td = document.createElement('td');
                if ((f.origen === 'venta' && Api.tienePermiso('ventas.ver')) || (f.origen === 'constancia' && Api.tienePermiso('constancias.ver'))) {
                    td.innerHTML = `<button type="button" class="btn btn-sm btn-outline-info" data-detalle-reporte="${Number(f.id)}"
                        data-origen="${escaparHtml(f.origen)}">Detalle</button>`;
                }
                tr.append(td);
            });
        }
        const nota = document.getElementById('reportes_resumen');
        nota.textContent = Object.entries(datos.resumen).map(([k, v]) => `${k}: ${k.includes('USD') ? valorMonetario(v) : v}`).join(' · ');
        nota.hidden = false;
        setTextIfExists('reporte_total_dia', valorMonetario(resumen.dia));
        setTextIfExists('reporte_total_mes', valorMonetario(resumen.mes));
        setTextIfExists('reporte_total_anio', valorMonetario(resumen.anio));
        renderPaginacionVentas(datos.paginacion, 'paginacion_reportes', cargarReportes);
        ['exportar_reporte_csv', 'exportar_reporte_pdf'].forEach(id => { document.getElementById(id).disabled = false; });
    } catch (error) {
        if (peticion !== reportesEstado.peticion) return;
        document.getElementById('tbody_reportes').innerHTML = '';
        mostrarErrorConfiguracion('reportes_error', error);
    }
}

function rangoFinanzas(libro) {
    return { desde: document.getElementById(`filtro_${libro}_desde`).value,
        hasta: document.getElementById(`filtro_${libro}_hasta`).value };
}

function agregarLineaAsiento(linea = {}) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td><select class="form-select cuenta-asiento" required><option value="">Seleccione una cuenta</option>
        ${finanzasEstado.cuentas.map(c => `<option value="${Number(c.id)}">${escaparHtml(c.codigo + ' · ' + c.nombre)}</option>`).join('')}</select></td>
        <td><input class="form-control debe-asiento" type="number" min="0" max="999999999999.99" step="0.01" value="0" required></td>
        <td><input class="form-control haber-asiento" type="number" min="0" max="999999999999.99" step="0.01" value="0" required></td>
        <td><button type="button" class="btn btn-outline-danger quitar-linea-asiento" aria-label="Quitar línea">Quitar</button></td>`;
    tr.querySelector('.cuenta-asiento').value = linea.cuenta_id || '';
    tr.querySelector('.debe-asiento').value = linea.debe || 0;
    tr.querySelector('.haber-asiento').value = linea.haber || 0;
    document.getElementById('asiento_lineas').append(tr);
}

function limpiarAsiento() {
    document.getElementById('form_asiento').reset();
    finanzasEstado.editando = null;
    sessionStorage.removeItem('heldersys.asiento.pendiente');
    document.getElementById('asiento_lineas').replaceChildren();
    agregarLineaAsiento();
    agregarLineaAsiento();
    document.getElementById('asiento_fecha').value = fechaActualNota();
    document.getElementById('asiento_edicion').hidden = true;
    document.getElementById('cancelar_asiento').hidden = true;
    document.getElementById('guardar_asiento').textContent = 'Registrar asiento';
}

function editarAsientoPersistente(id) {
    if (sessionStorage.getItem('heldersys.asiento.pendiente')) {
        Swal.fire('Asiento sin confirmar', 'Reintente el registro pendiente antes de editar otro asiento.', 'warning'); return;
    }
    const a = finanzasEstado.filas.find(f => Number(f.id) === id);
    if (!a || a.origen !== 'manual') { Swal.fire('Asiento no disponible', 'Actualice el diario antes de editar.', 'warning'); return; }
    finanzasEstado.editando = { id, version: a.version };
    setValueIfExists('asiento_fecha', a.fecha);
    setValueIfExists('asiento_tipo', a.tipo);
    setValueIfExists('asiento_descripcion', a.descripcion);
    document.getElementById('asiento_lineas').replaceChildren();
    a.lineas.forEach(agregarLineaAsiento);
    document.getElementById('asiento_edicion').textContent = `Editando asiento #${id}. La corrección queda en bitácora.`;
    document.getElementById('asiento_edicion').hidden = false;
    document.getElementById('cancelar_asiento').hidden = false;
    document.getElementById('guardar_asiento').textContent = 'Guardar corrección';
    document.getElementById('form_asiento').scrollIntoView({ behavior: 'smooth' });
}

function pintarDiario(datos) {
    finanzasEstado.filas = datos.filas;
    const gestionar = Api.tienePermiso('finanzas.gestionar');
    document.getElementById('tbody_libro_diario').innerHTML = datos.filas.map(a => `<tr>
        <td>${Number(a.id)}</td><td>${escaparHtml(a.fecha)}</td><td>${escaparHtml(a.usuario)}</td>
        <td>${escaparHtml(a.tipo)}<small class="d-block">${escaparHtml(a.origen)}</small></td>
        <td><details><summary>${escaparHtml(a.descripcion)}</summary><table class="table table-sm">
            ${a.lineas.map(l => `<tr><td>${escaparHtml(l.codigo + ' · ' + l.nombre)}</td><td>${valorMonetario(l.debe)}</td><td>${valorMonetario(l.haber)}</td></tr>`).join('')}
            </table></details></td><td>${valorMonetario(a.debe)}</td><td>${valorMonetario(a.haber)}</td>
        <td>${gestionar && a.origen === 'manual' ? `<button type="button" class="btn btn-sm btn-outline-primary" data-editar-asiento="${Number(a.id)}">Editar</button>
            <button type="button" class="btn btn-sm btn-outline-danger" data-anular-asiento="${Number(a.id)}">Anular</button>` : 'Solo consulta'}</td>
        </tr>`).join('') || '<tr><td colspan="8">No hay asientos en este rango.</td></tr>';
    renderPaginacionVentas(datos.paginacion, 'paginacion_diario', pagina => cargarFinanzas(pagina));
}

function pintarMayor(filas) {
    document.getElementById('tbody_libro_mayor').innerHTML = filas.map(c => `<tr><td>${escaparHtml(c.codigo)}</td><td>${escaparHtml(c.nombre)}</td>
        ${['saldo_inicial', 'debe', 'haber', 'saldo'].map(k => `<td>${valorMonetario(c[k])}</td>`).join('')}</tr>`).join('')
        || '<tr><td colspan="6">No hay movimientos contables.</td></tr>';
}

async function cargarFinanzas(pagina = 1) {
    const peticion = ++finanzasEstado.peticion;
    finanzasEstado.lista = false;
    document.getElementById('finanzas_error').hidden = true;
    ['exportar_diario_pdf', 'exportar_mayor_pdf', 'guardar_asiento'].forEach(id => { document.getElementById(id).disabled = true; });
    finanzasEstado.filas = [];
    try {
        const [cuentas, diario, mayor] = await Promise.all([Api.get('/finanzas/cuentas'),
            Api.get(`/finanzas/diario?${consultaConfiguracion(rangoFinanzas('diario'), pagina)}`),
            Api.get(`/finanzas/mayor?${consultaConfiguracion(rangoFinanzas('mayor'))}`)]);
        if (peticion !== finanzasEstado.peticion) return false;
        if (!diario.filas.length && pagina > 1 && diario.paginacion.total) return cargarFinanzas(diario.paginacion.paginas);
        finanzasEstado.cuentas = cuentas;
        finanzasEstado.pagina = pagina;
        pintarDiario(diario);
        pintarMayor(mayor);
        if (!document.getElementById('asiento_lineas').children.length) {
            const pendiente = sessionStorage.getItem('heldersys.asiento.pendiente');
            if (pendiente) {
                const a = JSON.parse(pendiente);
                setValueIfExists('asiento_fecha', a.fecha);
                setValueIfExists('asiento_tipo', a.tipo);
                setValueIfExists('asiento_descripcion', a.descripcion);
                a.lineas.forEach(agregarLineaAsiento);
                document.getElementById('asiento_edicion').textContent = 'Hay un asiento sin confirmar. Reintente con los mismos datos.';
                document.getElementById('asiento_edicion').hidden = false;
            } else limpiarAsiento();
        }
        const gestionar = Api.tienePermiso('finanzas.gestionar');
        document.getElementById('form_asiento').hidden = !gestionar;
        document.getElementById('sincronizar_finanzas').hidden = !gestionar;
        document.getElementById('guardar_asiento').disabled = !gestionar;
        ['exportar_diario_pdf', 'exportar_mayor_pdf'].forEach(id => { document.getElementById(id).disabled = false; });
        finanzasEstado.lista = true;
        return true;
    } catch (error) {
        if (peticion !== finanzasEstado.peticion) return false;
        document.getElementById('tbody_libro_diario').innerHTML = '';
        document.getElementById('tbody_libro_mayor').innerHTML = '';
        mostrarErrorConfiguracion('finanzas_error', error);
        return false;
    }
}

function celdaCsvReporte(valor) {
    let texto = String(valor ?? '');
    if (/^[=+\-@\t\r]/.test(texto)) texto = "'" + texto;
    return `"${texto.replace(/"/g, '""')}"`;
}

async function exportarConfiguracion(tipo, csv = false) {
    const filtros = { ...(tipo === 'reportes' ? reportesEstado.filtros : rangoFinanzas(tipo)) };
    const tituloReporte = tipo === 'reportes' ? document.querySelector('#reporte_tipo option:checked').textContent : '';
    const ventana = csv ? null : window.open('', '_blank');
    if (!csv && !ventana) { Swal.fire('Permita ventanas emergentes', 'Se necesita una ventana para imprimir.', 'warning'); return; }
    try {
        let datos, titulo;
        if (tipo === 'reportes') {
            datos = await Api.get(`/reportes?${consultaConfiguracion(filtros, 1, true)}`);
            titulo = tituloReporte;
        } else if (tipo === 'diario') {
            const diario = await Api.get(`/finanzas/diario?${consultaConfiguracion(filtros, 1, true)}`);
            datos = { columnas: ['id', 'fecha', 'usuario', 'origen', 'descripcion', 'cuenta', 'debe', 'haber'].map(k =>
                ({ clave: k, titulo: k, formato: ['debe', 'haber'].includes(k) ? 'moneda' : 'texto' })),
                filas: diario.filas.flatMap(a => a.lineas.map(l => ({ ...a, cuenta: `${l.codigo} · ${l.nombre}`, debe: l.debe, haber: l.haber }))) };
            titulo = 'Libro Diario';
        } else {
            datos = { filas: await Api.get(`/finanzas/mayor?${consultaConfiguracion(filtros)}`),
                columnas: ['codigo', 'nombre', 'saldo_inicial', 'debe', 'haber', 'saldo'].map(k =>
                    ({ clave: k, titulo: k, formato: ['codigo', 'nombre'].includes(k) ? 'texto' : 'moneda' })) };
            titulo = 'Libro Mayor';
        }
        if (csv) {
            const contenido = [datos.columnas.map(c => celdaCsvReporte(c.titulo)).join(';'),
                ...datos.filas.map(f => datos.columnas.map(c => celdaCsvReporte(formatoReporte(f[c.clave], c))).join(';'))].join('\r\n');
            const url = URL.createObjectURL(new Blob(['\uFEFF' + contenido], { type: 'text/csv;charset=utf-8' }));
            const enlace = document.createElement('a');
            enlace.href = url; enlace.download = 'reporte-heldersys.csv'; enlace.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            return;
        }
        const negocio = (await Api.get('/catalogos')).negocio;
        ventana.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escaparHtml(titulo)}</title>
            <style>@page{size:letter landscape;margin:15mm}body{font:11pt Arial}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:5px}thead{display:table-header-group}tr{break-inside:avoid}</style>
            </head><body><h1>${escaparHtml(negocio?.nombre || 'HelderSys')}</h1><h2>${escaparHtml(titulo)}</h2>
            <p>USD · Desde: ${escaparHtml(filtros.desde || 'Inicio')} · Hasta: ${escaparHtml(filtros.hasta || 'Actualidad')}</p>
            ${tipo === 'reportes' ? `<p>Búsqueda: ${escaparHtml(filtros.buscar || 'Todas')} · Documento: ${escaparHtml(filtros.documento || 'Todos')}</p>` : ''}
            <p>${escaparHtml(Object.entries(datos.resumen || {}).map(([k, v]) => `${k}: ${k.includes('USD') ? valorMonetario(v) : v}`).join(' · '))}</p>
            <table>${tablaReporte(datos.columnas, datos.filas)}</table><footer>Realizado en Helder's</footer>
            <script>window.addEventListener('load',function(){window.print();});<\/script></body></html>`);
        ventana.document.close();
    } catch (error) { ventana?.close(); Swal.fire('No se pudo exportar', error.message, 'error'); }
}

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('form_datos_negocio').addEventListener('submit', async function(e) {
        e.preventDefault();
        const boton = this.querySelector('button[type="submit"]');
        if (boton.disabled) return;
        boton.disabled = true;
        try {
            const archivo = document.getElementById('logo_negocio').files[0];
            const errorImagen = validarImagenArticulo(archivo);
            if (errorImagen) throw new Error(errorImagen);
            const datos = Object.fromEntries(Object.entries(camposNegocio).map(([k, id]) => [k, document.getElementById(id).value.trim()]));
            datos.imagen_adjunta = Boolean(archivo);
            ponerDatosNegocio(await Api.post('/configuracion/negocio', empaquetarImagenes(datos, [['logo', archivo]])));
            Swal.fire('Datos guardados', 'Se actualizaron los datos del negocio.', 'success');
        } catch (error) { Swal.fire('No se pudieron guardar los datos', error.message, 'error'); }
        finally { boton.disabled = false; }
    });
    document.getElementById('form_filtros_reportes').addEventListener('submit', e => { e.preventDefault(); cargarReportes(1); });
    document.getElementById('tbody_reportes').addEventListener('click', async e => {
        const boton = e.target.closest('[data-detalle-reporte]');
        if (!boton) return;
        if (boton.dataset.origen === 'venta') { verDetalleDocumento(Number(boton.dataset.detalleReporte)); return; }
        try { mostrarDetalleConstancia(await Api.get(`/constancias/${Number(boton.dataset.detalleReporte)}`)); }
        catch (error) { Swal.fire('No se pudo consultar el documento', error.message, 'error'); }
    });
    document.getElementById('reporte_tipo').addEventListener('change', function() {
        ['filtro_fecha_desde', 'filtro_fecha_hasta'].forEach(id => { document.getElementById(id).disabled = this.value === 'inventario'; });
        document.getElementById('filtro_tipo_documento').disabled = this.value !== 'documentos';
        document.getElementById('reporte_buscar').disabled = this.value === 'financiero';
        cargarReportes(1);
    });
    document.getElementById('exportar_reporte_csv').addEventListener('click', () => exportarConfiguracion('reportes', true));
    document.getElementById('exportar_reporte_pdf').addEventListener('click', () => exportarConfiguracion('reportes'));
    document.getElementById('exportar_diario_pdf').addEventListener('click', () => exportarConfiguracion('diario'));
    document.getElementById('exportar_mayor_pdf').addEventListener('click', () => exportarConfiguracion('mayor'));
    document.getElementById('filtro_diario_form').addEventListener('submit', e => { e.preventDefault(); cargarFinanzas(1); });
    document.getElementById('filtro_mayor_form').addEventListener('submit', e => { e.preventDefault(); cargarFinanzas(finanzasEstado.pagina); });
    document.getElementById('agregar_linea_asiento').addEventListener('click', () => agregarLineaAsiento());
    document.getElementById('cancelar_asiento').addEventListener('click', limpiarAsiento);
    document.getElementById('asiento_lineas').addEventListener('click', e => {
        if (e.target.closest('.quitar-linea-asiento')) e.target.closest('tr').remove();
    });
    document.getElementById('form_asiento').addEventListener('submit', async function(e) {
        e.preventDefault();
        const boton = document.getElementById('guardar_asiento');
        if (boton.disabled) return;
        boton.disabled = true;
        try {
            const datos = { fecha: document.getElementById('asiento_fecha').value, tipo: document.getElementById('asiento_tipo').value,
                descripcion: document.getElementById('asiento_descripcion').value.trim(),
                lineas: Array.from(document.querySelectorAll('#asiento_lineas tr')).map(tr => ({
                    cuenta_id: Number(tr.querySelector('.cuenta-asiento').value), debe: tr.querySelector('.debe-asiento').value,
                    haber: tr.querySelector('.haber-asiento').value })) };
            if (finanzasEstado.editando) {
                await Api.put(`/finanzas/asientos/${finanzasEstado.editando.id}`, { ...datos, version: finanzasEstado.editando.version });
            } else {
                const pendiente = sessionStorage.getItem('heldersys.asiento.pendiente');
                const operacion = pendiente ? JSON.parse(pendiente) : { ...datos, solicitud_id: crypto.randomUUID() };
                const { solicitud_id, ...datosPrevios } = operacion;
                if (pendiente && JSON.stringify(datos) !== JSON.stringify(datosPrevios)) {
                    throw new Error('Hay un asiento sin confirmar. Reintente con los datos originales antes de registrar otro.');
                }
                sessionStorage.setItem('heldersys.asiento.pendiente', JSON.stringify(operacion));
                await Api.post('/finanzas/asientos', operacion);
            }
            limpiarAsiento();
            if (await cargarFinanzas(1)) Swal.fire('Asiento guardado', 'Registro balanceado y auditado.', 'success');
        } catch (error) {
            if ([400, 422].includes(error.estado)) sessionStorage.removeItem('heldersys.asiento.pendiente');
            Swal.fire('No se pudo guardar el asiento', error.message, 'error');
        }
        finally { boton.disabled = !finanzasEstado.lista || !Api.tienePermiso('finanzas.gestionar'); }
    });
    document.getElementById('tbody_libro_diario').addEventListener('click', async e => {
        const editar = e.target.closest('[data-editar-asiento]');
        if (editar) { editarAsientoPersistente(Number(editar.dataset.editarAsiento)); return; }
        const anular = e.target.closest('[data-anular-asiento]');
        if (!anular) return;
        const id = Number(anular.dataset.anularAsiento);
        const asiento = finanzasEstado.filas.find(a => Number(a.id) === id);
        if (!asiento) { Swal.fire('Asiento no disponible', 'Actualice el diario.', 'warning'); return; }
        const confirmar = await Swal.fire({ title: '¿Anular este asiento manual?', text: 'Se conserva el historial y se excluye de los saldos.',
            icon: 'warning', showCancelButton: true, confirmButtonText: 'Anular', cancelButtonText: 'Cancelar' });
        if (!confirmar.isConfirmed) return;
        try {
            await Api.post(`/finanzas/asientos/${id}/anular`, { version: asiento.version });
            if (finanzasEstado.editando?.id === id) limpiarAsiento();
            if (await cargarFinanzas(1)) Swal.fire('Asiento anulado', 'Se conservó la auditoría.', 'success');
        } catch (error) { Swal.fire('No se pudo anular', error.message, 'error'); }
    });
    document.getElementById('sincronizar_finanzas').addEventListener('click', async function() {
        const confirmar = await Swal.fire({ title: '¿Contabilizar documentos históricos?', text: 'No modifica documentos ni duplica asientos.',
            icon: 'question', showCancelButton: true, confirmButtonText: 'Sincronizar', cancelButtonText: 'Cancelar' });
        if (!confirmar.isConfirmed) return;
        this.disabled = true;
        try {
            const resultado = await Api.post('/finanzas/sincronizar');
            if (await cargarFinanzas(1)) Swal.fire('Sincronización completada', `Asientos nuevos: ${resultado.creados}`, 'success');
        } catch (error) { Swal.fire('No se pudo sincronizar', error.message, 'error'); }
        finally { this.disabled = false; }
    });
});
