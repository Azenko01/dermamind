import { Linking } from 'react-native';
import { Text } from '@/components/ui/Text';
import type { ProductDetail } from '@/features/catalog/api';

/** "Zdjęcie: Open Beauty Facts, CC BY-SA" — the source links to the product's page there. */
export function PhotoCredit({ credit }: { credit: NonNullable<ProductDetail['imageCredit']> }) {
  return (
    <Text variant="caption" align="center" style={{ fontSize: 12, lineHeight: 16 }}>
      Zdjęcie:{' '}
      <Text
        variant="caption"
        color="accent"
        accessibilityRole="link"
        onPress={() => void Linking.openURL(credit.url)}
        style={{ fontSize: 12, lineHeight: 16, textDecorationLine: 'underline' }}
      >
        {credit.source}
      </Text>
      , {credit.license}
    </Text>
  );
}
