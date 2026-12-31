/* Nome criado para o episódio que nenhum guia nomeia: sai do assunto da descrição, sem copiar o texto dela; sem um assunto conhecido, um nome livre. Sempre o mesmo para o mesmo episódio, tudo no aparelho. */
// escritos à mão, pela numeração do TMDB
const PROPRIOS = {
  31581: { 12: { 1: "Os Pequenos Imitadores" }, 13: { 1: "Os Leitores de Pensamento" }, 14: { 1: "Ginástica no Quartel", 7: "Saudades do Zacarias" }, 15: { 1: "Cerco ao Galã" } }
};
// [assunto, nomes]: vale o assunto que aparece primeiro na descrição, já sem acentos
const ASSUNTOS = [
  [/casamento|casar|noiv[ao]|lua de mel|wedding|marry/, ["O Grande Sim", "Até que o Altar nos Separe", "Alianças Trocadas", "Quem Vai Jogar o Buquê?"]],
  [/fantasma|assombrad|assombrac|ghost|haunted/, ["Susto à Meia-Noite", "Visita do Além", "Lençóis que Andam", "Noite de Arrepio"]],
  [/vampir|dracula|lobisomem|monstro|zumbi|monster|vampire|zombie/, ["Criaturas da Noite", "Dentes Afiados", "O Terror Mora ao Lado", "Hora do Pesadelo"]],
  [/velho oeste|faroeste|cowboy|xerife|saloon|sheriff/, ["Poeira e Pólvora", "Duelo ao Pôr do Sol", "A Estrela do Xerife", "Cidade sem Lei"]],
  [/pirata|navio|marinh|marujo|barco|pirate|ship\b/, ["Mar à Vista", "Marujos de Primeira Viagem", "Homem ao Mar", "Rumo ao Desconhecido"]],
  [/quartel|exercito|soldado|sargento|recruta|pelotao|guerra|army|soldier|\bwar\b/, ["Sentido, Pelotão!", "Ordens São Ordens", "Tropa de Elite às Avessas", "Missão de Combate"]],
  [/detetive|investiga|pistas?\b|detective/, ["A Pista Perdida", "Caso Encerrado?", "Lupa na Mão", "O Mistério da Vez"]],
  [/assassin|assassinat|homicid|cadaver|murder|killer/, ["O Último Suspeito", "Sem Testemunhas", "Rastro de Sangue", "Quem Foi?"]],
  [/assalt|ladr(?:ao|oes)|roub|bandid|robbery|\bthief|\bsteal/, ["Mãos ao Alto", "O Golpe Perfeito", "Fuga com o Dinheiro", "Pega Ladrão"]],
  [/sequestr|refem|refens|kidnap|hostage/, ["Preço do Resgate", "Sem Saída", "Em Poder do Inimigo", "Corrida pelo Resgate"]],
  [/\bpres[ao]s?\b|prisao|cadeia|delegaci|delegado|prison|\bjail/, ["Atrás das Grades", "O Sol Nasce Quadrado", "Plano de Fuga", "Noite no Xadrez"]],
  [/tribunal|julgamento|advogad|\bjuiz|lawyer|\btrial\b/, ["Ordem no Tribunal", "O Veredito", "Palavra da Defesa", "Culpado ou Inocente?"]],
  [/hospital|medic[ao]|enfermeir|cirurgia|dentista|paciente|doctor|surgery/, ["Sala de Espera", "Remédio Amargo", "O Próximo, por Favor", "Diga Trinta e Três"]],
  [/doente|doenca|cancer|illness|disease/, ["Notícia Difícil", "Força para Lutar", "Um Dia de Cada Vez", "Corpo e Alma"]],
  [/hotel|hospedaria|hospede|pensao/, ["Quartos Trocados", "Não Perturbe", "Diária com Emoção", "A Chave da Recepção"]],
  [/restaurante|garcom|cozinh|jantar|restaurant|dinner/, ["Conta para Três", "Prato do Dia", "Tem Mosca na Sopa", "Mesa Reservada"]],
  [/escola|professor|aluno|colegio|faculdade|school|teacher/, ["Prova Surpresa", "Lição de Casa", "Turma do Fundão", "Nota Vermelha"]],
  [/futebol|campeonato|\bgols?\b|torneio|football|tournament/, ["Aos Quarenta e Cinco do Segundo Tempo", "Bola na Rede", "Dono da Taça", "Virada Histórica"]],
  [/circo|palhac|magic[ao]|circus|magician/, ["Respeitável Público", "Debaixo da Lona", "Nada nas Mangas", "O Número Principal"]],
  [/natal|papai noel|christmas/, ["Noite Feliz", "O Trenó Atrasado", "Presente Trocado", "Milagre de Dezembro"]],
  [/aniversario|birthday/, ["Parabéns pra Quem?", "Apague as Velinhas", "Bolo e Confusão", "Mais uma Primavera"]],
  [/festa|baile|discoteca|\bparty\b/, ["Convidados sem Convite", "A Noite é Nossa", "Até o Último Convidado", "Pista Cheia"]],
  [/crianca|bebe|orfa|\bbaby|child/, ["Gente Miúda", "Fralda e Mamadeira", "Coisa de Criança", "O Pequeno Visitante"]],
  [/viagem|viaja|aviao|aeroporto|trem\b|\btrip\b|flight/, ["Malas Prontas", "Próxima Parada", "Passagem só de Ida", "Longe de Casa"]],
  [/praia|\bilha\b|beach|island/, ["Areia nos Pés", "Maré Alta", "Sol e Sombra", "Náufragos por um Dia"]],
  [/planeta|\bnave\b|espacial|alienigena|extraterrestre|planet|alien|spaceship/, ["Contato Imediato", "Além das Estrelas", "Sinal do Espaço", "Gravidade Zero"]],
  [/tesouro|fortuna|heranca|milionari|treasure|inherit/, ["Mapa da Mina", "Ricos por um Dia", "Herança Inesperada", "Ouro de Tolo"]],
  [/super.?hero|superhero/, ["Capas ao Vento", "Heróis de Folga", "Alguém Chame o Herói", "Poderes em Pane"]],
  [/\brei\b|rainha|princesa|principe|castelo|reino|\bking\b|queen|princess|castle/, ["Coroa Emprestada", "Era uma Vez um Reino", "O Trono Vazio", "Segredos do Castelo"]],
  [/bruxa|feitico|maldicao|genio da lampada|witch|curse|spell/, ["Feitiço Virado", "Abracadabra", "Três Desejos", "Palavra Mágica"]],
  [/cachorro|\bgato\b|macaco|cavalo|veterinari|bichos?\b|\bdog\b/, ["Bicho Solto", "Amigo de Quatro Patas", "Que Bicho Deu?", "Vida Animal"]],
  [/traicao|trai[ur]?\b|amante|ciument|ciume|affair|jealous/, ["Batom no Colarinho", "Três É Demais", "Olho Vivo", "O Outro Lado da Cama"]],
  [/namorad|paquera|apaixon|encontro amoroso|girlfriend|boyfriend|falls? in love/, ["Coração Bobo", "Flecha do Cupido", "Primeiro Encontro", "Amor à Vista"]],
  [/gravid|pregnan/, ["A Cegonha Vem Aí", "Dois Risquinhos", "Nove Meses e Um Dia", "Mais Um na Família"]],
  [/morre|morte|funeral|enterro|\bdies\b|death/, ["O Último Adeus", "Depois da Despedida", "Silêncio na Sala", "O Que Fica"]],
  [/vinganca|vingar|revenge/, ["Acerto de Contas", "Olho por Olho", "Prato Frio", "Dívida Antiga"]],
  [/segredo|secret/, ["Entre Quatro Paredes", "Boca de Siri", "A Verdade Escondida", "Ninguém Pode Saber"]],
  [/empreg|patrao|escritorio|trabalh(?!ando)|\bjob\b|\bboss\b/, ["Primeiro Dia de Batente", "Hora Extra", "O Chefe Ficou Louco", "Vagas Abertas"]],
  [/luta|inimig|batalha|fight|battle|enemy/, ["Frente a Frente", "O Golpe Final", "Rivais", "Último Round"]],
  [/cantor|canta\b|musica|\bshow\b|\bsong\b|\bsings?\b/, ["Solta o Som", "Fora do Tom", "Microfone Aberto", "A Voz da Vez"]],
  [/vizinh|neighbo/, ["Do Outro Lado do Muro", "Uma Xícara de Açúcar", "Parede Fina", "Porta com Porta"]],
  [/familia|irma[os]?\b|\bpai\b|\bmae\b|family|brother|sister|father|mother/, ["Laços de Sangue", "Roupa Suja em Casa", "Retrato de Família", "Todos à Mesa"]]
];
// nome livre: um começo e um fim que combinam sempre, para não contar uma história que ninguém confirmou
const COMEDIA = [["Trapalhada", "Confusão", "Palhaçada", "Bagunça", "Gargalhada", "Maluquice", "Travessura", "Encrenca", "Enrascada", "Brincadeira", "Zoeira", "Farra", "Algazarra", "Pegadinha", "Molecagem", "Gaiatice", "Presepada", "Folia", "Piada", "Sapequice"],
  ["em Dose Dupla", "sem Fim", "para Todo Lado", "à Brasileira", "de Última Hora", "em Alto e Bom Som", "por Toda Parte", "sem Freio", "com Hora Marcada", "de Mestre", "sob Medida", "sem Ensaio", "em Família", "no Capricho", "de Primeira", "Nota Dez", "sem Juízo", "a Toda Prova"]];
