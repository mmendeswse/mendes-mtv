# MENDES MTV

**Acesse:** https://mmendeswse.github.io/mendes-mtv/

![Tela inicial do MENDES MTV](imagens/01-inicio.png)

Seus filmes e séries do HD, com cara de streaming. Você escolhe a pasta no navegador, o site monta a
coleção com capas, sinopses e episódios, e toca os vídeos direto do computador. É feito com HTML, CSS
e JavaScript puro, sem etapa de compilação.

## Como usar

1. Abra o site no **Chrome** ou no **Edge**, no computador onde está o HD. No iPad, veja a tabela abaixo.
2. Aperte **Escolher a pasta** e aponte para a pasta que contém os filmes e as séries.
3. Cole a sua chave do TMDB, como explicado abaixo.

| Onde | Como abrir ou instalar | Como apontar as mídias |
| --- | --- | --- |
| Computador | [Abra o site](https://mmendeswse.github.io/mendes-mtv/) no Chrome ou Edge; para instalar, use o ícone no fim da barra de endereço | Uma vez só; o navegador lembra a pasta |
| iPad | No Safari: Compartilhar, *Adicionar à Tela de Início* | A cada vez que abrir; a coleção e o progresso ficam guardados |

Instalado, ele tem ícone próprio e abre sem internet. O iPad não enxerga o `D:` do computador: os vídeos
precisam aparecer no aplicativo Arquivos (HD ligado ao iPad, pasta de rede ou vídeos copiados), de preferência
em MP4, porque o Safari não toca MKV nem AVI.

### Programa para Windows

É o mesmo site numa janela própria, que lê o HD direto e toca também o que o navegador não toca (AVI, DVD, ISO, H.265,
som AC-3 e DTS). Não precisa do VLC.

1. Baixe o [instalador](https://github.com/mmendeswse/mendes-mtv/releases/latest/download/MENDES-MTV-Instalador.exe) e dê
   dois cliques. Ele instala, cria o atalho e abre. Se o Windows avisar que não conhece o programa, escolha **Mais
   informações** e **Executar assim mesmo**.
2. Escolha a pasta e cole a chave do TMDB uma vez. Para trazer perfis, lista e progresso do site, baixe o backup lá e
   restaure no programa, na engrenagem.

### Tablet Android, sem internet

O aplicativo tem a mesma cara e as mesmas funções, lê os vídeos de um cartão de memória e toca todos os formatos com o motor do
[VLC](https://www.videolan.org/vlc/libvlc.html) (libVLC, licença LGPL 2.1), que vai dentro dele. Precisa de Android 8 ou mais novo.

1. **Prepare o cartão no Windows.** No programa, Ajustes, "HD e computador", **Levar para o tablet**. Escolha o cartão e marque os
   filmes e as temporadas. As capas, as informações, os perfis e onde parou vão sempre, num arquivo só (`MENDES MTV.tablet`); a chave do
   TMDB não vai. Para vídeos de mais de 4 GB, o cartão precisa estar formatado em exFAT.
2. **Instale no tablet.** Baixe o [aplicativo](https://github.com/mmendeswse/mendes-mtv/releases/latest/download/MENDES-MTV-Tablet.apk) e
   abra. O Android pede para permitir a instalação por esta fonte; permita. Sem internet no tablet, baixe no computador e leve no cartão.
3. **Aponte a pasta.** Coloque o cartão, abra o MENDES MTV, **Escolher a pasta**, entre em “Filmes e Séries”, **Usar esta pasta**,
   **Permitir**. Só na primeira vez, e só para leitura.

Para acrescentar títulos, repita o passo 1: o aplicativo traz as capas novas sozinho. O que você assistiu no tablet fica no tablet.
As legendas de dentro do vídeo não mudam de tamanho, e no DVD os áudios podem aparecer sem o nome do idioma.

### Português ou inglês

Na engrenagem, **Idioma deste perfil** troca os nomes dos filmes, das séries e dos episódios e todas as sinopses; cada perfil tem a sua
escolha. Em **Escolher separado** dá para misturar, como nomes em inglês e sinopses em português. O que só existe em inglês é traduzido no
próprio aparelho, sem enviar nada para fora, com o tradutor do Firefox (licença MPL-2.0, em `assets/tradutor`).

### Descrições dos episódios

O episódio é reconhecido primeiro pelo **nome** que está no arquivo, e depois pelo número: em algumas séries o TMDB junta episódios duplos e
a contagem muda. Arquivos com numeração corrida, como "Dragon Ball Z 120", também são achados. Se os arquivos de uma temporada trazem só o ano no nome ("S01E11 - 1988"), vale a temporada do guia que passou naquele ano. Quando o episódio não tem nome em lugar nenhum, ou o arquivo só traz o ano, o nome
ganha um nome criado pelo assunto da descrição, sem copiar o texto e sem repetir; sem descrição, um nome livre (`js/batismo.js`). Em inglês, o nome sai do começo da descrição (`js/titulo.js`). Sem descrição em nenhum guia, entra uma geral, com a sinopse da série e a data ou o ano do episódio (`js/exibido.js`). Se faltar a descrição, o site procura de novo no TMDB e depois no [TVmaze](https://www.tvmaze.com) (dados CC BY-SA).

### Onde colocar a chave do TMDB

A chave é um código grátis que traz as capas, as sinopses e os episódios.

1. Entre no [TMDB](https://www.themoviedb.org/login) ou [crie uma conta](https://www.themoviedb.org/signup).
2. Abra a [página da API](https://www.themoviedb.org/settings/api) e copie a “Chave da API” (API Key). Se ainda não
   tiver, peça uma para uso pessoal.
3. No MENDES MTV, abra a **engrenagem**, no alto à direita, cole em **Chave do TMDB** e aperte **Salvar**.

![Onde colar a chave do TMDB](imagens/02-chave.png)

O “Token de leitura da API” também funciona. Não coloque a chave em nenhum arquivo deste repositório: ele é público.

### Perfis

Toque no círculo no alto à direita para criar um perfil para cada pessoa, com nome e foto, personagem ou emoji. Cada
perfil tem a sua lista, o “Continuar assistindo”, os vistos e os idiomas. A pasta, a chave e as fichas são de todos.
Com mais de um perfil, o site pergunta “Quem vai assistir?” ao abrir. Os perfis ficam neste aparelho e vão no backup;
eles separam as listas, mas não têm senha.

### Anime

Animes e desenhos, filmes ou séries, ficam na seção **Anime** e saem de Filmes e Séries. Vale o gênero Animação do TMDB; em
**Corrigir título** dá para pôr ou tirar qualquer título.

### Cartão com prévia

Com o mouse parado sobre um quadro, ele cresce e mostra a imagem, o logo, o estúdio, o episódio, o tempo que falta e uma
prévia do próprio vídeo, sem som até você ligar. A prévia não muda o ponto em que você parou.

### Sequências

Filme que faz parte de uma sequência ganha um selo na capa, como **Parte 2 de 3**. Na página dele, **Ordem para assistir** mostra a
coleção toda na ordem de lançamento, com o que já foi visto e o que não está no HD. Nas listas, os filmes da sequência ficam juntos e na
ordem: o primeiro, o segundo, o terceiro. Só ao escolher a ordem por ano vale o ano de cada um.

### Sem internet

O TMDB só é procurado quando um título ainda não tem informação. Depois das fichas, o site baixa todas as capas,
fotos e logotipos e guarda no aparelho; o andamento aparece no alto da tela. Quando a engrenagem mostrar **Tudo
guardado**, em *Usar sem internet*, ele abre e funciona igual sem conexão, inclusive o ponto em que cada perfil parou.
Quando o TMDB não tem a imagem de um episódio ou de um filme, o site abre o vídeo do HD, tira uma foto de um trecho e
guarda. Nos formatos que o navegador não toca, usa o fundo ou a capa do título.
Limpar os dados do navegador apaga essas cópias, e o site as baixa de novo quando houver internet.

### Outras visitas no computador

Na próxima visita, o Chrome pergunta de novo se o site pode ler a pasta. Escolha **Permitir em todas as
visitas** para ele não perguntar mais.

**Trocou de HD ou de computador?** Engrenagem, **Trocar a pasta**. O progresso, a lista e as fichas seguem o
nome dos títulos, não o endereço no disco. Para outro computador, baixe o backup num e restaure no outro.

## Nomes que ele entende

| Tipo | Exemplos |
| --- | --- |
| Filmes | `The.Matrix.1999.1080p.mkv`, `Cidade de Deus (2002)/filme.mp4` |
| Séries | `Dark/Temporada 1/S01E02.mkv`, `Friends 1x05.avi`, `Série/Season 2/03 - Nome.mkv` |
| Legendas | `Filme.pt-BR.srt` ao lado do vídeo ou na pasta `Subs` (.srt, .vtt, .ass) |

Se o nome não existir entre os filmes, o site procura entre as séries, e vice-versa. Quando a ficha vier errada, abra o
título e use **Corrigir título**, que também troca só o nome mostrado, a capa e o logo (um do TMDB ou uma imagem sua). Um `{tmdb-603}` no nome também resolve.

## Formatos

Quem toca o vídeo é o Chrome. MP4 e a maioria dos MKV com H.264 e som AAC funcionam. AVI não abre, som AC-3
e DTS fica mudo, e H.265 depende da placa de vídeo. Nesses casos o site avisa e baixa uma lista que o
[VLC](https://www.videolan.org/vlc/) abre do ponto em que você parou; em séries, com os episódios seguintes.
Ao pausar, o player mostra o que está passando: logo, ano, duração, nota, classificação e sinopse. Some quando o vídeo volta a tocar; no tablet, um toque na tela também tira.

No site, legendas e áudios embutidos no MKV só podem ser trocados no VLC. No programa, dá para trocar no próprio player.

### Todos os vídeos dentro do programa

O programa toca na própria janela o que o Chrome não conhece: AVI, WMV, TS, DVD (pasta ou ISO), H.265, som AC-3 e DTS. Ele leva o
[FFmpeg](https://ffmpeg.org) junto e converte na hora, sem gravar nada no HD. Quando o arquivo tem mais de um áudio, o botão
**Áudio** deixa escolher; a escolha vale para a série toda e para cada perfil. As legendas de dentro do arquivo também aparecem.
No DVD, toca o vídeo principal, sem os menus nem as legendas do disco. O VLC só abre pelo botão.

### Legendas em português

O programa para Windows e o site procuram a legenda no [OpenSubtitles](https://www.opensubtitles.com), ouve o vídeo para saber onde há falas, acerta os
tempos e grava ao lado do vídeo (`Filme.pt-BR.srt`). Ele corrige legenda adiantada ou atrasada, feita para outra velocidade e com intervalos
diferentes. Se a legenda não combina com as falas, não é gravada.

1. Crie uma conta grátis no [OpenSubtitles.com](https://www.opensubtitles.com) (Sign Up, no alto à direita) e confirme o e-mail.
2. Crie uma chave na [página das chaves](https://www.opensubtitles.com/en/consumers).
3. Em Ajustes, "Legendas em português", cole a chave, o usuário e a senha e aperte **Salvar e testar**.

Ao abrir um vídeo em outro idioma sem legenda em português, a busca começa sozinha (dá para desligar). Na página do filme ou da temporada,
**Baixar legendas** busca as que faltam. No player, o botão de legendas tem **Buscar em português**, que também traz outra opção quando a atual não agrada.
A conta grátis tem um limite de legendas por dia. No aplicativo do tablet não há busca, mas as legendas gravadas vão junto com os vídeos.

No site, no Chrome ou no Edge do computador, o navegador pergunta uma vez se o site pode editar a pasta: é para gravar a legenda. Enquanto não houver essa permissão, a busca só
começa quando você pede. No Firefox, no Safari e no iPad não dá para gravar na pasta: a legenda aparece no player e o arquivo pode ser baixado. O site ouve o vídeo
com um FFmpeg que roda no próprio navegador (uns 12 MB, baixados na primeira busca).

### O programa no HD, e os vídeos no computador

No programa, em Ajustes, "HD e computador":

- **Colocar o programa no HD** cria a pasta `MENDES MTV` ao lado da pasta dos vídeos. Dali ele abre em qualquer Windows,
  sem instalar, e guarda tudo na própria pasta (`dados`), inclusive a chave do TMDB. Se o HD mudar de letra, ele acha os vídeos sozinho.
- **Copiar tudo para este computador** copia vídeos, legendas e capas para a pasta que você escolher, com perfis e onde parou,
  e passa a ler de lá. Nada é apagado do HD. Se parar no meio, continua com o que falta.


## Privacidade

- Os vídeos nunca saem do aparelho. O site lê a pasta com permissão de leitura e só pede para gravar quando você busca legendas. Nenhum arquivo seu é alterado: só são acrescentadas as legendas baixadas.
- Para achar capas e sinopses, o **nome e o ano** de cada título vão para a busca do TMDB. Sem chave, nada é enviado.
- Quando falta a descrição de um episódio, só o código público da série vai para o TVmaze.
- Para achar uma legenda, vão para o OpenSubtitles o código do título (ou o nome), o número do episódio e uma impressão digital do arquivo,
  que não permite ver o vídeo. A chave e a senha do OpenSubtitles ficam cifradas no computador ou no navegador e não vão no backup nem na cópia do HD.
- A chave, o progresso e a lista ficam no navegador. A chave não entra no backup nem neste repositório.
- Os personagens do avatar vêm do AniList. O que você digitar na busca de personagens vai para lá.
- A regra de segurança no `index.html` impede a página de falar com qualquer outro endereço além do TMDB, do TVmaze, do AniList e do OpenSubtitles.

## Publicar

Settings, Pages, "Deploy from a branch", `main`, `/(root)`.

## Por dentro

| Arquivo | O que faz |
| --- | --- |
| `js/nomes.js` | Entende nomes de arquivos e pastas (testado em `testes/`) |
| `js/pasta.js` | O único que fala com o disco |
| `js/tmdb.js` | Busca e fichas, sempre em inglês e português |
| `js/casar.js`, `js/tvmaze.js` | Acham o episódio certo no guia e as descrições que faltam |
| `js/biblioteca.js` | Junta arquivos, fichas e progresso |
| `js/telas.js`, `js/player.js`, `js/legendas.js` | Telas, player e legendas |
| `js/baixar.js`, `js/sincronia.js` | Buscar legendas e acertar os tempos pelas falas |
| `js/opensubtitles.js` | A conversa com o OpenSubtitles, igual no site e no programa (com `computador/legendas.cjs`) |
| `js/servico.js`, `js/ouvir.js` | No site: conta, gravação na pasta e o FFmpeg do navegador (`assets/ouvir/`) |
| `js/perfis.js` | Perfis e editor de avatar (`dados/personagens.json` é a galeria, a mesma do app de finanças) |
| `js/banco.js` | O que fica guardado no navegador, e o backup |
| `js/imagens.js`, `js/guarda.js` | Baixam e guardam as imagens e as cópias do site |
| `js/conversa.js` | No programa: recebe o vídeo convertido (com `computador/converter.cjs` e `computador/dvd.cjs`) |
| `js/mudar.js` | No programa: levar para o HD e copiar para o computador (com `computador/mudanca.cjs`) |
| `js/tablet.js`, `js/pacote.js` | Preparar o cartão no Windows e trazer as capas no tablet |
| `tablet/` | O aplicativo Android: `ponte.js` liga a página ao Java, e o vídeo do VLC fica atrás da página |
| `js/quadros.js` | Tira a foto dos vídeos que não têm imagem no TMDB |
| `sw.js` | Entrega as cópias guardadas e abre o site sem internet |

Testes: `node --test testes/*.test.mjs`. Ao criar um arquivo novo, inclua na lista do `sw.js`.

**Programa:** `computador/` é a janela (Electron) em volta destes mesmos arquivos; `npm install` e `npm run abrir` nessa
pasta abrem uma cópia de teste. Para lançar uma versão, aumente o número em `computador/package.json`: ao entrar na `main`,
o GitHub monta o instalador e o aplicativo do tablet e publica os dois em Releases. O aplicativo é assinado com uma chave criada na
primeira vez e guardada num rascunho de Release, visível só para quem administra o repositório. Não apague esse rascunho: sem a mesma
chave, a versão nova não instala por cima da antiga. `tablet/testar.mjs` usa o aplicativo num tablet simulado.

Fichas e imagens do [TMDB](https://www.themoviedb.org). Este produto usa a API do TMDB, mas não é endossado
nem certificado pelo TMDB. Letra Gabarito, licença OFL.
