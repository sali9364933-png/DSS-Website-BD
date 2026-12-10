import React, { useState } from 'react';
import { CheckCircle2, Mail, MapPin, Phone, Send } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ErrorAlert } from '../../components/ui/StateDisplay';
import { EmergencyHelplinesSection } from '../../components/ui/EmergencyHelplinesSection';
import { readApiErrorMessage } from '../../lib/http';

export function ContactPage() {
  const { lang, t, contactInfo, siteContent } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanMsg = message.trim();
    if (cleanName.length < 2 || !cleanEmail.includes('@') || cleanMsg.length < 5) {
      setErrorMsg(
        lang === 'bn'
          ? 'অনুগ্রহ করে নাম (কমপক্ষে ২ অক্ষর), সঠিক ইমেইল এবং বার্তা (কমপক্ষে ৫ অক্ষর) পূরণ করুন।'
          : 'Please enter a valid name (min 2 chars), email address, and message (min 5 chars).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const resp = await fetch('/api/contact', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          message: cleanMsg,
        }),
      });
      if (!resp.ok) {
        throw new Error(await readApiErrorMessage(resp, 'Failed to send message.'));
      }
      setSent(true);
      setName('');
      setEmail('');
      setMessage('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="bg-white border border-emerald-900/10 rounded-2xl p-8 space-y-2">
        <p className="text-xs font-semibold text-[#16834A]">{t.nav.contact}</p>
        <h1 className="text-3xl font-bold text-[#263B30]">{t.home.contactTitle}</h1>
        <p className="text-sm text-[#263B30]/75 max-w-2xl">
          {siteContent[lang].contactSubtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 bg-[#EAF5EE]/70 border border-emerald-900/10 rounded-2xl p-7 space-y-5">
          <h2 className="text-lg font-bold text-[#263B30]">
            {t.home.contactTitle}
          </h2>
          <div className="space-y-4 text-sm text-[#263B30]/85">
            <div className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-[#16834A] mt-1 shrink-0" />
              <span>
                {lang === 'bn' ? contactInfo.addressBn : contactInfo.addressEn}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Phone className="w-4 h-4 text-[#16834A] shrink-0" />
              <span className="font-mono tabular-nums">{contactInfo.phone}</span>
            </div>
            <div className="flex items-center gap-3">
              <Mail className="w-4 h-4 text-[#16834A] shrink-0" />
              <span className="font-mono">{contactInfo.email}</span>
            </div>
            <div className="text-xs text-[#263B30]/70 pt-2 border-t border-emerald-900/10">
              {lang === 'bn' ? contactInfo.officeHoursBn : contactInfo.officeHoursEn}
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-emerald-900/10 rounded-2xl p-7">
          {sent ? (
            <div className="py-10 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-[#16834A] mx-auto" />
              <h3 className="text-lg font-bold text-[#263B30]">
                {lang === 'bn' ? 'বার্তা সফলভাবে প্রেরিত হয়েছে' : 'Message Sent Successfully'}
              </h3>
              <p className="text-sm text-[#263B30]/75 max-w-md mx-auto">
                {lang === 'bn'
                  ? 'আপনার বার্তাটি কেন্দ্রীয় অ্যাডমিন প্যানেলে সংরক্ষিত হয়েছে।'
                  : 'Your inquiry has been recorded and forwarded to the Central Admin portal.'}
              </p>
              <button
                type="button"
                onClick={() => setSent(false)}
                className="px-4 py-2 rounded-lg bg-[#16834A] text-white text-xs font-semibold"
              >
                {lang === 'bn' ? 'আরেকটি বার্তা লিখুন' : 'Send Another Message'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && <ErrorAlert message={errorMsg} />}
              <div className="space-y-1.5">
                <label htmlFor="contact-name" className="block text-xs font-semibold text-[#263B30]">
                  {lang === 'bn' ? 'আপনার নাম' : 'Your Name'}
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="contact-email" className="block text-xs font-semibold text-[#263B30]">
                  {lang === 'bn' ? 'ইমেইল ঠিকানা' : 'Email Address'}
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  maxLength={150}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="contact-message" className="block text-xs font-semibold text-[#263B30]">
                  {lang === 'bn' ? 'বার্তা' : 'Message'}
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  required
                  minLength={5}
                  maxLength={800}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-emerald-900/20 text-sm focus:border-[#16834A] outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#16834A] text-white text-sm font-semibold hover:bg-[#126B3C] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                <span>
                  {submitting
                    ? lang === 'bn'
                      ? 'প্রেরণ হচ্ছে...'
                      : 'Sending...'
                    : lang === 'bn'
                      ? 'বার্তা পাঠান'
                      : 'Send Message'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>

      <EmergencyHelplinesSection />
    </div>
  );
}
