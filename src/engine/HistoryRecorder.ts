/**
 * 比对历史记录管理
 * 每次比对自动记录到 history 目录的 JSONL 文件
 */

import * as fs from 'fs';
import * as path from 'path';
import { DiffResult } from './IDiffResult';

const HISTORY_DIR = 'output/history';
const MAX_HISTORY_DAYS = 30;

/** 单条历史记录 */
export interface HistoryEntry {
  /** 唯一标识 */
  id: string;
  /** 比对时间 */
  timestamp: string;
  /** 系统A标识 */
  systemAId: string;
  /** 系统B标识 */
  systemBId: string;
  /** 系统A字段数 */
  systemAFieldCount: number;
  /** 系统B字段数 */
  systemBFieldCount: number;
  /** 差异总数 */
  diffCount: number;
  /** 高置信度差异数 */
  highConfidenceCount: number;
  /** 中置信度差异数 */
  mediumConfidenceCount: number;
  /** 低置信度差异数 */
  lowConfidenceCount: number;
  /** 输入文件A路径 */
  inputFileA?: string;
  /** 输入文件B路径 */
  inputFileB?: string;
  /** 配对名称（批量模式） */
  pairName?: string;
  /** 是否成功 */
  success: boolean;
  /** 错误信息（如有） */
  error?: string;
}

/** 历史记录加载结果 */
export interface HistoryLoadResult {
  success: boolean;
  entries: HistoryEntry[];
  error?: string;
}

/** 历史记录摘要 */
export interface HistorySummary {
  totalRecords: number;
  totalDiffs: number;
  bySystem: Record<string, number>;
  recentDays: number;
}

/**
 * 生成历史记录唯一ID
 */
function generateHistoryId(): string {
  return `hist-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * 获取历史记录目录路径
 */
function getHistoryDir(): string {
  return path.resolve(HISTORY_DIR);
}

/**
 * 获取历史记录文件路径（按日期）
 */
function getHistoryFilePath(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return path.join(getHistoryDir(), `history-${year}${month}${day}.jsonl`);
}

/**
 * 确保历史记录目录存在
 */
function ensureHistoryDir(): void {
  const dir = getHistoryDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/**
 * 记录比对历史
 */
export function recordHistory(
  diffResult: DiffResult,
  options?: {
    inputFileA?: string;
    inputFileB?: string;
    pairName?: string;
  }
): HistoryEntry {
  ensureHistoryDir();

  const entry: HistoryEntry = {
    id: generateHistoryId(),
    timestamp: diffResult.timestamp || new Date().toISOString(),
    systemAId: diffResult.systemAId,
    systemBId: diffResult.systemBId,
    systemAFieldCount: diffResult.systemAFieldCount,
    systemBFieldCount: diffResult.systemBFieldCount,
    diffCount: diffResult.summary.totalDiffs,
    highConfidenceCount: diffResult.summary.highConfidenceCount,
    mediumConfidenceCount: diffResult.summary.mediumConfidenceCount,
    lowConfidenceCount: diffResult.summary.lowConfidenceCount,
    inputFileA: options?.inputFileA,
    inputFileB: options?.inputFileB,
    pairName: options?.pairName,
    success: diffResult.success,
    error: diffResult.errors.length > 0 ? diffResult.errors.join('; ') : undefined,
  };

  // 写入 JSONL 文件
  const filePath = getHistoryFilePath();
  const line = JSON.stringify(entry) + '\n';
  fs.appendFileSync(filePath, line, 'utf-8');

  return entry;
}

/**
 * 从指定日期范围加载历史记录
 */
export function loadHistory(fromDate?: Date, toDate?: Date): HistoryLoadResult {
  try {
    ensureHistoryDir();
    const dir = getHistoryDir();

    if (!fs.existsSync(dir)) {
      return { success: true, entries: [] };
    }

    const files = fs.readdirSync(dir);
    const allEntries: HistoryEntry[] = [];

    for (const file of files) {
      if (!file.startsWith('history-') || !file.endsWith('.jsonl')) {
        continue;
      }

      const filePath = path.join(dir, file);
      const content = fs.readFileSync(filePath, 'utf-8');
      const lines = content.split('\n').filter(line => line.trim());

      for (const line of lines) {
        try {
          const entry = JSON.parse(line) as HistoryEntry;

          // 按日期过滤
          if (fromDate || toDate) {
            const entryDate = new Date(entry.timestamp);
            if (fromDate && entryDate < fromDate) {
              continue;
            }
            if (toDate && entryDate > toDate) {
              continue;
            }
          }

          allEntries.push(entry);
        } catch {
          // 跳过无效行
        }
      }
    }

    // 按时间倒序排列
    allEntries.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return { success: true, entries: allEntries };
  } catch (error) {
    return {
      success: false,
      entries: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * 获取历史记录摘要
 */
export function getHistorySummary(days: number = 7): HistorySummary {
  const toDate = new Date();
  const fromDate = new Date();
  fromDate.setDate(fromDate.getDate() - days);

  const result = loadHistory(fromDate, toDate);

  const summary: HistorySummary = {
    totalRecords: result.entries.length,
    totalDiffs: result.entries.reduce((sum, e) => sum + e.diffCount, 0),
    bySystem: {},
    recentDays: days,
  };

  for (const entry of result.entries) {
    const key = `${entry.systemAId} vs ${entry.systemBId}`;
    summary.bySystem[key] = (summary.bySystem[key] || 0) + 1;
  }

  return summary;
}

/**
 * 根据ID查找历史记录
 */
export function findHistoryById(id: string): HistoryEntry | null {
  const result = loadHistory();
  return result.entries.find(e => e.id === id) || null;
}

/**
 * 清理过期历史记录（保留最近30天）
 */
export function cleanupOldHistory(): { deleted: number; errors: string[] } {
  const result = { deleted: 0, errors: [] as string[] };
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - MAX_HISTORY_DAYS);

  try {
    const dir = getHistoryDir();
    if (!fs.existsSync(dir)) {
      return result;
    }

    const files = fs.readdirSync(dir);

    for (const file of files) {
      if (!file.startsWith('history-') || !file.endsWith('.jsonl')) {
        continue;
      }

      // 从文件名提取日期：history-YYYYMMDD.jsonl
      const dateStr = file.replace('history-', '').replace('.jsonl', '');
      const year = parseInt(dateStr.substring(0, 4), 10);
      const month = parseInt(dateStr.substring(4, 6), 10) - 1;
      const day = parseInt(dateStr.substring(6, 8), 10);
      const fileDate = new Date(year, month, day);

      if (fileDate < cutoffDate) {
        try {
          fs.unlinkSync(path.join(dir, file));
          result.deleted++;
        } catch (err) {
          result.errors.push(
            `删除 ${file} 失败: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      }
    }
  } catch (error) {
    result.errors.push(`清理失败: ${error instanceof Error ? error.message : String(error)}`);
  }

  return result;
}

