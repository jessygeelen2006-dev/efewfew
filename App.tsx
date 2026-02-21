import React, { useState, useRef } from 'react';
import EditorControls from './components/EditorControls';
import VideoPreview, { VideoPreviewRef } from './components/VideoPreview';
import { VideoData } from './types';
import { DEFAULT_VIDEO_DATA } from './constants';

const App: React.FC = () => {
  const [data, setData] = useState<VideoData>(DEFAULT_VIDEO_DATA);
  const [isExporting, setIsExporting] = useState(false);
  const previewRef = useRef<VideoPreviewRef>(null);

  const handleExport = async () => {
    if (previewRef.current) {
      setIsExporting(true);
      try {
        await previewRef.current.startRecording();
      } catch (error) {
        console.error("Export failed", error);
        alert("Could not export video. Please try again.");
      } finally {
        setIsExporting(false);
      }
    }
  };

  return (
    <div className="flex flex-col md:flex-row h-screen w-full bg-slate-900 overflow-hidden">
      {/* Left Sidebar - Controls */}
      <div className="md:h-full order-2 md:order-1 flex-shrink-0">
         <EditorControls 
           data={data} 
           onChange={setData} 
           onExport={handleExport}
           isExporting={isExporting}
         />
      </div>

      {/* Right Area - Preview */}
      <div className="flex-1 h-full bg-[#050914] flex flex-col items-center justify-center p-4 md:p-10 order-1 md:order-2 overflow-auto">
        <div className="mb-4 text-slate-500 font-medium uppercase tracking-widest text-xs">
           Live Preview (9:16)
        </div>
        <VideoPreview ref={previewRef} data={data} />
        <div className="mt-8 text-center max-w-lg text-slate-500 text-sm">
          <p>The exported video will be 1080x1920 (HD). It includes the hook animation, list reveal sequence, and runs for approx. 15 seconds.</p>
        </div>
      </div>
    </div>
  );
};

export default App;
