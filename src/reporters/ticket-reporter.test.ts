/**
 * 工单文本导出模块单元测试
 */

import { TicketTextReporter, TicketTextReporterOptions } from './TicketTextReporter';
import {
  DiffResult,
  DiffEntry,
  DiffType,
  DiffConfidence,
  createEmptyDiffSummary,
} from '../engine/IDiffResult';
import { CodingSystem } from '../engine/IUnifiedField';
import * as fs from 'fs';
import * as path from 'path';

describe('TicketTextReporter', () => {
  // 测试数据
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
      timestamp: '2026-06-08T10:00:00.000Z',
      diffs,
      summary: {
        ...createEmptyDiffSummary(),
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

  describe('构造函数', () => {
    it('应该使用默认选项创建实例', () => {
      const reporter = new TicketTextReporter();
      expect(reporter).toBeInstanceOf(TicketTextReporter);
    });

    it('应该接受自定义选项', () => {
      const options: TicketTextReporterOptions = {
        outputDir: '/custom/output',
        fileNamePrefix: 'custom-ticket',
        includeHeader: false,
        groupByInterface: false,
        template: 'minimal',
      };
      const reporter = new TicketTextReporter(options);
      expect(reporter).toBeInstanceOf(TicketTextReporter);
    });
  });

  describe('generateTicketText', () => {
    it('应该生成包含头部元数据的工单文本', () => {
      const reporter = new TicketTextReporter({ includeHeader: true });
      const diffResult = createMockDiffResult();
      const ticketText = reporter.generateTicketText(diffResult);

      expect(ticketText).toContain('接口字段口径差异工单');
      expect(ticketText).toContain('比对时间：');
      expect(ticketText).toContain('系统A：HIS');
      expect(ticketText).toContain('系统B：LIS');
      expect(ticketText).toContain('差异总数：3');
    });

    it('应该生成符合工单格式的文本', () => {
      const reporter = new TicketTextReporter({ includeHeader: true, groupByInterface: false });
      const diffResult = createMockDiffResult();
      const ticketText = reporter.generateTicketText(diffResult);

      // 检查单条差异格式：[系统A字段] vs [系统B字段]：差异类型（置信度）
      expect(ticketText).toContain('[MSH-3] vs [MSH-3]：编码差异（高置信度）');
      expect(ticketText).toContain('说明：');
      expect(ticketText).toContain('建议排查：');
    });

    it('应该生成按接口分组的工单文本', () => {
      const reporter = new TicketTextReporter({ groupByInterface: true });
      const diffResult = createMockDiffResult();
      const ticketText = reporter.generateTicketText(diffResult);

      expect(ticketText).toContain('【分组 1】HIS >>> LIS');
      expect(ticketText).toContain('差异数量：3');
    });

    it('应该处理空差异列表', () => {
      const reporter = new TicketTextReporter();
      const emptyResult: DiffResult = {
        ...createMockDiffResult(),
        diffs: [],
        summary: createEmptyDiffSummary(),
      };
      const ticketText = reporter.generateTicketText(emptyResult);

      expect(ticketText).toContain('（无差异）');
    });

    it('应该正确翻译差异类型为中文', () => {
      const reporter = new TicketTextReporter({ groupByInterface: false });
      const diffResult = createMockDiffResult();
      const ticketText = reporter.generateTicketText(diffResult);

      expect(ticketText).toContain('编码差异');
      expect(ticketText).toContain('字段缺失');
      expect(ticketText).toContain('字段多余');
    });

    it('应该正确翻译置信度为中文', () => {
      const reporter = new TicketTextReporter({ groupByInterface: false });
      const diffResult = createMockDiffResult();
      const ticketText = reporter.generateTicketText(diffResult);

      expect(ticketText).toContain('高置信度');
      expect(ticketText).toContain('中置信度');
      expect(ticketText).toContain('低置信度');
    });

    it('不应该包含头部元数据（当 includeHeader=false）', () => {
      const reporter = new TicketTextReporter({ includeHeader: false, groupByInterface: false });
      const diffResult = createMockDiffResult();
      const ticketText = reporter.generateTicketText(diffResult);

      expect(ticketText).not.toContain('比对时间：');
      expect(ticketText).not.toContain('系统A：');
    });

    it('应该包含字段对照信息', () => {
      const reporter = new TicketTextReporter({ groupByInterface: false });
      const diffResult = createMockDiffResult();
      const ticketText = reporter.generateTicketText(diffResult);

      // 第一条差异应该包含字段路径
      expect(ticketText).toContain('[MSH-3] vs [MSH-3]');
    });

    it('应该包含建议排查步骤', () => {
      const reporter = new TicketTextReporter({ groupByInterface: false });
      const diffResult = createMockDiffResult();
      const ticketText = reporter.generateTicketText(diffResult);

      expect(ticketText).toContain('建议排查：');
    });

    it('应该包含尾部标记', () => {
      const reporter = new TicketTextReporter();
      const diffResult = createMockDiffResult();
      const ticketText = reporter.generateTicketText(diffResult);

      expect(ticketText).toContain('工单生成完毕');
    });
  });

  describe('generateReport', () => {
    const testOutputDir = path.join(__dirname, '../../test-output/ticket');

    afterAll(() => {
      // 清理测试输出目录
      if (fs.existsSync(testOutputDir)) {
        fs.rmSync(testOutputDir, { recursive: true, force: true });
      }
    });

    it('应该生成工单文本文件到指定目录', async () => {
      const reporter = new TicketTextReporter({ outputDir: testOutputDir });
      const diffResult = createMockDiffResult();

      const filePath = await reporter.generateReport(diffResult);

      expect(fs.existsSync(filePath)).toBe(true);
      expect(filePath).toContain('.txt');
    });

    it('应该生成包含正确内容的工单文本文件', async () => {
      const reporter = new TicketTextReporter({ outputDir: testOutputDir });
      const diffResult = createMockDiffResult();

      const filePath = await reporter.generateReport(diffResult);
      const content = fs.readFileSync(filePath, 'utf8');

      expect(content).toContain('接口字段口径差异工单');
      expect(content).toContain('HIS');
      expect(content).toContain('LIS');
      expect(content).toContain('编码差异');
    });

    it('应该创建不存在的输出目录', async () => {
      const newOutputDir = path.join(testOutputDir, 'nested/dir');
      const reporter = new TicketTextReporter({ outputDir: newOutputDir });
      const diffResult = createMockDiffResult();

      const filePath = await reporter.generateReport(diffResult);

      expect(fs.existsSync(filePath)).toBe(true);
    });
  });

  describe('generateBatchReports', () => {
    const testOutputDir = path.join(__dirname, '../../test-output/ticket-batch');

    afterAll(() => {
      if (fs.existsSync(testOutputDir)) {
        fs.rmSync(testOutputDir, { recursive: true, force: true });
      }
    });

    it('应该为每个 DiffResult 生成独立文件', async () => {
      const reporter = new TicketTextReporter({ outputDir: testOutputDir });
      const diffResult1 = createMockDiffResult();
      const diffResult2 = createMockDiffResult();

      const filePaths = await reporter.generateBatchReports([diffResult1, diffResult2]);

      expect(filePaths).toHaveLength(2);
      expect(fs.existsSync(filePaths[0])).toBe(true);
      expect(fs.existsSync(filePaths[1])).toBe(true);
    });
  });

  describe('getOptions', () => {
    it('应该返回当前选项', () => {
      const options: TicketTextReporterOptions = {
        outputDir: '/test/output',
        fileNamePrefix: 'test-prefix',
        includeHeader: false,
        groupByInterface: false,
        template: 'minimal',
      };
      const reporter = new TicketTextReporter(options);
      const currentOptions = reporter.getOptions();

      expect(currentOptions.outputDir).toBe('/test/output');
      expect(currentOptions.fileNamePrefix).toBe('test-prefix');
      expect(currentOptions.includeHeader).toBe(false);
      expect(currentOptions.groupByInterface).toBe(false);
      expect(currentOptions.template).toBe('minimal');
    });
  });

  describe('createTicketTextReporter (快捷函数)', () => {
    it('应该返回 TicketTextReporter 实例', () => {
      const { createTicketTextReporter } = require('./TicketTextReporter');
      const reporter = createTicketTextReporter();
      expect(reporter).toBeInstanceOf(TicketTextReporter);
    });
  });
});
