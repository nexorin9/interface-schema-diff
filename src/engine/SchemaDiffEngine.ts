/**
 * 字段口径差异检测引擎
 * 比对两个报文来源的字段，对齐字段代码后检测口径差异
 */

import { UnifiedField } from './IUnifiedField';
import {
  DiffType,
  DiffConfidence,
  DiffEntry,
  DiffResult,
  DiffSummary,
  SchemaDiffEngineOptions,
  FieldAlignment,
  generateDiffId,
  createEmptyDiffSummary,
} from './IDiffResult';

/** 默认模糊匹配阈值 */
const DEFAULT_FUZZY_THRESHOLD = 0.7;

/** 字段代码相似度计算（简化的编辑距离） */
function calculateSimilarity(str1: string, str2: string): number {
  if (!str1 || !str2) {
    return 0;
  }
  const s1 = str1.toUpperCase();
  const s2 = str2.toUpperCase();

  if (s1 === s2) {
    return 1;
  }

  // 计算公共前缀长度
  let prefixLen = 0;
  const minLen = Math.min(s1.length, s2.length);
  while (prefixLen < minLen && s1[prefixLen] === s2[prefixLen]) {
    prefixLen++;
  }

  // 计算公共后缀长度
  let suffixLen = 0;
  while (
    suffixLen < minLen - prefixLen &&
    s1[s1.length - 1 - suffixLen] === s2[s2.length - 1 - suffixLen]
  ) {
    suffixLen++;
  }

  // 基础相似度 = 公共字符比例
  const commonChars = prefixLen + suffixLen;
  const baseSimilarity = commonChars / Math.max(s1.length, s2.length);

  // 考虑相同字符集的重叠率
  const set1 = new Set(s1.split(''));
  const set2 = new Set(s2.split(''));
  let intersection = 0;
  set1.forEach(c => {
    if (set2.has(c)) {
      intersection++;
    }
  });

  const jaccardSimilarity = intersection / (set1.size + set2.size - intersection);

  return (baseSimilarity + jaccardSimilarity) / 2;
}

/**
 * 字段口径差异检测引擎
 */
export class SchemaDiffEngine {
  private options: Required<SchemaDiffEngineOptions>;
  private alignments: FieldAlignment[] = [];

  constructor(options: SchemaDiffEngineOptions) {
    this.options = {
      systemAId: options.systemAId,
      systemBId: options.systemBId,
      enableFuzzyMatching: options.enableFuzzyMatching ?? true,
      fuzzyThreshold: options.fuzzyThreshold ?? DEFAULT_FUZZY_THRESHOLD,
      aliasMap: options.aliasMap ?? {},
      detectExtraFields: options.detectExtraFields ?? true,
      detectMissingFields: options.detectMissingFields ?? true,
    };
  }

  /**
   * 检测两个字段列表之间的差异
   */
  detectDiff(systemAFields: UnifiedField[], systemBFields: UnifiedField[]): DiffResult {
    const diffs: DiffEntry[] = [];
    const errors: string[] = [];
    const warnings: string[] = [];
    const summary = createEmptyDiffSummary();

    this.alignments = [];

    try {
      // 第一步：字段对齐
      const alignmentMap = this.alignFields(systemAFields, systemBFields);

      // 第二步：检测差异
      for (const alignment of alignmentMap) {
        this.alignments.push(alignment);

        if (alignment.alignmentType === 'none') {
          // 未对齐的字段将在后续单独处理
          continue;
        }

        const systemAField = systemAFields.find(f => f.fieldCode === alignment.systemAFieldCode);
        const systemBField = systemBFields.find(f => f.fieldCode === alignment.systemBFieldCode);

        if (!systemAField || !systemBField) {
          continue;
        }

        // 检测编码差异
        if (
          systemAField.originalValue !== systemBField.originalValue ||
          systemAField.codingSystem !== systemBField.codingSystem
        ) {
          const diff = this.createCodeMismatchDiff(systemAField, systemBField, alignment);
          diffs.push(diff);
        }
      }

      // 第三步：检测缺失字段
      if (this.options.detectMissingFields) {
        const missingInB = this.detectMissingFields(systemAFields, systemBFields, alignmentMap);
        diffs.push(...missingInB);
      }

      // 第四步：检测多余字段
      if (this.options.detectExtraFields) {
        const extraInB = this.detectExtraFields(systemAFields, systemBFields, alignmentMap);
        diffs.push(...extraInB);
      }

      // 第五步：更新统计摘要
      this.updateSummary(summary, diffs);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      errors.push(`差异检测失败: ${errorMsg}`);
    }

    return {
      success: errors.length === 0,
      systemAId: this.options.systemAId,
      systemBId: this.options.systemBId,
      timestamp: new Date().toISOString(),
      diffs,
      summary,
      systemAFieldCount: systemAFields.length,
      systemBFieldCount: systemBFields.length,
      errors,
      warnings,
    };
  }

