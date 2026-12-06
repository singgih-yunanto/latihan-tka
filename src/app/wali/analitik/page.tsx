import { AnalyticsView, type AnalyticsSearch } from '@/components/AnalyticsView';
import { requireUser, studentsVisibleTo } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function WaliAnalitikPage({
  searchParams,
}: {
  searchParams: Promise<AnalyticsSearch>;
}) {
  const me = await requireUser('parent');

  // Item analysis aggregates every child's answers, so it stays admin-only.
  return (
    <AnalyticsView
      scope={studentsVisibleTo(me)}
      basePath="/wali/hasil"
      selfPath="/wali/analitik"
      search={await searchParams}
      showItemAnalysis={false}
    />
  );
}
