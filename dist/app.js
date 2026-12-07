const nav = document.querySelector('#chapter-nav');
const search = document.querySelector('#chapter-search');
const workspace = document.querySelector('#workspace');
const stats = document.querySelector('#stats');
const toolbarTemplate = document.querySelector('#paper-tools');
const paperCache = new Map();

let chapters = [];
let routeVersion = 0;

const typeLabels = {
  mcq: 'Multiple choice',
  true_false: 'True or false',
  short_answer: 'Short answer'
};

function node(tag, content, className) {
  const element = document.createElement(tag);
  if (content !== undefined) element.textContent = content;
  if (className) element.className = className;
  return element;
}

function link(label, chapter, paper, className) {
  const anchor = node('a', label, className);
  const query = new URLSearchParams({ chapter: chapter.number });
  if (paper) query.set('paper', paper.id);
  anchor.href = '?' + query.toString();
  anchor.dataset.route = '';
  return anchor;
}

async function getJson(file) {
  const response = await fetch(new URL(file, document.baseURI));
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json();
}

function selectedRoute() {
  const query = new URLSearchParams(location.search);
  const chapter = chapters.find(chapter => chapter.number === Number(query.get('chapter')));
  const current = chapter ?? chapters[0];
  const paper = [current.review, ...current.topics].find(paper => paper.id === query.get('paper'));
  return { chapter: current, paper };
}

function renderNavigation(current) {
  const query = search.value.trim().toLocaleLowerCase();
  let group;
  let list;
  let lastSubject;
  nav.replaceChildren();

  for (const chapter of chapters) {
    const matchTopic = chapter.topics.find(paper => paper.title.toLocaleLowerCase().includes(query));
    const matchChapter = !query || `${chapter.number} ${chapter.title} ${chapter.subject}`.toLocaleLowerCase().includes(query);
    if (!matchChapter && !matchTopic) continue;
    if (chapter.subject !== lastSubject) {
      group = node('div', undefined, 'chapter-group');
      list = node('ul');
      group.append(node('h3', chapter.subject), list);
      nav.append(group);
      lastSubject = chapter.subject;
    }
    const item = node('li');
    const anchor = link(undefined, chapter, matchChapter ? undefined : matchTopic, 'chapter-link');
    anchor.append(
      node('span', String(chapter.number).padStart(2, '0')),
      node('span', chapter.title)
    );
    if (current.number === chapter.number) anchor.setAttribute('aria-current', 'true');
    item.append(anchor);
    list.append(item);
  }

  if (!nav.childElementCount) nav.append(node('p', 'No chapters or topics match.', 'nav-empty'));
}

function showStats() {
  const papers = chapters.flatMap(chapter => [chapter.review, ...chapter.topics]);
  const totals = [
    ['Chapters', chapters.length],
    ['Practice papers', papers.length],
    ['Questions per paper', 10]
  ];
  for (const [label, value] of totals) {
    const entry = node('div');
    entry.append(node('dt', label), node('dd', value));
    stats.append(entry);
  }
}

function renderChapter(chapter) {
  workspace.append(
    node('p', `Chapter ${chapter.number} · ${chapter.subject}`, 'chapter-context'),
    node('h2', chapter.title)
  );
  if (chapter.note) workspace.append(node('p', chapter.note, 'note'));

  const list = node('ul', undefined, 'topic-list');
  for (const paper of [chapter.review, ...chapter.topics]) {
    const item = node('li');
    const anchor = link(undefined, chapter, paper, 'topic-link');
    const title = node('span');
    title.append(node('strong', paper.title));
    if (paper.section) title.append(node('small', `NCERT § ${paper.section}`));
    anchor.append(title, node('span', `${paper.count} questions`, 'topic-count'));
    item.append(anchor);
    list.append(item);
  }
  workspace.append(list);
}

function questionRow(question) {
  const { question_number: number, type, text, marks } = question;
  const item = node('li', undefined, 'question');
  const fieldset = node('fieldset');
  const legend = node('legend', `${number}. ${text}`);
  const meta = node('p', `${typeLabels[type]} · ${marks} ${marks === 1 ? 'mark' : 'marks'}`, 'q-meta');
  meta.id = `q-meta-${number}`;
  fieldset.setAttribute('aria-describedby', meta.id);
  fieldset.append(legend, meta);
  const choiceRows = [];
  let textarea;

  if (question.options) {
    for (const option of question.options) {
      const label = node('label', undefined, 'choice');
      const input = node('input');
      input.type = 'radio';
      input.name = `question-${number}`;
      input.value = option.label;
      label.append(input, node('span', `${option.label}. ${option.text}`));
      fieldset.append(label);
      choiceRows.push({ label, input, option });
    }
  } else {
    textarea = node('textarea');
    textarea.name = `question-${number}`;
    textarea.placeholder = 'Write your answer';
    textarea.setAttribute('aria-label', `Your answer for question ${number}`);
    fieldset.append(textarea);
  }

  const answer = node('div', undefined, 'answer');
  answer.hidden = true;
  const correct = question.options?.find(option => option.isCorrect);
  const solution = correct ? `${correct.label}. ${correct.text}` : question.correctAnswer;
  answer.append(node('strong', correct ? 'Correct answer' : 'Model answer'), node('p', solution));
  if (question.explanation) answer.append(node('p', question.explanation));
  item.append(fieldset, answer);
  return { item, answer, choiceRows, textarea, question };
}

