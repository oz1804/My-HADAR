import { makeAction, appendActions } from './actionHistory';

// ==========================================
// מחזור החיים של דרישה מהשליחה ועד שהיא ב-EBS (טבלת ה-staging והקונקרנט)
//
//   טיוטה ─שליחה→ נקלט ─הקונקרנט לוקח→ בעיבוד ─┬→ בסבב אישורים            (נוצרה ב-EBS והסבב הופעל)
//                ↑                              ├→ שגיאה                     (לא נוצרה: שגיאות Requisition Import)
//                └──────── תיקון ושליחה חוזרת ──┘└→ נוצרה, הסבב לא הופעל     (יש מספר ERP, AME / REQAPPRV נכשלו)
//
// - "נקלט": מותר למשוך לעריכה או למחוק, רק כל עוד הסטטוס עדיין "נקלט" (בשרת: בבדיקה אטומית)
// - "בעיבוד": הקונקרנט לוקח רשומה בעדכון אחד מ"נקלט" ל"בעיבוד", ונשמר מספר ה-Request
// - "שגיאה": ההודעות נשמרות לפי שורה ושדה (PO_INTERFACE_ERRORS). אחרי תיקון - אותו מספר הד"ר, ניסיון נוסף
// - "נוצרה, הסבב לא הופעל": הקונקרנט מנסה שוב להפעיל את הסבב (PO_REQAPPROVAL_INIT1.START_WF_PROCESS)
//   ולא מייבא מחדש. כל שגיאה נרשמת. אחרי MAX_APPROVAL_ATTEMPTS ניסיונות - המשתמש פונה לתמיכה
// - מסבב האישורים והלאה הסטטוס נקרא מ-EBS
// כל הפונקציות כאן טהורות: מקבלות דרישה ומחזירות דרישה חדשה (או null כשהמעבר לא מותר)
// ==========================================
export const LIFECYCLE = {
  RECEIVED: 'RECEIVED',
  PROCESSING: 'PROCESSING',
  ERROR: 'ERROR',
  APPROVAL_NOT_STARTED: 'APPROVAL NOT STARTED'
};
const IN_PROCESS = 'IN PROCESS';

// כמה פעמים הקונקרנט מנסה להפעיל סבב שלא התחיל (בגיליון: החלטה פתוחה. בדמו: 3)
export const MAX_APPROVAL_ATTEMPTS = 3;

export const OUTCOMES = { SUCCESS: 'success', ERROR: 'error', APPROVAL_FAIL: 'approvalFail' };

export const isQueued = (req) => req?.status === LIFECYCLE.RECEIVED || req?.status === LIFECYCLE.PROCESSING;
export const approvalAttemptsOf = (req) => req?.staging?.approvalAttempts || 0;
// הסבב לא הופעל וכל הניסיונות נוצלו - הקונקרנט מפסיק לנסות, והמשתמש פונה לתמיכה
export const needsSupport = (req) =>
  req?.status === LIFECYCLE.APPROVAL_NOT_STARTED && approvalAttemptsOf(req) >= MAX_APPROVAL_ATTEMPTS;
export const canRetryApproval = (req) =>
  req?.status === LIFECYCLE.APPROVAL_NOT_STARTED && approvalAttemptsOf(req) < MAX_APPROVAL_ATTEMPTS;

const stamp = (req, now, patch) => ({ ...req, ...patch, lastUpdateDate: now });

// שליחה: הדרישה נכתבת לטבלת ה-staging. ניסיון חדש מאפס את השגיאות של הניסיון הקודם (הן נשארות ביומן)
// extra: שדות נוספים להודעת הדרישה - approvers: טבלת המאשרים (מי מהד"ר ומי הוסר, ראו approverList.js)
export const queueRequisition = (req, now = new Date().toISOString(), extra = {}) => {
  const prev = req.staging || {};
  return stamp(req, now, {
    status: LIFECYCLE.RECEIVED,
    staging: {
      attempt: (prev.attempt || 0) + 1,
      submittedAt: now,
      requestId: null,
      errors: [],
      approvalAttempts: 0,
      approvalErrors: [],
      approvers: Array.isArray(extra.approvers) ? extra.approvers : (prev.approvers || [])
    }
  });
};

// הקונקרנט לוקח את הרשומה - רק אם היא עדיין "נקלט"
export const claimRequisition = (req, requestId, now = new Date().toISOString()) => {
  if (req?.status !== LIFECYCLE.RECEIVED) return null;
  return appendActions(
    stamp(req, now, { status: LIFECYCLE.PROCESSING, staging: { ...req.staging, requestId, processedAt: now } }),
    [makeAction('PROCESSING', { note: `Request ${requestId}` })]
  );
};

// שגיאות לדוגמה של Requisition Import (בדמו). בפועל: PO_INTERFACE_ERRORS לפי שורה ועמודה
export const sampleImportErrors = (req) => {
  const lines = (req.lines || []).filter(l => l.cancelFlag !== 'Y');
  const first = lines[0];
  const errors = [{
    lineNumber: first?.lineNumber ?? 1,
    column: 'CHARGE_ACCOUNT_ID',
    message: 'לא ניתן לבנות את חשבון החיוב מהסעיף התקציבי (שילוב פרויקט / משימה / סוג הוצאה לא תקין)'
  }];
  if (lines[1]) {
    errors.push({ lineNumber: lines[1].lineNumber, column: 'NEED_BY_DATE', message: 'תאריך הנדרש חל ביום שאינו יום עבודה בלוח השנה של ארגון המלאי' });
  }
  return errors;
};

