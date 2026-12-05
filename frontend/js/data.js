import catalog from '../../shared/catalog.json';

export const SERVICE_CATEGORIES = catalog.categories.map(({services, ...category}) => category);

function catalogServiceAssets(categorySlug, title) {
  const category = catalog.categories.find((item) => item.slug === categorySlug);
  const service = category?.services.find((item) => item.name === title);
  return {
    animation_url: service?.animation_url || '',
    image_url: service?.image_url || category?.image || '',
    image_alt: service?.image_alt || title,
  };
}

export const FEATURED_SHOWCASES = [
  {
    category: 'Home Cleaning',
    city: 'Bengaluru',
    title: 'Full Home Cleaning',
    provider: 'SERVORA Home Care',
    summary: 'A detailed clean for living spaces, bedrooms, kitchens, and bathrooms.',
    price: 1499,
    ...catalogServiceAssets('home-cleaning', 'Full Home Cleaning'),
    alt: 'Home cleaning specialist at work in a bright home',
  },
  {
    category: 'Electrical Services',
    city: 'Bengaluru',
    title: 'Wiring and Electrical Repair',
    provider: 'SERVORA Electrical Care',
    summary: 'Household wiring repairs and safety checks by a local professional.',
    price: 599,
    ...catalogServiceAssets('electrical-services', 'Wiring and Electrical Repair'),
    alt: 'Electrical service professional inspecting a household panel',
  },
  {
    category: 'Beauty and Wellness',
    city: 'Bengaluru',
    title: 'Facial and Skincare',
    provider: 'SERVORA Beauty Care',
    summary: 'A relaxing at-home facial and skincare session with a clear service scope.',
    price: 999,
    ...catalogServiceAssets('beauty-wellness', 'Facial and Skincare'),
    alt: 'At-home beauty and skincare service supplies',
  },
];

export const HOW_IT_WORKS_STEPS = [
  {
    number: '01',
    title: 'Search and compare local specialists',
    description:
      'Filter by service category, transparent upfront pricing, verified reviews, and neighborhood availability.',
  },
  {
    number: '02',
    title: 'Pick a slot and share location details',
    description:
      'Choose an open appointment window, enter an address or landmark, or request a quick call from your assigned merchant.',
  },
  {
    number: '03',
    title: 'Track progress and review the work',
    description:
      'Receive real-time status confirmations from request through completion, then leave verified feedback.',
  },
];

export const TESTIMONIALS = [
  {
    quote:
      'Booking an electrician took under three minutes. The technician called to confirm our gate entrance before arriving right on schedule.',
    name: 'Priya Nair',
    context: 'Homeowner · Electrical Services',
  },
  {
    quote:
      'Clear pricing before checkout made all the difference. Knowing what was included upfront eliminated back-and-forth quotes.',
    name: 'Daniel Brooks',
    context: 'Apartment Resident · Home Cleaning',
  },
  {
    quote:
      'Managing client appointments and confirming hard-to-find addresses from one merchant workspace keeps our daily schedule predictable.',
    name: 'Hannah Alvarez',
    context: 'Independent Service Provider · Wellness',
  },
];
