'use client';
import { useEffect, useState } from 'react';
import { request } from '@/lib/client';
import { Button } from './ui/button';
import { Card } from './ui/card';
type Message = { id: string; recipient: string; subject: string; body: string; created_at: string };
export function LocalInbox() {
  const [messages, setMessages] = useState<Message[]>([]),
    [error, setError] = useState('');
  async function load() {
    try {
      const result = await request<{ messages: Message[] }>('/api/local/inbox');
      setMessages(result.messages);
      setError('');
    } catch (error) {
      setError((error as Error).message);
    }
  }
  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 5000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="shell py-12 max-w-3xl">
      <p className="eyebrow">Local development only</p>
      <h1 className="page-heading mt-3">Your test inbox.</h1>
      <p className="notice my-5">
        Captured sign-in codes, simulated staff verification codes and order emails. Nothing is sent
        to a real email address. This inbox is disabled in production.
      </p>
      <Button variant="outline" onClick={() => void load()}>
        Refresh inbox
      </Button>
      {error && (
        <p className="error-box mt-5" role="alert">
          {error}
        </p>
      )}
      <div className="space-y-4 mt-6">
        {messages.map((message) => (
          <Card key={message.id}>
            <p className="text-xs text-muted-foreground">
              To: {message.recipient} · {new Date(message.created_at).toLocaleString('en-GB')}
            </p>
            <h2 className="font-serif text-xl my-2">{message.subject}</h2>
            <p className="whitespace-pre-wrap text-sm">{message.body}</p>
          </Card>
        ))}
        {!messages.length && (
          <p className="text-sm">No captured messages yet. Request a sign-in code first.</p>
        )}
      </div>
    </div>
  );
}
