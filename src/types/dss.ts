export type Language = 'bn' | 'en';

export type UserRole = 'citizen' | 'office_staff' | 'researcher' | 'central_admin';

export const BLUEPRINT_CONSTRAINTS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  trackingPattern: /^[A-Z0-9-]+$/,
  nidPattern: /^(\d{10}|\d{13}|\d{17})$/,
  bdMobilePattern: /^01[3-9]\d{8}$/,
  displayName: { min: 2, max: 100 },
  email: { min: 5, max: 150 },
  phone: { min: 6, max: 24 },
  address: { min: 2, max: 240 },
  remarks: { max: 300 },
  complaintSubject: { min: 3, max: 140 },
  complaintDescription: { min: 10, max: 1000 },
} as const;

export interface UserAccount {
  uid: string;
  displayName: string;
  email?: string;
  preferredLang: Language;
  division?: string;
  district?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoleAssignment {
  uid: string;
  role: UserRole;
  officeId?: string;
  assignedBy: string;
  updatedAt?: unknown;
}

export interface DssOffice {
  officeId: string;
  nameBn: string;
  nameEn: string;
  level: 'headquarters' | 'division' | 'district' | 'upazila';
  division: string;
  district: string;
  demoPhone: string;
  demoEmail: string;
  isActive: boolean;
}

export interface DssService {
  serviceId: string;
  titleBn: string;
  titleEn: string;
  category: 'allowance' | 'disability' | 'child_welfare' | 'training' | 'rehabilitation';
  summaryBn: string;
  summaryEn: string;
  isOnlineEnabled: boolean;
  eligibilityBn: string;
  eligibilityEn: string;
}

export interface ApplicationFormDetails {
  fatherName: string;
  motherName: string;
  spouseName?: string;
  dateOfBirth: string;
  ageYears?: number;
  gender: 'male' | 'female' | 'other';
  religion: 'islam' | 'hindu' | 'buddhist' | 'christian' | 'other';
  maritalStatus: 'unmarried' | 'married' | 'widowed' | 'divorced' | 'destitute';
  identityType: 'nid' | 'birth_reg';
  nidOrBirthReg: string;
  mobileNumber: string;
  email?: string;
  nomineeName?: string;
  nomineeRelation?: string;
  upazilaThana: string;
  unionWard: string;
  villageHouse: string;
  postOfficeCode?: string;
  sameAsPresent: boolean;
  permanentAddress: string;
  occupation: string;
  monthlyIncome: number;
  familyMembers: number;
  housingLandStatus: 'own' | 'rented' | 'khas' | 'landless';
  otherGovtAllowance: boolean;
  disabilityCardNo?: string;
  paymentMethod: 'bkash' | 'nagad' | 'rocket' | 'upay' | 'bank';
  accountNumber: string;
  bankNameBranch?: string;
  nidDocName?: string;
  photoDocName?: string;
  supportingDocName?: string;
  declarationAccepted: boolean;
}

export interface ServiceApplication {
  applicationId: string;
  trackingCode: string;
  applicantUid: string;
  serviceId: string;
  officeId: string;
  applicantName: string;
  division: string;
  district: string;
  status: 'submitted' | 'under_review' | 'approved' | 'rejected';
  remarks?: string;
  submittedDateLabel: string;
  formDetails?: ApplicationFormDetails;
}

export interface PublicNotice {
  noticeId: string;
  titleBn: string;
  titleEn: string;
  summaryBn: string;
  summaryEn: string;
  category: 'circular' | 'announcement' | 'emergency' | 'event';
  priority: 'normal' | 'highlight' | 'urgent';
  published: boolean;
  publishedDate: string;
  authorUid: string;
}

export interface StatisticsSummary {
  statId: string;
  scope: 'national' | 'division' | 'district';
  regionNameBn: string;
  regionNameEn: string;
  totalApplications: number;
  activeBeneficiaries: number;
  coverageRateLabel: string;
}

export interface CitizenComplaint {
  complaintId: string;
  citizenUid: string;
  officeId: string;
  subject: string;
  description: string;
  status: 'open' | 'in_progress' | 'resolved';
  createdDateLabel: string;
}

export interface CitizenDocumentMeta {
  documentId: string;
  ownerUid: string;
  applicationId: string;
  docType: 'nid_copy' | 'birth_cert' | 'income_cert' | 'medical_cert' | 'photo';
  fileName: string;
  verifiedStatus: 'pending' | 'verified' | 'rejected';
  uploadedDateLabel: string;
}

export interface SiteContactInfo {
  phone: string;
  email: string;
  addressBn: string;
  addressEn: string;
  officeHoursBn: string;
  officeHoursEn: string;
}

export interface SiteMetricItem {
  label: string;
  value: string;
  context: string;
}

export interface EmergencyHelplineItem {
  number: string;
  title: string;
  description: string;
}

export interface SiteLocaleContent {
  brand: string;
  tagline: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  metricsNote: string;
  metrics: SiteMetricItem[];
  aboutTitle: string;
  aboutBody: string;
  servicesTitle: string;
  servicesSubtitle: string;
  allowancesTitle: string;
  allowancesSubtitle: string;
  applyOnlineTitle: string;
  applyOnlineSubtitle: string;
  trackingTitle: string;
  trackingSubtitle: string;
  noticesTitle: string;
  noticesSubtitle: string;
  newsTitle: string;
  lawsTitle: string;
  charterTitle: string;
  researchTitle: string;
  researchSubtitle: string;
  directoryTitle: string;
  directorySubtitle: string;
  linksTitle: string;
  contactTitle: string;
  contactSubtitle: string;
  emergencyTitle: string;
  emergencySubtitle: string;
  emergencyHelplines: EmergencyHelplineItem[];
  footerDevelopedBy: string;
  footerCopyright: string;
  footerNotice: string;
}

export interface GalleryMediaItem {
  id: string;
  image: string;
  fit: 'cover' | 'contain';
  date: string;
  tagBn: string;
  tagEn: string;
  titleBn: string;
  titleEn: string;
  captionBn: string;
  captionEn: string;
}

export interface SiteNewsItem {
  id: string;
  date: string;
  titleBn: string;
  titleEn: string;
  summaryBn: string;
  summaryEn: string;
  image: string;
}

export interface SiteNoticeBannerItem {
  id: string;
  image: string;
  altBn: string;
  altEn: string;
}

export interface SiteLeaderItem {
  id: string;
  nameBn: string;
  nameEn: string;
  roleBn: string;
  roleEn: string;
  bioBn: string;
  bioEn: string;
  image: string;
}

export interface SiteMediaConfig {
  brandLogoUrl: string;
  heroImageUrl: string;
  elderlyImageUrl: string;
  digitalImageUrl: string;
  officerAvatarUrl: string;
  newsEvents: SiteNewsItem[];
  galleryItems: GalleryMediaItem[];
  noticeBanners: SiteNoticeBannerItem[];
  leadershipOfficials: SiteLeaderItem[];
}

export interface SiteContentDocument {
  docId: string;
  contact: SiteContactInfo;
  bn: SiteLocaleContent;
  en: SiteLocaleContent;
  media: SiteMediaConfig;
  updatedBy: string;
  updatedAt?: unknown;
}

