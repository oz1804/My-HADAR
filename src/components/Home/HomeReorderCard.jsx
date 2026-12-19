import { useMemo, useState } from 'react';
import { HomeCard, HomeCardHeader, HomeIcon } from './HomeParts';
import { recentItems, favoriteCatalogItems, itemAvailability, currencySymbolOf } from '../../utils/homeDashboard';

const TABS = [
  { id: 'recent', label: 'הזמנתי לאחרונה' },
  { id: 'favorites', label: 'מועדפים' }
];

function ReorderItem({ item, orgId, onAddToCart, onOpenItem }) {
  const availability = itemAvailability(item, orgId);
  const hasPrice = Number(item.price) > 0;
  return (
    <li className="snap-start shrink-0 w-[44%] sm:w-[30%] md:w-[23%] xl:w-auto border border-gray-100 dark:border-gray-700 rounded-2xl p-3 flex flex-col gap-1.5 bg-white dark:bg-gray-800" data-testid="home-reorder-item">
      <button
        type="button"
        onClick={() => onOpenItem(item.id)}
        className="h-24 rounded-xl bg-gray-100 dark:bg-gray-700/60 text-gray-400 dark:text-gray-500 flex items-center justify-center cursor-pointer hover:bg-gray-200/70 dark:hover:bg-gray-700 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        aria-label={`לדף הפריט: ${item.description}`}
      >
        {item.imageUrl
          ? <img src={item.imageUrl} alt="" className="max-h-full max-w-full object-contain" />
          : <HomeIcon name="box" className="w-10 h-10" strokeWidth={1.2} />}
      </button>
      <button type="button" onClick={() => onOpenItem(item.id)} className="text-start text-sm font-bold text-gray-900 dark:text-white leading-snug line-clamp-2 min-h-[2.5rem] cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 outline-none focus-visible:underline" title={item.description}>
        {item.description}
      </button>
      <span className="text-xs text-gray-400 font-mono" dir="ltr">{item.sku}</span>
      <span className="text-base font-black text-gray-900 dark:text-white">
        {hasPrice ? `${currencySymbolOf(item.currency)}${Number(item.price).toLocaleString('he-IL', { maximumFractionDigits: 2 })}` : <span className="inline-block text-[11px] font-black text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 px-2.5 py-1 rounded-lg border border-amber-100 dark:border-amber-900/30">ללא מחירון</span>}
      </span>
      {availability.orderable ? (
        <button
          type="button"
          onClick={() => onAddToCart(item.id, 1)}
          className="mt-auto flex items-center justify-center gap-1.5 py-1.5 rounded-xl border-2 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-sm font-bold hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          aria-label={`הוספה לסל: ${item.description}`}
        >
          <HomeIcon name="plus" className="w-4 h-4" strokeWidth={2.5} />
          הוסף לסל
        </button>
      ) : (
        <span className="mt-auto text-xs font-semibold text-gray-500 dark:text-gray-400 py-2 text-center" data-testid="home-reorder-unavailable">
          לא זמין להזמנה · {availability.reason}
        </span>
      )}
    </li>
  );
}

// ==========================================
// "הזמן שוב": 5 הפריטים האחרונים שהמשתמש הזמין, או המועדפים שלו.
// במחשב - שורה אחת; בטלפון - גלילה בהחלקה (הכרטיס החתוך בקצה מרמז שיש עוד)
// ==========================================
export default function HomeReorderCard({ requisitions = [], favoriteItems = [], globalOrg = '', onAddToCart, onOpenItem, onOpenFavorites, onOpenGuide }) {
  const recent = useMemo(() => recentItems(requisitions, 5), [requisitions]);
  const favorites = useMemo(() => favoriteCatalogItems(favoriteItems, 5), [favoriteItems]);
  const [tab, setTab] = useState(null); // null = ברירת מחדל: אחרונים, ואם אין - מועדפים
  const activeTab = tab || (recent.length === 0 && favorites.length > 0 ? 'favorites' : 'recent');
  const items = activeTab === 'recent' ? recent : favorites;

  return (
    <HomeCard aria-labelledby="home-reorder-title" data-testid="home-reorder">
      <HomeCardHeader icon="refresh" title="הזמן שוב" id="home-reorder-title">
        <div role="tablist" aria-label="סוג הפריטים" className="flex gap-1">
          {TABS.map(t => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              aria-controls="home-reorder-panel"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 rounded-xl text-sm font-bold transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${activeTab === t.id ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' : 'text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700/60'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </HomeCardHeader>

      <div id="home-reorder-panel" role="tabpanel" aria-labelledby="home-reorder-title">
        {items.length === 0 ? (
          <div className="text-sm text-gray-500 dark:text-gray-400 py-6 text-center" data-testid="home-reorder-empty">
            {activeTab === 'recent'
              ? <>כאן יופיעו פריטים שהזמנת. אפשר להתחיל בחיפוש בקטלוג, או לקרוא את <button type="button" onClick={onOpenGuide} className="font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer">המדריך למשתמש</button>.</>
              : <>עדיין אין לך פריטים מועדפים. אפשר לסמן פריט כמועדף בתוצאות החיפוש או בדף הפריט.</>}
          </div>
        ) : (
          <>
            <ul className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 -mb-2 custom-scrollbar xl:grid xl:grid-cols-5 xl:gap-4 xl:overflow-visible xl:pb-0 xl:mb-0">
              {items.map(item => (
                <ReorderItem key={item.id} item={item} orgId={globalOrg} onAddToCart={onAddToCart} onOpenItem={onOpenItem} />
              ))}
            </ul>
            {activeTab === 'favorites' && favoriteItems.length > items.length && (
              <div className="mt-3 text-center">
                <button type="button" onClick={onOpenFavorites} className="text-sm font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer">לכל המועדפים ({favoriteItems.length})</button>
              </div>
            )}
          </>
        )}
      </div>
    </HomeCard>
  );
}
