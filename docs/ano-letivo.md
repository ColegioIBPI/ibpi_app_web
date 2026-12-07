# Ano letivo

O colégio **não apaga nada** na virada do ano. Cada ano é um conjunto
próprio de turmas, vínculos, notas e boletins; a secretaria circula entre
eles, e abrir 2026 em março de 2027 é consulta ao histórico, não exceção.

## Já era quase tudo assim

O ano está **na chave** da maioria das coleções, e por isso criar 2027 não
toca em 2026:

```
turmas/2027-EM1A                     notas/2027-t1-26007-fisica
alocacoes/2027-{prof}-{turma}-{disc} boletins/2027-26007
matriculas/2027-26007                criteriosDeAvaliacao/2027
```

`frequenciaDiaria` e `ocorrencias` levam a data. **`cobrancas` não tem ano
letivo** — tem vencimento, e "o financeiro de 2026" é deduzido dele.

## A turma de um ano não é a turma de hoje

`alunos` guarda **uma** turma, e ela é a atual. Trocá-la na virada é o
certo — e é exatamente o que apagaria o passado se o resto do sistema a
usasse para tudo.

> O boletim de 2026 monta a grade a partir das alocações daquela turma
> naquele ano. Depois da virada, perguntar ao cadastro devolveria a turma
> de 2027, cujas alocações não existem em 2026: o boletim sairia **sem
> nenhuma coluna**, sem erro na tela. O histórico some e ninguém percebe
> até a família pedir a segunda via.

Quem responde é `matriculas/{ano}-{matrícula}`, que guarda turma, série,
turno e situação por ano. A regra está em
[`features/alunos/domain/matricula-do-ano.ts`](../src/features/alunos/domain/matricula-do-ano.ts):

- **`turmaDoAno`** — o registro do ano ganha do cadastro. Usado pelo
  boletim, inclusive para a identificação impressa: a segunda via de 2026
  diz EM2A mesmo com o aluno já na EM3A.
- **`alunosDaTurmaNoAno`** — quem estava naquela turma naquele ano. Usado
  pela **ata de resultado final**, que sem isso sairia, em 2027, com os
  alunos de 2027.
- **`situacaoDoAno`** — ativa, concluída, transferida ou cancelada
  **naquele ano**, com a data do fato. O cadastro guarda uma situação só,
  e ela é a de hoje: o aluno que concluiu em dezembro apareceria
  concluído também em março, e o que cancelar em 2027 apareceria
  cancelado na ata de 2026, um ano que cursou inteiro.
- **`alunosDoAno`** — a lista de alunos do ano, cada um já com a turma, a
  série, o turno e a situação **daquele ano**. Usada pela tela `Alunos`,
  pela tela de situação, pelas atas e pelo planilhão.

A queda para o cadastro cobre o ano em curso e o aluno criado sem registro
de matrícula. A decisão é por **ano inteiro**: se o ano tem registro, ele
manda em tudo, e uma turma sem ninguém nele é uma turma que ninguém
cursou.

### A lista de alunos do ano

Pertence ao ano quem tem registro nele. Mais uma exceção estreita: o aluno
**recém-cadastrado sem turma**, que não tem registro em ano nenhum, aparece
no ano em que entrou — lido dos dois primeiros dígitos da matrícula
(`anoDeEntrada`, em `domain/nova-matricula.ts`). Sem ela, a secretaria
cadastraria um aluno sem turma e ele sumiria da lista no mesmo instante, e
o jeito de "resolver" seria cadastrá-lo de novo, com outra matrícula.

Quem sobra entra em `foraDoAno`, e a tela diz quantos são. **Lista que
encolhe calada é a que faz a secretaria duvidar do sistema.**

### Quem mantém o registro do ano

| Ação | Quando grava |
| --- | --- |
| `criarAluno` | no cadastro novo, se uma turma foi escolhida |
| `salvarAluno` | quando a ficha muda **a turma** ou **a situação** |
| `alterarSituacaoEmLote` | na tela de situação das matrículas |
| `passarAlunosDeTurma` | na abertura do ano seguinte |

`salvarAluno` escolhe a turma **do ano selecionado** quando o mesmo código
existe em mais de um ano: pegar a mais recente colocaria em 2027 o aluno de
quem só se corrigiu o nome em 2026.

A situação vai para o registro **do ano selecionado, e só para ele**:
encerrar a matrícula de 2026 não é encerrar a de 2027. Quem decide o que
gravar é `camposDaSituacao`, uma função só para os três caminhos de
escrita — a data é a de **encerramento**, e fica `null` em matrícula
ativa, onde o cadastro guardaria a data de matrícula.

