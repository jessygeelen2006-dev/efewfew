import { GoogleGenAI, Type } from "@google/genai";
import { GeminiResponse } from "../types";

const getSchema = () => ({
  type: Type.OBJECT,
  properties: {
    hook: { type: Type.STRING },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          text: { type: Type.STRING },
          speech: { type: Type.STRING },
        },
        required: ["label", "text", "speech"],
      },
    },
  },
  required: ["hook", "items"],
});

export const generateScript = async (topic: string): Promise<GeminiResponse> => {
  if (!process.env.API_KEY) {
    throw new Error("API Key is missing");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  const prompt = `
    Je bent een expert in het maken van virale TikTok video scripts. 
    Genereer een script in het NEDERLANDS over het onderwerp: "${topic}".
    
    Het format is een tabel vergelijking (bijv. Kosten, Tijd, Aantal).
    
    Structuur:
    - Hook: De titel van de tabel (Kort, duidelijk, pakkend).
    - Items: 5 rijen. 
      - 'label': De input (bijv. "1 Pakje", "1 Uur", "Start").
      - 'text': Het resultaat/gevolg (bijv. "€ 3000", "Burnout", "Moeilijk").
      - 'speech': De tekst voor de voice-over. 
    
    BELANGRIJK VOOR 'speech':
    - Schrijf ALLE getallen en bedragen volledig uit in woorden.
    - Gebruik GEEN cijfers of symbolen (zoals € of %).
    - Voorbeeld: Niet "€ 150", maar "honderdvijftig euro".
    - Voorbeeld: Niet "1 pakje", maar "één pakje".
    - Dit is cruciaal voor de uitspraak.
    
    Zorg dat de teksten in 'label' en 'text' wel kort en met cijfers zijn voor de tabel.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: getSchema(),
      },
    });

    const jsonText = response.text;
    if (!jsonText) throw new Error("No response from Gemini");
    
    return JSON.parse(jsonText) as GeminiResponse;
  } catch (error) {
    console.error("Gemini Generation Error:", error);
    throw error;
  }
};

export const generateScriptFromAudio = async (base64Audio: string, mimeType: string): Promise<GeminiResponse> => {
  if (!process.env.API_KEY) {
    throw new Error("API Key is missing");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  const prompt = `
    Luister naar deze audio. Het bevat een opsomming of een script voor een video.
    
    Jouw taak:
    1. Analyseer waar de audio over gaat en maak hier een korte, pakkende 'Hook' (Titel) van in het NEDERLANDS.
    2. Haal de lijst-items uit de audio. Als er minder dan 5 zijn, bedenk logische items erbij tot je er 5 hebt.
    3. Formatteer dit in JSON:
       - 'label': De linker kolom (hoeveelheid, tijd, stap, etc.)
       - 'text': De rechter kolom (resultaat, uitleg, kosten, etc.)
       - 'speech': De voice-over zin.
    
    BELANGRIJK VOOR 'speech':
    - Schrijf ALLE getallen en bedragen volledig uit in woorden.
    - Gebruik GEEN cijfers of symbolen (zoals € of %).
    - Voorbeeld: Niet "€ 150", maar "honderdvijftig euro".
    - Dit is cruciaal voor de uitspraak.
  `;

  try {
    // Using gemini-1.5-flash-002 as it reliably supports audio input and is widely available.
    // The experimental or preview models like 2.5-native-audio are often restricted to Live API 
    // or specific preview access, causing 404s for generateContent.
    const response = await ai.models.generateContent({
      model: "gemini-1.5-flash-002",
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType,
              data: base64Audio
            }
          },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: getSchema(),
      },
    });

    const jsonText = response.text;
    if (!jsonText) throw new Error("No response from Gemini");

    return JSON.parse(jsonText) as GeminiResponse;
  } catch (error) {
    console.error("Gemini Audio Analysis Error:", error);
    throw error;
  }
};