// ==========================================
// כיווץ הכרטיסים בראש ה-Checkout (במסך רחב בלבד; במובייל הכול פתוח תמיד)
// הבחירה של כל משתמש נשמרת בדפדפן וחלה על כל הדרישות שלו:
// { [userId]: { settings: bool, budget: bool, details: bool } }
//   settings - "הגדרות לשורות הדרישה", budget - "סעיף תקציבי", details - "פרטי הדרישה"
// ==========================================
const KEY = 'appCheckoutCollapse';

const readAll = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
};

export const loadCheckoutCollapse = (userId) => (userId == null ? {} : readAll()[userId] || {});

export const saveCheckoutCollapse = (userId, state) => {
  if (userId == null) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [userId]: state }));
  } catch { /* אחסון לא זמין - הבחירה תחול רק עד רענון */ }
};

// כרטיס מכווץ נפתח מעצמו כשיש בשדות שלו הודעה שצריך לראות (שגיאה או אזהרה)
export const hasAttention = (messages = []) => messages.some(m => m.severity === 'ERROR' || m.severity === 'WARNING');
