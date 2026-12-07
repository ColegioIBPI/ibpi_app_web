# Configurações do ano letivo

O que se monta em janeiro, **na ordem em que se monta**:

```
1. Cursos  →  2. Turmas  →  3. Disciplinas  →  4. Professores  →  5. Vínculos  →  6. Critérios
```

Essa ordem é a informação principal da tela. Quem chega sem saber por onde
começar erra justamente a sequência: cria turma antes de o curso existir, ou
aloca professor em disciplina que ninguém cadastrou.

**Turmas, Disciplinas e Professores continuam no menu lateral.** Quem
trabalha nelas todo dia não deveria passar por "Configurações" para abrir
uma lista. Aqui elas aparecem reunidas, não mudadas de lugar.

---

## 1. Cursos

`cursos/{codigo}` — era uma lista fixa no código, virou cadastro. A lista é
do colégio, não do sistema: abrir um curso livre ou um técnico não pode
depender de alguém mexer no código e publicar.

### O cadastro nasceu sem migração

**Os ids dos quatro primeiros são exatamente os códigos que já existiam**
(`medio`, `fundamental`, `eja-medio`, `eja-fundamental`). Por isso todo
aluno, turma, boletim e aviso já gravado aponta para um curso válido sem que
nenhum documento precisasse ser tocado.

> Conferido contra o banco real: 73 alunos e 10 turmas, nenhum órfão.

### A lista soma; não escolhe entre cadastro e padrão

**O defeito que a escola relatou:** "ao criar um novo curso
Personalizado, os outros cursos sumiram da listagem".

`listarCursos` caía no padrão do código **só com a coleção vazia** —
tudo ou nada. O primeiro curso próprio que alguém criasse fazia os
quatro desaparecerem de uma vez, da tela e de **todos os seletores**.

E não era só a tela. `features/turmas/actions/salvar.ts` confere o curso
da turma contra esta lista, então salvar qualquer turma de Ensino Médio
passava a responder *"o curso medio não existe no cadastro"* — o estrago
aparecia longe de onde foi causado.

Hoje a lista é a **soma**: o que está gravado, mais o que o sistema usa e
ainda não foi gravado (`comCursosDoSistema`). O cadastro manda no que é
dele — curso renomeado continua renomeado, curso encerrado continua
encerrado, e nenhum deles volta como padrão.

Cada item carrega `gravado`. É ele que:

- **trava renomear e encerrar linha a linha** — não há documento para
  gravar; antes a trava era da tela inteira, e o curso próprio ficava
  travado junto;
- **oferece gravar**, nomeando os que faltam em vez de dizer "estes
  quatro": depois que parte deles é gravada, "quatro" vira mentira.

> A oferta dependia da mesma pergunta errada (`cadastro.empty`), então
> quem caía no defeito também **perdia o caminho de volta**. Era o estado
> do colégio: um curso "Personalizado", nenhum dos quatro, e o seletor do
> critério de avaliação sem nada para oferecer.

### O campo continua se chamando `segmento`

Nos documentos, o curso é gravado em `segmento`. Renomear traria um sinônimo
e **quebraria `docs/app-mobile.md`**, que é contrato publicado com a equipe
do aplicativo. "Curso" é como o colégio chama; `segmento` é como está
gravado. São a mesma coisa.

### O código sai do nome e nunca muda

`Curso Livre de Redação` → `curso-livre-de-redacao`. Gerado, e não digitado,
porque vira **id de documento**: um espaço ou uma barra quebrariam o caminho,
e um acento faria o mesmo curso ter dois códigos conforme quem digitou.

E não muda na edição: é a chave que aluno, turma e boletim guardam. Trocá-la
deixaria todos apontando para um curso que não existe, e o estrago
apareceria no boletim de quem já estava matriculado.

### Não existe apagar, existe encerrar

