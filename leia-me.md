# Bethel 02 Conquistense — site + SISB02

## Publicar (grátis, 2 minutos)
- **Netlify Drop** (mais fácil): entre em app.netlify.com/drop e arraste esta pasta inteira.
- Alternativas: Cloudflare Pages ou GitHub Pages. A página inicial é o `index.html`.

## Antes de publicar
1. Abra `assets/js/config.js` e preencha o **WhatsApp** e/ou **e-mail**. Sem isso, os formulários do site não têm para onde enviar.
2. Troque a senha da conta B02001 (Admin) e as senhas padrão ("123") das integrantes pelo painel Admin > Integrantes > Editar.

## Acessos de teste
- Admin: `B02001` / `12022009` · Oficiais e Coral: senha inicial `123`
- Painel Admin (depois de entrar com B02001): senha do painel `RECOMPENSA`
- Área do Conselho (dentro do dashboard): senha `CONSELHOB02`
- As duas senhas ficam em `assets/js/auth.js` (`Auth.SENHAS`), se precisar trocar.

## Controle pelo Admin
No painel Admin, aba **Frequência e Anuidade**: ajuste presenças, faltas e justificadas, marque quem tem proficiência e defina a anuidade (Pagou totalmente / Pagou parcialmente / Não pagou). Salva automaticamente.

## Relatórios da Bibliotecária
Admin > **Relatórios da Bibliotecária**: cadastre, edite ou exclua (nome, data, link do Drive e resumo opcional). Tudo aparece na seção "Relatório da Bibliotecária" do site público; o mais recente fica em destaque. No Drive, deixe o arquivo como "qualquer pessoa com o link pode ver".

## Fotos e datas do perfil
Cada integrante coloca a própria foto em **Meu Perfil** (salva na hora, aparece no topo, na busca e na lista do Conselho). Datas de aniversário e de associação começam em branco para cada uma preencher, inclusive a da Admin.

## Importante: como o SISB02 guarda dados
Os dados ficam no navegador de cada aparelho (localStorage). Cada pessoa vê o seu próprio banco; uma alteração feita no celular da Admin NÃO aparece no celular de outra integrante. Serve como demonstração. Para uso real compartilhado é preciso um banco online (ex.: Supabase ou Firebase).
Use Admin > "Exportar backup" / "Importar backup" para levar os dados entre aparelhos.

## Fotos do site público
Admin > **Fotos do Site**: adicione, troque, reordene ou remova as fotos da Galeria e dos Destaques (Past Honoráveis Rainhas, Past Miss FDJBA, Past HR do Grande Bethel). Vale na hora para todos os aparelhos.

## Senha de cada integrante
Cada integrante troca a própria senha em **Meu Perfil > Trocar minha senha** (precisa informar a senha atual). A Admin continua podendo redefinir pelo painel.

## Cargo "Coral" e Conselho (CGB)
O antigo cargo "Membro" agora se chama **Coral** (as integrantes existentes foram atualizadas automaticamente).
Quem tem "CGB" no cargo, ou está marcada como "Integrante do Conselho (CGB)" em Admin > Integrantes > Editar, conta como Conselho e fica fora da contagem, dos gráficos e da anuidade/frequência das Filhas de Jó.

## Trocar textos
- Textos: edite o `index.html` em qualquer editor de texto.
