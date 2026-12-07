import data from '../data/data.json';
import { getPoDistsForReqDist, getPoDocument } from './purchaseOrders';
import { norm } from './requisitionSearch';
import { erpNumberOf, hadarLabel } from './requisitionNumbers';

// ==========================================
// דוח בקרה ומעקב אחרי דרישות רכש
// שורה לכל שורת דרישה. הסעיפים התקציביים (חלוקות) של השורה מוצגים בתוך השורה, אחד מתחת לשני.
// בנתוני הדמו הדוח נבנה כאן מהדרישות; מול ה-API השרת מחזיר שורות באותו מבנה (requisitionReportService).
// ==========================================

const indexBy = (rows, key = 'id') => Object.fromEntries((rows || []).map(r => [String(r[key]), r]));
const USERS = indexBy(data.users);
const BUYERS = indexBy(data.buyers);
const SUPPLIERS = indexBy(data.suppliers);
const ITEMS = indexBy(data.catalogItems);
const PROJECTS = indexBy(data.projects);
const TASKS = indexBy(data.tasks);
const EXP_TYPES = indexBy(data.expenditureTypes);
const EXP_ORGS = indexBy(data.expenditureOrganizations);
const WIP = indexBy(data.wipEntities);
const ORG_UNITS = indexBy(data.organizationUnits);
const UNIT_OF_USER = Object.fromEntries((data.employeeAssignments || []).map(a => [String(a.userId), ORG_UNITS[String(a.organizationUnitId)]]));
const SHIPMENTS = indexBy(data.purchaseOrderShipments);
const PO_LINES = indexBy(data.purchaseOrderLines);
const SEEDED_REQS = indexBy(data.requisitions);
const SEEDED_LINES = indexBy(data.requisitionLines);

const SERVICE = 'שירות';
const fullName = (u) => (u ? [u.firstName, u.lastName].filter(Boolean).join(' ') : '');

// ==========================================
// שלב השורה
// ==========================================
export const STAGES = {
  DRAFT: { label: 'טיוטה', tone: 'gray' },
  // בדרך ל-EBS (טבלת ה-staging והקונקרנט)
  QUEUED: { label: 'נקלט', tone: 'blue' },
  PROCESSING: { label: 'בעיבוד', tone: 'blue' },
  ERROR: { label: 'שגיאה', tone: 'red' },
  APPROVAL_NOT_STARTED: { label: 'נוצרה, הסבב לא הופעל', tone: 'amber' },
  IN_APPROVAL: { label: 'בסבב אישורים', tone: 'blue' },
  REJECTED: { label: 'נדחתה', tone: 'red' },
  APPROVED: { label: 'אושרה', tone: 'green' },
  RETURNED: { label: 'הוחזרה מקניין', tone: 'amber' },
  RFQ: { label: 'בל"מ (RFQ)', tone: 'purple' },
  CANCELLED: { label: 'בוטלה', tone: 'gray' },
  PO: { label: 'הזמנה', tone: 'teal' }
};
export const STAGE_ORDER = ['DRAFT', 'QUEUED', 'PROCESSING', 'ERROR', 'APPROVAL_NOT_STARTED', 'IN_APPROVAL', 'REJECTED', 'APPROVED', 'RETURNED', 'RFQ', 'PO', 'CANCELLED'];

// בוטלה > בהזמנה > הוחזרה מקניין > אושרה (או בל"מ) > לפי סטטוס הדרישה.
// שורה שאושרה בדרישה שבתיקון (בסבב אישורים) נשארת "אושרה"
const stageOf = (req, line, hasPo) => {
  if (req.status === 'CANCELLED' || line.cancelFlag === 'Y') return 'CANCELLED';
  if (hasPo) return 'PO';
  if (req.status === 'RETURNED') return 'RETURNED';
  if (req.status === 'APPROVED' || line.approvedFlag === 'Y') return line.onRfqFlag === 'Y' ? 'RFQ' : 'APPROVED';
  if (req.status === 'REJECTED') return 'REJECTED';
  if (req.status === 'IN PROCESS') return 'IN_APPROVAL';
  if (req.status === 'RECEIVED') return 'QUEUED';
  if (req.status === 'PROCESSING') return 'PROCESSING';
  if (req.status === 'ERROR') return 'ERROR';
  if (req.status === 'APPROVAL NOT STARTED') return 'APPROVAL_NOT_STARTED';
  return 'DRAFT';
};

