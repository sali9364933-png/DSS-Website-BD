import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileSearch,
  ImageOff,
  XCircle,
} from 'lucide-react';
import { Language } from '../../types/dss';

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackTitle,
  eager = false,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-[#EAF5EE] text-[#16834A] p-6 text-center ${className}`}
      >
        <ImageOff className="w-7 h-7 mb-2 opacity-75" />
        <span className="text-xs font-medium text-[#263B30]/80">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function StatusLabel({
  status,
  lang,
}: {
  status: string;
  lang: Language;
}) {
  const map: Record<
    string,
    { labelBn: string; labelEn: string; tone: string; Icon: React.ComponentType<{ className?: string }> }
  > = {
    submitted: {
      labelBn: 'জমা হয়েছে',
      labelEn: 'Submitted',
      tone: 'text-[#854D0E] bg-[#FFF3CD]',
      Icon: Clock,
    },
    under_review: {
      labelBn: 'যাচাই চলছে',
      labelEn: 'Under Review',
      tone: 'text-[#854D0E] bg-[#FFF3CD]',
      Icon: Clock,
    },
    in_progress: {
      labelBn: 'কার্যক্রম চলছে',
      labelEn: 'In Progress',
      tone: 'text-[#854D0E] bg-[#FFF3CD]',
      Icon: Clock,
    },
    approved: {
      labelBn: 'অনুমোদিত',
      labelEn: 'Approved',
      tone: 'text-[#16834A] bg-[#EAF5EE]',
      Icon: CheckCircle2,
    },
    verified: {
      labelBn: 'যাচাইকৃত',
      labelEn: 'Verified',
      tone: 'text-[#16834A] bg-[#EAF5EE]',
      Icon: CheckCircle2,
    },
    resolved: {
      labelBn: 'নিষ্পত্তিকৃত',
      labelEn: 'Resolved',
      tone: 'text-[#16834A] bg-[#EAF5EE]',
      Icon: CheckCircle2,
    },
    active: {
      labelBn: 'সক্রিয়',
      labelEn: 'Active',
      tone: 'text-[#16834A] bg-[#EAF5EE]',
      Icon: CheckCircle2,
    },
    open: {
      labelBn: 'উন্মুক্ত',
      labelEn: 'Open',
      tone: 'text-[#854D0E] bg-[#FFF3CD]',
      Icon: AlertCircle,
    },
    pending: {
      labelBn: 'অপেক্ষমাণ',
      labelEn: 'Pending',
      tone: 'text-[#854D0E] bg-[#FFF3CD]',
      Icon: Clock,
    },
    rejected: {
      labelBn: 'বাতিল / প্রত্যাখ্যাত',
      labelEn: 'Rejected',
      tone: 'text-[#991B1B] bg-[#FCE8E8]',
      Icon: XCircle,
    },
  };

  const entry = map[status] || {
    labelBn: status,
    labelEn: status,
    tone: 'text-[#263B30] bg-[#EAF5EE]',
    Icon: AlertCircle,
  };
  const Icon = entry.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${entry.tone}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{lang === 'bn' ? entry.labelBn : entry.labelEn}</span>
    </span>
  );
}

export function LoadingSkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="h-12 w-full rounded-lg bg-[#EAF5EE]/70 animate-pulse"
        />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-white border border-emerald-900/10 rounded-xl p-10 text-center">
      <div className="w-11 h-11 mx-auto mb-3 rounded-lg bg-[#EAF5EE] text-[#16834A] flex items-center justify-center">
        <FileSearch className="w-5 h-5" />
      </div>
      <h3 className="text-base font-semibold text-[#263B30] mb-1">{title}</h3>
      <p className="text-sm text-[#263B30]/70 max-w-md mx-auto mb-5">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="px-4 py-2 rounded-lg bg-[#16834A] text-white text-sm font-medium hover:bg-[#126B3C] transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorAlert({
  message,
  onRetry,
  retryLabel = 'Retry',
}: {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <div
      role="alert"
      className="bg-[#FCE8E8] border border-red-900/15 rounded-xl p-4 flex items-start justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#991B1B] shrink-0 mt-0.5" />
        <p className="text-sm text-[#991B1B] leading-relaxed">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1.5 rounded-md bg-white text-[#991B1B] text-xs font-semibold border border-red-900/15 hover:bg-red-50 transition-colors whitespace-nowrap shrink-0"
        >
          {retryLabel}
        </button>
      )}
    </div>
  );
}
