import React, { useState } from 'react';
import DocumentsModal from './DocumentsModal';
import data from '../../data/data.json';
import LovCombobox from './LovCombobox';
import { projectLovProps, taskLovProps } from '../../utils/lovFormat';
import { getBudgetMessages, isPurchasingAllowed } from '../../utils/budgetValidation';
import { messagesFor } from '../../utils/validationEngine';
import { useValidationRules } from '../../hooks/validationRulesContext';
import { FieldLabelRow, FieldMessageBelow } from '../Validation/FieldMessage';
import { fieldToneClass } from '../Validation/fieldTone';

export default function CheckoutHeader({ 
  cartTotal, 
  headerOrg, 
  onHeaderOrgChange, 
  
  headerBuyer,
  onHeaderBuyerChange,
  headerRequester,
  onHeaderRequesterChange,
  headerServiceApprover,
  hasServiceLines = false,       // מאשר שירות מוצג רק כשיש בדרישה לפחות שורת שירות אחת
  onHeaderServiceApproverChange,

  buyerNotes, 
  onHeaderNotesChange, 
  justification, 
  onHeaderJustificationChange,
  headerDescription,
  setHeaderDescription,
  headerProjectId,
  headerTaskId,
  headerExpTypeId,
  headerExpOrgId,
  onHeaderBudgetChange,
  hasExpenseLines,
  isBudgetMixed,
  headerLovText = {},
  onSaveRequestClick,
  onApprovalRoutingClick,
  onFundsCheckClick,
  nextRequisitionNumber,
  headerMessages = []      // הודעות ולידציה של פרטי הדרישה (מסך "סל דרישה - פרטי הדרישה")
}) {
  const [isDocsModalOpen, setIsDocsModalOpen] = useState(false);

  const today = new Date().toISOString().split('T')[0];
  const isItemActive = (item) => {
    if (!item) return false;
    const isStarted = !item.startDate || item.startDate <= today;
    const isNotEnded = !item.endDate || item.endDate >= today;
    return isStarted && isNotEnded;
  };

  const selectedProject = headerProjectId ? data.projects?.find(p => p.id === Number(headerProjectId)) : null;

  // --- רשימות הערכים (LOV) של תקציב הכותרת ---
  const headerOrgId = headerOrg && headerOrg !== 'mixed' ? headerOrg : null;
  const lovProjects = data.projects?.filter(p => isItemActive(p) && (!headerOrgId || p.inventoryOrgIds?.includes(Number(headerOrgId))));
  const lovTasks = data.tasks?.filter(t => (!headerProjectId || t.projectId === Number(headerProjectId)) && isItemActive(t));
  const lovExpTypes = data.expenditureTypes?.filter(et => isItemActive(et) && (!selectedProject?.allowedExpenditureTypeIds || selectedProject.allowedExpenditureTypeIds.includes(et.id)));
  const lovExpOrgs = data.expenditureOrganizations?.filter(org => isItemActive(org) && isPurchasingAllowed(org));

  // --- בדיקת תקציב הכותרת מול ה-LOV (אותן ולידציות כמו בשורות החלוקה, רק המיידיות) ---
  const rules = useValidationRules();
  const headerBudgetMessages = isBudgetMixed ? [] : getBudgetMessages(
    rules,
    { destinationType: hasExpenseLines ? 'Expense' : 'Inventory', inventoryOrg: headerOrgId },
    { projectId: headerProjectId, taskId: headerTaskId, expenditureTypeId: headerExpTypeId, expenditureOrgId: headerExpOrgId, lovText: headerLovText }
  );
  const bm = (field) => messagesFor(headerBudgetMessages, field);
  const hm = (field) => messagesFor(headerMessages, field);
  const commitHeader = (field) => ({ value, text }) => onHeaderBudgetChange(field, value, text);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      
      <div className="lg:col-span-8 space-y-6">
        
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 p-5 md:p-6">
          <div className="flex items-center justify-between mb-5 border-b border-gray-100 dark:border-gray-700 pb-3">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-blue-500">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 011.875 1.875v1.5a1.875 1.875 0 01-1.875 1.875H5.625a1.875 1.875 0 01-1.875-1.875v-1.5c0-1.035.84-1.875 1.875-1.875z" />
              </svg>
              הגדרות לשורות הדרישה
            </h2>
            <span className="text-xs font-semibold text-blue-700 bg-blue-50 dark:bg-blue-900/40 dark:text-blue-300 px-2.5 py-1 rounded-lg">
              מחלחל לשורות
            </span>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="md:col-span-2" data-validation-field="inventoryOrg">
              <FieldLabelRow messages={hm('inventoryOrg')}>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">ארגון מלאי</label>
              </FieldLabelRow>
              {headerOrg === 'mixed' ? (
                <div className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-sm font-bold text-gray-500 border border-dashed border-gray-300 dark:border-gray-600 flex items-center justify-center">
                  ארגוני מלאי שונים
                </div>
              ) : (
                <select 
                  value={headerOrg}
                  onChange={(e) => onHeaderOrgChange(e.target.value)}
                  className={`w-full p-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-gray-800 transition-all outline-none ${fieldToneClass(hm('inventoryOrg'))}`}
                >
                  <option value="">בחר ארגון...</option>
                  {data.inventoryOrganizations?.map(org => (
                    <option key={org.id} value={org.id}>{org.code} - {org.name}</option>
                  ))}
                </select>
              )}
              <FieldMessageBelow messages={hm('inventoryOrg')} />
            </div>

            <div className={hasServiceLines ? '' : 'md:col-span-2'} data-validation-field="requester">
              <FieldLabelRow messages={hm('requester')}>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">מזמין</label>
              </FieldLabelRow>
              {headerRequester === 'mixed' ? (
                <div className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-sm font-bold text-gray-500 border border-dashed border-gray-300 dark:border-gray-600 flex items-center justify-center">
                  מזמינים שונים
                </div>
              ) : (
                <select 
                  value={headerRequester || ''}
                  onChange={(e) => onHeaderRequesterChange(e.target.value)}
                  className={`w-full p-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-gray-800 transition-all outline-none ${fieldToneClass(hm('requester'))}`}
                >
                  <option value="">בחר מזמין...</option>
                  {data.users?.map(u => (
                    <option key={u.id} value={u.id}>{u.firstName} {u.lastName}</option>
                  ))}
                </select>
              )}
              <FieldMessageBelow messages={hm('requester')} />
            </div>

            {/* מאשר שירות: רק כשיש שורות שירות; הערך מחלחל לשורות השירות בלבד */}
            {hasServiceLines && (
            <div data-validation-field="serviceApprover">
              <FieldLabelRow messages={hm('serviceApprover')}>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">מאשר שירות <span className="font-medium text-gray-400 dark:text-gray-500">· לשורות השירות</span></label>
              </FieldLabelRow>
              {headerServiceApprover === 'mixed' ? (
                <div className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-sm font-bold text-gray-500 border border-dashed border-gray-300 dark:border-gray-600 flex items-center justify-center">
                  מאשרי שירות שונים
                </div>
              ) : (
                <select 
                  aria-label="מאשר שירות (כותרת)"
                  value={headerServiceApprover || ''}
                  onChange={(e) => onHeaderServiceApproverChange(e.target.value)}
                  className={`w-full p-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-gray-800 transition-all outline-none ${fieldToneClass(hm('serviceApprover'))}`}
                >
                  <option value="">בחר מאשר שירות...</option>
                  {data.users?.map(u => (
                    <option key={u.id} value={u.id}>{u.firstName} {u.lastName}</option>
                  ))}
                </select>
              )}
              <FieldMessageBelow messages={hm('serviceApprover')} />
            </div>
            )}

            <div className="md:col-span-2" data-validation-field="buyer">
              <FieldLabelRow messages={hm('buyer')}>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">קניין מומלץ</label>
              </FieldLabelRow>
              {headerBuyer === 'mixed' ? (
                <div className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-sm font-bold text-gray-500 border border-dashed border-gray-300 dark:border-gray-600 flex items-center justify-center">
                  קניינים שונים
                </div>
              ) : (
                <select 
                  value={headerBuyer || ''}
                  onChange={(e) => onHeaderBuyerChange(e.target.value)}
                  className={`w-full p-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-gray-800 transition-all outline-none ${fieldToneClass(hm('buyer'))}`}
                >
                  <option value="">בחר קניין...</option>
                  {data.buyers?.map(b => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              )}
              <FieldMessageBelow messages={hm('buyer')} />
            </div>

            <div className="md:col-span-2" data-validation-field="buyerNotes">
              <FieldLabelRow messages={hm('buyerNotes')}>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">הערות לקניין</label>
              </FieldLabelRow>
              <textarea 
                rows="2"
                value={buyerNotes}
                onChange={(e) => onHeaderNotesChange(e.target.value)}
                placeholder="הערות שיחלחלו לשורות..."
                className={`w-full p-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-gray-800 transition-all outline-none resize-none ${fieldToneClass(hm('buyerNotes'))}`}
              ></textarea>
              <FieldMessageBelow messages={hm('buyerNotes')} />
            </div>
            <div className="md:col-span-2" data-validation-field="justification">
              <FieldLabelRow messages={hm('justification')}>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">הצדקה</label>
              </FieldLabelRow>
              <textarea 
                rows="2"
                value={justification}
                onChange={(e) => onHeaderJustificationChange(e.target.value)}
                placeholder="הצדקה לביצוע הרכש..."
                className={`w-full p-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-gray-800 transition-all outline-none resize-none ${fieldToneClass(hm('justification'))}`}
              ></textarea>
              <FieldMessageBelow messages={hm('justification')} />
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 p-5 md:p-6">
          <div className="flex items-center justify-between mb-5 border-b border-gray-100 dark:border-gray-700 pb-3">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-purple-500">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              סעיף תקציבי
            </h2>
            <span className="text-xs font-semibold text-purple-700 bg-purple-50 dark:bg-purple-900/40 dark:text-purple-300 px-2.5 py-1 rounded-lg">
              שורות חלוקה (Distribution)
            </span>
          </div>
          
          <div className={`grid grid-cols-1 md:grid-cols-2 ${hasExpenseLines ? 'lg:grid-cols-4' : 'lg:grid-cols-2'} gap-4`}>
            {isBudgetMixed ? (
              <div className={`col-span-1 md:col-span-2 ${hasExpenseLines ? 'lg:col-span-4' : 'lg:col-span-2'} w-full p-3.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-sm font-bold text-gray-500 border border-dashed border-gray-300 dark:border-gray-700 flex items-center justify-center gap-2`}>
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 opacity-70">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 11-3 0m3 0a1.5 1.5 0 10-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-9.75 0h9.75" />
                </svg>
                סעיפים תקציביים שונים
              </div>
            ) : (
              <>
                <div className="flex flex-col min-w-0" data-validation-field="projectId">
                  <FieldLabelRow messages={bm('projectId')}>
                    <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300 mb-1.5">פרויקט</label>
                  </FieldLabelRow>
                  <LovCombobox
                    size="md"
                    ariaLabel="פרויקט (כותרת)"
                    items={data.projects}
                    validItems={lovProjects}
                    value={headerProjectId}
                    text={headerLovText.projectId || ''}
                    {...projectLovProps}
                    getDisplay={p => `${p.projectCode} - ${p.projectName}`}
                    onCommit={commitHeader('projectId')}
                    placeholder="הקלד פרויקט..."
                    invalid={bm('projectId').some(m => m.severity === 'ERROR')}
                    toneClass={fieldToneClass(bm('projectId'))}
                  />
                  <FieldMessageBelow messages={bm('projectId')} />
                </div>

                <div className="flex flex-col min-w-0" data-validation-field="taskId">
                  <FieldLabelRow messages={bm('taskId')}>
                    <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300 mb-1.5">משימה</label>
                  </FieldLabelRow>
                  <LovCombobox
                    size="md"
                    ariaLabel="משימה (כותרת)"
                    items={data.tasks}
                    validItems={lovTasks}
                    value={headerTaskId}
                    text={headerLovText.taskId || ''}
                    {...taskLovProps}
                    getDisplay={t => `${t.taskCode} - ${t.taskName}`}
                    prefer={t => String(t.projectId) === String(headerProjectId)}
                    onCommit={commitHeader('taskId')}
                    placeholder="הקלד משימה..."
                    invalid={bm('taskId').some(m => m.severity === 'ERROR')}
                    toneClass={fieldToneClass(bm('taskId'))}
                  />
                  <FieldMessageBelow messages={bm('taskId')} />
                </div>

                {hasExpenseLines && (
                  <>
                    <div className="flex flex-col min-w-0" data-validation-field="expenditureTypeId">
                      <FieldLabelRow messages={bm('expenditureTypeId')}>
                        <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300 mb-1.5">סוג הוצאה</label>
                      </FieldLabelRow>
                      <LovCombobox
                        size="md"
                        ariaLabel="סוג הוצאה (כותרת)"
                        items={data.expenditureTypes}
                        validItems={lovExpTypes}
                        value={headerExpTypeId}
                        text={headerLovText.expenditureTypeId || ''}
                        getCode={et => et.expenditureTypeCode}
                        getName={et => et.name}
                        getDisplay={et => `${et.expenditureTypeCode} - ${et.name}`}
                        onCommit={commitHeader('expenditureTypeId')}
                        placeholder="הקלד סוג הוצאה..."
                        invalid={bm('expenditureTypeId').some(m => m.severity === 'ERROR')}
                        toneClass={fieldToneClass(bm('expenditureTypeId'))}
                      />
                      <FieldMessageBelow messages={bm('expenditureTypeId')} />
                    </div>

                    <div className="flex flex-col min-w-0" data-validation-field="expenditureOrgId">
                      <FieldLabelRow messages={bm('expenditureOrgId')}>
                        <label className="text-[11px] font-bold text-gray-700 dark:text-gray-300 mb-1.5">יחידה מממנת</label>
                      </FieldLabelRow>
                      <LovCombobox
                        size="md"
                        ariaLabel="יחידה מממנת (כותרת)"
                        items={data.expenditureOrganizations}
                        validItems={lovExpOrgs}
                        value={headerExpOrgId}
                        text={headerLovText.expenditureOrgId || ''}
                        getCode={o => o.name.split(' - ')[0]}
                        getName={o => o.name.split(' - ').slice(1).join(' - ')}
                        getDisplay={o => o.name}
                        onCommit={commitHeader('expenditureOrgId')}
                        placeholder="הקלד יחידה מממנת..."
                        invalid={bm('expenditureOrgId').some(m => m.severity === 'ERROR')}
                        toneClass={fieldToneClass(bm('expenditureOrgId'))}
                      />
                      <FieldMessageBelow messages={bm('expenditureOrgId')} />
                    </div>
                  </>
                )}
              </>
            )}
          </div>

          
        </div>

      </div>

      <div className="lg:col-span-4">
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 p-5 md:p-6 sticky top-24">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-5 flex items-center gap-2 border-b border-gray-100 dark:border-gray-700 pb-3">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-gray-500">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
            </svg>
            פרטי הדרישה
          </h2>
          
          <div className="space-y-5">
            <div className="flex justify-between items-center bg-gray-50 dark:bg-gray-900/50 p-3.5 rounded-xl border border-gray-100 dark:border-gray-700/50">
              <span className="text-sm font-semibold text-gray-500 dark:text-gray-400">מספר דרישה:</span>
              <span className="text-sm font-black text-gray-900 dark:text-white tracking-widest font-mono">
                {nextRequisitionNumber}
              </span>
            </div>

            <div data-validation-field="description">
              <FieldLabelRow messages={hm('description')}>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">תיאור דרישה</label>
              </FieldLabelRow>
              <input 
                type="text" 
                value={headerDescription}
                onChange={(e) => setHeaderDescription(e.target.value)}
                placeholder="הזן תיאור כללי לדרישה..."
                className={`w-full p-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-900/50 text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-gray-800 transition-all outline-none ${fieldToneClass(hm('description'))}`}
              />
              <FieldMessageBelow messages={hm('description')} />
            </div>

            <div className="pt-5 mt-2 border-t border-dashed border-gray-200 dark:border-gray-700">
              <div className="flex justify-between items-end">
                <span className="text-base font-bold text-gray-700 dark:text-gray-300">סך הכל <span className="text-xs font-normal text-gray-400">(לפני מע"מ)</span></span>
                <span className="text-3xl font-black text-green-600 dark:text-green-400">
                  ₪{cartTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2 mt-4">
              <button 
                onClick={() => setIsDocsModalOpen(true)}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-xl text-sm font-bold text-gray-600 dark:text-gray-300 hover:border-blue-500 hover:text-blue-600 dark:hover:border-blue-400 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-all cursor-pointer group"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 group-hover:-translate-y-0.5 transition-transform">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M18.375 12.739l-7.693 7.693a4.5 4.5 0 01-6.364-6.364l10.94-10.94A3 3 0 1119.5 7.372L8.552 18.32m.009-.01l-.01.01m5.699-9.941l-7.81 7.81a1.5 1.5 0 002.112 2.13" />
                </svg>
                הוספת מסמכים ונספחים
              </button>

              <button 
                onClick={onSaveRequestClick}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-gradient-to-r from-gray-100 to-gray-200 dark:from-gray-700 dark:to-gray-800 border border-gray-200 dark:border-gray-600 rounded-xl text-sm font-bold text-gray-800 dark:text-white hover:from-gray-200 hover:to-gray-300 dark:hover:from-gray-600 dark:hover:to-gray-700 transition-all cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0z" /></svg>
                שמור דרישה
              </button>

              <button 
                onClick={onFundsCheckClick}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-gradient-to-r from-emerald-50 to-emerald-100 dark:from-emerald-900/30 dark:to-emerald-900/50 border border-emerald-200 dark:border-emerald-800/60 rounded-xl text-sm font-bold text-emerald-800 dark:text-emerald-200 hover:from-emerald-100 hover:to-emerald-200 dark:hover:from-emerald-900/50 dark:hover:to-emerald-900/70 transition-all cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0zm3 0h.008v.008H18V10.5zm-12 0h.008v.008H6V10.5z" /></svg>
                בדיקת תקציב
              </button>

              <button 
                onClick={onApprovalRoutingClick}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-gradient-to-r from-blue-600 to-blue-500 rounded-xl text-sm font-black text-white hover:from-blue-700 hover:to-blue-600 shadow-md hover:shadow-lg transition-all cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                העבר לסבב אישורים
              </button>
            </div>

          </div>
        </div>
      </div>

      <DocumentsModal isOpen={isDocsModalOpen} onClose={() => setIsDocsModalOpen(false)} />
    </div>
  );
}