interface DownloadResultProps {
  jobId: string;
}

export function DownloadResult({ jobId }: DownloadResultProps) {
  const handleDownload = () => {
    window.open(`/api/download/${jobId}`, '_blank');
  };

  return (
    <div className="download-section">
      <button className="btn btn-success" onClick={handleDownload}>
        Download Results CSV
      </button>
    </div>
  );
}
