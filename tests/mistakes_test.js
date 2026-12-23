const fs = require('fs'), assert = require('assert');
global.window = { TM: {} }; const TM = window.TM; const got = [];
TM.Rewards = { wpm: () => 0, accuracy: () => 0 }; TM.Mistakes = { add: w => got.push(...w) };
eval(fs.readFileSync(__dirname + '/../js/core/engine.js', 'utf8'));
const s = new TM.TypingSession({ text: 'cat dog' });
for (const c of 'cxt dxg') s.key(c);
assert.deepStrictEqual(got, ['cat', 'dog']);
console.log('2 missed words recorded: PASS');
