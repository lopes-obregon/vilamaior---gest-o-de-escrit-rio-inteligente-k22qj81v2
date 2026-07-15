import { useState, useRef, useEffect } from 'react'
import { streamAgentChat, type DisplayMessage } from '@/lib/skipAi'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Send, Bot, User } from 'lucide-react'

export default function Chat() {
  const [messages, setMessages] = useState<DisplayMessage[]>([])
  const [input, setInput] = useState('')
  const [convId, setConvId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim() || loading) return

    const userMsg: DisplayMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      created: new Date().toISOString(),
    }
    const botMsgId = (Date.now() + 1).toString()
    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: botMsgId, role: 'assistant', content: '', created: new Date().toISOString() },
    ])
    setInput('')
    setLoading(true)

    try {
      const controller = new AbortController()
      const res = await fetch(`${import.meta.env.VITE_POCKETBASE_URL}/backend/v1/ask-stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token },
        body: JSON.stringify({ message: input, conversation_id: convId }),
        signal: controller.signal,
      })

      const result = await streamAgentChat(res, {
        onChunk: (_, full) => {
          setMessages((prev) => prev.map((m) => (m.id === botMsgId ? { ...m, content: full } : m)))
        },
      })
      setConvId(result.conversation_id)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] bg-white rounded-xl shadow-sm border border-slate-200 animate-fade-in">
      <div className="p-4 border-b border-slate-100 bg-slate-50 rounded-t-xl shrink-0">
        <h2 className="font-semibold flex items-center gap-2 text-slate-800">
          <Bot className="w-5 h-5 text-teal-600" /> Chat Mei
        </h2>
        <p className="text-sm text-slate-500">
          A assistente virtual especialista do seu escritório.
        </p>
      </div>
      <ScrollArea className="flex-1 p-4" ref={scrollRef}>
        <div className="space-y-6 pb-4">
          {messages.length === 0 && (
            <div className="text-center text-slate-400 mt-10">
              Olá! Como posso ajudar você hoje?
            </div>
          )}
          {messages.map((msg, i) => (
            <div key={i} className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-sm ${msg.role === 'user' ? 'bg-blue-600 text-white' : 'bg-teal-100 text-teal-700'}`}
              >
                {msg.role === 'user' ? <User size={16} /> : <Bot size={16} />}
              </div>
              <div
                className={`p-4 rounded-2xl max-w-[85%] text-sm shadow-sm leading-relaxed whitespace-pre-wrap ${msg.role === 'user' ? 'bg-blue-600 text-white rounded-tr-sm' : 'bg-slate-50 border border-slate-100 text-slate-800 rounded-tl-sm'}`}
              >
                {msg.content || <span className="animate-pulse">Pensando...</span>}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      </ScrollArea>
      <form
        onSubmit={sendMessage}
        className="p-4 border-t border-slate-100 flex gap-2 shrink-0 bg-white rounded-b-xl"
      >
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Pergunte algo à Mei..."
          className="flex-1 shadow-sm focus-visible:ring-teal-600"
        />
        <Button
          type="submit"
          disabled={loading || !input.trim()}
          className="bg-teal-600 hover:bg-teal-700 text-white px-6"
        >
          <Send className="w-4 h-4" />
        </Button>
      </form>
    </div>
  )
}
