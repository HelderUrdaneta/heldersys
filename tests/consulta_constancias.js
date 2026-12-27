const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'js', 'script.js'), 'utf8');
function fragmento(inicio, fin) {
    const desde = script.indexOf(inicio);
    const hasta = script.indexOf(fin, desde);
    assert.ok(desde >= 0 && hasta > desde, `No se encontró ${inicio}`);
    return script.slice(desde, hasta);
}
const funciones = [
    fragmento('function escaparHtml', 'function cargarInventarioEjemplo'),
    fragmento('function setValueIfExists', 'function validarImagenArticulo'),
    fragmento('function obtenerLogosOrganizacion', '/** Normaliza una ruta pública'),
    fragmento('function setTextIfExists', 'function actualizarEtiquetasTasas'),
    fragmento('    const localidadComunal', 'let usuarioEditandoId'),
    fragmento('    const certificateTypeCodes', '    async function handleServiceSubmit'),
    fragmento('function renderPaginacionVentas', 'window.verDetalleDocumento'),
    fragmento('function mostrarDatosOrganizacion', '/** Conecta un campo de cliente'),
    fragmento('function configurarBuscadorCliente', '/** Un solo campo por firmante')
].join('\n');
const contexto = vm.createContext({ window: {}, document: { baseURI: 'http://localhost/heldersys/' }, URL, console });
vm.runInContext(funciones, contexto);
const imprimir = vm.runInContext('documentoCartaGuardada', contexto);
const datos = {
    persona: { id: 101, nombre: 'Persona de Prueba', documento: 'V-10000000', genero: 'femenino', estadoCivil: 'soltero', direccion: 'Sector Uno' },
    emisor: null, campos: { nacionalidad: 'venezolana', mayor_edad: 'si', localidad: 'Casigua El Cubo', tiempo: '13', unidad: 'años', direccion: 'Sector Uno, casa 1' },
    organizacion: { id: 201, nombre: 'Consejo Comunal de Prueba', documento: 'J-30000000', direccion: 'Casigua El Cubo',
        parroquia: 'Jesús María Semprum', municipio: 'Jesús María Semprum', estado: 'Zulia',
        firmantes: [{ nombre: 'Vocero de Prueba', documento: 'V-20000000', cargo: 'Vocero', telefono: '0000-0000000' }], logos: [] }
};
const carta = {
    id: 42, numero_referencia: 'CC-PRUEBA-42', categoria: 'comunal', tipo_codigo: 'residencia',
    tipo_nombre: 'Constancia de Residencia', fecha_emision: '2026-10-01 09:30:00',
    estado: 'emitida', version: 1, usuario_nombre: 'Usuario de Prueba', datos_formulario: datos,
    contenido: vm.runInContext('construirContenidoConstancia', contexto)('comunal', 'residencia', datos, '2026-10-01')
};
assert.match(imprimir(carta), /Referencia: CC-PRUEBA-42/);
assert.match(imprimir(carta), /<strong>octubre<\/strong> de <strong>2026<\/strong>/);
assert.match(imprimir(carta), /Vocero de Prueba/);
assert.doesNotMatch(imprimir(carta), /SIN VALIDEZ/);
assert.match(imprimir({ ...carta, contenido: 'Texto original conservado, distinto de la plantilla actual.' }),
    /<p>Texto original conservado, distinto de la plantilla actual\.<\/p>/);
assert.match(imprimir({ ...carta, datos_formulario: { ...datos, campos: null }, contenido: '<b>Texto antiguo</b>' }),
    /&lt;b&gt;Texto antiguo&lt;\/b&gt;/);
console.log('Reimpresión con referencia, fecha, snapshots y texto original: correcta.');

