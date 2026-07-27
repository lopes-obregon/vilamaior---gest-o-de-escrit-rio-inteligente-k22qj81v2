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
import { getClientGroups, createClientGroup, type ClientGroup } from '@/services/client-groups'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/pocketbase/errors'

interface GroupComboboxProps {
  value: string
  onChange: (value: string) => void
}

export function GroupCombobox({ value, onChange }: GroupComboboxProps) {
  const [open, setOpen] = useState(false)
  const [groups, setGroups] = useState<ClientGroup[]>([])
  const [creatingNew, setCreatingNew] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')

  useEffect(() => {
    getClientGroups()
      .then(setGroups)
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (open) {
      getClientGroups()
        .then(setGroups)
        .catch(() => {})
    }
  }, [open])

  const selectedGroup = groups.find((g) => g.id === value)

  const handleCreate = async () => {
    if (!newGroupName.trim()) {
      toast.error('Nome do grupo é obrigatório')
      return
    }
    try {
      const created = await createClientGroup({ name: newGroupName })
      setGroups((prev) => [...prev, created])
      onChange(created.id)
      setNewGroupName('')
      setCreatingNew(false)
      setOpen(false)
      toast.success('Grupo criado')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between font-normal"
        >
          {selectedGroup ? selectedGroup.name : 'Selecione um grupo...'}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[300px] p-0" align="start">
        {creatingNew ? (
          <div className="flex flex-col gap-2 p-3">
            <Input
              placeholder="Nome do novo grupo..."
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleCreate()
                }
              }}
              autoFocus
            />
            <div className="flex gap-2">
              <Button size="sm" onClick={handleCreate} className="flex-1">
                Criar
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setCreatingNew(false)
                  setNewGroupName('')
                }}
              >
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <Command>
            <CommandInput placeholder="Buscar grupo..." />
            <CommandList>
              <CommandEmpty>Nenhum grupo encontrado.</CommandEmpty>
              <CommandGroup>
                {groups.map((g) => (
                  <CommandItem
                    key={g.id}
                    value={g.name}
                    onSelect={() => {
                      onChange(g.id === value ? '' : g.id)
                      setOpen(false)
                    }}
                  >
                    <Check
                      className={cn('mr-2 h-4 w-4', value === g.id ? 'opacity-100' : 'opacity-0')}
                    />
                    {g.name}
                  </CommandItem>
                ))}
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup>
                <CommandItem
                  onSelect={() => {
                    setCreatingNew(true)
                  }}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Criar Novo Grupo
                </CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        )}
      </PopoverContent>
    </Popover>
  )
}
