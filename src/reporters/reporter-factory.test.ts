/**
 * ReporterFactory 单元测试
 */

import { ReporterFactory, ReportFormat } from './ReporterFactory';
import {
  DiffResult,
  DiffType,
  DiffConfidence,
  DiffEntry,
  createEmptyDiffSummary,
} from '../engine/IDiffResult';
import { CodingSystem } from '../engine/IUnifiedField';

// 创建模拟的 DiffResult 用于测试
function createMockDiffResult(): DiffResult {
  const diffs: DiffEntry[] = [
    {
      id: 'diff-1',
      diffType: DiffType.CODE_MISMATCH,
      confidence: DiffConfidence.HIGH,
      systemAFieldCode: 'patient_id',
      systemBFieldCode: 'patientid',
      systemAOriginalField: 'PID.3.1',
      systemBOriginalField: 'PatientID',
      systemACoding: CodingSystem.INTRA,
      systemBCoding: CodingSystem.LOCAL,
      systemAValue: 'P12345',
      systemBValue: 'P12345',
      description: '患者ID编码不一致',
      reason: '不同系统使用不同的患者ID编码体系',
      suggestedAction: '检查双方系统的患者ID映射表',
      systemAId: 'HIS',
      systemBId: 'LIS',
    },
    {
      id: 'diff-2',
      diffType: DiffType.MISSING_IN_SYSTEM,
      confidence: DiffConfidence.MEDIUM,
      systemAFieldCode: 'order_id',
      systemBFieldCode: '',
      systemAOriginalField: 'ORC.2.1',
      systemBOriginalField: '',
      systemACoding: CodingSystem.INTRA,
      systemBCoding: CodingSystem.UNKNOWN,
      systemAValue: 'ORD9876',
      systemBValue: '',
      description: 'LIS中缺少检验单号字段',
      reason: 'LIS系统未接收该字段',
      suggestedAction: '检查接口配置是否包含order_id字段',
      systemAId: 'HIS',
      systemBId: 'LIS',
    },
  ];

  return {
    success: true,
    systemAId: 'HIS',
    systemBId: 'LIS',
    timestamp: new Date().toISOString(),
    systemAFieldCount: 50,
    systemBFieldCount: 48,
    summary: {
      ...createEmptyDiffSummary(),
      totalDiffs: 2,
      highConfidenceCount: 1,
      mediumConfidenceCount: 1,
      lowConfidenceCount: 0,
    },
    diffs,
    errors: [],
    warnings: [],
  };
}