async function probarFormulario(cartaInicial) {
    const verificar = (condicion, mensaje) => { if (!condicion) throw new Error(mensaje); };
    let carta = structuredClone(cartaInicial);
    const llamadas = [];
    const impresiones = [];
    const avisos = [];
    Api.tienePermiso = () => true;
    Api.get = async ruta => {
        llamadas.push(['GET', ruta]);
        if (ruta.startsWith('/buscar?')) return [];
        if (ruta === '/constancias/42') return structuredClone(carta);
        if (ruta.startsWith('/constancias?')) return {
            datos: [{ ...carta, cliente_nombre: carta.datos_formulario.persona.nombre,
                cliente_documento: carta.datos_formulario.persona.documento, organizacion_nombre: carta.datos_formulario.organizacion?.nombre }],
            paginacion: { pagina: 1, paginas: 1, total: 1, por_pagina: 20 }
        };
        throw new Error(`Petición inesperada: ${ruta}`);
    };
    Api.put = async (ruta, cuerpo) => {
        llamadas.push(['PUT', ruta, structuredClone(cuerpo)]);
        carta = { ...carta, contenido: cuerpo.contenido, datos_formulario: cuerpo.datos_formulario, version: carta.version + 1 };
        return structuredClone(carta);
    };
    Api.post = async () => { throw new Error('Editar no debe generar otra carta.'); };
    window.open = () => ({ document: { open() {}, write(html) { impresiones.push(html); }, close() {} }, close() {} });
    Swal.fire = async (...args) => { avisos.push(args); return { isConfirmed: true }; };
    configurarConsultaConstancias();
    configurarBuscadoresOrganizaciones();
    [['cedula_cliente_comunal', 'comunal'], ['cedula_cliente_comercial', 'comercial'],
        ['cedula_cliente_personal1', 'personal_emisor'], ['cedula_cliente_personal2', 'personal_receptor']]
        .forEach(([id, sufijo]) => configurarBuscadorCliente(id, sufijo));
    await cargarConstancias(1);
    verificar(document.getElementById('tbody_constancias').innerText.includes('CC-PRUEBA-42'), 'No se mostró la carta.');
    cargarCartaEnFormulario(carta);
    verificar(document.getElementById('tipo_constancia_comunal').disabled, 'El tipo debe conservarse.');
    verificar(document.getElementById('comunal_tiempo').value === '13', 'No se restauró el tiempo.');
    verificar(document.getElementById('comunal_mayor_edad').checked, 'No se restauró la confirmación.');
    verificar(document.getElementById('comunal_direccion_residencia').value === 'Sector Uno, casa 1', 'No se restauró la dirección.');
    verificar(document.getElementById('generar_constancia_comunal').textContent === 'Guardar cambios', 'No se activó la edición.');
    const cliente = document.getElementById('cedula_cliente_comunal');
    cliente.value = 'Otro cliente';
    cliente.dispatchEvent(new Event('input', { bubbles: true }));
    verificar(!cliente.dataset.personaId, 'Cambiar el texto conservó una persona equivocada.');
    cargarCartaEnFormulario(carta);
    const consejo = document.getElementById('nombre_consejo_datalist');
    consejo.value = 'Otro consejo';
    consejo.dispatchEvent(new Event('input', { bubbles: true }));
    verificar(!consejo.dataset.organizacionId, 'Cambiar el texto conservó un emisor equivocado.');
    cargarCartaEnFormulario(carta);
    document.getElementById('comunal_tiempo').value = '14';
    await procesarConstancia('comunal', true);
    const put = llamadas.find(c => c[0] === 'PUT');
    verificar(put && put[1] === '/constancias/42' && put[2].version === 1, 'No se actualizó la carta original.');
    verificar(put[2].datos_formulario.campos.tiempo === '14', 'No se guardaron los campos.');
    verificar(put[2].contenido.includes('1 días del mes de octubre de 2026'), 'Se cambió la fecha original.');
    verificar(impresiones.at(-1).includes('CC-PRUEBA-42'), 'Se cambió la referencia.');
    const escrituras = llamadas.filter(c => c[0] === 'PUT').length;
    await reimprimirConstancia(42);
    verificar(llamadas.filter(c => c[0] === 'PUT').length === escrituras, 'Reimprimir escribió datos.');
    const antigua = { ...carta, datos_formulario: { ...carta.datos_formulario, campos: null }, contenido: 'Texto de la carta antigua que conserva el contenido final.' };
    cargarCartaEnFormulario(antigua);
    verificar(document.getElementById('contenido_constancia_guardada_comunal').value === antigua.contenido, 'No se restauró el texto antiguo.');
    verificar(document.getElementById('cedula_cliente_comunal').disabled, 'Se debe conservar la persona de la carta antigua.');
    document.getElementById('contenido_constancia_guardada_comunal').value = 'Texto corregido de la carta antigua que conserva su referencia.';
    await procesarConstancia('comunal', true);
    verificar(llamadas.some(c => c[0] === 'PUT' && c[2].datos_formulario.campos === null), 'No se guardó la carta antigua.');
    verificar(impresiones.at(-1).includes('Texto corregido de la carta antigua'), 'No se imprimió el texto editado.');
    limpiarEdicionCarta('comunal');
    verificar(!document.getElementById('tipo_constancia_comunal').disabled && !document.getElementById('tipo_constancia_comunal').value, 'No se salió de edición.');
    verificar(document.getElementById('generar_constancia_comunal').textContent === 'Generar Constancia', 'No se restauró la nueva emisión.');
    const emisor = { id: 102, nombre: 'Recomendante de Prueba', documento: 'V-20000000', direccion: 'Sector Dos' };
    for (const [categoria, tipo, codigo, campos, organizacion] of [
        ['comercial', 'trabajo', 'constancia_trabajo', { cargo: 'Asistente', fecha_ingreso: '2020-01-01', salario: '' },
            { ...cartaInicial.datos_formulario.organizacion, nombre: 'Empresa de Prueba' }],
        ['personal', 'personal', 'constancia_personal', { relacion: 'Amistad', antiguedad: 'Cinco años', cualidades: '', destinatario: '' }, null]
    ]) {
        const datos = { ...cartaInicial.datos_formulario, campos, organizacion, emisor: categoria === 'personal' ? emisor : null };
        carta = { ...cartaInicial, categoria, tipo_codigo: codigo, datos_formulario: datos,
            contenido: construirContenidoConstancia(categoria, tipo, datos, '2026-10-01') };
        cargarCartaEnFormulario(carta);
        verificar(document.getElementById(`tipo_constancia_${categoria}`).value === tipo, `No se recuperó ${categoria}.`);
        verificar(document.getElementById(categoria === 'personal' ? 'personal_relacion' : 'comercial_cargo').value === (categoria === 'personal' ? 'Amistad' : 'Asistente'),
            `No se recuperaron los campos de ${categoria}.`);
        const anteriores = llamadas.filter(c => c[0] === 'PUT').length;
        await procesarConstancia(categoria, true);
        verificar(llamadas.filter(c => c[0] === 'PUT').length === anteriores + 1, `No se guardó ${categoria}.`);
        if (categoria === 'personal') {
            const ultimo = llamadas.filter(c => c[0] === 'PUT').at(-1)[2];
            verificar(ultimo.solicitante_id === 102 && ultimo.referente_id === 101 && ultimo.organizacion_id === null, 'Se confundieron emisor y receptor.');
        }
        limpiarEdicionCarta(categoria);
    }
    const form = document.getElementById('form_consulta_constancias');
    form.elements.texto.value = 'CC-PRUEBA';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await Promise.resolve(); await Promise.resolve();
    verificar(llamadas.some(c => c[0] === 'GET' && c[1].includes('texto=CC-PRUEBA')), 'No se enviaron los filtros.');
    Api.tienePermiso = permiso => permiso === 'constancias.ver';
    await cargarConstancias(1);
    verificar(!document.querySelector('#tbody_constancias [data-accion="editar"]'), 'Se mostró editar sin permiso.');
    return { estado: 'correcto', restauracion: true, edicion: true, fechaOriginal: true, referenciaOriginal: true,
        reimpresionSoloLectura: true, legado: true, nuevaCarta: true, comercial: true, personal: true, filtros: true, permisos: true, avisos: avisos.length };
}

