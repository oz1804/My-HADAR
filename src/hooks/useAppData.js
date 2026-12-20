import { useState, useEffect, useRef } from 'react';
import data from '../data/data.json';
import { validateCheckout, runScreen } from '../utils/validationEngine';
import { routingContext } from '../utils/validationScreens';
import { loadValidationRulesSync } from '../services/validationService';
import { isReqLineOnPo, requisitionHasPo } from '../utils/purchaseOrders';
import { applyDecision, getActionableSteps, stepRoleLabel, insertApproverAfterCurrent, isUserActive, userDisplayName } from '../utils/approvalEngine';
import { makeAction, appendActions } from '../utils/actionHistory';
import { clearCartRouting } from '../utils/cartRouting';
import { clearCheckoutHeader } from '../utils/checkoutDraft';
import { findBlanketServiceItem } from '../utils/blanketAgreements';
import { LIFECYCLE, OUTCOMES, queueRequisition, claimRequisition, finishProcessing, retryApprovalStart, canRetryApproval, demoRequestId } from '../utils/requisitionLifecycle';
import { nextHadarNumber, nextErpNumber, formatHadarNumber, requisitionRef } from '../utils/requisitionNumbers';
import { isDemoConcurrent } from '../services/stagingMonitorService';
import { GENERAL_CATEGORY_ID, defaultCategoryFor, withCategory } from '../utils/categories';
import { prepareNewCartLine, splitToastDetail } from '../utils/inheritedBudget';

// ==========================================
// הגדרות קבועות: סטטוסים ופעולות מותרות (State Machine)
// ==========================================
export const REQ_STATUS = {
  INCOMPLETE: 'INCOMPLETE',
  IN_PROCESS: 'IN PROCESS',
  REJECTED: 'REJECTED',
  APPROVED: 'APPROVED',
  RETURNED: 'RETURNED',
  CANCELLED: 'CANCELLED',
  // מחזור החיים עד EBS (טבלת ה-staging והקונקרנט) - ראו requisitionLifecycle.js
  RECEIVED: LIFECYCLE.RECEIVED,
  PROCESSING: LIFECYCLE.PROCESSING,
  ERROR: LIFECYCLE.ERROR,
  APPROVAL_NOT_STARTED: LIFECYCLE.APPROVAL_NOT_STARTED
};

// אילו פעולות מותרות בכל סטטוס (המסכים ישתמשו בזה כדי להחליט אילו כפתורים להציג)
export const REQ_STATUS_ACTIONS = {
  'INCOMPLETE': ['view', 'edit', 'copy', 'delete'],
  // בסבב: עריכה = משיכה מהסבב. מחיקה רק אחרי המשיכה (אפיון, סעיף 4.2)
  'IN PROCESS': ['view', 'edit', 'copy'],
  'REJECTED':   ['view', 'edit', 'copy', 'delete'],
  'APPROVED':   ['view', 'cancel', 'copy'],
  'RETURNED':   ['view', 'edit', 'cancel', 'copy'],
  'CANCELLED':  ['view', 'copy'],
  // נקלט: עדיין אפשר למשוך לעריכה או למחוק (רק כל עוד הקונקרנט לא לקח את הדרישה)
  'RECEIVED':   ['view', 'edit', 'copy', 'delete'],
  // בעיבוד / נוצרה והסבב לא הופעל: רק צפייה והעתקה. את הסבב מפעיל הקונקרנט מחדש, ובסוף התמיכה
  'PROCESSING': ['view', 'copy'],
  'ERROR':      ['view', 'edit', 'copy', 'delete'],
  'APPROVAL NOT STARTED': ['view', 'copy']
};

// ==========================================
// דרישה שאושרה והוחזרה מקניין (כמו ב-EBS):
// - השורות שאושרו נעולות: אי אפשר לערוך אותן, רק לבטל שורה שלא מקושרת להזמנה
// - אפשר להוסיף שורות חדשות, והדרישה כולה עוברת סבב אישורים מחדש
// - דרישה כזו לא נמחקת בשום סטטוס (גם אם הסבב החדש נדחה או נמשך)
// ==========================================
const APPROVED_STATUSES = ['APPROVED', 'RETURNED'];
export const isLineApproved = (req, line) =>
  !!line && (line.approvedFlag === 'Y' || (APPROVED_STATUSES.includes(req?.status) && line.approvedFlag !== 'N'));
export const hasApprovedLines = (req) => (req?.lines || []).some(l => isLineApproved(req, l));
// השורות הנעולות שמוצגות בסל לקריאה בלבד (מאושרות ולא מבוטלות)
export const lockedLinesOf = (req) => (req?.lines || []).filter(l => isLineApproved(req, l) && !isLineCancelled(l));

// סטטוס לשמירה בלי שליחה: דרישה שאושרה נשארת בסטטוס שלה (הוחזרה מקניין / נדחתה), אחרת טיוטה.
// דרישה שאושרה ונמצאת בדרך ל-EBS (או נכשלה שם) חוזרת ל"הוחזרה מקניין"
const SENT_STATUSES = ['IN PROCESS', 'RECEIVED', 'PROCESSING', 'ERROR', 'APPROVAL NOT STARTED'];
const draftStatusFor = (req) => {
  if (!isAmendment(req)) return REQ_STATUS.INCOMPLETE;
  return SENT_STATUSES.includes(req.status) ? REQ_STATUS.RETURNED : req.status;
};

// הפעולות המותרות לדרישה מסוימת: לפי הסטטוס, ובדרישה שאושרה - בלי מחיקה, ועם ביטול גם אחרי דחייה
// מזמין שלא יצר את הדרישה (viewerRole = 'REQUESTER'): רק צפייה והעתקה לסל (אפיון, סעיפים 2.3 ו-4.2)
export const REQUESTER_ONLY_ACTIONS = ['view', 'copy'];
export const getRequisitionActions = (req) => {
  const base = REQ_STATUS_ACTIONS[req?.status] || [];
  if (req?.viewerRole === 'REQUESTER') return base.filter(a => REQUESTER_ONLY_ACTIONS.includes(a));
  if (!hasApprovedLines(req)) return base;
  const actions = base.filter(a => a !== 'delete');
  return req.status === REQ_STATUS.REJECTED ? [...actions, 'cancel'] : actions;
};
// אפשר להעביר דרישה (עדיף) או סטטוס
export const canDoAction = (reqOrStatus, action) =>
  (typeof reqOrStatus === 'object' && reqOrStatus !== null ? getRequisitionActions(reqOrStatus) : (REQ_STATUS_ACTIONS[reqOrStatus] || [])).includes(action);
// "עריכה" של דרישה שאושרה היא הוספת שורות
export const isAmendment = (req) => hasApprovedLines(req);

// ==========================================
// ביטול דרישה / שורת דרישה (כמו ב-EBS):
// - דרישה שאחת מהשורות שלה מקושרת להזמנה - אי אפשר לבטל
// - שורה בודדת - אפשר לבטל רק אם אין לה הזמנה
// - ביטול השורה הפעילה האחרונה מבטל את הדרישה כולה
// ==========================================
export const isLineCancelled = (line) => line?.cancelFlag === 'Y';
export const activeLines = (req) => (req?.lines || []).filter(l => !isLineCancelled(l));

export const canCancelRequisition = (req) => !!req && canDoAction(req, 'cancel') && !requisitionHasPo(req);
export const canCancelRequisitionLine = (req, line) =>
  !!req && !!line && canDoAction(req, 'cancel') && !isLineCancelled(line) && !isReqLineOnPo(req, line);

// סכום הדרישה: שורות פעילות בלבד. בדרישה שכל שורותיה בוטלו - הסכום המקורי (לתיעוד)
const lineAmount = (l) => (Number(l.unitPrice) || 0) * (Number(l.quantity) || 0) * (Number(l.rate) || 1);
export const computeRequisitionTotal = (lines = []) => {
  const active = lines.filter(l => !isLineCancelled(l));
  return (active.length ? active : lines).reduce((sum, l) => sum + lineAmount(l), 0);
};

// --- פונקציות עזר טהורות (ללא סטייט) ---