Aluno formado, boletim e recibo antigos apontam para o curso. Sumir com ele
deixaria o histórico sem nome de curso — exatamente o documento que alguém
pede anos depois. Curso encerrado some dos seletores e continua existindo.

No formulário da turma, um curso encerrado **continua aparecendo** se for o
curso daquela turma; sem isso o seletor abriria em outro curso e salvar
trocaria o curso da turma sem ninguém pedir.

### Disciplina, ao contrário, pode ser apagada

`Disciplinas › a disciplina › Apagar`. A diferença com o curso não é de
princípio: é que o cadastro de disciplinas **veio da migração do Access com
lixo dentro** — `artes-p-texto` e `artes-prod-txt`, `biologia-fisica` e
`biologia-quimica`, dezenas que nunca foram usadas. Encerrar cada uma
deixaria a lista longa para sempre, e ninguém monta grade olhando quarenta
nomes mortos. Cursos são cinco.

A trava é a que protege o histórico: **só some disciplina que nunca foi
usada**. Qualquer nota, aula no diário, boletim ou solicitação e a resposta
é não, dizendo o que encontrou ("A disciplina tem 2 aulas no diário, 105
notas e 1 boletim manual").

A busca é diferente da das turmas, e é o que torna esta regra delicada. A
disciplina aparece **dentro de arrays**: o boletim guarda uma linha por
disciplina em `disciplinas[]`, e as dependências vivem em `dependencias[]`.
Nenhuma consulta do Firestore enxerga lá dentro. Perguntar só pelos campos
do topo responderia "não há nada" para uma disciplina presente em sessenta
boletins, e apagá-la deixaria cada um com uma linha apontando para uma
matéria que não existe. Por isso a varredura **lê os documentos e procura
em profundidade** (`citaDisciplina`), ao custo de ~1,5s por clique — uma
ação rara, com confirmação, contra um erro que seria silencioso.

A **auditoria nunca conta**, nem aqui nem nas turmas. Ela cita a disciplina
porque registrou quem a criou; contá-la impediria apagar tudo que já foi
salvo uma vez. O registro sobrevive ao apagar de propósito: é como se sabe,
meses depois, que aquela matéria existiu e quem a removeu.

Os vínculos de professor somem junto, como nas turmas: sem a disciplina, o
vínculo diz que alguém dá uma matéria que não existe.

### A proteção que mudou de lugar

`segmentoSchema` era `z.enum` e recusava código inventado. Deixou de ser,
porque um enum recusaria no banco o curso que a secretaria acabou de criar
na tela.

A conferência não sumiu: **`salvarTurma` verifica que o curso existe no
cadastro**. É no servidor, e não no formulário — o seletor já só mostra
cursos válidos, mas seletor é conveniência, não garantia.

E `rotuloDoCurso()` nunca devolve vazio: cadastro → rótulos antigos →
o próprio código. Indexar o objeto fixo com um código desconhecido devolvia
`undefined`, e o boletim imprimiria "Curso: " sem ninguém ver.

---

## 2. Vínculos

Quem leciona qual disciplina em qual turma — a mesma `alocacoes` que já era
preenchida na ficha do professor, **vista pela turma**.

As duas telas existem porque são duas perguntas. Na ficha do professor:
"em que turmas o Juarez dá aula?". Aqui: "esta turma já tem professor em
todas as disciplinas?". A primeira se responde um professor por vez; a
segunda, só olhando a turma inteira — que é a pergunta de janeiro.

**As ações são as mesmas** (`alocarProfessor`, `removerAlocacao`). Duas
gravações do mesmo vínculo é como as duas telas passam a discordar sobre o
que é duplicata.

Disciplina já vinculada sai da lista de opções: a ação recusaria a
duplicata, e oferecer o que vai ser recusado é convidar ao erro.

> É este vínculo que define **o que o professor enxerga**. Turma sem
> vínculo é turma que nenhum professor acessa.

### Trocar o professor no meio do ano

Pergunta da escola, e a resposta tem uma exceção que vale escrever.

**Quase nada se perde, porque quase nada é do professor.** Nota, chamada
do dia e ocorrência são identificadas pela turma e pela disciplina:

```
nota:     {ano}-t{trimestre}-{matrícula}-{disciplina}
```

O professor não entra na chave. O novo abre a tela de notas e encontra
tudo o que o anterior lançou — não há importação nem passo manual.

**A exceção é o diário de classe**, porque o id dele é o da alocação, e o
da alocação inclui o professor:

```
alocação: {ano}-{professor}-{turma}-{disciplina}
diário:   {alocação}-t{trimestre}
```

Professor novo, alocação nova, **diário novo e em branco**.

O diário velho nunca foi apagado — `removerAlocacao` **desativa** em vez
de excluir, justamente para o histórico não ficar órfão. Mas a lista de
diários só mostra alocação ativa, então ele sumia da tela: estava no
banco e ninguém achava.

Hoje o diário da alocação nova mostra, embaixo e fechado, o bloco
**"Diário anterior"** — as aulas do colega, com data, conteúdo e número
de faltas, em leitura. Ver `features/diario/domain/anterior.ts`.

Três decisões dele:

- **Não filtra por `ativa`.** Na passagem de bastão as duas alocações
  convivem ativas por um tempo, e é aí que o professor novo mais precisa
  ler — ele não consegue abrir a alocação do colega nem enquanto ela vale.
- **A autorização é herdada.** A função recebe a alocação que a pessoa já
  abriu legitimamente, nunca um id da URL, e só devolve diários do mesmo
  ano, turma e disciplina.
- **Só o resumo, não a chamada.** Reabrir a chamada de quem saiu não é o
  caso de uso — e a falta continua valendo para o aluno de qualquer
  forma, porque a frequência por disciplina soma **todos** os diários da
  turma, inclusive os das alocações desativadas.

### A troca é uma ação só

**Trocar professor**, na linha do vínculo. Era feito à mão em dois passos
— vincular o novo, desvincular o antigo —, e a **ordem importava**: ao
contrário, a disciplina saía da grade e sumia do boletim até o vínculo
novo entrar. Nada se perdia, mas assustava, e documentar a ordem certa
resolve menos que não exigir ordem nenhuma.

`trocarProfessor` faz as duas gravações **no mesmo lote**, e por isso
monta a auditoria à mão com `corpoDaAuditoria` em vez de chamar
`gravarComAuditoria` duas vezes: cada chamada commitaria o seu lote, e
uma falha entre elas deixaria a turma com dois professores ativos ou com
nenhum.

A propagação de escopo vem depois do commit, e **o professor que sai vem
primeiro** — das duas, é a que tem consequência de acesso.

O professor novo pode já ter uma alocação desativada ali: é a troca de
volta, ou quem deu a disciplina no primeiro trimestre e a retoma no
terceiro. Nesse caso ela é **reativada**, e o diário dele volta a ser o
corrente — que é o certo.

A recusa é do domínio (`domain/troca.ts`), e são quatro: vínculo já
removido, professor inexistente, professor inativo no cadastro, e o
mesmo professor que já está lá. A lista da tela já exclui o último — a
ação recusaria, e oferecer o que vai ser recusado é convidar ao erro.

> **Desvincular continua existindo**, e não é o mesmo: disciplina pode
> ficar sem professor por um tempo, e aí não há para quem passar.

---

## 3. Critérios de avaliação

`criteriosDeAvaliacao/{ano}` ou `{ano}-{curso}`.

### É documento publicado, não parâmetro de cálculo

**O boletim continua sendo calculado por
`features/notas/domain/calculo.ts`**, em funções puras com teste para cada
caso — ver [avaliacao.md](avaliacao.md).

Ligar o cálculo a um documento editável faria o boletim de um aluno **mudar
de resultado porque alguém salvou uma tela**, e boletim já fechado não pode
mudar de ideia.

O que este cadastro resolve é outro problema, e é real: hoje o critério só
existe no papel e na cabeça da coordenação, e cada família pergunta por
telefone.

### O formulário nasce preenchido com o que o sistema calcula

`CRITERIO_PADRAO` vem de `docs/avaliacao.md`. Começar em branco convidaria a
publicar um critério que contradiz a conta por distração de quem digitou — e
a família leria uma regra que o boletim não segue.

O peso de cada avaliação é **texto** ("1/3 da média"), não número: um número
ali daria a impressão de que entra em alguma conta.

### Onde a família lê

### Quem lê, e onde

| Quem | Onde | Rascunho? |
| --- | --- | --- |
| Família | boletim e Informações úteis | não |
| Professor | tela de lançamento de notas | **sim**, marcado |
| Coordenação, secretaria | Configurações | sim, é lá que edita |

O **professor não alcança Configurações** — ela exige `cadastros:
gerenciar`, que ele não tem. Sem a visão de leitura no lançamento de notas,
a regra que ele aplica existiria só no boletim da família.

Ele vê o rascunho, e **marcado como tal**: a coordenação discute o critério
com quem vai aplicá-lo, mas um professor que tomasse um texto em discussão
por regra vigente explicaria à turma uma avaliação que ainda pode mudar.

Em **dois lugares, com papéis diferentes**, do lado da família.

No **boletim**, abaixo das notas, e **imprime junto**: a pergunta "como essa
média foi calculada?" aparece com o boletim na mão, e a resposta numa outra
tela não chega a quem imprimiu o papel.

Em **Informações úteis**, como consulta de quem foi procurar — fora da época
de boletim, ao lado do calendário e dos horários. Lá ele vem **depois** do
material do colégio: ali é consulta, não resposta a uma pergunta recém-feita.

Um critério por boletim, e não um por página: filhos em cursos diferentes
podem ter critérios diferentes, e mostrar o de um ao lado do boletim do
outro seria pior que não mostrar nada.

Em Informações úteis não há aluno selecionado, então os critérios dos filhos
são **agrupados**: irmãos sob a mesma regra viram um bloco só — repetir o
texto por filho encheria a tela — e o curso só é dito quando há mais de um
critério, porque com um só o rótulo é ruído.

E o "nada publicado por enquanto" dessa tela passou a contar o critério: com
ele visível, dizer que não há nada desmentiria o que está logo abaixo.

O resumo no cabeçalho da página também sai do critério publicado. Antes era
uma frase fixa no código, que só mudaria no dia em que alguém lembrasse de
editá-la.

### Um por ano, e rascunho não vaza

O critério de 2026 não substitui o de 2025: boletim fechado continua valendo
pelo critério do ano dele.

Enquanto `publicado` é `false`, **só a equipe lê** — critério costuma ser
discutido antes de virar comunicado, e um rascunho visível à família é pior
que nenhum. A regra do Firestore verifica o campo, não só o perfil.

---

## 4. Quem acessa

Secretaria, coordenação e administração — `cadastros: gerenciar`, o mesmo
dono de Turmas e Disciplinas. O financeiro lê cadastro mas não o gerencia,
então **não vê Configurações**.

Os cursos são lidos por **qualquer pessoa autenticada**, como as turmas: o
nome do curso aparece na ficha, no boletim e no recibo.

---

## 5. Pendências

- **Salas** não entraram no roteiro; hoje são escolhidas no cadastro da
  turma e não têm tela própria.
- **Dias e horários de aula** (`diasDeAula`) continuam sem tela.
- **Copiar a estrutura de um ano para o seguinte** — hoje turmas e vínculos
  de janeiro são recriados à mão.
- **Copiar o critério de um ano para o seguinte** — hoje recomeça do
  padrão do código.
