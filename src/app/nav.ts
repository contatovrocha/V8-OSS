import {
  BarChart3, Bot, Briefcase, Calendar, CheckSquare, ClipboardList, Compass, Contact, FileText, FolderKanban, Gauge, Gem, Globe, Handshake, Heart,
  Image, LayoutGrid, Lightbulb, ListChecks, Megaphone, MessageSquare, Mic, Package, Receipt, Rocket, Settings, Sparkles, Star, Stethoscope, Target, Trophy, Users,
  Video, Wallet, type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  key: string
  label: string
  path: string
  icon: LucideIcon
  position: number
}

/** Módulos da própria V8: só administradores veem. */
export const ADMIN_MODULES = ['hoje', 'clientes', 'medicos', 'cobranca', 'agentes', 'comercial']

export const NATIVE_NAV: NavItem[] = [
  { key: 'hoje', label: 'Hoje', path: '/hoje', icon: ListChecks, position: 0.1 },
  { key: 'clientes', label: 'Clientes', path: '/clientes', icon: Contact, position: 0.2 },
  { key: 'medicos', label: 'Médicos', path: '/medicos', icon: Stethoscope, position: 0.25 },
  { key: 'cobranca', label: 'Cobrança', path: '/cobranca', icon: Receipt, position: 0.3 },
  { key: 'agentes', label: 'Agentes', path: '/agentes', icon: Bot, position: 0.4 },
  { key: 'visao_geral', label: 'Visão Geral', path: '/', icon: Gauge, position: 1 },
  { key: 'comercial', label: 'Comercial', path: '/comercial', icon: Handshake, position: 1.5 },
  { key: 'posicionamento', label: 'Posicionamento', path: '/posicionamento', icon: Compass, position: 2 },
  { key: 'projetos', label: 'Projetos', path: '/projetos', icon: FolderKanban, position: 3 },
  { key: 'paginas', label: 'Páginas', path: '/paginas', icon: Globe, position: 4 },
  { key: 'trafego', label: 'Tráfego', path: '/trafego', icon: Megaphone, position: 5 },
  { key: 'financeiro', label: 'Financeiro', path: '/financeiro', icon: Wallet, position: 6 },
  { key: 'tarefas', label: 'Tarefas', path: '/tarefas', icon: CheckSquare, position: 7 },
  { key: 'relatorios', label: 'Relatórios', path: '/relatorios', icon: BarChart3, position: 8 },
  { key: 'equipe', label: 'Equipe', path: '/equipe', icon: Users, position: 9 },
]

export const SETTINGS_NAV: NavItem = { key: 'configuracoes', label: 'Configurações', path: '/configuracoes', icon: Settings, position: 99 }

/** Ícones disponíveis para seções dinâmicas (Construtor de Seções). */
export const SECTION_ICONS: Record<string, LucideIcon> = {
  LayoutGrid, Handshake, Star, Trophy, Target, Lightbulb, Rocket, Sparkles, Users, Briefcase, Calendar, ClipboardList, FileText,
  Image, Video, Mic, MessageSquare, Package, Gem, Heart, Globe, Megaphone,
}

export const iconFor = (name: string): LucideIcon => SECTION_ICONS[name] ?? LayoutGrid
