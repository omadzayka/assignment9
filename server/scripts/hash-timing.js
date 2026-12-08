// Experiment for reasoning question 2: how long does one bcrypt hash take per cost factor?
//   node scripts/hash-timing.js            (costs 10, 12 and 14, 3 runs each)
import bcrypt from 'bcrypt';

const password = 'correct horse battery staple';
for (const cost of [10, 12, 14]) {
  const times = [];
  for (let i = 0; i < 3; i++) {
    const start = performance.now();
    await bcrypt.hash(password, cost);
    times.push(performance.now() - start);
  }
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  console.log(`cost ${cost}: ${times.map((t) => t.toFixed(0)).join(' / ')} ms (average ${avg.toFixed(0)} ms)`);
}
