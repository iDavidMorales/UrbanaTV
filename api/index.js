// UrbanaTV — /api/index (única función serverless)
// Todas las rutas de la API pasan por aquí. El archivo vercel.json
// redirige cada dirección vieja (/api/articles, /api/tracks, …) a esta
// función con ?route=<nombre>, así que la página y las apps que ya llaman
// a esas direcciones no tienen que cambiar nada.
// Cada ruta vive en lib/api-routes/ con el mismo código que tenía en api/;
// lo único que cambió de sitio es el código, no lo que hace.
import articles_handler from '../lib/api-routes/articles.js';
import auth_email_handler from '../lib/api-routes/auth-email.js';
import code_handler from '../lib/api-routes/code.js';
import content_handler from '../lib/api-routes/content.js';
import go_map_handler from '../lib/api-routes/go-map.js';
import go_search_handler from '../lib/api-routes/go-search.js';
import local_handler from '../lib/api-routes/local.js';
import social_handler from '../lib/api-routes/social.js';
import tracks_handler from '../lib/api-routes/tracks.js';
import upload_handler from '../lib/api-routes/upload.js';
import video_analytics_handler from '../lib/api-routes/video-analytics.js';
import weather_handler from '../lib/api-routes/weather.js';

const ROUTES = {
  'articles': articles_handler,
  'auth-email': auth_email_handler,
  'code': code_handler,
  'content': content_handler,
  'go-map': go_map_handler,
  'go-search': go_search_handler,
  'local': local_handler,
  'social': social_handler,
  'tracks': tracks_handler,
  'upload': upload_handler,
  'video-analytics': video_analytics_handler,
  'weather': weather_handler,
};
const ROUTE_NAMES = Object.keys(ROUTES);

export default async function handler(req, res) {
  const route = String(req.query?.route || '');
  if (!route) {
    return res.status(200).json({ ok: true, service: 'UrbanaTV API', routes: ROUTE_NAMES });
  }
  const fn = ROUTES[route];
  if (!fn) return res.status(404).json({ ok: false, error: 'Ruta no encontrada' });
  return fn(req, res);
}
