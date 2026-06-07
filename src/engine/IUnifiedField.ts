/**
 * 标准化字段接口
 * 将不同格式解析后的报文字段标准化为统一格式
 */

import { MessageFormatType } from '../parsers/IParser';

/** 编码体系 */
export enum CodingSystem {
  INTRA = 'intra', // 院内编码
  NATIONAL = 'national', // 国家标准编码（如 ICD-10、医保编码）
  HL7 = 'hl7', // HL7 编码
  LOCAL = 'local', // 本地/厂商自定义编码
  UNKNOWN = 'unknown', // 未知编码体系
}

/** 字段来源系统 */
export enum FieldSource {
  HIS = 'HIS', // 医院信息系统
  LIS = 'LIS', // 检验信息系统
  RIS = 'RIS', // 放射信息系统
  PACS = 'PACS', // 图片归档与通讯系统
  EMR = 'EMR', // 电子病历系统
  CUSTOM = 'CUSTOM', // 自定义/其他系统
}

/** 标准化字段 */
export interface UnifiedField {
  /** 标准字段代码 */
  fieldCode: string;
  /** 原始字段名 */
  originalFieldName: string;
  /** 原始值 */
  originalValue: string;
  /** 编码体系 */
  codingSystem: CodingSystem;
  /** 字段来源系统 */
  sourceSystem: FieldSource;
  /** 口径描述 */
  description: string;
  /** 数据类型 */
  dataType: 'string' | 'number' | 'boolean' | 'date' | 'code';
  /** 是否有效 */
  isValid: boolean;
}

/** 字段映射规则 */
export interface FieldMappingRule {
  /** 原始字段名（支持正则表达式） */
  originalFieldName: string | RegExp;
  /** 目标标准字段代码 */
  targetFieldCode: string;
  /** 编码体系 */
  codingSystem: CodingSystem;
  /** 口径描述模板 */
  descriptionTemplate?: string;
}

/** 字段标准化选项 */
export interface NormalizerOptions {
  /** 系统标识 */
  systemId: string;
  /** 系统名称 */
  systemName?: string;
  /** 自定义字段映射规则 */
  customMappingRules?: FieldMappingRule[];
  /** 默认编码体系（未匹配时使用） */
  defaultCodingSystem?: CodingSystem;
}

/** 标准化结果 */
export interface NormalizationResult {
  /** 是否成功 */
  success: boolean;
  /** 标准化后的字段列表 */
  fields: UnifiedField[];
  /** 未匹配的原始字段 */
  unmatchedFields: string[];
  /** 错误信息 */
  errors: string[];
}
