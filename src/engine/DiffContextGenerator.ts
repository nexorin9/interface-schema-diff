/**
 * 差异上下文说明生成器
 * 为每条差异生成「可粘贴进工单的说明文本」
 */

import { DiffEntry, DiffType, DiffConfidence } from './IDiffResult';
import { CodingSystem, FieldSource } from './IUnifiedField';

/** 差异上下文说明 */
export interface DiffContext {
  /** 差异ID */
  diffId: string;
  /** 工单标题 */
  ticketTitle: string;
  /** 工单正文 */
  ticketBody: string;
  /** 字段路径 */
  fieldPath: string;
  /** 差异类型（中文） */
  diffTypeLabel: string;
  /** 置信度（中文） */
  confidenceLabel: string;
  /** 可能原因 */
  possibleReasons: string[];
  /** 建议排查步骤 */
  suggestedSteps: string[];
  /** 涉及系统 */
  involvedSystems: { systemA: string; systemB: string };
  /** 原始字段对照 */
  fieldComparison: {
    systemA: { fieldCode: string; originalField: string; coding: CodingSystem; value: string };
    systemB: { fieldCode: string; originalField: string; coding: CodingSystem; value: string };
  };
}

/** 生成器选项 */
export interface DiffContextGeneratorOptions {
  /** 是否启用详细模式 */
  verbose?: boolean;
  /** 是否在工单中包含原始报文片段 */
  includeRawSnippet?: boolean;
  /** 工单格式模板 */
  ticketTemplate?: 'standard' | 'detailed' | 'minimal';
}

/** 差异类型中文标签 */
const DIFF_TYPE_LABELS: Record<DiffType, string> = {
  [DiffType.CODE_MISMATCH]: '编码差异',
  [DiffType.MISSING_IN_SYSTEM]: '字段缺失',
  [DiffType.EXTRA_IN_SYSTEM]: '字段多余',
  [DiffType.AMBIGUOUS_MAPPING]: '映射歧义',
  [DiffType.VALUE_DOMAIN_MISMATCH]: '值域差异',
  [DiffType.TYPE_MISMATCH]: '类型差异',
};

/** 置信度中文标签 */
const CONFIDENCE_LABELS: Record<DiffConfidence, string> = {
  [DiffConfidence.HIGH]: '高置信度',
  [DiffConfidence.MEDIUM]: '中置信度',
  [DiffConfidence.LOW]: '低置信度',
};

/** 编码体系中文字典 */
const CODING_SYSTEM_LABELS: Record<CodingSystem, string> = {
  [CodingSystem.INTRA]: '院内编码',
  [CodingSystem.NATIONAL]: '国家标准编码',
  [CodingSystem.HL7]: 'HL7编码',
  [CodingSystem.LOCAL]: '本地/厂商编码',
  [CodingSystem.UNKNOWN]: '未知编码',
};

/**
 * 差异上下文说明生成器
 */
export class DiffContextGenerator {
  private options: Required<DiffContextGeneratorOptions>;

  constructor(options: DiffContextGeneratorOptions = {}) {
    this.options = {
      verbose: options.verbose ?? false,
      includeRawSnippet: options.includeRawSnippet ?? false,
      ticketTemplate: options.ticketTemplate ?? 'standard',
    };
  }

  /**
   * 为单条差异生成上下文说明
   */
  generateContext(diff: DiffEntry): DiffContext {
    const ticketTitle = this.generateTicketTitle(diff);
    const ticketBody = this.generateTicketBody(diff);
    const fieldPath = this.generateFieldPath(diff);
    const possibleReasons = this.generatePossibleReasons(diff);
    const suggestedSteps = this.generateSuggestedSteps(diff);

    return {
      diffId: diff.id,
      ticketTitle,
      ticketBody,
      fieldPath,
      diffTypeLabel: DIFF_TYPE_LABELS[diff.diffType],
      confidenceLabel: CONFIDENCE_LABELS[diff.confidence],
      possibleReasons,
      suggestedSteps,
      involvedSystems: {
        systemA: diff.systemAId,
        systemB: diff.systemBId,
      },
      fieldComparison: {
        systemA: {
          fieldCode: diff.systemAFieldCode,
          originalField: diff.systemAOriginalField,
          coding: diff.systemACoding,
          value: diff.systemAValue,
        },
        systemB: {
          fieldCode: diff.systemBFieldCode,
          originalField: diff.systemBOriginalField,
          coding: diff.systemBCoding,
          value: diff.systemBValue,
        },
      },
    };
  }

