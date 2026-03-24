import React, { useRef, useEffect, useState, useImperativeHandle, forwardRef } from 'react';
import { VIDEO_WIDTH, VIDEO_HEIGHT, FPS, TIMING } from '../constants';
import { VideoData } from '../types';
import { drawFrame } from '../utils/canvasUtils';
import { Play, Pause, RotateCcw } from 'lucide-react';

interface VideoPreviewProps {
  data: VideoData;
}

export interface VideoPreviewRef {
  startRecording: () => Promise<void>;
}

const VideoPreview = forwardRef<VideoPreviewRef, VideoPreviewProps>(({ data }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const requestRef = useRef<number>(0);
  
  // Audio Context and Buffers
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioBuffersRef = useRef<Map<number | string, AudioBuffer>>(new Map()); // Use string 'hook' for hook audio
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const playedIndicesRef = useRef<Set<number | string>>(new Set());

  // Calculate total duration based on dynamic reveal speed
  // Start Time = Fixed Start Time
  const listStartTime = TIMING.LIST_START;
  const durationPerItem = data.revealDuration || 1.5;
  const itemCount = data.items.length;
  // Increased buffer to 4s to allow last audio to finish
  const totalDuration = listStartTime + (itemCount * durationPerItem) + 4; 

  // Drawing Loop
  const render = (time: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawFrame(ctx, time, data, listStartTime);
  };

  // Initialize Audio Context
  useEffect(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
  }, []);

  // Load Audio Buffers when data changes
  useEffect(() => {
    const loadBuffers = async () => {
      if (!audioContextRef.current) return;
      
      const newBuffers = new Map<number | string, AudioBuffer>();
      
      for (let i = 0; i < data.items.length; i++) {
        const item = data.items[i];
        if (item.audioUrl) {
          try {
            const response = await fetch(item.audioUrl);
            if (!response.ok) throw new Error(`Fetch failed with status ${response.status}`);
            const arrayBuffer = await response.arrayBuffer();
            
            if (arrayBuffer.byteLength === 0) {
              throw new Error("Received empty audio data");
            }

            // Diagnostic: Check first few bytes (ID3 or MP3 sync)
            const view = new Uint8Array(arrayBuffer);
            const header = Array.from(view.slice(0, 4)).map(b => b.toString(16).padStart(2, '0')).join(' ');
            console.log(`Item ${i} audio header: ${header}, size: ${arrayBuffer.byteLength}`);

            try {
              const audioBuffer = await audioContextRef.current.decodeAudioData(arrayBuffer);
              newBuffers.set(i, audioBuffer);
            } catch (decodeError) {
              console.error(`Decode error for item ${i}:`, decodeError);
              // If it's a small buffer, it might be an error message hidden in a 200 response
              if (arrayBuffer.byteLength < 1000) {
                const text = new TextDecoder().decode(view);
                console.error(`Potential error message in audio data: ${text}`);
              }
              throw decodeError;
            }
          } catch (e) {
            console.error(`Failed to load audio for item ${i}`, e);
          }
        }
      }
      audioBuffersRef.current = newBuffers;
    };
    
    loadBuffers();
  }, [data.items]);

  // Play Audio Helper
  const playAudio = (key: number | string, startTime: number = 0, destination?: MediaStreamAudioDestinationNode) => {
    if (!audioContextRef.current || !audioBuffersRef.current.has(key)) return;
    
    // Stop any currently playing audio to prevent overlap
    stopAllAudio();

    const buffer = audioBuffersRef.current.get(key);
    if (!buffer) return;

    const source = audioContextRef.current.createBufferSource();
    source.buffer = buffer;
    
    if (destination) {
        source.connect(destination);
    } else {
        source.connect(audioContextRef.current.destination);
    }
    
    source.start(startTime);
    activeSourcesRef.current.push(source);
    
    source.onended = () => {
        activeSourcesRef.current = activeSourcesRef.current.filter(s => s !== source);
    };
  };

  // Stop all audio
  const stopAllAudio = () => {
    activeSourcesRef.current.forEach(source => {
        try { source.stop(); } catch (e) {}
    });
    activeSourcesRef.current = [];
  };

  // Playback Loop
  useEffect(() => {
    let lastTimestamp = 0;
    
    const loop = (timestamp: number) => {
      if (!lastTimestamp) lastTimestamp = timestamp;
      const deltaTime = (timestamp - lastTimestamp) / 1000;
      lastTimestamp = timestamp;

      if (isPlaying) {
        setCurrentTime(prev => {
          const next = prev + deltaTime;
          
          // Check for audio triggers
          data.items.forEach((_, index) => {
             const itemStart = listStartTime + (index * (data.revealDuration || 1.5));
             // If we just passed the start time and haven't played it yet
             if (next >= itemStart && prev < itemStart && !playedIndicesRef.current.has(index)) {
                 playAudio(index);
                 playedIndicesRef.current.add(index);
             }
          });

          if (next >= totalDuration) {
            setIsPlaying(false);
            return 0;
          }
          return next;
        });
      }
      
      requestRef.current = requestAnimationFrame(loop);
    };

    requestRef.current = requestAnimationFrame(loop);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [isPlaying, totalDuration, data, listStartTime]);

  // Effect to draw whenever currentTime changes
  useEffect(() => {
    render(currentTime);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTime, data]);

  const togglePlay = () => {
      if (!isPlaying) {
          // Resume audio context if suspended
          if (audioContextRef.current?.state === 'suspended') {
              audioContextRef.current.resume();
          }
          // Reset played indices if starting from 0 (handled in reset, but check here)
          if (currentTime === 0) {
              playedIndicesRef.current.clear();
          }
      } else {
          stopAllAudio();
      }
      setIsPlaying(!isPlaying);
  };

  const reset = () => {
    setIsPlaying(false);
    setCurrentTime(0);
    stopAllAudio();
    playedIndicesRef.current.clear();
  };

  // Recording Logic
  useImperativeHandle(ref, () => ({
    startRecording: async () => {
      const canvas = canvasRef.current;
      if (!canvas || !audioContextRef.current) return;

      setIsPlaying(false);
      setCurrentTime(0);
      stopAllAudio();
      playedIndicesRef.current.clear();

      // Resume context
      await audioContextRef.current.resume();

      // Create destination for recording
      const audioDestination = audioContextRef.current.createMediaStreamDestination();
      
      // Attempt MP4 first
      const mimeType = 'video/mp4; codecs="avc1.42E01E, mp4a.40.2"';
      const fallbackType = 'video/webm';
      
      // Higher bitrate for 60fps
      const options = MediaRecorder.isTypeSupported(mimeType)
        ? { mimeType, videoBitsPerSecond: 12000000 } // 12 Mbps for high quality 60fps
        : { mimeType: fallbackType, videoBitsPerSecond: 12000000 };

      console.log(`Exporting using mimeType: ${options.mimeType}`);

      const canvasStream = canvas.captureStream(FPS);
      // Combine tracks
      const combinedStream = new MediaStream([
          ...canvasStream.getVideoTracks(),
          ...audioDestination.stream.getAudioTracks()
      ]);

      const mediaRecorder = new MediaRecorder(combinedStream, options);
      const chunks: Blob[] = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      return new Promise<void>((resolve, reject) => {
        mediaRecorder.onstop = () => {
          const blob = new Blob(chunks, { type: options.mimeType });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          // Ensure correct extension
          const ext = options.mimeType.includes('mp4') ? 'mp4' : 'webm';
          a.download = `ViralShort_${Date.now()}.${ext}`;
          a.click();
          URL.revokeObjectURL(url);
          resolve();
        };

        mediaRecorder.start();

        // Manual drive for recording to ensure smoothness and audio sync
        const startTime = performance.now();
        const recordLoop = (now: number) => {
            const elapsed = (now - startTime) / 1000;
            
            // Check audio triggers for recording
            data.items.forEach((_, index) => {
                const itemStart = listStartTime + (index * (data.revealDuration || 1.5));
                // Use a small epsilon or check if we passed it in this frame
                // Since we are driving manually, we can just check if elapsed >= start and not played
                if (elapsed >= itemStart && !playedIndicesRef.current.has(index)) {
                    // Play to the destination node
                    playAudio(index, 0, audioDestination);
                    playedIndicesRef.current.add(index);
                }
            });

            if (elapsed >= totalDuration) {
                mediaRecorder.stop();
                setCurrentTime(0);
                stopAllAudio();
                playedIndicesRef.current.clear();
                return;
            }
            
            setCurrentTime(elapsed); 
            // Pass listStartTime to drawFrame so it knows when to start revealing
            render(elapsed);
            
            requestAnimationFrame(recordLoop);
        };
        
        requestAnimationFrame(recordLoop);
      });
    }
  }));

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative shadow-2xl rounded-sm overflow-hidden border border-slate-700 bg-black">
        <canvas
          ref={canvasRef}
          width={VIDEO_WIDTH}
          height={VIDEO_HEIGHT}
          className="w-[360px] h-[640px] object-contain bg-white" 
          style={{ maxHeight: '80vh' }}
        />
        
        <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/50 to-transparent flex justify-center gap-4 opacity-0 hover:opacity-100 transition-opacity">
           <button 
             onClick={togglePlay}
             className="p-3 bg-black/80 text-white rounded-full hover:bg-black transition border border-white/20"
           >
             {isPlaying ? <Pause size={24} /> : <Play size={24} />}
           </button>
           <button 
             onClick={reset}
             className="p-3 bg-black/80 text-white rounded-full hover:bg-black transition border border-white/20"
           >
             <RotateCcw size={24} />
           </button>
        </div>
      </div>
      <div className="text-slate-400 text-sm font-mono">
        {currentTime.toFixed(1)}s / {totalDuration.toFixed(1)}s
      </div>
    </div>
  );
});

VideoPreview.displayName = 'VideoPreview';
export default VideoPreview;