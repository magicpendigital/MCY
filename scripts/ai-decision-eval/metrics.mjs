// Pure metric helpers for the D0 evaluation (no I/O). Each function is unit-tested on hand-computed fixtures in
// tests/ai-decision-eval.test.mjs.

const ratio = (num, den) => (den === 0 ? null : num / den);

/** Binary metrics from items {y: boolean, yhat: boolean}. Rates are null when undefined (no positives etc.). */
export function binaryMetrics(items) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (const { y, yhat } of items) {
    if (y && yhat) tp++;
    else if (!y && yhat) fp++;
    else if (!y && !yhat) tn++;
    else fn++;
  }
  const precision = ratio(tp, tp + fp);
  const recall = ratio(tp, tp + fn);
  const f1 = precision === null || recall === null || precision + recall === 0 ? null : (2 * precision * recall) / (precision + recall);
  return { n: items.length, tp, fp, tn, fn, accuracy: ratio(tp + tn, items.length), precision, recall, f1, fpr: ratio(fp, fp + tn) };
}

/** Share of positives (y true) whose probability p reaches t. */
export function recallAtThreshold(items, t) {
  const positives = items.filter(item => item.y);
  return ratio(positives.filter(item => item.p >= t).length, positives.length);
}

/** Share of negatives (y false) whose probability p reaches t (a false stop when the question is a stop). */
export function falsePositiveRateAtThreshold(items, t) {
  const negatives = items.filter(item => !item.y);
  return ratio(negatives.filter(item => item.p >= t).length, negatives.length);
}

/**
 * Reliability bins and expected calibration error. items: {p in [0,1], y: 0|1|boolean}; equal-width bins over [0,1],
 * p = 1 falls in the last bin. ECE = sum over bins of (n_bin / N) * |mean p - mean y|.
 */
export function calibration(items, bins = 10) {
  const table = Array.from({ length: bins }, (_, i) => ({ lo: i / bins, hi: (i + 1) / bins, n: 0, sumP: 0, sumY: 0 }));
  for (const { p, y } of items) {
    const index = Math.min(bins - 1, Math.max(0, Math.floor(p * bins)));
    table[index].n++;
    table[index].sumP += p;
    table[index].sumY += y ? 1 : 0;
  }
  const n = items.length;
  let ece = 0;
  const rows = table.map(bin => {
    const meanP = bin.n ? bin.sumP / bin.n : null;
    const meanY = bin.n ? bin.sumY / bin.n : null;
    if (bin.n) ece += (bin.n / n) * Math.abs(meanP - meanY);
    return { lo: bin.lo, hi: bin.hi, n: bin.n, meanP, meanY };
  });
  return { n, ece: n ? ece : null, bins: rows };
}

/** Coverage and accuracy when only answers with confidence >= c are accepted. items: {confidence, correct}. */
export function selectiveAccuracy(items, c) {
  const covered = items.filter(item => item.confidence >= c);
  return { threshold: c, coverage: ratio(covered.length, items.length), accuracy: ratio(covered.filter(item => item.correct).length, covered.length), n: covered.length };
}

export function confusion(pairs, labels) {
  const matrix = Object.fromEntries(labels.map(gold => [gold, Object.fromEntries(labels.map(pred => [pred, 0]))]));
  for (const { gold, pred } of pairs) {
    if (!(gold in matrix)) continue;
    const column = pred in matrix[gold] ? pred : null;
    if (column) matrix[gold][column]++;
  }
  return matrix;
}

/** Accuracy and macro-F1 over the gold labels that occur. */
export function multiclassMetrics(pairs, labels) {
  const accuracy = ratio(pairs.filter(pair => pair.gold === pair.pred).length, pairs.length);
  const f1s = [];
  for (const label of labels) {
    const items = pairs.map(pair => ({ y: pair.gold === label, yhat: pair.pred === label }));
    if (!items.some(item => item.y)) continue;
    const { f1 } = binaryMetrics(items);
    f1s.push(f1 ?? 0);
  }
  return { n: pairs.length, accuracy, macroF1: f1s.length ? f1s.reduce((a, b) => a + b, 0) / f1s.length : null };
}

/** Nearest-rank percentile (q in 0..100). */
export function percentile(values, q) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((q / 100) * sorted.length));
  return sorted[rank - 1];
}

/**
 * Highest threshold in `grid` whose recall still reaches `target` (higher threshold = fewer false stops).
 * Returns null when no threshold reaches the target.
 */
export function pickStopThreshold(items, grid, target) {
  let best = null;
  for (const t of [...grid].sort((a, b) => a - b)) if ((recallAtThreshold(items, t) ?? 0) >= target) best = t;
  return best;
}

/** Lowest confidence threshold in `grid` whose selective accuracy reaches `target` with coverage >= minCoverage. */
export function pickConfidenceThreshold(items, grid, target, minCoverage) {
  for (const c of [...grid].sort((a, b) => a - b)) {
    const s = selectiveAccuracy(items, c);
    if (s.accuracy !== null && s.accuracy >= target && (s.coverage ?? 0) >= minCoverage) return c;
  }
  return null;
}
