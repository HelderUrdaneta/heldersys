const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const codigo = fs.readFileSync(path.join(__dirname, '..', 'js', 'script.js'), 'utf8');
const inicio = codigo.indexOf('function navigateToPage(');
const fin = codigo.indexOf('// Asignar eventos después', inicio);
assert.ok(inicio >= 0 && fin > inicio);
let cargasUsuarios = 0;
let cargasClientes = 0;
const contexto = vm.createContext({
    console: { log() {}, error() {} },
    document: {
        querySelectorAll: () => [],
        getElementById: () => ({ style: {}, classList: { add() {}, remove() {} } })
    },
    window: { innerWidth: 1200, Tablas: { clientes: {} } },
    Tablas: { clientes: { conectarFiltros() {}, cargar() { cargasClientes++; } } },
    cargarUsuarios() { cargasUsuarios++; }
});
vm.runInContext(codigo.slice(inicio, fin), contexto);
const enlace = pagina => ({ getAttribute: () => pagina, closest: () => null });
contexto.navigateToPage.call(enlace('usuarios'), { preventDefault() {} });
assert.equal(cargasUsuarios, 1, 'Abrir usuarios debe consultar la API independientemente de clientes.');
assert.equal(cargasClientes, 0);
contexto.navigateToPage.call(enlace('clientes'), { preventDefault() {} });
assert.equal(cargasClientes, 1);
assert.equal(cargasUsuarios, 1, 'Abrir clientes no debe cargar usuarios.');
contexto.window.Tablas = undefined;
contexto.navigateToPage.call(enlace('usuarios'), { preventDefault() {} });
assert.equal(cargasUsuarios, 2, 'Usuarios no debe depender de la tabla de clientes.');
console.log('Navegación y carga independiente de usuarios: correctas.');

async function probarAcciones() {
    const tabla = { innerHTML: '' };
    const peticiones = [];
    const avisos = [];
    let confirmar = true;
    let errorApi = false;
    let errorRecarga = false;
    let recargas = 0;
    const acciones = vm.createContext({
        usuarioEditandoId: null,
        usuarios: [],
        document: { querySelector: () => tabla },
        escaparHtml: valor => String(valor),
        cargarUsuarios: async () => {
            recargas++;
            if (errorRecarga) {
                avisos.push(['No se pudieron cargar los usuarios', 'Error de conexión.', 'error']);
                return false;
            }
            return true;
        },
        Api: {
            post: async ruta => {
                if (errorApi) throw new Error('Sin permiso para activar.');
                peticiones.push(['POST', ruta]);
            },
            delete: async ruta => { peticiones.push(['DELETE', ruta]); }
        },
        Swal: { fire: async (...args) => { avisos.push(args); return { isConfirmed: confirmar }; } }
    });
    const inicioAcciones = codigo.indexOf('function eliminarUsuario(');
    const finAcciones = codigo.indexOf('function editarUsuario(', inicioAcciones);
    const inicioRender = codigo.indexOf('function renderUsuarios(');
    const finRender = codigo.indexOf('// Current user data', inicioRender);
    assert.ok(inicioAcciones >= 0 && finAcciones > inicioAcciones && inicioRender >= 0 && finRender > inicioRender);
    vm.runInContext(codigo.slice(inicioAcciones, finAcciones) + codigo.slice(inicioRender, finRender), acciones);
    acciones.usuarios = [{ id: 8, usuario: 'prueba', nombre_completo: 'Prueba', rol_nombre: 'Consulta', activo: 0 }];
    acciones.renderUsuarios();
    assert.match(tabla.innerHTML, /title="Activar usuario" onclick="activarUsuario\(8\)"/);
    assert.match(tabla.innerHTML, /title="Editar usuario"/);
    assert.doesNotMatch(tabla.innerHTML, /title="Desactivar usuario"/);
    await acciones.activarUsuario(8);
    assert.deepEqual(peticiones, [['POST', '/usuarios/8/activar']]);
    assert.equal(recargas, 1);
    assert.equal(avisos.at(-1)[0], 'Usuario activado');
    acciones.usuarios[0].activo = 1;
    acciones.renderUsuarios();
    assert.match(tabla.innerHTML, /title="Desactivar usuario"/);
    assert.doesNotMatch(tabla.innerHTML, /title="Activar usuario"/);
    await acciones.eliminarUsuario(8);
    assert.deepEqual(peticiones.at(-1), ['DELETE', '/usuarios/8']);
    confirmar = false;
    await acciones.activarUsuario(8);
    assert.equal(peticiones.length, 2, 'Cancelar no debe modificar el usuario.');
    confirmar = true;
    errorApi = true;
    await acciones.activarUsuario(8);
    assert.equal(recargas, 2, 'Un fallo no debe simular un cambio de estado.');
    assert.deepEqual(avisos.at(-1), ['No se pudo activar', 'Sin permiso para activar.', 'error']);
    errorApi = false;
    errorRecarga = true;
    await acciones.activarUsuario(8);
    assert.equal(avisos.at(-1)[0], 'No se pudieron cargar los usuarios', 'El éxito no debe ocultar un fallo al actualizar la lista.');
    console.log('Botones, confirmación, reactivación, desactivación y errores: correctos.');
}
probarAcciones().catch(error => { console.error(error); process.exitCode = 1; });