const OUTROS = [["Um Novo Passo", "Outro Caminho", "Novos Rumos", "Outra Página", "Um Novo Dia", "Outra Jornada", "Novos Planos", "Outra Chance", "Outro Olhar", "Um Novo Desafio", "Outra Escolha", "Novas Pistas", "Outro Destino", "Um Novo Encontro", "Outra Virada", "Novos Laços", "Outro Lado", "Nova Fase", "Outra História", "Um Novo Começo"],
  ["sem Volta", "sem Fim", "à Vista", "em Jogo", "em Silêncio", "a Qualquer Preço", "ao Amanhecer", "ao Anoitecer", "sem Aviso", "de Última Hora", "pela Frente", "em Segredo", "contra o Tempo", "por Um Fio", "de Perto", "ao Acaso", "de Repente", "em Movimento"]];
const limpo = (x) => (x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** i de 0 a 359 dá 360 nomes diferentes, e números vizinhos não se parecem. */
function livre(i, comedia) { const [a, b] = comedia ? COMEDIA : OUTROS, n = (((i * 97) % 360) + 360) % 360; return `${a[n % 20]} ${b[Math.floor(n / 20)]}`; }
/** Um nome por episódio. noGuia: { id, t, n } do TMDB; usados: os nomes que a série já tem (o escolhido entra neles). */
export function batizar({ descricao, noGuia, temporada, episodio, comedia }, usados = new Set()) {
  const p = PROPRIOS[noGuia?.id]?.[noGuia.t]?.[noGuia.n], s = limpo(descricao), i = (temporada || 0) * 41 + episodio;
  const temas = s ? ASSUNTOS.map(([re, nomes]) => [s.search(re), nomes]).filter(([onde]) => onde >= 0).sort((a, b) => a[0] - b[0]).flatMap(([, nomes]) => nomes.map((_, k) => nomes[(k + i) % nomes.length])) : [];
  let nome = [p, ...temas].find((x) => x && !usados.has(x));
  for (let k = 0; !nome && k < 360; k++) { const x = livre(i + k, comedia); if (!usados.has(x)) nome = x; }
  nome ||= livre(i, comedia); usados.add(nome); return nome;
}
