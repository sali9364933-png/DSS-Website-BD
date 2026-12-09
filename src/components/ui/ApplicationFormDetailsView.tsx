import React from 'react';
import { ApplicationFormDetails, Language } from '../../types/dss';

interface ApplicationFormDetailsViewProps {
  details: ApplicationFormDetails;
  lang: Language;
  division?: string;
  district?: string;
}

const GENDER_LABELS = {
  male: { bn: 'পুরুষ', en: 'Male' },
  female: { bn: 'মহিলা', en: 'Female' },
  other: { bn: 'হিজড়া / অন্যান্য', en: 'Third Gender / Other' },
} as const;

const RELIGION_LABELS = {
  islam: { bn: 'ইসলাম', en: 'Islam' },
  hindu: { bn: 'হিন্দু', en: 'Hindu' },
  buddhist: { bn: 'বৌদ্ধ', en: 'Buddhist' },
  christian: { bn: 'খ্রিস্টান', en: 'Christian' },
  other: { bn: 'অন্যান্য', en: 'Other' },
} as const;

const MARITAL_LABELS = {
  unmarried: { bn: 'অবিবাহিত', en: 'Unmarried' },
  married: { bn: 'বিবাহিত', en: 'Married' },
  widowed: { bn: 'বিধবা / বিপত্নীক', en: 'Widowed' },
  divorced: { bn: 'তালাকপ্রাপ্ত / স্বামী পরিত্যক্তা', en: 'Divorced / Abandoned' },
  destitute: { bn: 'দুস্থ / নিঃস্ব', en: 'Destitute' },
} as const;

const HOUSING_LABELS = {
  own: { bn: 'নিজস্ব বাড়ি/জমি', en: 'Own House/Land' },
  rented: { bn: 'ভাড়া বাড়ি', en: 'Rented' },
  khas: { bn: 'খাস জমি / আশ্রয়ণ', en: 'Khas Land / Ashrayan' },
  landless: { bn: 'ভূমিহীন / গৃহহীন', en: 'Landless / Homeless' },
} as const;

const PAYMENT_LABELS = {
  bkash: { bn: 'বিকাশ (bKash)', en: 'bKash' },
  nagad: { bn: 'নগদ (Nagad)', en: 'Nagad' },
  rocket: { bn: 'রকেট (Rocket)', en: 'Rocket' },
  upay: { bn: 'উপায় (Upay)', en: 'Upay' },
  bank: { bn: 'ব্যাংক অ্যাকাউন্ট (EFT)', en: 'Bank Account (EFT)' },
} as const;

