import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractHashtags,
  filterJobs,
  filterOrganizations,
  filterPeople,
  getConnectionId,
  getFollowId,
  isEmailAddress,
  isSafeApplicationLink,
  isSafeExternalUrl,
  isSafeMediaUrl,
  isValidIdString,
  parseCommaTags,
  rankSuggestedProfiles,
  sanitizePlainText,
  showsClinicalMetricsForSpecialty,
  validateDoctorOptionalFields,
  validateDoctorStep1,
  validateGeneralUserOnboarding,
  validateJobInput,
  validateOrgInput,
  computeTrendingHashtags,
  buildGdprExportPayload,
} from './validation';
import type { PublicProfile, Organization, JobListing, FeedPost } from '../types';

test('extractHashtags deduplicates and bounds hashtags', () => {
  const tags = extractHashtags('Excited for #Cardiology, #cardiology, #MedTech and #ClinicalTrials!');
  assert.deepEqual(tags, ['Cardiology', 'MedTech', 'ClinicalTrials']);
});

test('parseCommaTags trims and removes duplicates', () => {
  assert.deepEqual(parseCommaTags('English, Hindi, english,  Kannada ,'), ['English', 'Hindi', 'Kannada']);
});

test('sanitizePlainText strips angle brackets and truncates', () => {
  assert.equal(sanitizePlainText('<b>Hello</b> world', 12), 'bHello/b wor');
});

test('showsClinicalMetricsForSpecialty only enables for surgical/procedural specialties', () => {
  assert.equal(showsClinicalMetricsForSpecialty('Cardiology'), true);
  assert.equal(showsClinicalMetricsForSpecialty('Neurosurgery'), true);
  assert.equal(showsClinicalMetricsForSpecialty('Public Health'), false);
  assert.equal(showsClinicalMetricsForSpecialty('Internal Medicine', ['Interventional Procedures']), true);
});

test('getConnectionId is symmetric and deterministic', () => {
  assert.equal(getConnectionId('userB', 'userA'), 'userA_userB');
  assert.equal(getConnectionId('userA', 'userB'), 'userA_userB');
});

test('isSafeMediaUrl permits https and generated asset paths only', () => {
  assert.equal(isSafeMediaUrl('https://example.com/photo.jpg'), true);
  assert.equal(isSafeMediaUrl('/src/assets/images/avatar_dr_asha_1797706803574.webp'), true);
  assert.equal(isSafeMediaUrl('http://example.com/photo.jpg'), false);
  assert.equal(isSafeMediaUrl('javascript:alert(1)'), false);
  assert.equal(isSafeMediaUrl('data:image/png;base64,AAAA'), false);
});

test('isSafeExternalUrl enforces https only and aligns with firestore rules', () => {
  assert.equal(isSafeExternalUrl(''), true);
  assert.equal(isSafeExternalUrl('https://hospital.example.org/care'), true);
  assert.equal(isSafeExternalUrl('http://hospital.example.org/care'), false);
  assert.equal(isSafeExternalUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalUrl(`https://example.org/${'a'.repeat(300)}`), false);
});

test('isEmailAddress and isSafeApplicationLink validate job contact links strictly', () => {
  assert.equal(isEmailAddress('careers@sunrisehospital.org'), true);
  assert.equal(isEmailAddress('not-an-email@'), false);
  assert.equal(isEmailAddress('a b@example.com'), false);
  assert.equal(isSafeApplicationLink('https://sunrisehospital.org/jobs'), true);
  assert.equal(isSafeApplicationLink('hr@sunrisehospital.org'), true);
  assert.equal(isSafeApplicationLink('http://sunrisehospital.org/jobs'), false);
  assert.equal(isSafeApplicationLink('mailto:hr@sunrisehospital.org'), false);
});