  /**
   * 字段对齐算法
   */
  private alignFields(
    systemAFields: UnifiedField[],
    systemBFields: UnifiedField[]
  ): FieldAlignment[] {
    const alignments: FieldAlignment[] = [];
    const usedBFields = new Set<string>();

    // 构建系统A字段索引
    const fieldCodeToFieldA = new Map<string, UnifiedField>();
    systemAFields.forEach(f => fieldCodeToFieldA.set(f.fieldCode, f));

    // 构建系统B字段索引
    const fieldCodeToFieldB = new Map<string, UnifiedField>();
    systemBFields.forEach(f => fieldCodeToFieldB.set(f.fieldCode, f));

    // 第一轮：精确匹配
    for (const fieldA of systemAFields) {
      const fieldB = fieldCodeToFieldB.get(fieldA.fieldCode);
      if (fieldB) {
        alignments.push({
          systemAFieldCode: fieldA.fieldCode,
          systemBFieldCode: fieldB.fieldCode,
          alignmentType: 'exact',
          confidence: 1.0,
        });
        usedBFields.add(fieldB.fieldCode);
      }
    }

    // 第二轮：别名匹配
    for (const fieldA of systemAFields) {
      if (alignments.some(a => a.systemAFieldCode === fieldA.fieldCode)) {
        continue;
      }

      const aliasKey = this.options.aliasMap[fieldA.fieldCode];
      if (aliasKey) {
        const fieldB = fieldCodeToFieldB.get(aliasKey);
        if (fieldB && !usedBFields.has(aliasKey)) {
          alignments.push({
            systemAFieldCode: fieldA.fieldCode,
            systemBFieldCode: fieldB.fieldCode,
            alignmentType: 'alias',
            confidence: 0.95,
          });
          usedBFields.add(aliasKey);
        }
      }
    }

    // 第三轮：反向别名匹配
    for (const fieldA of systemAFields) {
      if (alignments.some(a => a.systemAFieldCode === fieldA.fieldCode)) {
        continue;
      }

      // 检查fieldCode是否在别名映射的值中
      for (const [alias, targetCode] of Object.entries(this.options.aliasMap)) {
        if (targetCode === fieldA.fieldCode) {
          const fieldB = fieldCodeToFieldB.get(alias);
          if (fieldB && !usedBFields.has(alias)) {
            alignments.push({
              systemAFieldCode: fieldA.fieldCode,
              systemBFieldCode: fieldB.fieldCode,
              alignmentType: 'alias',
              confidence: 0.9,
            });
            usedBFields.add(alias);
            break;
          }
        }
      }
    }

    // 第四轮：模糊匹配
    if (this.options.enableFuzzyMatching) {
      for (const fieldA of systemAFields) {
        if (alignments.some(a => a.systemAFieldCode === fieldA.fieldCode)) {
          continue;
        }

        let bestMatch: FieldAlignment | null = null;
        let bestSimilarity = this.options.fuzzyThreshold;

        for (const fieldB of systemBFields) {
          if (usedBFields.has(fieldB.fieldCode)) {
            continue;
          }

          const similarity = this.calculateFieldSimilarity(fieldA, fieldB);
          if (similarity > bestSimilarity) {
            bestSimilarity = similarity;
            bestMatch = {
              systemAFieldCode: fieldA.fieldCode,
              systemBFieldCode: fieldB.fieldCode,
              alignmentType: 'fuzzy',
              confidence: similarity,
            };
          }
        }

        if (bestMatch) {
          alignments.push(bestMatch);
          usedBFields.add(bestMatch.systemBFieldCode);
        }
      }
    }

    // 标记未对齐的字段
    for (const fieldA of systemAFields) {
      if (!alignments.some(a => a.systemAFieldCode === fieldA.fieldCode)) {
        alignments.push({
          systemAFieldCode: fieldA.fieldCode,
          systemBFieldCode: '',
          alignmentType: 'none',
          confidence: 0,
        });
      }
    }

    for (const fieldB of systemBFields) {
      if (!alignments.some(a => a.systemBFieldCode === fieldB.fieldCode)) {
        alignments.push({
          systemAFieldCode: '',
          systemBFieldCode: fieldB.fieldCode,
          alignmentType: 'none',
          confidence: 0,
        });
      }
    }

    return alignments;
  }

