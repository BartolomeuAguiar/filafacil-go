import type { Atendimento } from '../api/client';

export type ModoChamada = 'senha_nome' | 'apenas_senha' | 'apenas_nome';
export type TipoSomAlerta = 'nenhum' | 'alerta1' | 'alerta2' | 'alerta3' | 'alerta4' | 'alerta5';

export interface PainelConfig {
  titulo: string;
  logotipo: string;
  exibir_data: boolean;
  exibir_hora: boolean;
  modo_chamada: ModoChamada;
  tipo_som: TipoSomAlerta;
  tts_ativo: boolean;
  vocalizar_senha: boolean;
  vocalizar_cliente: boolean;
  vocalizar_local: boolean;
  vocalizar_atendente: boolean;
  vocalizar_servico: boolean;
  template_vocalizacao: string;
  tts_rate: number;
  tts_repeticoes: number;
}

export const DEFAULT_PAINEL_CONFIG: PainelConfig = {
  titulo: 'Painel de Chamadas — FilaFácil',
  logotipo: '',
  exibir_data: true,
  exibir_hora: true,
  modo_chamada: 'senha_nome',
  tipo_som: 'alerta1',
  tts_ativo: true,
  vocalizar_senha: true,
  vocalizar_cliente: true,
  vocalizar_local: true,
  vocalizar_atendente: false,
  vocalizar_servico: false,
  template_vocalizacao: 'Senha {senha}, {cliente}, dirija-se ao {local}',
  tts_rate: 0.95,
  tts_repeticoes: 1,
};

export function normalizePainelConfig(raw?: Partial<PainelConfig> | Record<string, unknown> | null): PainelConfig {
  const r = (raw || {}) as Record<string, unknown>;
  const modo = String(r.modo_chamada || DEFAULT_PAINEL_CONFIG.modo_chamada);
  const som = String(r.tipo_som || DEFAULT_PAINEL_CONFIG.tipo_som);
  const validModo: ModoChamada =
    modo === 'apenas_senha' || modo === 'apenas_nome' ? modo : 'senha_nome';
  const validSom: TipoSomAlerta =
    som === 'nenhum' || som === 'alerta1' || som === 'alerta2' || som === 'alerta3' || som === 'alerta4' || som === 'alerta5'
      ? som
      : 'alerta1';

  const rateNum = Number(r.tts_rate);
  const repNum = Number(r.tts_repeticoes);

  return {
    titulo: String(r.titulo || DEFAULT_PAINEL_CONFIG.titulo),
    logotipo: String(r.logotipo || ''),
    exibir_data: r.exibir_data !== false,
    exibir_hora: r.exibir_hora !== false,
    modo_chamada: validModo,
    tipo_som: validSom,
    tts_ativo: r.tts_ativo !== false,
    vocalizar_senha: r.vocalizar_senha !== false,
    vocalizar_cliente: r.vocalizar_cliente !== false,
    vocalizar_local: r.vocalizar_local !== false,
    vocalizar_atendente: Boolean(r.vocalizar_atendente),
    vocalizar_servico: Boolean(r.vocalizar_servico),
    template_vocalizacao: String(r.template_vocalizacao || DEFAULT_PAINEL_CONFIG.template_vocalizacao),
    tts_rate: Number.isFinite(rateNum) && rateNum >= 0.5 && rateNum <= 1.8 ? rateNum : 0.95,
    tts_repeticoes: Number.isFinite(repNum) && repNum >= 1 && repNum <= 3 ? Math.round(repNum) : 1,
  };
}

export function formatSpokenSenha(senha: string): string {
  const match = String(senha || '').match(/^([a-zA-Z]+)(\d+)$/);
  if (match) {
    const letras = match[1].split('').join(' ');
    const numero = parseInt(match[2], 10);
    return `${letras} ${numero}`;
  }
  return senha.split('').join(' ');
}

