import React, { useEffect, useRef, useState } from 'react';
import {
  Image as ImageIcon,
  Upload,
  Trash2,
  RotateCcw,
  Plus,
  Loader2,
  Save,
  ImageOff,
  User,
} from 'lucide-react';
import {
  GalleryMediaItem,
  Language,
  SiteLeaderItem,
  SiteMediaConfig,
  SiteNewsItem,
  SiteNoticeBannerItem,
} from '../../types/dss';
import { DEFAULT_SITE_CONTENT } from '../../data/defaultSiteContent';
import { SafeImage } from '../ui/StateDisplay';
import { parseApiResult } from '../../lib/http';

type CoreSlotKey =
  | 'brandLogoUrl'
  | 'heroImageUrl'
  | 'elderlyImageUrl'
  | 'digitalImageUrl'
  | 'officerAvatarUrl';

interface MediaManagerSectionProps {
  lang: Language;
  media: SiteMediaConfig;
  saving: boolean;
  onUpdateAndSave: (nextMedia: SiteMediaConfig, successMsg?: string) => Promise<void>;
  getAdminAuthHeaders: () => Promise<Record<string, string>>;
  onError: (msg: string | null) => void;
}

const MAX_CLIENT_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export function MediaManagerSection({
  lang,
  media,
  saving,
  onUpdateAndSave,
  getAdminAuthHeaders,
  onError,
}: MediaManagerSectionProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  // New gallery photo metadata fields
  const [newGalleryTitleBn, setNewGalleryTitleBn] = useState('');
  const [newGalleryTitleEn, setNewGalleryTitleEn] = useState('');
  const [newGalleryTagBn, setNewGalleryTagBn] = useState('সাম্প্রতিক কার্যক্রম');
  const [newGalleryTagEn, setNewGalleryTagEn] = useState('Activity Photo');
  const [newGalleryCaptionBn, setNewGalleryCaptionBn] = useState('');
  const [newGalleryCaptionEn, setNewGalleryCaptionEn] = useState('');
  const [newGalleryDate, setNewGalleryDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [newGalleryFit, setNewGalleryFit] = useState<'cover' | 'contain'>('cover');

  // New notice banner alt label
  const [newBannerAltBn, setNewBannerAltBn] = useState('');
  const [newBannerAltEn, setNewBannerAltEn] = useState('');

  // Local editable drafts for gallery, news, and leadership cards so typing doesn't spam PUT requests
  const [galleryDrafts, setGalleryDrafts] = useState<GalleryMediaItem[]>(
    () => media.galleryItems || []
  );
  const isGalleryDirtyRef = useRef(false);

  const [newsDrafts, setNewsDrafts] = useState<SiteNewsItem[]>(
    () => media.newsEvents || []
  );
  const isNewsDirtyRef = useRef(false);

  const [leaderDrafts, setLeaderDrafts] = useState<SiteLeaderItem[]>(
    () => media.leadershipOfficials || []
  );
  const isLeaderDirtyRef = useRef(false);

  useEffect(() => {
    if (!isGalleryDirtyRef.current) {
      setGalleryDrafts(media.galleryItems || []);
    }
  }, [media.galleryItems]);

  useEffect(() => {
    if (!isNewsDirtyRef.current) {
      setNewsDrafts(media.newsEvents || []);
    }
  }, [media.newsEvents]);

  useEffect(() => {
    if (!isLeaderDirtyRef.current) {
      setLeaderDrafts(media.leadershipOfficials || []);
    }
  }, [media.leadershipOfficials]);

  const buildMergedMedia = (overrides?: Partial<SiteMediaConfig>): SiteMediaConfig => ({
    ...media,
    galleryItems: galleryDrafts,
    newsEvents: newsDrafts,
    leadershipOfficials: leaderDrafts,
    ...overrides,
  });

  const uploadImageFile = async (file: File): Promise<string> => {
    if (!ALLOWED_MIME.includes(file.type.toLowerCase())) {
      throw new Error(
        lang === 'bn'
          ? 'শুধুমাত্র PNG, JPG, WEBP অথবা GIF ফরম্যাটের ছবি আপলোড করা যাবে।'
          : 'Only PNG, JPG, WEBP, or GIF image files are allowed.'
      );
    }
    if (file.size > MAX_CLIENT_BYTES) {
      throw new Error(
        lang === 'bn'
          ? 'ছবির আকার ৫ মেগাবাইটের (5 MB) বেশি হতে পারবে না।'
          : 'Image size must not exceed 5 MB.'
      );
    }

    const dataUrl = await readFileAsDataUrl(file);
    const headers = await getAdminAuthHeaders();
    const resp = await fetch('/api/cms/media/upload', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify({
        fileName: file.name,
        dataUrl,
      }),
    });

    const { data, errorMessage } = await parseApiResult<{
      url?: string;
      error?: string;
    }>(resp, 'Image upload failed');
    if (!resp.ok || !data?.url) {
      throw new Error(errorMessage);
    }
    return data.url;
  };

  const deleteUploadedFileIfOwned = async (url?: string) => {
    if (!url || !url.startsWith('/uploads/')) return;
    const filename = url.slice('/uploads/'.length);
    if (!filename) return;
    try {
      const headers = await getAdminAuthHeaders();
      await fetch(`/api/cms/media/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers,
      });
    } catch {
      // Best-effort cleanup of unreferenced uploaded file
    }
  };

  const coreSlots: {
    key: CoreSlotKey;
    labelBn: string;
    labelEn: string;
    descBn: string;
    descEn: string;
  }[] = [
    {
      key: 'brandLogoUrl',
      labelBn: 'পোর্টাল লোগো (হেডার, ফুটার ও লগইন)',
      labelEn: 'Portal Brand Logo (Header, Footer & Login)',
      descBn: 'ওয়েবসাইটের উপরের বার, ফুটার ও ড্যাশবোর্ড সাইডবারে প্রদর্শিত লোগো।',
      descEn: 'Logo displayed in header, footer, login screen, and dashboard sidebar.',
    },
    {
      key: 'heroImageUrl',
      labelBn: 'হোমপেজ প্রধান হিরো ছবি',
      labelEn: 'Homepage Hero Banner Image',
      descBn: 'হোমপেজের একদম উপরের প্রধান ব্যানার সেকশনের ছবি।',
      descEn: 'Primary hero photo displayed at the top of the homepage.',
    },
    {
      key: 'elderlyImageUrl',
      labelBn: 'সামাজিক ভাতা কর্মসূচি ছবি',
      labelEn: 'Allowance Programs Card Photo',
      descBn: 'বয়স্ক, বিধবা ও প্রতিবন্ধী ভাতা কার্ডের পাশের ছবি।',
      descEn: 'Image beside the Elderly, Widow & Disability allowance card.',
    },
    {
      key: 'digitalImageUrl',
      labelBn: 'দক্ষতা ও প্রশিক্ষণ কেন্দ্র ছবি',
      labelEn: 'Skills & Training Card Photo',
      descBn: 'ডিজিটাল দক্ষতা ও আত্মকর্মসংস্থান কেন্দ্র কার্ডের ছবি।',
      descEn: 'Image beside the Digital Skills & Livelihood training card.',
    },
    {
      key: 'officerAvatarUrl',
      labelBn: 'ড্যাশবোর্ড প্রোফাইল অবতার ছবি',
      labelEn: 'Dashboard Profile Avatar Image',
      descBn: 'অ্যাডমিন বা কর্মকর্তা ড্যাশবোর্ডের উপরের প্রোফাইল ছবি।',
      descEn: 'Default profile avatar shown in dashboard top bars.',
    },
  ];

  const handleCoreSlotUpload = async (key: CoreSlotKey, file: File | null) => {
    if (!file) return;
    onError(null);
    setBusyKey(`slot-${key}`);
    try {
      const previousUrl = media[key];
      const uploadedUrl = await uploadImageFile(file);
      const nextMedia = buildMergedMedia({
        [key]: uploadedUrl,
      });
      await onUpdateAndSave(
        nextMedia,
        lang === 'bn' ? 'নতুন ছবি আপলোড ও সেভ হয়েছে।' : 'New image uploaded and saved.'
      );
      await deleteUploadedFileIfOwned(previousUrl);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCoreSlotDelete = async (key: CoreSlotKey) => {
    onError(null);
    setBusyKey(`slot-del-${key}`);
    try {
      const previousUrl = media[key];
      const nextMedia = buildMergedMedia({
        [key]: '',
      });
      await onUpdateAndSave(
        nextMedia,
        lang === 'bn' ? 'ছবিটি ওয়েবসাইট থেকে মুছে ফেলা হয়েছে।' : 'Image deleted from website.'
      );
      await deleteUploadedFileIfOwned(previousUrl);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUploadNewGalleryPhoto = async (file: File | null) => {
    if (!file) return;
    onError(null);
    setBusyKey('new-gallery');
    try {
      const uploadedUrl = await uploadImageFile(file);
      const fallbackTitle = file.name.replace(/\.[^/.]+$/, '');
      const newItem: GalleryMediaItem = {
        id: `gal-${Date.now()}`,
        image: uploadedUrl,
        fit: newGalleryFit,
        date: newGalleryDate || new Date().toISOString().slice(0, 10),
        tagBn: newGalleryTagBn.trim() || 'সাম্প্রতিক কার্যক্রম',
        tagEn: newGalleryTagEn.trim() || 'Activity Photo',
        titleBn: newGalleryTitleBn.trim() || fallbackTitle,
        titleEn: newGalleryTitleEn.trim() || newGalleryTitleBn.trim() || fallbackTitle,
        captionBn:
          newGalleryCaptionBn.trim() ||
          (newGalleryTitleBn.trim()
            ? `${newGalleryTitleBn.trim()} — সমাজসেবা অধিদপ্তর`
            : 'সমাজসেবা অধিদপ্তরের কার্যক্রম আলোকচিত্র'),
        captionEn:
          newGalleryCaptionEn.trim() ||
          'Department of Social Services official activity photo',
      };
      const nextGallery = [newItem, ...galleryDrafts];
      setGalleryDrafts(nextGallery);
      isGalleryDirtyRef.current = false;
      await onUpdateAndSave(
        buildMergedMedia({ galleryItems: nextGallery }),
        lang === 'bn'
          ? 'নতুন ছবি আপলোড করে গ্যালারিতে যুক্ত করা হয়েছে।'
          : 'New photo uploaded and added to gallery.'
      );
      setNewGalleryTitleBn('');
      setNewGalleryTitleEn('');
      setNewGalleryCaptionBn('');
      setNewGalleryCaptionEn('');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleReplaceGalleryPhoto = async (itemId: string, file: File | null) => {
    if (!file) return;
    onError(null);
    setBusyKey(`gal-up-${itemId}`);
    try {
      const existingItem = galleryDrafts.find((g) => g.id === itemId);
      const uploadedUrl = await uploadImageFile(file);
      const nextGallery = galleryDrafts.map((g) =>
        g.id === itemId ? { ...g, image: uploadedUrl } : g
      );
      setGalleryDrafts(nextGallery);
      isGalleryDirtyRef.current = false;
      await onUpdateAndSave(
        buildMergedMedia({ galleryItems: nextGallery }),
        lang === 'bn' ? 'গ্যালারির ছবি পরিবর্তন করা হয়েছে।' : 'Gallery image updated.'
      );
      await deleteUploadedFileIfOwned(existingItem?.image);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteGalleryItem = async (itemId: string) => {
    onError(null);
    setBusyKey(`gal-del-${itemId}`);
    try {
      const existingItem = galleryDrafts.find((g) => g.id === itemId);
      const nextGallery = galleryDrafts.filter((g) => g.id !== itemId);
      setGalleryDrafts(nextGallery);
      isGalleryDirtyRef.current = false;
      await onUpdateAndSave(
        buildMergedMedia({ galleryItems: nextGallery }),
        lang === 'bn' ? 'গ্যালারি থেকে ছবি ডিলিট করা হয়েছে।' : 'Gallery image deleted.'
      );
      await deleteUploadedFileIfOwned(existingItem?.image);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveGalleryEdits = async () => {
    onError(null);
    setBusyKey('gallery-save-text');
    try {
      isGalleryDirtyRef.current = false;
      await onUpdateAndSave(
        buildMergedMedia({ galleryItems: galleryDrafts }),
        lang === 'bn' ? 'গ্যালারি তথ্য সংরক্ষিত হয়েছে।' : 'Gallery metadata saved.'
      );
    } catch (err) {
      isGalleryDirtyRef.current = true;
      onError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUploadNewBanner = async (file: File | null) => {
    if (!file) return;
    onError(null);
    setBusyKey('new-banner');
    try {
      const uploadedUrl = await uploadImageFile(file);
      const newBanner: SiteNoticeBannerItem = {
        id: `banner-${Date.now()}`,
        image: uploadedUrl,
        altBn: newBannerAltBn.trim() || 'নোটিশ ও প্রচারণা ব্যানার',
        altEn: newBannerAltEn.trim() || 'Notice & Campaign Banner',
      };
      await onUpdateAndSave(
        buildMergedMedia({
          noticeBanners: [newBanner, ...(media.noticeBanners || [])],
        }),
        lang === 'bn' ? 'নতুন নোটিশ ব্যানার যুক্ত হয়েছে।' : 'New notice banner uploaded.'
      );
      setNewBannerAltBn('');
      setNewBannerAltEn('');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleReplaceBannerPhoto = async (bannerId: string, file: File | null) => {
    if (!file) return;
    onError(null);
    setBusyKey(`ban-up-${bannerId}`);
    try {
      const existing = (media.noticeBanners || []).find((b) => b.id === bannerId);
      const uploadedUrl = await uploadImageFile(file);
      const nextBanners = (media.noticeBanners || []).map((b) =>
        b.id === bannerId ? { ...b, image: uploadedUrl } : b
      );
      await onUpdateAndSave(
        buildMergedMedia({ noticeBanners: nextBanners }),
        lang === 'bn' ? 'নোটিশ ব্যানার পরিবর্তন করা হয়েছে।' : 'Notice banner updated.'
      );
      await deleteUploadedFileIfOwned(existing?.image);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteBanner = async (bannerId: string) => {
    onError(null);
    setBusyKey(`ban-del-${bannerId}`);
    try {
      const existing = (media.noticeBanners || []).find((b) => b.id === bannerId);
      const nextBanners = (media.noticeBanners || []).filter((b) => b.id !== bannerId);
      await onUpdateAndSave(
        buildMergedMedia({ noticeBanners: nextBanners }),
        lang === 'bn' ? 'নোটিশ ব্যানার ডিলিট করা হয়েছে।' : 'Notice banner deleted.'
      );
      await deleteUploadedFileIfOwned(existing?.image);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUploadNewsPhoto = async (newsId: string, file: File | null) => {
    if (!file) return;
    onError(null);
    setBusyKey(`news-up-${newsId}`);
    try {
      const existing = newsDrafts.find((n) => n.id === newsId);
      const uploadedUrl = await uploadImageFile(file);
      const nextNews = newsDrafts.map((n) =>
        n.id === newsId ? { ...n, image: uploadedUrl } : n
      );
      setNewsDrafts(nextNews);
      isNewsDirtyRef.current = false;
      await onUpdateAndSave(
        buildMergedMedia({ newsEvents: nextNews }),
        lang === 'bn' ? 'সংবাদের ছবি আপলোড হয়েছে।' : 'News image uploaded.'
      );
      await deleteUploadedFileIfOwned(existing?.image);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleClearNewsPhoto = async (newsId: string) => {
    onError(null);
    setBusyKey(`news-del-${newsId}`);
    try {
      const existing = newsDrafts.find((n) => n.id === newsId);
      const nextNews = newsDrafts.map((n) =>
        n.id === newsId ? { ...n, image: '' } : n
      );
      setNewsDrafts(nextNews);
      isNewsDirtyRef.current = false;
      await onUpdateAndSave(
        buildMergedMedia({ newsEvents: nextNews }),
        lang === 'bn' ? 'সংবাদের ছবি মুছে ফেলা হয়েছে।' : 'News image removed.'
      );
      await deleteUploadedFileIfOwned(existing?.image);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveNewsEdits = async () => {
    onError(null);
    setBusyKey('news-save-text');
    try {
      isNewsDirtyRef.current = false;
      await onUpdateAndSave(
        buildMergedMedia({ newsEvents: newsDrafts }),
        lang === 'bn'
          ? 'সংবাদ ও কার্যক্রমের তথ্য সংরক্ষিত হয়েছে।'
          : 'News & events updates saved.'
      );
    } catch (err) {
      isNewsDirtyRef.current = true;
      onError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUploadLeaderPhoto = async (leaderId: string, file: File | null) => {
    if (!file) return;
    onError(null);
    setBusyKey(`leader-up-${leaderId}`);
    try {
      const source = leaderDrafts;
      const existing = source.find((l) => l.id === leaderId);
      const uploadedUrl = await uploadImageFile(file);
      const nextLeaders = source.map((l) =>
        l.id === leaderId ? { ...l, image: uploadedUrl } : l
      );
      setLeaderDrafts(nextLeaders);
      isLeaderDirtyRef.current = false;
      await onUpdateAndSave(
        buildMergedMedia({ leadershipOfficials: nextLeaders }),
        lang === 'bn' ? 'কর্মকর্তার ছবি আপলোড ও সেভ হয়েছে।' : 'Official photo uploaded and saved.'
      );
      await deleteUploadedFileIfOwned(existing?.image);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleClearLeaderPhoto = async (leaderId: string) => {
    onError(null);
    setBusyKey(`leader-del-${leaderId}`);
    try {
      const source = leaderDrafts;
      const existing = source.find((l) => l.id === leaderId);
      const nextLeaders = source.map((l) =>
        l.id === leaderId ? { ...l, image: '' } : l
      );
      setLeaderDrafts(nextLeaders);
      isLeaderDirtyRef.current = false;
      await onUpdateAndSave(
        buildMergedMedia({ leadershipOfficials: nextLeaders }),
        lang === 'bn' ? 'কর্মকর্তার ছবি মুছে ফেলা হয়েছে।' : 'Official photo deleted.'
      );
      await deleteUploadedFileIfOwned(existing?.image);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteLeaderCard = async (leaderId: string) => {
    onError(null);
    setBusyKey(`leader-card-del-${leaderId}`);
    try {
      const source = leaderDrafts;
      const existing = source.find((l) => l.id === leaderId);
      const nextLeaders = source.filter((l) => l.id !== leaderId);
      setLeaderDrafts(nextLeaders);
      isLeaderDirtyRef.current = false;
      await onUpdateAndSave(
        buildMergedMedia({ leadershipOfficials: nextLeaders }),
        lang === 'bn' ? 'কর্মকর্তার কার্ডটি মুছে ফেলা হয়েছে।' : 'Official card removed.'
      );
      await deleteUploadedFileIfOwned(existing?.image);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveLeaderEdits = async () => {
    onError(null);
    setBusyKey('leader-save-text');
    try {
      isLeaderDirtyRef.current = false;
      await onUpdateAndSave(
        buildMergedMedia({ leadershipOfficials: leaderDrafts }),
        lang === 'bn'
          ? 'নেতৃত্ব ও কর্মকর্তাবৃন্দের তথ্য সংরক্ষিত হয়েছে।'
          : 'Leadership details saved.'
      );
    } catch (err) {
      isLeaderDirtyRef.current = true;
      onError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteAllImages = async () => {
    onError(null);
    setBusyKey('clear-all');
    try {
      const urlsToClean = [
        media.brandLogoUrl,
        media.heroImageUrl,
        media.elderlyImageUrl,
        media.digitalImageUrl,
        media.officerAvatarUrl,
        ...galleryDrafts.map((g) => g.image),
        ...(media.noticeBanners || []).map((b) => b.image),
        ...newsDrafts.map((n) => n.image),
        ...leaderDrafts.map((l) => l.image),
      ];
      const nextMedia: SiteMediaConfig = {
        brandLogoUrl: '',
        heroImageUrl: '',
        elderlyImageUrl: '',
        digitalImageUrl: '',
        officerAvatarUrl: '',
        newsEvents: newsDrafts.map((n) => ({ ...n, image: '' })),
        galleryItems: [],
        noticeBanners: [],
        leadershipOfficials: leaderDrafts.map((l) => ({ ...l, image: '' })),
      };
      setGalleryDrafts([]);
      setNewsDrafts(nextMedia.newsEvents);
      setLeaderDrafts(nextMedia.leadershipOfficials);
      isGalleryDirtyRef.current = false;
      isNewsDirtyRef.current = false;
      isLeaderDirtyRef.current = false;
      await onUpdateAndSave(
        nextMedia,
        lang === 'bn'
          ? 'ওয়েবসাইটের সকল ছবি ডিলিট করা হয়েছে।'
          : 'All website images have been deleted.'
      );
      await Promise.all(urlsToClean.map((u) => deleteUploadedFileIfOwned(u)));
      setConfirmClearAll(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to clear images');
    } finally {
      setBusyKey(null);
    }
  };

  const handleResetDefaults = async () => {
    onError(null);
    setBusyKey('reset-defaults');
    try {
      const defaults: SiteMediaConfig = {
        ...DEFAULT_SITE_CONTENT.media,
        newsEvents: DEFAULT_SITE_CONTENT.media.newsEvents.map((n) => ({ ...n })),
        galleryItems: DEFAULT_SITE_CONTENT.media.galleryItems.map((g) => ({ ...g })),
        noticeBanners: DEFAULT_SITE_CONTENT.media.noticeBanners.map((b) => ({ ...b })),
        leadershipOfficials: DEFAULT_SITE_CONTENT.media.leadershipOfficials.map((l) => ({ ...l })),
      };
      setGalleryDrafts(defaults.galleryItems);
      setNewsDrafts(defaults.newsEvents);
      setLeaderDrafts(defaults.leadershipOfficials);
      isGalleryDirtyRef.current = false;
      isNewsDirtyRef.current = false;
      isLeaderDirtyRef.current = false;
      await onUpdateAndSave(
        defaults,
        lang === 'bn'
          ? 'ডিফল্ট ছবিগুলো পুনরায় ফিরিয়ে আনা হয়েছে।'
          : 'Default website images restored.'
      );
      setConfirmClearAll(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setBusyKey(null);
    }
  };

  const isBusy = Boolean(busyKey) || saving;

  return (
    <div className="space-y-6">
      {/* Header Control Bar */}
      <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#263B30] flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-[#16834A]" />
            <span>
              {lang === 'bn'
                ? 'ছবি ও মিডিয়া ম্যানেজার (আপলোড এবং ডিলিট)'
                : 'Website Images & Media Manager (Upload & Delete)'}
            </span>
          </h1>
          <p className="text-xs text-[#263B30]/70 mt-1">
            {lang === 'bn'
              ? 'ওয়েবসাইটের যেকোনো ছবি (লোগো, ব্যানার, গ্যালারি, সংবাদ ও নোটিশ ব্যানার) এখান থেকে সরাসরি ডিলিট বা নতুন ছবি আপলোড করুন।'
              : 'Delete any existing image on the website or upload new photos (PNG, JPG, WEBP, GIF up to 5 MB).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!confirmClearAll ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setConfirmClearAll(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-900/20 bg-[#FCE8E8] text-xs font-semibold text-[#991B1B] hover:bg-red-100 disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'সব ছবি ডিলিট' : 'Delete All Images'}</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 bg-[#FCE8E8] border border-red-900/25 px-2.5 py-1.5 rounded-lg">
              <span className="text-xs font-semibold text-[#991B1B]">
                {lang === 'bn' ? 'নিশ্চিত?' : 'Confirm?'}
              </span>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleDeleteAllImages}
                className="px-2.5 py-1 rounded bg-[#991B1B] text-white text-xs font-semibold"
              >
                {lang === 'bn' ? 'হ্যাঁ, সব মুছুন' : 'Yes, Delete All'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="px-2 py-1 rounded bg-white text-xs text-[#263B30]"
              >
                {lang === 'bn' ? 'না' : 'Cancel'}
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={isBusy}
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-900/15 text-xs font-semibold text-[#263B30] hover:bg-[#EAF5EE] disabled:opacity-60"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'ডিফল্ট ছবি ফিরান' : 'Restore Default Images'}</span>
          </button>
        </div>
      </div>

      {/* 1. Core Site Image Slots */}
      <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-5">
        <div>
          <h2 className="text-base font-bold text-[#263B30]">
            {lang === 'bn'
              ? '১. পোর্টালের মূল ছবি ও লোগো'
              : '1. Core Website Logos, Hero & Section Photos'}
          </h2>
          <p className="text-xs text-[#263B30]/70 mt-0.5">
            {lang === 'bn'
              ? 'কোনো স্লটের ছবি ডিলিট করলে সেই জায়গায় কোনো ছবি দেখাবে না; নতুন ছবি আপলোড করলে তাৎক্ষণিক লাইভ হবে।'
              : 'Deleting a slot hides its photo cleanly on the live portal; uploading a new image publishes immediately.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {coreSlots.map((slot) => {
            const currentUrl = media[slot.key];
            const slotUploading = busyKey === `slot-${slot.key}`;
            const slotDeleting = busyKey === `slot-del-${slot.key}`;

            return (
              <div
                key={slot.key}
                className="bg-[#F7FAF8] border border-emerald-900/10 rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="aspect-[16/10] w-full rounded-lg overflow-hidden border border-emerald-900/10 bg-white flex items-center justify-center">
                    {currentUrl ? (
                      <SafeImage
                        src={currentUrl}
                        alt={lang === 'bn' ? slot.labelBn : slot.labelEn}
                        className={`w-full h-full ${
                          slot.key === 'brandLogoUrl'
                            ? 'object-contain p-3'
                            : 'object-cover'
                        }`}
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-[#263B30]/45">
                        <ImageOff className="w-6 h-6" />
                        <span className="text-xs font-medium">
                          {lang === 'bn' ? 'ছবি মুছে ফেলা হয়েছে' : 'No Image Set'}
                        </span>
                      </div>
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#263B30]">
                      {lang === 'bn' ? slot.labelBn : slot.labelEn}
                    </h3>
                    <p className="text-xs text-[#263B30]/70 mt-0.5">
                      {lang === 'bn' ? slot.descBn : slot.descEn}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-emerald-900/10">
                  <label
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] cursor-pointer ${
                      isBusy ? 'opacity-60 pointer-events-none' : ''
                    }`}
                  >
                    {slotUploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {slotUploading
                        ? lang === 'bn'
                          ? 'আপলোড হচ্ছে...'
                          : 'Uploading...'
                        : lang === 'bn'
                          ? 'নতুন ছবি আপলোড'
                          : 'Upload New'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      disabled={isBusy}
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        e.target.value = '';
                        handleCoreSlotUpload(slot.key, file);
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    disabled={!currentUrl || isBusy}
                    onClick={() => handleCoreSlotDelete(slot.key)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-red-900/20 bg-white text-xs font-semibold text-[#991B1B] hover:bg-[#FCE8E8] disabled:opacity-40"
                  >
                    {slotDeleting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>{lang === 'bn' ? 'ডিলিট' : 'Delete'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Gallery Photos (Upload New + Edit/Delete Existing) */}
      <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#263B30]">
              {lang === 'bn'
                ? `২. প্রচারণা ও কার্যক্রম গ্যালারি (${galleryDrafts.length}টি ছবি)`
                : `2. Campaign & Activities Gallery (${galleryDrafts.length} Photos)`}
            </h2>
            <p className="text-xs text-[#263B30]/70 mt-0.5">
              {lang === 'bn'
                ? 'হোমপেজের গ্যালারিতে থাকা যেকোনো ছবি ডিলিট, পরিবর্তন অথবা নতুন ছবি যুক্ত করুন।'
                : 'Delete, replace, or upload new photos to the homepage activities gallery.'}
            </p>
          </div>
          {galleryDrafts.length > 0 && (
            <button
              type="button"
              disabled={isBusy}
              onClick={handleSaveGalleryEdits}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EAF5EE] text-[#16834A] text-xs font-semibold hover:bg-emerald-100 disabled:opacity-60"
            >
              {busyKey === 'gallery-save-text' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{lang === 'bn' ? 'লেখা পরিবর্তন সেভ' : 'Save Text Edits'}</span>
            </button>
          )}
        </div>

        {/* Upload New Gallery Item Box */}
        <div className="bg-[#EAF5EE]/50 border border-emerald-900/15 rounded-xl p-4 space-y-4">
          <div className="text-xs font-bold text-[#16834A] flex items-center gap-1.5">
            <Plus className="w-4 h-4" />
            <span>
              {lang === 'bn'
                ? 'গ্যালারিতে নতুন ছবি আপলোড করুন'
                : 'Upload & Add New Photo to Gallery'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              value={newGalleryTitleBn}
              onChange={(e) => setNewGalleryTitleBn(e.target.value)}
              placeholder={lang === 'bn' ? 'ছবির শিরোনাম (বাংলা)' : 'Photo Title (Bengali)'}
              className="px-3 py-2 rounded-lg border border-emerald-900/20 text-xs bg-white"
            />
            <input
              type="text"
              value={newGalleryTitleEn}
              onChange={(e) => setNewGalleryTitleEn(e.target.value)}
              placeholder={lang === 'bn' ? 'শিরোনাম (ইংরেজি - ঐচ্ছিক)' : 'Photo Title (English)'}
              className="px-3 py-2 rounded-lg border border-emerald-900/20 text-xs bg-white"
            />
            <input
              type="text"
              value={newGalleryTagBn}
              onChange={(e) => setNewGalleryTagBn(e.target.value)}
              placeholder={lang === 'bn' ? 'ক্যাটাগরি/ট্যাগ (বাংলা)' : 'Tag (Bengali)'}
              className="px-3 py-2 rounded-lg border border-emerald-900/20 text-xs bg-white"
            />
            <div className="flex gap-2">
              <input
                type="date"
                value={newGalleryDate}
                onChange={(e) => setNewGalleryDate(e.target.value)}
                className="flex-1 px-2.5 py-2 rounded-lg border border-emerald-900/20 text-xs bg-white font-mono"
              />
              <select
                value={newGalleryFit}
                onChange={(e) => setNewGalleryFit(e.target.value as 'cover' | 'contain')}
                className="px-2.5 py-2 rounded-lg border border-emerald-900/20 text-xs bg-white"
              >
                <option value="cover">{lang === 'bn' ? 'পূর্ণ ফ্রেম' : 'Cover'}</option>
                <option value="contain">{lang === 'bn' ? 'সম্পূর্ণ পোস্টার' : 'Poster Fit'}</option>
              </select>
            </div>
            <input
              type="text"
              value={newGalleryCaptionBn}
              onChange={(e) => setNewGalleryCaptionBn(e.target.value)}
              placeholder={lang === 'bn' ? 'সংক্ষিপ্ত ক্যাপশন (বাংলা)' : 'Caption (Bengali)'}
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-emerald-900/20 text-xs bg-white"
            />
            <input
              type="text"
              value={newGalleryCaptionEn}
              onChange={(e) => setNewGalleryCaptionEn(e.target.value)}
              placeholder={lang === 'bn' ? 'ক্যাপশন (ইংরেজি - ঐচ্ছিক)' : 'Caption (English)'}
              className="px-3 py-2 rounded-lg border border-emerald-900/20 text-xs bg-white"
            />
            <label
              className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] cursor-pointer ${
                isBusy ? 'opacity-60 pointer-events-none' : ''
              }`}
            >
              {busyKey === 'new-gallery' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span>
                {busyKey === 'new-gallery'
                  ? lang === 'bn'
                    ? 'আপলোড হচ্ছে...'
                    : 'Uploading...'
                  : lang === 'bn'
                    ? 'ছবি বাছাই ও আপলোড'
                    : 'Choose Photo & Upload'}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                disabled={isBusy}
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  e.target.value = '';
                  handleUploadNewGalleryPhoto(file);
                }}
              />
            </label>
          </div>
        </div>

        {galleryDrafts.length === 0 ? (
          <div className="bg-[#F7FAF8] border border-emerald-900/10 rounded-xl p-8 text-center text-xs text-[#263B30]/65">
            {lang === 'bn'
              ? 'গ্যালারিতে কোনো ছবি নেই। উপরের ফরম থেকে নতুন ছবি আপলোড করুন।'
              : 'No gallery photos currently active. Upload a new photo above.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {galleryDrafts.map((item) => {
              const replacing = busyKey === `gal-up-${item.id}`;
              const deleting = busyKey === `gal-del-${item.id}`;
              const updateGalleryField = <K extends keyof GalleryMediaItem>(
                field: K,
                value: GalleryMediaItem[K]
              ) => {
                isGalleryDirtyRef.current = true;
                setGalleryDrafts((prev) =>
                  prev.map((g) => (g.id === item.id ? { ...g, [field]: value } : g))
                );
              };

              return (
                <div
                  key={item.id}
                  className="bg-[#F7FAF8] border border-emerald-900/10 rounded-xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-[4/3] w-full bg-white border-b border-emerald-900/10 overflow-hidden">
                      <SafeImage
                        src={item.image}
                        alt={lang === 'bn' ? item.titleBn : item.titleEn}
                        className={`w-full h-full ${
                          item.fit === 'contain' ? 'object-contain p-1.5' : 'object-cover'
                        }`}
                      />
                    </div>
                    <div className="p-3 space-y-2">
                      <input
                        type="text"
                        value={lang === 'bn' ? item.titleBn : item.titleEn}
                        onChange={(e) =>
                          updateGalleryField(
                            lang === 'bn' ? 'titleBn' : 'titleEn',
                            e.target.value
                          )
                        }
                        placeholder={lang === 'bn' ? 'ছবির শিরোনাম' : 'Photo Title'}
                        className="w-full px-2.5 py-1 rounded border border-emerald-900/15 bg-white text-xs font-semibold text-[#263B30]"
                      />
                      <input
                        type="text"
                        value={lang === 'bn' ? item.tagBn : item.tagEn}
                        onChange={(e) =>
                          updateGalleryField(
                            lang === 'bn' ? 'tagBn' : 'tagEn',
                            e.target.value
                          )
                        }
                        placeholder={lang === 'bn' ? 'ট্যাগ' : 'Tag'}
                        className="w-full px-2.5 py-1 rounded border border-emerald-900/15 bg-white text-[11px] text-[#263B30]/80"
                      />
                      <div className="flex items-center gap-1.5 text-[11px] text-[#263B30]/75">
                        <input
                          type="date"
                          value={item.date}
                          onChange={(e) => updateGalleryField('date', e.target.value)}
                          className="flex-1 min-w-0 px-2 py-1 rounded border border-emerald-900/15 bg-white font-mono text-[11px]"
                        />
                        <select
                          value={item.fit}
                          onChange={(e) =>
                            updateGalleryField('fit', e.target.value as 'cover' | 'contain')
                          }
                          className="px-1.5 py-1 rounded border border-emerald-900/15 bg-white text-[11px]"
                        >
                          <option value="cover">{lang === 'bn' ? 'পূর্ণ ফ্রেম' : 'Cover'}</option>
                          <option value="contain">{lang === 'bn' ? 'পোস্টার' : 'Poster'}</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="p-3 pt-0 flex items-center gap-2">
                    <label
                      className={`flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-900/20 text-xs font-semibold text-[#16834A] hover:bg-[#EAF5EE] cursor-pointer ${
                        isBusy ? 'opacity-60 pointer-events-none' : ''
                      }`}
                    >
                      {replacing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{lang === 'bn' ? 'বদলান' : 'Replace'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        disabled={isBusy}
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          e.target.value = '';
                          handleReplaceGalleryPhoto(item.id, file);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDeleteGalleryItem(item.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-900/20 bg-white text-xs font-semibold text-[#991B1B] hover:bg-[#FCE8E8] disabled:opacity-50"
                    >
                      {deleting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      <span>{lang === 'bn' ? 'ডিলিট' : 'Delete'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Notice Page Campaign Banners */}
      <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#263B30]">
              {lang === 'bn'
                ? `৩. নোটিশ পাতার ব্যানারসমূহ (${(media.noticeBanners || []).length}টি)`
                : `3. Notices Page Banners (${(media.noticeBanners || []).length})`}
            </h2>
            <p className="text-xs text-[#263B30]/70 mt-0.5">
              {lang === 'bn'
                ? 'নোটিশ পেজের নিচে প্রদর্শিত সচেতনতামূলক পোস্টার ও শোকবার্তা ব্যানার পরিচালনা করুন।'
                : 'Manage campaign posters and official notice banners shown on the Notices page.'}
            </p>
          </div>
        </div>

        <div className="bg-[#EAF5EE]/50 border border-emerald-900/15 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
          <input
            type="text"
            value={newBannerAltBn}
            onChange={(e) => setNewBannerAltBn(e.target.value)}
            placeholder={lang === 'bn' ? 'ব্যানার বিবরণ (বাংলা)' : 'Banner Title (Bengali)'}
            className="px-3 py-2 rounded-lg border border-emerald-900/20 text-xs bg-white"
          />
          <input
            type="text"
            value={newBannerAltEn}
            onChange={(e) => setNewBannerAltEn(e.target.value)}
            placeholder={lang === 'bn' ? 'বিবরণ (ইংরেজি - ঐচ্ছিক)' : 'Banner Title (English)'}
            className="px-3 py-2 rounded-lg border border-emerald-900/20 text-xs bg-white"
          />
          <label
            className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] cursor-pointer ${
              isBusy ? 'opacity-60 pointer-events-none' : ''
            }`}
          >
            {busyKey === 'new-banner' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Upload className="w-4 h-4" />
            )}
            <span>
              {busyKey === 'new-banner'
                ? lang === 'bn'
                  ? 'আপলোড হচ্ছে...'
                  : 'Uploading...'
                : lang === 'bn'
                  ? 'নতুন নোটিশ ব্যানার আপলোড'
                  : 'Upload New Notice Banner'}
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              disabled={isBusy}
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                e.target.value = '';
                handleUploadNewBanner(file);
              }}
            />
          </label>
        </div>

        {(media.noticeBanners || []).length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(media.noticeBanners || []).map((banner) => {
              const replacing = busyKey === `ban-up-${banner.id}`;
              const deleting = busyKey === `ban-del-${banner.id}`;
              return (
                <div
                  key={banner.id}
                  className="bg-[#F7FAF8] border border-emerald-900/10 rounded-xl p-4 space-y-3"
                >
                  <div className="h-48 rounded-lg bg-white border border-emerald-900/10 overflow-hidden flex items-center justify-center">
                    <SafeImage
                      src={banner.image}
                      alt={lang === 'bn' ? banner.altBn : banner.altEn}
                      className="max-h-full w-auto object-contain p-1.5"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#263B30] truncate">
                      {lang === 'bn' ? banner.altBn : banner.altEn}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <label
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-900/20 text-xs font-semibold text-[#16834A] hover:bg-[#EAF5EE] cursor-pointer ${
                          isBusy ? 'opacity-60 pointer-events-none' : ''
                        }`}
                      >
                        {replacing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{lang === 'bn' ? 'বদলান' : 'Replace'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          disabled={isBusy}
                          onChange={(e) => {
                            const file = e.target.files?.[0] || null;
                            e.target.value = '';
                            handleReplaceBannerPhoto(banner.id, file);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteBanner(banner.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-900/20 bg-white text-xs font-semibold text-[#991B1B] hover:bg-[#FCE8E8] disabled:opacity-50"
                      >
                        {deleting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        <span>{lang === 'bn' ? 'ডিলিট' : 'Delete'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. News & Events Photos */}
      <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#263B30]">
              {lang === 'bn'
                ? '৪. সংবাদ ও কার্যক্রম কার্ডের ছবি'
                : '4. News & Events Card Images'}
            </h2>
            <p className="text-xs text-[#263B30]/70 mt-0.5">
              {lang === 'bn'
                ? 'হোমপেজের সংবাদ কার্ডগুলোর শিরোনাম, সারসংক্ষেপ, তারিখ ও ছবি পরিবর্তন বা ডিলিট করুন।'
                : 'Edit titles, summaries, dates, or replace/remove images on homepage News & Events cards.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {newsDrafts.length > 0 && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleSaveNewsEdits}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] disabled:opacity-60"
              >
                {busyKey === 'news-save-text' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{lang === 'bn' ? 'সংবাদ তথ্য সেভ' : 'Save News Edits'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                const newItem: SiteNewsItem = {
                  id: `news-${Date.now()}`,
                  date: new Date().toISOString().slice(0, 10),
                  titleBn: 'নতুন সংবাদ বা কার্যক্রম',
                  titleEn: 'New Activity Update',
                  summaryBn: 'সংক্ষিপ্ত বিবরণ এখানে লিখুন।',
                  summaryEn: 'Enter brief news summary here.',
                  image: '',
                };
                const nextNews = [newItem, ...newsDrafts];
                setNewsDrafts(nextNews);
                isNewsDirtyRef.current = false;
                void onUpdateAndSave(
                  buildMergedMedia({ newsEvents: nextNews }),
                  lang === 'bn' ? 'নতুন সংবাদ কার্ড যুক্ত হয়েছে।' : 'New news card added.'
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EAF5EE] text-[#16834A] text-xs font-semibold hover:bg-emerald-100 disabled:opacity-60"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'নতুন সংবাদ কার্ড' : 'Add News Card'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {newsDrafts.map((news) => {
            const uploading = busyKey === `news-up-${news.id}`;
            const deleting = busyKey === `news-del-${news.id}`;
            const updateNewsField = (field: keyof SiteNewsItem, value: string) => {
              isNewsDirtyRef.current = true;
              setNewsDrafts((prev) =>
                prev.map((n) => (n.id === news.id ? { ...n, [field]: value } : n))
              );
            };
            return (
              <div
                key={news.id}
                className="bg-[#F7FAF8] border border-emerald-900/10 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <div className="w-28 h-24 rounded-lg bg-white border border-emerald-900/10 overflow-hidden shrink-0 flex items-center justify-center">
                    {news.image ? (
                      <SafeImage
                        src={news.image}
                        alt={lang === 'bn' ? news.titleBn : news.titleEn}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageOff className="w-5 h-5 text-[#263B30]/40" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <input
                      type="date"
                      value={news.date}
                      onChange={(e) => updateNewsField('date', e.target.value)}
                      className="px-2 py-1 rounded border border-emerald-900/15 bg-white text-[11px] font-mono text-[#263B30]"
                    />
                    <input
                      type="text"
                      value={lang === 'bn' ? news.titleBn : news.titleEn}
                      onChange={(e) =>
                        updateNewsField(
                          lang === 'bn' ? 'titleBn' : 'titleEn',
                          e.target.value
                        )
                      }
                      placeholder={lang === 'bn' ? 'সংবাদের শিরোনাম' : 'News Headline'}
                      className="w-full px-2.5 py-1 rounded border border-emerald-900/15 bg-white text-xs font-bold text-[#263B30]"
                    />
                    <textarea
                      rows={2}
                      value={lang === 'bn' ? news.summaryBn : news.summaryEn}
                      onChange={(e) =>
                        updateNewsField(
                          lang === 'bn' ? 'summaryBn' : 'summaryEn',
                          e.target.value
                        )
                      }
                      placeholder={lang === 'bn' ? 'সংক্ষিপ্ত বিবরণ' : 'Brief summary'}
                      className="w-full px-2.5 py-1 rounded border border-emerald-900/15 bg-white text-xs text-[#263B30]/85"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-emerald-900/10">
                  <label
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] cursor-pointer ${
                      isBusy ? 'opacity-60 pointer-events-none' : ''
                    }`}
                  >
                    {uploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{lang === 'bn' ? 'নতুন ছবি আপলোড' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      disabled={isBusy}
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        e.target.value = '';
                        handleUploadNewsPhoto(news.id, file);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={!news.image || isBusy}
                    onClick={() => handleClearNewsPhoto(news.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-900/20 bg-white text-xs font-semibold text-[#991B1B] hover:bg-[#FCE8E8] disabled:opacity-40"
                  >
                    {deleting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>{lang === 'bn' ? 'ছবি মুছুন' : 'Delete Photo'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      const prevImg = news.image;
                      const nextNews = newsDrafts.filter((n) => n.id !== news.id);
                      setNewsDrafts(nextNews);
                      isNewsDirtyRef.current = false;
                      void onUpdateAndSave(
                        buildMergedMedia({ newsEvents: nextNews }),
                        lang === 'bn' ? 'সংবাদ কার্ডটি মুছে ফেলা হয়েছে।' : 'News card deleted.'
                      ).then(() => deleteUploadedFileIfOwned(prevImg));
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-xs text-[#263B30]/75 hover:bg-red-50 hover:text-[#991B1B]"
                  >
                    {lang === 'bn' ? 'কার্ড মুছুন' : 'Remove Card'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. Leadership & Key Officials (Portraits & Identities) */}
      <div className="bg-white border border-emerald-900/10 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#263B30]">
              {lang === 'bn'
                ? `৫. নেতৃত্ব ও মাননীয় কর্মকর্তাবৃন্দ (${leaderDrafts.length} জন)`
                : `5. Leadership & Key Officials (${leaderDrafts.length})`}
            </h2>
            <p className="text-xs text-[#263B30]/70 mt-0.5">
              {lang === 'bn'
                ? 'মন্ত্রী, প্রতিমন্ত্রী, সচিব ও মহাপরিচালকের ছবি আপলোড/ডিলিট এবং নাম, পদবি ও সংক্ষিপ্ত পরিচয় সম্পাদনা করুন।'
                : 'Upload or delete official portraits and edit names, designations, and short bios.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {leaderDrafts.length > 0 && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleSaveLeaderEdits}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] disabled:opacity-60"
              >
                {busyKey === 'leader-save-text' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{lang === 'bn' ? 'পরিচয় ও বিবরণ সেভ' : 'Save Officials Info'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                const newLeader: SiteLeaderItem = {
                  id: `leader-${Date.now()}`,
                  nameBn: 'নতুন কর্মকর্তার নাম',
                  nameEn: 'New Official Name',
                  roleBn: 'পদবি ও দপ্তর',
                  roleEn: 'Designation & Office',
                  bioBn: 'সংক্ষিপ্ত পরিচিতি ও দায়িত্ব।',
                  bioEn: 'Brief profile and responsibilities.',
                  image: '',
                };
                const nextLeaders = [...leaderDrafts, newLeader];
                setLeaderDrafts(nextLeaders);
                isLeaderDirtyRef.current = false;
                void onUpdateAndSave(
                  buildMergedMedia({ leadershipOfficials: nextLeaders }),
                  lang === 'bn' ? 'নতুন কর্মকর্তার কার্ড যুক্ত হয়েছে।' : 'New official card added.'
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EAF5EE] text-[#16834A] text-xs font-semibold hover:bg-emerald-100 disabled:opacity-60"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'নতুন কর্মকর্তা যুক্ত করুন' : 'Add Official'}</span>
            </button>
          </div>
        </div>

        {leaderDrafts.length === 0 ? (
          <div className="bg-[#F7FAF8] border border-emerald-900/10 rounded-xl p-8 text-center text-xs text-[#263B30]/65">
            {lang === 'bn'
              ? 'কোনো কর্মকর্তার তথ্য যুক্ত নেই। উপরের বোতামে ক্লিক করে নতুন কর্মকর্তা যুক্ত করুন অথবা ডিফল্ট ফিরিয়ে আনুন।'
              : 'No officials listed. Click Add Official above or restore defaults.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {leaderDrafts.map((leader) => {
              const uploading = busyKey === `leader-up-${leader.id}`;
              const deletingPhoto = busyKey === `leader-del-${leader.id}`;
              const deletingCard = busyKey === `leader-card-del-${leader.id}`;

              const updateField = (field: keyof SiteLeaderItem, value: string) => {
                isLeaderDirtyRef.current = true;
                setLeaderDrafts((prev) =>
                  prev.map((item) => (item.id === leader.id ? { ...item, [field]: value } : item))
                );
              };

              return (
                <div
                  key={leader.id}
                  className="bg-[#F7FAF8] border border-emerald-900/10 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row gap-4">
                    <div className="w-28 h-32 rounded-xl bg-white border border-emerald-900/10 overflow-hidden shrink-0 flex items-center justify-center">
                      {leader.image ? (
                        <SafeImage
                          src={leader.image}
                          alt={lang === 'bn' ? leader.nameBn : leader.nameEn}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <User className="w-8 h-8 text-[#16834A]/45" />
                      )}
                    </div>

                    <div className="flex-1 space-y-2">
                      <input
                        type="text"
                        value={lang === 'bn' ? leader.nameBn : leader.nameEn}
                        onChange={(e) =>
                          updateField(lang === 'bn' ? 'nameBn' : 'nameEn', e.target.value)
                        }
                        placeholder={lang === 'bn' ? 'নাম (বাংলা)' : 'Full Name (English)'}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-900/15 bg-white text-xs font-bold text-[#263B30]"
                      />
                      <input
                        type="text"
                        value={lang === 'bn' ? leader.roleBn : leader.roleEn}
                        onChange={(e) =>
                          updateField(lang === 'bn' ? 'roleBn' : 'roleEn', e.target.value)
                        }
                        placeholder={lang === 'bn' ? 'পদবি (বাংলা)' : 'Designation (English)'}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-900/15 bg-white text-xs font-semibold text-[#16834A]"
                      />
                      <textarea
                        rows={2}
                        value={lang === 'bn' ? leader.bioBn : leader.bioEn}
                        onChange={(e) =>
                          updateField(lang === 'bn' ? 'bioBn' : 'bioEn', e.target.value)
                        }
                        placeholder={lang === 'bn' ? 'সংক্ষিপ্ত পরিচয় (বাংলা)' : 'Brief Bio (English)'}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-900/15 bg-white text-xs text-[#263B30]/80"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-emerald-900/10">
                    <label
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] cursor-pointer ${
                        isBusy ? 'opacity-60 pointer-events-none' : ''
                      }`}
                    >
                      {uploading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{lang === 'bn' ? 'ছবি আপলোড/বদল' : 'Upload Photo'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        disabled={isBusy}
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          e.target.value = '';
                          handleUploadLeaderPhoto(leader.id, file);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={!leader.image || isBusy}
                      onClick={() => handleClearLeaderPhoto(leader.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-900/20 bg-white text-xs font-semibold text-[#991B1B] hover:bg-[#FCE8E8] disabled:opacity-40"
                    >
                      {deletingPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      <span>{lang === 'bn' ? 'ছবি মুছুন' : 'Delete Photo'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDeleteLeaderCard(leader.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-[#263B30]/75 hover:bg-red-50 hover:text-[#991B1B] disabled:opacity-40"
                    >
                      {deletingCard && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{lang === 'bn' ? 'কার্ড মুছুন' : 'Remove Card'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
