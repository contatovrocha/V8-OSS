// O agente lê a fila de buscas aos 13 minutos de cada hora, das 8h às 21h de São Paulo (UTC-3, sem horário de verão).
const MINUTO = 13
const PRIMEIRA = 8
const ULTIMA = 21
const FUSO = 3 * 3_600_000

export function proximaChecagem(agora: Date): { quando: Date; amanha: boolean } {
  const sp = new Date(agora.getTime() - FUSO)
  const alvo = new Date(sp)
  alvo.setUTCMinutes(MINUTO, 0, 0)
  if (alvo <= sp) alvo.setUTCHours(alvo.getUTCHours() + 1)
  if (alvo.getUTCDate() !== sp.getUTCDate()) alvo.setUTCHours(PRIMEIRA)
  else if (alvo.getUTCHours() > ULTIMA) {
    alvo.setUTCDate(alvo.getUTCDate() + 1)
    alvo.setUTCHours(PRIMEIRA)
  } else if (alvo.getUTCHours() < PRIMEIRA) alvo.setUTCHours(PRIMEIRA)
  return { quando: new Date(alvo.getTime() + FUSO), amanha: alvo.getUTCDate() !== sp.getUTCDate() }
}