`propagarSituacaoParaOAno` **só atualiza registro que existe**: criá-lo
ali exigiria turma, segmento e turno, que a ação não tem, e um documento
pela metade quebraria quem espera o registro inteiro. Aluno sem registro
no ano já aparece como "fora do ano" na lista.

### Desfazer uma passagem

[`scripts/desfazer-passagem-de-ano.mts`](../scripts/desfazer-passagem-de-ano.mts)
apaga os registros de matrícula de um ano e devolve o cadastro de cada
aluno à turma do ano anterior — o inverso exato do que a passagem grava.

```
npx tsx --conditions=react-server --env-file=.env.local \
  scripts/desfazer-passagem-de-ano.mts 2027 --gravar
```

**Não é um "desfazer" de uso corrente**, e o script recusa quando o ano
novo já tem nota, frequência, diário ou boletim: apagar a matrícula
deixaria esses lançamentos órfãos, o que é pior que o erro que se veio
consertar. Daí em diante, a correção é pela ficha de cada aluno.

Aluno que não tem registro no ano anterior é **mantido**: ele não veio de
passagem nenhuma, e apagá-lo seria apagar uma matrícula legítima.

### Apagar um ano aberto errado

Acontece: a estrutura se copia da base errada, alguém cria turmas a mais à
mão, os códigos saem trocados. Enquanto **ninguém entrou no ano**, a
correção é apagar e abrir de novo, em vez de consertar dezesseis turmas uma
a uma.

[`scripts/apagar-ano-letivo.mts`](../scripts/apagar-ano-letivo.mts) apaga,
do ano pedido, as turmas, os vínculos, os critérios de avaliação e os dias
de aula:

```
npx tsx --conditions=react-server --env-file=.env.local \
  scripts/apagar-ano-letivo.mts 2027 --gravar
```

Sem `--gravar` ele lista documento por documento e não grava nada.

**Ele recusa assim que o ano começou a viver.** A verificação varre todas
as outras coleções, e não uma lista de lançamentos conhecidos: uma lista
envelhece, e a coleção criada no mês que vem não estaria nela — o script
apagaria a turma por baixo dela em silêncio. Varrer erra para o lado de
recusar. Procura por `anoLetivo`, por `turmaId` e por `turmaIds`, e à parte
pelos cadastros de aluno apontando para turma do ano, que não carregam ano
nenhum e escapariam da varredura.

Ano com aluno dentro se desfaz **primeiro** por
`desfazer-passagem-de-ano.mts`, e só depois por aqui. É a mensagem que o
próprio script dá quando recusa.

Isto não é o "excluir" do colégio, e nunca toca em aluno: aluno sai por
data de exclusão, e o que ele viveu num ano fica naquele ano.

### Corrigir registros antigos

Até a situação passar a ser por ano, só o cadastro era atualizado: os
registros nasceram na migração e nunca mudaram. O script
[`scripts/sincronizar-situacao-do-ano.mts`](../scripts/sincronizar-situacao-do-ano.mts)
alinha um ano com o cadastro:

```
npx tsx --conditions=react-server --env-file=.env.local \
  scripts/sincronizar-situacao-do-ano.mts 2026 --gravar
```

Sem `--gravar` ele só mostra o que mudaria. **Rode apenas no ano que era o
corrente** quando a situação ainda vivia no cadastro: num ano passado ele
faria o contrário do que se quer, carimbando nele a situação de hoje.

## O seletor

Fica no **menu lateral**, visível em toda tela. Só na página inicial seria
pior que nenhum: a pessoa troca o ano, vai para Boletins e lança nota em
2026 achando que está em 2027, sem nada na tela a contradizer.

Fora do ano corrente ele fica em **destaque de aviso**, com a frase do que
está em jogo. É a diferença entre consultar o histórico e editá-lo sem
perceber.

### Onde a escolha vive

Num **cookie** (`ano-letivo`), lido por `anoLetivoEscolhido()`.

Na URL exigiria carregar `?ano=` em todo link, e uma tela esquecida
devolveria a pessoa ao ano errado em silêncio. No `localStorage` não
serviria: quem monta estas telas é o servidor, e ele não lê o navegador.

O cookie **não é `HttpOnly`** — não guarda segredo, e um valor adulterado
só faz a pessoa ver um ano vazio. Trocar de ano **não é permissão**: quem
alcança 2026 alcança 2027, e o que cada perfil pode continua sendo a
matriz de acesso.

A URL ainda manda quando traz `?ano=` (`anoDaTela`), que é como se manda
um link de 2026 a um colega sem mexer no ano dele.

