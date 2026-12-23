import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import type { AccountType, PlatformSettings, PublicProfile } from '../types';
import { formatUserErrorMessage } from '../firebase';
import { buildInitialProfileFormState } from '../utils/profileForm';
import {
  parseCommaTags,
  showsClinicalMetricsForSpecialty,
  validateDoctorOptionalFields,
  validateDoctorStep1,
  validateGeneralUserOnboarding,
} from '../utils/validation';

interface OnboardingViewProps {
  uid: string;
  email: string;
  initialRole: AccountType | null;
  existingProfile: PublicProfile | null;
  settings: PlatformSettings;
  isSuspended?: boolean;
  onComplete: (payload: Partial<PublicProfile> & { name: string; accountType: AccountType; onboardingCompleted: boolean }) => Promise<void>;
  onCancel: () => void;
}

export function OnboardingSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading profile editor"
      className="max-w-[760px] mx-auto px-4 sm:px-6 py-10"
    >
      <div className="bg-white border border-[#DCE4EE] rounded-xl p-6 sm:p-8 space-y-6 animate-pulse">
        <div className="pb-6 border-b border-[#DCE4EE] space-y-2">
          <div className="h-7 w-48 rounded bg-[#E2EBF6]" />
          <div className="h-4 w-72 max-w-full rounded bg-[#EEF3F8]" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="h-4 w-24 rounded bg-[#E2EBF6]" />
            <div className="h-10 w-full rounded-lg bg-[#EEF3F8]" />
          </div>
          <div className="space-y-2">
            <div className="h-4 w-32 rounded bg-[#E2EBF6]" />
            <div className="h-10 w-full rounded-lg bg-[#EEF3F8]" />
          </div>
        </div>
        <div className="space-y-2">
          <div className="h-4 w-28 rounded bg-[#E2EBF6]" />
          <div className="h-24 w-full rounded-lg bg-[#EEF3F8]" />
        </div>
      </div>
    </div>
  );
}

