/**
 * Buscador unificado para campos con <datalist>.
 * Un mismo campo acepta nombre, cedula o RIF; el servidor resuelve la coincidencia.
 */
/*
 * js/buscador.js
 *
 * Provee autocompletado y selección de personas/entidades. Errores comunes:
 * - datalist que no se actualiza por cache del navegador
 * - inputs que no devuelven persona_id (revisar eventos y valores ocultos)
 */
const Buscador = (() => {
    const MINIMO = 2;
    const RETARDO = 250;

    /**
     * @param {object} opciones
     * @param {string} opciones.input        id del <input>
     * @param {string} [opciones.datalist]   id del <datalist> (se crea si no existe)
     * @param {string} opciones.tipo         cliente | persona | proveedor | consejo_comunal | empresa | articulo
     * @param {Function} [opciones.alSeleccionar] recibe el registro elegido
     * @param {Function} [opciones.alLimpiar]     se invoca cuando el campo deja de coincidir
     */
    function conectar({ input, datalist, tipo, alSeleccionar, alLimpiar }) {
        const campo = document.getElementById(input);
        if (!campo) return null;

        const lista = obtenerDatalist(campo, datalist);
        const porEtiqueta = new Map();
        let temporizador = null;
        let ultimoTermino = '';

        campo.setAttribute('autocomplete', 'off');

        const resolverSiCoincide = () => {
            const valor = campo.value.trim();
            const registro = porEtiqueta.get(valor);
            if (!registro) return false;

            campo.dataset.seleccionado = '1';
            alSeleccionar?.(registro, campo);
            return true;
        };

        const buscar = async (termino) => {
            if (termino.length < MINIMO) {
                lista.innerHTML = '';
                porEtiqueta.clear();
                return;
            }

            try {
                const resultados = await Api.get(`/buscar?tipo=${encodeURIComponent(tipo)}&q=${encodeURIComponent(termino)}`);
                porEtiqueta.clear();
                lista.innerHTML = '';

                resultados.forEach((registro) => {
                    porEtiqueta.set(registro.etiqueta, registro);
                    const opcion = document.createElement('option');
                    opcion.value = registro.etiqueta;
                    lista.appendChild(opcion);
                });

                // Cubre el pegado de texto y el autocompletado del navegador.
                resolverSiCoincide();
            } catch (error) {
                console.error(`Búsqueda (${tipo}):`, error.message);
            }
        };

        campo.addEventListener('input', () => {
            const valor = campo.value.trim();

            // El navegador dispara "input" al elegir del datalist: resolvemos sin volver a consultar.
            if (resolverSiCoincide()) return;

            if (campo.dataset.seleccionado === '1') {
                delete campo.dataset.seleccionado;
                alLimpiar?.(campo);
            }

            if (valor === ultimoTermino) return;
            ultimoTermino = valor;

            clearTimeout(temporizador);
            temporizador = setTimeout(() => buscar(valor), RETARDO);
        });

        return {
            /** Devuelve el registro elegido, o null si el texto no corresponde a uno. */
            seleccionado: () => porEtiqueta.get(campo.value.trim()) || null,
            limpiar: () => {
                campo.value = '';
                delete campo.dataset.seleccionado;
                lista.innerHTML = '';
                porEtiqueta.clear();
            }
        };
    }

    function obtenerDatalist(campo, datalistId) {
        const id = datalistId || campo.getAttribute('list') || `datalist_${campo.id}`;
        let lista = document.getElementById(id);

        if (!lista) {
            lista = document.createElement('datalist');
            lista.id = id;
            campo.parentNode.appendChild(lista);
        }

        campo.setAttribute('list', id);
        return lista;
    }

    return { conectar };
})();
