# Modelo de dados

Todas as coleções do Firestore, os campos de cada uma e de onde vieram.

A declaração está em [`src/core/modelo/`](../src/core/modelo), em **Zod**: os
tipos TypeScript saem por inferência do mesmo esquema que valida o
formulário e a Server Action. Uma declaração só — duas seriam a forma mais
rápida de a tela passar a aceitar o que o banco recusa.

```ts
import { alunoSchema, COLECOES, type Aluno } from "@/core/modelo";
```

## Situação das coleções

| Coleção                  | Registros | Origem                             |
| ------------------------ | --------- | ---------------------------------- |
| `users`                  | 1         | Criada pelo sistema                |
| `alunos`                 | 73        | `Tabela_Aluno`                     |
| `responsaveis`           | 118       | Colunas de responsável do aluno    |
| `turmas`                 | 10        | Derivada do cadastro + planilha    |
| `matriculas`             | 73        | Derivada do cadastro               |
| `disciplinas`            | 46        | `Disciplina` + 3 do boletim        |
| `salas`                  | 10        | `Salas`                            |
| `cobrancas`              | 847       | `Tabela_pagamento`                 |
| `contratos`              | 274       | `Fatos`                            |
| `professores`            | —         | `Professores` (vazia no Access)    |
| `alocacoes`              | —         | Não existia; só no diário impresso |
| `diasDeAula`             | —         | `Dias de Aulas` (vazia)            |
| `frequenciaDiaria`       | —         | `CONTROLE DE FALTAS.xlsx`          |
| `diarioClasse`           | —         | `PAUTA DE CONTEÚDO` (PDF)          |
| `ocorrencias`            | —         | `CONTROLE DE FALTAS.xlsx`          |
| `notas` · `boletins`     | —         | `MODELO DE BOLETIM.xlsx`           |
| `planosDePagamento`      | —         | Não existia; criada no Portal      |
| `documentosSolicitaveis` | —         | Não existia; criada no Portal      |
| `solicitacoes`           | —         | Não existia; criada no Portal      |
| `anotacoesFinanceiras`   | —         | Não existia; criada no Portal      |
| `avisos`                 | —         | Não existia; criada no Portal      |
| `informacoes`            | —         | Não existia; criada no Portal      |
| `auditoria`              | —         | `log` do Access (vazia)            |

As coleções sem registro **já estão modeladas**, com os campos espelhando a
tabela ou planilha de origem. Firestore não tem esquema no servidor: a
coleção passa a existir na primeira gravação, e é o Zod que garante a forma.

---

## Coleções com dado migrado

### `alunos/{matricula}`

Os ~100 campos da `Tabela_Aluno` reorganizados em blocos. A matrícula é o id
do documento — é a chave do histórico escolar inteiro e não muda.

| Bloco         | Campos                                                                                                                                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Identificação | `matricula` · `nome` · `nomeParaBusca` · `dataNascimento` · `cpf` · `ativo`                                                                                                                                        |
| Matrícula     | `turmaId` · `turmaCodigo` · `segmento` · `serie` · `turno` · `dataMatricula`                                                                                                                                       |
| `contato`     | `emails[]` · `telefones[]` (E.164) · `endereco{ logradouro, complemento, bairro, cidade, uf, cep }`                                                                                                                |
| `filiacao`    | `mae` · `pai`                                                                                                                                                                                                      |
| `documentos`  | `identidade` · `orgaoEmissor` · `ufEmissor` · `dataEmissao` · `certidaoTermo` · `certidaoFolha` · `certidaoLivro` · `cartorio` · `ufCartorio` · `codigoINEP` · `nacionalidade` · `naturalidade` · `ufNaturalidade` |
| Outros        | `fotoPath` · `fotoAtualizadaEm` · `observacoes` · `origem` · `migradoEm`                                                                                                                                           |

`nomeParaBusca` guarda o nome sem acento e em maiúsculas. O Firestore não tem
busca textual, e é esse campo que permite achar "Cauã" digitando "caua".

`ativo: false` é o ex-aluno: sai das listagens, mas o histórico permanece —
documento escolar não se apaga.

**Situação da matrícula.** `situacaoMatricula` (ativa · cancelada ·
concluída · transferida · abandono) e `dataDaSituacao`.

O Access guardava só `ativo` e um texto livre, e por isso o sistema sabia
que o aluno não estava mais na escola sem saber **por quê** nem **desde
quando** — que é o que a secretaria precisa ao emitir declaração ou
responder ao Censo.

`ativo` continua existindo porque metade do sistema consulta
`where("ativo", "==", true)`, mas **deriva da situação** na gravação, nunca
é editado à mão. Guardar os dois independentes é como um aluno transferido
continua aparecendo na chamada.

