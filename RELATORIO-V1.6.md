# STARK OS V1.6: relatório técnico

Data: 28/12/2026. Base: V1.5.0. Nada foi publicado e nenhum repositório remoto foi alterado.

## Resultado
Os problemas P1 e P2 da auditoria foram corrigidos e têm teste.

| Suíte | Resultado |
| --- | --- |
| Integridade e estabilidade (`tests/v16.py`) | 32/32 |
| Ponta a ponta (`tests/e2e.py`) | 61/61 |
| Falhas de armazenamento (`tests/reliability.py`) | 17/17 |
| Atualização V1.0 → V1.6 (`tests/upgrade.py`) | 6/6 |
| Atualização V1.5 → V1.6 e volta (`tests/upgrade15.py`) | 11/11 |
| Acessibilidade automática WCAG 2.1 AA (`tests/a11y.py`) | 32 telas, 0 problemas |

Os resultados individuais estão no fim deste relatório. Tudo rodou em Chromium, com perfis descartáveis e dados de teste. **Não houve teste em Android físico, Firefox ou Safari.**

## Correções

| Nº | Problema na V1.5 | Correção na V1.6 |
| --- | --- | --- |
| P1-A | Mesclar em aparelho novo apagava descrição e status do PROJECT STARK | Registro inicial com data zero; o da V1.5 é reconhecido como intocado. Regras explícitas de conflito |
| P1-B | Compromisso incompleto gerava backup que o app recusava | Cada registro é avaliado sozinho: completo, incompleto (entra como está) ou quarentena. A exportação lê o que está gravado |
| P1-C | Banco de versão maior: tela de falha | Abre em somente leitura, avisa e permite exportar; não reduz versão nem grava |
| P1-D | Campos desconhecidos apagados | Preservados em edição, conclusão, exclusão de projeto, importação e exportação |
| P2-A | Falha na releitura parecia falha de gravação; repetir duplicava | Gravação e releitura separadas; a repetição reusa o id |
| P2-B | Texto digitado sumia ao redesenhar | Campos rápidos, ajustes e foco são mantidos |
| P2-C | `%` inválido no endereço gerava erro | Decodificação protegida; nomes como `toString` e filtros inválidos são ignorados |

Também: a substituição exige digitar SUBSTITUIR, baixa os dados atuais e pode ser desfeita; o limite de importação subiu de 10 para 50 MB; a atualização em outra aba não recarrega com formulário aberto; concluir tarefa ou objetivo altera só os campos da conclusão.

### Falhas achadas na revisão independente, já corrigidas
Antes de entregar, um segundo revisor procurou perdas de dados na própria V1.6. Cada item abaixo ganhou um teste que falhou antes da correção:

- Stores futuras com chave diferente de `id` perdiam linhas no backup.
- Substituir não baixava cópia quando só o PROJECT STARK tinha status, prazo ou cor.
- Arquivo malformado passava na validação e derrubava a tela de Metas.
- Registros gravados com tipos errados impediam o app de abrir.
- Tela de Projetos quebrava num banco mais novo sem PROJECT STARK.
- Registrar só uma anotação arredondava o progresso (43% virava 45%); o controle agora anda de 1 em 1.
- A exportação de emergência podia sobrepor dados guardados.

## Backup e restauração: evidência
Instalação de origem exportada, restaurada em outra vazia e exportada de novo (SHA-256 do conteúdo, sem a data do arquivo):

```
origem     724942f86c749c65  20 tarefas, 1 compromisso, 2 projetos, 1 objetivo
restaurado 724942f86c749c65  20 tarefas, 1 compromisso, 2 projetos, 1 objetivo
idênticos: sim
```

`upgrade15.py` reproduz a V1.5 recusando o próprio backup e confirma que a V1.6 importa esse mesmo arquivo.

## Banco de dados e offline
- IndexedDB `stark-os` **continua na versão 1**, com as mesmas 5 stores. Nenhuma migração. A atualização não alterou nenhum registro no teste.
- Itens internos (quarentena, cópia anterior, dados de stores futuras) ficam na store `meta`, que a V1.5 ignora. Voltar para a V1.5 foi testado.
- Offline confirmado após atualizar de V1.0 e de V1.5, com o servidor desligado: abrir, navegar e criar tarefa. Cache `stark-os-v1.6.0`; os anteriores são removidos.

