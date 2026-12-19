import { useState } from 'react';
import data from '../data/data.json';
import { toolAllowed } from '../utils/toolAccess';

// ==========================================
// סרגל הצד (מחשב, מרוחב lg ומעלה): עמודה בצד ימין לכל גובה העמוד; הקישורים נצמדים לראש המסך.
// אפשר לכווץ אותו לפס אייקונים; הבחירה נשמרת בדפדפן (appSidebarCollapsed).
// בטלפון ובמסכים צרים הוא לא מוצג, והפריטים שלו נמצאים בתפריט ההמבורגר.
// כדי להעביר לכאן פריט נוסף מהסרגל העליון - מוסיפים אותו ל-buildSections.
// קבוצה עם title מוצגת עם כותרת קבועה והקישורים שלה תמיד פתוחים מתחתיה.
// ==========================================
const STORAGE_KEY = 'appSidebarCollapsed';

const ICONS = {
  home: 'm2.25 12 8.954-8.955a1.126 1.126 0 0 1 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25',
  list: 'M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zM3.75 12h.007v.008H3.75V12zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm-.375 5.25h.007v.008H3.75v-.008zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z',
  book: 'M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25',
  guide: 'M4.26 10.147a60.438 60.438 0 0 0-.491 6.347A48.62 48.62 0 0 1 12 20.904a48.62 48.62 0 0 1 8.232-4.41 60.46 60.46 0 0 0-.491-6.347m-15.482 0a50.636 50.636 0 0 0-2.658-.813A59.906 59.906 0 0 1 12 3.493a59.903 59.903 0 0 1 10.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.717 50.717 0 0 1 12 13.489a50.702 50.702 0 0 1 7.74-3.342',
  faq: 'M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 5.25h.008v.008H12v-.008Z',
  docs: 'M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z',
  tools: 'M11.42 15.17 17.25 21A2.652 2.652 0 0 0 21 17.25l-5.877-5.877M11.42 15.17l2.496-3.03c.317-.384.74-.626 1.208-.766M11.42 15.17l-4.655 5.653a2.548 2.548 0 1 1-3.586-3.586l6.837-5.63m5.108-.233c.55-.164 1.163-.188 1.743-.14a4.5 4.5 0 0 0 4.486-6.336l-3.276 3.277a3.004 3.004 0 0 1-2.25-2.25l3.276-3.276a4.5 4.5 0 0 0-6.336 4.486c.091 1.076-.071 2.264-.904 2.95l-.102.085m-1.745 1.437L5.909 7.5H4.5L2.25 3.75l1.5-1.5L7.5 4.5v1.409l4.26 4.26m-1.745 1.437 1.745-1.437m6.615 8.206L15.75 15.75M4.867 19.125h.008v.008h-.008v-.008Z',
  budget: 'M2.25 18.75a60.07 60.07 0 0 1 15.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 0 1 3 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 0 0-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 0 1-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 0 0 3 15h-.75M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm3 0h.008v.008H18V10.5Zm-12 0h.008v.008H6V10.5Z',
  stack: 'M6.429 9.75 2.25 12l4.179 2.25m0-4.5 5.571 3 5.571-3m-11.142 0L2.25 7.5 12 2.25l9.75 5.25-4.179 2.25m0 0L21.75 12l-4.179 2.25m0 0 4.179 2.25L12 21.75 2.25 16.5l4.179-2.25m11.142 0-5.571 3-5.571-3',
  report: 'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z',
  link: 'M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25',
  // חץ אל הקצה (כיווץ) / מהקצה (הרחבה). הסרגל בצד ימין
  collapse: 'M8.25 4.5l7.5 7.5-7.5 7.5',
  expand: 'M15.75 19.5L8.25 12l7.5-7.5'
};

// אייקון לכל קישור ידע לפי המסך שהוא פותח (הקישורים עצמם מגיעים מ-knowledgeLinks)
const KNOWLEDGE_ICONS = { 'user-guide': 'guide', faq: 'faq', 'proc-docs': 'docs' };

// הכלים מגיעים מ-toolLinks; כלי עם requiredRoles מוצג רק למי שיש לו את התפקיד (כמו בתפריט "כלים").
// כלי חיצוני (external) נפתח בלשונית חדשה.
const toolItems = (userRoles) => (data.toolLinks || [])
  .filter(tool => toolAllowed(tool, userRoles))
  .map(tool => ({
    id: tool.id,
    label: tool.title,
    description: tool.description,
    icon: tool.external ? 'link' : (ICONS[tool.icon] ? tool.icon : 'tools'),
    view: tool.view,
    href: tool.external ? (tool.url || '#') : undefined,
    activeViews: tool.view ? [tool.view] : []
  }));

// view: המסך שהפריט פותח. activeViews: המסכים שבהם הפריט מסומן כפעיל
const buildSections = (userRoles) => [
  {
    id: 'main',
    items: [
      { id: 'home', label: 'דף הבית', icon: 'home', view: 'home', activeViews: ['home'] },
      { id: 'requisitions', label: 'הדרישות שלי', icon: 'list', view: 'requisitions', activeViews: ['requisitions'] }
    ]
  },
  {
    id: 'knowledge',
    title: 'ידע ומסמכי רכש',
    icon: 'book',
    items: (data.knowledgeLinks || []).map(link => ({
      id: link.id, label: link.title, icon: KNOWLEDGE_ICONS[link.url] || 'link', view: link.url, activeViews: [link.url]
    }))
  },
  {
    id: 'tools',
    title: 'כלים',
    icon: 'tools',
    items: toolItems(userRoles)
  }
];

