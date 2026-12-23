import { useMemo, useState } from 'react';
import { ExternalLink, Mail, MapPin, Search } from 'lucide-react';
import type { JobListing, PlatformSettings } from '../types';
import { filterJobs, formatRelativeDate, isEmailAddress } from '../utils/validation';

interface JobsViewProps {
  jobs: JobListing[];
  settings: PlatformSettings;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  onOpenOrg: (orgId: string) => void;
}

export function JobsView({
  jobs,
  settings,
  loading = false,
  error = null,
  onRetry,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onOpenOrg,
}: JobsViewProps) {
  const [query, setQuery] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [location, setLocation] = useState('');

  const filtered = useMemo(
    () => filterJobs(jobs, { query, specialty, location, orgName: '' }),
    [jobs, query, specialty, location]
  );

  return (
    <main className="max-w-[1000px] mx-auto px-4 sm:px-6 py-5 sm:py-6 lg:py-8 space-y-5 sm:space-y-6">
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A]">Healthcare Job Listings</h1>
        <p className="text-sm text-[#64748B] mt-1">
          Open roles published directly by hospitals, clinics, pharma, and research organizations.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#92400E] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm"
        >
          <span>{error}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-3.5 py-1.5 rounded-lg bg-white border border-[#F59E0B]/50 text-[#92400E] text-xs font-semibold hover:bg-[#FEF9C3] cursor-pointer self-start sm:self-auto"
            >
              Retry
            </button>
          )}
        </div>
      )}

      <div className="bg-white border border-[#DCE4EE] rounded-xl p-3.5 sm:p-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
        <div className="relative col-span-2 sm:col-span-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <label htmlFor="jobs-search" className="sr-only">Search job titles or organizations</label>
          <input
            id="jobs-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Job title or hospital..."
            className="w-full pl-9 pr-3 py-2 min-h-[42px] rounded-lg border border-[#CBD5E1] text-base sm:text-sm focus:outline-none focus:border-[#0B5ED7]"
          />
        </div>
        <div>
          <label htmlFor="jobs-specialty" className="sr-only">Filter by specialty</label>
          <select
            id="jobs-specialty"
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            className="w-full px-3 py-2 min-h-[42px] rounded-lg border border-[#CBD5E1] text-base sm:text-sm bg-white focus:outline-none focus:border-[#0B5ED7]"
          >
            <option value="">All specialties</option>
            {settings.specialties.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="jobs-location" className="sr-only">Filter by location</label>
          <input
            id="jobs-location"
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="City or state..."
            className="w-full px-3 py-2 min-h-[42px] rounded-lg border border-[#CBD5E1] text-base sm:text-sm focus:outline-none focus:border-[#0B5ED7]"
          />
        </div>
      </div>

      {loading && jobs.length === 0 ? (
        <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading jobs">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white border border-[#DCE4EE] rounded-xl p-5 sm:p-6 space-y-3">
              <div className="h-5 w-48 max-w-full rounded bg-[#E2EBF6]" />
              <div className="h-3.5 w-36 rounded bg-[#EEF3F8]" />
              <div className="h-4 w-full rounded bg-[#EEF3F8]" />
              <div className="h-4 w-4/5 rounded bg-[#EEF3F8]" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#DCE4EE] rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-[#64748B]">No job listings match your filters.</p>
          {(query || specialty || location) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSpecialty('');
                setLocation('');
              }}
              className="px-4 py-2 rounded-lg border border-[#CBD5E1] text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] cursor-pointer"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((job) => (
            <article key={job.jobId} className="bg-white border border-[#DCE4EE] rounded-xl p-4 sm:p-6 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display text-base sm:text-lg font-semibold text-[#0F172A] break-words">{job.title}</h2>
                  <button
                    type="button"
                    onClick={() => onOpenOrg(job.orgId)}
                    className="text-sm font-medium text-[#0B5ED7] hover:underline cursor-pointer text-left break-words"
                  >
                    {job.orgName}
                  </button>
                </div>
                <span className="text-xs text-[#64748B] tabular-nums shrink-0">
                  {formatRelativeDate(job.createdAt)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#64748B]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  {job.location}
                </span>
                <span aria-hidden="true">·</span>
                <span>{job.department}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{job.experienceRequired}</span>
              </div>
              <p className="text-sm text-[#334155] leading-relaxed break-words">{job.description}</p>
              {job.applicationLink && (
                <div className="pt-2">
                  {job.applicationLink.startsWith('https://') ? (
                    <a
                      href={job.applicationLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#0B5ED7] text-[#0B5ED7] text-sm font-medium hover:bg-[#EBF3FE]"
                    >
                      Apply Externally <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  ) : isEmailAddress(job.applicationLink) ? (
                    <a
                      href={`mailto:${job.applicationLink}?subject=${encodeURIComponent(`Application: ${job.title}`)}`}
                      title={job.applicationLink}
                      className="inline-flex items-center gap-2 max-w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-[#0B5ED7] text-[#0B5ED7] text-sm font-medium hover:bg-[#EBF3FE] transition-colors"
                    >
                      <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{job.applicationLink}</span>
                    </a>
                  ) : (
                    <span className="text-sm text-[#475569] break-words">{job.applicationLink}</span>
                  )}
                </div>
              )}
            </article>
          ))}
          {hasMore && onLoadMore && (
            <div className="text-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={onLoadMore}
                className="px-5 py-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] disabled:opacity-60 cursor-pointer"
              >
                {loadingMore ? 'Loading jobs...' : 'Load more jobs'}
              </button>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
