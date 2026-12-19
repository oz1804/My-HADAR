import { useMemo } from 'react';
import { HomeCard, HomeCardHeader, HomeLink } from './HomeParts';
import RequisitionNumber from '../Requisitions/RequisitionNumber';
import { StatusBadge } from '../Requisitions/RequisitionUiParts';
import { formatDate } from '../Requisitions/requisitionUi';
import { SUMMARY_TILES, countByFilter, latestRequisitions, formatShekel } from '../../utils/homeDashboard';

// צבעי המשבצות. משבצת עם 0 נשארת אפורה כדי שלא תמשוך את העין
const TILE_TONES = {
  gray: { box: 'bg-gray-50 border-gray-100 dark:bg-gray-700/40 dark:border-gray-700', num: 'text-gray-900 dark:text-white' },
  blue: { box: 'bg-blue-50 border-blue-100 dark:bg-blue-900/20 dark:border-blue-900/50', num: 'text-blue-700 dark:text-blue-300' },
  amber: { box: 'bg-amber-50 border-amber-200 dark:bg-amber-900/20 dark:border-amber-900/50', num: 'text-amber-700 dark:text-amber-300' },
  red: { box: 'bg-rose-50 border-rose-200 dark:bg-rose-900/20 dark:border-rose-900/50', num: 'text-rose-700 dark:text-rose-300' }
};

// ==========================================
// "הדרישות שלי" בעמוד הבית: משבצות לפי סטטוס (לחיצה פותחת את הרשימה מסוננת)
// ו-5 הדרישות האחרונות לפי תאריך היצירה
// ==========================================
export default function HomeRequisitionsCard({ requisitions = [], onOpenList, onOpenRequisition, className = '' }) {
  const latest = useMemo(() => latestRequisitions(requisitions, 5), [requisitions]);

  return (
    <HomeCard className={className} aria-labelledby="home-reqs-title" data-testid="home-requisitions">
      <HomeCardHeader icon="list" title="הדרישות שלי" id="home-reqs-title">
        <HomeLink onClick={() => onOpenList(null)}>לכל הדרישות</HomeLink>
      </HomeCardHeader>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
        {SUMMARY_TILES.map(tile => {
          const count = countByFilter(requisitions, tile.filter);
          const tone = TILE_TONES[count > 0 ? tile.tone : 'gray'];
          return (
            <button
              key={tile.id}
              type="button"
              data-testid={`home-tile-${tile.id}`}
              onClick={() => onOpenList(tile.filter)}
              aria-label={`${tile.label}: ${count}. פתיחת הרשימה מסוננת`}
              className={`text-start rounded-2xl border px-4 py-3 transition-colors cursor-pointer hover:brightness-95 dark:hover:brightness-110 outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${tone.box}`}
            >
              <div className={`text-3xl font-black leading-tight ${tone.num}`}>{count}</div>
              <div className="text-sm font-semibold text-gray-600 dark:text-gray-300">{tile.label}</div>
            </button>
          );
        })}
      </div>

      {latest.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400 py-6 text-center">עדיין אין לך דרישות. פריטים שתוסיף לסל ותשלח יופיעו כאן.</p>
      ) : (
        <table className="w-full text-sm" data-testid="home-latest">
          <caption className="sr-only">הדרישות האחרונות</caption>
          <thead>
            <tr className="text-xs text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-gray-700">
              <th scope="col" className="text-start font-semibold py-2 pe-2">מספר</th>
              <th scope="col" className="text-start font-semibold py-2 px-2">תיאור</th>
              <th scope="col" className="text-start font-semibold py-2 px-2 hidden md:table-cell">נוצרה</th>
              <th scope="col" className="text-start font-semibold py-2 px-2 hidden md:table-cell">סכום</th>
              <th scope="col" className="text-start font-semibold py-2 ps-2">סטטוס</th>
            </tr>
          </thead>
          <tbody>
            {latest.map(req => (
              <tr
                key={req.id}
                onClick={() => onOpenRequisition(req.id)}
                className="border-b border-gray-50 dark:border-gray-700/60 last:border-0 cursor-pointer hover:bg-blue-50/40 dark:hover:bg-gray-700/40 transition-colors"
              >
                <td className="py-2.5 pe-2 align-middle">
                  {/* הכפתור נותן גישה מהמקלדת; כל השורה לחיצה בעכבר */}
                  <button type="button" onClick={(e) => { e.stopPropagation(); onOpenRequisition(req.id); }} className="text-start cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-blue-400 rounded" aria-label={`פתיחת דרישה ${req.description || ''}`}>
                    <RequisitionNumber req={req} />
                  </button>
                </td>
                <td className="py-2.5 px-2 align-middle text-gray-800 dark:text-gray-200">
                  <span className="line-clamp-2">{req.description || '—'}</span>
                </td>
                <td className="py-2.5 px-2 align-middle text-gray-600 dark:text-gray-300 whitespace-nowrap hidden md:table-cell">{formatDate(req.creationDate)}</td>
                <td className="py-2.5 px-2 align-middle text-gray-800 dark:text-gray-200 whitespace-nowrap hidden md:table-cell">{formatShekel(req.total)}</td>
                <td className="py-2.5 ps-2 align-middle"><StatusBadge status={req.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </HomeCard>
  );
}