/**
 * 格式化历史记录为表格字符串
 */
export function formatHistoryTable(entries: HistoryEntry[]): string {
  if (entries.length === 0) {
    return '暂无历史记录';
  }

  const header = 'ID | 时间 | 系统A | 系统B | 差异数 | 高 | 中 | 低 | 状态';
  const separator = '-'.repeat(100);

  const rows = entries.map(entry => {
    const time = new Date(entry.timestamp).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    const status = entry.success ? '成功' : '失败';
    return `${entry.id.substring(0, 16)}... | ${time} | ${entry.systemAId} | ${entry.systemBId} | ${entry.diffCount} | ${entry.highConfidenceCount} | ${entry.mediumConfidenceCount} | ${entry.lowConfidenceCount} | ${status}`;
  });

  return [header, separator, ...rows].join('\n');
}

/**
 * HistoryRecorder 类（面向对象的封装）
 */
export class HistoryRecorder {
  private historyDir: string;

  constructor(historyDir: string = HISTORY_DIR) {
    this.historyDir = historyDir;
  }

  /**
   * 记录一次比对
   */
  record(
    diffResult: DiffResult,
    options?: {
      inputFileA?: string;
      inputFileB?: string;
      pairName?: string;
    }
  ): HistoryEntry {
    return recordHistory(diffResult, options);
  }

  /**
   * 加载历史记录
   */
  load(fromDate?: Date, toDate?: Date): HistoryLoadResult {
    return loadHistory(fromDate, toDate);
  }

  /**
   * 获取摘要
   */
  getSummary(days: number = 7): HistorySummary {
    return getHistorySummary(days);
  }

  /**
   * 查找单条记录
   */
  findById(id: string): HistoryEntry | null {
    return findHistoryById(id);
  }

  /**
   * 清理过期记录
   */
  cleanup(): { deleted: number; errors: string[] } {
    return cleanupOldHistory();
  }

  /**
   * 格式化表格输出
   */
  formatTable(entries: HistoryEntry[]): string {
    return formatHistoryTable(entries);
  }
}
