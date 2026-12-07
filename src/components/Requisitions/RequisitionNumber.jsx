import { hadarLabel, erpNumberOf } from '../../utils/requisitionNumbers';

// ==========================================
// מספר הדרישה ברשימות: מספר הד"ר (HDR-12) ומתחתיו מספר הדרישה ב-ERP,
// או "טרם נוצרה ב-ERP" עד שהקונקרנט יוצר אותה
// ==========================================
export default function RequisitionNumber({ req, strong = false }) {
  const erp = erpNumberOf(req);
  return (
    <div className="leading-tight">
      <div className={`font-mono text-gray-900 dark:text-white whitespace-nowrap ${strong ? 'font-black' : 'font-bold'}`} data-testid="hadar-number">
        <span dir="ltr">{hadarLabel(req)}</span>
      </div>
      <div className="text-[11px] mt-0.5 text-gray-500 dark:text-gray-400 whitespace-nowrap" data-testid="erp-number">
        {erp ? <>ERP <span className="font-mono">{erp}</span></> : 'טרם נוצרה ב-ERP'}
      </div>
    </div>
  );
}
