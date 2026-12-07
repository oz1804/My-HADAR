import React, { useState } from 'react';
import BlanketBadge from './common/BlanketBadge';

export default function CatalogItemCard({ 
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
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl flex flex-col hover:shadow-xl transition-all duration-300 group overflow-hidden relative h-full" dir="rtl">
      
      {/* --- אזור 1: תמונת המוצר וכפתור מועדפים --- */}
      <div className="relative w-full h-48 bg-gray-50 dark:bg-gray-900 border-b border-gray-100 dark:border-gray-700 flex items-center justify-center shrink-0">
        
        {/* כפתור מועדפים צף */}
        {!isService && <button 
          onClick={(e) => {
            e.stopPropagation();
            if (onToggleFavorite) onToggleFavorite(item.id);
          }}
          className={`absolute top-3 left-3 p-2 rounded-full z-10 backdrop-blur-md shadow-sm transition-all duration-300 cursor-pointer hover:scale-110 active:scale-95 ${
            isFavorite 
              ? 'bg-rose-100/90 text-rose-600 border border-rose-200 dark:bg-rose-900/50 dark:border-rose-800' 
              : 'bg-white/80 text-gray-400 border border-gray-200 hover:text-rose-500 hover:bg-rose-50 dark:bg-gray-800/80 dark:border-gray-600 dark:hover:bg-gray-700'
          }`}
          title={isFavorite ? 'הסר ממועדפים' : 'הוסף למועדפים'}
        >
          <svg xmlns="http://www.w3.org/2000/svg" fill={isFavorite ? "currentColor" : "none"} viewBox="0 0 24 24" strokeWidth={isFavorite ? 1.5 : 2} stroke="currentColor" className="w-5 h-5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
          </svg>
        </button>}

        {/* תמונה לחיצה (למעבר לדף פריט) */}
        <div 
          onClick={goDetails}
          className={`w-full h-full flex items-center justify-center p-4 ${isService ? '' : 'cursor-pointer'}`}
        >
          {isService ? (
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor" className="w-16 h-16 text-indigo-300 dark:text-indigo-700 group-hover:scale-110 transition-transform duration-300">
              <path strokeLinecap="round" strokeLinejoin="round" d="M11.42 15.17 17.25 21A2.652 2.652 0 0 0 21 17.25l-5.877-5.877M11.42 15.17l2.496-3.03c.317-.384.74-.626 1.208-.766M11.42 15.17l-4.655 5.653a2.548 2.548 0 1 1-3.586-3.586l6.837-5.63m5.108-.233c.55-.164 1.163-.188 1.743-.14a4.5 4.5 0 0 0 4.486-6.336l-3.276 3.277a3.004 3.004 0 0 1-2.25-2.25l3.276-3.276a4.5 4.5 0 0 0-6.336 4.486c.091 1.076-.071 2.264-.904 2.95l-.102.085m-1.745 1.437L5.909 7.5H4.5L2.25 3.75l1.5-1.5L7.5 4.5v1.409l4.26 4.26m-1.745 1.437 1.745-1.437m6.615 8.206L15.75 15.75M4.867 19.125h.008v.008h-.008v-.008Z" />
            </svg>
          ) : item.imageUrl ? (
            <img 
              src={item.imageUrl} 
              alt={item.description} 
              className="max-w-full max-h-full object-contain mix-blend-multiply dark:mix-blend-normal group-hover:scale-105 transition-transform duration-300"
            />
          ) : (
            // Placeholder תואם לדף הפריט ולשורה
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor" className="w-16 h-16 text-gray-300 dark:text-gray-600 group-hover:scale-110 transition-transform duration-300">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 7.5l-9-5.25L3 7.5m18 0l-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9" />
            </svg>
          )}
        </div>
      </div>

      {/* --- אזור 2: פרטי המוצר (Flex-1 כדי לדחוף את הכפתורים למטה באחידות) --- */}
      <div 
        onClick={goDetails}
        className={`p-4 flex flex-col flex-1 ${isService ? '' : 'cursor-pointer'}`}
      >
        <div className="flex flex-wrap items-center gap-2 mb-2 shrink-0">
          {isService ? (
            <span className="text-[10px] font-black text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-900/30 px-2 py-0.5 rounded-md">שירות</span>
          ) : (
            <span className="font-mono text-[10px] font-black text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded-md">
              {item.sku}
            </span>
          )}
          <BlanketBadge item={item} />
          {item.manufacturerSku && (
            <span className="font-mono text-[10px] font-bold text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded-md truncate max-w-[100px]" title="מק&quot;ט יצרן">
              {item.manufacturerSku}
            </span>
          )}
        </div>

        <h4 className="font-bold text-gray-900 dark:text-white text-sm group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-2 min-h-[2.5rem]">
          {item.description}
        </h4>
        
        <p className="text-[11px] text-gray-400 dark:text-gray-500 font-bold mt-1">
          {isService
            ? <>ספק: <span className="text-gray-600 dark:text-gray-300 font-extrabold">{item.supplierName || 'לא הוגדר'}</span></>
            : <>יצרן: <span className="text-gray-600 dark:text-gray-300 font-extrabold">{item.manufacturer || 'לא הוגדר'}</span></>}
        </p>

        {/* מחיר - נדחף תמיד לתחתית אזור הטקסט */}
        <div className="mt-auto pt-4 flex items-end justify-between">
          {hasPrice ? (
            <div className="flex items-baseline gap-1">
              <span className="font-black text-gray-900 dark:text-white text-xl font-mono">
                {currencySymbol}{item.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </span>
              <span className="text-[10px] text-gray-400 font-extrabold uppercase font-mono tracking-wider">
                /{item.uom}
              </span>
            </div>
          ) : (
            <span className="text-[11px] font-black text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 px-2.5 py-1 rounded-lg border border-amber-100 dark:border-amber-900/30">
              ללא מחירון
            </span>
          )}
        </div>
      </div>

      {/* --- אזור 3: בחירת כמות ופעולות רכש --- */}
      <div className="p-4 pt-0 mt-auto shrink-0 space-y-3">
        
        {/* בורר כמות מעוצב לרוחב הכרטיסייה */}
        <div className="flex items-center justify-between bg-gray-50 dark:bg-gray-900/50 p-1.5 rounded-xl border border-gray-200 dark:border-gray-700">
          <label className="text-[11px] font-black text-gray-500 dark:text-gray-400 px-2 uppercase">כמות</label>
          <div className="flex items-center gap-1">
            <button 
              onClick={() => handleQtyChange(quantity - 1)}
              disabled={quantity <= 1}
              className="w-7 h-7 flex items-center justify-center bg-white dark:bg-gray-800 rounded-lg shadow-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 disabled:opacity-50 transition-colors cursor-pointer"
            >
              -
            </button>
            <input 
              type="number" 
              min="1" 
              value={quantity}
              onChange={(e) => handleQtyChange(e.target.value)}
              className="w-10 text-center bg-transparent border-0 font-black text-sm text-gray-900 dark:text-white p-0 focus:ring-0 outline-none font-mono"
            />
            <button 
              onClick={() => handleQtyChange(quantity + 1)}
              className="w-7 h-7 flex items-center justify-center bg-white dark:bg-gray-800 rounded-lg shadow-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 transition-colors cursor-pointer"
            >
              +
            </button>
          </div>
        </div>

        {/* כפתורי הוספה */}
        <div className="grid grid-cols-2 gap-2">
          <button 
            onClick={() => onAddToCart && onAddToCart(item.id, quantity)}
            className="w-full py-2.5 bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 border border-blue-100 dark:border-blue-900/40 rounded-xl font-bold text-xs hover:bg-blue-600 hover:text-white dark:hover:bg-blue-600 hover:shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            title="הוסף לסל"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            הוסף לסל
          </button>

          <button 
            onClick={() => onQuickOrder && onQuickOrder(item.id, quantity)}
            className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-bold text-xs shadow-sm hover:shadow transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            title="הזמנה מהירה"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
            </svg>
            הזמנה מהירה
          </button>
        </div>

      </div>
    </div>
  );
}