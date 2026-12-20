// ==========================================
// סבב המאשרים שהמשתמש ערך - שמור לסל עד השליחה
// ==========================================
// נשמר רק החלק שהמבקש שולט בו: המאשרים מהד"ר (מועדפים / ממונה ישיר / שנוספו) בסדר שקבע,
// ומי שהסיר מהמועדפים או את הממונה (removed - נשלח בהודעת הדרישה עם "הוסר = TRUE").
// קבוצות האישור והקניין מחושבים מחדש בכל פתיחה לפי השורות.
// נמחק כשהסל מתרוקן (שליחה, ריקון), או כשנטענת לסל דרישה אחרת.

const KEY = 'appCartRouting';

const readAll = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
};
const writeAll = (all) => {
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* אחסון מלא / חסום - הסבב פשוט לא נשמר */ }
};

// { steps: [{ userId, source, title }], removed: [{ userId, source, title }], savedAt } | null
// (סבב שנשמר בגרסה קודמת: ממונה כספים מהפרויקט כבר לא חלק מהרשימה - הוא קבוצה בסבב)
export const loadCartRouting = (userId) => {
  if (userId == null) return null;
  const saved = readAll()[userId];
  if (!saved || !Array.isArray(saved.steps)) return null;
  return {
    ...saved,
    steps: saved.steps.filter(s => s.source !== 'KEY_MEMBER'),
    removed: Array.isArray(saved.removed) ? saved.removed : []
  };
};

export const saveCartRouting = (userId, { steps, removed = [] }) => {
  if (userId == null) return;
  const all = readAll();
  const slim = (s) => ({ userId: s.userId, source: s.source, title: s.title, ...(s.forRequester != null ? { forRequester: s.forRequester } : {}) });
  all[userId] = {
    steps: steps.filter(s => s.kind === 'USER').map(slim),
    removed: removed.map(slim),
    savedAt: new Date().toISOString()
  };
  writeAll(all);
};

export const clearCartRouting = (userId) => {
  if (userId == null) return;
  const all = readAll();
  if (!(userId in all)) return;
  delete all[userId];
  writeAll(all);
};
