const test = require('node:test');
const assert = require('node:assert/strict');
const { generateHarness } = require('../src/utils/harnessGenerator');

test('generateHarness infers a C++ harness from source when no harnessConfig exists', () => {
  const sourceCode = `class Solution {
  public:
    vector<int> twoSum(vector<int>& nums, int target) {
      return {};
    }
};`;

  const harness = generateHarness('cpp', sourceCode, { title: 'Two Sum' });

  assert.match(harness, /int main\(\)/);
  assert.match(harness, /class Solution/);
  assert.ok(harness.includes('return 0;'));
});