function renderPaper(chapter, paper, questions) {
  workspace.append(
    link('Back to chapter papers', chapter, undefined, 'back'),
    node('p', `Chapter ${chapter.number} · ${chapter.title}`, 'chapter-context'),
    node('h2', paper.title)
  );
  const metadata = node('div', undefined, 'metadata');
  for (const value of [`${paper.count} questions`, `${paper.marks} marks`, 'Medium', paper.section && `NCERT § ${paper.section}`]) {
    if (value) metadata.append(node('span', value));
  }
  workspace.append(metadata);
  const note = paper.note || chapter.note;
  if (note) workspace.append(node('p', note, 'note'));

  const tools = toolbarTemplate.content.cloneNode(true);
  tools.querySelector('.download').href = paper.file;
  tools.querySelector('.print').addEventListener('click', () => window.print());
  const reset = tools.querySelector('.reset');
  workspace.append(tools);

  const form = node('form');
  const results = node('div', undefined, 'score');
  results.hidden = true;
  results.tabIndex = -1;
  results.setAttribute('role', 'status');
  const list = node('ol', undefined, 'paper-questions');
  const rows = questions.map(questionRow);
  list.append(...rows.map(row => row.item));
  const actions = node('div', undefined, 'paper-actions');
  const submit = node('button', 'Check answers', 'button primary');
  submit.type = 'submit';
  actions.append(submit);
  form.append(results, list, actions);
  workspace.append(form);
  let reviewed = false;

  form.addEventListener('submit', event => {
    event.preventDefault();
    reviewed = true;
    let objective = 0;
    let correct = 0;
    let unanswered = 0;

    for (const row of rows) {
      row.answer.hidden = false;
      if (row.textarea) {
        if (!row.textarea.value.trim()) unanswered++;
        continue;
      }

      objective += row.question.marks;
      const chosen = row.choiceRows.find(choice => choice.input.checked);
      if (!chosen) unanswered++;
      if (chosen?.option.isCorrect) correct += row.question.marks;
      for (const { label, option, input } of row.choiceRows) {
        label.classList.toggle('correct-option', Boolean(option.isCorrect));
        label.classList.toggle('chosen-wrong', input.checked && !option.isCorrect);
      }
    }

    results.replaceChildren(
      node('p', `Objective score: ${correct} / ${objective}`),
      node('p', [unanswered ? `${unanswered} unanswered.` : '', 'Compare written responses with the model answers.'].filter(Boolean).join(' '))
    );
    results.hidden = false;
    results.focus();
    submit.textContent = 'Recheck answers';
    reset.hidden = false;
  });

  form.addEventListener('input', () => {
    reset.hidden = false;
    if (!reviewed) return;
    results.replaceChildren(node('p', 'Answers changed. Select Recheck answers to update your score.'));
    for (const row of rows) {
      for (const choice of row.choiceRows) choice.label.classList.remove('chosen-wrong');
    }
  });
  reset.addEventListener('click', () => {
    form.reset();
    reviewed = false;
    results.hidden = true;
    for (const row of rows) {
      row.answer.hidden = true;
      for (const choice of row.choiceRows) {
        choice.label.classList.remove('chosen-wrong', 'correct-option');
      }
    }
    submit.textContent = 'Check answers';
    workspace.querySelector('h2').focus();
    reset.hidden = true;
  });
}

async function render(focus = false) {
  const version = ++routeVersion;
  const { chapter, paper } = selectedRoute();
  renderNavigation(chapter);
  workspace.replaceChildren();
  workspace.setAttribute('aria-busy', 'true');

  try {
    if (paper) {
      const status = node('p', 'Loading paper…');
      status.setAttribute('role', 'status');
      workspace.append(status);
      if (!paperCache.has(paper.file)) paperCache.set(paper.file, await getJson(paper.file));
      if (version !== routeVersion) return;
      workspace.replaceChildren();
      renderPaper(chapter, paper, paperCache.get(paper.file).questions);
    } else {
      renderChapter(chapter);
    }
  } catch {
    if (version !== routeVersion) return;
    const retry = node('button', 'Try again', 'button secondary');
    retry.addEventListener('click', () => render(true));
    workspace.replaceChildren(node('h2', 'Paper unavailable'), node('p', 'The JSON file could not be loaded.'), retry, ' ', link('Back to chapter papers', chapter));
  } finally {
    if (version === routeVersion) {
      workspace.setAttribute('aria-busy', 'false');
      const heading = workspace.querySelector('h2');
      if (heading) {
        heading.tabIndex = -1;
        if (focus) heading.focus();
      }
    }
  }
}

try {
  const catalog = await getJson('papers/catalog.json');
  chapters = catalog.chapters;
  showStats();
  search.addEventListener('input', () => renderNavigation(selectedRoute().chapter));
  document.addEventListener('click', event => {
    const anchor = event.target.closest('a[data-route]');
    if (!anchor || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (anchor.href === location.href) return;
    history.pushState({}, '', anchor.href);
    render(true);
  });
  window.addEventListener('popstate', () => render(true));
  await render();
} catch {
  workspace.setAttribute('aria-busy', 'false');
  workspace.replaceChildren(
    node('h2', 'Library unavailable'),
    node('p', location.protocol === 'file:' ? 'Open this site through an HTTP server to load the JSON papers.' : 'The paper catalogue could not be loaded. Refresh the page to try again.')
  );
}
