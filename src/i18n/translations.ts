import { Language } from '../types/dss';

export const TRANSLATIONS: Record<
  Language,
  {
    brand: string;
    tagline: string;
    demoBanner: string;
    nav: {
      home: string;
      aboutGroup: string;
      aboutDss: string;
      lawsPolicies: string;
      citizenCharter: string;
      researchStats: string;
      servicesGroup: string;
      citizenServices: string;
      socialAllowances: string;
      onlineApplication: string;
      directoryGroup: string;
      tracking: string;
      notices: string;
      officeDirectory: string;
      contact: string;
      loginCta: string;
      dashboardCta: string;
    };
    hero: {
      eyebrow: string;
      title: string;
      subtitle: string;
      primaryCta: string;
      secondaryCta: string;
      imageAlt: string;
    };
    metrics: {
      disclaimerNote: string;
      items: { label: string; value: string; context: string }[];
    };
    home: {
      aboutTitle: string;
      aboutBody: string;
      servicesTitle: string;
      servicesSubtitle: string;
      viewAllServices: string;
      allowancesTitle: string;
      allowancesSubtitle: string;
      applyOnlineTitle: string;
      applyOnlineSubtitle: string;
      applyStepButton: string;
      trackingTitle: string;
      trackingSubtitle: string;
      trackingPlaceholder: string;
      trackingButton: string;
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
    };
    footer: {
      proposalTitle: string;
      proposalText: string;
      developedBy: string;
      quickLinks: string;
      portals: string;
      demoNotice: string;
      copyright: string;
    };
    auth: {
      title: string;
      subtitle: string;
      googleButton: string;
      signingIn: string;
      signedInAs: string;
      signOut: string;
      roleSelectorTitle: string;
      roleSelectorNote: string;
      accessDeniedTitle: string;
      accessDeniedBody: string;
      goHome: string;
    };
    dashboards: {
      citizen: string;
      admin: string;
      office: string;
      research: string;
      demoPreviewLabel: string;
      loading: string;
      empty: string;
    };
  }
