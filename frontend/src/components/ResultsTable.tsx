import { useCallback, useEffect, useRef, useState } from 'react';
import { type ResultRow } from '../types';

interface ResultsTableProps {
  results: ResultRow[];
  availableAttributes: string[];
  onUpdateRow: (index: number, attributes: string) => void;
}

export function ResultsTable({ results, availableAttributes, onUpdateRow }: ResultsTableProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [newAttr, setNewAttr] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedRow = selectedIndex !== null ? results[selectedIndex] : null;

  const navigate = useCallback((direction: 'prev' | 'next') => {
    setSelectedIndex((current) => {
      if (current === null) return null;
      if (direction === 'prev') return current > 0 ? current - 1 : current;
      return current < results.length - 1 ? current + 1 : current;
    });
    setNewAttr('');
  }, [results.length]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (selectedIndex === null) return;
      const target = e.target as HTMLElement;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';

      if (e.key === 'Escape') {
        setSelectedIndex(null);
        setNewAttr('');
      } else if (e.key === 'ArrowLeft' && !isInput) {
        e.preventDefault();
        navigate('prev');
      } else if (e.key === 'ArrowRight' && !isInput) {
        e.preventDefault();
        navigate('next');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedIndex, navigate]);

  const getAttrList = (row: ResultRow): string[] => {
    return row.attributes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  };

  const removeAttr = (attr: string) => {
    if (selectedIndex === null || !selectedRow) return;
    const current = getAttrList(selectedRow);
    const updated = current.filter((a) => a !== attr);
    onUpdateRow(selectedIndex, updated.join(', '));
  };

  const addAttr = () => {
    if (selectedIndex === null || !selectedRow || !newAttr.trim()) return;
    const current = getAttrList(selectedRow);
    const toAdd = newAttr.trim();
    if (!current.includes(toAdd)) {
      current.push(toAdd);
      onUpdateRow(selectedIndex, current.join(', '));
    }
    setNewAttr('');
    inputRef.current?.focus();
  };

  if (results.length === 0) return null;

  return (
    <div className="results-section">
      <h3>Results ({results.length})</h3>
      <div className="results-table-wrapper">
        <table className="results-table">
          <thead>
            <tr>
              <th>Image</th>
              <th>ID</th>
              <th>Ground Truth</th>
              <th>Detected Attributes</th>
            </tr>
          </thead>
          <tbody>
            {results.map((row, i) => (
              <tr key={i} className={selectedIndex === i ? 'row-selected' : ''}>
                <td>
                  <img
                    src={row.imageUrl}
                    alt={row.imageId}
                    className="result-thumbnail"
                    onClick={() => { setSelectedIndex(i); setNewAttr(''); }}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = '';
                      (e.target as HTMLImageElement).alt = 'Failed';
                    }}
                  />
                </td>
                <td className="cell-id">{row.imageId}</td>
                <td>{row.groundTruthLabel}</td>
                <td className="cell-attributes">{row.attributes || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedRow && selectedIndex !== null && (
        <div className="modal-overlay" onClick={() => { setSelectedIndex(null); setNewAttr(''); }}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => { setSelectedIndex(null); setNewAttr(''); }}>&times;</button>

            <div className="modal-nav">
              <button
                className="btn btn-nav"
                disabled={selectedIndex === 0}
                onClick={() => navigate('prev')}
              >
                &larr;
              </button>
              <span className="modal-counter">{selectedIndex + 1} / {results.length}</span>
              <button
                className="btn btn-nav"
                disabled={selectedIndex === results.length - 1}
                onClick={() => navigate('next')}
              >
                &rarr;
              </button>
            </div>

            <img
              src={selectedRow.imageUrl}
              alt={selectedRow.imageId}
              className="modal-image"
            />

            <div className="modal-details">
              <p><strong>ID:</strong> {selectedRow.imageId}</p>
              <p><strong>Ground Truth:</strong> {selectedRow.groundTruthLabel}</p>
            </div>

            <div className="modal-attributes">
              <label>Attributes:</label>
              <div className="attr-tags">
                {getAttrList(selectedRow).map((attr, i) => (
                  <span key={i} className="attr-tag">
                    {attr}
                    <button className="attr-remove" onClick={() => removeAttr(attr)}>&times;</button>
                  </span>
                ))}
                {getAttrList(selectedRow).length === 0 && (
                  <span className="attr-none">None</span>
                )}
              </div>

              <label>Add from list:</label>
              <div className="attr-available">
                {availableAttributes
                  .filter((a) => !getAttrList(selectedRow).includes(a))
                  .map((attr, i) => (
                    <button
                      key={i}
                      className="attr-option"
                      onClick={() => {
                        const current = getAttrList(selectedRow);
                        current.push(attr);
                        onUpdateRow(selectedIndex, current.join(', '));
                      }}
                    >
                      + {attr}
                    </button>
                  ))}
                {availableAttributes.filter((a) => !getAttrList(selectedRow).includes(a)).length === 0 && (
                  <span className="attr-none">All attributes assigned</span>
                )}
              </div>

              <div className="attr-add">
                <input
                  ref={inputRef}
                  type="text"
                  placeholder="Or type a new attribute..."
                  value={newAttr}
                  onChange={(e) => setNewAttr(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') { e.preventDefault(); addAttr(); }
                  }}
                />
                <button className="btn btn-small" onClick={addAttr}>Add</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
