import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

const MIN = 15
const MAX = 255

export function NfseCancelDialog({
  open,
  onOpenChange,
  onConfirm,
  documentoNumero,
  submitting,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  onConfirm: (justificativa: string) => void
  documentoNumero?: string
  submitting?: boolean
}) {
  const [justificativa, setJustificativa] = useState('')
  const [erro, setErro] = useState('')

  useEffect(() => {
    if (open) {
      setJustificativa('')
      setErro('')
    }
  }, [open])

  const len = justificativa.trim().length
  const invalida = len > 0 && (len < MIN || len > MAX)

  const handleConfirm = () => {
    const j = justificativa.trim()
    if (j.length < MIN || j.length > MAX) {
      setErro(`A justificativa deve ter entre ${MIN} e ${MAX} caracteres.`)
      return
    }
    setErro('')
    onConfirm(j)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Cancelar NFS-e</DialogTitle>
          <DialogDescription>
            {documentoNumero
              ? `Informe o motivo do cancelamento da nota ${documentoNumero}.`
              : 'Informe o motivo do cancelamento da nota.'}{' '}
            A justificativa é obrigatória e deve ter entre {MIN} e {MAX} caracteres.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2 py-2">
          <Label htmlFor="nfse-cancel-justificativa">Justificativa</Label>
          <Textarea
            id="nfse-cancel-justificativa"
            value={justificativa}
            onChange={(e) => {
              setJustificativa(e.target.value)
              if (erro) setErro('')
            }}
            rows={4}
            maxLength={MAX}
            placeholder="Ex.: Nota emitida com valor incorreto da fatura."
            aria-invalid={invalida}
            aria-describedby="nfse-cancel-contador"
          />
          <p
            id="nfse-cancel-contador"
            className={`text-xs ${invalida ? 'text-destructive' : 'text-muted-foreground'}`}
          >
            {len} de {MIN}–{MAX} caracteres
          </p>
          {erro && (
            <p className="text-sm text-destructive" role="alert">
              {erro}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Voltar
          </Button>
          <Button
            variant="destructive"
            onClick={handleConfirm}
            disabled={submitting || len < MIN || len > MAX}
          >
            {submitting ? 'Cancelando…' : 'Confirmar cancelamento'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
