import { useCallback, useRef, useState } from 'react';

interface FileUploadProps {
  onUpload: (sessionId: string, rowCount: number) => void;
}

export function FileUpload({ onUpload }: FileUploadProps) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(async (file: File) => {
    setError('');
    if (!file.name.endsWith('.csv')) {
      setError('Please upload a .csv file');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    const resp = await fetch('/api/upload', { method: 'POST', body: formData });
    if (!resp.ok) {
      const data = await resp.json();
      setError(data.detail || 'Upload failed');
      return;
    }

    const { sessionId, rowCount } = await resp.json();
    setFileName(file.name);
    onUpload(sessionId, rowCount);
  }, [onUpload]);

  return (
    <div className="upload-section">
      <div
        className={`drop-zone ${dragging ? 'dragging' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files[0];
          if (file) handleFile(file);
        }}
        onClick={() => inputRef.current?.click()}
      >
        <p>{fileName || 'Drop CSV here or click to upload'}</p>
        <input
          ref={inputRef}
          type="file"
          accept=".csv"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
          }}
        />
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
