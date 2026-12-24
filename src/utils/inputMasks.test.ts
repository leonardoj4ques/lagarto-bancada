import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBrlInputFromNumber,
  joinBatchCode,
  maskBrlCurrencyInput,
  parseBrlInput,
  splitBatchCode,
} from './inputMasks';

test('maskBrlCurrencyInput formats digits right-to-left in pt-BR centavos', () => {
  assert.equal(maskBrlCurrencyInput(''), '');
  assert.equal(maskBrlCurrencyInput('0'), '');
  assert.equal(maskBrlCurrencyInput('0,00'), '');
  assert.equal(maskBrlCurrencyInput('5'), '0,05');
  assert.equal(maskBrlCurrencyInput('48'), '0,48');
  assert.equal(maskBrlCurrencyInput('4800'), '48,00');
  assert.equal(maskBrlCurrencyInput('125050'), '1.250,50');
  assert.equal(maskBrlCurrencyInput('R$ 85,90'), '85,90');
});

test('parseBrlInput parses masked pt-BR strings and plain numbers safely', () => {
  assert.equal(parseBrlInput(''), null);
  assert.equal(parseBrlInput('48,00'), 48);
  assert.equal(parseBrlInput('1.250,50'), 1250.5);
  assert.equal(parseBrlInput('R$ 34,90'), 34.9);
  assert.equal(parseBrlInput('48.5'), 48.5);
  assert.ok(Number.isNaN(parseBrlInput('abc')));
  assert.equal(formatBrlInputFromNumber(1250.5), '1.250,50');
});

test('splitBatchCode and joinBatchCode keep slash structure cleanly', () => {
  assert.deepEqual(splitBatchCode('01/26'), { seq: '01', year: '26' });
  assert.deepEqual(splitBatchCode('05/'), { seq: '05', year: '' });
  assert.deepEqual(splitBatchCode(''), { seq: '', year: '' });
  assert.equal(joinBatchCode('01', '26'), '01/26');
  assert.equal(joinBatchCode('05', ''), '05/');
  assert.equal(joinBatchCode('', ''), '');
});
