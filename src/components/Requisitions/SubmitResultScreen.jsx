import { useEffect, useState } from 'react';
import { SUBMIT_WAIT_MS, submitOutcome } from '../../utils/submitOutcome';
import { hadarLabel, erpNumberOf } from '../../utils/requisitionNumbers';

// ==========================================
// מסך הסיום אחרי "שלח דרישה לאישור": ממתין עד 30 שניות לתוצאה מהקונקרנט,
// ומציג: נוצרה (עם מספר ERP) / שגיאה (עם כפתור לתיקון) / נוצרה והסבב לא הופעל / "נקלטה" (אין תשובה בזמן)
// requisition - הדרישה העדכנית (מתעדכנת כשהקונקרנט מסיים)
// ==========================================
const Num = ({ children }) => <span className="font-mono font-bold text-gray-800 dark:text-gray-200" dir="ltr">{children}</span>;

const ICONS = {
  ok: { box: 'bg-green-100 dark:bg-green-900/30 text-green-500', path: 'M4.5 12.75l6 6 9-13.5' },
  warn: { box: 'bg-orange-100 dark:bg-orange-900/30 text-orange-500', path: 'M12 9v3.75m0 3.75h.008v.008H12v-.008ZM21.75 12a9.75 9.75 0 1 1-19.5 0 9.75 9.75 0 0 1 19.5 0Z' },
  error: { box: 'bg-rose-100 dark:bg-rose-900/30 text-rose-500', path: 'M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z' }
};

function ResultIcon({ kind }) {
  if (kind === 'waiting') {
    return (
      <div className="w-20 h-20 rounded-full bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center mx-auto mb-6" aria-hidden="true">
        <span className="w-10 h-10 border-4 border-blue-200 dark:border-blue-800 border-t-blue-600 rounded-full animate-spin" />
      </div>
    );
  }
  const icon = ICONS[kind];
  return (
    <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 ${icon.box}`} aria-hidden="true">
      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={kind === 'ok' ? 3 : 2} stroke="currentColor" className="w-10 h-10">
        <path strokeLinecap="round" strokeLinejoin="round" d={icon.path} />
      </svg>
    </div>
  );
}

export default function SubmitResultScreen({ requisition: req, onHome, onTrack, onFix }) {
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), SUBMIT_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  const outcome = submitOutcome(req, timedOut);
  const hdr = hadarLabel(req);
  const erp = erpNumberOf(req);
  const errors = req?.staging?.errors || [];

  const content = {
    waiting: {
      icon: 'waiting',
      title: 'שולח את הדרישה...',
      lines: [<>דרישה <Num>{hdr}</Num> נקלטה, והיא נוצרת עכשיו ב-ERP. זה לוקח בדרך כלל כמה שניות.</>]
    },
    created: {
      icon: 'ok',
      title: 'הדרישה נשלחה לאישור!',
      lines: [<>דרישה <Num>{hdr}</Num> נוצרה ב-ERP במספר <Num>{erp}</Num> ועברה לסבב אישורים.</>]
    },
    approvalNotStarted: {
      icon: 'warn',
      title: 'הדרישה נוצרה, אבל סבב האישורים עוד לא התחיל',
      lines: [
        <>דרישה <Num>{hdr}</Num> נוצרה ב-ERP במספר <Num>{erp}</Num>.</>,
        'המערכת תנסה להפעיל את סבב האישורים שוב באופן אוטומטי. אפשר לעקוב אחרי הדרישה ב"הדרישות שלי".'
      ]
    },
    error: {
      icon: 'error',
      title: 'הדרישה לא נוצרה',
      lines: [<>בדרישה <Num>{hdr}</Num> יש שגיאות שצריך לתקן. אחרי התיקון שולחים אותה שוב, עם אותו מספר.</>]
    },
    timeout: {
      icon: 'ok',
      title: 'הדרישה נקלטה',
      lines: [
        <><Num>{hdr}</Num> נקלטה ותיווצר ב-ERP בדקות הקרובות.</>,
        'מספר ה-ERP יופיע ב"הדרישות שלי". עד שהדרישה נוצרת אפשר עדיין למשוך אותה לעריכה.'
      ]
    }
  }[outcome];

  return (
    <div data-testid="submit-result" data-outcome={outcome} aria-live="polite"
      className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-10 mt-12 text-center animate-fade-in max-w-2xl mx-auto border border-gray-100 dark:border-gray-700">
      <ResultIcon kind={content.icon} />
      <h2 className="text-3xl font-black text-gray-900 dark:text-white mb-2">{content.title}</h2>
      {content.lines.map((line, i) => (
        <p key={i} className={i === 0 ? 'text-lg text-gray-500 dark:text-gray-400 mb-2' : 'text-sm text-gray-500 dark:text-gray-400 mb-2'}>{line}</p>
      ))}

      {outcome === 'error' && errors.length > 0 && (
        <ul className="mt-4 space-y-1.5 text-start" data-testid="submit-errors">
          {errors.map((e, i) => (
            <li key={i} className="text-sm bg-rose-50 dark:bg-rose-900/20 rounded-xl px-3 py-2 border border-rose-100 dark:border-rose-900/40 text-rose-900 dark:text-rose-100">
              <span className="font-bold">שורה {e.lineNumber}</span>
              <span className="mx-2">·</span>
              <span>{e.message}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap justify-center gap-3 mt-8">
        {outcome === 'error' ? (
          <button onClick={onFix} className="px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-colors shadow-md hover:shadow-lg cursor-pointer">
            לתיקון הדרישה
          </button>
        ) : (
          <button onClick={onHome} className="px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-colors shadow-md hover:shadow-lg cursor-pointer">
            חזרה ללוח הבקרה
          </button>
        )}
        <button onClick={onTrack} className="px-6 py-3 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-100 rounded-xl font-bold transition-colors cursor-pointer">
          למעקב אחרי הדרישה
        </button>
      </div>
    </div>
  );
}
