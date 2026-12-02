import { View } from 'react-native';

import { useApp } from '@/state/app';
import { Progress, Small } from '@/ui/kit';

export function EnrichmentBar() {
  const { enrichment, t } = useApp();
  if (!enrichment) return null;
  return (
    <View style={{ gap: 6 }}>
      <Small>{t('import.enriching', { done: enrichment.done, total: enrichment.total })}</Small>
      <Progress value={enrichment.done / Math.max(1, enrichment.total)} height={4} />
    </View>
  );
}
