# STARK OS V1.6

App pessoal de produtividade (PWA). HTML, CSS e JavaScript puro, sem dependências. Os dados ficam no aparelho (IndexedDB).

## Publicar a V1.6 no GitHub Pages (sem perder dados)
1. **Antes, em cada aparelho:** *Ajustes → Exportar dados*. Guarde o arquivo fora do repositório.
2. Extraia o zip. No repositório, *Add file → Upload files* e arraste o **conteúdo** da pasta `stark-os` (mantendo `css`, `js`, `js/views`, `fonts`, `icons`, `tests`). `index.html` fica na raiz.
3. Confira que estão na lista os três arquivos novos: `js/rules.js`, `js/backup.js`, `js/quickadd.js`. Faça **um único commit**.
4. Aguarde a publicação (*Actions*, poucos minutos).
5. No aparelho, com internet, abra o app e toque em **Atualizar**. Se o aviso não aparecer, feche todas as janelas do STARK OS e abra de novo (até duas vezes).
6. Confira em *Ajustes* a versão **1.6.0** e exporte um backup novo.

Publique no mesmo endereço: os dados ficam ligados a ele. **Não use "Limpar dados do site".** Vindo da V1.0, apague também o antigo `css/styles.css`.

Não teste versões novas em outra pasta do mesmo `usuario.github.io`: ela usaria o mesmo banco e o mesmo cache.

## Primeira publicação
Repositório no GitHub → envie os arquivos como acima → *Settings → Pages* → branch `main`, pasta `/ (root)`.

## Instalar no Android
Abra o endereço no Chrome → menu ⋮ → **Instalar app** (ou *Adicionar à tela inicial*), ou use o botão em *Ajustes*. Abra uma vez com internet; depois funciona offline.

## Computador
Abra o mesmo endereço no Chrome ou Edge (há ícone de instalar na barra de endereço).
**Não há sincronização:** cada aparelho tem seus próprios dados. Para transferir, exporte o backup em um e, no outro, importe com **Substituir tudo** (se o destino já tiver dados, exporte um backup dele antes).

## Uso
- **Início:** linha do dia, a tarefa por onde começar, criação rápida, atalhos, prioridades, compromissos, projetos e ritmo dos últimos 7 dias.
- **Tarefas:** toque no círculo para concluir ou reabrir, no texto para editar ou excluir. Há pesquisa e filtros. "Vence em breve" = próximas 48 h.
- **Agenda:** Dia ou Semana; + cria compromisso. Tarefas com prazo aparecem junto.
- **Projetos:** + cria; abra um projeto para ver e adicionar tarefas. PROJECT STARK é fixo e começa vazio.
- **Metas:** + cria; *Progresso* registra percentual e anotação; *Concluir* marca 100%.
- **Ajustes** (na barra de navegação): nome, tema, data, backup, apagar tudo.

## Backup e restauração
- **Exportar** leva tudo o que está gravado, como está, inclusive campos que esta versão não conhece. O arquivo não é criptografado.
- **Substituir tudo** exige digitar SUBSTITUIR, baixa antes os dados atuais e guarda uma cópia para **Restaurar anteriores** (um nível).
- **Mesclar** combina: o registro mais recente vence. No PROJECT STARK, o registro inicial nunca vence, campo vazio não apaga campo preenchido e, em conflito, a versão que perde vai para a quarentena.
- **Quarentena:** registros do arquivo que não podem ser usados são guardados intactos, entram nos próximos backups e podem ser baixados em *Ajustes*. Os demais são importados e um relatório mostra o que aconteceu.

## Se algo falhar
O app não fica preso carregando: aparece uma tela com **Tentar novamente**, **Reparar arquivos do app** (não mexe nos dados) e **Exportar meus dados**. Se uma gravação não for confirmada em 8 segundos, o formulário avisa e permite tentar de novo. Se o banco for de uma versão mais nova, o app abre em **somente leitura**.

## Limitações
- Sem notificações, recorrência, sincronização, login ou criptografia.
- Limpar os dados do site apaga tudo: faça backup.
- "Mesclar" pode trazer de volta itens excluídos depois do backup.
- Um backup da V1.6 com registros incompletos pode ser recusado pela V1.5.

## Desenvolvimento
- Rodar: `python3 -m http.server 8000` e abrir `http://localhost:8000`.
- Testes (`pip install playwright && playwright install chromium`): `python3 tests/v16.py`, `tests/e2e.py`, `tests/reliability.py`
- Atualização: `python3 tests/upgrade.py /caminho/da/v1.0` e `python3 tests/upgrade15.py /caminho/da/v1.5`
- Acessibilidade: `python3 tests/a11y.py /caminho/axe.min.js`
- Visual: ver `DESIGN.md`
- **Ao atualizar o app, aumente a versão `CACHE` em `sw.js` e `APP_VERSION` em `js/backup.js`**, e inclua arquivos novos em `FILES`.

## Arquitetura
`js/db.js` (armazenamento e lista única de stores) → `js/rules.js` (validação) e `js/backup.js` (formato e importação), sem banco nem tela → `js/store.js` (operações) → `js/views/`, `js/forms.js`, `js/quickadd.js` (interface).
