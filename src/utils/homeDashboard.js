import data from '../data/data.json';
import { validateCheckout } from './validationEngine';
import { getField } from './validationScreens';

// ==========================================
// עמוד הבית: חישובים לכרטיסים (סיכום הדרישות, ממתינים לאישור, הסל, "הזמן שוב").
// בדמו הכל מחושב מהנתונים שכבר נטענו. בחיבור ל-NestJS אפשר להחליף את הסיכומים
// ב-endpoint קל (ספירה לפי סטטוס + הפריטים האחרונים) במקום למשוך את כל הדרישות.
// ==========================================

// קבוצות סטטוס (משבצת אחת = כמה סטטוסים). משמשות גם לסינון ב"הדרישות שלי"
export const STATUS_GROUPS = {
  ATTENTION: { label: 'דורשות טיפול', statuses: ['ERROR', 'APPROVAL NOT STARTED'] },
  RETURNED_REJECTED: { label: 'הוחזרו / נדחו', statuses: ['RETURNED', 'REJECTED'] }
};

// הסטטוסים שמסנן נבחר מייצג: סטטוס בודד, קבוצה, או null ל"הכל"
export const statusesForFilter = (filter) => {
  if (!filter || filter === 'ALL') return null;
  return STATUS_GROUPS[filter]?.statuses || [filter];
};

// המשבצות בכרטיס "הדרישות שלי" (filter = הסינון שנפתח ב"הדרישות שלי")
export const SUMMARY_TILES = [
  { id: 'drafts', label: 'טיוטות', filter: 'INCOMPLETE', tone: 'gray' },
  { id: 'approval', label: 'בסבב אישורים', filter: 'IN PROCESS', tone: 'blue' },
  { id: 'returned', label: 'הוחזרו / נדחו', filter: 'RETURNED_REJECTED', tone: 'amber' },
  { id: 'attention', label: 'דורשות טיפול', filter: 'ATTENTION', tone: 'red' }
];

export const countByFilter = (requisitions, filter) => {
  const statuses = statusesForFilter(filter);
  return statuses ? requisitions.filter(r => statuses.includes(r.status)).length : requisitions.length;
};

// הדרישות האחרונות לפי תאריך היצירה (מהחדשה לישנה)
export const latestRequisitions = (requisitions, limit = 5) =>
  [...requisitions]
    .sort((a, b) => new Date(b.creationDate) - new Date(a.creationDate))
    .slice(0, limit);

// הפס "דורשות טיפול": כמה לא נוצרו ב-ERP וכמה נוצרו בלי שהסבב הופעל
export const attentionSummary = (requisitions) => {
  const errors = requisitions.filter(r => r.status === 'ERROR').length;
  const notStarted = requisitions.filter(r => r.status === 'APPROVAL NOT STARTED').length;
  return { total: errors + notStarted, errors, notStarted };
};

export const attentionText = ({ total, errors, notStarted }) => {
  if (!total) return '';
  const parts = [];
  if (errors) parts.push(errors === 1 ? 'אחת לא נוצרה ב-ERP' : `${errors} לא נוצרו ב-ERP`);
  if (notStarted) parts.push(notStarted === 1 ? (errors ? 'באחת הסבב לא הופעל' : 'אחת נוצרה והסבב שלה לא הופעל') : `ב-${notStarted} הסבב לא הופעל`);
  const head = total === 1 ? 'דרישה אחת דורשת טיפול' : `${total} דרישות דורשות טיפול`;
  return `${head}: ${parts.join(' ו')}`;
};

// כמה ימים עברו מתאריך מסוים (לפחות 0)
export const daysSince = (iso, now = new Date()) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 0;
  return Math.max(0, Math.floor((now - d) / 86400000));
};

// ברכה לפי שעה
export const greetingFor = (date = new Date()) => {
  const h = date.getHours();
  if (h >= 5 && h < 12) return 'בוקר טוב';
  if (h >= 12 && h < 17) return 'צהריים טובים';
  if (h >= 17 && h < 22) return 'ערב טוב';
  return 'לילה טוב';
};

// ==========================================
// "הזמן שוב": הפריטים האחרונים שהמשתמש הזמין
// - רק פריטי קטלוג (שורה עם itemId), בלי כפילויות
// - בלי טיוטות ודרישות שבוטלו, ובלי שורות שבוטלו
// ==========================================
const SKIPPED_FOR_REORDER = ['INCOMPLETE', 'CANCELLED'];

