# Etiquetas do Plano de Corte

Abra a página, solte o projeto do Promob (.rar inteiro) ou, do Upmobb, a planilha (CSV da Lista de peças) e, se tiver, o arquivo da máquina (.rar/.zip do plano de corte ou os .nc).

O arquivo da máquina sozinho só dá o mapa das chapas: a página avisa o que falta. Móvel que sai sem o passo a passo tem o aviso na tela e na folha. O PDF salvo leva no nome o que foi impresso (`Etiquetas`, `Mapa das chapas` ou `Montagem`), o cliente e o móvel.
Os arquivos são lidos no navegador. Com o QR Code ligado, as medidas, os furos e os nomes do projeto e do módulo são salvos online, criptografados e sem o campo Cliente.

Endereço: https://etiquetas-corte.up.railway.app/ (o antigo, no GitHub Pages, redireciona para lá e leva os projetos guardados no navegador).

## A ordem do trabalho

Um projeto aberto por vez. O cliente e o nome do arquivo ficam sempre no alto, com o botão "Trocar projeto".

1. **Projetos:** a lista dos salvos e o botão de anexar.
2. **Móvel montado:** abrir ou anexar cai aqui, para conferir se é isso mesmo.
3. **Mapa das chapas:** precisa do arquivo da máquina. Sem ele, a etapa diz o que falta.
4. **Etiquetas**
5. **Manual**

A barra segue onde a pessoa está (`etapasNaBarra`): nas listas, só Projetos e Orçamento, mesmo com um projeto aberto por trás; dentro de um projeto, as etapas dele, sem Orçamento; dentro de um orçamento, sem Projetos. Para trocar, volta para a lista. "Continuar", na lista, volta para a etapa em que ele parou.

Os números mostram a sequência, mas qualquer etapa abre a qualquer hora. Só com o arquivo da máquina, o projeto abre no mapa; se nada monta, abre nas etiquetas.

## Numeração das peças

No Promob, cada móvel tem uma letra e cada peça um número dentro dela: A1, A2, B1. No Upmobb, na frente vai o número do módulo que já vem no arquivo (`Id Master`, o "ID MOD." da etiqueta deles): 4-12 é o módulo 4, peça 12 (`siglasDe`, `numDe`, `porModulo`). É o mesmo número na etiqueta, no mapa das chapas, no móvel montado e no manual.

- No Promob vale a letra do projeto. Peça sem letra sai como SL1, SL2. Planilha de outro programa, sem o número do módulo, ganha A, B, C na ordem.
- De 23 a 28/12/2026 o Upmobb também saiu com letra. O QR impresso assim abre com a letra (projeto com `letras: 1`; o de agora leva `letras: 2`), "Achar peça" acha pela letra e a ficha mostra "Na etiqueta com letra" (`letraAntes`).
- O número sai do tipo, do nome, da medida e do ID da peça, e não da ordem do arquivo: por isso é o mesmo por qualquer arquivo do projeto.
- O número da máquina, o da lista e o ID ficam na ficha, e "Achar peça" continua achando por eles.
- QR impresso antes da letra abre com o número que está no papel. As ferragens do manual usam letra minúscula (a, b, c), para não confundir com o móvel.

## Senha da página

Uma senha só, para todos. Sem ela, o servidor não entrega nem grava orçamento, projeto online ou leitura; o QR da etiqueta e a folha do montador abrem sem senha.

- **Primeiro acesso:** a senha inicial só serve para criar a definitiva. O servidor guarda só o resumo dela, em `/dados/acesso.json`.
- **Cada aparelho** fica conectado por 90 dias. "Trocar a senha" e "Sair" ficam no fim da tela de entrada; trocar a senha desconecta os outros aparelhos.
- **Esqueceu:** pôr outro resumo em `SENHA_HASH`. O que estava guardado deixa de valer e a página pede para criar uma nova. Variável mal escrita fecha a página, nunca abre.
- **Tentativas:** 15 por aparelho e 300 no total a cada 10 minutos.

## Como está montado

- `app/`: a página. `servidor.js`: serve a página e guarda os móveis e os orçamentos (Node; a única dependência é o `@anthropic-ai/sdk`, usado só na leitura de PDF e foto).
- `index.html` da raiz: só o redirecionamento do GitHub Pages.
- Railway: projeto `etiquetas-corte`, disco em `/dados`, variáveis `PASTA_DADOS=/dados` e `COFRE` (resumo da senha do cofre dos orçamentos; sem ela o cofre fica desligado), `COFRE_ABERTO` (o segredo do cofre, entregue a quem entrou com a senha), `SENHA_HASH` (senha do primeiro acesso, só o resumo), `ANTHROPIC_API_KEY` (leitura de projeto; sem ela a leitura fica desligada), `LEITURAS_DIA` (20) e `DOLAR_DIA` (5), os limites da leitura por dia, `GUARDA_PROJETO` (`0` desliga o projeto guardado) e `MAX_PROJETOS` (120 MB, o espaço dele). Publicar: `railway up` nesta pasta. O push no GitHub não publica no Railway.

Com o arquivo da máquina, a etiqueta ganha o número da peça na máquina e o aviso de furo no verso, e a aba "Mapa das chapas" imprime o desenho de cada chapa.
O número da máquina vem do "item" da planilha por uma de duas regras: item mais um valor fixo, ou o número do lote colado na frente da posição (10 a 19 e depois 110, 111…). A página descobre a regra pelas medidas e pelo ID dos programas do verso, e só aceita se todas as peças baterem. Se alguma medida não bater, ela avisa e não imprime o número.

