import { useState } from 'react'
import { moveColumn } from './column-order'
import { ArrowDown, ArrowUp, Columns3, GripVertical, RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ConfirmModal } from './ConfirmModal'
import { cn } from '@/lib/cn'

export function ColumnOrderSettings<T extends string>({order,defaults,label,onChange,onReset}:{order:readonly T[];defaults:readonly T[];label:(value:T)=>string;onChange:(value:T[])=>void;onReset:()=>void}) {
  const {t}=useTranslation()
  const [confirm,setConfirm]=useState(false)
  const [open,setOpen]=useState(false)
  const [drag,setDrag]=useState<T|null>(null)
  const [over,setOver]=useState<T|null>(null)
  return <><Popover open={open} onOpenChange={v=>{setOpen(v);setDrag(null);setOver(null)}}>
    <PopoverTrigger asChild><Button variant="outline" size="sm"><Columns3 className="size-4"/>{t('management.columnOrder')}</Button></PopoverTrigger>
    <PopoverContent align="end" className="w-[min(22rem,calc(100vw-2rem))] p-3">
      <div className="flex items-center justify-between gap-2 pb-2"><span className="text-sm font-semibold">{t('management.columnOrder')}</span><Button size="sm" variant="ghost" disabled={order.every((v,i)=>v===defaults[i])} onClick={()=>{setOpen(false);setConfirm(true)}}><RotateCcw className="size-3.5"/>{t('management.resetColumns')}</Button></div>
      <p className="mb-2 text-xs text-muted-foreground">{t('management.columnHint')}</p>
      <div className="max-h-80 space-y-1 overflow-y-auto">{order.map((value,i)=><div key={value} draggable onDragStart={e=>{e.dataTransfer.setData('text/plain',value);setDrag(value)}} onDragEnd={()=>{setDrag(null);setOver(null)}} onDragOver={e=>{if(drag!==null){e.preventDefault();setOver(value)}}} onDrop={e=>{e.preventDefault();if(drag!==null)onChange(moveColumn(order,drag,value));setDrag(null);setOver(null)}}
        className={cn('flex items-center gap-2 rounded-md border bg-card px-2 py-1.5 transition-colors',over===value&&'border-primary bg-primary/10',drag===value&&'opacity-50')}>
        <GripVertical className="size-4 cursor-grab text-muted-foreground"/><span className="min-w-0 flex-1 text-xs font-medium">{label(value)}</span>
        <Button variant="ghost" size="icon" className="size-7" disabled={i===0} aria-label={t('management.moveColumnUp',{name:label(value)})} onClick={()=>onChange(moveColumn(order,value,order[i-1]!))}><ArrowUp className="size-3.5"/></Button>
        <Button variant="ghost" size="icon" className="size-7" disabled={i===order.length-1} aria-label={t('management.moveColumnDown',{name:label(value)})} onClick={()=>onChange(moveColumn(order,value,order[i+1]!))}><ArrowDown className="size-3.5"/></Button>
      </div>)}</div>
    </PopoverContent>
  </Popover><ConfirmModal open={confirm} title={t('management.resetColumns')} message={t('management.resetColumnsConfirm')} confirmText={t('management.resetColumns')} cancelText={t('common.cancel')} onCancel={()=>setConfirm(false)} onConfirm={()=>{onReset();setConfirm(false)}}/></>
}

