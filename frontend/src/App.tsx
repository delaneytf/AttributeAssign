import { useCallback, useState } from 'react';
import { FileUpload } from './components/FileUpload';
import { AttributeInput } from './components/AttributeInput';
import { BatchConfig } from './components/BatchConfig';
import { ModelConfig } from './components/ModelConfig';
import { ProcessingStatus } from './components/ProcessingStatus';
import { ResultsTable } from './components/ResultsTable';
import { useProcessing } from './hooks/useProcessing';
import './App.css';

function App() {
  const [sessionId, setSessionId] = useState('');
  const [rowCount, setRowCount] = useState(0);
  const [attributes, setAttributes] = useState('');
  const [batchSize, setBatchSize] = useState(5);
  const [model, setModel] = useState('gemini-2.5-flash');
  const [provider, setProvider] = useState('gemini');
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('apikey_gemini') || '');
  const [jobId, setJobId] = useState('');
  const { progress, status, results, setResults, errorMessage, startProcessing, cancelProcessing, reset } = useProcessing();

  const parsedAttributes = attributes
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const canProcess = sessionId && parsedAttributes.length > 0 && apiKey && status !== 'processing';

  const handleProcess = async () => {
    const id = await startProcessing(sessionId, parsedAttributes, batchSize, provider, model, apiKey);
    if (id) setJobId(id);
  };

  const handleCancel = () => {
    if (jobId) cancelProcessing(jobId);
  };

  const handleReset = () => {
    setSessionId('');
    setRowCount(0);
    setAttributes('');
    setJobId('');
    reset();
  };

  const handleUpdateRow = useCallback((index: number, newAttributes: string) => {
    setResults((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], attributes: newAttributes };
      return updated;
    });
  }, [setResults]);

  const handleDownload = useCallback(() => {
    const header = 'imageId,imageUrl,groundTruthLabel,attributes';
    const rows = results.map((r) => {
      const escape = (s: string) => {
        if (s.includes(',') || s.includes('"') || s.includes('\n')) {
          return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
      };
      return [escape(r.imageId), escape(r.imageUrl), escape(r.groundTruthLabel), escape(r.attributes)].join(',');
    });
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'results.csv';
    a.click();
    URL.revokeObjectURL(url);
  }, [results]);

  const showDownload = (status === 'complete' || status === 'cancelled') && results.length > 0;

  return (
    <div className="app">
      <header>
        <h1>Attribute Tagger</h1>
        <p className="subtitle">Detect image attributes with AI vision models</p>
      </header>

      <main>
        <FileUpload onUpload={(sid, count) => { setSessionId(sid); setRowCount(count); }} />

        {sessionId && (
          <p className="info">{rowCount} images loaded</p>
        )}

        <ModelConfig
          model={model}
          apiKey={apiKey}
          onModelChange={(m, p) => { setModel(m); setProvider(p); }}
          onApiKeyChange={setApiKey}
        />

        <AttributeInput value={attributes} onChange={setAttributes} />
        <BatchConfig value={batchSize} onChange={setBatchSize} />

        <div className="actions">
          <button className="btn btn-primary" disabled={!canProcess} onClick={handleProcess}>
            Process Images
          </button>
          {(status === 'complete' || status === 'cancelled') && (
            <button className="btn btn-secondary" onClick={handleReset}>
              Start Over
            </button>
          )}
        </div>

        <ProcessingStatus progress={progress} status={status} onCancel={handleCancel} />

        {errorMessage && <p className="error">{errorMessage}</p>}

        <ResultsTable results={results} availableAttributes={parsedAttributes} onUpdateRow={handleUpdateRow} />

        {showDownload && (
          <div className="download-section">
            <button className="btn btn-success" onClick={handleDownload}>
              Download Results CSV
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
