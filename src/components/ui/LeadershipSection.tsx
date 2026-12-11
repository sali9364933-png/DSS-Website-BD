import React from 'react';
import { User } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SafeImage } from './StateDisplay';

interface LeadershipSectionProps {
  embedded?: boolean;
}

export function LeadershipSection({ embedded = false }: LeadershipSectionProps) {
  const { lang, siteContent } = useApp();
  const officials = siteContent.media?.leadershipOfficials || [];

  if (officials.length === 0) {
    return null;
  }

  const content = (
    <div className="space-y-8">
      <div className="space-y-2 max-w-3xl">
        <p className="text-xs font-semibold text-[#16834A]">
          {lang === 'bn'
            ? 'মন্ত্রণালয় ও অধিদপ্তরের নেতৃত্ব'
            : 'Ministry & Directorate Leadership'}
        </p>
        <h2 className="text-2xl sm:text-3xl font-bold text-[#263B30]">
          {lang === 'bn'
            ? 'মাননীয় মন্ত্রী, প্রতিমন্ত্রী, সচিব ও মহাপরিচালক'
            : 'Leadership & Key Officials'}
        </h2>
        <p className="text-sm text-[#263B30]/75 leading-relaxed">
          {lang === 'bn'
            ? 'সমাজকল্যাণ মন্ত্রণালয় ও সমাজসেবা অধিদপ্তরের নীতি-নির্ধারণ ও প্রশাসনিক নেতৃত্বে দায়িত্বশীল ব্যক্তিবর্গ।'
            : 'Key ministerial and administrative leadership guiding the Ministry of Social Welfare and Department of Social Services.'}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
        {officials.map((leader) => {
          const name = lang === 'bn' ? leader.nameBn : leader.nameEn;
          const role = lang === 'bn' ? leader.roleBn : leader.roleEn;
          const bio = lang === 'bn' ? leader.bioBn : leader.bioEn;

          return (
            <article
              key={leader.id}
              className="h-full bg-white border border-emerald-900/10 rounded-2xl overflow-hidden flex flex-col hover:border-[#16834A]/40 hover:shadow-sm transition-all duration-200"
            >
              <div className="aspect-[4/4.2] w-full bg-[#EAF5EE]/50 border-b border-emerald-900/10 overflow-hidden flex items-center justify-center">
                {leader.image ? (
                  <SafeImage
                    src={leader.image}
                    alt={name}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="w-full h-full bg-[#EAF5EE] flex flex-col items-center justify-center gap-2 text-[#16834A]/55">
                    <User className="w-12 h-12" />
                  </div>
                )}
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#16834A] leading-snug">
                    {role}
                  </p>
                  <h3 className="text-base font-bold text-[#263B30] leading-snug text-balance">
                    {name}
                  </h3>
                </div>
                {bio && (
                  <p className="text-xs text-[#263B30]/75 leading-relaxed pt-2.5 border-t border-emerald-900/10">
                    {bio}
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );

  if (embedded) {
    return <section>{content}</section>;
  }

  return (
    <section className="py-14 bg-[#F7FAF8] border-t border-emerald-900/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">{content}</div>
    </section>
  );
}
