import { useLocalSearchParams, useRouter } from 'expo-router';
import { FileText, TriangleAlert } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';

import { Banner, Button, Card, Empty, Plate, Screen, Section, StatusPill, T } from '@/components/ui';
import { fetchReport, messageOf } from '@/lib/core';
import { openUrl } from '@/lib/device';
import { useSettings } from '@/lib/settings';
import { space } from '@/lib/theme';
import type { CustomerReport } from '@/lib/types';

const STATUS = { urgent: 'overdue', advise: 'soon' } as const;

/** A service sheet, inspection or health check, with its photos. */
export default function ReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useSettings();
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

  return (
    <Screen
      back
      title={report.title}
      subtitle={report.completedAt ? new Date(report.completedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : undefined}
      footer={report.quoteId ? <Button title="See the quote" icon={FileText} onPress={() => router.push(`/quote/${report.quoteId}`)} /> : null}
    >
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space.m }}>
          <View style={{ flex: 1, gap: 4 }}>
            {report.vehicle.registration ? <Plate reg={report.vehicle.registration} /> : null}
            <T weight="700">{report.vehicle.description}</T>
            {report.mileage ? <T v="small" color="muted">{report.mileage.toLocaleString('en-GB')} miles</T> : null}
            <T v="small" color="muted">
              {report.mechanic.name}, {report.business.legalName}
            </T>
          </View>
          {report.showScore && report.score !== null ? (
            <View accessible accessibilityLabel={`Condition score ${report.score} out of 100`} style={{ alignItems: 'flex-end' }}>
              <T v="hero" color="gold" weight="800">
                {report.score}
              </T>
              <T v="tiny" color="muted">
                out of 100
              </T>
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s, marginTop: space.m }}>
          <StatusPill status="overdue" text={`${report.counts.urgent} urgent`} />
          <StatusPill status="soon" text={`${report.counts.advise} to watch`} />
          <StatusPill status="ok" text={`${report.counts.good} fine`} />
        </View>
      </Card>

      {report.findings.length ? (
        <Section title="What we found">
          {report.findings.map((f, i) => (
            <Banner key={i} tone={f.severity === 'urgent' ? 'warn' : 'info'} title={`${f.severity === 'urgent' ? 'Needs attention now' : 'Worth watching'}: ${f.label}`} body={f.text} />
          ))}
        </Section>
      ) : (
        <Banner tone="ok" title="Nothing of concern" body="Everything we checked was in order." />
      )}

      {report.sections.map((section) => (
        <Section key={section.section} title={section.section}>
          {section.items.map((item) => (
            <View key={item.id} style={{ paddingVertical: space.s, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
                <T style={{ flex: 1 }}>{item.label}</T>
                <StatusPill status={item.severity ? STATUS[item.severity] : item.result === 'not_fitted' || item.result === 'not_checked' ? 'unknown' : 'ok'} text={`${item.resultLabel}${item.reading !== null ? ` · ${item.reading}${item.unit ?? ''}` : ''}`} />
              </View>
              {item.note ? <T v="small" color="muted">{item.note}</T> : null}
              {item.photos.length ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                  {item.photos.map((p) => (
                    <Pressable key={p.id} accessibilityRole="imagebutton" accessibilityLabel={p.caption ?? item.label} onPress={() => openUrl(p.url)}>
                      <Image source={{ uri: p.url }} style={{ width: 88, height: 88, borderRadius: 8 }} />
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          ))}
        </Section>
      ))}

      {report.photos.length ? (
        <Section title="Photos">
          {report.photos.map((p, i) => (
            <Pressable key={p.id} accessibilityRole="imagebutton" accessibilityLabel={p.caption ?? `Photo ${i + 1}`} onPress={() => openUrl(p.url)} style={{ gap: 4 }}>
              <Image source={{ uri: p.url }} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 12 }} resizeMode="cover" />
              {p.caption ? <T v="small">Photo {i + 1}. {p.caption}</T> : null}
            </Pressable>
          ))}
        </Section>
      ) : null}

      {report.summary ? (
        <Section title="Other notes">
          {report.summary.split('\n').filter(Boolean).map((line, i) => (
            <T key={i}>• {line}</T>
          ))}
        </Section>
      ) : null}

      <Section title="About this report">
        <T v="small" color="muted">
          {report.definitions.map((d) => `${d.result === 'ok' ? 'Checked' : d.result.charAt(0).toUpperCase() + d.result.slice(1)}: ${d.meaning}`).join(' · ')}
          {report.showScore ? '. The score averages every rated item: Excellent 100, Good 75, Fair 40, Poor 0.' : ''}
        </T>
        <T v="small" color="muted">
          {report.disclaimer}
        </T>
        <T v="small" color="muted">
          {report.mechanic.bio}
        </T>
      </Section>
    </Screen>
  );
}
