import React, { useState, useMemo } from 'react';
import CheckoutHeader from './CheckoutHeader';
import CheckoutLines from './CheckoutLines';
import useCheckout from './UseCheckout'; 
import ApprovalRoutingDrawer from './ApprovalRoutingDrawer';
import FundsCheckModal from './FundsCheckModal';
import { getValidationRules } from '../../services/validationService';
import { validateCheckout, visibleMessages, messageText } from '../../utils/validationEngine';
import { useValidationRules } from '../../hooks/validationRulesContext';
import { focusFirstBlocking } from '../Validation/fieldTone';
import { isAmendment } from '../../hooks/useAppData';
import LockedLines from './LockedLines';
import { checkoutDraftKey } from '../../utils/checkoutDraft';

export default function Checkout({ 
  cartLines = [], 
  currentUser, 
  globalOrg, 
  globalDestType, 
  globalSubInv, 
  globalProject,   // <--- קבלת פרויקט גלובלי מ-App.jsx
  globalTask,      // <--- קבלת משימה גלובלית מ-App.jsx
  globalExpType,   // <--- קבלת סוג הוצאה גלובלי מ-App.jsx
  globalExpOrg,    // <--- קבלת יחידה מממנת גלובלית מ-App.jsx
  onBack, 
  onSubmit, 
  onRemoveFromCart, 
  nextRequisitionNumber, 
  editingRequisitionId = null,
  editingRequisition = null,  // הדרישה שבעריכה (לכותרת, ולשורות הנעולות בדרישה שאושרה)
  lockedLines = [],           // שורות שאושרו - לקריאה בלבד, נשלחות לסבב יחד עם השורות החדשות
  onCancelLockedLine,
  onAddLineToCart,
  onSyncCartLines,          // (lines) => שמירת השורות שנערכו בסל (כדי שלא יאבדו ביציאה מהמסך)
  onOpenPreferredApprovers, // מעבר למסך "המאשרים המועדפים שלי" (מהמגירה, כשאין רשימה מועדפת)
  showToast = () => {}
}) {
  
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isApprovalDrawerOpen, setIsApprovalDrawerOpen] = useState(false); 
  const [isFundsCheckOpen, setIsFundsCheckOpen] = useState(false);
  const [amendNeedsLine, setAmendNeedsLine] = useState(false);
  const [showValidation, setShowValidation] = useState(false);     // הודעות "בפעולה" מוצגות רק אחרי ניסיון העברה לסבב
  const [budgetFocusKey, setBudgetFocusKey] = useState(0);         // מסמן לרשימת השורות לקפוץ לשגיאה הראשונה

  const {
    headerOrg, 
    buyerNotes, 
    justification, 
    headerDescription, setHeaderDescription,
    headerProjectId, 
    headerTaskId, 
    headerExpTypeId, 
    headerExpOrgId, 
    headerBuyer,                 
    headerRequester,
    headerServiceApprover,       
    hasServiceLines,
    lines, 
    selectedLineIds, setSelectedLineIds,
    isBudgetMixed, 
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
  } = useCheckout({ 
    cartLines, 
    globalOrg, 
    onRemoveFromCart, 
    currentUser,
    globalProject, // <--- העברה פנימה לאתחול הכותרת
    globalTask,    // <--- העברה פנימה לאתחול הכותרת
    initialHeader: editingRequisition?.header,
    globalExpType, // <--- העברה פנימה לאתחול הכותרת
    globalExpOrg,  // <--- העברה פנימה לאתחול הכותרת
    onLinesChange: onSyncCartLines,
    draftKey: checkoutDraftKey(editingRequisitionId)
  });

  // דרישה שאושרה והוחזרה מקניין: השורות המאושרות נעולות ונשלחות לסבב יחד עם השורות החדשות
  const isAmend = isAmendment(editingRequisition);
  const allLines = isAmend ? [...lockedLines, ...lines] : lines;

  const buildHeaderData = () => ({
    org: headerOrg,
    buyerNotes,
    justification,
    description: headerDescription,
    projectId: headerProjectId,
    taskId: headerTaskId,
    expenditureTypeId: headerExpTypeId,
    expenditureOrgId: headerExpOrgId,
    buyer: headerBuyer,
    requester: headerRequester,
    serviceApprover: headerServiceApprover
  });

  // שמירה רגילה
  const handleConfirmSave = (emptyCart) => {
    onSubmit(buildHeaderData(), lines, emptyCart, [], 'INCOMPLETE');
    setIsSaveModalOpen(false);
  };

  // --- ולידציות (מוגדרות במסך ניהול המערכת): כותרת, שורות ושורות חלוקה. מתעדכנות בזמן אמת ---
  const rules = useValidationRules();
  const validationHeader = useMemo(() => ({
    org: headerOrg, justification, description: headerDescription, buyerNotes,
    requester: headerRequester, serviceApprover: headerServiceApprover, buyer: headerBuyer
  }), [headerOrg, justification, headerDescription, buyerNotes, headerRequester, headerServiceApprover, headerBuyer]);
  const validation = useMemo(() => validateCheckout({ rules, header: validationHeader, lines }), [rules, validationHeader, lines]);
  const blockingMessages = validation.all.filter(m => m.severity === 'ERROR');
  const headerMessages = visibleMessages(validation.header, showValidation);

  // לחיצה על "העבר לסבב אישורים": אם יש הודעה חוסמת - מציגים את ההודעות ליד השדות במקום לפתוח את המגירה
  const handleApprovalRoutingClick = () => {
    setShowValidation(true);
    // דרישה שאושרה: חייבת שורה חדשה אחת לפחות כדי לחזור לסבב
    if (isAmend && lines.length === 0) {
      setAmendNeedsLine(true);
      document.querySelector('[data-testid="amend-needs-line"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (blockingMessages.length > 0) {
      if (blockingMessages.some(m => m.scope !== 'HEADER')) setBudgetFocusKey(k => k + 1);
      else setTimeout(() => focusFirstBlocking(), 60);
      return;
    }
    setIsApprovalDrawerOpen(true);
  };

  // שליחה לאישור: מחזיר את תוצאת השמירה (כולל שגיאת שריון תקציב) כדי שהמגירה תציג אותה
  // approvers: טבלת המאשרים להודעת הדרישה (מי מהד"ר, ומי הוסר) - נשמרת ב-staging של הדרישה
  const handleApprovalSubmit = async (routingSteps, approvers = []) => {
    // הרצה חוזרת לפי ההגדרות העדכניות (כמו בדיקה בצד השרת)
    const fresh = validateCheckout({ rules: await getValidationRules(), header: validationHeader, lines });
    if (fresh.all.some(m => m.severity === 'ERROR')) {
      setIsApprovalDrawerOpen(false);
      handleApprovalRoutingClick();
      return { ok: false, message: 'הדרישה לא עברה את בדיקות התקינות' };
    }
    const validationWarnings = fresh.all.filter(m => m.severity === 'WARNING').map(messageText);
    return onSubmit(buildHeaderData(), lines, true, routingSteps, 'IN PROCESS', { validationWarnings, approvers });
  };

  // --- הפתרון הקריטי! פונקציה שמעדכנת גם את הקופה וגם את ה-Navbar יחד ---
  const onQuickLineAdded = (newLineData) => {
    handleAddNewLine(newLineData); // 1. מוסיף לקופה המקומית
    if (onAddLineToCart) onAddLineToCart(newLineData); // 2. משדר ל-App.jsx עבור ה-Navbar
  };

  return (
    <div className="max-w-7xl mx-auto px-2 sm:px-4 lg:px-8 py-6 w-full relative" dir="rtl">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-black text-gray-900 dark:text-white tracking-tight">סל דרישה מורחב</h1>
        <button onClick={onBack} className="text-sm font-semibold text-gray-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer">
          &larr; חזרה לאתר
        </button>
      </div>
      
      <CheckoutHeader 
        cartTotal={cartTotal}
        headerOrg={headerOrg}
        onHeaderOrgChange={handleHeaderOrgChange}
        headerBuyer={headerBuyer}
        onHeaderBuyerChange={handleHeaderBuyerChange}
        headerRequester={headerRequester}
        onHeaderRequesterChange={handleHeaderRequesterChange}
        headerServiceApprover={headerServiceApprover} 
        hasServiceLines={hasServiceLines}
        onHeaderServiceApproverChange={handleHeaderServiceApproverChange} 
        buyerNotes={buyerNotes}
        onHeaderNotesChange={handleHeaderNotesChange}
        justification={justification}
        onHeaderJustificationChange={handleHeaderJustificationChange}
        headerDescription={headerDescription}
        setHeaderDescription={setHeaderDescription}
        headerProjectId={headerProjectId}
        headerTaskId={headerTaskId}
        headerExpTypeId={headerExpTypeId}
        headerExpOrgId={headerExpOrgId}
        onHeaderBudgetChange={handleHeaderBudgetChange}
        hasExpenseLines={hasExpenseLines}
        isBudgetMixed={isBudgetMixed}
        headerLovText={headerLovText}
        onSaveRequestClick={() => setIsSaveModalOpen(true)}
        onApprovalRoutingClick={handleApprovalRoutingClick} 
        onFundsCheckClick={() => setIsFundsCheckOpen(true)}
        nextRequisitionNumber={nextRequisitionNumber} 
        headerMessages={headerMessages}
        currentUserId={currentUser?.id}
      />
      
      {isAmend && (
        <LockedLines
          requisition={editingRequisition}
          lines={lockedLines}
          onCancelLine={(line) => onCancelLockedLine?.(editingRequisition.id, line.id)}
          showNeedsNewLine={amendNeedsLine && lines.length === 0}
        />
      )}

      <div className="mt-8">
        {isAmend && <h2 className="text-base font-black text-gray-900 dark:text-white mb-3 px-1">שורות חדשות</h2>}
        <CheckoutLines 
          lines={lines}
          selectedLineIds={selectedLineIds}
          setSelectedLineIds={setSelectedLineIds}
          onLineOrgChange={handleLineOrgChange}
          onLineFieldChange={handleLineFieldChange}
          onRemoveLine={handleRemoveLine} 
          currentUser={currentUser}
          onAddDist={handleAddDist}
          onDistFieldChange={handleDistFieldChange}
          onRemoveDist={handleRemoveDist}
          onCopyDistsToLines={handleCopyDistsToLines}
          onDismissSplitHint={handleDismissSplitHint}
          showToast={showToast}
          onApplyBulkEdit={handleApplyBulkEdit}
          validation={validation}
          showValidation={showValidation}
          budgetFocusKey={budgetFocusKey}
          
          // ניתוב מחדש לפונקציה המשולבת שיצרנו!
          onAddNewLine={onQuickLineAdded}
          
          buyerNotes={buyerNotes}
          justification={justification}
          headerProjectId={headerProjectId}
          headerTaskId={headerTaskId}
          headerExpTypeId={headerExpTypeId}
          headerExpOrgId={headerExpOrgId}
          headerBuyer={headerBuyer}
          headerRequester={headerRequester}
          headerServiceApprover={headerServiceApprover} 
          isBudgetMixed={isBudgetMixed}
          headerOrg={headerOrg}
          globalDestType={globalDestType} 
          globalOrg={globalOrg}
          globalSubInv={globalSubInv} 
          globalProject={globalProject} // <--- העברה למטה ל-CheckoutLines
          globalTask={globalTask}       // <--- העברה למטה ל-CheckoutLines
          globalExpType={globalExpType} // <--- העברה למטה ל-CheckoutLines
          globalExpOrg={globalExpOrg}   // <--- העברה למטה ל-CheckoutLines
        />
      </div>

      {isSaveModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-900/60 backdrop-blur-sm animate-fade-in p-4">
          <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-2xl w-full max-w-md p-6 sm:p-8 transform transition-all border border-gray-100 dark:border-gray-700">
            <h3 className="text-xl font-black text-center text-gray-900 dark:text-white mb-2">{isAmend ? 'שמירת השורות החדשות' : 'שמירת דרישת רכש (INCOMPLETE)'}</h3>
            <p className="text-center text-sm text-gray-500 dark:text-gray-400 mb-8">האם תרצה לרוקן את הסל לאחר השמירה?</p>
            <div className="flex flex-col gap-3">
              <button onClick={() => handleConfirmSave(true)} className="w-full py-3.5 px-4 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-white rounded-xl font-bold transition-colors cursor-pointer border border-gray-200 dark:border-gray-600 shadow-sm">שמור דרישה ורוקן את הסל</button>
              <button onClick={() => handleConfirmSave(false)} className="w-full py-3.5 px-4 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-white rounded-xl font-bold transition-colors cursor-pointer border border-gray-200 dark:border-gray-600">שמור דרישה והשאר את הסל</button>
              <button onClick={() => setIsSaveModalOpen(false)} className="w-full py-3 px-4 bg-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 rounded-xl font-bold transition-colors mt-2 cursor-pointer">ביטול</button>
            </div>
          </div>
        </div>
      )}

      {isApprovalDrawerOpen && <ApprovalRoutingDrawer 
        isOpen={isApprovalDrawerOpen}
        onClose={() => setIsApprovalDrawerOpen(false)}
        currentUser={currentUser}
        lines={allLines}
        validationMessages={validation.all.filter(m => m.severity !== 'ERROR')}
        headerOrg={headerOrg}
        editingRequisitionId={editingRequisitionId}
        onSubmitApproval={handleApprovalSubmit}
        onOpenPreferredApprovers={onOpenPreferredApprovers}
      />}

      {isFundsCheckOpen && <FundsCheckModal
        isOpen={isFundsCheckOpen}
        onClose={() => setIsFundsCheckOpen(false)}
        lines={allLines}
        editingRequisitionId={editingRequisitionId}
        hasBudgetErrors={blockingMessages.some(m => m.scope === 'DIST')}
      />}

    </div>
  );
}