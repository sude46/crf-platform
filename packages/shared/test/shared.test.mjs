import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEmptyData,
  evaluateRule,
  flattenFields,
  mergeWithSchema,
  validateSections,
} from '../dist/index.js';

test('规则引擎支持变量、比较与逻辑组合', () => {
  const context = { demographics: { sex: 2, age: 30 } };
  assert.equal(evaluateRule({ '==': [{ var: 'demographics.sex' }, 2] }, context), true);
  assert.equal(
    evaluateRule(
      { and: [{ '==': [{ var: 'demographics.sex' }, 2] }, { '>': [{ var: 'demographics.age' }, 18] }] },
      context,
    ),
    true,
  );
  assert.equal(evaluateRule({ '>': [{ var: 'demographics.age' }, 40] }, context), false);
});

test('字段条件显隐与必填校验生效', () => {
  const sections = [
    {
      key: 'demographics',
      title: '人口学资料',
      stageScope: ['admission'],
      fields: [
        { key: 'sex', label: '性别', type: 'radio', required: true },
        {
          key: 'pregnancy',
          label: '是否妊娠',
          type: 'radio',
          visibleWhen: { '==': [{ var: 'demographics.sex' }, 2] },
          requiredWhen: { '==': [{ var: 'demographics.sex' }, 2] },
        },
        { key: 'height', label: '身高', type: 'number', validators: { min: 50, max: 250 } },
      ],
    },
  ];

  const maleErrors = validateSections(sections, { demographics: { sex: 1, height: 170 } });
  assert.equal(maleErrors.length, 0);

  const femaleErrors = validateSections(sections, { demographics: { sex: 2, height: 170 } });
  assert.equal(femaleErrors.length, 1);
  assert.equal(femaleErrors[0].path, 'demographics.pregnancy');

  const rangeErrors = validateSections(sections, { demographics: { sex: 1, height: 300 } });
  assert.equal(rangeErrors.some((error) => error.path === 'demographics.height'), true);
});

test('空数据生成、扁平化与读时合并', () => {
  const sections = [
    {
      key: 'demographics',
      title: '人口学资料',
      stageScope: ['admission'],
      fields: [
        { key: 'name', label: '姓名', type: 'text' },
        { key: 'height', label: '身高', type: 'number', unit: 'cm' },
        {
          key: 'contact',
          label: '联系人',
          type: 'group',
          fields: [{ key: 'phone', label: '电话', type: 'text' }],
        },
      ],
    },
  ];

  const empty = createEmptyData(sections);
  assert.deepEqual(empty, {
    demographics: { name: null, height: null, contact: { phone: null } },
  });

  const merged = mergeWithSchema(sections, { demographics: { name: '张三' } });
  assert.deepEqual(merged, {
    demographics: { name: '张三', height: null, contact: { phone: null } },
  });

  const flat = flattenFields(sections);
  assert.deepEqual(
    flat.map((field) => field.path),
    ['demographics.name', 'demographics.height', 'demographics.contact.phone'],
  );
});