Com matrícula **ativa**, `dataDaSituacao` é a própria data de matrícula —
pedir para digitar a mesma data duas vezes é pedir para as duas divergirem.
Encerrada sem data informada, fica nula: inventar a data do cancelamento é
inventar um fato sobre o aluno.

Os 73 cadastros migrados foram convertidos (`npm run alunos:situacao`): 62
ativas e 11 canceladas. A dedução de `ativo` continua no código para o caso
de um cadastro antigo reaparecer, mas no banco todos já têm o campo.

> O campo `statusOriginal`, com o texto livre do Access, **foi removido**.
> Conferidos os 73, ele só dizia "Ativo" ou "Cancelado" — a mesma
> informação de `ativo`, e um campo que repete outro é um campo que um dia
> diverge dele. A conferência achou exatamente uma divergência, e ela era
> uma edição feita no Portal **depois** da carga: ali quem vale é a edição.

### `responsaveis/{id}`

No Access o responsável vivia em colunas do aluno, o que duplicava a mesma
pessoa entre irmãos. Aqui é entidade própria, com `alunosVinculados[]` —
relação muitos-para-muitos.

`nome` · `parentesco` · `email` · `telefone` · `cpf` · `alunosVinculados[]` ·
`uid` · `ativo`

O `uid` só é preenchido quando a secretaria cria a conta de acesso. E é o
`alunosVinculados` que define o escopo do responsável nas Security Rules.

**Tipo e endereço.** `tipo` (acadêmico · financeiro · ambos) e `endereco`.

A distinção de tipo existe porque as duas conversas são diferentes: boletim
e ocorrência vão para quem acompanha o estudo; mensalidade vai para quem
paga. Numa família separada muitas vezes não é a mesma pessoa, e mandar
cobrança para quem não paga é o tipo de erro que a escola leva meses para
descobrir.

O endereço é **cópia**, e não ponteiro para o do aluno — o formulário
oferece copiar, mas guardar a cópia é o que permite ao responsável mudar de
casa sem mexer no cadastro do filho. Tem `default` porque os 118
responsáveis vindos do Access não têm o campo.

### `boletos/{matricula}`

`matricula` · `arquivo{path,nome,tipo,tamanho}` · `observacoes` ·
`atualizadoPorNome`

O boleto do aluno, em PDF. **Um por aluno**: o id do documento é a
matrícula, então enviar outro substitui. A regra é estrutural, e não uma
validação que alguém pode esquecer — e é a certa, porque é o boleto atual
que a família precisa; uma lista de antigos só criaria a dúvida de qual
pagar.

O arquivo novo é gravado **antes** de o antigo sair. Apagar primeiro
deixaria a família sem boleto nenhum se o envio falhasse no meio.

**Só PDF.** Foto de boleto corta a linha digitável e o código de barras
fotografado não lê no caixa: aceitar imagem seria aceitar um arquivo que
falha na hora de pagar.

Sem URL pública, como a foto e o comprovante — um boleto traz nome, valor e
linha digitável. Sai por `/api/alunos/{matricula}/boleto`, com
`Content-Disposition: attachment`, porque boleto é para baixar e levar ao
banco.

Lê quem lê o extrato: a família daquele aluno, a secretaria, a coordenação
e o financeiro. **O aluno não** — mensalidade é assunto de quem paga.

### `credenciais/{matricula}`

`matricula` · `ibpiOnline{usuario,senha}` · `plural{usuario,senha}` ·
`observacoes` · `atualizadoPorNome`

Os acessos do aluno às plataformas do colégio. O colégio cria essas contas
e a família as esquece; hoje a resposta é um telefonema para a secretaria.

**A senha fica em texto, por decisão do colégio.** Quem obtiver acesso
indevido ao banco obtém as credenciais de todos os alunos de uma vez. O que
limita o estrago é a regra de leitura — família daquele aluno, secretaria,
coordenação e administração. **Professor e financeiro não leem**: são
equipe, mas senha de plataforma não é assunto de quem dá aula nem de quem
cuida do caixa.

É coleção separada de `alunos` por causa disso: a regra decide por documento
e nunca por campo, e juntos seria preciso escolher entre o professor ler a
senha ou não ler a turma.

> A lista de quem lê existe em dois lugares — `firestore.rules` e
> `features/alunos/services/credenciais.server.ts`. Elas **têm de bater**;
> uma verificação contra o banco já pegou as duas divergindo.

**A senha do Meu IBPI não está aqui, e não é omissão.** Ela é a senha do
Firebase Auth, que guarda só um hash: ninguém consegue lê-la — nem o
colégio, nem o Google. Guardar uma cópia em texto criaria uma segunda senha
que o sistema nunca confere e que envelhece na primeira vez que a família a
trocar. A tela mostra o **e-mail de acesso** e aponta para "Esqueci minha
senha".

