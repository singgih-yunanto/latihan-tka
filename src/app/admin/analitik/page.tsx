import { AnalyticsView, type AnalyticsSearch } from '@/components/AnalyticsView';
import { requireUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AnalitikPage({
  searchParams,
}: {
  searchParams: Promise<AnalyticsSearch>;
}) {
  await requireUser('admin');
  return (
    <AnalyticsView
      scope={null}
      basePath="/admin/hasil"
      selfPath="/admin/analitik"
      search={await searchParams}
    />
  );
}
