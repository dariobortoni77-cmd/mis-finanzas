// El plan gratuito de Massive entrega el cierre después de medianoche de Nueva York; antes responde 403 (documentación oficial).
// N3 lo espera a las 20:15. Mientras N3 adopta el cambio, se ajusta aquí, una sola vez, para el servicio y el dispositivo.
import { MARKETS } from '../../js/mercado/instrumentos.js';
MARKETS.US.ready = 24 * 60;