### `recibos/{serie-numero}` e `seriesDeRecibo/{serie}`

`serie` · `numero` · `status` · `emissorUid` · `emissorNome` · `emitidoEm` ·
`aluno{matricula,nome,curso,serie}` · `itens[]` · `observacoes` ·
`cancelamento{em,porNome,motivo}`

O recibo que a família leva embora. **Imutável depois de emitido** — errou,
cancela com motivo e emite outro.

O id é a série e o número (`A-000042`), determinístico de propósito: com id
gerado pelo Firestore, duas emissões simultâneas criariam dois recibos nº 42
e ninguém saberia. O número sai de `seriesDeRecibo/{serie}.proximoNumero`,
lido e incrementado **em transação**.

Os dados do aluno são **cópia**, não ponteiro: a 2ª via precisa sair igual à
1ª, mesmo que o aluno mude de série no ano seguinte.

O **total não é gravado**, é somado na leitura — em centavos.

Um item pode apontar para a parcela que quita (`itens[].cobrancaId`), e aí a
emissão dá baixa nela na mesma transação; a parcela guarda o caminho de
volta em `cobrancas.reciboId`. Os dois lados existem porque o Firestore não
consulta campo dentro de array de mapas.

Os vocabulários de serviço e de forma de pagamento são **próprios**, maiores
que os de `cobrancas`. A razão está em [recibos.md](recibos.md), seção 4.

### `entregaDeDocumentos/{matricula}`

`matricula` · `itens{<documento>:{entregue,em,porNome}}` · `pastaDoDrive` ·
`observacoes`

A conferência dos documentos que a **família entrega** na matrícula — a
lista que hoje a secretaria risca no papel.

Não se confunde com `documentosSolicitaveis`, que é o caminho contrário: lá
é o que a **escola emite** a pedido da família.

**A lista é fixa**, nove itens no código e não um catálogo que alguém
cadastra: são os documentos exigidos de todo aluno. Virar cadastro abriria a
porta para cada ano ter uma lista diferente, e aí a conferência de um aluno
não poderia mais ser comparada com a de outro.

| Documento                                  |            |
| ------------------------------------------ | ---------- |
| Histórico Escolar Original                 | exigido    |
| Cópia Certidão de Nascimento               | exigido    |
| Cópia RG Aluno                             | exigido    |
| Cópia CPF Aluno                            | exigido    |
| Tipo Sanguíneo                             | exigido    |
| Cópia do RG do Responsável Financeiro      | exigido    |
| Cópia do CPF do Responsável Financeiro     | exigido    |
| Comprovante de Residência do Responsável   | exigido    |
| Laudo Médico                               | **quando houver** |

O laudo é opcional de propósito: exigi-lo de todos faria a lista nunca
fechar, e uma pendência que nunca sai ensina a secretaria a ignorar o aviso.
Por isso `completo` olha só os oito exigidos.

**Guarda o mapa inteiro, não a lista do que foi entregue.** É o que permite
responder "quando a mãe trouxe o histórico" — a pergunta que aparece
justamente quando alguém diz que já entregou. Cada marcação registra
`em` e `porNome`; desmarcar limpa os dois, porque manter a data antiga
afirmaria uma entrega que a própria marcação nega.

`itens` é `partialRecord` e não `record`: aluno recém-cadastrado não tem
marcação nenhuma, e `record` com chave de enum exigiria as nove.

Cada clique grava sozinho, sem botão "salvar" — a conferência acontece com a
família no balcão, e um formulário que só persiste no fim perderia a
marcação de quem foi interrompido no meio do atendimento.

**Lê só a escola, e nem a escola inteira:** secretaria, coordenação e
administração. O **professor não** — "Laudo Médico entregue" é informação de
saúde, e quem dá aula não precisa dela. O **financeiro também não**:
documento de matrícula não é caixa. E a **família não lê**, por ora; mostrar
a lista no aplicativo é desejável, mas transformaria a conferência interna
em cobrança automática, e essa é uma decisão da secretaria, não um efeito
colateral de uma regra.

Coleção separada de `alunos` pela mesma razão de `credenciais`: a regra
decide por documento e nunca por campo.

#### A pasta do aluno no Drive

`pastaDoDrive` guarda **só o id** da pasta no Drive do colégio
(`suporte2@colegioibpi.com.br`), com as três subpastas que a escola já usa:
Documentos Pessoais, Laudos e Declarações. A tela mostra um botão que abre a
pasta.

**É um link, e não um explorador dentro do Portal.** Listar os arquivos aqui
exigiria uma conta de serviço com delegação no Workspace — uma chave que
abre o Drive inteiro da conta — para reconstruir uma listagem que o Drive já
faz e que a secretaria já acessa.