A aba "Móvel montado" deduz a montagem de caixas simples (base, laterais, réguas ou tampo, prateleiras, divisória, fundo e portas) pelas medidas e, com o arquivo da máquina, pelos furos. Ela separa o que foi conferido do que é suposição e lista as peças que ficaram de fora. Gavetas entram quando as frentes e as caixas fecham com os vãos, inclusive atrás da porta (com as réguas em pé que servem de calço). Portas podem ter mais de um andar. Divisória baixa vai entre a base e a prateleira de cima dela; se prateleiras inteiras cruzarem a divisória, a página avisa para confirmar o encaixe. Dá para ver só a caixa, o móvel completo ou uma gaveta.

Tamponamento: peças com "engrosso", "duplagem" ou "tamponamento" no nome ou na observação saem da conta da caixa, que é montada primeiro. Depois elas entram em volta (chapa em cima ou embaixo, peças em pé dos lados, tiras do lado oposto) só se todas fecharem com a largura e a altura; se não, ficam de fora. Chapas iguais só de duplagem viram uma peça dupla. Quando o rasgo do verso já está no corte da chapa, a etiqueta não pede "FURAR VERSO".

Quando o projeto tem dois ou mais módulos da mesma altura e profundidade, a primeira opção da lista é o "Móvel inteiro": os módulos lado a lado, com o controle "Separar os módulos" e uma folha própria. As réguas avulsas entram como moldura em volta só se todas fecharem a conta; se não, ficam de fora. O QR e a conferência continuam por módulo.

O projeto do Upmobb em `.json` entra no lugar da planilha: traz as mesmas peças e também furos, rasgos, espessura real e a lista de ferragens (`lerProjeto`). Não traz o número da máquina nem o lugar da peça na chapa; para isso, anexe também o arquivo da máquina, exportado da mesma versão do projeto. Peças já coladas (31 mm, `upmpiececomposed`) aparecem no projeto junto com as chapas delas: não viram etiqueta.

Os rasgos e recortes do arquivo da máquina aparecem em azul no mapa das chapas e na ficha da peça. Quando os recortes das prateleiras e da divisória batem, o 3D mostra o encaixe; se forem mais estreitos que a chapa, a página avisa.

O modelo da corrediça oculta sai da tabela `OCULTAS` (`app/index.html`): só aparece quando a largura e o comprimento da gaveta batem com a ficha do fabricante. As dobradiças sugeridas são as da HD. A altura dos trilhos só sai na folha quando o projeto `.json` traz as marcas; sem ele, a folha diz o que falta, porque os furos da contra frente servem para dois passos diferentes.

No 3D, o botão "Ferragens" mostra as corrediças (`poeTrilhos`) abrindo com a gaveta e as dobradiças (`poeDobras`) com a porta. São só desenho: não entram na folha, na lista, na conferência nem no QR. Sem a altura provada, a corrediça sai como ilustrativa, sem furo e sem número. Com ela, aparecem também o vão entre as gavetas e o lugar dos furos. Os furos da peça escolhida (`furosDaPeca`) só aparecem quando o arquivo prova de que lado eles ficam. As medidas de um furo ao outro são as mesmas contas da folha (`medidasMarcas`, `inteiros`). No Promob, a página confere se a marca da gaveta e a do móvel estão na mesma altura e avisa quando não estão.

Fita de LED: rasgo de 14 × 7 mm de ponta a ponta (`ledsDe`). Com a usinagem de rebaixo no `.json` é certo; só pela medida, sai como provável. Os metros são a soma dos rasgos.

A mesma aba e a folha de montagem trazem as ferragens prováveis, as ferramentas e o que confirmar antes de separar, tirados dos furos e das medidas.

## Projeto do Promob

Solte o `.rar` inteiro que o Promob gera (pacote do Smart Cabinets). A página abre o RAR 5 sozinha (`abrirRar`) e lê `INTEGRACAO/INTEGRACAO.dat`, um banco SQLite (`lerBanco`), e o `.promob`, um ZIP (`lerPromob`). Nada sai do navegador.

- **Peças:** medida, material, fita e a cor dela (só sai na etiqueta quando não é a da chapa). O ID e o módulo são os do Promob.
- **Furos:** face da frente, verso e topo. X e Y contam do canto da peça; no rasgo, a medida da largura é a linha do meio da serra. Furo de 1 mm é só marca.
- **Montagem:** cada peça tem o lugar gravado no projeto (`montado`, `ambiente`), então nada é deduzido. O campo `pos` da peça é a caixa dela na casa; `giro`, para que lado o módulo olha; `dob`, para que lado a porta olha e onde está a dobradiça (pelos furos de caneco).
- **Letras (`gruposPromob`):** os módulos são juntados pela letra do móvel. Primeiro vale a letra que o Promob põe no nome do módulo ou da peça (`A_PNL`); sem letra, a peça vai para o móvel em que mais encosta (até 10 mm) e isso aparece como suposição. Os rodapés formam um grupo próprio, com o móvel que fica em cima de cada um. Projeto sem letras continua com a lista.
- **Etapas:** rodapés, balcões, aéreos e acabamentos. É uma sugestão, a página diz isso.
- **Ferragens:** no projeto inteiro, a lista do almoxarifado (`Price.Smart`); em cada móvel, a ferragem pendurada nas peças dele na cena (`.ambient3d`, lida por `ferrDaCena`), com o mesmo código. Parafuso de caixa, cavilha e cantoneira contam pelo desenho deles, e só valem se a soma der igual ao almoxarifado. O parafuso de 16 mm vem das marcas da chapa, porque o projeto só dá o total. O tapa-furo fica só no total. Projeto salvo antes disso pede para anexar o `.rar` de novo.
- **QR:** leva o lugar das peças, e o furo de topo vai com 5 números. Os QR antigos continuam abrindo.
- **O que não traz:** mapa das chapas. Ele vem no `NESTING_ETIQUETAS.json` (abaixo).
- **Não sei ler:** RAR antigo (versão 4), com senha, em volumes ou "sólido". A página avisa.

