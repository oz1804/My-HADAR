import { API_BASE } from './apiConfig';

// ==========================================
// קריאות ל-API (שרת NestJS שפונה ל-ORDS). כל קריאה מחזירה Promise עם גוף התשובה (JSON),
// או זורקת ApiError עם הודעה בעברית שאפשר להציג למשתמש.
// - ה-session נשמר ב-cookie (אותה כתובת), לכן אין כאן טוקנים
// - שגיאה נשלחת גם כאירוע API_ERROR_EVENT, ו-App מציג אותה בהודעה קופצת
// - 401 נשלח גם כ-SESSION_EXPIRED_EVENT (כניסה מחדש דרך ה-SSO)
// מבנה השגיאה המוסכם: { statusCode, code, message, details }
//   (מבנה ה-HttpException של NestJS, עם code ו-details שמוסיף ה-ExceptionFilter של הד"ר)
// גם שגיאה במבנה ברירת המחדל של NestJS ({ statusCode, message, error }) נקלטת:
//   - message יכול להיות מערך (ValidationPipe) - נשמר ב-details
//   - הודעה בלי code ובלי עברית (למשל 'Forbidden resource') לא מוצגת למשתמש;
//     במקומה מוצגת הודעת ברירת המחדל בעברית לפי הסטטוס, וההודעה המקורית נשמרת ב-details
// ==========================================
export const API_ERROR_EVENT = 'hadar:api-error';
export const SESSION_EXPIRED_EVENT = 'hadar:session-expired';

export class ApiError extends Error {
  constructor({ status = 0, code = 'UNKNOWN', message = '', details = null, path = '' }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.path = path;
  }
}

const DEFAULT_MESSAGES = {
  0: 'אין חיבור לשרת. נסה שוב בעוד רגע.',
  400: 'הבקשה לא תקינה.',
  401: 'פג תוקף ההתחברות. יש להתחבר מחדש.',
  403: 'אין לך הרשאה לפעולה הזו.',
  404: 'הנתון המבוקש לא נמצא.',
  409: 'הנתון השתנה בינתיים. רענן ונסה שוב.',
  500: 'אירעה שגיאה בשרת. נסה שוב בעוד רגע.'
};
const defaultMessage = (status) => DEFAULT_MESSAGES[status] || (status >= 500 ? DEFAULT_MESSAGES[500] : DEFAULT_MESSAGES[400]);

const HEBREW = /[\u0590-\u05FF]/;

// ממיר גוף שגיאה (במבנה המוסכם או במבנה ברירת המחדל של NestJS) ל-{ code, message, details }
export function parseErrorBody(status, payload) {
  const info = payload && typeof payload === 'object' ? payload : {};
  const raw = info.message;
  const messages = (Array.isArray(raw) ? raw : raw != null && raw !== '' ? [raw] : []).map(m => String(m)).filter(Boolean);
  const agreed = typeof info.code === 'string' && info.code !== '';
  const shown = messages.filter(m => agreed || HEBREW.test(m));
  const message = shown.length ? shown.join(' · ') : defaultMessage(status);
  let details = info.details ?? null;
  if (details == null && messages.length && (Array.isArray(raw) || shown.length === 0)) details = { messages, ...(info.error ? { error: info.error } : {}) };
  return { code: agreed ? info.code : `HTTP_${status}`, message, details };
}

const emit = (name, detail) => { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(name, { detail })); };

const buildUrl = (path, query) => {
  const params = new URLSearchParams();
  Object.entries(query || {}).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '') return;
    [].concat(v).forEach(x => params.append(k, String(x)));
  });
  const qs = params.toString();
  return `${API_BASE}${path}${qs ? `?${qs}` : ''}`;
};

export async function apiRequest(method, path, { query, body, signal, silent = false } = {}) {
  let res;
  try {
    res = await fetch(buildUrl(path, query), {
      method,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal
    });
  } catch (e) {
    if (e?.name === 'AbortError') throw e;
    const err = new ApiError({ status: 0, code: 'NETWORK', message: defaultMessage(0), path });
    if (!silent) emit(API_ERROR_EVENT, err);
    throw err;
  }
  const text = await res.text();
  let payload = null;
  if (text) { try { payload = JSON.parse(text); } catch { payload = text; } }
  if (!res.ok) {
    const err = new ApiError({ status: res.status, ...parseErrorBody(res.status, payload), path });
    if (res.status === 401) emit(SESSION_EXPIRED_EVENT, err);
    if (!silent) emit(API_ERROR_EVENT, err);
    throw err;
  }
  return payload;
}

export const api = {
  get: (path, opts) => apiRequest('GET', path, opts),
  post: (path, body, opts) => apiRequest('POST', path, { ...opts, body }),
  put: (path, body, opts) => apiRequest('PUT', path, { ...opts, body }),
  patch: (path, body, opts) => apiRequest('PATCH', path, { ...opts, body }),
  del: (path, opts) => apiRequest('DELETE', path, opts)
};
