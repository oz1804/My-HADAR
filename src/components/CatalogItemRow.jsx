import React, { useState } from 'react';
import BlanketBadge from './common/BlanketBadge';

export default function CatalogItemRow({ 
  item, 
  onAddToCart, 
  onQuickOrder, 
  onToggleFavorite, 
  isFavorite, 
  onNavigate 
}) {
  const [quantity, setQuantity] = useState(1);

  if (!item) return null;

  // הגדרת סמל המטבע בהתאם לנתוני הקטלוג
  const currencySymbol = item.currency === 'USD' ? '$' : item.currency === 'EUR' ? '€' : '₪';
  const hasPrice = item.price !== null && item.price !== undefined && item.price > 0;

  // שורת שירות מהזמנת מסגרת: אין לה דף פריט ומועדפים; במקום יצרן מוצג הספק
  const isService = !!item.isBlanketService;
  const goDetails = () => { if (!isService && onNavigate) onNavigate('item-details', item.id); };

  const handleQtyChange = (val) => {
    const qty = Number(val);
    if (qty > 0) setQuantity(qty);
  };

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:shadow-md transition-all duration-200 group relative" dir="rtl">
      
      {/* --- אזור 1: תמונה ומידע על הפריט (לחיץ למעבר לדף הפריט) --- */}
      <div 
        onClick={goDetails}
        className={`flex-1 min-w-0 flex items-center gap-4 ${isService ? '' : 'cursor-pointer'}`}
      >
        {/* --- התמונת מוצר או ה-Placeholder הזהה לדף הפריט --- */}
        <div className="w-16 h-16 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 flex items-center justify-center shrink-0 overflow-hidden shadow-inner">
          {isService ? (
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor" className="w-8 h-8 text-indigo-300 dark:text-indigo-700" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M11.42 15.17 17.25 21A2.652 2.652 0 0 0 21 17.25l-5.877-5.877M11.42 15.17l2.496-3.03c.317-.384.74-.626 1.208-.766M11.42 15.17l-4.655 5.653a2.548 2.548 0 1 1-3.586-3.586l6.837-5.63m5.108-.233c.55-.164 1.163-.188 1.743-.14a4.5 4.5 0 0 0 4.486-6.336l-3.276 3.277a3.004 3.004 0 0 1-2.25-2.25l3.276-3.276a4.5 4.5 0 0 0-6.336 4.486c.091 1.076-.071 2.264-.904 2.95l-.102.085m-1.745 1.437L5.909 7.5H4.5L2.25 3.75l1.5-1.5L7.5 4.5v1.409l4.26 4.26m-1.745 1.437 1.745-1.437m6.615 8.206L15.75 15.75M4.867 19.125h.008v.008h-.008v-.008Z" />
            </svg>
          ) : item.imageUrl ? (
            <img 
              src={item.imageUrl} 
              alt={item.description} 
              className="w-full h-full object-contain mix-blend-multiply dark:mix-blend-normal p-1"
            />
          ) : (
            // ה-Placeholder האחיד מתוך ItemDetails.jsx
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor" className="w-8 h-8 text-gray-300 dark:text-gray-500">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 7.5l-9-5.25L3 7.5m18 0l-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9" />
            </svg>
          )}
        </div>

        {/* מידע טקסטואלי */}
        <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
          <div className="min-w-0 shrink-0 flex flex-wrap items-center gap-1.5">
            {isService ? (
              <span className="text-[11px] font-black text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-900/30 px-2 py-0.5 rounded-md">שירות</span>
            ) : (
              <span className="font-mono text-[11px] font-black text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded-md">
                {item.sku}
              </span>
            )}
            <BlanketBadge item={item} />
          </div>
          
          <div className="min-w-0">
            <h4 className="font-bold text-gray-900 dark:text-white text-sm sm:text-base group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-1">
              {item.description}
            </h4>
            <p className="text-[11px] text-gray-400 dark:text-gray-500 font-bold mt-0.5 tracking-wide">
              {isService
                ? <>ספק: <span className="text-gray-600 dark:text-gray-300 font-extrabold">{item.supplierName || 'לא הוגדר'}</span></>
                : <>יצרן: <span className="text-gray-600 dark:text-gray-300 font-extrabold">{item.manufacturer || 'לא הוגדר'}</span></>}
            </p>
          </div>
        </div>
      </div>

      {/* --- אזור 2: מחיר, כמות ולחצני פעולה מהירה --- */}
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between md:justify-end gap-3 shrink-0 border-t md:border-t-0 pt-3 md:pt-0 border-gray-100 dark:border-gray-700">
        
        {/* תצוגת מחיר */}
        <div className="flex flex-col items-end min-w-[90px] justify-center ml-2">
          {hasPrice ? (
            <>
              <span className="font-black text-gray-900 dark:text-white text-base font-mono">
                {currencySymbol}{item.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </span>
              <span className="text-[10px] text-gray-400 font-extrabold uppercase font-mono tracking-wider">{item.uom}</span>
            </>
          ) : (
            <span className="text-[10px] font-black text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 px-2 py-0.5 rounded-md border border-amber-100 dark:border-amber-900/30">
              ללא מחירון
            </span>
          )}
        </div>

        {/* בורר כמות פנימי */}
        <div className="flex items-center gap-1 bg-gray-50 dark:bg-gray-900 p-1 rounded-xl border border-gray-200 dark:border-gray-700 h-9">
          <input 
            type="number" 
            min="1" 
            value={quantity}
            onChange={(e) => handleQtyChange(e.target.value)}
            className="w-10 text-center bg-transparent border-0 font-black text-sm text-gray-900 dark:text-white p-0 focus:ring-0 outline-none font-mono"
          />
        </div>

        {/* חלונית כפתורי הרכש */}
        <div className="flex items-center gap-1.5 h-9">
          
          {/* כפתור 1: הוספה/הסרה ממועדפים (ממוקם מעל כולם בפינה בנייד) */}
          {!isService && <button 
            onClick={(e) => {
              e.stopPropagation(); // מונע כניסה לדף הפריט בעת לחיצה על הלב
              if (onToggleFavorite) onToggleFavorite(item.id);
            }}
            className={`absolute top-2 left-2 p-1.5 rounded-full border transition-all duration-300 cursor-pointer hover:scale-110 active:scale-95 z-10 sm:relative sm:top-auto sm:left-auto sm:rounded-xl sm:p-2 sm:h-full sm:w-9 sm:flex sm:items-center sm:justify-center ${
              isFavorite 
                ? 'bg-rose-100 border-rose-300 text-rose-600 dark:bg-rose-950/50 dark:border-rose-900' 
                : 'bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm border-gray-200 text-gray-400 hover:text-rose-500 hover:bg-rose-50 dark:border-gray-700 dark:hover:bg-gray-700'
            }`}
            title={isFavorite ? 'הסר ממועדפים' : 'הוסף למועדפים'}
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill={isFavorite ? "currentColor" : "none"} viewBox="0 0 24 24" strokeWidth={isFavorite ? 1.5 : 2} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
            </svg>
          </button>}

          {/* כפתור 2: הוספה רגילה לסל */}
          <button 
            onClick={() => onAddToCart && onAddToCart(item.id, quantity)}
            className="px-3 h-full bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 border border-blue-100 dark:border-blue-900/40 rounded-xl font-bold text-xs hover:bg-blue-600 hover:text-white dark:hover:bg-blue-600 hover:shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
            title="הוסף לסל הנוכחי"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            <span className="hidden lg:inline">הוסף לסל</span>
          </button>

          {/* כפתור 3: הזמנה מהירה (הוספה ומעבר לקופה) */}
          <button 
            onClick={() => onQuickOrder && onQuickOrder(item.id, quantity)}
            className="px-3 h-full bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-black text-xs shadow-sm hover:shadow transition-all flex items-center gap-1.5 cursor-pointer"
            title="בצע רכש מהיר ומעבר מיידי לקופה"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
            </svg>
            <span>הזמנה מהירה</span>
          </button>
          
        </div>

      </div>

    </div>
  );
}