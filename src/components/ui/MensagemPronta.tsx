import { Copy, MessageCircle } from 'lucide-react'
import { whatsapp } from '@/lib/funil'
import { useToast } from './overlay'
import { Button } from './primitives'

/** Mensagem escrita por um agente: a pessoa copia ou abre no WhatsApp e decide se envia. */
export function MensagemPronta({ texto, telefone = '' }: { texto: string; telefone?: string }) {
  const toast = useToast()
  const wa = whatsapp(telefone, texto)
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto)
      toast('success', 'Mensagem copiada.')
    } catch {
      toast('error', 'Não foi possível copiar. Selecione o texto e copie.')
    }
  }
  return (
    <div className="rounded-xl border border-line bg-surface-2 p-3 text-sm">
      <p className="whitespace-pre-line break-words">{texto}</p>
      <div className="flex flex-wrap gap-2 mt-3">
        <Button size="sm" icon={Copy} onClick={copiar}>Copiar mensagem</Button>
        {wa && <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full h-8 px-3 text-xs font-semibold bg-success/15 text-success border border-success/30 hover:bg-success/25"><MessageCircle className="size-4" />Abrir no WhatsApp</a>}
      </div>
    </div>
  )
}
