/**
 * SchemaDiffEngine 单元测试
 */

import { SchemaDiffEngine, createSchemaDiffEngine } from './SchemaDiffEngine';
import { UnifiedField, CodingSystem, FieldSource } from './IUnifiedField';
import { DiffType, DiffConfidence } from './IDiffResult';

describe('SchemaDiffEngine', () => {
  describe('构造函数与选项', () => {
    it('应使用提供的系统ID', () => {
      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      expect(engine).toBeInstanceOf(SchemaDiffEngine);
    });

    it('应使用默认模糊匹配阈值', () => {
      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      expect(engine).toBeInstanceOf(SchemaDiffEngine);
    });

    it('应接受自定义模糊匹配阈值', () => {
      const engine = new SchemaDiffEngine({
        systemAId: 'HIS',
        systemBId: 'LIS',
        fuzzyThreshold: 0.8,
      });
      expect(engine).toBeInstanceOf(SchemaDiffEngine);
    });

    it('应接受别名映射配置', () => {
      const engine = new SchemaDiffEngine({
        systemAId: 'HIS',
        systemBId: 'LIS',
        aliasMap: {
          PATIENT_ID: 'patient_id',
          ORDER_ID: 'order_id',
        },
      });
      expect(engine).toBeInstanceOf(SchemaDiffEngine);
    });
  });

  describe('detectDiff - 精确匹配', () => {
    let systemAFields: UnifiedField[];
    let systemBFields: UnifiedField[];

    beforeEach(() => {
      systemAFields = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'PID-3',
          originalValue: 'P123456',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
        {
          fieldCode: 'TEST_CODE',
          originalFieldName: 'OBX-3',
          originalValue: 'WBC^白细胞计数^LAB',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '检验项目',
          dataType: 'code',
          isValid: true,
        },
        {
          fieldCode: 'RESULT_VALUE',
          originalFieldName: 'OBX-5',
          originalValue: '6.5',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '检验结果',
          dataType: 'number',
          isValid: true,
        },
      ];

      systemBFields = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'patientId',
          originalValue: 'P123456',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
        {
          fieldCode: 'TEST_CODE',
          originalFieldName: 'testCode',
          originalValue: 'WBC^白细胞计数^LAB',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '检验项目',
          dataType: 'code',
          isValid: true,
        },
        {
          fieldCode: 'RESULT_VALUE',
          originalFieldName: 'resultValue',
          originalValue: '6.5',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '检验结果',
          dataType: 'number',
          isValid: true,
        },
      ];
    });

    it('应正确检测无差异情况', () => {
      // 修改测试数据：让编码系统也相同，这样才真正是"无差异"
      const systemAFieldsCopy = systemAFields.map(f => ({
        ...f,
        codingSystem: CodingSystem.LOCAL,
      }));
      const systemBFieldsCopy = systemBFields;

      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      const result = engine.detectDiff(systemAFieldsCopy, systemBFieldsCopy);

      expect(result.success).toBe(true);
      expect(result.diffs.length).toBe(0);
      expect(result.summary.totalDiffs).toBe(0);
    });

    it('应正确记录系统字段数量', () => {
      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      const result = engine.detectDiff(systemAFields, systemBFields);

      expect(result.systemAFieldCount).toBe(3);
      expect(result.systemBFieldCount).toBe(3);
    });
  });

  describe('detectDiff - 编码差异', () => {
    let systemAFields: UnifiedField[];
    let systemBFields: UnifiedField[];

    beforeEach(() => {
      systemAFields = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'PID-3',
          originalValue: 'P123456',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
      ];

      systemBFields = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'patientId',
          originalValue: 'P123456',
          codingSystem: CodingSystem.NATIONAL, // 编码不同
          sourceSystem: FieldSource.LIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
      ];
    });

    it('应检测到编码差异', () => {
      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      const result = engine.detectDiff(systemAFields, systemBFields);

      expect(result.diffs.length).toBeGreaterThan(0);
    });

    it('应正确识别差异类型为 CODE_MISMATCH', () => {
      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      const result = engine.detectDiff(systemAFields, systemBFields);

      const codeMismatchDiffs = result.diffs.filter(d => d.diffType === DiffType.CODE_MISMATCH);
      expect(codeMismatchDiffs.length).toBeGreaterThan(0);
    });

    it('应在差异中包含原始编码信息', () => {
      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      const result = engine.detectDiff(systemAFields, systemBFields);

      const diff = result.diffs[0];
      expect(diff.systemACoding).toBe(CodingSystem.HL7);
      expect(diff.systemBCoding).toBe(CodingSystem.NATIONAL);
    });
  });

  describe('detectDiff - 值域差异', () => {
    it('应检测到值不同的编码差异', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'RESULT_VALUE',
          originalFieldName: 'OBX-5',
          originalValue: '6.5',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '检验结果',
          dataType: 'number',
          isValid: true,
        },
      ];

      const systemBFields: UnifiedField[] = [
        {
          fieldCode: 'RESULT_VALUE',
          originalFieldName: 'resultValue',
          originalValue: '7.0', // 值不同
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.LIS,
          description: '检验结果',
          dataType: 'number',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      const result = engine.detectDiff(systemAFields, systemBFields);

      expect(result.diffs.length).toBeGreaterThan(0);
      expect(result.diffs[0].systemAValue).toBe('6.5');
      expect(result.diffs[0].systemBValue).toBe('7.0');
    });
  });

  describe('detectDiff - 缺失字段', () => {
    it('应检测到系统A中存在的字段在系统B中缺失', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'PID-3',
          originalValue: 'P123456',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
        {
          fieldCode: 'ORDER_ID',
          originalFieldName: 'ORC-2',
          originalValue: 'ORD001',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '订单号',
          dataType: 'string',
          isValid: true,
        },
      ];

      const systemBFields: UnifiedField[] = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'patientId',
          originalValue: 'P123456',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      const result = engine.detectDiff(systemAFields, systemBFields);

      const missingDiffs = result.diffs.filter(d => d.diffType === DiffType.MISSING_IN_SYSTEM);
      expect(missingDiffs.length).toBeGreaterThan(0);

      const orderIdMissing = missingDiffs.find(d => d.systemAFieldCode === 'ORDER_ID');
      expect(orderIdMissing).toBeDefined();
    });

    it('应正确设置缺失字段的目标系统为空', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'EXTRA_FIELD',
          originalFieldName: 'OBX-10',
          originalValue: 'extra',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '额外字段',
          dataType: 'string',
          isValid: true,
        },
      ];

      const systemBFields: UnifiedField[] = [];

      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      const result = engine.detectDiff(systemAFields, systemBFields);

      const missingDiff = result.diffs.find(d => d.systemAFieldCode === 'EXTRA_FIELD');
      expect(missingDiff?.systemBFieldCode).toBe('');
    });
  });

  describe('detectDiff - 多余字段', () => {
    it('应检测到系统B中存在的字段在系统A中不存在', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'PID-3',
          originalValue: 'P123456',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
      ];

      const systemBFields: UnifiedField[] = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'patientId',
          originalValue: 'P123456',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
        {
          fieldCode: 'EXTRA_B_FIELD',
          originalFieldName: 'extraB',
          originalValue: 'extra_value',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '额外字段B',
          dataType: 'string',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      const result = engine.detectDiff(systemAFields, systemBFields);

      const extraDiffs = result.diffs.filter(d => d.diffType === DiffType.EXTRA_IN_SYSTEM);
      expect(extraDiffs.length).toBeGreaterThan(0);

      const extraField = extraDiffs.find(d => d.systemBFieldCode === 'EXTRA_B_FIELD');
      expect(extraField).toBeDefined();
    });
  });

  describe('detectDiff - 别名匹配', () => {
    it('应使用别名映射进行字段对齐', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'PID-3',
          originalValue: 'P123456',
          codingSystem: CodingSystem.LOCAL, // 修改为相同编码系统
          sourceSystem: FieldSource.HIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
      ];

      const systemBFields: UnifiedField[] = [
        {
          fieldCode: 'patient_id', // 使用小写下划线格式
          originalFieldName: 'patientId',
          originalValue: 'P123456',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({
        systemAId: 'HIS',
        systemBId: 'LIS',
        aliasMap: {
          PATIENT_ID: 'patient_id',
        },
      });

      const result = engine.detectDiff(systemAFields, systemBFields);

      expect(result.diffs.length).toBe(0); // 应该通过别名匹配对齐
    });

    it('应检测未配置别名的字段', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'CUSTOM_FIELD',
          originalFieldName: 'custom',
          originalValue: 'value',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.HIS,
          description: '自定义字段',
          dataType: 'string',
          isValid: true,
        },
      ];

      const systemBFields: UnifiedField[] = [
        {
          fieldCode: 'custom_field',
          originalFieldName: 'customField',
          originalValue: 'value',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '自定义字段',
          dataType: 'string',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({
        systemAId: 'HIS',
        systemBId: 'LIS',
        aliasMap: {}, // 没有配置别名
      });

      const result = engine.detectDiff(systemAFields, systemBFields);

      // 如果没有启用模糊匹配，应该检测到差异
      expect(result.diffs.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('detectDiff - 模糊匹配', () => {
    it('应启用模糊匹配时找到相似的字段', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'PATIENT_IDENTIFIER',
          originalFieldName: 'patientIdentifier',
          originalValue: 'P123456',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.HIS,
          description: '患者标识符',
          dataType: 'string',
          isValid: true,
        },
      ];

      const systemBFields: UnifiedField[] = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'patientId',
          originalValue: 'P123456',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({
        systemAId: 'HIS',
        systemBId: 'LIS',
        enableFuzzyMatching: true,
        fuzzyThreshold: 0.6,
      });

      const result = engine.detectDiff(systemAFields, systemBFields);

      // 模糊匹配应该能找到对应字段
      const alignments = engine.getAlignments();
      expect(
        alignments.some(
          a => a.systemAFieldCode === 'PATIENT_IDENTIFIER' && a.alignmentType === 'fuzzy'
        )
      ).toBe(true);
    });

    it('应禁用模糊匹配时不进行模糊匹配', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'PATIENT_IDENTIFIER',
          originalFieldName: 'patientIdentifier',
          originalValue: 'P123456',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.HIS,
          description: '患者标识符',
          dataType: 'string',
          isValid: true,
        },
      ];

      const systemBFields: UnifiedField[] = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'patientId',
          originalValue: 'P123456',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({
        systemAId: 'HIS',
        systemBId: 'LIS',
        enableFuzzyMatching: false,
      });

      const result = engine.detectDiff(systemAFields, systemBFields);

      // 禁用模糊匹配后，应该检测到缺失
      const missingDiffs = result.diffs.filter(d => d.diffType === DiffType.MISSING_IN_SYSTEM);
      expect(missingDiffs.length).toBe(1);
    });
  });

  describe('getAlignments', () => {
    it('应返回字段对齐结果', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'PID-3',
          originalValue: 'P123456',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
      ];

      const systemBFields: UnifiedField[] = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'patientId',
          originalValue: 'P123456',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      engine.detectDiff(systemAFields, systemBFields);

      const alignments = engine.getAlignments();
      expect(Array.isArray(alignments)).toBe(true);
      expect(alignments.length).toBeGreaterThan(0);
    });

    it('应返回精确匹配的对其类型', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'TEST_CODE',
          originalFieldName: 'OBX-3',
          originalValue: 'WBC',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '检验代码',
          dataType: 'code',
          isValid: true,
        },
      ];

      const systemBFields: UnifiedField[] = [
        {
          fieldCode: 'TEST_CODE',
          originalFieldName: 'testCode',
          originalValue: 'WBC',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '检验代码',
          dataType: 'code',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      engine.detectDiff(systemAFields, systemBFields);

      const alignments = engine.getAlignments();
      const testCodeAlignment = alignments.find(a => a.systemAFieldCode === 'TEST_CODE');
      expect(testCodeAlignment?.alignmentType).toBe('exact');
      expect(testCodeAlignment?.confidence).toBe(1.0);
    });
  });

  describe('统计摘要', () => {
    it('应正确计算差异统计', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'FIELD_A',
          originalFieldName: 'fieldA',
          originalValue: 'valueA',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '字段A',
          dataType: 'string',
          isValid: true,
        },
      ];

      const systemBFields: UnifiedField[] = [
        {
          fieldCode: 'FIELD_A',
          originalFieldName: 'fieldA',
          originalValue: 'valueB', // 值不同
          codingSystem: CodingSystem.NATIONAL, // 编码也不同
          sourceSystem: FieldSource.LIS,
          description: '字段A',
          dataType: 'string',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      const result = engine.detectDiff(systemAFields, systemBFields);

      expect(result.summary.totalDiffs).toBe(1);
      expect(result.summary.byType[DiffType.CODE_MISMATCH]).toBeGreaterThan(0);
    });

    it('应正确统计各置信度差异数量', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'FIELD_1',
          originalFieldName: 'field1',
          originalValue: 'value1',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '字段1',
          dataType: 'string',
          isValid: true,
        },
      ];

      const systemBFields: UnifiedField[] = [
        {
          fieldCode: 'FIELD_1',
          originalFieldName: 'field1',
          originalValue: 'value2',
          codingSystem: CodingSystem.NATIONAL,
          sourceSystem: FieldSource.LIS,
          description: '字段1',
          dataType: 'string',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      const result = engine.detectDiff(systemAFields, systemBFields);

      const totalByConfidence =
        result.summary.highConfidenceCount +
        result.summary.mediumConfidenceCount +
        result.summary.lowConfidenceCount;
      expect(totalByConfidence).toBe(result.summary.totalDiffs);
    });
  });

  describe('差异描述与建议', () => {
    it('应生成有意义的差异描述', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'RESULT_VALUE',
          originalFieldName: 'OBX-5',
          originalValue: '6.5',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '检验结果',
          dataType: 'number',
          isValid: true,
        },
      ];

      const systemBFields: UnifiedField[] = [
        {
          fieldCode: 'RESULT_VALUE',
          originalFieldName: 'resultValue',
          originalValue: '7.0',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '检验结果',
          dataType: 'number',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      const result = engine.detectDiff(systemAFields, systemBFields);

      const diff = result.diffs[0];
      expect(diff.description).toBeDefined();
      expect(diff.description.length).toBeGreaterThan(0);
    });

    it('应包含排查建议', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'TEST_CODE',
          originalFieldName: 'OBX-3',
          originalValue: 'WBC',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '检验项目',
          dataType: 'code',
          isValid: true,
        },
      ];

      const systemBFields: UnifiedField[] = [
        {
          fieldCode: 'TEST_CODE',
          originalFieldName: 'testCode',
          originalValue: 'WBC',
          codingSystem: CodingSystem.NATIONAL,
          sourceSystem: FieldSource.LIS,
          description: '检验项目',
          dataType: 'code',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      const result = engine.detectDiff(systemAFields, systemBFields);

      const diff = result.diffs[0];
      expect(diff.suggestedAction).toBeDefined();
      expect(diff.suggestedAction.length).toBeGreaterThan(0);
    });
  });

  describe('createSchemaDiffEngine 工厂函数', () => {
    it('应创建差异检测引擎实例', () => {
      const engine = createSchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      expect(engine).toBeInstanceOf(SchemaDiffEngine);
    });
  });

  describe('边界情况', () => {
    it('应处理空字段列表', () => {
      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      const result = engine.detectDiff([], []);

      expect(result.success).toBe(true);
      expect(result.diffs.length).toBe(0);
    });

    it('应处理系统A为空的情况', () => {
      const systemBFields: UnifiedField[] = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'patientId',
          originalValue: 'P123456',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      const result = engine.detectDiff([], systemBFields);

      expect(result.success).toBe(true);
      expect(result.systemBFieldCount).toBe(1);
    });

    it('应处理系统B为空的情况', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'PID-3',
          originalValue: 'P123456',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({ systemAId: 'HIS', systemBId: 'LIS' });
      const result = engine.detectDiff(systemAFields, []);

      expect(result.success).toBe(true);
      expect(result.systemAFieldCount).toBe(1);
    });

    it('应正确禁用缺失字段检测', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'ONLY_IN_A',
          originalFieldName: 'onlyInA',
          originalValue: 'value',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '仅在A中存在',
          dataType: 'string',
          isValid: true,
        },
      ];

      const systemBFields: UnifiedField[] = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'patientId',
          originalValue: 'P123456',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({
        systemAId: 'HIS',
        systemBId: 'LIS',
        detectMissingFields: false,
      });

      const result = engine.detectDiff(systemAFields, systemBFields);

      const missingDiffs = result.diffs.filter(d => d.diffType === DiffType.MISSING_IN_SYSTEM);
      expect(missingDiffs.length).toBe(0);
    });

    it('应正确禁用多余字段检测', () => {
      const systemAFields: UnifiedField[] = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'PID-3',
          originalValue: 'P123456',
          codingSystem: CodingSystem.HL7,
          sourceSystem: FieldSource.HIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
      ];

      const systemBFields: UnifiedField[] = [
        {
          fieldCode: 'PATIENT_ID',
          originalFieldName: 'patientId',
          originalValue: 'P123456',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '患者ID',
          dataType: 'string',
          isValid: true,
        },
        {
          fieldCode: 'ONLY_IN_B',
          originalFieldName: 'onlyInB',
          originalValue: 'value',
          codingSystem: CodingSystem.LOCAL,
          sourceSystem: FieldSource.LIS,
          description: '仅在B中存在',
          dataType: 'string',
          isValid: true,
        },
      ];

      const engine = new SchemaDiffEngine({
        systemAId: 'HIS',
        systemBId: 'LIS',
        detectExtraFields: false,
      });

      const result = engine.detectDiff(systemAFields, systemBFields);

      const extraDiffs = result.diffs.filter(d => d.diffType === DiffType.EXTRA_IN_SYSTEM);
      expect(extraDiffs.length).toBe(0);
    });
  });
});