// הרכבת הדרישות מהטבלאות הנפרדות ב-data.json (כותרת / שורות / חלוקות) למבנה המקונן שהמערכת עובדת איתו
const buildSeedRequisitions = () => {
  const distsByLine = {};
  (data.requisitionDistributions || []).forEach(d => {
    (distsByLine[d.requisitionLineId] = distsByLine[d.requisitionLineId] || []).push(d);
  });
  const linesByReq = {};
  (data.requisitionLines || []).forEach(l => {
    (linesByReq[l.requisitionId] = linesByReq[l.requisitionId] || []).push({ ...l, distributions: distsByLine[l.id] || [] });
  });
  return (data.requisitions || []).map(r => ({
    ...r,
    header: { description: r.description, justification: r.justification || '', buyerNotes: r.buyerNotes || '' },
    // דרישה שאושרה (או הוחזרה מקניין אחרי אישור) - כל השורות שלה מאושרות
    lines: (linesByReq[r.id] || []).sort((a, b) => a.lineNumber - b.lineNumber)
      .map(l => (APPROVED_STATUSES.includes(r.status) ? { ...l, approvedFlag: 'Y' } : l))
  }));
};

// דרישה מהנתונים הסטטיים שנוספה אחרי שכבר נשמרו דרישות בדפדפן - מקבלת מספר פנוי (ומזהי שורות וחלוקות בהתאם)
const withNewId = (req, id, list = []) => ({
  ...req,
  id,
  hadarNumber: nextHadarNumber(list),
  requisitionNumber: req.requisitionNumber && !list.some(r => String(r.requisitionNumber) === String(req.requisitionNumber))
    ? req.requisitionNumber
    : (req.requisitionNumber ? nextErpNumber(list) : null),
  lines: req.lines.map(l => ({
    ...l,
    id: id * 1000 + l.lineNumber,
    requisitionId: id,
    distributions: (l.distributions || []).map((d, i) => ({ ...d, id: (id * 1000 + l.lineNumber) * 100 + i + 1, requisitionLineId: id * 1000 + l.lineNumber }))
  }))
});

// טעינת דרישות מה-LocalStorage (או מהנתונים הסטטיים בהפעלה ראשונה) + המרת סטטוס ישן 'Draft' ל-INCOMPLETE
// דרישות חדשות בנתונים הסטטיים (מזוהות לפי תיאור ותאריך יצירה) מצטרפות גם לרשימה שכבר שמורה
const loadStoredRequisitions = () => {
  const stored = localStorage.getItem('appRequisitions');
  const seed = buildSeedRequisitions();
  let list = stored ? JSON.parse(stored) : seed;
  if (stored) {
    const seedKey = (r) => `${r.header?.description ?? r.description}|${r.creationDate}`;
    seed.filter(r => !list.some(x => seedKey(x) === seedKey(r))).forEach(r => {
      list = [...list, list.some(x => x.id === r.id) ? withNewId(r, getNextRequisitionId(list), list) : r];
    });
  }
  // דרישה שנשמרה לפני שנוסף מספר הד"ר - מקבלת את המזהה שלה כמספר
  return list.map(r => {
    // דרישה שנשמרה לפני שנוספו קטגוריות - כל שורה מקבלת את הקטגוריה של הפריט, או הכללית
    const withNumber = r.hadarNumber == null ? { ...r, hadarNumber: r.id } : r;
    const migrated = (withNumber.lines || []).some(l => l.categoryId == null)
      ? { ...withNumber, lines: withNumber.lines.map(withCategory) }
      : withNumber;
    const healed = withStepApprovers(migrated);
    return healed.status === 'Draft' ? { ...healed, status: REQ_STATUS.INCOMPLETE } : healed;
  });
};

// צעד "ממונה ישיר" שנשמר בלי userId (בנתוני הדמו הישנים) - המאשר נלקח מהמזהה של הצעד (supervisor-5 -> 5),
// אחרת אף אחד לא יכול לאשר את הדרישה והיא לא מופיעה ב"ממתינים לאישורך"
const withStepApprovers = (req) => {
  const steps = req.routingSteps || [];
  if (!steps.some(s => s.userId == null && /^supervisor-\d+$/.test(String(s.id)))) return req;
  return {
    ...req,
    routingSteps: steps.map(s => (s.userId == null && /^supervisor-\d+$/.test(String(s.id))
      ? { ...s, kind: s.kind || 'USER', userId: Number(String(s.id).split('-')[1]) }
      : s))
  };
};

const getNextRequisitionId = (list) => (list.length > 0 ? Math.max(...list.map(r => r.id)) + 1 : 1);

// בניית אובייקט דרישה מלא משורות העגלה (משמש גם לדרישה חדשה וגם לעדכון דרישה קיימת)
// preservedLines: שורות קיימות שנשמרות כמו שהן (מאושרות ומבוטלות בדרישה שאושרה), עם המזהים והמספרים שלהן,
// כדי שהקישור להזמנות ולשריון לא ישבר. השורות החדשות ממוספרות אחריהן.
const buildRequisition = ({ id, hadarNumber, requisitionNumber, creationDate, headerData, lines, status, routingSteps, creatorId, actionHistory, staging, preservedLines = [] }) => {
  const now = new Date().toISOString();
  const firstNumber = preservedLines.reduce((m, l) => Math.max(m, Number(l.lineNumber) || 0), 0);

  const formattedNewLines = lines.map(withCategory).map((line, idx) => {
    const lIndex = firstNumber + idx;
    const lineId = id * 1000 + (lIndex + 1);
    const catalogItem = line.itemId ? data.catalogItems.find(i => String(i.id) === String(line.itemId)) : null;
    return {
      ...line, // שומרים את כל השדות (למשל foreignUnitPrice) כדי שלא ילכו לאיבוד בהעתקה/עריכה
      id: lineId,
      requisitionId: id,
      lineNumber: lIndex + 1,
      itemId: line.itemId ? Number(line.itemId) : null,
      sku: line.sku || catalogItem?.sku || 'פריט חופשי', // התיקון: המק"ט נשמר בדרישה
      quantity: Number(line.quantity),
      unitPrice: Number(line.unitPrice),
      currency: line.currency || 'ILS',
      rate: Number(line.rate) || 1,
      inventoryOrg: line.inventoryOrg ? Number(line.inventoryOrg) : null,
      subInventory: line.subInventory || '',
      requester: line.requester ? Number(line.requester) : null,
      serviceApprover: line.serviceApprover ? Number(line.serviceApprover) : null,
      supplier: line.supplier ? Number(line.supplier) : null,
      categoryId: line.categoryId ? Number(line.categoryId) : null,
      distributions: (line.distributions || []).map((dist, dIndex) => ({
        ...dist,
        id: lineId * 100 + (dIndex + 1),
        requisitionLineId: lineId,
        quantity: Number(dist.quantity),
        percentage: Number(dist.percentage),
        projectId: dist.projectId ? Number(dist.projectId) : null,
        taskId: dist.taskId ? Number(dist.taskId) : null,
        expenditureTypeId: dist.expenditureTypeId ? Number(dist.expenditureTypeId) : null,
        expenditureOrgId: dist.expenditureOrgId ? Number(dist.expenditureOrgId) : null,
        functionalAmount: Number(dist.functionalAmount)
      }))
    };
  });
  const formattedLines = [...preservedLines, ...formattedNewLines].sort((a, b) => a.lineNumber - b.lineNumber);

  return {
    id,
    hadarNumber: hadarNumber ?? id,
    // מספר ה-ERP ניתן רק כשהדרישה נוצרה ב-EBS
    requisitionNumber: requisitionNumber != null && requisitionNumber !== '' ? String(requisitionNumber) : null,
    description: headerData?.description || '',
    header: headerData || {}, // שמירת כל נתוני הכותרת לצורך שחזור בעריכה
    creationDate: creationDate || now,
    lastUpdateDate: now,
    creatorId,
    total: computeRequisitionTotal(formattedLines),
    status,
    routingSteps: routingSteps || [],
    actionHistory: actionHistory || [],
    ...(staging ? { staging } : {}),
    lines: formattedLines
  };
};

// המרת שורת דרישה שמורה בחזרה לשורת עגלה (מזהים חדשים כדי למנוע התנגשויות)
const requisitionLineToCartLine = (line, idx) => {
  const newLineId = Date.now() + idx + Math.random();
  // eslint-disable-next-line no-unused-vars
  const { requisitionId, cancelFlag, cancelDate, approvedFlag, ...rest } = line;
  return {
    ...rest,
    id: newLineId,
    lineNumber: idx + 1,
    distributions: (line.distributions || []).map((dist, dIdx) => {
      // eslint-disable-next-line no-unused-vars
      const { requisitionLineId, ...distRest } = dist;
      return {
        ...distRest,
        id: newLineId + (dIdx + 1) / 1000,
        projectId: dist.projectId ?? '',
        taskId: dist.taskId ?? '',
        expenditureTypeId: dist.expenditureTypeId ?? '',
        expenditureOrgId: dist.expenditureOrgId ?? ''
      };
    })
  };
};

