import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export type PeriodType = 'week' | 'month' | 'year' | 'custom'

export interface DateRangeValue {
  period: PeriodType
  start: string
  end: string
}

function getRangeForPeriod(period: PeriodType): { start: string; end: string } {
  const now = new Date()
  const end = now.toISOString().slice(0, 10)
  const s = new Date(now)
  if (period === 'week') s.setDate(s.getDate() - 7)
  else if (period === 'month') s.setMonth(s.getMonth() - 1)
  else if (period === 'year') s.setFullYear(s.getFullYear() - 1)
  return { start: s.toISOString().slice(0, 10), end }
}

export function getDefaultDateRange(): DateRangeValue {
  const range = getRangeForPeriod('month')
  return { period: 'month', ...range }
}

export function DateRangePicker({
  value,
  onChange,
}: {
  value: DateRangeValue
  onChange: (v: DateRangeValue) => void
}) {
  const handlePeriodChange = (period: PeriodType) => {
    const range = getRangeForPeriod(period)
    onChange({ period, ...range })
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div>
        <Label className="text-xs text-slate-500 mb-1 block">Período</Label>
        <Select value={value.period} onValueChange={(v) => handlePeriodChange(v as PeriodType)}>
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="week">Última semana</SelectItem>
            <SelectItem value="month">Último mês</SelectItem>
            <SelectItem value="year">Último ano</SelectItem>
            <SelectItem value="custom">Personalizado</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label className="text-xs text-slate-500 mb-1 block">De</Label>
        <Input
          type="date"
          value={value.start}
          onChange={(e) => onChange({ ...value, period: 'custom', start: e.target.value })}
          className="w-40"
        />
      </div>
      <div>
        <Label className="text-xs text-slate-500 mb-1 block">Até</Label>
        <Input
          type="date"
          value={value.end}
          onChange={(e) => onChange({ ...value, period: 'custom', end: e.target.value })}
          className="w-40"
        />
      </div>
    </div>
  )
}
