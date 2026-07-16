import { useState, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { extractInvoiceFromPdf, type ExtractedInvoiceData } from '@/services/invoice-extract'
import { createTransaction } from '@/services/transactions'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { FileUp, Loader2, AlertCircle, Check } from 'lucide-react'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  userId?: string
  onSaved: () => void
}

type Step = 'upload' | 'processing' | 'review' | 'error'

const emptyForm: ExtractedInvoiceData = {
  description: '',
  amount: 0,
  type: 'saida',
  date: new Date().toISOString().slice(0, 10),
  category: '',
}

export function InvoiceUploadDialog({ open, onOpenChange, userId, onSaved }: Props) {
  const [step, setStep] = useState<Step>('upload')
  const [errorMsg, setErrorMsg] = useState('')
  const [form, setForm] = useState<ExtractedInvoiceData>(emptyForm)
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      toast.error('Apenas arquivos PDF são aceitos')
      return
    }
    setStep('processing')
    try {
      const res = await extractInvoiceFromPdf(file)
      if (res.success && res.data) {
        setForm(res.data)
        setStep('review')
      } else {
        setErrorMsg(res.error || 'Erro ao processar a fatura')
        setStep('error')
      }
    } catch (err) {
      setErrorMsg(getErrorMessage(err))
      setStep('error')
    }
    if (inputRef.current) inputRef.current.value = ''
  }

  const handleConfirm = async () => {
    setSaving(true)
    try {
      await createTransaction({
        description: form.description,
        amount: Number(form.amount),
        type: form.type,
        date: form.date,
        category: form.category,
        created_by: userId || '',
      })
      toast.success('Transação criada com sucesso!')
      handleClose()
      onSaved()
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
    setSaving(false)
  }

  const handleClose = () => {
    setStep('upload')
    setErrorMsg('')
    setForm(emptyForm)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Processar Fatura PDF</DialogTitle>
        </DialogHeader>

        {step === 'upload' && (
          <div
            className="border-2 border-dashed border-slate-300 rounded-lg p-8 text-center cursor-pointer hover:border-teal-500 transition-colors"
            onClick={() => inputRef.current?.click()}
          >
            <FileUp className="w-10 h-10 mx-auto text-slate-400 mb-2" />
            <p className="text-sm text-slate-600 font-medium">
              Clique para selecionar um arquivo PDF
            </p>
            <p className="text-xs text-slate-400 mt-1">A IA extrairá os dados automaticamente</p>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={handleFile}
            />
          </div>
        )}

        {step === 'processing' && (
          <div className="py-12 text-center">
            <Loader2 className="w-10 h-10 mx-auto text-teal-600 animate-spin mb-3" />
            <p className="text-sm text-slate-600 font-medium">Processando fatura...</p>
            <p className="text-xs text-slate-400 mt-1">A IA está extraindo os dados do documento</p>
          </div>
        )}

        {step === 'error' && (
          <div className="py-8 text-center">
            <AlertCircle className="w-10 h-10 mx-auto text-red-500 mb-3" />
            <p className="text-sm text-slate-600 mb-4">{errorMsg}</p>
            <Button variant="outline" onClick={() => setStep('upload')}>
              Tentar novamente
            </Button>
          </div>
        )}

        {step === 'review' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-green-600 bg-green-50 rounded-lg p-3">
              <Check className="w-4 h-4" />
              Dados extraídos! Revise antes de confirmar.
            </div>
            <div>
              <Label>Descrição</Label>
              <Input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Valor (R$)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.amount || ''}
                  onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label>Tipo</Label>
                <Select
                  value={form.type}
                  onValueChange={(v) => setForm({ ...form, type: v as 'entrada' | 'saida' })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="entrada">Entrada</SelectItem>
                    <SelectItem value="saida">Saída</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Data</Label>
                <Input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                />
              </div>
              <div>
                <Label>Categoria</Label>
                <Input
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                />
              </div>
            </div>
            <Button
              onClick={handleConfirm}
              disabled={saving}
              className="w-full bg-teal-600 hover:bg-teal-700 text-white"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 mr-1 animate-spin" />
              ) : (
                <Check className="w-4 h-4 mr-1" />
              )}
              {saving ? 'Salvando...' : 'Confirmar Transação'}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