describe('ReporterFactory', () => {
  describe('构造函数', () => {
    it('应该使用默认格式（仅CLI）', () => {
      const factory = new ReporterFactory();
      const formats = factory.getFormats();
      expect(formats).toEqual(['cli']);
    });

    it('应该支持配置多个格式', () => {
      const factory = new ReporterFactory({ formats: ['csv', 'json', 'ticket'] });
      const formats = factory.getFormats();
      expect(formats).toContain('csv');
      expect(formats).toContain('json');
      expect(formats).toContain('ticket');
    });
  });

  describe('supportsFormat', () => {
    it('应该正确判断支持的格式', () => {
      const factory = new ReporterFactory({ formats: ['csv', 'json'] });
      expect(factory.supportsFormat('csv')).toBe(true);
      expect(factory.supportsFormat('json')).toBe(true);
      expect(factory.supportsFormat('cli')).toBe(false);
      expect(factory.supportsFormat('ticket')).toBe(false);
    });
  });

  describe('getReporter', () => {
    it('应该返回对应的 reporter', () => {
      const factory = new ReporterFactory({ formats: ['csv', 'json'] });
      const csvReporter = factory.getReporter('csv');
      const jsonReporter = factory.getReporter('json');
      expect(csvReporter).toBeDefined();
      expect(jsonReporter).toBeDefined();
      expect(factory.getReporter('cli')).toBeUndefined();
    });
  });

  describe('generateAllStrings', () => {
    it('应该生成所有已配置格式的报告字符串', () => {
      const factory = new ReporterFactory({ formats: ['csv', 'json'] });
      const diffResult = createMockDiffResult();
      const results = factory.generateAllStrings(diffResult);

      expect(results.has('csv')).toBe(true);
      expect(results.has('json')).toBe(true);
      expect(results.get('csv')).toContain('patient_id');
      expect(results.get('json')).toContain('patient_id');
    });

    it('应该正确生成 CSV 格式', () => {
      const factory = new ReporterFactory({ formats: ['csv'] });
      const diffResult = createMockDiffResult();
      const csvString = factory.generateAllStrings(diffResult).get('csv');

      expect(csvString).toBeDefined();
      expect(csvString).toContain('系统A字段');
      expect(csvString).toContain('patient_id');
      expect(csvString).toContain('编码差异');
    });

    it('应该正确生成 JSON 格式', () => {
      const factory = new ReporterFactory({ formats: ['json'] });
      const diffResult = createMockDiffResult();
      const jsonString = factory.generateAllStrings(diffResult).get('json');

      expect(jsonString).toBeDefined();
      const parsed = JSON.parse(jsonString!);
      expect(parsed.metadata).toBeDefined();
      expect(parsed.diffs).toHaveLength(2);
    });

    it('应该正确生成 CLI 格式', () => {
      const factory = new ReporterFactory({ formats: ['cli'] });
      const diffResult = createMockDiffResult();
      const cliString = factory.generateAllStrings(diffResult).get('cli');

      expect(cliString).toBeDefined();
      expect(cliString).toContain('接口字段口径差异');
      expect(cliString).toContain('HIS');
      expect(cliString).toContain('LIS');
    });

    it('应该正确生成 Ticket 格式', () => {
      const factory = new ReporterFactory({ formats: ['ticket'] });
      const diffResult = createMockDiffResult();
      const ticketString = factory.generateAllStrings(diffResult).get('ticket');

      expect(ticketString).toBeDefined();
      expect(ticketString).toContain('[');
      expect(ticketString).toContain('] vs [');
      expect(ticketString).toContain('编码差异');
    });
  });

  describe('parseFormats', () => {
    it('应该正确解析逗号分隔的格式字符串', () => {
      const formats = ReporterFactory.parseFormats('csv,json,cli');
      expect(formats).toEqual(['csv', 'json', 'cli']);
    });

    it('应该过滤掉无效格式', () => {
      const formats = ReporterFactory.parseFormats('csv,invalid,json');
      expect(formats).toEqual(['csv', 'json']);
    });

    it('应该处理空格', () => {
      const formats = ReporterFactory.parseFormats(' csv , json , ticket ');
      expect(formats).toEqual(['csv', 'json', 'ticket']);
    });

    it('应该去重', () => {
      const formats = ReporterFactory.parseFormats('csv,csv,json');
      expect(formats).toEqual(['csv', 'json']);
    });

    it('应该大小写不敏感', () => {
      const formats = ReporterFactory.parseFormats('CSV,JSON');
      expect(formats).toEqual(['csv', 'json']);
    });
  });

  describe('generateAllReports', () => {
    it('应该生成所有报告文件（异步）', async () => {
      const factory = new ReporterFactory({
        formats: ['csv', 'json'],
        csvOptions: { outputDir: './output/test' },
        jsonOptions: { outputDir: './output/test' },
      });
      const diffResult = createMockDiffResult();
      const results = await factory.generateAllReports(diffResult);

      expect(results.has('csv')).toBe(true);
      expect(results.has('json')).toBe(true);
      expect(results.get('csv')).toContain('.csv');
      expect(results.get('json')).toContain('.json');
    });

    it('CLI 报告返回控制台输出标记', async () => {
      const factory = new ReporterFactory({ formats: ['cli'] });
      const diffResult = createMockDiffResult();
      const results = await factory.generateAllReports(diffResult);

      expect(results.get('cli')).toBe('[CLI output to console]');
    });
  });

  describe('多格式同时输出', () => {
    it('应该支持同时输出所有4种格式', () => {
      const factory = new ReporterFactory({
        formats: ['csv', 'json', 'cli', 'ticket'],
      });
      expect(factory.supportsFormat('csv')).toBe(true);
      expect(factory.supportsFormat('json')).toBe(true);
      expect(factory.supportsFormat('cli')).toBe(true);
      expect(factory.supportsFormat('ticket')).toBe(true);
    });

    it('应该正确生成所有格式的报告', () => {
      const factory = new ReporterFactory({
        formats: ['csv', 'json', 'cli', 'ticket'],
      });
      const diffResult = createMockDiffResult();
      const results = factory.generateAllStrings(diffResult);

      expect(results.size).toBe(4);
      expect(results.get('csv')).toBeDefined();
      expect(results.get('json')).toBeDefined();
      expect(results.get('cli')).toBeDefined();
      expect(results.get('ticket')).toBeDefined();
    });
  });
});
