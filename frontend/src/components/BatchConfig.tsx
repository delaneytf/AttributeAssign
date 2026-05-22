interface BatchConfigProps {
  value: number;
  onChange: (value: number) => void;
}

export function BatchConfig({ value, onChange }: BatchConfigProps) {
  return (
    <div className="batch-section">
      <label htmlFor="batch-size">Concurrent requests: {value}</label>
      <input
        id="batch-size"
        type="range"
        min={1}
        max={20}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <div className="batch-labels">
        <span>1</span>
        <span>20</span>
      </div>
    </div>
  );
}
