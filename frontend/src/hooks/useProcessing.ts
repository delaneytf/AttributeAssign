import { useCallback, useRef, useState } from 'react';
import { type Progress, type ResultRow } from '../types';

type Status = 'idle' | 'processing' | 'complete' | 'cancelled' | 'error';

interface UseProcessingReturn {
  progress: Progress;
  status: Status;
  results: ResultRow[];
  setResults: React.Dispatch<React.SetStateAction<ResultRow[]>>;
  errorMessage: string;
  startProcessing: (sessionId: string, attributes: string[], batchSize: number, provider: string, model: string, apiKey: string) => Promise<string | null>;
  cancelProcessing: (jobId: string) => Promise<void>;
  reset: () => void;
}

export function useProcessing(): UseProcessingReturn {
  const [progress, setProgress] = useState<Progress>({ processed: 0, total: 0, errors: 0 });
  const [status, setStatus] = useState<Status>('idle');
  const [results, setResults] = useState<ResultRow[]>([]);
  const [errorMessage, setErrorMessage] = useState('');
  const eventSourceRef = useRef<EventSource | null>(null);

  const startProcessing = useCallback(async (sessionId: string, attributes: string[], batchSize: number, provider: string, model: string, apiKey: string): Promise<string | null> => {
    setErrorMessage('');

    const resp = await fetch('/api/process', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId, attributes, batch_size: batchSize, provider, model, api_key: apiKey }),
    });

    if (!resp.ok) {
      const data = await resp.json().catch(() => ({ detail: 'Request failed' }));
      setErrorMessage(data.detail || 'Processing failed');
      setStatus('error');
      return null;
    }

    const { jobId } = await resp.json();
    setStatus('processing');
    setProgress({ processed: 0, total: 0, errors: 0 });
    setResults([]);

    const eventSource = new EventSource(`/api/progress/${jobId}`);
    eventSourceRef.current = eventSource;

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      setProgress({ processed: data.processed, total: data.total, errors: data.errors || 0 });

      if (data.results && data.results.length > 0) {
        setResults((prev) => [...prev, ...data.results]);
      }

      if (data.error_message) {
        setErrorMessage(data.error_message);
      }

      if (data.done) {
        setStatus(data.cancelled ? 'cancelled' : 'complete');
        eventSource.close();
      } else if (data.cancelled) {
        setStatus('cancelled');
        eventSource.close();
      }
    };

    eventSource.onerror = () => {
      setStatus('error');
      eventSource.close();
    };

    return jobId;
  }, []);

  const cancelProcessing = useCallback(async (jobId: string) => {
    await fetch(`/api/cancel/${jobId}`, { method: 'POST' });
  }, []);

  const reset = useCallback(() => {
    eventSourceRef.current?.close();
    setStatus('idle');
    setProgress({ processed: 0, total: 0, errors: 0 });
    setResults([]);
    setErrorMessage('');
  }, []);

  return { progress, status, results, setResults, errorMessage, startProcessing, cancelProcessing, reset };
}
