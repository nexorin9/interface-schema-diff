/**
 * 字段别名映射配置结构定义
 * 用于定义系统间字段别名对应关系，支持精确匹配和模糊匹配
 */

export interface FieldAliasMapping {
  /** 别名标识符 */
  id: string;
  /** 源系统字段代码 */
  sourceFieldCode: string;
  /** 目标系统字段代码 */
  targetFieldCode: string;
  /** 标准字段代码（两个系统共同对应的标准字段） */
  standardFieldCode: string;
  /** 映射方向 */
  direction: 'unidirectional' | 'bidirectional';
  /** 置信度（0-1），默认0.95 */
  confidence?: number;
  /** 是否启用 */
  enabled?: boolean;
  /** 备注说明 */
  remark?: string;
}

export interface SystemAliasGroup {
  /** 系统标识符 */
  systemId: string;
  /** 系统名称 */
  systemName: string;
  /** 该系统的所有字段别名 */
  aliases: string[];
}

export interface FieldAliasMapConfig {
  /** 配置版本 */
  version: string;
  /** 配置描述 */
  description?: string;
  /** 别名映射列表 */
  mappings: FieldAliasMapping[];
  /** 系统别名分组（方便查看哪些字段属于同一系统） */
  systemGroups: SystemAliasGroup[];
  /** 元数据 */
  metadata?: Record<string, unknown>;
}

/**
 * 别名映射加载结果
 */
export interface AliasMapLoadResult {
  /** 是否加载成功 */
  success: boolean;
  /** 别名映射配置 */
  config: FieldAliasMapConfig | null;
  /** 错误信息 */
  errors: string[];
  /** 警告信息 */
  warnings: string[];
  /** 循环引用检测结果 */
  circularRefs: CircularRefInfo[];
}

/**
 * 循环引用信息
 */
export interface CircularRefInfo {
  /** 循环引用路径 */
  path: string[];
  /** 涉及的字段代码 */
  fieldCodes: string[];
  /** 描述 */
  description: string;
}

/**
 * 别名验证结果
 */
export interface AliasValidationResult {
  /** 是否有效 */
  valid: boolean;
  /** 错误列表 */
  errors: string[];
  /** 警告列表 */
  warnings: string[];
}

/**
 * 创建空别名映射配置
 */
export function createEmptyAliasMapConfig(): FieldAliasMapConfig {
  return {
    version: '1.0.0',
    description: '字段别名映射配置',
    mappings: [],
    systemGroups: [],
  };
}

/**
 * 创建别名映射条目
 */
export function createFieldAliasMapping(
  sourceFieldCode: string,
  targetFieldCode: string,
  standardFieldCode: string,
  direction: 'unidirectional' | 'bidirectional' = 'unidirectional'
): FieldAliasMapping {
  return {
    id: `alias-${sourceFieldCode}-${targetFieldCode}-${Date.now().toString(36)}`,
    sourceFieldCode,
    targetFieldCode,
    standardFieldCode,
    direction,
    confidence: direction === 'bidirectional' ? 0.95 : 0.9,
    enabled: true,
  };
}

/**
 * 别名映射验证器
 * 检测别名配置中的错误、冲突和循环引用
 */
export class FieldAliasMapValidator {
  /**
   * 验证别名映射配置
   */
  validate(config: FieldAliasMapConfig): AliasValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    // 检查版本
    if (!config.version) {
      errors.push('缺少配置版本号');
    }

    // 检查映射列表
    if (!config.mappings || !Array.isArray(config.mappings)) {
      errors.push('缺少 mappings 字段或格式错误');
      return { valid: false, errors, warnings };
    }

    if (config.mappings.length === 0) {
      warnings.push('映射列表为空');
    }

    // 检查重复映射
    const mappingKeys = new Set<string>();
    for (const mapping of config.mappings) {
      const key = `${mapping.sourceFieldCode}:${mapping.targetFieldCode}`;
      if (mappingKeys.has(key)) {
        errors.push(`重复的映射: ${mapping.sourceFieldCode} -> ${mapping.targetFieldCode}`);
      }
      mappingKeys.add(key);

      // 检查必需字段
      if (!mapping.sourceFieldCode) {
        errors.push(`映射缺少 sourceFieldCode: ${JSON.stringify(mapping)}`);
      }
      if (!mapping.targetFieldCode) {
        errors.push(`映射缺少 targetFieldCode: ${JSON.stringify(mapping)}`);
      }
      if (!mapping.standardFieldCode) {
        errors.push(`映射缺少 standardFieldCode: ${JSON.stringify(mapping)}`);
      }

      // 检查置信度范围
      if (mapping.confidence !== undefined && (mapping.confidence < 0 || mapping.confidence > 1)) {
        errors.push(`置信度超出范围 [0,1]: ${mapping.confidence}`);
      }
    }

    // 检查循环引用
    const circularRefs = this.detectCircularRefs(config.mappings);
    if (circularRefs.length > 0) {
      for (const ref of circularRefs) {
        errors.push(`循环引用: ${ref.description}`);
      }
    }

    // 检查系统分组
    if (!config.systemGroups || !Array.isArray(config.systemGroups)) {
      warnings.push('缺少 systemGroups 字段');
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * 检测循环引用
   */
  private detectCircularRefs(mappings: FieldAliasMapping[]): CircularRefInfo[] {
    const refs: CircularRefInfo[] = [];
    const graph = new Map<string, string[]>();

    // 构建图
    for (const mapping of mappings) {
      if (!graph.has(mapping.sourceFieldCode)) {
        graph.set(mapping.sourceFieldCode, []);
      }
      if (mapping.direction === 'bidirectional') {
        if (!graph.has(mapping.targetFieldCode)) {
          graph.set(mapping.targetFieldCode, []);
        }
        graph.get(mapping.sourceFieldCode)!.push(mapping.targetFieldCode);
        graph.get(mapping.targetFieldCode)!.push(mapping.sourceFieldCode);
      } else {
        graph.get(mapping.sourceFieldCode)!.push(mapping.targetFieldCode);
      }
    }

    // DFS 检测环
    const visited = new Set<string>();
    const recursionStack = new Set<string>();

    const dfs = (node: string, path: string[]): void => {
      visited.add(node);
      recursionStack.add(node);

      const neighbors = graph.get(node) || [];
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          dfs(neighbor, [...path, neighbor]);
        } else if (recursionStack.has(neighbor)) {
          const cycleStart = path.indexOf(neighbor);
          const cyclePath = cycleStart >= 0 ? path.slice(cycleStart) : path;
          refs.push({
            path: [...path, neighbor],
            fieldCodes: cyclePath,
            description: `字段 ${neighbor} 在路径 ${cyclePath.join(' -> ')} 中形成循环`,
          });
        }
      }

      recursionStack.delete(node);
    };

    for (const node of graph.keys()) {
      if (!visited.has(node)) {
        dfs(node, [node]);
      }
    }

    return refs;
  }
}
