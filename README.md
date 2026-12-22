# Etiquetas do Plano de Corte

Abra a página, solte a planilha (CSV da Lista de peças) e, se tiver, o arquivo da máquina (.rar/.zip do plano de corte ou os .nc).
Os arquivos são lidos só no navegador; nada é enviado para a internet.

Com o arquivo da máquina, a etiqueta ganha o número da peça na máquina e o aviso de furo no verso, e a aba "Mapa das chapas" imprime o desenho de cada chapa.
O número da máquina é o "item" da planilha mais um deslocamento fixo do projeto. A página descobre o deslocamento pelas medidas e pelo ID dos programas do verso. Se alguma medida não bater, ela avisa e não imprime o número.

A aba "Móvel montado" deduz a montagem de caixas simples (base, laterais, réguas ou tampo, prateleiras, divisória, fundo e portas) pelas medidas e, com o arquivo da máquina, pelos furos. Ela separa o que foi conferido do que é suposição e lista as peças que ficaram de fora. Gavetas entram quando as frentes e as caixas fecham com os vãos. Dá para ver só a caixa, o móvel completo ou uma gaveta.

Folha padrão: A4, 10 adesivos de 99 x 56 mm (2 colunas x 5 linhas), margens de 6 mm nas laterais e 8 mm em cima e embaixo.
Na impressão: escala 100% (tamanho real), margens "Nenhuma", sem cabeçalhos e rodapés.

## Uso do dia a dia

- Clicar em etiquetas imprime só as marcadas; a caixa "Imprimir" escolhe quais projetos saem.
- "Adesivos já usados na 1ª folha" aproveita folha começada.
- Anexar a mesma lista exportada de novo troca a anterior e mantém o arquivo da máquina ligado.
- O arquivo da máquina só é ligado se as medidas e os IDs dos furos do verso conferirem.
- "FURAR VERSO" sai pela coluna UsiB da planilha ou pelo programa do verso.

## QR Code

- Folha de montagem: o QR grande leva o móvel inteiro (medidas, furos, nome do projeto e do módulo; sem o campo Cliente) dentro do próprio link, depois do `#`. Essa parte não é enviada ao servidor. O celular guarda o móvel.
- Etiqueta: o QR pequeno leva só o ID da peça e a destaca no móvel já lido. Sai apenas nas peças que entram no desenho. Pode ser desligado em Configurações.
