/**
 * 字段口径配置结构定义
 * 用于定义字段的标准口径信息，包括字段名、描述、数据类型、编码体系等
 */

export interface FieldSchema {
  /** 标准字段代码 */
  fieldCode: string;
  /** 字段名称（中文） */
  fieldName: string;
  /** 字段口径描述 */
  description: string;
  /** 数据类型：string | number | boolean | date | code */
  dataType: 'string' | 'number' | 'boolean' | 'date' | 'code';
  /** 编码体系：intra(院内) | national(国家标准) | hl7 | local(本地) */
  codingSystem: 'intra' | 'national' | 'hl7' | 'local';
  /** 字段长度（可选） */
  length?: number;
  /** 是否必填 */
  required?: boolean;
  /** 值域枚举（可选） */
  enumValues?: string[];
  /** 备注 */
  remark?: string;
}

export interface SystemSchema {
  /** 系统标识符 */
  systemId: string;
  /** 系统名称 */
  systemName: string;
  /** 系统类型：his | lis | ris | pacs | emr | custom */
  systemType: 'his' | 'lis' | 'ris' | 'pacs' | 'emr' | 'custom';
  /** 该系统的字段映射 */
  fields: SystemFieldMapping[];
}

export interface SystemFieldMapping {
  /** 系统中的原始字段名 */
  fieldName: string;
  /** 对应的标准字段代码 */
  standardFieldCode: string;
  /** 字段口径描述（该系统特有） */
  description?: string;
  /** 该字段在此系统中的数据类型 */
  dataType?: string;
}

export interface FieldSchemaConfig {
  /** 配置版本 */
  version: string;
  /** 配置描述 */
  description?: string;
  /** 标准字段定义 */
  standardFields: FieldSchema[];
  /** 各系统字段映射 */
  systems: SystemSchema[];
}

/**
 * 创建空字段架构配置
 */
export function createEmptyConfig(): FieldSchemaConfig {
  return {
    version: '1.0.0',
    description: '字段口径配置',
    standardFields: [],
    systems: [],
  };
}
