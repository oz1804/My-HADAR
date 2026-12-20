// ==========================================
// טבלת המאשרים שנשלחת עם הדרישה (staging) - לפיה ה-AME יודע את מי להוסיף ואת מי לא למשוך:
// - המאשרים מהד"ר לפי הסדר: מהרשימה המועדפת / הממונה הישיר / שנוספו ידנית (removed = false).
//   מי שנוסף נכנס לפני קבוצות האישור.
// - מי שהמבקש הסיר מהרשימה המועדפת, או הממונה הישיר שהוסר: removed = true (בלי מיקום).
//   מאשר שנוסף ידנית והוסר - לא נשלח בכלל (ה-AME לא היה מושך אותו ממילא).
// ==========================================
export const APPROVER_SOURCE = { PREFERRED: 'PREFERRED', SUPERVISOR: 'SUPERVISOR', MANUAL: 'MANUAL' };

const sourceCode = (source) => (source === 'PREFERRED' || source === 'SUPERVISOR' ? source : APPROVER_SOURCE.MANUAL);

export const isDefaultSource = (source) => source === 'PREFERRED' || source === 'SUPERVISOR';

export const approversForStaging = (steps = [], removed = []) => [
  ...steps.map((s, i) => ({ userId: s.userId, seq: i + 1, source: sourceCode(s.source), removed: false })),
  ...removed
    .filter(r => isDefaultSource(r.source) && !steps.some(s => String(s.userId) === String(r.userId)))
    .map(r => ({ userId: r.userId, seq: null, source: r.source, removed: true }))
];

// המזמינים בשורות, לפי סדר ההופעה (בלי כפילויות; שורות מבוטלות לא נספרות). בלי מזמין בשורות - המשתמש עצמו
export const requestersOf = (lines = [], currentUserId) => {
  const ids = [];
  lines.forEach(l => {
    if (l?.cancelFlag === 'Y' || l?.requester == null || l.requester === '') return;
    if (!ids.some(id => String(id) === String(l.requester))) ids.push(l.requester);
  });
  return ids.length > 0 ? ids : [currentUserId];
};