export function buildVocalizationText(ticket: Atendimento, cfg: PainelConfig): string {
  const senhaFalada = cfg.vocalizar_senha && cfg.modo_chamada !== 'apenas_nome' ? formatSpokenSenha(ticket.senha) : '';
  const clienteFalado =
    cfg.vocalizar_cliente && cfg.modo_chamada !== 'apenas_senha' && ticket.cliente_nome?.trim()
      ? ticket.cliente_nome.trim()
      : '';
  const localFalado = cfg.vocalizar_local
    ? `${ticket.tipo_local_nome || 'Guichê'} ${ticket.numero_local || ''}`.trim()
    : '';
  const atendenteFalado =
    cfg.vocalizar_atendente && ticket.atendente_nome?.trim() ? ticket.atendente_nome.trim() : '';
  const servicoFalado =
    cfg.vocalizar_servico && ticket.servico_nome?.trim() ? ticket.servico_nome.trim() : '';

  const template = (cfg.template_vocalizacao || '').trim();
  if (template) {
    let text = template
      .replace(/\{senha\}/gi, senhaFalada)
      .replace(/\{cliente\}/gi, clienteFalado)
      .replace(/\{local\}/gi, localFalado)
      .replace(/\{atendente\}/gi, atendenteFalado)
      .replace(/\{servico\}/gi, servicoFalado);

    // Se a senha foi omitida, remove a palavra "Senha" órfã no início
    if (!senhaFalada) {
      text = text.replace(/\bsenha\s*[,.:;-]*/gi, '');
    }
    text = text
      .replace(/\s*,\s*,+/g, ', ')
      .replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, '')
      .replace(/\s{2,}/g, ' ');
    if (text) return text;
  }

  const parts: string[] = [];
  if (senhaFalada) parts.push(`Senha ${senhaFalada}`);
  if (clienteFalado) parts.push(clienteFalado);
  if (servicoFalado) parts.push(servicoFalado);
  if (localFalado) parts.push(localFalado);
  if (atendenteFalado) parts.push(`com ${atendenteFalado}`);
  return parts.join(', ');
}

/**
 * Reproduz o som de alerta WAV configurado.
 * Retorna `false` somente quando o navegador bloqueia a reprodução por política de autoplay (NotAllowedError).
 */
export function playAlertSound(tipoSom: TipoSomAlerta): Promise<boolean> {
  return new Promise((resolve) => {
    if (!tipoSom || tipoSom === 'nenhum') {
      resolve(true);
      return;
    }
    try {
      const audio = new Audio(`/audios/${tipoSom}.wav`);
      let finished = false;
      const done = (ok: boolean) => {
        if (!finished) {
          finished = true;
          resolve(ok);
        }
      };
      audio.onended = () => done(true);
      audio.onerror = () => done(true);
      // Timeout de segurança
      setTimeout(() => done(true), 4000);
      audio.play().catch((err: unknown) => {
        const blocked = err instanceof Error && err.name === 'NotAllowedError';
        done(!blocked);
      });
    } catch {
      resolve(true);
    }
  });
}

export function speakText(text: string, rate = 0.95, repeticoes = 1): Promise<void> {
  return new Promise((resolve) => {
    if (!text.trim() || !('speechSynthesis' in window)) {
      resolve();
      return;
    }
    let remaining = Math.max(1, Math.min(3, repeticoes));

    const runOnce = () => {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'pt-BR';
      utter.rate = rate;
      const voices = window.speechSynthesis.getVoices();
      const ptVoices = voices.filter((v) => v.lang.includes('pt-BR') || v.lang.includes('pt_BR'));
      if (ptVoices.length > 0) {
        utter.voice = ptVoices.find((v) => v.name.includes('Google')) || ptVoices[0];
      }

      let ended = false;
      const safety = setTimeout(() => {
        if (!ended) {
          ended = true;
          window.speechSynthesis.cancel();
          resolve();
        }
      }, 10000);

      const finishOne = () => {
        if (ended) return;
        ended = true;
        clearTimeout(safety);
        remaining--;
        if (remaining > 0) {
          setTimeout(runOnce, 500);
        } else {
          resolve();
        }
      };

      utter.onend = finishOne;
      utter.onerror = finishOne;
      window.speechSynthesis.speak(utter);
    };

    runOnce();
  });
}
