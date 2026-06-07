/**
 * 字段标准化提取模块
 * 将不同格式解析后的报文字段标准化为统一字段列表
 */

import { ParsedMessage, MessageFormatType } from '../parsers/IParser';
import {
  UnifiedField,
  CodingSystem,
  FieldSource,
  FieldMappingRule,
  NormalizerOptions,
  NormalizationResult,
} from './IUnifiedField';

/** 默认字段映射规则（按格式类型） */
const DEFAULT_MAPPING_RULES: Record<MessageFormatType, FieldMappingRule[]> = {
  [MessageFormatType.HL7]: [
    // 患者信息
    {
      originalFieldName: 'PID-3',
      targetFieldCode: 'PATIENT_ID',
      codingSystem: CodingSystem.HL7,
      descriptionTemplate: '患者ID（HL7 PID-3）',
    },
    {
      originalFieldName: 'PID-5',
      targetFieldCode: 'PATIENT_NAME',
      codingSystem: CodingSystem.HL7,
      descriptionTemplate: '患者姓名（HL7 PID-5）',
    },
    {
      originalFieldName: 'PID-7',
      targetFieldCode: 'BIRTH_DATE',
      codingSystem: CodingSystem.HL7,
      descriptionTemplate: '出生日期（HL7 PID-7）',
    },
    {
      originalFieldName: 'PID-8',
      targetFieldCode: 'GENDER',
      codingSystem: CodingSystem.HL7,
      descriptionTemplate: '性别（HL7 PID-8）',
    },
    // 医嘱信息
    {
      originalFieldName: 'ORC-2',
      targetFieldCode: 'PLACER_ORDER_NUM',
      codingSystem: CodingSystem.HL7,
      descriptionTemplate: ' placer 订单号（HL7 ORC-2）',
    },
    {
      originalFieldName: 'ORC-3',
      targetFieldCode: 'FILLER_ORDER_NUM',
      codingSystem: CodingSystem.HL7,
      descriptionTemplate: 'Filler 订单号（HL7 ORC-3）',
    },
    // 检验申请信息
    {
      originalFieldName: 'OBR-3',
      targetFieldCode: 'PLACER_ORDER_NUM',
      codingSystem: CodingSystem.HL7,
      descriptionTemplate: '检验订单号（HL7 OBR-3）',
    },
    {
      originalFieldName: 'OBR-4',
      targetFieldCode: 'TEST_CODE',
      codingSystem: CodingSystem.HL7,
      descriptionTemplate: '检验项目代码（HL7 OBR-4）',
    },
    {
      originalFieldName: 'OBR-7',
      targetFieldCode: 'OBSERVATION_TIME',
      codingSystem: CodingSystem.HL7,
      descriptionTemplate: '观察/采样时间（HL7 OBR-7）',
    },
    // 检验结果信息
    {
      originalFieldName: 'OBX-3',
      targetFieldCode: 'TEST_CODE',
      codingSystem: CodingSystem.HL7,
      descriptionTemplate: '检验项目代码（HL7 OBX-3）',
    },
    {
      originalFieldName: 'OBX-5',
      targetFieldCode: 'RESULT_VALUE',
      codingSystem: CodingSystem.HL7,
      descriptionTemplate: '检验结果值（HL7 OBX-5）',
    },
    {
      originalFieldName: 'OBX-6',
      targetFieldCode: 'RESULT_UNIT',
      codingSystem: CodingSystem.HL7,
      descriptionTemplate: '结果单位（HL7 OBX-6）',
    },
    {
      originalFieldName: 'OBX-7',
      targetFieldCode: 'REFERENCE_RANGE',
      codingSystem: CodingSystem.HL7,
      descriptionTemplate: '参考范围（HL7 OBX-7）',
    },
    {
      originalFieldName: 'OBX-8',
      targetFieldCode: 'ABNORMAL_FLAG',
      codingSystem: CodingSystem.HL7,
      descriptionTemplate: '异常标志（HL7 OBX-8）',
    },
  ],
  [MessageFormatType.XML]: [
    // 患者信息
    {
      originalFieldName: 'patientId',
      targetFieldCode: 'PATIENT_ID',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '患者ID（XML）',
    },
    {
      originalFieldName: 'patientName',
      targetFieldCode: 'PATIENT_NAME',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '患者姓名（XML）',
    },
    {
      originalFieldName: 'birthDate',
      targetFieldCode: 'BIRTH_DATE',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '出生日期（XML）',
    },
    {
      originalFieldName: 'gender',
      targetFieldCode: 'GENDER',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '性别（XML）',
    },
    // 医嘱信息
    {
      originalFieldName: 'orderId',
      targetFieldCode: 'ORDER_ID',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '订单号（XML）',
    },
    {
      originalFieldName: 'OrderID',
      targetFieldCode: 'ORDER_ID',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '订单号（XML）',
    },
    // 检验信息
    {
      originalFieldName: 'testCode',
      targetFieldCode: 'TEST_CODE',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '检验项目代码（XML）',
    },
    {
      originalFieldName: 'TestCode',
      targetFieldCode: 'TEST_CODE',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '检验项目代码（XML）',
    },
    {
      originalFieldName: 'resultValue',
      targetFieldCode: 'RESULT_VALUE',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '检验结果值（XML）',
    },
    {
      originalFieldName: 'ResultValue',
      targetFieldCode: 'RESULT_VALUE',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '检验结果值（XML）',
    },
    {
      originalFieldName: 'resultUnit',
      targetFieldCode: 'RESULT_UNIT',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '结果单位（XML）',
    },
    {
      originalFieldName: 'referenceRange',
      targetFieldCode: 'REFERENCE_RANGE',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '参考范围（XML）',
    },
    {
      originalFieldName: 'abnormalFlag',
      targetFieldCode: 'ABNORMAL_FLAG',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '异常标志（XML）',
    },
  ],
  [MessageFormatType.JSON]: [
    // 患者信息
    {
      originalFieldName: 'patientId',
      targetFieldCode: 'PATIENT_ID',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '患者ID（JSON）',
    },
    {
      originalFieldName: 'patient_name',
      targetFieldCode: 'PATIENT_NAME',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '患者姓名（JSON）',
    },
    {
      originalFieldName: 'birthDate',
      targetFieldCode: 'BIRTH_DATE',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '出生日期（JSON）',
    },
    {
      originalFieldName: 'gender',
      targetFieldCode: 'GENDER',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '性别（JSON）',
    },
    // 医嘱信息
    {
      originalFieldName: 'orderId',
      targetFieldCode: 'ORDER_ID',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '订单号（JSON）',
    },
    {
      originalFieldName: 'order_id',
      targetFieldCode: 'ORDER_ID',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '订单号（JSON）',
    },
    // 检验信息
    {
      originalFieldName: 'testCode',
      targetFieldCode: 'TEST_CODE',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '检验项目代码（JSON）',
    },
    {
      originalFieldName: 'code',
      targetFieldCode: 'TEST_CODE',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '项目代码（JSON）',
    },
    {
      originalFieldName: 'resultValue',
      targetFieldCode: 'RESULT_VALUE',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '检验结果值（JSON）',
    },
    {
      originalFieldName: 'value',
      targetFieldCode: 'RESULT_VALUE',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '结果值（JSON）',
    },
    {
      originalFieldName: 'resultUnit',
      targetFieldCode: 'RESULT_UNIT',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '结果单位（JSON）',
    },
    {
      originalFieldName: 'unit',
      targetFieldCode: 'RESULT_UNIT',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '单位（JSON）',
    },
    {
      originalFieldName: 'referenceRange',
      targetFieldCode: 'REFERENCE_RANGE',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '参考范围（JSON）',
    },
    {
      originalFieldName: 'range',
      targetFieldCode: 'REFERENCE_RANGE',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '参考范围（JSON）',
    },
    {
      originalFieldName: 'abnormalFlag',
      targetFieldCode: 'ABNORMAL_FLAG',
      codingSystem: CodingSystem.LOCAL,
      descriptionTemplate: '异常标志（JSON）',
    },
  ],
  [MessageFormatType.UNKNOWN]: [],
};

