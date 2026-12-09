export interface GeoCoord {
  lon: number;
  lat: number;
}

export interface BangladeshServiceNode {
  id: string;
  isHub?: boolean;
  lon: number;
  lat: number;
  divisionBn: string;
  divisionEn: string;
  cornerTagBn: string;
  cornerTagEn: string;
  programsBn: string;
  programsEn: string;
  reachMetricBn: string;
  reachMetricEn: string;
  accentHex: number;
  accentCss: string;
  heightWeight: number;
}

// Projection constants centered on Bangladesh (approx. 90.35°E, 23.68°N)
const CENTER_LON = 90.35;
const CENTER_LAT = 23.68;
const SCALE_X = 1.12;
const SCALE_Y = 1.22;

export const MAP_UV_BOUNDS = {
  minX: -2.85,
  maxX: 2.85,
  minY: -3.85,
  maxY: 3.85,
};

export function latLonToShapeXY(lon: number, lat: number): { x: number; y: number } {
  return {
    x: (lon - CENTER_LON) * SCALE_X,
    y: (lat - CENTER_LAT) * SCALE_Y,
  };
}

// After rotateX(-Math.PI / 2): shapeX -> +X (East), shapeY -> -Z (North), depth -> +Y (Up)
export function latLonToWorldXZ(lon: number, lat: number): { x: number; z: number } {
  const { x, y } = latLonToShapeXY(lon, lat);
  return { x, z: -y };
}

// Mainland Bangladesh geographic boundary polygon [lon, lat] (clockwise perimeter, non-self-intersecting)
export const BANGLADESH_MAINLAND_COORDS: [number, number][] = [
  // Far North-West (Tetulia / Panchagarh)
  [88.35, 26.63],
  [88.56, 26.52],
  [88.78, 26.39],
  // Lalmonirhat - Kurigram northern bulge
  [89.14, 26.38],
  [89.48, 26.32],
  [89.76, 26.18],
  [89.86, 25.88],
  // Brahmaputra / Jamalpur - Sherpur - Netrokona - Sunamganj Meghalaya border
  [89.84, 25.46],
  [90.06, 25.22],
  [90.52, 25.18],
  [91.02, 25.21],
  [91.48, 25.19],
  [91.98, 25.18],
  [92.34, 25.10],
  // Sylhet eastern tip (Zakiganj) & Moulvibazar/Habiganj
  [92.51, 24.92],
  [92.32, 24.72],
  [92.18, 24.44],
  [91.92, 24.18],
  [91.50, 24.16],
  // Brahmanbaria / Akhaura & Cumilla-Feni waist
  [91.29, 23.94],
  [91.26, 23.62],
  [91.23, 23.35],
  [91.34, 23.12],
  [91.54, 22.95],
  // Khagrachhari / Rangamati / Bandarban (Chittagong Hill Tracts eastern ridge)
  [91.78, 23.26],
  [92.04, 23.68],
  [92.28, 23.64],
  [92.46, 23.16],
  [92.60, 22.64],
  [92.67, 22.12],
  [92.54, 21.56],
  [92.34, 21.24],
  // Teknaf peninsula tip
  [92.28, 20.88],
  [92.32, 20.74],
  [92.18, 20.92],
  // Cox's Bazar & Chattogram Bay of Bengal coast
  [92.04, 21.34],
  [91.91, 21.74],
  [91.84, 22.14],
  [91.74, 22.34],
  [91.54, 22.70],
  [91.36, 22.82],
  // Noakhali / Meghna Estuary coast
  [91.06, 22.72],
  [90.82, 22.68],
  [90.66, 22.66],
  // Patuakhali / Kuakata / Barguna southern delta
  [90.48, 22.26],
  [90.30, 21.92],
  [90.11, 21.88],
  [89.94, 21.96],
  // Sundarbans mangrove coastline (Bagerhat, Khulna, Satkhira)
  [89.64, 21.84],
  [89.26, 21.74],
  [89.04, 21.68],
  // Western international border (Satkhira -> Jashore -> Meherpur -> Rajshahi)
  [88.96, 22.10],
  [88.95, 22.58],
  [88.88, 23.02],
  [88.72, 23.42],
  [88.62, 23.78],
  [88.80, 24.08],
  [88.60, 24.28],
  // Chapainawabganj / Shibganj far-west nose
  [88.12, 24.64],
  [88.24, 24.84],
  [88.46, 25.02],
  [88.68, 25.22],
  [88.94, 25.28],
  // Dinajpur & Thakurgaon western corridor back to Tetulia
  [88.88, 25.56],
  [88.62, 25.78],
  [88.26, 25.88],
  [88.14, 26.08],
  [88.28, 26.36],
];

