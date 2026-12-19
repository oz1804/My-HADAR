import React from 'react';

const PATHS = {
  list: 'M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zM3.75 12h.007v.008H3.75V12zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm-.375 5.25h.007v.008H3.75v-.008zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z',
  home: 'm2.25 12 8.954-8.955a1.126 1.126 0 0 1 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25'
};

// פריט ניווט בתפריט ההמבורגר (מתחת ל-lg, כשאין סרגל צד): "הדרישות שלי" / "דף הבית"
export default function NavUserReq({ onNavigate, label = 'הדרישות שלי', icon = 'list' }) {
  return (
    <button 
      onClick={onNavigate}
      className="shrink-0 flex items-center gap-1.5 px-2 py-2 text-base font-bold text-gray-800 dark:text-gray-100 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer group"
    >
      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5">
        <path strokeLinecap="round" strokeLinejoin="round" d={PATHS[icon] || PATHS.list} />
      </svg>
      
      {/* הוספנו whitespace-nowrap כדי למנוע שבירה לשתי שורות */}
      <span className="underline-offset-4 group-hover:underline whitespace-nowrap">
        {label}
      </span>
    </button>
  );
}