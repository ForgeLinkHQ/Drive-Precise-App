import { useLocalSearchParams, useRouter } from 'expo-router';
import { TriangleAlert } from 'lucide-react-native';
import { useEffect, useState } from 'react';

import { ReportView } from '@/components/report-view';
import { Empty, Screen, T } from '@/components/ui';
import { fetchReport, messageOf } from '@/lib/core';
import type { CustomerReport } from '@/lib/types';

/** A service sheet, inspection or health check, with its photos. */
export default function ReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [report, setReport] = useState<CustomerReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchReport(id)
      .then(setReport)
      .catch((e) => setError(messageOf(e)));
  }, [id]);

  if (error) {
    return (
      <Screen back>
        <Empty icon={TriangleAlert} title="Report not available" body={error} />
      </Screen>
    );
  }
  if (!report) {
    return (
      <Screen back title="Report">
        <T color="muted">Loading the report…</T>
      </Screen>
    );
  }

  return <ReportView report={report} onQuote={report.quoteId ? () => router.push(`/quote/${report.quoteId}`) : undefined} />;
}
