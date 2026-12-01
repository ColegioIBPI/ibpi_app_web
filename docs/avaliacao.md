# Avaliação: notas, médias e boletim

As regras abaixo foram confirmadas com a direção do colégio e estão
implementadas em `src/features/notas/domain/calculo.ts`, como funções puras.
É a conta que aprova ou reprova um aluno — por isso ela não mora na tela nem
no banco, e tem teste para cada caso.

---

## 1. Estrutura

| Item                     | Regra                                        |
| ------------------------ | -------------------------------------------- |
| Períodos                 | **3 trimestres** · **2 bimestres** no EJA    |
| Avaliações por período   | **PL**, **Projeto**, **AV** (até 2026: Projeto, Tarefas, AV) · só **AV** no EJA |
| Escala                   | 0 a 10, com **duas** casas decimais          |
| Média que aprova direto  | **5,0** até 2026 · **6,0** de 2027 em diante |
| Média após a recuperação | **5,0**, em todos os anos                    |
| Frequência mínima        | **75%** (mais de 25% de faltas reprova)      |
| Recuperação              | apenas **final**, no fim do ano              |
| Abrangência              | EF e EM juntos; o **EJA tem regime próprio** |

### O EJA avalia em dois bimestres, com uma nota

O regime vem do **curso**: `eja-fundamental` e `eja-medio` têm 2 bimestres
de 1 avaliação (a AV), e o fechamento — que o colégio chama de **média
semestral** — é a média dos dois. Um ciclo por ano letivo, como no regular;
não há dois semestres com aprovação em julho.

Antes disto o EJA era avaliado como se fosse regular, e as consequências
eram concretas: o professor via colunas de Projeto e PL que não existem
ali; a média do bimestre nunca fechava, porque faltavam duas notas que
ninguém ia lançar; a média de fechamento esperava um 3º período que nunca
chegaria, e o aluno ficava `cursando` para sempre; e a tela de liberação
oferecia um 3º trimestre, deixando a família esperando um boletim que não
viria.

As médias que aprovam são as mesmas dos outros cursos: 6,0 direto a partir
de 2027, 5,0 na recuperação.

Quem decide é [`core/escola/regime.ts`](../src/core/escola/regime.ts), e o
regime atravessa o cálculo, o boletim, o boletim 2, a tela de lançamento, a
liberação e o painel. **Nenhuma lista `[1, 2, 3]` escrita à mão sobrou nesse
caminho** — era ela que fazia o EJA ser tratado como regular em uma dúzia
de lugares, cada um precisando ser lembrado separadamente.

Duas exceções, de propósito: o **Projeto Bilíngue** continua com três
períodos, porque é do ensino regular e o EJA não o tem; e a **validação**
do campo `trimestre` continua aceitando 1, 2 ou 3, porque ela confere o
formato do que chega do navegador — quais períodos a tela oferece é o
regime que diz.

### "Tarefas" virou "PL" em 2027

O critério de 2027 renomeou a 2ª avaliação do trimestre: era **Tarefas**,
passou a ser **PL**. É a mesma avaliação, com o mesmo peso — e o **campo do
banco continua `tarefas`**, de modo que nenhuma nota lançada precisou ser
tocada.

O rótulo é **por ano**, pelo mesmo motivo da média: reimprimir o boletim de
2026 tem de produzir o documento que a família recebeu, com os nomes que
estavam nele. A segunda via é o que a família leva para a escola seguinte;
divergir da primeira não é opção.

A **ordem** das colunas mudou junto: o critério de 2027 numera PL como a 1ª
nota, e a tela do professor abre na mesma ordem do documento que a família
recebe — senão a "1ª nota" do critério é a 2ª coluna da tela. Até 2026 o
boletim do colégio abria por Projeto, e a segunda via daquele ano sai
assim. A média não muda com a ordem: as três somam e dividem por três.

O nome vem de [`core/escola/avaliacoes.ts`](../src/core/escola/avaliacoes.ts)
e chega à tela de lançamento, ao cabeçalho do boletim e ao boletim 2. No
boletim 2, o que a secretaria digitou continua ganhando do rótulo do ano:
ela renomeou aquela coluna naquele documento de propósito.

### A média que aprova mudou em 2027

O critério de 2027 subiu a aprovação direta de 5,0 para **6,0**: quem ficar
abaixo disso faz a recuperação final. O que **não** mudou foi quem passa na
recuperação — continua 5,0, e aplicar 6,0 nos dois pontos reprovaria
justamente quem a recuperação existe para salvar.