**O id, e não o link inteiro**, por causa do `/u/4/` que aparece no endereço
copiado: esse número é o índice da conta Google **de quem copiou**. Salvo
como veio, mandaria quem tem o `suporte2@` em outra posição para a conta
errada, e o Drive responderia "você não tem acesso" a uma pasta que a pessoa
abre todo dia. A URL é montada de novo como `/drive/folders/{id}`, deixando
o Google escolher a conta.

Também não se deriva do nome da pasta ("matrícula + nome completo"): o nome
do aluno muda no cadastro e o da pasta não muda junto, e o link quebraria
sem aviso. A secretaria cola o endereço uma vez por aluno.

> A montagem do documento passa por `baseDaEntrega` justamente por causa
> deste campo: a gravação é `merge` sobre um documento validado, e o schema
> preenche o ausente com o padrão — montar só o pedaço alterado faria
> salvar uma observação apagar a pasta, em silêncio.

### `cursos/{codigo}`

`codigo` · `nome` · `sigla` · `ordem` · `ativo`

Os cursos do colégio. Era lista fixa no código; virou cadastro porque a
lista é do colégio, não do sistema.

**Os ids dos quatro primeiros são os códigos que já existiam**, então o
cadastro nasceu sem migração: aluno, turma, boletim e aviso já gravados
apontam para um curso válido. Nos documentos o campo continua se chamando
`segmento` — renomear quebraria `docs/app-mobile.md`, contrato publicado com
a equipe do aplicativo.

Curso não se apaga, se encerra: histórico de aluno formado aponta para ele.
Detalhes em [configuracoes.md](configuracoes.md).

### `criteriosDeAvaliacao/{ano}` ou `{ano}-{curso}`

`anoLetivo` · `cursoCodigo` · `periodos` · `nomeDoPeriodo` · `avaliacoes[]` ·
`mediaMinima` · `frequenciaMinima` · `comoSeCalcula` · `publicado`

O critério **como documento publicado**, não como parâmetro de cálculo: o
boletim continua sendo calculado por `features/notas/domain/calculo.ts`.
Ligar a conta a um documento editável faria boletim já fechado mudar de
resultado porque alguém salvou uma tela.

Rascunho (`publicado: false`) só a equipe lê.

> **Liberação do boletim.** `boletins.liberacoes` guarda, por trimestre,
> quem liberou e quando; `notas.liberado` repete a decisão como booleano
> para a Security Rule. Escritos no mesmo lote. Ausente = não liberada.
> Ver [avaliacao.md](avaliacao.md), seção 1b.

### `turmas/{ano-codigo}`

`codigo` (`EM1A`, `E.J.A. EM`) · `anoLetivo` · `segmento` · `turno` ·
`salaId` · `ativa`

O id inclui o ano (`2026-EM1A`) porque a turma é de um ano letivo.

### `matriculas/{ano-matricula}`

Vínculo aluno × turma × ano, separado do cadastro porque o aluno muda de
turma todo ano e o histórico precisa sobreviver.

`matricula` · `nome` · `anoLetivo` · `turmaId` · `turmaCodigo` · `segmento` ·
`serie` · `turno` · `situacao` (`ativa` · `cancelada` · `transferida` ·
`concluida`)

### `disciplinas/{slug}` · `salas/{slug}`

`nome` · `sigla` · `ordem` · `ativa`. As disciplinas guardam ainda
`grafiasOriginais[]`, com as formas que existiam antes da consolidação
(`PORTUGUES/LITERATURA` × `PORTUGUÊS/LITERATURA`).

`ordem` é a posição no boletim — a sequência pedagógica do colégio, não a
alfabética. Os valores vão de 10 em 10 para caber uma disciplina nova entre
duas existentes sem renumerar todas; quem não tem ordem cai no fim.

### `cobrancas/{id}` e `contratos/{id}`

Espelham `Tabela_pagamento` e `Fatos`. Ver [`docs/migracao.md`](migracao.md)
para a composição do id, que precisou de um distintivo.

**Cobrança** — a parcela: `matricula` · `vencimento` · `tipo` · `parcela` ·
`totalDeParcelas` · `valor` · `valorPago` · `dataPagamento` ·
`formaDePagamento` · `confirmado` · `emitidaPeloBanco` ·
`emitidaPeloColegio` · `banco` · `recibo` · `observacoes` · `baixadoPor`

`tipo` é a descrição do pagamento (taxa de matrícula · taxa de material ·
mensalidade · reclassificação · dependências · extras · outros) e
`formaDePagamento` é como a família pagou (PIX · dinheiro · boleto · link de
pagamento · cartão de débito · cartão de crédito). Nas 847 parcelas migradas
os dois são **ausentes**: o Access guardava só valor e vencimento, e
preencher um padrão inventaria dado que ninguém conferiu.

