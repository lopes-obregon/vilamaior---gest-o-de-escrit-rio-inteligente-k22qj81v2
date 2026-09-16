import { useState, useEffect, useCallback } from 'react'
import { Bookmark, Plus, Trash2, Edit2, Check, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  SavedFilter,
  getSavedFilters,
  createSavedFilter,
  updateSavedFilter,
  deleteSavedFilter,
} from '@/services/saved-filters'
import { toast } from 'sonner'
import { useRealtime } from '@/hooks/use-realtime'

interface SavedFiltersMenuProps {
  page: string // 'contratos' | 'faturas' | 'clientes'
  currentFilters: Record<string, any>
  onApplyFilter: (filters: Record<string, any>) => void
}

export function SavedFiltersMenu({ page, currentFilters, onApplyFilter }: SavedFiltersMenuProps) {
  const [savedList, setSavedList] = useState<SavedFilter[]>([])
  const [loading, setLoading] = useState(false)
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false)
  const [filterName, setFilterName] = useState('')
  const [activeFilterId, setActiveFilterId] = useState<string | null>(null)

  // Rename states
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')

  const loadFilters = useCallback(async () => {
    try {
      setLoading(true)
      const data = await getSavedFilters(page)
      setSavedList(data)
    } catch (err) {
      console.warn('Erro ao carregar filtros salvos:', err)
    } finally {
      setLoading(false)
    }
  }, [page])

  useEffect(() => {
    loadFilters()
  }, [loadFilters])

  useRealtime('saved_filters', loadFilters)

  const handleSaveCurrent = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!filterName.trim()) {
      toast.error('Informe um nome para a combinação de filtros')
      return
    }

    try {
      const created = await createSavedFilter({
        page,
        name: filterName.trim(),
        filters: currentFilters,
      })
      toast.success(`Filtro "${created.name}" salvo com sucesso!`)
      setFilterName('')
      setIsSaveModalOpen(false)
      setActiveFilterId(created.id)
      loadFilters()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar filtro')
    }
  }

  const handleApply = (filterItem: SavedFilter) => {
    setActiveFilterId(filterItem.id)
    onApplyFilter(filterItem.filters)
    toast.info(`Filtro "${filterItem.name}" aplicado!`)
  }

  const handleDelete = async (id: string, name: string) => {
    try {
      await deleteSavedFilter(id)
      toast.success(`Filtro "${name}" excluído`)
      if (activeFilterId === id) setActiveFilterId(null)
      loadFilters()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao excluir filtro')
    }
  }

  const handleRename = async (id: string) => {
    if (!editingName.trim()) return
    try {
      await updateSavedFilter(id, { name: editingName.trim() })
      toast.success('Nome do filtro atualizado')
      setEditingId(null)
      loadFilters()
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao renomear filtro')
    }
  }

  return (
    <>
      <div className="flex items-center gap-1.5 flex-wrap">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="h-9 text-xs border-slate-300 text-slate-700 hover:bg-slate-50 gap-1.5 shadow-xs"
            >
              <Bookmark className="w-3.5 h-3.5 text-blue-700" />
              <span>Filtros Salvos</span>
              {savedList.length > 0 && (
                <span className="text-[10px] font-semibold bg-blue-100 text-blue-800 px-1.5 py-0.2 rounded-full">
                  {savedList.length}
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64 max-h-80 overflow-y-auto">
            <div className="px-2 py-1.5 text-xs font-semibold text-slate-500 border-b border-slate-100">
              Minhas Combinações Salvas
            </div>

            {savedList.length === 0 ? (
              <div className="p-3 text-center text-xs text-slate-400">
                Nenhum filtro salvo ainda nesta tela.
              </div>
            ) : (
              savedList.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-1 hover:bg-slate-50 rounded group text-xs"
                >
                  {editingId === item.id ? (
                    <div className="flex items-center gap-1 w-full px-1">
                      <Input
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        className="h-6 text-xs p-1"
                        autoFocus
                      />
                      <button
                        onClick={() => handleRename(item.id)}
                        className="p-1 text-emerald-600 hover:bg-emerald-50 rounded"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        className="p-1 text-slate-400 hover:bg-slate-100 rounded"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        onClick={() => handleApply(item)}
                        className={`flex-1 text-left px-2 py-1 truncate font-medium ${
                          activeFilterId === item.id ? 'text-blue-700 font-bold' : 'text-slate-700'
                        }`}
                      >
                        {item.name}
                      </button>
                      <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100">
                        <button
                          onClick={() => {
                            setEditingId(item.id)
                            setEditingName(item.name)
                          }}
                          className="p-1 text-slate-400 hover:text-slate-700 rounded"
                          title="Renomear"
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => handleDelete(item.id, item.name)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded"
                          title="Excluir"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))
            )}

            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => setIsSaveModalOpen(true)}
              className="cursor-pointer text-xs font-semibold text-blue-700 focus:text-blue-800"
            >
              <Plus className="w-3.5 h-3.5 mr-1.5" /> Salvar Filtro Atual
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {activeFilterId && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setActiveFilterId(null)}
            className="h-9 text-[11px] text-slate-400 hover:text-slate-600 px-2"
            title="Desmarcar filtro salvo selecionado"
          >
            Limpar seleção
          </Button>
        )}
      </div>

      {/* Modal: Salvar Filtro Atual */}
      <Dialog open={isSaveModalOpen} onOpenChange={setIsSaveModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-blue-700" />
              Salvar Combinação de Filtros
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Dê um nome para esta combinação (ex.: "Contratos ativos - MEI" ou "Faturas vencidas").
              Ela ficará disponível para acesso rápido.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveCurrent} className="space-y-4 py-2">
            <div>
              <Input
                value={filterName}
                onChange={(e) => setFilterName(e.target.value)}
                placeholder="Ex: Contratos ativos – Produtor Rural"
                className="text-xs"
                autoFocus
                required
              />
            </div>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsSaveModalOpen(false)}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                className="bg-blue-900 hover:bg-blue-800 text-white text-xs font-medium"
              >
                Salvar Combinação
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
