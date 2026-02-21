import { VideoData } from './types';

export const DEFAULT_VIDEO_DATA: VideoData = {
  hook: "KOSTEN VAN ROKEN (PER JAAR)",
  items: [
    { id: '1', label: "1 Sigaret", text: "€ 150 per jaar" },
    { id: '2', label: "Halve Pak", text: "€ 1.825 per jaar" },
    { id: '3', label: "1 Pakje", text: "€ 3.650 per jaar" },
    { id: '4', label: "2 Pakjes", text: "€ 7.300 per jaar" },
    { id: '5', label: "5 Jaar", text: "€ 18.250 verbrand" },
  ],
  revealDuration: 1.2, // Default animation duration in seconds
  theme: {
    bgColor: '#ffffff', // White background
    textColor: '#000000', // Black text
    accentColor: '#000000', // Black grid lines
    cardColor: '#000000', // Black redact bars
  },
};

export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;
export const FPS = 60;

// Timing configuration (seconds)
export const TIMING = {
  HOOK_DURATION: 0, // No intro scene
  LIST_START: 0.5, // Start list almost immediately
  ITEM_REVEAL_INTERVAL: 2.5, // Time per item
  TRANSITION_SPEED: 1.0,
};