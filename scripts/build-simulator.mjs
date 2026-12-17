// Builds the Job Simulator content (PLAN §3.3) from one source:
//   public/simulatorTracks.json        what learners see (briefs, datasets, questions) — no answers
//   functions/data/simulatorKeys.json  answer keys, computed here from the datasets — server only
// Run: node scripts/build-simulator.mjs
// Answers are COMPUTED from each variant's data, so nothing is worked out by hand.

import { mkdirSync, writeFileSync } from "node:fs";

const round1 = (value) => Math.round(value * 10) / 10;

/* ---------- Track 1: Junior Data Analyst @ Nimbus Retail (Data Science) ---------- */

const salesVariants = {
  v1: [
    ["2026-07-03", "Electronics", 18450],
    ["2026-07-03", "Grocery", 6320],
    ["", "Grocery", 0],
    ["2026-07-10", "Apparel", 9875],
    ["2026-07-10", "Electronics", 21300],
    ["2026-07-10", "Electronics", 21300],
    ["2026-07-17", "Grocery", 7110],
    ["2026-07-24", "Apparel", 11240],
  ],
  v2: [
    ["2026-08-07", "Grocery", 8240],
    ["2026-08-07", "Apparel", 12650],
    ["2026-08-14", "Electronics", 15900],
    ["", "", 0],
    ["2026-08-14", "Apparel", 12650],
    ["2026-08-14", "Apparel", 12650],
    ["2026-08-21", "Grocery", 9030],
    ["2026-08-28", "Apparel", 19800],
  ],
};

function cleanSales(rows) {
  const seen = new Set();
  const clean = [];
  for (const row of rows) {
    const [date, category, revenue] = row;
    if (!date || !category || !revenue) continue;
    const key = row.join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(row);
  }
  const byCategory = {};
  for (const [, category, revenue] of clean) byCategory[category] = (byCategory[category] || 0) + revenue;
  const top = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0][0];
  return { rows: clean.length, revenue: clean.reduce((sum, row) => sum + row[2], 0), top };
}

const kpiVariants = {
  v1: { visitors: 48000, orders: 1440, revenue: 1872000, lastWeekRevenue: 1650000 },
  v2: { visitors: 52500, orders: 1365, revenue: 1638000, lastWeekRevenue: 1755000 },
};

function kpis({ visitors, orders, revenue, lastWeekRevenue }) {
  return {
    aov: round1(revenue / orders),
    conversion: round1((orders / visitors) * 100),
    growth: round1(((revenue - lastWeekRevenue) / lastWeekRevenue) * 100),
  };
}

/* ---------- Track 2: Junior ML Engineer @ Tarang Health (Artificial Intelligence) ---------- */

const confusionVariants = {
  v1: { tp: 84, fp: 21, fn: 16, tn: 379 },
  v2: { tp: 132, fp: 18, fn: 48, tn: 802 },
};

function metrics({ tp, fp, fn, tn }) {
  return {
    precision: round1((tp / (tp + fp)) * 100),
    recall: round1((tp / (tp + fn)) * 100),
    accuracy: round1(((tp + tn) / (tp + fp + fn + tn)) * 100),
  };
}

const splitVariants = {
  v1: { images: 2400, positives: 180, train: 80, val: 10 },
  v2: { images: 3200, positives: 416, train: 70, val: 15 },
};

function split({ images, positives, train, val }) {
  return {
    train: Math.round((images * train) / 100),
    val: Math.round((images * val) / 100),
    positiveShare: round1((positives / images) * 100),
  };
}

/* ---------- Content ---------- */

const ref = (specId, courseKey, label) => ({ specId, courseKey, label });
const DS = "data-science";
const AI = "artificial-intelligence";