A regra é **por ano letivo**, e não uma troca de constante. 2026 foi fechado
com 5,0: aplicar 6,0 para trás reprovaria, hoje, aluno que o colégio já
declarou aprovado em documento assinado. O efeito prático da virada é a faixa
entre 5,00 e 5,99 — aprovada direto até 2026, convocada para a final a partir
de 2027.

Os dois números vivem em [`core/escola/aprovacao.ts`](../src/core/escola/aprovacao.ts),
ao lado da frequência mínima, e são lidos tanto pelo cálculo do boletim
quanto pelo cadastro de critérios — para a tela sugerir o que o sistema de
fato aplica.

---

## 1b. A liberação do boletim

**A família só vê o trimestre depois que a secretaria o libera**, aluno por
aluno. Três caixas por aluno, uma por trimestre, em `/gestao/boletins`.

As notas entram aos poucos ao longo do trimestre. Um boletim meio
preenchido é lido como "meu filho está indo mal" por quem não sabe que
faltam avaliações — e a ligação para a secretaria é exatamente o que a
liberação evita.

### O que não foi liberado não é escondido: não é entregue

O recorte acontece em dois lugares, porque há dois caminhos de leitura:

| Quem lê | Onde | Como |
| --- | --- | --- |
| Portal | `boletimDoAluno` | recorta as notas antes de montar |
| Aplicativo | Firestore direto | a Security Rule nega a nota não liberada |

Esconder só na interface deixaria o dado ao alcance de quem olhasse a
resposta da rede.

### Dois lugares guardam a liberação

| Onde | O quê | Para quê |
| --- | --- | --- |
| `boletins.liberacoes` | `{em, porNome}` por trimestre | o registro do ato |
| `notas.liberado` | `boolean` | a trava que a regra consegue ler |

Os dois são escritos **no mesmo lote**: se o registro entrasse sem as
notas, a secretaria veria "liberado" e a família continuaria sem ver nada.

A denormalização existe porque a regra do Firestore teria de fazer um
`get()` no boletim **por nota** para decidir, e uma consulta de quinze
disciplinas estouraria o limite de acessos a documento.

**Ausente conta como não liberada** — ao contrário de
`visivelParaResponsavel` nas ocorrências. Aqui a assimetria é intencional:
é justamente sobre as notas que já estavam lançadas que o colégio quer
decidir quando mostrar.

### O mapa é escrito por caminho de campo

`set(..., { merge: true })` faz merge **profundo** de mapa: regravar
`liberacoes` sem a chave do trimestre recolhido **não a apaga**.

Uma verificação contra o banco real pegou isso — a secretaria desmarcava a
caixa, as notas eram desmarcadas, e o registro seguia dizendo "liberado".
A gravação usa `liberacoes.{trimestre}` com `FieldValue.delete()`, e de
brinde duas pessoas liberando trimestres diferentes do mesmo aluno deixam
de se sobrescrever.

### Quem libera

`notas: gerenciar` — secretaria, coordenação e administração. O professor
lança nota, mas não decide o dia em que a família vê.

Há também o botão de liberar a lista inteira: o trimestre fecha para todo
mundo no mesmo dia, e marcar trinta caixas à mão é como três alunos ficam
de fora sem ninguém notar. Ele vai aluno por aluno, cada um auditado, para
que um erro não derrube a liberação dos outros.

---

## 1c. O boletim 2 — a cópia de valores fixos

O boletim normal é **derivado**: refaz-se a cada leitura a partir das
notas, e é por isso que uma correção do professor aparece na hora. O
boletim 2 é o contrário, de propósito.

`boletinsManuais/{ano}-{matrícula}` nasce como **retrato** do calculado —
valor por valor, incluindo as médias já calculadas — e a partir daí
**nada o recalcula**. O que a secretaria digitar é o que sai no papel.

Existe porque há caso em que o número do boletim não é o número que a
conta dá: aluno que chega transferido com notas de outra escola,
adaptação curricular, decisão de conselho de classe. Hoje isso se resolve
fora do sistema, e o que a família recebe deixa de ter origem.

### Guarda as mesmas linhas do calculado

`LinhaDoBoletim`, e não um formato próprio. É o que permite **o mesmo
componente imprimir os dois** — dois formatos de boletim é como os dois
acabam divergindo no detalhe que ninguém conferiu.