// ==========================================
// הקונקרנט בדמו: בפועל תוכנית ב-EBS שקוראת את טבלת ה-staging. כאן הוא רץ בדפדפן,
// רק כשהשירות requisitionStaging על נתוני הדמו (מול ה-API הסטטוסים מגיעים מהשרת והוא לא רץ כלל):
// - אוטומטית: כמה שניות אחרי השליחה, תמיד בהצלחה (אפשר לכבות בכלי "קונקרנט (דמו)" במנהל המערכת)
// - מהכלי במנהל המערכת: עם תוצאה לכל דרישה (הצלחה / שגיאה / הסבב לא הופעל), כולל ניסיון חוזר להפעלת סבב
// הריצה בשני שלבים, כמו בקונקרנט: לוקח את כל מה שב"נקלט" (בעיבוד), ואחרי רגע מסיים כל רשומה
// ==========================================
const DEMO_CONCURRENT_KEY = 'appDemoConcurrent';
// autoOutcome: התוצאה של הריצה האוטומטית (success / error / approvalFail) - כדי להציג גם את מסכי השגיאה
const DEMO_CONCURRENT_DEFAULTS = { auto: true, delaySec: 4, autoOutcome: 'success' };
const PROCESSING_MS = 1200;
let demoRunSeq = 0;

const loadDemoConcurrent = () => {
  try { return { ...DEMO_CONCURRENT_DEFAULTS, ...(JSON.parse(localStorage.getItem(DEMO_CONCURRENT_KEY)) || {}) }; } catch { return DEMO_CONCURRENT_DEFAULTS; }
};

// כמה זמן עד הריצה האוטומטית הבאה: delaySec שניות אחרי השליחה המוקדמת מבין הדרישות שבתור
const msUntilDue = (queued, delaySec) => {
  const now = Date.now();
  const first = Math.min(...queued.map(r => Date.parse(r.staging?.submittedAt || r.lastUpdateDate) || now));
  return Math.max(0, first + (Number(delaySec) || 0) * 1000 - now);
};

const writeRequisitions = (setRequisitions, fn) => setRequisitions(prev => {
  const next = fn(prev);
  localStorage.setItem('appRequisitions', JSON.stringify(next));
  return next;
});

// outcomes / approvalOutcomes: { [requisitionId]: 'success' | 'error' | 'approvalFail' }. ברירת המחדל: הצלחה
const runDemoConcurrent = (setRequisitions, { outcomes = {}, approvalOutcomes = {}, retryApproval = true } = {}) => new Promise(resolve => {
  demoRunSeq += 1;
  const requestId = demoRequestId((Date.now() % 9000) * 10 + demoRunSeq);
  const claimed = new Set();
  writeRequisitions(setRequisitions, prev => prev.map(r => {
    const taken = claimRequisition(r, requestId);
    if (taken) claimed.add(r.id);
    return taken || r;
  }));

  setTimeout(() => {
    const summary = { requestId, taken: 0, created: 0, errors: 0, approvalFailed: 0, approvalRetried: 0, approvalStarted: 0 };
    writeRequisitions(setRequisitions, prev => {
      const s = { requestId, taken: claimed.size, created: 0, errors: 0, approvalFailed: 0, approvalRetried: 0, approvalStarted: 0 };
      // ניסיון חוזר להפעלת סבב: רק לדרישות שכבר היו "הסבב לא הופעל" לפני הריצה הזו
      const retryIds = retryApproval ? prev.filter(canRetryApproval).map(r => r.id) : [];
      let list = prev;
      const put = (u) => { list = list.map(x => (x.id === u.id ? u : x)); };
      prev.forEach(r => {
        if (claimed.has(r.id) && r.status === LIFECYCLE.PROCESSING) {
          const outcome = outcomes[r.id] || OUTCOMES.SUCCESS;
          const done = finishProcessing(r, outcome, { erpNumber: nextErpNumber(list) });
          if (!done) return;
          put(done);
          if (outcome === OUTCOMES.ERROR) s.errors += 1;
          else if (outcome === OUTCOMES.APPROVAL_FAIL) s.approvalFailed += 1;
          else s.created += 1;
        } else if (retryIds.includes(r.id)) {
          const done = retryApprovalStart(r, approvalOutcomes[r.id] || OUTCOMES.SUCCESS);
          if (!done) return;
          put(done);
          s.approvalRetried += 1;
          if (done.status === REQ_STATUS.IN_PROCESS) s.approvalStarted += 1;
        }
      });
      Object.assign(summary, s);
      return list;
    });
    // התקציב נבדק ומשוריין ב-EBS (לא בהד"ר) - אין מה לשחרר כאן
    setTimeout(() => {
      resolve(summary);
    }, 0);
  }, PROCESSING_MS);
});

