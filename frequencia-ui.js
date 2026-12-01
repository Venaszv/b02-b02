/**
 * SISB02 - Aba "Reuniões" (chamada, histórico e frequência individual)
 * Componente Alpine independente: não altera o resto do dashboard.
 */
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const ROTULO_SIT = { PRESENTE: 'Presente', AUSENTE: 'Ausente', JUSTIFICADA: 'Ausência justificada' };
const ROTULO_GRUPO = { FILHAS: 'Filhas de Jó', CONSELHO: 'Conselho Guardião' };

function reunioes() {
    return {
        view: 'lista',            // lista | chamada | historico | individual
        user: null, perm: { chamar: false, corrigir: false },
        demo: FreqAPI.MODO === 'demo',
        snap: { reunioes: [], chamadas: [], presencas: [], historico: [] },
        eventos: [], agora: new Date(), simular: false,
        ativa: null,              // { chamada, ev, grupo }
        itens: {}, base: '', busca: '', salvando: false,
        modal: null, conferi: false, destino: null,
        corr: { membro: null, situacao: 'PRESENTE', justificativa: '', motivo: '', erro: '' },
        filtroGrupo: 'TODOS', abertos: {},
        indBusca: '', indGrupo: 'FILHAS', indAberto: null,
        toast: { show: false, msg: '', ok: true },
        ROTULO_SIT, ROTULO_GRUPO,

        async init() {
            this.user = Auth.getCurrentUser();
            this.perm = FreqAPI.permissoes(this.user);
            await this.carregar();
            setInterval(() => { this.agora = new Date(); }, 30000);
            window.addEventListener('beforeunload', (e) => {
                if (this.view === 'chamada' && this.sujo) { e.preventDefault(); e.returnValue = ''; }
            });
        },
        async carregar() {
            this.snap = await FreqAPI.listar();
            this.eventos = (DB.getData().calendar || []).slice();
            this.agora = new Date();
        },
        aviso(msg, ok = true) {
            this.toast = { show: true, msg, ok };
            setTimeout(() => { this.toast.show = false; }, 3200);
        },

        // ---------- formatação ----------
        fmtData(s) { const [y, m, d] = String(s || '').split('-'); return d ? `${d}/${m}/${y}` : ''; },
        dia(s) { return String(s || '').split('-')[2] || ''; },
        mes(s) { return (MESES[(Number(String(s || '').split('-')[1]) || 1) - 1] || '').toUpperCase(); },
        fmtHora(iso) { return iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''; },

        // ---------- lista de reuniões ----------
        get hojeStr() {
            const t = this.agora;
            return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
        },
        get proximos() {
            return this.eventos.filter(e => e.date >= this.hojeStr)
                .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
        },
        get anteriores() {
            return this.eventos.filter(e => e.date < this.hojeStr)
                .sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
        },
        chamadaDe(ev, grupo) {
            const r = this.snap.reunioes.find(x => x.evento_id === String(ev.id));
            return r ? this.snap.chamadas.find(c => c.reuniao_id === r.id && c.grupo === grupo) : null;
        },
        situacaoChamada(ev, grupo) {
            const c = this.chamadaDe(ev, grupo);
            if (!c) return { txt: 'Não iniciada', cls: 'bg-slate-100 text-slate-500' };
            return c.status === 'FINALIZADA'
                ? { txt: 'Finalizada', cls: 'bg-green-100 text-green-700' }
                : { txt: 'Rascunho pendente', cls: 'bg-amber-100 text-amber-700' };
        },
        liberada(ev) { return this.simular || FreqAPI.liberada(ev, this.agora); },
        rotuloLiberacao(ev) {
            const ini = FreqAPI.inicioDoEvento(ev);
            if (this.agora > FreqAPI.fimDoDia(ev)) return 'Prazo da reunião encerrado';
            return ev.date === this.hojeStr ? `Libera hoje às ${ev.time || '00:00'}` : `Libera em ${this.fmtData(ev.date)} às ${ev.time || '00:00'}`;
        },
        textoBotao(ev, grupo) {
            const c = this.chamadaDe(ev, grupo);
            if (c && c.status === 'FINALIZADA') return 'Ver chamada';
            if (c) return 'Continuar rascunho';
            return 'Iniciar chamada';
        },
        // pode abrir: já existe (ver/continuar) ou está liberada; Admin pode abrir fora do horário
        podeAbrir(ev, grupo) {
            if (!this.perm.chamar) return false;
            return !!this.chamadaDe(ev, grupo) || this.liberada(ev) || this.user.papel === 'ADMIN';
        },
        async iniciar(ev, grupo) {
            const existe = this.chamadaDe(ev, grupo);
            if (!existe && !this.liberada(ev)) {
                if (this.user.papel !== 'ADMIN') return;
                if (!confirm('Esta reunião ainda não está no horário (ou já passou do dia). Como Administração, deseja abrir a chamada mesmo assim?')) return;
            }
            await this.abrir(ev, grupo);
        },
        async abrir(ev, grupo) {
            try {
                const c = await FreqAPI.abrirChamada(ev, grupo, this.user);
                await this.carregar();
                this.ativa = { chamada: this.snap.chamadas.find(x => x.id === c.id), ev, grupo };
                const marcado = {};
                this.snap.presencas.filter(p => p.chamada_id === c.id)
                    .forEach(p => { marcado[p.integrante_codigo] = { situacao: p.situacao, justificativa: p.justificativa || '' }; });
                this.itens = marcado;
                this.base = JSON.stringify(this.itens);
                this.busca = ''; this.view = 'chamada';
                window.scrollTo(0, 0);
            } catch (e) { this.aviso(e.message, false); }
        },

        // ---------- tela da chamada ----------
        get lista() {
            if (!this.ativa) return [];
            const todos = this.ativa.grupo === 'CONSELHO' ? DB.getConselho() : DB.getFilhas();
            const q = this.busca.trim().toLowerCase();
            return todos.slice().sort((a, b) => a.nome.localeCompare(b.nome))
                .filter(m => !q || m.nome.toLowerCase().includes(q) || m.codigo.toLowerCase().includes(q));
        },
        get totalGrupo() { return this.ativa ? (this.ativa.grupo === 'CONSELHO' ? DB.getConselho() : DB.getFilhas()).length : 0; },
        get somenteLeitura() { return !!this.ativa && this.ativa.chamada.status === 'FINALIZADA'; },
        get sujo() { return !this.somenteLeitura && JSON.stringify(this.itens) !== this.base; },
        get contagem() {
            const c = { PRESENTE: 0, AUSENTE: 0, JUSTIFICADA: 0, SEM: 0 };
            if (!this.ativa) return c;
            const todos = this.ativa.grupo === 'CONSELHO' ? DB.getConselho() : DB.getFilhas();
            todos.forEach(m => { const s = this.itens[m.codigo]; if (s && s.situacao) c[s.situacao]++; else c.SEM++; });
            return c;
        },
        sit(codigo) { return (this.itens[codigo] || {}).situacao || ''; },
        marcar(codigo, situacao) {
            if (this.somenteLeitura) return;
            const atual = this.itens[codigo] || { justificativa: '' };
            this.itens = { ...this.itens, [codigo]: { situacao, justificativa: situacao === 'JUSTIFICADA' ? atual.justificativa : '' } };
        },
        setJust(codigo, texto) {
            this.itens = { ...this.itens, [codigo]: { ...this.itens[codigo], justificativa: texto } };
        },
        todasPresentes() {
            const novo = { ...this.itens };
            (this.ativa.grupo === 'CONSELHO' ? DB.getConselho() : DB.getFilhas()).forEach(m => {
                if (!novo[m.codigo] || !novo[m.codigo].situacao) novo[m.codigo] = { situacao: 'PRESENTE', justificativa: '' };
            });
            this.itens = novo;
        },
        _paraEnvio() {
            const todos = this.ativa.grupo === 'CONSELHO' ? DB.getConselho() : DB.getFilhas();
            return todos.filter(m => this.itens[m.codigo] && this.itens[m.codigo].situacao)
                .map(m => ({ codigo: m.codigo, nome: m.nome, situacao: this.itens[m.codigo].situacao, justificativa: this.itens[m.codigo].justificativa || '' }));
        },
        async salvar(silencioso = false) {
            if (this.salvando) return false;
            this.salvando = true;
            try {
                await FreqAPI.salvarRascunho(this.ativa.chamada.id, this._paraEnvio(), this.user);
                this.base = JSON.stringify(this.itens);
                await this.carregar();
                this.ativa.chamada = this.snap.chamadas.find(x => x.id === this.ativa.chamada.id);
                if (!silencioso) this.aviso('Rascunho salvo. Você pode sair e voltar depois.');
                return true;
            } catch (e) { this.aviso(e.message, false); return false; }
            finally { this.salvando = false; }
        },
        pedirFinalizar() {
            if (this.contagem.SEM > 0) { this.aviso(`Faltam ${this.contagem.SEM} integrante(s) sem marcação.`, false); return; }
            this.conferi = false; this.modal = 'finalizar';
        },
        async finalizar() {
            if (!this.conferi) return;
            if (this.sujo && !(await this.salvar(true))) { this.modal = null; return; }
            try {
                await FreqAPI.finalizar(this.ativa.chamada.id, this.totalGrupo, this.user);
                await this.carregar();
                this.ativa.chamada = this.snap.chamadas.find(x => x.id === this.ativa.chamada.id);
                this.modal = null;
                this.aviso('Chamada finalizada e contabilizada.');
            } catch (e) { this.modal = null; this.aviso(e.message, false); }
        },
        voltar() {
            if (this.sujo) { this.destino = { view: 'lista' }; this.modal = 'sair'; return; }
            this.view = 'lista'; this.ativa = null;
        },
        trocarGrupo(g) {
            if (g === this.ativa.grupo) return;
            if (this.sujo) { this.destino = { grupo: g }; this.modal = 'sair'; return; }
            this.abrir(this.ativa.ev, g);
        },
        async sairSemSalvar() { this.base = JSON.stringify(this.itens); await this._seguir(); },
        async salvarESair() { if (await this.salvar(true)) await this._seguir(); },
        async _seguir() {
            const d = this.destino || { view: 'lista' };
            this.modal = null; this.destino = null;
            if (d.grupo) await this.abrir(this.ativa.ev, d.grupo);
            else { this.view = 'lista'; this.ativa = null; }
        },
        irPara(v) {
            if (this.view === 'chamada' && this.sujo) { this.destino = { view: v }; this.modal = 'sair'; return; }
            this.view = v; this.ativa = null;
        },

        // ---------- correção (só Administração) ----------
        abrirCorrecao(m) {
            const s = this.itens[m.codigo] || {};
            this.corr = { membro: m, situacao: s.situacao || 'PRESENTE', justificativa: s.justificativa || '', motivo: '', erro: '' };
            this.modal = 'corrigir';
        },
        async salvarCorrecao() {
            if (!this.corr.motivo.trim()) { this.corr.erro = 'Informe o motivo da correção.'; return; }
            try {
                await FreqAPI.corrigir(this.ativa.chamada.id, this.corr.membro, this.corr.situacao,
                    this.corr.situacao === 'JUSTIFICADA' ? this.corr.justificativa : '', this.corr.motivo, this.user);
                await this.carregar();
                this.itens = { ...this.itens, [this.corr.membro.codigo]: { situacao: this.corr.situacao, justificativa: this.corr.situacao === 'JUSTIFICADA' ? this.corr.justificativa : '' } };
                this.base = JSON.stringify(this.itens);
                this.modal = null;
                this.aviso('Correção registrada no histórico.');
            } catch (e) { this.corr.erro = e.message; }
        },

        // ---------- histórico de chamadas ----------
        get historicoChamadas() {
            return this.snap.chamadas
                .filter(c => this.filtroGrupo === 'TODOS' || c.grupo === this.filtroGrupo)
                .map(c => {
                    const r = this.snap.reunioes.find(x => x.id === c.reuniao_id) || {};
                    const ps = this.snap.presencas.filter(p => p.chamada_id === c.id);
                    return { c, r, ps,
                        pres: ps.filter(p => p.situacao === 'PRESENTE'),
                        aus: ps.filter(p => p.situacao === 'AUSENTE'),
                        just: ps.filter(p => p.situacao === 'JUSTIFICADA'),
                        log: this.snap.historico.filter(h => h.chamada_id === c.id).slice().reverse() };
                })
                .sort((a, b) => String(b.r.data + (b.r.hora || '')).localeCompare(String(a.r.data + (a.r.hora || ''))));
        },
        acaoTxt(h) {
            const base = { ABRIU: 'abriu a chamada', SALVOU_RASCUNHO: 'salvou o rascunho', FINALIZOU: 'finalizou a chamada', CORRIGIU: 'corrigiu a presença' }[h.acao] || h.acao;
            if (h.acao === 'CORRIGIU') {
                const de = h.valor_anterior ? ROTULO_SIT[h.valor_anterior.situacao] : 'sem registro';
                const para = ROTULO_SIT[(h.valor_novo || {}).situacao];
                return `${base} de ${h.integrante_codigo} (${de} → ${para}). Motivo: ${h.motivo}`;
            }
            return base;
        },

        // ---------- frequência individual ----------
        get individual() {
            const q = this.indBusca.trim().toLowerCase();
            const todos = this.indGrupo === 'CONSELHO' ? DB.getConselho() : DB.getFilhas();
            const freq = FreqAPI.frequenciaIndividual(this.snap).filter(f => f.grupo === this.indGrupo);
            return todos.filter(m => !q || m.nome.toLowerCase().includes(q) || m.codigo.toLowerCase().includes(q))
                .sort((a, b) => a.nome.localeCompare(b.nome))
                .map(m => freq.find(f => f.codigo === m.codigo) || { codigo: m.codigo, nome: m.nome, total: 0, presencas: 0, ausencias: 0, justificadas: 0, percentual: 0, reunioes: [] })
                .map(f => ({ ...f, nome: (todos.find(m => m.codigo === f.codigo) || {}).nome || f.nome }));
        },
        corPercentual(p, total) {
            if (!total) return 'text-slate-400';
            return p >= 75 ? 'text-green-600' : (p >= 50 ? 'text-amber-600' : 'text-red-600');
        },
        limparDemo() {
            if (!confirm('Apagar os dados de DEMONSTRAÇÃO da frequência deste aparelho? (Só afeta o teste, nunca os dados reais.)')) return;
            FreqAPI.limparDemo(); this.carregar(); this.view = 'lista'; this.ativa = null;
        }
    };
}