  /**
   * 批量生成差异上下文
   */
  generateContexts(diffs: DiffEntry[]): DiffContext[] {
    return diffs.map(diff => this.generateContext(diff));
  }

  /**
   * 生成工单标题
   */
  private generateTicketTitle(diff: DiffEntry): string {
    const typeLabel = DIFF_TYPE_LABELS[diff.diffType];
    const fieldCode = diff.systemAFieldCode || diff.systemBFieldCode || 'unknown';
    return `[${typeLabel}] ${fieldCode} 口径差异 (${diff.systemAId} vs ${diff.systemBId})`;
  }

  /**
   * 生成工单正文
   */
  private generateTicketBody(diff: DiffEntry): string {
    const template = this.options.ticketTemplate;

    if (template === 'minimal') {
      return this.generateMinimalBody(diff);
    } else if (template === 'detailed') {
      return this.generateDetailedBody(diff);
    } else {
      return this.generateStandardBody(diff);
    }
  }

  /**
   * 标准工单格式
   */
  private generateStandardBody(diff: DiffEntry): string {
    const lines: string[] = [];

    lines.push('## 差异描述');
    lines.push(diff.description);
    lines.push('');

    lines.push('## 字段对照');
    lines.push(
      `- 系统A（${diff.systemAId}）：${diff.systemAFieldCode} / ${diff.systemAOriginalField} / ${CODING_SYSTEM_LABELS[diff.systemACoding]}`
    );
    if (diff.systemAValue) {
      lines.push(`  原始值：${diff.systemAValue}`);
    }
    lines.push(
      `- 系统B（${diff.systemBId}）：${diff.systemBFieldCode} / ${diff.systemBOriginalField} / ${CODING_SYSTEM_LABELS[diff.systemBCoding]}`
    );
    if (diff.systemBValue) {
      lines.push(`  原始值：${diff.systemBValue}`);
    }
    lines.push('');

    lines.push('## 可能原因');
    diff.reason
      .split('；')
      .filter(Boolean)
      .forEach(r => {
        lines.push(`- ${r.trim()}`);
      });
    lines.push('');

    lines.push('## 建议排查步骤');
    const steps = diff.suggestedAction.split(/[；;]/).filter(Boolean);
    steps.forEach((step, idx) => {
      lines.push(`${idx + 1}. ${step.trim()}`);
    });

    return lines.join('\n');
  }

  /**
   * 详细工单格式
   */
  private generateDetailedBody(diff: DiffEntry): string {
    const lines: string[] = [];

    lines.push('## 差异基本信息');
    lines.push(`- 差异ID：${diff.id}`);
    lines.push(
      `- 差异类型：${DIFF_TYPE_LABELS[diff.diffType]}（${CONFIDENCE_LABELS[diff.confidence]}）`
    );
    lines.push(`- 比对系统：${diff.systemAId} vs ${diff.systemBId}`);
    lines.push(`- 检测时间：${new Date().toLocaleString('zh-CN')}`);
    lines.push('');

    lines.push('## 差异描述');
    lines.push(diff.description);
    lines.push('');

    lines.push('## 字段对照详情');
    lines.push('### 系统A字段信息');
    lines.push(`- 标准字段代码：${diff.systemAFieldCode}`);
    lines.push(`- 原始字段名：${diff.systemAOriginalField}`);
    lines.push(`- 编码体系：${CODING_SYSTEM_LABELS[diff.systemACoding]}`);
    if (diff.systemAValue) {
      lines.push(`- 原始值：${diff.systemAValue}`);
    }
    lines.push('');
    lines.push('### 系统B字段信息');
    lines.push(`- 标准字段代码：${diff.systemBFieldCode}`);
    lines.push(`- 原始字段名：${diff.systemBOriginalField}`);
    lines.push(`- 编码体系：${CODING_SYSTEM_LABELS[diff.systemBCoding]}`);
    if (diff.systemBValue) {
      lines.push(`- 原始值：${diff.systemBValue}`);
    }
    lines.push('');

    lines.push('## 差异原因分析');
    lines.push(diff.reason);
    lines.push('');

    lines.push('## 排查建议');
    const steps = diff.suggestedAction.split(/[；;]/).filter(Boolean);
    steps.forEach((step, idx) => {
      lines.push(`${idx + 1}. ${step.trim()}`);
    });
    lines.push('');

    if (diff.metadata) {
      lines.push('## 附加信息');
      lines.push(`- 对齐方式：${diff.metadata.alignmentType || 'N/A'}`);
      lines.push(`- 对齐置信度：${diff.metadata.alignmentConfidence || 'N/A'}`);
    }

    return lines.join('\n');
  }

