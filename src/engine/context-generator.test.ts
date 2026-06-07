/**
 * DiffContextGenerator 单元测试
 */

import { DiffContextGenerator } from './DiffContextGenerator';
import { DiffEntry, DiffType, DiffConfidence } from './IDiffResult';
import { CodingSystem } from './IUnifiedField';

describe('DiffContextGenerator', () => {
  let generator: DiffContextGenerator;

  beforeEach(() => {
    generator = new DiffContextGenerator();
  });

  const createMockDiff = (overrides: Partial<DiffEntry> = {}): DiffEntry => ({
    id: 'diff-001',
    diffType: DiffType.CODE_MISMATCH,
    confidence: DiffConfidence.HIGH,
    systemAFieldCode: 'PATIENT_ID',
    systemBFieldCode: 'PATIENT_ID',
    systemAOriginalField: 'PatientID',
    systemBOriginalField: 'patient_identifier',
    systemACoding: CodingSystem.NATIONAL,
    systemBCoding: CodingSystem.LOCAL,
    systemAValue: 'P123456',
    systemBValue: 'P123456',
    description: '字段 "PATIENT_ID" 的编码不同（national vs local）',
    reason:
      '字段 "PATIENT_ID" 在两个系统中的编码体系不同：系统A使用 national，系统B使用 local。这可能导致数据解读不一致。',
    suggestedAction:
      '1. 确认两个系统是否使用了不同的编码体系；2. 检查字段映射配置，确认是否需要统一编码体系；3. 如需统一，协调信息科和厂商确认标准编码。',
    systemAId: 'HIS',
    systemBId: 'LIS',
    metadata: {
      alignmentType: 'exact',
      alignmentConfidence: 1.0,
    },
    ...overrides,
  });

  describe('generateContext', () => {
    it('应为单条差异生成完整的上下文说明', () => {
      const diff = createMockDiff();
      const context = generator.generateContext(diff);

      expect(context.diffId).toBe('diff-001');
      expect(context.ticketTitle).toContain('编码差异');
      expect(context.ticketTitle).toContain('PATIENT_ID');
      expect(context.ticketTitle).toContain('HIS vs LIS');
    });

    it('应正确映射差异类型标签', () => {
      const diff = createMockDiff({ diffType: DiffType.MISSING_IN_SYSTEM });
      const context = generator.generateContext(diff);

      expect(context.diffTypeLabel).toBe('字段缺失');
    });

    it('应正确映射置信度标签', () => {
      const diff = createMockDiff({ confidence: DiffConfidence.MEDIUM });
      const context = generator.generateContext(diff);

      expect(context.confidenceLabel).toBe('中置信度');
    });

    it('应包含字段对照信息', () => {
      const diff = createMockDiff();
      const context = generator.generateContext(diff);

      expect(context.fieldComparison.systemA.fieldCode).toBe('PATIENT_ID');
      expect(context.fieldComparison.systemA.originalField).toBe('PatientID');
      expect(context.fieldComparison.systemA.coding).toBe(CodingSystem.NATIONAL);
      expect(context.fieldComparison.systemB.fieldCode).toBe('PATIENT_ID');
      expect(context.fieldComparison.systemB.originalField).toBe('patient_identifier');
      expect(context.fieldComparison.systemB.coding).toBe(CodingSystem.LOCAL);
    });

    it('应生成可能的排查步骤', () => {
      const diff = createMockDiff();
      const context = generator.generateContext(diff);

      expect(context.suggestedSteps.length).toBeGreaterThan(0);
      expect(context.suggestedSteps.some(step => step.includes('编码体系'))).toBeTruthy();
    });

    it('应生成可能的差异原因', () => {
      const diff = createMockDiff();
      const context = generator.generateContext(diff);

      expect(context.possibleReasons.length).toBeGreaterThan(0);
    });
  });

  describe('generateContexts', () => {
    it('应批量生成差异上下文', () => {
      const diffs = [
        createMockDiff({ id: 'diff-001' }),
        createMockDiff({
          id: 'diff-002',
          systemAFieldCode: 'ORDER_ID',
          systemBFieldCode: 'ORDER_ID',
        }),
      ];

      const contexts = generator.generateContexts(diffs);

      expect(contexts).toHaveLength(2);
      expect(contexts[0].diffId).toBe('diff-001');
      expect(contexts[1].diffId).toBe('diff-002');
    });
  });

  describe('exportAsTicketText', () => {
    it('应导出工单文本格式', () => {
      const diffs = [
        createMockDiff({ id: 'diff-001' }),
        createMockDiff({ id: 'diff-002', diffType: DiffType.VALUE_DOMAIN_MISMATCH }),
      ];

      const contexts = generator.generateContexts(diffs);
      const ticketText = generator.exportAsTicketText(contexts);

      expect(ticketText).toContain('接口字段口径差异工单');
      expect(ticketText).toContain('差异数量：2');
      expect(ticketText).toContain('差异 1');
      expect(ticketText).toContain('差异 2');
      expect(ticketText).toContain('编码差异');
      expect(ticketText).toContain('值域差异');
    });
  });

  describe('exportAsGroupedTicketText', () => {
    it('应按系统分组导出工单', () => {
      const diffs = [
        createMockDiff({ id: 'diff-001', systemAId: 'HIS', systemBId: 'LIS' }),
        createMockDiff({ id: 'diff-002', systemAId: 'HIS', systemBId: 'RIS' }),
      ];

      const contexts = generator.generateContexts(diffs);
      const groupedText = generator.exportAsGroupedTicketText(contexts);

      expect(groupedText).toContain('分组');
      expect(groupedText).toContain('HIS >>> LIS');
      expect(groupedText).toContain('HIS >>> RIS');
    });
  });

  describe('选项：verbose', () => {
    it('详细模式应生成更长的工单正文', () => {
      const verboseGenerator = new DiffContextGenerator({ ticketTemplate: 'detailed' });
      const diff = createMockDiff();
      const context = verboseGenerator.generateContext(diff);

      expect(context.ticketBody).toContain('差异ID');
      expect(context.ticketBody).toContain('检测时间');
    });
  });

  describe('选项：ticketTemplate', () => {
    it('minimal模板应生成简洁格式', () => {
      const minimalGenerator = new DiffContextGenerator({ ticketTemplate: 'minimal' });
      const diff = createMockDiff();
      const context = minimalGenerator.generateContext(diff);

      expect(context.ticketBody).not.toContain('## 差异描述');
      expect(context.ticketBody).toContain('类型：');
    });

    it('detailed模板应包含附加信息', () => {
      const detailedGenerator = new DiffContextGenerator({ ticketTemplate: 'detailed' });
      const diff = createMockDiff();
      const context = detailedGenerator.generateContext(diff);

      expect(context.ticketBody).toContain('差异ID');
      expect(context.ticketBody).toContain('检测时间');
      expect(context.ticketBody).toContain('附加信息');
    });

    it('standard模板为默认格式', () => {
      const diff = createMockDiff();
      const context = generator.generateContext(diff);

      expect(context.ticketBody).toContain('## 差异描述');
      expect(context.ticketBody).toContain('## 字段对照');
      expect(context.ticketBody).toContain('## 可能原因');
      expect(context.ticketBody).toContain('## 建议排查步骤');
    });
  });

  describe('字段路径生成', () => {
    it('应正确生成字段路径', () => {
      const diff = createMockDiff();
      const context = generator.generateContext(diff);

      expect(context.fieldPath).toContain('系统A.HIS');
      expect(context.fieldPath).toContain('字段.PATIENT_ID');
      expect(context.fieldPath).toContain('>>>');
      expect(context.fieldPath).toContain('系统B.LIS');
    });

    it('缺失字段时路径应包含占位符', () => {
      const diff = createMockDiff({
        diffType: DiffType.MISSING_IN_SYSTEM,
        systemBFieldCode: '',
        systemBOriginalField: '',
      });
      const context = generator.generateContext(diff);

      expect(context.fieldPath).toContain('>>>');
    });
  });

  describe('MISSING_IN_SYSTEM类型', () => {
    it('应生成字段缺失的上下文', () => {
      const diff = createMockDiff({
        diffType: DiffType.MISSING_IN_SYSTEM,
        systemBFieldCode: '',
        systemBOriginalField: '',
        systemBValue: '',
        description: '字段 "ORDER_CODE" 在系统B中缺失',
        reason: '系统A中存在字段 "ORDER_CODE"，但在系统B中未找到对应的字段',
        suggestedAction: '请检查系统B是否支持该字段，或确认字段映射配置是否正确',
      });

      const context = generator.generateContext(diff);

      expect(context.diffTypeLabel).toBe('字段缺失');
      expect(context.ticketTitle).toContain('字段缺失');
      expect(context.possibleReasons.some(r => r.includes('目标系统可能尚未支持'))).toBeTruthy();
    });
  });

  describe('EXTRA_IN_SYSTEM类型', () => {
    it('应生成字段多余的上下文', () => {
      const diff = createMockDiff({
        diffType: DiffType.EXTRA_IN_SYSTEM,
        systemAFieldCode: '',
        systemAOriginalField: '',
        systemAValue: '',
        description: '字段 "LEGACY_FIELD" 在系统A中不存在',
        reason: '系统B中存在字段 "LEGACY_FIELD"，但在系统A中未找到对应字段',
        suggestedAction: '请确认系统A是否需要该字段，或检查字段映射配置是否正确',
      });

      const context = generator.generateContext(diff);

      expect(context.diffTypeLabel).toBe('字段多余');
      expect(context.possibleReasons.some(r => r.includes('历史遗留字段'))).toBeTruthy();
    });
  });

  describe('VALUE_DOMAIN_MISMATCH类型', () => {
    it('应生成值域差异的上下文', () => {
      const diff = createMockDiff({
        diffType: DiffType.VALUE_DOMAIN_MISMATCH,
        systemAValue: '120',
        systemBValue: '115',
        description: '字段 "HEART_RATE" 的值不同（"120" vs "115"）',
        reason:
          '字段 "HEART_RATE" 在两个系统中的取值不同。可能是由于数据同步延迟、计算口径差异或数据来源不同导致。',
        suggestedAction:
          '1. 核对数据采集时间，确认是否存在时间差；2. 检查两个系统的计算口径是否一致；3. 确认数据来源是否相同。',
      });

      const context = generator.generateContext(diff);

      expect(context.diffTypeLabel).toBe('值域差异');
      expect(context.suggestedSteps.some(s => s.includes('时间差'))).toBeTruthy();
    });
  });
});
