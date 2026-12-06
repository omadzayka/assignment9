import mongoose from 'mongoose';

// Replaces the old inline checkId(): a malformed :id is a 400 before the route runs.
// isObjectIdOrHexString accepts only a real ObjectId or a 24-character hex string.
export function validateId(req, res, next) {
  const { id } = req.params;
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ error: `"${id}" is not a valid id` });
  }
  next();
}