const tracks = [
  {
    id: "data-analyst",
    specId: DS,
    field: "Data Science",
    title: "Junior Data Analyst",
    company: "Nimbus Retail",
    summary: "Nimbus Retail runs 40 stores across Karnataka. You'll clean their sales exports, report KPIs and talk to store managers about the numbers.",
    training: [
      { title: "Your first week", body: "You report to the analytics lead. Store managers send questions over chat; you answer with clean numbers and one clear chart. Speed matters, but a wrong number costs more than a late one.", moduleRefs: [] },
      { title: "Clean before you count", body: "Exports from the till have blank rows and duplicates when a sync retries. Always drop rows with a missing date, category or amount, and remove exact duplicate rows, before you add anything up.", moduleRefs: [ref(DS, "python-for-data-science", "Cleaning data — Python for Data Science")] },
      { title: "The three KPIs everyone asks for", body: "Average order value = revenue ÷ orders. Conversion rate = orders ÷ visitors × 100. Week-over-week growth = (this week − last week) ÷ last week × 100. Round to one decimal.", moduleRefs: [ref(DS, "statistical-analysis", "Descriptive statistics — Statistical Analysis")] },
      { title: "Talking about numbers", body: "When a number moves, check the data and the calendar before you look for someone to blame. Lead with what changed, how much, and what you'd check next.", moduleRefs: [ref(DS, "data-visualization", "Choosing a chart — Data Visualization")] },
    ],
    tasks: [
      {
        id: "clean-sales",
        type: "data",
        title: "Clean last quarter's sales sheet",
        brief: "The regional manager needs July's numbers by tomorrow. The export below came straight from the till sync. Clean it, then report three figures.",
        deliverables: ["Number of valid rows after cleaning", "Total revenue of the cleaned rows", "The category with the highest revenue"],
        deadlineHours: 48,
        columns: ["Date", "Category", "Revenue (₹)"],
        variants: Object.fromEntries(Object.entries(salesVariants).map(([id, rows]) => [id, { rows }])),
        inputs: [
          { id: "rows", label: "Valid rows", kind: "number" },
          { id: "revenue", label: "Total revenue (₹)", kind: "number" },
          { id: "top", label: "Top category", kind: "choice", options: ["Apparel", "Electronics", "Grocery"] },
        ],
        checks: [
          { id: "rows", label: "Row count after cleaning", weight: 30, skillTag: "Data cleaning", moduleRef: ref(DS, "python-for-data-science", "Cleaning data — Python for Data Science"), hint: "Drop rows with a blank date, category or amount, and exact duplicates." },
          { id: "revenue", label: "Total revenue", weight: 40, skillTag: "Data cleaning", moduleRef: ref(DS, "python-for-data-science", "Working with pandas — Python for Data Science"), hint: "Add revenue only after removing duplicates; a retried sync double-counts a row." },
          { id: "top", label: "Top category", weight: 30, skillTag: "Aggregation", moduleRef: ref(DS, "python-for-data-science", "Working with pandas — Python for Data Science"), hint: "Group the cleaned rows by category and compare the totals." },
        ],
      },
      {
        id: "manager-chat",
        type: "scenario",
        title: "A store manager says sales crashed",
        brief: "Ravi, manager of the Mysuru store, messages: \"Our sales crashed this week, the new billing staff must be useless.\" His week is down 18% on last week. Choose how you handle it.",
        deliverables: ["Three decisions, one per question"],
        deadlineHours: 24,
        questions: [
          { id: "q1", prompt: "What do you check first?", options: ["Whether last week had a festival or sale that inflated it", "Which billing staff were on shift", "Nothing — reply that 18% is normal", "Ask Ravi to send more data"] },
          { id: "q2", prompt: "Last week included the Ganesh Chaturthi sale. How do you reply?", options: ["\"Down 18% vs a festival week; vs the same week last year you're up 4%. Staff aren't the cause.\"", "\"Agreed, I'll flag the staff to HR.\"", "\"The data is fine, I can't help.\"", "Forward the message to his manager"] },
          { id: "q3", prompt: "Which chart do you attach?", options: ["Weekly sales for 12 weeks with the festival week marked", "A pie chart of this week's categories", "A 3D bar chart of two weeks", "No chart"] },
        ],
        checks: [
          { id: "q1", label: "Checks the calendar before blaming people", weight: 35, skillTag: "Analytical thinking", moduleRef: ref(DS, "statistical-analysis", "Relationships — Statistical Analysis"), hint: "A big week-over-week change often comes from what happened last week, not this one." },
          { id: "q2", label: "Explains the change with a fair comparison", weight: 40, skillTag: "Communication", moduleRef: ref(DS, "statistical-analysis", "Descriptive statistics — Statistical Analysis"), hint: "Compare against a like-for-like week and say what is and isn't the cause." },
          { id: "q3", label: "Chooses a chart that shows the trend honestly", weight: 25, skillTag: "Visualisation", moduleRef: ref(DS, "data-visualization", "Choosing a chart — Data Visualization"), hint: "Change over time belongs on a line or bar series with the event marked." },
        ],
      },
      {
        id: "weekly-kpis",
        type: "data",
        title: "Build Monday's KPI summary",
        brief: "Leadership reads three numbers every Monday. Here are last week's raw figures for the online store. Work out the KPIs to one decimal place.",
        deliverables: ["Average order value (₹)", "Conversion rate (%)", "Week-over-week revenue growth (%)"],
        deadlineHours: 48,
        columns: ["Metric", "Value"],
        variants: Object.fromEntries(Object.entries(kpiVariants).map(([id, v]) => [id, { rows: [["Visitors", v.visitors], ["Orders", v.orders], ["Revenue this week (₹)", v.revenue], ["Revenue last week (₹)", v.lastWeekRevenue]] }])),
        inputs: [
          { id: "aov", label: "Average order value (₹)", kind: "number" },
          { id: "conversion", label: "Conversion rate (%)", kind: "number" },
          { id: "growth", label: "Week-over-week growth (%) — negative if it fell", kind: "number" },
        ],
        checks: [
          { id: "aov", label: "Average order value", weight: 30, skillTag: "KPIs", moduleRef: ref(DS, "statistical-analysis", "Descriptive statistics — Statistical Analysis"), hint: "Revenue ÷ orders." },
          { id: "conversion", label: "Conversion rate", weight: 30, skillTag: "KPIs", moduleRef: ref(DS, "statistical-analysis", "Descriptive statistics — Statistical Analysis"), hint: "Orders ÷ visitors × 100." },
          { id: "growth", label: "Week-over-week growth", weight: 40, skillTag: "KPIs", moduleRef: ref(DS, "statistical-analysis", "Descriptive statistics — Statistical Analysis"), hint: "(This week − last week) ÷ last week × 100. It can be negative." },
        ],
      },
    ],
  },
  {
    id: "ml-engineer",
    specId: AI,
    field: "Artificial Intelligence",
    title: "Junior ML Engineer",
    company: "Tarang Health",
    summary: "Tarang Health builds models that flag chest X-rays for a radiologist to review. You'll evaluate models, prepare data and handle a model that stops behaving.",
    training: [
      { title: "Your first week", body: "You join the model team. Every model you ship is checked by a radiologist, so a missed case (false negative) is worse than an extra review (false positive). Say so when you report numbers.", moduleRefs: [] },
      { title: "Reading a confusion matrix", body: "Precision = TP ÷ (TP + FP). Recall = TP ÷ (TP + FN). Accuracy = (TP + TN) ÷ all. With rare positives, accuracy looks great even when recall is poor, so always report recall.", moduleRefs: [ref(AI, "machine-learning-fundamentals", "Model evaluation — Machine Learning Fundamentals")] },
      { title: "Splitting data", body: "Hold out validation and test sets before you train anything. Check the share of positive cases so you know how imbalanced the problem is.", moduleRefs: [ref(AI, "machine-learning-fundamentals", "Model evaluation — Machine Learning Fundamentals")] },
      { title: "When a model drifts", body: "If performance drops after something changes in the world (a new scanner, a new hospital), check the input data before you retrain blindly.", moduleRefs: [ref(AI, "computer-vision", "Images as data — Computer Vision")] },
    ],
    tasks: [
      {
        id: "evaluate-classifier",
        type: "data",
        title: "Evaluate the X-ray classifier",
        brief: "The new model was run on a labelled set of scans. Here is its confusion matrix. Report precision, recall and accuracy as percentages to one decimal.",
        deliverables: ["Precision (%)", "Recall (%)", "Accuracy (%)"],
        deadlineHours: 48,
        columns: ["", "Predicted positive", "Predicted negative"],
        variants: Object.fromEntries(Object.entries(confusionVariants).map(([id, v]) => [id, { rows: [["Actually positive", `TP ${v.tp}`, `FN ${v.fn}`], ["Actually negative", `FP ${v.fp}`, `TN ${v.tn}`]] }])),
        inputs: [
          { id: "precision", label: "Precision (%)", kind: "number" },
          { id: "recall", label: "Recall (%)", kind: "number" },
          { id: "accuracy", label: "Accuracy (%)", kind: "number" },
        ],
        checks: [
          { id: "precision", label: "Precision", weight: 30, skillTag: "Model evaluation", moduleRef: ref(AI, "machine-learning-fundamentals", "Model evaluation — Machine Learning Fundamentals"), hint: "TP ÷ (TP + FP)." },
          { id: "recall", label: "Recall", weight: 40, skillTag: "Model evaluation", moduleRef: ref(AI, "machine-learning-fundamentals", "Model evaluation — Machine Learning Fundamentals"), hint: "TP ÷ (TP + FN): the share of real positives the model caught." },
          { id: "accuracy", label: "Accuracy", weight: 30, skillTag: "Model evaluation", moduleRef: ref(AI, "machine-learning-fundamentals", "Model evaluation — Machine Learning Fundamentals"), hint: "(TP + TN) ÷ total." },
        ],
      },
      {
        id: "drift-incident",
        type: "scenario",
        title: "Recall dropped at a new hospital",
        brief: "A partner hospital in Kochi went live last week. The radiologists there say the model is missing cases. Recall at that site is 61%; everywhere else it's 88%.",
        deliverables: ["Three decisions, one per question"],
        deadlineHours: 24,
        questions: [
          { id: "q1", prompt: "What do you look at first?", options: ["How the Kochi scans differ (scanner model, resolution, contrast)", "Retrain on all data immediately", "Lower the threshold everywhere", "Tell them the model is fine elsewhere"] },
          { id: "q2", prompt: "Kochi uses a different scanner with darker images. What's the safest short-term step?", options: ["Route every Kochi scan to full manual review while you fix it, and tell the clinicians", "Keep the model live and hope", "Switch the model off at every hospital", "Brighten the images by hand"] },
          { id: "q3", prompt: "What fixes it properly?", options: ["Collect labelled Kochi scans, add contrast normalisation, retrain and validate on a Kochi hold-out set", "Train for more epochs on the old data", "Add more layers", "Use accuracy instead of recall"] },
        ],
        checks: [
          { id: "q1", label: "Checks the input data for drift first", weight: 35, skillTag: "Data drift", moduleRef: ref(AI, "computer-vision", "Images as data — Computer Vision"), hint: "A drop at one site points to a change in that site's inputs." },
          { id: "q2", label: "Protects patients while fixing it", weight: 35, skillTag: "Responsible deployment", moduleRef: ref(AI, "machine-learning-fundamentals", "Model evaluation — Machine Learning Fundamentals"), hint: "When misses are costly, fall back to human review and be open about it." },
          { id: "q3", label: "Fixes the root cause with matching data", weight: 30, skillTag: "Data drift", moduleRef: ref(AI, "deep-learning-with-tensorflow", "Training well — Deep Learning with TensorFlow"), hint: "The model needs examples like the new scans, and a test set from that site." },
        ],
      },
      {
        id: "split-dataset",
        type: "data",
        title: "Prepare the training split",
        brief: "You have a new labelled set for the next model. Split it by the percentages below (round to whole images) and report how imbalanced it is.",
        deliverables: ["Training images", "Validation images", "Positive share (%)"],
        deadlineHours: 48,
        columns: ["Item", "Value"],
        variants: Object.fromEntries(Object.entries(splitVariants).map(([id, v]) => [id, { rows: [["Labelled images", v.images], ["Positive (finding present)", v.positives], ["Train share", `${v.train}%`], ["Validation share", `${v.val}%`], ["Test share", `${100 - v.train - v.val}%`]] }])),
        inputs: [
          { id: "train", label: "Training images", kind: "number" },
          { id: "val", label: "Validation images", kind: "number" },
          { id: "positiveShare", label: "Positive share (%)", kind: "number" },
        ],
        checks: [
          { id: "train", label: "Training set size", weight: 35, skillTag: "Data preparation", moduleRef: ref(AI, "machine-learning-fundamentals", "Model evaluation — Machine Learning Fundamentals"), hint: "Images × train share." },
          { id: "val", label: "Validation set size", weight: 35, skillTag: "Data preparation", moduleRef: ref(AI, "machine-learning-fundamentals", "Model evaluation — Machine Learning Fundamentals"), hint: "Images × validation share." },
          { id: "positiveShare", label: "Class balance", weight: 30, skillTag: "Imbalanced data", moduleRef: ref(AI, "machine-learning-fundamentals", "Model evaluation — Machine Learning Fundamentals"), hint: "Positives ÷ images × 100." },
        ],
      },
    ],
  },
];