  /**
   * 计算两个字段的相似度
   */
  private calculateFieldSimilarity(fieldA: UnifiedField, fieldB: UnifiedField): number {
    // 字段代码相似度
    const codeSimilarity = calculateSimilarity(fieldA.fieldCode, fieldB.fieldCode);

    // 原始字段名相似度
    const nameSimilarity = calculateSimilarity(fieldA.originalFieldName, fieldB.originalFieldName);

    // 描述相似度
    const descSimilarity = calculateSimilarity(fieldA.description, fieldB.description);

    // 加权平均
    return codeSimilarity * 0.5 + nameSimilarity * 0.3 + descSimilarity * 0.2;
  }

  /**
   * 检测缺失字段（存在于系统A但不存在于系统B）
   */
  private detectMissingFields(
    systemAFields: UnifiedField[],
    systemBFields: UnifiedField[],
    alignments: FieldAlignment[]
  ): DiffEntry[] {
    const diffs: DiffEntry[] = [];
    const alignedBFieldCodes = new Set(
      alignments.filter(a => a.alignmentType !== 'none').map(a => a.systemBFieldCode)
    );

    for (const fieldA of systemAFields) {
      const alignment = alignments.find(a => a.systemAFieldCode === fieldA.fieldCode);

      if (alignment?.alignmentType === 'none') {
        // 系统A中的字段在系统B中未找到对应
        const diff: DiffEntry = {
          id: generateDiffId(fieldA.fieldCode, '', DiffType.MISSING_IN_SYSTEM),
          diffType: DiffType.MISSING_IN_SYSTEM,
          confidence: this.determineConfidence(fieldA, null, 'missing'),
          systemAFieldCode: fieldA.fieldCode,
          systemBFieldCode: '',
          systemAOriginalField: fieldA.originalFieldName,
          systemBOriginalField: '',
          systemACoding: fieldA.codingSystem,
          systemBCoding: fieldA.codingSystem,
          systemAValue: fieldA.originalValue,
          systemBValue: '',
          description: `字段 "${fieldA.fieldCode}" 在系统B中缺失`,
          reason: `系统A中存在字段 "${fieldA.fieldCode}"（${fieldA.originalFieldName}），但在系统B中未找到对应的字段`,
          suggestedAction: `请检查系统B是否支持该字段，或确认字段映射配置是否正确`,
          systemAId: this.options.systemAId,
          systemBId: this.options.systemBId,
        };
        diffs.push(diff);
      }
    }

    return diffs;
  }

