// Módulo reutilizable de geolocalización con interfaz basada en Promesas.

const OPCIONES_GEO_POR_DEFECTO = Object.freeze({
    enableHighAccuracy: true,
    timeout: 8000,
    maximumAge: 30000
});

const MENSAJES_ERROR_GEO = Object.freeze({
    1: 'Permiso de ubicación denegado. Puedes seleccionar tu zona manualmente.',
    2: 'No fue posible determinar tu ubicación (señal GPS o Wi-Fi no disponible).',
    3: 'Se agotó el tiempo de espera intentando obtener las coordenadas.'
});

function obtenerMensajeErrorGeo(error) {
    if (error && Object.prototype.hasOwnProperty.call(MENSAJES_ERROR_GEO, error.code)) {
        return MENSAJES_ERROR_GEO[error.code];
    }
    return 'Ocurrió un error inesperado al consultar la ubicación.';
}

/**
 * Obtiene una lectura única de la posición actual del dispositivo.
 * @param {PositionOptions} [opcionesPersonalizadas]
 * @returns {Promise<{latitud: number, longitud: number, precisionMetros: number, timestamp: number}>}
 */
function obtenerUbicacionActual(opcionesPersonalizadas) {
    const extras = opcionesPersonalizadas && typeof opcionesPersonalizadas === 'object'
        ? opcionesPersonalizadas
        : {};
    const opciones = { ...OPCIONES_GEO_POR_DEFECTO, ...extras };

    return new Promise((resolve, reject) => {
        if (!('geolocation' in navigator)) {
            reject(new Error('Este navegador no soporta la API de Geolocalización.'));
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (posicion) => {
                resolve({
                    latitud: posicion.coords.latitude,
                    longitud: posicion.coords.longitude,
                    precisionMetros: Math.round(posicion.coords.accuracy),
                    timestamp: posicion.timestamp || Date.now()
                });
            },
            (error) => {
                reject(new Error(obtenerMensajeErrorGeo(error)));
            },
            opciones
        );
    });
}

/**
 * Consulta el estado actual del permiso de geolocalización.
 * Si el navegador no expone Permissions API, devuelve 'prompt' para no bloquear el flujo.
 * @returns {Promise<'granted' | 'denied' | 'prompt'>}
 */
function consultarEstadoPermisoGeo() {
    if (!navigator.permissions || typeof navigator.permissions.query !== 'function') {
        return Promise.resolve('prompt');
    }

    return navigator.permissions.query({ name: 'geolocation' })
        .then((resultado) => resultado.state)
        .catch(() => 'prompt');
}