test('getFollowId returns canonical follower_targetType_targetId format', () => {
  assert.equal(getFollowId('uid_1', 'org', 'org_9'), 'uid_1_org_org_9');
  assert.equal(getFollowId('uid_1', 'user', 'uid_2'), 'uid_1_user_uid_2');
});

test('validateDoctorOptionalFields checks https URLs and clinical metric bounds', () => {
  assert.deepEqual(
    validateDoctorOptionalFields({
      photoUrl: 'https://example.com/a.webp',
      coverUrl: '',
      contactWebsite: 'https://example.com',
      surgeriesCount: '120',
      proceduresCount: '450',
    }),
    {}
  );
  const errs = validateDoctorOptionalFields({
    photoUrl: 'http://example.com/a.jpg',
    coverUrl: 'javascript:alert(1)',
    contactWebsite: 'http://example.com',
    surgeriesCount: '-5',
    proceduresCount: '999999',
  });
  assert.ok(errs.photoUrl);
  assert.ok(errs.coverUrl);
  assert.ok(errs.contactWebsite);
  assert.ok(errs.surgeriesCount);
  assert.ok(errs.proceduresCount);
});

test('isValidIdString blocks path traversal and oversized IDs', () => {
  assert.equal(isValidIdString('org_sunrise_01'), true);
  assert.equal(isValidIdString('../admin'), false);
  assert.equal(isValidIdString('a'.repeat(129)), false);
});

test('validateDoctorStep1 enforces required fields', () => {
  const errs = validateDoctorStep1({
    name: 'A',
    headline: '',
    currentPosition: '',
    currentOrganization: '',
    specialty: '',
    experienceYears: '99',
    education: '',
    college: '',
  });
  assert.ok(errs.name);
  assert.ok(errs.headline);
  assert.ok(errs.specialty);
  assert.ok(errs.experienceYears);
  assert.ok(errs.education);
  assert.ok(errs.college);

  const ok = validateDoctorStep1({
    name: 'Dr. Priya Sharma',
    headline: 'Cardiologist at Sunrise Hospital',
    currentPosition: 'Senior Cardiologist',
    currentOrganization: 'Sunrise Hospital',
    specialty: 'Cardiology',
    experienceYears: '10',
    education: 'MBBS, MD, DM Cardiology',
    college: 'AIIMS New Delhi',
  });
  assert.deepEqual(ok, {});
});

test('validateGeneralUserOnboarding validates age and LinkedIn URL', () => {
  const bad = validateGeneralUserOnboarding({
    name: 'Ravi Singh',
    age: '8',
    location: '',
    linkedinUrl: 'ftp://linkedin.com/in/ravi',
  });
  assert.ok(bad.age);
  assert.ok(bad.location);
  assert.ok(bad.linkedinUrl);
});

test('validateOrgInput and validateJobInput check required fields', () => {
  assert.ok(validateOrgInput({ name: 'X', industry: '', description: 'short', location: '', website: 'bad' }).name);
  assert.deepEqual(
    validateJobInput({
      title: 'Senior Cardiologist',
      department: 'Cardiology',
      location: 'Bangalore',
      experienceRequired: '5+ years',
      description: 'Lead non-invasive and interventional cardiology rounds.',
      applicationLink: 'careers@sunrisehospital.org',
    }),
    {}
  );
});

const mockProfiles: PublicProfile[] = [
  {
    uid: 'doc_1',
    name: 'Dr. Priya Sharma',
    accountType: 'doctor',
    specialty: 'Cardiology',
    location: 'Bangalore, Karnataka',
    currentOrganization: 'Sunrise Hospital',
    education: 'MBBS, DM Cardiology',
    college: 'AIIMS',
    experienceYears: 10,
    isPublic: true,
    isActive: true,
    onboardingCompleted: true,
  },
  {
    uid: 'doc_2',
    name: 'Dr. Aris Khan',
    accountType: 'doctor',
    specialty: 'Neurosurgery',
    location: 'Mumbai, Maharashtra',
    currentOrganization: 'NeuroCare Institute',
    education: 'MBBS, MCh',
    college: 'KEM',
    experienceYears: 8,
    isPublic: true,
    isActive: true,
    onboardingCompleted: true,
  },
  {
    uid: 'usr_1',
    name: 'Ravi Singh',
    accountType: 'user',
    location: 'Bangalore, Karnataka',
    isPublic: true,
    isActive: true,
    onboardingCompleted: true,
  },
];

