import { useState, useEffect } from 'react'
import { Check, ChevronsUpDown, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { getActiveCategories, createCategory, type Category } from '@/services/categories'
import { useRealtime } from '@/hooks/use-realtime'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import type { CategoryGroup } from '@/services/transactions'

interface CategorySelectProps {
  value: string
  onChange: (value: string) => void
  type?: 'entrada' | 'saida'
  categoryGroup?: CategoryGroup
}

export function CategorySelect({ value, onChange, type, categoryGroup }: CategorySelectProps) {
  const [open, setOpen] = useState(false)
  const [categories, setCategories] = useState<Category[]>([])
  const [creatingNew, setCreatingNew] = useState(false)
  const [newName, setNewName] = useState('')
  const [newType, setNewType] = useState<'entrada' | 'saida'>(type || 'saida')
  const [newGroup, setNewGroup] = useState<CategoryGroup>(categoryGroup || 'banking')

  const load = () => {
    getActiveCategories()
      .then(setCategories)
      .catch(() => {})
  }

  useEffect(() => {
    load()
  }, [])
  useRealtime('categories', load)

  const handleCreate = async () => {
    if (!newName.trim()) {
      toast.error('Nome da categoria é obrigatório')
      return
    }
    try {
      const created = await createCategory({
        name: newName,
        type: newType,
        category_group: newGroup,
      })
      setCategories((prev) => [...prev, created])
      onChange(created.name)
      setNewName('')
      setCreatingNew(false)
      setOpen(false)
      toast.success('Categoria criada')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  const filtered = categories.filter(
    (c) => (!type || c.type === type) && (!categoryGroup || c.category_group === categoryGroup),
  )

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between font-normal"
        >
          {value || 'Selecione...'}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[320px] p-0" align="start">
        {creatingNew ? (
          <div className="p-3 space-y-3">
            <div>
              <Label className="text-xs">Nome</Label>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                autoFocus
                placeholder="Nova categoria..."
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Tipo</Label>
                <Select value={newType} onValueChange={(v) => setNewType(v as 'entrada' | 'saida')}>
                  <SelectTrigger className="h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="entrada">Entrada</SelectItem>
                    <SelectItem value="saida">Saída</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Grupo</Label>
                <Select value={newGroup} onValueChange={(v) => setNewGroup(v as CategoryGroup)}>
                  <SelectTrigger className="h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="banking">Bancária</SelectItem>
                    <SelectItem value="fixed_expense">Conta Fixa</SelectItem>
                    <SelectItem value="contract_revenue">Contrato</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={handleCreate} className="flex-1">
                Criar
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setCreatingNew(false)
                  setNewName('')
                }}
              >
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <Command>
            <CommandInput placeholder="Buscar categoria..." />
            <CommandList>
              <CommandEmpty>Nenhuma categoria encontrada.</CommandEmpty>
              <CommandGroup>
                {filtered.map((c) => (
                  <CommandItem
                    key={c.id}
                    value={c.name}
                    onSelect={() => {
                      onChange(c.name)
                      setOpen(false)
                    }}
                  >
                    <Check
                      className={cn('mr-2 h-4 w-4', value === c.name ? 'opacity-100' : 'opacity-0')}
                    />
                    {c.name}
                  </CommandItem>
                ))}
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup>
                <CommandItem onSelect={() => setCreatingNew(true)}>
                  <Plus className="mr-2 h-4 w-4" />
                  Criar Nova Categoria
                </CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        )}
      </PopoverContent>
    </Popover>
  )
}