async function generarHtml(destino) {
    const respuesta = await fetch('http://localhost/heldersys/');
    assert.ok(respuesta.ok, 'No se pudo cargar el formulario real.');
    const html = (await respuesta.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<link\b[^>]*href="https?:[^>]*>/gi, '');
    const pruebas = `const Api = {}; const Swal = {};
        const bootstrap = { Modal: { getInstance: () => null, getOrCreateInstance: () => ({ show() {}, hide() {} }) } };
        ${fs.readFileSync(path.join(__dirname, '..', 'js', 'buscador.js'), 'utf8')}
        ${funciones}
        document.querySelectorAll('.sidebar-menu [data-page]').forEach(link => link.addEventListener('click', () => {
            document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
            document.getElementById(link.dataset.page + '-page').style.display = '';
        }));
        (${probarFormulario.toString()})(${JSON.stringify(carta)}).then(resultado => {
            document.getElementById('resultado-prueba').textContent = JSON.stringify(resultado);
        }).catch(error => {
            document.getElementById('resultado-prueba').textContent = JSON.stringify({ estado: 'error', mensaje: error.message, stack: error.stack });
        });`;
    fs.writeFileSync(destino, html.replace('<head>', '<head><base href="http://localhost/heldersys/">')
        .replace('</body>', `<pre id="resultado-prueba"></pre><script>${pruebas.replace(/<\/script/gi, '<\\/script')}</script></body>`));
}
if (process.argv[2] === '--html') generarHtml(process.argv[3]).catch(error => { console.error(error); process.exitCode = 1; });
