import { Icon } from './RequisitionUiParts';
import { formatDateTime } from './requisitionUi';
import { LIFECYCLE, MAX_APPROVAL_ATTEMPTS, approvalAttemptsOf, needsSupport, lifecycleMessage } from '../../utils/requisitionLifecycle';
import { hadarLabel, erpNumberOf } from '../../utils/requisitionNumbers';

// ==========================================
// מצב הדרישה בדרך ל-EBS: נקלט / בעיבוד / שגיאה / נוצרה והסבב לא הופעל
// - שגיאה: ההודעות של Requisition Import לפי שורה ושדה, כדי שהמשתמש יתקן וישלח שוב
// - הסבב לא הופעל: הניסיונות של הקונקרנט, וכשהם נגמרו - פנייה לתמיכה עם הפרטים לתחקור
// ==========================================
const TONES = {
  [LIFECYCLE.RECEIVED]: { box: 'bg-sky-50 border-sky-100 text-sky-900 dark:bg-sky-900/20 dark:border-sky-800/50 dark:text-sky-100', icon: 'clock' },
  [LIFECYCLE.PROCESSING]: { box: 'bg-indigo-50 border-indigo-100 text-indigo-900 dark:bg-indigo-900/20 dark:border-indigo-800/50 dark:text-indigo-100', icon: 'clock' },
  [LIFECYCLE.ERROR]: { box: 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-900/20 dark:border-rose-800/60 dark:text-rose-100', icon: 'warning' },
  [LIFECYCLE.APPROVAL_NOT_STARTED]: { box: 'bg-orange-50 border-orange-200 text-orange-900 dark:bg-orange-900/20 dark:border-orange-800/60 dark:text-orange-100', icon: 'warning' }
};

function Meta({ label, children }) {
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-bold opacity-70">{label}</div>
      <div className="text-sm font-semibold truncate">{children}</div>
    </div>
  );
}

export default function RequisitionLifecyclePanel({ req }) {
  const tone = TONES[req?.status];
  if (!tone) return null;
  const staging = req.staging || {};
  const errors = staging.errors || [];
  const approvalErrors = staging.approvalErrors || [];
  const support = needsSupport(req);
  const erp = erpNumberOf(req);

  return (
    <section data-testid="lifecycle-panel" data-status={req.status} className={`mt-6 p-4 md:p-5 rounded-2xl border ${tone.box}`}>
      <div className="flex items-start gap-3">
        <Icon name={tone.icon} className="w-5 h-5 shrink-0 mt-0.5" />
        <p className="text-sm font-semibold leading-relaxed" data-testid="lifecycle-message">{lifecycleMessage(req)}</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 ps-8">
        <Meta label="מספר הד״ר"><span dir="ltr" className="font-mono">{hadarLabel(req)}</span></Meta>
        <Meta label="מספר ב-ERP">{erp ? <span className="font-mono">{erp}</span> : 'טרם נוצרה'}</Meta>
        <Meta label="נשלחה">{staging.submittedAt ? formatDateTime(staging.submittedAt) : '—'}{staging.attempt > 1 ? ` · ניסיון ${staging.attempt}` : ''}</Meta>
        <Meta label="Request (קונקרנט)">{staging.requestId ? <span className="font-mono">{staging.requestId}</span> : 'ממתין לריצה'}</Meta>
      </div>

      {req.status === LIFECYCLE.ERROR && errors.length > 0 && (
        <div className="mt-4 ps-8">
          <div className="text-xs font-black mb-2">מה צריך לתקן</div>
          <ul className="space-y-1.5" data-testid="import-errors">
            {errors.map((e, i) => (
              <li key={i} className="text-sm bg-white/70 dark:bg-gray-900/30 rounded-xl px-3 py-2 border border-rose-100 dark:border-rose-900/40">
                <span className="font-bold">שורה {e.lineNumber}</span>
                <span className="text-xs font-mono opacity-60 mx-2" dir="ltr">{e.column}</span>
                <span>{e.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {req.status === LIFECYCLE.APPROVAL_NOT_STARTED && (
        <div className="mt-4 ps-8">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="text-xs font-black">ניסיונות להפעלת הסבב</span>
            <span data-testid="approval-attempts" className={`text-xs font-bold px-2 py-0.5 rounded-full ${support ? 'bg-red-600 text-white' : 'bg-white/80 dark:bg-gray-900/40'}`}>
              {approvalAttemptsOf(req)} מתוך {MAX_APPROVAL_ATTEMPTS}
            </span>
          </div>
          {approvalErrors.length > 0 && (
            <ul className="space-y-1.5" data-testid="approval-errors">
              {approvalErrors.map((e, i) => (
                <li key={i} className="text-xs bg-white/70 dark:bg-gray-900/30 rounded-xl px-3 py-2 border border-orange-100 dark:border-orange-900/40">
                  <div className="font-bold">ניסיון {e.attempt} · {formatDateTime(e.at)} · <span dir="ltr" className="font-mono">{e.step}</span></div>
                  <div className="font-mono mt-0.5 break-all" dir="ltr">{e.code}: {e.message}</div>
                  {e.backtrace && <div className="font-mono opacity-60 break-all" dir="ltr">{e.backtrace}</div>}
                </li>
              ))}
            </ul>
          )}
          {support && (
            <p data-testid="support-note" className="mt-3 text-sm font-bold">
              לפנייה לתמיכה: מספר הד״ר <span dir="ltr" className="font-mono">{hadarLabel(req)}</span>{erp && <>, מספר ERP <span className="font-mono">{erp}</span></>}. השגיאות שלמעלה נרשמו בטבלת ה-staging.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
