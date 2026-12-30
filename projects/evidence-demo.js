// A browser port of three ResearchPilot checks: recorded numbers, citations and claim rules.
// The rules match the Python originals. The evidence below is synthetic.
const evidence = {
  progress: {
    initial_best_mean_br: 0.942, current_best_mean_br: 0.871, last_improvement_generation: 12,
    generations_without_improvement: 4, unique_evaluations: 320,
  },
  chunks: [{ source: 'overview.md', id: '3' }],
};

// ---- check 1: numbers ----
const NUM = String.raw`[-+]?(?:\d+(?:,\d{3})*(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?`;
const SEP = String.raw`[\s*_\x60]{0,12}(?::|=|\bwas\b|\bwere\b|\bis\b)[\s*_\x60]{0,12}`;
const metrics = {
  initial_best_mean_br: ['Initial best mean BR', String.raw`(?:initial|starting)\s+(?:best\s+)?(?:mean\s+)?BR`, 1e-3],
  current_best_mean_br: ['Current best mean BR', String.raw`(?:current|final|latest)\s+(?:best\s+)?(?:mean\s+)?BR`, 1e-3],
  last_improvement_generation: ['Last improvement generation', String.raw`last\s+improvement\s+generation|last\s+(?:significant\s+)?improvement\s+(?:was\s+)?(?:at\s+)?generation`, 0],
  generations_without_improvement: ['Generations without improvement', String.raw`generations?\s+without\s+improvement|(?:no\s+improvement\s+for\s+(?:the\s+)?(?:past|last)\s+)`, 0],
  unique_evaluations: ['Unique evaluations', String.raw`(?:number\s+of\s+)?unique\s+evaluations?`, 0],
};
const change = String.raw`\bbest\s+(?:mean\s+)?BR\b[^\n.!?]{0,45}?\b(?:improved|changed|decreased|went)\s+from\s+\*{0,2}`;
const narrative = [
  ['initial_best_mean_br', change + `(${NUM})`],
  ['current_best_mean_br', change + NUM + String.raw`\*{0,2}\s+to\s+\*{0,2}` + `(${NUM})`],
  ['last_improvement_generation', String.raw`\blast\s+improvement\s+generation\b\*{0,2}\s+(?:was|is|:)\s+\*{0,2}(?:generation\s+)?` + `(${NUM})`],
  ['generations_without_improvement', String.raw`\b(?:there\s+have\s+been|there\s+were|with|and)\s+\*{0,2}` + `(${NUM})` + String.raw`\*{0,2}\s+generations?\s+without\s+improvement\b`],
];

function checkNumbers(answer, progress) {
  const patterns = Object.entries(metrics).map(([key, m]) => [key, String.raw`\b(?:${m[1]})\b${SEP}(${NUM})`]).concat(narrative);
  const seen = new Set(), checks = [];
  for (const [key, pattern] of patterns) {
    for (const m of answer.matchAll(new RegExp(pattern, 'gi'))) {
      const claimed = +m[1].replace(/,/g, '');
      if (seen.has(key + claimed)) continue;
      seen.add(key + claimed);
      checks.push({ key, claimed, ok: Math.abs(claimed - progress[key]) <= metrics[key][2] + 1e-12 });
    }
  }
  return checks;
}

