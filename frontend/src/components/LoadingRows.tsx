import './LoadingRows.css';

/**
 * What is loading, in its own shape (T-E7-158): rows of a photo and two lines, with the same light that crosses the
 * listing's placeholders. Screen readers get the words.
 */
export function LoadingRows({ children, rows = 3, className }: { children: string; rows?: number; className?: string }) {
  return (
    <div className={className === undefined ? 'loading-rows' : `loading-rows ${className}`}>
      <p className="visually-hidden" role="status">
        {children}
      </p>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="loading-row" aria-hidden="true">
          <span className="loading-bone photo" />
          <span className="loading-bone" />
          <span className="loading-bone short" />
        </div>
      ))}
    </div>
  );
}
