import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { ProductRow } from '@/components/features/ProductCard';
import { useAppearance } from '@/stores/appearance';
import type { ProductDetail } from './api';
import { ProductScreen } from './ProductScreen';

const mockProduct = jest.fn();

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: '1' }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('./api', () => ({
  ProductError: class extends Error {},
  useProduct: () => ({ data: mockProduct(), isPending: false, isError: false, error: null }),
}));
jest.mock('@/features/auth/useMe', () => ({ useMe: () => ({ data: undefined }) }));
jest.mock('@/features/ai/api', () => ({ useProductSummary: () => ({ data: undefined }) }));
jest.mock('@/features/routine/api', () => ({
  slotFor: () => null,
  useRoutines: () => ({ data: undefined }),
  useSetSlot: () => ({ mutate: jest.fn(), isPending: false }),
  useToggleShelf: () => ({ mutate: jest.fn(), isPending: false }),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const product: ProductDetail = {
  id: 1,
  name: 'Blackberry Shine',
  brand: 'Nivea',
  category: 'body_care',
  pricePln: null,
  imageUrl: null,
  inciComplete: false,
  match: null,
  sourceUrl: null,
  source: 'curated',
  imageCredit: null,
  labelImageUrl: null,
  shopUrl: null,
  barcode: null,
  isPolishMarket: false,
  hasIngredientList: false,
  unknownIngredients: [],
  needsReview: false,
  myShelves: [],
  flags: [] as never,
  ingredients: [],
};

describe('ProductScreen photo', () => {
  it.each(['light', 'dark'] as const)(
    'shows the placeholder and no empty "Zdjęcie składu" without photos (%s)',
    async (mode) => {
      useAppearance.setState({ mode });
      mockProduct.mockReturnValue(product);
      await render(<ProductScreen />);
      const placeholder = screen.getByTestId(/^placeholder-/, { includeHiddenElements: true });
      expect(placeholder).toHaveTextContent(/Nivea.*Blackberry Shine/);
      expect(screen.queryByTestId('product-photo')).toBeNull();
      expect(screen.queryByText('Zdjęcie składu')).toBeNull();
      expect(screen.queryByText(/Zdjęcie:/)).toBeNull();
    },
  );

  it('credits an Open Beauty Facts photo with a link to the product page', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const url = 'https://world.openbeautyfacts.org/product/3574660271096';
    mockProduct.mockReturnValue({
      ...product,
      imageUrl: 'https://images.openbeautyfacts.org/x.jpg',
      imageCredit: { source: 'Open Beauty Facts', license: 'CC BY-SA', url },
    });
    await render(<ProductScreen />);
    expect(screen.getByTestId('product-photo')).toBeTruthy();
    expect(screen.queryByTestId(/^placeholder-/, { includeHiddenElements: true })).toBeNull();
    expect(screen.getByText('Zdjęcie: Open Beauty Facts, CC BY-SA')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Open Beauty Facts' }));
    expect(open).toHaveBeenCalledWith(url);
  });

  it('shows our own photos without a credit, with the ingredient list photo', async () => {
    mockProduct.mockReturnValue({
      ...product,
      imageUrl: '/v1/product-images/nivea-blackberry-shine.jpg',
      labelImageUrl: '/v1/product-images/nivea-blackberry-shine-sklad.jpg',
    });
    await render(<ProductScreen />);
    expect(screen.getByTestId('product-photo')).toBeTruthy();
    expect(screen.getByText('Zdjęcie składu')).toBeTruthy();
    expect(screen.queryByText(/Zdjęcie:/)).toBeNull();
  });
});

it('a list row uses the same placeholder, also when the photo fails to load', async () => {
  const item = { ...product, imageUrl: 'https://images.openbeautyfacts.org/gone.jpg' };
  await render(<ProductRow item={item} />);
  await fireEvent(screen.getByTestId('product-photo'), 'error');
  expect(screen.getByTestId(/^placeholder-/, { includeHiddenElements: true })).toBeTruthy();
});
