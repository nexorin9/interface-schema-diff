/**
 * 统一报文解析器接口
 * 所有格式的解析器（HL7/XML/JSON）都实现此接口
 */

/** 解析后的统一消息结构 */
export interface ParsedMessage {
  /** 原始报文 */
  rawMessage: string;
  /** 消息格式类型 */
  formatType: MessageFormatType;
  /** 消息类型（如 ORM^O01, ORDER, RESULT 等） */
  messageType: string;
  /** 消息ID */
  messageId: string;
  /** 消息时间戳 */
  timestamp: string;
  /** 患者ID */
  patientId: string;
  /** 患者姓名 */
  patientName: string;
  /** 医嘱/订单号列表 */
  orderIds: string[];
  /** 检验项目代码列表 */
  testCodes: string[];
  /** 检验结果值列表 */
  resultValues: string[];
  /** 结果单位列表 */
  resultUnits: string[];
  /** 参考范围列表 */
  referenceRanges: string[];
  /** 异常标志列表 */
  abnormalFlags: string[];
  /** 是否解析成功 */
  isValid: boolean;
  /** 解析错误信息 */
  errors: string[];
  /** 解析警告信息 */
  warnings: string[];
  /** 原始字段映射（格式特定） */
  rawFields: Map<string, string>;
  /** 格式特定的原始解析结果（可用于调试） */
  formatSpecificData?: unknown;
}

/** 消息格式类型枚举 */
export enum MessageFormatType {
  HL7 = 'HL7', // HL7 v2.x
  XML = 'XML', // XML 格式
  JSON = 'JSON', // JSON 格式（包含 FHIR）
  UNKNOWN = 'UNKNOWN',
}

/** 解析器接口 */
export interface IParser {
  /**
   * 解析原始报文
   * @param rawMessage 原始报文字符串
   * @returns 统一格式的解析结果
   */
  parse(rawMessage: string): ParsedMessage;

  /**
   * 检测报文格式
   * @param rawMessage 原始报文字符串
   * @returns 格式类型
   */
  detectFormat(rawMessage: string): MessageFormatType;

  /**
   * 获取解析器名称
   */
  getName(): string;
}

/** 解析器选项 */
export interface ParserOptions {
  /** 是否忽略解析错误，继续解析 */
  continueOnError?: boolean;
  /** 是否验证必需字段 */
  validateRequired?: boolean;
}

/** 解析结果封装（用于工厂返回） */
export interface ParseResult {
  /** 是否成功 */
  success: boolean;
  /** 解析后的消息 */
  message?: ParsedMessage;
  /** 错误信息 */
  error?: string;
  /** 使用的解析器名称 */
  parserName?: string;
}