## Arquivos
- **Novos:** `js/rules.js`, `js/backup.js`, `js/quickadd.js`, `tests/v16.py`, `tests/upgrade15.py`, `tests/a11y.py`, `RELATORIO-V1.6.md`.
- **Modificados:** `README.md`, `index.html`, `sw.js`, `css/components.css`, `css/layout.css`, `js/app.js`, `js/boot.js`, `js/db.js`, `js/forms.js`, `js/store.js`, `js/views/dashboard.js`, `js/views/goals.js`, `js/views/projects.js`, `js/views/settings.js`, `js/views/tasks.js`, `tests/e2e.py`, `tests/upgrade.py`.

Dois testes antigos mudaram de expectativa: substituir agora pede SUBSTITUIR e mostra um relatório, e um registro sem título deixou de invalidar o arquivo inteiro.

## Limitações e riscos que ficam
- Mesclar ainda pode trazer de volta itens excluídos: não há marca de exclusão (V2.0).
- No PROJECT STARK, apagar a descrição num aparelho não se propaga por mesclagem. Nos demais registros, o mais recente vence e a versão antiga não é guardada.
- A quarentena pode ser baixada, mas não há edição nem restauração item a item dentro do app.
- Há só um nível de "Restaurar anteriores". "Apagar todos os dados" apaga também essa cópia e a quarentena.
- Banco de versão maior é somente leitura: não dá para importar. Stores futuras com chaves fora do registro não teriam as chaves exportadas.
- Um status ou prioridade que esta versão não conhece vai para a quarentena na importação, e é trocado pelo padrão se o item for salvo por um formulário.
- Um backup da V1.6 com registros incompletos pode ser recusado pela V1.5.
- Duas abas editando o mesmo item: vale a última gravação.
- No GitHub Pages, outras páginas do mesmo `usuario.github.io` podem ler os dados. Sem criptografia.

## Publicação no GitHub Pages
Siga a seção **"Publicar a V1.6"** do `README.md`. O essencial: exporte um backup em cada aparelho, envie todos os arquivos em um único commit no mesmo endereço, toque em **Atualizar** e confira a versão 1.6.0.

## Resultados individuais

### v16.py
```
OK    mesclar em instalação nova preserva descrição e status do PROJECT STARK
OK    mesclar registro inicial não sobrescreve um PROJECT STARK preenchido
OK    registro inicial criado pela V1.5 (data recente) não vence dados reais mais antigos
OK    conflito: mais novo vence, campo vazio não apaga, versão anterior fica guardada
OK    compromisso incompleto: exporta, reimporta igual e é relatado
OK    backup antigo da V1.5 com horários 00:00 é aceito sem alteração
OK    registro inválido vai para quarentena intacto e não impede os demais
OK    quarentena entra no backup, não duplica e pode ser baixada
OK    exportar, restaurar em outra instalação e exportar de novo: conteúdo idêntico
OK    substituir exige digitar SUBSTITUIR, baixa os dados atuais e pode ser desfeito
OK    arquivo que não é backup é recusado sem alterar nada
OK    editar, concluir e salvar ajustes preservam campos desconhecidos
OK    excluir projeto só desvincula: a tarefa não ganha valores inventados
OK    banco de versão superior: abre em somente leitura, avisa, exporta tudo e não altera nada
OK    banco atualizado com o app aberto: a tela avisa
OK    dados de stores desconhecidas não se perdem ao importar na V1.6
OK    falha na releitura não vira erro de gravação nem duplica
OK    repetir a tarefa rápida após erro não duplica (início e projeto)
OK    texto digitado sobrevive a atualizações da tela
OK    endereços malformados não travam o app
OK    exportação de emergência inclui campos extras, quarentena e todas as stores
OK    PROJECT STARK: criar, salvar, editar, concluir e recarregar sem duplicar
OK    stores futuras com outra chave não perdem linhas no backup
OK    substituir sempre baixa os dados atuais antes
OK    arquivo malformado vai para a quarentena sem derrubar telas
OK    registros gravados com tipos errados não derrubam o app
OK    concluir altera só a conclusão, sem gravar textos de exibição
OK    banco mais novo sem PROJECT STARK: tela de Projetos abre
OK    registrar só uma anotação não muda o progresso
OK    exportação de emergência não sobrepõe dados guardados
OK    banco continua na versão 1, com as mesmas 5 stores
OK    service worker: cache 1.6.0 e todos os arquivos listados

32/32 verificações passaram
```

