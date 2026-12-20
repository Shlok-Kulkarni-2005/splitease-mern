/** Format integer paise as Indian Rupees, e.g. 1234567 -> ₹12,345.67 */
export function formatINR(paise) {
  const rupees = (paise || 0) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR',
    minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function formatDate(dateString) {
  if (!dateString) return '';
  return new Date(dateString).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const CATEGORIES = ['rent', 'groceries', 'food', 'travel', 'utilities', 'entertainment', 'other'];
export const CATEGORY_ICONS = {
  rent: '🏠', groceries: '🛒', food: '🍽️', travel: '✈️',
  utilities: '💡', entertainment: '🎬', other: '📦',
};
export const GROUP_TYPES = ['flat', 'hostel', 'trip', 'other'];
export const GROUP_ICONS = { flat: '🏠', hostel: '🛏️', trip: '🧳', other: '👥' };

export const capitalise = (text) => (text ? text[0].toUpperCase() + text.slice(1) : '');
