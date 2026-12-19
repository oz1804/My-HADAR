import React, { useState, useRef, useEffect } from 'react';
import NavbarLogo from './NavbarLogo';
import NavOrg from './NavOrg';
import NavSearch from './NavSearch';
import NavTools from './Tools/NavTools';
import NavNonCatalogBtn from './NavNonCatalogBtn';
import NavUserReq from './NavUserReq';
import NavApprovals from './NavApprovals';
import KnowledgeAndProcDocs from './KnowledgeAndProcDocs';
import DefaultsAndFavorites from './DefaultsAndFavorites';
import DefaultsModal from './DefaultsModal';
import NavCart from './NavCart';

export default function Navbar({ 
  currentUser, 
  onLogout, 
  isDarkMode, 
  onToggleDarkMode, 
  onNavigate,
  cartLines,      
  onUpdateQty,    
  editingRequisition = null,   // הדרישה שבעריכה (מוצגת בסל)
  lockedLines = [],            // שורות שאושרו בדרישה שהוחזרה - מוצגות בסל לקריאה בלבד
  globalOrg,      
  setGlobalOrg,
  globalDestType,      
  setGlobalDestType,   
  globalSubInv,        
  setGlobalSubInv,
  globalProject,     
  setGlobalProject,  
  globalTask,        
  setGlobalTask,     
  globalExpType,     
  setGlobalExpType,  
  globalExpOrg,      
  setGlobalExpOrg,   
  onOpenNonCatalog,
  pendingApprovalsCount = 0,
  isAdmin = false,
  userRoles = [],
  showToast // <--- קבלת פונקציית ה-Toast מ-App.jsx
}) {
  const [isDefaultsModalOpen, setIsDefaultsModalOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // גובה הסרגל העליון (משתנה לפי רוחב המסך) - סרגל הצד נצמד מתחתיו
  const headerRef = useRef(null);
  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const update = () => {
      // הסרגל הפנימי בלבד (בלי תפריט ההמבורגר כשהוא פתוח)
      const bar = el.firstElementChild;
      document.documentElement.style.setProperty('--hadar-header-h', `${Math.round((bar || el).getBoundingClientRect().height)}px`);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const handleNavigate = (path, payload = null) => {
    onNavigate(path, payload);
    setIsMobileMenuOpen(false);
  };

  return (
    <>
      <header ref={headerRef} className="sticky top-0 z-50 bg-white dark:bg-gray-800 shadow-md border-b border-gray-100 dark:border-gray-700 transition-colors duration-300">
        
        <div className="px-2 sm:px-4 md:px-6 py-2 md:py-4 flex items-center justify-between gap-1 sm:gap-2 md:gap-4 w-full flex-nowrap">

          <div className="flex items-center gap-1 sm:gap-2 lg:gap-4 2xl:gap-6 flex-1 min-w-0">
            <div className="shrink-0">
              <NavbarLogo onClick={() => handleNavigate('home')} />
            </div>

            <div className="hidden md:block w-px h-8 bg-gray-200 dark:bg-gray-700 shrink-0"></div>

            <div className="shrink-0">
              <NavOrg globalOrg={globalOrg} setGlobalOrg={setGlobalOrg} />
            </div>

            <div className="flex items-center gap-1 md:gap-2 flex-1 min-w-0">
              <NavSearch onNavigate={handleNavigate} />
              {/* בטלפון - בתפריט */}
              <div className="hidden sm:block shrink-0">
                <NavNonCatalogBtn onOpenModal={onOpenNonCatalog} />
              </div>

              {/* "הדרישות שלי" ו"ידע ומסמכי רכש" עברו לסרגל הצד (Sidebar) */}
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 lg:gap-4 shrink-0">
            {/* "כלים" עבר לסרגל הצד (Sidebar); מתחת ל-lg - בתפריט ההמבורגר */}

 <div className="hidden sm:block shrink-0">
              <NavApprovals onNavigate={() => handleNavigate('approvals')} count={pendingApprovalsCount} />
            </div>

            <NavCart 
              cartLines={cartLines} 
              editingRequisition={editingRequisition}
              lockedLines={lockedLines}
              onUpdateQty={onUpdateQty} 
              onNavigate={handleNavigate} 
            />

            <div className="hidden 2xl:flex items-center justify-center border-e-2 border-gray-200 dark:border-gray-600 pe-3 md:pe-5 me-1 shrink-0 min-w-[200px]">
              <DefaultsAndFavorites 
                currentUser={currentUser}
                isAdmin={isAdmin}
                onNavigate={handleNavigate} 
                onOpenDefaultsModal={() => setIsDefaultsModalOpen(true)} 
                onLogout={onLogout}
              />
            </div>

            <button
              onClick={onToggleDarkMode}
              className="p-1 md:p-2 text-lg md:text-xl rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer shrink-0"
              title="החלף מצב תצוגה"
            >
              {isDarkMode ? '☀️' : '🌙'}
            </button>

            {/* "התנתק" עבר לתפריט "ברוך הבא" (DefaultsAndFavorites) */}

            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-expanded={isMobileMenuOpen}
              aria-label={pendingApprovalsCount > 0 ? `תפריט - ${pendingApprovalsCount} אישורים ממתינים` : 'תפריט'}
              className="relative 2xl:hidden flex items-center justify-center p-1 sm:p-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors focus:outline-none cursor-pointer shrink-0"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 sm:w-6 sm:h-6">
                {isMobileMenuOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
                )}
              </svg>
              {/* בטלפון כפתור האישורים נמצא בתפריט - נקודה מסמנת שיש ממתינים */}
              {pendingApprovalsCount > 0 && !isMobileMenuOpen && <span className="sm:hidden absolute top-0.5 end-0.5 w-2 h-2 rounded-full bg-red-500 ring-2 ring-white dark:ring-gray-800"></span>}
            </button>
          </div>
        </div>

        <div
          className={`2xl:hidden w-full bg-white dark:bg-gray-800 transition-all duration-300 overflow-hidden shadow-inner ${
            isMobileMenuOpen ? 'max-h-[750px] border-t border-gray-100 dark:border-gray-700' : 'max-h-0'
          }`}
        >
          <div className="px-6 py-4 flex flex-col gap-6 overflow-y-auto max-h-[700px]">

            <div className="2xl:hidden flex flex-col gap-5">
              
              <div className="flex justify-between items-start bg-gray-50 dark:bg-gray-900/50 p-4 rounded-xl">
                <div className="flex-1 min-w-0">
                  <DefaultsAndFavorites 
                    currentUser={currentUser}
                    isAdmin={isAdmin}
                    onNavigate={handleNavigate} 
                    onOpenDefaultsModal={() => { setIsDefaultsModalOpen(true); setIsMobileMenuOpen(false); }} 
                    onLogout={() => { setIsMobileMenuOpen(false); onLogout(); }}
                  />
                </div>
              </div>

            </div>

            <div className="flex flex-col items-start gap-4">
              <div className="lg:hidden w-full h-px bg-gray-100 dark:bg-gray-700"></div>
              {/* מתחת ל-lg אין סרגל צד - "הדרישות שלי" כאן */}
              <div className="lg:hidden">
                <NavUserReq label="דף הבית" icon="home" onNavigate={() => handleNavigate('home')} />
              </div>
              <div className="lg:hidden">
                <NavUserReq onNavigate={() => handleNavigate('requisitions')} />
              </div>
              <div className="sm:hidden">
                <NavApprovals variant="row" onNavigate={() => handleNavigate('approvals')} count={pendingApprovalsCount} />
              </div>
              <button
                onClick={() => { setIsMobileMenuOpen(false); onOpenNonCatalog(); }}
                className="sm:hidden shrink-0 flex items-center gap-1.5 px-2 py-2 text-base font-bold text-gray-800 dark:text-gray-100 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer group"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
                <span className="underline-offset-4 group-hover:underline whitespace-nowrap">פריט ללא מק"ט</span>
              </button>
              {/* מתחת ל-lg אין סרגל צד - "ידע ומסמכי רכש" כאן, כתפריט נפתח */}
              <div className="lg:hidden w-full">
                <KnowledgeAndProcDocs onNavigate={handleNavigate} />
              </div>
              <div className="lg:hidden w-full">
                <NavTools variant="menu" onNavigate={handleNavigate} userRoles={userRoles} />
              </div>
            </div>

          </div>
        </div>
      </header>

      <DefaultsModal 
        isOpen={isDefaultsModalOpen} 
        onClose={() => setIsDefaultsModalOpen(false)} 
        globalOrg={globalOrg}
        setGlobalOrg={setGlobalOrg}
        globalDestType={globalDestType}          
        setGlobalDestType={setGlobalDestType}    
        globalSubInv={globalSubInv}           
        setGlobalSubInv={setGlobalSubInv}
        globalProject={globalProject}          
        setGlobalProject={setGlobalProject}    
        globalTask={globalTask}                
        setGlobalTask={setGlobalTask}          
        globalExpType={globalExpType}          
        setGlobalExpType={setGlobalExpType}    
        globalExpOrg={globalExpOrg}            
        setGlobalExpOrg={setGlobalExpOrg}
        showToast={showToast} /* <--- העברת פונקציית ה-Toast אל המודל */
      />
    </>
  );
}