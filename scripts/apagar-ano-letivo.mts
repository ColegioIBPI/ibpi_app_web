/**
 * Apaga a estrutura de um ano letivo.
 *
 * Serve a um caso só: o ano foi **aberto errado** e ninguém entrou nele
 * ainda. Turmas copiadas da base errada, códigos trocados, vínculos
 * duplicados — a correção é apagar e abrir de novo, em vez de consertar
 * dezesseis turmas à mão.
 *
 * Não é o "excluir" do colégio. Aluno não se apaga: sai por data de
 * exclusão, e o que ele viveu num ano fica naquele ano. Por isso este
 * script **recusa** assim que encontra qualquer sinal de que o ano começou
 * a viver: uma matrícula, uma nota, uma chamada, um aviso apontando para
 * uma turma dele. Um ano com gente dentro se desfaz por
 * `desfazer-passagem-de-ano.mts`, e depois por aqui.
 *
 * Apaga, do ano pedido:
 *   - turmas
 *   - vínculos (alocações)
 *   - critérios de avaliação
 *   - dias de aula
 *
 * Uso:
 *   npx tsx --conditions=react-server --env-file=.env.local \
 *     scripts/apagar-ano-letivo.mts 2027 [--gravar]
 *
 * Sem `--gravar` ele só mostra o que faria.
 */

import { getAdminDb } from "../src/core/firebase/admin";
import { COLECOES, type Colecao } from "../src/core/modelo";

const ano = Number(process.argv[2]);
const gravar = process.argv.includes("--gravar");

if (!Number.isInteger(ano)) {
  console.error("Informe o ano. Ex.: ... apagar-ano-letivo.mts 2027 --gravar");
  process.exit(1);
}

const db = getAdminDb();

/** O que é estrutura do ano, e some com ele. */
const DO_ANO: Colecao[] = [
  COLECOES.turmas,
  COLECOES.alocacoes,
  COLECOES.criteriosDeAvaliacao,
  COLECOES.diasDeAula,
];

const turmas = await db
  .collection(COLECOES.turmas)
  .where("anoLetivo", "==", ano)
  .get();

const idsDasTurmas = turmas.docs.map((doc) => doc.id);

/*
  A recusa varre **todas** as outras coleções, e não uma lista de
  lançamentos conhecidos. Uma lista envelhece: a coleção criada no mês que
  vem não estaria nela, e o script apagaria a turma por baixo dela em
  silêncio. Varrer erra para o lado de recusar.
*/
const impedimentos: string[] = [];

for (const nome of Object.values(COLECOES)) {
  if (DO_ANO.includes(nome)) continue;

  const colecao = db.collection(nome);

  const [doAno, porTurma, porTurmas] = await Promise.all([
    colecao.where("anoLetivo", "==", ano).count().get(),
    idsDasTurmas.length > 0
      ? colecao.where("turmaId", "in", idsDasTurmas.slice(0, 30)).count().get()
      : null,
    idsDasTurmas.length > 0
      ? colecao
          .where("turmaIds", "array-contains-any", idsDasTurmas.slice(0, 30))
          .count()
          .get()
      : null,
  ]);

  const quantos =
    doAno.data().count +
    (porTurma?.data().count ?? 0) +
    (porTurmas?.data().count ?? 0);

  if (quantos > 0) impedimentos.push(`${nome}: ${quantos}`);
}

if (impedimentos.length > 0) {
  console.error(
    `${ano} já tem registros que dependem dele:\n` +
      impedimentos.map((linha) => `  ${linha}`).join("\n") +
      "\n\nApagar as turmas deixaria esses registros órfãos." +
      "\nSe forem alunos passados para o ano, desfaça antes:" +
      `\n  scripts/desfazer-passagem-de-ano.mts ${ano} --gravar`,
  );
  process.exit(1);
}

/*
  O cadastro do aluno aponta para a turma de hoje, e não carrega ano
  nenhum: ele não aparece na varredura acima. Um cadastro apontando para
  turma deste ano é aluno já passado, e apagar a turma o deixaria olhando
  para um documento que não existe.
*/
const alunos = await db.collection(COLECOES.alunos).get();
const apontando = alunos.docs.filter((doc) =>
  idsDasTurmas.includes(doc.data().turmaId as string),
);

if (apontando.length > 0) {
  console.error(
    `${apontando.length} alunos do cadastro estão em turma de ${ano}.\n` +
      "Desfaça a passagem antes:\n" +
      `  scripts/desfazer-passagem-de-ano.mts ${ano} --gravar`,
  );
  process.exit(1);
}

const paraApagar: FirebaseFirestore.QueryDocumentSnapshot[] = [];

for (const nome of DO_ANO) {
  const snap = await db.collection(nome).where("anoLetivo", "==", ano).get();

  console.log(`${nome}: ${snap.size}`);
  for (const doc of snap.docs) console.log(`  ${doc.id}`);

  paraApagar.push(...snap.docs);
}

console.log(`\n${paraApagar.length} documentos a apagar em ${ano}.`);

if (paraApagar.length === 0) {
  console.log(`${ano} já não existe no sistema.`);
  process.exit(0);
}

if (!gravar) {
  console.log("Nada gravado — rode de novo com --gravar.");
  process.exit(0);
}

const agora = new Date().toISOString();

// Em blocos: um lote do Firestore não passa de 500 operações.
for (let inicio = 0; inicio < paraApagar.length; inicio += 400) {
  const lote = db.batch();
  for (const doc of paraApagar.slice(inicio, inicio + 400)) lote.delete(doc.ref);
  await lote.commit();
}

await db.collection(COLECOES.auditoria).add({
  colecao: COLECOES.turmas,
  documentoId: `ano-${ano}`,
  acao: "removeu",
  alteracoes: {
    turmas: { de: turmas.size, para: 0 },
    documentos: { de: paraApagar.length, para: 0 },
  },
  autorUid: "script",
  autorNome: "scripts/apagar-ano-letivo.mts",
  autorPerfil: "admin",
  em: agora,
});

console.log(`Apagado. ${ano} voltou a não existir no sistema.`);

process.exit(0);