/** 从系统标识推断来源系统 */
function inferSourceSystem(systemId: string): FieldSource {
  const upperId = systemId.toUpperCase();
  if (upperId.includes('HIS')) {
    return FieldSource.HIS;
  }
  if (upperId.includes('LIS')) {
    return FieldSource.LIS;
  }
  if (upperId.includes('RIS')) {
    return FieldSource.RIS;
  }
  if (upperId.includes('PACS')) {
    return FieldSource.PACS;
  }
  if (upperId.includes('EMR')) {
    return FieldSource.EMR;
  }
  return FieldSource.CUSTOM;
}

/** 从报文格式推断编码体系 */
function inferCodingSystem(formatType: MessageFormatType): CodingSystem {
  switch (formatType) {
    case MessageFormatType.HL7:
      return CodingSystem.HL7;
    case MessageFormatType.XML:
    case MessageFormatType.JSON:
      return CodingSystem.LOCAL;
    default:
      return CodingSystem.UNKNOWN;
  }
}

/** 推断数据类型 */
function inferDataType(value: string): 'string' | 'number' | 'boolean' | 'date' | 'code' {
  if (!value) {
    return 'string';
  }

  // 检查是否是数字
  if (!isNaN(Number(value)) && value.trim() !== '') {
    return 'number';
  }

  // 检查是否是布尔值
  if (['true', 'false', 'yes', 'no', '1', '0'].includes(value.toLowerCase())) {
    return 'boolean';
  }

  // 检查是否是日期（简单的 YYYY-MM-DD 或类似格式）
  if (/^\d{4}[-/]\d{2}[-/]\d{2}/.test(value) || /^\d{8}/.test(value)) {
    return 'date';
  }

  // 检查是否是代码（如 ICD、检验码等）
  if (/^[A-Z]{1,2}\d{2,6}$/.test(value.toUpperCase())) {
    return 'code';
  }

  return 'string';
}

