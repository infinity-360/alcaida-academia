// O roteiro do tour: cada cena é um panorama equiretangular (img/<id>.jpg, e uma prévia leve img/<id>-p.jpg).
// Ângulos em graus. yaw: 0 é o centro da foto, positivo para a direita (-180 a 180). pitch: positivo para cima.
// inicio: para onde a câmera olha ao chegar (se o link não disser outro "olhar").
// Para ajustar a posição de um ponto, abra o tour com ?editar e clique no lugar: o yaw e o pitch aparecem na tela.
export const CENAS = {
  p2: {
    nome: 'Fachada', inicio: [-4, 2],
    links: [{ alvo: 'p0', yaw: -4, pitch: -6, rotulo: 'Entrar na Alcaida', olhar: [0, -2] }],
  },
  p0: {
    nome: 'Recepção e loja Fitstyle', inicio: [0, -2],
    links: [
      { alvo: 'p3', yaw: 0, pitch: -5, rotulo: 'Ir para o salão', olhar: [40, -4] },
      { alvo: 'p2', yaw: 90, pitch: -6, rotulo: 'Voltar para a rua', olhar: [176, 0] },
    ],
  },
  p3: {
    nome: 'Entrada do salão', inicio: [40, -4],
    links: [
      { alvo: 'p7', yaw: 54, pitch: -7, rotulo: 'Salão principal', olhar: [-30, -4] },
      { alvo: 'p0', yaw: -99, pitch: -4, rotulo: 'Recepção e loja', olhar: [-170, -2] },
    ],
  },
  p7: {
    nome: 'Salão principal', inicio: [-30, -4],
    links: [
      { alvo: 'p4', yaw: -9, pitch: -6, rotulo: 'Máquinas', olhar: [0, -4] },
      { alvo: 'p5', yaw: -63, pitch: -6, rotulo: 'Peso livre', olhar: [-20, -4] },
      { alvo: 'p3', yaw: 130, pitch: -6, rotulo: 'Entrada do salão', olhar: [-99, -4] },
    ],
  },
  p5: {
    nome: 'Peso livre', inicio: [-20, -4],
    links: [
      { alvo: 'p8', yaw: -90, pitch: -6, rotulo: 'Área de cabos', olhar: [0, -4] },
      { alvo: 'p7', yaw: 94, pitch: -6, rotulo: 'Salão principal', olhar: [-30, -4] },
    ],
  },
  p8: {
    nome: 'Área de cabos', inicio: [0, -4],
    links: [
      { alvo: 'p4', yaw: 90, pitch: -6, rotulo: 'Máquinas', olhar: [0, -4] },
      { alvo: 'p5', yaw: 0, pitch: -6, rotulo: 'Peso livre', olhar: [-20, -4] },
    ],
  },
  p4: {
    nome: 'Máquinas', inicio: [0, -4],
    links: [
      { alvo: 'p1', yaw: -4, pitch: -6, rotulo: 'Bebedouro e armários', olhar: [0, -4] },
      { alvo: 'p8', yaw: 90, pitch: -6, rotulo: 'Área de cabos', olhar: [0, -4] },
      { alvo: 'p7', yaw: -144, pitch: -6, rotulo: 'Salão principal', olhar: [-30, -4] },
    ],
  },
  p1: {
    nome: 'Bebedouro e armários', inicio: [0, -4],
    links: [{ alvo: 'p4', yaw: 0, pitch: -6, rotulo: 'Voltar às máquinas', olhar: [180, -4] }],
  },
};

// a ordem da barra de cenas
export const ORDEM = ['p2', 'p0', 'p3', 'p7', 'p5', 'p8', 'p4', 'p1'];
export const PRIMEIRA = 'p2';
