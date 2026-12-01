/**
 * SISB02 - Autenticação (demo local)
 * A sessão guarda só o código; os dados do usuário são lidos do banco a cada página,
 * então edições de perfil não "voltam" após recarregar.
 */
const Auth = {
    // Senhas extras de acesso aos painéis (ficam neste arquivo; ao ligar o banco online, mova para o servidor)
    SENHAS: { admin: 'RECOMPENSA', conselho: 'CONSELHOB02' },
    checkSenha(tipo, valor) {
        return String(valor || '').trim().toUpperCase() === this.SENHAS[tipo];
    },
    isUnlocked(tipo) { return sessionStorage.getItem('sisb02_unlock_' + tipo) === '1'; },
    unlock(tipo) { sessionStorage.setItem('sisb02_unlock_' + tipo, '1'); },
    login(codigo, senha) {
        try {
            if (typeof DB === 'undefined') return { success: false, error: 'Banco de dados não carregado.' };
            const user = DB.getIntegrante(String(codigo || '').trim().toUpperCase());
            if (user && user.senha === senha) {
                sessionStorage.setItem('sisb02_user', JSON.stringify({ codigo: user.codigo }));
                return { success: true, user };
            }
            return { success: false, error: 'Código ou senha incorretos.' };
        } catch (e) {
            console.error('Erro no login:', e);
            return { success: false, error: 'Erro interno ao processar login.' };
        }
    },
    logout() {
        sessionStorage.removeItem('sisb02_user');
        sessionStorage.removeItem('sisb02_unlock_admin');
        sessionStorage.removeItem('sisb02_unlock_conselho');
        window.location.href = 'login.html';
    },
    getCurrentUser() {
        try {
            const s = JSON.parse(sessionStorage.getItem('sisb02_user'));
            return s && s.codigo ? (DB.getIntegrante(s.codigo) || null) : null;
        } catch (e) { return null; }
    },
    // papeis: ex. ['ADMIN'] ou ['ADMIN','OFFICIAL']; sem lista = qualquer usuário logado
    require(papeis) {
        const u = this.getCurrentUser();
        if (!u) { window.location.href = 'login.html'; return null; }
        if (papeis && !papeis.includes(u.papel)) { window.location.href = 'dashboard.html'; return null; }
        return u;
    },
    can(papeis) {
        const u = this.getCurrentUser();
        return !!u && papeis.includes(u.papel);
    }
};
