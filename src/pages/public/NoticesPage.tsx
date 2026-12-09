import React, { useState } from 'react';
import { AlertTriangle, Megaphone } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SafeImage } from '../../components/ui/StateDisplay';

export function NoticesPage() {
  const { lang, t, siteContent, noticesList } = useApp();
  const [filter, setFilter] = useState<'all' | 'urgent' | 'highlight' | 'normal'>('all');

  const items = noticesList.filter(
    (n) => n.published !== false && (filter === 'all' || n.priority === filter)
  );
  const banners = (siteContent.media?.noticeBanners || []).filter((b) => Boolean(b.image));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="bg-white border border-emerald-900/10 rounded-2xl p-8 space-y-5">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#16834A]">{t.nav.notices}</p>
          <h1 className="text-3xl font-bold text-[#263B30]">{t.home.noticesTitle}</h1>
          <p className="text-sm text-[#263B30]/75">{t.home.noticesSubtitle}</p>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 bg-[#F7FAF8] rounded-xl border border-emerald-900/10 w-fit">
          {[
            { id: 'all', bn: 'সবগুলো', en: 'All' },
            { id: 'urgent', bn: 'জরুরি সতর্কবার্তা', en: 'Urgent' },
            { id: 'highlight', bn: 'গুরুত্বপূর্ণ ঘোষণা', en: 'Highlighted' },
            { id: 'normal', bn: 'সাধারণ নোটিশ', en: 'General' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-[#16834A] text-white'
                  : 'text-[#263B30]/75 hover:text-[#16834A]'
              }`}
            >
              {lang === 'bn' ? tab.bn : tab.en}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {items.map((notice) => {
          const cardBg =
            notice.priority === 'urgent'
              ? 'bg-[#FCE8E8] border-red-900/15'
              : notice.priority === 'highlight'
                ? 'bg-[#FFF3CD] border-amber-900/15'
                : 'bg-white border-emerald-900/10';
          const Icon = notice.priority === 'urgent' ? AlertTriangle : Megaphone;

          return (
            <article
              key={notice.noticeId}
              className={`border rounded-2xl p-6 space-y-2.5 ${cardBg}`}
            >
              <div className="flex items-center justify-between gap-4 text-xs text-[#263B30]/75">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Icon className="w-4 h-4" />
                  <span>{notice.category.toUpperCase()}</span>
                </span>
                <span className="font-mono tabular-nums">{notice.publishedDate}</span>
              </div>
              <h2 className="text-lg font-bold text-[#263B30]">
                {lang === 'bn' ? notice.titleBn : notice.titleEn}
              </h2>
              <p className="text-sm text-[#263B30]/80 leading-relaxed">
                {lang === 'bn' ? notice.summaryBn : notice.summaryEn}
              </p>
            </article>
          );
        })}
      </div>

      {banners.length > 0 && (
        <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 sm:p-8 space-y-5">
          <h2 className="text-lg font-bold text-[#263B30]">
            {lang === 'bn' ? 'প্রচারণামূলক ব্যানার ও বিজ্ঞপ্তি চিত্র' : 'Campaign Posters & Official Banners'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {banners.map((banner) => (
              <div
                key={banner.id}
                className="bg-[#F7FAF8] border border-emerald-900/10 rounded-xl overflow-hidden flex items-center justify-center"
              >
                <SafeImage
                  src={banner.image}
                  alt={lang === 'bn' ? banner.altBn : banner.altEn}
                  className="w-full max-h-[360px] object-contain p-2"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

