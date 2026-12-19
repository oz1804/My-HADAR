// ==========================================
// טיוטת הכותרת של מסך הסל (תיאור, הצדקה, הערות לקניין) - נשמרת ב-localStorage
// כדי שלא תאבד ביציאה מהמסך או ברענון. השורות עצמן (כמויות, חלוקות וכו') נשמרות בסל (appCarts).
// מקום אחד לכל משתמש, עם מפתח: 'new' לסל של דרישה חדשה, או ה-ID של הדרישה שבעריכה.
// טיוטה עם מפתח אחר (למשל אחרי שעברו לעריכת דרישה אחרת) לא נטענת.
// ==========================================
const STORAGE_KEY = 'appCheckoutHeader';

const readAll = () => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { return {}; }
};
const writeAll = (all) => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(all)); } catch { /* אין מקום / חסום - פשוט לא נשמר */ }
};

export const checkoutDraftKey = (editingRequisitionId) => (editingRequisitionId == null ? 'new' : String(editingRequisitionId));

export const loadCheckoutHeader = (userId, key) => {
  if (userId == null) return null;
  const draft = readAll()[userId];
  return draft && draft.key === key ? draft.values : null;
};

export const saveCheckoutHeader = (userId, key, values) => {
  if (userId == null) return;
  const all = readAll();
  all[userId] = { key, values };
  writeAll(all);
};

export const clearCheckoutHeader = (userId) => {
  if (userId == null) return;
  const all = readAll();
  if (!(userId in all)) return;
  delete all[userId];
  writeAll(all);
};