### e2e.py
```
OK    início vazio, sem dados fictícios
OK    PROJECT STARK existe e está vazio
OK    criar projeto
OK    limite do título aplicado no campo
OK    validação: título obrigatório
OK    validação: horário exige data
OK    criar tarefa atrasada
OK    texto do usuário não vira HTML
OK    editar tarefa
OK    criação rápida atualiza o painel
OK    pesquisa ignora acentos
OK    filtro por prioridade
OK    filtro por data
OK    filtro por dia específico
OK    concluir tarefa
OK    progresso do projeto calculado
OK    validação: término após início
OK    visão diária: compromisso e tarefa com prazo
OK    compromisso permanece ao trocar de tela
OK    visão semanal tem 7 dias
OK    sem rolagem horizontal (semana)
OK    próxima semana
OK    editar compromisso
OK    registrar progresso
OK    concluir objetivo
OK    nome e formato de data aplicados
OK    dados persistem após fechar o navegador
OK    sem rolagem horizontal 360px: início
OK    sem rolagem horizontal 360px: tasks
OK    sem rolagem horizontal 360px: schedule
OK    sem rolagem horizontal 360px: projects
OK    sem rolagem horizontal 360px: goals
OK    sem rolagem horizontal 360px: settings
OK    sem rolagem horizontal 320px: início
OK    sem rolagem horizontal 320px: tasks
OK    sem rolagem horizontal 320px: schedule
OK    sem rolagem horizontal 320px: projects
OK    sem rolagem horizontal 320px: goals
OK    sem rolagem horizontal 320px: settings
OK    exportar backup
OK    apagar exige digitar APAGAR
OK    apagar tudo
OK    backup inválido é recusado
OK    importar (substituir)
OK    mesclar não duplica
OK    cancelar exclusão preserva
OK    excluir tarefa
OK    excluir projeto mantém tarefas
OK    excluir compromisso
OK    excluir objetivo
OK    manifest sem erros
OK    critérios de instalação do Chrome 
OK    abre offline (servidor desligado)
OK    cria tarefa offline
OK    navegação no computador: Início
OK    navegação no computador: Tarefas
OK    navegação no computador: Agenda
OK    navegação no computador: Projetos
OK    navegação no computador: Objetivos
OK    navegação no computador: Ajustes
OK    sem erros no console 

61/61 verificações passaram
```

### reliability.py
```
OK    criar tarefa no PROJECT STARK (botão)
OK    persiste após recarregar (botão)
OK    editar tarefa do projeto (botão)
OK    concluir e recalcular progresso (botão)
OK    excluir tarefa do projeto (botão)
OK    criar tarefa no PROJECT STARK (botão +)
OK    persiste após recarregar (botão +)
OK    editar tarefa do projeto (botão +)
OK    concluir e recalcular progresso (botão +)
OK    excluir tarefa do projeto (botão +)
OK    gravação travada: avisa e libera o botão
OK    tentar de novo salva uma única vez
OK    armazenamento não abre: tela de recuperação
OK    um arquivo do app falha: tela de recuperação
OK    registro incompleto não derruba o app
OK    recuperação: exportar dados de emergência
OK    recuperação: reparar mantém os dados

17/17 verificações passaram
```

### upgrade.py (V1.0)
```
OK    V1.0 oferece "Atualizar"
OK    interface nova carregada
OK    dados da 1.0 preservados
OK    cache antigo removido ['stark-os-v1.6.0']
OK    offline com fontes locais
OK    sem erros 

6/6 verificações passaram
```

### upgrade15.py (V1.5)
```
OK    (falha reproduzida) a V1.5 recusa o próprio backup
OK    V1.5 oferece "Atualizar"
OK    V1.6 carregada
OK    nenhum registro alterado pela atualização
OK    banco continua na versão 1
OK    só o cache novo ['stark-os-v1.6.0']
OK    V1.6 importa o backup gerado pela V1.5
OK    PROJECT STARK mantém descrição e status
OK    abre e grava offline
OK    voltar para a V1.5 continua possível, com os dados
OK    sem erros 

11/11 verificações passaram
```

### a11y.py
```
32 telas verificadas, 0 problemas
```