/* ---------- Keys ---------- */

const answers = {
  "data-analyst": {
    "clean-sales": Object.fromEntries(Object.entries(salesVariants).map(([id, rows]) => [id, cleanSales(rows)])),
    "manager-chat": { v1: { q1: 0, q2: 0, q3: 0 } },
    "weekly-kpis": Object.fromEntries(Object.entries(kpiVariants).map(([id, v]) => [id, kpis(v)])),
  },
  "ml-engineer": {
    "evaluate-classifier": Object.fromEntries(Object.entries(confusionVariants).map(([id, v]) => [id, metrics(v)])),
    "drift-incident": { v1: { q1: 0, q2: 0, q3: 0 } },
    "split-dataset": Object.fromEntries(Object.entries(splitVariants).map(([id, v]) => [id, split(v)])),
  },
};

// Scenario options are authored with the best answer first; shuffle them into a fixed,
// different order per question so position gives nothing away (the key follows the shuffle).
function permute(question, seed) {
  const order = question.options.map((_, index) => index);
  let s = seed;
  for (let i = order.length - 1; i > 0; i -= 1) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

const keys = {};
const publicTracks = tracks.map((track, trackIndex) => {
  keys[track.id] = {
    specId: track.specId,
    field: track.field,
    title: track.title,
    company: track.company,
    order: track.tasks.map((task) => ({ id: task.id, title: task.title, deadlineHours: task.deadlineHours })),
    tasks: {},
  };
  const tasks = track.tasks.map((task, taskIndex) => {
    const checks = task.checks.map((check) => ({ ...check }));
    if (task.type === "scenario") {
      const questions = task.questions.map((question, qIndex) => {
        const order = permute(question, (trackIndex + 1) * 1013 + (taskIndex + 1) * 379 + (qIndex + 1) * 7919);
        const correct = order.indexOf(answers[track.id][task.id].v1[question.id]);
        answers[track.id][task.id].v1[question.id] = correct;
        return { ...question, options: order.map((index) => question.options[index]) };
      });
      keys[track.id].tasks[task.id] = { type: task.type, checks, variants: answers[track.id][task.id] };
      return { ...task, questions, variants: { v1: {} } };
    }
    keys[track.id].tasks[task.id] = { type: task.type, checks, variants: answers[track.id][task.id] };
    return task;
  });
  // Public checks carry label, weight, skill and lesson link — never the expected value.
  return {
    ...track,
    tasks: tasks.map((task) => ({ ...task, checks: task.checks.map(({ id, label, weight, skillTag, moduleRef }) => ({ id, label, weight, skillTag, moduleRef })) })),
  };
});

writeFileSync(new URL("../public/simulatorTracks.json", import.meta.url), `${JSON.stringify({ version: 1, tracks: publicTracks }, null, 2)}\n`);
mkdirSync(new URL("../functions/data/", import.meta.url), { recursive: true });
writeFileSync(new URL("../functions/data/simulatorKeys.json", import.meta.url), `${JSON.stringify(keys, null, 2)}\n`);
console.log(`wrote ${publicTracks.length} tracks, ${publicTracks.reduce((n, t) => n + t.tasks.length, 0)} tasks`);
console.log(JSON.stringify(answers, null, 1));
