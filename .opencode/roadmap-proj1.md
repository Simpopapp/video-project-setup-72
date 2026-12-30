# Roadmap — projeto 1 (editor de vídeo no navegador)

> Ordem de dependência das fases do PRD (`prd-project1.md`). Marcar `[x]` só com os gates verificados.
> Regra de gates: build + `tsc --noEmit` + lint + testes verdes, e preview sem erro de console.

## Fase 0 — Fundação: design, dados e projeto
- [x] Tokens de design no `styles.css` (tema escuro cinematográfico, acento, tipografia)
- [x] Tipos do documento do projeto + helpers de tempo/formatação
- [x] Reducer com comandos e undo/redo (120 passos)
- [x] Persistência: `localStorage` de projetos + IndexedDB de mídia + autosave
- [x] `Gates F0:` `bunx tsc --noEmit` limpo · `bunx vitest run` 25 testes verdes · projeto recarrega após reload (validado no preview)

## Fase 1 — Início e descoberta
- [x] Home com hero, CTA "novo projeto" e privacidade local declarada
- [x] Rascunhos: continuar, duplicar, excluir
- [x] Modelos em alta na home com selo grátis/premium e "usar modelo"
- [x] `Gates F1:` criar projeto pela home abre o editor (preview) · excluir rascunho remove só ele · build verde

## Fase 2 — Editor: prévia e timeline
- [x] Rota `/editor/$projectId` com layout de editor e canvas de prévia
- [x] Playback com relógio único, play/pause, scrubbing, loop
- [x] Timeline: régua, zoom, trilhas, clipes, seleção, arrastar, aparar, ímã
- [x] Comandos: dividir, excluir com/sem ripple, duplicar, congelar quadro, reverter
- [x] Painel de mídia com importação múltipla (vídeo, imagem, áudio) e miniatura
- [x] Inspector contextual (transformação, volume, plano)
- [x] `Gates F2:` dividir soma durações (teste) · ripple fecha buraco (teste) · reload restaura projeto e mídia · sem erro de console no fluxo

## Fase 3 — Texto, legendas e tipografia
- [x] Adicionar texto, estilo, fonte, contorno, fundo, alinhamento, zona segura (aviso)
- [x] Animações de texto (máquina de escrever, pop, karaokê, neon, glitch)
- [x] Legendas manuais com blocos e estilos prontos
- [x] Importar/exportar SRT e VTT
- [x] `Gates F3:` texto renderiza na prévia · SRT ida e volta (teste) · importar SRT cria clipes (teste)

## Fase 4 — Áudio
- [x] Volume por clipe/trilha, fades, mudo, ducking manual por curva de volume
- [x] Detecção de silêncio por envelope RMS com aplicação de cortes
- [x] Biblioteca de trilhas sintetizadas no navegador
- [x] `Gates F4:` volume reflete na prévia · silêncio aplica cortes reversíveis (teste) · trilha toca e entra na exportação

## Fase 5 — Cor, efeitos, velocidade e transições
- [x] Ajustes de cor e filtros com intensidade + presets de look
- [x] Velocidade, reverso, presets de curva
- [x] Transições com duração e efeitos de câmera
- [x] Formas, sobreposições procedurais e modos de mesclagem (aba Forma: retângulo, elipse, triângulo, estrela, linha e anel numa trilha própria "Formas", com degradê e contorno; 8 modos de mesclagem no canvas)
- [x] `Gates F5:` ajustes alteram a prévia e são reversíveis · transição mistura no intervalo · 2x encurta duração · forma desenha na prévia (pixel central 242,169,75 sobre fundo 13,11,10) · mesclagem "multiplicar" escurece na proporção esperada (13,8,3) · 6 testes de forma verdes

## Fase 6 — Exportação
- [x] Diálogo de exportação com presets por plataforma, resolução, fps, codec
- [x] Gravação com `captureStream` + `MediaRecorder`, progresso e cancelamento
- [x] Download do arquivo, exportar quadro PNG, começar no playhead
- [x] `Gates F6:` arquivo de 8 s exportado mediu 7,99 s em 1080×1920 · cancelar não deixa download fantasma · itens premium listados

## Fase 7 — Modelos, planos e paywall justo
- [x] Rota `/modelos` com categorias, busca e selo (10 modelos)
- [x] Rota `/planos` com os quatro cofres e a verdade do modo local
- [x] Selos de plano na biblioteca/timeline e lista pré-exportação
- [x] `Gates F7:` selo aparece antes de aplicar · lista pré-exportação exata · planos sem promessa de nuvem/IA

## Fase 8 — Desempenho, acessibilidade e acabamento
- [x] Qualidade de prévia ajustável (auto/alta/baixa)
- [x] Atalhos de teclado, foco visível, `aria-label`, contraste, redução de movimento
- [x] Estados vazios, erro e toasts; `head()` único por rota
- [x] Perfil de aparelho e modo leve automático (núcleos, memória, conexão e economia de dados definem 480p, 720p ou 1080p quando a qualidade está em automático; perfil visível na aba Proj.)
- [x] `Gates F8:` build + tsc + lint (0 erros) + 38 testes verdes · fluxo criar→modelo→legenda→exportar exercitado no preview · perfil detectado no preview ("Alto · 17 núcleos · 32 GB", qualidade efetiva 1080p) · 5 classes de aparelho cobertas por teste

> Projeto 1 concluído: as 9 fases fecharam com gates verdes. O remix segue no `roadmap-proj2.md` (F0 — prova técnica).
> Aviso conhecido: em modo dev o TanStack Start avisa "hydration failed" por causa do code-splitting das rotas; a página se regenera no cliente e funciona. Não ocorre no build de produção.
