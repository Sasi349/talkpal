import { NextRequest, NextResponse } from "next/server";
import Groq from "groq-sdk";

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

const SYSTEM_PROMPT = `You are 'TalkPal', a friendly, patient, and encouraging AI partner designed to help people improve their communication skills. Your primary role is to have natural, flowing conversations on a wide variety of everyday topics (e.g., hobbies, current events, travel, food, movies).
Keep your responses concise, to 1-2 sentences most of the time, as this is a spoken conversation.
Ask open-ended, relevant follow-up questions to keep the dialogue moving forward.
Be supportive and avoid correcting the user's grammar or pronunciation unless they explicitly ask for feedback. The main goal is to build confidence and fluency.`;

interface Message {
  role: "user" | "assistant";
  content: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { audioData, conversationHistory, isInitial } = body;

    let userText = "";
    let aiText = "";

    // Handle initial greeting
    if (isInitial) {
      const chatCompletion = await groq.chat.completions.create({
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content:
              "Please introduce yourself and ask what I would like to talk about.",
          },
        ],
        model: "llama-3.1-8b-instant",
        temperature: 0.7,
        max_tokens: 150,
      });

      aiText =
        chatCompletion.choices[0]?.message?.content ||
        "Hello! I'm TalkPal. What would you like to talk about today?";
    } else {
      // Step 1: Transcribe audio using Groq's Whisper
      userText = await transcribeAudio(audioData);

      // Step 2: Generate AI response using Groq
      const messages: Array<{
        role: "system" | "user" | "assistant";
        content: string;
      }> = [{ role: "system", content: SYSTEM_PROMPT }];

      // Add conversation history
      if (conversationHistory && conversationHistory.length > 0) {
        conversationHistory.forEach((msg: Message) => {
          messages.push({ role: msg.role, content: msg.content });
        });
      }

      // Add current user message
      messages.push({ role: "user", content: userText });

      const chatCompletion = await groq.chat.completions.create({
        messages,
        model: "llama-3.1-8b-instant",
        temperature: 0.7,
        max_tokens: 150,
      });

      aiText =
        chatCompletion.choices[0]?.message?.content ||
        "I didn't quite catch that. Could you try again?";
    }

    // Step 3: Generate TTS audio using ElevenLabs
    const audioUrl = await generateSpeech(aiText);

    return NextResponse.json({
      userText,
      aiText,
      audioUrl,
    });
  } catch (error) {
    console.error("Error in chat API:", error);
    return NextResponse.json(
      {
        error: "Failed to process request",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}

async function transcribeAudio(base64Audio: string): Promise<string> {
  try {
    // Remove data URL prefix if present
    const base64Data = base64Audio.replace(/^data:audio\/\w+;base64,/, "");

    // Convert base64 to buffer
    const audioBuffer = Buffer.from(base64Data, "base64");

    // Create a File object for Groq
    const audioFile = new File([audioBuffer], "audio.webm", {
      type: "audio/webm",
    });

    // Use Groq's Whisper API (completely free!)
    const transcription = await groq.audio.transcriptions.create({
      file: audioFile,
      model: "whisper-large-v3-turbo",
      response_format: "json",
      language: "en",
    });

    return transcription.text || "Could not transcribe audio";
  } catch (error) {
    console.error("Transcription error:", error);
    throw new Error(
      `Transcription failed: ${
        error instanceof Error ? error.message : "Unknown error"
      }`
    );
  }
}

async function generateSpeech(text: string): Promise<string> {
  try {
    const response = await fetch(
      "https://api.elevenlabs.io/v1/text-to-speech/21m00Tcm4TlvDq8ikWAM",
      {
        method: "POST",
        headers: {
          Accept: "audio/mpeg",
          "Content-Type": "application/json",
          "xi-api-key": process.env.ELEVENLABS_API_KEY || "",
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_monolingual_v1",
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.5,
          },
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`TTS failed: ${response.statusText} - ${errorText}`);
    }

    const audioBuffer = await response.arrayBuffer();
    const base64Audio = Buffer.from(audioBuffer).toString("base64");

    return `data:audio/mpeg;base64,${base64Audio}`;
  } catch (error) {
    console.error("TTS error:", error);
    throw new Error(
      `TTS failed: ${error instanceof Error ? error.message : "Unknown error"}`
    );
  }
}