  /**
   * 简洁工单格式
   */
  private generateMinimalBody(diff: DiffEntry): string {
    const lines: string[] = [];

    lines.push(
      `[${diff.systemAId}] ${diff.systemAFieldCode || diff.systemAOriginalField} vs [${diff.systemBId}] ${diff.systemBFieldCode || diff.systemBOriginalField}`
    );
    lines.push(`类型：${DIFF_TYPE_LABELS[diff.diffType]}（${CONFIDENCE_LABELS[diff.confidence]}）`);
    lines.push(`说明：${diff.description}`);

    return lines.join('\n');
  }

  /**
   * 生成字段路径
   */
  private generateFieldPath(diff: DiffEntry): string {
    const parts: string[] = [];

    if (diff.systemAId) {
      parts.push(`系统A.${diff.systemAId}`);
    }
    if (diff.systemAFieldCode) {
      parts.push(`字段.${diff.systemAFieldCode}`);
    }
    if (diff.systemAOriginalField && diff.systemAOriginalField !== diff.systemAFieldCode) {
      parts.push(`原始名.${diff.systemAOriginalField}`);
    }

    parts.push('>>>');

    if (diff.systemBId) {
      parts.push(`系统B.${diff.systemBId}`);
    }
    if (diff.systemBFieldCode) {
      parts.push(`字段.${diff.systemBFieldCode}`);
    }
    if (diff.systemBOriginalField && diff.systemBOriginalField !== diff.systemBFieldCode) {
      parts.push(`原始名.${diff.systemBOriginalField}`);
    }

    return parts.join('');
  }

  /**
   * 生成可能原因列表
   */
  private generatePossibleReasons(diff: DiffEntry): string[] {
    const reasons: string[] = [];

    // 从 diff.reason 中提取
    const reasonText = diff.reason.replace(/[.。]+$/, '');
    const extractedReasons = reasonText.split(/[；;]/).filter(Boolean);
    reasons.push(...extractedReasons.map(r => r.trim()));

    // 根据差异类型添加默认原因
    switch (diff.diffType) {
      case DiffType.CODE_MISMATCH:
        if (!reasons.some(r => r.includes('编码体系'))) {
          reasons.push('两个系统可能使用了不同的编码体系（院内码、国家码、HL7码等）');
        }
        if (!reasons.some(r => r.includes('映射'))) {
          reasons.push('字段映射配置可能存在不一致');
        }
        break;
      case DiffType.MISSING_IN_SYSTEM:
        reasons.push('目标系统可能尚未支持该字段');
        reasons.push('字段映射配置可能缺失');
        break;
      case DiffType.EXTRA_IN_SYSTEM:
        reasons.push('源系统可能包含目标系统不支持的扩展字段');
        reasons.push('可能是历史遗留字段');
        break;
      case DiffType.VALUE_DOMAIN_MISMATCH:
        reasons.push('数据同步可能存在时间差');
        reasons.push('计算口径或取值逻辑可能不同');
        break;
      case DiffType.AMBIGUOUS_MAPPING:
        reasons.push('字段语义可能存在多种解释');
        reasons.push('建议咨询业务部门确认正确的映射关系');
        break;
    }

    return [...new Set(reasons)]; // 去重
  }