// שגיאה לדוגמה בהפעלת הסבב (בדמו), כפי שהחבילה רושמת אותה לתחקור התמיכה
export const sampleApprovalError = (attempt, now) => ({
  attempt,
  at: now,
  step: attempt % 2 === 1 ? 'AME_INSERT_APPROVER' : 'START_WF_PROCESS',
  code: 'ORA-20001',
  message: attempt % 2 === 1
    ? 'ame_api3.insertApprover: transaction type PURCHASE_REQ is not available'
    : 'PO_REQAPPROVAL_INIT1.START_WF_PROCESS: Workflow engine is not available',
  backtrace: 'ORA-06512: at "APPS.XX_HADAR_REQ_PKG", line 214'
});

const errorNote = (errors) => errors.map(e => `שורה ${e.lineNumber}: ${e.message}`).join(' | ');
const approvalNote = (e) => `${e.code} · ${e.message}`;

// סיום העיבוד של רשומה שהקונקרנט לקח
export const finishProcessing = (req, outcome, { erpNumber, now = new Date().toISOString() } = {}) => {
  if (req?.status !== LIFECYCLE.PROCESSING) return null;
  const staging = req.staging || {};
  if (outcome === OUTCOMES.ERROR) {
    const errors = sampleImportErrors(req);
    return appendActions(
      stamp(req, now, { status: LIFECYCLE.ERROR, staging: { ...staging, errors, finishedAt: now } }),
      [makeAction('IMPORT_ERROR', { note: errorNote(errors) })]
    );
  }
  // הדרישה נוצרה ב-EBS. דרישה שכבר יש לה מספר (נשלחה שוב אחרי אישור) שומרת אותו
  const number = req.requisitionNumber || erpNumber;
  const created = makeAction('ERP_CREATED', { note: `מספר הדרישה ב-ERP: ${number}` });
  if (outcome === OUTCOMES.APPROVAL_FAIL) {
    const error = sampleApprovalError(1, now);
    return appendActions(
      stamp(req, now, {
        status: LIFECYCLE.APPROVAL_NOT_STARTED,
        requisitionNumber: number,
        staging: { ...staging, finishedAt: now, approvalAttempts: 1, approvalErrors: [error] }
      }),
      [created, makeAction('APPROVAL_START_FAILED', { note: approvalNote(error) })]
    );
  }
  return appendActions(
    stamp(req, now, { status: IN_PROCESS, requisitionNumber: number, staging: { ...staging, finishedAt: now, approvalAttempts: 1 } }),
    [created, makeAction('APPROVAL_STARTED')]
  );
};

// ניסיון חוזר של הקונקרנט להפעיל סבב שלא התחיל (בלי ייבוא מחדש)
export const retryApprovalStart = (req, outcome, now = new Date().toISOString()) => {
  if (!canRetryApproval(req)) return null;
  const staging = req.staging || {};
  const attempt = approvalAttemptsOf(req) + 1;
  if (outcome === OUTCOMES.SUCCESS) {
    return appendActions(
      stamp(req, now, { status: IN_PROCESS, staging: { ...staging, approvalAttempts: attempt } }),
      [makeAction('APPROVAL_STARTED', { note: `ניסיון ${attempt}` })]
    );
  }
  const error = sampleApprovalError(attempt, now);
  const updated = stamp(req, now, {
    staging: { ...staging, approvalAttempts: attempt, approvalErrors: [...(staging.approvalErrors || []), error] }
  });
  return appendActions(updated, [
    makeAction('APPROVAL_START_FAILED', { note: `ניסיון ${attempt}: ${approvalNote(error)}` }),
    needsSupport(updated) ? makeAction('NEEDS_SUPPORT', { note: `${MAX_APPROVAL_ATTEMPTS} ניסיונות נכשלו. יש לפנות לתמיכה` }) : null
  ]);
};

// מספר Request לדוגמה (בדמו)
export const demoRequestId = (seq) => String(4810000 + seq);

// הודעה למשתמש לפי הסטטוס (מוצגת במסך הדרישה ובשורת ההצלחה)
export const lifecycleMessage = (req) => {
  switch (req?.status) {
    case LIFECYCLE.RECEIVED:
      return 'הדרישה נקלטה וממתינה ליצירה ב-ERP. עד שהעיבוד מתחיל אפשר עדיין למשוך אותה לעריכה או למחוק אותה.';
    case LIFECYCLE.PROCESSING:
      return 'הדרישה בעיבוד: היא נוצרת עכשיו ב-ERP. אי אפשר לערוך או למחוק אותה עד שהעיבוד מסתיים.';
    case LIFECYCLE.ERROR:
      return 'הדרישה לא נוצרה ב-ERP. יש לתקן את השדות שבהודעות ולשלוח שוב. מספר הד"ר נשאר אותו מספר.';
    case LIFECYCLE.APPROVAL_NOT_STARTED:
      return needsSupport(req)
        ? 'הסבב לא הופעל. יש לפנות לתמיכה עם מספר הד"ר. השגיאות נרשמו לתחקור.'
        : 'הדרישה נוצרה ב-ERP, אבל סבב האישורים לא הופעל. המערכת תנסה שוב להפעיל אותו, אין צורך לשלוח את הדרישה מחדש.';
    default:
      return '';
  }
};
