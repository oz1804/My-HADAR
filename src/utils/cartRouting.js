// ==========================================
// סבב המאשרים שהמשתמש ערך - שמור לסל עד השליחה
// ==========================================
// נשמרים רק הצעדים שהמבקש שולט בהם (מאשרים שבחר, וממונה הכספים מהפרויקט במיקום שקבע),
// ומשתמשים מהפרויקט שהסיר. המאשרים לפי חוקי המערכת והקניינים מחושבים מחדש בכל פתיחה לפי השורות.
// נמחק כשהסל מתרוקן (שליחה, ריקון), או כשנטענת לסל דרישה אחרת.

const KEY = 'appCartRouting';

const readAll = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
};
const writeAll = (all) => {
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* אחסון מלא / חסום - הסבב פשוט לא נשמר */ }
};

// { steps: [{ userId, source, title, requiredGroupCode }], dismissedUserIds: [], savedAt } | null
export const loadCartRouting = (userId) => {
  if (userId == null) return null;
  const saved = readAll()[userId];
  return saved && Array.isArray(saved.steps) ? saved : null;
};

// step.own - המקור והכותרת המקוריים של מאשר שהמבקש בחר, לפני שסומן כממונה הכספים מהפרויקט
export const saveCartRouting = (userId, { steps, dismissedUserIds = [] }) => {
  if (userId == null) return;
  const all = readAll();
  all[userId] = {
    steps: steps.filter(s => s.kind === 'USER').map(s => {
      const source = s.own?.source ?? s.source;
      return {
        userId: s.userId,
        source,
        title: s.own?.title ?? s.title,
        // ממונה כספים מהפרויקט מסומן מחדש בכל פתיחה לפי השורות
        ...(source !== 'KEY_MEMBER' && s.requiredGroupCode ? { requiredGroupCode: s.requiredGroupCode } : {})
      };
    }),
    dismissedUserIds: [...new Set(dismissedUserIds.map(String))],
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