A secretaria pode **renomear** cada coluna e **esconder** as que não usa.
Três não se escondem (`COLUNAS_OBRIGATORIAS`): disciplina e as duas
médias — sem elas o quadro deixa de ser boletim. O pedido é ignorado em
vez de recusado: é a tela que não deve oferecer.

### `oficial` é o que a família vê, e mora no próprio documento

Um campo booleano no boletim 2, e não uma marca no calculado. A razão é a
mesma de `notas.liberado`: a Security Rule precisa decidir **sem buscar
outro documento**, e é assim que o aplicativo vai conseguir ler.

Marcado, o Portal e a impressão entregam o boletim 2, e o calculado some
para o aluno e o responsável. É também o **ato de liberação** deste
documento: o calculado libera por trimestre; este, que é do ano inteiro e
escrito à mão, tem esta caixa.

> Consequência que vale saber: marcar o boletim 2 como oficial **passa
> por cima da liberação por trimestre**. Um aluno sem nenhum trimestre
> liberado passa a ver o boletim 2 inteiro. É deliberado — a secretaria
> marcou a caixa —, e está escrito na Ajuda.

### A média que não bate é permitida, e marcada

`divergenciaDaMedia` compara a média digitada com as três avaliações
daquele trimestre e devolve a calculada quando diferem em mais de 0,005 —
a precisão que o boletim imprime. A tela **marca**, não impede: divergir é
o ponto do recurso, e o aviso existe para a divergência ser escolhida em
vez de ser um erro de digitação.

### Quem vê

Secretaria, coordenação e administração. O **professor não**: ele lança
nota, e substituir o boletim de um aluno é ato de secretaria — um
documento que contradiz o que ele lançou não é dele para conferir. A
família lê só quando é o oficial, e só o do próprio aluno.

Toda criação, edição, troca de oficial e exclusão sai na auditoria, com
nome e hora.

### A ata de resultado final segue o oficial

Decisão do colégio, e a única coerente: **a ata que a escola assina e o
boletim que a família recebeu não podem discordar**. Quando um aluno tem
boletim 2 oficial, é dele que saem as médias, a frequência e a situação
daquela linha.

A ata chama **a mesma** `quadroQueVale` da tela e da impressão. Repetir a
escolha lá seria uma segunda versão dela — e é entre a ata e o boletim
que divergir dói mais, porque os dois saem assinados.

A linha vem inteira de uma fonte só: misturar a média de um com a
situação do outro produziria uma linha que não existe em documento
nenhum.

A planilha ganha a coluna **Origem** — "Boletim 2 (secretaria)" ou
"Calculado" — e **só quando alguma linha veio de um boletim 2**. Numa
turma em que ninguém tem, ela seria uma coluna vazia em toda ata, e quem
assina pararia de olhar para ela no dia em que tivesse conteúdo.

## 2. As contas

```
média do trimestre = (Projeto + Tarefas + AV) ÷ 3
média anual        = (média do 1º + média do 2º + média do 3º) ÷ 3
média final        = (média anual + recuperação) ÷ 2

aprovado direto    = média anual ≥ 5,0 (até 2026) ou ≥ 6,0 (de 2027)
recuperação        = média anual abaixo desse limite
aprovado na final  = média final ≥ 5,0 (em qualquer ano)
```

Para dependência e reclassificação o boletim usa cálculo próprio:

```
TOTAL = P1 + P2
MÉDIA = TOTAL ÷ 2
```

---

## 3. Decisões que parecem detalhe e não são

### A coluna META saiu do boletim

Ela existia na planilha do colégio para alimentar o gráfico: um número fixo
repetido em toda linha. Informação nenhuma para quem lê o boletim, e uma
coluna a mais disputando largura num documento que já é apertado. O gráfico
do Portal nunca a usou.

### Nota ausente não é zero

A média do trimestre fica **em branco** enquanto faltar qualquer uma das três
avaliações, e a média anual fica em branco enquanto um trimestre não fechar.

Dividir por 3 com a AV ainda não lançada trataria o que não existe como zero:
um aluno com Projeto 10 e Tarefas 10 apareceria com média 6,7 antes da prova.
É um número que assusta a família e não significa nada.

Zero lançado, por outro lado, **é nota** e entra na conta. A diferença entre
"não lançado" e "tirou zero" é preservada em todo o caminho — no banco, a
avaliação ausente é `null`.

### O arredondamento acontece antes da comparação

Todas as médias são arredondadas para **duas casas decimais**, que é como o
boletim do colégio imprime, e a comparação com a média mínima usa o número
já arredondado.

