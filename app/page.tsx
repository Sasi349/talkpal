'use client';

import { useState, useRef, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { HoldToTalkButton } from '@/components/HoldToTalkButton';
import { Loader2 } from 'lucide-react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Play audio when audioUrl changes
  useEffect(() => {
    if (audioUrl) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      audioRef.current = new Audio(audioUrl);

      // Try to play, with user-friendly error handling
      const playPromise = audioRef.current.play();

      if (playPromise !== undefined) {
        playPromise.catch(err => {
          console.log('Autoplay prevented. Audio will play after user interaction.');
          console.log(err);
          // Audio will play automatically once user interacts with the page
        });
      }
    }
  }, [audioUrl]);

  // Initial greeting
  useEffect(() => {
    const initConversation = async () => {
      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isInitial: true })
        });

        if (!response.ok) throw new Error('Failed to initialize conversation');

        const data = await response.json();
        setMessages([{ role: 'assistant', content: data.aiText }]);
        setAudioUrl(data.audioUrl);
      } catch (error) {
        console.error('Error initializing conversation:', error);
      }
    };

    if (messages.length === 0) {
      initConversation();
    }
  }, [messages.length]);

  const handleAudioRecorded = async (audioBlob: Blob) => {
    setHasInteracted(true); // Mark that user has interacted
    setIsProcessing(true);

    try {
      // Convert blob to base64
      const reader = new FileReader();
      reader.readAsDataURL(audioBlob);

      reader.onloadend = async () => {
        const base64Audio = reader.result as string;

        // Send to API
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioData: base64Audio,
            conversationHistory: messages
          })
        });

        if (!response.ok) {
          throw new Error('Failed to process audio');
        }

        const data = await response.json();

        // Add user message
        setMessages(prev => [...prev, { role: 'user', content: data.userText }]);

        // Add AI response
        setTimeout(() => {
          setMessages(prev => [...prev, { role: 'assistant', content: data.aiText }]);
          setAudioUrl(data.audioUrl);
        }, 100);

        setIsProcessing(false);
      };
    } catch (error) {
      console.error('Error processing audio:', error);
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-linear-to-b from-blue-50 to-white">
      {/* Header */}
      <Card className="m-4 p-4 shadow-md">
        <div className="flex items-center gap-3">
          <Avatar className="h-12 w-12 bg-blue-500">
            <AvatarFallback className="text-white text-lg font-semibold">TP</AvatarFallback>
          </Avatar>
          <div>
            <h1 className="text-xl font-bold text-gray-800">TalkPal</h1>
            <p className="text-sm text-gray-500">Your AI Communication Partner</p>
          </div>
        </div>
        {!hasInteracted && messages.length === 0 && (
          <div className="mt-3 p-2 bg-blue-50 rounded-md">
            <p className="text-xs text-blue-700">👋 Press the microphone button below to start talking!</p>
          </div>
        )}
      </Card>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-4">
        {messages.map((message, index) => (
          <div
            key={index}
            className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[80%] rounded-lg px-4 py-3 ${message.role === 'user'
                ? 'bg-blue-500 text-white'
                : 'bg-white text-gray-800 shadow-sm border border-gray-200'
                }`}
            >
              <p className="text-sm">{message.content}</p>
            </div>
          </div>
        ))}
        {isProcessing && (
          <div className="flex justify-start">
            <div className="bg-white text-gray-800 shadow-sm border border-gray-200 rounded-lg px-4 py-3 flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <p className="text-sm">Processing...</p>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Hold to Talk Button */}
      <div className="p-6 bg-white border-t border-gray-200">
        <HoldToTalkButton
          onAudioRecorded={handleAudioRecorded}
          disabled={isProcessing}
        />
      </div>
    </div>
  );
}