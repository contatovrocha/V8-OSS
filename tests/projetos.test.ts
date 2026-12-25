import { describe, expect, it } from 'vitest'
import type { LaunchStage, Project, ProjectPhase, Task } from '@/data/types'
import { quando, situacaoProjeto } from '@/lib/projetos'

const hoje = '2026-12-25'
const p = (x: Partial<Project> = {}) => ({ id: 'p', status: 'ativo', event_date: null, end_date: null, ...x }) as Project
const t = (x: Partial<Task>) => ({ project_id: 'p', status: 'a_fazer', due_date: null, sort_order: 0, created_at: '', title: '', ...x }) as Task
const vazio = { tarefas: [] as Task[], etapas: [] as LaunchStage[], fases: [] as ProjectPhase[] }
const fase = (n: number, status: string) => ({ project_id: 'p', phase_number: n, status }) as ProjectPhase

describe('situação dos projetos', () => {
  it('separa por data e atraso', () => {
    expect(situacaoProjeto(p({ event_date: '2026-12-10' }), vazio, hoje)).toMatchObject({ grupo: 'atencao', dias: -15 })
    expect(situacaoProjeto(p({ event_date: hoje }), vazio, hoje).grupo).toBe('marcado')
    expect(situacaoProjeto(p({ end_date: '2027-01-10' }), vazio, hoje)).toMatchObject({ grupo: 'marcado', prazo: '2027-01-10' })
    expect(situacaoProjeto(p(), vazio, hoje).grupo).toBe('sem_data')
    expect(situacaoProjeto(p({ status: 'inativo', event_date: '2026-12-10' }), vazio, hoje).grupo).toBe('parado')
    expect(situacaoProjeto(p(), { ...vazio, tarefas: [t({ due_date: '2026-12-24' })] }, hoje)).toMatchObject({ grupo: 'atencao', atrasadas: 1 })
  })
  it('ignora tarefa concluída e de outro projeto', () => {
    const s = situacaoProjeto(p(), { ...vazio, tarefas: [t({ due_date: '2026-12-01', status: 'concluida' }), t({ due_date: '2026-12-01', project_id: 'outro' })] }, hoje)
    expect(s).toMatchObject({ grupo: 'sem_data', abertas: 0 })
  })
  it('escolhe o próximo passo: tarefa, etapa, fase', () => {
    const fases = [fase(1, 'concluida'), fase(2, 'disponivel')]
    const etapas = [{ project_id: 'p', stage_number: 2, status: 'andamento', checklist: [{ id: '1', label: 'Criar o quiz', done: true }, { id: '2', label: 'Criar a landing page', done: false }] }] as LaunchStage[]
    expect(situacaoProjeto(p(), { tarefas: [t({ title: 'B' }), t({ title: 'A', due_date: '2027-01-02' })], etapas, fases }, hoje).proximo.texto).toBe('A')
    expect(situacaoProjeto(p(), { tarefas: [], etapas, fases }, hoje).proximo.texto).toBe('Criar a landing page')
    expect(situacaoProjeto(p(), { ...vazio, fases }, hoje).proximo.texto).toBe('Começar V2, Escada de Ofertas')
    expect(situacaoProjeto(p(), { ...vazio, fases: Array.from({ length: 8 }, (_, i) => fase(i + 1, 'concluida')) }, hoje).proximo.tipo).toBe('fim')
  })
  it('escreve a distância até a data', () => {
    expect([-15, -1, 0, 1, 9].map(quando)).toEqual(['Passou há 15 dias', 'Passou ontem', 'É hoje', 'É amanhã', 'Faltam 9 dias'])
  })
})
