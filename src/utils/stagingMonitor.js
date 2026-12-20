import { LIFECYCLE, MAX_APPROVAL_ATTEMPTS, approvalAttemptsOf, needsSupport } from './requisitionLifecycle';
import { hadarLabel, erpNumberOf } from './requisitionNumbers';

// ==========================================
// מעקב התמיכה אחרי ההעברה ל-EBS (קריאה בלבד)
// מה דורש תשומת לב בטבלת ה-staging:
// - שגיאה: הדרישה לא נוצרה ב-EBS (המשתמש אמור לתקן ולשלוח שוב)
// - הסבב לא הופעל: נוצרה ב-EBS, הקונקרנט עוד מנסה להפעיל את הסבב
// - לטיפול התמיכה: הסבב לא הופעל אחרי MAX_APPROVAL_ATTEMPTS ניסיונות
// - תקועות: יותר מ-20 דקות ב"נקלט" או יותר מ-10 דקות ב"בעיבוד" (אפיון, סעיף 5.10) - סימן שהקונקרנט לא רץ או נפל באמצע
// בדמו נבנה מהדרישות שבדפדפן. מול ה-API: השרת מחזיר את אותו מבנה מטבלאות ה-staging
// ==========================================
// הסף לכל סטטוס בתור, בדקות
export const STUCK_MINUTES = { [LIFECYCLE.RECEIVED]: 20, [LIFECYCLE.PROCESSING]: 10 };

const minutesSince = (iso, now) => {
  const t = Date.parse(iso || '');
  return Number.isNaN(t) ? null : Math.floor((now - t) / 60000);
};

const lastOf = (list) => (list && list.length ? list[list.length - 1] : null);

export const toMonitorRow = (req, now) => {
  const staging = req.staging || {};
  const lastApproval = lastOf(staging.approvalErrors);
  const firstImport = (staging.errors || [])[0];
  const since = req.status === LIFECYCLE.RECEIVED ? staging.submittedAt
    : req.status === LIFECYCLE.PROCESSING ? (staging.processedAt || staging.submittedAt)
      : (staging.finishedAt || req.lastUpdateDate);
  return {
    id: req.id,
    hadarNumber: hadarLabel(req),
    erpNumber: erpNumberOf(req),
    description: req.description || '',
    creatorId: req.creatorId,
    status: req.status,
    attempt: staging.attempt || 1,
    requestId: staging.requestId || null,
    since: since || null,
    minutes: minutesSince(since, now),
    approvalAttempts: approvalAttemptsOf(req),
    maxApprovalAttempts: MAX_APPROVAL_ATTEMPTS,
    lastError: req.status === LIFECYCLE.ERROR
      ? (firstImport ? { code: firstImport.column, message: `שורה ${firstImport.lineNumber}: ${firstImport.message}`, count: staging.errors.length } : null)
      : (lastApproval ? { code: lastApproval.code, message: lastApproval.message, step: lastApproval.step } : null)
  };
};

export const buildStagingMonitor = (requisitions = [], now = Date.now(), stuckMinutes = STUCK_MINUTES) => {
  const byNewest = (a, b) => (Date.parse(b.since || '') || 0) - (Date.parse(a.since || '') || 0);
  const rows = requisitions
    .filter(r => [LIFECYCLE.RECEIVED, LIFECYCLE.PROCESSING, LIFECYCLE.ERROR, LIFECYCLE.APPROVAL_NOT_STARTED].includes(r.status))
    .map(r => ({ req: r, row: toMonitorRow(r, now) }));
  const support = rows.filter(x => needsSupport(x.req)).map(x => x.row).sort(byNewest);
  const approvalPending = rows.filter(x => x.req.status === LIFECYCLE.APPROVAL_NOT_STARTED && !needsSupport(x.req)).map(x => x.row).sort(byNewest);
  const errors = rows.filter(x => x.req.status === LIFECYCLE.ERROR).map(x => x.row).sort(byNewest);
  const inQueue = rows.filter(x => x.req.status === LIFECYCLE.RECEIVED || x.req.status === LIFECYCLE.PROCESSING).map(x => x.row);
  const limitOf = (status) => (typeof stuckMinutes === 'number' ? stuckMinutes : stuckMinutes[status]);
  const stuck = inQueue.filter(r => r.minutes != null && r.minutes >= limitOf(r.status)).sort(byNewest);
  return {
    stuckMinutes,
    counts: { support: support.length, approvalPending: approvalPending.length, errors: errors.length, stuck: stuck.length, inQueue: inQueue.length },
    support,
    approvalPending,
    errors,
    stuck
  };
};
