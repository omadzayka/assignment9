//Shows an error's message and, for 400 validation errors, the list of the details
export default function ErrorMessage({error, prefix = ''}) {
    if (!error) return null;
    return (
    <div className="error" role="alert">
      <div>{prefix}{error.message}</div>
      {error.details?.length > 0 && (
        <ul>
          {error.details.map((detail, i) => <li key={i}>{detail}</li>)}
        </ul>
      )}
    </div>
  );
}