export function ApplicationFormDetailsView({
  details,
  lang,
  division,
  district,
}: ApplicationFormDetailsViewProps) {
  const bn = lang === 'bn';

  const items: { label: string; value: string }[] = [
    { label: bn ? 'পিতার নাম' : "Father's Name", value: details.fatherName },
    { label: bn ? 'মাতার নাম' : "Mother's Name", value: details.motherName },
    ...(details.spouseName
      ? [{ label: bn ? 'স্বামী/স্ত্রীর নাম' : "Spouse's Name", value: details.spouseName }]
      : []),
    {
      label: bn ? 'জন্ম তারিখ ও বয়স' : 'Date of Birth & Age',
      value:
        details.ageYears !== undefined
          ? `${details.dateOfBirth} (${details.ageYears} ${bn ? 'বছর' : 'yrs'})`
          : details.dateOfBirth,
    },
    { label: bn ? 'লিঙ্গ' : 'Gender', value: GENDER_LABELS[details.gender][lang] },
    { label: bn ? 'ধর্ম' : 'Religion', value: RELIGION_LABELS[details.religion][lang] },
    {
      label: bn ? 'বৈবাহিক অবস্থা' : 'Marital Status',
      value: MARITAL_LABELS[details.maritalStatus][lang],
    },
    {
      label:
        details.identityType === 'nid'
          ? bn
            ? 'জাতীয় পরিচয়পত্র (NID) নম্বর'
            : 'National ID (NID) No.'
          : bn
            ? 'জন্ম নিবন্ধন নম্বর'
            : 'Birth Registration No.',
      value: details.nidOrBirthReg,
    },
    { label: bn ? 'মোবাইল নম্বর' : 'Mobile Number', value: details.mobileNumber },
    ...(details.email ? [{ label: bn ? 'ইমেইল' : 'Email', value: details.email }] : []),
    ...(details.nomineeName
      ? [
          {
            label: bn ? 'নমিনি / অভিভাবক' : 'Nominee / Guardian',
            value: details.nomineeRelation
              ? `${details.nomineeName} (${details.nomineeRelation})`
              : details.nomineeName,
          },
        ]
      : []),
    {
      label: bn ? 'বর্তমান ঠিকানা' : 'Present Address',
      value: [
        details.villageHouse,
        details.unionWard,
        details.upazilaThana,
        district,
        division,
        details.postOfficeCode ? `PO: ${details.postOfficeCode}` : '',
      ]
        .filter(Boolean)
        .join(', '),
    },
    {
      label: bn ? 'স্থায়ী ঠিকানা' : 'Permanent Address',
      value: details.permanentAddress,
    },
    { label: bn ? 'পেশা' : 'Occupation', value: details.occupation },
    {
      label: bn ? 'মাসিক আয় (টাকা)' : 'Monthly Income (BDT)',
      value: `${details.monthlyIncome.toLocaleString()} BDT`,
    },
    {
      label: bn ? 'পরিবারের সদস্য সংখ্যা' : 'Family Members',
      value: String(details.familyMembers),
    },
    {
      label: bn ? 'বাসস্থান ও জমির অবস্থা' : 'Housing / Land Status',
      value: HOUSING_LABELS[details.housingLandStatus][lang],
    },
    {
      label: bn ? 'অন্যান্য সরকারি ভাতা পান?' : 'Other Govt Allowance?',
      value: details.otherGovtAllowance
        ? bn
          ? 'হ্যাঁ'
          : 'Yes'
        : bn
          ? 'না'
          : 'No',
    },
    ...(details.disabilityCardNo
      ? [
          {
            label: bn ? 'সুবর্ণ নাগরিক কার্ড নম্বর' : 'Suborno Nagorik Card No.',
            value: details.disabilityCardNo,
          },
        ]
      : []),
    {
      label: bn ? 'অর্থ গ্রহণের মাধ্যম' : 'Payment Method (G2P)',
      value: PAYMENT_LABELS[details.paymentMethod][lang],
    },
    {
      label: bn ? 'অ্যাকাউন্ট / মোবাইল ব্যাংকিং নম্বর' : 'Account / MFS Number',
      value: details.bankNameBranch
        ? `${details.accountNumber} (${details.bankNameBranch})`
        : details.accountNumber,
    },
    ...(details.nidDocName || details.photoDocName || details.supportingDocName
      ? [
          {
            label: bn ? 'সংযুক্ত কাগজপত্র' : 'Attached Documents',
            value: [
              details.nidDocName ? `NID/Birth: ${details.nidDocName}` : '',
              details.photoDocName ? `Photo: ${details.photoDocName}` : '',
              details.supportingDocName ? `Support: ${details.supportingDocName}` : '',
            ]
              .filter(Boolean)
              .join(' | '),
          },
        ]
      : []),
    {
      label: bn ? 'অঙ্গীকারনামা' : 'Applicant Declaration',
      value: details.declarationAccepted
        ? bn
          ? 'গৃহীত ও স্বীকৃত'
          : 'Accepted & Confirmed'
        : bn
          ? 'অগৃহীত'
          : 'Not Accepted',
    },
  ];

  return (
    <div className="bg-[#F7FAF8] border border-emerald-900/10 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-3 text-xs">
      {items.map((item) => (
        <div key={item.label} className="space-y-0.5">
          <div className="text-[#263B30]/60 font-medium">{item.label}</div>
          <div className="text-[#263B30] font-semibold break-words">{item.value}</div>
        </div>
      ))}
    </div>
  );
}
