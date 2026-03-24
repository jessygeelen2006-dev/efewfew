import React, { useState, useRef } from 'react';
import { VideoData, ListItem } from '../types';
import { Wand2, Download, Video, Loader2, Mic, Play } from 'lucide-react';
import { generateScript, generateScriptFromAudio } from '../services/gemini';

interface EditorControlsProps {
  data: VideoData;
  onChange: (newData: VideoData) => void;
  onExport: () => Promise<void>;
  isExporting: boolean;
}

const EditorControls: React.FC<EditorControlsProps> = ({ data, onChange, onExport, isExporting }) => {
  const [topic, setTopic] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const applyGeneratedData = async (response: { hook: string, hookSpeech: string, items: { label: string, text: string, speech: string }[] }) => {
    const newItems = response.items.map((item, idx) => ({
      id: idx.toString(),
      label: item.label,
      text: item.text,
      speech: item.speech,
    }));
    
    // Update data immediately with text
    const newData = {
      ...data,
      hook: response.hook,
      items: newItems
    };
    onChange(newData);

    // Generate Audio in background
    setIsGenerating(true);
    try {
        const itemsWithAudio = [...newItems];
        for (let i = 0; i < itemsWithAudio.length; i++) {
            const item = itemsWithAudio[i];
            if (item.speech) {
                try {
                    const ttsResponse = await fetch('/api/tts', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ text: item.speech }),
                    });
                    if (ttsResponse.ok) {
                        const blob = await ttsResponse.blob();
                        const url = URL.createObjectURL(blob);
                        itemsWithAudio[i] = { ...item, audioUrl: url };
                    }
                } catch (e) {
                    console.error("TTS Error for item " + i, e);
                }
            }
        }
        onChange({ ...newData, items: itemsWithAudio });
    } catch (e) {
        console.error("Audio Generation failed", e);
    } finally {
        setIsGenerating(false);
    }
  };

  const handleGenerate = async () => {
    if (!topic) return;
    setIsGenerating(true);
    try {
      const response = await generateScript(topic);
      await applyGeneratedData(response);
    } catch (e) {
      alert("Failed to generate script. Check console or API key.");
      setIsGenerating(false);
    }
  };

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsGenerating(true);
    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64String = reader.result as string;
        // Remove data URL prefix (e.g. "data:audio/mp3;base64,")
        const base64Data = base64String.split(',')[1];
        const mimeType = file.type;

        const response = await generateScriptFromAudio(base64Data, mimeType);
        await applyGeneratedData(response);
        setIsGenerating(false);
        // Clear input so same file can be selected again if needed
        if (fileInputRef.current) fileInputRef.current.value = '';
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error(error);
      alert("Failed to analyze audio.");
      setIsGenerating(false);
    }
  };

  const updateItem = (index: number, field: keyof ListItem, value: string) => {
    const newItems = [...data.items];
    newItems[index] = { ...newItems[index], [field]: value };
    onChange({ ...data, items: newItems });
  };

  const updateTheme = (field: keyof typeof data.theme, value: string) => {
    onChange({ ...data, theme: { ...data.theme, [field]: value } });
  };

  const [bulkTopics, setBulkTopics] = useState('');
  const [isBulkProcessing, setIsBulkProcessing] = useState(false);
  const [bulkStatus, setBulkStatus] = useState('');
  const [bulkProgress, setBulkProgress] = useState({ current: 0, total: 0 });

  const processBulkQueue = async () => {
    const topics = bulkTopics.split('\n').filter(t => t.trim());
    if (topics.length === 0) return;

    setIsBulkProcessing(true);
    setBulkProgress({ current: 0, total: topics.length });

    for (let i = 0; i < topics.length; i++) {
        const currentTopic = topics[i];
        setBulkStatus(`Generating script for: "${currentTopic}"...`);
        setBulkProgress({ current: i + 1, total: topics.length });
        
        // 1. Generate Script & Audio
        try {
            const response = await generateScript(currentTopic);
            await applyGeneratedData(response);
        } catch (e) {
            console.error(`Failed to generate for topic: ${currentTopic}`, e);
            setBulkStatus(`Error on "${currentTopic}". Skipping...`);
            await new Promise(resolve => setTimeout(resolve, 2000));
            continue;
        }

        // 2. Wait for audio buffers to load in Preview (approximate safe delay)
        setBulkStatus(`Preparing audio for: "${currentTopic}"...`);
        await new Promise(resolve => setTimeout(resolve, 3000));

        // 3. Export Video
        setBulkStatus(`Exporting video for: "${currentTopic}"...`);
        try {
            await onExport();
        } catch (e) {
            console.error(`Failed to export video for topic: ${currentTopic}`, e);
        }

        // 4. Pause between videos (1-2 minutes as requested)
        if (i < topics.length - 1) {
            const pauseSeconds = 60 + Math.floor(Math.random() * 60); // 60-120s
            for (let s = pauseSeconds; s > 0; s--) {
                setBulkStatus(`Paused. Next video in ${s}s...`);
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }
    }

    setIsBulkProcessing(false);
    setBulkStatus('Bulk generation complete!');
    setTimeout(() => setBulkStatus(''), 5000);
  };

  return (
    <div className="flex flex-col h-full bg-slate-800 p-6 overflow-y-auto w-full md:w-[450px] shadow-xl z-10 border-r border-slate-700">
      <h1 className="text-2xl font-bold mb-6 text-sky-400 flex items-center gap-2">
        <Video className="w-8 h-8" />
        ViralShorts
      </h1>

      {/* Bulk Generator Section */}
      <div className="bg-slate-700/50 p-4 rounded-xl mb-8 border border-slate-600">
        <label className="block text-xs font-semibold uppercase text-slate-400 mb-2">
          🚀 Bulk Generator (Slow Mode)
        </label>
        <textarea
            value={bulkTopics}
            onChange={(e) => setBulkTopics(e.target.value)}
            placeholder="Paste multiple topics here (one per line)..."
            className="w-full h-24 bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-sky-500 outline-none mb-3 resize-none"
            disabled={isBulkProcessing}
        />
        {isBulkProcessing ? (
            <div className="bg-slate-800 p-3 rounded-lg border border-slate-600 text-center">
                <div className="text-sky-400 font-bold text-sm mb-1">
                    Processing {bulkProgress.current} / {bulkProgress.total}
                </div>
                <div className="text-xs text-slate-400 animate-pulse">
                    {bulkStatus}
                </div>
            </div>
        ) : (
            <button
                onClick={processBulkQueue}
                disabled={!bulkTopics.trim() || isGenerating}
                className="w-full bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg flex items-center justify-center gap-2 transition-colors text-sm font-bold"
            >
                <Wand2 className="w-4 h-4" /> Start Bulk Generation
            </button>
        )}
      </div>

      {/* AI Generator Section */}
      <div className="bg-slate-700/50 p-4 rounded-xl mb-8 border border-slate-600">
        <label className="block text-xs font-semibold uppercase text-slate-400 mb-2">
          ✨ Generate with AI
        </label>
        
        {/* Text Input */}
        <div className="flex gap-2 mb-3">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic (e.g. Smoking Cost)..."
            className="flex-1 bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-sky-500 outline-none"
          />
          <button
            onClick={handleGenerate}
            disabled={isGenerating || !topic}
            className="bg-sky-500 hover:bg-sky-600 disabled:opacity-50 text-white px-4 py-2 rounded-lg flex items-center justify-center transition-colors"
          >
            {isGenerating && topic ? <Loader2 className="animate-spin w-5 h-5" /> : <Wand2 className="w-5 h-5" />}
          </button>
        </div>

        {/* Audio Input */}
        <div className="relative">
            <input 
                type="file" 
                ref={fileInputRef}
                accept="audio/*" 
                onChange={handleAudioUpload}
                className="hidden" 
            />
            <button 
                onClick={() => fileInputRef.current?.click()}
                disabled={isGenerating}
                className="w-full bg-slate-800 hover:bg-slate-900 border border-slate-600 text-slate-300 px-4 py-3 rounded-lg flex items-center justify-center gap-2 transition-colors text-sm font-medium"
            >
                {isGenerating && !topic ? (
                    <>
                        <Loader2 className="animate-spin w-4 h-4" /> Analyzing Audio...
                    </>
                ) : (
                    <>
                        <Mic className="w-4 h-4 text-sky-400" /> Upload Audio to Auto-Generate
                    </>
                )}
            </button>
        </div>
      </div>

      {/* Manual Editors */}
      <div className="space-y-6 flex-1">
        
        {/* Hook */}
        <div>
          <label className="block text-xs font-semibold uppercase text-slate-400 mb-1">Hook / Opening</label>
          <textarea
            value={data.hook}
            onChange={(e) => onChange({ ...data, hook: e.target.value })}
            className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-sky-500 outline-none h-20 resize-none font-bold text-lg mb-2"
            placeholder="Title on screen..."
          />
        </div>

        {/* List Items */}
        <div className="space-y-4">
           <label className="block text-xs font-semibold uppercase text-slate-400">List Items (1-5)</label>
           {data.items.map((item, idx) => (
             <div key={item.id} className="bg-slate-700/30 p-3 rounded-lg border border-slate-600/50 flex gap-3 items-start">
                <div className="w-8 h-8 bg-slate-600 rounded-full flex items-center justify-center font-bold text-slate-300 text-sm shrink-0">
                  {idx + 1}
                </div>
                <div className="flex-1 space-y-2">
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) => updateItem(idx, 'label', e.target.value)}
                    placeholder="Label (e.g. 1 Time)"
                    className="w-full bg-slate-900 border border-slate-600 rounded px-2 py-1 text-sm font-bold text-sky-300"
                  />
                  <input
                    type="text"
                    value={item.text}
                    onChange={(e) => updateItem(idx, 'text', e.target.value)}
                    placeholder="Explanation..."
                    className="w-full bg-slate-900 border border-slate-600 rounded px-2 py-1 text-sm"
                  />
                  <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={item.speech || ''}
                        onChange={(e) => updateItem(idx, 'speech', e.target.value)}
                        placeholder="Voice-over text..."
                        className="flex-1 bg-slate-900 border border-slate-600 rounded px-2 py-1 text-xs text-slate-400 italic"
                      />
                      {item.audioUrl && (
                        <button 
                            onClick={() => new Audio(item.audioUrl).play()} 
                            className="p-1 bg-slate-800 hover:bg-slate-700 rounded border border-slate-600 text-green-400 transition-colors"
                            title="Preview Audio"
                        >
                            <Play className="w-3 h-3" />
                        </button>
                      )}
                  </div>
                </div>
             </div>
           ))}
        </div>

        {/* Animation Settings */}
        <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase text-slate-400">
                Reveal Animation Speed (sec)
            </label>
            <div className="flex items-center gap-3">
                <input 
                    type="range" 
                    min="0.5" 
                    max="10.0" 
                    step="0.1" 
                    value={data.revealDuration || 1.5} 
                    onChange={(e) => onChange({ ...data, revealDuration: parseFloat(e.target.value) })}
                    className="flex-1 h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-sky-500"
                />
                <span className="text-sm font-mono text-sky-400 w-12 text-right">
                    {(data.revealDuration || 1.5).toFixed(1)}s
                </span>
            </div>
        </div>

        {/* Theme */}
        <div>
           <label className="block text-xs font-semibold uppercase text-slate-400 mb-2">Theme Colors</label>
           <div className="grid grid-cols-2 gap-2">
             <div className="flex items-center gap-2 bg-slate-900 p-2 rounded border border-slate-600">
                <input 
                  type="color" 
                  value={data.theme.bgColor} 
                  onChange={(e) => updateTheme('bgColor', e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer bg-transparent" 
                />
                <span className="text-xs text-slate-400">Background</span>
             </div>
             <div className="flex items-center gap-2 bg-slate-900 p-2 rounded border border-slate-600">
                <input 
                  type="color" 
                  value={data.theme.accentColor} 
                  onChange={(e) => updateTheme('accentColor', e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer bg-transparent" 
                />
                <span className="text-xs text-slate-400">Accent</span>
             </div>
             <div className="flex items-center gap-2 bg-slate-900 p-2 rounded border border-slate-600">
                <input 
                  type="color" 
                  value={data.theme.cardColor} 
                  onChange={(e) => updateTheme('cardColor', e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer bg-transparent" 
                />
                <span className="text-xs text-slate-400">Cards</span>
             </div>
             <div className="flex items-center gap-2 bg-slate-900 p-2 rounded border border-slate-600">
                <input 
                  type="color" 
                  value={data.theme.textColor} 
                  onChange={(e) => updateTheme('textColor', e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer bg-transparent" 
                />
                <span className="text-xs text-slate-400">Text</span>
             </div>
           </div>
        </div>

      </div>

      <div className="mt-6 pt-6 border-t border-slate-700">
        <button
          onClick={onExport}
          disabled={isExporting}
          className="w-full bg-green-600 hover:bg-green-700 disabled:bg-slate-600 disabled:cursor-not-allowed text-white font-bold py-4 rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg hover:scale-[1.02] active:scale-[0.98]"
        >
          {isExporting ? (
            <>
              <Loader2 className="animate-spin" /> Rendering MP4...
            </>
          ) : (
            <>
              <Download /> Export Video
            </>
          )}
        </button>
      </div>
    </div>
  );
};

export default EditorControls;