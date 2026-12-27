const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'js', 'script.js'), 'utf8');
const contexto = vm.createContext({
    window: {},
    document: { baseURI: 'http://localhost/heldersys/' },
    URL, console,
    escaparHtml: valor => String(valor ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c])
});
const camposInicio = script.indexOf('    const localidadComunal');
const camposFin = script.indexOf('let usuarioEditandoId', camposInicio);
const funcionesInicio = script.indexOf('    const certificateTypeCodes');
const funcionesFin = script.indexOf('    async function procesarConstancia', funcionesInicio);
assert.ok(camposInicio >= 0 && camposFin > camposInicio && funcionesInicio >= 0 && funcionesFin > funcionesInicio);
const logosInicio = script.indexOf('function obtenerLogosOrganizacion');
const logosFin = script.indexOf('function resolvePublicUrl', logosInicio);
vm.runInContext(script.slice(logosInicio, logosFin) + script.slice(camposInicio, camposFin) + script.slice(funcionesInicio, funcionesFin), contexto);
const api = vm.runInContext('({ certificateFields, construirContenidoConstancia, construirDocumentoImprimible, obtenerLogosOrganizacion, htmlLogoConstancia, resaltarDatosConstancia })', contexto);
const cierreDireccion = 'Casigua El Cubo, Parroquia y Municipio Jesús María Semprum del Estado Zulia';

