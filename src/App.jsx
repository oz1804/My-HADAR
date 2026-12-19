import React, { useState, useEffect } from 'react';
import './index.css';
import data from './data/data.json';
import { useAppData } from './hooks/useAppData'; // <-- ייבוא ה-Hook שיצרנו

import Login from './components/Login';
import Navbar from './components/Navbar';
import MyRequisitions from './components/MyRequisitions';
import PurchaseOrderDetails from './components/PurchaseOrders/PurchaseOrderDetails';
import { getPoDocument } from './utils/purchaseOrders';
import UserGuide from './components/UserGuide';
import FAQ from './components/FAQ';
import ProcDocs from './components/ProcDocs';
import PreferredApprovers from './components/PreferredApprovers';
import FavoriteItems from './components/FavoriteItems';
import ItemDetails from './components/ItemDetails';
import SearchResults from './components/SearchResults';
import Checkout from './components/Checkout/Checkout';
import NonCatalogModal from './components/NonCatalogModal';
import WelcomeModal from './components/WelcomeModal'; 
import PendingApprovals from './components/PendingApprovals';
import AdminConsole from './components/Admin/AdminConsole';
import Sidebar from './components/Sidebar';
import HomeDashboard from './components/Home/HomeDashboard';
import ProjectCheck from './components/Tools/ProjectCheck';
import ItemStatusCheck from './components/Tools/ItemStatusCheck';
import RequisitionTrackingReport from './components/Tools/RequisitionTrackingReport';
import { viewAllowed } from './utils/toolAccess';
import { getUserRoles, hasRole, ADMIN_ROLE } from './services/umxService';
import { API_ERROR_EVENT } from './services/apiClient';
import { hadarLabel, requisitionRef } from './utils/requisitionNumbers';