## Corte Cloud (`..._CORTECLOUD.json`)

Traz peças, fita, furos e rasgos, mas não o lugar das peças nem o ID. O móvel é montado pelos furos (`montaFuros`): a peça só entra quando os furos dela caem em cima dos furos da vizinha. O que não casa fica de fora e é avisado. Móvel de canto é recusado. Sai sem QR e sem passo a passo.

## Mapa das chapas do Promob (`NESTING_ETIQUETAS.json`)

Traz cada peça com a chapa, o lugar em que sai, o contorno e os furos da frente (`lerNesting`). Abre sozinho, com etiquetas, mapa e móvel montado; junto com o `.rar` ou o `..._CORTECLOUD.json` do mesmo projeto, em qualquer ordem, entra como o mapa dele (`casarNest`).

- **Não traz:** a medida da chapa, as sobras, a fundura dos furos, os furos do verso e os de topo. A folha diz isso.
- **Fundura (`fundurasNest`):** é deduzida pelo desenho dos furos. No teste, em quatro projetos que trazem a fundura, só 3 marcas de uma travessa saem diferentes.
- **Móvel montado:** o recuo das prateleiras e travessas é suposição. Móvel preso com tambor de 20 mm e móvel de canto são recusados.

## Listagem do Promob (CSV)

O `..._LISTAGEM.csv` do Promob é reconhecido pelo cabeçalho (`lerListagem`), sem perguntar as colunas.

- **Etiquetas:** medida, material, fita por lado (`FITA_1C`, `2C`, `1P`, `2P`), letra do móvel, o que ele é ("Aéreo, 3 portas", `oQueE`) e nome da peça em português. Peça sem letra sai como "Sem letra".
- **Móvel montado (`montaListagem`):** só com nomes e medidas. O teste monta assim os móveis do `Promob_cozinha.rar` e compara com o lugar gravado: até 1,6 mm na largura e na altura e 6 mm na profundidade. É suposição, e aparece como tal: altura das prateleiras, ordem das gavetas e lado da divisória (vem do nome da porta sozinha). Móvel de canto é recusado.
- **O que não sai:** QR, passo a passo e mapa das chapas. A listagem não traz ID nem furos; para isso, solte o `.rar` inteiro.
- **Fita em dúvida:** se o `ROTEIRO` ou as colunas `LAM` não batem com as colunas de fita, a página avisa os números das peças. A etiqueta segue as colunas de fita.

## Planilhas de outros programas

- Além da Lista de peças do Upmobb, aceita CSV de outros programas (CutPilot, CutList Optimizer, OpenCutList, Excel). Acha sozinha o separador, o cabeçalho, as colunas de comprimento, largura, quantidade, material, espessura, nome e fita por lado, e a unidade (mm, cm ou m).
- Quando não tem certeza, abre "Confira as colunas" já com o palpite. A resposta fica guardada no navegador para a próxima planilha com o mesmo cabeçalho.
- Um aviso mostra o que foi lido: linhas, peças, colunas usadas e linhas que ficaram de fora.
- Sem o nome das peças, as etiquetas saem, mas o móvel não é montado.

Folha padrão: A4, 10 adesivos de 99 x 56 mm (2 colunas x 5 linhas), margens de 6 mm nas laterais e 8 mm em cima e embaixo.
Na impressão: escala 100% (tamanho real), margens "Nenhuma", sem cabeçalhos e rodapés.

## No celular, como aplicativo
- Dá para instalar: no iPhone, Compartilhar > Adicionar à Tela de Início; no Android, menu > Instalar. Abre em tela cheia, com ícone (`app/app.webmanifest`, `app/logos/icone-*.png`).
- A barra fica embaixo e fixa (até 900 px de largura e com 501 px de altura ou mais). Celular deitado e computador seguem como antes. Respeita a regra da barra: `etapasNaBarra` e `pintaNavO`.
- O Voltar do aparelho anda uma tela por vez, também pelo QR (`voltaQR`). Cada tela volta ao ponto em que estava (`guardaT`, `voltaT`).
- Mapa e Etiquetas abrem no desenho; o quadro do projeto abre pelo nome, no alto. Aviso grave continua à vista.
- Elemento fixo na tela não pode ficar dentro de um pai com `transform`: por isso as animações saem da classe ao terminar (`entraT`).

## Uso do dia a dia

- Clicar em etiquetas imprime só as marcadas. Sai sempre só o projeto aberto.
- "Adesivos já usados na 1ª folha" aproveita folha começada.
- Anexar a mesma lista exportada de novo troca a anterior e mantém o arquivo da máquina ligado.
- O arquivo da máquina só é ligado se as medidas e os IDs dos furos do verso conferirem.
- "FURAR VERSO" sai pela coluna UsiB da planilha ou pelo programa do verso.

## Manual na tela

