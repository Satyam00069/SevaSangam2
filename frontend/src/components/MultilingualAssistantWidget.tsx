import { useState } from 'react';
import { Languages, Sparkles } from 'lucide-react';
import { Alert } from './ui/Alert';
import { Button } from './ui/Button';
import { Card, CardContent, CardHeader } from './ui/Card';
import { Select } from './ui/Select';
import { aiService } from '../services/aiService';
import { LANGUAGES } from '../utils/constants';

export function MultilingualAssistantWidget() {
  const [text, setText] = useState('');
  const [targetLanguage, setTargetLanguage] = useState('Hindi');
  const [mode, setMode] = useState<
    'TRANSLATE' | 'SUMMARISE' | 'FORM_ASSISTANCE' | 'PLATFORM_GUIDANCE'
  >('TRANSLATE');
  const [output, setOutput] = useState<string | null>(null);
  const [fallbackNote, setFallbackNote] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleRun = async () => {
    if (!text.trim()) return;
    setLoading(true);
    setFallbackNote(false);
    try {
      const res = await aiService.assist({
        text: text.trim(),
        targetLanguage,
        mode,
      });
      setOutput(res.outputText);
      setFallbackNote(res.fallbackUsed);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Languages className="h-4 w-4 text-[#0F766E]" />
          <h3 className="font-heading text-sm font-bold text-slate-900">
            Multilingual AI Assistant
          </h3>
        </div>
        <span className="text-xs text-slate-500">Powered by Gemini</span>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Task"
            value={mode}
            onChange={(e) => setMode(e.target.value as typeof mode)}
            options={[
              { value: 'TRANSLATE', label: 'Translate Message' },
              { value: 'SUMMARISE', label: 'Summarise Request' },
              { value: 'FORM_ASSISTANCE', label: 'Draft Help Request' },
              { value: 'PLATFORM_GUIDANCE', label: 'Platform Guidance' },
            ]}
          />
          <Select
            label="Target Language"
            value={targetLanguage}
            onChange={(e) => setTargetLanguage(e.target.value)}
            options={LANGUAGES.map((l) => ({ value: l.label, label: l.label }))}
          />
        </div>

        <textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Enter text to translate, summarise, or ask for form assistance..."
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
        />

        <Button size="sm" onClick={handleRun} loading={loading} disabled={!text.trim()}>
          <Sparkles className="h-3.5 w-3.5" />
          Run Assistant
        </Button>

        {output && (
          <div className="rounded-lg border border-teal-200 bg-teal-50/60 p-3 text-sm text-slate-800">
            {fallbackNote && (
              <Alert variant="warning" className="mb-2">
                Gemini API unavailable — showing original text fallback.
              </Alert>
            )}
            <p className="whitespace-pre-wrap">{output}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
