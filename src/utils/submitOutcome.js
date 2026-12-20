// ==========================================
// מסך הסיום אחרי שליחה לאישור (אפיון, סעיפים 3.4 ו-5.4):
// הממשק ממתין עד 30 שניות לתוצאה מהקונקרנט שהופעל לדרישה.
//   waiting            - עוד בתור / בעיבוד, ועוד לא עברו 30 שניות
//   created            - נוצרה ב-ERP והסבב הופעל: מציגים את מספר ה-ERP
//   approvalNotStarted - נוצרה ב-ERP, אבל הסבב לא הופעל (הקונקרנט ינסה שוב)
//   error              - היצירה נכשלה: הודעות לפי שורה ושדה, וכפתור לתיקון
//   timeout            - אין תשובה תוך 30 שניות: "HDR-n נקלטה", והמספר יופיע ב"הדרישות שלי"
// ==========================================
export const SUBMIT_WAIT_MS = 30000;

export const submitOutcome = (req, timedOut = false) => {
  if (!req) return 'waiting';
  if (req.status === 'ERROR') return 'error';
  if (req.status === 'APPROVAL NOT STARTED') return 'approvalNotStarted';
  if (req.status === 'RECEIVED' || req.status === 'PROCESSING') return timedOut ? 'timeout' : 'waiting';
  return 'created';
};
