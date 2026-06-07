/**
 * CLI 彩色报告生成器单元测试
 */

import { CliReporter, CliReporterOptions, createCliReporter } from './CliReporter';
import {
  DiffResult,
  DiffEntry,
  DiffType,
  DiffConfidence,
  createEmptyDiffSummary,
} from '../engine/IDiffResult';
import { CodingSystem } from '../engine/IUnifiedField';

describe('CliReporter', () => {
  // 创建模拟差异结果
  const createMockDiffResult = (): DiffResult => {
    const diffs: DiffEntry[] = [
      {
        id: 'diff-001',
        diffType: DiffType.CODE_MISMATCH,
        confidence: DiffConfidence.HIGH,
        systemAFieldCode: 'MSH-3',
        systemBFieldCode: 'MSH-3',
        systemAOriginalField: 'Sending Application',
        systemBOriginalField: 'Sending Application',
        systemACoding: CodingSystem.HL7,
        systemBCoding: CodingSystem.INTRA,
        systemAValue: 'HIS',
        systemBValue: 'LIS',
        description: '字段 "MSH-3" 的编码不同（HL7编码 vs 院内编码）',
        reason:
          '字段 "MSH-3" 在两个系统中的编码体系不同：系统A使用 HL7编码，系统B使用 院内编码。这可能导致数据解读不一致。',
        suggestedAction:
          '1. 确认两个系统是否使用了不同的编码体系；2. 检查字段映射配置，确认是否需要统一编码体系；3. 如需统一，协调信息科和厂商确认标准编码。',
        systemAId: 'HIS',
        systemBId: 'LIS',
      },
      {
        id: 'diff-002',
        diffType: DiffType.MISSING_IN_SYSTEM,
        confidence: DiffConfidence.MEDIUM,
        systemAFieldCode: 'OBR-3',
        systemBFieldCode: '',
        systemAOriginalField: 'Placer Order Number',
        systemBOriginalField: '',
        systemACoding: CodingSystem.HL7,
        systemBCoding: CodingSystem.HL7,
        systemAValue: '20240601001',
        systemBValue: '',
        description: '字段 "OBR-3" 在系统B中缺失',
        reason: '系统A中存在字段 "OBR-3"（Placer Order Number），但在系统B中未找到对应的字段',
        suggestedAction: '请检查系统B是否支持该字段，或确认字段映射配置是否正确',
        systemAId: 'HIS',
        systemBId: 'LIS',
      },
      {
        id: 'diff-003',
        diffType: DiffType.EXTRA_IN_SYSTEM,
        confidence: DiffConfidence.LOW,
        systemAFieldCode: '',
        systemBFieldCode: 'NK1-2',
        systemAOriginalField: '',
        systemBOriginalField: 'Next of Kin Name',
        systemACoding: CodingSystem.UNKNOWN,
        systemBCoding: CodingSystem.HL7,
        systemAValue: '',
        systemBValue: '张三',
        description: '字段 "NK1-2" 在系统A中不存在',
        reason: '系统B中存在字段 "NK1-2"（Next of Kin Name），但在系统A中未找到对应字段',
        suggestedAction: '请确认系统A是否需要该字段，或检查字段映射配置是否正确',
        systemAId: 'HIS',
        systemBId: 'LIS',
      },
    ];

    return {
      success: true,
      systemAId: 'HIS',
      systemBId: 'LIS',
      timestamp: '2026-06-08T10:30:00.000Z',
      diffs,
      summary: {
        totalDiffs: 3,
        byType: {
          [DiffType.CODE_MISMATCH]: 1,
          [DiffType.MISSING_IN_SYSTEM]: 1,
          [DiffType.EXTRA_IN_SYSTEM]: 1,
          [DiffType.AMBIGUOUS_MAPPING]: 0,
          [DiffType.VALUE_DOMAIN_MISMATCH]: 0,
          [DiffType.TYPE_MISMATCH]: 0,
        },
        byConfidence: {
          [DiffConfidence.HIGH]: 1,
          [DiffConfidence.MEDIUM]: 1,
          [DiffConfidence.LOW]: 1,
        },
        highConfidenceCount: 1,
        mediumConfidenceCount: 1,
        lowConfidenceCount: 1,
      },
      systemAFieldCount: 10,
      systemBFieldCount: 9,
      errors: [],
      warnings: [],
    };
  };

  // 创建空的差异结果
  const createEmptyDiffResult = (): DiffResult => {
    return {
      success: true,
      systemAId: 'HIS',
      systemBId: 'LIS',
      timestamp: '2026-06-08T10:30:00.000Z',
      diffs: [],
      summary: createEmptyDiffSummary(),
      systemAFieldCount: 10,
      systemBFieldCount: 10,
      errors: [],
      warnings: [],
    };
  };

  describe('构造函数', () => {
    it('应该使用默认选项', () => {
      const reporter = new CliReporter();
      const options = reporter.getOptions();

      expect(options.color).toBe(true);
      expect(options.mode).toBe('verbose');
      expect(options.format).toBe('list');
      expect(options.showSummary).toBe(true);
      expect(options.showContext).toBe(true);
    });

    it('应该接受自定义选项', () => {
      const options: CliReporterOptions = {
        color: false,
        mode: 'summary',
        format: 'table',
        showSummary: false,
        showContext: false,
      };
      const reporter = new CliReporter(options);
      const result = reporter.getOptions();

      expect(result.color).toBe(false);
      expect(result.mode).toBe('summary');
      expect(result.format).toBe('table');
      expect(result.showSummary).toBe(false);
      expect(result.showContext).toBe(false);
    });
  });

  describe('generateReport', () => {
    it('应该在 summary 模式下生成统计摘要', () => {
      const reporter = new CliReporter({ mode: 'summary' });
      const diffResult = createMockDiffResult();
      const report = reporter.generateReport(diffResult);

      expect(report).toContain('差异摘要');
      expect(report).toContain('HIS');
      expect(report).toContain('LIS');
      expect(report).toContain('编码差异');
      expect(report).toContain('字段缺失');
      expect(report).toContain('字段多余');
      expect(report).toContain('高置信度');
      expect(report).toContain('中置信度');
      expect(report).toContain('低置信度');
    });

    it('应该在 verbose 模式下生成完整列表', () => {
      const reporter = new CliReporter({ mode: 'verbose' });
      const diffResult = createMockDiffResult();
      const report = reporter.generateReport(diffResult);

      expect(report).toContain('差异报告');
      expect(report).toContain('HIS');
      expect(report).toContain('LIS');
      expect(report).toContain('MSH-3');
      expect(report).toContain('OBR-3');
      expect(report).toContain('NK1-2');
    });

    it('应该在 json 模式下生成 JSON 格式', () => {
      const reporter = new CliReporter({ mode: 'json' });
      const diffResult = createMockDiffResult();
      const report = reporter.generateReport(diffResult);

      expect(() => JSON.parse(report)).not.toThrow();
      const parsed = JSON.parse(report);
      expect(parsed.metadata).toBeDefined();
      expect(parsed.summary).toBeDefined();
      expect(parsed.diffs).toBeDefined();
      expect(parsed.diffs.length).toBe(3);
    });

    it('应该处理空差异结果', () => {
      const reporter = new CliReporter({ mode: 'verbose' });
      const diffResult = createEmptyDiffResult();
      const report = reporter.generateReport(diffResult);

      expect(report).toContain('未检测到');
    });
  });

  describe('printReport', () => {
    it('应该正确输出到控制台', () => {
      const reporter = new CliReporter({ mode: 'summary' });
      const diffResult = createMockDiffResult();

      // 不抛出即可
      expect(() => reporter.printReport(diffResult)).not.toThrow();
    });
  });

  describe('createCliReporter', () => {
    it('应该创建 CliReporter 实例', () => {
      const reporter = createCliReporter({ mode: 'summary' });
      expect(reporter).toBeInstanceOf(CliReporter);
    });
  });
});
