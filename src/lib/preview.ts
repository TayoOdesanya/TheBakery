import type { Category, Product } from './types';
const categoryId = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const previewCategories: Category[] = ['Bread', 'Pastries', 'Sweet things'].map(
  (name, i) => ({ id: categoryId(i + 1), name, sort_order: i })
);
export const previewProducts: Product[] = [
  {
    name: 'The everyday sourdough',
    description: 'A slow-fermented loaf with a crisp, golden crust and a wonderfully soft centre.',
    price_pence: 650,
    image_path: '/images/bread.svg',
    category_id: categoryId(1),
    ingredients: 'Wheat flour, water, sea salt, sourdough starter',
    allergens: 'Wheat (gluten)',
    dietary: ['Vegan'],
  },
  {
    name: 'Butter croissant',
    description: 'Layers of cultured butter, folded by hand and baked until beautifully flaky.',
    price_pence: 320,
    image_path: '/images/croissant.svg',
    category_id: categoryId(2),
    ingredients: 'Wheat flour, butter, milk, yeast, sugar, egg, salt',
    allergens: 'Wheat (gluten), milk, egg',
    dietary: ['Vegetarian'],
  },
  {
    name: 'Cinnamon morning bun',
    description: 'Soft dough, a generous swirl of cinnamon and a little vanilla glaze.',
    price_pence: 380,
    image_path: '/images/bun.svg',
    category_id: categoryId(3),
    ingredients: 'Wheat flour, butter, milk, sugar, cinnamon, egg, yeast',
    allergens: 'Wheat (gluten), milk, egg',
    dietary: ['Vegetarian'],
  },
  {
    name: 'Rosemary focaccia',
    description: 'Olive oil, rosemary and sea salt. Made for sharing, dipping and second helpings.',
    price_pence: 550,
    image_path: '/images/focaccia.svg',
    category_id: categoryId(1),
    ingredients: 'Wheat flour, water, olive oil, rosemary, yeast, sea salt',
    allergens: 'Wheat (gluten)',
    dietary: ['Vegan'],
  },
].map((p, i) => ({
  ...p,
  id: `20000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
  active: true,
}));
