export function QuestionSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div className="space-y-4" role="status" aria-label="Generating tailored interview questions">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="surface-card space-y-3 p-5">
          <div className="flex items-center gap-2">
            <div className="skeleton-shimmer h-5 w-28 rounded-full" />
            <div className="skeleton-shimmer h-5 w-24 rounded-full" />
            <div className="skeleton-shimmer ml-auto h-5 w-14 rounded-full" />
          </div>
          <div className="skeleton-shimmer h-4 w-full rounded-md" />
          <div className="skeleton-shimmer h-4 w-5/6 rounded-md" />
          <div className="skeleton-shimmer h-20 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}
