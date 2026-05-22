interface AttributeInputProps {
  value: string;
  onChange: (value: string) => void;
}

export function AttributeInput({ value, onChange }: AttributeInputProps) {
  const parsed = value
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="attribute-section">
      <label htmlFor="attributes">Attributes to detect</label>
      <textarea
        id="attributes"
        placeholder="Enter attributes separated by commas or newlines&#10;e.g. red, blue, logo, text, person"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={4}
      />
      {parsed.length > 0 && (
        <div className="attribute-tags">
          {parsed.map((attr, i) => (
            <span key={i} className="tag">{attr}</span>
          ))}
        </div>
      )}
    </div>
  );
}
