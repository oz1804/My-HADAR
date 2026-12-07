// ==========================================
// מספרי דרישה: מספר הד"ר ומספר הדרישה ב-ERP
// - מספר הד"ר: מספר רץ מ-1 שניתן בשמירה הראשונה (בשרת: Sequence של Oracle בטבלת ה-staging).
//   מוצג עם קידומת, למשל HDR-152, כדי שלא יתבלבל עם מספר ה-ERP
// - מספר ה-ERP (requisitionNumber, ב-EBS: SEGMENT1): ניתן רק כשהקונקרנט יצר את הדרישה ב-EBS.
//   עד אז הוא null. דרישה שאושרה ונשלחה שוב (הוספת שורות) שומרת את המספר שלה
// ==========================================
export const HADAR_PREFIX = 'HDR-';
const ERP_NUMBER_BASE = 180000;

export const formatHadarNumber = (n) => (n == null || n === '' ? '' : `${HADAR_PREFIX}${n}`);

// מספר הד"ר של הדרישה (דרישה ישנה בלי מספר הד"ר - לפי המזהה שלה)
export const hadarNumberOf = (req) => (req?.hadarNumber ?? req?.id ?? null);
export const hadarLabel = (req) => formatHadarNumber(hadarNumberOf(req));
export const erpNumberOf = (req) => {
  const n = req?.requisitionNumber;
  return n == null || n === '' || n === 'null' ? null : String(n);
};

// הכינוי בהודעות למשתמש: "HDR-12" (ובסוגריים מספר ה-ERP אם יש)
export const requisitionRef = (req) => {
  const erp = erpNumberOf(req);
  return erp ? `${hadarLabel(req)} (${erp})` : hadarLabel(req);
};

export const nextHadarNumber = (list = []) =>
  list.reduce((m, r) => Math.max(m, Number(hadarNumberOf(r)) || 0), 0) + 1;

// המספר הבא ב-ERP (בדמו: הגבוה ביותר בדרישות + 1). בפועל EBS נותן את המספר ביצירת הדרישה
export const nextErpNumber = (list = []) =>
  String(list.reduce((m, r) => Math.max(m, Number(erpNumberOf(r)) || 0), ERP_NUMBER_BASE - 1) + 1);

// חיפוש לפי מספר: "HDR-12", "hdr12", "12" (מספר הד"ר) או מספר ה-ERP
export const numberSearchText = (req) => {
  const h = hadarNumberOf(req);
  return [formatHadarNumber(h), h != null ? `hdr${h}` : '', erpNumberOf(req) || ''].join(' ').toLowerCase();
};
