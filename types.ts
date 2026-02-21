export interface ListItem {
  id: string;
  label: string;
  text: string;
  speech: string;
  audioUrl?: string;
}

export interface VideoData {
  hook: string;
  items: ListItem[];
  revealDuration: number;
  theme: {
    bgColor: string;
    textColor: string;
    accentColor: string;
    cardColor: string;
  };
}

export interface GeminiResponse {
  hook: string;
  items: {
    label: string;
    text: string;
    speech: string;
  }[];
}