  /**
   * 生成建议排查步骤
   */
  private generateSuggestedSteps(diff: DiffEntry): string[] {
    const steps: string[] = [];

    // 从 diff.suggestedAction 中提取
    const actionText = diff.suggestedAction.replace(/[.。]+$/, '');
    const extractedSteps = actionText.split(/[；;]/).filter(Boolean);
    steps.push(...extractedSteps.map(s => s.trim()));

    // 根据差异类型添加默认步骤
    switch (diff.diffType) {
      case DiffType.CODE_MISMATCH:
        if (!steps.some(s => s.includes('编码体系'))) {
          steps.push('确认两个系统使用的编码体系是否一致');
        }
        if (!steps.some(s => s.includes('映射'))) {
          steps.push('检查字段映射配置文件');
        }
        steps.push('如需统一编码，协调信息科与厂商确认标准');
        break;
      case DiffType.MISSING_IN_SYSTEM:
        steps.push('确认目标系统是否计划支持该字段');
        steps.push('检查字段映射配置是否正确');
        break;
      case DiffType.EXTRA_IN_SYSTEM:
        steps.push('确认该字段是否为必要字段');
        steps.push('如非必要，可考虑在源系统中标记为废弃');
        break;
      case DiffType.VALUE_DOMAIN_MISMATCH:
        steps.push('核对数据采集时间点');
        steps.push('对比两个系统的计算口径');
        steps.push('确认数据来源是否一致');
        break;
      case DiffType.AMBIGUOUS_MAPPING:
        steps.push('明确字段的真实业务含义');
        steps.push('咨询业务部门确认正确映射');
        steps.push('更新字段映射配置');
        break;
    }

    return [...new Set(steps)]; // 去重
  }

  /**
   * 导出为工单文本格式
   */
  exportAsTicketText(contexts: DiffContext[]): string {
    const lines: string[] = [];

    lines.push('='.repeat(60));
    lines.push('接口字段口径差异工单');
    lines.push(`生成时间：${new Date().toLocaleString('zh-CN')}`);
    lines.push(`差异数量：${contexts.length}`);
    lines.push('='.repeat(60));
    lines.push('');

    contexts.forEach((ctx, idx) => {
      lines.push(`【差异 ${idx + 1}】`);
      lines.push(ctx.ticketTitle);
      lines.push('');
      lines.push(ctx.ticketBody);
      lines.push('');
      lines.push('-'.repeat(40));
      lines.push('');
    });

    lines.push('='.repeat(60));
    lines.push('工单生成完毕');
    lines.push('='.repeat(60));

    return lines.join('\n');
  }

  /**
   * 导出为批量工单格式（按接口分组）
   */
  exportAsGroupedTicketText(contexts: DiffContext[], groupBySystem: boolean = true): string {
    const lines: string[] = [];

    lines.push('='.repeat(60));
    lines.push('接口字段口径差异工单（分组版）');
    lines.push(`生成时间：${new Date().toLocaleString('zh-CN')}`);
    lines.push(`差异数量：${contexts.length}`);
    lines.push('='.repeat(60));
    lines.push('');

    // 按涉及系统分组
    const grouped = new Map<string, DiffContext[]>();
    for (const ctx of contexts) {
      const key = `${ctx.involvedSystems.systemA} >>> ${ctx.involvedSystems.systemB}`;
      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      grouped.get(key)!.push(ctx);
    }

    let groupIndex = 0;
    for (const [groupKey, groupContexts] of grouped) {
      groupIndex++;
      lines.push(`${'='.repeat(40)}`);
      lines.push(`【分组 ${groupIndex}】${groupKey}`);
      lines.push(`差异数量：${groupContexts.length}`);
      lines.push(`${'='.repeat(40)}`);
      lines.push('');

      groupContexts.forEach((ctx, idx) => {
        lines.push(`  【差异 ${idx + 1}】${ctx.ticketTitle}`);
        lines.push(`  字段路径：${ctx.fieldPath}`);
        lines.push(`  ${ctx.diffTypeLabel}（${ctx.confidenceLabel}）`);
        lines.push('');
      });

      lines.push('');
    }

    lines.push('='.repeat(60));
    lines.push('工单生成完毕');
    lines.push('='.repeat(60));

    return lines.join('\n');
  }
}

/**
 * 创建差异上下文生成器实例（快捷函数）
 */
export function createDiffContextGenerator(
  options?: DiffContextGeneratorOptions
): DiffContextGenerator {
  return new DiffContextGenerator(options);
}
