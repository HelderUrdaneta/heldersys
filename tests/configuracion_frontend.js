const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const elementos = {
    reporte_tipo: { value: 'inventario' }, filtro_fecha_desde: { value: '2026-01-01' },
    filtro_fecha_hasta: { value: '2026-12-31' }, filtro_tipo_documento: { value: 'factura' },
    reporte_buscar: { value: '  Cliente & prueba  ' }
};
const contexto = vm.createContext({
    URLSearchParams, document: { addEventListener() {}, getElementById: id => elementos[id] },
    escaparHtml: v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]),
    valorMonetario: v => '$' + Number(v).toFixed(2)
});
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'configuracion.js'), 'utf8'), contexto);
assert.equal(contexto.filtrosReporte().desde, '');
assert.equal(contexto.filtrosReporte().hasta, '');
assert.equal(contexto.filtrosReporte().documento, '');
elementos.reporte_tipo.value = 'documentos';
assert.equal(contexto.filtrosReporte().documento, 'factura');
assert.equal(contexto.filtrosReporte().buscar, 'Cliente & prueba');
const query = contexto.consultaConfiguracion(contexto.filtrosReporte(), 2, true);
assert.equal(query.get('pagina'), '2');
assert.equal(query.get('exportar'), '1');
assert.equal(query.get('buscar'), 'Cliente & prueba');
const html = contexto.tablaReporte([{ clave: 'nombre', titulo: '<Reporte>' }], [{ nombre: '<img src=x onerror=alert(1)>' }]);
assert.match(html, /&lt;Reporte&gt;/);
assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
assert.doesNotMatch(html, /<img/);
assert.equal(contexto.celdaCsvReporte('=SUM(1;2)'), '"\'=SUM(1;2)"');
assert.equal(contexto.celdaCsvReporte('Texto "citado"; dato'), '"Texto ""citado""; dato"');
assert.equal(contexto.formatoReporte(null, { formato: 'moneda' }), '—');
assert.equal(contexto.formatoReporte(23.2, { formato: 'moneda' }), '$23.20');

async function probarExportaciones() {
    let html = '', blob;
    const consultas = [];
    contexto.window = { open: () => ({ document: { write: v => { html = v; }, close() {} }, close() {} }) };
    contexto.Swal = { fire: (titulo, mensaje) => { throw new Error(`${titulo}: ${mensaje}`); } };
    contexto.document.querySelector = () => ({ textContent: 'Ventas facturadas' });
    contexto.document.createElement = () => ({ click() {} });
    contexto.Blob = Blob;
    contexto.URL = { createObjectURL: v => { blob = v; return 'blob:prueba'; }, revokeObjectURL() {} };
    contexto.setTimeout = fn => fn();
    const datos = { columnas: [{ clave: 'nombre', titulo: 'Cliente' }, { clave: 'monto', titulo: 'USD', formato: 'moneda' }],
        filas: [{ nombre: '=SUM(1;2)', monto: 10 }, { nombre: '<Cliente>', monto: 10 }, { nombre: 'Otro', monto: 3.2 }],
        resumen: { 'Total USD': 23.2 } };
    contexto.Api = { get: async ruta => {
        consultas.push(ruta);
        if (ruta.startsWith('/reportes?')) return datos;
        if (ruta === '/catalogos') return { negocio: { nombre: 'Negocio de prueba' } };
        if (ruta.startsWith('/finanzas/diario?')) return { filas: [{ id: 1, fecha: '2026-12-27', usuario: 'Prueba', origen: 'manual',
            descripcion: 'Apertura', lineas: [{ codigo: '1.1.01', nombre: 'Caja', debe: 23.2, haber: 0 },
                { codigo: '3.1.01', nombre: 'Capital', debe: 0, haber: 23.2 }] }] };
        throw new Error(`Consulta inesperada: ${ruta}`);
    } };
    vm.runInContext("reportesEstado.filtros={tipo:'ventas',desde:'2026-01-01',hasta:'2026-12-31'};reportesEstado.datos={filas:[{}]}", contexto);
    const exportando = contexto.exportarConfiguracion('reportes');
    vm.runInContext("reportesEstado.filtros={tipo:'inventario',desde:'2025-01-01'}", contexto);
    await exportando;
    assert.match(consultas[0], /tipo=ventas/);
    assert.match(consultas[0], /exportar=1/);
    assert.match(html, /Desde: 2026-01-01/);
    assert.doesNotMatch(html, /2025-01-01/);
    assert.match(html, /&lt;Cliente&gt;/);
    assert.match(html, /Total USD: \$23.20/);
    assert.equal((html.match(/<tbody><tr>|<\/tr><tr>/g) || []).length, 3);
    await contexto.exportarConfiguracion('reportes', true);
    const csv = await blob.text();
    assert.match(csv, /"'\=SUM\(1;2\)"/);
    assert.equal(csv.split('\r\n').length, 4);
    elementos.filtro_diario_desde = { value: '2026-01-01' };
    elementos.filtro_diario_hasta = { value: '2026-12-31' };
    await contexto.exportarConfiguracion('diario');
    assert.match(html, /Libro Diario/);
    assert.match(html, /Caja/);
    assert.match(html, /Capital/);
    assert.equal((html.match(/<tbody><tr>|<\/tr><tr>/g) || []).length, 2);
    if (process.argv[2]) fs.writeFileSync(process.argv[2], html.replace(/<script>.*?<\/script>/gs, ''));
    console.log('Filtros, tablas escapadas, CSV completo e impresión con filtros y líneas contables: correctos.');
}
probarExportaciones().catch(error => { console.error(error); process.exitCode = 1; });
