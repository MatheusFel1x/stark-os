# STARK OS — Design System

Princípio: instrumento de engenharia, silencioso. O que chama atenção é o que exige uma decisão.

**Assinaturas:** a *Linha do dia* (compromissos, prazos e o agora numa régua de horas) e o *canto chanfrado* (indicador de navegação, botão +, PROJECT STARK).

| Token | Escuro | Uso |
|---|---|---|
| `--bg` / `--surface` / `--raised` | `#0b101a` `#121a29` `#1a2538` | grafite azulado em três níveis |
| `--cyan` | `#3de3f2` | ação principal e seção atual |
| `--blue` | `#4c7dff` | compromissos e apoio |
| `--bad` `--warn` `--ok` | `#ff7a88` `#f6bd55` `#46d9a0` | só para estado (atraso, prazo, conclusão) |

- **Tipografia:** Barlow (texto) e Barlow Semi Condensed (títulos e números), inspiradas em sinalização técnica. Locais, licença OFL em `fonts/OFL.txt`.
- **Espaço:** `--s1`…`--s6` = 4, 8, 12, 16, 24, 32 px. **Raios:** 6, 10, 16 px. **Sombra:** uma só, para o que flutua.
- **Toque:** mínimo de 44 px nos controles principais.
- **Movimento:** 120–280 ms, só em resposta a ações. Respeita "reduzir movimento" do sistema e o ajuste do app.

Arquivos: `css/tokens.css` (valores) → `base.css` → `components.css` (botões, campos, segmentado, linhas, modais, avisos) → `layout.css` (navegação) → `views.css` (telas). Cores novas entram em `tokens.css`, nunca direto nos componentes.
