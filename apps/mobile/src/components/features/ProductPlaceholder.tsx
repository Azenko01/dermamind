import { StyleSheet, Text as RNText, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import type { ProductItem } from '@/features/catalog/api';
import { packageKind, type PackageKind } from '@/features/catalog/packageKind';
import { fonts, useTheme } from '@/theme';

/** Outlines on a 64 × 64 grid: cap first, then the body. */
const SHAPES: Record<PackageKind, { cap: string; body: string }> = {
  bottle: {
    cap: 'M26 6h12v10H26z',
    body: 'M24 16h16v4c5 2 8 5 8 10v24a4 4 0 0 1-4 4H20a4 4 0 0 1-4-4V30c0-5 3-8 8-10z',
  },
  tube: {
    cap: 'M24 48h16v10H24z',
    body: 'M16 6h32l-5 42H21z',
  },
  jar: {
    cap: 'M12 16h40v12H12z',
    body: 'M10 28h44v20a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6z',
  },
  compact: {
    cap: 'M12 32a20 20 0 0 1 40 0z',
    body: 'M8 34h48v6a18 14 0 0 1-18 14H26A18 14 0 0 1 8 40z',
  },
};

/**
 * Product without a photo: a neutral package outline with the brand and the name. `box` is the side
 * of the square, the same as a photo would take, so lists look even.
 */
export function ProductPlaceholder({
  item,
  box,
}: {
  item: Pick<ProductItem, 'category'> & { brand?: string | null; name: string };
  box: number;
}) {
  const { colors } = useTheme();
  const kind = packageKind(item);
  const shape = SHAPES[kind];
  const large = box >= 120;
  const fontSize = large ? Math.round(box * 0.065) : 8;
  const text = {
    fontSize,
    lineHeight: Math.round(fontSize * 1.25),
    color: colors.textSecondary,
  };
  return (
    <View
      testID={`placeholder-${kind}`}
      style={[styles.box, { width: box, height: box }]}
      // decoration: the brand and the name are read from the text next to it
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={box * 0.55} height={box * 0.55} viewBox="0 0 64 64">
        <Path d={shape.cap} fill={colors.border} stroke={colors.textSecondary} strokeWidth={1.5} />
        <Path
          d={shape.body}
          fill={colors.background}
          stroke={colors.textSecondary}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        {kind === 'compact' ? null : (
          <Rect x={25} y={36} width={14} height={2} rx={1} fill={colors.border} />
        )}
      </Svg>
      {item.brand ? (
        <RNText
          allowFontScaling={false}
          numberOfLines={1}
          style={[styles.text, text, { fontFamily: fonts.semibold }]}
        >
          {item.brand}
        </RNText>
      ) : null}
      <RNText
        allowFontScaling={false}
        numberOfLines={large ? 2 : 1}
        style={[styles.text, text, { fontFamily: fonts.regular }]}
      >
        {item.name}
      </RNText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  text: { textAlign: 'center', maxWidth: '100%' },
});