**Não há campo de situação.** "Vencida" é uma conclusão sobre hoje: gravada,
ela envelhece — uma parcela salva como "em aberto" em abril continuaria assim
em dezembro. O documento guarda os fatos, e `situacaoDaCobranca()` conclui na
leitura (ver [`financeiro.md`](financeiro.md)).

`confirmado` é a conferência de quem cuida do caixa. **Ausente conta como
confirmado**, porque é o estado das parcelas migradas, que já vieram
quitadas; só o `false` explícito segura a parcela em "a confirmar".

**Contrato** — o item contratado do ano: `matricula` · `data` · `tipo`
(anuidade · matrícula · taxa-material · dependência · reclassificação) ·
`valor` · `parcelas` · `plano` · `descricao`

`descricao` mantém o texto original do Access (`12XR$1.923,00 Plano Cartão`).
Nenhuma interpretação de campo livre é confiável o bastante para apagar a
origem.

### `planosDePagamento/{matricula}`

`matricula` · `texto` · `atualizadoPorNome` · `atualizadoEm` ·
`atualizadoPor`

O que foi acordado no ato da matrícula, em texto livre. Um documento por
aluno — o id é a matrícula, porque o plano é do aluno e não um registro que
se acumula; o histórico do que mudou fica na auditoria.

**O responsável lê o do próprio filho** — é a condição que ele negociou. A
regra usa o **id** do documento (`ehFilho(matricula)`), e não um campo dentro
dele: assim o acesso não depende de `matricula` estar preenchido no
documento. O **aluno não lê**, como no resto do financeiro.

### `anotacoesFinanceiras/{matricula}`

Mesmos campos do plano acordado. O que a equipe anota sobre o aluno para
atender bem: "ligar dia 10", "pediu prazo até a folha sair".

**Só a equipe escolar lê** — nem a família nem o professor.

São **duas coleções, e não um campo a mais no plano**, porque a Security Rule
do Firestore decide por documento e nunca por campo: juntos, seria preciso
escolher entre o responsável ler o recado interno ou não ler o próprio plano.
A separação é o que permite as duas coisas, e a garantia não depende de
nenhuma tela lembrar de esconder um campo.

---

## Coleções modeladas e ainda vazias

### `professores/{id}`

Campos espelhando a tabela `Professores` do Access, que nunca foi preenchida:

`nome` · `codigoInterno` (`CodigoInstrutor`) · `cpf` · `identidade` ·
`email` · `telefones[]` (`tel1..3`) · `endereco` · `horario`
(`HorárioInstrutor`) · `observacoes` (`Obs`) · `uid` · `turmas[]` · `ativo`

`turmas[]` fica desnormalizado aqui **e** em `users/{uid}` porque as Security
Rules precisam dele em toda consulta do professor, e regra não consegue
cruzar coleções sem custo.

### `alocacoes/{id}`

