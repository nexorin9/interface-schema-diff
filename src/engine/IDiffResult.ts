/**
 * 差异检测结果接口
 * 定义字段口径差异的结构
 */

import { FieldSource, CodingSystem } from './IUnifiedField';

/** 差异类型枚举 */
export enum DiffType {
  /** 编码差异：字段代码相同但编码不同 */
  CODE_MISMATCH = 'same-field-different-code',
  /** 缺失字段：在目标系统中不存在 */
  MISSING_IN_SYSTEM = 'missing-in-system',
  /** 多余字段：在源系统中存在但目标系统没有对应字段 */
  EXTRA_IN_SYSTEM = 'extra-in-system',
  /** 口径歧义：字段映射不明确，可能存在多种解释 */
  AMBIGUOUS_MAPPING = 'ambiguous-mapping',
  /** 值域差异：字段值不在目标系统的允许范围内 */
  VALUE_DOMAIN_MISMATCH = 'value-domain-mismatch',
  /** 类型差异：字段数据类型不一致 */
  TYPE_MISMATCH = 'type-mismatch',
}

/** 差异置信度 */
export enum DiffConfidence {
  HIGH = 'high', // 高置信度：明确差异
  MEDIUM = 'medium', // 中置信度：可能差异，需要人工确认
  LOW = 'low', // 低置信度：疑似差异，模糊匹配
}

/** 单个差异条目 */
export interface DiffEntry {
  /** 差异唯一标识 */
  id: string;
  /** 差异类型 */
  diffType: DiffType;
  /** 置信度 */
  confidence: DiffConfidence;
  /** 源系统字段代码 */
  systemAFieldCode: string;
  /** 目标系统字段代码 */
  systemBFieldCode: string;
  /** 源系统原始字段名 */
  systemAOriginalField: string;
  /** 目标系统原始字段名 */
  systemBOriginalField: string;
  /** 源系统编码 */
  systemACoding: CodingSystem;
  /** 目标系统编码 */
  systemBCoding: CodingSystem;
  /** 源系统原始值 */
  systemAValue: string;
  /** 目标系统原始值 */
  systemBValue: string;
  /** 差异描述 */
  description: string;
  /** 差异原因分析 */
  reason: string;
  /** 建议的排查步骤 */
  suggestedAction: string;
  /** 源系统标识 */
  systemAId: string;
  /** 目标系统标识 */
  systemBId: string;
  /** 附加元数据 */
  metadata?: Record<string, unknown>;
}

/** 差异检测统计摘要 */
export interface DiffSummary {
  /** 差异总数 */
  totalDiffs: number;
  /** 按类型统计 */
  byType: Record<DiffType, number>;
  /** 按置信度统计 */
  byConfidence: Record<DiffConfidence, number>;
  /** 高置信度差异数 */
  highConfidenceCount: number;
  /** 中置信度差异数 */
  mediumConfidenceCount: number;
  /** 低置信度差异数 */
  lowConfidenceCount: number;
}

/** 差异检测结果 */
export interface DiffResult {
  /** 是否检测成功 */
  success: boolean;
  /** 系统A标识 */
  systemAId: string;
  /** 系统B标识 */
  systemBId: string;
  /** 检测时间 */
  timestamp: string;
  /** 差异列表 */
  diffs: DiffEntry[];
  /** 统计摘要 */
  summary: DiffSummary;
  /** 系统A字段总数 */
  systemAFieldCount: number;
  /** 系统B字段总数 */
  systemBFieldCount: number;
  /** 错误信息 */
  errors: string[];
  /** 警告信息 */
  warnings: string[];
}

/** 差异检测引擎选项 */
export interface SchemaDiffEngineOptions {
  /** 系统A标识 */
  systemAId: string;
  /** 系统B标识 */
  systemBId: string;
  /** 是否启用模糊匹配 */
  enableFuzzyMatching?: boolean;
  /** 模糊匹配阈值（0-1），值越大越严格 */
  fuzzyThreshold?: number;
  /** 别名映射表（字段别名 -> 标准字段代码） */
  aliasMap?: Record<string, string>;
  /** 是否检测多余字段 */
  detectExtraFields?: boolean;
  /** 是否检测缺失字段 */
  detectMissingFields?: boolean;
}

/** 字段对齐结果 */
export interface FieldAlignment {
  /** 源系统字段代码 */
  systemAFieldCode: string;
  /** 目标系统字段代码 */
  systemBFieldCode: string;
  /** 对齐方式：exact（精确匹配）、alias（别名匹配）、fuzzy（模糊匹配） */
  alignmentType: 'exact' | 'alias' | 'fuzzy' | 'none';
  /** 对齐置信度 */
  confidence: number;
}

/**
 * 生成差异唯一ID
 */
export function generateDiffId(
  systemAField: string,
  systemBField: string,
  diffType: DiffType
): string {
  const timestamp = Date.now().toString(36);
  const hash = `${systemAField}-${systemBField}-${diffType}`
    .split('')
    .reduce((acc, char) => {
      return ((acc << 5) - acc + char.charCodeAt(0)) | 0;
    }, 0)
    .toString(36);
  return `diff-${timestamp}-${hash}`;
}

/**
 * 创建空差异摘要
 */
export function createEmptyDiffSummary(): DiffSummary {
  return {
    totalDiffs: 0,
    byType: {
      [DiffType.CODE_MISMATCH]: 0,
      [DiffType.MISSING_IN_SYSTEM]: 0,
      [DiffType.EXTRA_IN_SYSTEM]: 0,
      [DiffType.AMBIGUOUS_MAPPING]: 0,
      [DiffType.VALUE_DOMAIN_MISMATCH]: 0,
      [DiffType.TYPE_MISMATCH]: 0,
    },
    byConfidence: {
      [DiffConfidence.HIGH]: 0,
      [DiffConfidence.MEDIUM]: 0,
      [DiffConfidence.LOW]: 0,
    },
    highConfidenceCount: 0,
    mediumConfidenceCount: 0,
    lowConfidenceCount: 0,
  };
}