const Icon = ({ d, className = 'w-5 h-5' }) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={className} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);

const loadCollapsed = () => {
  try { return localStorage.getItem(STORAGE_KEY) === '1'; } catch { return false; }
};

const SidebarItem = ({ item, collapsed, active, nested, onNavigate }) => {
  const className = `w-full flex items-center gap-3 rounded-xl transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${collapsed ? 'justify-center px-0 py-2.5' : nested ? 'px-3 py-2' : 'px-3 py-2.5'} ${nested && !collapsed ? 'text-sm font-medium' : 'text-sm font-bold'} ${active
        ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
        : nested
          ? 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 hover:text-blue-600 dark:hover:bg-gray-700/60 dark:hover:text-blue-400'
          : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700/60'}`;
  const inner = (
    <>
      <Icon d={ICONS[item.icon]} className={`${nested && !collapsed ? 'w-4 h-4' : 'w-5 h-5'} shrink-0`} />
      {/* שמות ארוכים (למשל "דוח בקרה ומעקב דרישות רכש") נשברים לשתי שורות במקום להיחתך */}
      <span className={collapsed ? 'sr-only' : 'text-start leading-snug line-clamp-2'}>{item.label}</span>
      {item.href && <span className="sr-only">(נפתח בלשונית חדשה)</span>}
    </>
  );
  const title = collapsed ? item.label : (item.description || undefined);

  return (
    <li>
      {item.href ? (
        <a href={item.href} target="_blank" rel="noopener noreferrer" title={title} className={className}>{inner}</a>
      ) : (
        <button type="button" onClick={() => onNavigate(item.view)} aria-current={active ? 'page' : undefined} title={title} className={className}>{inner}</button>
      )}
    </li>
  );
};

export default function Sidebar({ currentView, onNavigate, userRoles = [] }) {
  const [collapsed, setCollapsed] = useState(loadCollapsed);
  const sections = buildSections(userRoles).filter(section => section.items.length > 0);

  const toggle = () => setCollapsed(prev => {
    const next = !prev;
    try { localStorage.setItem(STORAGE_KEY, next ? '1' : '0'); } catch { /* הבחירה פשוט לא תישמר */ }
    return next;
  });

  // העמודה הלבנה נמתחת לכל גובה העמוד (aside), והתוכן שבה נצמד לראש המסך כשגוללים
  return (
    <aside
      className={`hidden lg:block shrink-0 z-30 bg-white dark:bg-gray-800 border-e border-gray-100 dark:border-gray-700 transition-[width] duration-200 ${collapsed ? 'w-16' : 'w-56'}`}
    >
    <div
      data-testid="sidebar"
      data-collapsed={collapsed ? 'true' : 'false'}
      className="sticky flex flex-col"
      style={{ top: 'var(--hadar-header-h, 73px)', height: 'calc(100vh - var(--hadar-header-h, 73px))' }}
    >
      <nav aria-label="ניווט ראשי" className="flex-1 overflow-y-auto overflow-x-hidden p-2 pt-4">
        {sections.map((section, idx) => {
          const headingId = section.title ? `sidebar-section-${section.id}` : undefined;
          return (
            <div key={section.id} data-section={section.id} className={idx > 0 ? 'mt-3 pt-3 border-t border-gray-100 dark:border-gray-700' : ''}>
              {section.title && (
                <div
                  id={headingId}
                  title={collapsed ? section.title : undefined}
                  className={`flex items-center gap-3 py-1.5 mb-1 text-sm font-bold text-gray-800 dark:text-gray-100 ${collapsed ? 'justify-center px-0 text-gray-400 dark:text-gray-500' : 'px-3'}`}
                >
                  <Icon d={ICONS[section.icon]} className={`${collapsed ? 'w-4 h-4' : 'w-5 h-5'} shrink-0`} />
                  <span className={collapsed ? 'sr-only' : 'truncate'}>{section.title}</span>
                </div>
              )}
              <ul
                aria-labelledby={headingId}
                className={`space-y-1 ${section.title && !collapsed ? 'ms-5 ps-2 border-s-2 border-gray-100 dark:border-gray-700' : ''}`}
              >
                {section.items.map(item => (
                  <SidebarItem
                    key={item.id}
                    item={item}
                    collapsed={collapsed}
                    nested={!!section.title}
                    active={item.activeViews.includes(currentView)}
                    onNavigate={onNavigate}
                  />
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="p-2 border-t border-gray-100 dark:border-gray-700">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'הרחבת סרגל הצד' : 'כיווץ סרגל הצד'}
          title={collapsed ? 'הרחבת סרגל הצד' : 'כיווץ סרגל הצד'}
          className={`w-full flex items-center gap-3 rounded-xl py-2 text-xs font-semibold text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700/60 transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${collapsed ? 'justify-center px-0' : 'px-3'}`}
        >
          <Icon d={collapsed ? ICONS.expand : ICONS.collapse} className="w-4 h-4 shrink-0" />
          {!collapsed && <span>כיווץ</span>}
        </button>
      </div>
    </div>
    </aside>
  );
}
