export default function Pagination({ page, total, pageSize, disabled, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="row">
      <button onClick={() => onPageChange(page - 1)} disabled={disabled || page <= 1}>Previous</button>
      <span>Page {page} of {totalPages} ({total} books)</span>
      <button onClick={() => onPageChange(page + 1)} disabled={disabled || page >= totalPages}>Next</button>
    </div>
  );
}
