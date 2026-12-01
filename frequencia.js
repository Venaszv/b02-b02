/**
 * SISB02 - Frequência automatizada | camada de dados
 *
 * MODO 'demo': guarda tudo no navegador (localStorage), só para testar as telas.
 * MODO 'online' (próxima etapa): as mesmas funções passam a chamar /api/chamada
 * (Vercel + Supabase). A tela não muda: ela só usa FreqAPI.
 *
 * As regras abaixo espelham as do banco (supabase/01_frequencia.sql):
 *  - uma chamada por reunião e por grupo (FILHAS / CONSELHO), nunca duplica
 *  - rascunho pode ser salvo e retomado; finalizada não volta a rascunho
 *  - depois de finalizada, só correção por quem tem permissão, com motivo
 *  - nada é apagado e todo o histórico fica registrado
 */
const FreqAPI = {
    MODO: 'demo',
    KEY: 'sisb02_freq_demo_v1',
    SITUACOES: ['PRESENTE', 'AUSENTE', 'JUSTIFICADA'],

    _load() {
        try {
            const d = JSON.parse(localStorage.getItem(this.KEY));
            if (d && Array.isArray(d.chamadas)) return d;
        } catch (e) { /* recria abaixo */ }
        return { reunioes: [], chamadas: [], presencas: [], historico: [] };
    },
    _save(d) { try { localStorage.setItem(this.KEY, JSON.stringify(d)); } catch (e) { throw new Error('Não foi possível salvar neste navegador (armazenamento bloqueado ou cheio).'); } },
    _uid() { return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); },

    // Quem pode o quê (no modo online isso vem da tabela freq_autorizados)
    permissoes(user) {
        if (!user) return { chamar: false, corrigir: false };
        const admin = user.papel === 'ADMIN';
        const secretaria = /secret[aá]ri/i.test(user.cargoAtual || '');
        return { chamar: admin || secretaria, corrigir: admin };
    },
    _exigir(user, tipo) {
        if (!this.permissoes(user)[tipo]) throw new Error(tipo === 'corrigir'
            ? 'Somente a Administração pode corrigir uma chamada finalizada.'
            : 'Você não tem permissão para fazer a chamada.');
    },

    async listar() { return this._load(); },

    // Início da reunião no horário local (Bahia)
    inicioDoEvento(ev) {
        const [y, m, d] = String(ev.date).split('-').map(Number);
        const [hh, mm] = String(ev.time || '00:00').split(':').map(Number);
        return new Date(y, m - 1, d, hh || 0, mm || 0);
    },
    fimDoDia(ev) {
        const [y, m, d] = String(ev.date).split('-').map(Number);
        return new Date(y, m - 1, d, 23, 59, 59);
    },
    // Liberada a partir do horário da reunião e até o fim do mesmo dia
    liberada(ev, agora = new Date()) {
        return agora >= this.inicioDoEvento(ev) && agora <= this.fimDoDia(ev);
    },

    async abrirChamada(ev, grupo, user) {
        this._exigir(user, 'chamar');
        const d = this._load();
        const eventoId = String(ev.id);
        let r = d.reunioes.find(x => x.evento_id === eventoId);
        if (!r) {
            r = { id: this._uid(), evento_id: eventoId, titulo: ev.title, data: ev.date, hora: ev.time || '',
                  local: ev.location || '', tipo: 'ORDINARIA', gestao: user.gestaoAtual || '' };
            d.reunioes.push(r);
        }
        let c = d.chamadas.find(x => x.reuniao_id === r.id && x.grupo === grupo);
        if (!c) {
            c = { id: this._uid(), reuniao_id: r.id, grupo, status: 'RASCUNHO', responsavel_codigo: user.codigo,
                  responsavel_nome: user.nome, criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString(),
                  finalizada_em: null, finalizada_por: null };
            d.chamadas.push(c);
            this._hist(d, c.id, null, 'ABRIU', null, null, null, user);
        }
        this._save(d);
        return c;
    },

    async salvarRascunho(chamadaId, itens, user) {
        this._exigir(user, 'chamar');
        const d = this._load();
        const c = d.chamadas.find(x => x.id === chamadaId);
        if (!c) throw new Error('Chamada não encontrada.');
        if (c.status !== 'RASCUNHO') throw new Error('Esta chamada já foi finalizada.');
        itens.forEach(it => {
            if (!this.SITUACOES.includes(it.situacao)) return;
            let p = d.presencas.find(x => x.chamada_id === chamadaId && x.integrante_codigo === it.codigo);
            if (!p) { p = { id: this._uid(), chamada_id: chamadaId, integrante_codigo: it.codigo }; d.presencas.push(p); }
            Object.assign(p, { integrante_nome: it.nome, situacao: it.situacao,
                justificativa: (it.justificativa || '').trim() || null, atualizado_em: new Date().toISOString(), atualizado_por: user.codigo });
        });
        c.atualizado_em = new Date().toISOString();
        this._hist(d, chamadaId, null, 'SALVOU_RASCUNHO', null, itens.length + ' marcações', null, user);
        this._save(d);
    },

    async finalizar(chamadaId, totalEsperado, user) {
        this._exigir(user, 'chamar');
        const d = this._load();
        const c = d.chamadas.find(x => x.id === chamadaId);
        if (!c) throw new Error('Chamada não encontrada.');
        if (c.status === 'FINALIZADA') throw new Error('Esta chamada já foi finalizada.');
        const marcadas = d.presencas.filter(p => p.chamada_id === chamadaId).length;
        if (marcadas < totalEsperado) throw new Error('Faltam ' + (totalEsperado - marcadas) + ' integrante(s) sem marcação.');
        c.status = 'FINALIZADA'; c.finalizada_em = new Date().toISOString(); c.finalizada_por = user.codigo;
        c.atualizado_em = c.finalizada_em;
        this._hist(d, chamadaId, null, 'FINALIZOU', null, null, null, user);
        this._save(d);
    },

    async corrigir(chamadaId, integrante, situacao, justificativa, motivo, user) {
        this._exigir(user, 'corrigir');
        if (!String(motivo || '').trim()) throw new Error('Informe o motivo da correção.');
        const d = this._load();
        const c = d.chamadas.find(x => x.id === chamadaId);
        if (!c || c.status !== 'FINALIZADA') throw new Error('Só é possível corrigir chamadas finalizadas.');
        let p = d.presencas.find(x => x.chamada_id === chamadaId && x.integrante_codigo === integrante.codigo);
        const antes = p ? { situacao: p.situacao, justificativa: p.justificativa } : null;
        if (!p) { p = { id: this._uid(), chamada_id: chamadaId, integrante_codigo: integrante.codigo }; d.presencas.push(p); }
        Object.assign(p, { integrante_nome: integrante.nome, situacao, justificativa: (justificativa || '').trim() || null,
            atualizado_em: new Date().toISOString(), atualizado_por: user.codigo });
        this._hist(d, chamadaId, integrante.codigo, 'CORRIGIU', antes, { situacao, justificativa }, String(motivo).trim(), user);
        this._save(d);
    },

    _hist(d, chamadaId, integrante, acao, antes, novo, motivo, user) {
        d.historico.push({ id: this._uid(), chamada_id: chamadaId, integrante_codigo: integrante, acao,
            valor_anterior: antes, valor_novo: novo, motivo, feito_por_codigo: user.codigo, feito_por_nome: user.nome,
            criado_em: new Date().toISOString() });
    },

    // Frequência individual: conta SOMENTE chamadas finalizadas
    frequenciaIndividual(d) {
        const fin = new Map(d.chamadas.filter(c => c.status === 'FINALIZADA').map(c => [c.id, c]));
        const out = {};
        d.presencas.forEach(p => {
            const c = fin.get(p.chamada_id);
            if (!c) return;
            const r = d.reunioes.find(x => x.id === c.reuniao_id) || {};
            const k = p.integrante_codigo + '|' + c.grupo;
            const o = out[k] = out[k] || { codigo: p.integrante_codigo, nome: p.integrante_nome, grupo: c.grupo,
                total: 0, presencas: 0, ausencias: 0, justificadas: 0, reunioes: [] };
            o.total++;
            if (p.situacao === 'PRESENTE') o.presencas++;
            else if (p.situacao === 'AUSENTE') o.ausencias++;
            else o.justificadas++;
            o.reunioes.push({ titulo: r.titulo, data: r.data, gestao: r.gestao, situacao: p.situacao, justificativa: p.justificativa });
        });
        Object.values(out).forEach(o => {
            o.percentual = o.total ? Math.round((o.presencas / o.total) * 1000) / 10 : 0;
            o.reunioes.sort((a, b) => String(b.data).localeCompare(String(a.data)));
        });
        return Object.values(out);
    },

    limparDemo() { localStorage.removeItem(this.KEY); }
};
