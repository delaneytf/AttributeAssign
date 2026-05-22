import { type Progress } from '../types';

interface ProcessingStatusProps {
  progress: Progress;
  status: 'idle' | 'processing' | 'complete' | 'cancelled' | 'error';
  onCancel?: () => void;
}

export function ProcessingStatus({ progress, status, onCancel }: ProcessingStatusProps) {
  if (status === 'idle') return null;

  const pct = progress.total > 0
    ? Math.round((progress.processed / progress.total) * 100)
    : 0;

  return (
    <div className="progress-section">
      <div className="progress-bar-container">
        <div
          className={`progress-bar ${status === 'complete' ? 'done' : ''} ${status === 'cancelled' ? 'cancelled' : ''} ${status === 'error' ? 'error' : ''}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="progress-row">
        <p className="progress-text">
          {status === 'processing' && `Processing... ${progress.processed} / ${progress.total}`}
          {status === 'complete' && `Complete! ${progress.total} images processed.`}
          {status === 'cancelled' && `Stopped. ${progress.processed} / ${progress.total} processed.`}
          {status === 'error' && 'An error occurred during processing.'}
        </p>
        {status === 'processing' && onCancel && (
          <button className="btn btn-danger" onClick={onCancel}>
            Stop
          </button>
        )}
      </div>
      {progress.errors > 0 && (
        <p className="error">{progress.errors} image(s) failed</p>
      )}
    </div>
  );
}