test('filterPeople filters by specialty, location, and min experience', () => {
  const res = filterPeople(mockProfiles, {
    query: '',
    specialty: 'Cardiology',
    location: 'Bangalore',
    minExperience: 5,
    accountType: 'doctor',
    education: '',
    organization: '',
  });
  assert.equal(res.length, 1);
  assert.equal(res[0].uid, 'doc_1');
});

test('filterOrganizations and filterJobs narrow results accurately', () => {
  const orgs: Organization[] = [
    {
      orgId: 'o1',
      name: 'Sunrise Hospital',
      industry: 'Hospital',
      description: 'Multi-specialty tertiary care hospital',
      location: 'Bangalore, India',
      ownerUid: 'u1',
      followersCount: 10,
      isPublic: true,
      isActive: true,
    },
  ];
  assert.equal(filterOrganizations(orgs, { query: 'sunrise', industry: 'Hospital', location: '' }).length, 1);
  assert.equal(filterOrganizations(orgs, { query: '', industry: 'Pharma', location: '' }).length, 0);

  const jobs: JobListing[] = [
    {
      jobId: 'j1',
      orgId: 'o1',
      orgName: 'Sunrise Hospital',
      title: 'Senior Cardiologist',
      department: 'Cardiology',
      specialty: 'Cardiology',
      location: 'Bangalore',
      experienceRequired: '5+ years',
      description: 'Full-time hospital specialist position.',
      createdByUid: 'u1',
      isPublic: true,
      isActive: true,
    },
  ];
  assert.equal(filterJobs(jobs, { query: 'cardio', specialty: 'Cardiology', location: '', orgName: '' }).length, 1);
});

test('rankSuggestedProfiles prioritizes specialty and location matches and excludes connected', () => {
  const ranked = rankSuggestedProfiles(mockProfiles, mockProfiles[0], new Set(['doc_2']));
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].uid, 'usr_1');
});

test('computeTrendingHashtags counts tags across active posts', () => {
  const posts: FeedPost[] = [
    {
      postId: 'p1',
      authorUid: 'doc_1',
      authorName: 'Dr. Priya Sharma',
      authorAccountType: 'doctor',
      content: 'Update #Cardiology #PreventiveCare',
      hashtags: ['Cardiology', 'PreventiveCare'],
      likesCount: 2,
      commentsCount: 0,
      isPublic: true,
      isActive: true,
    },
    {
      postId: 'p2',
      authorUid: 'doc_2',
      authorName: 'Dr. Aris Khan',
      authorAccountType: 'doctor',
      content: 'Collaboration #Cardiology #Neurosurgery',
      hashtags: ['Cardiology', 'Neurosurgery'],
      likesCount: 1,
      commentsCount: 0,
      isPublic: true,
      isActive: true,
    },
  ];
  const trending = computeTrendingHashtags(posts, 3);
  assert.equal(trending[0].tag, 'Cardiology');
  assert.equal(trending[0].count, 2);
});

test('buildGdprExportPayload emits valid JSON with disclaimer', () => {
  const raw = buildGdprExportPayload({
    profile: mockProfiles[0],
    email: 'priya@example.com',
    posts: [],
    connectionsCount: 2,
    followsCount: 1,
  });
  const parsed = JSON.parse(raw);
  assert.equal(parsed.platform, 'HIIDOCTORS');
  assert.equal(parsed.accountEmail, 'priya@example.com');
  assert.equal(parsed.connectionsCount, 2);
});
