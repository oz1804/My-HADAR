import data from '../data/data.json';
import { getDocsForRequisition } from './purchaseOrders';
import { numberSearchText } from './requisitionNumbers';

// ==========================================
// חיפוש וסינון במסך "הדרישות שלי"
// - חיפוש חופשי ("מלוכלך"): כל מילה שהוקלדה צריכה להופיע באחד השדות -
//   מספר דרישה, מספר הזמנה, שם המזמין, תיאור הדרישה, ספק, מק"ט או תיאור פריט.
//   בלי הבדל בין אותיות גדולות וקטנות, ובלי מירכאות (מנו"ר = מנור)
// - סינון לפי שדות: תאריך יצירה, סכום כולל, פריט, מזמין, הזמנה, ספק, ארגון מלאי ומק"ט
// ==========================================

export const EMPTY_FILTERS = {
  dateFrom: '', dateTo: '',
  totalMin: '', totalMax: '',
  item: '',
  requesterId: '', requesterText: '',
  po: '',
  supplierId: '', supplierText: '',
  orgId: '', orgText: '',
  sku: ''
};

export const norm = (s) => String(s ?? '').toLowerCase().replace(/["'״׳`]/g, '').replace(/\s+/g, ' ').trim();

const byId = (rows) => Object.fromEntries((rows || []).map(r => [String(r.id), r]));
const USERS = byId(data.users);
const SUPPLIERS = byId(data.suppliers);
const ORGS = byId(data.inventoryOrganizations);

export const userName = (u) => (u ? [u.firstName, u.lastName].filter(Boolean).join(' ') : '');

// כל מה שהחיפוש והסינון צריכים מדרישה אחת (מחושב פעם אחת לכל דרישה)
export const indexRequisition = (req) => {
  const lines = req.lines || [];
  const docs = getDocsForRequisition(req);
  const requesterIds = [...new Set(lines.map(l => l.requester).filter(v => v != null && v !== '').map(String))];
  const supplierIds = [...new Set([
    ...lines.map(l => l.supplier),
    ...docs.map(d => d.header?.supplierId)
  ].filter(v => v != null && v !== '').map(String))];
  const orgIds = [...new Set(lines.map(l => l.inventoryOrg).filter(v => v != null && v !== '').map(String))];
  const requesterNames = requesterIds.map(id => USERS[id]).filter(Boolean).flatMap(u => [userName(u), u.username]);
  const supplierList = supplierIds.map(id => SUPPLIERS[id]).filter(Boolean);
  const supplierNames = supplierList.flatMap(s => [s.name, s.supplierCode]);
  const orgNames = orgIds.map(id => ORGS[id]).filter(Boolean).map(o => `${o.code} ${o.name}`);
  const fields = {
    // מספר הד"ר (HDR-12) ומספר הדרישה ב-ERP
    number: norm(numberSearchText(req)),
    po: docs.map(d => norm(d.number)),
    requester: requesterNames.map(norm),
    description: norm(req.description),
    supplier: supplierNames.map(norm),
    sku: lines.map(l => norm(l.sku)).filter(Boolean),
    item: lines.map(l => norm(l.itemDescription)).filter(Boolean),
    org: orgNames.map(norm)
  };
  return {
    req,
    requesterIds,
    supplierIds,
    orgIds,
    created: String(req.creationDate || '').slice(0, 10),
    total: Number(req.total) || 0,
    fields,
    // החיפוש החופשי לא כולל ארגון מלאי (יש לו סינון משלו)
    haystack: [fields.number, ...fields.po, ...fields.requester, fields.description, ...supplierList.map(s => norm(s.name)), ...fields.sku, ...fields.item],
    // קוד ספק (מספר ארוך) נמצא רק מתחילתו, כדי שספרות בודדות לא יתאימו לכל דרישה
    prefixes: supplierList.map(s => norm(s.supplierCode))
  };
};

export const matchesSearch = (ix, query) => {
  const words = norm(query).split(' ').filter(Boolean);
  return words.every(w => ix.haystack.some(h => h.includes(w)) || ix.prefixes.some(h => h.startsWith(w)));
};

const contains = (list, text) => { const t = norm(text); return !t || list.some(v => v.includes(t)); };

export const matchesFilters = (ix, f) => {
  if (f.dateFrom && ix.created < f.dateFrom) return false;
  if (f.dateTo && ix.created > f.dateTo) return false;
  if (f.totalMin !== '' && f.totalMin != null && ix.total < Number(f.totalMin)) return false;
  if (f.totalMax !== '' && f.totalMax != null && ix.total > Number(f.totalMax)) return false;
  if (!contains(ix.fields.item, f.item)) return false;
  if (!contains(ix.fields.po, f.po)) return false;
  if (!contains(ix.fields.sku, f.sku)) return false;
  // שדות LOV: ערך שנבחר מהרשימה לפי מזהה; טקסט שלא זוהה - לפי שם
  if (f.requesterId ? !ix.requesterIds.includes(String(f.requesterId)) : !contains(ix.fields.requester, f.requesterText)) return false;
  if (f.supplierId ? !ix.supplierIds.includes(String(f.supplierId)) : !contains(ix.fields.supplier, f.supplierText)) return false;
  if (f.orgId ? !ix.orgIds.includes(String(f.orgId)) : !contains(ix.fields.org, f.orgText)) return false;
  return true;
};

// תיאור קצר לכל סינון פעיל (לשבבים מעל הטבלה). key = השדות שהשבב מנקה
export const activeFilterChips = (f) => {
  const chips = [];
  const day = (iso) => (iso ? iso.split('-').reverse().join('.') : '');
  const money = (n) => `₪${Number(n).toLocaleString()}`;
  if (f.dateFrom || f.dateTo) chips.push({ keys: ['dateFrom', 'dateTo'], label: `נוצרה ${f.dateFrom ? `מ-${day(f.dateFrom)}` : ''}${f.dateFrom && f.dateTo ? ' ' : ''}${f.dateTo ? `עד ${day(f.dateTo)}` : ''}` });
  if (f.totalMin !== '' || f.totalMax !== '') chips.push({ keys: ['totalMin', 'totalMax'], label: `סכום ${f.totalMin !== '' ? `מ-${money(f.totalMin)}` : ''}${f.totalMin !== '' && f.totalMax !== '' ? ' ' : ''}${f.totalMax !== '' ? `עד ${money(f.totalMax)}` : ''}` });
  if (f.item) chips.push({ keys: ['item'], label: `פריט: ${f.item}` });
  if (f.requesterId || f.requesterText) chips.push({ keys: ['requesterId', 'requesterText'], label: `מזמין: ${f.requesterId ? userName(USERS[String(f.requesterId)]) : f.requesterText}` });
  if (f.po) chips.push({ keys: ['po'], label: `הזמנה: ${f.po}` });
  if (f.supplierId || f.supplierText) chips.push({ keys: ['supplierId', 'supplierText'], label: `ספק: ${f.supplierId ? SUPPLIERS[String(f.supplierId)]?.name : f.supplierText}` });
  if (f.orgId || f.orgText) chips.push({ keys: ['orgId', 'orgText'], label: `ארגון: ${f.orgId ? `${ORGS[String(f.orgId)]?.code} - ${ORGS[String(f.orgId)]?.name}` : f.orgText}` });
  if (f.sku) chips.push({ keys: ['sku'], label: `מק"ט: ${f.sku}` });
  return chips;
};
