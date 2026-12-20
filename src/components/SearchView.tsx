import { useState } from 'react';
import { Search as SearchIcon } from 'lucide-react';
import type { JobListing, Organization, PlatformSettings, PublicProfile } from '../types';
import { filterJobs, filterOrganizations, filterPeople } from '../utils/validation';
import { Avatar } from './Avatar';

interface SearchViewProps {
  profiles: PublicProfile[];
  organizations: Organization[];
  jobs: JobListing[];
  settings: PlatformSettings;
  followedOrgIds: Set<string>;
  isSignedIn: boolean;
  onSignIn: () => void;
  onOpenProfile: (uid: string) => void;
  onOpenOrg: (orgId: string) => void;
  onConnect: (uid: string) => void;
  onMessage: (uid: string) => void;
  onToggleFollowOrg: (org: Organization) => void;
  externalQuery?: string;
  onExternalQueryChange?: (q: string) => void;
}

export function SearchView({
  profiles,
  organizations,
  jobs,
  settings,
  followedOrgIds,
  isSignedIn,
  onSignIn,
  onOpenProfile,
  onOpenOrg,
  onConnect,
  onMessage,
  onToggleFollowOrg,
  externalQuery,
  onExternalQueryChange,
}: SearchViewProps) {
  const [tab, setTab] = useState<'people' | 'organizations' | 'jobs'>('people');
  const [localQuery, setLocalQuery] = useState('');
  const query = externalQuery !== undefined ? externalQuery : localQuery;
  const setQuery = (val: string) => {
    setLocalQuery(val);
    if (onExternalQueryChange) onExternalQueryChange(val);
  };
  const [specialty, setSpecialty] = useState('');
  const [location, setLocation] = useState('');
  const [minExperience, setMinExperience] = useState(0);
  const [accountType, setAccountType] = useState<'all' | 'doctor' | 'user'>('all');
  const [education, setEducation] = useState('');
  const [organization, setOrganization] = useState('');
  const [industry, setIndustry] = useState('');

  const peopleResults = filterPeople(profiles, {
    query,
    specialty,
    location,
    minExperience,
    accountType,
    education,
    organization,
  });

  const orgResults = filterOrganizations(organizations, {
    query,
    industry,
    location,
  });

  const jobResults = filterJobs(jobs, {
    query,
    specialty,
    location,
    orgName: organization,
  });

  const clearFilters = () => {
    setQuery('');
    setSpecialty('');
    setLocation('');
    setMinExperience(0);
    setAccountType('all');
    setEducation('');
    setOrganization('');
    setIndustry('');
  };

  return (
    <main className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 lg:py-8 space-y-6">
      <div className="bg-white border border-[#DCE4EE] rounded-xl p-5 space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#0F172A]">Discover Healthcare Network</h1>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <SearchIcon
              className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <label htmlFor="global-search-input" className="sr-only">
              Search people, organizations, or jobs
            </label>
            <input
              id="global-search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search doctors, specialties, hospitals, or roles..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#EEF3F8] rounded-lg self-start">
            {[
              { id: 'people', label: `People (${peopleResults.length})` },
              { id: 'organizations', label: `Organizations (${orgResults.length})` },
              { id: 'jobs', label: `Jobs (${jobResults.length})` },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as 'people' | 'organizations' | 'jobs')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === item.id ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Filters */}
        <aside className="lg:col-span-3 bg-white border border-[#DCE4EE] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-[#0F172A]">Filters</h2>
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-[#0B5ED7] hover:underline cursor-pointer"
            >
              Reset
            </button>
          </div>

          <div>
            <label htmlFor="filter-location" className="block text-xs font-medium text-[#475569] mb-1">
              Location
            </label>
            <input
              id="filter-location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Bangalore"
              className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
            />
          </div>

          {tab === 'people' && (
            <>
              <div>
                <label htmlFor="filter-role" className="block text-xs font-medium text-[#475569] mb-1">
                  Account Type
                </label>
                <select
                  id="filter-role"
                  value={accountType}
                  onChange={(e) => setAccountType(e.target.value as 'all' | 'doctor' | 'user')}
                  className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-sm bg-white focus:outline-none focus:border-[#0B5ED7]"
                >
                  <option value="all">All members</option>
                  <option value="doctor">Healthcare Professionals</option>
                  <option value="user">General Users</option>
                </select>
              </div>
              <div>
                <label htmlFor="filter-specialty" className="block text-xs font-medium text-[#475569] mb-1">
                  Specialty
                </label>
                <select
                  id="filter-specialty"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-sm bg-white focus:outline-none focus:border-[#0B5ED7]"
                >
                  <option value="">All specialties</option>
                  {settings.specialties.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="filter-org" className="block text-xs font-medium text-[#475569] mb-1">
                  Organization
                </label>
                <input
                  id="filter-org"
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="e.g. Sunrise Hospital"
                  className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                />
              </div>
              <div>
                <label htmlFor="filter-edu" className="block text-xs font-medium text-[#475569] mb-1">
                  Education / College
                </label>
                <input
                  id="filter-edu"
                  type="text"
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  placeholder="e.g. AIIMS"
                  className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                />
              </div>
              <div>
                <label htmlFor="filter-exp" className="block text-xs font-medium text-[#475569] mb-1">
                  Minimum experience (years)
                </label>
                <input
                  id="filter-exp"
                  type="number"
                  min={0}
                  max={50}
                  value={minExperience || ''}
                  onChange={(e) => setMinExperience(Number(e.target.value) || 0)}
                  placeholder="0"
                  className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-sm tabular-nums focus:outline-none focus:border-[#0B5ED7]"
                />
              </div>
            </>
          )}

          {tab === 'organizations' && (
            <div>
              <label htmlFor="filter-industry" className="block text-xs font-medium text-[#475569] mb-1">
                Industry
              </label>
              <select
                id="filter-industry"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-sm bg-white focus:outline-none focus:border-[#0B5ED7]"
              >
                <option value="">All industries</option>
                {settings.industries.map((ind) => (
                  <option key={ind} value={ind}>{ind}</option>
                ))}
              </select>
            </div>
          )}

          {tab === 'jobs' && (
            <>
              <div>
                <label htmlFor="filter-job-spec" className="block text-xs font-medium text-[#475569] mb-1">
                  Specialty / Department
                </label>
                <select
                  id="filter-job-spec"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-sm bg-white focus:outline-none focus:border-[#0B5ED7]"
                >
                  <option value="">All specialties</option>
                  {settings.specialties.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="filter-job-org" className="block text-xs font-medium text-[#475569] mb-1">
                  Organization
                </label>
                <input
                  id="filter-job-org"
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="e.g. Sunrise Hospital"
                  className="w-full px-3 py-2 rounded-lg border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#0B5ED7]"
                />
              </div>
            </>
          )}
        </aside>

        {/* Results */}
        <section className="lg:col-span-9 space-y-4">
          {tab === 'people' && (
            peopleResults.length === 0 ? (
              <div className="bg-white border border-[#DCE4EE] rounded-xl p-10 text-center text-sm text-[#64748B]">
                No people match these filters. Try broadening your search.
              </div>
            ) : (
              peopleResults.map((person) => (
                <div key={person.uid} className="bg-white border border-[#DCE4EE] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => onOpenProfile(person.uid)}
                    className="flex items-start gap-3.5 text-left min-w-0 cursor-pointer"
                  >
                    <Avatar src={person.photoUrl} name={person.name} size="lg" />
                    <div className="min-w-0">
                      <p className="font-display text-base font-semibold text-[#0F172A] hover:text-[#0B5ED7]">
                        {person.name}
                      </p>
                      <p className="text-sm text-[#334155] mt-0.5">
                        {person.headline || (person.accountType === 'doctor' ? person.specialty : 'General User')}
                      </p>
                      <p className="text-xs text-[#64748B] mt-1">
                        {person.accountType === 'doctor' ? 'Healthcare Professional' : 'General User'}
                        {person.location ? ` · ${person.location}` : ''}
                        {person.experienceYears ? ` · ${person.experienceYears} yrs exp (self-declared)` : ''}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                    <button
                      type="button"
                      onClick={() => (isSignedIn ? onConnect(person.uid) : onSignIn())}
                      className="px-4 py-2 rounded-lg border border-[#0B5ED7] text-[#0B5ED7] text-sm font-medium hover:bg-[#EBF3FE] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Connect
                    </button>
                    <button
                      type="button"
                      onClick={() => (isSignedIn ? onMessage(person.uid) : onSignIn())}
                      className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Message
                    </button>
                  </div>
                </div>
              ))
            )
          )}

          {tab === 'organizations' && (
            orgResults.length === 0 ? (
              <div className="bg-white border border-[#DCE4EE] rounded-xl p-10 text-center text-sm text-[#64748B]">
                No organizations match these filters.
              </div>
            ) : (
              orgResults.map((org) => {
                const following = followedOrgIds.has(org.orgId);
                return (
                  <div key={org.orgId} className="bg-white border border-[#DCE4EE] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => onOpenOrg(org.orgId)}
                      className="flex items-start gap-3.5 text-left min-w-0 cursor-pointer"
                    >
                      <Avatar src={org.logoUrl} name={org.name} size="lg" variant="org" />
                      <div className="min-w-0">
                        <p className="font-display text-base font-semibold text-[#0F172A] hover:text-[#0B5ED7]">
                          {org.name}
                        </p>
                        <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                          {org.industry} · {org.location} · {org.followersCount.toLocaleString()} followers
                        </p>
                        <p className="text-sm text-[#475569] mt-1.5 line-clamp-2">{org.description}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => (isSignedIn ? onToggleFollowOrg(org) : onSignIn())}
                      className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap self-start sm:self-center cursor-pointer ${
                        following
                          ? 'bg-[#EBF3FE] text-[#0B5ED7]'
                          : 'border border-[#CBD5E1] text-[#334155] hover:bg-[#F4F7FB]'
                      }`}
                    >
                      {following ? 'Following' : 'Follow'}
                    </button>
                  </div>
                );
              })
            )
          )}

          {tab === 'jobs' && (
            jobResults.length === 0 ? (
              <div className="bg-white border border-[#DCE4EE] rounded-xl p-10 text-center text-sm text-[#64748B]">
                No job openings match these filters.
              </div>
            ) : (
              jobResults.map((job) => (
                <div key={job.jobId} className="bg-white border border-[#DCE4EE] rounded-xl p-5 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-semibold text-[#0F172A]">{job.title}</h3>
                      <button
                        type="button"
                        onClick={() => onOpenOrg(job.orgId)}
                        className="text-sm font-medium text-[#0B5ED7] hover:underline cursor-pointer"
                      >
                        {job.orgName}
                      </button>
                    </div>
                    <span className="text-xs text-[#64748B] tabular-nums">{job.experienceRequired}</span>
                  </div>
                  <p className="text-xs text-[#64748B]">
                    {job.department} · {job.location}
                  </p>
                  <p className="text-sm text-[#475569] leading-relaxed">{job.description}</p>
                </div>
              ))
            )
          )}
        </section>
      </div>
    </main>
  );
}
