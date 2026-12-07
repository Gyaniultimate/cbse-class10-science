import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';

const root = new URL('./dist/', import.meta.url);
const source = new URL('./content/', import.meta.url);
const chapters = [];
const prompts = new Set();
const labels = ['A', 'B', 'C', 'D'];

async function save(path, data) {
  const file = new URL(path, root);
  await mkdir(new URL('./', file), { recursive: true });
  await writeFile(file, JSON.stringify(data, null, 2) + '\n');
}

function question(line, index, seed) {
  const [kind, text, answer, ...rest] = line.split('|').map(part => part.trim());
  assert(text && answer && !prompts.has(text), `Missing or duplicate prompt: ${line}`);
  prompts.add(text);
  const common = { question_number: index + 1, type: kind, text, marks: kind === 'short_answer' ? 2 : 1, difficulty: 'medium' };

  if (kind === 'mcq') {
    assert.equal(rest.length, 4, line);
    const [wrong1, wrong2, wrong3, explanation] = rest;
    const values = [wrong1, wrong2, wrong3];
    const position = (Math.imul(seed + index * 17, 2654435761) >>> 28) % 4;
    values.splice(position, 0, answer);
    assert(values.every(Boolean) && new Set(values).size === 4 && explanation, line);
    const options = values.map((text, idx) => ({
      label: labels[idx], text, ...(idx === position && { isCorrect: true })
    }));
    return { ...common, options, correctAnswer: labels[position], explanation };
  }

  assert.equal(rest.length, 1, line);
  const [explanation] = rest;
  assert(explanation, line);
  if (kind === 'true_false') {
    assert(['True', 'False'].includes(answer), line);
    const options = ['True', 'False'].map((text, idx) => ({
      label: labels[idx], text, ...(text === answer && { isCorrect: true })
    }));
    return { ...common, options, correctAnswer: answer, explanation };
  }
  assert.equal(kind, 'short_answer', line);
  return { ...common, correctAnswer: answer, explanation };
}

const types = { M: 'mcq', T: 'true_false', S: 'short_answer' };
const files = (await readdir(source)).filter(file => file.endsWith('.txt')).sort();
let latest;
let topicQuestions = [];
const chapterQuestions = new Map();

function finishTopic() {
  if (!latest) return;
  assert.equal(topicQuestions.length, 10, latest.title);
  assert.deepEqual(
    Object.keys(types).map(kind => topicQuestions.filter(q => q.type === types[kind]).length),
    [5, 2, 3], latest.title
  );
  chapterQuestions.get(chapters.at(-1).number).push(topicQuestions);
  latest.questions = topicQuestions;
  latest.count = topicQuestions.length;
  latest.marks = topicQuestions.reduce((sum, q) => sum + q.marks, 0);
  latest = undefined;
  topicQuestions = [];
}

for (const file of files) {
  const raw = await readFile(new URL(file, source), 'utf8');
  for (const sourceLine of raw.split(/\r?\n/)) {
    const line = sourceLine.trim();
    if (!line) continue;
    if (line.startsWith('## ')) {
      finishTopic();
      const [number, title, subject, note] = line.slice(3).split('|');
      assert.equal(Number(number), chapters.length + 1, line);
      chapters.push({ number: Number(number), title, subject, ...(note && { note }), topics: [] });
      chapterQuestions.set(Number(number), []);
      continue;
    }
    if (line.startsWith('# ')) {
      finishTopic();
      const [section, slug, title, note] = line.slice(2).split('|');
      assert(section && /^[a-z0-9-]+$/.test(slug) && title, line);
      const chapter = chapters.at(-1);
      assert(!chapter.topics.some(topic => topic.id === slug), line);
      latest = { id: slug, section, title, ...(note && { note }), file: `papers/chapter-${chapter.number}/${slug}.json` };
      chapter.topics.push(latest);
      continue;
    }
    const kind = types[line[0]];
    assert(kind && latest && line[1] === '|', line);
    topicQuestions.push(question(kind + line.slice(1), topicQuestions.length, chapters.at(-1).number * 29 + chapters.at(-1).topics.length * 7));
  }
  finishTopic();
}

assert.equal(chapters.length, 13);
for (const chapter of chapters) {
  for (const topic of chapter.topics) {
    await save(topic.file, { questions: topic.questions });
    delete topic.questions;
  }

  // Cycle through topics within each question type so mixed papers sample the chapter.
  const pools = chapterQuestions.get(chapter.number);
  const pointers = pools.map(() => ({ mcq: 0, true_false: 0, short_answer: 0 }));
  const totalByType = [[types.M, 5], [types.T, 2], [types.S, 3]];
  let cursor = 0;
  const questions = totalByType.flatMap(([kind, total]) => Array.from({ length: total }, () => {
    const pool = cursor++ % pools.length;
    return pools[pool].filter(item => item.type === kind)[pointers[pool][kind]++];
  })).map((item, index) => ({ ...item, question_number: index + 1 }));
  assert(questions.every(q => q.type));
  const file = `papers/chapter-${chapter.number}/chapter-review.json`;
  await save(file, { questions });
  const marks = questions.reduce((sum, q) => sum + q.marks, 0);
  chapter.review = { id: 'chapter-review', title: 'Chapter review', count: questions.length, marks, file };
}

await save('papers/catalog.json', { chapters });
console.log(`Wrote ${prompts.size / 10} topic papers and ${chapters.length} chapter reviews.`);
