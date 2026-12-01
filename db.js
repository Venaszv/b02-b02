/**
 * SISB02 - Database Simulation v10 (PRO VERSION)
 * Full CRUD for Members, Calendar, Notices, Acts, Library and Site Content.
 */

// Armazenamento à prova de falhas: se o navegador bloquear o localStorage
// (modo privado, bloqueio de cookies, arquivo aberto direto da pasta), usa a memória.
const SafeStore = (() => {
    const mem = {};
    let ok = true;
    try { const k = '__b02_teste'; localStorage.setItem(k, '1'); localStorage.removeItem(k); } catch (e) { ok = false; }
    return {
        getItem(k) { if (ok) { try { return localStorage.getItem(k); } catch (e) {} } return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
        setItem(k, v) { if (ok) { try { localStorage.setItem(k, v); return; } catch (e) { if (e && e.name !== 'QuotaExceededError') ok = false; else throw e; } } mem[k] = String(v); },
        removeItem(k) { if (ok) { try { localStorage.removeItem(k); } catch (e) {} } delete mem[k]; }
    };
})();
// O banco online (/api/dados) só existe quando o site está publicado no Netlify.
const TEM_SERVIDOR = /^https?:$/.test(location.protocol);

const DB_NAME = 'sisb02_db_v10';
const PAGAMENTOS = ['PAGOU TOTALMENTE', 'PAGOU PARCIALMENTE', 'NÃO PAGOU'];

const createMember = (codigo, nome, cargo = 'Coral', isOfficial = false, isMM = false) => {
    // Datas ficam em branco: cada integrante preenche as suas em "Meu Perfil".
    return {
        codigo,
        nome,
        senha: '123',
        papel: isOfficial ? 'OFFICIAL' : (isMM ? 'MM' : 'MEMBER'),
        anoIngresso: '',
        status: isMM ? 'MAIORIDADE' : 'ATIVO',
        nascimento: '',
        dataAssociacao: '',
        foto: '',
        email: '',
        apelido: nome.split(' ')[0],
        cargoAtual: cargo,
        gestaoAtual: '2026.2',
        historia: {
            inicio: '',
            cargos: [cargo],
            gestoes: ['2026.2'],
            premios: [],
            descricao: ''
        },
        proficiencias: [],
        financeiro: 'NÃO PAGOU',
        frequencia: { presentes: 0, faltas: 0, justificadas: 0 }
    };
};

const defaultData = {
    integrantes: [
        {
            codigo: 'B02001',
            nome: 'Ana Maria Novais',
            senha: '12022009',
            papel: 'ADMIN',
            anoIngresso: '',
            status: 'ATIVO',
            nascimento: '',
            dataAssociacao: '',
            foto: '',
            email: '',
            apelido: 'Ana',
            cargoAtual: 'Honorável Rainha',
            gestaoAtual: '2026.2',
            historia: {
                inicio: '',
                cargos: ['Honorável Rainha'],
                gestoes: ['2026.2'],
                premios: [],
                descricao: ''
            },
            proficiencias: ['Todas'],
            financeiro: 'PAGOU TOTALMENTE',
            frequencia: { presentes: 100, faltas: 0, justificadas: 0 }
        },
        ...[
            ['B02002', 'Yasmin Oliveira', 'Primeira Princesa', true],
            ['B02003', 'Hana Carole Lemos', 'Segunda Princesa', true],
            ['B02004', 'Áurea Angélica Dias', 'Guia', true],
            ['B02005', 'Bruna Vitória', 'Dirigente de Cerimônias', true],
            ['B02006', 'Dinah Barbosa', 'Capelã', true],
            ['B02007', 'Maria Paula Santana', 'Tesoureira', true],
            ['B02008', 'Ana Paula Santana', 'Secretária', true],
            ['B02009', 'Júlia Cangussu', 'Bibliotecária', true],
            ['B02010', 'Ana Beatriz Gomes', 'Musicista', true],
            ['B02011', 'Cecília Teófilo', 'Primeira Zeladora', true],
            ['B02012', 'Ana Laura Teófilo', 'Segunda Zeladora', true],
            ['B02013', 'Jasmim Lima', 'Primeira Mensageira', true],
            ['B02014', 'Maria Fernanda Campos', 'Segunda Mensageira', true],
            ['B02015', 'Maria Letícia Luz', 'Terceira Mensageira', true],
            ['B02016', 'Maria Luisa Santos', 'Quarta Mensageira', true],
            ['B02017', 'Helen Lemos', 'Quinta Mensageira', true],
            ['B02018', 'Isabelly Viana', 'Guarda Interna', true],
            ['B02019', 'Kamila Silva', 'Guarda Externa', true],
        ].map(item => createMember(item[0], item[1], item[2], item[3])),
        ...[
            'Alice Pyetra', 'Ana Catarina Ferraz', 'Anna Clara Tavares', 'Anna Lis Aires',
            'Anna Luísa Costa', 'Beatriz Amorim', 'Beatriz Cheles', 'Carla Silva',
            'Cecília Dêda', 'Iasmim Profeta', 'Isabela Maria', 'Isabel Torquato',
            'Júlia Caroline', 'Júlia Dêda', 'Juliana Scarpita', 'Katheriny Tero',
            'Laura Alves', 'Laura Bello', 'Laura Costa', 'Letícia Borba',
            'Letícia Meira', 'Lívia H.', 'Lua Nin', 'Ludmila Carvalho',
            'Lujan Brune', 'Luiza Tremanti', 'Maria Clara Cirne', 'Maria Valentina Borba',
            'Maria Vitória Barreto', 'Maria Vitória Costa', 'Nicole Aguiar', 'Sara Raquel', 'Sophia Alves'
        ].map((nome, i) => createMember(`B02${(20 + i).toString().padStart(3, '0')}`, nome)),
    ],
    solicitacoesMM: [],
    avisos: [
        { id: 1, titulo: 'Boas-vindas', conteudo: 'Seja bem-vinda ao SISB02!', data: '2026-10-23', importante: true },
    ],
    atas: [
        { id: 1, titulo: 'Ata Ordinária 1', data: '2026-10-12', url: '#' },
        { id: 2, titulo: 'Ata Ordinária 2', data: '2026-09-12', url: '#' }
    ],
    acervo: [],
    relatorios: [
        { id: 1, titulo: 'Relatório de Atividades - Out/2026', data: '2026-10-15', url: '',
          resumo: 'Durante o mês de outubro, a biblioteca do Bethel concentrou-se na digitalização de atas históricas e na organização do acervo de fotos da gestão atual. Foram registrados novos prêmios e atualizadas as trajetórias das nossas integrantes.' },
        { id: 2, titulo: 'Atas de Reunião - Set/2026', data: '2026-09-10', url: '', resumo: '' }
    ],
    feedbacks: [
        { id: 1, text: 'Gostaria de mais atividades sociais.', date: '2026-10-20T10:00:00Z' }
    ],
    biblioteca: [
        { id: 1, titulo: 'Manual de Ritualística', tipo: 'PDF', url: '#' }
    ],
    calendar: [
        { id: 1, date: '2026-10-25', time: '19:00', title: 'Reunião Ordinária de Outubro', location: 'Local do Bethel' }
    ],
    siteContent: {
        slogan: 'Irmãs, líderes e amigas!',
        aboutText: 'Uma organização dedicada à formação de jovens mulheres através de valores éticos e serviço comunitário.',
        historyText: 'O Bethel 02 Conquistense não é apenas uma organização; é um santuário de amizades...',
        logoUrl: 'assets/img/logo.jpeg'
    },
    gestoes: [],
    fotosSite: null
};

// Fotos do site público (editáveis em Admin > Fotos do Site)
const defaultFotosSite = () => ({
    galeria: Array.from({ length: 19 }, (_, i) => ({ id: i + 1, url: 'assets/img/galeria/foto-' + String(i + 1).padStart(2, '0') + '.jpeg', legenda: '' })),
    destaques: [
        { id: 'phr', titulo: 'Past Honoráveis Rainhas', itens: [] },
        { id: 'miss', titulo: 'Past Miss FDJBA', itens: [
            { id: 101, nome: 'Priscilla Flores', periodo: 'Ano 2003-2004', url: 'assets/img/miss-fdjba-2003-2004-priscilla-flores.avif' },
            { id: 102, nome: 'Bianca Fernandes', periodo: 'Ano 2005-2006', url: 'assets/img/miss-fdjba-2005-2006-bianca-fernandes.avif' },
            { id: 103, nome: 'Poliana Caires', periodo: 'Ano 2012-2014', url: 'assets/img/miss-fdjba-2012-2014-poliana-caires.avif' },
            { id: 104, nome: 'Allana Borba', periodo: 'Ano 2014-2015', url: 'assets/img/miss-fdjba-2014-2015-allana-borba.avif' },
            { id: 105, nome: 'Gabriela Malta', periodo: 'Ano 2016-2017', url: 'assets/img/miss-fdjba-2016-2017-gabriela-malta.avif' },
            { id: 106, nome: 'Maria Clara Dantas', periodo: 'Ano 2019-2021', url: 'assets/img/miss-fdjba-2019-2021-maria-clara-dantas.avif' }
        ] },
        { id: 'hrgbba', titulo: 'Past Honoráveis Rainhas do Grande Bethel da Bahia', itens: [
            { id: 201, nome: 'Marina Pinchemel', periodo: 'Gestão 2017-2018', url: 'assets/img/hrgbba-2017-2018-marina-pinchemel.avif' }
        ] }
    ]
});

// Integrantes marcadas como CGB (Conselho Guardião) não contam como Filhas de Jó
const isConselho = (m) => !!m && (m.conselho === true || /\bCGB\b/i.test((m.cargoAtual || '') + ' ' + (m.status || '')));

const DB = {
    // Busca a versão online (compartilhada) antes de usar o armazenamento local
    pullRemote() {
        if (!TEM_SERVIDOR) return null;
        try {
            const x = new XMLHttpRequest();
            x.open('GET', '/api/dados', false); x.send();
            if (x.status === 200) {
                const d = JSON.parse(x.responseText);
                if (d && d.integrantes) {
                    SafeStore.setItem(DB_NAME, JSON.stringify(d));
                    if (d.siteContent) SafeStore.setItem('b02_site_content', JSON.stringify(d.siteContent));
                    return true;
                }
                return false;
            }
        } catch (e) { console.warn('Sem conexão com o banco online, usando dados locais.', e); }
        return null;
    },
    // Envio síncrono: "keepalive" limitava o envio a 64 KB e falhava em silêncio com fotos/muitos dados
    pushRemote(data) {
        if (!TEM_SERVIDOR) return true; // modo local: só salva no navegador
        try {
            const x = new XMLHttpRequest();
            x.open('POST', '/api/dados', false); x.send(JSON.stringify(data));
            return x.status === 200;
        } catch (e) { console.error('Falha ao salvar online:', e); return false; }
    },
    init() {
        const remote = this.pullRemote();
        const oldDbName = 'sisb02_db_v9';
        if (SafeStore.getItem(oldDbName)) {
            try {
                SafeStore.setItem(DB_NAME, SafeStore.getItem(oldDbName));
                SafeStore.removeItem(oldDbName);
            } catch (e) { console.error('Migração v9 falhou', e); }
        }

        if (!SafeStore.getItem(DB_NAME)) {
            SafeStore.setItem(DB_NAME, JSON.stringify(defaultData));
        }
        const d = this.getData();
        let fix = false;
        d.integrantes.forEach(m => {
            const novo = { 'EM DIA': 'PAGOU TOTALMENTE', 'PENDENTE': 'NÃO PAGOU' }[m.financeiro];
            if (novo) { m.financeiro = novo; fix = true; }
            if (!PAGAMENTOS.includes(m.financeiro)) { m.financeiro = 'NÃO PAGOU'; fix = true; }
            if (!m.frequencia) { m.frequencia = { presentes: 0, faltas: 0, justificadas: 0 }; fix = true; }
            if (!Array.isArray(m.proficiencias)) { m.proficiencias = []; fix = true; }
        });
        ['avisos', 'atas', 'acervo', 'feedbacks', 'biblioteca', 'calendar'].forEach(k => { if (!Array.isArray(d[k])) { d[k] = []; fix = true; } });
        if (!Array.isArray(d.relatorios)) { d.relatorios = JSON.parse(JSON.stringify(defaultData.relatorios)); fix = true; }
        d.integrantes.forEach(m => { if (typeof m.foto !== 'string') { m.foto = ''; fix = true; } });
        // Migração única: remove as datas de demonstração (geradas aleatoriamente) para cada integrante preencher as suas
        d.meta = d.meta || {};
        if (!d.meta.datasLimpas) {
            d.integrantes.forEach(m => {
                const gerada = /-05-15$/.test(m.nascimento || '') && /-06-10$/.test(m.dataAssociacao || '');
                if (gerada || m.codigo === 'B02001') { m.nascimento = ''; m.dataAssociacao = ''; m.anoIngresso = ''; }
            });
            const a = d.integrantes.find(m => m.codigo === 'B02001');
            if (a && a.historia && a.historia.descricao === 'Dedicada à preservação da memória.') { a.historia.descricao = ''; a.historia.inicio = ''; a.historia.premios = []; a.email = (a.email === 'ana.maria@example.com') ? '' : a.email; }
            d.integrantes.forEach(m => { if (/@example\.com$/.test(m.email || '')) m.email = ''; });
            d.meta.datasLimpas = true; fix = true;
        }
        // Cargo "Membro" passa a se chamar "Coral"
        d.integrantes.forEach(m => {
            if (/^membro$/i.test((m.cargoAtual || '').trim())) { m.cargoAtual = 'Coral'; fix = true; }
            if (m.historia && Array.isArray(m.historia.cargos)) {
                const c = m.historia.cargos.map(x => /^membro$/i.test(String(x).trim()) ? 'Coral' : x);
                if (c.join('|') !== m.historia.cargos.join('|')) { m.historia.cargos = c; fix = true; }
            }
        });
        if (!d.fotosSite || !Array.isArray(d.fotosSite.galeria) || !Array.isArray(d.fotosSite.destaques)) { d.fotosSite = defaultFotosSite(); fix = true; }
        if (fix || remote === false) this.saveData(d);
        this.updateAllStatuses();
    },
    getData() {
        try {
            const d = JSON.parse(SafeStore.getItem(DB_NAME));
            if (d && d.integrantes) return d;
        } catch (e) { console.error('Banco corrompido, recriando.', e); }
        SafeStore.setItem(DB_NAME, JSON.stringify(defaultData));
        return JSON.parse(JSON.stringify(defaultData));
    },
    // Retorna true/false (falha quando o armazenamento do navegador enche, ex.: muitas fotos)
    saveData(data) {
        const ok = this.pushRemote(data);
        if (!ok) alert('Não foi possível salvar online. Verifique a internet ou reduza o tamanho das fotos e tente de novo.');
        try { SafeStore.setItem(DB_NAME, JSON.stringify(data)); }
        catch (e) { console.error('Falha ao salvar localmente:', e); }
        return ok;
    },
    createMember,
    PAGAMENTOS,
    isConselho,
    // Só as Filhas de Jó (sem as integrantes do Conselho/CGB)
    getFilhas() { return this.getData().integrantes.filter(m => !isConselho(m)); },
    getConselho() { return this.getData().integrantes.filter(m => isConselho(m)); },
    getFotosSite() { return this.getData().fotosSite || defaultFotosSite(); },
    saveFotosSite(f) { const d = this.getData(); d.fotosSite = f; return this.saveData(d); },
    // Envia uma imagem (Blob) para o armazenamento online e devolve a URL pública
    async uploadFoto(blob) {
        const r = await fetch('/api/fotos', { method: 'POST', headers: { 'content-type': blob.type || 'image/jpeg' }, body: blob });
        if (!r.ok) throw new Error(await r.text() || 'Falha no envio');
        return (await r.json()).url;
    },
    // Troca de senha pela própria integrante
    changePassword(codigo, atual, nova) {
        const data = this.getData();
        const m = data.integrantes.find(i => i.codigo === codigo);
        if (!m) return { ok: false, error: 'Integrante não encontrada.' };
        if (m.senha !== atual) return { ok: false, error: 'A senha atual está incorreta.' };
        m.senha = nova;
        return this.saveData(data) ? { ok: true } : { ok: false, error: 'Não foi possível salvar. Tente de novo.' };
    },
    exportBackup() {
        const blob = new Blob([JSON.stringify(this.getData(), null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'sisb02-backup-' + new Date().toISOString().slice(0, 10) + '.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    importBackup(text) {
        const d = JSON.parse(text);
        if (!d || !Array.isArray(d.integrantes)) throw new Error('Arquivo de backup inválido.');
        return this.saveData(d);
    },

    // Status automation
    updateAllStatuses() {
        const data = this.getData();
        let changed = false;
        const today = new Date();
        data.integrantes.forEach(mem => {
            const birth = new Date(mem.nascimento);
            if (isNaN(birth)) return;
            let age = today.getFullYear() - birth.getFullYear();
            const birthday = new Date(birth);
            birthday.setFullYear(today.getFullYear());
            if (today < birthday) age--;
            const newStatus = (age >= 20) ? 'MAIORIDADE' : 'ATIVO';
            if (mem.status !== newStatus) { mem.status = newStatus; changed = true; }
        });
        if (changed) this.saveData(data);
    },

    // CRUD INTEGRANTES
    getIntegrante(codigo) {
        const data = this.getData();
        return data.integrantes.find(i => i.codigo === codigo);
    },
    updateIntegrante(codigo, updates) {
        const data = this.getData();
        const index = data.integrantes.findIndex(i => i.codigo === codigo);
        if (index !== -1) {
            data.integrantes[index] = { ...data.integrantes[index], ...updates };
            this.saveData(data);
            return true;
        }
        return false;
    },
    addIntegrante(memberData) {
        const data = this.getData();
        if (data.integrantes.some(i => i.codigo === memberData.codigo)) return false;
        data.integrantes.push(memberData);
        return this.saveData(data);
    },
    deleteIntegrante(codigo) {
        const data = this.getData();
        data.integrantes = data.integrantes.filter(i => i.codigo !== codigo);
        this.saveData(data);
    },

    // CRUD AVISOS & ATAS
    saveAviso(aviso) {
        const data = this.getData();
        data.avisos.push({ id: Date.now(), ...aviso });
        this.saveData(data);
    },
    deleteAviso(id) {
        const data = this.getData();
        data.avisos = data.avisos.filter(a => a.id !== id);
        this.saveData(data);
    },
    saveAta(ata) {
        const data = this.getData();
        data.atas.push({ id: Date.now(), ...ata });
        this.saveData(data);
    },
    deleteAta(id) {
        const data = this.getData();
        data.atas = data.atas.filter(a => a.id !== id);
        this.saveData(data);
    },

    // CRUD CALENDÁRIO
    saveEvent(event) {
        const data = this.getData();
        if(!data.calendar) data.calendar = [];
        data.calendar.push({ id: Date.now(), ...event });
        this.saveData(data);
    },
    deleteEvent(id) {
        const data = this.getData();
        data.calendar = data.calendar.filter(e => e.id !== id);
        this.saveData(data);
    },

    // CRUD BIBLIOTECA
    saveLibItem(item) {
        const data = this.getData();
        data.biblioteca.push({ id: Date.now(), ...item });
        this.saveData(data);
    },
    deleteLibItem(id) {
        const data = this.getData();
        data.biblioteca = data.biblioteca.filter(i => i.id !== id);
        this.saveData(data);
    },

    // CRUD RELATÓRIOS DA BIBLIOTECÁRIA (aparecem no site público)
    getRelatorios() {
        return (this.getData().relatorios || []).slice().sort((a, b) => String(b.data).localeCompare(String(a.data)));
    },
    saveRelatorio(rel) {
        const data = this.getData();
        data.relatorios = data.relatorios || [];
        data.relatorios.push({ id: Date.now(), ...rel });
        return this.saveData(data);
    },
    updateRelatorio(id, updates) {
        const data = this.getData();
        const i = (data.relatorios || []).findIndex(r => r.id === id);
        if (i === -1) return false;
        data.relatorios[i] = { ...data.relatorios[i], ...updates };
        return this.saveData(data);
    },
    deleteRelatorio(id) {
        const data = this.getData();
        data.relatorios = (data.relatorios || []).filter(r => r.id !== id);
        this.saveData(data);
    },

    // SITE CONTENT
    saveSiteContent(content) {
        const data = this.getData();
        data.siteContent = content;
        this.saveData(data);
    },
    getSiteContent() {
        return this.getData().siteContent;
    },

    // FEEDBACK
    saveFeedback(text) {
        const data = this.getData();
        data.feedbacks.push({ id: Date.now(), text, date: new Date().toISOString() });
        this.saveData(data);
    },

    searchIntegrante(query) {
        const data = this.getData();
        return data.integrantes
            .filter(i => i.nome.toLowerCase().includes(query.toLowerCase()) || i.codigo.toLowerCase().includes(query.toLowerCase()))
            .sort((a, b) => a.nome.localeCompare(b.nome));
    },

    getEligibilityStatus(member) {
        const hasProficiency = member.proficiencias && member.proficiencias.length > 0;
        const f = member.frequencia || { presentes: 0, faltas: 0, justificadas: 0 };
        const totalMeetings = f.presentes + f.faltas + f.justificadas;
        const regularAttendance = (f.presentes + f.justificadas) === totalMeetings;

        if (hasProficiency && regularAttendance) return 'ELEGÍVEL';
        if (hasProficiency && !regularAttendance) return 'NÃO ELEGÍVEL / MAS COM PROFICIÊNCIA';
        return 'NÃO ELEGÍVEL';
    }
};
try { DB.init(); } catch (e) { console.error('Falha ao iniciar o banco:', e); }