/** 根据字段名查找映射规则 */
function findMappingRule(
  fieldName: string,
  rules: FieldMappingRule[]
): FieldMappingRule | undefined {
  for (const rule of rules) {
    if (rule.originalFieldName instanceof RegExp) {
      if (rule.originalFieldName.test(fieldName)) {
        return rule;
      }
    } else {
      if (rule.originalFieldName.toLowerCase() === fieldName.toLowerCase()) {
        return rule;
      }
    }
  }
  return undefined;
}

/**
 * 字段标准化器
 * 将 ParsedMessage 标准化为 UnifiedField[]
 */
export class FieldNormalizer {
  private options: NormalizerOptions;
  private mappingRules: FieldMappingRule[];

  constructor(options: NormalizerOptions) {
    this.options = options;
    // 合并默认规则和自定义规则
    this.mappingRules = [...DEFAULT_MAPPING_RULES[MessageFormatType.UNKNOWN]];
  }

  /**
   * 设置报文格式类型，加载对应格式的默认映射规则
   */
  setFormatType(formatType: MessageFormatType): void {
    const formatRules = DEFAULT_MAPPING_RULES[formatType] || [];
    // 保留自定义规则，添加格式默认规则
    const customRules = this.mappingRules.filter(
      rule =>
        !Object.values(DEFAULT_MAPPING_RULES)
          .flat()
          .some(defaultRule => defaultRule.originalFieldName === rule.originalFieldName)
    );
    this.mappingRules = [...customRules, ...formatRules];

    // 添加自定义规则
    if (this.options.customMappingRules) {
      this.mappingRules = [...this.mappingRules, ...this.options.customMappingRules];
    }
  }

  /**
   * 添加映射规则
   */
  addMappingRule(rule: FieldMappingRule): void {
    this.mappingRules.push(rule);
  }

  /**
   * 批量添加映射规则
   */
  addMappingRules(rules: FieldMappingRule[]): void {
    this.mappingRules.push(...rules);
  }

  /**
   * 标准化 ParsedMessage
   */
  normalize(parsedMessage: ParsedMessage): NormalizationResult {
    const fields: UnifiedField[] = [];
    const unmatchedFields: string[] = [];
    const errors: string[] = [];

    // 设置格式类型以加载对应映射规则
    this.setFormatType(parsedMessage.formatType);

    // 推断来源系统
    const sourceSystem = inferSourceSystem(this.options.systemId);
    const defaultCodingSystem =
      this.options.defaultCodingSystem || inferCodingSystem(parsedMessage.formatType);

    // 处理 rawFields
    const rawFieldEntries = Array.from(parsedMessage.rawFields.entries());

    for (const [fieldName, fieldValue] of rawFieldEntries) {
      if (!fieldName || fieldName.trim() === '') {
        continue;
      }

      const rule = findMappingRule(fieldName, this.mappingRules);

      if (rule) {
        fields.push(this.createUnifiedField(fieldName, fieldValue, rule, sourceSystem));
      } else {
        // 未匹配的字段使用默认编码
        unmatchedFields.push(fieldName);
        fields.push({
          fieldCode: `UNMAPPED_${fieldName.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`,
          originalFieldName: fieldName,
          originalValue: fieldValue,
          codingSystem: defaultCodingSystem,
          sourceSystem,
          description: `未映射字段：${fieldName}`,
          dataType: inferDataType(fieldValue),
          isValid: true,
        });
      }
    }

    // 处理 ParsedMessage 的结构化字段（orderIds, testCodes 等）
    this.normalizeStructuredFields(parsedMessage, sourceSystem, fields);

    return {
      success: errors.length === 0,
      fields,
      unmatchedFields,
      errors,
    };
  }