  /**
   * 检测多余字段（存在于系统B但系统A没有对应）
   */
  private detectExtraFields(
    systemAFields: UnifiedField[],
    systemBFields: UnifiedField[],
    alignments: FieldAlignment[]
  ): DiffEntry[] {
    const diffs: DiffEntry[] = [];

    for (const fieldB of systemBFields) {
      const alignment = alignments.find(a => a.systemBFieldCode === fieldB.fieldCode);

      if (alignment?.alignmentType === 'none') {
        // 系统B中的字段在系统A中未找到对应
        const diff: DiffEntry = {
          id: generateDiffId('', fieldB.fieldCode, DiffType.EXTRA_IN_SYSTEM),
          diffType: DiffType.EXTRA_IN_SYSTEM,
          confidence: this.determineConfidence(null, fieldB, 'extra'),
          systemAFieldCode: '',
          systemBFieldCode: fieldB.fieldCode,
          systemAOriginalField: '',
          systemBOriginalField: fieldB.originalFieldName,
          systemACoding: fieldB.codingSystem,
          systemBCoding: fieldB.codingSystem,
          systemAValue: '',
          systemBValue: fieldB.originalValue,
          description: `字段 "${fieldB.fieldCode}" 在系统A中不存在`,
          reason: `系统B中存在字段 "${fieldB.fieldCode}"（${fieldB.originalFieldName}），但在系统A中未找到对应字段`,
          suggestedAction: `请确认系统A是否需要该字段，或检查字段映射配置是否正确`,
          systemAId: this.options.systemAId,
          systemBId: this.options.systemBId,
        };
        diffs.push(diff);
      }
    }

    return diffs;
  }

  /**
   * 创建编码差异条目
   */
  private createCodeMismatchDiff(
    fieldA: UnifiedField,
    fieldB: UnifiedField,
    alignment: FieldAlignment
  ): DiffEntry {
    const isDifferentCode = fieldA.codingSystem !== fieldB.codingSystem;
    const isDifferentValue = fieldA.originalValue !== fieldB.originalValue;

    let diffType = DiffType.CODE_MISMATCH;
    if (isDifferentCode && !isDifferentValue) {
      diffType = DiffType.CODE_MISMATCH;
    } else if (isDifferentValue && !isDifferentCode) {
      diffType = DiffType.VALUE_DOMAIN_MISMATCH;
    }

    const description =
      isDifferentCode && isDifferentValue
        ? `字段 "${fieldA.fieldCode}" 的编码和值均不同`
        : isDifferentCode
          ? `字段 "${fieldA.fieldCode}" 的编码不同（${fieldA.codingSystem} vs ${fieldB.codingSystem}）`
          : `字段 "${fieldA.fieldCode}" 的值不同（"${fieldA.originalValue}" vs "${fieldB.originalValue}"）`;

    return {
      id: generateDiffId(fieldA.fieldCode, fieldB.fieldCode, diffType),
      diffType,
      confidence: this.determineConfidence(fieldA, fieldB, 'mismatch'),
      systemAFieldCode: fieldA.fieldCode,
      systemBFieldCode: fieldB.fieldCode,
      systemAOriginalField: fieldA.originalFieldName,
      systemBOriginalField: fieldB.originalFieldName,
      systemACoding: fieldA.codingSystem,
      systemBCoding: fieldB.codingSystem,
      systemAValue: fieldA.originalValue,
      systemBValue: fieldB.originalValue,
      description,
      reason: this.generateReason(fieldA, fieldB, diffType),
      suggestedAction: this.generateSuggestedAction(fieldA, fieldB, diffType),
      systemAId: this.options.systemAId,
      systemBId: this.options.systemBId,
      metadata: {
        alignmentType: alignment.alignmentType,
        alignmentConfidence: alignment.confidence,
      },
    };
  }

