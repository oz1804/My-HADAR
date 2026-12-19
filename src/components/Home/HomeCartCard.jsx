import { useMemo } from 'react';
import { HomeCard, HomeCardHeader, HomeIcon, HomeLink } from './HomeParts';
import { useValidationRules } from '../../hooks/validationRulesContext';
import { cartSummary, formatShekel, currencySymbolOf } from '../../utils/homeDashboard';
import { requisitionRef } from '../../utils/requisitionNumbers';
import { orgText } from './homeLookups';

// כמה שורות מוצגות: בתצוגה המצומצמת (כשיש גם "ממתינים לאישורך") ובמורחבת (הסל תופס את כל הטור)
const COMPACT_LINES = 2;
const EXPANDED_LINES = 5;

const lineIcon = (line) => (line.lineType === 'שירות' ? 'service' : line.itemId ? 'box' : 'text');
const lineName = (line) => line.itemDescription || line.description || 'פריט ללא תיאור';
const lineMeta = (line) => {
  const symbol = currencySymbolOf(line.currency || line.distributions?.[0]?.currency);
  const price = Number(line.unitPrice || 0).toLocaleString('he-IL', { maximumFractionDigits: 2 });
  const prefix = line.lineType === 'שירות' ? 'שירות · ' : !line.itemId ? 'ללא מק"ט · ' : '';
  return `${prefix}${line.quantity} × ${symbol}${price}`;
};

// ==========================================
// "הסל שלך" בעמוד הבית (מוצג רק כשיש בסל שורות, או כשדרישה פתוחה לעריכה)
// expanded: אין ממתינים לאישור - הסל מקבל את כל הטור ומציג את השורות עם מה שחסר בכל אחת
// ==========================================
export default function HomeCartCard({ cartLines = [], lockedLines = [], editingRequisition = null, globalOrg = '', expanded = false, onOpenCheckout }) {
  const rules = useValidationRules();
  const summary = useMemo(() => cartSummary(cartLines, lockedLines, rules), [cartLines, lockedLines, rules]);
  const limit = expanded ? EXPANDED_LINES : COMPACT_LINES;
  const shown = summary.lines.slice(0, limit);
  const hidden = summary.lines.slice(limit);
  const hiddenTotal = hidden.reduce((s, l) => s + l.amount, 0);
  const title = editingRequisition ? `עריכת דרישה ${requisitionRef(editingRequisition)}` : 'הסל שלך';
  const rowsLabel = summary.count === 1 ? 'שורה אחת' : `${summary.count} שורות`;

  return (
    <HomeCard
      className={expanded ? 'flex-1 flex flex-col' : ''}
      aria-labelledby="home-cart-title"
      data-testid="home-cart"
      data-expanded={expanded ? 'true' : 'false'}
    >
      <HomeCardHeader icon="cart" title={title} id="home-cart-title">
        {expanded
          ? <HomeLink onClick={onOpenCheckout}>עריכה בסל</HomeLink>
          : <span className="text-sm font-bold text-blue-600 dark:text-blue-400">{rowsLabel}</span>}
      </HomeCardHeader>

      {expanded && (
        <p className="text-sm text-gray-500 dark:text-gray-400 -mt-2 mb-2">
          {rowsLabel}{globalOrg ? ` · ארגון מלאי ${orgText(globalOrg)}` : ''}
        </p>
      )}

      <ul className="divide-y divide-gray-100 dark:divide-gray-700/60" data-testid="home-cart-lines">
        {shown.map(({ line, amount, issue, issueCount }) => (
          <li key={line.id} className={`flex items-center gap-3 ${expanded ? 'py-2.5' : 'py-2'}`}>
            {expanded && (
              <span className="w-11 h-11 rounded-xl bg-gray-100 dark:bg-gray-700 text-gray-400 dark:text-gray-500 flex items-center justify-center shrink-0">
                <HomeIcon name={lineIcon(line)} className="w-5 h-5" strokeWidth={1.5} />
              </span>
            )}
            <div className="flex-1 min-w-0">
              <div className={`text-sm text-gray-800 dark:text-gray-100 truncate ${expanded ? 'font-bold' : ''}`} title={lineName(line)}>
                {lineName(line)}{!expanded && <span className="text-gray-500 dark:text-gray-400"> × {line.quantity}</span>}
              </div>
              {expanded && <div className="text-xs text-gray-500 dark:text-gray-400">{lineMeta(line)}</div>}
              {expanded && issue && (
                <div className="flex items-start gap-1 text-xs font-bold text-amber-700 dark:text-amber-400 mt-0.5" data-testid="home-cart-issue">
                  <HomeIcon name="info" className="w-3.5 h-3.5 shrink-0 mt-px" strokeWidth={2.5} />
                  <span className="line-clamp-2" title={issue}>{issue}{issueCount > 1 ? ` (ועוד ${issueCount - 1})` : ''}</span>
                </div>
              )}
            </div>
            <span className="text-sm font-black text-gray-900 dark:text-white whitespace-nowrap">{formatShekel(amount)}</span>
          </li>
        ))}
        {hidden.length > 0 && (
          <li className="flex items-center justify-between py-2 text-sm">
            <span className="text-gray-500 dark:text-gray-400">{hidden.length === 1 ? 'ועוד שורה אחת' : `ועוד ${hidden.length} שורות`}</span>
            <span className="font-black text-gray-900 dark:text-white whitespace-nowrap">{formatShekel(hiddenTotal)}</span>
          </li>
        )}
        {summary.lockedCount > 0 && (
          <li className="flex items-center gap-1.5 py-2 text-xs text-gray-500 dark:text-gray-400">
            <HomeIcon name="lock" className="w-3.5 h-3.5" />
            {summary.lockedCount === 1 ? 'ועוד שורה מאושרת (נעולה)' : `ועוד ${summary.lockedCount} שורות מאושרות (נעולות)`}
          </li>
        )}
      </ul>

      <div className={`flex items-center justify-between pt-3 text-base ${expanded ? 'mt-auto' : ''}`}>
        <span className="font-black text-gray-900 dark:text-white">סה"כ</span>
        <span className="font-black text-gray-900 dark:text-white" data-testid="home-cart-total">{formatShekel(summary.total)}</span>
      </div>

      {summary.linesWithIssues > 0 && (
        <p className="flex items-center gap-1.5 mt-2 text-sm font-bold text-amber-700 dark:text-amber-400" data-testid="home-cart-warning">
          <HomeIcon name="info" className="w-4 h-4 shrink-0" strokeWidth={2.5} />
          {summary.linesWithIssues === 1 ? 'בשורה אחת חסרים פרטים' : `ב-${summary.linesWithIssues} שורות חסרים פרטים`}
        </p>
      )}

      <button
        type="button"
        onClick={onOpenCheckout}
        className="mt-4 w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-800"
      >
        המשך להשלמת הדרישה
      </button>
    </HomeCard>
  );
}