Duas casas, e não uma: no `boletim_resultado.pdf`, Projeto 7,83 + Tarefas
10,00 + AV 7,60 fecham em **8,48**. A regra estava implementada com uma casa
até o documento real chegar.

Um boletim que estampa "5,00" e diz "reprovado" — porque internamente era
4,996 — é indefensável diante da família. O número que decide precisa ser o
número que aparece.

O arredondamento é aplicado **a cada etapa**, não só no fim: a média anual é
calculada sobre as médias trimestrais já arredondadas, e a média final sobre
a média anual já arredondada. É a mesma sequência que a secretaria faz na
planilha hoje.

### A frequência que reprova é a do ano, não a da disciplina

O limite de 25% é da **carga horária total**, então quem passa dele reprova em
todas as disciplinas. É o que a lei determina e o que o colégio aplica.

Por isso a situação de cada linha do boletim usa a frequência geral do aluno,
vinda do **registro diário da secretaria** (`frequenciaDiaria`, que conta
dias). A falta por disciplina, contada no **diário do professor**
(`diarioClasse`, que conta aulas), aparece no boletim como informação para a
família e para o professor — não decide sozinha.

Sem nenhum dia de frequência registrado, a nota decide sozinha: no começo do
ano não há o que calcular, e reprovar por falta ali inventaria uma reprovação.

### Média parcial e média anual são números diferentes

A coluna **TOTAL** do boletim mostra a média dos trimestres **já fechados**:
com só o 1º trimestre lançado, lá aparece a média dele. É o que a família
acompanha durante o ano.

A **média anual** — a que decide aprovação — só existe com os três
trimestres fechados. São duas funções separadas (`mediaParcial` e
`mediaAnual`) de propósito: confundi-las marcaria um aluno como reprovado em
março.

Por isso a coluna SITUAÇÃO fica **em branco** enquanto o ano corre, como no
boletim do colégio.

### "Em recuperação" não é "reprovado"

Média anual abaixo do limite do ano (5,0 até 2026, 6,0 de 2027) **sem
recuperação lançada** devolve `recuperacao`, e não `reprovado`. A diferença importa: é a lista que a secretaria usa para
convocar as provas finais.

Só depois de lançada a nota da recuperação é que a situação vira `aprovado`
ou `reprovado`.

### Situação do ano

| Se alguma disciplina está… | O ano fica…         |
| -------------------------- | ------------------- |
| reprovado por falta        | reprovado por falta |
| cursando                   | cursando            |
| em recuperação             | em recuperação      |
| reprovado                  | reprovado           |
| _todas aprovadas_          | aprovado            |

A **dependência** é de um ano anterior e aparece no boletim como pendência —
ela não entra no cálculo da situação do ano corrente.

---

## 4. Onde cada coisa fica

| Dado                                                                     | Onde                                                |
| ------------------------------------------------------------------------ | --------------------------------------------------- |
| Projeto, Tarefas, AV e faltas                                            | `notas/{ano}-t{trimestre}-{matrícula}-{disciplina}` |
| Recuperação final, eletivas, dependências, Projeto Bilíngue, observações | `boletins/{ano}-{matrícula}`                        |
| Médias, média anual, média final, situação                               | **calculadas na leitura**                           |

As linhas de disciplina do boletim **não são gravadas**. Guardar o boletim
pronto significaria que corrigir uma nota deixa o consolidado velho no banco
até alguém lembrar de recalcular — e o boletim errado é justamente o que
chega à família.

O campo `boletins.disciplinas[]` existe para o **fechamento** do ano, como
retrato do que foi entregue. Enquanto o fechamento não estiver implementado,
ele fica vazio, e a gravação dos blocos o deixa intacto de propósito.

---

## 5. Quem faz o quê

| Ação                                                 | Perfil                                                 |
| ---------------------------------------------------- | ------------------------------------------------------ |
| Lançar Projeto, Tarefas, AV e faltas                 | Professor, nas disciplinas em que está alocado         |
| Corrigir nota de qualquer disciplina                 | Secretaria e coordenação                               |
| Lançar recuperação, eletiva, dependência, observação | Secretaria e coordenação                               |
| Ver o boletim                                        | O aluno (o dele), o responsável (dos filhos), a equipe |

O escopo do professor vem da **alocação** (professor × turma × disciplina ×
ano), verificado no servidor em `core/escola/alocacoes.server.ts`. Disciplina
de outro professor responde **404**, e não 403: dizer "existe, mas não é sua"
já entregaria que aquela turma tem aquela disciplina.