Professor × turma × disciplina × ano letivo. Não existia no Access: o vínculo
só aparecia no cabeçalho do diário impresso ("PROFESSOR: JUAREZ / DISCIPLINA:
FÍSICA / TURMA: EM1A").

É o registro que define o **escopo de acesso do professor**.

`anoLetivo` · `professorId` · `turmaId` · `disciplinaId` · `ativa`
(+ nomes desnormalizados para exibição)

### `diasDeAula/{id}`

Espelha `Dias de Aulas` (`codigo Turma`, `dia de aula`, `HoraInicio`,
`HoraFim`), vazia:

`turmaId` · `diaDaSemana` (0 = domingo) · `horaInicio` · `horaFim` ·
`disciplinaId` · `salaId`

### `frequenciaDiaria/{id}`

Espelha a aba BASE do `CONTROLE DE FALTAS.xlsx` — DATA · TURMA · NOME ·
F/P/A · AULA · OCORRÊNCIA · OBSERVAÇÃO:

`data` · `matricula` · `turmaId` · `situacao` (`presente` · `falta` ·
`atraso`) · `aula` · `ocorrencia` · `observacao`

Os tipos de ocorrência são os que a planilha já usa: uniforme, comportamento
inadequado, saída antecipada, porte indevido de celular, entrada atrasada,
atestado médico, falta justificada, acadêmica, outros.

### `diarioClasse/{id}`

Espelha a `PAUTA DE CONTEÚDO` do professor, por alocação e trimestre:

`anoLetivo` · `trimestre` · `alocacaoId` · `professorId` · `turmaId` ·
`disciplinaId` · `aulas[]` · `avaliacoesDeTrabalho[]`

O id do documento é `{alocacaoId}-t{trimestre}` — um diário por alocação por
trimestre, como a pauta impressa. Assim a gravação é sempre no mesmo
documento, sem consulta prévia para descobrir o id.

Cada **aula** tem `numero`, `data`, `conteudo`, `presencas{matrícula: bool}` e
`semAula` (`ferias` · `recesso` · `ponte` · `feriado`). Dia sem aula não entra
no cálculo de frequência — na pauta impressa aparece escrito "férias" ou
"recesso" no lugar do p/f.

Em `presencas` **só entra quem faltou** (`{"26029": false}`). Quem não está no
mapa esteve presente. Gravar `true` para os presentes encheria o documento com
a turma inteira a cada aula, e o significado seria o mesmo.

#### Apagar o diário inteiro

`Diário de classe › a disciplina › Apagar diário` apaga o documento do
trimestre, com as aulas dentro. Existe porque remover aula por aula é o que
havia, e um diário aberto na turma ou no trimestre errado pode ter dezenas:
vinte cliques para desfazer um engano é como o engano fica.

**Não há trava de "só se estiver vazio"**, como nas turmas e nas
disciplinas, e a diferença é real. Lá a trava protege o que *outros*
documentos apontam — apagar deixaria notas e boletins órfãos. Aqui nada
aponta para o diário: ele é folha. O que se perde é o conteúdo dele próprio,
e isso é decisão de quem o escreveu.

Por isso a tela diz **quantas aulas** vão junto antes de perguntar, e pede
um segundo clique. O custo precisa estar na frente de quem clica, já que
não há volta.

O escopo é o das outras ações do diário: o professor só alcança as turmas
dele. O Admin SDK ignora as Security Rules, e o diário de outra turma tem
falta e nome de aluno.

A **frequência diária** é coleção separada e não é tocada: ela é o registro
da portaria, não o da aula.

### `ocorrencias/{id}`

> `visivelParaResponsavel` e `visivelParaAluno` decidem quem lê a ocorrência
> fora da equipe. **Ausente preserva o que já valia**: responsável vê, aluno
> não. Ver [frequencia.md](frequencia.md), seção 2.

`data` · `matricula` · `turmaId` · `tipo` · `descricao` · `registradoPor`

Oculta para o perfil aluno: a ocorrência é tratada com o responsável e a
equipe.

### `notas/{id}` e `boletins/{id}`

Espelham o `MODELO DE BOLETIM.xlsx`, com os quatro blocos que ele tem.

**Nota** — um aluno, uma disciplina, um trimestre:
`anoLetivo` · `trimestre` · `matricula` · `turmaId` · `disciplinaId` ·
`avaliacoes{ projeto, tarefas, av }` · `faltas` · `lancadoPor`

O id é `{ano}-t{trimestre}-{matrícula}-{disciplina}`, determinístico: relançar
o mesmo trimestre corrige o registro em vez de criar um segundo. Avaliação não
lançada é `null`, e **não** zero — a diferença entre "ainda não fez" e "tirou
zero" precisa sobreviver até o boletim.

**Boletim** — consolidado do ano:

| Bloco             | Campos                                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------- |
| `disciplinas[]`   | por disciplina: `trimestres`, `mediasPorTrimestre`, `mediaAnual`, `recuperacao`, `mediaFinal`, `faltas`, `situacao` |
| `projetoBilingue` | `nivel` (ex.: N2) e componentes STEAM · ENGLISH · PROJECT                                                           |
| `eletivas[]`      | `nome`, `periodo` (`2026.02`), `situacao`                                                                           |
| `dependencias[]`  | cálculo próprio: `p1`, `p2`, `total`, `recuperacao`, `media`, `situacao`                                            |
| Fechamento        | `faltasPorTrimestre`, `percentualDeFrequencia`, `situacao`, `observacoes`                                           |

O id do boletim é `{ano}-{matrícula}`. Ele guarda apenas o que **não dá para
calcular**: `recuperacoes{disciplina: nota}`, `eletivas[]`, `dependencias[]`,
`projetoBilingue` e `observacoes`. As linhas de disciplina são recalculadas
das notas a cada leitura — guardar o consolidado significaria que corrigir uma
nota deixa o boletim velho no banco até alguém recalcular, e o boletim errado
é justamente o que chega à família. `disciplinas[]` só é preenchido no
fechamento do ano, como retrato do que foi entregue.

As regras de cálculo estão em [`avaliacao.md`](avaliacao.md). Elas viram funções puras em
`src/features/notas/domain/` quando a tela for construída.

> ⚠️ Nenhuma nota foi migrada: depende da conversão bimestre → trimestre.

### `documentosSolicitaveis/{id}`

`nome` · `descricao` · `prazoEmDiasUteis` · `valor` · `exigeComprovante` ·
`ordem` · `ativo`

O catálogo do que a secretaria emite: declaração de matrícula, de frequência,
histórico. É a lista de onde a família escolhe ao fazer um pedido.

**Não é arquivo de aluno.** O RG digitalizado e o comprovante de residência
são outra coisa, e o nome da coleção diz isso — `documentosSolicitaveis`, e
não `documentos`, para a confusão não nascer junto com a segunda coleção.

O catálogo existe separado do pedido pela mesma razão que a lista de
disciplinas existe separada da nota: a secretaria muda o que oferece sem
mexer no que já foi pedido, e um pedido antigo continua dizendo o que foi
pedido mesmo depois de o item sair de circulação.

Dois campos que parecem redundantes e não são:

- **`prazoEmDiasUteis` nulo ≠ zero.** Nulo é "não prometemos prazo"; zero é
  "sai na hora". São promessas diferentes.
- **`exigeComprovante` não se deduz de `valor`.** Há documento cobrado que a
  família paga na secretaria, em dinheiro, sem nada para anexar.

Qualquer pessoa autenticada lê, inclusive o que está `ativo: false` — um
pedido antigo aponta para um item que pode ter saído da lista, e sem poder
lê-lo a família veria o próprio pedido sem nome.

### `solicitacoes/{id}`

`tipo` · `matricula` · `alunoNome` · `turmaCodigo` · `solicitanteUid` ·
`solicitanteNome` · `situacao` · `historico[]` · `observacoes` · `abertaEm`

Os pedidos da família à escola. Uma coleção só para os três tipos,
discriminada por `tipo` — a mesma fila atende todos, e separar em três
coleções significaria três filas, três regras e três telas dizendo a mesma
coisa.

| Tipo               | Campos próprios                                                    | Quem atende                            |
| ------------------ | ------------------------------------------------------------------ | -------------------------------------- |
| `documentacao`     | `documentoId`, `documentoNome`                                     | Secretaria, coordenação, administração |
| `saida-antecipada` | `data`, `horario`, `motivo`, `acompanhada`, `acompanhante`         | **Coordenação e administração**        |
| `segunda-chamada`  | `disciplinaId`, `disciplinaNome`, `dataDaAvaliacao`, `comprovante` | Secretaria, coordenação, administração |

**Saída antecipada não aparece para a secretaria.** Quem responde por tirar
um aluno da aula é a coordenação, e o pedido nem chega à fila de quem não
decide. O recorte é feito na consulta e repetido na Security Rule — filtrar
só na tela mandaria o pedido para o navegador de quem não deve vê-lo.

O `acompanhante` traz nome e CPF porque quem recebe na portaria não conhece
a família de vista: "a tia da Maria" não é identificação.

O `comprovante` da 2ª chamada é um anexo como o do aviso: `path` no Storage,
**sem URL pública**. Ele traz nome, valor e muitas vezes a conta de quem
pagou — sai por rota que confere quem está pedindo.

**`documentoNome` é cópia proposital.** Sem ela, renomear um item do catálogo
reescreveria o que a família pediu no mês passado. O pedido guarda o que foi
pedido; o catálogo guarda o que se oferece hoje.

**A situação é gravada**, ao contrário da situação de uma cobrança. Lá,
"vencida" é conclusão sobre hoje e envelhece sozinha; aqui é o registro de um
ato humano — alguém pegou, alguém deixou pronto, alguém entregou. Isso não se
deduz de data nenhuma, e se não for gravado se perde.

A fila muda com o tipo. Documentação vai de `aberta` a `entregue`; saída
antecipada é `autorizada` ou `recusada` — o que a família espera não é um
documento, é uma resposta.

**De `entregue` não se sai, de `autorizada` sim.** A diferença não é de
rigor, é de natureza: `entregue` descreve algo que já aconteceu — o documento
saiu da mão da escola —, enquanto `autorizada` é permissão para um momento
que ainda não chegou. Enquanto o aluno não saiu, a coordenação pode mudar de
ideia; proibir empurraria a reversão para fora do sistema, onde não deixa
rastro.

O `historico[]` guarda cada passo com quem o deu e quando. É o que responde
"desde quando está em andamento" e "quem recusou, e por quê" — perguntas que
aparecem justamente quando a família reclama.

**É a única coleção em que a família escreve.** Em todo o resto ela lê. E
ainda assim a regra do Firestore nega toda escrita pelo cliente: quem grava é
a Server Action, que confere o vínculo com o aluno antes de aceitar — sem
isso, bastaria trocar a matrícula no corpo da requisição para pedir o
histórico de outro aluno.

A leitura é por `matricula` e não por quem abriu: dois responsáveis
acompanham o mesmo aluno, e os dois precisam ver o pedido que qualquer um
deles fez.

### `avisos/{id}` e `informacoes/{id}`

As duas coleções que a família lê, e as duas que o app MyIBPI consulta
direto no Firestore.

**Aviso** — o comunicado do dia:
`titulo` · `corpo` · `anexos[]` · `destino` · `chave` · `ativo` ·
`publicadoPorUid` · `publicadoPorNome` · `publicadoEm`

**Informação útil** — o material que fica: horário das aulas, calendário
escolar, critérios de avaliação, proposta pedagógica, dependências, eletivas,
tutoria.
`tipo` · `titulo` · `descricao` · `conteudo` · `url` · `destino` · `chave` ·
`ordem` · `ativo` · `publicadoPorUid` · `publicadoPorNome` · `publicadoEm`

`conteudo` é **o texto que a família lê**, guardado no próprio documento: o
colégio escreve a informação e ela chega sem depender de um arquivo continuar
no ar e sem exigir leitor de PDF no celular. As quebras de linha são
significativas — um horário de aulas colapsado em um parágrafo fica
ilegível.

`url` é um link complementar opcional (http/https), para quando existe um
material à parte. `ordem` define a posição do card, com o título
desempatando.

**As duas usam o mesmo alcance.** `destino` é `{ tipo: "todos" | "segmento" |
"turma" | "aluno" | "responsavel", ... }` e `chave` é a forma achatada dele
(`turma:2026-EM3A`, `aluno:26029`). A chave existe para a consulta ser um
`where("chave", "in", [...])`, que o cliente consegue fazer e a Security Rule
consegue verificar — percorrer vínculo por vínculo, nenhum dos dois
conseguiria. Um alcance só significa uma regra só; duas regras dizendo a
mesma coisa é como uma delas fica para trás.

O contrapeso é `users/{uid}.chavesDeAlcance`, a lista pronta de chaves de
cada conta, refeita pelo servidor na criação da conta, na troca de vínculo e
na troca de turma do aluno. Detalhes em [`permissoes.md`](permissoes.md) e
[`app-mobile.md`](app-mobile.md).

Nenhuma das duas é apagada pelo Portal: `ativo: false` tira da família e
mantém o registro.

### `auditoria/{id}`

`colecao` · `documentoId` · `acao` · `alteracoes{campo: {de, para}}` ·
`autorUid` · `autorNome` · `autorPerfil` · `em`

Guarda só os campos que mudaram, com valor antes e depois. Obrigatória em
nota, frequência e financeiro.

---

### Foto do aluno

Fica no Cloud Storage em `alunos/{matricula}/foto.webp`, e o cadastro guarda
o **caminho**, não uma URL — foto de menor de idade não tem endereço público.

| Camada                         | O que faz                                                       |
| ------------------------------ | --------------------------------------------------------------- |
| `storage.rules`                | Nega **todo** acesso pelo cliente, inclusive leitura            |
| Server Action                  | Valida perfil e formato, reduz para 600px e **descarta o EXIF** |
| `/api/alunos/{matricula}/foto` | Serve a imagem aplicando o mesmo escopo do cadastro             |

O descarte do EXIF não é detalhe: foto de celular costuma trazer a
coordenada de GPS de onde foi tirada. Guardar a localização junto do nome de
uma criança é pior do que guardar a foto.

`fotoAtualizadaEm` entra na URL como parâmetro. Sem ele, o navegador
continuaria mostrando a imagem antiga depois de a secretaria trocá-la.

## Convenções

- **Datas sem hora** são texto `AAAA-MM-DD`, convertidas para meio-dia local
  ao virar `Date` (`src/core/lib/datas.ts`). O construtor do JavaScript lê
  `"2026-03-27"` como meia-noite UTC, que em São Paulo ainda é dia 26.
- **Telefones** em E.164 (`+5521999998888`).
- **CPF** só com dígitos, 11 posições.
- **Campo vazio é `null`**, nunca string vazia — o esquema converte.
- **Nomes desnormalizados** (`turmaCodigo`, `disciplinaNome`) acompanham os
  ids para a listagem não precisar de uma consulta por linha. Quando o nome
  muda, a atualização precisa propagar; é o preço, e vale pelo número de
  leituras que economiza.
- **`origem`** distingue `access` (migrado, não revisado por humano) de
  `portal`.

## Ao mudar o modelo

1. `src/core/modelo/*.ts` — o esquema
2. `firestore.rules` — se a coleção for nova, ela nasce **fechada** pelo
   fallback e precisa de regra explícita
3. `tests/rules/firestore.test.ts`
4. Este documento

E lembre que o app MyIBPI lê as mesmas coleções: mudança de modelo aqui
precisa ser refletida lá.