### Que anos aparecem

Os das **turmas**, mais o corrente e o **escolhido**. Criar a primeira
turma de 2027 é o ato que abre o ano — assim a lista cresce sozinha, em vez
de depender de um cadastro de anos em outro lugar.

Aceita do corrente **−10 ao +2**: o passado para consulta, e dois à frente
porque o ano seguinte se monta em dezembro.

O escolhido entra mesmo sem turma nenhuma, e a razão é uma armadilha real.
Quem apaga as turmas de 2027 estando em 2027 tira o próprio ano da lista: o
`<select>` não acha a opção do cookie, exibe a primeira — "2026 (atual)" —
e a tela continua carregando 2027. A pessoa lê um ano e vê os dados de
outro, e clicar em "2026" não muda valor nenhum no DOM, então nem o
`onChange` dispara. Fica presa num ano vazio achando que o banco foi
apagado.

A regra está em `anosParaOSeletor`, no domínio e não no serviço, porque é
lógica pura e precisava de teste: estava num arquivo `server-only`, e foi
exatamente por isso que o caso passou.

## Abrir o ano letivo

`Configurações › Abrir o ano letivo`. Em **duas fases**, porque os riscos
são diferentes.

### De que ano para que ano

A tela abre sempre o ano **seguinte ao de origem**, e a origem é
escolhida na própria tela, numa lista dos anos que têm turma.

O padrão já foi "o ano do seletor", e errava no caso mais comum: quem
troca o seletor para 2027 faz isso **porque quer ver 2027**, encontra a
lista vazia, vem para cá — e recebia uma tela sobre 2028. Beco sem saída,
sem nada que explicasse.

Hoje o padrão é o **ano cheio**: o que tem mais matrículas até o ano
selecionado, com empate resolvido pelo mais recente. Copia-se do ano
cheio para o que está vazio. "Tem matrícula" sozinho não serve, e o
colégio provou: uma passagem feita pela metade deixou 17 alunos em 2027,
o que bastou para a tela considerar o ano pronto e voltar a oferecer
2028.

Quando a origem não é o ano do seletor, a tela diz isso em uma frase. E
os vazios de `Alunos` e `Turmas` trazem um botão que já chega aqui com a
origem certa — mandar para "Configurações" e deixar a pessoa achar o
caminho foi exatamente o que produziu o engano.

### 1. Estrutura — segura e repetível

Copia as **turmas** e os **vínculos** do ano base. Compara turma por
**código**: `EM1A` de 2026 e de 2027 são a mesma turma do colégio em dois
anos. Turma encerrada não atravessa — se fechou, reabri-la no ano
seguinte seria ressuscitá-la sem ninguém pedir.

É **idempotente**: rodar de novo não duplica nada, e nada do ano anterior
muda. É o que permite abrir o ano em etapas, que é como a secretaria
trabalha — as turmas em novembro, os vínculos em janeiro, os alunos no
dia da virada.

Os vínculos vêm como **sugestão**: o quadro do ano seguinte quase sempre
muda, e corrigir cento e dez vínculos é muito menos trabalho que montá-los
do zero.

### 2. Alunos — move gente de verdade

Turma a turma, com o destino escolhido à mão. **Promover não é conta**:
aprovação é conclusão do boletim, mas quem passa é decisão da escola, e um
botão "passar todo mundo" tiraria dela a única parte que precisa pensar.

Só entra quem está com matrícula **ativa** naquela turma: concluído,
transferido e cancelado não voltam no ano que vem. Quem já passou é
pulado, não duplicado.

> **A estrutura vem primeiro, e a tela avisa quando não veio.** Com uma
> única turma no ano novo, o menu de destino oferece uma opção só — e uma
> opção só não parece escolha errada, parece a única. Foi assim que a 3ª
> série e o 9º ano foram parar os dois na mesma `EM1A` de 2027. Ano novo
> com menos turmas que o base agora sai com aviso em vermelho. Avisa, não
> trava: uma turma que fecha é caso legítimo.

A passagem grava **duas coisas**: o registro de matrícula do ano novo, e o
cadastro do aluno apontando para a turma nova. O cadastro é o que a
chamada, o diário e o lançamento de nota enxergam — por isso a tela avisa
que a partir dali o aluno está no ano novo. O boletim, as notas e a ata do
ano anterior continuam de lá, pelo registro daquele ano.

> A **série** nasce vazia no registro novo, em vez de repetir a do ano
> anterior: repetida, ela estaria errada em todo aluno promovido.

## As telas e os documentos seguem o ano

Seguem o seletor, com turma e situação daquele ano:

| Onde | O que muda |
| --- | --- |
| `Alunos` | quem cursou o ano, na turma e com a situação do ano |
| `Turmas` | as turmas do ano, e quantos alunos ativos cada uma teve |
| `Responsáveis` | quem tem filho matriculado no ano |
| `Nova turma` | nasce no ano do seletor (editável, para montar 2028 em 2026) |
| `Situação das matrículas` | a lista a mudar é a do ano, e o cabeçalho diz qual |
| Atas (matrículas, ativos, cancelados, concluídos, transferidos) | o documento que a escola assina |
| Planilhão | fica ao lado da lista, com os mesmos filtros |

Em `Turmas`, a tela mostrava todos os anos de uma vez, com `EM1A` repetida
uma vez por ano: dava para clicar na de 2026 achando que era a de 2027 e
lançar nota no ano errado. A coluna `ALUNOS` conta pelo **registro de
matrícula daquele ano**, pelo mesmo critério da lista de alunos — o número
da turma bate com a lista que ela abre.

`Responsáveis` segue o ano **pelo filho**: responsável não pertence a ano
nenhum, o vínculo dele é com o aluno, e é o aluno que tem matrícula de ano.
Em 2027 sem aluno nenhum a tela mostrava os 120 responsáveis de 2026 sob o
título de 2027, e a secretaria concluía que os alunos já tinham entrado.
Quem é aluno do ano sai de `alunosDoAno`, a **mesma** função da lista de
Alunos — duas respostas para a mesma pergunta é como as duas telas acabam
discordando.

Responsável **sem filho vinculado** aparece em qualquer ano. Ele não é de
ano nenhum, e escondê-lo o tornaria inalcançável, além de deixar o filtro
"sem filho" permanentemente vazio — que é justamente o filtro para
encontrá-lo.

**A chamada, o diário e o lançamento de nota continuam no cadastro**, de
propósito: eles são sobre o dia de hoje, e é o cadastro que diz em que
turma o aluno está agora. É a mesma decisão que a passagem de alunos
registra, gravando as duas coisas.

Ano aberto e ainda sem ninguém é o estado normal de quem acabou de copiar
a estrutura: as duas telas dizem qual é o próximo passo, em vez de deixar a
secretaria concluir que perdeu os alunos.

`Nova turma` trazia o ano do **relógio**, não o do seletor. Quem estava em
2027 em dezembro de 2026 criava uma turma de 2026 sem nada na tela
contradizer, e o erro só aparecia depois, como turma sobrando no ano
anterior. O campo continua editável — montar 2028 em 2026 é legítimo —, e a
tela diz de que ano ele vem.

### Abrir o ano turma a turma

Copiar a estrutura inteira é o caminho rápido, não o único. Quem prefere ir
devagar cria uma turma de cada vez em `Turmas › Nova turma`, com o seletor
no ano novo, e passa só a turma de origem que quiser — a fase 2 é turma a
turma, e **"Escolher quem passa"** abre os nomes com uma caixa cada.
Desmarcar deixa o aluno no ano base, e ele continua lá para uma passagem
depois: a fase 2 é idempotente e só oferece quem ainda não tem matrícula no
ano novo.

Turma criada com o código errado se apaga pela própria ficha dela, em
`Turmas › a turma › Apagar`. Não há "renomear": o código é parte do id
(`2027-EM1A`), e trocá-lo é criar a certa e apagar esta. **Só some turma
vazia** — a verificação é a mesma do script de apagar o ano, por turma:
varre todas as coleções atrás de `turmaId` e `turmaIds`, e recusa dizendo
o que encontrou ("A turma tem 16 matrículas, 462 notas e 4 boletins").
Os vínculos de professor somem junto, porque turma e vínculo nascem no
mesmo ato da cópia e sem a turma o vínculo não quer dizer nada.

O alerta vermelho de estrutura incompleta vai aparecer enquanto o ano novo
tiver menos turmas que o base. Nesse fluxo ele é esperado, e por isso
avisa em vez de travar: ele existe para quem copiou a estrutura pela
metade sem perceber, não para quem escolheu ir assim.

## O que ainda não segue o ano

- **O painel da tela inicial** acerta o que vem de turma — chamada do dia,
  turmas sem grade. **Aluno e financeiro não**: `cobrancas` não tem ano
  letivo, e os indicadores de aluno ainda leem o cadastro inteiro.
- **A ficha do aluno** mostra a situação do cadastro, que é a de hoje. É o
  certo para ela: a ficha é o retrato atual da pessoa, não o do ano. Quem
  quer o ano abre a lista ou a ata com o seletor nele.