export function useAppData(currentUser, showToast, handleNavigate, setShowOrgPrompt) {
  
  // ==========================================
  // 1. סטייטים גלובליים (העדפות)
  // ==========================================
  const [globalOrg, setGlobalOrg] = useState(''); 
  const [globalDestType, setGlobalDestType] = useState('Expense');
  const [globalSubInv, setGlobalSubInv] = useState(''); 
  const [globalProject, setGlobalProject] = useState('');
  const [globalTask, setGlobalTask] = useState('');
  const [globalExpType, setGlobalExpType] = useState('');
  const [globalExpOrg, setGlobalExpOrg] = useState('');

  // ==========================================
  // 2. פריטים מועדפים
  // ==========================================
  const [favoriteItems, setFavoriteItems] = useState([]);
  const [favoriteNonCatalogItems, setFavoriteNonCatalogItems] = useState([]);

  // ==========================================
  // 3. עגלת קניות ודרישות
  // ==========================================
  const [cartLines, setCartLines] = useState([]);
  const [requisitions, setRequisitions] = useState(loadStoredRequisitions);

  // ה-ID של הדרישה שנמצאת כרגע בעריכה בסל. null = סל של דרישה חדשה.
  const [editingRequisitionId, setEditingRequisitionIdState] = useState(null);

  // ==========================================
  // 4. Effects: טעינת נתונים
  // ==========================================
  useEffect(() => {
    if (currentUser) {
      const storedCarts = JSON.parse(localStorage.getItem('appCarts')) || {};
      if (storedCarts[currentUser.id]) {
        setCartLines(storedCarts[currentUser.id].map(withCategory));
      } else {
        const userFromData = data.users.find(u => String(u.id) === String(currentUser.id) || u.username === currentUser.username);
        setCartLines((userFromData && userFromData.cart) ? userFromData.cart.map(withCategory) : []);
      }

      // שחזור מצב עריכה (כדי שרענון דף לא יגרום לשמירה כדרישה כפולה)
      const storedEditing = JSON.parse(localStorage.getItem('appEditingRequisition')) || {};
      setEditingRequisitionIdState(storedEditing[currentUser.id] ?? null);
    }
  }, [currentUser]);

  useEffect(() => {
    if (currentUser) {
      const storedPrefs = JSON.parse(localStorage.getItem('appPreferences')) || {};
      const userPrefs = storedPrefs[currentUser.id] || {};
      const userFromData = data.users.find(u => String(u.id) === String(currentUser.id));
      const initialPrefs = userFromData?.preferences; 

      const isOldSave = !('defaultProject' in userPrefs);
      const hasNoLocalPrefs = Object.keys(userPrefs).length === 0;

      let activeOrg = userPrefs.defaultOrg || '';
      let activeDest = userPrefs.defaultDest || 'Expense';
      let activeSubInv = userPrefs.defaultSubInv || '';
      let activeProject = userPrefs.defaultProject || '';
      let activeTask = userPrefs.defaultTask || '';
      let activeExpType = userPrefs.defaultExpType || '';
      let activeExpOrg = userPrefs.defaultExpOrg || '';

      if ((hasNoLocalPrefs || isOldSave) && initialPrefs) {
        activeOrg = activeOrg || initialPrefs.defaultOrg || '';
        activeDest = activeDest || initialPrefs.defaultDest || 'Expense';
        activeSubInv = activeSubInv || initialPrefs.defaultSubInv || '';
        activeProject = activeProject || initialPrefs.defaultProject || '';
        activeTask = activeTask || initialPrefs.defaultTask || '';
        activeExpType = activeExpType || initialPrefs.defaultExpType || '';
        activeExpOrg = activeExpOrg || initialPrefs.defaultExpOrg || '';
      }

      setGlobalOrg(activeOrg);
      setGlobalDestType(activeDest);
      setGlobalSubInv(activeSubInv);
      setGlobalProject(activeProject);
      setGlobalTask(activeTask);
      setGlobalExpType(activeExpType);
      setGlobalExpOrg(activeExpOrg);

      setFavoriteItems(userPrefs.favoriteItems || []);
      setFavoriteNonCatalogItems(userPrefs.favoriteNonCatalogItems || []);

      if (activeOrg === '') {
        setTimeout(() => setShowOrgPrompt(true), 300);
      } else {
        setShowOrgPrompt(false);
      }

      storedPrefs[currentUser.id] = {
        ...(storedPrefs[currentUser.id] || {}),
        defaultOrg: activeOrg,
        defaultDest: activeDest,
        defaultSubInv: activeSubInv,
        defaultProject: activeProject,
        defaultTask: activeTask,
        defaultExpType: activeExpType,
        defaultExpOrg: activeExpOrg
      };
      localStorage.setItem('appPreferences', JSON.stringify(storedPrefs));
    }
  }, [currentUser, setShowOrgPrompt]);

  // ==========================================
  // 5. פעולות - העדפות משתמש
  // ==========================================
  const updateUserPref = (key, value) => {
    if (!currentUser) return;
    const storedPrefs = JSON.parse(localStorage.getItem('appPreferences')) || {};
    storedPrefs[currentUser.id] = {
      ...storedPrefs[currentUser.id],
      [key]: value
    };
    localStorage.setItem('appPreferences', JSON.stringify(storedPrefs));
  };

  const handleSetGlobalOrg = (v) => { setGlobalOrg(v); updateUserPref('defaultOrg', v); };
  const handleSetGlobalDestType = (v) => { setGlobalDestType(v); updateUserPref('defaultDest', v); };
  const handleSetGlobalSubInv = (v) => { setGlobalSubInv(v); updateUserPref('defaultSubInv', v); };
  const handleSetGlobalProject = (v) => { setGlobalProject(v); updateUserPref('defaultProject', v); };
  const handleSetGlobalTask = (v) => { setGlobalTask(v); updateUserPref('defaultTask', v); };
  const handleSetGlobalExpType = (v) => { setGlobalExpType(v); updateUserPref('defaultExpType', v); };
  const handleSetGlobalExpOrg = (v) => { setGlobalExpOrg(v); updateUserPref('defaultExpOrg', v); };

  // ==========================================
  // 6. פעולות - מועדפים
  // ==========================================
  const toggleFavorite = (itemId) => {
    if (!currentUser) return;
    setFavoriteItems(prev => {
      let newFavorites;
      if (prev.includes(itemId)) {
        newFavorites = prev.filter(id => id !== itemId);
        showToast('הפריט הוסר מהמועדפים');
      } else {
        newFavorites = [...prev, itemId];
        showToast('הפריט נוסף למועדפים בהצלחה!');
      }
      const storedPrefs = JSON.parse(localStorage.getItem('appPreferences')) || {};
      storedPrefs[currentUser.id] = { ...(storedPrefs[currentUser.id] || {}), favoriteItems: newFavorites };
      localStorage.setItem('appPreferences', JSON.stringify(storedPrefs));
      return newFavorites;
    });
  };

  const handleSaveNonCatalogFavorite = (itemData) => {
    if (!currentUser) return;
    setFavoriteNonCatalogItems(prev => {
      const newFavs = [...prev, itemData];
      const storedPrefs = JSON.parse(localStorage.getItem('appPreferences')) || {};
      storedPrefs[currentUser.id] = { ...(storedPrefs[currentUser.id] || {}), favoriteNonCatalogItems: newFavs };
      localStorage.setItem('appPreferences', JSON.stringify(storedPrefs));
      return newFavs;
    });
    showToast('תבנית פריט חופשי נשמרה במועדפים בהצלחה!');
  };

  const handleRemoveNonCatalogFavorite = (itemId) => {
    if (!currentUser) return;
    setFavoriteNonCatalogItems(prev => {
      const newFavs = prev.filter(item => item.id !== itemId);
      const storedPrefs = JSON.parse(localStorage.getItem('appPreferences')) || {};
      storedPrefs[currentUser.id] = { ...(storedPrefs[currentUser.id] || {}), favoriteNonCatalogItems: newFavs };
      localStorage.setItem('appPreferences', JSON.stringify(storedPrefs));
      return newFavs;
    });
    showToast('הפריט החופשי הוסר מהמועדפים');
  };

  // ==========================================
  // 7. פעולות - עגלה (Cart)
  // ==========================================
  const updateCartAndSave = (updaterFn) => {
    setCartLines(prev => {
      const newCart = typeof updaterFn === 'function' ? updaterFn(prev) : updaterFn;
      // סל ריק (שליחה, ריקון, מחיקת כל השורות) - גם סבב המאשרים שנשמר לסל נמחק
      if (currentUser && newCart.length === 0) { clearCartRouting(currentUser.id); clearCheckoutHeader(currentUser.id); }
      if (currentUser) {
        const storedCarts = JSON.parse(localStorage.getItem('appCarts')) || {};
        storedCarts[currentUser.id] = newCart;
        localStorage.setItem('appCarts', JSON.stringify(storedCarts));
      }
      return newCart;
    });
  };

  // השורות כפי שנערכו במסך הסל (כמויות, חלוקות, ארגון, תאריכים...) נשמרות בסל וב-localStorage,
  // כדי שלא יאבדו ביציאה מהמסך או ברענון. שורות זהות - בלי שמירה (מונע לולאה בין הסל למסך)
  const syncCartLines = (lines) => {
    if (!Array.isArray(lines) || lines.length === 0) return;
    updateCartAndSave(prev => (JSON.stringify(prev) === JSON.stringify(lines) ? prev : lines));
  };

  // שמירת מצב העריכה גם ב-LocalStorage (לכל משתמש בנפרד)
  const setEditingRequisitionId = (reqId) => {
    setEditingRequisitionIdState(reqId);
    if (currentUser) {
      const stored = JSON.parse(localStorage.getItem('appEditingRequisition')) || {};
      stored[currentUser.id] = reqId;
      localStorage.setItem('appEditingRequisition', JSON.stringify(stored));
    }
  };

  const updateLineQty = (lineId, newQty) => {
    updateCartAndSave(prev => {
      if (newQty === 0) return prev.filter(line => line.id !== lineId);
      return prev.map(line => {
        if (line.id !== lineId) return line;
        const updatedLine = { ...line, quantity: newQty };
        if (updatedLine.distributions && updatedLine.distributions.length === 1) {
          updatedLine.distributions = [{
            ...updatedLine.distributions[0],
            quantity: newQty,
            functionalAmount: newQty * (updatedLine.unitPrice || 0) * (updatedLine.distributions[0].rate || 1)
          }];
        }
        return updatedLine;
      });
    });
  };

  // ריקון הסל ויציאה ממצב עריכה
  const clearCart = () => {
    updateCartAndSave([]);
    setEditingRequisitionId(null);
  };

  const addNewLine = (itemId, initialQty = 1, customDate = null) => {
    const catalogItem = data.catalogItems.find(i => String(i.id) === String(itemId));
    const d = new Date(); d.setMonth(d.getMonth() + 1);
    const price = catalogItem.price || 0;

    const newLine = {
      id: Date.now(),
      lineNumber: cartLines.length + 1,
      lineType: "טובין",
      destinationType: globalDestType,
      itemId: catalogItem.id,
      sku: catalogItem.sku,
      itemDescription: catalogItem.description,
      categoryId: defaultCategoryFor({ itemId: catalogItem.id }),   // הקטגוריה של הפריט
      quantity: initialQty, 
      uom: catalogItem.uom || "EA",
      unitPrice: price,
      needByDate: customDate || d.toISOString().split('T')[0], 
      inventoryOrg: globalOrg || null,   // ארגון המלאי מברירות המחדל של המשתמש (גם בשורת הוצאה)
      subInventory: globalDestType === 'Expense' ? "" : globalSubInv, 
      buyer: "",
      requester: currentUser.id,   // המזמין כברירת מחדל: המשתמש שמוסיף את הפריט
      serviceApprover: "",
      qualityRequirement: "לא נדרשת ביקורת",
      justification: "",
      buyerNotes: "",
      distributions: [{
        id: Date.now() + 1, 
        quantity: initialQty, 
        percentage: 100, 
        currency: 'ILS', 
        exchangeDate: '', 
        rate: 1, 
        functionalAmount: price * initialQty, 
        projectId: globalProject, 
        taskId: globalTask, 
        expenditureTypeId: globalDestType === 'Inventory' ? '' : globalExpType, 
        expenditureOrgId: globalDestType === 'Inventory' ? '' : globalExpOrg 
      }]
    };
    // סעיף תקציבי: מהשורה הקיימת בסל עם חלוקה אחת, אם יש (לפני ברירות המחדל של המשתמש)
    const splitDetail = splitToastDetail(cartLinesRef.current);   // השורה הקודמת מפוצלת? (לשורה נוספת בהודעה)
    updateCartAndSave(prev => [...prev, prepareNewCartLine(newLine, prev, lockedLinesRef.current)]);
    showToast(editingRequisition ? `הפריט נוסף לדרישה ${editingRef}` : 'הפריט נוסף לסל בהצלחה!', 'success', splitDetail);
  };

  const handleAddToCartItem = (itemId, quantity) => {
    const existingLine = cartLines.find(line => String(line.itemId) === String(itemId));
    if (existingLine) {
      updateLineQty(existingLine.id, existingLine.quantity + quantity);
      showToast(editingRequisition ? `כמות הפריט עודכנה בדרישה ${editingRef}` : 'כמות הפריט עודכנה בסל בהצלחה!');
    } else {
      addNewLine(itemId, quantity); 
    }
  };

  const handleQuickOrderItem = (itemId, quantity) => {
    handleAddToCartItem(itemId, quantity);
    handleNavigate('checkout');
  };

  // שורת שירות מהזמנת מסגרת: תיאור, יחידה, מחיר, ספק וקניין מהמסגרת (נעולים בסל), עם הפניה למסגרת.
  // כמו ב-EBS: PO_REQUISITION_LINES_ALL.DOCUMENT_TYPE_CODE = 'BLANKET' + BLANKET_PO_HEADER_ID / BLANKET_PO_LINE_NUM
  const handleAddBlanketService = (entryId, quantity = 1) => {
    const entry = findBlanketServiceItem(entryId);
    if (!entry) return;
    const existing = cartLines.find(l => String(l.blanketPoLineId) === String(entry.poLineId));
    if (existing) {
      updateLineQty(existing.id, existing.quantity + quantity);
      showToast(editingRequisition ? `הכמות עודכנה בדרישה ${editingRef}` : 'הכמות עודכנה בסל בהצלחה!');
      return;
    }
    const d = new Date(); d.setMonth(d.getMonth() + 1);
    const newLine = {
      id: Date.now(),
      lineNumber: cartLines.length + 1,
      lineType: 'שירות',
      destinationType: 'Expense',
      itemId: null,
      sku: '',
      itemDescription: entry.description,
      quantity,
      uom: entry.uom,
      unitPrice: entry.price,
      currency: entry.currency,
      exchangeDate: '',
      rate: 1,
      needByDate: d.toISOString().split('T')[0],
      inventoryOrg: globalOrg || null,   // ארגון המלאי מברירות המחדל של המשתמש
      subInventory: '',
      buyer: entry.buyerId || '',
      requester: currentUser.id,
      serviceApprover: currentUser.id,   // שורת שירות: המזמין הוא מאשר השירות כברירת מחדל
      supplier: entry.supplierId,
      documentTypeCode: 'BLANKET',
      blanketPoHeaderId: entry.poHeaderId,
      blanketPoLineId: entry.poLineId,
      categoryId: defaultCategoryFor({ blanketPoLineId: entry.poLineId }),   // של שורת ההסכם, או הכללית
      blanketPoNumber: entry.poNumber,
      blanketLineNum: entry.lineNum,
      qualityRequirement: "לא נדרשת ביקורת",
      justification: "",
      buyerNotes: "",
      distributions: [{
        id: Date.now() + 1,
        quantity,
        percentage: 100,
        currency: entry.currency,
        exchangeDate: '',
        rate: 1,
        functionalAmount: entry.price * quantity,
        projectId: globalProject,
        taskId: globalTask,
        expenditureTypeId: globalExpType,
        expenditureOrgId: globalExpOrg
      }]
    };
    // סעיף תקציבי: מהשורה הקיימת בסל עם חלוקה אחת, אם יש (לפני ברירות המחדל של המשתמש)
    const splitDetail = splitToastDetail(cartLinesRef.current);   // השורה הקודמת מפוצלת? (לשורה נוספת בהודעה)
    updateCartAndSave(prev => [...prev, prepareNewCartLine(newLine, prev, lockedLinesRef.current)]);
    showToast(editingRequisition ? `השירות נוסף לדרישה ${editingRef}` : 'השירות מהזמנת המסגרת נוסף לסל!', 'success', splitDetail);
  };

  const handleQuickOrderBlanketService = (entryId, quantity) => {
    handleAddBlanketService(entryId, quantity);
    handleNavigate('checkout');
  };

  const addNonCatalogLine = (lineData) => {
    const d = new Date(); d.setMonth(d.getMonth() + 1);
    const rate = lineData.rate || 1;

    const newLine = {
      id: Date.now(),
      lineNumber: cartLines.length + 1,
      lineType: lineData.lineType,
      destinationType: lineData.destinationType,
      itemId: null,
      sku: "פריט חופשי",
      itemDescription: lineData.description,
      categoryId: lineData.categoryId || GENERAL_CATEGORY_ID,   // נבחרה בטופס (ברירת מחדל: כללית)
      quantity: lineData.quantity,
      uom: lineData.uom,
      unitPrice: lineData.unitPrice,
      currency: lineData.currency,
      exchangeDate: lineData.exchangeDate,
      rate: rate,
      needByDate: d.toISOString().split('T')[0], 
      inventoryOrg: lineData.inventoryOrg || globalOrg || null,   // מהטופס, ואם לא נבחר - מברירות המחדל של המשתמש
      subInventory: lineData.subInventory || "", 
      buyer: lineData.buyer || "",
      requester: lineData.requester || currentUser.id,
      // שורת שירות בלי מאשר: המזמין הוא מאשר השירות
      serviceApprover: lineData.lineType === 'שירות' ? (lineData.serviceApprover || lineData.requester || currentUser.id) : "",
      qualityRequirement: "לא נדרשת ביקורת",
      justification: "",
      buyerNotes: "",
      distributions: [{
        id: Date.now() + 1, 
        quantity: lineData.quantity, 
        percentage: 100, 
        currency: lineData.currency, 
        exchangeDate: lineData.exchangeDate, 
        rate: rate, 
        functionalAmount: lineData.unitPrice * lineData.quantity * rate,
        projectId: globalProject, 
        taskId: globalTask, 
        expenditureTypeId: lineData.destinationType === 'Inventory' ? '' : globalExpType, 
        expenditureOrgId: lineData.destinationType === 'Inventory' ? '' : globalExpOrg 
      }]
    };
    // סעיף תקציבי: מהשורה הקיימת בסל עם חלוקה אחת, אם יש (לפני ברירות המחדל של המשתמש)
    const splitDetail = splitToastDetail(cartLinesRef.current);   // השורה הקודמת מפוצלת? (לשורה נוספת בהודעה)
    updateCartAndSave(prev => [...prev, prepareNewCartLine(newLine, prev, lockedLinesRef.current)]);
    showToast(editingRequisition ? `פריט חופשי נוסף לדרישה ${editingRef}` : 'פריט חופשי נוסף לסל בהצלחה!', 'success', splitDetail);
  };

  const handleQuickOrderNonCatalog = (lineData) => {
    addNonCatalogLine(lineData);
    handleNavigate('checkout');
  };

  // שורה שנוספה מתוך מסך ה-Checkout (הוספה מהירה) - כולל חישוב סכום לכל שורת חלוקה
  const addCheckoutLine = (newLineData) => {
    const rate = newLineData.rate || 1;
    const newLine = {
      ...newLineData,
      id: Date.now(),
      subInventory: newLineData.subInventory || "",
      rate,
      distributions: (newLineData.distributions || []).map(d => ({
        ...d,
        id: d.id || Date.now() + Math.random(),
        functionalAmount: (newLineData.unitPrice || 0) * d.quantity * rate
      }))
    };
    // הוספה מהירה בסל: הסעיף כבר נבחר בטופס - רק סימון הרמז אם השורה הקודמת מפוצלת
    updateCartAndSave(prev => [...prev, { ...prepareNewCartLine(withCategory(newLine), prev, [], { inheritBudget: false }), lineNumber: prev.length + 1 }]);
    showToast('השורה נוספה לסל בהצלחה!');
  };

  // ==========================================
  // 8. פעולות - ניהול דרישות (My Requisitions)
  // ==========================================

  // שמירת רשימת הדרישות לסטייט ול-LocalStorage בפעולה אחת
  const persistRequisitions = (list) => {
    setRequisitions(list);
    localStorage.setItem('appRequisitions', JSON.stringify(list));
  };

  // עדכון דרישה אחת על בסיס המצב העדכני (לפעולות שמסתיימות אחרי קריאה אסינכרונית לשירות)
  const patchRequisition = (reqId, fn) => {
    setRequisitions(prev => {
      const next = prev.map(r => (r.id === reqId ? fn(r) : r));
      localStorage.setItem('appRequisitions', JSON.stringify(next));
      return next;
    });
  };


  // "הדרישות שלי": דרישות שהמשתמש יצר, וגם דרישות שבהן הוא המזמין ומישהו אחר יצר (מהחדשה לישנה).
  // בדרישה של מזמין (viewerRole = 'REQUESTER') מותרות רק צפייה והעתקה לסל
  const isCreatorOf = (req) => !!req && !!currentUser && String(req.creatorId) === String(currentUser.id);
  const isRequesterOf = (req) => !!currentUser && (req?.lines || []).some(l => String(l.requester) === String(currentUser.id));
  const myRequisitions = currentUser
    ? requisitions
        .filter(r => isCreatorOf(r) || isRequesterOf(r))
        .map(r => (isCreatorOf(r) ? r : { ...r, viewerRole: 'REQUESTER' }))
        .sort((a, b) => new Date(b.lastUpdateDate || b.creationDate) - new Date(a.lastUpdateDate || a.creationDate))
    : [];

  // הדרישה שבעריכה כרגע (למשל כדי להציג את המספר והתיאור שלה ב-Checkout)
  const editingRequisition = editingRequisitionId
    ? requisitions.find(r => r.id === editingRequisitionId) || null
    : null;

  // הכינוי של הדרישה שבעריכה בהודעות ("HDR-12 (180011)")
  const editingRef = editingRequisition ? requisitionRef(editingRequisition) : '';

  // דרישה שאושרה בעריכה: השורות המאושרות מוצגות בסל לקריאה בלבד
  const editingLockedLines = isAmendment(editingRequisition) ? lockedLinesOf(editingRequisition) : [];
  // השורות המאושרות גם ב-ref, כדי שהוספת שורה תוכל לרשת מהן סעיף תקציבי (withInheritedBudget)
  // בלי לקרוא ערך של הרינדור מתוך פונקציית העדכון של הסל
  const lockedLinesRef = useRef([]);
  useEffect(() => { lockedLinesRef.current = editingLockedLines; }, [editingLockedLines]);
  // הסל העדכני ב-ref - לבדיקה בזמן ההוספה אם השורה הקודמת מפוצלת (להודעה)
  const cartLinesRef = useRef([]);
  useEffect(() => { cartLinesRef.current = cartLines; }, [cartLines]);

  // מספר הד"ר שיוצג בכותרת ה-Checkout: המספר הקיים בעריכה, או המספר הבא בתור
  const nextRequisitionNumber = editingRequisition
    ? editingRef
    : formatHadarNumber(nextHadarNumber(requisitions));

  // הוספה או עדכון של דרישה בתוך רשימה (פונקציה טהורה - מחזירה רשימה חדשה ואת הדרישה)
  const upsertRequisition = (list, { targetId, headerData, lines, status, routingSteps }) => {
    const existing = targetId ? list.find(r => r.id === targetId) : null;

    if (existing) {
      const common = {
        id: existing.id,
        hadarNumber: existing.hadarNumber,
        requisitionNumber: existing.requisitionNumber,
        creationDate: existing.creationDate,
        creatorId: existing.creatorId,
        actionHistory: existing.actionHistory,
        staging: existing.staging,
        headerData, status, routingSteps
      };
      // דרישה שאושרה: השורות המאושרות והמבוטלות נשמרות כמו שהן, והסל מכיל רק את השורות החדשות
      // דרישה רגילה: שורות שבוטלו לא נטענות לסל - שומרים אותן בדרישה כדי לא לאבד את ההיסטוריה
      const updatedReq = hasApprovedLines(existing)
        ? buildRequisition({
          ...common,
          lines,
          preservedLines: (existing.lines || [])
            .filter(l => isLineApproved(existing, l) || isLineCancelled(l))
            .map(l => (isLineApproved(existing, l) ? { ...l, approvedFlag: 'Y' } : l))
        })
        : buildRequisition({ ...common, lines: [...lines, ...(existing.lines || []).filter(isLineCancelled)] });
      return { list: list.map(r => (r.id === existing.id ? updatedReq : r)), requisition: updatedReq };
    }

    const newId = getNextRequisitionId(list);
    const newReq = buildRequisition({
      id: newId,
      hadarNumber: nextHadarNumber(list),
      requisitionNumber: null,
      creatorId: currentUser.id,
      headerData, lines, status, routingSteps
    });
    return { list: [newReq, ...list], requisition: newReq };
  };

  // שמירת הסל הנוכחי כטיוטה (פונקציה טהורה, משמשת את פעולות העריכה וההעתקה)
  const saveCartAsDraftInList = (list) => {
    if (cartLines.length === 0) return list;
    const existingHeader = editingRequisition?.header;
    return upsertRequisition(list, {
      targetId: editingRequisitionId,
      headerData: existingHeader || { description: 'טיוטה שנשמרה אוטומטית' },
      lines: cartLines,
      status: draftStatusFor(editingRequisition),
      routingSteps: []
    }).list;
  };

  // שליחה/שמירה מתוך ה-Checkout: יוצר דרישה חדשה, או מעדכן את הדרישה שבעריכה.
  // בשליחה לאישור: בדיקת תקציב ושריון. אם השריון נכשל - הדרישה לא נשמרת ומוחזרת שגיאה
  // approvers: טבלת המאשרים מהמגירה (approversForStaging) - נשמרת בהודעת הדרישה (staging.approvers)
  const handleCheckoutSubmit = async (headerData, finalLines, emptyCart, routingSteps = [], status = REQ_STATUS.INCOMPLETE, { validationWarnings = [], approvers = [] } = {}) => {
    // הגנה נוספת: אין העברה לסבב אישורים כשיש הודעה חוסמת (סעיף תקציבי חסר או לא תקין וכו')
    if (status === REQ_STATUS.IN_PROCESS && validateCheckout({ rules: loadValidationRulesSync(), header: headerData, lines: finalLines }).all.some(m => m.severity === 'ERROR')) {
      showToast('לא ניתן להעביר לסבב: יש בדרישה שדות שצריך לתקן');
      return { ok: false, message: 'יש בדרישה שדות שצריך לתקן' };
    }
    // סבב המאשרים: ממונה כספים חובה וחבר בקבוצת ממוני הכספים (ולידציות "סבב מאשרים")
    if (status === REQ_STATUS.IN_PROCESS) {
      const routingBlock = runScreen('APPROVAL_ROUTING', routingContext({ steps: routingSteps, lines: finalLines }), loadValidationRulesSync()).filter(m => m.severity === 'ERROR');
      if (routingBlock.length > 0) return { ok: false, message: 'לא ניתן לשלוח לאישור', errors: routingBlock.map(m => m.message) };
    }
    const isNew = !editingRequisitionId || !requisitions.some(r => r.id === editingRequisitionId);
    const editing = isNew ? null : requisitions.find(r => r.id === editingRequisitionId);
    // דרישה שאושרה: שמירה בלי שליחה משאירה אותה בסטטוס שלה (הוחזרה מקניין / נדחתה), לא טיוטה.
    // שליחה: הדרישה נכתבת לטבלת ה-staging בסטטוס "נקלט", והקונקרנט יוצר אותה ב-EBS ומפעיל את הסבב
    const isSend = status === REQ_STATUS.IN_PROCESS;
    const finalStatus = status === REQ_STATUS.INCOMPLETE ? draftStatusFor(editing) : isSend ? REQ_STATUS.RECEIVED : status;
    if (status === REQ_STATUS.IN_PROCESS && isAmendment(editing) && finalLines.length === 0) {
      return { ok: false, message: 'יש להוסיף לפחות שורה חדשה לפני שליחה לסבב' };
    }
    const upserted = upsertRequisition(requisitions, {
      targetId: editingRequisitionId,
      headerData, lines: finalLines, status: finalStatus, routingSteps
    });
    const { list } = upserted;
    const requisition = isSend ? queueRequisition(upserted.requisition, undefined, { approvers }) : upserted.requisition;

    const actions = [];
    if (isNew) actions.push(makeAction('CREATE', { userId: currentUser.id }));
    // התקציב לא נבדק בהד"ר: הוא נבדק ומשוריין ב-EBS (אפיון, סעיף 3.4)
    if (status === REQ_STATUS.IN_PROCESS) {
      // אזהרות מהוולידציות שהיו בדרישה בזמן ההגשה - נרשמות ביומן הפעולות
      if (validationWarnings.length > 0) {
        actions.push(makeAction('VALIDATION_WARNING', { userId: currentUser.id, note: validationWarnings.join(' | ') }));
      }
      actions.push(makeAction('SUBMIT', { userId: currentUser.id }));
      actions.push(makeAction('QUEUED', { userId: null, note: requisition.staging?.attempt > 1 ? `ניסיון ${requisition.staging.attempt}` : '' }));
    }
    const finalReq = appendActions(requisition, actions);
    persistRequisitions(list.map(r => (r.id === finalReq.id ? finalReq : r)));

    if (emptyCart) {
      clearCart();
    } else {
      // הסל נשאר - ממשיכים "לערוך" את אותה דרישה, כך ששמירה נוספת תעדכן אותה ולא תיצור כפילות
      updateCartAndSave(finalLines);
      setEditingRequisitionId(finalReq.id);
    }

    if (status === REQ_STATUS.IN_PROCESS) handleNavigate('success', finalReq);
    else handleNavigate('home');
    return { ok: true, requisition: finalReq };
  };

  // מחיקת דרישה (רק בסטטוסים המותרים)
  const deleteRequisition = (reqId) => {
    const req = requisitions.find(r => r.id === reqId);
    if (req && !isCreatorOf(req)) { showToast('רק מי שיצר את הדרישה יכול למחוק אותה'); return false; }
    if (!req || !canDoAction(req, 'delete')) {
      showToast('לא ניתן למחוק דרישה בסטטוס הנוכחי');
      return false;
    }
    persistRequisitions(requisitions.filter(r => r.id !== reqId));
    // אם מחקנו את הדרישה שבעריכה - הסל הופך לסל של דרישה חדשה
    if (editingRequisitionId === reqId) setEditingRequisitionId(null);
    showToast(`דרישה ${requisitionRef(req)} נמחקה בהצלחה`);
    return true;
  };

  // ביטול דרישה (רק APPROVED / RETURNED)
  const cancelRequisition = (reqId) => {
    const req = requisitions.find(r => r.id === reqId);
    if (req && !isCreatorOf(req)) { showToast('רק מי שיצר את הדרישה יכול לבטל אותה'); return false; }
    if (!req || !canDoAction(req, 'cancel')) {
      showToast('לא ניתן לבטל דרישה בסטטוס הנוכחי');
      return false;
    }
    if (requisitionHasPo(req)) {
      showToast('לא ניתן לבטל דרישה שקיימת לה הזמנה. ניתן לבטל רק שורות שטרם הוזמנו');
      return false;
    }
    const now = new Date().toISOString();
    persistRequisitions(requisitions.map(r => (r.id === reqId ? {
      ...r,
      status: REQ_STATUS.CANCELLED,
      lastUpdateDate: now,
      lines: (r.lines || []).map(l => (isLineCancelled(l) ? l : { ...l, cancelFlag: 'Y', cancelDate: now }))
    } : r)).map(r => (r.id === reqId ? appendActions(r, [makeAction('CANCEL', { userId: currentUser?.id })]) : r)));
    showToast(`דרישה ${requisitionRef(req)} בוטלה`);
    return true;
  };

  // ביטול שורת דרישה אחת (רק שורה שאין לה הזמנה). מחזיר { requisitionCancelled } או false
  const cancelRequisitionLine = (reqId, lineId) => {
    const req = requisitions.find(r => r.id === reqId);
    const line = req?.lines?.find(l => l.id === lineId);
    if (req && !isCreatorOf(req)) { showToast('רק מי שיצר את הדרישה יכול לבטל שורות בה'); return false; }
    if (!req || !line || !canDoAction(req, 'cancel')) {
      showToast('לא ניתן לבטל שורות בדרישה בסטטוס הנוכחי');
      return false;
    }
    if (isLineCancelled(line)) return false;
    if (isReqLineOnPo(req, line)) {
      showToast('לא ניתן לבטל שורה שקיימת לה הזמנה');
      return false;
    }
    const now = new Date().toISOString();
    const lines = req.lines.map(l => (l.id === lineId ? { ...l, cancelFlag: 'Y', cancelDate: now } : l));
    const requisitionCancelled = lines.every(isLineCancelled);
    persistRequisitions(requisitions.map(r => (r.id === reqId ? {
      ...r,
      lines,
      total: computeRequisitionTotal(lines),
      status: requisitionCancelled ? REQ_STATUS.CANCELLED : r.status,
      lastUpdateDate: now
    } : r)).map(r => (r.id === reqId ? appendActions(r, [
      makeAction('CANCEL_LINE', { userId: currentUser?.id, lineNumbers: [line.lineNumber] }),
      requisitionCancelled ? makeAction('CANCEL', { userId: null, note: 'כל שורות הדרישה בוטלו' }) : null
    ]) : r)));
    showToast(requisitionCancelled
      ? `כל השורות בוטלו - דרישה ${requisitionRef(req)} בוטלה`
      : `שורה ${line.lineNumber} בדרישה ${requisitionRef(req)} בוטלה`);
    return { requisitionCancelled };
  };

  // עריכת דרישה: טוען אותה לסל ומעביר ל-Checkout.
  // saveCartFirst = true -> הסל הנוכחי נשמר קודם כטיוטה. false -> הסל הנוכחי נדרס.
  const startEditRequisition = (reqId, { saveCartFirst = false } = {}) => {
    const target = requisitions.find(r => r.id === reqId);
    if (target && !isCreatorOf(target)) { showToast('רק מי שיצר את הדרישה יכול לערוך אותה'); return false; }
    if (!target || !canDoAction(target, 'edit')) {
      // הקונקרנט כבר לקח את הדרישה (בשרת: העדכון מ"נקלט" נכשל כי הסטטוס כבר השתנה)
      showToast(target?.status === REQ_STATUS.PROCESSING
        ? 'הדרישה כבר בעיבוד ולא ניתן לערוך אותה עד שהעיבוד יסתיים'
        : 'לא ניתן לערוך דרישה בסטטוס הנוכחי');
      return false;
    }

    let list = requisitions;
    if (saveCartFirst && editingRequisitionId !== reqId) {
      list = saveCartAsDraftInList(list);
    }

    // דרישה בסבב אישורים נמשכת חזרה לטיוטה וסבב האישורים מתאפס
    // (דרישה שאושרה חוזרת ל"הוחזרה מקניין", ומשתחרר רק השריון של השורות החדשות)
    // דרישה שנקלטה ועוד לא עובדה נמשכת מהתור באותה דרך (רק כל עוד היא "נקלט")
    const fromQueue = target.status === REQ_STATUS.RECEIVED;
    const isWithdraw = target.status === REQ_STATUS.IN_PROCESS || fromQueue;
    const amend = isAmendment(target);
    if (isWithdraw) {
      list = list.map(r => r.id === reqId
        ? appendActions({ ...r, status: amend ? REQ_STATUS.RETURNED : REQ_STATUS.INCOMPLETE, routingSteps: amend ? r.routingSteps : [], lastUpdateDate: new Date().toISOString() }, [makeAction(fromQueue ? 'QUEUE_WITHDRAW' : 'WITHDRAW', { userId: currentUser?.id })])
        : r
      );
    }
    persistRequisitions(list);

    // דרישה אחרת נטענת לסל - סבב המאשרים שנערך לסל הקודם לא עובר אליה
    if (editingRequisitionId !== reqId) clearCartRouting(currentUser?.id);
    // בדרישה שאושרה נטענות לסל רק השורות שעוד לא אושרו (השורות המאושרות מוצגות בסל לקריאה בלבד)
    updateCartAndSave(activeLines(target).filter(l => !amend || !isLineApproved(target, l)).map(requisitionLineToCartLine));
    setEditingRequisitionId(reqId);
    showToast(saveCartFirst
      ? 'הסל הקודם נשמר כטיוטה, והדרישה נטענה לעריכה'
      : amend ? `דרישה ${requisitionRef(target)} נטענה להוספת שורות` : `דרישה ${requisitionRef(target)} נטענה לעריכה`);
    handleNavigate('checkout');
    return true;
  };

  // העתקת דרישה לסל (תמיד יוצרת דרישה חדשה בהמשך, המקור לא משתנה).
  // mode: 'overwrite' (דריסת הסל) | 'merge' (הוספה לסל הקיים) | 'saveDraft' (שמירת הסל כטיוטה ואז העתקה)
  const copyRequisitionToCart = (reqId, mode = 'overwrite') => {
    const source = requisitions.find(r => r.id === reqId);
    if (!source) return false;

    // מעתיקים רק שורות פעילות; בדרישה שכל שורותיה בוטלו - את כולן
    const sourceLines = activeLines(source).length ? activeLines(source) : (source.lines || []);
    const copiedLines = sourceLines.map(requisitionLineToCartLine);

    if (mode === 'merge') {
      updateCartAndSave(prev => [...prev, ...copiedLines].map((l, i) => ({ ...l, lineNumber: i + 1 })));
      showToast('שורות הדרישה נוספו לסל הקיים');
    } else {
      if (mode === 'saveDraft') {
        persistRequisitions(saveCartAsDraftInList(requisitions));
      }
      clearCartRouting(currentUser?.id);   // הסל הוחלף בעותק - מתחילים סבב מברירת המחדל
      updateCartAndSave(copiedLines);
      setEditingRequisitionId(null); // עותק = דרישה חדשה
      showToast(mode === 'saveDraft' ? 'הסל הקודם נשמר כטיוטה, והדרישה הועתקה לסל' : 'הדרישה הועתקה לסל');
    }

    handleNavigate('checkout');
    return true;
  };

  // ==========================================
  // 8א. הקונקרנט (בדמו) - ראו runDemoConcurrent
  // ==========================================
  const [demoConcurrent, setDemoConcurrentState] = useState(loadDemoConcurrent);
  const setDemoConcurrent = (patch) => setDemoConcurrentState(prev => {
    const next = { ...prev, ...patch };
    localStorage.setItem(DEMO_CONCURRENT_KEY, JSON.stringify(next));
    return next;
  });
  const demoConcurrentEnabled = isDemoConcurrent();
  const runConcurrent = (options) => (demoConcurrentEnabled ? runDemoConcurrent(setRequisitions, options) : Promise.resolve(null));

  // ריצה אוטומטית: כשיש דרישות ב"נקלט", הקונקרנט רץ delaySec שניות אחרי השליחה הראשונה מביניהן.
  // הניסיון החוזר להפעלת סבב לא אוטומטי בדמו (כדי שאפשר יהיה להציג אותו) - הוא רץ מהכלי במנהל המערכת
  useEffect(() => {
    if (!demoConcurrentEnabled || !demoConcurrent.auto) return undefined;
    const queued = requisitions.filter(r => r.status === REQ_STATUS.RECEIVED);
    if (queued.length === 0) return undefined;
    const outcome = demoConcurrent.autoOutcome || OUTCOMES.SUCCESS;
    const outcomes = Object.fromEntries(queued.map(r => [r.id, outcome]));
    const timer = setTimeout(() => runDemoConcurrent(setRequisitions, { retryApproval: false, outcomes }), msUntilDue(queued, demoConcurrent.delaySec));
    return () => clearTimeout(timer);
  }, [requisitions, demoConcurrent, demoConcurrentEnabled]);

  // ==========================================
  // 9. סבב אישורים - פעולות המאשר
  // ==========================================
  // דרישות שממתינות למשתמש המחובר (כמאשר יחיד או כחבר בקבוצת מאשרים)
  const pendingApprovals = currentUser
    ? requisitions.filter(r => getActionableSteps(r, currentUser.id).length > 0)
        .sort((a, b) => new Date(a.lastUpdateDate || a.creationDate) - new Date(b.lastUpdateDate || b.creationDate))
    : [];

  const decideRequisition = (reqId, decision, note = '') => {
    const req = requisitions.find(r => r.id === reqId);
    const result = req && currentUser ? applyDecision(req, currentUser.id, decision, note) : null;
    if (!result) {
      showToast('הדרישה אינה ממתינה לאישורך');
      return false;
    }
    // לקבוצה - שם הקבוצה; למאשר יחיד - התפקיד בסבב (שמו כבר מופיע ברישום)
    const stepTitle = result.steps.filter(s => result.actedStepIds.includes(s.id)).map(stepRoleLabel).join(', ');
    const now = new Date().toISOString();
    const finalStatus = result.outcome === 'APPROVED' ? REQ_STATUS.APPROVED : result.outcome === 'REJECTED' ? REQ_STATUS.REJECTED : REQ_STATUS.IN_PROCESS;
    // באישור סופי כל השורות הפעילות נעשות מאושרות (ונעולות אם הדרישה תוחזר מקניין)
    const lines = finalStatus === REQ_STATUS.APPROVED
      ? (req.lines || []).map(l => (isLineCancelled(l) ? l : { ...l, approvedFlag: 'Y' }))
      : req.lines;
    const updated = appendActions({ ...req, lines, routingSteps: result.steps, status: finalStatus, lastUpdateDate: now }, [
      makeAction(decision === 'approve' ? 'APPROVE' : 'REJECT', { userId: currentUser.id, note, stepTitle }),
      result.outcome === 'APPROVED' ? makeAction('FINAL_APPROVE', { userId: null, note: 'כל המאשרים אישרו. השריון נשאר בתוקף.' }) : null
    ]);
    persistRequisitions(requisitions.map(r => (r.id === reqId ? updated : r)));
    // דחייה: בדרישה שאושרה משתחרר רק השריון של השורות החדשות
    showToast(result.outcome === 'APPROVED'
      ? `דרישה ${requisitionRef(req)} אושרה סופית`
      : result.outcome === 'REJECTED' ? `דרישה ${requisitionRef(req)} נדחתה והשריון שוחרר` : `אישרת את דרישה ${requisitionRef(req)}`);
    return result.outcome;
  };
  // המאשר הנוכחי מוסיף מאשר שייכנס לסבב מיד אחריו (אפיון, סעיף 7.5)
  const addApproverAfterMe = (reqId, userId) => {
    const req = requisitions.find(r => r.id === reqId);
    const user = data.users.find(u => String(u.id) === String(userId));
    if (!req || !user || !currentUser) return false;
    if (!isUserActive(user)) { showToast('לא ניתן להוסיף עובד שעזב את הארגון', 'error'); return false; }
    const steps = insertApproverAfterCurrent(req, currentUser.id, user);
    if (!steps) { showToast('לא ניתן להוסיף את המאשר', 'error'); return false; }
    patchRequisition(reqId, r => appendActions({ ...r, routingSteps: steps, lastUpdateDate: new Date().toISOString() },
      [makeAction('APPROVER_ADDED', { userId: currentUser.id, note: userDisplayName(user) })]));
    showToast(`${userDisplayName(user)} ייכנס לסבב מיד אחריך`);
    return true;
  };

  const approveRequisition = (reqId, note) => decideRequisition(reqId, 'approve', note);
  const rejectRequisition = (reqId, note) => decideRequisition(reqId, 'reject', note);

  const resetAppData = () => {
    setCartLines([]);
    setFavoriteItems([]);
    setFavoriteNonCatalogItems([]);
    setEditingRequisitionIdState(null); // רק בזיכרון - מצב העריכה השמור נשאר לכניסה הבאה
    setGlobalOrg('');
    setGlobalDestType('Expense');
    setGlobalSubInv('');
    setGlobalProject('');
    setGlobalTask('');
    setGlobalExpType('');
    setGlobalExpOrg('');
  };

  // מחזירים את כל הסטייטים והפונקציות כדי שה-App יוכל להשתמש בהם
  return {
    globalOrg, handleSetGlobalOrg,
    globalDestType, handleSetGlobalDestType,
    globalSubInv, handleSetGlobalSubInv,
    globalProject, handleSetGlobalProject,
    globalTask, handleSetGlobalTask,
    globalExpType, handleSetGlobalExpType,
    globalExpOrg, handleSetGlobalExpOrg,
    favoriteItems,
    favoriteNonCatalogItems,
    toggleFavorite,
    handleSaveNonCatalogFavorite,
    handleRemoveNonCatalogFavorite,
    cartLines,
    syncCartLines,
    updateCartAndSave,
    updateLineQty,
    clearCart,
    addNewLine,
    handleAddToCartItem,
    handleQuickOrderItem,
    handleAddBlanketService,
    handleQuickOrderBlanketService,
    addNonCatalogLine,
    handleQuickOrderNonCatalog,
    addCheckoutLine,
    requisitions,
    myRequisitions,
    editingRequisitionId,
    editingRequisition,
    editingLockedLines,
    nextRequisitionNumber,
    handleCheckoutSubmit,
    deleteRequisition,
    cancelRequisition,
    cancelRequisitionLine,
    startEditRequisition,
    copyRequisitionToCart,
    pendingApprovals,
    demoConcurrent,
    demoConcurrentEnabled,
    setDemoConcurrent,
    runConcurrent,
    approveRequisition,
    rejectRequisition,
    addApproverAfterMe,
    resetAppData
  };
}