A aba "Manual" mostra as próprias folhas de montagem da impressão (`montarManual`), uma embaixo da outra. Não existe uma segunda versão: o que muda na folha muda nos dois lugares. No projeto inteiro, a caixa junta as folhas de cada móvel ou módulo.

As folhas de montagem seguem a identidade de mobcortes.com.br: logo MOB CORTES em todas (a logo escolhida em Configurações vale só para as etiquetas e o mapa das chapas), traço cobre nos títulos e as letras do site, Inter e IBM Plex Mono, embutidas e reduzidas (licença SIL Open Font 1.1). O estilo fica num bloco só, no fim do CSS, sempre com `#montagem .folha` na frente.

## Projetos salvos

- Todo projeto anexado fica salvo sozinho no banco do navegador (IndexedDB `mobcortesProjetos`: `lista` tem a ficha, `dados` o conteúdo). Nada disso vai para o servidor.
- A lista de peças (ou `.json`) e o arquivo da máquina ligado a ela são um projeto só. Anexar de novo o mesmo abre o que estava salvo; se a lista mudou, a página pergunta antes de trocar.
- "Fechar projeto" tira da tela e o projeto continua salvo. Só "Excluir" apaga, com pergunta. O x ao lado de "Máquina" tira só o arquivo da máquina.
- Abrir um projeto fecha o que estava aberto, que continua salvo (`ficaUm`). Anexar arquivo de outro trabalho faz o mesmo; do mesmo trabalho, junta no que está aberto.
- Vários projetos anexados de uma vez: todos ficam salvos e a página deixa escolher na lista.
- Arquivo da máquina que não confere com o projeto aberto não é ligado a ele: a página avisa e guarda à parte.
- Projeto que saiu da tela antes de caber na lista fica em `aGuardar`, dentro de `projetosV1`, até conseguir salvar.
- Lista e arquivo da máquina se juntam em qualquer ordem, mesmo com um deles guardado em Projetos, desde que as medidas batam e só exista uma opção.
- `projetosV1`, no localStorage, guarda o que está aberto na tela. Quando não cabe, guarda só quais são, e o conteúdo vem da lista.
- Sem espaço ou com o banco bloqueado, a página avisa e nunca apaga um projeto por conta própria.
- Móvel aberto pelo QR Code não entra na lista. Com um projeto aberto, ele aparece sozinho na tela, e a lista ganha um botão para voltar a ele (`doQR`).

## Projetos salvos online

No cartão do projeto, "Salvar online" deixa o projeto na página para todos os aparelhos: quem abre já encontra o móvel montado, o mapa, as etiquetas e o manual, sem anexar nada. O nome que aparece é digitado na hora; o campo Cliente não sobe. Vão criptografados com o mesmo segredo do cofre, em `/dados/j-<código>` (gaveta `j`; os orçamentos ficam na `o`). Mudança feita num aparelho só sobe com "Enviar mudanças", e um projeto aberto nunca é trocado por baixo. Quem chega pelo QR não baixa nada disso.

## Orçamento

Aba à parte, que funciona sem projeto aberto. Cada orçamento é um documento em folhas A4: capa com foto, resumo do custo, preço de venda, custo de cada módulo e lista de itens. Os campos amarelos são editados na própria folha e viram texto na impressão. "Para o cliente" troca para uma folha sem nenhum custo.

