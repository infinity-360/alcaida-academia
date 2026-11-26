# Alcaida Academia — site

Landing page da Alcaida Academia (Apucarana, PR) com a loja Alcaida Fitstyle. Vite sem framework; a peça 3D de borracha
é um shader próprio (`src/gl/`) que muda de forma a cada seção: anilha, halter, kettlebell, cronômetro, bola,
camiseta (loja), cadeado e de volta à anilha no rodapé.

```
npm install
npm run dev      # desenvolvimento
npm run build    # gera dist/
```

- Textos de cada seção: `src/sections/*.html`. WhatsApp e horários: `src/config.js`.
- Loja: `src/sections/loja.html` (preço sob consulta; cada peça abre o WhatsApp com a mensagem pronta).
- Guia técnico completo: `CLAUDE.md`.
- Publicação: GitHub Pages, automático a cada push na `main`.
