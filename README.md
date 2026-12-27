# STARK OS V1.0

App pessoal de produtividade (PWA). HTML, CSS e JavaScript puro, sem dependências. Os dados ficam no aparelho (IndexedDB).

## Publicar no GitHub Pages (grátis)
1. Extraia o zip. No github.com, crie um repositório, por exemplo `stark-os`. No plano gratuito, o Pages exige repositório **público**. O código fica visível; seus dados não vão para o GitHub.
2. Envie o **conteúdo** da pasta `stark-os` (com `index.html` na raiz), mantendo as subpastas. Pelo celular, se o envio não preservar as pastas, use um computador ou o editor do github.dev.
3. Em *Settings → Pages*: *Source* = "Deploy from a branch", *Branch* = `main`, pasta `/ (root)`. Salve.
4. Após alguns minutos o endereço será `https://SEU-USUARIO.github.io/stark-os/`.

Não publique arquivos de backup no repositório.

## Instalar no Android
Abra o endereço no Chrome → menu ⋮ → **Instalar app** (ou *Adicionar à tela inicial*), ou use o botão em *Ajustes*. Abra uma vez com internet; depois funciona offline.

## Computador
Abra o mesmo endereço no Chrome ou Edge (há ícone de instalar na barra de endereço).
**Não há sincronização:** cada aparelho tem seus próprios dados. Para transferir, exporte o backup em um e importe no outro.

## Uso
- **Início:** resumo do dia; o campo no topo cria uma tarefa para hoje. O botão + cria uma tarefa completa.
- **Tarefas:** toque no quadrado para concluir ou reabrir, no texto para editar ou excluir. Há pesquisa e filtros. "Vence em breve" = próximas 48 h.
- **Agenda:** Dia ou Semana; + cria compromisso. Tarefas com prazo aparecem junto.
- **Projetos:** + cria; abra um projeto para ver e adicionar tarefas. PROJECT STARK é fixo e começa vazio.
- **Metas:** + cria; *Progresso* registra percentual e anotação; *Concluir* marca 100%.
- **Ajustes** (ícone no topo): nome, tema, data, backup, apagar tudo.

## Limitações
- Sem notificações ou lembretes.
- Sem compromissos ou tarefas recorrentes; compromissos não atravessam a meia-noite.
- Sem sincronização, login ou criptografia. Limpar os dados do site no navegador apaga tudo: faça backup.
- "Mesclar" backup pode trazer de volta itens excluídos depois do backup.

## Desenvolvimento
- Rodar: `python3 -m http.server 8000` e abrir `http://localhost:8000` (não funciona abrindo o arquivo direto).
- Testar: `pip install playwright && playwright install chromium && python3 tests/e2e.py`
- **Ao atualizar o app, aumente a versão `CACHE` em `sw.js`** e inclua arquivos novos em `FILES`. O app oferece o botão "Atualizar".

## Arquitetura
`js/db.js` (armazenamento, substituível por um banco online) → `js/store.js` (regras, validação, backup; futura porta de integração do JARVIS) → `js/views/` e `js/forms.js` (interface).