- **Onde fica:** no navegador (banco `mobcortesOrcamentos`). Sem o link particular, nada vai para o servidor. "Salvar cópia" baixa o arquivo; "Abrir arquivo" (ou soltar na página) traz de volta e pergunta antes de trocar um já salvo.
- **Cofre (link particular `#o=`):** aberto uma vez em cada aparelho do dono, faz os mesmos orçamentos aparecerem em todos. Vão criptografados (AES-GCM de 256 bits) para `/dados/o-<código>`; a chave de leitura e o segredo do link nunca saem do navegador. O servidor só atende quem tem a senha do cofre, para ler e para gravar. Antes da primeira mudança do dia, e ao excluir, ele guarda uma cópia do que havia (`.AAAA-MM-DD`, até 15, e `.excluido`). Mudou em dois aparelhos ao mesmo tempo: a página pergunta qual fica. Sem internet, guarda aqui e envia depois. Quem tem o link vê os custos.
- **Quem vê:** com a senha da página ligada, só quem entrou com ela recebe o segredo do cofre (`/o/aberto`) e vê, cria, edita e exclui. Sem `SENHA_HASH`, qualquer visitante. `#orcamento` no endereço abre direto a aba. A tela de entrada (`pintaInicio`) mostra os orçamentos salvos, sem custo; quem chega pelo QR da etiqueta não baixa nenhum.
- **Dois aparelhos ao mesmo tempo:** a versão que não foi escolhida fica na lista como cópia (`copiaO`).
- **Custo (`contasO`):** quantidade × preço de cada item, repartido entre os módulos pelo que cada um usa. A soma dos módulos com os itens gerais fecha com o total, no centavo. Item sem preço aparece como falta e o papel sai marcado como rascunho.
- **Venda:** (custo + imprevistos) + ganho em cima, dividido pelo que sobra depois de imposto, comissões e cartão, que são sobre a venda.
- **Medida nova (`pecasOrc`):** cada peça diz quanto acompanha a largura, a altura e o fundo do módulo. Mudou a medida, refaz área, fita, corte e dobradiças. A quantidade do arquivo vale na medida de origem; fora dela arredonda para cima, com chapa inteira e 80% de aproveitamento. Quantidade digitada vale mais; apagar volta à conta.
- **Orçamento novo:** começa com 4 itens gerais e um guia que leva ao banco de módulos.
- **Página do módulo:** tocar num módulo abre uma página só dele, um assunto por vez: medidas; gavetas, portas e prateleiras; peças; chapas e cores; ferragens; dúvidas; preço, 3D e mais. O que muda vale na hora, mostra a diferença de custo e tem "Desfazer". O Voltar do celular sobe um nível.
  - O módulo aparece em 3D, com portas e gavetas abertas: arrastar gira, "Fechar" fecha, "Ver medidas" mostra de frente com as cotas. A gaveta, porta ou prateleira que acabou de entrar fica em laranja.
  - "Desfazer" volta um toque por vez e "Refazer" repete. Os passos continuam valendo ao sair do módulo (a lista oferece na barra de baixo). Foto e mudança feita na folha também viram passo. Recarregar a página, ou o orçamento chegar mudado de outro aparelho, zera os passos.
  - Prateleira a mais ou a menos reparte o vão em espaços livres iguais, já descontada a grossura (`x.ig` em `geraMovel`). Se as alturas foram escolhidas à mão, as outras não se mexem. "Pôr uma aqui" põe só no espaço escolhido e "Dividir igual" reparte de novo. Gaveta que entra ou sai reparte as prateleiras no que sobrou. Vão a mais: se eram iguais, continuam iguais; se eram diferentes, só o vão tocado é dividido.
  - Prateleira entre gavetas ("Prateleira intermediária" na lista): entra atrás da junta das duas frentes, sem mudar as gavetas. Com "Espaço aberto" vira nicho, com uma prateleira em cima e outra embaixo, e as frentes dividem o resto. No vão: `x.pg`, um valor por junta (vazio, 0 ou a altura livre). O nome não pode ter a palavra "gaveta", senão a conta dos furos a toma por peça da gaveta. No armário alto com gaveta por dentro da porta ela prende nos afastadores e sai sem furo, com aviso. No manual, o calço da gaveta de cima se mede até essa prateleira (`pratEm`).
  - O 3D mostra largura, altura e fundo mesmo com as portas abertas. Tocar numa peça mostra o nome dela, e tocar no nome abre a tela que muda a peça. Porta de correr e porta que levanta não giram: somem para mostrar dentro.
  - No celular deitado, em tela baixa e no computador o desenho fica de um lado e os campos do outro. Com o teclado aberto o desenho encolhe.
  - Módulo pronto montado de novo guarda a divisão, a fita, o fundo, a corrediça e o lado da porta que o projeto traz (`mpColunas`, `mpMesmas`, `ladoPortas`, `refazMod` com `base`).
  - Se o orçamento mudar em outro aparelho com o módulo aberto, a tela passa a mostrar o de lá e avisa (`mpNovo`).
  - Módulo com peça mudada ou posta à mão fica fora do projeto gerado, com o motivo escrito: o desenho não sabe onde essa peça entra.
  - Módulo criado pelas medidas é montado de novo sozinho. O que veio pronto mostra antes e agora, e só troca com "Trocar por este". Móvel de canto e lista de peças não são remontados: muda-se peça por peça.
  - Peça mudada à mão guarda a medida da pessoa mesmo quando o móvel muda (`mao`, em cada módulo), e o desenho não a acompanha.
  - A dúvida aparece no alto, uma por vez. Dá para responder, marcar "Não se aplica" ou perguntar ao Claude. "Vale para os próximos móveis" põe a resposta na memória da IA.
- **No celular**, dentro do orçamento, a barra de baixo tem Módulos, Custo (Resumo, Por módulo, Preços), Proposta (a folha do cliente) e Mais. O orçamento abre sempre em Módulos; a impressão não muda.
- **Preços que faltam:** o botão "Faltam N preços" da barra abre a lista com um campo para cada item. Cada linha "falta preço" abre os do módulo. Na janela "Ajustar" do módulo, o preço fica ao lado da chapa. Enquanto falta preço, a barra diz "Custo parcial".
- **Tabela de preços:** preço digitado em qualquer orçamento fica cadastrado (registro `tabela-precos`, no mesmo cofre) e o próximo orçamento com aquele material já vem preenchido. Mudar a tabela não mexe em orçamento já feito. "Verba" não é cadastrada. Dois aparelhos mudando ao mesmo tempo: vale o preço mais novo de cada item.
- **Como o móvel é feito (`opsC`, `opPoe`):** chapa atrás, travessas ou tampo de MDF, prateleira com parafuso ou em suporte, borda de 3 cm e tipo de porta. Vale na criação e na página do módulo. Prateleira em suporte perde 1 mm de cada lado e sai sem furo: a página não inventa o furo do suporte.
- **Proposta em PDF (`propostaPdf`):** escritor próprio, sem biblioteca. Nenhum custo entra. Cada envio guarda uma versão (`o.en`).
- **Entrega (`o.ent`):** dia, quem recebeu, pendência, até 6 fotos e a folha de aceite em PDF.
- **Banco de módulos:** os módulos que você salvou. Ao pôr num orçamento, leva junto os itens e preços que faltam.

## Listas da oficina

Ficam em cima do mapa das chapas. **Lista de corte** (`listaCorte`): CSV com as mesmas colunas do Upmobb, texto ANSI. No projeto gerado só abre depois da conferência. A própria página lê o arquivo de volta igual. **Lista para separar** (`listaSepara`): PDF com as peças de cada móvel e as ferragens da obra. No mapa do projeto gerado, a risca grossa mostra o lado da fita, e o pé diz o sentido do veio.

## Na obra, sem internet