Toda gravação de nota passa por `gravarComAuditoria` — nota é um dos três
dados que o colégio precisa saber quem mudou e quando (README, seção 6.3).

---

## 6. O documento

O boletim reproduz o `boletim_resultado.pdf` que o colégio emite hoje:
**A4 deitado**, cabeçalho oficial, faixa de identificação, a grade com os
três trimestres, os blocos de Projeto Bilíngue, eletivas e
dependência/reclassificação, o campo de observações e o gráfico de médias.

Decisões de layout que têm razão de ser:

- **A4 deitado é o `@page` padrão**, não uma página nomeada. O navegador
  dimensiona o layout pelo padrão; uma página nomeada só gira o papel, e o
  conteúdo continuaria montado na largura do retrato, sobrando margem. Vale
  para todos os documentos do sistema, que são todos tabelas largas.
- **A grade mostra a turma inteira**, inclusive a disciplina sem nota
  nenhuma — ela vem das **alocações** da turma, não das notas. Educação
  Física aparece no boletim do colégio com as células em branco.
- **A ordem é a pedagógica do colégio**, não a alfabética: Português,
  Oficina de Textos, Geografia, História, Filosofia/Sociologia, Matemática,
  Física, Química, Biologia, Projeto de Vida, Projeto Bilíngue, Educação
  Física. Ela vive no **cadastro** (`disciplinas.ordem`), não numa lista
  fixa no código: é decisão do colégio e muda sem depender de um deploy.
  Disciplina sem ordem definida cai no fim, em ordem de nome — assim uma
  disciplina nova aparece no boletim em vez de sumir, e fica visível que
  falta ordená-la.

  ```bash
  npm run disciplinas:ordenar
  ```

- **Célula sem nota fica vazia**, sem travessão: um travessão na grade
  inteira de um aluno do 1º trimestre polui o documento.
- **O Projeto Bilíngue aparece duas vezes**: como bloco próprio, com STEAM,
  ENGLISH e PROJECT, e como uma linha da grade cuja nota é a média dos três
  (8,25 + 9,50 + 9,50 dão os 9,08 do documento).
- **Eletivas e dependências mantêm linhas em branco**, como o formulário
  impresso, que é preenchido à mão quando preciso.
- **O gráfico é SVG**, e não uma biblioteca: são onze barras numa escala
  fixa de 0 a 10, e biblioteca que desenha em canvas costuma sair branca no
  papel.
- `print-color-adjust: exact` no boletim, porque o fundo das células é
  informação: sem ele o navegador imprime a grade toda em branco.

O PDF sai pela impressão do **navegador** (`window.print()`), que já oferece
"Salvar como PDF". Gerar no servidor exigiria uma biblioteca de layout e uma
segunda descrição do boletim para manter em sincronia com a tela — e é assim
que as duas versões acabam divergindo.

### META

A coluna META mostra a meta de média da escola (**6**), que é diferente da
média mínima de aprovação (**5,0**). São coisas distintas: a meta é o alvo
pedagógico, o mínimo é o que reprova. Hoje o valor é uma constante do
componente — **falta confirmar com a coordenação** se ele varia por
segmento ou por disciplina.

---

## 7. Pendências

- **Fechamento do ano**: gravar o retrato em `boletins.disciplinas[]`, com
  `fechadoEm` e `fechadoPor`, e travar o lançamento depois disso.
- **Notas do Access**: nenhuma nota foi migrada. O sistema antigo está
  organizado em **bimestres** e o boletim atual é **trimestral**; a regra de
  conversão depende da coordenação (ver `docs/migracao.md`).
- **Avaliações de trabalho (PL)** no diário de classe: o campo
  `diarioClasse.avaliacoesDeTrabalho` existe e é preservado, mas a tela ainda
  não foi feita.
- **Confirmar com a coordenação** o arredondamento _antes_ da comparação
  (seção 3). O número de casas já está confirmado pelo documento real; o
  momento do arredondamento, não.
- **Tela para a secretaria ordenar as disciplinas.** Hoje a ordem é gravada
  pelo `npm run disciplinas:ordenar`; a tela de disciplinas ainda é só
  listagem.
- **Oficina de Textos, Projeto de Vida e Educação Física** foram cadastradas
  a partir do boletim — elas não existiam no Access. Confirmar com a
  secretaria os nomes e as siglas.
- **Confirmar o valor da META** e se ele varia por segmento.
