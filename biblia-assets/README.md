# Diagramação da Bíblia virtual

A página mede 440 × 660 unidades CSS, com duas colunas de 176 unidades e 31 linhas por coluna. O livro aberto tem proporção 4:3, sem contar a capa. O navegador só redimensiona o livro inteiro: não muda as quebras ou a numeração.

A edição ARC usa o arquivo `versions/pt-br/arc.json` de `MaatheusGois/bible` no commit fixado em `leitor.js`. O mapa `arc-linhas.bin` guarda a contagem de palavras em cada linha, sem duplicar o texto da edição. Com essa cópia e os pesos estáticos 400 e 700 da EB Garamond em TTF, regenere com:

```sh
python paginar.py arc.json eb-400.ttf eb-700.ttf
```

É necessário Pillow com FreeType e libraqm. Os WOFF são subconjuntos dos mesmos pesos. A licença da fonte está em `OFL.txt`. O mapa e as dimensões tipográficas devem ser atualizados juntos; mudar a medida de uma coluna pode renumerar páginas. Preferências, grifos e fita são salvos no navegador.
