// ==========================================
// ברירות מחדל לשורת דרישה
// - המזמין: המשתמש שיוצר את השורה
// - שורת שירות: מאשר השירות הוא המזמין, כל עוד לא נבחר מאשר אחר.
//   כשהמזמין מתחלף, מאשר שהיה שווה למזמין הקודם (או ריק) מתחלף איתו
// ==========================================
export const SERVICE_LINE_TYPE = 'שירות';

export const isServiceLine = (line) => line?.lineType === SERVICE_LINE_TYPE;

// prevRequester = המזמין לפני השינוי (ברירת מחדל: המזמין הנוכחי)
// שורת טובין: אין מאשר שירות (השדה לא מוצג, ולכן גם לא נשמר בה ערך)
export const withServiceApproverDefault = (line, prevRequester = line?.requester) => {
  if (!line) return line;
  if (!isServiceLine(line)) return line.serviceApprover ? { ...line, serviceApprover: '' } : line;
  if (!line.requester) return line;
  const approver = String(line.serviceApprover ?? '');
  return !approver || approver === String(prevRequester ?? '') ? { ...line, serviceApprover: line.requester } : line;
};

// שורת טובין בלבד: מנקה מאשר שירות שנשאר משמירה קודמת. שורת שירות נשארת כמו שהיא
export const withoutGoodsApprover = (line) =>
  (line && !isServiceLine(line) && line.serviceApprover ? { ...line, serviceApprover: '' } : line);

// יעד הדרישה של שורה אחרי עדכון קבוצתי: שורת שירות נשארת תמיד בהוצאה
export const effectiveDestination = (line, bulkDestination) =>
  (isServiceLine(line) ? 'Expense' : (bulkDestination && bulkDestination !== '__MIXED__' ? bulkDestination : line.destinationType));

// מאשר השירות שמוצג בטופס: מה שהמשתמש בחר, ואם לא בחר - המזמין (בשורת שירות)
// בשורת טובין - תמיד ריק
export const effectiveServiceApprover = ({ choice, fallback = '', lineType, requester }) =>
  (lineType !== SERVICE_LINE_TYPE ? '' : (choice ?? (fallback || requester || '')));

// מאשר השירות בכותרת: מחושב משורות השירות בלבד
// none = אין שורות שירות (השדה לא מוצג), mixed = יותר ממאשר אחד, אחרת - המאשר המשותף
export const headerServiceApproverOf = (lines) => {
  const service = (lines || []).filter(isServiceLine);
  if (service.length === 0) return { hasService: false, value: '' };
  const first = String(service[0].serviceApprover || '');
  return { hasService: true, value: service.every(l => String(l.serviceApprover || '') === first) ? first : 'mixed' };
};
