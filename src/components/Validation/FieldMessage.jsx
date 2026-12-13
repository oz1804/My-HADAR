import { SEVERITY_TEXT } from './fieldTone';

// ==========================================
// הודעות ולידציה של שדה: תמיד מתחת לשדה, בנוסח מלא, בכל רוחב מסך
// (שורת התווית מציגה רק את התווית)
// ==========================================

const ICONS = {
  ERROR: 'M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z',
  WARNING: 'M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z',
  INFO: 'M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z'
};


export function SeverityIcon({ severity, className = 'w-4 h-4' }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className={className} aria-hidden="true">
      <path fillRule="evenodd" d={ICONS[severity] || ICONS.INFO} clipRule="evenodd" />
    </svg>
  );
}

// מתחת לשדה (force נשאר לתאימות, ההודעה מוצגת בכל מקרה)
// eslint-disable-next-line no-unused-vars
export function FieldMessageBelow({ messages = [], className = '', force = false }) {
  if (!messages.length) return null;
  return (
    <ul className={`mt-1.5 space-y-1 ${className}`} data-testid="field-message-below">
      {messages.map(m => (
        <li
          key={m.key}
          role={m.severity === 'ERROR' ? 'alert' : undefined}
          data-validation-severity={m.severity}
          className={`flex items-start gap-1.5 text-[11px] font-semibold leading-snug ${SEVERITY_TEXT[m.severity]}`}
        >
          <SeverityIcon severity={m.severity} className="w-3.5 h-3.5 shrink-0 mt-px" />
          <span className="min-w-0 break-words">{m.message}</span>
        </li>
      ))}
    </ul>
  );
}

// שורת התווית של שדה: רק התווית. ההודעות מוצגות מתחת לשדה (FieldMessageBelow).
// messages ו-compact נשארים בחתימה לתאימות עם הקריאות הקיימות
// eslint-disable-next-line no-unused-vars
export function FieldLabelRow({ messages = [], compact = false, className = '', children }) {
  return (
    <div className={`flex items-start justify-between gap-2 min-w-0 ${className}`}>
      {children}
    </div>
  );
}