// שדות שמגיעים מ-EBS ולא נערכים בהד"ר (RFQ, ביטול, פק"ע) - בדרישה מהנתונים הסטטיים נלקחים משם,
// גם אם הדרישה נשמרה בדפדפן לפני שהשדות נוספו
const withErpFields = (req, line) => {
  const seededReq = SEEDED_REQS[String(req.id)];
  if (!seededReq || seededReq.creationDate !== req.creationDate) return line;
  const seeded = SEEDED_LINES[String(line.id)];
  if (!seeded) return line;
  return {
    ...line,
    onRfqFlag: line.onRfqFlag ?? seeded.onRfqFlag,
    wipEntityId: line.wipEntityId ?? seeded.wipEntityId,
    cancelFlag: line.cancelFlag === 'Y' || seeded.cancelFlag === 'Y' ? 'Y' : line.cancelFlag
  };
};

const dayDiff = (fromIso, toIso) => {
  if (!fromIso || !toIso) return null;
  const a = Date.parse(String(fromIso).slice(0, 10));
  const b = Date.parse(String(toIso).slice(0, 10));
  return Number.isNaN(a) || Number.isNaN(b) ? null : Math.round((b - a) / 86400000);
};

// ההזמנה של שורת הדרישה: הזמנה (או הוראת משיכה), שורת ההזמנה והמשלוח
const poOfLine = (req, line) => {
  const poDist = (line.distributions || []).flatMap(d => getPoDistsForReqDist(req, d.id))[0];
  if (!poDist) return null;
  const doc = getPoDocument(poDist.poHeaderId, poDist.poReleaseId);
  if (!doc) return null;
  const shipment = SHIPMENTS[String(poDist.lineLocationId)] || null;
  return { doc, poLine: PO_LINES[String(poDist.poLineId)] || null, shipment };
};

const distributionView = (d) => {
  const project = PROJECTS[String(d.projectId)];
  const task = TASKS[String(d.taskId)];
  return {
    projectId: d.projectId ?? null,
    projectCode: project?.projectCode || '',
    taskId: d.taskId ?? null,
    taskCode: task?.taskCode || '',
    taskName: task?.taskName || '',
    expenditureTypeId: d.expenditureTypeId ?? null,
    expenditureType: EXP_TYPES[String(d.expenditureTypeId)]?.name || '',
    expenditureOrgId: d.expenditureOrgId ?? null,
    expenditureOrg: EXP_ORGS[String(d.expenditureOrgId)]?.name || ''
  };
};

// ==========================================
// בניית השורות
// ==========================================
export const buildReportRows = (requisitions = []) => requisitions.flatMap(req =>
  (req.lines || []).map(rawLine => {
    const line = withErpFields(req, rawLine);
    const po = poOfLine(req, line);
    const isService = line.lineType === SERVICE;
    const requester = USERS[String(line.requester)];
    const creator = USERS[String(req.creatorId)];
    const unit = UNIT_OF_USER[String(line.requester)];
    const item = ITEMS[String(line.itemId)];
    const wip = WIP[String(line.wipEntityId)];
    const { doc, poLine, shipment } = po || {};
    const header = doc?.header;
    const ordered = shipment ? (Number(shipment.quantity) || 0) - (Number(shipment.quantityCancelled) || 0) : null;
    const received = shipment ? Number(shipment.quantityReceived) || 0 : null;
    const expectedDate = shipment ? (shipment.promisedDate || shipment.needByDate || null) : null;
    const buyerId = doc ? (doc.release?.buyerId || header?.buyerId || line.buyer) : line.buyer;
    const stage = stageOf(req, line, !!po);
    return {
      key: `${req.id}-${line.id}`,
      requisitionId: req.id,
      // מספר הדרישה ב-ERP (ריק עד שהדרישה נוצרה שם) ומספר הד"ר
      requisitionNumber: erpNumberOf(req) || '',
      hadarNumber: hadarLabel(req),
      lineNumber: line.lineNumber,
      stage,
      cancelled: stage === 'CANCELLED',
      creationDate: req.creationDate || null,
      creatorName: fullName(creator),
      poNumber: header?.poNumber || '',
      releaseNumber: doc?.release ? String(doc.release.releaseNum) : '',
      poLineNumber: poLine?.lineNum ?? null,
      sku: line.sku || '',
      itemDescription: line.itemDescription || '',
      manufacturerPartNumber: line.manufacturerPartNumber || item?.manufacturerSku || '',
      isService,
      needByDate: line.needByDate || null,
      expectedDate,
      gapDays: dayDiff(line.needByDate, expectedDate),       // חיובי = האספקה הצפויה מאוחרת מהנדרש
      // כמויות לא מוצגות בשורת שירות
      quantityRequired: isService ? null : Number(line.quantity) || 0,
      quantityOrdered: isService ? null : ordered,
      quantityReceived: isService ? null : received,
      delivered: !!shipment && ordered > 0 && received >= ordered,
      uom: line.uom || '',
      amount: (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0) * (Number(line.rate) || 1),   // ₪
      requesterName: fullName(requester),
      requesterUnitCode: unit?.code || '',
      requesterUnitName: unit?.name || '',
      requesterUnitId: unit?.id ?? null,
      buyerName: BUYERS[String(buyerId)]?.name || '',
      supplierName: header ? (SUPPLIERS[String(header.supplierId)]?.name || '') : '',
      workOrder: wip?.wipEntityName || '',                  // פק"ע (WIP entity)
      maintenanceCode: wip?.maintenanceCode || '',
      distributions: (line.distributions || []).slice().sort((a, b) => (a.distributionNum || 0) - (b.distributionNum || 0)).map(distributionView)
    };
  })
);

