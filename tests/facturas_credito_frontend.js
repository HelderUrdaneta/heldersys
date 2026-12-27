const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'js', 'script.js'), 'utf8');
const inicio = script.indexOf('let productosFacturaVenta = [];');
const fin = script.indexOf('function editarCliente(', inicio);
assert.ok(inicio >= 0 && fin > inicio);

function formulario() {
    const elementos = new Map();
    const mensajes = [];
    const registros = [];
    const solicitudes = [];
    const almacen = new Map();
    function elemento(id) {
        if (!elementos.has(id)) elementos.set(id, {
            value: '', dataset: {}, disabled: false, innerHTML: '', textContent: '',
            eventos: {}, classList: { toggle() {} },
            addEventListener(nombre, fn) { this.eventos[nombre] = fn; }
        });
        return elementos.get(id);
    }
    const contexto = vm.createContext({
        document: { getElementById: elemento, querySelectorAll: () => [] },
        window: { crypto: { randomUUID: () => '11111111-1111-4111-8111-111111111111' } },
        sessionStorage: {
            getItem: clave => almacen.get(clave) ?? null,
            setItem: (clave, valor) => almacen.set(clave, valor),
            removeItem: clave => almacen.delete(clave)
        },
        Api: {
            usuario: () => ({ id: 1 }), tienePermiso: () => false,
            post: async (ruta, datos) => { solicitudes.push({ ruta, datos }); return { numero: '003987' }; }
        },
        Swal: { fire: async (...args) => { mensajes.push(args); return { isConfirmed: true }; } },
        console: Object.fromEntries(['debug', 'warn', 'error'].map(nivel => [
            nivel, (...args) => registros.push({ nivel, args })
        ])),
        escaparHtml: texto => texto,
        setTextIfExists: (id, texto) => { elemento(id).textContent = texto; }
    });
    vm.runInContext(script.slice(inicio, fin), contexto);
    const productos = vm.runInContext('productosFacturaVenta', contexto);
    elemento('cedula_cliente_factura').dataset.clienteId = '4';
    elemento('fecha_factura_venta').value = '2026-12-26';
    elemento('vencimiento_factura_venta').value = '2027-01-26';
    elemento('control_factura_venta').value = 'CTRL-1';
    elemento('caja_factura_venta').value = '1';
    productos.push({ nombre: 'Producto', articulo_id: 1, cantidad: 2, precioUnitario: 10, iva: 16 });
    return {
        elemento, mensajes, registros, solicitudes, productos, contexto,
        emitir: () => elemento('emitir_factura_credito').eventos.click.call(elemento('emitir_factura_credito')),
        renderizar: () => vm.runInContext('cargarTablaProductosFacturaVenta()', contexto)
    };
}

async function probar() {
    const casos = [
        ['cliente_seleccionado', f => { delete f.elemento('cedula_cliente_factura').dataset.clienteId; }, /lista de resultados/],
        ['fecha_emision', f => { f.elemento('fecha_factura_venta').value = ''; }, /fecha de emisión/],
        ['fecha_vencimiento', f => { f.elemento('vencimiento_factura_venta').value = ''; }, /fecha de vencimiento/],
        ['vencimiento_no_anterior', f => { f.elemento('vencimiento_factura_venta').value = '2026-12-25'; }, /anterior/],
        ['numero_control', f => { f.elemento('control_factura_venta').value = ' '; }, /número de control/],
        ['caja_seleccionada', f => { f.elemento('caja_factura_venta').value = ''; }, /Seleccione una caja/],
        ['cajas_disponibles', f => { f.elemento('caja_factura_venta').disabled = true; }, /carguen las cajas/],
        ['productos_agregados', f => { f.productos.length = 0; }, /botón Agregar/],
        ['limite_productos', f => { while (f.productos.length <= 500) f.productos.push(f.productos[0]); }, /500 productos/],
        ['producto_pendiente', f => { f.elemento('producto_factura').value = 'Pendiente'; }, /producto pendiente/]
    ];
    for (const [clave, modificar, mensaje] of casos) {
        const f = formulario();
        modificar(f);
        await f.emitir();
        assert.equal(f.solicitudes.length, 0);
        assert.match(f.mensajes.at(-1)[1], mensaje);
        assert.ok(f.registros.some(r => r.nivel === 'warn' && r.args[1].includes(clave)), clave);
        assert.equal(f.elemento('emitir_factura_credito').disabled, false);
    }

    const f = formulario();
    f.renderizar();
    assert.equal(f.elemento('subtotal_factura_venta').textContent, 'USD 20,00');
    assert.equal(f.elemento('iva_total_factura_venta').textContent, 'USD 3,20');
    assert.equal(f.elemento('total_factura_venta').textContent, 'USD 23,20');
    f.productos.push({ nombre: 'Exento', articulo_id: 2, cantidad: 3, precioUnitario: 0.335, iva: 0 });
    f.renderizar();
    assert.equal(f.elemento('subtotal_factura_venta').textContent, 'USD 21,01');
    assert.equal(f.elemento('total_factura_venta').textContent, 'USD 24,21');
    f.productos.splice(1, 1);
    f.renderizar();
    assert.equal(f.elemento('total_factura_venta').textContent, 'USD 23,20');
    await f.emitir();
    assert.equal(f.solicitudes.length, 1);
    assert.equal(f.solicitudes[0].datos.cliente_id, 4);
    assert.equal(f.solicitudes[0].datos.fecha_vencimiento, '2027-01-26');
    assert.equal(f.elemento('total_factura_venta').textContent, 'USD 0,00');
    assert.ok(f.registros.some(r => r.nivel === 'debug' && r.args[0].includes('Enviando')));
    console.log('Validaciones, diagnóstico y totales de facturas: correctos.');
}

probar().catch(error => { console.error(error); process.exitCode = 1; });