// Major coastal & estuary delta islands for faithful geographic detail
export const BANGLADESH_ISLAND_POLYGONS: [number, number][][] = [
  // Bhola Island
  [
    [90.58, 22.62],
    [90.75, 22.54],
    [90.76, 22.22],
    [90.66, 22.02],
    [90.55, 22.16],
    [90.54, 22.44],
  ],
  // Hatiya Island
  [
    [91.02, 22.42],
    [91.16, 22.38],
    [91.18, 22.16],
    [91.04, 22.12],
    [90.98, 22.28],
  ],
  // Sandwip Island
  [
    [91.38, 22.58],
    [91.50, 22.56],
    [91.52, 22.42],
    [91.39, 22.40],
  ],
];

// Major river courses [lon, lat] for subtle procedural terrain texture rendering
export const BANGLADESH_RIVER_PATHS: [number, number][][] = [
  // Jamuna -> Padma -> Lower Meghna main channel
  [
    [89.76, 25.92],
    [89.68, 25.35],
    [89.72, 24.65],
    [89.78, 23.85],
    [90.15, 23.52],
    [90.52, 23.22],
    [90.66, 22.82],
    [90.78, 22.40],
  ],
  // Padma western entry from Chapainawabganj/Rajshahi
  [
    [88.20, 24.52],
    [88.65, 24.30],
    [89.12, 24.04],
    [89.78, 23.85],
  ],
  // Surma - Upper Meghna from Sylhet basin
  [
    [92.12, 24.92],
    [91.65, 24.80],
    [91.22, 24.42],
    [90.96, 23.98],
    [90.66, 23.45],
    [90.52, 23.22],
  ],
  // Karnaphuli / Halda into Chattogram
  [
    [92.22, 22.72],
    [92.02, 22.52],
    [91.80, 22.30],
  ],
  // Rupsha / Pasur into Sundarbans
  [
    [89.56, 22.84],
    [89.58, 22.48],
    [89.52, 22.05],
  ],
];

