import { useState, useRef, useEffect } from 'react'
import { Bot, User, X, MessageSquare, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { streamAgentChat, type DisplayMessage } from '@/lib/skipAi'
import pb from '@/lib/pocketbase/client'

export function ClientChat() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<DisplayMessage[]>([])
  const [input, setInput] = useState('')
  const [convId, setConvId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, open])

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
      const res = await fetch(`${import.meta.env.VITE_POCKETBASE_URL}/backend/v1/client-ask`, {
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
    <>
      {!open && (
        <Button
          onClick={() => setOpen(true)}
          className="fixed bottom-6 right-6 w-14 h-14 rounded-full shadow-xl bg-teal-600 hover:bg-teal-700 text-white flex items-center justify-center transition-transform hover:scale-105 z-50"
        >
          <MessageSquare size={24} />
        </Button>
      )}

      {open && (
        <div className="fixed bottom-6 right-6 w-[350px] max-w-[calc(100vw-2rem)] h-[500px] max-h-[calc(100vh-2rem)] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col z-50 animate-fade-in-up">
          <div className="p-4 bg-teal-600 text-white rounded-t-2xl flex items-center justify-between shrink-0 shadow-sm">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center">
                <Bot size={18} />
              </div>
              <div>
                <h3 className="font-semibold text-sm">Assistente Gestor</h3>
                <p className="text-[10px] text-teal-100">Estou aqui para ajudar</p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="text-white hover:bg-teal-700 rounded-full h-8 w-8"
              onClick={() => setOpen(false)}
            >
              <X size={18} />
            </Button>
          </div>

          <ScrollArea className="flex-1 p-4 bg-slate-50">
            <div className="space-y-4 pb-2">
              {messages.length === 0 && (
                <div className="text-center text-xs text-slate-500 mt-4 bg-white p-3 rounded-lg border border-slate-100 shadow-sm">
                  Olá! Sou seu assistente virtual. Posso ajudar com suas tarefas, agendamentos e
                  documentos. Como posso te auxiliar hoje?
                </div>
              )}
              {messages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex gap-2 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
                >
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 shadow-sm mt-1 ${msg.role === 'user' ? 'bg-blue-600 text-white' : 'bg-teal-100 text-teal-700'}`}
                  >
                    {msg.role === 'user' ? <User size={12} /> : <Bot size={12} />}
                  </div>
                  <div
                    className={`p-3 rounded-2xl max-w-[80%] text-sm shadow-sm leading-relaxed whitespace-pre-wrap ${msg.role === 'user' ? 'bg-blue-600 text-white rounded-tr-sm' : 'bg-white border border-slate-100 text-slate-800 rounded-tl-sm'}`}
                  >
                    {msg.content || <span className="animate-pulse">...</span>}
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          </ScrollArea>

          <form
            onSubmit={sendMessage}
            className="p-3 border-t border-slate-100 bg-white rounded-b-2xl flex gap-2 shrink-0"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Digite sua dúvida..."
              className="flex-1 shadow-none text-sm h-10 border-slate-200 focus-visible:ring-teal-600"
            />
            <Button
              type="submit"
              disabled={loading || !input.trim()}
              className="bg-teal-600 hover:bg-teal-700 text-white w-10 h-10 p-0 rounded-full shrink-0"
            >
              <Send size={16} className={input.trim() ? 'ml-0.5' : ''} />
            </Button>
          </form>
        </div>
      )}
    </>
  )
}
