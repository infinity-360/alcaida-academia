// Tour 360 embutido: troca a capa pelo iframe do visualizador no clique.
export function tour() {
  const capa = document.querySelector('.tour360__capa');
  capa?.addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = './tour/';
    f.title = 'Tour virtual 360 da Alcaida Academia';
    f.allow = 'fullscreen';
    f.allowFullscreen = true;
    capa.replaceWith(f);
    f.focus();
  });
}