const datos = {
    persona: { nombre: 'Persona de Prueba', documento: 'V-10000000', genero: 'femenino', estadoCivil: 'soltero' },
    campos: {
        nacionalidad: 'venezolana', mayor_edad: 'si', localidad: 'Localidad de Prueba',
        tiempo: '13', unidad: 'años', direccion: 'Sector de Prueba, calle Primera, casa 1, Municipio de Prueba, Estado de Prueba',
        pareja: 'Pareja de Prueba', documento_pareja: 'V-20000000', nacionalidad_pareja: 'venezolano',
        pareja_mayor_edad: 'si', genero_pareja: 'masculino', area: '345.952', perimetro: '80.305',
        norte: 'Bienhechurías al norte', sur: 'Bienhechurías al sur', este: 'Calle Primera', oeste: 'Terreno municipal'
    },
    organizacion: {
        nombre: 'Consejo Comunal de Prueba', documento: 'C-10000000-0',
        direccion: 'Localidad de Prueba', parroquia: 'Parroquia de Prueba',
        municipio: 'Municipio de Prueba', estado: 'Estado de Prueba',
        firmantes: [1, 2, 3].map(n => ({ nombre: `Vocero de Prueba ${n}`, documento: `V-3000000${n}`, cargo: 'Vocero', telefono: '0000-0000000' })),
        logos: [{ tipo: 'logo1', ruta: '/heldersys/logo1.png' }, { tipo: 'logo2', ruta: '/heldersys/logo2.png' }, { tipo: 'fondo', ruta: '/heldersys/fondo.png' }]
    }
};
const modelos = {};
for (const tipo of ['residencia', 'solteria', 'concubinato', 'aval']) {
    const contenido = api.construirContenidoConstancia('comunal', tipo, datos, '2026-12-26');
    assert.match(contenido, /Quienes suscriben, voceros del Consejo Comunal/);
    assert.match(contenido, /HACEMOS CONSTAR/);
    assert.match(contenido, /26 días del mes de diciembre de 2026/);
    assert.ok(contenido.includes(`${datos.campos.direccion}, ${cierreDireccion}`));
    assert.match(contenido, /parte interesada, en Casigua El Cubo,/);
    assert.doesNotMatch(contenido, /parte interesada, en Localidad de Prueba,/);
    assert.match(contenido, /Por el Consejo Comunal de Prueba:/);
    assert.match(api.certificateFields.comunal[tipo], /data-constancia-field="nacionalidad"/);
    assert.match(api.certificateFields.comunal[tipo], /value="Casigua El Cubo" readonly/);
    const html = api.construirDocumentoImprimible({
        categoria: 'comunal', tipo, contenido, fecha: '2026-12-26', referencia: 'PRUEBA-1',
        organizacion: datos.organizacion, datos, borrador: false
    });
    assert.match(html, /logo1\.png/);
    assert.match(html, /logo2\.png/);
    assert.match(html, /class="marca-agua" src="http:\/\/localhost\/heldersys\/fondo\.png"/);
    assert.match(html, /\.marca-agua \{ position: fixed; top: 50%; left: 50%; transform: translate\(-50%, -50%\)/);
    assert.match(html, /No se pudieron cargar los logos de la carta/);
    assert.equal((html.match(/class="firma"/g) || []).length, 3);
    assert.equal((html.match(/TELF\.:/g) || []).length, 3);
    assert.match(html, /<strong>Persona de Prueba<\/strong>/);
    assert.match(html, /<strong>V-10000000<\/strong>/);
    assert.match(html, /<strong>venezolana<\/strong>/);
    assert.match(html, /<strong>13 años<\/strong>/);
    assert.ok(html.includes(`<strong>${datos.campos.direccion}, ${cierreDireccion}</strong>`));
    assert.match(html, /<strong>Casigua El Cubo<\/strong>, a los <strong>26<\/strong> días del mes de <strong>diciembre<\/strong> de <strong>2026<\/strong>/);
    assert.match(html, /C.I. <strong>V-30000001<\/strong>/);
    assert.match(html, /<div class="cierre">\s*<div class="firmas">/);
    const textoImpreso = html.match(/<main>([\s\S]*?)<\/main>/)[1]
        .replace(/<h2>(.*?)<\/h2>|<p>(.*?)<\/p>|<ul class="linderos">([\s\S]*?)<\/ul>/g, (_, h, p, ul) =>
            (h ?? p ?? ul.replace(/<li>(.*?)<\/li>/g, '$1\n').trimEnd()) + '\n\n')
        .replace(/<\/?strong>/g, '').trim();
    assert.equal(textoImpreso, contenido);
    modelos[tipo] = html;
}
const direccionCompleta = api.construirContenidoConstancia('comunal', 'residencia', {
    ...datos, campos: { ...datos.campos, localidad: '', direccion: `Sector Uno, ${cierreDireccion}.` }
}, '2026-12-26');
assert.equal(direccionCompleta.split(cierreDireccion).length - 1, 1);
const logosHeredados = [
    { tipo: 'logo', ruta: 'uploads/primero.png' },
    { tipo: 'logo', ruta: 'uploads/primero.png' },
    { tipo: 'logo', ruta: 'uploads/segundo.png' },
    { tipo: 'logo', ruta: 'uploads/fondo.png' }
];
assert.equal(JSON.stringify(api.obtenerLogosOrganizacion(logosHeredados)),
    JSON.stringify({ logo1: 'uploads/primero.png', logo2: 'uploads/segundo.png', fondo: 'uploads/fondo.png' }));
assert.equal(api.obtenerLogosOrganizacion([
    { tipo: 'logo1', ruta: 'antiguo.png' }, { tipo: 'logo1', ruta: 'nuevo.png' },
    { tipo: 'logo_fondo', ruta: 'fondo.png' }
]).logo1, 'nuevo.png');
assert.equal(api.obtenerLogosOrganizacion([{ tipo: 'logo_fondo', ruta: 'fondo.png' }]).fondo, 'fondo.png');
assert.match(api.htmlLogoConstancia('uploads\\primero.png', datos.organizacion),
    /src="http:\/\/localhost\/heldersys\/uploads\/primero.png"/);
const heredado = api.construirDocumentoImprimible({
    categoria: 'comunal', tipo: 'residencia',
    contenido: api.construirContenidoConstancia('comunal', 'residencia', datos, '2026-12-26'),
    fecha: '2026-12-26', organizacion: { ...datos.organizacion, logos: logosHeredados }, borrador: true
});
assert.match(heredado, /class="logo" src="http:\/\/localhost\/heldersys\/uploads\/primero.png"/);
assert.match(heredado, /class="logo" src="http:\/\/localhost\/heldersys\/uploads\/segundo.png"/);
assert.match(heredado, /class="marca-agua" src="http:\/\/localhost\/heldersys\/uploads\/fondo.png"/);
const scriptImpresion = modelos.residencia.match(/<script>([\s\S]*?)<\/script>/)[1];
for (const cargaCorrecta of [true, false]) {
    const eventos = [];
    let alCargar;
    vm.runInNewContext(scriptImpresion, {
        document: { images: [{ naturalWidth: cargaCorrecta ? 100 : 0, src: 'http://localhost/heldersys/logo.png' }] },
        console: { error: () => eventos.push('error') },
        window: {
            addEventListener: (evento, funcion) => { assert.equal(evento, 'load'); alCargar = funcion; },
            alert: () => eventos.push('aviso'),
            setTimeout: funcion => funcion(),
            print: () => eventos.push('imprimir')
        }
    });
    alCargar();
    assert.deepEqual(eventos, cargaCorrecta ? ['imprimir'] : ['error', 'aviso']);
}
assert.match(api.construirContenidoConstancia('comunal', 'solteria', datos, '2026-12-26'), /es SOLTERA/);
assert.match(api.construirContenidoConstancia('comunal', 'concubinato', datos, '2026-12-26'), /con el ciudadano Pareja de Prueba, venezolano/);
assert.match(modelos.aval, /<strong>345,952 m²<\/strong> y un perímetro de <strong>80,305 m<\/strong>/);
assert.match(modelos.aval, /NORTE: <strong>Bienhechurías al norte<\/strong>/);
assert.match(modelos.concubinato, /<strong>Pareja de Prueba<\/strong>, <strong>venezolano<\/strong>/);
assert.match(modelos.concubinato, /<strong>V-20000000<\/strong>/);
assert.match(modelos.solteria, /<strong>es SOLTERA<\/strong>/);
assert.match(modelos.aval, /<li>NORTE:/);
assert.doesNotMatch(api.certificateFields.comunal.solteria, /testigo/);
assert.match(api.certificateFields.comunal.solteria, /data-constancia-field="direccion"/);

const masculino = { ...datos, persona: { ...datos.persona, genero: 'masculino' } };
assert.match(api.construirContenidoConstancia('comunal', 'solteria', masculino, '2026-12-26'), /el ciudadano antes identificado es SOLTERO/);
const neutro = { ...datos, persona: { ...datos.persona, genero: '' } };
assert.match(api.construirContenidoConstancia('comunal', 'solteria', neutro, '2026-12-26'), /la persona antes identificada mantiene estado civil de SOLTERÍA/);
for (const [tipo, cambio] of [
    ['residencia', { mayor_edad: '' }], ['residencia', { nacionalidad: '' }], ['residencia', { direccion: '   ' }],
    ['concubinato', { pareja_mayor_edad: '' }], ['aval', { norte: '' }], ['aval', { area: '0' }]
]) {
    assert.throws(() => api.construirContenidoConstancia('comunal', tipo, { ...datos, campos: { ...datos.campos, ...cambio } }, '2026-12-26'));
}
assert.throws(() => api.construirContenidoConstancia('comunal', 'solteria', {
    ...datos, persona: { ...datos.persona, estadoCivil: 'casado' }
}, '2026-12-26'), /estado civil/);
const sinUbicacion = { ...datos, organizacion: { ...datos.organizacion, parroquia: '' } };
assert.throws(() => api.construirContenidoConstancia('comunal', 'residencia', sinUbicacion, '2026-12-26'), /parroquia/);
const datosPeligrosos = {
    ...datos, persona: { ...datos.persona, nombre: '<img src=x onerror=alert(1)>' }
};
const peligroso = api.construirContenidoConstancia('comunal', 'residencia', datosPeligrosos, '2026-12-26');
const escapado = api.construirDocumentoImprimible({
    categoria: 'comunal', tipo: 'residencia', contenido: peligroso, fecha: '2026-12-26', organizacion: datos.organizacion, datos: datosPeligrosos, borrador: true
});
assert.match(escapado, /&lt;img src=x onerror=alert\(1\)&gt;/);
assert.doesNotMatch(escapado, /<img src=x/);
assert.match(escapado, /<strong>&lt;img src=x onerror=alert\(1\)&gt;<\/strong>/);
assert.match(escapado, /BORRADOR/);

const abierta = api.construirContenidoConstancia('comunal', 'abierta', {
    ...datos, campos: { contenido: 'Certificamos a {{persona}}, {{documento}}, en {{consejo}}.' }
}, '2026-12-26');
assert.match(abierta, /Certificamos a Persona de Prueba, V-10000000, en Consejo Comunal de Prueba/);
assert.match(abierta, /Se expide la presente constancia en Casigua El Cubo,/);
const comercial = api.construirContenidoConstancia('comercial', 'trabajo', {
    ...datos, campos: { cargo: 'Asistente', fecha_ingreso: '2025-01-01' }
}, '2026-12-26');
assert.match(comercial, /trabaja en esta empresa en el cargo de Asistente/);
assert.match(api.construirDocumentoImprimible({
    categoria: 'comercial', tipo: 'trabajo', titulo: 'Constancia de trabajo', contenido: comercial,
    fecha: '2026-12-26', organizacion: datos.organizacion, borrador: false
}), /Constancia de trabajo/);
const comercialDatos = { ...datos, campos: { cargo: 'Asistente', fecha_ingreso: '2025-01-01', salario: '120' } };
const comercialHtml = api.construirDocumentoImprimible({
    categoria: 'comercial', tipo: 'trabajo', titulo: 'Constancia de trabajo',
    contenido: api.construirContenidoConstancia('comercial', 'trabajo', comercialDatos, '2026-12-26'),
    fecha: '2026-12-26', organizacion: datos.organizacion, datos: comercialDatos, borrador: false
});
assert.match(comercialHtml, /<strong>Persona de Prueba<\/strong>/);
assert.match(comercialHtml, /<strong>Asistente<\/strong>/);
assert.match(comercialHtml, /<strong>1 de enero de 2025<\/strong>/);
assert.match(comercialHtml, /<strong>120<\/strong>/);
const personalDatos = { ...datos, emisor: { nombre: 'Recomendante de Prueba', documento: 'V-50000000' }, campos: { relacion: 'Amistad', antiguedad: 'Cinco años' } };
const personalHtml = api.construirDocumentoImprimible({
    categoria: 'personal', tipo: 'personal', titulo: 'Constancia personal',
    contenido: api.construirContenidoConstancia('personal', 'personal', personalDatos, '2026-12-26'),
    fecha: '2026-12-26', emisor: personalDatos.emisor, datos: personalDatos, borrador: false
});
assert.match(personalHtml, /<strong>Recomendante de Prueba<\/strong>/);
assert.match(personalHtml, /<strong>Persona de Prueba<\/strong>/);
assert.match(personalHtml, /<strong>Amistad<\/strong>/);
const textoEditado = 'Persona de Prueba, V-10000000, reside en **Sector Nuevo, casa 8**, desde hace 14 años. Expedida a los 26 días del mes de diciembre de 2026.';
const editadaHtml = api.construirDocumentoImprimible({
    categoria: 'comunal', tipo: 'residencia', contenido: textoEditado, fecha: '2026-12-26',
    organizacion: datos.organizacion, datos: { ...datos, campos: null }, borrador: false
});
assert.match(editadaHtml, /<strong>Persona de Prueba<\/strong>, <strong>V-10000000<\/strong>/);
assert.match(editadaHtml, /<strong>Sector Nuevo, casa 8<\/strong>/);
assert.match(editadaHtml, /<strong>14 años<\/strong>/);
assert.match(editadaHtml, /<strong>26 días del mes de diciembre de 2026<\/strong>/);
const abiertaHtml = api.construirDocumentoImprimible({
    categoria: 'comunal', tipo: 'abierta', titulo: 'Carta abierta', contenido: 'Certificamos a Persona de Prueba con **datos adicionales**.',
    fecha: '2026-12-26', organizacion: datos.organizacion, datos, borrador: false
});
assert.match(abiertaHtml, /<strong>Persona de Prueba<\/strong>/);
assert.match(abiertaHtml, /<strong>datos adicionales<\/strong>/);
assert.equal(api.resaltarDatosConstancia('Anabel conoce a Ana.', { persona: { nombre: 'Ana' } }, ''), 'Anabel conoce a <strong>Ana</strong>.');
assert.equal(api.resaltarDatosConstancia('**<img src=x onerror=alert(1)>**', {}, ''), '<strong>&lt;img src=x onerror=alert(1)&gt;</strong>');
assert.equal(api.resaltarDatosConstancia('Área 125,5 m²; perímetro 46 m.', { campos: { area: '125.5', perimetro: '46' } }, ''),
    'Área <strong>125,5 m²</strong>; perímetro <strong>46 m</strong>.');

console.log('Modelos comunales, campos, redacción, firmas y compatibilidad: correctos.');
const modelosCincoFirmantes = Object.fromEntries(Object.keys(modelos).map(tipo => [tipo,
    api.construirDocumentoImprimible({
        categoria: 'comunal', tipo, fecha: '2026-12-26', referencia: 'PRUEBA-5',
        contenido: api.construirContenidoConstancia('comunal', tipo, datos, '2026-12-26'),
        organizacion: { ...datos.organizacion, firmantes: [1, 2, 3, 4, 5].map(n => ({
            nombre: `Vocero de Prueba ${n}`, documento: `V-3000000${n}`, cargo: 'Vocero', telefono: '0000-0000000'
        })) }, datos, borrador: false
    })
]));
module.exports = { modelos, modelosCincoFirmantes };
