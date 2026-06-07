/**
 * CSV 报告生成器单元测试
 */

import {
  CsvReporter,
  CsvReporterOptions,
  DEFAULT_CSV_COLUMNS,
  CsvColumnConfig,
} from './CsvReporter';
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

describe('CsvReporter', () => {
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
      const reporter = new CsvReporter();
      expect(reporter).toBeInstanceOf(CsvReporter);
      expect(reporter.getColumnConfig()).toEqual(DEFAULT_CSV_COLUMNS.filter(c => c.enabled));
    });

    it('应该接受自定义选项', () => {
      const options: CsvReporterOptions = {
        outputDir: '/custom/output',
        includeHeader: false,
        fileNamePrefix: 'custom-report',
      };
      const reporter = new CsvReporter(options);
      expect(reporter).toBeInstanceOf(CsvReporter);
    });

    it('应该过滤禁用列', () => {
      const customConfig: CsvColumnConfig[] = [
        { header: '系统A字段', fieldPath: 'systemAFieldCode', enabled: true },
        { header: '系统B字段', fieldPath: 'systemBFieldCode', enabled: false },
        { header: '差异类型', fieldPath: 'diffType', enabled: true },
      ];
      const reporter = new CsvReporter({ columnConfig: customConfig });
      const config = reporter.getColumnConfig();
      expect(config).toHaveLength(2);
      expect(config.find(c => c.fieldPath === 'systemAFieldCode')).toBeDefined();
      expect(config.find(c => c.fieldPath === 'systemBFieldCode')).toBeUndefined();
    });
  });

  describe('generateCsvString', () => {
    it('应该生成包含表头的 CSV 字符串', () => {
      const reporter = new CsvReporter();
      const diffResult = createMockDiffResult();
      const csvString = reporter.generateCsvString(diffResult);

      expect(csvString).toContain('系统A字段');
      expect(csvString).toContain('系统B字段');
      expect(csvString).toContain('差异类型');
    });

    it('应该生成包含所有差异数据行', () => {
      const reporter = new CsvReporter();
      const diffResult = createMockDiffResult();
      const csvString = reporter.generateCsvString(diffResult);
      const rows = csvString.split('\n').filter(row => row.trim());

      // 1 行表头 + 3 行数据 = 4 行
      expect(rows.length).toBe(4);
    });

    it('应该正确转义包含逗号的单元格', () => {
      const reporter = new CsvReporter();
      const diffResult = createMockDiffResult();
      diffResult.diffs[0].description = '字段 "MSH-3" 的编码不同, 需要检查';
      const csvString = reporter.generateCsvString(diffResult);

      // 包含逗号的值应该被引号包裹，内部的引号要双写转义
      // 原始值: 字段 "MSH-3" 的编码不同, 需要检查
      // CSV 格式: "字段 ""MSH-3"" 的编码不同, 需要检查"
      expect(csvString).toContain('"字段 ""MSH-3"" 的编码不同, 需要检查"');
    });

    it('应该正确转义包含引号的值', () => {
      const reporter = new CsvReporter();
      const diffResult = createMockDiffResult();
      diffResult.diffs[0].systemAValue = '他说"你好"';
      const csvString = reporter.generateCsvString(diffResult);

      // 引号应该被双写转义（CSV 标准）
      // 原始值: 他说"你好"
      // CSV 格式: 他说""你好""
      expect(csvString).toContain('他说""你好""');
    });

    it('应该处理空差异列表', () => {
      const reporter = new CsvReporter();
      const emptyResult: DiffResult = {
        ...createMockDiffResult(),
        diffs: [],
        summary: createEmptyDiffSummary(),
      };
      const csvString = reporter.generateCsvString(emptyResult);
      const rows = csvString.split('\n').filter(row => row.trim());

      // 只有表头
      expect(rows.length).toBe(1);
    });

    it('应该处理缺失字段值', () => {
      const reporter = new CsvReporter();
      const diffResult = createMockDiffResult();
      diffResult.diffs[1].systemBFieldCode = '';
      const csvString = reporter.generateCsvString(diffResult);

      expect(csvString).toContain('OBR-3'); // systemAFieldCode
      expect(csvString).toContain(','); // 空 systemBFieldCode 后应该有逗号
    });

    it('应该正确翻译差异类型为中文', () => {
      const reporter = new CsvReporter();
      const diffResult = createMockDiffResult();
      const csvString = reporter.generateCsvString(diffResult);

      expect(csvString).toContain('编码差异');
      expect(csvString).toContain('字段缺失');
      expect(csvString).toContain('字段多余');
    });

    it('应该正确翻译置信度为中文', () => {
      const reporter = new CsvReporter();
      const diffResult = createMockDiffResult();
      const csvString = reporter.generateCsvString(diffResult);

      expect(csvString).toContain('高');
      expect(csvString).toContain('中');
      expect(csvString).toContain('低');
    });

    it('应该正确翻译编码体系为中文', () => {
      const reporter = new CsvReporter();
      const diffResult = createMockDiffResult();
      const csvString = reporter.generateCsvString(diffResult);

      expect(csvString).toContain('HL7编码');
      expect(csvString).toContain('院内编码');
      expect(csvString).toContain('未知编码');
    });

    it('不应该包含元数据行（当 includeMetadata=false）', () => {
      const reporter = new CsvReporter({ includeMetadata: false });
      const diffResult = createMockDiffResult();
      const csvString = reporter.generateCsvString(diffResult);

      expect(csvString).not.toContain('# 系统A:');
      expect(csvString).not.toContain('# 检测时间:');
    });

    it('应该包含元数据行（当 includeMetadata=true）', () => {
      const reporter = new CsvReporter({ includeMetadata: true });
      const diffResult = createMockDiffResult();
      const csvString = reporter.generateCsvString(diffResult);

      expect(csvString).toContain('# 系统A: HIS');
      expect(csvString).toContain('# 系统B: LIS');
      expect(csvString).toContain('# 差异总数: 3');
    });
  });

  describe('generateReport', () => {
    const testOutputDir = path.join(__dirname, '../../test-output/csv');

    afterAll(() => {
      // 清理测试输出目录
      if (fs.existsSync(testOutputDir)) {
        fs.rmSync(testOutputDir, { recursive: true, force: true });
      }
    });

    it('应该生成 CSV 文件到指定目录', async () => {
      const reporter = new CsvReporter({ outputDir: testOutputDir });
      const diffResult = createMockDiffResult();

      const filePath = await reporter.generateReport(diffResult);

      expect(fs.existsSync(filePath)).toBe(true);
      expect(filePath).toContain('.csv');
    });

    it('应该生成包含 BOM 的 UTF-8 文件（Excel 兼容）', async () => {
      const reporter = new CsvReporter({ outputDir: testOutputDir });
      const diffResult = createMockDiffResult();

      const filePath = await reporter.generateReport(diffResult);
      const content = fs.readFileSync(filePath, 'utf8');

      // UTF-8 BOM
      expect(content.charCodeAt(0)).toBe(0xfeff);
    });

    it('应该生成包含正确内容的 CSV 文件', async () => {
      const reporter = new CsvReporter({ outputDir: testOutputDir });
      const diffResult = createMockDiffResult();

      const filePath = await reporter.generateReport(diffResult);
      const content = fs.readFileSync(filePath, 'utf8');

      expect(content).toContain('系统A字段');
      expect(content).toContain('MSH-3');
      expect(content).toContain('编码差异');
    });

    it('应该创建不存在的输出目录', async () => {
      const newOutputDir = path.join(testOutputDir, 'nested/dir');
      const reporter = new CsvReporter({ outputDir: newOutputDir });
      const diffResult = createMockDiffResult();

      const filePath = await reporter.generateReport(diffResult);

      expect(fs.existsSync(filePath)).toBe(true);
    });
  });

  describe('generateSummaryReport', () => {
    const testOutputDir = path.join(__dirname, '../../test-output/summary');

    afterAll(() => {
      if (fs.existsSync(testOutputDir)) {
        fs.rmSync(testOutputDir, { recursive: true, force: true });
      }
    });

    it('应该合并多个 DiffResult 到单个 CSV', async () => {
      const reporter = new CsvReporter({ outputDir: testOutputDir });
      const diffResult1 = createMockDiffResult();
      const diffResult2 = createMockDiffResult();

      const filePath = await reporter.generateSummaryReport([diffResult1, diffResult2]);
      const content = fs.readFileSync(filePath, 'utf8');
      const rows = content.split('\n').filter(row => row.trim());

      // 1 行表头 + 6 行数据（3 + 3）
      expect(rows.length).toBe(7);
    });

    it('应该处理空数组', async () => {
      const reporter = new CsvReporter({ outputDir: testOutputDir });

      const filePath = await reporter.generateSummaryReport([]);
      const content = fs.readFileSync(filePath, 'utf8');
      const rows = content.split('\n').filter(row => row.trim());

      // 只有表头
      expect(rows.length).toBe(1);
    });
  });

  describe('generateBatchReports', () => {
    const testOutputDir = path.join(__dirname, '../../test-output/batch');

    afterAll(() => {
      if (fs.existsSync(testOutputDir)) {
        fs.rmSync(testOutputDir, { recursive: true, force: true });
      }
    });

    it('应该为每个 DiffResult 生成独立文件', async () => {
      const reporter = new CsvReporter({ outputDir: testOutputDir });
      const diffResult1 = createMockDiffResult();
      const diffResult2 = createMockDiffResult();

      const filePaths = await reporter.generateBatchReports([diffResult1, diffResult2]);

      expect(filePaths).toHaveLength(2);
      expect(fs.existsSync(filePaths[0])).toBe(true);
      expect(fs.existsSync(filePaths[1])).toBe(true);
    });
  });

  describe('setColumnConfig', () => {
    it('应该允许动态修改列配置', () => {
      const reporter = new CsvReporter();
      const newConfig: CsvColumnConfig[] = [
        { header: '系统A字段', fieldPath: 'systemAFieldCode', enabled: true },
      ];

      reporter.setColumnConfig(newConfig);

      const config = reporter.getColumnConfig();
      expect(config).toHaveLength(1);
      expect(config[0].header).toBe('系统A字段');
    });
  });

  describe('createCsvReporter (快捷函数)', () => {
    it('应该返回 CsvReporter 实例', () => {
      const { createCsvReporter } = require('./CsvReporter');
      const reporter = createCsvReporter();
      expect(reporter).toBeInstanceOf(CsvReporter);
    });
  });
});
