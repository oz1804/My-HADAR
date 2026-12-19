import { useEffect, useRef, useState } from 'react';
import { distributionBalance, previewCopy, describeDistribution } from '../../utils/distributionCopy';

const fmtQty = (n) => Number(n || 0).toLocaleString('he-IL', { maximumFractionDigits: 4 });
const lineTitle = (line) => line.itemDescription || line.description || 'שורה ללא תיאור';

// מה יקרה בשורת היעד (שורה קצרה מתחת לשם השורה)
const targetNote = (p) => {
  const notes = [];
  if (p.replaces > 0) notes.push(p.replaces === 1 ? 'החלוקה הקיימת תוחלף' : `${p.replaces} החלוקות הקיימות יוחלפו`);
  if (p.dropped > 0) notes.push(`הכמות לא מתחלקת לכל החלוקות: ${p.created === 1 ? 'תיווצר חלוקה אחת' : `ייווצרו ${p.created}`} מתוך ${p.created + p.dropped}`);
  if (p.inventory) notes.push('יעד מלאי: בלי סוג הוצאה ויחידה מממנת');
  return notes;
};

// ==========================================
// חלון "החל על שורות אחרות": מציג את החלוקה של שורת המקור ואת שאר השורות לבחירה (כולן מסומנות כברירת מחדל)
// ==========================================
// initialSelected: השורות שמסומנות בפתיחה (מהרמז - רק השורה החדשה). בלי - כל השורות
export default function CopyDistributionsModal({ source, sourceIndex, lines = [], initialSelected = null, onApply, onClose }) {
  const others = lines.filter(l => l.id !== source.id);
  const [selected, setSelected] = useState(() => (
    Array.isArray(initialSelected) ? others.filter(l => initialSelected.includes(l.id)).map(l => l.id) : others.map(l => l.id)
  ));
  const [error, setError] = useState('');
  const balance = distributionBalance(source);
  const dialogRef = useRef(null);

  useEffect(() => {
    const prev = document.activeElement;
    dialogRef.current?.querySelector('input, button')?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [onClose]);

  const allSelected = selected.length === others.length;
  const toggle = (id) => { setError(''); setSelected(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])); };
  const toggleAll = () => { setError(''); setSelected(allSelected ? [] : others.map(l => l.id)); };
  const apply = () => {
    if (selected.length === 0) { setError('יש לבחור לפחות שורה אחת'); return; }
    onApply(selected);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-900/60 backdrop-blur-sm animate-fade-in p-4" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="copy-dists-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-gray-800 rounded-3xl shadow-2xl w-full max-w-2xl p-6 sm:p-8 border border-gray-100 dark:border-gray-700 max-h-[90vh] overflow-y-auto"
        dir="rtl"
        data-testid="copy-dists-modal"
      >
        <h3 id="copy-dists-title" className="text-xl font-black text-gray-900 dark:text-white mb-1">החלת החלוקה על שורות אחרות</h3>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-5">
          החלוקה של שורה {sourceIndex} תועתק לפי אחוזים לשורות שתבחר. החלוקות הקיימות בשורות האלה יוחלפו.
        </p>

        {/* החלוקה שתועתק */}
        <div className="rounded-2xl border border-purple-100 dark:border-purple-900/50 bg-purple-50/50 dark:bg-purple-900/10 p-4 mb-5">
          <div className="text-xs font-black text-purple-700 dark:text-purple-300 mb-2">
            שורה {sourceIndex}: {lineTitle(source)}
          </div>
          <ul className="space-y-1.5" data-testid="copy-dists-source">
            {(source.distributions || []).map(d => {
              const pct = balance.quantity > 0 ? (Number(d.quantity) || 0) / balance.quantity * 100 : Number(d.percentage) || 0;
              return (
                <li key={d.id} className="flex items-start gap-3 text-sm">
                  <span className="font-black text-gray-900 dark:text-white w-14 shrink-0 font-mono">{fmtQty(Math.round(pct * 100) / 100)}%</span>
                  <span className="text-gray-700 dark:text-gray-300 min-w-0">{describeDistribution(d)}</span>
                </li>
              );
            })}
          </ul>
        </div>

        {!balance.balanced ? (
          <p role="alert" className="text-sm font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800/60 p-3 rounded-xl" data-testid="copy-dists-unbalanced">
            החלוקה בשורה הזו לא מאוזנת (חולק {fmtQty(balance.allocated)} מתוך {fmtQty(balance.quantity)}). יש לאזן אותה לפני שמחילים אותה על שורות אחרות.
          </p>
        ) : (
          <fieldset>
            <legend className="sr-only">השורות שיקבלו את החלוקה</legend>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-black text-gray-800 dark:text-gray-200">השורות שיקבלו את החלוקה</span>
              <button type="button" onClick={toggleAll} className="text-sm font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer">
                {allSelected ? 'נקה הכל' : 'בחר הכל'}
              </button>
            </div>
            <ul className="divide-y divide-gray-100 dark:divide-gray-700 border border-gray-100 dark:border-gray-700 rounded-2xl" data-testid="copy-dists-targets">
              {others.map(line => {
                const idx = lines.findIndex(l => l.id === line.id) + 1;
                const notes = targetNote(previewCopy(source, line));
                const checked = selected.includes(line.id);
                return (
                  <li key={line.id}>
                    <label className="flex items-start gap-3 p-3 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/40">
                      <input type="checkbox" checked={checked} onChange={() => toggle(line.id)} className="mt-1 w-4 h-4 accent-blue-600 cursor-pointer" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold text-gray-900 dark:text-white">
                          שורה {idx}: {lineTitle(line)}
                        </span>
                        <span className="block text-xs text-gray-500 dark:text-gray-400">כמות {fmtQty(line.quantity)} {line.uom || ''}</span>
                        {notes.map(n => (
                          <span key={n} className="block text-xs font-semibold text-amber-700 dark:text-amber-400">{n}</span>
                        ))}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            {error && <p role="alert" className="text-sm font-bold text-rose-600 dark:text-rose-400 mt-2">{error}</p>}
          </fieldset>
        )}

        <div className="flex flex-col-reverse sm:flex-row gap-3 mt-6">
          <button type="button" onClick={onClose} className="flex-1 py-3 px-4 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-white rounded-xl font-bold transition-colors cursor-pointer border border-gray-200 dark:border-gray-600">
            {balance.balanced ? 'ביטול' : 'סגור'}
          </button>
          {balance.balanced && (
            <button type="button" onClick={apply} className="flex-1 py-3 px-4 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold transition-colors cursor-pointer" data-testid="copy-dists-apply">
              {selected.length === 1 ? 'החל על שורה אחת' : `החל על ${selected.length} שורות`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