export function OnboardingView({
  initialRole,
  existingProfile,
  settings,
  isSuspended = false,
  onComplete,
  onCancel,
}: OnboardingViewProps) {
  const [initialState] = useState(() =>
    buildInitialProfileFormState({ existingProfile, pendingRole: initialRole })
  );
  const isEditingExisting = Boolean(existingProfile);
  const [role, setRole] = useState<AccountType>(initialState.role);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [termsAccepted, setTermsAccepted] = useState(initialState.termsAccepted);

  // Common fields — strictly from persisted profile or empty (never hardcoded defaults or Google name overrides)
  const [name, setName] = useState(initialState.name);
  const [photoUrl, setPhotoUrl] = useState(initialState.photoUrl);
  const [coverUrl, setCoverUrl] = useState(initialState.coverUrl);
  const [location, setLocation] = useState(initialState.location);
  const [about, setAbout] = useState(initialState.about);

  // Doctor Step 1
  const [headline, setHeadline] = useState(initialState.headline);
  const [currentPosition, setCurrentPosition] = useState(initialState.currentPosition);
  const [currentOrganization, setCurrentOrganization] = useState(initialState.currentOrganization);
  const [specialty, setSpecialty] = useState(initialState.specialty);
  const [subSpecialtiesText, setSubSpecialtiesText] = useState(initialState.subSpecialtiesText);
  const [experienceYears, setExperienceYears] = useState(initialState.experienceYears);
  const [education, setEducation] = useState(initialState.education);
  const [college, setCollege] = useState(initialState.college);
  const [languagesText, setLanguagesText] = useState(initialState.languagesText);

  // Doctor Step 2
  const [achievements, setAchievements] = useState(initialState.achievements);
  const [skillsText, setSkillsText] = useState(initialState.skillsText);
  const [surgeriesCount, setSurgeriesCount] = useState(initialState.surgeriesCount);
  const [proceduresCount, setProceduresCount] = useState(initialState.proceduresCount);
  const [contactWebsite, setContactWebsite] = useState(initialState.contactWebsite);

  // General User fields
  const [age, setAge] = useState(initialState.age);
  const [gender, setGender] = useState(initialState.gender);
  const [linkedinUrl, setLinkedinUrl] = useState(initialState.linkedinUrl);

  const showMetrics = showsClinicalMetricsForSpecialty(specialty, parseCommaTags(subSpecialtiesText));

  const handleDoctorNext = () => {
    if (step === 1) {
      const nextErrors = validateDoctorStep1({
        name,
        headline,
        currentPosition,
        currentOrganization,
        specialty,
        experienceYears,
        education,
        college,
      });
      setErrors(nextErrors);
      if (Object.keys(nextErrors).length > 0) return;
      setStep(2);
    } else if (step === 2) {
      const nextErrors = validateDoctorOptionalFields({
        photoUrl,
        coverUrl,
        contactWebsite,
        surgeriesCount: showMetrics ? surgeriesCount : '',
        proceduresCount: showMetrics ? proceduresCount : '',
      });
      setErrors(nextErrors);
      if (Object.keys(nextErrors).length > 0) return;
      setStep(3);
    }
  };

  const handleSubmitDoctor = async () => {
    if (isSuspended) {
      setErrors({ form: 'Your account is currently suspended and cannot update profile details.' });
      return;
    }
    if (!termsAccepted) {
      setErrors({ terms: 'Please accept the Terms of Service and Privacy Policy.' });
      return;
    }
    const optionalErrors = validateDoctorOptionalFields({
      photoUrl,
      coverUrl,
      contactWebsite,
      surgeriesCount: showMetrics ? surgeriesCount : '',
      proceduresCount: showMetrics ? proceduresCount : '',
    });
    if (Object.keys(optionalErrors).length > 0) {
      setErrors(optionalErrors);
      setStep(2);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      await onComplete({
        name,
        accountType: 'doctor',
        onboardingCompleted: true,
        photoUrl: photoUrl.trim(),
        coverUrl: coverUrl.trim(),
        headline,
        currentPosition,
        currentOrganization,
        specialty,
        subSpecialties: parseCommaTags(subSpecialtiesText, 10),
        experienceYears: Number(experienceYears) || 0,
        education,
        college,
        languages: parseCommaTags(languagesText, 10),
        about,
        achievements,
        skills: parseCommaTags(skillsText, 15),
        surgeriesCount: showMetrics && surgeriesCount.trim() ? Number(surgeriesCount) : undefined,
        proceduresCount: showMetrics && proceduresCount.trim() ? Number(proceduresCount) : undefined,
        location,
        contactWebsite: contactWebsite.trim(),
      });
    } catch (err) {
      setErrors({ form: formatUserErrorMessage(err, 'Unable to save profile.') });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) {
      setErrors({ form: 'Your account is currently suspended and cannot update profile details.' });
      return;
    }
    const nextErrors = validateGeneralUserOnboarding({ name, age, location, linkedinUrl });
    if (!termsAccepted) {
      nextErrors.terms = 'Please accept the Terms of Service and Privacy Policy.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSaving(true);
    try {
      await onComplete({
        name,
        accountType: 'user',
        onboardingCompleted: true,
        photoUrl: photoUrl.trim(),
        coverUrl: coverUrl.trim(),
        age: age ? Number(age) : undefined,
        gender: gender || undefined,
        location,
        linkedinUrl: linkedinUrl.trim(),
        about,
      });
    } catch (err) {
      setErrors({ form: formatUserErrorMessage(err, 'Unable to save profile.') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[760px] mx-auto px-4 sm:px-6 py-10">
      <div className="bg-white border border-[#DCE4EE] rounded-xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#DCE4EE] mb-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0F172A]">
              {existingProfile?.onboardingCompleted ? 'Edit Your Profile' : 'Complete Your Profile'}
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              All information on HIIDOCTORS is self-declared with no external credential verification.
            </p>
          </div>
          {!isEditingExisting ? (
            <div className="flex items-center gap-1 p-1 bg-[#EEF3F8] rounded-lg self-start">
              <button
                type="button"
                onClick={() => { setRole('doctor'); setStep(1); setErrors({}); }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  role === 'doctor' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#475569]'
                }`}
              >
                Professional
              </button>
              <button
                type="button"
                onClick={() => { setRole('user'); setErrors({}); }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  role === 'user' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#475569]'
                }`}
              >
                General User
              </button>
            </div>
          ) : (
            <span className="self-start text-xs font-medium text-[#475569] bg-[#EEF3F8] px-3 py-1.5 rounded-lg whitespace-nowrap">
              {role === 'doctor' ? 'Healthcare Professional' : 'General User'}
            </span>
          )}
        </div>

        {role === 'doctor' ? (
          <div>
            {/* Progress Steps */}
            <div className="grid grid-cols-3 gap-2 mb-8">
              {[
                { num: 1, label: 'Professional Info' },
                { num: 2, label: 'Additional Details' },
                { num: 3, label: 'Review & Confirm' },
              ].map((s) => (
                <div
                  key={s.num}
                  className={`pb-2.5 border-b-2 text-xs sm:text-sm font-medium ${
                    step >= s.num
                      ? 'border-[#0B5ED7] text-[#0B5ED7]'
                      : 'border-[#DCE4EE] text-[#64748B]'
                  }`}
                >
                  <span className="font-mono mr-1.5 tabular-nums">0{s.num}.</span>
                  {s.label}
                </div>
              ))}
            </div>

            {step === 1 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="doc-name" className="block text-sm font-medium text-[#0F172A] mb-1">Full name *</label>
                    <input
                      id="doc-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your full name"
                      autoComplete="off"
                      className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                    />
                    {errors.name && <p className="text-xs text-[#B91C1C] mt-1">{errors.name}</p>}
                  </div>
                  <div>
                    <label htmlFor="doc-headline" className="block text-sm font-medium text-[#0F172A] mb-1">Professional headline *</label>
                    <input
                      id="doc-headline"
                      type="text"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      placeholder="e.g., Specialty and current role"
                      className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                    />
                    {errors.headline && <p className="text-xs text-[#B91C1C] mt-1">{errors.headline}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="doc-position" className="block text-sm font-medium text-[#0F172A] mb-1">Current position *</label>
                    <input
                      id="doc-position"
                      type="text"
                      value={currentPosition}
                      onChange={(e) => setCurrentPosition(e.target.value)}
                      placeholder="Enter your current title or position"
                      className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                    />
                    {errors.currentPosition && <p className="text-xs text-[#B91C1C] mt-1">{errors.currentPosition}</p>}
                  </div>
                  <div>
                    <label htmlFor="doc-org" className="block text-sm font-medium text-[#0F172A] mb-1">Current organization *</label>
                    <input
                      id="doc-org"
                      type="text"
                      value={currentOrganization}
                      onChange={(e) => setCurrentOrganization(e.target.value)}
                      placeholder="Enter hospital, clinic, or organization"
                      className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                    />
                    {errors.currentOrganization && <p className="text-xs text-[#B91C1C] mt-1">{errors.currentOrganization}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="doc-specialty" className="block text-sm font-medium text-[#0F172A] mb-1">Primary specialty *</label>
                    <select
                      id="doc-specialty"
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm bg-white focus:outline-none focus:border-[#0B5ED7]"
                    >
                      <option value="">Select specialty</option>
                      {settings.specialties.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    {errors.specialty && <p className="text-xs text-[#B91C1C] mt-1">{errors.specialty}</p>}
                  </div>
                  <div>
                    <label htmlFor="doc-exp" className="block text-sm font-medium text-[#0F172A] mb-1">Years of experience *</label>
                    <input
                      id="doc-exp"
                      type="number"
                      min={0}
                      max={80}
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(e.target.value)}
                      placeholder="e.g., 5"
                      className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm tabular-nums focus:outline-none focus:border-[#0B5ED7]"
                    />
                    {errors.experienceYears && <p className="text-xs text-[#B91C1C] mt-1">{errors.experienceYears}</p>}
                  </div>
                </div>

                <div>
                  <label htmlFor="doc-sub" className="block text-sm font-medium text-[#0F172A] mb-1">Sub-specialties (comma-separated)</label>
                  <input
                    id="doc-sub"
                    type="text"
                    value={subSpecialtiesText}
                    onChange={(e) => setSubSpecialtiesText(e.target.value)}
                    placeholder="Comma-separated areas of focus"
                    className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="doc-edu" className="block text-sm font-medium text-[#0F172A] mb-1">Educational qualifications *</label>
                    <input
                      id="doc-edu"
                      type="text"
                      value={education}
                      onChange={(e) => setEducation(e.target.value)}
                      placeholder="e.g., MBBS, MD, MS"
                      className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                    />
                    {errors.education && <p className="text-xs text-[#B91C1C] mt-1">{errors.education}</p>}
                  </div>
                  <div>
                    <label htmlFor="doc-college" className="block text-sm font-medium text-[#0F172A] mb-1">Medical college / university *</label>
                    <input
                      id="doc-college"
                      type="text"
                      value={college}
                      onChange={(e) => setCollege(e.target.value)}
                      placeholder="Enter medical college or university"
                      className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                    />
                    {errors.college && <p className="text-xs text-[#B91C1C] mt-1">{errors.college}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="doc-lang" className="block text-sm font-medium text-[#0F172A] mb-1">Languages spoken</label>
                    <input
                      id="doc-lang"
                      type="text"
                      value={languagesText}
                      onChange={(e) => setLanguagesText(e.target.value)}
                      placeholder="e.g., English"
                      className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                    />
                  </div>
                  <div>
                    <label htmlFor="doc-loc" className="block text-sm font-medium text-[#0F172A] mb-1">Location (city, state)</label>
                    <input
                      id="doc-loc"
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="City, State / Region"
                      className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div>
                  <label htmlFor="doc-about" className="block text-sm font-medium text-[#0F172A] mb-1">About / Bio</label>
                  <textarea
                    id="doc-about"
                    rows={4}
                    value={about}
                    onChange={(e) => setAbout(e.target.value)}
                    placeholder="Share your clinical focus, areas of interest, and academic collaborations..."
                    className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                  />
                </div>
                <div>
                  <label htmlFor="doc-awards" className="block text-sm font-medium text-[#0F172A] mb-1">Achievements or awards</label>
                  <textarea
                    id="doc-awards"
                    rows={2}
                    value={achievements}
                    onChange={(e) => setAchievements(e.target.value)}
                    placeholder="Publications, conference talks, fellowships..."
                    className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                  />
                </div>
                <div>
                  <label htmlFor="doc-skills" className="block text-sm font-medium text-[#0F172A] mb-1">Skills / Expertise (comma-separated)</label>
                  <input
                    id="doc-skills"
                    type="text"
                    value={skillsText}
                    onChange={(e) => setSkillsText(e.target.value)}
                    placeholder="Comma-separated skills or areas of expertise"
                    className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                  />
                </div>

                {showMetrics && (
                  <div className="bg-[#F4F7FB] border border-[#DCE4EE] rounded-lg p-4">
                    <p className="text-sm font-semibold text-[#0F172A] mb-1">
                      Optional clinical metrics (self-reported)
                    </p>
                    <p className="text-xs text-[#64748B] mb-3">
                      Displayed publicly with an explicit “(self-reported)” label. Shown only for surgical or procedural specialties.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="doc-surgeries" className="block text-xs font-medium text-[#334155] mb-1">
                          Surgeries performed (self-reported)
                        </label>
                        <input
                          id="doc-surgeries"
                          type="number"
                          min={0}
                          max={500000}
                          value={surgeriesCount}
                          onChange={(e) => setSurgeriesCount(e.target.value)}
                          placeholder="e.g. 500"
                          className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white text-sm tabular-nums focus:outline-none focus:border-[#0B5ED7]"
                        />
                        {errors.surgeriesCount && <p className="text-xs text-[#B91C1C] mt-1">{errors.surgeriesCount}</p>}
                      </div>
                      <div>
                        <label htmlFor="doc-procedures" className="block text-xs font-medium text-[#334155] mb-1">
                          Procedures performed (self-reported)
                        </label>
                        <input
                          id="doc-procedures"
                          type="number"
                          min={0}
                          max={500000}
                          value={proceduresCount}
                          onChange={(e) => setProceduresCount(e.target.value)}
                          placeholder="e.g. 1200"
                          className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] bg-white text-sm tabular-nums focus:outline-none focus:border-[#0B5ED7]"
                        />
                        {errors.proceduresCount && <p className="text-xs text-[#B91C1C] mt-1">{errors.proceduresCount}</p>}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="doc-photo" className="block text-sm font-medium text-[#0F172A] mb-1">Profile photo URL (optional)</label>
                    <input
                      id="doc-photo"
                      type="url"
                      value={photoUrl}
                      onChange={(e) => setPhotoUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                    />
                    {errors.photoUrl && <p className="text-xs text-[#B91C1C] mt-1">{errors.photoUrl}</p>}
                  </div>
                  <div>
                    <label htmlFor="doc-cover" className="block text-sm font-medium text-[#0F172A] mb-1">Cover photo URL (optional)</label>
                    <input
                      id="doc-cover"
                      type="url"
                      value={coverUrl}
                      onChange={(e) => setCoverUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                    />
                    {errors.coverUrl && <p className="text-xs text-[#B91C1C] mt-1">{errors.coverUrl}</p>}
                  </div>
                </div>
                <div>
                  <label htmlFor="doc-website" className="block text-sm font-medium text-[#0F172A] mb-1">Public website URL (optional)</label>
                  <input
                    id="doc-website"
                    type="url"
                    value={contactWebsite}
                    onChange={(e) => setContactWebsite(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                  />
                  {errors.contactWebsite && <p className="text-xs text-[#B91C1C] mt-1">{errors.contactWebsite}</p>}
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <div className="bg-[#F4F7FB] border border-[#DCE4EE] rounded-lg p-5 space-y-2 text-sm">
                  <p className="font-display text-lg font-semibold text-[#0F172A]">{name}</p>
                  <p className="text-[#334155]">{headline}</p>
                  <p className="text-[#64748B]">
                    {currentPosition} · {currentOrganization}{location ? ` · ${location}` : ''}
                  </p>
                  <p className="text-[#475569] pt-2">
                    <span className="font-medium text-[#0F172A]">Specialty:</span> {specialty}
                    {subSpecialtiesText ? ` (${subSpecialtiesText})` : ''} · {experienceYears} years experience (self-declared)
                  </p>
                  <p className="text-[#475569]">
                    <span className="font-medium text-[#0F172A]">Education:</span> {education} — {college}
                  </p>
                  {showMetrics && (surgeriesCount || proceduresCount) && (
                    <p className="text-[#475569] tabular-nums">
                      <span className="font-medium text-[#0F172A]">Clinical Metrics:</span>{' '}
                      {surgeriesCount ? `${Number(surgeriesCount).toLocaleString()} surgeries (self-reported)` : ''}
                      {surgeriesCount && proceduresCount ? ' · ' : ''}
                      {proceduresCount ? `${Number(proceduresCount).toLocaleString()} procedures (self-reported)` : ''}
                    </p>
                  )}
                  {about && <p className="text-[#475569] pt-2 border-t border-[#DCE4EE]">{about}</p>}
                </div>

                <label className="flex items-start gap-2.5 text-sm text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    className="mt-1 accent-[#0B5ED7]"
                  />
                  <span>
                    I confirm these details are self-declared and agree to the HIIDOCTORS Terms of Service and Privacy Policy.
                  </span>
                </label>
                {errors.terms && <p className="text-xs text-[#B91C1C]">{errors.terms}</p>}
                {errors.form && <p className="text-xs text-[#B91C1C]">{errors.form}</p>}
              </div>
            )}

            <div className="flex items-center justify-between gap-4 pt-6 mt-6 border-t border-[#DCE4EE]">
              <button
                type="button"
                onClick={step === 1 ? onCancel : () => setStep((step - 1) as 1 | 2)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-[#475569] hover:bg-[#EEF3F8] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                {step === 1 ? 'Cancel' : 'Back'}
              </button>
              {step < 3 ? (
                <button
                  type="button"
                  onClick={handleDoctorNext}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer"
                >
                  Next Step <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={saving || isSuspended}
                  onClick={handleSubmitDoctor}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  {saving ? 'Saving...' : 'Save Profile'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmitUser} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="usr-name" className="block text-sm font-medium text-[#0F172A] mb-1">Full name *</label>
                <input
                  id="usr-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  autoComplete="off"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                />
                {errors.name && <p className="text-xs text-[#B91C1C] mt-1">{errors.name}</p>}
              </div>
              <div>
                <label htmlFor="usr-loc" className="block text-sm font-medium text-[#0F172A] mb-1">Location (city, state) *</label>
                <input
                  id="usr-loc"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="City, State / Region"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                />
                {errors.location && <p className="text-xs text-[#B91C1C] mt-1">{errors.location}</p>}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="usr-age" className="block text-sm font-medium text-[#0F172A] mb-1">Age (optional)</label>
                <input
                  id="usr-age"
                  type="number"
                  min={13}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="Enter your age"
                  className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm tabular-nums focus:outline-none focus:border-[#0B5ED7]"
                />
                {errors.age && <p className="text-xs text-[#B91C1C] mt-1">{errors.age}</p>}
              </div>
              <div>
                <label htmlFor="usr-gender" className="block text-sm font-medium text-[#0F172A] mb-1">Gender (optional)</label>
                <select
                  id="usr-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm bg-white focus:outline-none focus:border-[#0B5ED7]"
                >
                  <option value="">Prefer not to say</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Non-binary">Non-binary</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="usr-linkedin" className="block text-sm font-medium text-[#0F172A] mb-1">LinkedIn URL (optional)</label>
              <input
                id="usr-linkedin"
                type="url"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://www.linkedin.com/in/..."
                className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
              />
              {errors.linkedinUrl && <p className="text-xs text-[#B91C1C] mt-1">{errors.linkedinUrl}</p>}
            </div>
            <div>
              <label htmlFor="usr-about" className="block text-sm font-medium text-[#0F172A] mb-1">About (optional)</label>
              <textarea
                id="usr-about"
                rows={3}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder="Healthcare topics or specialties you follow..."
                className="w-full px-3.5 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
              />
            </div>

            <label className="flex items-start gap-2.5 text-sm text-[#334155] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                className="mt-1 accent-[#0B5ED7]"
              />
              <span>
                I agree to the HIIDOCTORS Terms of Service and Privacy Policy.
              </span>
            </label>
            {errors.terms && <p className="text-xs text-[#B91C1C]">{errors.terms}</p>}
            {errors.form && <p className="text-xs text-[#B91C1C]">{errors.form}</p>}

            <div className="flex items-center justify-between pt-5 border-t border-[#DCE4EE]">
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 rounded-lg text-sm font-medium text-[#475569] hover:bg-[#EEF3F8] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || isSuspended}
                className="px-5 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {saving ? 'Saving...' : 'Complete Profile'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