`app/sw.js` guarda a página e os últimos 80 móveis abertos pelo QR naquele aparelho. Com internet vale sempre a página nova. Senha, orçamentos e conferência nunca passam por ele. No celular, o manual mostra um passo por vez (`psArma`).

## Conferência das peças

- Apontar a câmera para a etiqueta abre a peça com o botão "Marcar como conferida". Com "Marcar sozinha ao apontar" ligado (vale por aparelho), não precisa do toque.
- Na aba "Móvel montado" ficam a contagem e as listas "Faltam" e "Conferidas". Todos os aparelhos se atualizam em poucos segundos.
- Peça com mais de uma unidade: as etiquetas dela são iguais, então cada unidade é marcada com um toque (1 de 2, 2 de 2), nunca sozinha.
- Sem internet, a marca fica guardada no aparelho e é enviada quando a conexão volta, com a página aberta.
- Quem tem a etiqueta pode marcar, desmarcar e recomeçar. O servidor guarda só códigos embaralhados (`/dados/<código>.c`), sem nome, medida ou ID de peça.
- A conferência é do código que está na etiqueta. A mesma lista aberta em outro navegador nasce com outro código e outra conferência.
- Se entrar ou sair peça da lista, o móvel ganha outro código: a página avisa, a conferência começa do zero e é preciso imprimir todas as etiquetas dele de novo. Corrigir medida não muda nada disso.
- Vale para módulos que a página consegue montar, porque só eles têm QR na etiqueta. Folha de montagem impressa antes da conferência abre o móvel, mas só mostra a conferência depois de apontar para uma etiqueta.

## QR Code

- Folha de montagem: o QR grande leva o móvel inteiro (medidas, furos, nome do projeto e do módulo; sem o campo Cliente) dentro do próprio link, depois do `#`. Essa parte não é enviada ao servidor. O celular guarda o móvel.
- Etiqueta: o QR pequeno leva o código e a chave do móvel salvo online, mais o ID da peça. Abre em qualquer celular, com a peça destacada, as outras em raio-x (o botão "Raio-x" desliga e liga) e a ficha. A chave não vai para o servidor. Sai só nas peças que entram no desenho e pode ser desligado em Configurações.
- Corrigir ou anexar de novo a mesma lista, no mesmo navegador, atualiza o móvel: a etiqueta já impressa mostra a versão nova. Em outro navegador, nasce outro código.
- Não mudar o endereço do Railway: ele está impresso nas etiquetas.
## Banco de módulos

"Salvar no banco", em cada módulo do orçamento, guarda o módulo para os próximos. Módulo igual é salvo uma vez só; parecido entra como variação, com a diferença escrita. A ficha mostra o módulo em 3D: girar, abrir, separar as peças e tocar numa peça para ver o nome e a medida. Quando o desenho é uma sugestão, a pessoa responde "Aderir o módulo" ou "Módulo diferente". Arquivar tira da lista e dá para voltar.

## Ficha do módulo

No orçamento, "Ver tudo em 3D" abre a ficha: o desenho na cor da chapa, com vistas prontas e medidas, tudo o que o módulo pega (chapas, fita por cor, ferragens, fixação, corte) e a lista de peças ligada ao desenho.

- **Igual ao projeto**: "Ligar ao projeto" escolhe o projeto do mesmo cliente. A página compara peça por peça (medida com folga de 1 mm, quantidade, espessura e cor da chapa) e, por móvel, dobradiças, corrediças, puxadores e pistões. A fita não entra. O que não bate é escrito na ficha.
- **Conferido**: guarda o dia. Se o módulo mudar depois, o selo avisa. A resposta "Aderir" também volta a ser perguntada.
- **Fixação** é estimada: a compra da obra dividida entre os módulos.
- **Sobra**: o custo cobra chapa inteira. A ficha e a janela "Ajustar" dizem quanto do custo é chapa que sobra.
- "Ajustar" também troca, soma e tira ferragens, e avisa corrediça que não cabe no fundo e chapa de outra espessura.


## Plano de corte simulado

No orçamento, "Plano de corte" encaixa as peças em chapas de 2750 × 1840 mm (10 mm de borda e 12 mm entre as peças, medidos em projetos reais: uma régua de 2730 mm cabe inteira) e mostra cada chapa com a sobra. É simulação para orçar: o corte de verdade sai do programa da máquina.

- Chapa com veio não vira a peça. A página adivinha pelo nome e a caixinha "Tem veio" corrige.
- A quantidade do orçamento só muda se a pessoa tocar em "Usar N chapas".
- A mesma lista dá sempre o mesmo plano. Acima de 1200 peças da mesma chapa, não simula.
- A tira da borda de 3 cm entra no plano. Peça curva entra como retângulo.

## Lista de compras e troca de material

- **Lista de compras**: o que comprar, quanto e em que módulo vai, separado do que é serviço. O texto do WhatsApp sai sem preço e sem nome de cliente. Compra + serviços = custo do orçamento.
- **Trocar material**: troca chapa, fita ou ferragem na obra toda, com o custo antes e depois e "Desfazer". Só muda a borda que acompanhava a chapa; borda de outra cor fica.

## Regras das dobradiças no orçamento

Porta até 950 mm: 2 dobradiças; até 1600: 3; até 2000: 4; acima: 5. Mudou a altura, a conta é porta por porta, e furo e parafuso acompanham. Quantidade digitada à mão manda.

## Anexar o projeto no orçamento

