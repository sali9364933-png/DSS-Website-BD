import React from 'react';
import { PhoneCall } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export function toTelHref(raw: string): string {
  const bnDigits = '০১২৩৪৫৬৭৮৯';
  const normalized = raw
    .split('')
    .map((ch) => {
      const idx = bnDigits.indexOf(ch);
      return idx >= 0 ? String(idx) : ch;
    })
    .join('')
    .replace(/[^0-9+]/g, '');
  return `tel:${normalized || raw}`;
}

export function EmergencyHelplinesSection() {
  const { lang, siteContent } = useApp();
  const content = siteContent[lang];
  const helplines = content.emergencyHelplines || [];

  if (helplines.length === 0) return null;

  return (
    <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 sm:p-8 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-900/10 pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[#991B1B] bg-[#FCE8E8] px-2.5 py-1 rounded-md">
            <PhoneCall className="w-3.5 h-3.5" />
            <span>{content.emergencyTitle}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#263B30] pt-1">
            {content.emergencyTitle}
          </h2>
          <p className="text-xs sm:text-sm text-[#263B30]/75">
            {content.emergencySubtitle}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {helplines.map((item, idx) => (
          <a
            key={`${item.number}-${idx}`}
            href={toTelHref(item.number)}
            className="group bg-[#F7FAF8] hover:bg-[#EAF5EE] border border-emerald-900/10 hover:border-[#16834A]/40 rounded-xl p-5 flex flex-col justify-between gap-3 transition-colors"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#263B30]/60 tabular-nums">
                  {lang === 'bn' ? `${['১', '২', '৩', '৪', '৫', '৬'][idx] || idx + 1}.` : `${idx + 1}.`}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#16834A] text-white font-mono text-base font-bold tabular-nums group-hover:bg-[#126B3C] transition-colors">
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>{item.number}</span>
                </span>
              </div>
              <h3 className="text-base font-bold text-[#263B30] pt-1">
                {item.title}
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-[#263B30]/75 leading-relaxed">
              {item.description}
            </p>
          </a>
        ))}
      </div>
    </div>
  );
}
