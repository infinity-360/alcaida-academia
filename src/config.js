// O que é da Alcaida, num lugar só.
export const CONFIG = {
  // WhatsApp que recebe as mensagens do site (o mesmo do rodapé do site atual): só números, com 55 e o DDD.
  whatsapp: '5543996359914',

  // Cada dia: hora, o quê, quem ou onde, duração. A musculação é livre, sem agendamento; os serviços são combinados.
  grade: (() => {
    const servicos = [
      ['Agende', 'Consultoria esportiva', 'Coach Thauan Aguiar', 'WhatsApp'],
      ['Agende', 'Personal trainer', 'Consultar horários', 'WhatsApp'],
      ['Agende', 'Nutricionista', 'Consultar horários', 'WhatsApp'],
      ['Agende', 'Funcional infantil', 'Consultar turmas', 'WhatsApp'],
    ];
    const util = [['6h–22h', 'Musculação', 'Salão inteiro · sem agendamento', '16 h'], ...servicos];
    return {
      seg: util, ter: util, qua: util, qui: util,
      sex: [['6h–21h', 'Musculação', 'Salão inteiro · sem agendamento', '15 h'], ...servicos],
      sab: [['9h–12h', 'Musculação', 'Salão inteiro · sem agendamento', '3 h']],
      dom: [['10h–12h', 'Musculação', 'Salão inteiro · domingos e feriados', '2 h']],
    };
  })(),
};
