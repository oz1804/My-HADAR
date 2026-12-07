import data from '../data/data.json';

// ==========================================
// הזמנות מסגרת (BPA) - PO_HEADERS_ALL מסוג BLANKET ושורותיהן
// - פריט קטלוג שיש לו שורה בהזמנת מסגרת פעילה מסומן ("במסגרת"). השורה בסל לא משתנה בגללו.
// - שורת מסגרת מסוג שירות (בלי פריט) מוצגת בחיפוש כפריט. כשמוסיפים אותה לסל, השורה נוצרת
//   מהמסגרת: תיאור, יחידה, מחיר וספק מהמסגרת, נעולים, עם הפניה למסגרת (blanketPoHeaderId / LineId)
// ==========================================

const SERVICE = 'שירות';
const today = () => new Date().toISOString().slice(0, 10);
const indexBy = (rows) => Object.fromEntries((rows || []).map(r => [String(r.id), r]));
const SUPPLIERS = indexBy(data.suppliers);
const BUYERS = indexBy(data.buyers);

// מסגרת בתוקף: מאושרת, פתוחה, לא מבוטלת, והיום בין תאריך ההתחלה לסיום
export const isAgreementActive = (h, date = today()) =>
  h?.typeLookupCode === 'BLANKET' && h.authorizationStatus === 'APPROVED' && h.cancelFlag !== 'Y'
  && !['CLOSED', 'FINALLY CLOSED'].includes(h.closedCode)
  && (!h.startDate || h.startDate <= date) && (!h.endDate || h.endDate >= date);

const isLineOpen = (l) => l.cancelFlag !== 'Y' && !['CLOSED', 'FINALLY CLOSED'].includes(l.closedCode);

export const activeAgreements = (date = today()) => (data.purchaseOrders || []).filter(h => isAgreementActive(h, date));

// שורות פתוחות של מסגרות בתוקף, עם פרטי המסגרת
export const activeAgreementLines = (date = today()) => {
  const headers = indexBy(activeAgreements(date));
  return (data.purchaseOrderLines || [])
    .filter(l => headers[String(l.poHeaderId)] && isLineOpen(l))
    .map(l => ({ line: l, header: headers[String(l.poHeaderId)] }));
};

export const supplierName = (id) => SUPPLIERS[String(id)]?.name || '';

// המסגרות שהפריט כלול בהן (לסימון), לפי מספר מסגרת
export const agreementsForItem = (itemId) => (itemId == null ? [] : activeAgreementLines()
  .filter(({ line }) => String(line.itemId) === String(itemId))
  .map(({ line, header }) => ({
    poHeaderId: header.id,
    poNumber: header.poNumber,
    description: header.description,
    lineNum: line.lineNum,
    unitPrice: line.unitPrice,
    currency: header.currency || 'ILS',
    supplierName: supplierName(header.supplierId),
    endDate: header.endDate
  }))
  .sort((a, b) => String(a.poNumber).localeCompare(String(b.poNumber))));

// שורת מסגרת מסוג שירות כ"פריט" לחיפוש: מבנה דומה לפריט קטלוג (description, price, uom, currency)
export const BLANKET_SERVICE_PREFIX = 'bpa-';
export const blanketServiceItems = () => activeAgreementLines()
  .filter(({ line }) => line.lineType === SERVICE && !line.itemId)
  .map(({ line, header }) => ({
    id: `${BLANKET_SERVICE_PREFIX}${line.id}`,
    isBlanketService: true,
    poLineId: line.id,
    poHeaderId: header.id,
    poNumber: header.poNumber,
    agreementDescription: header.description,
    lineNum: line.lineNum,
    sku: '',
    description: line.itemDescription,
    uom: line.uom,
    price: line.unitPrice,
    currency: header.currency || 'ILS',
    supplierId: header.supplierId,
    supplierName: supplierName(header.supplierId),
    buyerId: header.buyerId,
    buyerName: BUYERS[String(header.buyerId)]?.name || '',
    endDate: header.endDate
  }));

export const findBlanketServiceItem = (id) => blanketServiceItems().find(s => s.id === String(id));

// מסגרות שמספרן מכיל את מה שהוקלד (לפחות 3 תווים, כדי שמספר קצר לא יתאים לכל מסגרת)
export const agreementsMatching = (query) => {
  const q = String(query || '').trim();
  if (q.length < 3) return [];
  return activeAgreements().filter(h => String(h.poNumber).includes(q));
};

// כמה שורות יש במסגרת (לתצוגה בהצעות החיפוש)
export const agreementLineCount = (poHeaderId) => activeAgreementLines().filter(({ header }) => header.id === poHeaderId).length;
