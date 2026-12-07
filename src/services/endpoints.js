// ==========================================
// נתיבי ה-API לכל שירות - זמניים, עד מסמך ה-endpoints לצוות ה-NestJS.
// בצד השרת: app.setGlobalPrefix('api'), וכל נתיב כאן הוא Controller + Route מתחת ל-/api.
// כשהנתיבים ייקבעו, משנים רק את הקובץ הזה.
// זהות המשתמש נלקחת בשרת מה-session, ולכן הנתיבים לא מקבלים מזהה משתמש.
// ==========================================
const seg = (v) => encodeURIComponent(String(v));

export const ENDPOINTS = {
  approvalConfig: {
    get: '/approval-config'
  },
  funds: {
    check: '/funds/check',                                  // POST { lines, excludeRequisitionId }
    reservations: '/funds/reservations',                    // POST { requisition }
    reservation: (reqId) => `/funds/reservations/${seg(reqId)}`,          // GET -> הסכום המשוריין
    release: (reqId) => `/funds/reservations/${seg(reqId)}/release`,     // POST { reason, lineIds }
    balances: '/funds/balances',
    ledger: '/funds/ledger'
  },
  itemStatus: {
    search: '/items/search',                                // GET ?q=&limit=
    status: (itemId) => `/items/${seg(itemId)}/status`,
    statuses: '/item-statuses'
  },
  projectCheck: {
    search: '/projects',                                    // GET ?q=&orgId=&limit= (בלי q: הפרויקטים בארגון)
    check: (projectId) => `/projects/${seg(projectId)}/check`
  },
  requisitionReport: {
    // GET -> שורות הדוח (שורה לכל שורת דרישה, במבנה של utils/requisitionReport.js).
    // השרת בודק שהמשתמש חבר ב-UMX|HADAR_REQ_REPORT או ב-UMX|HADAR_ADMIN
    rows: '/reports/requisition-tracking'
  },
  requisitionStaging: {
    // GET -> מעקב התמיכה (utils/stagingMonitor.js): שגיאות, סבב שלא הופעל, לטיפול התמיכה, תקועות.
    // השרת בודק שהמשתמש מנהל מערכת (UMX|HADAR_ADMIN)
    monitor: '/requisitions/staging-monitor'
  },
  umx: {
    myRoles: '/me/roles'
  },
  validation: {
    list: '/validation-rules',                              // GET, POST (חדשה)
    rule: (id) => `/validation-rules/${seg(id)}`,           // PUT, DELETE
    enabled: (id) => `/validation-rules/${seg(id)}/enabled`, // PATCH { enabled }
    reset: (id) => `/validation-rules/${seg(id)}/reset`      // POST
  }
};