> = {
  bn: {
    brand: 'সমাজসেবা অধিদপ্তর',
    tagline: 'সবার জন্য সামাজিক সেবা',
    demoBanner: 'স্বাধীন প্রস্তাবনা ও প্রদর্শনী প্ল্যাটফর্ম — ডেভেলপমেন্ট: সাফিক্স ডিজিটাল এজেন্সি (সরকারি অনুমোদিত ওয়েবসাইট নয়)',
    nav: {
      home: 'হোম',
      aboutGroup: 'পরিচিতি ও নীতিমালা',
      aboutDss: 'সমাজসেবা সম্পর্কে',
      lawsPolicies: 'আইন ও নীতিমালা',
      citizenCharter: 'সিটিজেন চার্টার',
      researchStats: 'গবেষণা ও পরিসংখ্যান',
      servicesGroup: 'নাগরিক সেবা',
      citizenServices: 'সকল নাগরিক সেবা',
      socialAllowances: 'সামাজিক ভাতা কর্মসূচি',
      onlineApplication: 'অনলাইন আবেদন',
      directoryGroup: 'যাচাই ও কার্যালয়',
      tracking: 'আবেদন ট্র্যাকিং',
      notices: 'নোটিশ ও ঘোষণা',
      officeDirectory: 'কার্যালয় নির্দেশিকা',
      contact: 'যোগাযোগ',
      loginCta: 'পোর্টাল লগইন',
      dashboardCta: 'ড্যাশবোর্ড',
    },
    hero: {
      eyebrow: 'ডিজিটাল সামাজিক সুরক্ষা রূপান্তর প্রস্তাবনা',
      title: 'সবার জন্য সহজ, স্বচ্ছ ও মানবিক সামাজিক সেবা',
      subtitle:
        'বাংলাদেশের সামাজিক সুরক্ষা ও কল্যাণমূলক সেবাগুলোর ডিজিটাল রূপান্তরের জন্য একটি সমন্বিত নাগরিক-বান্ধব ওয়েব প্ল্যাটফর্মের প্রদর্শনী।',
      primaryCta: 'অনলাইনে আবেদন করুন',
      secondaryCta: 'আবেদন যাচাই করুন',
      imageAlt: 'আধুনিক কমিউনিটি ডিজিটাল সেবাকেন্দ্রে নাগরিকদের সহায়তা প্রদান',
    },
    metrics: {
      disclaimerNote: '২০২৬-২৭ অর্থবছরে সমাজসেবা অধিদপ্তরের চলমান কার্যক্রমের মূল পরিসংখ্যান',
      items: [
        { label: 'সামাজিক নিরাপত্তা ভাতা (বয়স্ক/বিধবা/প্রতিবন্ধী)', value: '১.৭১ কোটি+', context: 'ফ্যামিলি কার্ড (৪১ লক্ষ) সহ প্রধান ভাতাভোগী' },
        { label: 'প্রতিবন্ধী শনাক্তকরণ (DIS)', value: '৩৯.৭৫ লক্ষ', context: '১৭ আগস্ট ২০২৬ পর্যন্ত নিবন্ধিত' },
        { label: 'চলমান উন্নয়ন প্রকল্প (২২টি)', value: '২৮,৪৩৩.৮৭ কোটি', context: '২০২৬-২৭ অর্থবছরের উন্নয়ন বাজেট (টাকা)' },
        { label: 'চাইল্ড হেল্পলাইন ১০৯৮ সেবা', value: '২৮.২৬ লক্ষ+', context: 'জুন ২০২৬ পর্যন্ত প্রাপ্ত সেবা' },
      ],
    },
    home: {
      aboutTitle: 'রূপকল্প: সমন্বিত ও টেকসই উন্নয়ন',
      aboutBody:
        'অভিলক্ষ্য (Mission): উপযুক্ত ও আয়ত্বাধীন সম্পদের সর্বোত্তম ব্যবহার করে অংশীদারগণের সঙ্গে অংশীদারিত্বের ভিত্তিতে সুসংহত ও বিকাশমান সামাজিক সেবা প্রদানের মাধ্যমে বাংলাদেশের জনগণের জীবনমানের সমন্বিত সামাজিক উন্নয়ন সাধন।',
      servicesTitle: 'নাগরিক সেবাসমূহ ও চলমান কর্মসূচি',
      servicesSubtitle: '২০২৬-২৭ অর্থবছরে সমাজসেবা অধিদপ্তরের সামাজিক নিরাপত্তা, দারিদ্র্য নিরসন ও কল্যাণমূলক কার্যক্রম',
      viewAllServices: 'সকল সেবা দেখুন',
      allowancesTitle: 'সামাজিক নিরাপত্তা ভাতা কর্মসূচি',
      allowancesSubtitle: 'ফ্যামিলি কার্ড, বয়স্ক, বিধবা, প্রতিবন্ধী ভাতা ও জটিল রোগীদের আর্থিক সহায়তাসহ প্রধান কর্মসূচিসমূহ',
      applyOnlineTitle: 'সহজ ৪ ধাপে অনলাইন আবেদন',
      applyOnlineSubtitle: 'দালালমুক্ত ও কাগজপত্রের ঝামেলা ছাড়াই ঘরে বসে আবেদনের সহজ কর্মপ্রবাহ',
      applyStepButton: 'আবেদন ফরমে যান',
      trackingTitle: 'তাৎক্ষণিক আবেদন ট্র্যাকিং',
      trackingSubtitle: 'আপনার ট্র্যাকিং কোড (যেমন: DSS-DEMO-1001) লিখে বর্তমান অবস্থা দেখুন',
      trackingPlaceholder: 'ট্র্যাকিং কোড লিখুন (DSS-DEMO-1001)',
      trackingButton: 'অবস্থা যাচাই',
      noticesTitle: 'সাম্প্রতিক নোটিশ ও জরুরি ঘোষণা',
      noticesSubtitle: 'গুরুত্বপূর্ণ পরিপত্র, নির্দেশনা ও সতর্কবার্তা',
      newsTitle: 'সংবাদ ও কার্যক্রম',
      lawsTitle: 'প্রস্তাবিত আইন ও নীতিমালা নির্দেশিকা',
      charterTitle: 'সিটিজেন চার্টার (সেবা প্রতিশ্রুতি)',
      researchTitle: 'গবেষণা ও পরিসংখ্যান প্রিভিউ',
      researchSubtitle: 'বিভাগ ও জেলা ভিত্তিক সামাজিক সুরক্ষা কভারেজের বিশ্লেষণ',
      directoryTitle: 'কার্যালয় নির্দেশিকা প্রিভিউ',
      directorySubtitle: 'বিভাগীয়, জেলা ও উপজেলা পর্যায়ের যোগাযোগ কেন্দ্র',
      linksTitle: 'প্রয়োজনীয় সেবা লিংক ও রিসোর্স',
      contactTitle: 'যোগাযোগ ও প্রস্তাবনা তথ্য',
    },
    footer: {
      proposalTitle: 'স্বাধীন প্রস্তাবনা ঘোষণা',
      proposalText:
        'ডিএসএস ডিজিটাল প্ল্যাটফর্ম একটি স্বাধীন ডিজিটাল রূপান্তর প্রস্তাবনা ও প্রদর্শনী প্রজেক্ট। এটি বাংলাদেশ সরকারের সমাজসেবা অধিদপ্তরের কোনো আনুষ্ঠানিক বা অনুমোদিত ওয়েবসাইট নয়। প্রদর্শিত সকল নাম, নম্বর, নোটিশ ও পরিসংখ্যান কেবল ডেমো হিসেবে ব্যবহৃত।',
      developedBy: 'উন্নয়ন ও ডিজাইন: সাফিক্স ডিজিটাল এজেন্সি (SAFIX Digital Agency)',
      quickLinks: 'দ্রুত নেভিগেশন',
      portals: 'ড্যাশবোর্ড পোর্টাল',
      demoNotice: 'ডেমো ভার্সন ১.০ — ফাউন্ডেশন আর্কিটেকচার',
      copyright: '© ২০২৬ SAFIX Digital Agency — প্রস্তাবনা ও প্রদর্শনী প্রকল্প',
    },
    auth: {
      title: 'ডিএসএস ডিজিটাল পোর্টাল লগইন',
      subtitle: 'ইউজারনেম ও পাসওয়ার্ড দিয়ে অ্যাডমিন প্যানেলে অথবা গুগল অ্যাকাউন্ট দিয়ে আপনার ড্যাশবোর্ডে প্রবেশ করুন',
      googleButton: 'Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন',
      signingIn: 'যাচাই করা হচ্ছে...',
      signedInAs: 'লগইনকৃত ব্যবহারকারী',
      signOut: 'সাইন আউট',
      roleSelectorTitle: 'প্রদর্শনী ভূমিকা (ড্যাশবোর্ড প্রিভিউ)',
      roleSelectorNote: 'সাইন-ইন ছাড়াও নিচের ভিত্তি-লেআউটগুলো প্রদর্শনী হিসেবে দেখা যাবে; অ্যাডমিন ও ব্যক্তিগত ডেটা কেবল অনুমোদিত অ্যাকাউন্টের জন্য সংরক্ষিত।',
      accessDeniedTitle: 'প্রবেশাধিকার সংরক্ষিত',
      accessDeniedBody: 'এই প্রশাসনিক বা সংরক্ষিত অংশে প্রবেশের জন্য অনুমোদিত ভূমিকা এবং সাইন-ইন প্রয়োজন।',
      goHome: 'মূল পাতায় ফিরে যান',
    },
    dashboards: {
      citizen: 'নাগরিক ড্যাশবোর্ড',
      admin: 'কেন্দ্রীয় অ্যাডমিন ড্যাশবোর্ড',
      office: 'কার্যালয় ব্যবস্থাপনা প্যানেল',
      research: 'গবেষণা ও বিশ্লেষণ প্যানেল',
      demoPreviewLabel: 'প্রদর্শনী ফাউন্ডেশন লেআউট',
      loading: 'তথ্য লোড হচ্ছে...',
      empty: 'কোনো তথ্য পাওয়া যায়নি।',
    },
  },
  en: {
    brand: 'Department of Social Services',
    tagline: 'Social Services for Everyone',
    demoBanner: 'Independent Demonstration & Proposal Project — Developed by SAFIX Digital Agency (Not an officially authorized government website)',
    nav: {
      home: 'Home',
      aboutGroup: 'About & Policy',
      aboutDss: 'About DSS',
      lawsPolicies: 'Laws & Policies',
      citizenCharter: 'Citizen Charter',
      researchStats: 'Research & Statistics',
      servicesGroup: 'Citizen Services',
      citizenServices: 'Citizen Services',
      socialAllowances: 'Social Allowances',
      onlineApplication: 'Online Application',
      directoryGroup: 'Track & Offices',
      tracking: 'Application Tracking',
      notices: 'Notices',
      officeDirectory: 'Office Directory',
      contact: 'Contact',
      loginCta: 'Portal Login',
      dashboardCta: 'Dashboard',
    },
    hero: {
      eyebrow: 'Digital Social Protection Transformation Proposal',
      title: 'Accessible, Transparent & Human-Centered Social Services',
      subtitle:
        'An independent national-scale web demonstration illustrating a unified digital portal for social allowances, citizen tracking, and welfare administration in Bangladesh.',
      primaryCta: 'Apply Online',
      secondaryCta: 'Track Application',
      imageAlt: 'Citizens receiving digital assistance at a modern community service pavilion',
    },
    metrics: {
      disclaimerNote: 'Key Metrics from Department of Social Services Ongoing Operations (FY 2026-27)',
      items: [
        { label: 'Major Safety-Net Beneficiaries', value: '17.1M+', context: 'Family Card (4.1M), Old Age, Widow & Disability' },
        { label: 'Disability Registry (DIS)', value: '3.975M', context: 'Registered up to 17 August 2026' },
        { label: 'Development Projects (22)', value: '28,433.87 Cr', context: 'FY 2026-27 Development Budget (BDT)' },
        { label: 'Child Helpline 1098 Calls', value: '2.826M+', context: 'Services delivered through June 2026' },
      ],
    },
    home: {
      aboutTitle: 'Vision: Integrated and Sustainable Development',
      aboutBody:
        'Mission: To achieve integrated social development and improve the quality of life of the people of Bangladesh through cohesive, evolving social services delivered in partnership with stakeholders by optimally utilizing available resources.',
      servicesTitle: 'Citizen Services & Ongoing Programs',
      servicesSubtitle: 'FY 2026-27 social protection, poverty alleviation, and community welfare programs',
      viewAllServices: 'Explore All Services',
      allowancesTitle: 'Social Safety Net Programs',
      allowancesSubtitle: 'Family Card, Old Age, Widow, Disability allowances, stipends, and critical illness financial assistance',
      applyOnlineTitle: '4-Step Online Application Workflow',
      applyOnlineSubtitle: 'Streamlined digital submission blueprint designed for accessibility across Bangladesh',
      applyStepButton: 'Open Application Form',
      trackingTitle: 'Instant Application Tracking',
      trackingSubtitle: 'Enter a demonstration tracking code (e.g., DSS-DEMO-1001) to view application progress',
      trackingPlaceholder: 'Enter tracking code (DSS-DEMO-1001)',
      trackingButton: 'Check Status',
      noticesTitle: 'Latest Notices & Announcements',
      noticesSubtitle: 'Sample circulars, public highlights, and urgent alerts for demonstration',
      newsTitle: 'News & Community Events',
      lawsTitle: 'Policy & Legal Framework Guide',
      charterTitle: 'Citizen Charter Commitments',
      researchTitle: 'Research & Statistics Preview',
      researchSubtitle: 'Illustrative division and district welfare distribution metrics',
      directoryTitle: 'Office Directory Preview',
      directorySubtitle: 'Sample divisional, district, and upazila demonstration service desks',
      linksTitle: 'Important Portal Resources',
      contactTitle: 'Contact & Proposal Desk',
    },
    footer: {
      proposalTitle: 'Independent Proposal Disclaimer',
      proposalText:
        'DSS Digital Platform is an independent demonstration and digital transformation proposal. It is NOT an officially authorized website of the Department of Social Services (DSS) or the Government of Bangladesh. All metrics, notices, and contacts shown are fictional demonstration placeholders.',
      developedBy: 'Developed by: SAFIX Digital Agency',
      quickLinks: 'Quick Navigation',
      portals: 'Platform Portals',
      demoNotice: 'Foundation Release — Modular Architecture',
      copyright: '© 2026 SAFIX Digital Agency — Independent Proposal Demo',
    },
    auth: {
      title: 'DSS Digital Portal Login',
      subtitle: 'Sign in with your Admin username & password or Google Authentication to access your workspace',
      googleButton: 'Sign in with Google',
      signingIn: 'Verifying session...',
      signedInAs: 'Signed in as',
      signOut: 'Sign Out',
      roleSelectorTitle: 'Dashboard Foundation Previews',
      roleSelectorNote: 'Administrative operations and private citizen records are strictly protected by Firebase Security Rules and Role-Based Access Control.',
      accessDeniedTitle: 'Access Restricted',
      accessDeniedBody: 'You must sign in with an authorized account and required role permission to view this administrative workspace.',
      goHome: 'Return to Home',
    },
    dashboards: {
      citizen: 'Citizen Dashboard',
      admin: 'Central Admin Dashboard',
      office: 'Office Management Panel',
      research: 'Research & Analytics Panel',
      demoPreviewLabel: 'Foundation Layout',
      loading: 'Loading records...',
      empty: 'No records available yet.',
    },
  },
};
