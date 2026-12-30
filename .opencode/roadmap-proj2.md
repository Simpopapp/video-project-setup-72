# Roadmap — project1 (reaberto com o PRD completo)

Base: protótipo web cobre 25 itens, quase todos parciais; nada marcado como pronto.

## F0 — Prova técnica
- [x] Mesmo render na prévia e na exportação: `drawFrame` desenha forma/texto/transição em geometria normalizada (verificado na prévia em 1080p; exportação usa a mesma função)
- [x] Cinco classes de aparelho cobertas pelo perfil automático (`device.test.ts`: básico, médio, iPhone, notebook, modo econômico)
- [ ] Dois vídeos reais + texto + transição importados e exportados na mesma sessão — bloqueado: a automação do preview não envia arquivos de mídia; exige um teste manual com dois clipes de vídeo
- Gates: parcial — prévia e exportação partilham o mesmo render e 30 fps no preset padrão; 5 aparelhos verdes por teste; falta a prova com dois vídeos reais

## F1 — MVP (69 itens)
- [x] A11 copiar/colar + colar atributos · A18 separar áudio · A25 navegação por cortes · A26 loop de trecho, velocidade de prévia e só áudio · A31 travar/ocultar/silenciar por clipe · C01 velocidade 0,1x–10x · C11 repetir clipe N vezes
- [x] D11 guias de zona segura na prévia · G20 SRT/VTT/TXT ida e volta com estilo preservado · G21 quebra de linha automática · L07 quadro PNG/JPG + capa · L16 zona segura na exportação · L17 tamanho e tempo estimados · L30 resumo antes de confirmar · M01 salvamento automático
- [x] P09 pt-BR nativo · P10 nada sobe sem escolha explícita
- [x] A01 ordem de camadas editável na timeline · A04 ímã lembrado com guia de encaixe · A07 aparo até a cabeça e passo de um quadro · A08 divisão por pontos marcados · A09 excluir com e sem ripple · A10 arrastar entre trilhas (inserir/sobrepor) · A12 desfazer nomeado e persistente entre telas · A28 miniaturas e forma de onda
- [x] A05 zoom (pinça, roda e botões), ajustar tudo e minimapa — botões e ajustar-tudo verificados na prévia; pinça e minimapa (aparece acima de 30 s) não exercitados pela automação
- [x] H02 fade por clipe e keyframes de volume com curvas (envelope desenhado no clipe)
- [ ] A03; B01, B02, B03, B04, B18, B28
- [ ] D10, D12, D15, D17; E01, E02, E07, E14; F01, F24
- [ ] G01, G02; H01, H10, H11, H22
- [ ] L01, L02, L06, L13, L15, L18, L25
- [ ] M03, M05, M07, M15, M16, M18; P01, P04, P05, P08, P11, P12
- Gates F1: parcial — `tsc --noEmit` limpo · `vitest run` 72 testes verdes · `eslint` sem erros · `vite build` verde · no preview: mover a trilha de texto para cima mudou o quadro desenhado e a ordem salva; ímã desligado sobreviveu à troca de tela e o arrasto não encaixou; arrastar o clipe de vídeo o levou para a trilha nova; excluir sem ripple deixou o clipe seguinte em 1,05 s e com ripple em 0 s; dividir por pontos marcados dobrou os clipes (2→4); desfazer mostrou "Desfeito: …" e o histórico voltou após sair e reabrir o editor; clipe de vídeo exibiu miniaturas e o de áudio a forma de onda; ponto de volume criado na cabeça (valor 1, curva linear) com envelope no clipe; zoom 44→52→36 px/s e ajustar tudo em 55 px/s. Revisão seguinte, na prévia: modos inserir e sobrepor com destino destacado (inserir no meio de um clipe entra depois dele) e ímã desligado mantido após recarregar o editor. Faltam as metas de 98% de exportações e 99,5% de sessões sem travar em aparelhos reais.

## F2 — Edição completa (111 itens)
- [ ] A02, A06, A14, A15, A21, A22, A23, A24, A27, A29, A30; B06, B07, B08, B09, B11, B12, B13, B14, B19, B25, B26, B27; C02, C03, C05, C06, C09, C12
- [ ] D06, D07, D08, D13, D14, D16; E03, E04, E05, E08, E09, E10, E12, E13, E15, E18, E19, E20; F02, F03, F04, F05, F06, F07, F08, F09, F15, F16, F19, F22, F23, F25, F26
- [ ] G03, G04, G05, G06, G07, G08, G12, G24, G25, G26, G27, G28, G29, G30; H03, H04, H05, H09, H18, H19, H20, H23, H24, H25; L03, L04, L05, L10, L12, L14, L19, L20, L29
- [ ] M04, M06, M08, M13, M14, M17, M19, M20, M21; O01, O02, O23, O25; P02, P06, P07
- Gates: pendente — metas do perfil médio; compras funcionando

## F3 — IA útil (56 itens)
- [ ] A13, A16, A17, A19; B10, B15, B16, B17, B22; C04, C07, C08, C10
- [ ] D01, D02, D03, D04, D09; E06, E16, E17; F10, F13
- [ ] G10, G11, G13, G14, G15, G16, G17, G18, G19, G22, G23, G31; H06, H07, H08, H15, H16, H17, H21, H26; I12, I19, I20, I21, I24, I28, I29, I30, I33
- [ ] L08, L09; M22; P03
- Gates: pendente — custo no teto; estorno comprovado

## F4 — Conteúdo e crescimento (64 itens)
- [ ] B20, B21; F17, F18
- [ ] H12, H13, H14; J01, J02, J03, J04, J05, J06, J07, J08, J09, J10, J11, J12, J13, J14, J15, J17, J18
- [ ] K01, K02, K03, K04, K05, K06, K07, K08, K09, K10, K11, K12; L11, L21, L23, L24, L26, L28
- [ ] M02, M09, M10, M11, M23; O03, O04, O06, O07, O08, O09, O10, O11, O12, O13, O14, O16, O18, O20, O21, O22, O24
- Gates: pendente — licenças; moderação; retenção

## F5 — Avançado (57 itens)
- [ ] A20; B05, B23, B24; D05
- [ ] E11; F11, F12, F14, F20, F21; G09, G32
- [ ] I01, I02, I03, I04, I05, I06, I07, I08, I09, I10, I11, I13, I14, I15, I16, I17, I18, I22, I23, I25, I26, I27, I31, I32; J16; L22, L27
- [ ] M12; N01, N02, N03, N04, N05, N06, N07, N08, N09, N10, N11, N12; O05, O15, O17, O19
- Gates: pendente — demanda e margem por recurso

> Próximo remix: F0 segue bloqueado apenas pela prova com dois vídeos reais (a automação do preview envia mídia gerada no próprio navegador, mas não dois clipes reais do usuário). Em F1, continuar por B01/B03/B04 (alças na tela, recorte livre com trava de proporção e proporções 21:9/personalizada), depois E01/E02 (controles de cor completos) e A03 (régua com scrubbing).
> Já pronto e reutilizável: formas procedurais + 8 modos de mesclagem, perfil automático de aparelho, `wrapWords` (quebra de linha), `safe-zones.ts` (7 redes), `audio.ts` (ganho com keyframes e curvas), `prefs.ts` (preferências lembradas da timeline), `media-visuals.ts` (miniaturas e forma de onda em fila), histórico nomeado com 120 passos em `use-editor.ts` e 72 testes.
