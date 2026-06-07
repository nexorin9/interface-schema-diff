/**
 * 字段口径配置验证器
 * 验证配置完整性，检测重复字段、无效引用等问题
 */

import { FieldSchemaConfig, FieldSchema, SystemSchema } from './FieldSchemaConfig';

export interface ValidationError {
  /** 错误类型 */
  type:
    | 'duplicate_field'
    | 'invalid_field_ref'
    | 'duplicate_system'
    | 'invalid_coding_system'
    | 'invalid_data_type'
    | 'missing_required';
  /** 错误消息 */
  message: string;
  /** 相关字段或系统 */
  location?: string;
}

export interface ValidationResult {
  /** 是否通过验证 */
  valid: boolean;
  /** 错误列表 */
  errors: ValidationError[];
  /** 警告列表 */
  warnings: ValidationError[];
  /** 统计信息 */
  stats: {
    totalFields: number;
    totalSystems: number;
    duplicateCount: number;
    missingRefCount: number;
  };
}

export class SchemaConfigValidator {
  private config: FieldSchemaConfig;

  constructor(config: FieldSchemaConfig) {
    this.config = config;
  }

  /**
   * 执行完整验证
   */
  validate(): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationError[] = [];

    //1. 检查标准字段重复
    this.checkDuplicateFields(errors, warnings);

    // 2. 检查系统重复
    this.checkDuplicateSystems(errors, warnings);

    // 3. 检查编码体系有效性
    this.checkCodingSystems(errors, warnings);

    // 4. 检查数据类型有效性
    this.checkDataTypes(errors, warnings);

    // 5. 检查字段引用有效性
    this.checkFieldReferences(errors, warnings);

    // 6. 检查必填字段
    this.checkRequiredFields(errors, warnings);

    const stats = {
      totalFields: this.config.standardFields.length,
      totalSystems: this.config.systems.length,
      duplicateCount: errors.filter(
        e => e.type === 'duplicate_field' || e.type === 'duplicate_system'
      ).length,
      missingRefCount: errors.filter(e => e.type === 'invalid_field_ref').length,
    };

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      stats,
    };
  }

  /**
   * 检查重复字段
   */
  private checkDuplicateFields(errors: ValidationError[], warnings: ValidationError[]): void {
    const fieldCodeSet = new Set<string>();
    const fieldNameSet = new Set<string>();

    for (const field of this.config.standardFields) {
      if (fieldCodeSet.has(field.fieldCode)) {
        errors.push({
          type: 'duplicate_field',
          message: `标准字段代码重复: ${field.fieldCode}`,
          location: `standardFields.${field.fieldCode}`,
        });
      }
      fieldCodeSet.add(field.fieldCode);

      if (fieldNameSet.has(field.fieldName)) {
        warnings.push({
          type: 'duplicate_field',
          message: `标准字段名称重复: ${field.fieldName}`,
          location: `standardFields.${field.fieldCode}`,
        });
      }
      fieldNameSet.add(field.fieldName);
    }
  }

  /**
   * 检查重复系统
   */
  private checkDuplicateSystems(errors: ValidationError[], warnings: ValidationError[]): void {
    const systemIdSet = new Set<string>();

    for (const system of this.config.systems) {
      if (systemIdSet.has(system.systemId)) {
        errors.push({
          type: 'duplicate_system',
          message: `系统标识符重复: ${system.systemId}`,
          location: `systems.${system.systemId}`,
        });
      }
      systemIdSet.add(system.systemId);
    }
  }

  /**
   * 检查编码体系有效性
   */
  private checkCodingSystems(errors: ValidationError[], warnings: ValidationError[]): void {
    const validCodingSystems = ['intra', 'national', 'hl7', 'local'];

    for (const field of this.config.standardFields) {
      if (!validCodingSystems.includes(field.codingSystem)) {
        errors.push({
          type: 'invalid_coding_system',
          message: `无效的编码体系: ${field.codingSystem}`,
          location: `standardFields.${field.fieldCode}.codingSystem`,
        });
      }
    }
  }

  /**
   * 检查数据类型有效性
   */
  private checkDataTypes(errors: ValidationError[], warnings: ValidationError[]): void {
    const validDataTypes = ['string', 'number', 'boolean', 'date', 'code'];

    for (const field of this.config.standardFields) {
      if (!validDataTypes.includes(field.dataType)) {
        errors.push({
          type: 'invalid_data_type',
          message: `无效的数据类型: ${field.dataType}`,
          location: `standardFields.${field.fieldCode}.dataType`,
        });
      }
    }

    for (const system of this.config.systems) {
      for (const mapping of system.fields) {
        if (mapping.dataType && !validDataTypes.includes(mapping.dataType)) {
          warnings.push({
            type: 'invalid_data_type',
            message: `系统 ${system.systemId} 中字段 ${mapping.fieldName} 的数据类型无效: ${mapping.dataType}`,
            location: `systems.${system.systemId}.fields.${mapping.fieldName}`,
          });
        }
      }
    }
  }

  /**
   * 检查字段引用有效性
   */
  private checkFieldReferences(errors: ValidationError[], warnings: ValidationError[]): void {
    const validFieldCodes = new Set(this.config.standardFields.map(f => f.fieldCode));

    for (const system of this.config.systems) {
      for (const mapping of system.fields) {
        if (!validFieldCodes.has(mapping.standardFieldCode)) {
          errors.push({
            type: 'invalid_field_ref',
            message: `系统 ${system.systemId} 中字段 ${mapping.fieldName} 引用了不存在的标准字段: ${mapping.standardFieldCode}`,
            location: `systems.${system.systemId}.fields.${mapping.fieldName}`,
          });
        }
      }
    }
  }

  /**
   * 检查必填字段
   */
  private checkRequiredFields(errors: ValidationError[], warnings: ValidationError[]): void {
    for (const field of this.config.standardFields) {
      if (!field.fieldCode || field.fieldCode.trim() === '') {
        errors.push({
          type: 'missing_required',
          message: '字段代码不能为空',
          location: `standardFields`,
        });
      }
      if (!field.fieldName || field.fieldName.trim() === '') {
        errors.push({
          type: 'missing_required',
          message: '字段名称不能为空',
          location: `standardFields.${field.fieldCode}`,
        });
      }
    }
  }

  /**
   * 检测别名映射循环引用（扩展用）
   */
  detectCircularAlias(aliasMap: Map<string, string>): ValidationResult {
    const errors: ValidationError[] = [];
    const visited = new Set<string>();
    const recursionStack = new Set<string>();

    const detectCycle = (field: string, path: string[]): boolean => {
      if (recursionStack.has(field)) {
        errors.push({
          type: 'duplicate_field',
          message: `别名映射循环引用: ${path.join(' -> ')} -> ${field}`,
          location: field,
        });
        return true;
      }

      if (visited.has(field)) {
        return false;
      }

      visited.add(field);
      recursionStack.add(field);

      const nextField = aliasMap.get(field);
      if (nextField) {
        detectCycle(nextField, [...path, field]);
      }

      recursionStack.delete(field);
      return false;
    };

    for (const [field] of aliasMap) {
      if (!visited.has(field)) {
        detectCycle(field, []);
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings: [],
      stats: {
        totalFields: 0,
        totalSystems: 0,
        duplicateCount: 0,
        missingRefCount: 0,
      },
    };
  }
}

/**
 * 便捷函数：验证配置
 */
export function validateSchemaConfig(config: FieldSchemaConfig): ValidationResult {
  const validator = new SchemaConfigValidator(config);
  return validator.validate();
}
