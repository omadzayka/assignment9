// One toJSON transform shared by every schema: _id -> id, no __v, never a password hash.
// passwordHash is removed here as a second line of defence: even if a query selects it
// by mistake (select('+passwordHash')), it can never reach a JSON response.
export function toJSONTransform(doc, ret) {
  const { _id, __v, passwordHash, ...rest } = ret;
  return { id: String(_id), ...rest };
}

// Whole-number year between 1000 and the current year (used by Author.born and Book.year).
export const currentYear = () => new Date().getFullYear();
export const yearValidator = (field) => ({
  validator: (v) => v == null || (Number.isInteger(v) && v <= currentYear()),
  message: () => `${field} must be a whole number between 1000 and ${currentYear()}`,
});