"Anexar projeto", na lista de orçamentos ou dentro de um deles, lê os mesmos arquivos da tela de projetos (planilha do Upmobb, listagem do Promob, `.json`, `.rar`, mapa das chapas) e mostra o que encontrou antes de pôr no orçamento. Também dá para soltar o arquivo na tela.

- **Módulos**: com a letra da etiqueta, medida, peças, chapas, fita, corte e, quando dá, o desenho. Painel sem letra e peça avulsa ficam num grupo só.
- **Ferragens**: as do projeto, quando o arquivo traz (`.json` do Upmobb e `.rar` do Promob). Senão, as do módulo igual do banco. Senão, sugestão: dobradiça pelos furos ou pela altura da porta, corrediça pela lateral da gaveta. A sugestão é dita na tela. Puxador, parafuso e fixação não são inventados.
- **Chapas**: inteiras, pelo plano de corte simulado. Fita e corte levam 10% de folga.
- **Preço**: vem da tabela de preços. O que não tem preço aparece como falta.
- Módulo que já está no orçamento vem desmarcado. Dois arquivos do mesmo projeto não somam: vale o mais completo.

## Banco de ferragens

"Ferragens", na lista de orçamentos: 255 ferragens do catálogo da HD, com código, medida e tipo. O catálogo não traz preço: o que for digitado vai para a tabela de preços. Em "Ajustar", no módulo, a ferragem escolhida entra na conta, e a página sugere a corrediça que cabe no fundo.

Cada ferragem tem desenho em 3D, feito pela própria página: "Ver em 3D" abre, fecha, gira e aproxima. É desenho nosso, sem foto do catálogo; a medida que o catálogo não informa é aproximada. Em aparelho que não mostra 3D, a lista funciona sem as imagens.

Na folha do orçamento, cada módulo mostra as suas ferragens com imagem. Tocar na imagem abre o 3D; "Trocar" escolhe outra (das já cadastradas, do banco HD ou uma nova), mostra o custo antes e depois e vale para o módulo ou para todos que usam. Dá para desfazer. Quando o orçamento não diz o modelo, a imagem sai marcada como exemplo.

## Criar móvel pelas medidas

Em "+ Módulo", "Criar pelas medidas" monta balcão, aéreo, gaveteiro, armário alto, rack, nicho ou painel só com largura, altura, fundo e a quantidade de vãos, portas, gavetas e prateleiras. Saem o desenho em 3D, as peças, a fita, o corte, as ferragens e o custo. Peça maior que a chapa é contada com emenda, com aviso. É estimativa para orçar, não lista de corte.

## Parafusos e furos

A quantidade sai de uma regra que se muda no botão "Parafusos e furos", na barra do orçamento (por peça, por dobradiça, por prateleira ou por metro de largura; zero tira da conta). Entra sozinha em móvel criado pelas medidas e em projeto anexado sem parafusos. Orçamento que já existe só muda pelo botão, com o custo à vista antes, e dá para desfazer. O que já está cobrado não entra duas vezes.

## Ler o projeto por PDF ou foto

"Anexar projeto" também aceita o PDF ou a foto do projeto do arquiteto. O servidor (`leitor.js`, `/ler`) manda as folhas para a API da Anthropic e devolve os móveis com medida, folha e grau de certeza; a barra mostra a previsão, mesmo em outra aba, e a leitura pronta fica guardada 7 dias no servidor (`/dados/l-<código>`, criptografada com a senha do cofre; o projeto original fica ao lado, ver "Projeto guardado"). Depois que o arquivo sobe, dá para fechar tudo: o resultado aparece em qualquer aparelho que entrar com a senha, e some de todos quando vira orçamento ou é jogado fora. O aviso verde aparece uma vez em cada aparelho e some no ×, em "Ver" ou sozinho; enquanto a leitura não vira orçamento, ela fica no cartão "Projeto lido, falta conferir", no alto da lista de orçamentos. `conhecimento.json` junta as regras aprendidas com erros de leitura. É estimativa: a pessoa confere cada móvel antes de pôr no orçamento. O que está fora da marcenaria e os avisos do projeto ficam na folha de custo.

Imagem ao lado: a página tira do PDF as imagens de cada folha (no próprio aparelho) e põe a do móvel ao lado do desenho do orçamento, na conferência e na ficha do módulo. Dá para trocar a imagem ou a folha. Folha só de linha fica sem imagem. Não aparece na folha do cliente.

Botão "Isto está errado": a pessoa anexa a foto do certo e, se quiser, uma frase. O `/ler` recebe `so` (só aquele móvel) e relê com custo baixo; a tela mostra o certo, o antes e o agora, e só troca depois do "Agora está certo". Os outros módulos e os preços não mudam, e dá para desfazer. A releitura conta no teto de dólares do dia, não no número de leituras. A foto, a frase, a resposta e o que a pessoa achou ficam em `/dados/e-<código>`, criptografados e sem prazo, para corrigir a causa do erro.

Botão "A leitura toda está errada" (no topo da lista lida, e "Ler o projeto de novo" no menu Mais do orçamento): a pessoa marca o que saiu errado, explica e manda o projeto inteiro de novo. O `/ler` recebe `tudo` (a leitura de antes, em resumo, e o que ela disse). A de antes fica escondida (`trocada`) e volta com "Voltar para a leitura de antes" (`POST /ler/<código>` com `v: "volta"`). Se a leitura nova falhar, a de antes continua valendo. A partir de um orçamento pronto, os módulos só são trocados na confirmação: ficam o cliente, o ganho, as verbas e os preços, e dá para desfazer. Conta como uma leitura do dia. Teste: `teste_releitura.py`.

