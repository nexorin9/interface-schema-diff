/**
 * HistoryRecorder 单元测试
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  recordHistory,
  loadHistory,
  getHistorySummary,
  findHistoryById,
  cleanupOldHistory,
  formatHistoryTable,
  HistoryRecorder,
  HistoryEntry,
} from './HistoryRecorder';
import { DiffResult, DiffType, DiffConfidence, createEmptyDiffSummary } from './IDiffResult';

const TEST_HISTORY_DIR = 'output/history-test';

// 辅助函数：创建测试用 DiffResult
function createTestDiffResult(overrides?: Partial<DiffResult>): DiffResult {
  return {
    success: true,
    systemAId: 'HIS',
    systemBId: 'LIS',
    timestamp: new Date().toISOString(),
    diffs: [],
    summary: {
      totalDiffs: 5,
      byType: {
        [DiffType.CODE_MISMATCH]: 2,
        [DiffType.MISSING_IN_SYSTEM]: 1,
        [DiffType.EXTRA_IN_SYSTEM]: 1,
        [DiffType.AMBIGUOUS_MAPPING]: 0,
        [DiffType.VALUE_DOMAIN_MISMATCH]: 1,
        [DiffType.TYPE_MISMATCH]: 0,
      },
      byConfidence: {
        [DiffConfidence.HIGH]: 3,
        [DiffConfidence.MEDIUM]: 1,
        [DiffConfidence.LOW]: 1,
      },
      highConfidenceCount: 3,
      mediumConfidenceCount: 1,
      lowConfidenceCount: 1,
    },
    systemAFieldCount: 20,
    systemBFieldCount: 18,
    errors: [],
    warnings: [],
    ...overrides,
  };
}

describe('HistoryRecorder', () => {
  const originalHistoryDir = (process.env as any).HISTSORYS_DIR;

  beforeAll(() => {
    // 确保测试目录存在
    if (!fs.existsSync('output')) {
      fs.mkdirSync('output', { recursive: true });
    }
  });

  afterEach(() => {
    // 清理测试数据
    if (fs.existsSync(TEST_HISTORY_DIR)) {
      const files = fs.readdirSync(TEST_HISTORY_DIR);
      for (const file of files) {
        if (file.startsWith('history-') && file.endsWith('.jsonl')) {
          fs.unlinkSync(path.join(TEST_HISTORY_DIR, file));
        }
      }
    }
  });

  describe('recordHistory', () => {
    it('应创建历史记录文件', () => {
      const diffResult = createTestDiffResult();
      const entry = recordHistory(diffResult, {
        inputFileA: 'test-a.hl7',
        inputFileB: 'test-b.xml',
      });

      expect(entry.id).toBeDefined();
      expect(entry.timestamp).toBeDefined();
      expect(entry.systemAId).toBe('HIS');
      expect(entry.systemBId).toBe('LIS');
      expect(entry.diffCount).toBe(5);
      expect(entry.highConfidenceCount).toBe(3);
      expect(entry.mediumConfidenceCount).toBe(1);
      expect(entry.lowConfidenceCount).toBe(1);
      expect(entry.inputFileA).toBe('test-a.hl7');
      expect(entry.inputFileB).toBe('test-b.xml');
      expect(entry.success).toBe(true);
    });

    it('应正确记录失败状态', () => {
      const diffResult = createTestDiffResult({
        success: false,
        errors: ['测试错误'],
      });
      const entry = recordHistory(diffResult);

      expect(entry.success).toBe(false);
      expect(entry.error).toBe('测试错误');
    });

    it('应支持批量模式配对名称', () => {
      const diffResult = createTestDiffResult();
      const entry = recordHistory(diffResult, { pairName: 'order-001' });

      expect(entry.pairName).toBe('order-001');
    });
  });

  describe('loadHistory', () => {
    it('应能加载已记录的历史', () => {
      const diffResult1 = createTestDiffResult({
        systemAId: 'HIS',
        systemBId: 'LIS',
      });
      const diffResult2 = createTestDiffResult({
        systemAId: 'HIS',
        systemBId: 'RIS',
      });

      recordHistory(diffResult1);
      recordHistory(diffResult2);

      const result = loadHistory();

      expect(result.success).toBe(true);
      expect(result.entries.length).toBeGreaterThanOrEqual(2);
    });

    it('空目录应返回空列表', () => {
      const result = loadHistory();

      expect(result.success).toBe(true);
      expect(Array.isArray(result.entries)).toBe(true);
    });
  });

  describe('getHistorySummary', () => {
    it('应返回正确的摘要统计', () => {
      const diffResult = createTestDiffResult();
      recordHistory(diffResult);
      recordHistory(diffResult);
      recordHistory(diffResult);

      const summary = getHistorySummary(7);

      expect(summary.totalRecords).toBeGreaterThanOrEqual(3);
      expect(summary.totalDiffs).toBeGreaterThanOrEqual(15);
      expect(summary.recentDays).toBe(7);
    });
  });

  describe('findHistoryById', () => {
    it('应能根据ID查找记录', () => {
      const diffResult = createTestDiffResult();
      const recorded = recordHistory(diffResult);

      const found = findHistoryById(recorded.id);

      expect(found).not.toBeNull();
      expect(found?.id).toBe(recorded.id);
      expect(found?.systemAId).toBe('HIS');
    });

    it('不存在的ID应返回null', () => {
      const found = findHistoryById('non-existent-id');

      expect(found).toBeNull();
    });
  });

  describe('formatHistoryTable', () => {
    it('空列表应返回提示信息', () => {
      const output = formatHistoryTable([]);

      expect(output).toContain('暂无历史记录');
    });

    it('应有表头和分隔符', () => {
      const diffResult = createTestDiffResult();
      const entry = recordHistory(diffResult);
      const output = formatHistoryTable([entry]);

      expect(output).toContain('ID');
      expect(output).toContain('时间');
      expect(output).toContain('系统A');
      expect(output).toContain('系统B');
      expect(output).toContain('差异数');
    });
  });

  describe('HistoryRecorder class', () => {
    it('应能正常实例化', () => {
      const recorder = new HistoryRecorder();

      expect(recorder).toBeInstanceOf(HistoryRecorder);
    });

    it('record 方法应正常工作', () => {
      const recorder = new HistoryRecorder();
      const diffResult = createTestDiffResult();
      const entry = recorder.record(diffResult);

      expect(entry.id).toBeDefined();
      expect(entry.success).toBe(true);
    });

    it('load 方法应正常工作', () => {
      const recorder = new HistoryRecorder();
      const diffResult = createTestDiffResult();
      recorder.record(diffResult);

      const result = recorder.load();

      expect(result.success).toBe(true);
      expect(result.entries.length).toBeGreaterThan(0);
    });

    it('getSummary 方法应正常工作', () => {
      const recorder = new HistoryRecorder();
      const diffResult = createTestDiffResult();
      recorder.record(diffResult);

      const summary = recorder.getSummary(7);

      expect(summary.totalRecords).toBeGreaterThan(0);
      expect(summary.recentDays).toBe(7);
    });

    it('findById 方法应正常工作', () => {
      const recorder = new HistoryRecorder();
      const diffResult = createTestDiffResult();
      const recorded = recorder.record(diffResult);

      const found = recorder.findById(recorded.id);

      expect(found).not.toBeNull();
      expect(found?.id).toBe(recorded.id);
    });

    it('formatTable 方法应正常工作', () => {
      const recorder = new HistoryRecorder();
      const diffResult = createTestDiffResult();
      const entry = recorder.record(diffResult);

      const output = recorder.formatTable([entry]);

      expect(output).toContain('HIS');
      expect(output).toContain('LIS');
    });
  });
});
