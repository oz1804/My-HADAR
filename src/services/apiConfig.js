// ==========================================
// המתג בין נתוני הדמו ל-API (שרת NestJS שפונה ל-ORDS)
// ההגדרות נקראות ממשתני סביבה של Vite (קובץ .env, ראו .env.example):
//   VITE_USE_MOCKS     true (ברירת מחדל) = נתוני דמו; false = כל השירותים מול ה-API
//   VITE_LIVE_SERVICES שירותים שעובדים מול ה-API גם כשנתוני הדמו פעילים, מופרדים בפסיק
//                      (כך מחברים שירות אחרי שירות)
//   VITE_API_BASE      כתובת ה-API. ברירת מחדל: /api באותה כתובת של הממשק
// ==========================================
const env = import.meta.env || {};

// שמות השירותים שאפשר להעביר ל-API (שם הקובץ בלי Service)
export const SERVICES = ['approvalConfig', 'funds', 'itemStatus', 'projectCheck', 'requisitionReport', 'requisitionStaging', 'umx', 'validation'];

export const API_BASE = String(env.VITE_API_BASE || '/api').replace(/\/+$/, '');
export const USE_MOCKS = String(env.VITE_USE_MOCKS ?? 'true').trim().toLowerCase() !== 'false';

const LIVE = new Set(String(env.VITE_LIVE_SERVICES || '').split(',').map(s => s.trim()).filter(Boolean));
const unknown = [...LIVE].filter(s => !SERVICES.includes(s));
if (unknown.length) console.warn(`[הד"ר] שירותים לא מוכרים ב-VITE_LIVE_SERVICES: ${unknown.join(', ')}. השירותים הקיימים: ${SERVICES.join(', ')}`);

// האם השירות עובד מול ה-API
export const isLive = (service) => !USE_MOCKS || LIVE.has(service);
export const liveServices = () => SERVICES.filter(isLive);

// פונקציית שירות שבוחרת בזמן הקריאה בין מימוש הדמו למימוש מול ה-API, עם אותה חתימה
export const switchable = (service, mock, live) => (...args) => (isLive(service) ? live(...args) : mock(...args));

if (env.DEV) {
  const live = liveServices();
  console.info(`[הד"ר] מקור הנתונים: ${live.length === 0 ? 'נתוני דמו' : live.length === SERVICES.length ? `API (${API_BASE})` : `API (${API_BASE}) עבור ${live.join(', ')}; שאר השירותים על נתוני דמו`}`);
}