  /**
   * 确定差异置信度
   */
  private determineConfidence(
    fieldA: UnifiedField | null,
    fieldB: UnifiedField | null,
    scenario: 'mismatch' | 'missing' | 'extra'
  ): DiffConfidence {
    if (scenario === 'mismatch' && fieldA && fieldB) {
      // 精确匹配的情况下差异置信度更高
      if (
        fieldA.codingSystem !== fieldB.codingSystem &&
        fieldA.originalValue !== fieldB.originalValue
      ) {
        return DiffConfidence.HIGH;
      }
      return DiffConfidence.MEDIUM;
    }

    if (scenario === 'missing' && fieldA) {
      // 有明确的字段代码且完全未匹配
      if (fieldA.fieldCode.startsWith('UNMAPPED_')) {
        return DiffConfidence.LOW;
      }
      return DiffConfidence.MEDIUM;
    }

    if (scenario === 'extra' && fieldB) {
      if (fieldB.fieldCode.startsWith('UNMAPPED_')) {
        return DiffConfidence.LOW;
      }
      return DiffConfidence.MEDIUM;
    }

    return DiffConfidence.LOW;
  }

  /**
   * 生成差异原因分析
   */
  private generateReason(fieldA: UnifiedField, fieldB: UnifiedField, diffType: DiffType): string {
    switch (diffType) {
      case DiffType.CODE_MISMATCH:
        return `字段 "${fieldA.fieldCode}" 在两个系统中的编码体系不同：系统A使用 ${fieldA.codingSystem}，系统B使用 ${fieldB.codingSystem}。这可能导致数据解读不一致。`;
      case DiffType.VALUE_DOMAIN_MISMATCH:
        return `字段 "${fieldA.fieldCode}" 在两个系统中的取值不同。可能是由于数据同步延迟、计算口径差异或数据来源不同导致。`;
      case DiffType.AMBIGUOUS_MAPPING:
        return `字段 "${fieldA.fieldCode}" 与 "${fieldB.fieldCode}" 之间的映射关系不明确，可能存在多种解释。`;
      default:
        return `字段 "${fieldA.fieldCode}" 存在口径差异，请进一步核实。`;
    }
  }

  /**
   * 生成排查建议
   */
  private generateSuggestedAction(
    fieldA: UnifiedField,
    fieldB: UnifiedField,
    diffType: DiffType
  ): string {
    switch (diffType) {
      case DiffType.CODE_MISMATCH:
        return `1. 确认两个系统是否使用了不同的编码体系；2. 检查字段映射配置，确认是否需要统一编码体系；3. 如需统一，协调信息科和厂商确认标准编码。`;
      case DiffType.VALUE_DOMAIN_MISMATCH:
        return `1. 核对数据采集时间，确认是否存在时间差；2. 检查两个系统的计算口径是否一致；3. 确认数据来源是否相同。`;
      case DiffType.AMBIGUOUS_MAPPING:
        return `1. 明确字段的真实业务含义；2. 补充字段映射配置，明确映射关系；3. 咨询业务部门确认正确的映射方式。`;
      default:
        return `请检查字段 "${fieldA.fieldCode}" 在两个系统中的配置是否一致。`;
    }
  }

  /**
   * 更新差异统计摘要
   */
  private updateSummary(summary: DiffSummary, diffs: DiffEntry[]): void {
    summary.totalDiffs = diffs.length;

    for (const diff of diffs) {
      summary.byType[diff.diffType]++;
      summary.byConfidence[diff.confidence]++;

      switch (diff.confidence) {
        case DiffConfidence.HIGH:
          summary.highConfidenceCount++;
          break;
        case DiffConfidence.MEDIUM:
          summary.mediumConfidenceCount++;
          break;
        case DiffConfidence.LOW:
          summary.lowConfidenceCount++;
          break;
      }
    }
  }

  /**
   * 获取字段对齐结果
   */
  getAlignments(): FieldAlignment[] {
    return [...this.alignments];
  }
}

/**
 * 创建差异检测引擎实例（快捷函数）
 */
export function createSchemaDiffEngine(options: SchemaDiffEngineOptions): SchemaDiffEngine {
  return new SchemaDiffEngine(options);
}