function App() {
  // סטייטים של תצוגה בלבד
  const [currentUser, setCurrentUser] = useState(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [currentView, setCurrentView] = useState('home'); 
  const [viewPayload, setViewPayload] = useState(null);
  const [isNonCatalogOpen, setIsNonCatalogOpen] = useState(false);
  const [showOrgPrompt, setShowOrgPrompt] = useState(false);
  const [toast, setToast] = useState({ show: false, message: '', tone: 'success', detail: '' });
  const [userRoles, setUserRoles] = useState([]); // תפקידי ה-UMX של המשתמש המחובר

  // tone: 'success' (ברירת מחדל) או 'error' - אייקון אדום, ומוצגת קצת יותר זמן
  // detail: שורה נוספת מתחת להודעה (למשל "השורה הקודמת בסל מפוצלת...") - ההודעה נשארת יותר זמן
  const showToast = (message, tone = 'success', detail = '') => {
    setToast({ show: true, message, tone, detail: detail || '' });
    setTimeout(() => setToast(t => ({ ...t, show: false })), tone === 'error' || detail ? 6000 : 3000);
  };

  // שגיאה בקריאה ל-API (כשהשירות עובד מול שרת ה-NestJS) - הודעה קופצת עם המלל שהשרת החזיר
  useEffect(() => {
    const onApiError = (e) => { if (e.detail?.message) showToast(e.detail.message, 'error'); };
    // שגיאת API שכבר הוצגה למשתמש ולא טופלה במסך - לא נרשמת שוב כשגיאה לא מטופלת
    const onUnhandled = (e) => { if (e.reason?.name === 'ApiError') e.preventDefault(); };
    window.addEventListener(API_ERROR_EVENT, onApiError);
    window.addEventListener('unhandledrejection', onUnhandled);
    return () => { window.removeEventListener(API_ERROR_EVENT, onApiError); window.removeEventListener('unhandledrejection', onUnhandled); };
  }, []);

  const handleNavigate = (view, payload = null) => {
    setCurrentView(view);
    setViewPayload(payload);
  };

  // "שואבים" את כל הלוגיקה העסקית מה-Hook שלנו!
  const appData = useAppData(currentUser, showToast, handleNavigate, setShowOrgPrompt);

  // --- ניווט למסך הזמנה / הוראת משיכה. from = לאן חוזרים ---
  const openPoDoc = (doc, from, focusPoLineId = null) => handleNavigate('purchase-order', { poHeaderId: doc.poHeaderId, releaseId: doc.releaseId || null, from, focusPoLineId });
  const poBackLabel = (from) => {
    if (from?.view === 'purchase-order') {
      const prev = getPoDocument(from.payload.poHeaderId, from.payload.releaseId);
      return prev ? `חזרה ל${prev.kind === 'RELEASE' ? 'הוראת משיכה' : 'הזמנה'} ${prev.number}` : 'חזרה';
    }
    const req = from?.payload ? appData.myRequisitions.find(r => r.id === from.payload) : null;
    return req ? `חזרה לדרישה ${requisitionRef(req)}` : 'חזרה לרשימת הדרישות';
  };
  // אפשר לפתוח מתוך הזמנה רק דרישה של המשתמש המחובר
  const canOpenRequisition = (ref) => appData.myRequisitions.some(r => r.id === ref.id && r.creationDate === ref.creationDate);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
  }, [isDarkMode]);

  // טעינת תפקידי ה-UMX של המשתמש (קובעים, למשל, גישה למסכי הניהול)
  useEffect(() => {
    if (!currentUser) return undefined;
    let cancelled = false;
    getUserRoles(currentUser.id).then(roles => { if (!cancelled) setUserRoles(roles); });
    return () => { cancelled = true; };
  }, [currentUser]);
  const isAdmin = hasRole(userRoles, ADMIN_ROLE);

  const handleLogout = () => {
    setCurrentUser(null);
    setCurrentView('home'); 
    setViewPayload(null);
    setShowOrgPrompt(false);
    setUserRoles([]);
    appData.resetAppData(); // מנקה את הנתונים ב-Hook
  };

  if (!currentUser) {
    return (
      <div className="relative" dir="rtl">
        <button onClick={() => setIsDarkMode(!isDarkMode)} className="absolute top-4 end-4 p-2 rounded-full bg-white dark:bg-gray-800 shadow-md text-gray-800 dark:text-yellow-400 z-10 cursor-pointer">
          {isDarkMode ? '☀️' : '🌙'}
        </button>
        <Login onLogin={setCurrentUser} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 dark:bg-gray-900 dark:text-gray-100 transition-colors duration-300 relative" dir="rtl">
      
      <Navbar 
        currentUser={currentUser} 
        onLogout={handleLogout} 
        isDarkMode={isDarkMode} 
        onToggleDarkMode={() => setIsDarkMode(!isDarkMode)} 
        onNavigate={handleNavigate}
        cartLines={appData.cartLines} 
        onUpdateQty={appData.updateLineQty}
        editingRequisition={appData.editingRequisition}
        lockedLines={appData.editingLockedLines}
        
        globalOrg={appData.globalOrg} setGlobalOrg={appData.handleSetGlobalOrg} 
        globalDestType={appData.globalDestType} setGlobalDestType={appData.handleSetGlobalDestType} 
        globalSubInv={appData.globalSubInv} setGlobalSubInv={appData.handleSetGlobalSubInv} 
        globalProject={appData.globalProject} setGlobalProject={appData.handleSetGlobalProject}
        globalTask={appData.globalTask} setGlobalTask={appData.handleSetGlobalTask}
        globalExpType={appData.globalExpType} setGlobalExpType={appData.handleSetGlobalExpType}
        globalExpOrg={appData.globalExpOrg} setGlobalExpOrg={appData.handleSetGlobalExpOrg}
        
        onOpenNonCatalog={() => setIsNonCatalogOpen(true)}
        pendingApprovalsCount={appData.pendingApprovals.length}
        isAdmin={isAdmin}
        userRoles={userRoles}
        showToast={showToast}
      />
      
      {/* סרגל הצד (מחשב) ליד התוכן: עמודה לכל גובה העמוד, והקישורים שבה נצמדים לראש המסך */}
      <div className="flex items-stretch" style={{ minHeight: 'calc(100vh - var(--hadar-header-h, 73px))' }}>
      <Sidebar currentView={currentView} onNavigate={handleNavigate} userRoles={userRoles} />

      {/* הדוח רחב (כ-25 עמודות) - מקבל יותר רוחב מהמסכים הרגילים */}
      <main className={`flex-1 min-w-0 p-6 mx-auto pb-24 ${currentView === 'req-tracking' ? 'max-w-[1800px]' : 'max-w-7xl'}`}>
        {currentView === 'home' && (
          <HomeDashboard
            currentUser={currentUser}
            myRequisitions={appData.myRequisitions}
            pendingApprovals={appData.pendingApprovals}
            cartLines={appData.cartLines}
            lockedLines={appData.editingLockedLines}
            editingRequisition={appData.editingRequisition}
            favoriteItems={appData.favoriteItems}
            globalOrg={appData.globalOrg}
            onNavigate={handleNavigate}
            onAddToCart={appData.handleAddToCartItem}
          />
        )}

        {currentView === 'success' && viewPayload && (
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-10 mt-12 text-center animate-fade-in max-w-2xl mx-auto border border-gray-100 dark:border-gray-700">
            <div className="w-20 h-20 bg-green-100 dark:bg-green-900/30 text-green-500 rounded-full flex items-center justify-center mx-auto mb-6">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" className="w-10 h-10">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
              </svg>
            </div>
            <h2 className="text-3xl font-black text-gray-900 dark:text-white mb-2">הדרישה נשלחה בהצלחה!</h2>
            {/* הדרישה נקלטה בטבלת ה-staging: הקונקרנט יוצר אותה ב-EBS ומפעיל את הסבב */}
            <p className="text-lg text-gray-500 dark:text-gray-400 mb-2" data-testid="success-received">
              דרישה <span className="font-mono font-bold text-gray-800 dark:text-gray-200" dir="ltr">{hadarLabel(viewPayload)}</span> נקלטה ותיווצר ב-ERP בדקות הקרובות.
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-8">
              כשהיא תיווצר, מספר הדרישה ב-ERP יופיע ב"הדרישות שלי" והיא תעבור לסבב אישורים. עד אז אפשר עדיין למשוך אותה לעריכה.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                onClick={() => handleNavigate('home')}
                className="px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-colors shadow-md hover:shadow-lg cursor-pointer"
              >
                חזרה ללוח הבקרה
              </button>
              <button
                onClick={() => handleNavigate('requisitions', viewPayload.id)}
                className="px-6 py-3 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-100 rounded-xl font-bold transition-colors cursor-pointer"
              >
                למעקב אחרי הדרישה
              </button>
            </div>
          </div>
        )}

        {currentView === 'requisitions' && (
          <MyRequisitions
            requisitions={appData.myRequisitions}
            cartLines={appData.cartLines}
            editingRequisitionId={appData.editingRequisitionId}
            onStartEdit={appData.startEditRequisition}
            onCopy={appData.copyRequisitionToCart}
            onDelete={appData.deleteRequisition}
            onCancel={appData.cancelRequisition}
            onCancelLine={appData.cancelRequisitionLine}
            onNavigate={handleNavigate}
            onBackToHome={() => handleNavigate('home')}
            selectedId={viewPayload && typeof viewPayload === 'object' ? null : viewPayload}
            initialStatusFilter={viewPayload?.statusFilter || 'ALL'}
            onSelect={(id) => handleNavigate('requisitions', id)}
            onOpenDoc={(doc, fromRequisitionId, focusPoLineId) => openPoDoc(doc, { view: 'requisitions', payload: fromRequisitionId }, focusPoLineId)}
          />
        )}

        {currentView === 'approvals' && (
          <PendingApprovals
            requisitions={appData.requisitions}
            currentUser={currentUser}
            selectedId={viewPayload}
            onSelect={(id) => handleNavigate('approvals', id)}
            onApprove={appData.approveRequisition}
            onReject={appData.rejectRequisition}
            onBackToHome={() => handleNavigate('home')}
          />
        )}

        {currentView === 'admin' && isAdmin && (
          <AdminConsole requisitions={appData.requisitions} currentUser={currentUser} onBackToHome={() => handleNavigate('home')}
            demoConcurrent={appData.demoConcurrent} onChangeDemoConcurrent={appData.setDemoConcurrent} onRunConcurrent={appData.runConcurrent} />
        )}

        {currentView === 'purchase-order' && viewPayload && (
          <PurchaseOrderDetails
            key={`${viewPayload.poHeaderId}-${viewPayload.releaseId || 0}`}
            poHeaderId={viewPayload.poHeaderId}
            releaseId={viewPayload.releaseId}
            focusPoLineId={viewPayload.focusPoLineId}
            backLabel={poBackLabel(viewPayload.from)}
            onBack={() => handleNavigate(viewPayload.from?.view || 'requisitions', viewPayload.from?.payload ?? null)}
            onOpenDoc={(doc) => openPoDoc(doc, { view: 'purchase-order', payload: viewPayload })}
            canOpenRequisition={canOpenRequisition}
            onOpenRequisition={(id) => handleNavigate('requisitions', id)}
          />
        )}
        {currentView === 'user-guide' && <UserGuide onBackToHome={() => handleNavigate('home')} />}
        {currentView === 'faq' && <FAQ onBackToHome={() => handleNavigate('home')} />}
        {currentView === 'proc-docs' && <ProcDocs onBackToHome={() => handleNavigate('home')} />}

        {/* כלים */}
        {currentView === 'project-check' && (
          <ProjectCheck globalOrg={appData.globalOrg} initialProjectId={viewPayload} onBack={() => handleNavigate('home')} />
        )}
        {currentView === 'req-tracking' && (
          <RequisitionTrackingReport
            allowed={viewAllowed('req-tracking', userRoles)}
            requisitions={appData.requisitions}
            onBack={() => handleNavigate('home')}
          />
        )}
        {currentView === 'item-status' && (
          <ItemStatusCheck globalOrg={appData.globalOrg} initialItemId={viewPayload} onOpenItem={(id) => handleNavigate('item-details', id)} onBack={() => handleNavigate('home')} />
        )}
        
        {currentView === 'preferred-approvers' && (
          <PreferredApprovers currentUser={currentUser} showToast={showToast} onBackToHome={() => handleNavigate('home')} />
        )}
        
        {currentView === 'favorite-items' && (
          <FavoriteItems 
            favoriteItems={appData.favoriteItems}
            favoriteNonCatalogItems={appData.favoriteNonCatalogItems}
            toggleFavorite={appData.toggleFavorite}
            onRemoveNonCatalogFavorite={appData.handleRemoveNonCatalogFavorite}
            onAddToCart={appData.handleAddToCartItem}
            onAddNonCatalogToCart={appData.addNonCatalogLine}
            onQuickOrder={appData.handleQuickOrderItem}
            onQuickOrderNonCatalog={appData.handleQuickOrderNonCatalog}
            onNavigate={handleNavigate}
            onBackToHome={() => handleNavigate('home')} 
          />
        )}
        
        {currentView === 'search-results' && (
          <SearchResults 
            query={viewPayload} 
            favoriteItems={appData.favoriteItems}
            toggleFavorite={appData.toggleFavorite}
            onAddToCart={appData.handleAddToCartItem}
            onQuickOrder={appData.handleQuickOrderItem}
            onAddBlanketService={appData.handleAddBlanketService}
            onQuickOrderBlanketService={appData.handleQuickOrderBlanketService}
            onNavigate={handleNavigate}
            onBackToHome={() => handleNavigate('home')} 
          />
        )}
        
        {currentView === 'item-details' && (
          <ItemDetails 
            itemId={viewPayload} 
            favoriteItems={appData.favoriteItems}
            toggleFavorite={appData.toggleFavorite}
            cartLines={appData.cartLines}
            onUpdateQty={appData.updateLineQty}
            onAddNewLine={appData.addNewLine}
            onNavigate={handleNavigate}
            onBack={() => handleNavigate('home')} 
          />
        )}

        {currentView === 'checkout' && (
          <Checkout 
            cartLines={appData.cartLines}
            currentUser={currentUser}
            globalOrg={appData.globalOrg}
            globalDestType={appData.globalDestType} 
            globalSubInv={appData.globalSubInv} 
            globalProject={appData.globalProject}
            globalTask={appData.globalTask}
            globalExpType={appData.globalExpType}
            globalExpOrg={appData.globalExpOrg}
            onBack={() => handleNavigate('home')}
            onSubmit={appData.handleCheckoutSubmit}
            onRemoveFromCart={(id) => appData.updateLineQty(id, 0)} 
            nextRequisitionNumber={appData.nextRequisitionNumber}
            editingRequisitionId={appData.editingRequisitionId}
            editingRequisition={appData.editingRequisition}
            lockedLines={appData.editingLockedLines}
            onCancelLockedLine={appData.cancelRequisitionLine}
            onAddLineToCart={appData.addCheckoutLine}
            onSyncCartLines={appData.syncCartLines}
            onOpenPreferredApprovers={() => handleNavigate('preferred-approvers')}
            showToast={showToast}
          />
)}
      </main>
      </div>

      <NonCatalogModal 
        isOpen={isNonCatalogOpen}
        onClose={() => setIsNonCatalogOpen(false)}
        currentUser={currentUser}
        globalOrg={appData.globalOrg}
        globalDestType={appData.globalDestType} 
        globalSubInv={appData.globalSubInv}
        globalProject={appData.globalProject}
        globalTask={appData.globalTask}
        globalExpType={appData.globalExpType}
        globalExpOrg={appData.globalExpOrg}
        onAddToCart={appData.addNonCatalogLine}
        onQuickOrder={appData.handleQuickOrderNonCatalog}
        onSaveFavorite={appData.handleSaveNonCatalogFavorite}
      />

      {/* --- באנר ה-Toast הגלובלי --- */}
      <div 
        className={`fixed bottom-6 left-6 z-[200] bg-gray-900 dark:bg-gray-800 text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border border-gray-700 transition-all duration-300 transform ${toast.show ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0 pointer-events-none'}`}
      >
        {toast.tone === 'error' ? (
          <div className="bg-rose-500/20 text-rose-400 p-1.5 rounded-xl">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m0 3.75h.008" />
            </svg>
          </div>
        ) : (
          <div className="bg-emerald-500/20 text-emerald-400 p-1.5 rounded-xl">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          </div>
        )}
        <div className="max-w-md">
          <span className="block font-bold text-sm">{toast.message}</span>
          {toast.detail && <span className="block text-xs text-gray-300 mt-0.5" data-testid="toast-detail">{toast.detail}</span>}
        </div>
      </div>

      <WelcomeModal
        isOpen={showOrgPrompt}
        onSelectOrg={(org) => {
          appData.handleSetGlobalOrg(org.id);
          setShowOrgPrompt(false);
          showToast(`ארגון ${org.name} הוגדר כברירת מחדל בהצלחה!`);
        }}
        organizations={data.inventoryOrganizations || []}
        userOrgs={currentUser?.organizations || []}
        currentUser={currentUser} 
      />

    </div>
  );
}

export default App;