// ==========================================
// חיפוש חופשי: כל מילה צריכה להופיע באחד השדות (לכן גם "כהן עוז" מוצא את "עוז כהן")
// ==========================================
const searchText = (r) => norm([
  r.requesterName, r.requisitionNumber, r.hadarNumber, r.hadarNumber && r.hadarNumber.replace('-', ''), r.poNumber, r.releaseNumber && `${r.poNumber}-${r.releaseNumber}`,
  r.requesterUnitCode, r.requesterUnitName, r.creatorName, r.maintenanceCode, r.workOrder,
  r.sku, r.itemDescription, r.manufacturerPartNumber,
  ...r.distributions.flatMap(d => [d.projectCode, d.expenditureType, d.expenditureOrg])
].filter(Boolean).join(' | '));

export const indexReportRows = (rows) => rows.map(r => ({ row: r, text: searchText(r) }));

export const matchesReportSearch = (ix, query) => {
  const words = norm(query).split(' ').filter(Boolean);
  return words.every(w => ix.text.includes(w));
};

// ==========================================
// סינון
// ==========================================
export const EMPTY_REPORT_FILTERS = {
  hideCancelled: true,
  delivery: '',          // '' | 'DELIVERED' | 'NOT_DELIVERED'
  dateField: 'creation', // 'creation' | 'needBy'
  dateFrom: '', dateTo: '',
  requisitionNumber: '', poNumber: '', projectCode: '', taskCode: '',
  expenditureTypeId: '', expenditureOrgId: '',
  requesterName: '', requesterUnitId: '', creatorName: '',
  maintenanceCode: '', workOrder: '', sku: '', itemDescription: '', manufacturerPartNumber: ''
};

const has = (value, query) => norm(value).includes(norm(query));
const allWords = (value, query) => norm(query).split(' ').filter(Boolean).every(w => norm(value).includes(w));

