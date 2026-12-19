import { useState, useEffect } from 'react';
import data from '../../data/data.json';
import { isCategoryLocked } from '../../utils/categories';
import { withServiceApproverDefault, withoutGoodsApprover, headerServiceApproverOf, isServiceLine } from '../../utils/lineDefaults';
import { copyDistributionsTo, distributionBalance } from '../../utils/distributionCopy';
import { loadCheckoutHeader, saveCheckoutHeader } from '../../utils/checkoutDraft';

// טקסט חופשי שהוקלד לסוג הוצאה / יחידה מממנת - לא רלוונטי בשורת מלאי
const withoutExpenseText = (lovText) => {
  const next = { ...(lovText || {}) };
  delete next.expenditureTypeId;
  delete next.expenditureOrgId;
  return next;
};

// שדות שנלקחים מהזמנת המסגרת ונעולים בשורה שנוצרה ממנה
const BLANKET_LOCKED = ['unitPrice', 'currency', 'exchangeDate', 'supplier', 'categoryId'];

export default function useCheckout({ 
  cartLines = [], 
  globalOrg, 
  onRemoveFromCart, 
  currentUser,
  globalProject, // <--- קבלת פרויקט גלובלי
  globalTask,    // <--- קבלת משימה גלובלית
  globalExpType, // <--- קבלת סוג הוצאה גלובלי
  globalExpOrg,  // <--- קבלת יחידה מממנת גלובלית
  initialHeader = null, // כותרת הדרישה שבעריכה (תיאור, הצדקה והערות לקניין)
  onLinesChange,        // (lines) => שמירת השורות כפי שנערכו בסל (localStorage)
  draftKey = 'new'      // מפתח טיוטת הכותרת: 'new' או ה-ID של הדרישה שבעריכה
}) {
  // טיוטת הכותרת שנשמרה (אם יש) קודמת לכותרת של הדרישה, כי היא העריכה האחרונה
  const [savedHeader] = useState(() => loadCheckoutHeader(currentUser?.id, draftKey));
  const [headerOrg, setHeaderOrg] = useState(String(globalOrg));
  const [buyerNotes, setBuyerNotes] = useState(savedHeader?.buyerNotes ?? initialHeader?.buyerNotes ?? '');
  const [justification, setJustification] = useState(savedHeader?.justification ?? initialHeader?.justification ?? '');
  const [headerDescription, setHeaderDescription] = useState(savedHeader?.description ?? initialHeader?.description ?? '');
  
  // אתחול כותרת הקופה עם הערכים הגלובליים
  const [headerProjectId, setHeaderProjectId] = useState(globalProject || '');
  const [headerTaskId, setHeaderTaskId] = useState(globalTask || '');
  const [headerExpTypeId, setHeaderExpTypeId] = useState(globalExpType || '');
  const [headerExpOrgId, setHeaderExpOrgId] = useState(globalExpOrg || '');

  // --- סטייטים חדשים עבור קניין, מזמין ומאשר שירות ברמת הכותרת ---
  const [headerBuyer, setHeaderBuyer] = useState('');
  const [headerRequester, setHeaderRequester] = useState('');
  const [headerServiceApprover, setHeaderServiceApprover] = useState('');

  const [lines, setLines] = useState([]);
  const [selectedLineIds, setSelectedLineIds] = useState([]);
  const [isBudgetMixed, setIsBudgetMixed] = useState(false);
  const [headerLovText, setHeaderLovText] = useState({}); // טקסט שהוקלד בתקציב הכותרת ולא זוהה ברשימה

  useEffect(() => {
    if (cartLines && cartLines.length > 0) {
      setLines(prevLines => {
        return cartLines.filter(l => l).map((line, idx) => {
          const catalogItem = line.itemId 
            ? data.catalogItems.find(i => String(i.id) === String(line.itemId)) 
            : null;

          const price = line.unitPrice ?? (catalogItem ? catalogItem.price : 0);
          const qty = line.quantity || 1;
          const currency = line.currency || (catalogItem ? catalogItem.currency : "ILS");
          const invOrg = line.inventoryOrg || globalOrg;
          const currentRate = line.rate || 1;

          // שימוש בערכים הגלובליים במידה והכותרת לא הוגדרה, עם הגנה לשורות מלאי
          const createDefaultDist = () => [{
            id: Date.now() + Math.random(),
            quantity: qty,
            percentage: 100,
            functionalAmount: qty * price * currentRate,
            projectId: headerProjectId || globalProject || '',
            taskId: headerTaskId || globalTask || '',
            expenditureTypeId: headerExpTypeId || (line.destinationType === 'Inventory' ? '' : globalExpType) || '',
            expenditureOrgId: headerExpOrgId || (line.destinationType === 'Inventory' ? '' : globalExpOrg) || invOrg 
          }];

          const existingLine = prevLines.find(l => l && l.id === line.id);
          
          if (existingLine) {
            if (!existingLine.distributions || existingLine.distributions.length === 0) {
              existingLine.distributions = createDefaultDist();
            }
            return { ...existingLine, lineNumber: idx + 1 };
          }

          const defaultDate = line.needByDate || (() => {
            const d = new Date();
            d.setMonth(d.getMonth() + 1);
            return d.toISOString().split('T')[0];
          })();

          let lineDistributions = line.distributions;
          if (!lineDistributions || lineDistributions.length === 0) {
            lineDistributions = createDefaultDist();
          }

          // טעינה מהסל: שורת טובין בלי מאשר שירות; בשורת שירות הערך נשאר כמו שנשמר
          return withoutGoodsApprover({
            ...line,
            lineNumber: line.lineNumber || idx + 1,
            lineType: line.lineType || "טובין",
            destinationType: line.destinationType || "Inventory",
            sku: line.sku || (catalogItem ? catalogItem.sku : ""),
            itemDescription: line.itemDescription || (catalogItem ? catalogItem.description : "פריט לא מוגדר"),
            uom: line.uom || (catalogItem ? catalogItem.uom : "EA"),
            unitPrice: price,
            currency: currency,
            exchangeDate: line.exchangeDate || "",
            rate: currentRate,
            foreignUnitPrice: line.foreignUnitPrice ?? (catalogItem ? catalogItem.foreignPrice : 0),
            inventoryOrg: invOrg,
            buyerNotes: line.buyerNotes || "",
            justification: line.justification || "",
            needByDate: defaultDate,
            buyer: line.buyer || "",
            // המזמין כברירת מחדל: המשתמש שיוצר את הדרישה
            requester: line.requester || currentUser?.id || "",
            serviceApprover: line.serviceApprover || "", 
            distributions: lineDistributions
          });
        });
      });
    } else {
      setLines([]);
    }
  }, [cartLines, globalOrg, globalProject, globalTask, globalExpType, globalExpOrg]);

  // בדיקת מצב מעורב (Mixed) עבור ארגון מלאי, תקציב, קניינים, מזמינים ומאשרי שירות
  useEffect(() => {
    if (lines.length === 0) return;
    
    // בדיקת ארגון מלאי
    const firstOrg = String(lines[0].inventoryOrg);
    const isAllSameOrg = lines.every(line => String(line.inventoryOrg) === firstOrg);
    setHeaderOrg(isAllSameOrg ? firstOrg : 'mixed');

    // --- בדיקת קניין מעורב ---
    const firstBuyer = String(lines[0].buyer || '');
    const isAllSameBuyer = lines.every(line => String(line.buyer || '') === firstBuyer);
    setHeaderBuyer(isAllSameBuyer ? firstBuyer : 'mixed');

    // --- בדיקת מזמין מעורב ---
    const firstRequester = String(lines[0].requester || '');
    const isAllSameRequester = lines.every(line => String(line.requester || '') === firstRequester);
    setHeaderRequester(isAllSameRequester ? firstRequester : 'mixed');

    // --- מאשר שירות: לפי שורות השירות בלבד (שורות טובין לא נספרות) ---
    setHeaderServiceApprover(headerServiceApproverOf(lines).value);

    // בדיקת תקציב מעורב: הכותרת מציגה סעיף רק כשבכל שורה יש חלוקה אחת בדיוק, והיא זהה בכל השורות.
    // שורה מפוצלת לכמה חלוקות (גם זהות) = "סעיפים תקציביים שונים"
    let allDists = [];
    lines.forEach(l => {
      if (l.distributions) allDists.push(...l.distributions);
    });
    
    if (allDists.length > 0) {
      const firstDist = allDists[0];
      const sameText = (d, f) => String(d.lovText?.[f] || '') === String(firstDist.lovText?.[f] || '');
      const everyLineSingle = lines.every(l => (l.distributions || []).length === 1);
      const isMixed = !everyLineSingle || !allDists.every(d => 
        String(d.projectId || '') === String(firstDist.projectId || '') &&
        String(d.taskId || '') === String(firstDist.taskId || '') &&
        String(d.expenditureTypeId || '') === String(firstDist.expenditureTypeId || '') &&
        String(d.expenditureOrgId || '') === String(firstDist.expenditureOrgId || '') &&
        ['projectId', 'taskId', 'expenditureTypeId', 'expenditureOrgId'].every(f => sameText(d, f))
      );
      
      setIsBudgetMixed(isMixed);
      
      if (!isMixed) {
        setHeaderProjectId(firstDist.projectId || '');
        setHeaderTaskId(firstDist.taskId || '');
        setHeaderExpTypeId(firstDist.expenditureTypeId || '');
        setHeaderExpOrgId(firstDist.expenditureOrgId || '');
        setHeaderLovText(firstDist.lovText || {});
      }
    } else {
      setIsBudgetMixed(false);
    }
  }, [lines]);

  // --- שמירה ב-localStorage: כל שינוי בשורות נשמר לסל, וכל שינוי בכותרת לטיוטת הכותרת ---
  useEffect(() => {
    if (!onLinesChange || lines.length === 0) return;
    if (JSON.stringify(lines) === JSON.stringify(cartLines)) return;
    onLinesChange(lines);
  }, [lines]); // eslint-disable-line react-hooks/exhaustive-deps -- נשמר רק כשהשורות במסך משתנות

  useEffect(() => {
    saveCheckoutHeader(currentUser?.id, draftKey, { description: headerDescription, justification, buyerNotes });
  }, [currentUser?.id, draftKey, headerDescription, justification, buyerNotes]);

  const processLineUpdate = (line, field, value) => {
    // שורה מהזמנת מסגרת: מחיר, מטבע וספק מהמסגרת ולא משתנים
    if (line.blanketPoHeaderId && BLANKET_LOCKED.includes(field)) return line;
    // הקטגוריה של פריט מהקטלוג נקבעת לפי הפריט
    if (field === 'categoryId' && isCategoryLocked(line)) return line;
    let updatedLine = { ...line, [field]: value };
    
    if (field === 'currency' || field === 'exchangeDate') {
      if (updatedLine.currency === 'ILS') {
        updatedLine.rate = 1;
        updatedLine.exchangeDate = '';
      } else if (updatedLine.currency && updatedLine.exchangeDate) {
        const foundRate = data.currencyExchangeRates?.find(
          r => r.currency === updatedLine.currency && r.date === updatedLine.exchangeDate
        );
        updatedLine.rate = foundRate ? foundRate.rate : 1;
      }
    }

    if (['quantity', 'unitPrice', 'currency', 'exchangeDate'].includes(field)) {
      if (field === 'quantity' && (updatedLine.distributions || []).length === 1) {
        updatedLine.distributions[0].quantity = Number(value) || 0;
        updatedLine.distributions[0].percentage = 100;
      }

      const currentRate = updatedLine.rate || 1;
      const currentPrice = updatedLine.unitPrice || 0;
      
      updatedLine.distributions = (updatedLine.distributions || []).map(dist => ({
        ...dist,
        functionalAmount: (Number(dist.quantity) || 0) * currentPrice * currentRate
      }));
    }
    // שורת שירות: מאשר השירות עוקב אחרי המזמין (אם לא נבחר מאשר אחר).
    // שינוי ישיר של מאשר השירות נשמר כמו שהוא - גם ריק, כדי שהוולידציה תסמן אותו
    return field === 'serviceApprover' ? withoutGoodsApprover(updatedLine) : withServiceApproverDefault(updatedLine, line.requester);
  };

  const handleLineFieldChange = (lineId, field, value) => {
    setLines(prev => prev.map(line => line.id === lineId ? processLineUpdate(line, field, value) : line));
  };

  const handleApplyBulkEdit = (lineIds, fieldsToApply, newDists) => {
    setLines(prevLines => prevLines.map(line => {
      if (!lineIds.includes(line.id)) return line;
      let updatedLine = { ...line };
      
      Object.keys(fieldsToApply).forEach(key => {
        const val = fieldsToApply[key];
        if (key === 'serviceApprover' && !isServiceLine(line)) return; // מאשר שירות - לשורות שירות בלבד
        if (line.blanketPoHeaderId && BLANKET_LOCKED.includes(key)) return; // שורה מהזמנת מסגרת - ערכי המסגרת נשמרים
        if (['destinationType', 'subInventory'].includes(key) && isServiceLine(line)) return; // שורת שירות נשארת בהוצאה
        if (val !== '__MIXED__' && val !== undefined) updatedLine[key] = val;
      });
      
      if (updatedLine.currency === 'ILS') {
        updatedLine.rate = 1;
        updatedLine.exchangeDate = '';
      } else if (updatedLine.currency && updatedLine.exchangeDate) {
        const foundRate = data.currencyExchangeRates?.find(
          r => r.currency === updatedLine.currency && r.date === updatedLine.exchangeDate
        );
        updatedLine.rate = foundRate ? foundRate.rate : 1;
      }
      
      // יעד מלאי: אין מחסן בהוצאה, ואין סוג הוצאה / יחידה מממנת במלאי
      const isExpense = updatedLine.destinationType !== 'Inventory';
      if (isExpense) updatedLine.subInventory = '';
      if (newDists && newDists.length > 0) {
        const currentRate = updatedLine.rate || 1;
        const currentPrice = updatedLine.unitPrice || 0;
        
        updatedLine.distributions = newDists.map(bd => {
          const pct = Number(bd.percentage) || 0;
          const qty = (pct / 100) * updatedLine.quantity;
          const finalQty = updatedLine.uom === 'EA' ? Math.floor(qty) : qty;

          return {
            id: Date.now() + Math.random(),
            percentage: pct,
            quantity: finalQty,
            functionalAmount: finalQty * currentPrice * currentRate,
            projectId: bd.projectId === '__MIXED__' ? '' : bd.projectId,
            taskId: bd.taskId === '__MIXED__' ? '' : bd.taskId,
            // סוג הוצאה ויחידה מממנת - רק לשורות שהיעד שלהן הוצאה
            expenditureTypeId: isExpense ? (bd.expenditureTypeId === '__MIXED__' ? '' : bd.expenditureTypeId) : '',
            expenditureOrgId: isExpense ? (bd.expenditureOrgId === '__MIXED__' ? '' : bd.expenditureOrgId) : '',
            lovText: isExpense ? { ...(bd.lovText || {}) } : withoutExpenseText(bd.lovText)   // טקסט שהוקלד ולא זוהה - כדי שיוצג כשגיאה בשורה
          };
        });
      }
      if (!isExpense) {
        updatedLine.distributions = (updatedLine.distributions || []).map(d => ({ ...d, expenditureTypeId: '', expenditureOrgId: '', lovText: withoutExpenseText(d.lovText) }));
      }
      // מאשר שנבחר בעדכון הקבוצתי נשמר כמו שהוא; אחרת הוא עוקב אחרי המזמין
      const approverSet = fieldsToApply.serviceApprover !== undefined && fieldsToApply.serviceApprover !== '__MIXED__';
      return approverSet ? withoutGoodsApprover(updatedLine) : withServiceApproverDefault(updatedLine, line.requester);
    }));
  };

  const handleAddNewLine = (newLineData) => {
    const newLineId = Date.now() + Math.random();
    const currentInvOrg = newLineData.inventoryOrg ? Number(newLineData.inventoryOrg) : (headerOrg !== 'mixed' && headerOrg ? Number(headerOrg) : (globalOrg || 1));

    let calculatedRate = 1;
    if (newLineData.currency && newLineData.currency !== 'ILS' && newLineData.exchangeDate) {
      const foundRate = data.currencyExchangeRates?.find(
        r => r.currency === newLineData.currency && r.date === newLineData.exchangeDate
      );
      calculatedRate = foundRate ? foundRate.rate : 1;
    }

    const newLine = {
      id: newLineId,
      lineNumber: lines.length + 1,
      lineType: newLineData.lineType || "טובין",
      destinationType: newLineData.destinationType || "Inventory",
      itemId: newLineData.itemId,
      sku: newLineData.sku,
      itemDescription: newLineData.itemDescription,
      quantity: newLineData.quantity,
      uom: newLineData.uom,
      unitPrice: newLineData.unitPrice,
      currency: newLineData.currency || "ILS",
      exchangeDate: newLineData.exchangeDate || "",
      rate: calculatedRate,
      foreignUnitPrice: 0,
      inventoryOrg: currentInvOrg,
      buyerNotes: newLineData.buyerNotes !== undefined ? newLineData.buyerNotes : (buyerNotes || ""),
      justification: newLineData.justification !== undefined ? newLineData.justification : (justification || ""),
      needByDate: newLineData.needByDate,
      supplier: newLineData.supplier || "",
      qualityRequirement: newLineData.qualityRequirement || "",
      
      serviceApprover: newLineData.serviceApprover || "",
      buyer: newLineData.buyer || "",
 requester: newLineData.requester || currentUser?.id || "",
      
      distributions: newLineData.distributions.map(dist => ({
        id: Date.now() + Math.random(),
        quantity: dist.quantity,
        percentage: dist.percentage,
        functionalAmount: dist.quantity * newLineData.unitPrice * calculatedRate,
        projectId: dist.projectId || '',
        taskId: dist.taskId || '',
        expenditureTypeId: dist.expenditureTypeId || '',
        expenditureOrgId: dist.expenditureOrgId || (dist.lovText?.expenditureOrgId ? '' : currentInvOrg),
        lovText: { ...(dist.lovText || {}) }
      }))
    };

    setLines(prev => [...prev, withServiceApproverDefault(newLine)]);
  };

  const handleHeaderOrgChange = (orgId) => {
    setHeaderOrg(orgId);
    if (orgId !== 'mixed') {
      setLines(prevLines => prevLines.map(line => ({ 
        ...line, 
        inventoryOrg: Number(orgId),
        distributions: (line.distributions || []).map(d => ({ ...d, expenditureOrgId: Number(orgId) }))
      })));
    }
  };

  const handleHeaderBuyerChange = (buyerId) => {
    setHeaderBuyer(buyerId);
    if (buyerId !== 'mixed') {
      setLines(prevLines => prevLines.map(line => ({ ...line, buyer: buyerId })));
    }
  };

  const handleHeaderRequesterChange = (requesterId) => {
    setHeaderRequester(requesterId);
    if (requesterId !== 'mixed') {
      setLines(prevLines => prevLines.map(line => withServiceApproverDefault({ ...line, requester: requesterId }, line.requester)));
    }
  };

  const handleHeaderServiceApproverChange = (approverId) => {
    setHeaderServiceApprover(approverId);
    if (approverId !== 'mixed') {
      // מחלחל לשורות השירות בלבד
      setLines(prevLines => prevLines.map(line => (isServiceLine(line) ? { ...line, serviceApprover: approverId } : line)));
    }
  };

  // text = טקסט שהוקלד ולא זוהה ברשימה - מחלחל לשורות יחד עם הערך כדי שיוצג ויסומן כשגיאה
  const handleHeaderBudgetChange = (field, value, text = '') => {
    if (field === 'projectId') setHeaderProjectId(value);
    if (field === 'taskId') setHeaderTaskId(value);
    if (field === 'expenditureTypeId') setHeaderExpTypeId(value);
    if (field === 'expenditureOrgId') setHeaderExpOrgId(value);
    const withText = (obj) => {
      const next = { ...(obj || {}) };
      if (text) next[field] = text; else delete next[field];
      return next;
    };
    setHeaderLovText(prev => withText(prev));

    setLines(prevLines => prevLines.map(line => ({
      ...line,
      distributions: (line.distributions || []).map(dist => ({
        ...dist,
        [field]: value,
        lovText: withText(dist.lovText)
      }))
    })));
  };

  const handleHeaderNotesChange = (notes) => {
    setBuyerNotes(notes);
    setLines(prevLines => prevLines.map(line => ({ ...line, buyerNotes: notes })));
  };

  const handleHeaderJustificationChange = (just) => {
    setJustification(just);
    setLines(prevLines => prevLines.map(line => ({ ...line, justification: just })));
  };

  const handleLineOrgChange = (lineId, orgId) => {
    setLines(prevLines => prevLines.map(line => {
      if (line.id !== lineId) return line;
      return { 
        ...line, 
        inventoryOrg: Number(orgId),
        distributions: (line.distributions || []).map(d => ({ ...d, expenditureOrgId: Number(orgId) }))
      };
    }));
  };

  const handleRemoveLine = (lineId) => {
    setLines(prevLines => prevLines.filter(line => line.id !== lineId));
    setSelectedLineIds(prev => prev.filter(id => id !== lineId));
    if (onRemoveFromCart) onRemoveFromCart(lineId);
  };

  const handleAddDist = (lineId) => {
    setLines(prevLines => prevLines.map(line => {
      if (line.id !== lineId) return line;
      
      const dists = line.distributions || [];
      const currentTotalQty = dists.reduce((sum, d) => sum + (Number(d.quantity) || 0), 0);
      const remainingQty = Math.max(0, line.quantity - currentTotalQty);
      const qtyToUse = line.uom === 'EA' ? Math.floor(remainingQty) : remainingQty;

      const lastDist = dists[dists.length - 1];

      // חלוקה חדשה מעתיקה את הסעיף של החלוקה האחרונה כמו שהוא - גם שדות ריקים.
      // (קודם שדה ריק הושלם מברירות המחדל, למשל יחידה מממנת = ארגון המלאי, ואז אחרי מחיקת המקורית
      //  החלוקה שנשארה כבר לא הייתה זהה לשאר השורות והכותרת הציגה "סעיפים תקציביים שונים")
      // רק כשאין בשורה אף חלוקה - ברירות המחדל של הכותרת / המשתמש
      const budget = lastDist ? {
        projectId: lastDist.projectId || '',
        taskId: lastDist.taskId || '',
        expenditureTypeId: lastDist.expenditureTypeId || '',
        expenditureOrgId: lastDist.expenditureOrgId || '',
        lovText: { ...(lastDist.lovText || {}) }
      } : {
        projectId: headerProjectId || globalProject || '',
        taskId: headerTaskId || globalTask || '',
        expenditureTypeId: headerExpTypeId || (line.destinationType === 'Inventory' ? '' : globalExpType) || '',
        expenditureOrgId: headerExpOrgId || (line.destinationType === 'Inventory' ? '' : globalExpOrg) || line.inventoryOrg || headerOrg || ''
      };
      const newDist = {
        id: Date.now() + Math.random(),
        quantity: qtyToUse,
        percentage: line.quantity > 0 ? (qtyToUse / line.quantity) * 100 : 0,
        functionalAmount: qtyToUse * (line.unitPrice || 0) * (line.rate || 1),
        ...budget
      };

      return { ...line, distributions: [...dists, newDist] };
    }));
  };

  const handleDistFieldChange = (lineId, distId, field, value) => {
    setLines(prevLines => prevLines.map(line => {
      if (line.id !== lineId) return line;
      
      const updatedDists = (line.distributions || []).map(dist => {
        if (dist.id !== distId) return dist;
        const updatedDist = { ...dist, [field]: value };
        
        if (field === 'quantity') {
          const qty = Number(value) || 0;
          updatedDist.percentage = line.quantity > 0 ? (qty / line.quantity) * 100 : 0;
          updatedDist.functionalAmount = qty * (line.unitPrice || 0) * (line.rate || 1);
        } else if (field === 'percentage') {
          const pct = Number(value) || 0;
          const calculatedQty = line.quantity > 0 ? (pct / 100) * line.quantity : 0;
          updatedDist.quantity = line.uom === 'EA' ? Math.floor(calculatedQty) : calculatedQty;
          updatedDist.functionalAmount = updatedDist.quantity * (line.unitPrice || 0) * (line.rate || 1);
        }
        
        return updatedDist;
      });

      return { ...line, distributions: updatedDists };
    }));
  };

  // החלת שורות החלוקה של שורה אחת על שורות אחרות (החלוקות הקיימות בהן מוחלפות). מחזיר כמה שורות עודכנו
  const handleCopyDistsToLines = (sourceLineId, targetLineIds = []) => {
    const source = lines.find(l => l.id === sourceLineId);
    if (!source || !distributionBalance(source).balanced) return 0;
    const targets = new Set(targetLineIds.filter(id => id !== sourceLineId));
    setLines(prevLines => prevLines.map(line => (
      // החלוקה הוחלה - גם רמז "השורה הקודמת מפוצלת" כבר לא רלוונטי
      targets.has(line.id) ? { ...line, distributions: copyDistributionsTo(source, line), splitHint: null } : line
    )));
    return targets.size;
  };

  // "לא צריך" ברמז "השורה הקודמת מפוצלת" - נשמר בשורה (ובסל)
  const handleDismissSplitHint = (lineId) => {
    setLines(prevLines => prevLines.map(line => (line.id === lineId ? { ...line, splitHint: null } : line)));
  };

  const handleRemoveDist = (lineId, distId) => {
    setLines(prevLines => prevLines.map(line => {
      if (line.id !== lineId) return line;
      const updatedDists = (line.distributions || []).filter(d => d.id !== distId);
      return { ...line, distributions: updatedDists };
    }));
  };

  const cartTotal = lines.reduce((sum, item) => sum + ((item.unitPrice || 0) * item.quantity * (item.rate || 1)), 0);
  const hasExpenseLines = lines.some(line => line.destinationType === 'Expense');

  return {
    hasServiceLines: lines.some(isServiceLine),
    headerOrg, setHeaderOrg,
    buyerNotes, setBuyerNotes,
    justification, setJustification,
    headerDescription, setHeaderDescription,
    headerProjectId, setHeaderProjectId,
    headerTaskId, setHeaderTaskId,
    headerExpTypeId, setHeaderExpTypeId,
    headerExpOrgId, setHeaderExpOrgId,
    headerBuyer, setHeaderBuyer,             
    headerRequester, setHeaderRequester,     
    headerServiceApprover, setHeaderServiceApprover, 
    lines, setLines,
    selectedLineIds, setSelectedLineIds,
    isBudgetMixed, setIsBudgetMixed,
    headerLovText,
    cartTotal,
    hasExpenseLines,
    
    handleLineFieldChange,
    handleApplyBulkEdit,
    handleAddNewLine,
    handleHeaderOrgChange,
    handleHeaderBuyerChange,         
    handleHeaderRequesterChange,     
    handleHeaderServiceApproverChange, 
    handleHeaderBudgetChange,
    handleHeaderNotesChange,
    handleHeaderJustificationChange,
    handleLineOrgChange,
    handleRemoveLine,
    handleAddDist,
    handleDistFieldChange,
    handleRemoveDist,
    handleCopyDistsToLines,
    handleDismissSplitHint
  };
}