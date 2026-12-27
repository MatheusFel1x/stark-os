# STARK OS V1.5

App pessoal de produtividade (PWA). HTML, CSS e JavaScript puro, sem dependências. Os dados ficam no aparelho (IndexedDB).

## Atualizar da V1.0 (sem perder dados)
1. **Antes:** no app, *Ajustes → Exportar dados*. Guarde o arquivo fora do repositório.
2. Extraia o zip e, no seu repositório, *Add file → Upload files*: envie o **conteúdo** da pasta `stark-os`, mantendo as subpastas (`css`, `js`, `js/views`, `fonts`, `icons`, `tests`). `index.html` fica na raiz. Faça um único commit.
3. Apague o antigo `css/styles.css` (não é mais usado).
4. Aguarde o GitHub Pages publicar (poucos minutos).
5. No aparelho, com internet, abra o app. Toque em **Atualizar** quando o aviso aparecer. Se não aparecer, feche todas as janelas e abas do STARK OS e abra de novo (até duas vezes).

O endereço precisa ser o mesmo: os dados ficam ligados a ele. **Não use "Limpar dados do site" nem desinstale limpando os dados**: isso apaga tarefas e projetos.

### Se o app estiver preso em "Carregando…" na V1.0
Publique os arquivos, feche completamente o app e as abas (ou reinicie o celular) e abra novamente duas vezes. Os dados não são tocados pela atualização.

## Primeira publicação
Repositório no GitHub → envie os arquivos como acima → *Settings → Pages* → branch `main`, pasta `/ (root)`.

## Instalar no Android
Abra o endereço no Chrome → menu ⋮ → **Instalar app** (ou *Adicionar à tela inicial*), ou use o botão em *Ajustes*. Abra uma vez com internet; depois funciona offline.

## Computador
Abra o mesmo endereço no Chrome ou Edge (há ícone de instalar na barra de endereço).
**Não há sincronização:** cada aparelho tem seus próprios dados. Para transferir, exporte o backup em um e importe no outro.

## Uso
- **Início:** linha do dia, a tarefa por onde começar, criação rápida, atalhos, prioridades, compromissos, projetos e ritmo dos últimos 7 dias.
- **Tarefas:** toque no quadrado para concluir ou reabrir, no texto para editar ou excluir. Há pesquisa e filtros. "Vence em breve" = próximas 48 h.
- **Agenda:** Dia ou Semana; + cria compromisso. Tarefas com prazo aparecem junto.
- **Projetos:** + cria; abra um projeto para ver e adicionar tarefas. PROJECT STARK é fixo e começa vazio.
- **Metas:** + cria; *Progresso* registra percentual e anotação; *Concluir* marca 100%.
- **Ajustes** (na barra de navegação): nome, tema, data, backup, apagar tudo.

## Se algo falhar
O app não fica preso carregando: aparece uma tela com **Tentar novamente**, **Reparar arquivos do app** (não mexe nos dados) e **Exportar meus dados**. Se uma gravação não for confirmada em 8 segundos, o formulário avisa e permite tentar de novo.

## Limitações
- Sem notificações ou lembretes.
- Sem compromissos ou tarefas recorrentes; compromissos não atravessam a meia-noite.
- Sem sincronização, login ou criptografia. Limpar os dados do site no navegador apaga tudo: faça backup.
- "Mesclar" backup pode trazer de volta itens excluídos depois do backup.

## Desenvolvimento
- Rodar: `python3 -m http.server 8000` e abrir `http://localhost:8000` (não funciona abrindo o arquivo direto).
- Testar: `pip install playwright && playwright install chromium && python3 tests/e2e.py && python3 tests/reliability.py`
- Atualização: `python3 tests/upgrade.py /caminho/da/v1.0`
- Visual: ver `DESIGN.md`
- **Ao atualizar o app, aumente a versão `CACHE` em `sw.js`** e inclua arquivos novos em `FILES`. O app oferece o botão "Atualizar".

## Arquitetura
`js/db.js` (armazenamento, substituível por um banco online) → `js/store.js` (regras, validação, backup; futura porta de integração do JARVIS) → `js/views/` e `js/forms.js` (interface).