export const recentItems = (requisitions, limit = 5) => {
  const seen = new Set();
  const result = [];
  const ordered = [...requisitions]
    .filter(r => !SKIPPED_FOR_REORDER.includes(r.status))
    .sort((a, b) => new Date(b.creationDate) - new Date(a.creationDate));
  for (const req of ordered) {
    for (const line of req.lines || []) {
      if (!line.itemId || line.cancelFlag === 'Y' || seen.has(String(line.itemId))) continue;
      const item = (data.catalogItems || []).find(i => String(i.id) === String(line.itemId));
      if (!item) continue;
      seen.add(String(line.itemId));
      result.push(item);
      if (result.length >= limit) return result;
    }
  }
  return result;
};

export const favoriteCatalogItems = (favoriteIds = [], limit = 5) =>
  favoriteIds
    .map(id => (data.catalogItems || []).find(i => String(i.id) === String(id)))
    .filter(Boolean)
    .slice(0, limit);

// האם אפשר להזמין את הפריט בארגון המלאי של המשתמש (משויך לארגון, וסטטוס הפריט מאפשר רכש).
// בלי ארגון מוגדר - לא חוסמים (ההודעות בסל יטפלו בזה)
export const itemAvailability = (item, orgId) => {
  if (!item) return { orderable: false, reason: 'הפריט לא נמצא' };
  if (!orgId) return { orderable: true };
  const org = (data.inventoryOrganizations || []).find(o => String(o.id) === String(orgId));
  const orgLabel = org ? org.code : '';
  if (!(item.inventoryOrgs || []).map(String).includes(String(orgId))) {
    return { orderable: false, reason: `לא משויך לארגון ${orgLabel}`.trim() };
  }
  const row = (data.itemOrgStatuses || []).find(r => String(r.itemId) === String(item.id) && String(r.inventoryOrgId) === String(orgId));
  const status = (data.itemStatuses || []).find(s => s.code === (row?.statusCode || 'Active'));
  if (status && status.purchasingEnabled === false) {
    return { orderable: false, reason: `סטטוס "${status.name}" בארגון ${orgLabel}`.trim() };
  }
  return { orderable: true };
};

export const currencySymbolOf = (currency) => (currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '₪');

// ==========================================
// הסל: סכום, ומה חסר בכל שורה (לפי הולידציות של הסל - שגיאות בשורה ובחלוקות)
// ==========================================
// כמו בסיכום של מסך הסל: סכום החלוקות בשקלים; שורה בלי חלוקות - כמות × מחיר
const lineAmount = (l) => {
  const dists = l.distributions || [];
  if (dists.length) return dists.reduce((s, d) => s + (Number(d.functionalAmount) || 0), 0);
  return (Number(l.unitPrice) || 0) * (Number(l.quantity) || 0) * (Number(l.rate) || 1);
};

// ההודעה עצמה כבר מסבירה מה חסר ("בשורת הוצאה יש לבחור סוג הוצאה"); בלי הודעה - שם השדה
const issueLabel = (m) => {
  if (m.message) return m.message;
  const field = m.scope === 'DIST' ? getField('BUDGET', m.field) : getField('CHECKOUT_LINE', m.field);
  return field?.label ? `חסר: ${field.label}` : 'חסרים פרטים';
};

export const cartSummary = (cartLines = [], lockedLines = [], rules = []) => {
  const active = cartLines.filter(l => l && l.cancelFlag !== 'Y');
  const validation = validateCheckout({ rules, header: {}, lines: active });
  const errorsByLine = {};
  validation.all
    .filter(m => m.severity === 'ERROR' && (m.scope === 'LINE' || m.scope === 'DIST'))
    .forEach(m => { (errorsByLine[m.lineId] ||= []).push(m); });

  const lines = active.map(line => {
    const errors = errorsByLine[line.id] || [];
    return {
      line,
      amount: lineAmount(line),
      issue: errors.length ? issueLabel(errors[0]) : null,
      issueCount: errors.length
    };
  });
  const lockedTotal = lockedLines.reduce((s, l) => s + lineAmount(l), 0);
  return {
    lines,
    count: active.length + lockedLines.length,
    lockedCount: lockedLines.length,
    total: lines.reduce((s, l) => s + l.amount, 0) + lockedTotal,
    linesWithIssues: lines.filter(l => l.issue).length
  };
};

export const formatShekel = (value) =>
  `₪${Number(value || 0).toLocaleString('he-IL', { maximumFractionDigits: 2 })}`;