// Regional service hubs showing service reach to every corner of Bangladesh (FY 2026-27)
export const BANGLADESH_SERVICE_NODES: BangladeshServiceNode[] = [
  {
    id: 'dhaka-hub',
    isHub: true,
    lon: 90.41,
    lat: 23.81,
    divisionBn: 'ঢাকা কেন্দ্রীয় সমন্বয় হাব',
    divisionEn: 'Dhaka Central Coordination Hub',
    cornerTagBn: 'সদর দপ্তর ও ডিজিটাল নিয়ন্ত্রণ কেন্দ্র',
    cornerTagEn: 'Headquarters & Digital Command',
    programsBn: 'ফ্যামিলি কার্ড (৪১ লক্ষ), বয়স্ক/বিধবা/প্রতিবন্ধী ভাতা, MIS ও হেল্পলাইন ১০৯৮ সমন্বয়',
    programsEn: 'Family Card (4.1M), Safety Net Allowances, MIS & Helpline 1098 Coordination',
    reachMetricBn: '৬৪ জেলা · ৪৯৫+ উপজেলা',
    reachMetricEn: '64 Districts · 495+ Upazilas',
    accentHex: 0xf59e0b,
    accentCss: '#D97706',
    heightWeight: 1.45,
  },
  {
    id: 'rangpur-north',
    lon: 88.95,
    lat: 25.88,
    divisionBn: 'রংপুর ও পঞ্চগড় (উত্তরবঙ্গ প্রান্ত)',
    divisionEn: 'Rangpur & Panchagarh (Far North)',
    cornerTagBn: 'তেঁতুলিয়া থেকে কুড়িগ্রাম সীমান্ত অঞ্চল',
    cornerTagEn: 'Tetulia to Kurigram Frontier',
    programsBn: 'বয়স্ক ও বিধবা ভাতা, পল্লী সমাজসেবা (RSS) ক্ষুদ্রঋণ ও শীতকালীন/দুর্যোগ সহায়তা',
    programsEn: 'Old Age & Widow Allowances, Rural Social Service (RSS) Micro-credit',
    reachMetricBn: 'প্রান্তিক ও চরাঞ্চল কাভারেজ',
    reachMetricEn: 'Char & Northern Frontier Reach',
    accentHex: 0x16a34a,
    accentCss: '#16834A',
    heightWeight: 1.0,
  },
  {
    id: 'sylhet-haor',
    lon: 91.88,
    lat: 24.88,
    divisionBn: 'সিলেট ও সুনামগঞ্জ (হাওর ও চা-বাগান)',
    divisionEn: 'Sylhet & Sunamganj (Haor & Tea Estates)',
    cornerTagBn: 'উত্তর-পূর্ব হাওর ও চা-শ্রমিক জনপদ',
    cornerTagEn: 'North-East Haor & Tea Belt',
    programsBn: 'চা-শ্রমিক জীবনমান উন্নয়ন (২.৭৯ লক্ষ জন), ফ্যামিলি কার্ড ও হাওর ভাতা বিতরণ',
    programsEn: 'Tea-Worker Welfare (279k beneficiaries), Family Card & Haor Grants',
    reachMetricBn: 'হাওর ও চা-শ্রমিক পরিবার',
    reachMetricEn: 'Haor & Tea Estate Families',
    accentHex: 0x0d9488,
    accentCss: '#0D9488',
    heightWeight: 0.92,
  },
  {
    id: 'cht-hills',
    lon: 92.22,
    lat: 22.85,
    divisionBn: 'রাঙ্গামাটি, খাগড়াছড়ি ও বান্দরবান',
    divisionEn: 'Chattogram Hill Tracts (South-East Hills)',
    cornerTagBn: 'দুর্গম পার্বত্য পাহাড়ি অঞ্চল',
    cornerTagEn: 'Remote Hill Tracts Region',
    programsBn: 'অনগ্রসর জনগোষ্ঠী কল্যাণ, প্রতিবন্ধী শিক্ষা উপবৃত্তি ও সরকারি শিশু পরিবার',
    programsEn: 'Ethnic Minority & Marginalized Support, Stipends & Shishu Paribar',
    reachMetricBn: '৩ পার্বত্য জেলা নেটওয়ার্ক',
    reachMetricEn: '3 Hill District Network',
    accentHex: 0x059669,
    accentCss: '#059669',
    heightWeight: 0.88,
  },
  {
    id: 'coxs-teknaf',
    lon: 92.01,
    lat: 21.42,
    divisionBn: 'চট্টগ্রাম, কক্সবাজার ও টেকনাফ',
    divisionEn: "Chattogram, Cox's Bazar & Teknaf",
    cornerTagBn: 'দক্ষিণ-পূর্ব উপকূল ও টেকনাফ প্রান্ত',
    cornerTagEn: 'South-East Coast & Teknaf Tip',
    programsBn: 'রোহিঙ্গা ও স্থানীয় শিশু সুরক্ষা (হেল্পলাইন ১০৯৮), হাসপাতাল সমাজসেবা ও কক্লিয়ার ইমপ্ল্যান্ট',
    programsEn: 'Child Protection (1098), Hospital Social Services & Cochlear Implants',
    reachMetricBn: 'উপকূলীয় ও শিশু সুরক্ষা কেন্দ্র',
    reachMetricEn: 'Coastal & Child Protection Hubs',
    accentHex: 0x15803d,
    accentCss: '#15803D',
    heightWeight: 1.05,
  },
  {
    id: 'barishal-delta',
    lon: 90.35,
    lat: 22.58,
    divisionBn: 'বরিশাল, ভোলা ও পটুয়াখালী (দ্বীপ অঞ্চল)',
    divisionEn: 'Barishal, Bhola & Kuakata (Southern Delta)',
    cornerTagBn: 'দক্ষিণাঞ্চলীয় নদী-দ্বীপ ও কুয়াকাটা উপকূল',
    cornerTagEn: 'Delta Islands & Kuakata Coast',
    programsBn: 'ফ্যামিলি কার্ড (মাসিক ২,৫০০ টাকা), বয়স্ক ভাতা ও দুর্যোগপ্রবণ উপকূলীয় পুনর্বাসন',
    programsEn: 'Family Card (BDT 2,500/mo), Senior Allowance & Coastal Rehabilitation',
    reachMetricBn: 'দ্বীপ ও উপকূলীয় ইউনিয়ন',
    reachMetricEn: 'Estuary Islands & Coastal Unions',
    accentHex: 0x16a34a,
    accentCss: '#16834A',
    heightWeight: 0.95,
  },
  {
    id: 'khulna-sundarbans',
    lon: 89.45,
    lat: 22.72,
    divisionBn: 'খুলনা, সাতক্ষীরা ও সুন্দরবন উপকূল',
    divisionEn: 'Khulna, Satkhira & Sundarbans Coast',
    cornerTagBn: 'দক্ষিণ-পশ্চিম উপকূলীয় প্রান্ত',
    cornerTagEn: 'South-West Mangrove Coast',
    programsBn: 'প্রতিবন্ধী ভাতা (৩৮ লক্ষ জন ও DIS জরিপ), জটিল রোগী চিকিৎসা অনুদান (১ লক্ষ টাকা)',
    programsEn: 'Disability Allowance (3.8M & DIS), Critical Illness Grants (BDT 100k)',
    reachMetricBn: 'উপকূল ও প্রতিবন্ধী সেবা কেন্দ্র',
    reachMetricEn: 'Coastal & Disability Service Hubs',
    accentHex: 0x0d9488,
    accentCss: '#0D9488',
    heightWeight: 0.98,
  },
  {
    id: 'rajshahi-west',
    lon: 88.58,
    lat: 24.42,
    divisionBn: 'রাজশাহী ও চাঁপাইনবাবগঞ্জ (পশ্চিম প্রান্ত)',
    divisionEn: 'Rajshahi & Chapainawabganj (Western Border)',
    cornerTagBn: 'বরেন্দ্র ও পশ্চিম সীমান্ত অঞ্চল',
    cornerTagEn: 'Barind & Western Frontier',
    programsBn: 'দক্ষতা উন্নয়ন প্রশিক্ষণ (৮০ কেন্দ্র), মাতৃকেন্দ্র (RMC) ও হিজড়া/বেদে জনগোষ্ঠী কল্যাণ',
    programsEn: 'Youth Skill Training (80 Centers), RMC & Marginalized Livelihoods',
    reachMetricBn: 'বরেন্দ্র ও সীমান্ত উপজেলা',
    reachMetricEn: 'Barind & Western Upazilas',
    accentHex: 0x16a34a,
    accentCss: '#16834A',
    heightWeight: 0.94,
  },
  {
    id: 'mymensingh-north',
    lon: 90.40,
    lat: 24.75,
    divisionBn: 'ময়মনসিংহ ও শেরপুর (উত্তর-মধ্যাঞ্চল)',
    divisionEn: 'Mymensingh & Sherpur (North-Central)',
    cornerTagBn: 'গারো পাহাড় পাদদেশ ও ব্রহ্মপুত্র অববাহিকা',
    cornerTagEn: 'Garo Foothills & Brahmaputra Basin',
    programsBn: 'ক্যাপিটেশন গ্রান্টপ্রাপ্ত ৪,২০৯টি এতিমখানা সহায়তা, শহর সমাজসেবা (UCD) ও পুনর্বাসন',
    programsEn: 'Orphanage Grants (4,209 centers), Urban Community Dev (UCD) & Rehab',
    reachMetricBn: 'গারো পাদদেশ ও জেলা পর্যায়ে সেবা',
    reachMetricEn: 'Foothill & District Outreach',
    accentHex: 0x059669,
    accentCss: '#059669',
    heightWeight: 0.9,
  },
];
