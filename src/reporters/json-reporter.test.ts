/**
 * JSON 报告生成器单元测试
 */

import { JsonReporter, JsonReporterOptions, createJsonReporter } from './JsonReporter';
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

describe('JsonReporter', () => {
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
      const reporter = new JsonReporter();
      expect(reporter).toBeInstanceOf(JsonReporter);
    });

    it('应该接受自定义选项', () => {
      const options: JsonReporterOptions = {
        outputDir: '/custom/output',
        fileNamePrefix: 'custom-report',
        formatted: true,
        indentSpaces: 4,
      };
      const reporter = new JsonReporter(options);
      expect(reporter).toBeInstanceOf(JsonReporter);
      expect(reporter.getOptions().outputDir).toBe('/custom/output');
      expect(reporter.getOptions().fileNamePrefix).toBe('custom-report');
      expect(reporter.getOptions().indentSpaces).toBe(4);
    });

    it('应该使用默认缩进空格数 2', () => {
      const reporter = new JsonReporter();
      expect(reporter.getOptions().indentSpaces).toBe(2);
    });
  });

  describe('generateJsonReport', () => {
    it('应该生成包含元数据的报告', () => {
      const reporter = new JsonReporter();
      const diffResult = createMockDiffResult();
      const report = reporter.generateJsonReport(diffResult);

      expect(report.metadata).toBeDefined();
      expect(report.metadata.systemA).toBe('HIS');
      expect(report.metadata.systemB).toBe('LIS');
      expect(report.metadata.totalDiffs).toBe(3);
    });

    it('应该生成包含统计摘要的报告', () => {
      const reporter = new JsonReporter();
      const diffResult = createMockDiffResult();
      const report = reporter.generateJsonReport(diffResult);

      expect(report.summary).toBeDefined();
      expect(report.summary.byType).toBeDefined();
      expect(report.summary.byConfidence).toBeDefined();
      expect(report.summary.highConfidenceCount).toBe(1);
      expect(report.summary.mediumConfidenceCount).toBe(1);
      expect(report.summary.lowConfidenceCount).toBe(1);
    });

    it('应该生成包含差异列表的报告', () => {
      const reporter = new JsonReporter();
      const diffResult = createMockDiffResult();
      const report = reporter.generateJsonReport(diffResult);

      expect(report.diffs).toBeDefined();
      expect(report.diffs).toHaveLength(3);
      expect(report.diffs[0].id).toBe('diff-001');
      expect(report.diffs[0].diffType).toBe(DiffType.CODE_MISMATCH);
    });

    it('应该正确翻译差异类型为中文标签', () => {
      const reporter = new JsonReporter();
      const diffResult = createMockDiffResult();
      const report = reporter.generateJsonReport(diffResult);

      expect(report.diffs[0].diffTypeLabel).toBe('编码差异');
      expect(report.diffs[1].diffTypeLabel).toBe('字段缺失');
      expect(report.diffs[2].diffTypeLabel).toBe('字段多余');
    });

    it('应该正确翻译置信度为中文标签', () => {
      const reporter = new JsonReporter();
      const diffResult = createMockDiffResult();
      const report = reporter.generateJsonReport(diffResult);

      expect(report.diffs[0].confidenceLabel).toBe('高');
      expect(report.diffs[1].confidenceLabel).toBe('中');
      expect(report.diffs[2].confidenceLabel).toBe('低');
    });

    it('应该正确翻译编码体系为中文', () => {
      const reporter = new JsonReporter();
      const diffResult = createMockDiffResult();
      const report = reporter.generateJsonReport(diffResult);

      expect(report.diffs[0].systemACoding).toBe('HL7编码');
      expect(report.diffs[0].systemBCoding).toBe('院内编码');
      expect(report.diffs[2].systemACoding).toBe('未知编码');
    });

    it('应该处理空差异列表', () => {
      const reporter = new JsonReporter();
      const emptyResult: DiffResult = {
        ...createMockDiffResult(),
        diffs: [],
        summary: createEmptyDiffSummary(),
      };
      const report = reporter.generateJsonReport(emptyResult);

      expect(report.diffs).toHaveLength(0);
      expect(report.metadata.totalDiffs).toBe(0);
    });

    it('应该处理缺失字段值', () => {
      const reporter = new JsonReporter();
      const diffResult = createMockDiffResult();
      diffResult.diffs[1].systemBFieldCode = '';
      const report = reporter.generateJsonReport(diffResult);

      expect(report.diffs[1].systemBFieldCode).toBe('');
      expect(report.diffs[1].systemBOriginalField).toBe('');
      expect(report.diffs[1].systemBValue).toBe('');
    });
  });

  describe('generateJsonString', () => {
    it('应该生成格式化的 JSON 字符串（默认 2 空格缩进）', () => {
      const reporter = new JsonReporter();
      const diffResult = createMockDiffResult();
      const jsonString = reporter.generateJsonString(diffResult);

      // 格式化输出应该包含换行和缩进
      expect(jsonString).toContain('\n');
      expect(jsonString).toContain('  ');
    });

    it('应该生成可解析的有效 JSON', () => {
      const reporter = new JsonReporter();
      const diffResult = createMockDiffResult();
      const jsonString = reporter.generateJsonString(diffResult);

      expect(() => JSON.parse(jsonString)).not.toThrow();
    });

    it('应该生成非格式化 JSON（formatted=false）', () => {
      const reporter = new JsonReporter({ formatted: false });
      const diffResult = createMockDiffResult();
      const jsonString = reporter.generateJsonString(diffResult);

      // 非格式化输出应该不包含换行（除非在字符串值内）
      const parsed = JSON.parse(jsonString);
      expect(parsed.metadata).toBeDefined();
    });

    it('应该支持自定义缩进空格数', () => {
      const reporter = new JsonReporter({ indentSpaces: 4 });
      const diffResult = createMockDiffResult();
      const jsonString = reporter.generateJsonString(diffResult);

      // 4 空格缩进
      expect(jsonString).toContain('\n    ');
    });

    it('应该生成包含所有必需字段的 JSON', () => {
      const reporter = new JsonReporter();
      const diffResult = createMockDiffResult();
      const jsonString = reporter.generateJsonString(diffResult);
      const parsed = JSON.parse(jsonString);

      expect(parsed.metadata.generatedAt).toBeDefined();
      expect(parsed.metadata.systemA).toBe('HIS');
      expect(parsed.metadata.systemB).toBe('LIS');
      expect(parsed.metadata.totalDiffs).toBe(3);
      expect(parsed.summary).toBeDefined();
      expect(parsed.diffs).toHaveLength(3);
    });
  });

  describe('generateReport', () => {
    const testOutputDir = path.join(__dirname, '../../test-output/json');

    afterAll(() => {
      // 清理测试输出目录
      if (fs.existsSync(testOutputDir)) {
        fs.rmSync(testOutputDir, { recursive: true, force: true });
      }
    });

    it('应该生成 JSON 文件到指定目录', async () => {
      const reporter = new JsonReporter({ outputDir: testOutputDir });
      const diffResult = createMockDiffResult();

      const filePath = await reporter.generateReport(diffResult);

      expect(fs.existsSync(filePath)).toBe(true);
      expect(filePath).toContain('.json');
    });

    it('应该生成包含正确内容的 JSON 文件', async () => {
      const reporter = new JsonReporter({ outputDir: testOutputDir });
      const diffResult = createMockDiffResult();

      const filePath = await reporter.generateReport(diffResult);
      const content = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(content);

      expect(parsed.metadata.systemA).toBe('HIS');
      expect(parsed.metadata.systemB).toBe('LIS');
      expect(parsed.diffs).toHaveLength(3);
    });

    it('应该创建不存在的输出目录', async () => {
      const newOutputDir = path.join(testOutputDir, 'nested/dir');
      const reporter = new JsonReporter({ outputDir: newOutputDir });
      const diffResult = createMockDiffResult();

      const filePath = await reporter.generateReport(diffResult);

      expect(fs.existsSync(filePath)).toBe(true);
    });

    it('应该使用时间戳命名文件', async () => {
      const reporter = new JsonReporter({ outputDir: testOutputDir });
      const diffResult = createMockDiffResult();

      const filePath = await reporter.generateReport(diffResult);
      const fileName = path.basename(filePath);

      // 文件名格式: diff-report-{timestamp}.json
      expect(fileName).toMatch(/^diff-report-.+\.json$/);
    });
  });

  describe('generateSummaryReport', () => {
    const testOutputDir = path.join(__dirname, '../../test-output/summary-json');

    afterAll(() => {
      if (fs.existsSync(testOutputDir)) {
        fs.rmSync(testOutputDir, { recursive: true, force: true });
      }
    });

    it('应该合并多个 DiffResult 到单个 JSON', async () => {
      const reporter = new JsonReporter({ outputDir: testOutputDir });
      const diffResult1 = createMockDiffResult();
      const diffResult2 = createMockDiffResult();

      const filePath = await reporter.generateSummaryReport([diffResult1, diffResult2]);
      const content = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(content);

      // 应该包含 6 条差异（3 + 3）
      expect(parsed.diffs).toHaveLength(6);
      // 汇总统计应该正确
      expect(parsed.summary.highConfidenceCount).toBe(2);
      expect(parsed.summary.mediumConfidenceCount).toBe(2);
      expect(parsed.summary.lowConfidenceCount).toBe(2);
    });

    it('应该处理空数组', async () => {
      const reporter = new JsonReporter({ outputDir: testOutputDir });

      const filePath = await reporter.generateSummaryReport([]);
      const content = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(content);

      expect(parsed.diffs).toHaveLength(0);
      expect(parsed.metadata.totalDiffs).toBe(0);
    });

    it('应该生成包含合并统计的摘要报告', async () => {
      const reporter = new JsonReporter({ outputDir: testOutputDir });
      const diffResult1 = createMockDiffResult();
      const diffResult2 = createMockDiffResult();

      const filePath = await reporter.generateSummaryReport([diffResult1, diffResult2]);
      const content = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(content);

      // 编码差异: 1 + 1 = 2
      expect(parsed.summary.byType['编码差异']).toBe(2);
      // 字段缺失: 1 + 1 = 2
      expect(parsed.summary.byType['字段缺失']).toBe(2);
      // 字段多余: 1 + 1 = 2
      expect(parsed.summary.byType['字段多余']).toBe(2);
    });
  });

  describe('generateBatchReports', () => {
    const testOutputDir = path.join(__dirname, '../../test-output/batch-json');

    afterAll(() => {
      if (fs.existsSync(testOutputDir)) {
        fs.rmSync(testOutputDir, { recursive: true, force: true });
      }
    });

    it('应该为每个 DiffResult 生成独立文件', async () => {
      const reporter = new JsonReporter({ outputDir: testOutputDir });
      const diffResult1 = createMockDiffResult();
      const diffResult2 = createMockDiffResult();

      const filePaths = await reporter.generateBatchReports([diffResult1, diffResult2]);

      expect(filePaths).toHaveLength(2);
      expect(fs.existsSync(filePaths[0])).toBe(true);
      expect(fs.existsSync(filePaths[1])).toBe(true);
    });

    it('每个文件应该包含正确的差异数量', async () => {
      const reporter = new JsonReporter({ outputDir: testOutputDir });
      const diffResult1 = createMockDiffResult();
      const diffResult2 = createMockDiffResult();

      const filePaths = await reporter.generateBatchReports([diffResult1, diffResult2]);

      for (const filePath of filePaths) {
        const content = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(content);
        expect(parsed.diffs).toHaveLength(3);
      }
    });
  });

  describe('createJsonReporter (快捷函数)', () => {
    it('应该返回 JsonReporter 实例', () => {
      const reporter = createJsonReporter();
      expect(reporter).toBeInstanceOf(JsonReporter);
    });

    it('应该接受选项参数', () => {
      const reporter = createJsonReporter({ outputDir: '/test', fileNamePrefix: 'test' });
      expect(reporter).toBeInstanceOf(JsonReporter);
      expect(reporter.getOptions().outputDir).toBe('/test');
      expect(reporter.getOptions().fileNamePrefix).toBe('test');
    });
  });
});