// יום מקומי (YYYY-MM-DD) של תאריך: תאריך בלי שעה נשאר כמו שהוא; חותמת זמן (גם UTC, עם Z) מומרת לשעון המקומי,
// כך שהסינון לפי תאריך תואם לתאריך שמוצג בדוח
export const localDayKey = (value) => {
  const s = String(value || '');
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// סדר הדוח: לפי תאריך יצירת הדרישה, מהחדש לישן. דרישות שנוצרו באותו רגע - לפי מספר דרישה יורד,
// ובתוך דרישה - לפי מספר שורה עולה (שורות של דרישה אחת נשארות יחד). דרישה בלי תאריך יצירה - בסוף.
// ההשוואה לפי זמן ולא לפי מחרוזת, כי דרישות הדמו שמורות בשעון מקומי ודרישות חדשות ב-UTC (toISOString)
const createdTime = (r) => { const t = Date.parse(r.creationDate || ''); return Number.isNaN(t) ? -Infinity : t; };
export const compareReportRows = (a, b) => {
  const ta = createdTime(a), tb = createdTime(b);
  if (ta !== tb) return tb > ta ? 1 : -1;
  // באותו רגע: לפי מספר הד"ר יורד (קיים בכל דרישה, גם לפני שנוצרה ב-ERP)
  const hn = (r) => Number(String(r.hadarNumber || '').replace(/\D/g, '')) || 0;
  const byReq = hn(b) - hn(a) || String(b.requisitionNumber || '').localeCompare(String(a.requisitionNumber || ''));
  return byReq || (Number(a.lineNumber) || 0) - (Number(b.lineNumber) || 0);
};

export const matchesReportFilters = (r, f) => {
  if (f.hideCancelled && r.cancelled) return false;
  if (f.delivery === 'DELIVERED' && !r.delivered) return false;
  if (f.delivery === 'NOT_DELIVERED' && r.delivered) return false;
  const date = localDayKey(f.dateField === 'needBy' ? r.needByDate : r.creationDate);
  if (f.dateFrom && (!date || date < f.dateFrom)) return false;
  if (f.dateTo && (!date || date > f.dateTo)) return false;
  if (f.requisitionNumber && !has(`${r.requisitionNumber} ${r.hadarNumber}`, f.requisitionNumber)) return false;
  if (f.poNumber && !has(`${r.poNumber} ${r.releaseNumber ? `${r.poNumber}-${r.releaseNumber}` : ''}`, f.poNumber)) return false;
  if (f.projectCode && !r.distributions.some(d => has(d.projectCode, f.projectCode))) return false;
  if (f.taskCode && !r.distributions.some(d => has(d.taskCode, f.taskCode))) return false;
  if (f.expenditureTypeId && !r.distributions.some(d => String(d.expenditureTypeId) === String(f.expenditureTypeId))) return false;
  if (f.expenditureOrgId && !r.distributions.some(d => String(d.expenditureOrgId) === String(f.expenditureOrgId))) return false;
  if (f.requesterName && !allWords(r.requesterName, f.requesterName)) return false;
  if (f.requesterUnitId && String(r.requesterUnitId) !== String(f.requesterUnitId)) return false;
  if (f.creatorName && !allWords(r.creatorName, f.creatorName)) return false;
  if (f.maintenanceCode && !has(r.maintenanceCode, f.maintenanceCode)) return false;
  if (f.workOrder && !has(r.workOrder, f.workOrder)) return false;
  if (f.sku && !has(r.sku, f.sku)) return false;
  if (f.itemDescription && !allWords(r.itemDescription, f.itemDescription)) return false;
  if (f.manufacturerPartNumber && !has(r.manufacturerPartNumber, f.manufacturerPartNumber)) return false;
  return true;
};

// תגיות הסינונים הפעילים (keys - מה מתאפס בהסרה). המתג "הסתר מבוטלות" הוא ברירת המחדל ולא נספר
const nameOf = (rows, id, field = 'name') => (rows || []).find(x => String(x.id) === String(id))?.[field] || id;
export const reportFilterChips = (f) => {
  const chips = [];
  const text = (key, label) => { if (f[key]) chips.push({ keys: [key], label: `${label}: ${f[key]}` }); };
  if (!f.hideCancelled) chips.push({ keys: ['hideCancelled'], label: 'כולל מבוטלות' });
  if (f.delivery) chips.push({ keys: ['delivery'], label: f.delivery === 'DELIVERED' ? 'סופקו' : 'לא סופקו' });
  if (f.dateFrom || f.dateTo) {
    const which = f.dateField === 'needBy' ? 'תאריך נדרש' : 'תאריך יצירה';
    chips.push({ keys: ['dateFrom', 'dateTo'], label: `${which}: ${f.dateFrom || '…'} – ${f.dateTo || '…'}` });
  }
  text('requisitionNumber', 'דרישה');
  text('poNumber', 'הזמנה');
  text('projectCode', 'פרויקט');
  text('taskCode', 'משימה');
  if (f.expenditureTypeId) chips.push({ keys: ['expenditureTypeId'], label: `סוג הוצאה: ${nameOf(data.expenditureTypes, f.expenditureTypeId)}` });
  if (f.expenditureOrgId) chips.push({ keys: ['expenditureOrgId'], label: `ארגון מממן: ${nameOf(data.expenditureOrganizations, f.expenditureOrgId)}` });
  text('requesterName', 'מזמין');
  if (f.requesterUnitId) chips.push({ keys: ['requesterUnitId'], label: `יחידה: ${nameOf(data.organizationUnits, f.requesterUnitId, 'code')}` });
  text('creatorName', 'יוצר');
  text('maintenanceCode', 'קוד תחזוקנית');
  text('workOrder', 'פק"ע');
  text('sku', 'מק"ט');
  text('itemDescription', 'תיאור');
  text('manufacturerPartNumber', 'מק"ט יצרן/שרטוט');
  return chips;
};