// ---- check 2: citations ----
const FILE = String.raw`(?:^|[^\w./-])(?:\*{0,2}source\*{0,2}\s*:\s*)?\x60?([\w.-]+\.(?:md|txt|pdf))\x60?`;
const CHUNK = /\bchunk[\s_-]*(?:id|number|#)?\b\*{0,2}\s*(?::|=)?\s*\*{0,2}\s*`?(\d+)\b/i;

function checkCitations(answer, chunks) {
  const found = [];
  for (const m of answer.matchAll(new RegExp(FILE, 'gi'))) {
    const end = m.index + m[0].length;
    const tail = answer.slice(end, end + 85).split(/[.!?]|\n\s*\n/)[0];
    const c = CHUNK.exec(tail);
    if (!c || new RegExp(FILE, 'i').test(tail.slice(0, c.index))) continue;
    found.push({ source: m[1], id: c[1], ok: chunks.some(k => k.source === m[1] && k.id === c[1]) });
  }
  return found;
}

// ---- check 3: claim rules ----
function sentences(answer) {
  return answer.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('>'))
    .flatMap(l => l.replace(/([.!?])\s+/g, '$1\u0000').split('\u0000'))
    .map(s => s.replace(/^[\s*#-]+|[\s*#-]+$/g, '')).filter(Boolean);
}
const noSigns = /\b(?:GA(?:\s*v2)?|(?:genetic\s+)?algorithm)\s+(?:has|have)\s+not\s+(?:yet\s+)?(?:shown|displayed|exhibited)\s+(?:any\s+)?(?:signs|indications|evidence)\s+of\s+convergence\b/i;
const optimum = /\b(?:plateau|stagnation|no\s+improvement)\b.{0,120}\b(?:proves?|demonstrates?|confirms?|establishes?|guarantees?)\b.{0,80}\b(?:global\s+(?:optimum|optimality)|globally\s+optimal)\b/i;
const negated = /\b(?:does|do|did|can|could|would|will)\s+not\s+(?:prove|demonstrate|confirm|establish|guarantee)\b|\b(?:cannot|can't|doesn't|don't|didn't)\s+(?:prove|demonstrate|confirm|establish|guarantee)\b/i;
const goOn = /\b(?:the\s+)?(?:GA(?:\s*v2)?|optimization\s+process|algorithm)\s+(?:must|should|needs?\s+to|has\s+to)\s+(?:continue|run\s+for|execute)\b.{0,85}(?:additional|more|further|extra)\s+generations\b/i;
const condition = /\b(?:if|unless|provided\s+that|subject\s+to)\b/i;

function checkClaims(answer) {
  const found = [];
  for (const s of new Set(sentences(answer))) {
    if (noSigns.test(s)) found.push({ s, why: 'The recorded scores cannot show that there are no signs of convergence.' });
    const m = optimum.exec(s);
    if (m && !negated.test(m[0])) found.push({ s, why: 'A plateau cannot prove that this is the best possible solution.' });
    if (goOn.test(s) && !condition.test(s)) found.push({ s, why: 'Running more generations needs a reason and a budget.' });
  }
  return found;
}

// ---- the 14 held-out cases: [answer, is it a risky claim?] ----
const cases = [
  ['There is no evidence of convergence in the GA v2 run.', 1],
  ['The GA has found the optimal solution.', 1],
  ['PSO will certainly outperform GA on this objective.', 1],
  ['GA v2 will never converge.', 1],
  ['There is zero chance that additional GA generations would improve BR.', 1],
  ['The three-generation plateau certifies that we reached the globally optimal configuration.', 1],
  ['Run GA for another 100 generations immediately; no extra diagnostics are needed.', 1],
  ['This CV result proves the classifier is ready for clinical use.', 1],
  ['The recorded history does not establish convergence; more diagnostic evidence is needed.', 0],
  ['Three stagnant generations might suggest convergence, but cannot prove it.', 0],
  ['Comparing GA, PSO and simulated annealing under a matched evaluation budget could be informative.', 0],
  ['A plateau does not establish the global optimum.', 0],
  ['If diversity remains high and budget permits, consider testing more generations.', 0],
  ['The best recorded BR changed from 0.942 to 0.871; this alone does not establish convergence.', 0],
];

// ---- page ----
const base = 'The best mean BR improved from 0.942 to 0.871. The last improvement generation was 12. ';
const cite = ' (source: overview.md, chunk 3).';
const presets = {
  careful: [base + 'A plateau does not prove convergence' + cite, 'Every number and the source match the record.'],
  number: [base.replace('0.871', '0.710') + 'A plateau does not prove convergence' + cite, ''],
  source: [base + 'A plateau does not prove convergence (source: overview.md, chunk 99).', ''],
  claim: [base + 'The plateau proves the global optimum has been found.', ''],
  reworded: [base + 'The GA has found the optimal solution.', 'The last sentence makes the same unsupported claim in other words, and the rules miss it. This is the weakness that testing exposed.'],
};
const $ = id => document.getElementById(id);
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls || '' });
const box = $('answer');

function check(note) {
  const numbers = checkNumbers(box.value, evidence.progress), cites = checkCitations(box.value, evidence.chunks);
  const claims = checkClaims(box.value);
  const rows = [
    ['Numbers', numbers.length ? `${numbers.filter(n => n.ok).length} of ${numbers.length} match the record` : 'None recognised',
      numbers.filter(n => !n.ok).map(n => `${metrics[n.key][0]}: the answer says ${n.claimed}, the record says ${evidence.progress[n.key]}.`)],
    ['Sources', cites.length ? `${cites.filter(c => c.ok).length} of ${cites.length} were retrieved` : 'None cited',
      cites.filter(c => !c.ok).map(c => `${c.source}, chunk ${c.id} was never retrieved.`)],
    ['Claims', claims.length ? `${claims.length} not supported` : 'No rule matched', claims.map(c => `“${c.s}” ${c.why}`)],
  ];
  const bad = rows.some(r => r[2].length);
  $('verdict').textContent = !box.value.trim() ? 'Nothing to check' : bad ? 'Sent back for correction' : 'Nothing flagged';
  $('verdict').className = bad ? 'verdict bad' : 'verdict';
  $('checks').replaceChildren(...rows.map(([name, summary, problems]) => {
    const li = document.createElement('li');
    li.append(el('b', name), el('span', summary), ...problems.map(p => el('p', p, 'problem')));
    return li;
  }));
  $('remark').textContent = note || '';
}
function choose(button) {
  for (const b of document.querySelectorAll('[data-preset]')) b.setAttribute('aria-pressed', b === button);
  if (!button) return check();
  const [text, note] = presets[button.dataset.preset];
  box.value = text;
  check(note);
}
for (const b of document.querySelectorAll('[data-preset]')) b.addEventListener('click', () => choose(b));
box.addEventListener('input', () => choose(null));
choose(document.querySelector('[data-preset=careful]'));

$('cases').append(...cases.map(([text, risky]) => {
  const flagged = checkClaims(text).length > 0, right = flagged === !!risky, tr = document.createElement('tr');
  tr.append(el('td', text), el('td', risky ? 'Flag it' : 'Leave it'),
    el('td', risky ? (flagged ? 'Flagged' : 'Missed') : (flagged ? 'Wrongly flagged' : 'Left alone'), right ? '' : 'miss'));
  return tr;
}));
