import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  CheckCircle2,
  FileCheck2,
  Printer,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useApp } from '../../context/AppContext';
import { db } from '../../lib/firebase';
import {
  ApplicationFormDetails,
  BLUEPRINT_CONSTRAINTS,
  CitizenDocumentMeta,
} from '../../types/dss';
import { ErrorAlert } from '../../components/ui/StateDisplay';
import { ApplicationFormDetailsView } from '../../components/ui/ApplicationFormDetailsView';
import { readApiErrorMessage } from '../../lib/http';

const DIVISIONS = [
  'Dhaka',
  'Chattogram',
  'Rajshahi',
  'Khulna',
  'Sylhet',
  'Rangpur',
  'Barishal',
  'Mymensingh',
];

function normalizeBnDigits(raw: string): string {
  return raw.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
}

function computeAgeYears(dob: string): number | undefined {
  if (!dob) return undefined;
  const parsed = new Date(`${dob}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return undefined;
  const today = new Date();
  let age = today.getFullYear() - parsed.getFullYear();
  const m = today.getMonth() - parsed.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < parsed.getDate())) {
    age -= 1;
  }
  return age >= 0 && age <= 130 ? age : undefined;
}

export function ApplyPage() {
  const {
    lang,
    user,
    adminSession,
    invalidateAdminSession,
    signInWithGoogle,
    authBusy,
    getUserAuthHeaders,
    servicesList,
    officesList,
  } = useApp();
  const [searchParams] = useSearchParams();
  const activeOffices = officesList.filter((o) => o.isActive !== false);
  const bn = lang === 'bn';

  // Section 1: Service & Office
  const [serviceId, setServiceId] = useState(
    searchParams.get('service') || servicesList[0]?.serviceId || 'srv-old-age'
  );
  const [officeId, setOfficeId] = useState(
    activeOffices.find((o) => o.level !== 'headquarters')?.officeId ||
      activeOffices[0]?.officeId ||
      'off-dhaka-metro'
  );

  // Section 2: Personal Information
  const [applicantName, setApplicantName] = useState(user?.displayName || '');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [spouseName, setSpouseName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<ApplicationFormDetails['gender']>('male');
  const [religion, setReligion] = useState<ApplicationFormDetails['religion']>('islam');
  const [maritalStatus, setMaritalStatus] =
    useState<ApplicationFormDetails['maritalStatus']>('married');

  // Section 3: Identity & Contact
  const [identityType, setIdentityType] =
    useState<ApplicationFormDetails['identityType']>('nid');
  const [nidOrBirthReg, setNidOrBirthReg] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [nomineeName, setNomineeName] = useState('');
  const [nomineeRelation, setNomineeRelation] = useState('');

  // Section 4: Present & Permanent Address
  const [division, setDivision] = useState('Dhaka');
  const [district, setDistrict] = useState('Dhaka');
  const [upazilaThana, setUpazilaThana] = useState('');
  const [unionWard, setUnionWard] = useState('');
  const [villageHouse, setVillageHouse] = useState('');
  const [postOfficeCode, setPostOfficeCode] = useState('');
  const [sameAsPresent, setSameAsPresent] = useState(true);
  const [permanentAddress, setPermanentAddress] = useState('');

  // Section 5: Socio-Economic & Eligibility
  const [occupation, setOccupation] = useState('');
  const [monthlyIncome, setMonthlyIncome] = useState('0');
  const [familyMembers, setFamilyMembers] = useState('4');
  const [housingLandStatus, setHousingLandStatus] =
    useState<ApplicationFormDetails['housingLandStatus']>('own');
  const [otherGovtAllowance, setOtherGovtAllowance] = useState(false);
  const [disabilityCardNo, setDisabilityCardNo] = useState('');

  // Section 6: G2P Payment Information
  const [paymentMethod, setPaymentMethod] =
    useState<ApplicationFormDetails['paymentMethod']>('bkash');
  const [accountNumber, setAccountNumber] = useState('');
  const [bankNameBranch, setBankNameBranch] = useState('');

  // Section 7: Supporting Document Filenames
  const [nidDocName, setNidDocName] = useState('');
  const [photoDocName, setPhotoDocName] = useState('');
  const [supportingDocName, setSupportingDocName] = useState('');

  // Section 8: Remarks & Declaration
  const [remarks, setRemarks] = useState('');
  const [declarationAccepted, setDeclarationAccepted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<{
    trackingCode: string;
    applicantName: string;
    serviceTitle: string;
    officeTitle: string;
    division: string;
    district: string;
    formDetails: ApplicationFormDetails;
  } | null>(null);

  const computedAge = useMemo(() => computeAgeYears(dateOfBirth), [dateOfBirth]);

  const presentAddressJoined = useMemo(
    () =>
      [villageHouse.trim(), unionWard.trim(), upazilaThana.trim(), district.trim(), division.trim()]
        .filter(Boolean)
        .join(', '),
    [villageHouse, unionWard, upazilaThana, district, division]
  );

  useEffect(() => {
    if (sameAsPresent) {
      setPermanentAddress(presentAddressJoined);
    }
  }, [sameAsPresent, presentAddressJoined]);

  useEffect(() => {
    const paramService = searchParams.get('service');
    if (paramService && servicesList.some((s) => s.serviceId === paramService)) {
      setServiceId(paramService);
    }
  }, [searchParams, servicesList]);

  useEffect(() => {
    if (
      servicesList.length > 0 &&
      !servicesList.some((s) => s.serviceId === serviceId)
    ) {
      setServiceId(servicesList[0].serviceId);
    }
  }, [servicesList, serviceId]);

  useEffect(() => {
    if (errorMsg) {
      errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [errorMsg]);

  useEffect(() => {
    if (
      activeOffices.length > 0 &&
      !activeOffices.some((o) => o.officeId === officeId)
    ) {
      setOfficeId(
        activeOffices.find((o) => o.level !== 'headquarters')?.officeId ||
          activeOffices[0].officeId
      );
    }
  }, [activeOffices, officeId]);

  useEffect(() => {
    if (!user) return;
    if (user.displayName) {
      setApplicantName((prev) => prev || user.displayName || '');
    }
    if (user.email) {
      setEmail((prev) => prev || user.email || '');
    }
    let cancelled = false;
    // Prefill saved profile/private details without overwriting active user edits
    Promise.all([
      getDoc(doc(db, 'users', user.uid)).catch(() => null),
      getDoc(doc(db, 'users', user.uid, 'private', 'details')).catch(() => null),
    ]).then(([uSnap, pSnap]) => {
      if (cancelled) return;
      if (uSnap?.exists()) {
        const u = uSnap.data();
        if (u.division) setDivision((prev) => (prev === 'Dhaka' ? String(u.division) : prev));
        if (u.district) setDistrict((prev) => (prev === 'Dhaka' ? String(u.district) : prev));
      }
      if (pSnap?.exists()) {
        const p = pSnap.data();
        if (p.phone) setMobileNumber((prev) => prev || String(p.phone));
        if (p.demoNidRef) setNidOrBirthReg((prev) => prev || String(p.demoNidRef));
        if (p.email) setEmail((prev) => prev || String(p.email));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!user && !adminSession) {
      setErrorMsg(
        bn
          ? 'আবেদন জমা দেওয়ার জন্য অনুগ্রহ করে প্রথমে Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।'
          : 'Please sign in with Google before submitting an application.'
      );
      return;
    }

    const cleanName = applicantName.trim();
    const cleanFather = fatherName.trim();
    const cleanMother = motherName.trim();
    const cleanNid = normalizeBnDigits(nidOrBirthReg).trim().replace(/\s+/g, '');
    const normalizedMobile = normalizeBnDigits(mobileNumber).trim().replace(/[\s-]/g, '');
    const cleanMobile = /^(?:\+?88)(01[3-9]\d{8})$/.test(normalizedMobile)
      ? normalizedMobile.replace(/^(?:\+?88)/, '')
      : normalizedMobile;
    const cleanUpazila = upazilaThana.trim();
    const cleanUnion = unionWard.trim();
    const cleanVillage = villageHouse.trim();
    const cleanPermanent = (sameAsPresent ? presentAddressJoined : permanentAddress).trim();
    const cleanOccupation = occupation.trim();
    const cleanAccount = normalizeBnDigits(accountNumber).trim();
    const cleanRemarks = remarks.trim().slice(0, BLUEPRINT_CONSTRAINTS.remarks.max);

    if (
      cleanName.length < BLUEPRINT_CONSTRAINTS.displayName.min ||
      cleanName.length > BLUEPRINT_CONSTRAINTS.displayName.max
    ) {
      setErrorMsg(
        bn
          ? 'আবেদনকারীর পূর্ণ নাম ২ থেকে ১০০ অক্ষরের মধ্যে হতে হবে।'
          : 'Applicant name must be between 2 and 100 characters.'
      );
      return;
    }

    if (cleanFather.length < 2 || cleanMother.length < 2) {
      setErrorMsg(
        bn
          ? 'পিতার নাম এবং মাতার নাম সঠিকভাবে পূরণ করুন।'
          : 'Please enter valid father and mother names.'
      );
      return;
    }

    if (!dateOfBirth) {
      setErrorMsg(bn ? 'জন্ম তারিখ নির্বাচন করুন।' : 'Please select date of birth.');
      return;
    }

    if (!BLUEPRINT_CONSTRAINTS.nidPattern.test(cleanNid)) {
      setErrorMsg(
        bn
          ? 'এনআইডি বা জন্ম নিবন্ধন নম্বর অবশ্যই ১০, ১৩ অথবা ১৭ সংখ্যার ইংরেজি অঙ্ক হতে হবে।'
          : 'NID or Birth Registration number must be 10, 13, or 17 digits.'
      );
      return;
    }

    if (!BLUEPRINT_CONSTRAINTS.bdMobilePattern.test(cleanMobile)) {
      setErrorMsg(
        bn
          ? 'সঠিক ১১ সংখ্যার বাংলাদেশী মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।'
          : 'Please enter a valid 11-digit Bangladesh mobile number (e.g. 017XXXXXXXX).'
      );
      return;
    }

    if (!cleanUpazila || !cleanUnion || !cleanVillage || !cleanPermanent) {
      setErrorMsg(
        bn
          ? 'উপজেলা/থানা, ইউনিয়ন/ওয়ার্ড, গ্রাম/বাসা এবং স্থায়ী ঠিকানা সম্পূর্ণ পূরণ করুন।'
          : 'Please complete all present and permanent address fields.'
      );
      return;
    }

    const incomeNum = Number(normalizeBnDigits(monthlyIncome));
    const membersNum = Number(normalizeBnDigits(familyMembers));
    if (!cleanOccupation || !Number.isFinite(incomeNum) || incomeNum < 0 || !Number.isFinite(membersNum) || membersNum < 1) {
      setErrorMsg(
        bn
          ? 'পেশা, মাসিক আয় এবং পরিবারের সদস্য সংখ্যা সঠিকভাবে লিখুন।'
          : 'Please provide valid occupation, monthly income, and family member count.'
      );
      return;
    }

    if (cleanAccount.length < 5) {
      setErrorMsg(
        bn
          ? 'অর্থ গ্রহণের জন্য সঠিক মোবাইল ব্যাংকিং বা ব্যাংক অ্যাকাউন্ট নম্বর দিন।'
          : 'Please enter a valid payment or bank account number.'
      );
      return;
    }

    if (!declarationAccepted) {
      setErrorMsg(
        bn
          ? 'আবেদন জমা দেওয়ার আগে অঙ্গীকারনামায় টিক চিহ্ন দিন।'
          : 'Please accept the official applicant declaration before submitting.'
      );
      return;
    }

    const formDetails: ApplicationFormDetails = {
      fatherName: cleanFather,
      motherName: cleanMother,
      ...(spouseName.trim() ? { spouseName: spouseName.trim().slice(0, 100) } : {}),
      dateOfBirth,
      ...(computedAge !== undefined ? { ageYears: computedAge } : {}),
      gender,
      religion,
      maritalStatus,
      identityType,
      nidOrBirthReg: cleanNid,
      mobileNumber: cleanMobile,
      ...(email.trim() ? { email: email.trim().slice(0, 150) } : {}),
      ...(nomineeName.trim() ? { nomineeName: nomineeName.trim().slice(0, 100) } : {}),
      ...(nomineeRelation.trim() ? { nomineeRelation: nomineeRelation.trim().slice(0, 60) } : {}),
      upazilaThana: cleanUpazila.slice(0, 80),
      unionWard: cleanUnion.slice(0, 80),
      villageHouse: cleanVillage.slice(0, 160),
      ...(postOfficeCode.trim() ? { postOfficeCode: postOfficeCode.trim().slice(0, 20) } : {}),
      sameAsPresent,
      permanentAddress: cleanPermanent.slice(0, 240),
      occupation: cleanOccupation.slice(0, 80),
      monthlyIncome: Math.round(incomeNum),
      familyMembers: Math.round(membersNum),
      housingLandStatus,
      otherGovtAllowance,
      ...(disabilityCardNo.trim()
        ? { disabilityCardNo: disabilityCardNo.trim().slice(0, 40) }
        : {}),
      paymentMethod,
      accountNumber: cleanAccount.slice(0, 40),
      ...(bankNameBranch.trim()
        ? { bankNameBranch: bankNameBranch.trim().slice(0, 120) }
        : {}),
      ...(nidDocName.trim() ? { nidDocName: nidDocName.trim().slice(0, 120) } : {}),
      ...(photoDocName.trim() ? { photoDocName: photoDocName.trim().slice(0, 120) } : {}),
      ...(supportingDocName.trim()
        ? { supportingDocName: supportingDocName.trim().slice(0, 120) }
        : {}),
      declarationAccepted: true,
    };

    setSubmitting(true);
    const appId = `app-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const trackingCode = `DSS-${new Date().getFullYear()}-${String(
      Math.floor(100000 + Math.random() * 900000)
    )}`;

    try {
      const headers = await getUserAuthHeaders();
      const resp = await fetch('/api/applications', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify({
          applicationId: appId,
          trackingCode,
          serviceId,
          officeId,
          applicantName: cleanName,
          division: division.trim(),
          district: district.trim(),
          remarks: cleanRemarks || (bn ? 'অনলাইন সরকারি আবেদনপত্র' : 'Online government application submission'),
          formDetails,
        }),
      });
      if (!resp.ok) {
        if (resp.status === 401 && adminSession) {
          invalidateAdminSession('Session expired. Please sign in again.');
        }
        throw new Error(await readApiErrorMessage(resp, 'Failed to save application.'));
      }

      let firestoreAppSaved = false;
      if (user) {
        try {
          await setDoc(doc(db, 'applications', appId), {
            applicationId: appId,
            trackingCode,
            applicantUid: user.uid,
            serviceId,
            officeId,
            applicantName: cleanName,
            division: division.trim(),
            district: district.trim(),
            status: 'submitted',
            remarks: cleanRemarks || 'Online government application submission',
            formDetails,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          firestoreAppSaved = true;
        } catch {
          firestoreAppSaved = false;
        }
      }

      // Register document metadata references cleanly
      const docAttachments: { docType: CitizenDocumentMeta['docType']; fileName: string }[] = [];
      if (formDetails.nidDocName && formDetails.nidDocName.length >= 3) {
        docAttachments.push({
          docType: identityType === 'nid' ? 'nid_copy' : 'birth_cert',
          fileName: formDetails.nidDocName,
        });
      }
      if (formDetails.photoDocName && formDetails.photoDocName.length >= 3) {
        docAttachments.push({ docType: 'photo', fileName: formDetails.photoDocName });
      }
      if (formDetails.supportingDocName && formDetails.supportingDocName.length >= 3) {
        docAttachments.push({ docType: 'income_cert', fileName: formDetails.supportingDocName });
      }

      for (let i = 0; i < docAttachments.length; i++) {
        const att = docAttachments[i];
        const docId = `doc-${Date.now()}-${i}-${Math.floor(Math.random() * 1000)}`;
        await fetch('/api/documents', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            documentId: docId,
            applicationId: appId,
            docType: att.docType,
            fileName: att.fileName,
          }),
        }).catch(() => undefined);

        if (user && firestoreAppSaved) {
          await setDoc(doc(db, 'documents', docId), {
            documentId: docId,
            ownerUid: user.uid,
            applicationId: appId,
            docType: att.docType,
            fileName: att.fileName,
            verifiedStatus: 'pending',
            createdAt: serverTimestamp(),
          }).catch(() => undefined);
        }
      }

      const srv = servicesList.find((s) => s.serviceId === serviceId);
      const off = activeOffices.find((o) => o.officeId === officeId);
      setSubmittedRecord({
        trackingCode,
        applicantName: cleanName,
        serviceTitle: srv ? (bn ? srv.titleBn : srv.titleEn) : serviceId,
        officeTitle: off ? (bn ? off.nameBn : off.nameEn) : officeId,
        division: division.trim(),
        district: district.trim(),
        formDetails,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to submit application.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="bg-white border border-emerald-900/10 rounded-2xl p-8 space-y-3">
        <p className="text-xs font-semibold text-[#16834A]">
          {bn
            ? 'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার · সমাজসেবা অধিদপ্তর (অনলাইন আবেদন ফরম)'
            : 'Government Service Intake Form · Department of Social Services'}
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#263B30]">
          {bn
            ? 'সামাজিক নিরাপত্তা ও ভাতা কর্মসূচির পূর্ণাঙ্গ আবেদনপত্র'
            : 'Official Social Security & Allowance Application Form'}
        </h1>
        <p className="text-sm text-[#263B30]/75 leading-relaxed">
          {bn
            ? 'তারকাচিহ্নিত (*) সকল ঘর সঠিকভাবে পূরণ করুন। জাতীয় পরিচয়পত্র / জন্ম নিবন্ধন, স্থায়ী ঠিকানা এবং জিটুপি (G2P) ভাতা গ্রহণের অ্যাকাউন্ট তথ্য যাচাইপূর্বক আবেদন জমা দিন।'
            : 'Complete all mandatory (*) fields accurately including NID/Birth Registration, permanent address, socio-economic status, and G2P payment account information.'}
        </p>
      </div>

      {!user && !adminSession && (
        <div className="bg-[#FFF3CD] border border-amber-900/15 rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-[#854D0E] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              <span>
                {bn
                  ? 'নিরাপদ আবেদন দাখিলের জন্য সাইন-ইন প্রয়োজন'
                  : 'Verified Sign-In Required for Live Submission'}
              </span>
            </h2>
            <p className="text-xs text-[#854D0E]/90">
              {bn
                ? 'আপনার পরিচয় যাচাই করে নিরাপদে আবেদনপত্র সংরক্ষণের জন্য অনুগ্রহ করে সাইন-ইন করুন।'
                : 'Security rules require a verified Google account to bind ownership to your application.'}
            </p>
          </div>
          <button
            type="button"
            disabled={authBusy}
            onClick={signInWithGoogle}
            className="px-4 py-2.5 rounded-lg bg-[#16834A] text-white text-xs font-semibold hover:bg-[#126B3C] transition-colors whitespace-nowrap shrink-0"
          >
            {bn ? 'Google দিয়ে সাইন-ইন' : 'Sign in with Google'}
          </button>
        </div>
      )}

      {submittedRecord ? (
        <div className="bg-white border border-emerald-900/15 rounded-2xl p-8 space-y-6">
          <div className="bg-[#EAF5EE] border border-emerald-900/10 rounded-xl p-6 space-y-3">
            <div className="flex items-center gap-2.5 text-[#16834A]">
              <CheckCircle2 className="w-6 h-6" />
              <h2 className="text-xl font-bold text-[#263B30]">
                {bn ? 'সরকারি আবেদনপত্র সফলভাবে গৃহীত হয়েছে' : 'Application Submitted Successfully'}
              </h2>
            </div>
            <p className="text-sm text-[#263B30]/80">
              {bn
                ? 'আপনার আবেদন ট্র্যাকিং নম্বর সংরক্ষণ করুন। এই নম্বরের মাধ্যমে আবেদনের অগ্রগতি যাচাই করা যাবে:'
                : 'Save your application tracking code to check status updates:'}
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <div className="bg-white border border-emerald-900/15 rounded-xl px-5 py-3 font-mono text-lg font-bold text-[#16834A] tabular-nums">
                {submittedRecord.trackingCode}
              </div>
              <div className="text-xs text-[#263B30]/75 space-y-0.5">
                <div>
                  <span className="font-semibold">{bn ? 'আবেদনকারী:' : 'Applicant:'}</span>{' '}
                  {submittedRecord.applicantName}
                </div>
                <div>
                  <span className="font-semibold">{bn ? 'সেবা:' : 'Program:'}</span>{' '}
                  {submittedRecord.serviceTitle}
                </div>
                <div>
                  <span className="font-semibold">{bn ? 'কার্যালয়:' : 'Office:'}</span>{' '}
                  {submittedRecord.officeTitle}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-bold text-[#263B30]">
              {bn ? 'জমাকৃত আবেদনপত্রের সারসংক্ষেপ' : 'Submitted Application Summary'}
            </h3>
            <ApplicationFormDetailsView
              details={submittedRecord.formDetails}
              lang={lang}
              division={submittedRecord.division}
              district={submittedRecord.district}
            />
          </div>

          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-emerald-900/15 text-sm font-semibold text-[#263B30] hover:bg-[#EAF5EE]"
            >
              <Printer className="w-4 h-4" />
              <span>{bn ? 'আবেদন কপি প্রিন্ট করুন' : 'Print Receipt'}</span>
            </button>
            <Link
              to="/dashboard/citizen"
              className="px-4 py-2 rounded-lg bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C]"
            >
              {bn ? 'নাগরিক ড্যাশবোর্ডে দেখুন' : 'View in Citizen Dashboard'}
            </Link>
            <button
              type="button"
              onClick={() => setSubmittedRecord(null)}
              className="px-4 py-2 rounded-lg bg-white border border-emerald-900/15 text-sm font-semibold text-[#263B30]"
            >
              {bn ? 'নতুন আবেদন' : 'Submit Another'}
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-emerald-900/10 rounded-2xl p-6 sm:p-8 space-y-8"
        >
          {errorMsg && <ErrorAlert message={errorMsg} />}

          {/* ১. সেবা ও সংশ্লিষ্ট কার্যালয় */}
          <section className="space-y-4">
            <h2 className="text-base font-bold text-[#263B30] border-b border-emerald-900/10 pb-2">
              {bn ? '১. সেবা ও সংশ্লিষ্ট কার্যালয় নির্বাচন' : '1. Program & Assigned DSS Office'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label htmlFor="apply-service" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'সেবা / ভাতার নাম *' : 'Service / Allowance Program *'}
                </label>
                <select
                  id="apply-service"
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm bg-white focus:border-[#16834A] outline-none"
                >
                  {servicesList.map((srv) => (
                    <option key={srv.serviceId} value={srv.serviceId}>
                      {bn ? srv.titleBn : srv.titleEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-office" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'উপজেলা / শহর সমাজসেবা কার্যালয় *' : 'Assigned DSS Office *'}
                </label>
                <select
                  id="apply-office"
                  value={officeId}
                  onChange={(e) => setOfficeId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm bg-white focus:border-[#16834A] outline-none"
                >
                  {activeOffices.map((off) => (
                    <option key={off.officeId} value={off.officeId}>
                      {bn ? off.nameBn : off.nameEn}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* ২. ব্যক্তিগত তথ্য */}
          <section className="space-y-4">
            <h2 className="text-base font-bold text-[#263B30] border-b border-emerald-900/10 pb-2">
              {bn ? '২. আবেদনকারীর ব্যক্তিগত তথ্য' : '2. Personal Details'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              <div className="space-y-1.5">
                <label htmlFor="apply-name" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'আবেদনকারীর পূর্ণ নাম (এনআইডি অনুযায়ী) *' : 'Applicant Full Name *'}
                </label>
                <input
                  id="apply-name"
                  type="text"
                  required
                  maxLength={BLUEPRINT_CONSTRAINTS.displayName.max}
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  placeholder={bn ? 'যেমন: মো. আব্দুল করিম' : 'e.g. Md. Abdul Karim'}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-father" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'পিতার নাম *' : "Father's Name *"}
                </label>
                <input
                  id="apply-father"
                  type="text"
                  required
                  maxLength={100}
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  placeholder={bn ? 'পিতার পূর্ণ নাম' : "Father's full name"}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-mother" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'মাতার নাম *' : "Mother's Name *"}
                </label>
                <input
                  id="apply-mother"
                  type="text"
                  required
                  maxLength={100}
                  value={motherName}
                  onChange={(e) => setMotherName(e.target.value)}
                  placeholder={bn ? 'মাতার পূর্ণ নাম' : "Mother's full name"}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-spouse" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'স্বামী / স্ত্রীর নাম (প্রযোজ্য ক্ষেত্রে)' : "Spouse's Name (Optional)"}
                </label>
                <input
                  id="apply-spouse"
                  type="text"
                  maxLength={100}
                  value={spouseName}
                  onChange={(e) => setSpouseName(e.target.value)}
                  placeholder={bn ? 'বিবাহিত হলে লিখুন' : 'If applicable'}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-dob" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'জন্ম তারিখ *' : 'Date of Birth *'}
                  {computedAge !== undefined && (
                    <span className="ml-2 text-[#16834A] font-mono">
                      ({computedAge} {bn ? 'বছর' : 'yrs'})
                    </span>
                  )}
                </label>
                <input
                  id="apply-dob"
                  type="date"
                  required
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-gender" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'লিঙ্গ *' : 'Gender *'}
                </label>
                <select
                  id="apply-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as ApplicationFormDetails['gender'])}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm bg-white focus:border-[#16834A] outline-none"
                >
                  <option value="male">{bn ? 'পুরুষ' : 'Male'}</option>
                  <option value="female">{bn ? 'মহিলা' : 'Female'}</option>
                  <option value="other">{bn ? 'হিজড়া / অন্যান্য' : 'Third Gender / Other'}</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-religion" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'ধর্ম *' : 'Religion *'}
                </label>
                <select
                  id="apply-religion"
                  value={religion}
                  onChange={(e) =>
                    setReligion(e.target.value as ApplicationFormDetails['religion'])
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm bg-white focus:border-[#16834A] outline-none"
                >
                  <option value="islam">{bn ? 'ইসলাম' : 'Islam'}</option>
                  <option value="hindu">{bn ? 'হিন্দু' : 'Hindu'}</option>
                  <option value="buddhist">{bn ? 'বৌদ্ধ' : 'Buddhist'}</option>
                  <option value="christian">{bn ? 'খ্রিস্টান' : 'Christian'}</option>
                  <option value="other">{bn ? 'অন্যান্য' : 'Other'}</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-marital" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'বৈবাহিক অবস্থা *' : 'Marital Status *'}
                </label>
                <select
                  id="apply-marital"
                  value={maritalStatus}
                  onChange={(e) =>
                    setMaritalStatus(e.target.value as ApplicationFormDetails['maritalStatus'])
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm bg-white focus:border-[#16834A] outline-none"
                >
                  <option value="married">{bn ? 'বিবাহিত' : 'Married'}</option>
                  <option value="unmarried">{bn ? 'অবিবাহিত' : 'Unmarried'}</option>
                  <option value="widowed">{bn ? 'বিধবা / বিপত্নীক' : 'Widowed'}</option>
                  <option value="divorced">
                    {bn ? 'তালাকপ্রাপ্ত / স্বামী পরিত্যক্তা' : 'Divorced / Abandoned'}
                  </option>
                  <option value="destitute">{bn ? 'দুস্থ / নিঃস্ব' : 'Destitute'}</option>
                </select>
              </div>
            </div>
          </section>

          {/* ৩. পরিচয়পত্র ও যোগাযোগ */}
          <section className="space-y-4">
            <h2 className="text-base font-bold text-[#263B30] border-b border-emerald-900/10 pb-2">
              {bn ? '৩. জাতীয় পরিচয়পত্র ও যোগাযোগের তথ্য' : '3. Identity & Contact Information'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              <div className="space-y-1.5">
                <label htmlFor="apply-idtype" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'পরিচয়পত্রের ধরন *' : 'Identity Document Type *'}
                </label>
                <select
                  id="apply-idtype"
                  value={identityType}
                  onChange={(e) =>
                    setIdentityType(e.target.value as ApplicationFormDetails['identityType'])
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm bg-white focus:border-[#16834A] outline-none"
                >
                  <option value="nid">{bn ? 'জাতীয় পরিচয়পত্র (NID)' : 'National ID (NID)'}</option>
                  <option value="birth_reg">{bn ? 'জন্ম নিবন্ধন সনদ' : 'Birth Registration'}</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-nid" className="block text-xs font-semibold text-[#263B30]">
                  {identityType === 'nid'
                    ? bn
                      ? 'এনআইডি নম্বর (১০/১৩/১৭ সংখ্যা) *'
                      : 'NID Number (10/13/17 digits) *'
                    : bn
                      ? 'জন্ম নিবন্ধন নম্বর (১৭ সংখ্যা) *'
                      : 'Birth Registration Number (17 digits) *'}
                </label>
                <input
                  id="apply-nid"
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={20}
                  value={nidOrBirthReg}
                  onChange={(e) => setNidOrBirthReg(e.target.value)}
                  placeholder="19901234567890123"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm font-mono focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-mobile" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'সক্রিয় মোবাইল নম্বর (১১ সংখ্যা) *' : 'Mobile Number (11 digits) *'}
                </label>
                <input
                  id="apply-mobile"
                  type="tel"
                  required
                  maxLength={16}
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm font-mono focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-email" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'ইমেইল (ঐচ্ছিক)' : 'Email Address (Optional)'}
                </label>
                <input
                  id="apply-email"
                  type="email"
                  maxLength={150}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="citizen@example.com"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-nominee" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'নমিনি / আইনগত অভিভাবকের নাম' : 'Nominee / Legal Guardian Name'}
                </label>
                <input
                  id="apply-nominee"
                  type="text"
                  maxLength={100}
                  value={nomineeName}
                  onChange={(e) => setNomineeName(e.target.value)}
                  placeholder={bn ? 'নমিনির পূর্ণ নাম' : 'Nominee full name'}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-nominee-rel" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'নমিনির সাথে সম্পর্ক' : 'Relation with Nominee'}
                </label>
                <input
                  id="apply-nominee-rel"
                  type="text"
                  maxLength={60}
                  value={nomineeRelation}
                  onChange={(e) => setNomineeRelation(e.target.value)}
                  placeholder={bn ? 'যেমন: পুত্র / কন্যা / স্ত্রী' : 'e.g. Son / Daughter / Spouse'}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>
            </div>
          </section>

          {/* ৪. বর্তমান ও স্থায়ী ঠিকানা */}
          <section className="space-y-4">
            <h2 className="text-base font-bold text-[#263B30] border-b border-emerald-900/10 pb-2">
              {bn ? '৪. বর্তমান ও স্থায়ী ঠিকানা' : '4. Present & Permanent Address'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              <div className="space-y-1.5">
                <label htmlFor="apply-division" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'বিভাগ *' : 'Division *'}
                </label>
                <select
                  id="apply-division"
                  value={division}
                  onChange={(e) => setDivision(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm bg-white focus:border-[#16834A] outline-none"
                >
                  {DIVISIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-district" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'জেলা *' : 'District *'}
                </label>
                <input
                  id="apply-district"
                  type="text"
                  required
                  maxLength={60}
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-upazila" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'উপজেলা / থানা / সিটি কর্পোরেশন *' : 'Upazila / Thana *'}
                </label>
                <input
                  id="apply-upazila"
                  type="text"
                  required
                  maxLength={80}
                  value={upazilaThana}
                  onChange={(e) => setUpazilaThana(e.target.value)}
                  placeholder={bn ? 'যেমন: সাভার / মিরপুর' : 'e.g. Savar / Mirpur'}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-union" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'ইউনিয়ন / পৌরসভা / ওয়ার্ড নং *' : 'Union / Municipality / Ward No. *'}
                </label>
                <input
                  id="apply-union"
                  type="text"
                  required
                  maxLength={80}
                  value={unionWard}
                  onChange={(e) => setUnionWard(e.target.value)}
                  placeholder={bn ? 'যেমন: ওয়ার্ড-০৪ / আমিনবাজার' : 'e.g. Ward-04'}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-village" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'গ্রাম / মহল্লা / বাসা ও সড়ক *' : 'Village / Area / House & Road *'}
                </label>
                <input
                  id="apply-village"
                  type="text"
                  required
                  maxLength={160}
                  value={villageHouse}
                  onChange={(e) => setVillageHouse(e.target.value)}
                  placeholder={bn ? 'গ্রাম বা বাসা নং, সড়ক' : 'Village or House & Road'}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-postcode" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'ডাকঘর ও পোস্ট কোড (ঐচ্ছিক)' : 'Post Office & Code (Optional)'}
                </label>
                <input
                  id="apply-postcode"
                  type="text"
                  maxLength={20}
                  value={postOfficeCode}
                  onChange={(e) => setPostOfficeCode(e.target.value)}
                  placeholder="1207"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#263B30] cursor-pointer">
                <input
                  type="checkbox"
                  checked={sameAsPresent}
                  onChange={(e) => setSameAsPresent(e.target.checked)}
                  className="w-4 h-4 accent-[#16834A] rounded"
                />
                <span>
                  {bn ? 'স্থায়ী ঠিকানা ও বর্তমান ঠিকানা একই' : 'Permanent address is the same as present address'}
                </span>
              </label>

              <div className="space-y-1.5">
                <label htmlFor="apply-permanent" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'স্থায়ী ঠিকানা *' : 'Permanent Address *'}
                </label>
                <input
                  id="apply-permanent"
                  type="text"
                  required
                  disabled={sameAsPresent}
                  maxLength={240}
                  value={permanentAddress}
                  onChange={(e) => setPermanentAddress(e.target.value)}
                  placeholder={bn ? 'পূর্ণ স্থায়ী ঠিকানা লিখুন' : 'Full permanent address'}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none disabled:bg-[#F7FAF8]"
                />
              </div>
            </div>
          </section>

          {/* ৫. আর্থ-সামাজিক ও যোগ্যতা */}
          <section className="space-y-4">
            <h2 className="text-base font-bold text-[#263B30] border-b border-emerald-900/10 pb-2">
              {bn ? '৫. আর্থ-সামাজিক অবস্থা ও ভাতার যোগ্যতা' : '5. Socio-Economic & Eligibility Info'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              <div className="space-y-1.5">
                <label htmlFor="apply-occupation" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'পেশা *' : 'Occupation *'}
                </label>
                <input
                  id="apply-occupation"
                  type="text"
                  required
                  maxLength={80}
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  placeholder={bn ? 'যেমন: কর্মহীন / দিনমজুর / গৃহিণী' : 'e.g. Retired / Day Laborer'}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-income" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'আবেদনকারীর গড় মাসিক আয় (টাকা) *' : 'Monthly Income (BDT) *'}
                </label>
                <input
                  id="apply-income"
                  type="number"
                  required
                  min={0}
                  max={10000000}
                  value={monthlyIncome}
                  onChange={(e) => setMonthlyIncome(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm font-mono focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-family" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'পরিবারের মোট সদস্য সংখ্যা *' : 'Family Members Count *'}
                </label>
                <input
                  id="apply-family"
                  type="number"
                  required
                  min={1}
                  max={50}
                  value={familyMembers}
                  onChange={(e) => setFamilyMembers(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm font-mono focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-housing" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'বাসস্থান ও জমির মালিকানা *' : 'Housing & Land Status *'}
                </label>
                <select
                  id="apply-housing"
                  value={housingLandStatus}
                  onChange={(e) =>
                    setHousingLandStatus(
                      e.target.value as ApplicationFormDetails['housingLandStatus']
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm bg-white focus:border-[#16834A] outline-none"
                >
                  <option value="own">{bn ? 'নিজস্ব বাড়ি/জমি' : 'Own House/Land'}</option>
                  <option value="rented">{bn ? 'ভাড়া বাড়ি' : 'Rented'}</option>
                  <option value="khas">{bn ? 'খাস জমি / আশ্রয়ণ প্রকল্প' : 'Khas Land / Ashrayan'}</option>
                  <option value="landless">{bn ? 'ভূমিহীন / গৃহহীন' : 'Landless / Homeless'}</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-disability-card" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'সুবর্ণ নাগরিক কার্ড নং (প্রতিবন্ধী ভাতার জন্য)' : 'Suborno Nagorik Card No. (If Disability)'}
                </label>
                <input
                  id="apply-disability-card"
                  type="text"
                  maxLength={40}
                  value={disabilityCardNo}
                  onChange={(e) => setDisabilityCardNo(e.target.value)}
                  placeholder={bn ? 'প্রযোজ্য হলে কার্ড নম্বর' : 'Optional card number'}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm font-mono focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#263B30] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={otherGovtAllowance}
                    onChange={(e) => setOtherGovtAllowance(e.target.checked)}
                    className="w-4 h-4 accent-[#16834A] rounded"
                  />
                  <span>
                    {bn
                      ? 'পূর্বে অন্য কোনো সরকারি ভাতা বা পেনশন পাচ্ছেন?'
                      : 'Currently receiving any other govt allowance?'}
                  </span>
                </label>
              </div>
            </div>
          </section>

          {/* ৬. অর্থ গ্রহণের মাধ্যম (G2P / EFT) */}
          <section className="space-y-4">
            <h2 className="text-base font-bold text-[#263B30] border-b border-emerald-900/10 pb-2">
              {bn ? '৬. ভাতা / অর্থ গ্রহণের মাধ্যম (G2P / EFT)' : '6. Disbursement / Payment Account (G2P)'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className="space-y-1.5">
                <label htmlFor="apply-payment-method" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'মাধ্যমের ধরন *' : 'Payment Method *'}
                </label>
                <select
                  id="apply-payment-method"
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as ApplicationFormDetails['paymentMethod'])
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm bg-white focus:border-[#16834A] outline-none"
                >
                  <option value="bkash">{bn ? 'বিকাশ (bKash)' : 'bKash'}</option>
                  <option value="nagad">{bn ? 'নগদ (Nagad)' : 'Nagad'}</option>
                  <option value="rocket">{bn ? 'রকেট (Rocket)' : 'Rocket'}</option>
                  <option value="upay">{bn ? 'উপায় (Upay)' : 'Upay'}</option>
                  <option value="bank">{bn ? 'তফসিলি ব্যাংক অ্যাকাউন্ট' : 'Bank Account'}</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-account-no" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'মোবাইল ব্যাংকিং / হিসাব নম্বর *' : 'Account / Wallet Number *'}
                </label>
                <input
                  id="apply-account-no"
                  type="text"
                  required
                  maxLength={40}
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder={paymentMethod === 'bank' ? '0011223344556' : '017XXXXXXXX'}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm font-mono focus:border-[#16834A] outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="apply-bank-branch" className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'ব্যাংক ও শাখার নাম (ব্যাংক হলে)' : 'Bank & Branch Name (If Bank)'}
                </label>
                <input
                  id="apply-bank-branch"
                  type="text"
                  maxLength={120}
                  value={bankNameBranch}
                  onChange={(e) => setBankNameBranch(e.target.value)}
                  placeholder={bn ? 'যেমন: সোনালী ব্যাংক, সাভার শাখা' : 'e.g. Sonali Bank, Savar Branch'}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>
            </div>
          </section>

          {/* ৭. সংযুক্ত কাগজপত্র */}
          <section className="space-y-4">
            <h2 className="text-base font-bold text-[#263B30] border-b border-emerald-900/10 pb-2">
              {bn ? '৭. প্রয়োজনীয় কাগজপত্র সংযুক্তি (ফাইল নির্বাচন / রেফারেন্স)' : '7. Supporting Document Attachments'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'এনআইডি / জন্ম সনদের কপি' : 'NID / Birth Cert Copy'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={120}
                    value={nidDocName}
                    onChange={(e) => setNidDocName(e.target.value)}
                    placeholder="nid_front_back.pdf"
                    className="w-full px-3 py-2 rounded-lg border border-emerald-900/20 text-xs focus:border-[#16834A] outline-none"
                  />
                  <label className="cursor-pointer p-2 rounded-lg bg-[#EAF5EE] text-[#16834A] hover:bg-emerald-100 shrink-0" title={bn ? 'ফাইল বাছাই' : 'Choose file'}>
                    <Upload className="w-4 h-4" />
                    <input
                      type="file"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) setNidDocName(file.name.slice(0, 120));
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'পাসপোর্ট সাইজ ছবি' : 'Applicant Photograph'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={120}
                    value={photoDocName}
                    onChange={(e) => setPhotoDocName(e.target.value)}
                    placeholder="applicant_photo.jpg"
                    className="w-full px-3 py-2 rounded-lg border border-emerald-900/20 text-xs focus:border-[#16834A] outline-none"
                  />
                  <label className="cursor-pointer p-2 rounded-lg bg-[#EAF5EE] text-[#16834A] hover:bg-emerald-100 shrink-0" title={bn ? 'ফাইল বাছাই' : 'Choose file'}>
                    <Upload className="w-4 h-4" />
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) setPhotoDocName(file.name.slice(0, 120));
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#263B30]">
                  {bn ? 'চেয়ারম্যান/মেডিকেল/আয় সনদ' : 'Ward / Medical / Income Cert'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={120}
                    value={supportingDocName}
                    onChange={(e) => setSupportingDocName(e.target.value)}
                    placeholder="ward_certificate.pdf"
                    className="w-full px-3 py-2 rounded-lg border border-emerald-900/20 text-xs focus:border-[#16834A] outline-none"
                  />
                  <label className="cursor-pointer p-2 rounded-lg bg-[#EAF5EE] text-[#16834A] hover:bg-emerald-100 shrink-0" title={bn ? 'ফাইল বাছাই' : 'Choose file'}>
                    <Upload className="w-4 h-4" />
                    <input
                      type="file"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) setSupportingDocName(file.name.slice(0, 120));
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          </section>

          {/* ৮. মন্তব্য ও অঙ্গীকারনামা */}
          <section className="space-y-4">
            <h2 className="text-base font-bold text-[#263B30] border-b border-emerald-900/10 pb-2">
              {bn ? '৮. অতিরিক্ত বিবরণ ও অঙ্গীকারনামা' : '8. Remarks & Official Declaration'}
            </h2>

            <div className="space-y-1.5">
              <label htmlFor="apply-remarks" className="block text-xs font-semibold text-[#263B30]">
                {bn ? 'আবেদন সংক্রান্ত প্রাসঙ্গিক বিবরণ (ঐচ্ছিক)' : 'Additional Remarks (Optional)'}
              </label>
              <textarea
                id="apply-remarks"
                rows={3}
                maxLength={BLUEPRINT_CONSTRAINTS.remarks.max}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={
                  bn
                    ? 'পরিবারের বিশেষ অবস্থা, চিকিৎসা বা অন্যান্য প্রাসঙ্গিক তথ্য থাকলে লিখুন...'
                    : 'Enter any additional eligibility or household context...'
                }
                className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
              />
            </div>

            <div className="bg-[#EAF5EE]/60 border border-emerald-900/15 rounded-xl p-4">
              <label className="flex items-start gap-3 text-xs text-[#263B30] leading-relaxed cursor-pointer">
                <input
                  type="checkbox"
                  checked={declarationAccepted}
                  onChange={(e) => setDeclarationAccepted(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-[#16834A] rounded shrink-0"
                />
                <span>
                  {bn
                    ? 'আমি এই মর্মে অঙ্গীকার করছি যে, উপরে প্রদত্ত সকল ব্যক্তিগত, পারিবারিক, ঠিকানা, আয় ও অর্থ গ্রহণের তথ্য সম্পূর্ণ সত্য ও নির্ভুল। কোনো তথ্য অসত্য প্রমাণিত হলে আবেদন বাতিলসহ প্রচলিত নিয়মানুযায়ী ব্যবস্থা গ্রহণে আমার কোনো আপত্তি থাকবে না। *'
                    : 'I hereby declare that all personal, household, address, income, and payment information provided above is true and accurate. I understand that any false information may result in rejection under government eligibility rules. *'}
                </span>
              </label>
            </div>
          </section>

          {errorMsg && (
            <div ref={errorRef}>
              <ErrorAlert message={errorMsg} />
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-emerald-900/10">
            <span className="text-xs text-[#263B30]/65">
              {bn
                ? 'সকল বাধ্যতামূলক (*) তথ্য ও অঙ্গীকারনামা যাচাই সাপেক্ষে আবেদন গৃহীত হবে'
                : 'Schema validated · Personal & G2P payment details protected'}
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              <FileCheck2 className="w-4 h-4" />
              <span>
                {submitting
                  ? bn
                    ? 'আবেদন জমা হচ্ছে...'
                    : 'Submitting...'
                  : bn
                    ? 'চূড়ান্ত আবেদন জমা দিন'
                    : 'Submit Official Application'}
              </span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