Memória da IA (botão na aba Orçamento): cada correção confirmada com "Agora está certo", ou com a troca pela leitura nova, vira uma linha em `/dados/m-erros` (criptografada, até 200), e a pessoa também pode escrever uma regra. Essas linhas vão junto em toda leitura (`falaMem` em `leitor.js`, até 14 mil letras, primeiro o que ela ensinou), como dado de outros projetos: vale o jeito de olhar, nunca a medida. `GET /ler/memoria` lista, `POST` com `poe` ou `tira` muda. Na primeira vez, aprende com os erros já corrigidos em `/dados/e-*`. As regras fixas continuam em `conhecimento.json`.

Os arquivos dos erros (`/dados/e-*`) têm teto de 60 MB (`MAX_ERROS`): passou, saem as fotos e o PDF dos mais antigos e fica o resumo.

Ir e voltar entre a leitura nova e a de antes guarda os ajustes de cada uma. Queda de internet não perde a leitura: "Tentar de novo" busca a mesma, sem pagar. Trocar os módulos de um orçamento deixa o de antes em Arquivados.

Armário alto com duas fileiras de portas: o maleiro tem portas e prateleiras próprias (`mp` e `mt` no vão que o começa).

Porta de correr é do móvel, não do vão: na leitura, a folha cobre os vãos seguintes que não têm folha (`vj`).

Moldura em volta do roupeiro: quando as réguas fecham com um único conjunto de módulos, o projeto gerado encosta os módulos e desenha a moldura em volta (`molduraEmVolta`), e a etiqueta e o manual dizem o lado de cada régua. Se a conta não fecha, ela fica separada, com o motivo na tela.

## Conferência da leitura e dúvida por móvel

O que a pessoa ajusta na lista "O que li no projeto" (medida, quantidade, desmarcado, conserto aceito, conferido) vai para o servidor junto da leitura e volta em qualquer aparelho. Cada móvel tem um código fixo, que segue com ele para o orçamento.

**Tirar dúvida** fica em cada móvel, na conferência e na ficha do módulo. A pessoa escreve, escolhe quem responde (IA do site ou Claude do computador) e volta para a lista. O servidor atende duas por vez e o resto espera na fila, dentro do `DOLAR_DIA`; a resposta fica em `/dados/d-*`, criptografada, até a pessoa dizer o que fez com ela, e mais 60 dias. Nada muda sozinho: a correção mostra antes e agora, e só vale com "Agora está certo", com desfazer. Se o móvel mudou depois da pergunta, a resposta fica, mas não se aplica. A mesma pergunta sobre a mesma versão do móvel não é paga outra vez.

**Projeto guardado** (`projetos.js`): o PDF ou a foto fica em `/dados/p-*`, criptografado, enquanto existir a leitura (7 dias) ou um orçamento que nasceu dela. Orçamento apagado leva o projeto junto, se nenhum outro usa. A dúvida leva para a IA só a folha daquele móvel (`folhas.js` separa a folha do PDF). Só abre com a senha da página, nunca pelo QR.

No computador: `node ../testes/fila_pc.js duvidas` mostra as perguntas e `responde ID ARQUIVO.json` responde, com ou sem o móvel corrigido.

## "Achei um erro"

Botão no alto da página, só para quem entrou com a senha: a pessoa conta o erro, anexa foto, print ou PDF e, se quiser, manda junto o orçamento ou a leitura aberta. O pedido vai para uma fila no servidor (`fila.js`, `/dados/f-<código>`, criptografado). O Claude Code do computador do dono olha a fila por `/pc`, corrige numa cópia, testa e responde; a janela mostra "Recebido", "Corrigindo", "Precisa de você", "Pronto, falta publicar" e "No site". Publicar é sempre com o ok dele.

`/fila` pede a sessão da senha e o segredo do cofre. `/pc` pede uma chave tirada de `COFRE_ABERTO` e `SENHA_HASH`, que o navegador não tem. Um conserto por vez; o que parar no meio volta à fila depois de 3 horas. Terminado o pedido, as fotos e o que foi junto são apagados, e a conversa sai depois de 60 dias. Sem `SENHA_HASH` a fila não existe e o botão não aparece.

## Do orçamento ao manual

A trilha no alto do orçamento mostra os cinco passos: Orçamento, Aprovado, Projeto, Conferência, Etiquetas e manual.

- **Aprovado:** guarda o dia e pode ser desfeito. Se um móvel mudar depois, a tela diz qual e oferece gerar de novo.
- **Projeto (`projetoDoOrc`):** monta as peças, os furos, a fita e o mapa das chapas a partir dos módulos. Sai como rascunho, com "NÃO CORTAR" nas folhas. Móvel com furo que não fecha ou peça batendo fica de fora, com o motivo.
- **Conferência (`confereProjeto`):** compara o projeto gerado com o orçamento peça por peça, sem usar a conta que gerou o projeto. Diferença com motivo conhecido vem separada da que precisa de atenção.
- **Etiquetas:** só abrem depois das três marcações da conferência.
- **Manual:** sai sozinho, só com o que o orçamento sabe. O que ele não diz (fixação na parede, cola, altura do piso) aparece como ponto a confirmar.
- **Letras:** cada módulo tem a sua, mesmo que outro saia do orçamento, para a etiqueta impressa continuar valendo.
- **Borda de 3 cm:** a tira de 60 mm colada por dentro vai em partes onde passa prateleira, divisória ou dobradiça.