  /**
   * 标准化结构化字段
   */
  private normalizeStructuredFields(
    parsedMessage: ParsedMessage,
    sourceSystem: FieldSource,
    fields: UnifiedField[]
  ): void {
    // 处理 orderIds
    for (const orderId of parsedMessage.orderIds) {
      if (orderId) {
        fields.push(
          this.createUnifiedFieldFromStructured(
            'ORDER_ID',
            orderId,
            'intra',
            sourceSystem,
            `订单号：${orderId}`
          )
        );
      }
    }

    // 处理 testCodes
    for (const testCode of parsedMessage.testCodes) {
      if (testCode) {
        fields.push(
          this.createUnifiedFieldFromStructured(
            'TEST_CODE',
            testCode,
            'intra',
            sourceSystem,
            `检验项目代码：${testCode}`
          )
        );
      }
    }

    // 处理 resultValues
    for (const resultValue of parsedMessage.resultValues) {
      if (resultValue) {
        fields.push(
          this.createUnifiedFieldFromStructured(
            'RESULT_VALUE',
            resultValue,
            'intra',
            sourceSystem,
            `检验结果值：${resultValue}`
          )
        );
      }
    }

    // 处理 resultUnits
    for (const resultUnit of parsedMessage.resultUnits) {
      if (resultUnit) {
        fields.push(
          this.createUnifiedFieldFromStructured(
            'RESULT_UNIT',
            resultUnit,
            'intra',
            sourceSystem,
            `结果单位：${resultUnit}`
          )
        );
      }
    }

    // 处理 referenceRanges
    for (const referenceRange of parsedMessage.referenceRanges) {
      if (referenceRange) {
        fields.push(
          this.createUnifiedFieldFromStructured(
            'REFERENCE_RANGE',
            referenceRange,
            'intra',
            sourceSystem,
            `参考范围：${referenceRange}`
          )
        );
      }
    }

    // 处理 abnormalFlags
    for (const abnormalFlag of parsedMessage.abnormalFlags) {
      if (abnormalFlag) {
        fields.push(
          this.createUnifiedFieldFromStructured(
            'ABNORMAL_FLAG',
            abnormalFlag,
            'intra',
            sourceSystem,
            `异常标志：${abnormalFlag}`
          )
        );
      }
    }
  }

  /**
   * 从映射规则创建标准化字段
   */
  private createUnifiedField(
    originalFieldName: string,
    originalValue: string,
    rule: FieldMappingRule,
    sourceSystem: FieldSource
  ): UnifiedField {
    return {
      fieldCode: rule.targetFieldCode,
      originalFieldName,
      originalValue,
      codingSystem: rule.codingSystem,
      sourceSystem,
      description: rule.descriptionTemplate
        ? rule.descriptionTemplate.replace('{value}', originalValue)
        : `${rule.targetFieldCode}: ${originalValue}`,
      dataType: inferDataType(originalValue),
      isValid: true,
    };
  }

  /**
   * 从结构化字段创建标准化字段
   */
  private createUnifiedFieldFromStructured(
    fieldCode: string,
    value: string,
    codingSystemStr: string,
    sourceSystem: FieldSource,
    description: string
  ): UnifiedField {
    return {
      fieldCode,
      originalFieldName: fieldCode,
      originalValue: value,
      codingSystem: codingSystemStr as CodingSystem,
      sourceSystem,
      description,
      dataType: inferDataType(value),
      isValid: true,
    };
  }

  /**
   * 获取当前映射规则数量
   */
  getRuleCount(): number {
    return this.mappingRules.length;
  }
}

/**
 * 创建字段标准化器（快捷函数）
 */
export function createFieldNormalizer(options: NormalizerOptions): FieldNormalizer {
  return new FieldNormalizer(options);
}

/**
 * 快速标准化（单次使用）
 */
export function normalizeMessage(
  parsedMessage: ParsedMessage,
  systemId: string
): NormalizationResult {
  const normalizer = new FieldNormalizer({ systemId });
  return normalizer.normalize(parsedMessage);
}
