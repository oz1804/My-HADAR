import React, { useState, useEffect, useRef } from 'react';
import data from '../../data/data.json';
import BudgetLovFields from './BudgetLovFields';
import { getBudgetMessages } from '../../utils/budgetValidation';
import { runScreen, visibleMessages, messagesFor, hasBlocking } from '../../utils/validationEngine';
import { quickAddContext } from '../../utils/validationScreens';
import { useValidationRules } from '../../hooks/validationRulesContext';
import { FieldLabelRow, FieldMessageBelow} from '../Validation/FieldMessage';
import { fieldToneClass, focusFirstBlocking } from '../Validation/fieldTone';
import { effectiveServiceApprover } from '../../utils/lineDefaults';
import { budgetForNewLine } from '../../utils/inheritedBudget';

export default function QuickAddForm({
  onAddNewLine,
  onClose,
  hasLines,
  currentUser,
  buyerNotes,
  justification,
  headerProjectId,
  headerTaskId,
  headerExpTypeId,
  headerExpOrgId,
  isBudgetMixed,
  headerOrg,
  headerBuyer = '',
  headerRequester = '',
  headerServiceApprover = '',
  globalDestType,
  globalOrg = '',  // ארגון המלאי מברירות המחדל של המשתמש
  globalSubInv, 
  globalProject,   // <--- קבלת הפרויקט הגלובלי
  globalTask,      // <--- קבלת המשימה הגלובלית
  globalExpType,   // <--- קבלת סוג ההוצאה הגלובלי
  globalExpOrg,    // <--- קבלת היחידה המממנת הגלובלית
  budgetSource = null  // שורה בסל עם חלוקה אחת - הסעיף שלה הוא ברירת המחדל לשורה החדשה (inheritedBudget)
}) {
  // ברירת המחדל בלי שורת מקור: ערכי הכותרת, ואם אין - של המשתמש
  const headerFallback = {
    projectId: headerProjectId || globalProject || '',
    taskId: headerTaskId || globalTask || '',
    expenditureTypeId: headerExpTypeId || globalExpType || '',
    expenditureOrgId: headerExpOrgId || globalExpOrg || ''
  };
  // מפתח פשוט לשורת המקור, כדי לעדכן את הטופס רק כשהסעיף שלה באמת משתנה
  const sourceKey = budgetSource
    ? JSON.stringify([budgetSource.line.id, budgetSource.line.destinationType, budgetSource.dist.projectId, budgetSource.dist.taskId, budgetSource.dist.expenditureTypeId, budgetSource.dist.expenditureOrgId, budgetSource.dist.lovText || {}])
    : '';
  const getDefaultNeedByDate = () => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return d.toISOString().split('T')[0];
  };

  const [quickSearch, setQuickSearch] = useState('');
  const [quickItem, setQuickItem] = useState(null);
  const [quickDesc, setQuickDesc] = useState('');
  const [quickQty, setQuickQty] = useState(1);
  const [quickUom, setQuickUom] = useState('EA');
  const [quickPrice, setQuickPrice] = useState('');
  const [quickNeedBy, setQuickNeedBy] = useState(getDefaultNeedByDate());
  
  const [quickLineType, setQuickLineType] = useState('טובין');
  
  // שימוש בברירת המחדל הגלובלית לאתחול יעד הדרישה
  const initialDest = globalDestType || 'Expense';
  const [quickDest, setQuickDest] = useState(initialDest);
  
  const [quickCurrency, setQuickCurrency] = useState('ILS');
  const [quickExchangeDate, setQuickExchangeDate] = useState('');
  const [quickRate, setQuickRate] = useState(1);
  const [quickSupplier, setQuickSupplier] = useState('');
  const [quickQuality, setQuickQuality] = useState('');
  
  const [quickBuyer, setQuickBuyer] = useState(headerBuyer !== 'mixed' ? headerBuyer : '');
  // המזמין: המזמין של הדרישה, ובדרישה חדשה (או מזמינים שונים) - המשתמש עצמו
  const defaultRequester = headerRequester && headerRequester !== 'mixed' ? headerRequester : (currentUser?.id || '');
  const [quickRequester, setQuickRequester] = useState(defaultRequester);
  // מאשר השירות: מה שהמשתמש בחר; אחרת מאשר השירות של הדרישה, ובשורת שירות - המזמין
  const [quickApproverChoice, setQuickApproverChoice] = useState(null);
  const quickApprover = effectiveServiceApprover({
    choice: quickApproverChoice,
    fallback: headerServiceApprover !== 'mixed' ? headerServiceApprover : '',
    lineType: quickLineType,
    requester: quickRequester
  });

  const [quickBuyerNotes, setQuickBuyerNotes] = useState(buyerNotes);
  const [quickJustification, setQuickJustification] = useState(justification);

  // ארגון המלאי: של הדרישה, ואם אין אחד משותף - מברירות המחדל של המשתמש
  const [quickOrg, setQuickOrg] = useState(headerOrg && headerOrg !== 'mixed' ? headerOrg : (globalOrg || ''));
  
  // אתחול מחסן מברירת המחדל הגלובלית רק אם היעד הוא מלאי
  const [quickSubInv, setQuickSubInv] = useState((initialDest === 'Inventory' && globalSubInv) ? globalSubInv : ''); 

  // הודעת סיכום כשהוספת השורה נחסמה; ההודעות עצמן מוצגות ליד השדות (ולידציות "הוספה מהירה")
  const [errorMessage, setErrorMessage] = useState('');
  const [attempted, setAttempted] = useState(false);
  const formRef = useRef(null);
  const rules = useValidationRules();

  // --- אתחול חלוקה תקציבית: מהשורה הקיימת בסל עם חלוקה אחת, אחרת ערכי הכותרת / המשתמש ---
  const [quickDists, setQuickDists] = useState(() => [{
    id: Date.now(),
    percentage: 100,
    quantity: 1,
    ...budgetForNewLine(budgetSource, initialDest, headerFallback)
  }]);

  const [filteredItems, setFilteredItems] = useState([]);
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  // סנכרון אוטומטי מהכותרת לשורה המהירה
  useEffect(() => { setQuickBuyerNotes(buyerNotes); }, [buyerNotes]);
  useEffect(() => { setQuickJustification(justification); }, [justification]);
  useEffect(() => { setQuickOrg(headerOrg && headerOrg !== 'mixed' ? headerOrg : (globalOrg || '')); }, [headerOrg, globalOrg]);
  useEffect(() => { setQuickBuyer(headerBuyer !== 'mixed' ? headerBuyer : ''); }, [headerBuyer]);
  useEffect(() => { setQuickRequester(headerRequester && headerRequester !== 'mixed' ? headerRequester : (currentUser?.id || '')); }, [headerRequester, currentUser]);

  // לוגיקה אוטומטית לנעילת יעד דרישה כשנבחר "שירות"
  useEffect(() => {
    if (quickLineType === 'שירות') {
      setQuickDest('Expense');
      setQuickSubInv(''); 
      // שחזור ערכי הוצאה אם יש במעבר לשירות
      setQuickDists(prev => prev.map(d => ({
        ...d,
        expenditureTypeId: d.expenditureTypeId || headerExpTypeId || globalExpType || '',
        expenditureOrgId: d.expenditureOrgId || headerExpOrgId || globalExpOrg || ''
      })));
    }
  }, [quickLineType, headerExpTypeId, globalExpType, headerExpOrgId, globalExpOrg]);

  // מניעת איפוס מחסן בטעינה הראשונית כדי לשמר את העדפת המשתמש
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    // איפוס מחסן רק אם המשתמש משנה ארגון מלאי אקטיבית
    setQuickSubInv('');
  }, [quickOrg]);

  // סנכרון מול שינויי תקציב: שורת המקור בסל (אם יש), אחרת הכותרת (אם לא מעורבת)
  useEffect(() => {
    if (quickDists.length === 1 && (budgetSource || !isBudgetMixed)) {
      setQuickDists(prev => [{
        ...prev[0],
        lovText: undefined,
        ...budgetForNewLine(budgetSource, quickDest, headerFallback)
      }]);
    }
  }, [sourceKey, headerProjectId, headerTaskId, headerExpTypeId, headerExpOrgId, isBudgetMixed, globalProject, globalTask, globalExpType, globalExpOrg, quickDest]); // eslint-disable-line react-hooks/exhaustive-deps -- budgetSource נבדק דרך sourceKey

  // לוגיקה חכמה לניהול שערי חליפין
  useEffect(() => {
    if (quickCurrency === 'ILS') {
      setQuickRate(1);
      setQuickExchangeDate('');
    } else {
      const relevantRates = data.currencyExchangeRates?.filter(r => r.currency === quickCurrency) || [];
      if (relevantRates.length > 0) {
        relevantRates.sort((a, b) => new Date(b.date) - new Date(a.date));
        const latestRate = relevantRates[0];
        setQuickRate(latestRate.rate);
        setQuickExchangeDate(latestRate.date);
      } else {
        setQuickRate(1);
        setQuickExchangeDate('');
      }
    }
  }, [quickCurrency]);

  const handleExchangeDateChange = (date) => {
    setQuickExchangeDate(date);
    if (quickCurrency !== 'ILS') {
      const matched = data.currencyExchangeRates?.find(r => r.currency === quickCurrency && r.date === date);
      if (matched) setQuickRate(matched.rate);
    }
  };

  useEffect(() => {
    if (quickSearch.trim().length >= 2 && !quickItem) {
      const lowerSearch = quickSearch.toLowerCase();
      const results = data.catalogItems?.filter(i => 
        (i.sku && i.sku.toLowerCase().includes(lowerSearch)) || 
        (i.description && i.description.toLowerCase().includes(lowerSearch))
      ) || [];
      setFilteredItems(results);
    } else {
      setFilteredItems([]);
    }
  }, [quickSearch, quickItem]);

  const handleSelectQuickItem = (item) => {
    setQuickItem(item);
    setQuickSearch(item.sku);
    setQuickDesc(item.description);
    handleQuickUomChange(item.uom || 'EA');
    setQuickPrice(item.price ?? '');
    setFilteredItems([]);
    setIsSearchFocused(false);
    clearError('quickDesc');
  };

  const handleClearQuickItem = () => {
    setQuickItem(null);
    setQuickSearch('');
    setQuickDesc('');
    setQuickPrice('');
    handleQuickUomChange('EA');
  };

  const clearError = () => setErrorMessage('');

  const handleQuickQtyChange = (newQtyStr) => {
    const newQty = Number(newQtyStr) || 0;
    setQuickQty(newQty);
    clearError('quickQty');
    setQuickDists(prev => prev.map(d => ({
      ...d,
      quantity: quickUom === 'EA' ? Math.floor((d.percentage / 100) * newQty) : (d.percentage / 100) * newQty
    })));
  };

  const handleQuickUomChange = (newUom) => {
    setQuickUom(newUom);
    if (newUom === 'EA') {
      setQuickDists(prev => prev.map(d => ({
        ...d,
        quantity: Math.floor((d.percentage / 100) * quickQty)
      })));
    }
  };

  const handleQuickDistFieldChange = (distId, field, value) => {
    setQuickDists(prev => prev.map(d => {
      if (d.id !== distId) return d;
      let updated = { ...d, [field]: value };
      
      if (field === 'percentage') {
        updated.quantity = (Number(value) / 100) * quickQty;
        if (quickUom === 'EA') updated.quantity = Math.floor(updated.quantity);
      } else if (field === 'quantity') {
        updated.percentage = quickQty > 0 ? (Number(value) / quickQty) * 100 : 0;
      }
      return updated;
    }));
  };

  const handleAddQuickDist = () => {
    setQuickDists(prev => {
      const currentPct = prev.reduce((sum, d) => sum + Number(d.percentage || 0), 0);
      const remainingPct = Math.max(0, 100 - currentPct);
      let remainingQty = (remainingPct / 100) * quickQty;
      if (quickUom === 'EA') remainingQty = Math.floor(remainingQty);
      
      const last = prev[prev.length - 1];
      
      return [...prev, {
        id: Date.now() + Math.random(),
        percentage: remainingPct,
        quantity: remainingQty,
        projectId: last?.projectId || headerProjectId || globalProject || '',
        taskId: last?.taskId || headerTaskId || globalTask || '',
        expenditureTypeId: quickDest === 'Inventory' ? '' : (last?.expenditureTypeId || headerExpTypeId || globalExpType || ''),
        expenditureOrgId: quickDest === 'Inventory' ? '' : (last?.expenditureOrgId || headerExpOrgId || globalExpOrg || ''),
        lovText: { ...(last?.lovText || {}) }
      }];
    });
  };

  // --- ולידציות המסך (מוגדרות במסך ניהול המערכת) ---
  const allMessages = runScreen('QUICK_ADD', quickAddContext({
    itemId: quickItem?.id, description: quickItem ? quickItem.description : quickDesc,
    quantity: quickQty, uom: quickUom, unitPrice: quickPrice, needByDate: quickNeedBy, lineType: quickLineType,
    destinationType: quickDest, inventoryOrg: quickOrg, subInventory: quickSubInv, currency: quickCurrency, rate: quickRate,
    requester: quickRequester, serviceApprover: quickApprover, buyer: quickBuyer, distributions: quickDists
  }), rules);
  const messages = visibleMessages(allMessages, attempted);
  const qm = (field) => messagesFor(messages, field);

  const validateForm = () => {
    setAttempted(true);
    if (hasBlocking(allMessages)) {
      setErrorMessage('יש לתקן את השדות המסומנים לפני הוספת השורה.');
      focusFirstBlocking(formRef.current || document);
      return false;
    }
    setErrorMessage('');
    return true;
  };

  const handleSubmitQuickLine = () => {
    if (!validateForm()) return;

    onAddNewLine({
      itemId: quickItem?.id || null,
      sku: quickItem ? quickItem.sku : 'פריט חופשי',
      itemDescription: quickDesc,
      quantity: Number(quickQty),
      uom: quickUom,
      unitPrice: Number(quickPrice) || 0,
      needByDate: quickNeedBy,
      lineType: quickLineType,
      destinationType: quickDest,
      inventoryOrg: quickOrg,
      subInventory: quickDest === 'Inventory' ? quickSubInv : null, 
      currency: quickCurrency,
      exchangeDate: quickExchangeDate,
      rate: Number(quickRate),
      supplier: quickSupplier,
      qualityRequirement: quickQuality,
      buyer: quickBuyer,             
      requester: quickRequester,     
      serviceApprover: quickApprover,
      buyerNotes: quickBuyerNotes,
      justification: quickJustification,
      distributions: quickDists
    });

    handleClearQuickItem();
    setQuickQty(1);
    setQuickDesc('');
    setQuickPrice('');
    setQuickLineType('טובין');
    setQuickApproverChoice(null);
    setQuickSubInv('');
    setAttempted(false);
    if (hasLines && onClose) onClose();
  };


  const quickInputClass = "w-full p-2.5 border border-emerald-200 dark:border-emerald-800/50 rounded-lg bg-white dark:bg-gray-800 text-xs outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all disabled:bg-gray-100 disabled:dark:bg-gray-900/50 disabled:text-gray-500";
  const quickLabelClass = "block text-[10px] font-bold text-emerald-800/80 dark:text-emerald-300/80 mb-1 uppercase tracking-wider";

  const activeQuickOrg = quickOrg || '';
  const quickIsInventory = quickDest === 'Inventory';


  return (
    <div ref={formRef} className="bg-gradient-to-l from-emerald-50/50 to-white dark:from-emerald-900/10 dark:to-gray-800 rounded-2xl shadow-sm border-t-4 border-t-emerald-500 border-x border-b border-gray-100 dark:border-gray-700 p-6 mt-4 mb-4 animate-fade-in relative z-20 transition-all duration-300">
      
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
            <h3 className="font-bold text-gray-800 dark:text-gray-200 text-lg">הוספת שורה מהירה</h3>
            <span className="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 text-[10px] px-2 py-0.5 rounded-full font-black tracking-wider shadow-sm">חדש!</span>
        </div>
        {hasLines && onClose && (
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors cursor-pointer p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700" title="סגור חלונית">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        )}
      </div>

      {errorMessage && (
        <div className="mb-5 p-3.5 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800/50 rounded-xl flex items-start gap-3 animate-fade-in">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 text-red-500 shrink-0 mt-0.5">
            <path fillRule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12zM12 8.25a.75.75 0 01.75.75v3.75a.75.75 0 01-1.5 0V9a.75.75 0 01.75-.75zm0 8.25a.75.75 0 100-1.5.75.75 0 000 1.5z" clipRule="evenodd" />
          </svg>
          <div>
            <h4 className="text-xs font-black text-red-800 dark:text-red-400">שגיאת הזנה</h4>
            <p className="text-xs font-medium text-red-700 dark:text-red-300 mt-0.5">{errorMessage}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        
        {/* סוג שורה ראשון: קובע אילו שדות רלוונטיים (למשל מאשר שירות) */}
        <div className="md:col-span-2" data-validation-field="lineType">
          <FieldLabelRow messages={qm('lineType')}>
            <label className={quickLabelClass}>סוג שורה</label>
          </FieldLabelRow>
          <select 
            value={quickLineType} 
            onChange={(e) => setQuickLineType(e.target.value)} 
            disabled={!!quickItem}
            className={`${quickInputClass} ${fieldToneClass(qm('lineType'))}`}
          >
            <option value="טובין">טובין</option>
            <option value="שירות">שירות</option>
          </select>
          <FieldMessageBelow messages={qm('lineType')} />
        </div>

        <div className="md:col-span-2 relative">
          <label className={quickLabelClass}>חיפוש מק"ט</label>
          <div className="relative">
            <input 
              type="text" 
              value={quickSearch}
              onChange={(e) => { setQuickSearch(e.target.value); if (quickItem) handleClearQuickItem(); }}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setTimeout(() => setIsSearchFocused(false), 200)}
              placeholder='חפש מק"ט/תיאור...'
              className={quickInputClass}
            />
            {quickItem && (
              <button onClick={handleClearQuickItem} className="absolute left-2 top-2.5 text-gray-400 hover:text-red-500 cursor-pointer">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z" clipRule="evenodd" /></svg>
              </button>
            )}
          </div>
          {isSearchFocused && filteredItems.length > 0 && (
            <ul className="absolute top-full right-0 w-[300px] mt-1 bg-white dark:bg-gray-800 border border-emerald-100 dark:border-gray-600 shadow-xl rounded-xl max-h-60 overflow-y-auto z-50">
              {filteredItems.map(item => (
                <li key={item.id} onMouseDown={(e) => { e.preventDefault(); handleSelectQuickItem(item); }} className="p-3 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 cursor-pointer border-b border-gray-50 dark:border-gray-700/50 last:border-0 transition-colors">
                  <div className="font-mono text-xs text-emerald-600 dark:text-emerald-400 font-bold mb-0.5">{item.sku}</div>
                  <div className="text-sm text-gray-800 dark:text-gray-200 truncate">{item.description}</div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="md:col-span-3" data-validation-field="description">
          <FieldLabelRow messages={qm('description')}>
            <label className={quickLabelClass}>תיאור הפריט <span className="text-red-500">*</span></label>
          </FieldLabelRow>
          <input type="text" value={quickDesc} onChange={(e) => { setQuickDesc(e.target.value); clearError('quickDesc'); }} disabled={!!quickItem} placeholder="תיאור הפריט..." className={`${quickInputClass} ${fieldToneClass(qm('description'))}`} />
          <FieldMessageBelow messages={qm('description')} />
        </div>

        <div className="md:col-span-1" data-validation-field="quantity">
          <FieldLabelRow messages={qm('quantity')}>
            <label className={quickLabelClass}>כמות <span className="text-red-500">*</span></label>
          </FieldLabelRow>
          <input type="number" min="1" value={quickQty} onChange={(e) => handleQuickQtyChange(e.target.value)} className={`${quickInputClass} text-center font-bold font-mono ${fieldToneClass(qm('quantity'))}`} />
          <FieldMessageBelow messages={qm('quantity')} />
        </div>

        <div className="md:col-span-1" data-validation-field="uom">
          <FieldLabelRow messages={qm('uom')}>
            <label className={quickLabelClass}>יח' מידה</label>
          </FieldLabelRow>
          <select value={quickUom} disabled={!!quickItem} onChange={(e) => handleQuickUomChange(e.target.value)} className={`${quickInputClass} font-mono ${fieldToneClass(qm('uom'))}`}>
            {data.uoms?.map(u => <option key={u.code} value={u.code}>{u.code}</option>)}
          </select>
          <FieldMessageBelow messages={qm('uom')} />
        </div>

        <div className="md:col-span-1" data-validation-field="unitPrice">
          <FieldLabelRow messages={qm('unitPrice')}>
            <label className={quickLabelClass}>מחיר</label>
          </FieldLabelRow>
          <input type="number" min="0" step="0.01" value={quickPrice} onChange={(e) => setQuickPrice(e.target.value)} disabled={quickItem?.price != null} placeholder="0.00" className={`${quickInputClass} text-center font-mono ${fieldToneClass(qm('unitPrice'))}`} />
          <FieldMessageBelow messages={qm('unitPrice')} />
        </div>

        <div className="md:col-span-2" data-validation-field="needByDate">
          <FieldLabelRow messages={qm('needByDate')}>
            <label className={quickLabelClass}>תאריך נדרש</label>
          </FieldLabelRow>
          <input type="date" value={quickNeedBy} onChange={(e) => setQuickNeedBy(e.target.value)} className={`${quickInputClass} font-mono ${fieldToneClass(qm('needByDate'))}`} />
          <FieldMessageBelow messages={qm('needByDate')} />
        </div>

        <div className="md:col-span-2" data-validation-field="destinationType">
          <FieldLabelRow messages={qm('destinationType')}>
            <label className={quickLabelClass}>יעד דרישה</label>
          </FieldLabelRow>
          <select 
            value={quickDest} 
            onChange={(e) => {
                const val = e.target.value;
                setQuickDest(val);
                if (val === 'Expense') {
                  setQuickSubInv('');
                  // שחזור ערכי הוצאה אם מוגדרים גלובלית/בכותרת
                  setQuickDists(prev => prev.map(d => ({
                    ...d,
                    expenditureTypeId: d.expenditureTypeId || headerExpTypeId || globalExpType || '',
                    expenditureOrgId: d.expenditureOrgId || headerExpOrgId || globalExpOrg || ''
                  })));
                } else if (val === 'Inventory') {
                  // איפוס הערכים אם עוברים למלאי
                  setQuickDists(prev => prev.map(d => ({ ...d, expenditureTypeId: '', expenditureOrgId: '' })));
                }
            }} 
            disabled={quickLineType === 'שירות'} 
            className={`${quickInputClass} ${quickLineType === 'שירות' ? 'cursor-not-allowed opacity-70' : ''} ${fieldToneClass(qm('destinationType'))}`}
          >
            <option value="Inventory">מלאי (Inventory)</option>
            <option value="Expense">הוצאה (Expense)</option>
          </select>
          <FieldMessageBelow messages={qm('destinationType')} />
        </div>

        {/* שדה ארגון מלאי הפך לחובה תמיד, מבוטל ממנו ה-disabled */}
        <div className="md:col-span-2" data-validation-field="inventoryOrg">
          <FieldLabelRow messages={qm('inventoryOrg')}>
            <label className={quickLabelClass}>ארגון מלאי <span className="text-red-500">*</span></label>
          </FieldLabelRow>
          <select value={quickOrg} onChange={(e) => { setQuickOrg(e.target.value); clearError('quickOrg'); }} className={`${quickInputClass} ${fieldToneClass(qm('inventoryOrg'))}`}>
            <option value="">בחר ארגון...</option>
            {data.inventoryOrganizations?.map(org => <option key={org.id} value={org.id}>{org.code} - {org.name}</option>)}
          </select>
          <FieldMessageBelow messages={qm('inventoryOrg')} />
        </div>

        {/* שדה מחסן מוצג *אך ורק* אם יעד הדרישה הוא מלאי */}
        {quickDest === 'Inventory' && (
          <div className="md:col-span-2 animate-fade-in" data-validation-field="subInventory">
            <FieldLabelRow messages={qm('subInventory')}>
              <label className={quickLabelClass}>מחסן (Sub-Inv)</label>
            </FieldLabelRow>
            <select 
              value={quickSubInv} 
              onChange={(e) => { setQuickSubInv(e.target.value); clearError('quickSubInv'); }} 
              disabled={!quickOrg} 
              className={`${quickInputClass} ${!quickOrg ? 'opacity-50 cursor-not-allowed' : ''} ${fieldToneClass(qm('subInventory'))}`}
            >
              <option value="">בחר מחסן...</option>
              {data.subInventories?.filter(s => String(s.inventoryOrgId) === String(quickOrg)).map(sub => (
                <option key={sub.id} value={sub.code}>{sub.name} ({sub.code})</option>
              ))}
            </select>
            <FieldMessageBelow messages={qm('subInventory')} />
          </div>
        )}

        {/* -- תצוגת הכספים המאוחדת -- */}
        <div className="md:col-span-1" data-validation-field="currency">
          <FieldLabelRow messages={qm('currency')}>
            <label className={quickLabelClass}>מטבע</label>
          </FieldLabelRow>
          <select value={quickCurrency} onChange={(e) => setQuickCurrency(e.target.value)} className={`${quickInputClass} font-mono ${fieldToneClass(qm('currency'))}`}>
            <option value="ILS">ILS</option>
            <option value="USD">USD</option>
            <option value="EUR">EUR</option>
          </select>
          <FieldMessageBelow messages={qm('currency')} />
        </div>
        <div className="md:col-span-2">
          <label className={quickLabelClass}>תאריך שערוך</label>
          <input type="date" value={quickExchangeDate} disabled={quickCurrency === 'ILS'} onChange={(e) => handleExchangeDateChange(e.target.value)} className={`${quickInputClass} font-mono`} />
        </div>
        <div className="md:col-span-1">
          <label className={quickLabelClass}>שער</label>
          <input type="number" step="0.01" value={quickRate} disabled={quickCurrency === 'ILS'} onChange={(e) => setQuickRate(e.target.value)} className={`${quickInputClass} font-mono`} />
        </div>

        <div className="md:col-span-2">
          <label className={quickLabelClass}>ספק מומלץ</label>
          <select value={quickSupplier} onChange={(e) => setQuickSupplier(e.target.value)} className={quickInputClass}>
            <option value="">לא הוגדר</option>
            {data.suppliers?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>

        <div className="md:col-span-2">
          <label className={quickLabelClass}>דרישת איכות</label>
          <select value={quickQuality} onChange={(e) => setQuickQuality(e.target.value)} className={quickInputClass}>
            <option value="">ללא דרישה</option>
            {data.qualityRequirements?.map(q => <option key={q} value={q}>{q}</option>)}
          </select>
        </div>

        <div className="md:col-span-3" data-validation-field="requester">
          <FieldLabelRow messages={qm('requester')}>
            <label className={quickLabelClass}>מזמין</label>
          </FieldLabelRow>
          <select aria-label="מזמין" value={quickRequester} onChange={(e) => setQuickRequester(e.target.value)} className={`${quickInputClass} ${fieldToneClass(qm('requester'))}`}>
            <option value="">לא הוגדר</option>
            {data.users?.map(u => <option key={u.id} value={u.id}>{u.firstName} {u.lastName}</option>)}
          </select>
          <FieldMessageBelow messages={qm('requester')} />
        </div>
        {/* מאשר שירות: רק בשורת שירות (חובה) */}
        {quickLineType === 'שירות' && (
        <div className="md:col-span-3" data-validation-field="serviceApprover">
          <FieldLabelRow messages={qm('serviceApprover')}>
            <label className={quickLabelClass}>מאשר שירות {quickLineType === 'שירות' && <span className="text-red-500">*</span>}</label>
          </FieldLabelRow>
          <select aria-label="מאשר שירות" value={quickApprover} onChange={(e) => { setQuickApproverChoice(e.target.value); clearError('quickApprover'); }} className={`${quickInputClass} ${fieldToneClass(qm('serviceApprover'))}`}>
            <option value="">לא הוגדר</option>
            {data.users?.map(u => <option key={u.id} value={u.id}>{u.firstName} {u.lastName}</option>)}
          </select>
          <FieldMessageBelow messages={qm('serviceApprover')} />
        </div>
        )}
        <div className="md:col-span-3" data-validation-field="buyer">
          <FieldLabelRow messages={qm('buyer')}>
            <label className={quickLabelClass}>קניין מומלץ</label>
          </FieldLabelRow>
          <select value={quickBuyer} onChange={(e) => setQuickBuyer(e.target.value)} className={`${quickInputClass} ${fieldToneClass(qm('buyer'))}`}>
            <option value="">לא הוגדר</option>
            {data.buyers?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <FieldMessageBelow messages={qm('buyer')} />
        </div>

        <div className="md:col-span-12 mt-4 pt-4 border-t border-emerald-200/60 dark:border-gray-700/50">
           <div className="flex items-center gap-3 mb-3" data-validation-field="distributions">
             <h5 className="font-extrabold text-sm text-emerald-800 dark:text-emerald-300">חלוקה תקציבית (לשורה החדשה)</h5>
           </div>
           <FieldMessageBelow messages={qm('distributions')} className="-mt-1 mb-3" />
           
           {quickDists.map((dist, idx) => {
             // בדיקת החלוקה מול ה-LOV לפי היעד והארגון של השורה החדשה
             const distMessages = getBudgetMessages(rules, { destinationType: quickDest, inventoryOrg: activeQuickOrg }, dist);
             const commitQuickLov = (field, { value, text }) => {
               handleQuickDistFieldChange(dist.id, field, value === '' ? '' : Number(value));
               const nextText = { ...(dist.lovText || {}) };
               if (text) nextText[field] = text; else delete nextText[field];
               handleQuickDistFieldChange(dist.id, 'lovText', nextText);
             };
             
             return (
               <div key={dist.id} className="flex flex-col gap-3 p-3 mb-3 bg-white dark:bg-gray-800 border border-emerald-100 dark:border-emerald-900/50 rounded-xl shadow-sm">
                 <div className="flex flex-wrap lg:flex-nowrap items-end gap-3 w-full">
                   <span className="text-xs font-bold text-gray-400 shrink-0 mb-2">{idx + 1}.</span>
                   
                   <div className="flex items-center gap-3 bg-gray-50 dark:bg-gray-900/50 p-1.5 px-3 rounded-lg">
                     <div className="flex flex-col">
                       <label className="text-[10px] text-gray-500 font-bold mb-0.5">אחוז (%)</label>
                       <input type="number" min="0" max="100" step="0.01" value={dist.percentage || ''} onChange={e => handleQuickDistFieldChange(dist.id, 'percentage', e.target.value)} className="w-16 p-1 border rounded text-xs font-bold outline-none focus:border-emerald-500 dark:bg-gray-700 font-mono" />
                     </div>
                     <div className="flex flex-col">
                       <label className="text-[10px] text-gray-500 font-bold mb-0.5">כמות</label>
                       <input type="number" min="0" step={quickUom === 'EA' ? '1' : '0.01'} value={dist.quantity || ''} onChange={e => handleQuickDistFieldChange(dist.id, 'quantity', e.target.value)} className="w-16 p-1 border rounded text-xs font-bold outline-none focus:border-emerald-500 dark:bg-gray-700 font-mono" />
                     </div>
                   </div>

                   <div className={`grid grid-cols-1 sm:grid-cols-2 ${!quickIsInventory ? 'lg:grid-cols-4' : 'lg:grid-cols-2'} gap-2 grow basis-full lg:basis-0 min-w-0`}>
                     <BudgetLovFields
                       dist={dist}
                       orgIds={activeQuickOrg ? [activeQuickOrg] : []}
                       isInventory={quickIsInventory}
                       onCommit={commitQuickLov}
                       messages={distMessages}
                       labelClassName={quickLabelClass}
                     />
                   </div>
                   
                   {quickDists.length > 1 && (
                     <button onClick={() => setQuickDists(prev => prev.filter(d => d.id !== dist.id))} className="p-2 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer transition-colors">
                       <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" /></svg>
                     </button>
                   )}
                 </div>
               </div>
             );
           })}

           <div className="flex flex-wrap items-center gap-4 mt-3">
             <button onClick={handleAddQuickDist} className="flex items-center gap-2 px-4 py-2 bg-emerald-100 text-emerald-700 font-bold rounded-lg hover:bg-emerald-200 text-sm transition-colors cursor-pointer">
               <span>+</span> הוסף פיצול (Split)
             </button>
             {quickUom === 'EA' && (
               <div className="text-xs text-amber-600 font-bold bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-100">
                 שימו לב: פיצול ליחידת מידה (EA) יעוגל כלפי מטה למספרים שלמים.
               </div>
             )}
           </div>
        </div>

        <div className="md:col-span-12 flex justify-end items-end h-full mt-2">
          <button onClick={handleSubmitQuickLine} className="w-full md:w-auto px-8 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-black text-sm rounded-xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
            הוסף שורה
          </button>
        </div>
      </div>
    </div>
  );
}