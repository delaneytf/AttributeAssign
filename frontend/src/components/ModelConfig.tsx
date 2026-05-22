import { useEffect, useState } from 'react';

const MODELS = [
  { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', provider: 'gemini' },
  { value: 'gpt-4o', label: 'GPT-4o', provider: 'openai' },
  { value: 'gpt-4o-mini', label: 'GPT-4o Mini', provider: 'openai' },
  { value: 'claude-opus-4-0-20250514', label: 'Claude Opus 4', provider: 'anthropic' },
  { value: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4', provider: 'anthropic' },
  { value: 'claude-haiku-3-5-20241022', label: 'Claude Haiku 3.5', provider: 'anthropic' },
];

const PROVIDER_LABELS: Record<string, string> = {
  gemini: 'Gemini API Key',
  openai: 'OpenAI API Key',
  anthropic: 'Anthropic API Key',
};

interface ModelConfigProps {
  model: string;
  apiKey: string;
  onModelChange: (model: string, provider: string) => void;
  onApiKeyChange: (key: string) => void;
}

export function ModelConfig({ model, apiKey, onModelChange, onApiKeyChange }: ModelConfigProps) {
  const selectedModel = MODELS.find((m) => m.value === model) || MODELS[0];
  const [envKeys, setEnvKeys] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch('/api/keys')
      .then((r) => r.json())
      .then((data) => {
        setEnvKeys(data.keys || {});
        // Auto-load key for current provider
        const key = data.keys?.[selectedModel.provider];
        if (key && !apiKey) {
          onApiKeyChange(key);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    // When provider changes, load key from env or localStorage
    const envKey = envKeys[selectedModel.provider];
    if (envKey) {
      onApiKeyChange(envKey);
    } else {
      const saved = localStorage.getItem(`apikey_${selectedModel.provider}`);
      onApiKeyChange(saved || '');
    }
  }, [selectedModel.provider, envKeys]);

  const handleApiKeyChange = (key: string) => {
    onApiKeyChange(key);
    if (key) {
      localStorage.setItem(`apikey_${selectedModel.provider}`, key);
    }
  };

  const keySource = envKeys[selectedModel.provider] && apiKey === envKeys[selectedModel.provider]
    ? '(from .env)'
    : '';

  return (
    <div className="model-section">
      <div className="model-row">
        <div className="model-select-group">
          <label htmlFor="model-select">Model</label>
          <select
            id="model-select"
            value={model}
            onChange={(e) => {
              const m = MODELS.find((x) => x.value === e.target.value)!;
              onModelChange(m.value, m.provider);
            }}
          >
            <optgroup label="Google Gemini">
              {MODELS.filter((m) => m.provider === 'gemini').map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </optgroup>
            <optgroup label="OpenAI">
              {MODELS.filter((m) => m.provider === 'openai').map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </optgroup>
            <optgroup label="Anthropic">
              {MODELS.filter((m) => m.provider === 'anthropic').map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </optgroup>
          </select>
        </div>

        <div className="apikey-group">
          <label htmlFor="api-key">
            {PROVIDER_LABELS[selectedModel.provider]} {keySource && <span className="key-source">{keySource}</span>}
          </label>
          <input
            id="api-key"
            type="password"
            placeholder="Paste your API key..."
            value={apiKey}
            onChange={(e) => handleApiKeyChange(e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
