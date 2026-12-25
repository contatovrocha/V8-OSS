import type { LaunchStage, Project, ProjectPhase, Task } from '@/data/types'
import { daysBetween } from './format'
import { stageDef } from './launchStages'
import { PHASES } from './phases'

export type GrupoProjeto = 'atencao' | 'marcado' | 'sem_data' | 'parado'

export const GRUPOS: { value: GrupoProjeto; label: string }[] = [
  { value: 'atencao', label: 'Resolver agora' },
  { value: 'marcado', label: 'Com data marcada' },
  { value: 'sem_data', label: 'Sem data' },
  { value: 'parado', label: 'Inativos' },
]

export interface SituacaoProjeto {
  grupo: GrupoProjeto
  /** Data que o projeto persegue: a do evento ou, sem evento, a conclusão prevista. */
  prazo: string | null
  /** Dias até o prazo; negativo quando já passou. */
  dias: number | null
  atrasadas: number
  abertas: number
  proximo: { tipo: 'tarefa' | 'etapa' | 'fase' | 'fim'; texto: string; tarefa?: Task }
}

const ordemTarefa = (a: Task, b: Task) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)

/** O que vem agora: tarefa aberta, depois etapa do processo em andamento, depois a próxima fase V1–V8. */
function proximoPasso(p: Project, abertas: Task[], etapas: LaunchStage[], fases: ProjectPhase[]): SituacaoProjeto['proximo'] {
  const tarefa = [...abertas].sort(ordemTarefa)[0]
  if (tarefa) return { tipo: 'tarefa', texto: tarefa.title, tarefa }
  const etapa = etapas.filter((e) => e.project_id === p.id && e.status === 'andamento').sort((a, b) => a.stage_number - b.stage_number)[0]
  if (etapa) return { tipo: 'etapa', texto: etapa.checklist.find((c) => !c.done)?.label ?? stageDef(etapa.stage_number)?.title ?? '' }
  const doProjeto = fases.filter((f) => f.project_id === p.id)
  const atual = doProjeto.find((f) => f.status === 'andamento')
  const def = atual ? PHASES.find((d) => d.number === atual.phase_number) : PHASES.find((d) => doProjeto.find((f) => f.phase_number === d.number)?.status !== 'concluida')
  if (!def) return { tipo: 'fim', texto: 'Todas as fases concluídas' }
  return { tipo: 'fase', texto: `${atual ? 'Concluir' : 'Começar'} ${def.code}, ${def.name}` }
}

export function situacaoProjeto(p: Project, dados: { tarefas: Task[]; etapas: LaunchStage[]; fases: ProjectPhase[] }, hoje: string): SituacaoProjeto {
  const abertas = dados.tarefas.filter((t) => t.project_id === p.id && t.status !== 'concluida')
  const atrasadas = abertas.filter((t) => t.due_date && t.due_date < hoje).length
  const prazo = p.event_date ?? p.end_date
  const dias = prazo ? daysBetween(hoje, prazo) : null
  const grupo: GrupoProjeto = p.status === 'inativo' ? 'parado' : (dias !== null && dias < 0) || atrasadas > 0 ? 'atencao' : dias !== null ? 'marcado' : 'sem_data'
  return { grupo, prazo, dias, atrasadas, abertas: abertas.length, proximo: proximoPasso(p, abertas, dados.etapas, dados.fases) }
}

export function quando(dias: number): string {
  if (dias === 0) return 'É hoje'
  if (dias === 1) return 'É amanhã'
  if (dias === -1) return 'Passou ontem'
  return dias > 0 ? `Faltam ${dias} dias` : `Passou há ${-dias} dias`
}
