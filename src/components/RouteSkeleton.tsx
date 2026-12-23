import type { AppView } from '../types';

interface RouteSkeletonProps {
  view: AppView;
}

export function RouteSkeleton({ view }: RouteSkeletonProps) {
  if (view === 'network') {
    return (
      <main
        aria-busy="true"
        aria-label="Loading network"
        className="max-w-[1100px] mx-auto px-4 sm:px-6 py-6 lg:py-8 space-y-6 animate-pulse"
      >
        <div className="space-y-2">
          <div className="h-7 w-40 rounded bg-[#E2EBF6]" />
          <div className="h-4 w-72 max-w-full rounded bg-[#EEF3F8]" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="bg-white border border-[#DCE4EE] rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#E2EBF6] shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-4 w-32 rounded bg-[#E2EBF6]" />
                  <div className="h-3 w-44 max-w-full rounded bg-[#EEF3F8]" />
                </div>
              </div>
              <div className="h-9 w-full rounded-lg bg-[#EEF3F8]" />
            </div>
          ))}
        </div>
      </main>
    );
  }

  if (view === 'jobs') {
    return (
      <main
        aria-busy="true"
        aria-label="Loading jobs"
        className="max-w-[1000px] mx-auto px-4 sm:px-6 py-6 lg:py-8 space-y-5 animate-pulse"
      >
        <div className="space-y-2">
          <div className="h-7 w-56 max-w-full rounded bg-[#E2EBF6]" />
          <div className="h-4 w-80 max-w-full rounded bg-[#EEF3F8]" />
        </div>
        <div className="bg-white border border-[#DCE4EE] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="h-9 rounded-lg bg-[#EEF3F8]" />
          <div className="h-9 rounded-lg bg-[#EEF3F8]" />
          <div className="h-9 rounded-lg bg-[#EEF3F8]" />
        </div>
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-white border border-[#DCE4EE] rounded-xl p-5 sm:p-6 space-y-3">
            <div className="h-5 w-48 max-w-full rounded bg-[#E2EBF6]" />
            <div className="h-3.5 w-36 rounded bg-[#EEF3F8]" />
            <div className="h-4 w-full rounded bg-[#EEF3F8]" />
            <div className="h-4 w-4/5 rounded bg-[#EEF3F8]" />
          </div>
        ))}
      </main>
    );
  }

  if (view === 'messages') {
    return (
      <main
        aria-busy="true"
        aria-label="Loading messages"
        className="max-w-[1200px] mx-auto px-3 sm:px-6 py-4 sm:py-6 animate-pulse"
      >
        <div className="bg-white border border-[#DCE4EE] rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[calc(100dvh-160px)] min-h-[360px]">
          <div className="md:col-span-4 border-r border-[#DCE4EE] p-4 space-y-4">
            <div className="h-6 w-28 rounded bg-[#E2EBF6]" />
            <div className="h-9 w-full rounded-lg bg-[#EEF3F8]" />
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3 py-1">
                <div className="w-10 h-10 rounded-full bg-[#E2EBF6] shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3.5 w-28 rounded bg-[#E2EBF6]" />
                  <div className="h-3 w-40 max-w-full rounded bg-[#EEF3F8]" />
                </div>
              </div>
            ))}
          </div>
          <div className="hidden md:flex md:col-span-8 items-center justify-center p-8">
            <div className="h-4 w-44 rounded bg-[#EEF3F8]" />
          </div>
        </div>
      </main>
    );
  }

  if (view === 'profile') {
    return (
      <main
        aria-busy="true"
        aria-label="Loading profile"
        className="max-w-[1000px] mx-auto px-4 sm:px-6 py-6 lg:py-8 space-y-6 animate-pulse"
      >
        <section className="bg-white border border-[#DCE4EE] rounded-xl overflow-hidden">
          <div className="h-36 sm:h-48 bg-[#E2EBF6]" />
          <div className="px-4 sm:px-6 pb-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 relative z-10 mb-4">
              <div className="w-24 h-24 rounded-full bg-[#DCE4EE] ring-4 ring-white shrink-0" />
              <div className="h-9 w-28 rounded-lg bg-[#E2EBF6]" />
            </div>
            <div className="h-7 w-52 max-w-full rounded bg-[#E2EBF6]" />
            <div className="h-4 w-72 max-w-full rounded bg-[#EEF3F8] mt-2.5" />
            <div className="h-4 w-60 max-w-full rounded bg-[#EEF3F8] mt-2" />
          </div>
          <div className="flex items-center gap-6 px-4 sm:px-6 py-3.5 border-t border-[#DCE4EE]">
            <div className="h-4 w-16 rounded bg-[#E2EBF6]" />
            <div className="h-4 w-16 rounded bg-[#EEF3F8]" />
            <div className="h-4 w-24 rounded bg-[#EEF3F8]" />
          </div>
        </section>
        <section className="bg-white border border-[#DCE4EE] rounded-xl p-6 space-y-3">
          <div className="h-5 w-24 rounded bg-[#E2EBF6]" />
          <div className="h-4 w-full rounded bg-[#EEF3F8]" />
          <div className="h-4 w-4/5 rounded bg-[#EEF3F8]" />
        </section>
      </main>
    );
  }

  return (
    <main
      aria-busy="true"
      aria-label="Loading view"
      className="max-w-[1000px] mx-auto px-4 sm:px-6 py-6 lg:py-8 space-y-5 animate-pulse"
    >
      <div className="space-y-2">
        <div className="h-7 w-48 max-w-full rounded bg-[#E2EBF6]" />
        <div className="h-4 w-72 max-w-full rounded bg-[#EEF3F8]" />
      </div>
      <div className="bg-white border border-[#DCE4EE] rounded-xl p-6 space-y-3">
        <div className="h-4 w-full rounded bg-[#EEF3F8]" />
        <div className="h-4 w-5/6 rounded bg-[#EEF3F8]" />
        <div className="h-4 w-2/3 rounded bg-[#EEF3F8]" />
      </div>
    </main>
  );
}
